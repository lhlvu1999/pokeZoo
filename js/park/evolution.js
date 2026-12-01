/* ============ evolution.js — Pokemon Park: the evolution mechanic ============
 * Design doc section 6.3. The generated data (G.EVOLUTIONS) and its helpers (G.Evolution.canEvolve) say
 * what a species needs; this file builds the `state` they read from the park and gives the player
 * ways to meet every one of the SIX triggers:
 *
 *   level              experience from park work, training drills and expeditions        (park.js gainXp)
 *   friendship         sharing berries, expeditions, bond exchanges, a healthy park
 *   item               expedition finds, the Workshop (craft with coins / research / berries)
 *   time_or_weather    the real clock (day, dusk, night, full moon) and the park's weather
 *   habitat_milestone  the habitat the resident lives in, at a level (see EvoConfig.HABITAT_LEVEL)
 *   expedition_achievement  bond exchange, lessons, battles, parties, steps... (sourceOf lists them all)
 *
 * OWNER RULES: evolving is ALWAYS optional and player-confirmed, can be delayed forever, never punishes
 * and never destroys history. view() only reports; evolve() runs only when the player confirms. A resident
 * that is not ready, or whose evolved form would not fit, is cared for exactly as before.
 *
 * Everything is a pure rule over the park state (client-side, deterministic). The only clock is `o.now`.
 * Counters other modules feed (the real-time expedition module too): see addCount / onMove / onHit /
 * onSteps / onBattleEnd / onExpeditionEnd.
 */
