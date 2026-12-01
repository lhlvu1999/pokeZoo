/* ============ wild.js — Pokemon Park: which wild Pokémon one expedition meets ============
 * Pure rules over the pools of wild-config.js (tables and the generator live there). At DEPARTURE the park builds the trail of the
 * trip once and stores it in the expedition record (`exp.wild`), so a reload, a resume or a later version of the tables can never
 * change it:
 *
 *   forDeparture(p, pk, weather, seed)  ->  { v, hour, rank, weather, pool: [[dex, temper, w, tier]], rare: [dex, tier] | null, shiny?: [dex, temper, tier] }
 *   (`v` 3 = may carry ONE shiny wild Pokémon, rolled at departure by shiny.js and stored here so a reload can never re-roll it; `v` 2 = the walk
 *   spreads the species over the map, see rules(); `v` 1 is a trip of the first wild pools: it plays as it was drawn; an older trip has no shiny)
 *
 *   inputs   the park's biome, the player's reputation RANK, the expedition's WEATHER (walk id), the park clock HOUR captured at
 *            departure (night = 20:00-05:59) and the trip's seed; the clues of the park (p.clues) raise the chance of a species.
 *   pool     the roaming wild Pokémon handed to the walk as rules.wildPool: per tier (common 8 slots, uncommon 6, rare 2, very rare 1) a
 *            seeded draw from the species whose rank gate, weather and time of day are met; a rare or very rare slot is often closed
 *            (`appear`). Each keeps its tier's spawn weight, so a trip is mostly common species with a few uncommon ones and
 *            sometimes a rare one. The walk places ~10 of them (a species already placed counts for far less, C.WILD.repeat, so a trip meets ~10
 *            kinds) and never rolls during play.
 *   rare     THE rare sighting of the trip (rules.rarePool, the shy Pokémon of the remote clearing): one rare or very rare species of
 *            the eligible ones, weighted by the sight table and the clues (an uncommon one while the rank has none).
 *   The seed makes everything deterministic: the same seed, rank, weather and hour give the same trail.
 *
 * Also here: the level of a wild Pokémon (rank range + tier bonus), the Pokédex hint data (where / whenText / gateText), the record
 * sanitizer and the coverage report (which species can be caught, evolved into, or neither).
 */
