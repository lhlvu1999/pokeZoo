/* ============ legends.js — Pokemon Park: legend trails and the guardians (design doc 9.3) ============
 * Pure rules, no DOM; every number and every trail is in legends-config.js; the screens are js/ui/park-legends-ui.js.
 *
 * A trail (one per biome, and a second one at rank 5 for five of them) has five steps:
 *   1 GATE         reputation rank and the biome's REGIONAL RESEARCH (share of its wild pool seen or owned), a park of that biome   -> start()
 *   2 RESTORATION  three objectives of the table: live ones are evaluated on the park and latched (the best value reached is kept), the
 *                  others count from the moment the trail was started (note / onDay / noteTrip, fed by the finish mapping and the park day)
 *   3 CLUES        CLUES.need fragments of different kinds, earned from what the walk reports (cluesOf): nothing is rolled
 *   4 ENCOUNTER    stage 2 unlocks a guardian expedition; the walk places the guardian at the landmark and touching it opens the TRUST scene
 *                  (createScene / choices / choose / settle): three rounds of choices, success at the threshold, a failure waits a day
 *   5 HABITAT      a Guardian shrine in the park, room for the guardian and park health Good or better: the guardian then moves in (collect -> arrive)
 *
 * What the save holds (park save version 17), `p.legends`:
 *   { trails: { <trail id>: { stage, started, day, base, clues, obj, tryDay, wait, done } }, done }
 *   stage   0 none, 1 started, 2 the guardian answers (steps 1 to 3 are done), 3 won its trust and waits at the edge of the park, 4 done
 *   started the moment the trail was started (ms)   day  the park day (`p.day`) it was started   base  starting values (`plant`: objects there already)
 *   clues   the clue kinds found (each once)        obj  per objective kind: the best live value, or the count since the start
 *   tryDay  the local day index of the last failed encounter (it answers again on a later day)   wait  the park day it began to wait
 *   done    the guardian lives with the player (stage 4)         done (root)  trails finished
 * and a resident of a guardian carries `legend: true` (from: 'legend'): it stays, it can rest in Storage, it never evolves, breeds or is released.
 *
 * Nothing is ever lost for good: a failed encounter keeps every step, a guardian that waited more than HABITAT.waitDays at the edge of the
 * park goes back to the quiet places (stage 2: it can be called again), a done trail without its resident is repaired once with a place in
 * Storage or on the waiting list (never a second copy), and two devices merge as the union of done trails and the best of every counter.
 */
