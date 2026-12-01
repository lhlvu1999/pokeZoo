/* ============ requests.js — Pokemon Park: visitor requests (the visitor board) ============
 * Design doc 8.2. Pure rules, no DOM; every number is in requests-config.js; the screens are js/ui/park-requests-ui.js.
 *
 * Each park has its own VISITOR BOARD once the Welcome Center is built there. It holds BOARD_SIZE[rank] requests; every one is a goal
 * that points at a system (care, the Nursery, decoration, evolution, expeditions...) and pays coins, research, a little reputation and
 * at higher ranks a berry gift or an evolution item. No timers, no failure, no penalty: an untouched request stays for ever, a completed
 * or rerolled one is replaced IN PLACE.
 *
 * What the save holds (park save version 15), per park:
 *   board: { day, gen, slots: [ { tpl, seed, params, base, rk, done? } ], rerolls: { day, n }, done, cnt: { counter: n }, last }
 *     day     the park-day index (`p.day`) when the last request was made     gen   requests made so far (so a replacement is never the same draw)
 *     tpl     the template id         seed  the draw: hash(park seed, day, slot, gen), fixed for the request     params  what the template asks
 *     base    the counters / values the request measures from (earlier progress never counts)     rk  the rank it was made at (its reward)
 *     done    set once the request was met (it stays ready to claim, whatever happens to the park afterwards)
 *     rerolls the local day (a calendar day index) and how many rerolls the park used that day    done (board)  requests claimed     cnt  event counters
 * and p.reqs = { day, rep } (the reputation requests paid on a local day: the one daily cap of every park).
 *
 * A request is only ever MADE when it is feasible with what the player can do now: each template's `feasible` is the one check that
 * both the generator and the self-check use, and a request that stops being possible (a resident that is gone) is replaced silently.
 * Randomness is seeded: the same (park seed, day, slot, gen) over the same park gives the same request.
 */
