/* ============ nursery.js — Pokemon Park: the Nursery, eggs and hatching ============
 * Design doc, section 7. Pure rules over the park object (numbers: js/park/breeding-config.js, who can breed and what an egg
 * is: js/park/breeding.js, the traits: js/park/traits.js; screens: js/ui/park-nursery-ui.js).
 *
 *   THE BUILDING   a park with a Nursery (habitats.js BUILDINGS.nursery, one per park, rank 2) holds eggs: `park.nursery` is its
 *                  level 1..3 (0 = none). The slots are the Nursery's own (NOT shared between parks) and grow with its level and the
 *                  park's size step. A park without a Nursery cannot hold an egg.
 *   PAIRING        two eligible residents of the SAME park (friendly and happy enough, not out on an expedition, not on cooldown,
 *                  species that can breed together) in a park whose comfort is fine, for a few berries: an egg appears in a free slot.
 *   THE EGG        { id, park, seed, dex, pa, pb, pers, trait, need, prog, warm, turn, at, day, from }: the species, the personality
 *                  tendency and the ONE trait are rolled ONCE from the stored seed (a reload cannot re-roll them), `need` park days
 *                  of development are needed, `prog` is the progress so far. Eggs live in `park.eggs` and share the id counter with
 *                  the Pokémon, so no id is ever used twice in a save.
 *   CARE           progress is park days x the Nursery's speed x the park health's speed; warming (a berry, diminishing, at most 5) and
 *                  turning (free, 4 a day, diminishing) add a little. NOTHING spoils or kills an egg: an egg nobody touches just
 *                  develops at the plain speed. Offline the park's own capped catch-up (park.js MAX_CATCHUP) is all the time that counts.
 *   HATCHING       a finished egg waits until the player opens it (they watch it hatch): level 1, friendship 50, the personality, the
 *                  trait, a history line, the Pokédex 'caught' step credited as hatched. It is housed like any newcomer (its park, then
 *                  another park with room, then the waiting list, then Storage); with no room anywhere the egg simply keeps waiting.
 *   EGGS NEVER LEAVE the Nursery as eggs (not to Storage, not on an expedition) and a Pokémon in Storage cannot be a parent.
 * The park-wide counter `p.day` counts park days (every tick day, offline catch-up included): the parents' cooldown is measured in it.
 */
