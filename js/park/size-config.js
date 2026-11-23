/* ============ size-config.js — Pokemon Park: park size, every number in tables ============
 * A park starts at STEP 0 (the map and limits of biomes.js, exactly as before) and the player can BUY up to MAX_STEP
 * expansions. Each step appends a strip of land to the map (map.js) and raises the resident space of the park, with a rising
 * coin price, a reputation rank gate and a little more upkeep. Pure data plus two lookups: the rules are in park.js
 * (sizeInfo / canExpand / expand), the map generation in map.js, what the numbers do for the habitat in habitats.js.
 *
 *   BASE      the map of step 0, in tiles (walls included): 24 wide, 16 high. The gate is in the south wall.
 *   STRIPS    the same for every biome: step n appends STRIPS[n-1] = [side, tiles]. Only EAST and NORTH are used, so every
 *             tile coordinate of the old map stays valid (new rows have a negative y) and the gate and its apron stay at the south.
 *             Step 7: 44 x 28 tiles, a little over three times the area of step 0 (a wall column and a prop-free margin are lost at every join).
 *   SPACE     the resident space ("size units") the park holds, in biomes.js `habitat.capacity` at step 0. Each step adds `space`
 *             to it: this is what "Size n/max" grows. Fence, zones, decoration and skills add on top of it, as before.
 *   ROWS      one table per biome, one row per step:
 *             [space, land, duty, guests, decor, price, rank, upkeep coins, upkeep berries]
 *               space   resident space gained
 *               land    land slots gained (buildings and zones; only where there is something to build on them)
 *               duty    park job slots gained
 *               guests  more species that prefer another habitat may move in
 *               decor   decoration slots gained (the rank's capacity grows by it; the 300 objects limit still applies)
 *               price   coins of THIS step (it rises with every step)
 *               rank    reputation rank needed to buy this step (never lower than the step before)
 *               upkeep  more coins and berries a park day, added to the biome's own upkeep (small: a few coins at the top)
 *   SCENERY   what the new strips are filled with, by biome (map.js): a multiplier of the biome's own density of trees,
 *             rocks, pillars and grass tufts, and the small ponds that give the strip water of its own: [rx, ry] in tiles, the first that fits is placed (the smallest is a 2 x 2 pool).
 *
 * Why these caps (the space of the biome plus all its steps): the Meadow is the flexible open land: 10 -> 30. The Forest is
 * roomy but dense: 12 -> 28. The Lake keeps a large share of its land under water: 8 -> 24. The Cave is solid but cramped and
 * costly to keep lit: 8 -> 22. Power Garden is industrial and roomy: 8 -> 26. Cold Reserve is compact: 8 -> 23. The Swamp is
 * berry-rich and wet: 9 -> 25. The Highland has the biggest dry land after the Meadow: 7 -> 27. The Coast is the most open: 9 -> 29.
 * The Desert is the smallest and hardest: 7 -> 21. All ten stay inside the 20..30 the owner asked for, and no two are alike.
 */