G.Park = G.Park || {};
G.Park.Requests = (() => {
  const P = () => G.Park;
  const S = () => G.Park.Species;
  const H = () => G.Park.Habitats;
  const E = () => G.Park.Economy;
  const Dx = () => G.Park.Dex;
  const Ev = () => G.Park.Evolution;
  const N = () => G.Park.Nursery;
  const St = () => G.Park.Storage;
  const Bg = () => G.Park.Bag;
  const Dc = () => G.Park.Decor;
  const C = () => G.Park.RequestsConfig;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) => (Number.isFinite(+v) ? clamp(+v, 0, max) : d);
  const int = (v, d = 0, max = 1e9) => Math.floor(num(v, d, max));
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const ID_RE = /^p\d{1,3}$/;

  // ---------------- time ----------------

  /** Dev mode moves "today" by whole days to test the daily reroll and the daily reputation limit. */
  const clock = { offsetDays: 0 };
  /** The local calendar day of a moment as a number (days since 1970 by the local date): the key of the daily limits. */
  function dayIndex(now = Date.now()) {
    const d = new Date(now);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) + clock.offsetDays;
  }

  // ---------------- small helpers ----------------

  const rankOf = (p) => E().rank(p.rep);
  const hasWelcome = (pk) => !!pk && pk.buildings.includes("welcome");
  const sizeFor = (rk) => C().BOARD_SIZE[clamp(Math.floor(rk) || 1, 1, 5) - 1];
  /** The Trade Station of a park (facilities.js) adds requests and free rerolls to ITS board: { slots, rerolls } (zeros without one). */
  const stationOf = (pk) => (G.Park.Facilities ? G.Park.Facilities.boardBonus(pk) : { slots: 0, rerolls: 0 });
  const boardSize = (p, pk) => sizeFor(rankOf(p)) + stationOf(pk).slots;
  const byRank = (arr, rk) => arr[clamp(rk, 1, arr.length) - 1];
  const biomeFactor = (pk) => (C().SCALE.biome[pk.biome] != null ? C().SCALE.biome[pk.biome] : 1);
  const scaled = (n, pk) => Math.max(1, Math.round(n * biomeFactor(pk)));
  const typeName = (t) => (G.U && G.U.TYPE_NAME && G.U.TYPE_NAME[t]) || t;
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const residentsIn = (p, pk) => p.residents.filter((r) => r.park === pk.id);
  const owned = (p) => [...p.residents, ...(p.box || [])];

  /** A seeded stream of numbers for one template of one draw. */
  function rngOf(seed, stream) {
    let i = 0;
    const next = () => P().rand(seed, 900 + stream, i++);
    return {
      next,
      int: (n) => Math.floor(next() * n),
      pick: (list) => list[Math.floor(next() * list.length)],
      /** One item of `list` by weights (`w(item)`); null for an empty list. */
      weighted(list, w) {
        const total = list.reduce((t, x) => t + w(x), 0);
        if (!list.length || total <= 0) return null;
        let r = next() * total;
        for (const x of list) {
          r -= w(x);
          if (r < 0) return x;
        }
        return list[list.length - 1];
      },
    };
  }

  /** What a rule needs to know about a park, worked out once per call and only when asked. */
  function context(p, pk) {
    const memo = {};
    const c = {
      p,
      pk,
      rank: rankOf(p),
      cnt: (pk.board && pk.board.cnt) || {},
      hl: () => memo.hl || (memo.hl = H().health(p, pk)),
      here: () => residentsIn(p, pk),
      live: () => memo.live || (memo.live = Dx().liveSet(p)),
    };
    return c;
  }

  // ---------------- the templates ----------------
  // Each: feasible(c, params) -> bool (the one check), make(c, rng) -> { params, base? } | null, progress(c, req) -> { have, need, frac },
  // alive(c, req) -> bool, clean(params, p) -> params | null, text(c, req) -> { title, detail }, tier(params), watch(params) -> counter | ''.

  const counterBase = (c, name) => (name ? { [name]: int(c.cnt[name]) } : {});
  const fracOf = (have, need, start = 0) => (need - start <= 0 ? (have >= need ? 1 : 0) : clamp((have - start) / (need - start), 0, 1));
  /** Progress of a counter request: how far the counter moved since the request was made. */
  const eventProgress = (c, req, name, need) => {
    const have = clamp(int(c.cnt[name]) - int(req.base && req.base[name]), 0, need);
    return { have, need, frac: fracOf(have, need) };
  };
  /** The tier a template's config row gives (a function of the parameters when the row says 0). */
  const TT = (id) => C().BY_ID[id].tier;
  const overallLabel = (v) => H().labelOf(v).toLowerCase();

  const LOGIC = {
    // ---- 1. park health ----
    health: {
      feasible(c, a) {
        const need = C().LABELS[a.to];
        const now = c.hl().overall;
        if (need == null || now >= need) return false;
        if (a.to === "thriving" && now < C().SCALE.thrivingFrom) return false;
        return true;
      },
      make(c) {
        const order = ["fair", "good", "thriving"];
        const now = overallLabel(c.hl().overall);
        const i = order.indexOf(now); // 'poor' is -1: the next one is Fair
        const to = order[i + 1];
        if (!to) return null;
        return { params: { to }, base: { v: c.hl().overall } };
      },
      progress(c, req) {
        const need = C().LABELS[req.params.to],
          have = c.hl().overall;
        return { have, need, frac: fracOf(have, need, num(req.base && req.base.v)) };
      },
      alive: () => true,
      clean: (a) => (C().LABELS[a && a.to] != null ? { to: a.to } : null),
      text(c, req) {
        const L = C().LABEL_TEXT[req.params.to];
        return { title: `Bring ${c.pk.name} to ${L} health`, detail: `Park health is ${c.hl().overall}%; ${L} starts at ${C().LABELS[req.params.to]}%.` };
      },
      tier: (a) => C().LABEL_TIER[a.to] || 1,
      watch: () => "",
    },

    // ---- 2. display: N residents of a type with happiness >= H, in this park ----
    display: {
      qualifying: (c, a) => c.here().filter((r) => S().types(r.dex).includes(a.type) && r.happy >= a.h).length,
      ownedOf: (c, a) => owned(c.p).filter((r) => S().types(r.dex).includes(a.type)).length,
      feasible(c, a) {
        if (!G.U.TYPE_NAME[a.type] || !(a.n >= 1) || !(a.h >= 40)) return false;
        if (c.hl().overall < C().SCALE.displayFrom || a.h > c.hl().overall + C().SCALE.happySlack) return false;
        return LOGIC.display.ownedOf(c, a) >= a.n;
      },
      make(c, rng) {
        const sc = C().SCALE,
          overall = c.hl().overall;
        if (overall < sc.displayFrom) return null;
        const here = new Set(),
          ownedCount = {};
        for (const r of owned(c.p)) for (const t of S().types(r.dex)) ownedCount[t] = (ownedCount[t] || 0) + 1;
        for (const r of c.here()) for (const t of S().types(r.dex)) here.add(t);
        const atHome = new Set(H().biomeOf(c.pk).likes);
        const tries = Object.keys(ownedCount)
          .filter((t) => here.has(t) || atHome.has(t))
          .sort();
        // happiness follows the park's health, so it is never asked above what the park can reach (plus a little slack)
        const hMax = Math.min(100, Math.floor((overall + sc.happySlack) / 5) * 5),
          hMin = Math.min(hMax, byRank(sc.happy, c.rank));
        const hs = [];
        for (let h = hMin; h <= hMax; h += 5) hs.push(h);
        let t;
        while ((t = rng.weighted(tries, (x) => (here.has(x) ? 3 : 1)))) {
          tries.splice(tries.indexOf(t), 1);
          const top = Math.min(scaled(byRank(sc.displayMax, c.rank), c.pk), ownedCount[t], 6);
          const pairs = [];
          for (let n = 1; n <= top; n++)
            for (const h of hs) {
              const a = { type: t, n, h };
              if (LOGIC.display.qualifying(c, a) < n && LOGIC.display.feasible(c, a)) pairs.push(a);
            }
          const a = rng.weighted(pairs, (x) => (x.n === top ? 3 : 1) * (x.h === hMin ? 2 : 1));
          if (a) return { params: a };
        }
        return null;
      },
      progress(c, req) {
        const have = Math.min(req.params.n, LOGIC.display.qualifying(c, req.params));
        return { have, need: req.params.n, frac: fracOf(have, req.params.n) };
      },
      alive: (c, req) => LOGIC.display.ownedOf(c, req.params) >= req.params.n,
      clean(a) {
        if (!a || !G.U.TYPE_NAME[a.type]) return null;
        return { type: a.type, n: clamp(int(a.n, 1), 1, 6), h: clamp(int(a.h, 60), 40, 100) };
      },
      text(c, req) {
        const a = req.params,
          t = typeName(a.type),
          have = LOGIC.display.qualifying(c, a);
        return {
          title: `Show ${a.n} ${t}-type ${a.n === 1 ? "resident" : "residents"} with happiness ${a.h} or more`,
          detail: `In ${c.pk.name}: ${Math.min(have, a.n)} of ${a.n} ${t}-type residents are at ${a.h}+. Owning them is not enough, they have to be happy here.`,
        };
      },
      tier: (a) => (a.n >= 3 ? 3 : TT("display")),
      watch: () => "",
    },

    // ---- 3. research exhibit: K stages of one evolution family ----
    family: {
      stagesSeen(p, members) {
        const live = Dx().liveSet(p);
        return members.filter((d) => Dx().stateOf(p, d, live) !== "unknown").length;
      },
      /** Is there a way to a new stage that the player can follow: a resident of the family with a path to a stage not yet met? */
      path(c, members) {
        const sc = C().SCALE,
          live = c.live();
        for (const r of c.p.residents) {
          if (!members.includes(r.dex)) continue;
          for (const g of Ev().view(c.p, r).groups) {
            if (Dx().stateOf(c.p, g.to, live) !== "unknown") continue;
            const ok = g.edges.some((e) => !e.missing.some((m) => m.deferred || m.k === "ach") && e.missing.length <= sc.evolveMissing + 1);
            if (ok && (g.ready ? g.cap.ok : true)) return true;
          }
        }
        return false;
      },
      feasible(c, a) {
        const f = G.Evolution.familyOf(a.fam);
        if (!f || f.members.length < 2 || !(a.k >= 2) || a.k > f.members.length) return false;
        const seen = LOGIC.family.stagesSeen(c.p, f.members);
        if (seen >= a.k) return false;
        return LOGIC.family.path(c, f.members);
      },
      make(c, rng) {
        const fams = new Map();
        for (const r of c.p.residents) {
          const f = G.Evolution.familyOf(r.dex);
          if (f && f.members.length >= 2) fams.set(f.members[0], f);
        }
        const list = [...fams.values()].sort((x, y) => x.members[0] - y.members[0]);
        const tries = list.slice();
        let f;
        while ((f = rng.pick(tries))) {
          tries.splice(tries.indexOf(f), 1);
          const seen = LOGIC.family.stagesSeen(c.p, f.members);
          const a = { fam: f.members[0], k: Math.min(f.members.length, seen + C().SCALE.familySteps) };
          if (seen > 0 && LOGIC.family.feasible(c, a)) return { params: a, base: { v: seen } };
          if (!tries.length) break;
        }
        return null;
      },
      progress(c, req) {
        const f = G.Evolution.familyOf(req.params.fam),
          have = f ? LOGIC.family.stagesSeen(c.p, f.members) : 0;
        return { have, need: req.params.k, frac: fracOf(have, req.params.k, num(req.base && req.base.v)) };
      },
      alive: (c, req) => !!G.Evolution.familyOf(req.params.fam),
      clean(a) {
        const f = a && G.Evolution.familyOf(+a.fam);
        if (!f || f.members.length < 2) return null;
        return { fam: f.members[0], k: clamp(int(a.k, 2), 2, f.members.length) };
      },
      text(c, req) {
        const f = G.Evolution.familyOf(req.params.fam),
          live = c.live();
        const known = f.members.find((d) => Dx().stateOf(c.p, d, live) !== "unknown") || f.members[0];
        const have = LOGIC.family.stagesSeen(c.p, f.members);
        return {
          title: `Research exhibit: study ${req.params.k} stages of the ${S().name(known)} family`,
          detail: `${Math.min(have, req.params.k)} of ${req.params.k} stages seen or owned. A new stage comes from evolving a resident or meeting one on an expedition.`,
        };
      },
      tier: () => TT("family"),
      watch: () => "",
    },

    // ---- 4. hatch an egg in this park's Nursery ----
    hatch: {
      feasible(c) {
        if (!N().hasNursery(c.pk)) return false;
        const eggs = N().eggsIn(c.p, c.pk).length;
        if (eggs) return true;
        if (!N().slots(c.p, c.pk).free) return false;
        const rs = c.here().slice(0, 14);
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (N().canPair(c.p, rs[i].id, rs[j].id).ok) return true;
        return false;
      },
      make: (c) => (LOGIC.hatch.feasible(c) ? { params: {}, base: counterBase(c, "hatch") } : null),
      progress: (c, req) => eventProgress(c, req, "hatch", 1),
      alive: () => true,
      clean: () => ({}),
      text: (c) => ({ title: `Hatch an egg in the ${c.pk.name} Nursery`, detail: "Pair two residents or keep an egg warm: the visitors want a baby Pokémon viewing, without rushing the nursery care." }),
      tier: () => TT("hatch"),
      watch: () => "hatch",
    },

    // ---- 5. raise a habitat value (live) ----
    habitat: {
      /** The most decoration could add to the value now: a greedy fill of the free slots with the best items of the biome and rank. */
      reach(c, stat) {
        const memo = c.memo || (c.memo = {});
        if (memo["reach" + stat] != null) return memo["reach" + stat];
        const D = Dc(),
          sx = C().STATS[stat].deco;
        const free = Math.max(0, D.capacityOf(c.rank, c.pk) - D.slotsUsed(c.pk));
        if (free < 1) return (memo["reach" + stat] = 0);
        const items = D.catalogFor(c.pk.biome).filter((it) => it.fx[sx] > 0 && it.rank <= c.rank && !it.price.rp);
        const base = D.contribution(c.p, c.pk, [])[sx];
        const extra = [];
        let used = 0,
          now = base;
        for (let step = 0; step < 10; step++) {
          let best = null;
          for (const it of items) {
            if (used + it.slots > free || D.countOf(c.pk, it.id) + extra.filter((k) => k === it.id).length >= it.max) continue;
            const v = D.contribution(c.p, c.pk, extra.concat(it.id))[sx];
            if (v > now && (!best || v > best.v)) best = { it, v };
          }
          if (!best) break;
          extra.push(best.it.id);
          used += best.it.slots;
          now = best.v;
        }
        return (memo["reach" + stat] = now - base);
      },
      value: (c, stat) => (stat === "space" ? c.hl().capacity.max : c.hl()[C().STATS[stat].field]),
      feasible(c, a) {
        if (!C().STATS[a.stat]) return false;
        const cur = LOGIC.habitat.value(c, a.stat);
        const gain = a.target - cur;
        const floor = a.stat === "space" ? 1 : 3;
        if (gain < floor || (a.stat !== "space" && a.target > 95)) return false;
        return gain <= Math.floor(LOGIC.habitat.reach(c, a.stat) * C().SCALE.reach + 1e-9);
      },
      make(c, rng) {
        const stats = Object.keys(C().STATS).filter((s) => s !== "space" || c.rank >= 2);
        const tries = stats.slice();
        let s;
        while ((s = rng.weighted(tries, (x) => (x === "space" ? 1 : 3)))) {
          tries.splice(tries.indexOf(s), 1);
          const cur = LOGIC.habitat.value(c, s);
          const want = Math.max(s === "space" ? 1 : 3, Math.round(byRank(C().SCALE.gain[s], c.rank) * (s === "space" ? 1 : biomeFactor(c.pk))));
          const reach = Math.floor(LOGIC.habitat.reach(c, s) * C().SCALE.reach + 1e-9);
          const gain = Math.min(want, reach);
          const a = { stat: s, target: cur + gain };
          if (LOGIC.habitat.feasible(c, a)) return { params: a, base: { v: cur } };
        }
        return null;
      },
      progress(c, req) {
        const have = LOGIC.habitat.value(c, req.params.stat),
          need = req.params.target;
        return { have, need, frac: fracOf(have, need, num(req.base && req.base.v)) };
      },
      alive: () => true,
      clean(a) {
        return a && C().STATS[a.stat] ? { stat: a.stat, target: clamp(int(a.target, 50), 1, 200) } : null;
      },
      text(c, req) {
        const a = req.params,
          t = C().STATS[a.stat].text;
        return { title: `Raise ${c.pk.name}'s ${t} to ${a.target}`, detail: `Now ${LOGIC.habitat.value(c, a.stat)}. Decoration, a repaired fence or a new building can do it; the value is checked live.` };
      },
      tier: () => TT("habitat"),
      watch: () => "",
    },

    // ---- 6. release one Pokémon from Storage ----
    release: {
      feasible: (c) => (c.p.box || []).length >= 1 && owned(c.p).length + c.p.pending.length >= 2,
      make: (c) => (LOGIC.release.feasible(c) ? { params: {}, base: counterBase(c, "release") } : null),
      progress: (c, req) => eventProgress(c, req, "release", 1),
      alive: () => true,
      clean: () => ({}),
      text: () => ({ title: "Conservation talk: release a Pokémon from Storage into the wild", detail: "After a release the visitors love a talk about it. Release is only from Storage, always confirmed, and pays its own research." }),
      tier: () => TT("release"),
      watch: () => "release",
    },

    // ---- 7. field work: an expedition, sightings or a rescue ----
    trip: {
      feasible(c, a) {
        if (!C().TRIP_KINDS[a.kind]) return false;
        if (c.here().length < C().SCALE.team) return false;
        if (a.kind === "sight") return a.n >= 1 && a.n <= 3;
        return true;
      },
      make(c, rng) {
        const kinds = c.rank >= 2 ? ["trip", "sight", "rescue"] : ["trip", "sight"];
        let kind;
        while ((kind = rng.weighted(kinds, (k) => ({ trip: 5, sight: 3, rescue: 1.5 })[k]))) {
          kinds.splice(kinds.indexOf(kind), 1);
          const a = { kind, n: kind === "sight" ? clamp(scaled(byRank(C().SCALE.count, c.rank), c.pk), 1, 3) : 1 };
          if (LOGIC.trip.feasible(c, a)) return { params: a, base: counterBase(c, LOGIC.trip.watch(a)) };
        }
        return null;
      },
      progress: (c, req) => eventProgress(c, req, LOGIC.trip.watch(req.params), req.params.n),
      alive: () => true,
      clean: (a) => (a && C().TRIP_KINDS[a.kind] ? { kind: a.kind, n: clamp(int(a.n, 1), 1, 3) } : null),
      text(c, req) {
        const a = req.params;
        if (a.kind === "sight") return { title: `Log ${a.n} ${a.n === 1 ? "sighting" : "sightings"} on expeditions from ${c.pk.name}`, detail: "Any wild Pokémon you spot on the trail counts, caught or not." };
        if (a.kind === "rescue") return { title: `Help a hurt Pokémon on an expedition from ${c.pk.name}`, detail: "Some trails have an injured Pokémon waiting. Leave from this park and help it." };
        return { title: `Complete an expedition from ${c.pk.name}`, detail: "Any trip that is not cut short by exhaustion counts, if it stops at least once on the trail." };
      },
      tier: (a) => C().TRIP_KINDS[a.kind].tier,
      watch: (a) => ({ trip: "trip", sight: "sight", rescue: "rescue" })[a.kind] || "",
    },

    // ---- 8. improvements: a building, an expansion or decoration objects ----
    build: {
      buildable(c) {
        const l = H().land(c.pk);
        if (l.used >= l.total) return [];
        return Object.keys(H().BUILDINGS).filter((id) => id !== "welcome" && !c.pk.buildings.includes(id) && (H().BUILDINGS[id].rank || 1) <= c.rank);
      },
      feasible(c, a) {
        if (!C().BUILD_KINDS[a.kind]) return false;
        if (a.kind === "building") return LOGIC.build.buildable(c).includes(a.bid);
        if (a.kind === "expand") {
          const x = P().canExpand(c.p, c.pk.id);
          return !!x.info && !x.atMax && x.haveRank;
        }
        const D = Dc();
        return a.n >= 2 && D.capacityOf(c.rank, c.pk) - D.slotsUsed(c.pk) >= a.n;
      },
      make(c, rng) {
        const kinds = ["building", "expand", "decor"];
        const tries = kinds.slice();
        let kind;
        while ((kind = rng.weighted(tries, (k) => ({ building: 4, expand: 1.5, decor: 3 })[k]))) {
          tries.splice(tries.indexOf(kind), 1);
          const a = { kind };
          let base = {};
          if (kind === "building") {
            const ids = LOGIC.build.buildable(c);
            if (!ids.length) continue;
            a.bid = rng.pick(ids);
          } else if (kind === "expand") base = { v: int(c.pk.size) };
          else {
            a.n = Math.max(2, scaled(byRank(C().SCALE.decor, c.rank), c.pk));
            base = { v: (c.pk.decor || []).length };
          }
          if (LOGIC.build.feasible(c, a)) return { params: a, base };
        }
        return null;
      },
      progress(c, req) {
        const a = req.params,
          b = int(req.base && req.base.v);
        if (a.kind === "building") return { have: c.pk.buildings.includes(a.bid) ? 1 : 0, need: 1, frac: c.pk.buildings.includes(a.bid) ? 1 : 0 };
        if (a.kind === "expand") {
          const have = clamp(int(c.pk.size) - b, 0, 1);
          return { have, need: 1, frac: have };
        }
        const have = clamp((c.pk.decor || []).length - b, 0, a.n);
        return { have, need: a.n, frac: fracOf(have, a.n) };
      },
      alive: () => true,
      clean(a) {
        if (!a || !C().BUILD_KINDS[a.kind]) return null;
        if (a.kind === "building") return H().BUILDINGS[a.bid] && a.bid !== "welcome" ? { kind: "building", bid: a.bid } : null;
        if (a.kind === "expand") return { kind: "expand" };
        return { kind: "decor", n: clamp(int(a.n, 3), 2, 20) };
      },
      text(c, req) {
        const a = req.params;
        if (a.kind === "building") return { title: `Build a ${H().BUILDINGS[a.bid].name} in ${c.pk.name}`, detail: `${H().BUILDINGS[a.bid].text} It takes a free land slot and ${H().buildCost(c.p, a.bid)} coins.` };
        if (a.kind === "expand") return { title: `Expand ${c.pk.name} one step`, detail: "More land, space and room for decoration. The price and the rank needed are in Land and buildings." };
        return { title: `Place ${a.n} decoration objects in ${c.pk.name}`, detail: "Use the Edit mode. Taking an object away again does not count." };
      },
      tier: (a) => C().BUILD_KINDS[a.kind].tier,
      watch: () => "",
    },

    // ---- 9. friendship with one resident ----
    friend: {
      find: (p, id) => P().find(p, id) || (St() && St().find(p, id)) || null,
      feasible(c, a) {
        const r = LOGIC.friend.find(c.p, a.rid);
        return !!r && a.f > r.friend && a.f <= 100 && r.friend < 100;
      },
      make(c, rng) {
        const rs = c.here().filter((r) => r.friend < 95);
        const r = rng.pick(rs);
        if (!r) return null;
        const step = byRank(C().SCALE.friend, c.rank);
        const a = { rid: r.id, f: Math.min(100, Math.ceil((r.friend + step) / 5) * 5) };
        return LOGIC.friend.feasible(c, a) ? { params: a, base: { v: Math.floor(r.friend) } } : null;
      },
      progress(c, req) {
        const r = LOGIC.friend.find(c.p, req.params.rid),
          have = r ? Math.floor(r.friend) : 0;
        return { have, need: req.params.f, frac: fracOf(have, req.params.f, num(req.base && req.base.v)) };
      },
      alive: (c, req) => !!LOGIC.friend.find(c.p, req.params.rid),
      clean: (a) => (a && int(a.rid) >= 1 ? { rid: int(a.rid, 1, 1e6), f: clamp(int(a.f, 50), 5, 100) } : null),
      text(c, req) {
        const r = LOGIC.friend.find(c.p, req.params.rid);
        return {
          title: `Reach friendship ${req.params.f} with ${r ? P().nameOf(r) : "a resident"}`,
          detail: `Friendship is ${r ? Math.floor(r.friend) : 0}. Sharing berries, expeditions and a healthy park all raise it.`,
        };
      },
      tier: () => TT("friend"),
      watch: () => "",
    },

    // ---- 10. evolve a resident ----
    evolve: {
      feasible(c) {
        const sc = C().SCALE;
        for (const r of c.here()) {
          const v = Ev().view(c.p, r);
          if (v.canConfirm) return true;
          for (const g of v.groups)
            if (g.cap.ok && g.edges.some((e) => !e.missing.some((m) => m.deferred || m.k === "ach") && e.missing.length <= sc.evolveMissing)) return true;
        }
        return false;
      },
      make: (c) => (LOGIC.evolve.feasible(c) ? { params: {}, base: counterBase(c, "evolve") } : null),
      progress: (c, req) => eventProgress(c, req, "evolve", 1),
      alive: () => true,
      clean: () => ({}),
      text: (c) => ({ title: `Help a resident of ${c.pk.name} evolve`, detail: "A resident that is ready (or close) is in this park. Evolving is always your choice: nothing is lost by waiting." }),
      tier: () => TT("evolve"),
      watch: () => "evolve",
    },

    // ---- 11. welcome a newcomer ----
    welcome: {
      feasible(c) {
        const cap = c.hl().capacity;
        if (cap.max - cap.used < 1) return false;
        return c.here().length >= C().SCALE.team || c.p.pending.length > 0 || N().eggsIn(c.p, c.pk).length > 0;
      },
      make: (c) => (LOGIC.welcome.feasible(c) ? { params: {}, base: counterBase(c, "welcome") } : null),
      progress: (c, req) => eventProgress(c, req, "welcome", 1),
      alive: () => true,
      clean: () => ({}),
      text: (c) => ({ title: `Welcome a newcomer to ${c.pk.name}`, detail: "A catch or a hatched egg that moves in counts. A newcomer waiting for a home counts once you place it here." }),
      tier: () => TT("welcome"),
      watch: () => "welcome",
    },

    // ---- 12. Bag: share berries or use medicine ----
    care: {
      feasible(c, a) {
        if (!C().CARE_KINDS[a.kind] || !(a.n >= 1)) return false;
        const rs = owned(c.p);
        if (a.kind === "berry") return rs.some((r) => r.friend < 100) && c.p.berries + Math.floor(c.p.coins / E().SHOP.berries.cost) * E().SHOP.berries.gives.berries >= a.n;
        return Bg().count(c.p, "medicine") >= a.n && c.p.residents.filter((r) => P().MAX_STAMINA - r.stamina >= 2).length >= 1;
      },
      make(c, rng) {
        const kinds = ["berry", "medicine"];
        let kind;
        while ((kind = rng.weighted(kinds, (k) => (k === "berry" ? 4 : 1.5)))) {
          kinds.splice(kinds.indexOf(kind), 1);
          const a = { kind, n: kind === "berry" ? clamp(scaled(byRank(C().SCALE.count, c.rank), c.pk), 1, 3) : 1 };
          if (LOGIC.care.feasible(c, a)) return { params: a, base: counterBase(c, LOGIC.care.watch(a)) };
        }
        return null;
      },
      progress: (c, req) => eventProgress(c, req, LOGIC.care.watch(req.params), req.params.n),
      alive: () => true,
      clean: (a) => (a && C().CARE_KINDS[a.kind] ? { kind: a.kind, n: clamp(int(a.n, 1), 1, 3) } : null),
      text(c, req) {
        const a = req.params;
        if (a.kind === "medicine") return { title: "Use medicine on a tired resident", detail: "Medicine is in the Bag (or crafted at the Workshop). It only works on a resident that is missing stamina." };
        return { title: a.n === 1 ? "Share a berry with a resident" : `Share berries with residents ${a.n} times`, detail: "Use Share a berry in a profile, or the Bag. It raises friendship." };
      },
      tier: (a) => C().CARE_KINDS[a.kind].tier,
      watch: (a) => ({ berry: "feed", medicine: "medicine" })[a.kind] || "",
    },
  };

  const tierOf = (req) => clamp(LOGIC[req.tpl].tier(req.params), 1, 3);

  // ---------------- making a request ----------------

  /** The seed of one draw: fixed by the park, the park day, the board slot and how many requests the board has made. */
  const slotSeed = (pk, day, slot, gen) => 1 + Math.floor(G.U.hash(pk.seed | 0, day | 0, slot * 8 + (gen % 4096) * 32749) * 2147483645);

  /**
   * Makes the request of one board slot: the templates the rank offers, in a seeded weighted order, the first whose `make` finds a
   * feasible one. `o` = { day, slot, gen, avoid: [template ids to skip], cnt }. → the request or null (nothing is feasible now).
   */
  function generate(p, pk, o) {
    const seed = slotSeed(pk, o.day, o.slot, o.gen);
    const c = context(p, pk);
    if (o.cnt) c.cnt = o.cnt;
    const rng = rngOf(seed, 0);
    const hard = new Set(o.avoid || []), // on the board already: never twice at once
      soft = new Set(o.soft || []); // the one just claimed or replaced: not at once, unless nothing else is possible
    const all = C().TEMPLATES.filter((t) => t.weight[clamp(c.rank, 1, 5) - 1] > 0 && !hard.has(t.id));
    for (const pass of [0, 1]) {
      const list = all.filter((t) => pass === 1 || !soft.has(t.id));
      const pool = list.slice();
      while (pool.length) {
        const t = rng.weighted(pool, (x) => x.weight[c.rank - 1]);
        pool.splice(pool.indexOf(t), 1);
        const made = LOGIC[t.id].make(c, rngOf(seed, 1 + C().TEMPLATES.indexOf(t)));
        if (made && LOGIC[t.id].feasible(c, made.params)) {
          const req = { tpl: t.id, seed, params: made.params, base: Object.assign({}, counterBase(c, LOGIC[t.id].watch(made.params)), made.base || {}), rk: c.rank };
          return req;
        }
      }
      if (soft.size === 0) break;
    }
    return null;
  }

  // ---------------- the board ----------------

  const newBoard = (p) => ({ day: int(p.day), gen: 0, slots: [], rerolls: { day: 0, n: 0 }, done: 0, cnt: {}, last: "" });
  const board = (pk) => (pk && pk.board && isObj(pk.board) ? pk.board : null);

  /** The templates on the board's other slots (a new request is never one of them). */
  const avoidOf = (b, except = -1) => b.slots.filter((s, i) => i !== except).map((s) => s.tpl);

  /** Makes the request for slot `i` (the next draw of the board). */
  function draw(p, pk, b, i) {
    const req = generate(p, pk, { day: int(p.day), slot: i, gen: b.gen, avoid: avoidOf(b, i), soft: b.last ? [b.last] : [], cnt: b.cnt });
    b.gen = Math.min(1e9, b.gen + 1);
    b.day = int(p.day);
    return req;
  }

  /** The progress of a request now: { have, need, frac, done } (done also when it was latched: a request met is never lost). */
  function progress(p, pk, req, c) {
    const pr = LOGIC[req.tpl].progress(c || context(p, pk), req);
    return Object.assign(pr, { done: !!req.done || (pr.need > 0 && pr.have >= pr.need) });
  }

  /** The board of a park: created when the Welcome Center stands, filled up to the rank's size. → the board or null (no Welcome Center). */
  function ensure(p, pk) {
    if (!hasWelcome(pk)) return null;
    const b = board(pk) || (pk.board = newBoard(p));
    const size = boardSize(p, pk);
    while (b.slots.length < size) {
      const req = draw(p, pk, b, b.slots.length);
      if (!req) break;
      b.slots.push(req);
    }
    return b;
  }

  /**
   * Looks at every board: creates the missing ones, fills empty slots, latches the requests that are met (so they stay ready to claim)
   * and replaces silently the ones that can never be done (a resident that is gone). Called by commit and by the park tick. Never throws.
   * → true if anything on a board changed.
   */
  function collect(p) {
    let changed = false;
    try {
      for (const pk of p.parks) {
        if (!hasWelcome(pk)) continue;
        const before = JSON.stringify(board(pk));
        const b = ensure(p, pk);
        if (!b) continue;
        const c = context(p, pk);
        for (let i = 0; i < b.slots.length; i++) {
          const req = b.slots[i];
          if (req.done) continue;
          if (!LOGIC[req.tpl].alive(c, req)) {
            const next = draw(p, pk, b, i);
            if (next) b.slots[i] = next;
            else (b.slots.splice(i, 1), i--);
            continue;
          }
          if (progress(p, pk, req, c).done) req.done = 1;
        }
        if (JSON.stringify(board(pk)) !== before) changed = true;
      }
    } catch (e) {
      /* a board problem never stops a save */
    }
    return changed;
  }

  // ---------------- events ----------------

  /**
   * Counts something that happened: `kind` is a COUNTERS name; `parkId` the park it belongs to, or null for what is not park-bound
   * (a release, a berry shared, medicine used): then every board counts it. Boards that do not exist yet count nothing.
   */
  function note(p, parkId, kind, n = 1) {
    if (!p || !p.parks || !C().COUNTERS.includes(kind) || !(n > 0)) return;
    for (const pk of p.parks) {
      const b = board(pk);
      if (!b || (parkId && pk.id !== parkId)) continue;
      b.cnt[kind] = Math.min(1e6, int(b.cnt[kind]) + Math.floor(n));
    }
  }

  // ---------------- rewards ----------------

  /** The reputation paid by requests on a local day so far. */
  const repToday = (p, now) => (p.reqs && p.reqs.day === dayIndex(now) ? num(p.reqs.rep) : 0);

  /**
   * What claiming a request pays, with the numbers behind it. The berry gift and the item are drawn from the request's own seed.
   * → { tier, coins, rp, rep, repBase, repCut, berries, item, itemName }
   */
  function rewardOf(p, req, now) {
    const t = tierOf(req),
      rk = clamp(req.rk || 1, 1, 5),
      R = C().REWARD;
    const repBase = R.rep[t];
    const left = Math.max(0, Math.round((C().REP_DAILY_CAP - repToday(p, now)) * 100) / 100);
    const rep = Math.min(repBase, left);
    const x = C().ITEMS[t];
    const out = { tier: t, coins: P().Research ? P().Research.scale(p, "reward", R.coins[t][rk - 1]) : R.coins[t][rk - 1], // research: staff efficiency (x1.1 coins; the plain number without it)
       rp: R.rp[t][rk - 1], rep, repBase, repCut: rep < repBase, berries: 0, item: "", itemName: "" };
    if (x && rk >= x.minRank) {
      out.berries = x.berries;
      if (x.item && P().rand(req.seed, 990, 0) < x.item) {
        const pool = rk >= 4 ? [...x.pool[3], ...x.pool[4]] : x.pool[3];
        out.item = pool[Math.floor(P().rand(req.seed, 991, 0) * pool.length)];
        out.itemName = (G.ITEMS_NEEDED[out.item] || { name: out.item }).name;
      }
    }
    return out;
  }

  // ---------------- claim and reroll ----------------

  /** Can the request in slot `i` be claimed? → { ok, why? } */
  function canClaim(p, pk, i) {
    const b = board(pk),
      req = b && b.slots[i];
    if (!req) return { ok: false, why: "There is no request there." };
    const c = context(p, pk);
    if (!progress(p, pk, req, c).done) return { ok: false, why: "It is not done yet." };
    return { ok: true };
  }

  /**
   * Claims a request that is done: pays it once, counts it and puts the next request in its place. A second press finds the new
   * request (not done), so nothing is paid twice. → { ok, why?, reward, next }
   */
  function claim(p, pk, i, now = Date.now()) {
    const c = canClaim(p, pk, i);
    if (!c.ok) return c;
    const b = board(pk),
      req = b.slots[i];
    const rw = rewardOf(p, req, now);
    E().add(p, "coins", rw.coins);
    E().add(p, "rp", rw.rp);
    E().add(p, "rep", rw.rep);
    if (rw.berries) E().add(p, "berries", rw.berries);
    if (rw.item) {
      p.items = p.items || {};
      p.items[rw.item] = Math.min(99, int(p.items[rw.item]) + 1);
    }
    const today = dayIndex(now);
    p.reqs = { day: today, rep: Math.round((repToday(p, now) + rw.rep) * 100) / 100 };
    b.done = Math.min(1e6, int(b.done) + 1);
    b.last = req.tpl;
    p.stats.requests = Math.min(1e6, int(p.stats.requests) + 1);
    if (G.Park.Talk) G.Park.Talk.remark(p, "request", pk.id, { n: p.stats.requests }); // the partner (or the closest friend) is glad (talk.js)
    const next = draw(p, pk, b, i);
    if (next) b.slots[i] = next;
    else b.slots.splice(i, 1);
    if (G.Park.Seasons) G.Park.Seasons.note(p, "claim", 1, now);
    if (G.Park.Goals) G.Park.Goals.note(p, "claim", 1, now); // a park goal that asks for a request claimed
    return { ok: true, reward: rw, template: req.tpl, next: next || null };
  }

  /** The reroll state of a park today: { used, left, cost, free, max, ok, why } (cost = coins of the next reroll, 0 when it is the free one). */
  function rerollInfo(p, pk, now = Date.now()) {
    const b = board(pk),
      R = C().REROLL;
    const used = b && b.rerolls.day === dayIndex(now) ? int(b.rerolls.n) : 0;
    const freeN = R.free + stationOf(pk).rerolls; // the Trade Station gives its park more free rerolls
    const free = used < freeN;
    const cost = free ? 0 : R.costs[Math.min(R.costs.length - 1, used - freeN)];
    const info = { used, left: Math.max(0, R.max - used), cost, free, max: R.max, ok: true, why: "" };
    if (!b) return Object.assign(info, { ok: false, why: "There is no board here." });
    if (used >= R.max) return Object.assign(info, { ok: false, why: `The visitors have no more ideas today (${R.max} rerolls a day).` });
    if (!free && !E().can(p, cost)) return Object.assign(info, { ok: false, why: `A new idea costs ${cost} coins; you have ${Math.floor(p.coins)}.` });
    return info;
  }

  /** Can slot `i` be rerolled? A request that is done is claimed instead. → rerollInfo plus { ok, why } */
  function canReroll(p, pk, i, now) {
    const info = rerollInfo(p, pk, now);
    const b = board(pk);
    if (!info.ok) return info;
    if (!b.slots[i]) return Object.assign(info, { ok: false, why: "There is no request there." });
    if (b.slots[i].done || progress(p, pk, b.slots[i]).done) return Object.assign(info, { ok: false, why: "That request is done: claim it." });
    return info;
  }

  /** Replaces the request in slot `i` by a new one (the first reroll of a local day is free, the next ones cost coins). → { ok, why?, cost, next } */
  function reroll(p, pk, i, now = Date.now()) {
    const info = canReroll(p, pk, i, now);
    if (!info.ok) return info;
    const b = board(pk);
    const old = b.slots[i].tpl;
    const next = generate(p, pk, { day: int(p.day), slot: i, gen: b.gen, avoid: avoidOf(b, i), soft: [old, ...(b.last ? [b.last] : [])], cnt: b.cnt });
    if (!next) return { ok: false, why: "The visitors have no other idea right now.", cost: 0 };
    if (info.cost) E().add(p, "coins", -info.cost);
    b.rerolls = { day: dayIndex(now), n: info.used + 1 };
    b.gen = Math.min(1e9, b.gen + 1);
    b.day = int(p.day);
    b.slots[i] = next;
    return { ok: true, cost: info.cost, next };
  }

  // ---------------- what the screens show ----------------

  /** One request as text and numbers for the screens: { i, tpl, icon, title, detail, tier, tierName, state, have, need, frac, reward }. */
  function describe(p, pk, req, i = 0, now = Date.now(), c) {
    c = c || context(p, pk);
    const tpl = C().BY_ID[req.tpl],
      pr = progress(p, pk, req, c),
      tx = LOGIC[req.tpl].text(c, req);
    return {
      i,
      tpl: req.tpl,
      name: tpl.name,
      icon: tpl.icon,
      title: tx.title,
      detail: tx.detail,
      tier: tierOf(req),
      state: pr.done ? "ready" : "progress",
      have: pr.have,
      need: pr.need,
      frac: pr.done ? 1 : pr.frac,
      reward: rewardOf(p, req, now),
    };
  }

  /**
   * The state of a park's visitor board for the screens: { locked, why?, size, rank, slots: [describe], ready, done, reroll, rep: { today, cap } }.
   * A park without a Welcome Center shows why (and how much it costs).
   */
  function summary(p, pk, now = Date.now()) {
    const rank = rankOf(p);
    const out = { locked: false, why: "", size: boardSize(p, pk), rank, slots: [], ready: 0, done: 0, rep: { today: repToday(p, now), cap: C().REP_DAILY_CAP } };
    if (!hasWelcome(pk)) {
      const w = H().BUILDINGS.welcome;
      return Object.assign(out, { locked: true, why: `Visitors only leave requests where there is a Welcome Center. Build one in ${pk.name} (${w.cost} coins, one land slot).` });
    }
    const b = board(pk);
    if (!b) return Object.assign(out, { waiting: true, reroll: { ok: false, why: "The first requests are on their way." } });
    const c = context(p, pk);
    out.slots = b.slots.map((req, i) => describe(p, pk, req, i, now, c));
    out.ready = out.slots.filter((s) => s.state === "ready").length;
    out.done = b.done;
    out.reroll = rerollInfo(p, pk, now);
    return out;
  }

  /** How many requests wait to be claimed in a park (for the alert badge): done ones, latched or met right now. */
  function readyCount(p, pk) {
    const b = board(pk);
    if (!b || !hasWelcome(pk)) return 0;
    const c = context(p, pk);
    return b.slots.filter((req) => progress(p, pk, req, c).done).length;
  }
  /** Unclaimed requests across every park. */
  const readyTotal = (p) => p.parks.reduce((t, pk) => t + readyCount(p, pk), 0);

  // ---------------- checks (the dev lab and the tests share them) ----------------

  /** Is this request possible to do from the park as it stands (its template's own check, run again)? */
  function feasible(p, pk, req) {
    const c = context(p, pk);
    const L = LOGIC[req.tpl];
    return !!L && L.feasible(c, req.params);
  }
  /** Was this request already satisfied when it was made? (a request must never be: it would pay for nothing) */
  const freeAtStart = (p, pk, req) => {
    const fresh = Object.assign({}, req, { done: 0 });
    const c = context(p, pk);
    c.cnt = Object.assign({}, c.cnt);
    for (const k of Object.keys(req.base || {})) if (C().COUNTERS.includes(k)) c.cnt[k] = int(req.base[k]);
    return progress(p, pk, fresh, c).done;
  };

  /** A whole board for a park as a pure draw: `o` = { day, gen }. Nothing is saved. → [request] */
  function makeBoard(p, pk, o = {}) {
    const day = o.day != null ? o.day : int(p.day),
      size = boardSize(p, pk),
      slots = [];
    const cnt = {};
    for (let i = 0; i < size; i++) {
      const avoid = slots.map((s) => s.tpl);
      const req = generate(p, pk, { day, slot: i, gen: (o.gen || 0) + i, avoid, cnt });
      if (req) slots.push(req);
    }
    return slots;
  }

  // ---------------- the save ----------------

  const cleanBase = (src) => {
    const out = {};
    if (isObj(src)) for (const k of Object.keys(src).slice(0, 12)) if (/^[a-z]{1,10}$/.test(k)) out[k] = int(src[k], 0, 1e6);
    return out;
  };

  /** Repairs one park's board in place (or drops it): unknown or repeated templates, parameters out of range, too many slots. */
  function cleanBoard(pk, p) {
    const raw = pk.board;
    if (!isObj(raw) || !hasWelcome(pk)) {
      delete pk.board;
      return;
    }
    const seen = new Set(),
      slots = [];
    for (const s of (Array.isArray(raw.slots) ? raw.slots : []).slice(0, C().MAX_SLOTS)) {
      if (!isObj(s) || !LOGIC[s.tpl] || !C().BY_ID[s.tpl] || seen.has(s.tpl)) continue;
      const params = LOGIC[s.tpl].clean(isObj(s.params) ? s.params : {}, p);
      if (!params) continue;
      seen.add(s.tpl);
      const req = { tpl: s.tpl, seed: int(s.seed, 1, 2147483646) || 1, params, base: cleanBase(s.base), rk: clamp(int(s.rk, 1), 1, 5) };
      if (s.done) req.done = 1;
      slots.push(req);
    }
    const cnt = {};
    if (isObj(raw.cnt)) for (const k of C().COUNTERS) if (raw.cnt[k] > 0) cnt[k] = int(raw.cnt[k], 0, 1e6);
    const rr = isObj(raw.rerolls) ? raw.rerolls : {};
    pk.board = {
      day: int(raw.day, 0, 1e9),
      gen: int(raw.gen, 0, 1e9),
      slots,
      rerolls: { day: int(rr.day, 0, 1e7), n: clamp(int(rr.n), 0, C().REROLL.max) },
      done: int(raw.done, 0, 1e6),
      cnt,
      last: C().BY_ID[raw.last] ? raw.last : "",
    };
  }

  /** The requests part of a park read from storage, IN PLACE: every board and the shared daily reputation. Called by park.js sanitize. */
  function clean(p) {
    for (const pk of p.parks) cleanBoard(pk, p);
    const r = isObj(p.reqs) ? p.reqs : {};
    p.reqs = { day: int(r.day, 0, 1e7), rep: Math.round(num(r.rep, 0, C().REP_DAILY_CAP) * 100) / 100 };
  }

  return {
    LOGIC,
    clock,
    dayIndex,
    hasWelcome,
    sizeFor,
    board,
    context,
    generate,
    makeBoard,
    ensure,
    collect,
    note,
    progress,
    describe,
    summary,
    rewardOf,
    repToday,
    canClaim,
    claim,
    rerollInfo,
    canReroll,
    reroll,
    readyCount,
    readyTotal,
    feasible,
    freeAtStart,
    tierOf,
    clean,
    cleanBoard,
  };
})();
