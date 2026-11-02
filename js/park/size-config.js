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
 * costly to keep lit: 8 -> 22. All four stay inside the 20..30 the owner asked for, and no two are alike.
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
  };

  // Multipliers of the biome's density (trees, rocks, pillars, grass), and a small pond per strip: [rx, ry] in tiles or null.
  const SCENERY = {
    meadow: { trees: 1, rocks: 1, pillars: 0, grass: 1, pond: [[1.8, 1.1], [1.1, 1.1]] },
    forest: { trees: 1.1, rocks: 1, pillars: 0, grass: 1, pond: [[1.8, 1.1], [1.1, 1.1]] },
    lake: { trees: 0.8, rocks: 1, pillars: 0, grass: 1, pond: [[2.6, 1.1], [1.8, 1.1], [1.1, 1.1]] },
    cave: { trees: 0.8, rocks: 1.1, pillars: 1, grass: 1, pond: [[1.8, 1.1], [1.1, 1.1]] },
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

  /**
   * What the steps up to `step` add together, for a biome: { step, max, w, h, space, land, duty, guests, decor, upkeep: { coins,
   * berries } } (all zero at step 0). A biome with no table (a closed one) counts as one that cannot grow: max 0.
   */
  function at(biome, step) {
    const max = ROWS[biome] ? MAX_STEP : 0;
    const n = Math.min(clampStep(step), max);
    const t = {
      step: n,
      max,
      space: 0,
      land: 0,
      duty: 0,
      guests: 0,
      decor: 0,
      upkeep: { coins: 0, berries: 0 },
    };
    for (let i = 1; i <= n; i++) {
      const r = rowOf(biome, i);
      t.space += r.space;
      t.land += r.land;
      t.duty += r.duty;
      t.guests += r.guests;
      t.decor += r.decor;
      t.upkeep.coins += r.coins;
      t.upkeep.berries += r.berries;
    }
    t.upkeep.coins = round2(t.upkeep.coins);
    t.upkeep.berries = round2(t.upkeep.berries);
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
    next,
    rowOf,
    capOf,
  };
})();