G.Park = G.Park || {};
G.Park.Evolution = (() => {
  const P = () => G.Park,
    S = () => G.Park.Species,
    H = () => G.Park.Habitats,
    B = () => G.Park.Biomes,
    E = () => G.Park.Economy,
    EC = () => G.Park.EvoConfig;
  const DAY = 86400000;
  const nameOf = (dex) => S().name(dex);
  const isAch = (id) => !!(G.ACHIEVEMENT_DEFS && G.ACHIEVEMENT_DEFS[id]);
  const slug = (dex) =>
    nameOf(dex)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  // ---------------- the clock ----------------

  /** Days since the last new moon (0..cycle). */
  const moonAge = (now) =>
    ((((now - EC().MOON.refNewMoon) / DAY) % EC().MOON.cycleDays) +
      EC().MOON.cycleDays) %
    EC().MOON.cycleDays;
  /** A calendar rule: within a day of the astronomical full moon. */
  const isFullMoon = (now) =>
    Math.abs(moonAge(now) - EC().MOON.cycleDays / 2) <= EC().MOON.windowDays;
  /** 'day' | 'dusk' | 'night' | 'full_moon' (a night around the full moon; it also counts as night) from the LOCAL clock. */
  function timeOf(now = Date.now()) {
    const h = new Date(now).getHours(),
      t = EC().TIMES;
    if (h >= t.nightFrom || h < t.dayFrom)
      return isFullMoon(now) ? "full_moon" : "night";
    return h >= t.duskFrom ? "dusk" : "day";
  }

  // ---------------- habitats and weather ----------------

  /** Level (1..3) of one of a park's habitats: see EvoConfig.HABITAT_LEVEL. `hl` is Habitats.health(). */
  function habitatLevel(pk, type, hl) {
    const c = EC().HABITAT_LEVEL;
    const good = hl.overall >= c.goodAt ? 1 : 0;
    const fence = type === pk.biome && pk.habitats[pk.biome].fence ? 1 : 0;
    return Math.min(c.max, 1 + fence + good);
  }
  /** The habitats of a park in evolution terms: [{ id: 'meadow', level }]: the main habitat and its extra zones. */
  function habitatsOf(p, pk) {
    const hl = H().health(p, pk);
    return H()
      .homeTypes(pk)
      .map((t) => ({
        id: EC().HABITAT_ID[t] || t,
        level: habitatLevel(pk, t, hl),
      }));
  }
  /** The park's weather as evolution sees it: rain-like weather counts as 'rain'. */
  function weatherOf(pk, now) {
    const id = B().weatherNow(pk.biome, pk.seed, now).id;
    return EC().RAIN.includes(id) ? "rain" : id;
  }

  /** What every resident shares at one moment: the time and, per park, its weather and habitats (computed once). */
  function world(p, now = Date.now()) {
    const parks = {};
    for (const pk of p.parks)
      parks[pk.id] = {
        weather: weatherOf(pk, now),
        habitats: habitatsOf(p, pk),
      };
    return { now, time: timeOf(now), parks };
  }

  // ---------------- achievements ----------------

  /** Achievement ids a resident has: earned ones, the park's, and its traits (gender, fate, trained stats). */
  function achievementsOf(p, r) {
    const set = new Set([
      ...Object.keys(p.ach || {}),
      ...Object.keys(r.ach || {}),
      "gender:" + r.gender,
      "fate_" + r.fate,
      ...(P().Milestones ? P().Milestones.derived(p, r) : []), // the ones that need nothing stored (milestones.js)
    ]);
    const atk = r.cnt.train_atk || 0,
      def = r.cnt.train_def || 0;
    set.add(
      atk > def
        ? "stats_atk_gt_def"
        : def > atk
          ? "stats_def_gt_atk"
          : "stats_balanced",
    );
    return set;
  }

  /** How an achievement id is earned (or why it cannot be yet): { kind, text } or { kind: 'deferred', reason }. */
  function sourceOf(id) {
    const D = EC().DEFERRED;
    if (D[id]) return { kind: "deferred", reason: D[id] };
    if (P().Milestones && P().Milestones.SOURCES[id]) return P().Milestones.SOURCES[id];
    const [a, b, c] = id.split(":");
    const L = EC().LESSONS;
    switch (a) {
      case "bond_trade":
        return {
          kind: "exchange",
          text: "Complete a bond exchange with another resident of the same park (profile > Bonding).",
        };
      case "trade_with":
        return {
          kind: "exchange",
          text: `Complete a bond exchange with a ${b[0].toUpperCase() + b.slice(1)} that lives in the same park.`,
        };
      case "learn_move":
        return L[b]
          ? {
              kind: "lesson",
              text: `Take the ${L[b].name} lesson (${L[b].rp} research).`,
            }
          : null;
      case "learn_move_type": {
        const ls = Object.values(L).filter((l) => l.type === b);
        return ls.length
          ? {
              kind: "lesson",
              text: `Take a ${b}-type lesson (${ls.map((l) => l.name).join(" / ")}).`,
            }
          : null;
      }
      case "use_move":
        return L[b]
          ? {
              kind: "battle",
              text: `Learn ${L[b].name}, then use it ${c} times in expedition battles.`,
            }
          : null;
      case "party_with":
        return {
          kind: "party",
          text: `Go on an expedition together with a ${b[0].toUpperCase() + b.slice(1)} on the team.`,
        };
      case "party_with_type":
        return {
          kind: "party",
          text: `Go on an expedition together with a ${b}-type teammate.`,
        };
      case "walk_steps":
        return {
          kind: "steps",
          text: `Lead expeditions on foot: every tile you walk counts ${EC().COUNT.stepsPerTile} steps (${b} in all).`,
        };
      case "damage_taken":
        return {
          kind: "battle",
          text: `Take ${b} damage in a single expedition battle (each stamina lost counts ${EC().COUNT.damagePerStamina}).`,
        };
      case "gender":
      case "fate_a":
      case "fate_b":
        return {
          kind: "trait",
          text: "A trait fixed when this individual joined: it cannot be changed, only matched.",
        };
      default:
        return /^stats_/.test(id)
          ? {
              kind: "trait",
              text: "Follows its drills: Strength drills raise Attack, Guard drills Defense, equal drills keep it balanced.",
            }
          : null;
    }
  }

  function grant(r, id) {
    if (!isAch(id) || r.ach[id]) return false;
    r.ach[id] = 1;
    return true;
  }
  function addCount(r, key, n = 1) {
    r.cnt[key] = Math.min(1e6, (r.cnt[key] || 0) + n);
    return r.cnt[key];
  }
  const grantAll = (r, ids) => ids.filter((id) => grant(r, id));
  /** Achievement ids shaped `<prefix><n>` (use_move:rage_fist:20, damage_taken:49) with their number. */
  const numbered = (prefix) =>
    Object.keys(G.ACHIEVEMENT_DEFS)
      .filter((id) => id.startsWith(prefix))
      .map((id) => [id, +id.slice(prefix.length)]);

  /** A resident used a move in an expedition battle. → newly earned achievement ids. */
  function onMove(r, moveId) {
    const n = addCount(r, "use:" + moveId);
    const got = grantAll(
      r,
      numbered(`use_move:${moveId}:`)
        .filter(([, need]) => n >= need)
        .map(([id]) => id),
    );
    // A move with a style (lessons: agile ...) also counts toward `style_move:<style>` (milestones-config.js).
    const style = (EC().LESSONS[moveId] || {}).style;
    if (style && addCount(r, "style:" + style) >= EC().COUNT.styleUses) got.push(...grantAll(r, ["style_move:" + style]));
    return got;
  }
  /** A resident paid `stamina` of recoil for a move (a Double-Edge...): counts toward recoil_damage:<n> (each stamina counts like a hit). */
  function onRecoil(r, stamina) {
    const dmg = addCount(r, "recoil", stamina) * EC().COUNT.damagePerStamina;
    return grantAll(
      r,
      numbered("recoil_damage:")
        .filter(([, need]) => dmg >= need)
        .map(([id]) => id),
    );
  }
  /** A resident lost `stamina` in the current battle (tracked until the battle ends). */
  function onHit(r, stamina) {
    const dmg = addCount(r, "battle", stamina) * EC().COUNT.damagePerStamina;
    return grantAll(
      r,
      numbered("damage_taken:")
        .filter(([, need]) => dmg >= need)
        .map(([id]) => id),
    );
  }
  /** The battle is over: the per-battle damage starts again at zero. */
  function onBattleEnd(p, exp) {
    for (const id of exp.team) {
      const r = P().find(p, id);
      if (r) delete r.cnt.battle;
    }
  }
  /** `n` steps walked as the lead partner. */
  function onSteps(r, n) {
    const t = addCount(r, "steps", n);
    return grantAll(
      r,
      numbered("walk_steps:")
        .filter(([, need]) => t >= need)
        .map(([id]) => id),
    );
  }

  /**
   * An expedition ended (loot is being collected): its team gets experience and friendship, the lead walks
   * its steps and everyone earns the party achievements. `exp` = { team, how, node, steps? }: `node` is the
   * number of stops the walk made (gathers, routes opened, rests, encounters) and `steps` the steps the lead
   * walked (a stop counts EC().COUNT.stepsPerNode steps when the walk does not say).
   * → [{ id (resident), ach: [achievement id] }] for the report.
   */
  function onExpeditionEnd(p, exp) {
    const team = exp.team.map((id) => P().find(p, id)).filter(Boolean);
    const out = [];
    const towerGot = P().Milestones ? P().Milestones.onTrip(team, exp.how, exp.region) : []; // the Tower trips (milestones.js)
    const nodes = exp.node || 0;
    const steps = exp.steps != null ? exp.steps : nodes * EC().COUNT.stepsPerNode;
    for (const r of team) {
      P().gainXp(r, EC().XP.expedition[exp.how] || 0);
      r.friend = Math.min(100, r.friend + P().Traits.bond(r, EC().BOND.expedition[exp.how] || 0));
      const got = [];
      if (r === team[0] && steps > 0) got.push(...onSteps(r, steps));
      for (const t of towerGot) if (t.id === r.id) got.push(t.ach);
      if (nodes >= 1)
        for (const o of team.filter((x) => x !== r)) {
          got.push(
            ...grantAll(r, [
              "party_with:" + slug(o.dex),
              ...S()
                .types(o.dex)
                .map((t) => "party_with_type:" + t),
            ]),
          );
        }
      if (got.length) out.push({ id: r.id, ach: got });
    }
    return out;
  }

  // ---------------- bonding and training actions ----------------

  const find = (p, id) => P().find(p, id);
  const away = (p, r) => !!(p.expedition && p.expedition.team.includes(r.id));
  const note = (r, e) =>
    (r.hist = r.hist
      .concat(Object.assign({ at: Date.now(), lvl: r.lvl }, e))
      .slice(-24));

  /** Shares a berry: friendship rises (less the closer to 100 it already is). → { ok, why?, gain } */
  function feed(p, resId) {
    const r = find(p, resId);
    if (!r) return { ok: false, why: "Unknown Pokémon." };
    if (r.friend >= 100)
      return {
        ok: false,
        why: `${P().nameOf(r)} already trusts you completely.`,
      };
    if (p.berries < 1)
      return { ok: false, why: "You have no berries to share." };
    const gain = P().Traits.bond(r, EC().BOND.berry.find(([below]) => r.friend < below)[1]); // quick bond: +25%
    E().add(p, "berries", -1);
    r.friend = Math.min(100, Math.floor(r.friend) + gain);
    if (P().Requests) P().Requests.note(p, null, "feed"); // a visitor request that asks for berries shared
    if (P().Goals) P().Goals.note(p, "feed"); // a park goal that asks for berries shared
    if (P().Talk) P().Talk.note(p, "gift", r.id, { item: "berry" }); // thanks for the berry (talk.js)
    return { ok: true, gain };
  }

  /** A training drill: experience and a point toward Attack or Defense (Tyrogue-style evolutions read them). */
  function drill(p, resId, focus) {
    const r = find(p, resId),
      D = EC().DRILL;
    if (!r) return { ok: false, why: "Unknown Pokémon." };
    if (!["atk", "def"].includes(focus))
      return { ok: false, why: "Unknown drill." };
    if (away(p, r))
      return { ok: false, why: `${P().nameOf(r)} is out on an expedition.` };
    if (r.stamina < D.stamina)
      return {
        ok: false,
        why: `${P().nameOf(r)} is too tired to train (needs ${D.stamina} stamina).`,
      };
    if (p.berries < D.berries)
      return { ok: false, why: "You need a berry as a training snack." };
    r.stamina = Math.max(0, Math.round((r.stamina - D.stamina) * 10) / 10);
    E().add(p, "berries", -D.berries);
    addCount(r, "train_" + focus);
    const up = P().gainXp(r, EC().XP.drill);
    return { ok: true, up, xp: EC().XP.drill };
  }

  /** Why two residents cannot do a bond exchange (empty when they can). */
  function exchangeProblem(p, a, b) {
    const X = EC().EXCHANGE,
      nm = P().nameOf;
    if (!a || !b || a === b) return "Pick two different residents.";
    if (a.park !== b.park)
      return `${nm(a)} and ${nm(b)} live in different parks: they have to meet in the same one.`;
    for (const r of [a, b]) {
      if (away(p, r)) return `${nm(r)} is out on an expedition.`;
      if (r.friend < X.minFriend)
        return `${nm(r)} needs friendship ${X.minFriend} first (currently ${Math.floor(r.friend)}).`;
      if (r.stamina < X.stamina)
        return `${nm(r)} is too tired (needs ${X.stamina} stamina).`;
    }
    return "";
  }
  /**
   * Bond exchange: the in-park stand-in for a trade. Two friendly residents of the same park swap keepsakes;
   * both earn `bond_trade` (and `trade_with:<partner>` where the data asks for it), a little friendship and
   * a history entry. Nobody leaves. → { ok, why?, earned: { [resId]: [achievement ids] } }
   */
  function exchange(p, aId, bId) {
    const a = find(p, aId),
      b = find(p, bId);
    const why = exchangeProblem(p, a, b);
    if (why) return { ok: false, why };
    const earned = {};
    for (const [r, o] of [
      [a, b],
      [b, a],
    ]) {
      r.stamina = Math.max(
        0,
        Math.round((r.stamina - EC().EXCHANGE.stamina) * 10) / 10,
      );
      r.friend = Math.min(100, Math.floor(r.friend) + P().Traits.bond(r, EC().BOND.exchange));
      const stand = P().Milestones && S().types(o.dex).includes(P().MilestonesConfig.BUG_PARTNER_TYPE) && o.dex !== P().MilestonesConfig.SHELMET_EXCLUDE ? ["trade_with:shelmet"] : []; // Shelmet is not in the Pokédex: a Bug-type friend stands in
      earned[r.id] = grantAll(r, ["bond_trade", "trade_with:" + slug(o.dex), ...stand]);
      note(r, { k: "bond", from: r.dex, to: o.dex, park: r.park });
    }
    return { ok: true, earned };
  }

  // ---------------- lessons ----------------

  /** Can this resident take the lesson? → { ok, why?, cost } */
  function canLearn(p, resId, id) {
    const r = find(p, resId),
      L = EC().LESSONS[id];
    if (!r || !L) return { ok: false, why: "Unknown lesson." };
    if (r.learned.includes(id))
      return { ok: false, why: `${P().nameOf(r)} already knows ${L.name}.` };
    if (r.learned.length >= EC().LESSON_LIMIT)
      return {
        ok: false,
        why: `${P().nameOf(r)} can keep ${EC().LESSON_LIMIT} lessons in mind.`,
      };
    if (E().rank(p.rep) < L.rank)
      return {
        ok: false,
        why: `Needs reputation rank ${L.rank} (${E().rankName(L.rank)}).`,
        cost: L.rp,
      };
    if (p.rp < L.rp)
      return {
        ok: false,
        why: `Needs ${L.rp} research (you have ${Math.floor(p.rp)}).`,
        cost: L.rp,
      };
    return { ok: true, cost: L.rp };
  }
  /** A move lesson: costs research, adds the move to the resident's battle skills and counts as `learn_move:<id>`. */
  function learn(p, resId, id) {
    const c = canLearn(p, resId, id);
    if (!c.ok) return c;
    const r = find(p, resId),
      L = EC().LESSONS[id];
    E().add(p, "rp", -L.rp);
    r.learned.push(id);
    const earned = grantAll(r, [
      "learn_move:" + id,
      "learn_move_type:" + L.type,
    ]);
    note(r, { k: "lesson", from: r.dex, to: r.dex, m: id, park: r.park });
    return { ok: true, earned, cost: L.rp };
  }
  /** Battle moves of a resident: its two species skills plus the lessons it took. */
  const movesOf = (r) =>
    S()
      .moves(r.dex)
      .concat(r.learned.map((id) => Object.assign({ id }, EC().LESSONS[id])));

  // ---------------- items ----------------

  const itemName = (id) => (G.ITEMS_NEEDED[id] || { name: id }).name;
  const countOf = (p, id) => (p.items && p.items[id]) || 0;
  /** Workshop recipe of an item: { coins, rp, berries, rank } (cost fields only when non-zero). */
  const recipe = (id) => EC().TIERS[EC().ITEM_TIER[id]] || null;
  function canCraft(p, id) {
    const rc = recipe(id);
    if (!rc) return { ok: false, why: "Unknown item." };
    // The Workshop building makes the coins and the berries of a craft cheaper (facilities.js); without one the cost is the plain recipe.
    const plain = {
      coins: rc.coins || 0,
      rp: rc.rp || 0,
      berries: rc.berries || 0,
    };
    const cost = P().Facilities ? P().Facilities.craftCost(p, plain) : plain;
    if (E().rank(p.rep) < rc.rank)
      return {
        ok: false,
        why: `Needs reputation rank ${rc.rank} (${E().rankName(rc.rank)}).`,
        cost,
        rank: rc.rank,
      };
    if (countOf(p, id) >= 99)
      return {
        ok: false,
        why: "You already carry 99 of these.",
        cost,
        rank: rc.rank,
      };
    const lack = [];
    if (p.coins < cost.coins) lack.push(`${cost.coins} coins`);
    if (p.rp < cost.rp) lack.push(`${cost.rp} research`);
    if (p.berries < cost.berries) lack.push(`${cost.berries} berries`);
    if (lack.length)
      return {
        ok: false,
        why: `Needs ${lack.join(", ")}.`,
        cost,
        rank: rc.rank,
      };
    return { ok: true, cost, rank: rc.rank };
  }
  /** Crafts one item at the Workshop. → { ok, why?, cost } */
  function craft(p, id) {
    const c = canCraft(p, id);
    if (!c.ok) return c;
    E().add(p, "coins", -c.cost.coins);
    E().add(p, "rp", -c.cost.rp);
    E().add(p, "berries", -c.cost.berries);
    p.items[id] = countOf(p, id) + 1;
    return c;
  }

  /**
   * A resource site of the walk may turn up an evolution item. `exp` = { seed, node, team, region, loot }:
   * `node` is the site's id, so the seeded roll belongs to that site and a reload cannot re-roll it. The item
   * goes into exp.loot.items, and into the stock when the expedition ends. → item id or null
   */
  function findItem(p, exp, thorough) {
    const F = EC().FIND;
    const gatherer = exp.team.some((id) => {
      const r = P().find(p, id);
      return r && r.role === "Gatherer" && r.stamina >= 1;
    });
    const chance =
      (thorough ? F.thorough : F.quick) + (gatherer ? F.gatherer : 0);
    if (P().rand(exp.seed, 610, exp.node) >= chance) return null;
    let id;
    if (P().rand(exp.seed, 611, exp.node) < F.rare) {
      const all = Object.keys(EC().ITEM_TIER);
      id = all[P().randInt(exp.seed, 612, exp.node, all.length)];
    } else {
      const table =
        EC().REGION_FINDS[exp.region] || EC().REGION_FINDS.meadow_trail;
      let roll =
        P().rand(exp.seed, 613, exp.node) *
        table.reduce((t, [, w]) => t + w, 0);
      id = table.find(([, w]) => (roll -= w) < 0)[0];
    }
    exp.loot.items = exp.loot.items || {};
    exp.loot.items[id] = (exp.loot.items[id] || 0) + 1;
    return id;
  }
  /** Moves the items an expedition found into the stock (called by Expedition.finish). */
  function collectItems(p, items) {
    for (const id of Object.keys(items || {}))
      p.items[id] = Math.min(99, countOf(p, id) + items[id]);
  }

  // ---------------- evolution state and view ----------------

  /** The `state` G.Evolution.canEvolve reads, built from the park (see its header for the shape). */
  function stateFor(p, r, w) {
    w = w || world(p);
    const here = w.parks[r.park] || { weather: "", habitats: [] };
    return {
      level: r.lvl,
      friendship: Math.floor(r.friend),
      items: p.items,
      time: w.time,
      weather: here.weather,
      habitat: here.habitats,
      achievements: achievementsOf(p, r),
    };
  }

  /**
   * Can the evolved form live where the resident lives? A bigger form needs more space (species size, from the
   * base stat total); a form that is not bigger always fits. Never blocks caring: it only explains and offers
   * the parks that have room. → { ok, size, now, why?, rooms: [park] }
   */
  function capacity(p, r, to) {
    const pk = P().parkOf(p, r.park),
      now = H().sizeOf(r),
      size = S().get(to).size;
    if (size <= now) return { ok: true, size, now, rooms: [] };
    const cap = H().health(p, pk).capacity,
      used = cap.used - now + size;
    if (used <= cap.max) return { ok: true, size, now, rooms: [] };
    const rooms = p.parks.filter(
      (o) => o.id !== pk.id && P().canHouse(p, to, o.id, { ignoreId: r.id }).ok,
    );
    return {
      ok: false,
      size,
      now,
      rooms,
      why: `${pk.name} has no room for a ${nameOf(to)} (it takes ${size} space, ${P().nameOf(r)} takes ${now}; ${cap.used}/${cap.max} used). Free some space, repair the fence, add a zone, or move ${P().nameOf(r)} to a park with room.`,
    };
  }

  /** Short research-style advice for each kind of missing condition. */
  const HOW = {
    level: "Park jobs, training drills and expeditions earn experience.",
    friendship:
      "Share berries, go on expeditions together and keep the park healthy.",
    item: "Stones turn up at expedition resource sites and can be crafted at the Workshop (Evolve tab).",
    time: "Come back at the right time of day: it follows your clock.",
    weather: "The park weather changes every 10 minutes.",
    habitat:
      "Repair the fence and keep the park health Good (60+), or move it to a park with that habitat.",
    ach: "See how this achievement is earned below.",
  };

  /**
   * Everything the UI needs about one resident's evolution options (nothing is changed):
   * { groups: [{ to, name, ready, cap, edges: [{ index, met, conditions, missing, reasons, items }] }],
   *   ready, canConfirm, hint: { to, name, text, how } | null }
   * `conditions` carry `{ k, v, lv, met, text, reason, [deferred] }`. Branching species list every branch.
   */
  function view(p, r, o = {}) {
    // A guardian (legends.js) does not evolve: it is what it is, by its own choice.
    if (r.legend) return { groups: [], ready: false, canConfirm: false, hint: null };
    const res = G.Evolution.canEvolve(
      r.dex,
      stateFor(p, r, o.world || world(p, o.now)),
    );
    const groups = [];
    res.edges.forEach((e, index) => {
      let g = groups.find((x) => x.to === e.to);
      if (!g)
        groups.push(
          (g = { to: e.to, name: e.name, edges: [], ready: false, cap: null }),
        );
      const conditions = e.conditions.map((c) => {
        if (c.k !== "ach" || !EC().DEFERRED[c.v]) return c;
        return Object.assign({}, c, { deferred: EC().DEFERRED[c.v] });
      });
      g.edges.push({
        index,
        met: e.met,
        conditions,
        missing: conditions.filter((c) => !c.met),
        reasons: e.reasons,
        items: e.conditions.filter((c) => c.k === "item").map((c) => c.v),
      });
      g.ready = g.ready || e.met;
    });
    for (const g of groups) g.cap = capacity(p, r, g.to);
    const ready = groups.some((g) => g.ready);
    return {
      groups,
      ready,
      canConfirm: groups.some((g) => g.ready && g.cap.ok),
      hint: ready ? null : hintOf(groups),
    };
  }

  /** The nearest edge to being met: fewest missing conditions, and one that is not stuck on a deferred achievement. */
  function hintOf(groups) {
    let best = null;
    for (const g of groups)
      for (const e of g.edges) {
        const stuck = e.missing.some((c) => c.deferred) ? 1 : 0;
        const key = stuck * 100 + e.missing.length;
        if (!best || key < best.key) best = { key, g, e };
      }
    if (!best) return null;
    const first = best.e.missing.find((c) => !c.deferred) || best.e.missing[0];
    const text = best.e.missing
      .map((c) => (c.deferred ? `${c.text} (not available yet)` : c.reason))
      .join("; ");
    return {
      to: best.g.to,
      name: best.g.name,
      text,
      how: first.deferred ? first.deferred : HOW[first.k],
    };
  }

  /** Residents that can evolve right now (conditions met): [{ r, targets: [dex] }]. One shared `world`, so it is cheap. */
  function readyList(p, now) {
    const w = world(p, now);
    const out = [];
    for (const r of p.residents) {
      if (r.legend) continue; // a guardian never evolves
      const t = G.Evolution.canEvolve(r.dex, stateFor(p, r, w)).targets;
      if (t.length) out.push({ r, targets: t });
    }
    return out;
  }

  /** Every item id some resident's evolution asks for (the Workshop lists these first). */
  function wantedItems(p) {
    const ids = new Set();
    for (const r of p.residents)
      for (const e of G.Evolution.optionsFor(r.dex))
        for (const c of e.when) if (c.k === "item") ids.add(c.v);
    return ids;
  }

  // ---------------- the action ----------------

  /**
   * Evolves a resident IN PLACE (same id, nickname, friendship, history, job, park, level, stamina). The player
   * has confirmed: conditions and room are checked again, the edge's items are consumed, the species changes,
   * role and skill follow the new species, the history gets an entry, the species is discovered and the first
   * evolution into it pays a small reward. `o.edge` picks one of several alternatives to the same species
   * (otherwise the one that costs the fewest items); `o.now` is for tests.
   * → { ok, why?, from, to, edge, consumed: [item id], first, reward: { rp, rep }, shinyNote? }
   */
  function evolve(p, resId, to, o = {}) {
    const r = find(p, resId);
    const stored = !r && P().Storage && P().Storage.find(p, resId);
    if (stored)
      return {
        ok: false,
        why: `${P().nameOf(stored)} is in Storage: send it to a park to evolve.`,
      };
    if (!r) return { ok: false, why: "Unknown Pokémon." };
    if (away(p, r))
      return { ok: false, why: `${P().nameOf(r)} is out on an expedition.` };
    const v = view(p, r, o);
    const g = v.groups.find((x) => x.to === to);
    if (!g)
      return {
        ok: false,
        why: `${P().nameOf(r)} cannot evolve into ${nameOf(to)}.`,
      };
    const met = g.edges.filter((e) => e.met);
    const edge =
      o.edge != null
        ? g.edges.find((e) => e.index === o.edge)
        : met.sort((a, b) => a.items.length - b.items.length)[0];
    if (!edge || !edge.met) {
      const e0 = edge || g.edges[0];
      return { ok: false, why: e0.reasons[0] || "Not ready yet." };
    }
    if (!g.cap.ok) return { ok: false, why: g.cap.why, cap: g.cap };
    const consumed = [];
    for (const id of edge.items) {
      p.items[id] = countOf(p, id) - 1;
      if (p.items[id] <= 0) delete p.items[id];
      consumed.push(id);
    }
    const from = r.dex;
    r.dex = to;
    // A shiny stays a shiny: the flag carries over and the scene uses the shiny sheets of the new form. When that form has none, it is
    // drawn normal (the sprite code falls back) and `shinyKept` remembers why the flag may stay on a species with no sheets.
    let shinyNote = "";
    if (r.shiny) {
      if (P().Shiny.hasSheets(to)) {
        delete r.shinyKept;
        shinyNote = `${nameOf(to)} keeps its shiny colours.`;
      } else {
        r.shinyKept = true;
        shinyNote = `${nameOf(to)} is still a shiny, but it has no shiny sheets yet: it shows in its normal colours for now.`;
      }
    }
    const sp = S().get(to);
    r.role = sp.roles.includes(r.role) ? r.role : sp.roles[0];
    if (S().skill(to)) r.skill = sp.skill;
    P().Dex.evolved(p, from, to);
    p.stats.evolutions++;
    if (P().Requests) P().Requests.note(p, r.park, "evolve"); // a visitor request that asks for an evolution in this park
    if (P().Goals) P().Goals.note(p, "evolve"); // a park goal that asks for an evolution
    note(r, { k: "evolve", from, to, park: r.park });
    const shell = P().Milestones ? P().Milestones.spawnShell(p, r, from, to, { seed: p.nextId }) : null; // a Nincada with room leaves its shell: a Shedinja
    if (P().Talk) P().Talk.note(p, "evolve", r.id); // its first words in the new form (talk.js)
    const first = !p.evos[to];
    const reward = first
      ? { rp: EC().REWARD.rp, rep: EC().REWARD.rep }
      : { rp: 0, rep: 0 };
    if (first) {
      p.evos[to] = 1;
      E().add(p, "rp", reward.rp);
      E().add(p, "rep", reward.rep);
    }
    return { ok: true, from, to, edge, consumed, first, reward, ...(shell ? { shell: shell.id } : {}), ...(shinyNote ? { shinyNote } : {}) };
  }

  return {
    timeOf,
    isFullMoon,
    moonAge,
    habitatLevel,
    habitatsOf,
    weatherOf,
    world,
    stateFor,
    achievementsOf,
    sourceOf,
    grant,
    addCount,
    onMove,
    onRecoil,
    onHit,
    onBattleEnd,
    onSteps,
    onExpeditionEnd,
    feed,
    drill,
    exchangeProblem,
    exchange,
    canLearn,
    learn,
    movesOf,
    itemName,
    countOf,
    recipe,
    canCraft,
    craft,
    findItem,
    collectItems,
    capacity,
    view,
    readyList,
    wantedItems,
    evolve,
    HOW,
    slug,
  };
})();
