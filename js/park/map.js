/* ============ map.js — Pokemon Park: the bounded map of a park ============
 * A generated map built on the shared tile painter (G.Tiles.paintChunk) and prop
 * sprites (G.Tiles.propSprite / G.World.drawProp), instead of the endless seeded World.
 * STEP 0 is 24x16 tiles at 32 world units each = 768x512; the player can buy up to 7 EXPANSION STEPS (size-config.js).
 *
 *   rock walls all around, with a gate in the south wall (expeditions leave from it)
 *   a water body, a berry garden in the south-west and scattered trees, rocks and (caves) pillars
 *
 * Each BIOME (biomes.js) picks the palette (an existing G.Tiles biome), the size and place of
 * the water, and how many trees, rocks and pillars there are; the park's SEED jitters all of it,
 * so every park looks different yet always the same. Everything is deterministic: a map needs
 * no save data beyond (biome, seed, step). Maps are cheap to build and only the ACTIVE park's map
 * exists: use() builds it and frees the previous one (its baked chunks included).
 *
 * GROWING. Tile coordinates of the old map never change: a step appends a STRIP on the EAST or the NORTH side (the north
 * strips have negative y), so the gate, its apron, the building plots, the garden and every seeded prop keep their tile and
 * their id (a hash of seed, kind and tile). A map of step n is the map of step 0 plus strips 1..n, generated in that order from
 * the same seed, each strip from its own random stream and only on tiles that were NOT floor before (the old wall line included):
 * the old floor is never touched, so step n always contains step n-1 as it was. What happens to the old border:
 *   walls       the old east or north wall line is plain terrain, so it simply becomes floor (scenery can grow on it) and the
 *               new wall moves out; no tile has to be removed and no saved edit can point at a wall
 *   fence       it is drawn along the SOUTH edge only (the gate side), so it just gets longer to the east: the broken posts of
 *               the old stretch stay exactly where they were, and the repaired state (a save flag) carries over untouched
 *   water       the old body is unchanged; each strip may add a small pond of its own, kept one free tile away from the old floor
 *   the join    a dirt path continues up the middle and east, and the strip scenery uses the biome's own density
 * Seeded scenery and the sites of the strips are extended, so residents use the new space; the reachability guard, the
 * decor sanitizer and the edit grid all read the bounds of THIS scene.
 *
 * "Sites" are the named spots where residents work or rest (see residents.js); they are only
 * kept when the gate can reach them, so nobody ever gets stuck behind a pillar.
 */
