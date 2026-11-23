/* ============ dex.js — Pokemon Park: the Pokédex rules ============
 * Design doc section 9.4. Pure functions over the park state (tables and numbers: js/park/dex-config.js; screens:
 * js/ui/park-dex-ui.js). Three discovery states per species of G.DEX:
 *
 *   unknown  nothing but the number, a silhouette and a HINT where to look (hintOf)
 *   seen     p.seen[dex]: name, types, habitats, rarity, where it was seen
 *   owned    p.caught[dex] (or a resident / newcomer of that species): the full entry
 *
 * What the save holds (version 7), next to the flags `seen`, `caught` (never cleared: a species stays discovered after
 * it is released or evolves) and the counters that already existed (`ko`, `conserve.species`):
 *   p.dex[dex] = { seen, own, where, caught, evolved, hatched, bond, ms, shiny, shinyAt, shinySrc }
 *     seen / own  first time seen / first time owned (ms, 0 = unknown date)   where  region id or 'park' of the first sighting
 *     caught      Pokémon of it welcomed (a start, a catch)                   evolved  times one of them evolved
 *     bond        the best friendship any of them reached                     ms       milestone ids already paid (dex-config.js)
 *     shiny       shinies of it caught or hatched in a park (version 14)      shinyAt  the first time, shinySrc 'wild' | 'egg' (its source)
 *                 (the three shiny fields exist only once a shiny was caught: the save stays small)
 * Everything else (hints, the family, filters, progress, the generation figures) is derived, never saved.
 *
 * The milestones pay research / reputation once per species and step (collect); they are checked on every commit.
 * A save from before the Pokédex (version < 7) is credited without a payout: what was already done counts as done.
 */