G.Park = G.Park || {};
G.Park.SizeConfig = (() => {
  const BASE = { w: 24, h: 16 };
  const STRIPS = [
    ["east", 5],
    ["north", 4],
    ["east", 5],
    ["north", 4],
    ["east", 5],
    ["north", 4],
    ["east", 5],
  ];
  const MAX_STEP = STRIPS.length;

  // [space, land, duty, guests, decor, price, rank, coins, berries] per step 1..7
  const ROWS = {
    meadow: [
      [3, 0, 0, 0, 10, 120, 1, 0.2, 0],
      [3, 0, 0, 1, 10, 240, 2, 0.2, 0],
      [3, 1, 1, 0, 10, 400, 2, 0.2, 0],
      [3, 0, 0, 1, 10, 650, 3, 0.2, 0],
      [3, 0, 0, 0, 10, 1000, 4, 0.2, 0],
      [3, 1, 1, 1, 10, 1500, 4, 0.2, 0],
      [2, 0, 0, 0, 10, 2200, 5, 0.2, 0],
    ],
    forest: [
      [2, 0, 0, 0, 10, 140, 1, 0.25, 0.05],
      [2, 0, 1, 1, 10, 280, 2, 0.25, 0.05],
      [2, 0, 0, 0, 10, 460, 3, 0.25, 0.05],
      [2, 0, 0, 0, 10, 750, 3, 0.25, 0.05],
      [3, 0, 1, 1, 10, 1150, 4, 0.25, 0.05],
      [3, 0, 0, 0, 10, 1730, 5, 0.25, 0.05],
      [2, 0, 0, 0, 10, 2530, 5, 0.25, 0.05],
    ],
    lake: [
      [2, 0, 0, 0, 8, 130, 1, 0.25, 0.05],
      [2, 0, 0, 0, 8, 260, 2, 0.25, 0.05],
      [2, 0, 1, 1, 8, 440, 2, 0.25, 0.05],
      [2, 1, 0, 0, 8, 720, 3, 0.25, 0.05],
      [2, 0, 0, 0, 8, 1100, 4, 0.25, 0.05],
      [3, 0, 1, 1, 8, 1650, 4, 0.25, 0.05],
      [3, 1, 0, 0, 8, 2420, 5, 0.25, 0.05],
    ],
    cave: [
      [2, 0, 0, 0, 8, 160, 2, 0.25, 0.08],
      [2, 0, 0, 0, 8, 310, 2, 0.25, 0.08],
      [2, 0, 0, 0, 8, 520, 3, 0.25, 0.08],
      [2, 0, 1, 1, 8, 850, 3, 0.25, 0.08],
      [2, 1, 0, 0, 8, 1300, 4, 0.25, 0.08],
      [2, 0, 0, 0, 8, 1950, 5, 0.25, 0.08],
      [2, 0, 1, 0, 8, 2860, 5, 0.25, 0.08],
    ],
    // Power Garden: industrial and roomy (8 -> 26), pricey to extend, a second pair of hands every few steps.
    power: [
      [3, 0, 0, 0, 9, 150, 2, 0.3, 0.03],
      [3, 0, 1, 1, 9, 300, 2, 0.3, 0.03],
      [2, 1, 0, 0, 9, 500, 3, 0.3, 0.03],
      [3, 0, 0, 1, 9, 800, 3, 0.3, 0.03],
      [3, 0, 1, 0, 9, 1250, 4, 0.3, 0.03],
      [2, 1, 0, 0, 9, 1850, 4, 0.3, 0.03],
      [2, 0, 1, 0, 9, 2700, 5, 0.3, 0.03],
    ],
    // Cold Reserve: compact and costly to keep cool (8 -> 23): small steps, few extra guests.
    cold: [
      [2, 0, 0, 0, 8, 160, 2, 0.35, 0.06],
      [2, 0, 0, 0, 8, 320, 2, 0.35, 0.06],
      [2, 0, 1, 1, 8, 520, 3, 0.35, 0.06],
      [2, 1, 0, 0, 8, 850, 3, 0.35, 0.06],
      [2, 0, 0, 0, 8, 1300, 4, 0.35, 0.06],
      [3, 0, 1, 1, 8, 1950, 5, 0.35, 0.06],
      [2, 0, 0, 0, 8, 2850, 5, 0.35, 0.06],
    ],
    // Swamp: berry-rich and wet (9 -> 25): many guests move in, little dry land to build on.
    swamp: [
      [2, 0, 0, 0, 9, 140, 2, 0.25, 0.08],
      [2, 0, 0, 1, 9, 280, 2, 0.25, 0.08],
      [2, 0, 1, 0, 9, 460, 3, 0.25, 0.08],
      [2, 1, 0, 0, 9, 750, 3, 0.25, 0.08],
      [2, 0, 0, 1, 9, 1150, 4, 0.25, 0.08],
      [3, 0, 1, 0, 9, 1700, 4, 0.25, 0.08],
      [3, 0, 0, 1, 9, 2500, 5, 0.25, 0.08],
    ],
    // Highland: the biggest dry land after the Meadow (7 -> 27): big steps, steep ledges, a long climb to buy them all.
    highland: [
      [3, 0, 0, 0, 8, 170, 2, 0.3, 0.05],
      [3, 1, 0, 0, 8, 340, 3, 0.3, 0.05],
      [3, 0, 1, 1, 8, 560, 3, 0.3, 0.05],
      [3, 0, 0, 0, 8, 900, 4, 0.3, 0.05],
      [3, 1, 1, 0, 8, 1400, 4, 0.3, 0.05],
      [3, 0, 0, 1, 8, 2100, 5, 0.3, 0.05],
      [2, 0, 1, 0, 8, 3100, 5, 0.3, 0.05],
    ],
    // Coast: the most open land (9 -> 29) and the most guests: wide, cheerful and cheap to run.
    coast: [
      [3, 0, 0, 1, 10, 150, 1, 0.2, 0.03],
      [3, 0, 1, 0, 10, 300, 2, 0.2, 0.03],
      [3, 1, 0, 1, 10, 500, 2, 0.2, 0.03],
      [3, 0, 0, 0, 10, 800, 3, 0.2, 0.03],
      [3, 0, 1, 1, 10, 1250, 4, 0.2, 0.03],
      [3, 1, 0, 0, 10, 1850, 4, 0.2, 0.03],
      [2, 0, 0, 1, 10, 2700, 5, 0.2, 0.03],
    ],
    // Desert: the smallest and hardest park (7 -> 21): slow to grow, water and food are shipped in.
    desert: [
      [2, 0, 0, 0, 8, 180, 2, 0.35, 0.1],
      [2, 0, 0, 1, 8, 360, 3, 0.35, 0.1],
      [2, 0, 0, 0, 8, 600, 3, 0.35, 0.1],
      [2, 0, 1, 0, 8, 960, 4, 0.35, 0.1],
      [2, 1, 0, 1, 8, 1500, 4, 0.35, 0.1],
      [2, 0, 0, 0, 8, 2250, 5, 0.35, 0.1],
      // The last step also opens a fifth land slot (habitat + four buildings): without it a Desert park could never hold the
      // Nursery together with the other three buildings (design doc 7.3, owner default of 2026-11-23).
      [2, 1, 1, 0, 8, 3300, 5, 0.35, 0.1],
    ],
  };

  // Multipliers of the biome's density (trees, rocks, pillars, grass), and a small pond per strip: [rx, ry] in tiles or null.
  const SCENERY = {
    meadow: { trees: 1, rocks: 1, pillars: 0, grass: 1, pond: [[1.8, 1.1], [1.1, 1.1]] },
    forest: { trees: 1.1, rocks: 1, pillars: 0, grass: 1, pond: [[1.8, 1.1], [1.1, 1.1]] },
    lake: { trees: 0.8, rocks: 1, pillars: 0, grass: 1, pond: [[2.6, 1.1], [1.8, 1.1], [1.1, 1.1]] },
    cave: { trees: 0.8, rocks: 1.1, pillars: 1, grass: 1, pond: [[1.8, 1.1], [1.1, 1.1]] },
    power: { trees: 0.7, rocks: 1.1, pillars: 1, grass: 0.8, pond: [[1.8, 1.1], [1.1, 1.1]] },
    cold: { trees: 1, rocks: 1, pillars: 0.8, grass: 0.6, pond: [[2.6, 1.1], [1.8, 1.1]] }, // frozen ponds
    swamp: { trees: 1.2, rocks: 0.4, pillars: 0, grass: 1.1, pond: [[2.6, 1.8], [1.8, 1.1], [1.1, 1.1]] }, // a bog in every strip
    highland: { trees: 0.8, rocks: 1.3, pillars: 1.2, grass: 0.9, pond: [[1.1, 1.1]] },
    coast: { trees: 0.7, rocks: 0.9, pillars: 0, grass: 0.7, pond: [[2.6, 1.1], [1.8, 1.1], [1.1, 1.1]] },
    desert: { trees: 0.8, rocks: 1, pillars: 0.9, grass: 0.5, pond: null }, // one oasis only
  };

  const COLS = [
    "space",
    "land",
    "duty",
    "guests",
    "decor",
    "price",
    "rank",
    "coins",
    "berries",
  ];
  const rowOf = (biome, step) => {
    const r = ROWS[biome] && ROWS[biome][step - 1];
    return r ? Object.fromEntries(COLS.map((c, i) => [c, r[i]])) : null;
  };
  const round2 = (v) => Math.round(v * 100) / 100;

  /** The tiles added on each side by step n (cumulative): { east, north }, and the size of the map: { w, h } (walls included). */
  function geometry(step) {
    const g = { east: 0, north: 0 };
    for (let i = 0; i < Math.min(step, MAX_STEP); i++)
      g[STRIPS[i][0]] += STRIPS[i][1];
    return {
      east: g.east,
      north: g.north,
      w: BASE.w + g.east,
      h: BASE.h + g.north,
    };
  }

  /** A saved step made safe: a whole number from 0 to MAX_STEP. */
  const clampStep = (v) =>
    Number.isFinite(+v) ? Math.max(0, Math.min(MAX_STEP, Math.floor(+v))) : 0;

  /** The land the active land policy adds at the last step of this biome (land-policy.js): 0 for every other step, and without a policy. */
  function landBonus(biome, rows, step, max, policyId) {
    const LP = G.Park.LandPolicy,
      B = G.Park.Biomes;
    if (!LP || !B || !B.has(biome)) return 0;
    return LP.lastStepBonus(B.get(biome).land, rows, step, max, policyId);
  }

  /**
   * What the steps up to `step` add together, for a biome: { step, max, w, h, space, land (the rows plus what the land policy adds at the last step), landRows (the rows alone), duty, guests, decor, upkeep: { coins,
   * berries } } (all zero at step 0). A biome with no table counts as one that cannot grow: max 0.
   */
  function at(biome, step) {
    const max = ROWS[biome] ? MAX_STEP : 0;
    const n = Math.min(clampStep(step), max);
    const t = {
      step: n,
      max,
      space: 0,
      land: 0,
      landRows: 0,
      duty: 0,
      guests: 0,
      decor: 0,
      upkeep: { coins: 0, berries: 0 },
    };
    for (let i = 1; i <= n; i++) {
      const r = rowOf(biome, i);
      t.space += r.space;
      t.landRows += r.land;
      t.duty += r.duty;
      t.guests += r.guests;
      t.decor += r.decor;
      t.upkeep.coins += r.coins;
      t.upkeep.berries += r.berries;
    }
    t.upkeep.coins = round2(t.upkeep.coins);
    t.upkeep.berries = round2(t.upkeep.berries);
    t.land = t.landRows + landBonus(biome, t.landRows, n, max);
    return Object.assign(t, { w: geometry(n).w, h: geometry(n).h });
  }

  /** The row of the NEXT step (what buying it costs and gives), or null at the top. */
  const next = (biome, step) =>
    clampStep(step) < (ROWS[biome] ? MAX_STEP : 0)
      ? rowOf(biome, clampStep(step) + 1)
      : null;

  /** The most resident space a biome's size can reach: base space + every step (the "cap" of the design doc). */
  const capOf = (biome) => {
    const b = G.Park.Biomes.get(biome);
    return b ? b.habitat.capacity + at(biome, MAX_STEP).space : 0;
  };

  return {
    BASE,
    STRIPS,
    MAX_STEP,
    ROWS,
    COLS,
    SCENERY,
    geometry,
    clampStep,
    at,
    landBonus,
    next,
    rowOf,
    capOf,
  };
})();