G.Park = G.Park || {};
G.Park.Nursery = (() => {
  const P = () => G.Park;
  const S = () => G.Park.Species;
  const E = () => G.Park.Economy;
  const H = () => G.Park.Habitats;
  const B = () => G.Park.Breeding;
  const CFG = () => G.Park.BreedingConfig;
  const N = () => CFG().NURSERY;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) =>
    Number.isFinite(+v) ? clamp(+v, 0, max) : d;
  const nm = (r) => P().nameOf(r);
  const away = (p, id) => !!(p.expedition && p.expedition.team.includes(id));
  const eggs = (p) => (Array.isArray(p.eggs) ? p.eggs : (p.eggs = []));
  const day = (p) => Math.floor(num(p.day));
  const round2 = (v) => Math.round(v * 100) / 100;

  // ---------------- the building and its slots ----------------

  /** The level of a park's Nursery: 0 without one. */
  const levelOf = (pk) =>
    pk && pk.buildings.includes("nursery")
      ? clamp(Math.floor(num(pk.nursery, 1)) || 1, 1, N().MAX_LEVEL)
      : 0;
  const hasNursery = (pk) => levelOf(pk) > 0;
  /** The eggs a park holds. */
  const eggsIn = (p, pk) => eggs(p).filter((e) => e.park === pk.id);
  /** { total, used, free, level, base, size } of a park's egg slots (total is 0 without a Nursery). */
  function slots(p, pk) {
    const lv = levelOf(pk);
    if (!lv)
      return {
        total: 0,
        used: eggsIn(p, pk).length,
        free: 0,
        level: 0,
        base: 0,
        size: 0,
      };
    const base = N().levels[lv].slots;
    const size = N().SIZE_SLOTS.reduce(
      (t, [step, n]) => t + (num(pk.size) >= step ? n : 0),
      0,
    );
    const total = Math.min(N().MAX_SLOTS, base + size);
    const used = eggsIn(p, pk).length;
    return {
      total,
      used,
      free: Math.max(0, total - used),
      level: lv,
      base,
      size,
    };
  }

  /** What the next Nursery level would cost and whether it can be bought: { ok, why, level, next, cost: { coins, rp }, rank, atMax } */
  function upgradeInfo(p, pk) {
    const lv = levelOf(pk);
    if (!lv)
      return {
        ok: false,
        why: `${pk.name} has no Nursery yet.`,
        level: 0,
        next: 0,
        atMax: false,
      };
    if (lv >= N().MAX_LEVEL)
      return {
        ok: false,
        why: "The Nursery is at its highest level.",
        level: lv,
        next: 0,
        atMax: true,
      };
    const row = N().levels[lv + 1],
      up = row.up;
    const reasons = [];
    if (E().rank(p.rep) < up.rank)
      reasons.push(
        `Needs reputation rank ${up.rank} (${E().rankName(up.rank)}); you are ${E().rankOf(p.rep)}.`,
      );
    if (p.coins < up.coins)
      reasons.push(`Needs ${up.coins} coins; you have ${Math.floor(p.coins)}.`);
    if (p.rp < up.rp)
      reasons.push(`Needs ${up.rp} research; you have ${Math.floor(p.rp)}.`);
    return {
      ok: !reasons.length,
      why: reasons[0] || "",
      reasons,
      level: lv,
      next: lv + 1,
      atMax: false,
      cost: { coins: up.coins, rp: up.rp },
      rank: up.rank,
      row,
    };
  }
  /** Buys the next level: coins and research. → the upgradeInfo (ok = false when nothing was bought) */
  function upgrade(p, pk) {
    const u = upgradeInfo(p, pk);
    if (!u.ok) return u;
    E().add(p, "coins", -u.cost.coins);
    E().add(p, "rp", -u.cost.rp);
    pk.nursery = u.next;
    return u;
  }
  /** The upkeep a Nursery adds to its park a day (coins; habitats.js upkeepOf asks for it instead of the building's flat value). */
  const upkeepOf = (pk) => {
    const lv = levelOf(pk);
    return lv ? N().levels[lv].upkeep : 0;
  };

  // ---------------- who can be a parent ----------------

  /** Park days left before a resident can parent another egg (0 = ready). */
  const cooldownLeft = (p, r) =>
    Math.max(0, num(r.parent && r.parent.until) - day(p));
  /** "about 9 minutes" for park days. */
  const minutes = (days) => {
    const m = Math.ceil((days * CFG().DAY_SECONDS) / 60);
    return m <= 1 ? "about a minute" : `about ${m} minutes`;
  };

  /**
   * Why one resident cannot be a parent right now: [reasons] (empty when it can). `o.ignore` = { cooldown, conditions } (dev tools).
   * Friendship, happiness and cooldown are the player's to fix; a species that never has eggs is permanent.
   */
  function parentIssues(p, r, o = {}) {
    const out = [],
      ig = o.ignore || {},
      C = CFG().PAIR;
    const no = B().noEggs(r.dex);
    if (no) out.push(`${nm(r)} cannot have eggs: ${B().NO_EGGS_TEXT[no]}.`);
    if (away(p, r.id)) out.push(`${nm(r)} is out on an expedition.`);
    if (!ig.conditions) {
      if (r.friend < C.friend)
        out.push(
          `${nm(r)} needs friendship ${C.friend} first (it is ${Math.floor(r.friend)}).`,
        );
      if (r.happy < C.happy)
        out.push(
          `${nm(r)} is not happy enough (happiness ${r.happy}, needs ${C.happy}).`,
        );
    }
    const cd = cooldownLeft(p, r);
    if (cd > 0 && !ig.cooldown)
      out.push(`${nm(r)} is resting from its last egg (${minutes(cd)} more).`);
    return out;
  }

  /**
   * Can these two make an egg now, and what would it be? Every reason, in the order a screen lists them.
   * → { ok, why, reasons, a, b, park, compat, days, berries, eggBase (the species the egg hatches as, before the sibling roll), cost }
   * `o.ignore` = { cooldown, conditions } for the dev tools (never used by the game screens).
   */
  function canPair(p, aId, bId, o = {}) {
    const a = P().find(p, aId),
      b = P().find(p, bId);
    const reasons = [];
    const res = (extra = {}) =>
      Object.assign(
        { ok: !reasons.length, why: reasons[0] || "", reasons, a, b },
        extra,
      );
    if (!a || !b) return (reasons.push("Pick two Pokémon."), res());
    if (a === b) return (reasons.push("Pick two different Pokémon."), res());
    if (a.park !== b.park)
      return (
        reasons.push(
          `${nm(a)} and ${nm(b)} live in different parks: they have to meet in the same one.`,
        ),
        res()
      );
    const pk = P().parkOf(p, a.park);
    const lv = levelOf(pk);
    const ig = o.ignore || {};
    if (!lv)
      reasons.push(
        `${pk.name} has no Nursery. Build one in Land and buildings.`,
      );
    else if (!slots(p, pk).free)
      reasons.push(
        `The Nursery of ${pk.name} is full (${slots(p, pk).used}/${slots(p, pk).total} eggs). Hatch an egg first, or upgrade the Nursery.`,
      );
    reasons.push(...parentIssues(p, a, o), ...parentIssues(p, b, o));
    const c = B().compat(a, b);
    if (!c.ok) reasons.push(c.why);
    let days = 0,
      berries = 0,
      eggBase = null;
    if (c.ok) {
      eggBase = B().eggBase(a, b);
      days = B().hatchDays(eggBase);
      berries = B().berriesFor(days);
    }
    if (!ig.conditions && pk) {
      const hl = H().health(p, pk);
      if (hl.comfort < CFG().PAIR.comfort)
        reasons.push(
          `${pk.name} is not comfortable enough for an egg (comfort ${hl.comfort}, needs ${CFG().PAIR.comfort}). Tidy the pond, repair the fence or decorate.`,
        );
      if (c.ok && p.berries < berries)
        reasons.push(
          `The pair needs ${berries} berries as food; you have ${Math.floor(p.berries)}.`,
        );
    }
    return res({
      park: pk,
      compat: c,
      days,
      berries,
      eggBase,
      cost: { berries },
    });
  }

  // ---------------- making an egg ----------------

  /**
   * Pushes a fresh egg record (the one place an egg is made). `o` = { park, dex, seed, pers, trait, pa, pb, from, prog, need, shiny, parents }.
   * Whether it is SHINY is rolled here from its own seed (shiny.js: a small base chance, more with a shiny parent in `o.parents`); `o.shiny`
   * true / false decides it instead (the dev tools). The flag is stored only when true, and only for a species that can be shiny.
   */
  function makeEgg(p, o) {
    const dex = o.dex;
    const need = o.need || B().hatchDays(dex);
    const seed = o.seed || P().newSeed();
    const shiny = o.shiny != null ? !!o.shiny && G.Park.Shiny.eligible(dex) : G.Park.Shiny.rollEgg(seed, dex, (o.parents || [])[0], (o.parents || [])[1]);
    const e = {
      id: p.nextId++,
      park: o.park,
      seed,
      dex,
      pa: o.pa || 0,
      pb: o.pb || 0,
      pers: S().PERSONALITIES.includes(o.pers) ? o.pers : S().PERSONALITIES[0],
      trait: B() && CFG().TRAITS[o.trait] ? o.trait : "",
      need,
      prog: clamp(num(o.prog), 0, need),
      warm: 0,
      turn: { day: "", n: 0 },
      at: Date.now(),
      day: day(p),
      from: o.from === "mystery" ? "mystery" : "bred",
      ...(shiny ? { shiny: true } : {}),
    };
    eggs(p).push(e);
    return e;
  }

  /**
   * Pairs two residents: pays the berries, makes the egg (rolled from `o.seed`), starts both parents' cooldown, a little friendship
   * for each. → { ok, why?, egg, cost } (the canPair result when it refused)
   */
  function pair(p, aId, bId, o = {}) {
    const c = canPair(p, aId, bId, o);
    if (!c.ok) return c;
    const { a, b } = c;
    const seed = o.seed || P().newSeed();
    const rolled = B().roll(a, b, seed, S().PERSONALITIES);
    if (!o.ignore || !o.ignore.conditions) E().add(p, "berries", -c.berries);
    const egg = makeEgg(p, {
      park: a.park,
      dex: rolled.dex,
      seed,
      pers: rolled.pers,
      trait: rolled.trait,
      pa: a.dex,
      pb: b.dex,
      need: B().hatchDays(rolled.dex),
      parents: [a, b], // a shiny parent raises the egg's shiny chance a little
    });
    for (const r of [a, b]) {
      r.parent = {
        until: day(p) + CFG().PAIR.cooldown,
        n: Math.min(999, num(r.parent && r.parent.n) + 1),
      };
      r.friend = Math.min(100, r.friend + CFG().PAIR.bond);
    }
    return { ok: true, egg, cost: c.cost, days: egg.need, a, b };
  }

  // ---------------- care ----------------

  /** Progress per park day of an egg in its park: the Nursery's speed x the health's speed. */
  function rateOf(p, pk, h) {
    const lv = levelOf(pk);
    if (!lv) return 0;
    h = h || H().health(p, pk);
    const rs = P().Research ? P().Research.effect(p, "hatch") : 1; // research: nursery support (x1.1 development speed; 1 = none)
    return round2(N().levels[lv].speed * (CFG().CARE.health[h.label] || 1) * rs);
  }
  /** One park day of development for every egg of a park (park.js tick calls it with the health it already computed). */
  function tickPark(p, pk, h) {
    const list = eggsIn(p, pk);
    if (!list.length) return;
    const r = rateOf(p, pk, h);
    for (const e of list) e.prog = round2(Math.min(e.need, e.prog + r));
  }
  /** Is the egg ready to hatch? */
  const isReady = (e) => e.prog >= e.need - 1e-9;
  /** The share of development done, 0..1. */
  const fraction = (e) => (e.need ? clamp(e.prog / e.need, 0, 1) : 1);
  /** Estimated seconds until it is ready at the current speed (0 when ready). */
  function etaSeconds(p, e) {
    if (isReady(e)) return 0;
    const pk = P().parkOf(p, e.park);
    const r = pk ? rateOf(p, pk) : 1;
    return Math.ceil(
      ((e.need - e.prog) / Math.max(0.05, r)) * CFG().DAY_SECONDS,
    );
  }
  /** "about 4 minutes" / "less than a minute" / "ready" from seconds. */
  function etaText(sec) {
    if (sec <= 0) return "ready to hatch";
    if (sec < 60) return "less than a minute";
    const m = Math.round(sec / 60);
    return `about ${m} minute${m === 1 ? "" : "s"}`;
  }

  /** The progress the n-th warming of one egg gives (days), for the Nursery's level; 0 past the maximum. */
  const warmGain = (n, level) => {
    const W = CFG().CARE.warm;
    return n >= W.max
      ? 0
      : round2(W.first * Math.pow(W.decay, n) * N().levels[level].warm);
  };
  /** Can this egg be warmed? → { ok, why, gain, berries } */
  function canWarm(p, eggId) {
    const e = eggs(p).find((x) => x.id === eggId);
    if (!e) return { ok: false, why: "That egg is not here any more." };
    const pk = P().parkOf(p, e.park);
    if (isReady(e))
      return {
        ok: false,
        why: "The egg is ready: open it to see what hatches.",
        egg: e,
      };
    if (e.warm >= CFG().CARE.warm.max)
      return { ok: false, why: "The egg is as warm as it can be.", egg: e };
    const cost = CFG().CARE.warm.berries;
    if (p.berries < cost)
      return {
        ok: false,
        why: `Warming costs ${cost} berry; you have ${Math.floor(p.berries)}.`,
        egg: e,
      };
    return {
      ok: true,
      why: "",
      egg: e,
      gain: warmGain(e.warm, levelOf(pk) || 1),
      berries: cost,
    };
  }
  /** Warms an egg with a berry: a modest, shrinking speed-up. → { ok, why?, gain } */
  function warm(p, eggId) {
    const c = canWarm(p, eggId);
    if (!c.ok) return c;
    E().add(p, "berries", -c.berries);
    c.egg.warm++;
    c.egg.prog = round2(Math.min(c.egg.need, c.egg.prog + c.gain));
    return { ok: true, gain: c.gain, egg: c.egg };
  }

  const turnsToday = (e, now) =>
    e.turn && e.turn.day === P().dayKey(now) ? e.turn.n : 0;
  /** The progress the next turn of an egg gives today (days); 0 when the day's turns are used. */
  const turnGain = (n) => {
    const T = CFG().CARE.turn;
    return n >= T.perDay ? 0 : round2(T.first * Math.pow(T.decay, n));
  };
  /** Can this egg be turned now? → { ok, why, gain, left } */
  function canTurn(p, eggId, now = Date.now()) {
    const e = eggs(p).find((x) => x.id === eggId);
    if (!e) return { ok: false, why: "That egg is not here any more." };
    if (isReady(e))
      return {
        ok: false,
        why: "The egg is ready: open it to see what hatches.",
        egg: e,
      };
    const n = turnsToday(e, now),
      left = Math.max(0, CFG().CARE.turn.perDay - n);
    if (!left)
      return {
        ok: false,
        why: `Turned ${CFG().CARE.turn.perDay} times today: let it rest until tomorrow.`,
        egg: e,
        left: 0,
      };
    return { ok: true, why: "", egg: e, gain: turnGain(n), left };
  }
  /** Turns an egg (free, a few times a day): a small speed-up that shrinks with every turn. → { ok, why?, gain, left } */
  function turn(p, eggId, now = Date.now()) {
    const c = canTurn(p, eggId, now);
    if (!c.ok) return c;
    const e = c.egg,
      n = turnsToday(e, now);
    e.turn = { day: P().dayKey(now), n: n + 1 };
    e.prog = round2(Math.min(e.need, e.prog + c.gain));
    return { ok: true, gain: c.gain, left: c.left - 1, egg: e };
  }

  // ---------------- hatching ----------------

  /** The "born" payload a newcomer carries until it has a home (the waiting list): { pers, trait, pa, pb }. */
  const bornOf = (e) => ({ pers: e.pers, trait: e.trait, pa: e.pa, pb: e.pb });
  /** A clean `born` payload or null. */
  function cleanBorn(b) {
    if (!b || typeof b !== "object") return null;
    return {
      pers: S().PERSONALITIES.includes(b.pers) ? b.pers : S().PERSONALITIES[0],
      trait: CFG().TRAITS[b.trait] ? b.trait : "",
      pa: S().has(+b.pa) ? +b.pa : 0,
      pb: S().has(+b.pb) ? +b.pb : 0,
    };
  }
  /** Gives a newborn its inheritance and its history line: the trait, and "Hatched from an egg of X and Y in Park Z". */
  function applyBorn(r, born) {
    const b = cleanBorn(born) || { trait: "", pa: 0, pb: 0 };
    r.trait = b.trait;
    r.friend = Math.max(r.friend, CFG().HATCH.friend);
    r.hist = r.hist
      .concat({
        at: Date.now(),
        k: "hatch",
        from: b.pa,
        to: b.pb,
        lvl: r.lvl,
        park: r.park,
      })
      .slice(-24);
    return r;
  }

  /** "Hatched from an egg of Squirtle and Ditto in Meadow Park." / "Hatched from a mystery egg in ..." (a history entry as a sentence). */
  function historyLine(h, parkName) {
    const where = parkName ? ` in ${parkName}` : "";
    return h.from && h.to
      ? `Hatched from an egg of ${S().name(h.from)} and ${S().name(h.to)}${where}.`
      : `Hatched from a mystery egg${where}.`;
  }

  /** Where could the newborn live? → { where: 'park', parkId } | { where: 'pending' } | { where: 'box' } | null (no room at all). */
  function housing(p, e) {
    const order = [
      P().parkOf(p, e.park),
      ...p.parks.filter((x) => x.id !== e.park),
    ].filter(Boolean);
    if (p.residents.length < P().MAX_RESIDENTS)
      for (const pk of order) {
        const c = P().canHouse(p, e.dex, pk.id);
        if (c.ok) return { where: "park", parkId: pk.id, warn: c.warn };
      }
    if (p.pending.length < P().MAX_PENDING) return { where: "pending" };
    if (G.Park.Storage.capacity(p).free > 0) return { where: "box" };
    return null;
  }

  /** Can this egg hatch now? → { ok, why, egg, housing } */
  function canHatch(p, eggId) {
    const e = eggs(p).find((x) => x.id === eggId);
    if (!e) return { ok: false, why: "That egg is not here any more." };
    if (!isReady(e))
      return {
        ok: false,
        why: `The egg needs ${etaText(etaSeconds(p, e))} more.`,
        egg: e,
      };
    const house = housing(p, e);
    if (!house)
      return {
        ok: false,
        egg: e,
        why: "The newborn would have nowhere to live: every park is full, the waiting list is full and so is Storage. The egg keeps waiting; make some room first.",
      };
    return { ok: true, why: "", egg: e, housing: house };
  }

  /**
   * Hatches a ready egg: the newborn is housed (see housing), the egg is gone, the Pokédex credits a hatched Pokémon, the counters
   * move. → { ok, why?, dex, name, where, parkId, resident?, waiting?, stored?, egg (the record that hatched), parents: [pa, pb] }
   */
  function hatch(p, eggId, o = {}) {
    const c = canHatch(p, eggId);
    if (!c.ok) return c;
    const e = c.egg,
      born = bornOf(e),
      now = o.now || Date.now();
    eggs(p).splice(eggs(p).indexOf(e), 1);
    const out = {
      ok: true,
      dex: e.dex,
      egg: e,
      where: c.housing.where,
      parents: [e.pa, e.pb],
      trait: e.trait,
      pers: e.pers,
    };
    const D = P().Dex;
    if (c.housing.where === "park") {
      const r = P().addResident(p, e.dex, {
        seed: e.seed,
        lvl: CFG().HATCH.level,
        from: "hatched",
        friend: CFG().HATCH.friend,
        pers: e.pers,
        park: c.housing.parkId,
        shiny: !!e.shiny,
      });
      applyBorn(r, born);
      out.resident = r;
      out.parkId = r.park;
      out.name = S().name(r.dex);
      out.warn = c.housing.warn;
    } else if (c.housing.where === "pending") {
      const w = {
        id: p.nextId++,
        dex: e.dex,
        lvl: CFG().HATCH.level,
        seed: e.seed,
        from: "hatched",
        park: e.park,
        b: born,
        ...(e.shiny ? { shiny: true } : {}),
      };
      p.pending.push(w);
      D.own(p, e.dex, now);
      out.waiting = w;
      out.parkId = e.park;
      out.name = S().name(e.dex);
    } else {
      const w = {
        dex: e.dex,
        lvl: CFG().HATCH.level,
        seed: e.seed,
        from: "hatched",
        park: e.park,
        b: born,
        ...(e.shiny ? { shiny: true } : {}),
      };
      const s = G.Park.Storage.putNewcomer(p, w, now);
      out.stored = s;
      out.parkId = e.park;
      out.name = s.name;
    }
    D.hatched(p, e.dex, now);
    if (e.shiny) {
      G.Park.Shiny.caught(p, e.dex, "egg", now); // the Pokédex shiny record, the counter, the titles
      out.shiny = true;
    }
    p.stats.hatched = Math.min(1e6, num(p.stats.hatched) + 1);
    p.flags.first_hatch = 1;
    if (P().Requests) P().Requests.note(p, e.park, "hatch"); // a visitor request that asks for a hatch in this Nursery
    if (G.Park.Seasons) G.Park.Seasons.note(p, "hatch");
    if (G.Park.Goals) G.Park.Goals.note(p, "hatch");
    return out;
  }

  // ---------------- eggs from the expedition (the optional source) ----------------

  /** The wild pool of a biome as { dex, w } weighted by tier, breedable lines only, for the rank (the egg species is the line's start). */
  function sourcePool(p, biomeId) {
    const WC = G.Park.WildConfig,
      pool = WC && WC.poolOf(biomeId);
    if (!pool) return [];
    const rank = E().rank(p.rep || 0),
      W = CFG().SOURCES.weight;
    return pool.entries
      .filter(
        (x) => x.rank <= rank && B().canBreed(x.dex) && (W[x.tier] || 0) > 0,
      )
      .map((x) => ({ dex: B().data(x.dex).e, w: W[x.tier] }));
  }
  /** Draws a species of a pool by weight with a seeded roll in [0,1). */
  function draw(list, roll) {
    const total = list.reduce((t, x) => t + x.w, 0);
    let at = roll * total;
    for (const x of list) if ((at -= x.w) < 0) return x.dex;
    return list.length ? list[list.length - 1].dex : 0;
  }

  /**
   * A trip ended: may it bring a mystery egg? Seeded by the trip (a reload cannot re-roll). Only a park with a Nursery can: into a free
   * slot, else turned into research with a line. `trip` = { seed, park, rescued: n, caches: n }.
   * → null (no egg, nothing to say) | { kind: 'egg', egg, line } | { kind: 'swap', rp, line }
   */
  function fromTrip(p, trip) {
    const S_ = CFG().SOURCES;
    if (!S_.enabled) return null;
    const pk = P().parkOf(p, trip.park);
    if (!pk || !hasNursery(pk)) return null;
    const seed = trip.seed | 0 || 1;
    let source = "";
    for (let i = 0; i < Math.min(4, trip.rescued || 0) && !source; i++)
      if (P().rand(seed, 8201, i) < S_.rescue) source = "rescue";
    for (let i = 0; i < Math.min(8, trip.caches || 0) && !source; i++)
      if (P().rand(seed, 8202, i) < S_.cache) source = "cache";
    if (!source) return null;
    const dex = draw(sourcePool(p, pk.biome), P().rand(seed, 8203, 0));
    if (!dex) return null;
    const how =
      source === "rescue" ? "A grateful rescued Pokémon left" : "A cache held";
    if (!slots(p, pk).free) {
      E().add(p, "rp", S_.swap);
      return {
        kind: "swap",
        rp: S_.swap,
        line: `${how} a mystery egg, but the Nursery of ${pk.name} is full: it was turned into ${S_.swap} research instead.`,
      };
    }
    const egg = makeEgg(p, {
      park: pk.id,
      dex,
      seed: 1 + ((seed + 104729) % 2147483645),
      pers: S().PERSONALITIES[
        Math.floor(P().rand(seed, 8204, 0) * S().PERSONALITIES.length)
      ],
      trait: "",
      from: "mystery",
    });
    return {
      kind: "egg",
      egg,
      line: `${how} a mystery egg! It is in the Nursery of ${pk.name}.`,
    };
  }

  // ---------------- dev helpers (the dev tools call these; the game never does) ----------------

  /** Adds an egg of any species to a park (a Nursery is added when it has none): `o` = { dex, trait, pers, prog, ready, seed, pa, pb, from, shiny }. */
  function giveEgg(p, parkId, o = {}) {
    const pk = P().parkOf(p, parkId);
    if (!pk) return { ok: false, why: "That park does not exist." };
    if (!pk.buildings.includes("nursery")) pk.buildings.push("nursery");
    if (!levelOf(pk)) pk.nursery = 1;
    const dex = S().has(+o.dex) ? +o.dex : 1;
    const e = makeEgg(p, {
      park: pk.id,
      dex,
      seed: o.seed,
      pers: o.pers,
      trait: o.trait,
      pa: o.pa,
      pb: o.pb,
      from: o.from,
      prog: o.ready ? 1e9 : o.prog,
      shiny: !!o.shiny, // a dev egg is shiny only when asked
    });
    return { ok: true, egg: e };
  }
  /** Advances every egg of every park by `n` park days of progress (no other part of the park ticks). */
  function skipDays(p, n) {
    for (const e of eggs(p))
      e.prog = round2(Math.min(e.need, e.prog + Math.max(0, n)));
  }

  // ---------------- the save ----------------

  /** A resident's parent record: { until, n } or none. */
  const cleanParent = (v) =>
    v && typeof v === "object" && (num(v.until) > 0 || num(v.n) > 0)
      ? {
          until: Math.floor(num(v.until, 0, 1e9)),
          n: Math.floor(num(v.n, 0, 999)),
        }
      : undefined;

  /**
   * Seats eggs in the Nurseries (`list` = eggs not seated yet; with no list, every egg of the save is looked at again): an egg whose park has no
   * Nursery, no such park or no free slot goes to another Nursery with room, else to the waiting list as a newborn, else to Storage, and only
   * when there is no room anywhere does it stay where it was (over the slots, never deleted). Used by sanitize and by anything that removes a park.
   */
  function relocate(p, list) {
    const todo = list || p.eggs.splice(0);
    const room = (x) => hasNursery(x) && slots(p, x).free > 0;
    for (const e of todo) {
      let pk = P().parkOf(p, e.park);
      if (!room(pk)) {
        pk = p.parks.find(room);
        if (pk) e.park = pk.id;
      }
      if (pk && room(pk)) {
        p.eggs.push(e);
        continue;
      }
      if (!P().parkOf(p, e.park)) e.park = p.parks[0].id;
      const w = { id: e.id, dex: e.dex, lvl: 1, seed: e.seed, from: "hatched", park: e.park, b: bornOf(e), ...(e.shiny ? { shiny: true } : {}) };
      if (p.pending.length < P().MAX_PENDING + (e.shiny ? P().SHINY_PENDING : 0)) p.pending.push(w);
      else if (G.Park.Storage.capacity(p).free > 0) {
        // the id is the egg's own: the newborn record keeps it (putNewcomer makes a new one, so the egg's id is freed and nothing repeats)
        const top = Math.max(0, ...p.residents.map((r) => r.id), ...p.pending.map((x) => x.id), ...p.box.map((r) => r.id), ...p.eggs.map((x) => x.id), ...todo.map((x) => x.id));
        p.nextId = Math.max(num(p.nextId, 1), top + 1); // (during a sanitize the counter is not repaired yet)
        G.Park.Storage.putNewcomer(p, w, Date.now());
      } else p.eggs.push(e);
    }
  }

  /**
   * Cleans the Nursery part of a park read from storage, IN PLACE (park.js sanitize calls it after the residents, the waiting list
   * and Storage, with the ids taken so far in `seen`): every egg has a species of the data, bounded progress, a valid seed, personality
   * and trait, a unique id and a park with a Nursery; the surplus of a park (more eggs than slots) goes to another Nursery with room,
   * else to the waiting list as a newborn (a repair never deletes what can be kept).
   */
  function clean(p, seen, parkIds) {
    const src = (Array.isArray(p.eggs) ? p.eggs : [])
      .filter((e) => e && typeof e === "object" && S().has(+e.dex))
      .slice(0, N().MAX_EGGS);
    const out = [];
    for (const e of src) {
      let id = Math.floor(num(e.id, 0, 1e6));
      while (!id || seen.has(id)) id = Math.floor(Math.random() * 1e6) + 1;
      seen.add(id);
      const dex = +e.dex;
      const need =
        Math.floor(
          clamp(
            num(e.need, B().hatchDays(dex)),
            CFG().MIN_DAYS,
            CFG().MAX_DAYS,
          ),
        ) || B().hatchDays(dex);
      out.push({
        id,
        park: parkIds.has(e.park) ? e.park : p.parks[0].id,
        seed: Math.floor(num(e.seed, 0, 2147483646)) || 1 + (id % 2147483645),
        dex,
        pa: S().has(+e.pa) ? +e.pa : 0,
        pb: S().has(+e.pb) ? +e.pb : 0,
        pers: S().PERSONALITIES.includes(e.pers)
          ? e.pers
          : S().PERSONALITIES[0],
        trait: CFG().TRAITS[e.trait] ? e.trait : "",
        need,
        prog: round2(clamp(num(e.prog), 0, need)),
        warm: Math.floor(clamp(num(e.warm), 0, CFG().CARE.warm.max)),
        turn:
          e.turn && /^\d{4}-\d{2}-\d{2}$/.test(e.turn.day)
            ? {
                day: e.turn.day,
                n: Math.floor(clamp(num(e.turn.n), 0, CFG().CARE.turn.perDay)),
              }
            : { day: "", n: 0 },
        at: num(e.at, Date.now(), 4e12),
        day: Math.floor(num(e.day, 0, 1e9)),
        from: e.from === "mystery" ? "mystery" : "bred",
        ...(e.shiny && G.Park.Shiny.eligible(dex) ? { shiny: true } : {}), // only a species that can be shiny keeps the flag
      });
    }
    p.eggs = [];
    relocate(p, out);
  }

  return {
    levelOf,
    hasNursery,
    eggs,
    eggsIn,
    slots,
    upgradeInfo,
    upgrade,
    upkeepOf,
    cooldownLeft,
    minutes,
    parentIssues,
    canPair,
    pair,
    makeEgg,
    rateOf,
    tickPark,
    isReady,
    fraction,
    etaSeconds,
    etaText,
    warmGain,
    canWarm,
    warm,
    turnsToday,
    turnGain,
    canTurn,
    turn,
    bornOf,
    cleanBorn,
    applyBorn,
    historyLine,
    housing,
    canHatch,
    hatch,
    sourcePool,
    fromTrip,
    giveEgg,
    skipDays,
    cleanParent,
    relocate,
    clean,
  };
})();