G.Park = G.Park || {};
G.Park.Dex = (() => {
  const S = () => G.Park.Species,
    E = () => G.Park.Economy,
    Bi = () => G.Park.Biomes,
    C = () => G.Park.DexConfig;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) =>
    Number.isFinite(+v) ? clamp(+v, 0, max) : d;
  const MS_IDS = () => C().MILESTONES.map((m) => m.id);
  const validWhere = (w) =>
    typeof w === "string" && (w === C().WHERE_PARK || !!Bi().REGIONS[w]);

  const total = () => G.DEX.length;

  // ---------------- recording (the hooks the other rules call) ----------------

  const blank = () => ({
    seen: 0,
    own: 0,
    where: "",
    caught: 0,
    evolved: 0,
    hatched: 0,
    bond: 0,
    ms: [],
  });
  /** The record of a species (made on first use). */
  function rec(p, dex) {
    return p.dex[dex] || (p.dex[dex] = blank());
  }
  /** A species was sighted (an encounter, a sighting of the walk, a rescue): remembered with the first time and place. */
  function seen(p, dex, where = "", now = Date.now()) {
    dex = +dex;
    if (!S().has(dex)) return;
    p.seen[dex] = 1;
    const r = rec(p, dex);
    if (!r.seen) r.seen = now;
    if (!r.where && validWhere(where)) r.where = where;
  }
  /** A Pokémon of the species lives in a park (or waits for one): the species is owned from now on, for good. */
  function own(p, dex, now = Date.now(), where = "") {
    seen(p, dex, where, now);
    p.caught[dex] = 1;
    const r = rec(p, dex);
    if (!r.own) r.own = now;
  }
  /** One more Pokémon was welcomed (the starting roster, an expedition catch): owned, and counted. */
  function caught(p, dex, now = Date.now(), where = "") {
    own(p, dex, now, where);
    const r = rec(p, dex);
    r.caught = Math.min(999, r.caught + 1);
  }
  /** A Pokémon of the species hatched from an egg (the Nursery): owned and counted as welcomed, and as hatched (the 'hatched' step). */
  function hatched(p, dex, now = Date.now(), where = "") {
    caught(p, dex, now, where || C().WHERE_PARK);
    const r = rec(p, dex);
    r.hatched = Math.min(999, r.hatched + 1);
  }
  /** A SHINY of the species joined a park (caught in the wild or hatched from an egg): counted, with the first date and its source. */
  function shiny(p, dex, src = "wild", now = Date.now()) {
    dex = +dex;
    if (!S().has(dex)) return;
    own(p, dex, now);
    const r = rec(p, dex);
    r.shiny = Math.min(999, (r.shiny || 0) + 1);
    if (!r.shinyAt) {
      r.shinyAt = now;
      r.shinySrc = src === "egg" ? "egg" : "wild";
    }
  }
  /** `from` evolved into `to`: the new form is owned, the old one stays discovered, the evolution is counted. */
  function evolved(p, from, to, now = Date.now()) {
    seen(p, from, "", now);
    const r = rec(p, from);
    r.evolved = Math.min(999, r.evolved + 1);
    own(p, to, now);
  }

  // ---------------- state of a species ----------------

  /** Species of the Pokémon that live in a park, sit in Storage or wait for a home: all of them are owned. */
  const liveSet = (p) =>
    new Set([
      ...p.residents.map((r) => r.dex),
      ...(p.box || []).map((r) => r.dex),
      ...p.pending.map((w) => w.dex),
    ]);
  /** 'unknown' | 'seen' | 'owned'. `live` (liveSet) can be passed to save work when asking about many species. */
  function stateOf(p, dex, live = liveSet(p)) {
    if (p.caught[dex] || live.has(dex)) return "owned";
    return p.seen[dex] ? "seen" : "unknown";
  }
  /** Does the account own a shiny of the species in PokéSurvivor? (the star the link added; the park only reads it) */
  const survivorShiny = (dex) => !!(G.Link && G.DB && G.DB.save && G.Link.shinyOwned(G.DB.save, dex));
  /** Is there a shiny of the species in the park right now (a resident, a stored one or a newcomer)? An evolved shiny counts for its new form. */
  const shinyNow = (p, dex) =>
    [...p.residents, ...(p.box || []), ...p.pending].some((r) => r.dex === dex && r.shiny);
  /** Shinies of this species the park has CAUGHT or HATCHED (the record; it stays after a release or an evolution). */
  const shinyRecords = (p, dex) => (p.dex[dex] || {}).shiny || 0;
  /**
   * Does the player own a shiny of this species: caught or hatched in a park (the record stays after a release), one that lives in the
   * park now (an evolved shiny is a shiny of its new form), or owned in Survivor? Only an OWNED species can say so, so an unknown or merely
   * seen species never gives anything away.
   */
  function hasShiny(p, dex, live) {
    if (stateOf(p, dex, live) !== "owned") return false;
    return shinyRecords(p, dex) > 0 || shinyNow(p, dex) || survivorShiny(dex);
  }
  const hasEvolution = (dex) =>
    !!(G.EVOLUTIONS && G.EVOLUTIONS[dex] && G.EVOLUTIONS[dex].length);
  /** The counters of a species: welcomed, evolved, knocked out (the park's `ko`), released (the conservation counter). */
  function counts(p, dex) {
    const r = p.dex[dex] || blank();
    return {
      caught: r.caught,
      evolved: r.evolved,
      hatched: r.hatched,
      ko: p.ko[dex] || 0,
      released: p.conserve.species[dex] || 0,
    };
  }
  /** The name of a species the player knows, or "???": an unknown species never gives its name away. */
  const labelOf = (st, dex) => (st === "unknown" ? "???" : S().name(dex));
  /** "#025": the number is public. */
  const numberOf = (dex) => "#" + String(dex).padStart(3, "0");

  // ---------------- hints ----------------

  /** Region ids that list a species in a pool of an OPEN biome, in the order of the biomes (wild.js reads the pools once). */
  const regionsOf = (dex) => [
    ...new Set(G.Park.Wild.where(dex).map((x) => x.region)),
  ];
  /** The biome whose park connects to a region (each of the ten biomes has a region of its own). */
  const biomeOf = (regionId) =>
    Bi().LIST.find((b) => b.enabled && b.region === regionId) ||
    Bi().LIST.find((b) => b.region === regionId);
  const biomeNames = (ids) => [...new Set(ids.map((id) => biomeOf(id).name))];
  const listText = (names) =>
    names.length < 2
      ? names[0]
      : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  /** "Forest", "Forest or Cave", "Forest, Cave or Swamp". */
  const orText = (names) =>
    names.length < 2 ? names[0] : names.slice(0, -1).join(", ") + " or " + names[names.length - 1];
  const regionsText = (ids) => {
    const n = biomeNames(ids);
    return `the ${listText(n)} ${n.length > 1 ? "regions" : "region"}`;
  };

  /**
   * "Found in the Forest region at night (rare, needs rank 3)." from the pool entries of a species: with no condition and no gate in
   * any region it is the plain "Found in the Forest and Cave regions."; otherwise each region says its own condition. The words
   * only describe WHERE and WHEN (weather, time of day, tier, rank): never another species.
   */
  function foundText(dex) {
    const W = G.Park.Wild,
      hits = W.where(dex);
    const plain = hits.every((h) => !h.when && !W.gateText(h));
    if (plain) return `Found in ${regionsText(regionsOf(dex))}.`;
    const parts = hits.map((h) => {
      const when = W.whenText(h.when),
        gate = W.gateText(h);
      return `the ${biomeOf(h.region).name} region${when ? " " + when : ""}${gate ? ` (${gate})` : ""}`;
    });
    return `Found in ${listText(parts)}.`;
  }

  /**
   * Where to look for a species, from the park's own data only (the wild pools of the biomes, wild-config.js, and the
   * evolution data): the first rule that applies wins.
   *   evolves  its pre-evolution is owned or seen: "Evolves from X."
   *   region   a pool lists it: "Found in the Forest region." (with its weather, time of day, tier and rank when it has any:
   *            "Found in the Forest region at night (rare, needs rank 3).", plus "Open a Forest park..." when no park of the player has it)
   *   family   a relative is in a pool: "A relative of this Pokémon is found in the Meadow region."
   *   later    only a biome that is not open lists it (none now: all ten are open; kept for a future biome): "Not found in the open regions yet."
   *   none     "Not found in any region yet." (legendary and mythical species, and the ones no region lists)
   * → { kind, text, from?, regions?, biomes? }
   */
  function hintOf(p, dex, live) {
    const pre = G.Evolution.preEvolutionOf(dex);
    if (pre != null && stateOf(p, pre, live) !== "unknown")
      return {
        kind: "evolves",
        from: pre,
        text: `Evolves from ${S().name(pre)}.`,
      };
    const regs = regionsOf(dex);
    if (regs.length) {
      const names = biomeNames(regs);
      const have = new Set(p.parks.map((pk) => Bi().get(pk.biome).name));
      const open = names.some((n) => have.has(n))
        ? ""
        : ` Open a ${orText(names)} park to explore ${names.length > 1 ? "them" : "it"}.`;
      return {
        kind: "region",
        regions: regs.slice(),
        biomes: names,
        text: `${foundText(dex)}${open}`,
      };
    }
    const fam = G.Evolution.familyOf(dex);
    if (fam) {
      const rel = [
        ...new Set(
          fam.members.filter((m) => m !== dex).flatMap((m) => regionsOf(m)),
        ),
      ];
      if (rel.length)
        return {
          kind: "family",
          regions: rel,
          biomes: biomeNames(rel),
          text: `A relative of this Pokémon is found in ${regionsText(rel)}.`,
        };
    }
    if (G.Park.Wild.later(dex))
      return { kind: "later", text: "Not found in the open regions yet." };
    return { kind: "none", text: "Not found in any region yet." };
  }

  /** Where a species was first seen, as the entry says it ("Whispering Woods..."), or ''. */
  function whereText(r) {
    if (!r || !r.where) return "";
    if (r.where === C().WHERE_PARK) return "your starting park";
    const reg = Bi().REGIONS[r.where];
    return reg ? reg.name : "";
  }

  // ---------------- the list: filters, sort, search ----------------

  /** The species that can evolve right now (a resident of it meets every condition): the "can evolve now" filter. */
  function readySet(p, now) {
    return new Set(G.Park.Evolution.readyList(p, now).map((x) => x.r.dex));
  }
  const blankFilter = () => ({
    q: "",
    gen: 0,
    types: [],
    habitat: "",
    states: [],
    evolvable: false,
    hint: false,
    shiny: false,
    sort: "num",
    desc: false,
  });
  /** True when no filter narrows the list (the sort order is not a filter). */
  const isPlain = (f) =>
    !f.q &&
    !f.gen &&
    !f.types.length &&
    !f.habitat &&
    !f.states.length &&
    !f.evolvable &&
    !f.hint &&
    !f.shiny;

  /**
   * The grid's rows for the filters `f` (see blankFilter), already sorted: [{ dex, state, d }] with d = the G.DEX entry.
   * Nothing about an UNKNOWN species leaks through the filters: it is found by number or generation only; type, habitat,
   * name, rarity and "recent" sorting only look at what the player has seen. Pure.
   */
  function query(p, f = blankFilter(), now) {
    f = Object.assign(blankFilter(), f);
    const live = liveSet(p);
    const ready = f.evolvable ? readySet(p, now) : null;
    const text = String(f.q || "")
      .trim()
      .toLowerCase()
      .replace(/^#/, "");
    const byNumber = /^\d+$/.test(text);
    let rows = [];
    for (const d of G.DEX) {
      const st = stateOf(p, d.dex, live);
      if (f.gen && d.gen !== f.gen) continue;
      if (f.states.length && !f.states.includes(st)) continue;
      const known = st !== "unknown";
      if (
        f.types.length &&
        !(known && d.types.some((t) => f.types.includes(t)))
      )
        continue;
      if (f.habitat && !(known && S().get(d.dex).habitats.includes(f.habitat)))
        continue;
      if (ready && !ready.has(d.dex)) continue;
      if (f.shiny && !hasShiny(p, d.dex, live)) continue;
      if (
        f.hint &&
        !(st === "unknown" && !["none", "later"].includes(hintOf(p, d.dex, live).kind))
      )
        continue;
      if (text) {
        const ok = byNumber
          ? String(d.dex).padStart(3, "0").includes(text)
          : known && d.name.toLowerCase().includes(text);
        if (!ok) continue;
      }
      rows.push({ dex: d.dex, state: st, d });
    }
    const dir = f.desc ? -1 : 1;
    const when = (r) =>
      p.dex[r.dex] ? p.dex[r.dex].own || p.dex[r.dex].seen : 0;
    const key =
      {
        num: (a, b) => a.dex - b.dex,
        name: (a, b) => a.d.name.localeCompare(b.d.name) || a.dex - b.dex,
        rarity: (a, b) => a.d.rarity - b.d.rarity || a.dex - b.dex,
        recent: (a, b) => when(b) - when(a) || a.dex - b.dex, // newest first by default
      }[f.sort] || ((a, b) => a.dex - b.dex);
    // Unknown species have no name, rarity or date to sort by: they always come last, by number.
    const needsKnown = f.sort !== "num";
    rows.sort((a, b) => {
      if (needsKnown && (a.state === "unknown") !== (b.state === "unknown"))
        return a.state === "unknown" ? 1 : -1;
      if (needsKnown && a.state === "unknown") return a.dex - b.dex;
      return dir * key(a, b);
    });
    return rows;
  }

  // ---------------- the summary ----------------

  /**
   * { total, seen, owned, unknown, pctSeen, pctOwned, gens: [{ gen, name, total, seen, owned, pct, pctSeen }] }.
   * `seen` counts every discovered species (seen or owned), as in the games; completion is owned / total.
   */
  function summary(p) {
    const live = liveSet(p);
    const gens = C().GENERATIONS.map((g) => ({
      gen: g.gen,
      name: g.name,
      total: 0,
      seen: 0,
      owned: 0,
    }));
    const byGen = Object.fromEntries(gens.map((g) => [g.gen, g]));
    let seenN = 0,
      ownedN = 0,
      shinyN = 0,
      shinyParkN = 0;
    for (const d of G.DEX) {
      const g = byGen[d.gen];
      const st = stateOf(p, d.dex, live);
      if (g) g.total++;
      if (st !== "unknown") (seenN++, g && g.seen++);
      if (st === "owned") (ownedN++, g && g.owned++);
      if (hasShiny(p, d.dex, live)) shinyN++; // park or Survivor
      if (st === "owned" && (shinyRecords(p, d.dex) > 0 || shinyNow(p, d.dex))) shinyParkN++; // the park's own
    }
    const pc = (n, t) => (t ? Math.round((n / t) * 100) : 0);
    for (const g of gens) {
      g.pct = pc(g.owned, g.total);
      g.pctSeen = pc(g.seen, g.total);
    }
    return {
      total: total(),
      seen: seenN,
      owned: ownedN,
      unknown: total() - seenN,
      pctSeen: pc(seenN, total()),
      pctOwned: pc(ownedN, total()),
      shinies: shinyN,
      shiniesPark: shinyParkN,
      gens,
    };
  }

  // ---------------- the entry ----------------

  /**
   * The evolution family of a species: every stage with its state and the requirements of every edge to the next form
   * (G.Evolution.canEvolve with an empty state gives each condition's words). Stages the player has not met keep their
   * name hidden (the UI shows "???"). → null for a species with no family.
   */
  function family(p, dex) {
    const fam = G.Evolution.familyOf(dex);
    if (!fam || fam.members.length < 2) return null;
    const live = liveSet(p);
    const deferred = G.Park.EvoConfig.DEFERRED;
    return {
      id: fam.id,
      stages: fam.members.map((m) => ({
        dex: m,
        current: m === dex,
        stage: G.EVOLUTION_FAMILIES[m][1],
        state: stateOf(p, m, live),
        edges: G.Evolution.canEvolve(m, {}).edges.map((e) => ({
          to: e.to,
          toState: stateOf(p, e.to, live),
          conditions: e.conditions.map((c) => ({
            text: c.text,
            deferred: c.k === "ach" ? deferred[c.v] || "" : "",
          })),
        })),
      })),
    };
  }

  /** The residents, the stored Pokémon and the waiting newcomers of a species: what the entry's "your Pokémon" lists. */
  function individuals(p, dex) {
    return {
      residents: p.residents.filter((r) => r.dex === dex),
      stored: (p.box || []).filter((r) => r.dex === dex),
      waiting: p.pending.filter((w) => w.dex === dex),
    };
  }

  // ---------------- research progress ----------------

  // `needs`: 'evolution' = species that evolve; 'egg' = species an egg can hatch as (Breeding.hatchable).
  const applies = (m, dex) =>
    m.needs === "evolution"
      ? hasEvolution(dex)
      : m.needs === "egg"
        ? G.Park.Breeding.hatchable(dex)
        : m.needs === "shiny"
          ? G.Park.Shiny.eligible(dex)
          : m.needs === "legend"
            ? G.Park.Legends.isGuardian(dex)
            : true;
  /** Has the player met this step for this species? (The milestone table says what it asks for; `live` as in stateOf.) */
  function met(p, dex, m, live) {
    const r = p.dex[dex] || blank();
    switch (m.id) {
      case "seen":
        return stateOf(p, dex, live) !== "unknown";
      case "caught":
        return stateOf(p, dex, live) === "owned";
      case "friend":
        return r.bond >= m.at;
      case "evolved":
        return r.evolved >= 1;
      case "ko":
        return (p.ko[dex] || 0) >= 1;
      case "released":
        return (p.conserve.species[dex] || 0) >= 1;
      case "hatched":
        return r.hatched >= 1;
      case "shiny":
        return (r.shiny || 0) >= 1;
      case "guardian":
        return G.Park.Legends.befriended(p, dex);
      default:
        return false;
    }
  }
  /** The meter of one species: { steps: [{ ...milestone, met, paid }], done, total, pct } (only the steps that apply to it). */
  function progress(p, dex) {
    const live = liveSet(p);
    const paid = (p.dex[dex] || blank()).ms;
    const steps = C()
      .MILESTONES.filter((m) => applies(m, dex))
      .map((m) =>
        Object.assign({}, m, {
          met: met(p, dex, m, live),
          paid: paid.includes(m.id),
        }),
      );
    const done = steps.filter((s) => s.met).length;
    return {
      steps,
      done,
      total: steps.length,
      pct: steps.length ? Math.round((done / steps.length) * 100) : 0,
    };
  }

  /** Remembers the best friendship of every species (so a release or an evolution cannot lose the milestone). */
  function trackBond(p) {
    for (const r of [...p.residents, ...(p.box || [])]) {
      const x = rec(p, r.dex);
      x.bond = Math.max(x.bond, Math.floor(clamp(+r.friend || 0, 0, 100)));
    }
  }

  let news = []; // what collect() paid since the screen last asked: [{ dex, name, id, text, rp, rep }]
  /**
   * Pays every milestone that was newly met, once per species and step, and remembers it. Called on every commit
   * (park.js), so it is cheap: only the species the player has seen are looked at.
   * → { rp, rep, items: [{ dex, name, id, text, rp, rep }] }
   */
  function collect(p) {
    trackBond(p);
    const live = liveSet(p);
    const out = { rp: 0, rep: 0, items: [] };
    for (const key of Object.keys(p.dex)) {
      const dex = +key,
        r = p.dex[key];
      for (const m of C().MILESTONES) {
        if (r.ms.includes(m.id) || !applies(m, dex) || !met(p, dex, m, live))
          continue;
        r.ms.push(m.id);
        E().add(p, "rp", m.rp);
        E().add(p, "rep", m.rep);
        out.rp += m.rp;
        out.rep += m.rep;
        out.items.push({
          dex,
          name: S().name(dex),
          id: m.id,
          text: m.text,
          rp: m.rp,
          rep: m.rep,
        });
      }
    }
    news.push(...out.items);
    return out;
  }
  /** What collect() paid since the last call (the screen announces it once). */
  function takeNews() {
    const n = news;
    news = [];
    return n;
  }
  /** Marks every step that is already met as paid WITHOUT paying (a new game's roster, a save from before the Pokédex). */
  function credit(p) {
    trackBond(p);
    const live = liveSet(p);
    for (const key of Object.keys(p.dex)) {
      const dex = +key,
        r = p.dex[key];
      for (const m of C().MILESTONES)
        if (!r.ms.includes(m.id) && applies(m, dex) && met(p, dex, m, live))
          r.ms.push(m.id);
    }
  }

  // ---------------- the save ----------------

  /**
   * Cleans the Pokédex part of a park read from storage, IN PLACE (called by park.js sanitize after the flags, the
   * residents, `ko` and `conserve` are clean): owned implies seen, every Pokémon of a park is owned, a record exists
   * for exactly the species that are seen, every field is clamped and checked against the tables. `credit` is true for
   * a save from before version 7: the steps already met count as done, with no payout.
   */
  function clean(p, creditOld = false) {
    for (const r of [...p.residents, ...(p.box || []), ...p.pending])
      p.seen[r.dex] = p.caught[r.dex] = 1;
    for (const d of Object.keys(p.caught)) p.seen[d] = 1;
    const src =
      p.dex && typeof p.dex === "object" && !Array.isArray(p.dex) ? p.dex : {};
    const first = {}; // when a Pokémon of the species first joined (a date for an older save)
    for (const r of [...p.residents, ...(p.box || [])])
      first[r.dex] = Math.min(first[r.dex] || Infinity, r.at);
    const ids = MS_IDS();
    p.dex = {};
    for (const key of Object.keys(p.seen)) {
      const dex = +key,
        s = src[key] && typeof src[key] === "object" ? src[key] : {};
      const owned = !!p.caught[key];
      const own = owned
        ? num(s.own, 0, 4e12) || (Number.isFinite(first[dex]) ? first[dex] : 0)
        : 0;
      p.dex[key] = {
        seen: num(s.seen, 0, 4e12) || own,
        own,
        where: validWhere(s.where) ? s.where : "",
        caught: Math.floor(num(s.caught, 0, 999)),
        evolved: Math.floor(num(s.evolved, 0, 999)),
        hatched: Math.floor(num(s.hatched, 0, 999)),
        bond: Math.floor(num(s.bond, 0, 100)),
        ms: (Array.isArray(s.ms) ? s.ms : []).filter(
          (id, i, a) => ids.includes(id) && a.indexOf(id) === i,
        ),
      };
      // Shiny records: only a species that can be shiny keeps them (its sheets, not legendary); the source is 'wild' or 'egg'.
      const n = Math.floor(num(s.shiny, 0, 999));
      if (n >= 1 && G.Park.Shiny.eligible(dex))
        Object.assign(p.dex[key], { shiny: n, shinyAt: num(s.shinyAt, 0, 4e12), shinySrc: s.shinySrc === "egg" ? "egg" : "wild" });
    }
    if (creditOld) credit(p);
  }

  return {
    rec,
    seen,
    own,
    caught,
    hatched,
    shiny,
    evolved,
    liveSet,
    survivorShiny,
    hasShiny,
    shinyNow,
    stateOf,
    hasEvolution,
    counts,
    labelOf,
    numberOf,
    hintOf,
    whereText,
    blankFilter,
    isPlain,
    query,
    summary,
    family,
    individuals,
    progress,
    collect,
    takeNews,
    credit,
    trackBond,
    clean,
    blank,
  };
})();