G.Park = G.Park || {};
G.Park.Map = (() => {
  const SIZE = G.Park.SizeConfig;
  const W = SIZE.BASE.w,
    H = SIZE.BASE.h; // the map of step 0 (tiles); H is also the south edge of every step
  const PX = G.Sprites.PX,
    TS = G.Tiles.T * PX; // 32 world units per tile
  const WORLD_W = W * TS,
    WORLD_H = H * TS; // the world size of step 0
  const GATE = { x0: 10, x1: 13 }; // open tiles of the south wall
  const CHUNK = 8; // tiles per baked ground chunk (128 x 128 art pixels): only the ones in view are painted
  const H01 = (x, y, s) => G.U.hash(x, y, s);
  const key = (tx, ty) => tx + "," + ty;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const feet = (tx, ty) => ({ x: tx * TS + TS / 2, y: ty * TS + TS - 6 });
  const NEIGHBOURS = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  /** Stable id of a seeded prop: a 32-bit FNV-1a hash of (park seed, kind, tile). The edit mode saves these ids (decor.js). */
  function baseId(seed, type, tx, ty) {
    let h = 2166136261;
    for (const c of `${seed}:${type}:${tx},${ty}`)
      h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return "b" + (h >>> 0).toString(16).padStart(8, "0");
  }
  // Building plots (decor.js): a 2x2 footprint per building, searched ring by ring around these tile anchors.
  const PLOT_ANCHORS = [
    [4, 2],
    [9, 2],
    [14, 2],
    [19, 2], // the Nursery (the fourth building of habitats.js BUILDINGS): the first three never move, plots are found in order
    [18, 9], // the Research Lab (the fifth): lower right, so the first four plots never move
    // The last four buildings of habitats.js BUILDINGS (facilities.js), in that order; the first five plots never move. A second row below the first,
    // clear of the berry garden, the gate and the Lab; a plot with no room there is looked for in the strips the park has grown by, like the Lab's.
    [4, 6], // the Training Yard
    [8, 6], // the Workshop
    [12, 6], // the Conservation Office
    [20, 12], // the Trade Station
  ];

  /** G.Tiles palette index of a biome's `tiles` setting: a number, 'park:<id>' (a park-only palette) or the name of a rift arena. */
  const paletteOf = (t) => G.Tiles.paletteOf(t);

  // Anchors of the open-ground sites; each is moved to the nearest tile the gate can reach.
  const MEADOW_ANCHORS = [
    [8, 7],
    [14, 7],
    [10, 11],
    [16, 8],
    [6, 13],
    [13, 12],
  ];

  // Light overlays of the local weather (biomes.js): tint, and rain streaks.
  const SKY = {
    sun: { tint: "rgba(255,236,160,.07)" },
    sunbeams: { tint: "rgba(255,240,170,.08)" },
    clear: { tint: "rgba(255,255,255,.03)" },
    drizzle: { tint: "rgba(60,90,140,.12)", rain: 18 },
    rain: { tint: "rgba(40,70,120,.18)", rain: 36 },
    mist: { tint: "rgba(230,240,255,.14)" },
    fog: { tint: "rgba(225,230,240,.2)" },
    drip: { tint: "rgba(40,60,110,.1)", rain: 8 },
    draft: { tint: "rgba(120,160,220,.1)" },
    // the weather of the other six biomes (a `snow` count draws that many drifting flakes)
    breeze: { tint: "rgba(255,255,255,.04)" },
    still: { tint: "rgba(150,170,120,.08)" },
    storm: { tint: "rgba(30,40,80,.24)", rain: 44 },
    static: { tint: "rgba(255,230,120,.1)" },
    heat: { tint: "rgba(255,170,70,.12)" },
    snow: { tint: "rgba(220,235,255,.1)", snow: 34 },
    flurry: { tint: "rgba(220,235,255,.14)", snow: 60 },
    blizzard: { tint: "rgba(235,242,255,.3)", snow: 130 },
  };

  /** Builds the map of a biome from a seed at an expansion step. Pure: nothing is drawn until bake()/draw(). */
  function build(biomeId, seedIn, stepIn = 0) {
    const bio = G.Park.Biomes.get(biomeId);
    const spec = bio.map;
    const seed = seedIn | 0 || 1;
    const step = SIZE.at(biomeId, stepIn).step; // a biome that cannot grow stays at 0
    // The biome is mixed into every roll: two biomes with the same seed still get different layouts.
    const salt = G.Park.Biomes.LIST.findIndex((b) => b.id === biomeId) * 1013;
    const sceneryMul = SIZE.SCENERY[biomeId] || {
      trees: 1,
      rocks: 1,
      pillars: 0,
      grass: 1,
      pond: null,
    };

    // ---- the size: the walls of THIS step. Tile x runs 0..mapW-1, tile y runs minTy..H-1 (the south wall is H-1) ----
    const geo = SIZE.geometry(step);
    const mapW = geo.w,
      minTy = geo.north ? -geo.north : 0; // (not -0)
    const world = { x: 0, y: minTy * TS, w: mapW * TS, h: (H - minTy) * TS }; // the map in world units, walls included
    const geoAt = (s) => SIZE.geometry(s);

    // ---- terrain: border walls, a gate, a jittered water body and (caves) pillars ----
    const jit = (i, amp) => (H01(i, 1, seed + salt) - 0.5) * 2 * amp;
    const rx = spec.water.rx * (1 + jit(3, 0.08)),
      ry = spec.water.ry * (1 + jit(4, 0.08));
    const water = {
      rx,
      ry,
      cx: clamp(
        spec.water.cx + jit(1, 1.2),
        Math.min(rx + 1.5, W / 2),
        Math.max(W - 1.5 - rx, W / 2),
      ),
      cy: clamp(spec.water.cy + jit(2, 0.8), ry + 1.5, H - ry - 5),
    };
    const ponds = [water]; // ellipses of liquid: the first is the biome's body, each expansion strip may add a small one
    // A biome may have more bodies of water from the start (a bog's pools, a beach's tide pools): `map.pools`, each jittered a little.
    (spec.pools || []).forEach((e, i) => {
      const prx = e.rx * (1 + jit(20 + i * 4, 0.1)),
        pry = e.ry * (1 + jit(21 + i * 4, 0.1));
      ponds.push({
        rx: prx,
        ry: pry,
        cx: clamp(e.cx + jit(22 + i * 4, 1), prx + 1.5, W - 1.5 - prx),
        cy: clamp(e.cy + jit(23 + i * 4, 0.7), pry + 1.5, H - pry - 5),
      });
    });
    const pillars = new Set();
    const inCorridor = (tx, ty) =>
      tx >= GATE.x0 - 1 && tx <= GATE.x1 + 1 && ty >= 6;

    function rawTerrain(tx, ty) {
      if (ty >= H) return "floor";
      if (tx < 0 || tx >= mapW || ty < minTy) return "wall";
      if (ty === minTy || tx === 0 || tx === mapW - 1) return "wall";
      if (ty === H - 1)
        return tx >= GATE.x0 && tx <= GATE.x1 ? "floor" : "wall";
      if (pillars.has(key(tx, ty))) return "wall";
      if (ty >= H - 4 && inCorridor(tx, ty)) return "floor";
      for (const e of ponds) {
        const nx = (tx + 0.5 - e.cx) / e.rx,
          ny = (ty + 0.5 - e.cy) / e.ry;
        if (nx * nx + ny * ny < 1) return "liquid";
      }
      return "floor";
    }
    // Once the map is generated its terrain is a grid (painting and pathfinding ask for it thousands of times).
    let grid = null;
    const CODE = ["floor", "wall", "liquid"];
    function terrain(tx, ty) {
      if (grid && tx >= 0 && tx < mapW && ty >= minTy && ty < H)
        return CODE[grid[(ty - minTy) * mapW + tx]];
      return rawTerrain(tx, ty);
    }

    // ---- the berry garden: three bushes in a row, workers stand in front of them ----
    let gy = 9 + (H01(2, 2, seed + salt) < 0.5 ? 0 : 1);
    const gx0 = 3 + Math.floor(H01(3, 3, seed + salt) * 3);
    const gardenOk = (row) =>
      [0, 2, 4].every(
        (i) =>
          terrain(gx0 + i, row) === "floor" &&
          terrain(gx0 + i, row + 1) === "floor",
      );
    while (!gardenOk(gy) && gy < H - 4) gy++;
    const bushes = [0, 2, 4].map((i) => [gx0 + i, gy]);
    const inGarden = (tx, ty) =>
      ty >= gy - 1 && ty <= gy + 1 && tx >= gx0 - 1 && tx <= gx0 + 5;

    // ---- props: scattered from the seed on free ground, never on the paths ----
    const solid = new Set(); // tiles blocked by trees, rocks or bushes
    const props = [];
    const nearWater = (tx, ty) =>
      [-1, 0, 1].some((dy) =>
        [-1, 0, 1].some((dx) => terrain(tx + dx, ty + dy) === "liquid"),
      );
    /** The tiles scenery may stand on once the map is of step `s`: away from the walls, the corridor and the garden. */
    const wildAt = (s) => {
      const g = geoAt(s);
      return (tx, ty) =>
        tx >= 2 &&
        tx < g.w - 2 &&
        ty >= -g.north + 2 &&
        ty < H - 3 &&
        !inCorridor(tx, ty) &&
        !inGarden(tx, ty);
    };
    /** The tiles that step `s` adds: the strip on its side, from the old wall line outwards (the old floor is never part of it). */
    const isNewAt = (s) => {
      const g = geoAt(s - 1);
      return SIZE.STRIPS[s - 1][0] === "east" ? (tx) => tx >= g.w - 1 : (tx, ty) => ty <= -g.north;
    };
    let wild = wildAt(0); // the region being generated: step 0, then the strip of each step in turn
    let inRegion = (tx, ty) => wild(tx, ty);
    const freeSpot = (tx, ty) =>
      inRegion(tx, ty) &&
      terrain(tx, ty) === "floor" &&
      !solid.has(key(tx, ty));

    function makeProp(type, tx, ty, r, isSolid) {
      const o = {
        id: baseId(seed, type, tx, ty), // stable: a hash of (seed, kind, tile), so edits survive a change of the generator
        fixed: type === "bush", // the berry garden's bushes are part of the garden site: not editable
        type,
        tx,
        ty,
        x: tx * TS + TS / 2,
        y: ty * TS + TS - 4,
        r,
        hp: 1,
        maxHp: 1,
        flat: false,
        flash: 0,
        wiggle: H01(tx, ty, 9) * 6.28,
        solid: isSolid,
        step: curStep, // the expansion step that brought it (0 = the original park)
      };
      props.push(o);
      if (isSolid) solid.add(key(tx, ty));
      return o;
    }

    /** Places up to `count` things on random free tiles of the box (a bounded number of attempts). */
    function scatter(count, tag, ok, place, box) {
      let n = 0;
      for (let k = 0; n < count && k < count * 40; k++) {
        const tx = box.x + Math.floor(H01(k, 11, seed + salt + tag) * box.w),
          ty = box.y + Math.floor(H01(k, 12, seed + salt + tag) * box.h);
        if (!ok(tx, ty)) continue;
        place(tx, ty);
        n++;
      }
    }

    // A solid thing never cuts a floor tile off the rest: the free tiles around it must stay in one piece (checked in the strips
    // only: the original park is generated exactly as it always was). Walking the 8 tiles around, every free side must lie on one arc.
    const RING = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ]; // N NE E SE S SW W NW
    function keepsOpen(tx, ty) {
      if (!curStep) return true;
      const free = RING.map(
        ([dx, dy]) =>
          terrain(tx + dx, ty + dy) === "floor" &&
          !solid.has(key(tx + dx, ty + dy)),
      );
      const arc = Array(8).fill(-1);
      let id = -1;
      for (let i = 0; i < 8; i++)
        if (free[i]) arc[i] = free[(i + 7) % 8] && i > 0 ? arc[i - 1] : ++id;
      if (free[0] && free[7] && arc[0] !== arc[7])
        for (let i = 0; i < 8; i++) if (arc[i] === arc[7]) arc[i] = arc[0];
      return (
        new Set([0, 2, 4, 6].filter((i) => free[i]).map((i) => arc[i])).size <=
        1
      );
    }

    let curStep = 0;
    const solid0 = new Set(); // what step 0 alone puts in the way (the building plots are searched with it)
    /** Generates what one step puts on its own tiles. Step 0 is the original park, in its original order. */
    function generate(s) {
      curStep = s;
      const g = geoAt(s);
      wild = wildAt(s);
      const isNew = s ? isNewAt(s) : () => true;
      inRegion = (tx, ty) => wild(tx, ty) && isNew(tx, ty);
      // The box the random positions are drawn from: step 0 as it always was, a strip: its own bounding box.
      let box = { x: 2, y: 2, w: W - 4, h: H - 5 };
      let area = 0;
      if (s) {
        let x0 = 1e9,
          y0 = 1e9,
          x1 = -1e9,
          y1 = -1e9;
        for (let ty = -g.north; ty < H; ty++)
          for (let tx = 0; tx < g.w; tx++)
            if (inRegion(tx, ty)) {
              area++;
              x0 = Math.min(x0, tx);
              x1 = Math.max(x1, tx);
              y0 = Math.min(y0, ty);
              y1 = Math.max(y1, ty);
            }
        box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      }
      const tag = s * 1000; // each step draws from its own streams
      // How many of each: the biome's own number at step 0, its density times the area of the strip afterwards.
      const dens = (n, mul) =>
        s ? Math.round((n * mul * area) / baseArea) : n;
      if (s && sceneryMul.pond) addPond(s, tag, box, inRegion);
      // Pillars first: they change the terrain, so everything else adapts to them. They never touch
      // each other, the water or the corridor, which keeps every corner reachable.
      scatter(
        dens(spec.pillars, sceneryMul.pillars),
        900 + tag,
        (tx, ty) =>
          inRegion(tx, ty) &&
          tx >= 3 &&
          tx < g.w - 3 &&
          terrain(tx, ty) === "floor" &&
          !nearWater(tx, ty) &&
          ![-1, 0, 1].some((dy) =>
            [-1, 0, 1].some((dx) => pillars.has(key(tx + dx, ty + dy))),
          ) &&
          keepsOpen(tx, ty),
        (tx, ty) => pillars.add(key(tx, ty)),
        box,
      );
      if (!s) bushes.forEach(([tx, ty]) => makeProp("bush", tx, ty, 12, true));
      scatter(
        dens(spec.trees, sceneryMul.trees),
        100 + tag,
        (tx, ty) => freeSpot(tx, ty) && !nearWater(tx, ty) && keepsOpen(tx, ty),
        (tx, ty) => makeProp("tree", tx, ty, 13, true),
        box,
      );
      scatter(
        dens(spec.rocks, sceneryMul.rocks),
        200 + tag,
        freeSpot,
        (tx, ty) => makeProp("rock", tx, ty, 12, true),
        box,
      );
      // Tall grass tufts on free floor, away from the water's edge and the paths.
      for (let ty = box.y; ty < box.y + box.h; ty++)
        for (let tx = box.x; tx < box.x + box.w; tx++) {
          if (!freeSpot(tx, ty) || nearWater(tx, ty)) continue;
          if (
            H01(tx, ty, seed + salt + 5 + tag) <
            spec.grass * (s ? sceneryMul.grass : 1)
          )
            makeProp("grass", tx, ty, 14, false);
        }
    }

    /** A small pond of a strip: placed where it and its rim are all new ground, so it never touches the old floor. */
    function addPond(s, tag, box, ok) {
      const isNew = isNewAt(s);
      const roomy = (tx, ty) =>
        NEIGHBOURS.concat([
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
          [0, 0],
        ]).every(([dx, dy]) => {
          const x = tx + dx,
            y = ty + dy;
          return wild(x, y) && isNew(x, y) && rawTerrain(x, y) === "floor";
        });
      // The pools to try, the widest first: each is centred on a tile corner (an even number of tiles across) at a random place.
      for (const [prx, pry] of sceneryMul.pond)
        for (let k = 0; k < 40; k++) {
        const e = {
          rx: prx,
          ry: pry,
          cx: box.x + 1 + Math.floor(H01(k, 23, seed + salt + tag) * box.w),
          cy: box.y + 1 + Math.floor(H01(k, 24, seed + salt + tag) * box.h),
        };
        let fits = true;
        for (
          let ty = Math.floor(e.cy - e.ry) - 1;
          ty <= Math.ceil(e.cy + e.ry) && fits;
          ty++
        )
          for (
            let tx = Math.floor(e.cx - e.rx) - 1;
            tx <= Math.ceil(e.cx + e.rx) && fits;
            tx++
          ) {
            const nx = (tx + 0.5 - e.cx) / e.rx,
              ny = (ty + 0.5 - e.cy) / e.ry;
            if (nx * nx + ny * ny < 1 && !(roomy(tx, ty) && ok(tx, ty)))
              fits = false;
          }
        if (fits) return void ponds.push(e);
      }
    }

    // Step 0: how big the park's own scatter area is, then the generation in the original order.
    const baseArea = (() => {
      let n = 0;
      for (let ty = 2; ty < H - 3; ty++)
        for (let tx = 2; tx < W - 2; tx++) if (wildAt(0)(tx, ty)) n++;
      return n;
    })();
    generate(0);
    for (const o of props) if (o.solid) solid0.add(key(o.tx, o.ty));
    for (let s = 1; s <= step; s++) generate(s);
    // The grid of the finished terrain.
    grid = null;
    const cells = new Uint8Array(mapW * (H - minTy));
    for (let ty = minTy; ty < H; ty++)
      for (let tx = 0; tx < mapW; tx++)
        cells[(ty - minTy) * mapW + tx] = CODE.indexOf(rawTerrain(tx, ty));
    grid = cells;

    const blocked = (tx, ty) =>
      terrain(tx, ty) !== "floor" || solid.has(key(tx, ty));
    /** Can a Pokémon stand at this world position? */
    function walkable(x, y) {
      if (x < 0 || y < world.y || x >= world.w || y >= H * TS) return false;
      return !blocked(Math.floor(x / TS), Math.floor(y / TS));
    }
    /** Is the straight line between two points free of obstacles? (cheap sampling, no pathfinding) */
    function lineClear(ax, ay, bx, by) {
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 10);
      for (let i = 1; i <= n; i++)
        if (!walkable(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n))
          return false;
      return true;
    }

    // ---- reachability from the gate: sites are only kept where Pokémon can really go ----
    const START = [GATE.x0 + 1, H - 2];
    /**
     * The tiles Pokémon can reach from the gate when `block` (a Set of tile keys) is what stands in the way; `clip` limits the
     * search to some tiles (the building plots are found inside the original park).
     */
    function bfs(block = solid, clip = null) {
      const out = new Set([key(START[0], START[1])]);
      const queue = [START];
      for (let i = 0; i < queue.length; i++) {
        const [tx, ty] = queue[i];
        for (const [dx, dy] of NEIGHBOURS) {
          const nx = tx + dx,
            ny = ty + dy,
            k = key(nx, ny);
          if (
            ny >= H ||
            out.has(k) ||
            terrain(nx, ny) !== "floor" ||
            block.has(k) ||
            (clip && !clip(nx, ny))
          )
            continue;
          out.add(k);
          queue.push([nx, ny]);
        }
      }
      return out;
    }
    const reach = bfs(solid);
    const baseReach = new Set(reach); // what the seed alone leaves reachable: edits must never cut any of it off (decor.js)
    const reachable = (tx, ty) => reach.has(key(tx, ty));
    /** The reachable tile nearest to (tx, ty), scanning outwards ring by ring (deterministic). */
    function nearestReachable(tx, ty) {
      for (let r = 0; r < 8; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            if (reachable(tx + dx, ty + dy)) return [tx + dx, ty + dy];
          }
      return [GATE.x0 + 1, H - 3];
    }

    /**
     * A way from one point to another around what stands in the way: the tile path (breadth first) smoothed to the few corners
     * that matter, as world points; [] when the straight line is free and null when there is no way. Used by residents.js
     * when a walk would cross a pond, a tree or an object, which a bigger map makes common.
     */
    function route(ax, ay, bx, by) {
      if (lineClear(ax, ay, bx, by)) return [];
      const sx = Math.floor(ax / TS),
        sy = Math.floor(ay / TS),
        ex = Math.floor(bx / TS),
        ey = Math.floor(by / TS);
      if (blocked(ex, ey)) return null;
      const from = new Map([[key(sx, sy), null]]);
      const queue = [[sx, sy]];
      let found = sx === ex && sy === ey;
      for (let i = 0; i < queue.length && !found; i++) {
        const [tx, ty] = queue[i];
        for (const [dx, dy] of NEIGHBOURS) {
          const nx = tx + dx,
            ny = ty + dy,
            k = key(nx, ny);
          if (from.has(k) || ny >= H || blocked(nx, ny)) continue;
          from.set(k, key(tx, ty));
          if (nx === ex && ny === ey) found = true;
          queue.push([nx, ny]);
        }
      }
      if (!found) return null;
      const tiles = [];
      for (let k = key(ex, ey); k; k = from.get(k))
        tiles.push(k.split(",").map(Number));
      tiles.reverse();
      const pts = [
        { x: ax, y: ay },
        ...tiles.slice(1, -1).map(([tx, ty]) => feet(tx, ty)),
        { x: bx, y: by },
      ];
      const out = [];
      for (let i = 0; i < pts.length - 1;) {
        let j = pts.length - 1;
        while (j > i + 1 && !lineClear(pts[i].x, pts[i].y, pts[j].x, pts[j].y))
          j--;
        if (j < pts.length - 1) out.push(pts[j]);
        i = j;
      }
      return out;
    }

    // ---- building plots: a 2x2 footprint per building (in the order of Habitats.BUILDINGS) and a door row below it ----
    // Found inside the original park with what step 0 puts there, so a plot never moves when the park grows.
    const plots = [];
    const plotTaken = new Set();
    const wild0 = wildAt(0);
    const plotReach = step
      ? bfs(solid0, (tx, ty) => tx <= W - 2 && ty >= 1)
      : baseReach;
    const plotFree = (tx, ty) =>
      wild0(tx, ty) &&
      terrain(tx, ty) === "floor" &&
      !solid.has(key(tx, ty)) &&
      !plotTaken.has(key(tx, ty)) &&
      plotReach.has(key(tx, ty));
    for (const [ax, ay] of PLOT_ANCHORS) {
      let found = null;
      for (let r = 0; r < 22 && !found; r++) // (14 before: a park whose plot was not found that close now looks a little further)
        for (let dy = -r; dy <= r && !found; dy++)
          for (let dx = -r; dx <= r && !found; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const tx = ax + dx,
              ty = ay + dy;
            const tiles = [
              [tx, ty],
              [tx + 1, ty],
              [tx, ty + 1],
              [tx + 1, ty + 1],
              [tx, ty + 2],
              [tx + 1, ty + 2],
            ];
            if (tiles.every(([x, y]) => plotFree(x, y)))
              found = { tx, ty, w: 2, h: 2, tiles };
          }
      if (found) found.tiles.forEach(([x, y]) => plotTaken.add(key(x, y)));
      plots.push(found);
    }
    // A plot the original park had no room for (a lake or a swamp leaves little open ground) is looked for in the strips the park has
    // grown by, strip 1 first and, inside a strip, ring by ring round its anchor: the first fit wins, and a plot found stays where it is
    // while the park keeps growing (the strips and what stands in them never change). At step 0 nothing is added.
    for (let i = 0; i < plots.length; i++) {
      if (plots[i]) continue;
      const [ax, ay] = PLOT_ANCHORS[i];
      for (let n = 1; n <= step && !plots[i]; n++) {
        const g = geoAt(n),
          fresh = isNewAt(n),
          open = wildAt(n);
        const free = (tx, ty) => fresh(tx, ty) && open(tx, ty) && terrain(tx, ty) === "floor" && !solid.has(key(tx, ty)) && !plotTaken.has(key(tx, ty)) && reach.has(key(tx, ty));
        const far = Math.max(g.w, g.north + H);
        for (let r = 0; r < far && !plots[i]; r++)
          for (let dy = -r; dy <= r && !plots[i]; dy++)
            for (let dx = -r; dx <= r && !plots[i]; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
              const tx = ax + dx,
                ty = ay + dy;
              const tiles = [[tx, ty], [tx + 1, ty], [tx, ty + 1], [tx + 1, ty + 1], [tx, ty + 2], [tx + 1, ty + 2]];
              if (tiles.every(([x, y]) => free(x, y))) {
                plots[i] = { tx, ty, w: 2, h: 2, tiles };
                tiles.forEach(([x, y]) => plotTaken.add(key(x, y)));
              }
            }
      }
    }

    /** Tiles the edit mode keeps clear: the gate apron, the berry garden and the building plots (and their doors). */
    function reserved(tx, ty) {
      if (ty >= H - 3 && tx >= GATE.x0 - 1 && tx <= GATE.x1 + 1) return "gate";
      if (inGarden(tx, ty)) return "garden";
      if (plotTaken.has(key(tx, ty))) return "plot";
      return null;
    }

    /**
     * The picture of a building plot: the finished building when it is built, the construction site while it is not (a plot
     * is reserved for each building from the start, so an unbuilt one shows its site). The art cell is 48x48 art pixels = 3 x 3
     * tiles: it spans the 2x2 footprint plus the door row below, centred on the plot, and its visible bottom (the door steps)
     * ends on the door row. The delivered hand-made art is used when it is there (and loaded); otherwise the code-drawn sprite of
     * js/park/building-art.js (same cell, same door row), so a plot is NEVER empty: a page that could not load the art, a failed
     * file or a pack without that building still shows the building or its site.
     */
    let builtIds = []; // ids of the buildings of the park on screen, set by draw() from its state
    let plotArtAsked = false;
    const buildingIds = () => Object.keys(G.Park.Habitats.BUILDINGS);
    /** Draws plot i: the building when `built`, else its construction site. false only when there is no such plot. */
    function drawPlot(ctx, i, built) {
      const pl = plots[i],
        id = buildingIds()[i],
        b = pl && id && G.Park.Habitats.BUILDINGS[id];
      if (!b) return false;
      const x = (pl.tx + pl.w / 2) * TS,
        y = (pl.ty + pl.h + 1) * TS - 6,
        art = b.art || id;
      return (
        G.Park.Art.draw(ctx, "buildings", art + (built ? "" : "-construction"), x, y) ||
        !!(G.Park.BuildingArt && G.Park.BuildingArt.draw(ctx, art, built, x, y))
      );
    }
    // Sorted by the front edge of the footprint: residents on the door row stand in front of it, those inside it behind.
    const plotDraws = plots.flatMap((pl, i) =>
      pl
        ? [
            {
              y: (pl.ty + pl.h) * TS,
              x: (pl.tx + 1) * TS,
              draw: (ctx) =>
                drawPlot(ctx, i, builtIds.includes(buildingIds()[i])),
            },
          ]
        : [],
    );

    // ---- sites ----
    const sites = { pond: [], garden: [], rest: [], gate: [], meadow: [] };
    const liquid = [];
    for (let ty = minTy + 1; ty < H - 1; ty++)
      for (let tx = 1; tx < mapW - 1; tx++)
        if (terrain(tx, ty) === "liquid") liquid.push([tx, ty]);
    // Open-ground spots: the park's own, then two per strip (along its long side), so residents wander the new land too.
    const anchors = MEADOW_ANCHORS.slice();
    for (let s = 1; s <= step; s++) {
      const g = geoAt(s),
        gp = geoAt(s - 1);
      if (SIZE.STRIPS[s - 1][0] === "east") {
        const x = Math.round((gp.w + g.w - 3) / 2);
        for (const f of [0.3, 0.72])
          anchors.push([x, Math.round(-g.north + 2 + f * (H - 6 + g.north))]);
      } else {
        const y = Math.round((-g.north + 1 - gp.north) / 2); // the middle row of the new strip
        for (const f of [0.3, 0.72])
          anchors.push([Math.round(2 + f * (g.w - 5)), y]);
      }
    }

    // ---- the layout: the seeded props that are still there plus the objects the player placed (decor.js) ----
    let hidden = new Set(); // ids of seeded props that were removed or moved (they became placed objects)
    let objects = []; // placed objects: { id, y, tiles, solid, rest, draw(ctx, t) }
    let ordered = []; // everything static, sorted by depth: the visible seeded props and the placed objects
    const visible = () => props.filter((o) => !hidden.has(o.id));

    /**
     * (Re)computes what blocks walking, what the gate reaches and the resting/working sites, from the seeded props
     * minus `edits.hidden` plus `edits.objects`. With no edits it is exactly the seeded park. Everything is rebuilt IN
     * PLACE (sets and site lists keep their identity), so the residents' references stay valid.
     */
    function layout(edits) {
      hidden = (edits && edits.hidden) || new Set();
      objects = (edits && edits.objects) || [];
      solid.clear();
      for (const o of props)
        if (o.solid && !hidden.has(o.id)) solid.add(key(o.tx, o.ty));
      for (const ob of objects)
        if (ob.solid) for (const [tx, ty] of ob.tiles) solid.add(key(tx, ty));
      reach.clear();
      for (const k of bfs(solid)) reach.add(k);
      for (const k of Object.keys(sites)) sites[k].length = 0;
      for (let ty = minTy + 1; ty < H - 1; ty++)
        for (let tx = 1; tx < mapW - 1; tx++) {
          if (blocked(tx, ty) || !reachable(tx, ty)) continue;
          // Shore: free tiles with water directly to the north, west, south or east; they face it.
          const dirs = [
            [0, -1, 4],
            [1, 0, 2],
            [0, 1, 0],
            [-1, 0, 6],
          ];
          const d = dirs.find(
            ([dx, dy]) => terrain(tx + dx, ty + dy) === "liquid",
          );
          if (d) sites.pond.push(Object.assign(feet(tx, ty), { dir: d[2] }));
        }
      for (const [tx, ty] of bushes)
        if (reachable(tx, ty + 1))
          sites.garden.push(Object.assign(feet(tx, ty + 1), { dir: 4 }));
      // Resting spots in the shade of the trees and rocks (and beside benches, nests and shelters).
      for (const o of props)
        if (
          !hidden.has(o.id) &&
          (o.type === "tree" || o.type === "rock") &&
          reachable(o.tx, o.ty + 1)
        )
          sites.rest.push(Object.assign(feet(o.tx, o.ty + 1), { dir: 0 }));
      for (const ob of objects)
        if (ob.rest && reachable(ob.rest[0], ob.rest[1]))
          sites.rest.push(
            Object.assign(feet(ob.rest[0], ob.rest[1]), { dir: 0 }),
          );
      sites.gate.push({
        x: ((GATE.x0 + GATE.x1 + 1) / 2) * TS,
        y: H * TS - 18,
        dir: 0,
      });
      for (const [ax, ay] of anchors) {
        const [tx, ty] = nearestReachable(ax, ay);
        sites.meadow.push(Object.assign(feet(tx, ty), { dir: 0 }));
      }
      // Never leave a job without a place to do it.
      if (!sites.rest.length) sites.rest.push(...sites.meadow.slice(0, 3));
      if (!sites.pond.length) sites.pond.push(...sites.meadow.slice(0, 2));
      if (!sites.garden.length) sites.garden.push(...sites.meadow.slice(2, 4));
      ordered = visible()
        .concat(objects)
        .sort((a, b) => a.y - b.y);
    }
    layout(null);

    /** A random free spot reachable in a straight line from (x, y), or null. */
    function randomSpot(x, y, rand, maxDist = 240) {
      for (let i = 0; i < 10; i++) {
        const a = rand() * 6.2832,
          d = 40 + rand() * maxDist;
        const nx = x + Math.cos(a) * d,
          ny = y + Math.sin(a) * d;
        if (walkable(nx, ny) && lineClear(x, y, nx, ny))
          return { x: nx, y: ny };
      }
      return null;
    }

    // ---- drawing ----
    // Dirt path from the gate up the middle and a branch west to the berry garden (art pixels); an expansion continues the
    // middle path north and branches east (only the ends of the old path change: they simply carry on).
    const T16 = G.Tiles.T;
    const spineX = GATE.x0 * T16 + 2 * T16;
    const PATH = [
      [
        [spineX, H * T16 - 6],
        [spineX, 8 * T16],
      ],
      [
        [spineX, (gy + 1) * T16],
        [gx0 * T16, (gy + 1) * T16],
      ],
    ];
    if (geo.north)
      PATH.push([
        [spineX, 8 * T16],
        [spineX, (minTy + 2) * T16],
      ]);
    if (geo.east)
      PATH.push([
        [spineX, 8 * T16],
        [(mapW - 3) * T16, 8 * T16],
      ]);
    function dirtField(px, py) {
      let best = 1e9;
      for (const [[ax, ay], [bx, by]] of PATH) {
        const vx = bx - ax,
          vy = by - ay,
          t = Math.max(
            0,
            Math.min(
              1,
              ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy),
            ),
          );
        best = Math.min(
          best,
          Math.hypot(px - (ax + vx * t), py - (ay + vy * t)),
        );
      }
      return 1 - best / 30;
    }

    // The ground is baked in chunks of CHUNK x CHUNK tiles, each the first time it is in view (and kept until the map is freed).
    const chunks = new Map();
    const CW = CHUNK * TS; // world size of a chunk
    function chunkImage(cx, cy) {
      const k = key(cx, cy);
      let img = chunks.get(k);
      if (!img) {
        img = G.Tiles.paintChunk(
          cx,
          cy,
          CHUNK,
          terrain,
          dirtField,
          paletteOf(spec.tiles),
          seed,
        );
        chunks.set(k, img);
      }
      return img;
    }
    /** Paints the part of the ground inside `view` (a world rect; the whole map by default), cropped to the map. */
    function drawGround(ctx, view) {
      const v = view || {
        x0: world.x,
        y0: world.y,
        x1: world.x + world.w,
        y1: world.y + world.h,
      };
      const x0 = Math.max(v.x0, world.x),
        y0 = Math.max(v.y0, world.y),
        x1 = Math.min(v.x1, world.x + world.w),
        y1 = Math.min(v.y1, world.y + world.h);
      if (x1 <= x0 || y1 <= y0) return;
      for (let cy = Math.floor(y0 / CW); cy <= Math.floor((y1 - 1) / CW); cy++)
        for (
          let cx = Math.floor(x0 / CW);
          cx <= Math.floor((x1 - 1) / CW);
          cx++
        ) {
          // The part of this chunk that lies on the map, in art pixels of the chunk and in world units.
          const wx0 = Math.max(cx * CW, world.x),
            wy0 = Math.max(cy * CW, world.y),
            wx1 = Math.min((cx + 1) * CW, world.x + world.w),
            wy1 = Math.min((cy + 1) * CW, world.y + world.h);
          ctx.drawImage(
            chunkImage(cx, cy),
            (wx0 - cx * CW) / PX,
            (wy0 - cy * CW) / PX,
            (wx1 - wx0) / PX,
            (wy1 - wy0) / PX,
            wx0,
            wy0,
            wx1 - wx0 + (wx1 < world.x + world.w ? 1 : 0), // one more pixel hides the seam between two chunks
            wy1 - wy0 + (wy1 < world.y + world.h ? 1 : 0),
          );
        }
    }
    /** Paints the whole ground now (the first frame of a map, tests). */
    function bake() {
      const probe = { drawImage() {} };
      drawGround(probe, null);
      return chunks;
    }
    /** Frees the baked canvases (a switch to another park). */
    function dispose() {
      for (const c of chunks.values()) c.width = c.height = 0;
      chunks.clear();
    }

    /** Sparkles on the water, the same trick as the endless world. */
    function drawWaterSparkles(ctx, t, v) {
      ctx.fillStyle = G.Tiles.BIOMES[paletteOf(spec.tiles)].foam;
      for (const [tx, ty] of liquid) {
        if (
          v &&
          (tx * TS > v.x1 ||
            (tx + 1) * TS < v.x0 ||
            ty * TS > v.y1 ||
            (ty + 1) * TS < v.y0)
        )
          continue;
        const k = (Math.sin(t * 1.6 + H01(tx, ty, 77) * 6.28) + 1) / 2;
        ctx.globalAlpha = k * 0.7;
        ctx.fillRect(
          tx * TS +
            Math.floor(H01(tx, ty, 78) * 12 + 2) * PX +
            Math.round(k * 2) * PX,
          ty * TS + Math.floor(H01(tx, ty, 79) * 12 + 2) * PX,
          PX * 3,
          PX,
        );
      }
      ctx.globalAlpha = 1;
    }

    /** Wooden fence posts along the south side: patchy while damaged, complete once repaired. */
    function drawFence(ctx, repaired, v) {
      const y = (H - 2) * TS + 14;
      if (v && (y < v.y0 - 20 || y - 20 > v.y1)) return;
      for (let x = TS + 8; x < world.w - TS; x += 20) {
        if (v && (x < v.x0 - 40 || x > v.x1 + 20)) continue;
        if (x > GATE.x0 * TS - 6 && x < (GATE.x1 + 1) * TS + 6) continue; // the gate stays open
        const broken = !repaired && H01(x, 3, seed) < 0.4;
        if (broken && H01(x, 4, seed) < 0.5) continue; // missing post
        const h = broken ? 7 : 14;
        ctx.fillStyle = "#4a2e18";
        ctx.fillRect(x - 2, y - h - 1, 8, h + 2);
        ctx.fillStyle = "#8a5a30";
        ctx.fillRect(x - 1, y - h, 6, h);
        if (repaired) {
          ctx.fillStyle = "#6b4424";
          ctx.fillRect(x, y - 10, 22, 3);
        }
      }
    }

    /** First index of `list` (sorted by y) whose y is not above `y`. */
    function lowerBound(list, y) {
      let lo = 0,
        hi = list.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid].y < y) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    }

    /**
     * Draws the whole scene. `drawables` are entities ({ y, draw(ctx, t) }) that get
     * Y-sorted together with the props, so Pokémon walk behind trees and in front of bushes.
     * The caller has already applied the camera transform and disabled smoothing. `state.view` (a world rect) limits the work
     * to what is on screen: the ground chunks, the static things (found by their depth) and the water. Without it, everything.
     */
    function draw(ctx, t, drawables, state) {
      const v = (state && state.view) || null;
      drawGround(ctx, v);
      drawWaterSparkles(ctx, t, v);
      drawFence(ctx, !!(state && state.fence), v);
      // The static things (seeded props, placed objects) are sorted once per layout; the moving ones (residents, the
      // edit ghost) are sorted per frame and merged in, so a park with 300 objects costs one pass, not a sort.
      builtIds = (state && state.buildings) || builtIds;
      const moving =
        state && state.extra
          ? drawables.concat(state.extra)
          : drawables.slice();
      if (state && state.buildings) {
        if (!plotArtAsked) (plotArtAsked = true), G.Park.Art.preload(["buildings"]); // the plots' art loads at once, not plot by plot
        moving.push(...plotDraws);
      }
      moving.sort((a, b) => a.y - b.y);
      // Tall sprites reach up to ~110 units above their feet: those with feet far below the view can still show their top.
      let i = v ? lowerBound(ordered, v.y0 - 16) : 0;
      const iEnd = v ? lowerBound(ordered, v.y1 + 120) : ordered.length;
      let j = 0;
      while (i < iEnd || j < moving.length) {
        const o =
          j >= moving.length || (i < iEnd && ordered[i].y <= moving[j].y)
            ? ordered[i++]
            : moving[j++];
        if (v && o.x != null && (o.x < v.x0 - 80 || o.x > v.x1 + 80)) continue;
        if (o.draw) o.draw(ctx, t);
        else if (o.type === "bush") drawBush(ctx, o);
        else drawProp(ctx, o, t);
      }
      if (state && state.overlay) state.overlay(ctx, t, v);
    }
    /** A seeded prop: hand-made art when it was delivered (art.js), else the shared painter, as before. */
    function drawProp(ctx, o, t) {
      const A = G.Park.DecorArt;
      if (!(A && A.drawBase(ctx, o, t, paletteOf(spec.tiles))))
        G.World.drawProp(ctx, o, t);
    }

    /** The local weather as a light tint (and rain streaks) over what is on screen. */
    function drawSky(ctx, t, weatherId, view) {
      const sky = SKY[weatherId];
      if (!sky) return;
      const v = view || {
        x0: world.x,
        y0: world.y,
        x1: world.x + world.w,
        y1: world.y + world.h,
      };
      const x0 = Math.max(v.x0, world.x),
        y0 = Math.max(v.y0, world.y),
        w = Math.min(v.x1, world.x + world.w) - x0,
        h = Math.min(v.y1, world.y + world.h) - y0;
      if (w <= 0 || h <= 0) return;
      ctx.fillStyle = sky.tint;
      ctx.fillRect(x0, y0, w, h);
      if (sky.snow) {
        ctx.fillStyle = "rgba(255,255,255,.85)";
        for (let i = 0; i < sky.snow; i++) {
          const x = x0 + ((H01(i, 5, seed) * w + Math.sin(t * 0.8 + i) * 14 + t * 14) % w + w) % w,
            y = y0 + ((H01(i, 6, seed) * h + t * 38) % h);
          ctx.fillRect(Math.round(x), Math.round(y), i % 3 ? 2 : 3, i % 3 ? 2 : 3);
        }
      }
      if (!sky.rain) return;
      ctx.fillStyle = "rgba(190,220,255,.55)";
      for (let i = 0; i < sky.rain; i++) {
        const x = x0 + ((H01(i, 5, seed) * w + t * 40) % w),
          y = y0 + ((H01(i, 6, seed) * h + t * 260) % h);
        ctx.fillRect(Math.round(x), Math.round(y), 2, 8);
      }
    }

    /** The tiles the last expansion added (for the preview): its strip, walls included, inside the map. */
    const lastStrip = step > 0 ? isNewAt(step) : null;
    const isNewTile = (tx, ty) => !!lastStrip && lastStrip(tx, ty) && tx >= 0 && tx < mapW && ty >= minTy && ty < H;

    return {
      biome: biomeId,
      seed,
      step,
      palette: paletteOf(spec.tiles),
      W: mapW,
      H,
      minTy,
      world,
      water,
      ponds,
      pillars,
      props,
      visibleProps: visible,
      sites,
      reach,
      baseReach,
      bfs,
      solid,
      plots,
      reserved,
      drawPlot,
      plotDraws, // the plots as drawables ({ y, x, draw(ctx) }), what draw() adds when state.buildings is given (tests)
      layout,
      START,
      terrain,
      walkable,
      lineClear,
      route,
      randomSpot,
      isNewTile,
      bake,
      chunks,
      dispose,
      draw,
      drawSky,
    };
  }

  // The berry bush is not in G.Tiles (a park-only prop): a small hand-painted sprite.
  let bushImg = null;
  function bushSprite() {
    if (bushImg) return bushImg;
    const cv = document.createElement("canvas");
    cv.width = 22;
    cv.height = 18;
    const c = cv.getContext("2d");
    const r = (x, y, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    r(3, 5, 16, 11, "#1a3a18");
    r(4, 4, 14, 11, "#2f6b2c");
    r(2, 8, 18, 6, "#2f6b2c");
    r(6, 2, 10, 4, "#3d8a36");
    r(5, 5, 6, 3, "#4c9a3f");
    r(12, 9, 5, 3, "#4c9a3f");
    for (const [x, y] of [
      [6, 8],
      [11, 6],
      [15, 9],
      [9, 11],
      [4, 11],
      [13, 12],
    ]) {
      r(x, y, 3, 3, "#c23a4b");
      r(x, y, 2, 2, "#ff5f6d");
    }
    bushImg = cv;
    return cv;
  }

  function drawBush(ctx, p) {
    // The berry garden's bushes are berry bushes: the delivered picture of a ripe site, when there is one.
    if (
      G.Park.Art.any &&
      G.Park.Art.draw(ctx, "props", "site-berries-ripe", p.x, p.y)
    )
      return;
    const img = bushSprite(),
      w = img.width * PX,
      h = img.height * PX;
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r * 1.2, p.r * 0.4, 0, 0, 6.2832);
    ctx.fill();
    ctx.drawImage(img, Math.round(p.x - w / 2), Math.round(p.y - h + 2), w, h);
  }

  // ---------------- the active map ----------------
  // Only one park is on screen at a time: residents.js and the UI talk to the current scene
  // through the functions below, so switching parks is one call to use().

  let cur = null;

  /** Makes (biome, seed, step) the active map; the previous one is freed. Returns the scene. */
  function use(biomeId, seed, step = 0) {
    if (
      cur &&
      cur.biome === biomeId &&
      cur.seed === (seed | 0 || 1) &&
      cur.step === G.Park.SizeConfig.at(biomeId, step).step
    )
      return cur;
    if (cur) cur.dispose();
    cur = build(biomeId, seed, step);
    // The shared prop painter reads the World's current palette: point it at this biome's.
    if (G.World && G.World.setBiome) G.World.setBiome(cur.palette, true);
    return cur;
  }
  function dispose() {
    if (cur) cur.dispose();
    cur = null;
  }
  const need = () => {
    if (!cur)
      throw new Error("G.Park.Map.use() must be called before the map is used");
    return cur;
  };

  return {
    W,
    H,
    TS,
    WORLD_W,
    WORLD_H,
    GATE,
    CHUNK,
    build,
    use,
    dispose,
    get active() {
      return cur;
    },
    get sites() {
      return need().sites;
    },
    get props() {
      return need().props;
    },
    terrain: (x, y) => need().terrain(x, y),
    walkable: (x, y) => need().walkable(x, y),
    lineClear: (ax, ay, bx, by) => need().lineClear(ax, ay, bx, by),
    route: (ax, ay, bx, by) => need().route(ax, ay, bx, by),
    randomSpot: (x, y, rand, maxDist) => need().randomSpot(x, y, rand, maxDist),
    bake: () => need().bake(),
    draw: (ctx, t, drawables, state) => need().draw(ctx, t, drawables, state),
    drawSky: (ctx, t, weatherId, view) =>
      need().drawSky(ctx, t, weatherId, view),
  };
})();