G.Park = G.Park || {};
G.Park.Wild = (() => {
  const C = () => G.Park.WildConfig;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const WALK_WEATHERS = ["clear", "rain", "fog", "storm", "heat", "chill"];
  /** Version of the `wild` record: 1 = the first wild pools, 2 = the walk spreads the species over the map (rules.wildSpread), 3 = may carry a shiny. */
  const RECORD_V = 3;

  // ---------------- clock and weather ----------------

  /** The park clock's hour (0-23) at `now`: the local time, which the dev clock also moves (it patches Date.now). */
  const hourAt = (now = Date.now()) => new Date(now).getHours();
  const isNight = (h) => h >= C().NIGHT.from || h < C().NIGHT.to;
  const timeOf = (h) => (isNight(h) ? "night" : "day");
  /** The look of a walk by the clock hour it left at: 'day' | 'dusk' | 'night' (F-TOD); '' indoors, where there is no day or night. */
  const todOf = (h, biome) => (biome && C().indoor(biome) ? "" : isNight(h) ? "night" : h >= C().DUSK.from ? "dusk" : "day");
  /** The walk's weather id of a park weather id (the host's table, else the walk's own aliases, else clear). */
  function walkWeather(id) {
    const H = G.Park.ExploreHost;
    if (H && H.weatherFor) return H.weatherFor(id);
    return (
      (G.Explore && G.Explore.Config && G.Explore.Config.weatherFrom(id)) ||
      (WALK_WEATHERS.includes(id) ? id : "clear")
    );
  }

  // ---------------- conditions in words ----------------

  const WHEN_WORDS = {
    rain: "in rain",
    fog: "in fog",
    storm: "in a thunderstorm",
    heat: "in a heatwave",
    chill: "in chilly weather",
    night: "at night",
    day: "by day",
  };
  /** "in rain" / "at night" / "" for the condition of an entry. */
  const whenText = (when) =>
    when ? WHEN_WORDS[when.weather] || WHEN_WORDS[when.time] || "" : "";
  /** "rare, needs rank 3" / "very rare" / "" (common and uncommon species of rank 1 have nothing to say). */
  function gateText(e) {
    const parts = [];
    if (e.tier === "rare" || e.tier === "vrare")
      parts.push(C().TIER[e.tier].label);
    if (e.rank > 1) parts.push("needs rank " + e.rank);
    return parts.join(", ");
  }

  // ---------------- eligibility and the draw ----------------

  /** Does the entry meet the context { rank, weather, hour }? → { ok, rank, when } (the three gates, for the dev view). */
  function meets(e, ctx) {
    const rank = ctx.rank >= e.rank;
    const when =
      !e.when ||
      (e.when.weather
        ? e.when.weather === ctx.weather
        : e.when.time === timeOf(ctx.hour));
    return { ok: rank && when, rank, when };
  }
  /** Clues of a species (0-3, or a little more after a conservation catch-up), from { dex: n }. */
  const cluesOf = (ctx, dex) => {
    const base = clamp(+((ctx.clues || {})[dex] || 0) | 0, 0, 6);
    let cap = 3;
    if (ctx.p && G.Park.Seasons) cap += G.Park.Seasons.clueCapBonus(ctx.p, dex);
    return clamp(base, 0, cap);
  };
  /** Weight of an entry in a draw: clues raise it, an active condition raises it. */
  const drawWeight = (e, ctx, base = 1) => {
    const mig = ctx.migration && ctx.migration[e.dex] ? ctx.migration[e.dex] : 1;
    return (
      base *
      mig *
      (1 + C().SELECT.clue * Math.min(3, cluesOf(ctx, e.dex))) *
      (e.when ? C().SELECT.inWhen : 1)
    );
  };

  /** Weighted pick from `list` ([{ e, w }]) with the roll r in [0, 1). */
  function pickWeighted(list, r) {
    const total = list.reduce((t, x) => t + x.w, 0);
    let roll = r * total;
    for (const x of list) if ((roll -= x.w) < 0) return x;
    return list[list.length - 1];
  }

  /**
   * The trail of a trip in `biome`: { pool: [{ dex, temper, w, tier }], rare: { dex, temper, tier } | null, eligible } for the context
   * { rank, weather, hour, seed, clues }. Pure and seeded (see the header).
   */
  function select(biome, ctx) {
    const pool = C().poolOf(biome);
    if (!pool) return { pool: [], rare: null, eligible: [] };
    const mix = C().mix,
      seed = ctx.seed | 0;
    const eligible = pool.entries.filter((e) => meets(e, ctx).ok);
    const out = [];
    C().TIERS.forEach((tier, ti) => {
      const T = C().TIER[tier];
      let left = eligible.filter((e) => e.tier === tier);
      for (let slot = 0; slot < T.slots && left.length; slot++) {
        if (!(ctx.lead && T.sight > 0) && mix(seed, 100 + ti, slot, 1) >= T.appear) continue; // this slot of a rare tier is closed on this trip (a rare LEAD trip opens every rare slot)
        const hit = pickWeighted(
          left.map((e) => ({ e, w: drawWeight(e, ctx) })),
          mix(seed, 100 + ti, slot, 2),
        ).e;
        left = left.filter((e) => e !== hit);
        // research "rare-spawn clues" (ctx.rareMul, 1.15): the rare tier's draw weight x1.15; every other tier and a plain trip keep the table's weight
        out.push({ dex: hit.dex, temper: hit.temper, w: tier === "rare" && ctx.rareMul > 1 ? Math.round(T.w * ctx.rareMul * 1000) / 1000 : T.w, tier });
      }
    });
    // The rare sighting: a rare or very rare species the rank allows (an uncommon one when there is none).
    let cand = eligible.filter((e) => C().TIER[e.tier].sight > 0);
    if (!cand.length) cand = eligible.filter((e) => e.tier === "uncommon");
    const rare = cand.length
      ? pickWeighted(
          cand.map((e) => ({
            e,
            w: drawWeight(e, ctx, C().TIER[e.tier].sight || 1),
          })),
          mix(seed, 200, 3),
        ).e
      : null;
    return {
      pool: out,
      rare: rare ? { dex: rare.dex, temper: "timid", tier: rare.tier } : null,
      eligible,
    };
  }

  // ---------------- the record of a trip ----------------

  const rankOfPark = (p) => G.Park.Economy.rank(p.rep || 0);

  /**
   * The `wild` field of an expedition record for park `pk` leaving with the (park) weather id `weatherId`, or null when the biome has
   * no pool (the record then plays with the region's old list). `now` only gives the clock hour.
   */
  function forDeparture(p, pk, weatherId, seed, now = Date.now(), o = {}) {
    const ctx = {
      lead: !!o.lead, // a rare lead trip (expedition.js start, rank 4): every rare and very rare slot of the trail is open and the rare sighting is its objective
      p,
      rank: rankOfPark(p),
      weather: walkWeather(weatherId),
      hour: hourAt(now),
      seed,
      clues: p.clues,
      rareMul: G.Park.Research ? G.Park.Research.effect(p, "rareTier") : 1,
      migration: G.Park.Seasons ? G.Park.Seasons.migrationWeights(p, pk.biome, now) : null,
      seasonId: G.Park.Seasons ? G.Park.Seasons.seasonAt(now).id : "",
    };
    const SH = G.Park.Shiny;
    return record(pk.biome, ctx, SH ? { p, force: SH.takeForce() } : null);
  }
  /**
   * The record of a trip. `sh` = { p, force } rolls the shiny of the trip (shiny.js, seeded by the trip's seed: the park's meter only
   * decides the chance); without it the record has none. `ctx.shiny` (a [dex, temper, tier] or null) keeps the one a record already had.
   */
  function record(biome, ctx, sh) {
    const s = select(biome, ctx);
    if (s.pool.length < 3) return null;
    let shiny = null;
    if (ctx.shiny !== undefined) shiny = ctx.shiny;
    else if (sh && sh.p) {
      const r = G.Park.Shiny.rollTrip(sh.p, s.pool, ctx.seed, { force: sh.force });
      if (r) shiny = [r.dex, r.temper, r.tier];
    }
    const wildSeason = ctx.migration
      ? { id: ctx.seasonId || "", migrants: ctx.migration }
      : null;
    return {
      v: RECORD_V,
      hour: ctx.hour,
      rank: ctx.rank,
      weather: ctx.weather,
      pool: s.pool.map((e) => [e.dex, e.temper, e.w, e.tier]),
      rare: s.rare ? [s.rare.dex, s.rare.tier] : null,
      ...(ctx.lead && s.rare ? { lead: 1 } : {}),
      ...(wildSeason ? { season: wildSeason } : {}),
      ...(shiny ? { shiny } : {}),
    };
  }
  /** Rebuilds the trail of a record after a developer changed its weather or region (dev mode); hour and rank stay. */
  function refresh(p, exp, o = {}) {
    const pk = G.Park.parkOf(p, exp.park) || p.parks[0];
    const w0 = exp.wild || {};
    const ctx = {
      rank: o.rank || w0.rank || rankOfPark(p),
      weather: walkWeather(exp.weather),
      hour: o.hour != null ? o.hour : w0.hour != null ? w0.hour : hourAt(),
      seed: exp.seed,
      clues: p.clues,
      rareMul: G.Park.Research ? G.Park.Research.effect(p, "rareTier") : 1,
      shiny: w0.shiny || null, // a developer's change of weather or region does not re-roll the shiny
    };
    exp.wild = record(o.biome || pk.biome, ctx);
    return exp.wild;
  }

  /**
   * What the walk is given: { wildPool, rarePool, wildSpread } (rarePool is empty for an old record; wildPool may end with the shiny entry). `wildSpread` is only for a
   * record of version 2: the map then places a different species each time while it can, so a trip meets ~10 kinds instead of ~8;
   * a version-1 trip (a walk saved before) is rebuilt exactly as it was.
   */
  function rules(w) {
    if (!w) return null;
    return {
      wildSpread: w.v >= 2,
      wildPool: [
        ...w.pool.map(([dex, temper, wt, tier]) => ({
          dex,
          temper,
          w: wt,
          tier,
        })),
        // The trip's shiny is one more entry, flagged as plain data (the walk places it as ONE extra wild Pokémon, mapgen.js).
        ...(w.shiny ? [{ dex: w.shiny[0], temper: w.shiny[1], w: 1, tier: w.shiny[2], shiny: true }] : []),
      ],
      rarePool: w.rare
        ? [{ dex: w.rare[0], temper: "timid", w: 1, tier: w.rare[1] }]
        : [],
    };
  }

  /** The `wild` field read from a save: every part checked, or null (the trip then plays with the region's list). */
  function clean(w) {
    if (!w || typeof w !== "object" || ![1, 2, 3].includes(w.v) || !Array.isArray(w.pool))
      return null;
    const ok = (dex) =>
      Number.isInteger(dex) && G.DEX_BY[dex] && !C().excludedWhy(G.DEX_BY[dex]);
    const T =
      G.Explore && G.Explore.Config
        ? G.Explore.Config.TEMPERS
        : { timid: 1, curious: 1, calm: 1, aggressive: 1, territorial: 1 };
    const pool = w.pool
      .slice(0, 24)
      .filter(
        (e) =>
          Array.isArray(e) &&
          ok(e[0]) &&
          T[e[1]] &&
          Number.isFinite(e[2]) &&
          e[2] > 0 &&
          e[2] <= 100 &&
          C().TIER[e[3]],
      )
      .map((e) => [e[0], e[1], Math.round(e[2] * 1000) / 1000, e[3]]);
    if (pool.length < 3) return null;
    const rare =
      Array.isArray(w.rare) && ok(w.rare[0]) && C().TIER[w.rare[1]]
        ? [w.rare[0], w.rare[1]]
        : null;
    // A shiny only exists in a version 3 record, for a species that can be shiny (sheets, not legendary), with a known temperament and tier.
    const sh =
      w.v >= 3 &&
      Array.isArray(w.shiny) &&
      ok(w.shiny[0]) &&
      G.Park.Shiny &&
      G.Park.Shiny.eligible(w.shiny[0]) &&
      T[w.shiny[1]] &&
      C().TIER[w.shiny[2]]
        ? [w.shiny[0], w.shiny[1], w.shiny[2]]
        : null;
    const season =
      w.season &&
      typeof w.season === "object" &&
      typeof w.season.id === "string" &&
      w.season.migrants &&
      typeof w.season.migrants === "object"
        ? {
            id: String(w.season.id).slice(0, 16),
            migrants: Object.fromEntries(
              Object.keys(w.season.migrants)
                .slice(0, 40)
                .filter((k) => ok(+k))
                .map((k) => [k, clamp(+w.season.migrants[k], 1, 2)]),
            ),
          }
        : null;
    return {
      v: w.v,
      hour: clamp(Math.floor(+w.hour) || 0, 0, 23),
      rank: clamp(Math.floor(+w.rank) || 1, 1, 5),
      weather: WALK_WEATHERS.includes(w.weather) ? w.weather : "clear",
      pool,
      rare,
      ...(w.lead && rare ? { lead: 1 } : {}), // a rare lead trip stays one when it is saved and loaded
      ...(season && Object.keys(season.migrants).length ? { season } : {}),
      ...(sh ? { shiny: sh } : {}),
    };
  }

  // ---------------- levels ----------------

  /** Tier of the wild Pokémon `dex` of a trip (the rare sighting uses its own), 'common' when it is not on the record. */
  function tierIn(exp, dex, isRare) {
    const w = exp && exp.wild;
    if (!w) return "common";
    if (isRare && w.rare && w.rare[0] === dex) return w.rare[1];
    const hit = w.pool.find((e) => e[0] === dex);
    if (!hit && w.shiny && w.shiny[0] === dex) return w.shiny[2];
    return hit ? hit[3] : w.rare && w.rare[0] === dex ? w.rare[1] : "common";
  }
  /**
   * The level of a wild Pokémon met on a trip: the range of the rank the trip left with (+ the tier's bonus), a roll inside it.
   * `roll(n)` is the caller's seeded integer in [0, n). A record with no `wild` (an old trip) keeps the first version's 3-5.
   */
  function level(exp, dex, isRare, roll) {
    if (!exp || !exp.wild) return 3 + roll(3);
    const r = C().LEVEL.byRank[clamp(exp.wild.rank, 1, 5) - 1];
    const bonus = C().TIER[tierIn(exp, dex, isRare)].lvl;
    return r[0] + bonus + roll(r[1] - r[0] + 1);
  }

  // ---------------- where a species lives (the Pokédex hint) ----------------

  let WHERE = null;
  /** dex -> [{ biome, region, tier, rank, when }] over the OPEN biomes, in the order of the biomes (read once: the data is static). */
  function whereMap() {
    if (WHERE) return WHERE;
    WHERE = {};
    for (const b of G.Park.Biomes.LIST.filter((x) => x.enabled)) {
      const pool = C().poolOf(b.id);
      if (!pool) continue;
      for (const e of pool.entries)
        (WHERE[e.dex] = WHERE[e.dex] || []).push({
          biome: b.id,
          region: b.region,
          tier: e.tier,
          rank: e.rank,
          when: e.when,
        });
    }
    return WHERE;
  }
  const where = (dex) => whereMap()[dex] || [];

  /** Names of some common species of a region's pool, for the UI ("Wild: 77 species, such as Pidgey, Rattata..."). */
  function summary(biomeId, n = 6) {
    const pool = C().poolOf(biomeId);
    if (!pool) return { total: 0, names: [] };
    return {
      total: pool.entries.length,
      names: pool.entries
        .filter((e) => e.tier === "common")
        .slice(0, n)
        .map((e) => G.DEX_BY[e.dex].name),
    };
  }

  // ---------------- closed and planned biomes (what a Pokédex entry may say about them) ----------------

  let LATER = null;
  /** Species listed by a biome that is not open yet (a closed one or a planned one): dex -> true (read once). */
  function laterSet() {
    if (LATER) return LATER;
    LATER = new Set();
    for (const b of C().ALL)
      if (!C().PROFILES[b].open || !G.Park.Biomes.isOpen(b))
        for (const e of C().poolOf(b).entries) LATER.add(e.dex);
    return LATER;
  }
  /**
   * True when no open biome lists the species but a closed or planned one lists it or a relative of its family:
   * "Not found in the open regions yet." (a relative in an open region is the Pokédex's own "A relative is found in...").
   */
  function later(dex) {
    if (where(dex).length) return false;
    const fam = G.Evolution.familyOf(dex);
    return [dex, ...(fam ? fam.members : [])].some((m) => laterSet().has(m));
  }

  // ---------------- coverage: what can be caught, what can only be evolved into, what is out of reach ----------------

  /**
   * For every species of G.DEX:
   *   direct     in the pool of an OPEN biome
   *   evolution  a species it evolves from, at any distance, is direct (`blocked`: every way there needs an achievement the park
   *              cannot give yet, EvoConfig.DEFERRED)
   *   closed     only in the pool of a closed biome (a region entry that is not offered yet), or evolved from one
   *   planned    only in the pool of a planned biome (a profile with no region yet), or evolved from one
   *   excluded   legendary, ultra-beast or paradox: never pooled on purpose (`why`)
   *   none       an ordinary species no pool lists and no pooled species evolves into (`why: "not pooled"`)
   * → { rows: [{ dex, name, status, why, blocked, biomes }], count: { direct, evolution, closed, planned, excluded, none } }
   */
  function coverage() {
    const inPool = (group) => {
      const m = {};
      for (const b of group)
        for (const e of C().poolOf(b).entries)
          (m[e.dex] = m[e.dex] || []).push(b);
      return m;
    };
    const stuck = (edge) =>
      (edge.when || []).some(
        (c) => c.k === "ach" && G.Park.EvoConfig && G.Park.EvoConfig.DEFERRED[c.v],
      );
    // Species reachable by evolving; `free` = through edges the park can satisfy today.
    const reach = (seed, free) => {
      const got = new Set(seed);
      const todo = [...seed];
      while (todo.length) {
        const d = todo.pop();
        for (const edge of (G.EVOLUTIONS && G.EVOLUTIONS[d]) || [])
          if (!got.has(edge.to) && !(free && stuck(edge)))
            (got.add(edge.to), todo.push(edge.to));
      }
      return got;
    };
    const open = inPool(C().OPEN),
      closed = inPool(C().CLOSED),
      planned = inPool(C().PLANNED);
    const keys = (m) => Object.keys(m).map(Number);
    const viaOpen = reach(keys(open)),
      freeOpen = reach(keys(open), true),
      viaClosed = reach(keys(closed)),
      viaPlanned = reach(keys(planned));
    const count = { direct: 0, evolution: 0, closed: 0, planned: 0, excluded: 0, none: 0 };
    const rows = G.DEX.map((d) => {
      const why = C().excludedWhy(d);
      let status = "none";
      if (why) status = "excluded";
      else if (open[d.dex]) status = "direct";
      else if (viaOpen.has(d.dex)) status = "evolution";
      else if (closed[d.dex] || viaClosed.has(d.dex)) status = "closed";
      else if (planned[d.dex] || viaPlanned.has(d.dex)) status = "planned";
      count[status]++;
      return {
        dex: d.dex,
        name: d.name,
        status,
        why: status === "excluded" ? why : status === "none" ? "not pooled" : "",
        blocked: status === "evolution" && !freeOpen.has(d.dex),
        biomes: [open, closed, planned].flatMap((m) => m[d.dex] || []),
      };
    });
    return { rows, count };
  }

  return {
    hourAt,
    isNight,
    timeOf,
    todOf,
    walkWeather,
    whenText,
    gateText,
    meets,
    select,
    forDeparture,
    record,
    refresh,
    rules,
    clean,
    tierIn,
    level,
    where,
    later,
    summary,
    coverage,
  };
})();