G.Park = G.Park || {};
G.Park.Legends = (() => {
  const P = () => G.Park;
  const C = () => G.Park.LegendsConfig;
  const S = () => G.Park.Species;
  const H = () => G.Park.Habitats;
  const E = () => G.Park.Economy;
  const Dx = () => G.Park.Dex;
  const Dc = () => G.Park.Decor;
  const St = () => G.Park.Storage;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) => (Number.isFinite(+v) ? clamp(+v, 0, max) : d);
  const int = (v, d = 0, max = 1e9) => Math.floor(num(v, d, max));
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const PLACED = /^d\d+$/;
  const STAGE = () => C().STAGE;

  // ---------------- the tables ----------------

  const trails = () => C().TRAILS;
  const trailOf = (id) => C().BY_ID[id] || null;
  const byDex = (dex) => C().BY_DEX[+dex] || null;
  /** Is this species the guardian of a trail? (Only these can be a resident with `legend: true`.) */
  const isGuardian = (dex) => !!byDex(dex);
  /** Does this species guard that biome (its park is its home: never a guest, whatever its types)? */
  const guardsBiome = (dex, biome) => {
    const t = byDex(dex);
    return !!t && t.biome === biome;
  };
  const gname = (t) => S().name(t.dex);
  const biomeName = (id) => (P().Biomes.get(id) || { name: id }).name;
  const tierName = (t) => (t.tier === "mythical" ? "Mythical trail" : "Legend trail");
  const parkFor = (p, t) => p.parks.find((pk) => pk.biome === t.biome) || null;
  const rankOf = (p) => E().rank(p.rep);
  const objId = (o) => o.kind;
  const rowsOf = (t) => t.objectives;

  /** The local day index (the key of the cooldown): the visitor requests' clock, which the dev mode can move. */
  const today = (now = Date.now()) => {
    const R = P().Requests;
    if (R && R.dayIndex) return R.dayIndex(now);
    const d = new Date(now);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  };

  // ---------------- the state ----------------

  const blank = () => ({ trails: {}, done: 0 });
  const root = (p) => (isObj(p.legends) && isObj(p.legends.trails) ? p.legends : (p.legends = blank()));
  const rec = (p, id) => root(p).trails[id] || null;
  const stageOf = (p, id) => (rec(p, id) ? rec(p, id).stage : 0);
  const newRec = (p) => ({ stage: STAGE().started, started: Date.now(), day: int(p.day), base: {}, clues: [], obj: {}, tryDay: 0, wait: 0, done: false });
  const doneCount = (p) => trails().filter((t) => stageOf(p, t.id) >= STAGE().done).length;
  /** Has the player befriended this species as a guardian? (the Pokédex step and the marker) */
  const befriended = (p, dex) => {
    const t = byDex(dex);
    return !!t && stageOf(p, t.id) >= STAGE().done;
  };

  // ---------------- step 1: the gate ----------------

  /** The regional research of a biome: the share of its wild pool the player has seen or owned. → { seen, total, pct } */
  function regional(p, biome) {
    const pool = P().WildConfig.poolOf(biome);
    const dexes = pool ? [...new Set(pool.entries.map((e) => e.dex))] : [];
    const live = Dx().liveSet(p);
    const seen = dexes.filter((d) => Dx().stateOf(p, d, live) !== "unknown").length;
    return { seen, total: dexes.length, pct: dexes.length ? Math.floor((100 * seen) / dexes.length) : 0 };
  }
  const shareOf = (t) => (t.research != null ? t.research : C().RESEARCH_SHARE);

  /** The gate of a trail now: { ok, rank: { need, have, ok, name }, research: { seen, total, pct, need, ok }, park: { ok, name }, why } */
  function gate(p, t) {
    const have = rankOf(p),
      rg = regional(p, t.biome),
      pk = parkFor(p, t),
      need = Math.round(shareOf(t) * 100);
    const g = {
      rank: { need: t.rank, have, ok: have >= t.rank, name: E().rankName(t.rank) },
      research: Object.assign({ need, ok: rg.total > 0 && rg.seen * 100 >= need * rg.total }, rg),
      park: { ok: !!pk, name: biomeName(t.biome), id: pk ? pk.id : "" },
    };
    const why = [];
    if (!g.rank.ok) why.push(`Needs reputation rank ${t.rank} (${g.rank.name}); you are ${E().rankOf(p.rep)}.`);
    if (!g.park.ok) why.push(`Needs a ${g.park.name} park: the trail belongs to its land.`);
    if (!g.research.ok) why.push(`Needs ${need}% of the ${g.park.name} region studied (${rg.pct}% now: ${rg.seen} of ${rg.total} species seen or owned).`);
    return Object.assign(g, { ok: !why.length, why: why[0] || "", reasons: why });
  }

  // ---------------- step 2: the objectives ----------------

  /** Objects of these kinds that the player bought and placed in the park (the seeded scenery counts for nothing). */
  const placedOf = (pk, kinds) => (pk.decor || []).filter((d) => PLACED.test(d.id) && kinds.includes(d.kind)).length;

  /** The value of an objective on the park now (a live kind) or the stored counter (a counted kind). */
  function liveValue(p, t, row, st) {
    const pk = parkFor(p, t);
    const K = C().OBJECTIVE_KINDS[row.kind];
    if (!K.live) return int(st.obj[objId(row)]);
    if (!pk) return 0;
    switch (row.kind) {
      case "comfort":
        return H().health(p, pk).comfort;
      case "care":
        return H().health(p, pk).food;
      case "safety":
        return H().health(p, pk).safety;
      case "clean":
        return Math.floor(pk.habitats[pk.biome].clean);
      case "buildings":
        return H().things(pk); // buildings and extra zones (the main habitat's own slot, if the land policy gives it one, is not counted)
      case "plant":
        return Math.max(0, placedOf(pk, row.kinds) - int(st.base[objId(row)]));
      default:
        return 0;
    }
  }
  const needOf = (row) => (row.v != null ? row.v : row.n);

  /** One objective of a started trail: { id, kind, label, title, note, have, need, frac, done, live } (`have` is the best value reached). */
  function objective(p, t, row, st) {
    const K = C().OBJECTIVE_KINDS[row.kind],
      need = needOf(row);
    const have = Math.min(need, Math.max(int(st.obj[objId(row)]), K.live ? liveValue(p, t, row, st) : 0));
    return { id: objId(row), kind: row.kind, label: K.label, icon: K.icon, title: K.fmt(row), note: row.note || "", have, need, frac: need ? clamp(have / need, 0, 1) : 1, done: have >= need, live: !!K.live };
  }
  const objectives = (p, t, st = rec(p, t.id)) => (st ? rowsOf(t).map((row) => objective(p, t, row, st)) : rowsOf(t).map((row) => ({ id: objId(row), kind: row.kind, label: C().OBJECTIVE_KINDS[row.kind].label, icon: C().OBJECTIVE_KINDS[row.kind].icon, title: C().OBJECTIVE_KINDS[row.kind].fmt(row), note: row.note || "", have: 0, need: needOf(row), frac: 0, done: false, live: !!C().OBJECTIVE_KINDS[row.kind].live })));

  /** Latches the live objectives of a started trail (the best value is kept). → true if anything moved */
  function latch(p, t, st) {
    let moved = false;
    for (const row of rowsOf(t)) {
      if (!C().OBJECTIVE_KINDS[row.kind].live) continue;
      const v = Math.min(needOf(row), liveValue(p, t, row, st)),
        was = int(st.obj[objId(row)]);
      if (v > was) {
        st.obj[objId(row)] = v;
        moved = true;
      }
    }
    return moved;
  }

  // ---------------- step 3: the clues ----------------

  /** The clue state of a trail: { have, need, got: [kind id], kinds: [{ id, title, get, icon, got }] }. */
  function clues(p, t) {
    const st = rec(p, t.id),
      got = st ? st.clues : [];
    return { have: got.length, need: C().CLUES.need, got: got.slice(), kinds: C().CLUES.kinds.map((k) => Object.assign({}, k, { got: got.includes(k.id) })) };
  }
  const cluesDone = (p, t) => clues(p, t).have >= C().CLUES.need;

  /**
   * The clue kinds a finished walk earns (pure): `exp` is the expedition record, `result` what the walk reported, `ctx` = { weather (walk id),
   * newSight (species sighted that the park had never seen), rare (a caught species of a rare tier) }. Deterministic: the same trip, the same clues.
   */
  function cluesOf(exp, result, ctx) {
    const out = [];
    result = result || {};
    const obj = result.objectives || {},
      stats = result.stats || {};
    if (obj.sighting) out.push("sighting");
    if (obj.landmark) out.push("landmark");
    if ((Array.isArray(result.rescued) && result.rescued.length) || obj.rescue) out.push("rescue");
    if (ctx.rare) out.push("rare");
    if (int(stats.rests) >= 1 && C().ROUGH.includes(ctx.weather)) out.push("rough");
    if (obj.haul) out.push("haul");
    if (ctx.newSight) out.push("new");
    return out;
  }

  // ---------------- the habitat (step 5) ----------------

  const shrineId = (t) => C().SHRINE.idOf(t.biome);
  /** The habitat step of a trail: { ok, shrine, space, health, pk, need } — what the park lacks, each with its words. */
  function habitat(p, t) {
    const pk = parkFor(p, t);
    const out = { pk, shrine: { ok: false, text: "" }, space: { ok: false, text: "", used: 0, max: 0, need: S().get(t.dex).size }, health: { ok: false, text: "", have: 0, need: C().HABITAT.minHealth } };
    if (!pk) {
      const text = `Open a ${biomeName(t.biome)} park first.`;
      for (const k of ["shrine", "space", "health"]) out[k].text = text;
      return Object.assign(out, { ok: false, why: text });
    }
    out.shrine.ok = Dc().countOf(pk, shrineId(t)) >= 1;
    out.shrine.text = out.shrine.ok ? `The ${C().SHRINE.names[t.biome]} stands in ${pk.name}.` : `Place a ${C().SHRINE.names[t.biome]} in ${pk.name} (edit mode: Shop, Functional; rank ${C().SHRINE.rank}).`;
    const hl = H().health(p, pk),
      cap = hl.capacity;
    out.space.used = cap.used;
    out.space.max = cap.max;
    const room = P().canHouse(p, t.dex, pk.id, { skipGuests: true });
    out.space.ok = room.ok && p.residents.length < P().MAX_RESIDENTS;
    out.space.text = out.space.ok ? `${pk.name} has room for ${gname(t)} (${cap.used}/${cap.max} space used, it needs ${out.space.need}).` : room.ok ? "The parks are at the resident limit." : room.why;
    out.health.have = hl.overall;
    out.health.ok = hl.overall >= C().HABITAT.minHealth;
    out.health.text = out.health.ok ? `${pk.name} is ${hl.label} (${hl.overall}%).` : `${pk.name} needs health ${C().HABITAT.minHealth}% (Good) or better; it is ${hl.overall}%.`;
    const bad = ["shrine", "space", "health"].filter((k) => !out[k].ok);
    return Object.assign(out, { ok: !bad.length, why: bad.length ? out[bad[0]].text : "" });
  }

  // ---------------- the five steps, as the screens read them ----------------

  /** The five steps of a trail: [{ id, n, title, done, detail, frac }]. */
  function steps(p, t) {
    const st = rec(p, t.id),
      stage = st ? st.stage : 0;
    const g = gate(p, t),
      ob = objectives(p, t, st),
      cl = clues(p, t),
      hb = habitat(p, t);
    const obDone = ob.filter((o) => o.done).length;
    const started = stage >= STAGE().started;
    return [
      { id: "gate", n: 1, title: "Rank and research", done: started || g.ok, detail: g.ok || started ? `Rank ${t.rank} and ${g.research.need}% of the ${biomeName(t.biome)} region studied.` : g.why, frac: g.ok || started ? 1 : clamp(g.research.pct / Math.max(1, g.research.need), 0, 0.99) },
      { id: "restore", n: 2, title: "Restore the habitat", done: obDone === ob.length && started, detail: `${obDone} of ${ob.length} objectives`, frac: ob.length ? obDone / ob.length : 1 },
      { id: "clues", n: 3, title: "Find the clues", done: cl.have >= cl.need && started, detail: `${Math.min(cl.have, cl.need)} of ${cl.need} fragments`, frac: clamp(cl.have / cl.need, 0, 1) },
      { id: "answer", n: 4, title: "The guardian answers", done: stage >= STAGE().waiting, detail: stage >= STAGE().waiting ? `${gname(t)} trusts you.` : stage === STAGE().answers ? `${gname(t)} waits at the landmark of the trail.` : "Unlocks when steps 1 to 3 are done.", frac: stage >= STAGE().waiting ? 1 : 0 },
      { id: "habitat", n: 5, title: "A protected home", done: stage >= STAGE().done, detail: stage >= STAGE().done ? `${gname(t)} lives in the park.` : hb.ok ? "The shrine, the room and the park health are ready." : hb.why, frac: stage >= STAGE().done ? 1 : [hb.shrine, hb.space, hb.health].filter((x) => x.ok).length / 3 },
    ];
  }

  // ---------------- starting, collecting, arriving ----------------

  /** Can the trail be started now? → { ok, why } */
  function canStart(p, id) {
    const t = trailOf(id);
    if (!t) return { ok: false, why: "That trail does not exist." };
    if (stageOf(p, id) >= STAGE().started) return { ok: false, why: "The trail is already started." };
    const g = gate(p, t);
    return g.ok ? { ok: true } : { ok: false, why: g.why };
  }
  /** Starts a trail: the baselines are written and every counter starts at 0. → { ok, why? } */
  function start(p, id) {
    const c = canStart(p, id);
    if (!c.ok) return c;
    const t = trailOf(id),
      st = newRec(p);
    for (const row of rowsOf(t)) {
      st.obj[objId(row)] = 0;
      if (row.kind === "plant") st.base[objId(row)] = placedOf(parkFor(p, t), row.kinds);
    }
    root(p).trails[id] = st;
    latch(p, t, st);
    return { ok: true };
  }

  /** Are steps 1 to 3 done for a started trail? */
  function prepared(p, t, st) {
    return rowsOf(t).every((row) => Math.max(int(st.obj[objId(row)]), 0) >= needOf(row)) && st.clues.length >= C().CLUES.need;
  }

  let news = []; // what happened since the screen last asked: [{ k: 'unlocked' | 'arrived' | 'back', trail, ... }]
  /** What happened to the trails since the last call (the screens announce it once). */
  function takeNews() {
    const n = news;
    news = [];
    return n;
  }

  /**
   * Looks at every trail: latches the live objectives, unlocks "the guardian answers" when steps 1 to 3 are done, lets a guardian that waited
   * too long go back to the quiet places and moves a waiting guardian in when its habitat is ready (never during an expedition: the report
   * comes first). Called by commit and by the park tick. Never throws. → true if anything changed
   */
  function collect(p) {
    let changed = false;
    try {
      if (!p || !Array.isArray(p.parks)) return false;
      for (const t of trails()) {
        const st = rec(p, t.id);
        if (!st) continue;
        if (st.stage === STAGE().started) {
          if (latch(p, t, st)) changed = true;
          if (prepared(p, t, st)) {
            st.stage = STAGE().answers;
            news.push({ k: "unlocked", trail: t.id });
            changed = true;
          }
        } else if (st.stage === STAGE().waiting) {
          if (int(p.day) - int(st.wait) > C().HABITAT.waitDays) {
            st.stage = STAGE().answers;
            st.wait = 0;
            st.tryDay = 0;
            news.push({ k: "back", trail: t.id });
            changed = true;
          } else if (!p.expedition && habitat(p, t).ok) {
            const r = arrive(p, t.id);
            if (r.ok) changed = true;
          }
        }
      }
    } catch (e) {
      /* a trail problem never stops a save */
    }
    return changed;
  }

  /** Is the guardian of a trail anywhere in the account (a resident, Storage or the waiting list)? */
  function hasGuardian(p, dex) {
    return [...p.residents, ...(p.box || []), ...(p.pending || [])].some((r) => r.dex === dex && (r.legend || r.from === "legend"));
  }

  /** Can the guardian of a trail move in now? → { ok, why } */
  function canArrive(p, id) {
    const t = trailOf(id);
    if (!t) return { ok: false, why: "That trail does not exist." };
    if (stageOf(p, id) !== STAGE().waiting) return { ok: false, why: "The guardian is not waiting." };
    if (p.expedition) return { ok: false, why: "An expedition is underway." };
    const hb = habitat(p, t);
    return hb.ok ? { ok: true } : { ok: false, why: hb.why };
  }

  /**
   * The guardian moves in: a resident (`legend: true`, friendship HABITAT.friend, the trail's level) housed in the park of its biome without
   * counting as a guest, the rewards (reputation, research) and the Pokédex records, once. → { ok, why?, resident }
   */
  function arrive(p, id) {
    const c = canArrive(p, id);
    if (!c.ok) return c;
    const t = trailOf(id),
      st = rec(p, id),
      pk = parkFor(p, t);
    const r = P().addResident(p, t.dex, { seed: 1 + ((p.day * 7919 + t.dex) % 2147483645), lvl: t.lvl, friend: C().HABITAT.friend, from: "legend", park: pk.id, noRep: true, noDuty: true, legend: true });
    Dx().caught(p, t.dex, Date.now(), P().Biomes.get(pk.biome).region);
    st.stage = STAGE().done;
    st.done = true;
    st.wait = 0;
    root(p).done = doneCount(p);
    E().add(p, "rep", C().REWARD.rep);
    E().add(p, "rp", C().REWARD.rp[t.tier] || 0);
    news.push({ k: "arrived", trail: t.id, id: r.id });
    return { ok: true, resident: r };
  }

  /**
   * Gives a finished trail its guardian again when it is nowhere (a repair or a merge): a place in Storage when that has room, else on the waiting
   * list. Never a second copy. → the place ('storage' | 'waiting' | 'exists' | 'none')
   */
  function ensureGuardian(p, t, copy) {
    if (hasGuardian(p, t.dex)) return "exists";
    const pk = parkFor(p, t) || p.parks[0];
    const base = { dex: t.dex, lvl: t.lvl, seed: 1 + (t.dex % 2147483645), from: "legend", park: pk.id, legend: true, friend: C().HABITAT.friend };
    if (copy && S().has(+copy.dex)) {
      const rec2 = JSON.parse(JSON.stringify(copy));
      rec2.id = p.nextId++;
      rec2.job = null;
      rec2.park = pk.id;
      rec2.legend = true;
      rec2.from = "legend";
      p.box = p.box || [];
      p.box.push(Object.assign(rec2, { storedAt: Date.now() }));
      return "storage";
    }
    if (St().capacity(p).free > 0) {
      St().putNewcomer(p, base);
      return "storage";
    }
    if (p.pending.length < P().MAX_PENDING + 2) {
      p.pending.push(Object.assign({ id: p.nextId++ }, base));
      return "waiting";
    }
    return "none";
  }

  // ---------------- the presence of a guardian in its park ----------------

  /** The guardians that live in a park (residents of its own biome that are guardians). */
  const guardiansIn = (p, pk) => (p.residents || []).filter((r) => r.park === pk.id && r.legend && guardsBiome(r.dex, pk.biome));
  /**
   * What the guardians of a park add: { n, comfort, safety, weatherCut } or null when there is none. Comfort and safety are per guardian up to
   * PRESENCE.cap; the weather relief is the same for one or more.
   */
  function presence(p, pk) {
    const n = guardiansIn(p, pk).length;
    if (!n) return null;
    const V = C().PRESENCE;
    return { n, comfort: Math.min(V.cap.comfort, V.comfort * n), safety: Math.min(V.cap.safety, V.safety * n), weatherCut: Math.min(V.cap.weatherCut, V.weatherCut) };
  }

  // ---------------- events from the walk and from the park day ----------------

  /** The started trails of the biome of a park (the ones its trips and its days count for). */
  const activeFor = (p, pk) => trails().filter((t) => t.biome === pk.biome && stageOf(p, t.id) === STAGE().started);
  const bump = (st, kind, n) => {
    st.obj[kind] = Math.min(1e6, int(st.obj[kind]) + Math.floor(n));
  };

  /** Counts something that happened in the park of `parkId`: `kind` is one of LegendsConfig.COUNTERS. */
  function note(p, parkId, kind, n = 1) {
    if (!p || !C().COUNTERS.includes(kind) || !(n > 0)) return;
    const pk = p.parks.find((x) => x.id === parkId);
    if (!pk) return;
    for (const t of activeFor(p, pk)) if (rowsOf(t).some((r) => r.kind === kind)) bump(rec(p, t.id), kind, n);
  }
  /** One park day passed in a park whose health is `h` (park.js tick): a Thriving day counts for the trails that ask for it. */
  function onDay(p, pk, h) {
    if (!h || h.overall < 75) return;
    for (const t of activeFor(p, pk)) if (rowsOf(t).some((r) => r.kind === "thrive")) bump(rec(p, t.id), "thrive", 1);
  }

  /**
   * An expedition from a park came home (expedition.js finish): the trips, the weather, the routes, the camps and the gathering are counted for
   * the started trails of that park's biome, and the clues the walk earned are added (each kind once per trail). `info` = { stops, how, weather
   * (walk id), caught (the caught species) }. → { clues: [{ trail, kind }] } (what is new, for the report)
   */
  function noteTrip(p, exp, result, info) {
    const out = { clues: [] };
    try {
      const pk = p.parks.find((x) => x.id === exp.park);
      if (!pk || !result) return out;
      const stats = result.stats || {};
      const counts = info.how !== "exhausted" && info.stops >= 1;
      const wild = exp.wild || null;
      const tierOfDex = (d) => {
        const e = wild && Array.isArray(wild.pool) ? wild.pool.find((x) => x[0] === d) : null;
        return e ? e[3] : wild && wild.rare && wild.rare[0] === d ? wild.rare[1] : "";
      };
      const rare = (info.caught || []).some((d) => ["rare", "vrare"].includes(tierOfDex(d)));
      const ctx = { weather: info.weather, rare, newSight: info.newSight };
      const earned = cluesOf(exp, result, ctx);
      for (const t of activeFor(p, pk)) {
        const st = rec(p, t.id),
          has = (k) => rowsOf(t).some((r) => r.kind === k);
        if (counts) {
          if (has("trips")) bump(st, "trips", 1);
          if (has("weather")) {
            const row = rowsOf(t).find((r) => r.kind === "weather");
            if (row.w === info.weather) bump(st, "weather", 1);
          }
        }
        if (has("routes")) bump(st, "routes", int(stats.cleared, 0, 999));
        if (has("camps")) bump(st, "camps", int(stats.rests, 0, 999));
        if (has("gather")) bump(st, "gather", int(stats.gathers, 0, 999));
        for (const k of earned)
          if (!st.clues.includes(k) && st.clues.length < C().CLUES.kinds.length) {
            st.clues.push(k);
            out.clues.push({ trail: t.id, kind: k });
          }
      }
    } catch (e) {
      /* a count never stops a trip from coming home */
    }
    return out;
  }

  // ---------------- step 4: the expedition and the trust encounter ----------------

  /** May the guardian of this trail be answered from this park now? → { ok, why } (the cooldown is one local day) */
  function canAnswer(p, id, parkId, now = Date.now()) {
    const t = trailOf(id);
    if (!t) return { ok: false, why: "That trail does not exist." };
    const st = rec(p, id);
    if (!st || st.stage < STAGE().answers) return { ok: false, why: "The trail has steps left before the guardian answers." };
    if (st.stage > STAGE().answers) return { ok: false, why: `${gname(t)} already trusts you.` };
    const pk = p.parks.find((x) => x.id === parkId);
    if (!pk || pk.biome !== t.biome) return { ok: false, why: `${gname(t)} answers only on a trail that leaves from the ${biomeName(t.biome)} park.` };
    if (int(st.tryDay) && today(now) <= int(st.tryDay)) return { ok: false, why: `${gname(t)} watched you leave today. It will answer again tomorrow.`, cooldown: true };
    return { ok: true };
  }
  /** The guardian expeditions the player can start from a park: [{ trail, ok, why }] (stage 2 trails of its biome). */
  function answersFrom(p, parkId, now = Date.now()) {
    const pk = p.parks.find((x) => x.id === parkId);
    if (!pk) return [];
    return trails().filter((t) => t.biome === pk.biome && stageOf(p, t.id) === STAGE().answers).map((t) => Object.assign({ trail: t.id }, canAnswer(p, t.id, parkId, now)));
  }
  /** Cleans the record of an expedition's guardian: { trail, dex } for a trail that reached "the guardian answers" (a merge or an edit may have taken that back), else null. */
  function cleanRecord(x, p, pk) {
    if (!isObj(x)) return null;
    const t = trailOf(x.trail);
    if (!t || !pk || pk.biome !== t.biome || stageOf(p, t.id) < STAGE().answers) return null;
    return { trail: t.id, dex: t.dex };
  }
  /** What the walk is told: `rules.legend` of an expedition record (null for an ordinary trip). */
  function rulesOf(exp) {
    const t = exp && exp.legend ? trailOf(exp.legend.trail) : null;
    return t ? { active: true, guardian: { dex: t.dex, name: S().name(t.dex) } } : null;
  }

  /** The trust a scene starts with, and the threshold it must reach: both follow how well the first steps were done. */
  function startTrust(p, t) {
    return clamp(C().TRUST.start + C().TRUST.perClue * Math.min(clues(p, t).have, 99), 0, C().TRUST.max);
  }
  /** The threshold of a trail now: { value, parts: [{ v, text }] } (the base, less the clues and the park's progress, never outside floor..ceil). */
  function threshold(p, t) {
    const T = C().TRUST.threshold,
      parts = [{ v: T.base, text: "What a guardian asks of anyone" }];
    const cl = Math.min(clues(p, t).have, C().CLUES.kinds.length);
    if (cl) parts.push({ v: -T.perClue * cl, text: `Clues found (${cl})` });
    const pk = parkFor(p, t);
    if (pk) {
      const hl = H().health(p, pk);
      if (hl.overall >= 75) parts.push({ v: -T.thriving, text: `${pk.name} is Thriving` });
      if (Dc().countOf(pk, shrineId(t)) >= 1) parts.push({ v: -T.shrine, text: "The shrine is ready for it" });
    }
    const rg = regional(p, t.biome);
    if (rg.total && rg.seen / rg.total >= T.researchFrom) parts.push({ v: -T.research, text: `The region is well studied (${rg.pct}%)` });
    const raw = parts.reduce((s, x) => s + x.v, 0);
    return { value: clamp(raw, T.floor, T.ceil), raw, parts };
  }

  // -- the scene --
  const members = (p, exp) => exp.team.map((id) => P().find(p, id)).filter(Boolean);
  const staOf = (exp, r) => (exp.enc && exp.enc.sta ? exp.enc.sta[r.id] : r.stamina);
  const setSta = (exp, r, v) => {
    const n = Math.max(0, Math.round(v * 100) / 100);
    if (exp.enc && exp.enc.sta) exp.enc.sta[r.id] = n;
    else r.stamina = n;
  };
  const alive = (p, exp) => members(p, exp).filter((r) => staOf(exp, r) >= 1);
  const typesOf = (dex) => S().types(dex);

  /** The scene of the guardian the walk announced (`e` is the encounter payload with `legend: true`), saved in `exp.enc`. */
  function createScene(p, exp, e, bag, mem) {
    const t = trailOf(exp.legend && exp.legend.trail);
    if (!t) return null;
    const seed = 1 + Math.floor(P().rand(exp.seed, 13, e.wildId) * 2147483645);
    const th = threshold(p, t);
    const enc = {
      kind: "legend",
      trail: t.id,
      wildId: e.wildId,
      seed,
      dex: t.dex,
      lvl: t.lvl,
      round: 0,
      trust: startTrust(p, t),
      thresh: th.value,
      clues: Math.min(clues(p, t).have, C().CLUES.kinds.length),
      picks: [],
      offered: [],
      prev: "",
      items: [],
      over: null,
      msg: "",
      bag: { berries: Math.max(0, bag.berries | 0), balls: 0, tiers: P().Balls.fresh(0) },
      used: { berries: 0, balls: 0 },
      usedBalls: P().Balls.fresh(0),
      sta0: Object.fromEntries(mem.map((x) => [x.id, x.stamina])),
      sta: Object.fromEntries(mem.map((x) => [x.id, x.stamina])),
    };
    exp.enc = enc;
    enc.offered = offeredFor(p, exp);
    return enc;
  }

  /** The tone of the beat of round `i` of a trail. */
  const toneOf = (t, i) => t.tones[clamp(i, 0, t.tones.length - 1)];
  const beatOf = (t, i) => t.beats[clamp(i, 0, t.beats.length - 1)];

  /** Is it an item of the Bag the guardian's type fits? → the item id or '' (an item already offered in this scene is not offered twice). */
  function itemFor(p, enc) {
    for (const ty of typesOf(enc.dex)) {
      const id = C().ITEM_BY_TYPE[ty];
      if (id && int(p.items && p.items[id]) - enc.items.filter((x) => x === id).length > 0) return id;
    }
    return "";
  }

  /**
   * One choice of the scene as the player sees it: { id, name, text, ok, why, value, reasons: [{ v, text }], actor: id | 0, actorName, cost, gift }.
   * `value` is the trust it gives now: its own base, the beat's mood, the acting member's friendship and (the same choice twice) the habit.
   */
  function choiceInfo(p, exp, id) {
    const enc = exp.enc,
      T = C().TRUST,
      def = T.choices[id],
      t = trailOf(enc.trail);
    const info = { id, name: def.name, text: def.text, ok: true, why: "", value: 0, reasons: [], actor: 0, actorName: "", cost: { sta: def.sta || 0, berry: 0, item: "" }, role: def.role || "" };
    const add = (v, text) => {
      if (v) info.reasons.push({ v, text });
      return v;
    };
    let actor = null;
    if (def.role) {
      const crew = alive(p, exp).filter((r) => r.role === def.role);
      if (id === "strength") {
        const best = (r) => Math.max(...S().types(r.dex).map((ty) => G.Types.mult(ty, typesOf(enc.dex))));
        const adv = crew.filter((r) => G.Types.label(best(r)) === "super"); // a type the chart favours against the guardian
        if (!crew.length) return Object.assign(info, { ok: false, why: `Needs a ${def.role} with stamina left.` });
        if (!adv.length) return Object.assign(info, { ok: false, why: `${crew.map((r) => P().nameOf(r)).join(", ")} ${crew.length === 1 ? "has" : "have"} no type that favours the team against ${S().name(enc.dex)}.` });
        actor = adv.sort((a, b) => b.friend - a.friend || a.id - b.id)[0];
        info.value += add(def.base, `${P().nameOf(actor)} stands firm`);
        info.value += add(def.adv, `A type that favours the team against ${S().name(enc.dex)}`);
      } else {
        if (!crew.length) return Object.assign(info, { ok: false, why: `Needs a ${def.role} with stamina left.` });
        actor = crew.sort((a, b) => b.friend - a.friend || a.id - b.id)[0];
        info.value += add(def.base, `${P().nameOf(actor)}, your ${def.role}`);
      }
      info.actor = actor.id;
      info.actorName = P().nameOf(actor);
      const f = Math.min(T.friend.max, Math.floor(actor.friend / T.friend.per));
      info.value += add(f, `Friendship with ${P().nameOf(actor)}`);
    } else if (id === "offer") {
      const item = itemFor(p, enc);
      if (item) {
        info.cost.item = item;
        info.value += add(T.choices.offer.item, `${(G.ITEMS_NEEDED[item] || { name: item }).name}, a gift of its own kind`);
      } else if (int(enc.bag.berries) - int(enc.used.berries) > 0) {
        info.cost.berry = 1;
        info.value += add(T.choices.offer.berry, "A berry from the pack");
      } else return Object.assign(info, { ok: false, why: "No berries left and no evolution item of its type in the Bag." });
    } else info.value += add(def.base, "It always counts for a little");
    info.value += add(T.tones[toneOf(t, enc.round)][id] || 0, `It feels ${T.toneNames[toneOf(t, enc.round)]} now`);
    if (enc.prev === id && id !== "back") info.value += add(T.repeat, "The same thing twice: it notices a habit");
    info.value = Math.max(0, Math.round(info.value));
    return info;
  }

  /** All the choices of the scene right now (every kind, with the reason when one is closed). */
  const allChoices = (p, exp) => C().TRUST.order.map((id) => choiceInfo(p, exp, id));

  /** The cards of the round: the best available choice and then the others in an order fixed by the round's seed, `cards` in all. */
  function offeredFor(p, exp) {
    const enc = exp.enc,
      T = C().TRUST;
    const ok = allChoices(p, exp).filter((c) => c.ok && c.id !== "back");
    const order = (c) => P().rand(enc.seed, 700 + enc.round, T.order.indexOf(c.id));
    const best = ok.slice().sort((a, b) => b.value - a.value || T.order.indexOf(a.id) - T.order.indexOf(b.id))[0];
    const rest = ok.filter((c) => c !== best).sort((a, b) => order(a) - order(b));
    return (best ? [best, ...rest] : []).slice(0, T.cards).map((c) => c.id);
  }

  /** What the screen shows for the round: { round, rounds, tone, beat, cards: [info], closed: [info], back: info, trust, thresh } */
  function view(p, exp) {
    const enc = exp.enc,
      t = trailOf(enc.trail),
      all = allChoices(p, exp);
    const by = Object.fromEntries(all.map((c) => [c.id, c]));
    return {
      round: enc.round,
      rounds: C().TRUST.rounds,
      tone: toneOf(t, enc.round),
      beat: beatOf(t, enc.round),
      cards: enc.offered.map((id) => by[id]).filter(Boolean),
      closed: all.filter((c) => !c.ok && !enc.offered.includes(c.id)),
      back: by.back,
      trust: enc.trust,
      thresh: enc.thresh,
    };
  }

  const REPLY = {
    calm: "Its breathing slows. It has heard you.",
    read: "It tilts its head: you understood something true about it.",
    soothe: "Something old and tight in it loosens.",
    strength: "It meets your stance and does not look away.",
    offer: "It sniffs the gift, and does not refuse it.",
    back: "You give it room. It notices.",
  };

  /**
   * Plays one choice: its trust, the stamina or the gift it costs, the next round (or the end: `over` is 'won' at the threshold, else 'rest').
   * A failed encounter takes nothing: the gifts offered are given back. → { ok, msg, events, over }
   */
  function choose(p, exp, id) {
    const enc = exp.enc;
    if (!enc || enc.kind !== "legend") return { ok: false, msg: "There is no guardian here.", events: [], over: null };
    if (enc.over) return { ok: false, msg: "The encounter is over.", events: [], over: enc.over };
    if (id !== "back" && !enc.offered.includes(id)) return { ok: false, msg: "It is not one of the choices this round.", events: [], over: null };
    const c = choiceInfo(p, exp, id);
    if (!c.ok) return { ok: false, msg: c.why, events: [], over: null };
    const t = trailOf(enc.trail);
    const before = enc.trust;
    enc.trust = clamp(enc.trust + c.value, 0, C().TRUST.max);
    if (c.actor) {
      const r = P().find(p, c.actor);
      if (r && c.cost.sta) setSta(exp, r, staOf(exp, r) - c.cost.sta);
    }
    if (c.cost.berry) {
      enc.bag.berries = Math.max(0, enc.bag.berries - 1);
      enc.used.berries = int(enc.used.berries) + 1;
    }
    if (c.cost.item) enc.items.push(c.cost.item);
    enc.picks.push({ id, v: c.value, actor: c.actor, r: enc.round });
    enc.prev = id;
    enc.round++;
    const events = [{ t: c.value >= 0 ? "trust-up" : "trust-down", v: enc.trust - before }];
    let msg = REPLY[id] || "";
    if (enc.round >= C().TRUST.rounds) {
      enc.over = enc.trust >= enc.thresh ? "won" : "rest";
      if (enc.over === "rest") {
        // Nothing is lost on a failure: the berries and the items offered stay with the player.
        enc.bag.berries += int(enc.used.berries);
        enc.used.berries = 0;
        enc.items = [];
        msg = `${msg} ${C().TRUST.failLine}`;
      } else msg = `${msg} ${C().TRUST.winLine}`;
      enc.offered = [];
    } else enc.offered = offeredFor(p, exp);
    enc.msg = msg.trim();
    return { ok: true, msg: enc.msg, events, over: enc.over, gained: enc.trust - before, thought: gname(t) };
  }

  /**
   * Writes the end of a scene into the trail (called once by the host when the scene is closed, and by a recall that finds it over): a win
   * moves the trail to stage 3 (the guardian waits at the edge of the park) and spends the items offered; a failure starts the one-day wait.
   * → { won, trail } or null
   */
  function settle(p, exp, now = Date.now()) {
    const enc = exp && exp.enc;
    if (!enc || enc.kind !== "legend" || !enc.over || enc.settled) return null;
    enc.settled = 1;
    const st = rec(p, enc.trail);
    if (!st) return null;
    if (enc.over === "won") {
      if (st.stage === STAGE().answers) {
        st.stage = STAGE().waiting;
        st.wait = int(p.day);
        st.tryDay = 0;
      }
      p.items = p.items || {};
      for (const id of enc.items) {
        p.items[id] = Math.max(0, int(p.items[id]) - 1);
        if (!p.items[id]) delete p.items[id];
      }
      enc.items = [];
    } else st.tryDay = today(now);
    return { won: enc.over === "won", trail: enc.trail };
  }

  /** The walk is told this when the scene is over: { outcome, suppliesUsed, staminaCost } (the host adds the park's names for it). */
  function sceneResult(enc) {
    const res = { outcome: enc.over === "won" ? "calmed" : "left", suppliesUsed: { berries: int(enc.used.berries), balls: 0 }, staminaCost: {}, legend: { ok: enc.over === "won" } };
    for (const id of Object.keys(enc.sta0)) res.staminaCost[id] = Math.max(0, Math.round((enc.sta0[id] - enc.sta[id]) * 100) / 100);
    return res;
  }

  /** The scene read back from a save: every field checked against the tables. → the scene or null */
  function cleanScene(x, out, run) {
    if (!isObj(x) || x.kind !== "legend" || !out.legend || !run || run.mode !== "encounter" || !run.enc || +x.wildId !== run.enc.wildId) return null;
    const t = trailOf(out.legend.trail);
    if (!t || x.trail !== t.id) return null;
    const T = C().TRUST;
    const sta = (src) => Object.fromEntries(out.team.map((id) => [id, Math.round(num(isObj(src) ? src[id] : 0, 0, P().MAX_STAMINA) * 100) / 100]));
    const picks = (Array.isArray(x.picks) ? x.picks : []).filter((k) => isObj(k) && T.choices[k.id]).slice(0, T.rounds).map((k, i) => ({ id: k.id, v: int(k.v, 0, 100), actor: out.team.includes(+k.actor) ? +k.actor : 0, r: i }));
    const over = ["won", "rest"].includes(x.over) ? x.over : null;
    const round = clamp(picks.length, 0, T.rounds);
    return {
      kind: "legend",
      trail: t.id,
      wildId: int(x.wildId, 0, 999),
      seed: Math.floor(num(x.seed, 1, 2147483646)) || 1,
      dex: t.dex,
      lvl: t.lvl,
      round,
      trust: clamp(int(x.trust, 0, T.max), 0, T.max),
      thresh: clamp(int(x.thresh, T.threshold.floor, 100), T.threshold.floor, 100),
      clues: clamp(int(x.clues, 0, 99), 0, C().CLUES.kinds.length),
      picks,
      offered: (Array.isArray(x.offered) ? x.offered : []).filter((id, i, a) => T.choices[id] && id !== "back" && a.indexOf(id) === i).slice(0, T.cards),
      prev: picks.length ? picks[picks.length - 1].id : "",
      items: (Array.isArray(x.items) ? x.items : []).filter((id) => G.ITEMS_NEEDED[id]).slice(0, T.rounds),
      over: over && round >= T.rounds ? over : null,
      msg: String(x.msg || "").slice(0, 200),
      settled: x.settled ? 1 : 0,
      bag: { berries: int(isObj(x.bag) && x.bag.berries, 0, 999), balls: 0, tiers: P().Balls.fresh(0) },
      used: { berries: int(isObj(x.used) && x.used.berries, 0, 999), balls: 0 },
      usedBalls: P().Balls.fresh(0),
      sta0: sta(x.sta0),
      sta: sta(x.sta),
    };
  }

  // ---------------------------------------- what the screens show ----------------------------------------

  /**
   * One trail as a card: { id, biome, biomeName, name, tier, tierName, rank, dex, guardian, types, state, why, steps, objectives, clues, gate, habitat,
   * story, stage, cooldown, canStart, canAnswer, stays }. `state`: 'locked' | 'available' | 'progress' | 'answers' | 'waiting' | 'done'.
   */
  function card(p, t, now = Date.now()) {
    const st = rec(p, t.id),
      stage = st ? st.stage : 0;
    const g = gate(p, t),
      pk = parkFor(p, t);
    let state = "locked";
    if (stage >= STAGE().done) state = "done";
    else if (stage === STAGE().waiting) state = "waiting";
    else if (stage === STAGE().answers) state = "answers";
    else if (stage === STAGE().started) state = "progress";
    else if (g.ok) state = "available";
    const ans = pk ? canAnswer(p, t.id, pk.id, now) : { ok: false, why: "" };
    return {
      id: t.id,
      biome: t.biome,
      biomeName: biomeName(t.biome),
      name: t.name,
      tier: t.tier,
      tierName: tierName(t),
      rank: t.rank,
      dex: t.dex,
      guardian: gname(t),
      types: typesOf(t.dex),
      state,
      stage,
      why: state === "locked" ? g.why : "",
      gate: g,
      steps: steps(p, t),
      objectives: objectives(p, t, st),
      clues: clues(p, t),
      habitat: habitat(p, t),
      story: t.story,
      stays: t.stays,
      parkId: pk ? pk.id : "",
      canStart: state === "available",
      canAnswer: ans.ok && state === "answers",
      answerWhy: state === "answers" ? ans.why : "",
      cooldown: !!ans.cooldown,
      threshold: state === "answers" || state === "progress" ? threshold(p, t).value : 0,
      waitLeft: state === "waiting" ? Math.max(0, C().HABITAT.waitDays - (int(p.day) - int(st.wait))) : 0,
    };
  }
  /** Every trail as cards, grouped by biome wave: { cards, waves: [{ group, title, biomes: [{ biome, name, cards }] }], done, total, ready, answers }. */
  function summary(p, now = Date.now()) {
    const cards = trails().map((t) => card(p, t, now));
    const order = C().BIOME_ORDER;
    const WAVES = [
      ["starter", "Starter biomes", order.slice(0, 4)],
      ["advanced", "Advanced biomes", order.slice(4, 6)],
      ["new", "New biomes", order.slice(6)],
    ];
    const waves = WAVES.map(([group, title, ids]) => ({ group, title, biomes: ids.map((b) => ({ biome: b, name: biomeName(b), cards: cards.filter((c) => c.biome === b) })) }));
    return {
      cards,
      waves,
      done: cards.filter((c) => c.state === "done").length,
      total: cards.length,
      answers: cards.filter((c) => c.canAnswer).length,
      available: cards.filter((c) => c.state === "available").length,
      waiting: cards.filter((c) => c.state === "waiting").length,
    };
  }
  /**
   * A short fingerprint of what a trail shows the player, WITHOUT evaluating the park (the bar's alert compares it with the one of the last look,
   * on every redraw): 'locked' | 'available' for a trail not started, else "stage:objectives done:clues found".
   */
  function signature(p, t) {
    const st = rec(p, t.id);
    if (!st) return gate(p, t).ok ? "available" : "locked";
    return `${st.stage}:${rowsOf(t).filter((row) => int(st.obj[objId(row)]) >= needOf(row)).length}:${st.clues.length}`;
  }
  /** Trails whose guardian can be answered right now (the alert badge). */
  const answersReady = (p, now) => trails().filter((t) => stageOf(p, t.id) === STAGE().answers && (parkFor(p, t) ? canAnswer(p, t.id, parkFor(p, t).id, now).ok : false)).length;

  // ---------------------------------------- checks (the dev lab and the tests share them) ----------------------------------------

  /** Everything wrong with the tables, as a list of sentences (empty when the tables are sound). Needs the whole park loaded. */
  function checkTable() {
    const bad = [],
      L = C().LIMITS;
    const ids = new Set(),
      dexes = new Set();
    const biomes = P().Biomes.LIST.map((b) => b.id);
    for (const t of trails()) {
      const w = (m) => bad.push(`${t.id}: ${m}`);
      if (!/^[a-z]+-[a-z]+$/.test(t.id) || ids.has(t.id)) w("bad or repeated id");
      ids.add(t.id);
      const d = G.DEX_BY[t.dex];
      if (!d) w("the species does not exist");
      else {
        if (!d.leg) w("the species is not legendary or mythical");
        if (!G.SPRITE_META || !G.SPRITE_META[t.dex]) w("the species has no sprites");
        if (P().Biomes.LIST.some((b) => (P().WildConfig.poolOf(b.id) || { entries: [] }).entries.some((e) => e.dex === t.dex))) w("the species is in a wild pool");
      }
      if (dexes.has(t.dex)) w("the guardian is used by another trail");
      dexes.add(t.dex);
      if (!biomes.includes(t.biome) || !P().Biomes.isOpen(t.biome)) w("the biome is not an open biome");
      if (!["legend", "mythical"].includes(t.tier)) w("unknown tier");
      if (!(t.rank >= 4 && t.rank <= 5) || (t.tier === "mythical" ? t.rank !== 5 : t.rank !== 4)) w("rank out of the design (4 for a legend trail, 5 for a mythical one)");
      if (!(t.lvl >= 30 && t.lvl <= 60)) w("level out of range");
      if (!(shareOf(t) >= 0.2 && shareOf(t) <= 0.8)) w("regional research share out of range");
      if (!t.name || t.name.length > L.name) w("name length");
      if (!Array.isArray(t.story) || t.story.length !== 3 || t.story.some((s) => !s || s.length > L.story)) w("the story must be three paragraphs within the limit");
      if (!Array.isArray(t.beats) || t.beats.length !== C().TRUST.rounds || t.beats.some((s) => !s || s.length > L.beat)) w("one beat per round within the limit");
      if (!Array.isArray(t.tones) || t.tones.length !== C().TRUST.rounds || t.tones.some((x) => !C().TRUST.tones[x])) w("one known tone per round");
      if (!t.stays || t.stays.length > L.stays) w("the arrival line");
      if (!Array.isArray(t.objectives) || t.objectives.length !== 3) w("three objectives");
      else {
        const kinds = new Set();
        for (const o of t.objectives) {
          const K = C().OBJECTIVE_KINDS[o.kind];
          if (!K || kinds.has(o.kind)) {
            w(`objective kind ${o.kind}: unknown or repeated`);
            continue;
          }
          kinds.add(o.kind);
          if (o.note && o.note.length > L.note) w(`objective ${o.kind}: note length`);
          for (const m of feasibleProblems(t, o)) w(`objective ${o.kind}: ${m}`);
        }
      }
    }
    for (const b of biomes) if (!trails().some((t) => t.biome === b && t.tier === "legend")) bad.push(`${b}: no legend trail`);
    for (const [ty, it] of Object.entries(C().ITEM_BY_TYPE)) if (!G.ITEMS_NEEDED[it]) bad.push(`item of type ${ty}: ${it} is not an evolution item`);
    if (!(C().CLUES.need >= 1 && C().CLUES.need < C().CLUES.kinds.length)) bad.push("clues: need must be less than the number of kinds");
    return bad;
  }

  /** Why one objective row could not be done in a park of the trail's biome (empty when it can). */
  function feasibleProblems(t, o) {
    const bad = [],
      K = C().OBJECTIVE_KINDS[o.kind],
      bio = P().Biomes.get(t.biome);
    const n = needOf(o);
    if (!(n > 0)) bad.push("needs a positive number");
    if (o.kind === "comfort" || o.kind === "care" || o.kind === "safety") {
      if (!(o.v >= 40 && o.v <= 90)) bad.push("value outside what decoration can reach");
    }
    if (o.kind === "clean" && !(o.v >= 50 && o.v <= 95)) bad.push("cleanliness out of reach");
    if (o.kind === "buildings") {
      const land = bio.land + G.Park.SizeConfig.at(t.biome, 0).land;
      if (!(o.n <= G.Park.LandPolicy.things(land) && o.n <= Object.keys(H().BUILDINGS).length)) bad.push("more buildings than the land holds");
    }
    if (o.kind === "plant") {
      const items = (o.kinds || []).map((k) => Dc().item(k));
      if (!items.length || items.some((it) => !it)) bad.push("unknown plant kind");
      else {
        const sold = items.filter((it) => it.biomes.includes(t.biome) && it.rank <= t.rank);
        if (sold.length !== items.length) bad.push("a plant kind that the biome does not sell");
        const room = sold.reduce((s, it) => s + it.max, 0);
        if (room < o.n) bad.push("more objects than the kinds allow");
        const slots = Math.max(...sold.map((it) => it.slots), 0) * o.n;
        if (slots > Dc().capacityOf(t.rank, null)) bad.push("more slots than the decoration capacity");
      }
    }
    if (o.kind === "weather") {
      const walk = bio.weather.map((w) => G.Park.ExploreHost.weatherFor(w.id));
      if (!walk.includes(o.w)) bad.push(`the ${bio.name} park never has ${o.w} weather`);
    }
    if (K && K.count && !C().COUNTERS.includes(K.count)) bad.push("an unknown counter");
    if (["trips", "routes", "camps", "gather", "thrive", "weather"].includes(o.kind) && n > 200) bad.push("count is too large");
    return bad;
  }

  // ---------------------------------------- the save ----------------------------------------

  const cleanNums = (src, keys) => {
    const out = {};
    if (isObj(src)) for (const k of keys) if (src[k] != null && Number.isFinite(+src[k])) out[k] = int(src[k], 0, 1e6);
    return out;
  };

  /**
   * Repairs the legends of a save, IN PLACE (park.js sanitize, after the residents, the waiting list and Storage): unknown trails are dropped,
   * stages are held to what the tables allow, clues are unique, counters are whole and bounded; a finished trail whose guardian is nowhere is
   * given a place in Storage or on the waiting list once, and a guardian that is somewhere finishes its trail (never a second copy).
   */
  function clean(p) {
    const src = isObj(p.legends) && isObj(p.legends.trails) ? p.legends.trails : {};
    const out = blank();
    const kindIds = C().CLUES.kinds.map((k) => k.id);
    for (const t of trails()) {
      const raw = src[t.id];
      if (!isObj(raw)) continue;
      // A stage outside 0..4 is garbage, never a finished trail: it is taken as a started one (a guardian is only given for a real stage 4).
      const rs = Number(raw.stage);
      let stage = Number.isInteger(rs) && rs >= 0 && rs <= 4 ? rs : rs > 4 ? STAGE().started : 0;
      if (raw.done === true && stage < STAGE().done) stage = STAGE().done;
      if (stage === STAGE().none) continue;
      const keys = rowsOf(t).map(objId);
      const st = {
        stage,
        started: num(raw.started, 0, 4e12),
        day: int(raw.day, 0, 1e9),
        base: cleanNums(raw.base, rowsOf(t).filter((r) => r.kind === "plant").map(objId)),
        clues: (Array.isArray(raw.clues) ? raw.clues : []).filter((k, i, a) => kindIds.includes(k) && a.indexOf(k) === i).slice(0, kindIds.length),
        obj: cleanNums(raw.obj, keys),
        tryDay: int(raw.tryDay, 0, 1e7),
        wait: int(raw.wait, 0, 1e9),
        done: stage >= STAGE().done,
      };
      for (const row of rowsOf(t)) if (st.obj[objId(row)] == null) st.obj[objId(row)] = 0;
      if (stage >= STAGE().answers && stage < STAGE().done && !prepared(p, t, st)) st.stage = STAGE().started;
      if (st.stage !== STAGE().waiting) st.wait = 0;
      out.trails[t.id] = st;
    }
    p.legends = out;
    for (const t of trails()) {
      const st = out.trails[t.id];
      if (st && st.stage >= STAGE().done) ensureGuardian(p, t);
      else if (hasGuardian(p, t.dex)) {
        // A guardian lives with the player, so the trail is done (a merged copy that finished it first).
        const was = st || { stage: 0, started: 0, day: 0, base: {}, clues: [], obj: {}, tryDay: 0, wait: 0, done: false };
        for (const row of rowsOf(t)) if (was.obj[objId(row)] == null) was.obj[objId(row)] = 0;
        Object.assign(was, { stage: STAGE().done, done: true, wait: 0 });
        out.trails[t.id] = was;
      }
    }
    out.done = doneCount(p);
    return out;
  }

  /**
   * The park section is merged whole by its revision (db.js); so that no device undoes a trail, the winner takes from the loser the union of the
   * finished trails and the highest stage, the union of the clues and the best of every counter; a finished trail brings its guardian with it
   * (a place in the winner's Storage, never a second copy). Both copies are plain data; the winner is changed in place.
   * → { trails, guardians } (what came over)
   */
  function mergeInto(win, lose) {
    const out = { trails: 0, guardians: 0 };
    if (!isObj(win) || !isObj(lose) || !isObj(lose.legends) || !isObj(lose.legends.trails)) return out;
    const wr = isObj(win.legends) && isObj(win.legends.trails) ? win.legends : (win.legends = blank());
    for (const t of trails()) {
      const l = lose.legends.trails[t.id];
      if (!isObj(l)) continue;
      const w = wr.trails[t.id];
      const lstage = clamp(int(l.stage, 0, 4), 0, 4);
      if (!isObj(w)) {
        if (lstage >= 1) {
          wr.trails[t.id] = JSON.parse(JSON.stringify(l));
          out.trails++;
        }
      } else {
        const wstage = clamp(int(w.stage, 0, 4), 0, 4);
        if (lstage > wstage) {
          w.stage = lstage;
          w.tryDay = l.tryDay;
          w.wait = l.wait;
          out.trails++;
        }
        w.clues = [...new Set([...(Array.isArray(w.clues) ? w.clues : []), ...(Array.isArray(l.clues) ? l.clues : [])])];
        w.obj = isObj(w.obj) ? w.obj : {};
        for (const k of Object.keys(isObj(l.obj) ? l.obj : {})) w.obj[k] = Math.max(int(w.obj[k]), int(l.obj[k]));
        w.base = isObj(w.base) ? w.base : {};
        for (const k of Object.keys(isObj(l.base) ? l.base : {})) if (w.base[k] == null) w.base[k] = l.base[k];
        w.started = Math.min(num(w.started, 4e12, 4e12) || 4e12, num(l.started, 4e12, 4e12) || 4e12);
        w.done = int(w.stage) >= 4;
      }
      const m = wr.trails[t.id];
      if (m && int(m.stage) >= STAGE().done) {
        // The guardian lives in the loser's copy: it comes over as a record in the winner's Storage (a fresh id), unless the winner has it.
        const there = [...(lose.residents || []), ...(lose.box || []), ...(lose.pending || [])].find((r) => r && r.dex === t.dex && (r.legend || r.from === "legend"));
        const have = [...(win.residents || []), ...(win.box || []), ...(win.pending || [])].some((r) => r && r.dex === t.dex && (r.legend || r.from === "legend"));
        if (!have && there && S().has(+there.dex)) {
          win.box = Array.isArray(win.box) ? win.box : [];
          const copy = JSON.parse(JSON.stringify(there));
          copy.id = Math.max(int(win.nextId, 1, 1e6), ...[...(win.residents || []), ...(win.box || []), ...(win.pending || []), ...(win.eggs || [])].map((r) => int(r && r.id) + 1), 1);
          win.nextId = copy.id + 1;
          copy.job = null;
          copy.legend = true;
          copy.from = "legend";
          copy.storedAt = Date.now();
          win.box.push(copy);
          out.guardians++;
        }
      }
    }
    wr.done = trails().filter((t) => wr.trails[t.id] && int(wr.trails[t.id].stage) >= STAGE().done).length;
    return out;
  }

  return {
    trails,
    trailOf,
    byDex,
    isGuardian,
    guardsBiome,
    blank,
    root,
    rec,
    stageOf,
    doneCount,
    befriended,
    regional,
    gate,
    objectives,
    objective,
    clues,
    cluesOf,
    habitat,
    steps,
    canStart,
    start,
    collect,
    takeNews,
    hasGuardian,
    canArrive,
    arrive,
    ensureGuardian,
    guardiansIn,
    presence,
    note,
    onDay,
    noteTrip,
    canAnswer,
    answersFrom,
    cleanRecord,
    rulesOf,
    startTrust,
    threshold,
    createScene,
    choiceInfo,
    allChoices,
    offeredFor,
    view,
    choose,
    settle,
    sceneResult,
    cleanScene,
    card,
    summary,
    answersReady,
    signature,
    checkTable,
    feasibleProblems,
    clean,
    mergeInto,
    toneOf,
    beatOf,
    today,
    tierName,
    parkFor,
    prepared,
  };
})();
