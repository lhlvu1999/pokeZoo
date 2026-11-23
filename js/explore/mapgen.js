/* ============ explore/mapgen.js — the seeded, bounded expedition map ============
 * generate({ seed, biome, size, rules }) is a PURE function of (seed, biome, size, rules.wildPool /
 * rules.rarePool / rules.wildSpread / rules.objectives): same input, same map, always. Nothing here uses Math.random or the clock.
 * A wildPool entry flagged `shiny: true` is ONE extra wild Pokémon placed last by a generator of its own (plain data, see config.js SHINY).
 *
 * Terrain codes (own, painted through G.Tiles.paintChunk by render.js):
 *   FLOOR 0 · WALL 1 (cliffs, hedges, rock: never walkable) · LIQUID 2 (shallow water: walkable but slow)
 * Layers over the terrain: obst (type-gated obstacles), haz (hazard zones), solid (trees/boulders).
 *
 * Shape (design doc 5.6.1): nine clearings ("nodes") on a jittered 3x3 grid joined by corridors.
 * A random spanning tree of corridors is ALWAYS open, so start -> return gate and every ungated
 * feature can be reached with no special type. Extra corridors are loops: open, a ford (wading
 * shortcut) or gated by an obstacle. Sealed pockets hang off clearings behind an obstacle: those
 * (and only those) are reachable only with the matching type. Hazards never block, they cost energy.
 *
 * A BIOME IS DATA (explore/config.js BIOMES). Besides its water, obstacle, hazard, resource and scenery mixes it may tune the SHAPE of
 * the map; every knob has the value the first four biomes always used, so leaving it out changes nothing:
 *   blob      how ragged the edge of a clearing is (2.4)            aspect   [x, y] stretch of a clearing, [1, 1]: round
 *   loops     [min, max] extra corridors that make loops (4, 5)     loopKinds  weights of an extra corridor: open / ford / gated
 *   pockets   [min, max] sealed pockets behind an obstacle (2, 3)   camps    camps on the map (3 on a map 72 wide or more, else 2)
 *   hazN      [min, max] hazard zones (3, 5)                        hazR     [min, max] radius of a hazard zone, in tiles (2.2, 3.8)
 */
G.Explore = G.Explore || {};
G.Explore.MapGen = (() => {
  const C = G.Explore.Config,
    R = G.Explore.Rng;
  const FLOOR = 0,
    WALL = 1,
    LIQUID = 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const H = (x, y, s) => G.U.hash(x, y, s);

  // Smooth value noise (the same idea as world.js, kept local so the map has no engine state).
  function vnoise(x, y, s) {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      xf = x - xi,
      yf = y - yi;
    const u = xf * xf * (3 - 2 * xf),
      v = yf * yf * (3 - 2 * yf);
    const a = H(xi, yi, s),
      b = H(xi + 1, yi, s),
      c = H(xi, yi + 1, s),
      d = H(xi + 1, yi + 1, s);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  const fbm = (x, y, s) =>
    vnoise(x, y, s) * 0.65 + vnoise(x * 2.13 + 17, y * 2.13 - 9, s + 1) * 0.35;

  /**
   * Flood fill (4-neighbour) from a tile over walkable tiles. `opened` = Set/array of obstacle ids
   * treated as open. Returns Int16Array of steps (-1 = unreachable).
   */
  function reach(m, sx, sy, opened, ignoreSolid) {
    const W = m.w,
      dist = new Int16Array(W * m.h).fill(-1);
    const open = opened instanceof Set ? opened : new Set(opened || []);
    const q = new Int32Array(W * m.h);
    let h = 0,
      t = 0;
    const s = sy * W + sx;
    dist[s] = 0;
    q[t++] = s;
    while (h < t) {
      const i = q[h++],
        x = i % W,
        y = (i / W) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0),
          ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= W || ny >= m.h) continue;
        const j = ny * W + nx;
        if (dist[j] >= 0 || m.terr[j] === WALL) continue;
        if (!ignoreSolid && m.solid[j]) continue;
        if (m.obst[j] && !open.has(m.obst[j] - 1)) continue;
        dist[j] = dist[i] + 1;
        q[t++] = j;
      }
    }
    return dist;
  }

  function generate(opts) {
    const biome = C.BIOMES[opts.biome] ? opts.biome : "meadow",
      B = C.BIOMES[biome];
    const size = clamp(
      Math.round(opts.size || C.MAP.size),
      C.MAP.min,
      C.MAP.max,
    );
    const seed = opts.seed | 0 || 1;
    const rules = opts.rules || {};
    const rng = R.make(R.mix("map", seed, biome, size));
    const W = size,
      Hh = size,
      N = W * Hh,
      bd = C.MAP.border;
    const m = {
      v: C.VERSION,
      seed,
      biome,
      size,
      w: W,
      h: Hh,
      name: B.name,
      terr: new Uint8Array(N).fill(WALL),
      solid: new Uint8Array(N),
      obst: new Uint16Array(N),
      haz: new Uint8Array(N),
      prot: new Uint8Array(N),
      nodes: [],
      pockets: [],
      obstacles: [],
      hazards: [],
      hazKinds: Object.keys(C.HAZARDS),
      sites: [],
      hidden: [],
      camps: [],
      spawns: [],
      props: [],
      landmark: null,
      injured: null,
      start: null,
      ret: null,
    };
    const at = (x, y) => y * W + x;
    const inb = (x, y) => x >= bd && y >= bd && x < W - bd && y < Hh - bd;
    const setF = (x, y, v = FLOOR) => {
      if (inb(x, y)) m.terr[at(x, y)] = v;
    };

    // ---------- 1. clearings ----------
    const cs = (W - 2 * bd) / C.MAP.cells;
    for (let gy = 0; gy < C.MAP.cells; gy++)
      for (let gx = 0; gx < C.MAP.cells; gx++) {
        const cx = bd + cs * (gx + 0.5) + rng.range(-0.16, 0.16) * cs,
          cy = bd + cs * (gy + 0.5) + rng.range(-0.16, 0.16) * cs;
        let r = rng.range(B.nodeR[0], B.nodeR[1]);
        r = Math.max(
          3.5,
          Math.min(
            r,
            cx - bd - 2,
            W - bd - 2 - cx,
            cy - bd - 2,
            Hh - bd - 2 - cy,
          ),
        );
        m.nodes.push({ id: gy * C.MAP.cells + gx, gx, gy, cx, cy, r });
      }
    const startNode =
      m.nodes[(C.MAP.cells - 1) * C.MAP.cells + rng.int(0, C.MAP.cells - 1)];
    const retNode = m.nodes[rng.int(0, C.MAP.cells - 1)];
    const blob = B.blob || 2.4,
      [ax, ay] = B.aspect || [1, 1];
    for (const n of m.nodes)
      for (
        let y = Math.floor(n.cy - n.r * ay - 3);
        y <= Math.ceil(n.cy + n.r * ay + 3);
        y++
      )
        for (
          let x = Math.floor(n.cx - n.r * ax - 3);
          x <= Math.ceil(n.cx + n.r * ax + 3);
          x++
        ) {
          const d = Math.hypot((x + 0.5 - n.cx) / ax, (y + 0.5 - n.cy) / ay);
          if (
            d <=
            n.r +
              (fbm(x / 4, y / 4, seed) - 0.5) * blob +
              (H(x, y, seed + 3) - 0.5) * 0.6
          )
            setF(x, y);
        }

    // ---------- 2. corridors: spanning tree (open) + loops ----------
    const width = B.corridor;
    function carveLegs(a, b, w) {
      const ax = Math.round(a.cx),
        ay = Math.round(a.cy),
        bx = Math.round(b.cx),
        by = Math.round(b.cy);
      const legs = rng.chance(0.5)
        ? [
            { dir: "h", y: ay, x0: Math.min(ax, bx), x1: Math.max(ax, bx) },
            { dir: "v", x: bx, y0: Math.min(ay, by), y1: Math.max(ay, by) },
          ]
        : [
            { dir: "v", x: ax, y0: Math.min(ay, by), y1: Math.max(ay, by) },
            { dir: "h", y: by, x0: Math.min(ax, bx), x1: Math.max(ax, bx) },
          ];
      for (const l of legs) carveLeg(l, w);
      return legs;
    }
    function carveLeg(l, w, undo) {
      const lo = Math.floor(w / 2);
      const put = (x, y) => {
        if (inb(x, y) && m.terr[at(x, y)] === WALL) {
          if (undo) undo.push(at(x, y));
          m.terr[at(x, y)] = FLOOR;
        }
      };
      if (l.dir === "h")
        for (let x = l.x0; x <= l.x1; x++)
          for (let j = 0; j < w; j++) put(x, l.y - lo + j);
      else
        for (let y = l.y0; y <= l.y1; y++)
          for (let j = 0; j < w; j++) put(l.x - lo + j, y);
    }

    const edges = [];
    const cells = C.MAP.cells;
    for (const n of m.nodes) {
      if (n.gx < cells - 1) edges.push([n, m.nodes[n.id + 1]]);
      if (n.gy < cells - 1) edges.push([n, m.nodes[n.id + cells]]);
      // Diagonal links make loops that cut across the map (shortcuts).
      if (n.gx < cells - 1 && n.gy < cells - 1)
        edges.push([n, m.nodes[n.id + cells + 1]]);
      if (n.gx > 0 && n.gy < cells - 1)
        edges.push([n, m.nodes[n.id + cells - 1]]);
    }
    rng.shuffle(edges);
    const uf = m.nodes.map((_, i) => i);
    const find = (i) => (uf[i] === i ? i : (uf[i] = find(uf[i])));
    const extra = [];
    for (const e of edges) {
      const ra = find(e[0].id),
        rb = find(e[1].id);
      if (ra !== rb) {
        uf[ra] = rb;
        carveLegs(e[0], e[1], width);
      } else extra.push(e);
    }
    const hasWater = B.ponds > 0;
    const loops = [];
    const lk = B.loopKinds || { open: 25, ford: 20, gated: 55 },
      [loopMin, loopMax] = B.loops || [4, 5];
    for (const e of extra.slice(0, rng.int(loopMin, loopMax))) {
      const kind = rng.weighted({
        open: lk.open,
        ford: hasWater ? lk.ford : 0,
        gated: lk.gated,
      });
      loops.push({
        a: e[0],
        b: e[1],
        kind,
        legs: carveLegs(e[0], e[1], width),
      });
    }

    // ---------- obstacle placement helpers ----------
    // A cross-section of a corridor leg: the tiles an obstacle fills, the wall tiles beside it
    // (they must be WALL so there is no way round) and the floor tiles before/after (corridor continues).
    function cross(l, pos, depth, w) {
      const lo = Math.floor(w / 2),
        tiles = [],
        sides = [],
        ends = [];
      for (let i = 0; i < depth; i++) {
        if (l.dir === "h") {
          for (let j = 0; j < w; j++) tiles.push([pos + i, l.y - lo + j]);
          sides.push([pos + i, l.y - lo - 1], [pos + i, l.y - lo + w]);
        } else {
          for (let j = 0; j < w; j++) tiles.push([l.x - lo + j, pos + i]);
          sides.push([l.x - lo - 1, pos + i], [l.x - lo + w, pos + i]);
        }
      }
      for (let j = 0; j < w; j++) {
        if (l.dir === "h")
          ends.push([pos - 1, l.y - lo + j], [pos + depth, l.y - lo + j]);
        else ends.push([l.x - lo + j, pos - 1], [l.x - lo + j, pos + depth]);
      }
      return { tiles, sides, ends };
    }
    /** Finds the position nearest the middle of a leg where an obstacle (or ford) of this size fits. */
    function findSpot(l, depth, w, avoid) {
      const lo = l.dir === "h" ? l.x0 : l.y0,
        hi = (l.dir === "h" ? l.x1 : l.y1) - depth + 1;
      const mid = (lo + hi) / 2,
        cand = [];
      for (let p = lo; p <= hi; p++) cand.push(p);
      cand.sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid));
      for (const p of cand) {
        const c = cross(l, p, depth, w);
        const okTiles = c.tiles.every(
          ([x, y]) =>
            inb(x, y) &&
            m.terr[at(x, y)] === FLOOR &&
            !m.obst[at(x, y)] &&
            avoid.every(
              (a) => Math.hypot(x + 0.5 - a.cx, y + 0.5 - a.cy) > a.r + 1.8,
            ),
        );
        if (!okTiles) continue;
        if (!c.sides.every(([x, y]) => !inb(x, y) || m.terr[at(x, y)] === WALL))
          continue;
        if (!c.ends.every(([x, y]) => inb(x, y) && m.terr[at(x, y)] !== WALL))
          continue;
        // not next to another obstacle
        if (
          c.tiles.some(([x, y]) =>
            m.obstacles.some((o) =>
              o.tiles.some(
                ([ox, oy]) => Math.abs(ox - x) + Math.abs(oy - y) < 4,
              ),
            ),
          )
        )
          continue;
        return c;
      }
      return null;
    }
    function addObstacle(kind, c, extra) {
      const o = Object.assign(
        { id: m.obstacles.length, kind, tiles: c.tiles },
        extra,
      );
      o.cx = c.tiles.reduce((s, t) => s + t[0] + 0.5, 0) / c.tiles.length;
      o.cy = c.tiles.reduce((s, t) => s + t[1] + 0.5, 0) / c.tiles.length;
      m.obstacles.push(o);
      for (const [x, y] of c.tiles) {
        m.obst[at(x, y)] = o.id + 1;
        if (kind === "deepwater") m.terr[at(x, y)] = LIQUID;
      }
      return o;
    }
    const pickKind = () => rng.weighted(B.obstacles);

    // ---------- 3. sealed pockets (behind an obstacle) ----------
    // Candidate centres are spots surrounded by solid rock; each is joined to the nearest clearing by
    // an L-shaped corridor that must itself run through solid rock, then sealed by an obstacle.
    const wantPockets = rng.int(...(B.pockets || [2, 3])),
      pr = 3;
    const candNodes = m.nodes.filter((n) => n !== startNode && n !== retNode);
    const spots = [];
    for (let py = bd + pr + 3; py < Hh - bd - pr - 3; py += 2)
      for (let px = bd + pr + 3; px < W - bd - pr - 3; px += 2) {
        let wall = true;
        for (let y = py - pr - 2; y <= py + pr + 2 && wall; y++)
          for (let x = px - pr - 2; x <= px + pr + 2; x++)
            if (m.terr[at(x, y)] !== WALL) wall = false;
        if (!wall) continue;
        let best = null,
          bdist = 1e9;
        for (const n of candNodes) {
          const d = Math.hypot(px - n.cx, py - n.cy) - n.r;
          if (d < bdist) {
            bdist = d;
            best = n;
          }
        }
        if (best && bdist >= 6 && bdist <= 13) spots.push([px, py, best]);
      }
    rng.shuffle(spots);
    for (let si = 0, made = 0; si < spots.length && made < wantPockets; si++) {
      const [px, py, n] = spots[si];
      if (m.pockets.some((q) => Math.hypot(q.tx - px, q.ty - py) < 14))
        continue;
      const nx = Math.round(n.cx),
        ny = Math.round(n.cy);
      const legs = rng.chance(0.5)
        ? [
            { dir: "h", y: ny, x0: Math.min(nx, px), x1: Math.max(nx, px) },
            { dir: "v", x: px, y0: Math.min(ny, py), y1: Math.max(ny, py) },
          ]
        : [
            { dir: "v", x: nx, y0: Math.min(ny, py), y1: Math.max(ny, py) },
            { dir: "h", y: py, x0: Math.min(nx, px), x1: Math.max(nx, px) },
          ];
      // The corridor (and 2 tiles around it) must be rock everywhere outside the clearing and the pocket.
      let clear = true;
      for (const l of legs) {
        const len = l.dir === "h" ? l.x1 - l.x0 : l.y1 - l.y0;
        for (let t = 0; t <= len && clear; t++) {
          const cx = l.dir === "h" ? l.x0 + t : l.x,
            cy = l.dir === "h" ? l.y : l.y0 + t;
          if (
            Math.hypot(cx - n.cx, cy - n.cy) <= n.r + 2.6 ||
            Math.hypot(cx - px, cy - py) <= pr + 2.2
          )
            continue;
          for (let j = -2; j <= 2 && clear; j++) {
            const xx = cx + (l.dir === "h" ? 0 : j),
              yy = cy + (l.dir === "h" ? j : 0);
            if (
              Math.hypot(xx - n.cx, yy - n.cy) > n.r + 2.6 &&
              Math.hypot(xx - px, yy - py) > pr + 2.2 &&
              m.terr[at(xx, yy)] !== WALL
            )
              clear = false;
          }
        }
      }
      if (!clear) continue;
      const undo = [];
      for (let y = py - pr; y <= py + pr; y++)
        for (let x = px - pr; x <= px + pr; x++)
          if (
            Math.hypot(x - px, y - py) <=
              pr + (H(x, y, seed + 5) - 0.5) * 0.8 &&
            m.terr[at(x, y)] === WALL
          ) {
            undo.push(at(x, y));
            m.terr[at(x, y)] = FLOOR;
          }
      for (const l of legs) carveLeg(l, 2, undo);
      const kind = pickKind(),
        depth = C.OBSTACLES[kind].depth;
      let spot = null;
      for (const l of legs
        .slice()
        .sort(
          (p, q) =>
            (q.dir === "h" ? q.x1 - q.x0 : q.y1 - q.y0) -
            (p.dir === "h" ? p.x1 - p.x0 : p.y1 - p.y0),
        )) {
        spot = findSpot(l, depth, 2, [
          n,
          { cx: px + 0.5, cy: py + 0.5, r: pr },
        ]);
        if (spot) break;
      }
      if (!spot) {
        for (const i of undo) m.terr[i] = WALL;
        continue;
      }
      const o = addObstacle(kind, spot, { pocket: m.pockets.length });
      m.pockets.push({
        id: m.pockets.length,
        node: n.id,
        cx: px + 0.5,
        cy: py + 0.5,
        r: pr,
        obstacle: o.id,
        tx: px,
        ty: py,
        legs,
      });
      made++;
    }

    // ---------- 4. loops: gated shortcuts and fords ----------
    for (const lp of loops) {
      const legs = lp.legs
        .slice()
        .sort(
          (p, q) =>
            (q.dir === "h" ? q.x1 - q.x0 : q.y1 - q.y0) -
            (p.dir === "h" ? p.x1 - p.x0 : p.y1 - p.y0),
        );
      if (lp.kind === "gated") {
        const kind = pickKind(),
          d = C.OBSTACLES[kind].depth;
        let placed = false;
        for (const l of legs) {
          const s = findSpot(l, d, width, [lp.a, lp.b]);
          if (s) {
            addObstacle(kind, s, { loop: true });
            placed = true;
            break;
          }
        }
        if (!placed) lp.kind = "open";
      } else if (lp.kind === "ford") {
        let placed = false;
        for (const l of legs) {
          const s = findSpot(l, 3, width, [lp.a, lp.b]);
          if (s) {
            for (const [x, y] of s.tiles) m.terr[at(x, y)] = LIQUID;
            lp.ford = s.tiles;
            placed = true;
            break;
          }
        }
        if (!placed) lp.kind = "open";
      }
    }

    // A loop obstacle that happens to sit on a spanning-tree corridor would gate the main route:
    // such obstacles are removed, newest first, until every clearing is reachable with nothing opened.
    const nodesLinked = () => {
      const d = reach(
        m,
        Math.round(startNode.cx),
        Math.round(startNode.cy),
        null,
        true,
      );
      return m.nodes.every(
        (n) => d[at(Math.round(n.cx), Math.round(n.cy))] >= 0,
      );
    };
    for (let i = m.obstacles.length - 1; i >= 0 && !nodesLinked(); i--) {
      const o = m.obstacles[i];
      if (o.pocket !== undefined) continue;
      o.dead = true;
      for (const [x, y] of o.tiles) {
        m.obst[at(x, y)] = 0;
        if (o.kind === "deepwater") m.terr[at(x, y)] = FLOOR;
      }
    }
    if (m.obstacles.some((o) => o.dead)) {
      const old = m.obstacles;
      m.obstacles = old.filter((o) => !o.dead);
      const remap = new Map();
      m.obstacles.forEach((o, i) => {
        remap.set(o.id, i);
        o.id = i;
      });
      for (const p of m.pockets) p.obstacle = remap.get(p.obstacle);
      m.obst.fill(0);
      for (const o of m.obstacles)
        for (const [x, y] of o.tiles) m.obst[at(x, y)] = o.id + 1;
    }

    // ---------- 5. protect structures, then roughen the edges ----------
    const stamp = (arr, x, y, r, v = 1) => {
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++)
          if (x + i >= 0 && y + j >= 0 && x + i < W && y + j < Hh)
            arr[at(x + i, y + j)] = v;
    };
    for (const o of m.obstacles)
      for (const [x, y] of o.tiles) stamp(m.prot, x, y, 3);
    for (const lp of loops)
      if (lp.ford) for (const [x, y] of lp.ford) stamp(m.prot, x, y, 3);
    for (const p of m.pockets)
      stamp(m.prot, Math.round(p.cx), Math.round(p.cy), p.r + 3);
    for (const p of m.pockets)
      for (const l of p.legs) {
        // the pocket's corridor
        if (l.dir === "h")
          for (let x = l.x0; x <= l.x1; x++) stamp(m.prot, x, l.y, 3);
        else for (let y = l.y0; y <= l.y1; y++) stamp(m.prot, l.x, y, 3);
      }
    const grow = [];
    for (let y = bd; y < Hh - bd; y++)
      for (let x = bd; x < W - bd; x++) {
        if (m.terr[at(x, y)] !== WALL || m.prot[at(x, y)]) continue;
        let near = false;
        for (let j = -2; j <= 2 && !near; j++)
          for (let i = -2; i <= 2; i++)
            if (inb(x + i, y + j) && m.terr[at(x + i, y + j)] !== WALL)
              near = true;
        if (near && fbm(x / 5.5, y / 5.5, seed + 7) < B.openness)
          grow.push(at(x, y));
      }
    for (const i of grow) m.terr[i] = FLOOR;

    // ---------- 6. gates and the reachable area (everything below only uses reachable floor) ----------
    function gateIn(n, dy) {
      // Column through the node centre, walked to its last floor tile (down for the start, up for the return).
      const x = Math.round(n.cx);
      let y = Math.round(n.cy);
      while (inb(x, y + dy) && m.terr[at(x, y + dy)] !== WALL) y += dy;
      return { tx: x, ty: y };
    }
    const sg = gateIn(startNode, 1),
      rg = gateIn(retNode, -1);
    m.start = {
      tx: sg.tx,
      ty: sg.ty,
      node: startNode.id,
      spawn: { tx: sg.tx, ty: Math.max(bd, sg.ty - 2) },
    };
    m.ret = { tx: rg.tx, ty: rg.ty, node: retNode.id };
    if (m.terr[at(m.start.spawn.tx, m.start.spawn.ty)] !== FLOOR)
      setF(m.start.spawn.tx, m.start.spawn.ty);
    m.terr[at(sg.tx, sg.ty)] = FLOOR;
    m.terr[at(rg.tx, rg.ty)] = FLOOR;

    // Ponds (shallow water: slow, never blocking). Kept away from the gates and the protected structures.
    for (let k = 0; k < B.ponds; k++) {
      const n = rng.pick(m.nodes.filter((q) => q !== startNode));
      const pr = B.pondR
        ? rng.range(B.pondR[0], B.pondR[1])
        : rng.range(2, 3.4);
      const cx = n.cx + rng.range(-0.45, 0.45) * n.r,
        cy = n.cy + rng.range(-0.45, 0.45) * n.r;
      for (let y = Math.floor(cy - pr - 1); y <= Math.ceil(cy + pr + 1); y++)
        for (
          let x = Math.floor(cx - pr - 1);
          x <= Math.ceil(cx + pr + 1);
          x++
        ) {
          if (
            !inb(x, y) ||
            m.terr[at(x, y)] !== FLOOR ||
            m.prot[at(x, y)] ||
            m.obst[at(x, y)]
          )
            continue;
          if (
            Math.hypot(x - m.start.spawn.tx, y - m.start.spawn.ty) < 7 ||
            Math.hypot(x - rg.tx, y - rg.ty) < 5
          )
            continue;
          if (
            Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <=
            pr + (fbm(x / 3, y / 3, seed + 11) - 0.5) * 1.6
          )
            m.terr[at(x, y)] = LIQUID;
        }
    }

    const d0 = reach(m, m.start.spawn.tx, m.start.spawn.ty, null, true); // no obstacle open, props not placed yet
    const R0 = (i) => d0[i] >= 0;
    const used = []; // feature tiles, for spacing
    const spaced = (x, y, gap) =>
      used.every((u) => Math.hypot(u[0] - x, u[1] - y) >= gap);
    /** A random free tile in a clearing: reachable floor (not water), not near another feature. */
    function tileIn(n, f, gap = 3.5, minStart = 0, rr = rng) {
      for (let t = 0; t < 50; t++) {
        const a = rr.range(0, 6.2832),
          d = Math.sqrt(rr.next()) * n.r * f;
        const x = Math.round(n.cx + Math.cos(a) * d),
          y = Math.round(n.cy + Math.sin(a) * d);
        if (
          !inb(x, y) ||
          m.terr[at(x, y)] !== FLOOR ||
          !R0(at(x, y)) ||
          m.haz[at(x, y)]
        )
          continue;
        if (
          !spaced(x, y, gap) ||
          Math.hypot(x - m.start.spawn.tx, y - m.start.spawn.ty) < minStart
        )
          continue;
        return [x, y];
      }
      return null;
    }
    const mark = (x, y) => used.push([x, y]);
    mark(m.start.spawn.tx, m.start.spawn.ty);
    mark(sg.tx, sg.ty);
    mark(rg.tx, rg.ty);

    // Distances from the start decide camp placement and which clearing hides the rare sighting.
    const nodeDist = (n) => d0[at(Math.round(n.cx), Math.round(n.cy))];
    const farOrder = m.nodes
      .filter((n) => n !== startNode && n !== retNode && nodeDist(n) >= 0)
      .sort((p, q) => nodeDist(p) - nodeDist(q));

    // ---------- 7. camps ----------
    const nCamps = B.camps || (W >= 72 ? 3 : 2);
    for (let k = 0; k < nCamps; k++) {
      const n =
        farOrder[
          Math.min(
            farOrder.length - 1,
            Math.floor(((k + 0.6) * farOrder.length) / nCamps),
          )
        ] || startNode;
      const t = tileIn(n, 0.55, 6) ||
        tileIn(n, 0.8, 4) || [m.start.spawn.tx + 2, m.start.spawn.ty];
      m.camps.push({
        id: m.camps.length,
        tx: t[0],
        ty: t[1],
        uses: C.CAMP.uses,
      });
      mark(t[0], t[1]);
    }

    // ---------- 8. resource sites ----------
    const pickIn = (range, mul = 1) =>
      Math.max(1, Math.round(rng.int(range[0], range[1]) * mul));
    function makeSite(kind, t, mul, pocket) {
      const d = C.SITES[kind],
        y = {};
      y[d.give] = pickIn(d.yield, mul);
      if (d.extra)
        for (const k in d.extra)
          if (rng.chance(0.5))
            y[k] = pickIn([Math.max(1, d.extra[k][0]), d.extra[k][1]]);
      const s = {
        id: m.sites.length,
        kind,
        tx: t[0],
        ty: t[1],
        yield: y,
        pocket: pocket == null ? -1 : pocket,
      };
      m.sites.push(s);
      mark(t[0], t[1]);
      return s;
    }
    for (const n of m.nodes) {
      const cnt = n === startNode ? 0 : rng.int(1, 2);
      for (let k = 0; k < cnt; k++) {
        const t = tileIn(n, 0.75, 4, 6);
        if (t) makeSite(rng.weighted(B.resources), t, 1);
      }
    }
    for (const p of m.pockets) {
      // A pocket holds a richer site (x1.6) and sometimes a hidden relic.
      makeSite(
        rng.weighted(
          Object.assign({}, B.resources, {
            cache: (B.resources.cache || 0) + 3,
          }),
        ),
        [p.tx, p.ty],
        1.6,
        p.id,
      );
    }

    // ---------- 9. hidden items ----------
    function makeHidden(t, pocket) {
      const kind = rng.weighted(C.HIDDEN),
        d = C.HIDDEN[kind];
      const y = {};
      y[d.give] = pickIn(d.yield, pocket != null ? 1.5 : 1);
      m.hidden.push({
        id: m.hidden.length,
        kind,
        tx: t[0],
        ty: t[1],
        yield: y,
        pocket: pocket == null ? -1 : pocket,
      });
      mark(t[0], t[1]);
    }
    const nHidden = Math.round(W / 11);
    for (let k = 0, tries = 0; k < nHidden && tries < 80; tries++) {
      const t = tileIn(rng.pick(m.nodes), 0.9, 3, 8);
      if (t) {
        makeHidden(t, null);
        k++;
      }
    }
    for (const p of m.pockets)
      makeHidden([p.tx + (rng.chance(0.5) ? 1 : -1), p.ty + 1], p.id);

    // ---------- 10. hazard zones ----------
    const hazIdx = {};
    m.hazKinds.forEach((k, i) => (hazIdx[k] = i + 1));
    function addHazard(kind, cx, cy, r) {
      const z = { id: m.hazards.length, kind, cx, cy, r };
      m.hazards.push(z);
      for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
        for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
          if (
            !inb(x, y) ||
            m.terr[at(x, y)] !== FLOOR ||
            m.obst[at(x, y)] ||
            !R0(at(x, y))
          )
            continue;
          if (
            Math.hypot(x + 0.5 - cx, y + 0.5 - cy) >
            r + (H(x, y, seed + 13) - 0.5) * 1.2
          )
            continue;
          // Never on gates or camps: those stay safe.
          if (
            Math.hypot(x - m.start.spawn.tx, y - m.start.spawn.ty) < 6 ||
            Math.hypot(x - rg.tx, y - rg.ty) < 4
          )
            continue;
          if (m.camps.some((c) => Math.hypot(x - c.tx, y - c.ty) < 4)) continue;
          m.haz[at(x, y)] = hazIdx[kind];
        }
    }
    const nHaz = rng.int(...(B.hazN || [3, 5]));
    const hazR = B.hazR || [2.2, 3.8];
    for (let k = 0, tries = 0; k < nHaz && tries < 60; tries++) {
      const t = tileIn(
        rng.pick(m.nodes.filter((n) => n !== startNode)),
        0.9,
        5,
        10,
      );
      if (t) {
        addHazard(
          rng.weighted(B.hazards),
          t[0] + 0.5,
          t[1] + 0.5,
          rng.range(hazR[0], hazR[1]),
        );
        k++;
      }
    }
    // One or two sites sit INSIDE a hazard: the right types collect them for free.
    const openSites = m.sites.filter((s) => s.pocket < 0 && s.kind !== "cache");
    for (let k = 0; k < Math.min(2, openSites.length); k++) {
      const s = openSites[rng.int(0, openSites.length - 1)];
      if (!m.haz[at(s.tx, s.ty)])
        addHazard(rng.weighted(B.hazards), s.tx + 0.5, s.ty + 0.5, 2.6);
      s.hazard = m.haz[at(s.tx, s.ty)]
        ? m.hazKinds[m.haz[at(s.tx, s.ty)] - 1]
        : null;
    }

    // ---------- 11. wild spawns (placed by the map, never rolled during play) ----------
    const given =
      Array.isArray(rules.wildPool) && rules.wildPool.length
        ? rules.wildPool.map((e) =>
            typeof e === "number"
              ? { dex: e, temper: pickTemper(e), w: 1 }
              : { w: 1, temper: pickTemper(e.dex), ...e },
          )
        : B.wild;
    // An entry flagged `shiny` is NOT part of the weighted pool: it is ONE extra wild Pokémon, placed after the rest (below) with a
    // generator of its own, so the other spawns (and a trip with no shiny) are exactly what they always were.
    const shinyE = given.find((e) => e.shiny);
    const pool = shinyE ? given.filter((e) => !e.shiny) : given;
    function pickTemper(dex) {
      const hit = B.wild.find((e) => e.dex === dex);
      if (hit) return hit.temper;
      const sp =
        G.Park &&
        G.Park.Species &&
        G.Park.Species.get &&
        G.Park.Species.get(dex);
      return sp && C.TEMPERS[sp.temper] ? sp.temper : "curious";
    }
    const water = (dex) =>
      ((G.DEX_BY && G.DEX_BY[dex] && G.DEX_BY[dex].types) || []).some((t) =>
        ["water", "flying"].includes(t),
      );
    function spawn(e, t, extra) {
      m.spawns.push(
        Object.assign(
          {
            id: m.spawns.length,
            dex: e.dex,
            temper: e.temper,
            tx: t[0],
            ty: t[1],
            roam: C.TEMPERS[e.temper].roam,
            rare: false,
            guard: -1,
          },
          extra,
        ),
      );
      mark(t[0], t[1]);
    }
    const nSpawn = Math.round(W / 8);
    const guardable = m.sites.filter((s) => s.pocket < 0);
    for (let k = 0, tries = 0; k < nSpawn && tries < 120; tries++) {
      // A trail that asks for it (rules.wildSpread, the park's wild pools) spreads the species: each copy already placed cuts that
      // species' weight to C.WILD.repeat, so a trip meets ~10 kinds instead of ~8 with the same tier shares. Old trips draw as before.
      const e = rng.weighted(
        rules.wildSpread
          ? pool.map((x) => ({
              ...x,
              w:
                x.w *
                C.WILD.repeat ** m.spawns.filter((s) => s.dex === x.dex).length,
            }))
          : pool,
      );
      if (e.temper === "territorial") {
        // Territorial Pokemon guard a resource site.
        const s = guardable.filter(
          (g) => !m.spawns.some((w) => w.guard === g.id),
        )[0]
          ? rng.pick(
              guardable.filter((g) => !m.spawns.some((w) => w.guard === g.id)),
            )
          : null;
        if (!s) continue;
        const a = rng.range(0, 6.2832),
          x = Math.round(s.tx + Math.cos(a) * 2.5),
          y = Math.round(s.ty + Math.sin(a) * 2.5);
        if (!inb(x, y) || m.terr[at(x, y)] !== FLOOR || !R0(at(x, y))) continue;
        spawn(e, [x, y], { guard: s.id, roam: 2 });
        k++;
        continue;
      }
      const t = tileIn(
        rng.pick(m.nodes.filter((n) => n !== startNode)),
        0.85,
        3,
        12,
      );
      if (!t) continue;
      spawn(e, t);
      k++;
    }
    // The rare sighting: one shy Pokemon in the most remote clearing.
    // The rare sighting: the caller's own (rules.rarePool, always timid) or the biome's list.
    const rare =
      Array.isArray(rules.rarePool) && rules.rarePool.length
        ? rng.weighted(
            rules.rarePool.map((e) => ({ w: 1, ...e, temper: "timid" })),
          )
        : rng.pick(B.rare);
    const rareNode = farOrder.length
      ? farOrder[farOrder.length - 1]
      : startNode;
    // (a map with a lot of water can leave a clearing no room: then the other clearings, the farthest first, are tried: only a map that
    // would have had none gets this far, so every other map is exactly what it was)
    const anywhere = (first, gap, minStart) => {
      for (const n of [first, ...farOrder.slice().reverse()]) {
        const t = tileIn(n, 1, gap, minStart);
        if (t) return t;
      }
      return null;
    };
    const rt = tileIn(rareNode, 0.5, 3, 10) || tileIn(rareNode, 0.9, 2, 4) || anywhere(rareNode, 2, 4);
    if (rt) spawn(rare, rt, { rare: true, roam: 3 });
    // The shiny of the trip (rules.wildPool entry with `shiny: true`, at most one): a wild Pokémon in some clearing away from the start.
    if (shinyE && pool.length) {
      const srng = R.make(R.mix("shiny", seed, biome, size));
      let temper = shinyE.temper,
        guard = -1,
        t = null;
      if (temper === "territorial") {
        // It keeps its temperament when a resource site is free to guard; otherwise it plays as aggressive.
        const free = guardable.filter((g) => !m.spawns.some((w) => w.guard === g.id));
        const g = free.length ? srng.pick(free) : null;
        const a = srng.range(0, 6.2832);
        const x = g ? Math.round(g.tx + Math.cos(a) * 2.5) : 0,
          y = g ? Math.round(g.ty + Math.sin(a) * 2.5) : 0;
        if (g && inb(x, y) && m.terr[at(x, y)] === FLOOR && R0(at(x, y))) (t = [x, y]), (guard = g.id);
        else temper = "aggressive";
      }
      if (!t)
        for (const n of srng.shuffle(m.nodes.filter((q) => q !== startNode))) {
          t = tileIn(n, 0.85, 3, 12, srng);
          if (t) break;
        }
      if (t)
        spawn({ ...shinyE, temper }, t, {
          shiny: true,
          guard,
          ...(guard >= 0 ? { roam: 2 } : {}),
        });
    }

    // ---------- 12. landmark and injured Pokemon ----------
    const lmNode =
      farOrder.length > 1
        ? farOrder[farOrder.length - 2]
        : farOrder[0] || retNode;
    const lt = tileIn(lmNode, 0.4, 4, 8) || tileIn(lmNode, 0.9, 2, 4) || anywhere(lmNode, 2, 4);
    if (lt) {
      m.landmark = { tx: lt[0], ty: lt[1], name: B.landmark };
      mark(lt[0], lt[1]);
    }
    if (
      rules.objectives ? rules.objectives.includes("rescue") : rng.chance(0.7)
    ) {
      const e = rng.weighted(pool);
      const p = m.pockets.length ? rng.pick(m.pockets) : null;
      const it = p
        ? [p.tx - 1, p.ty - 1]
        : tileIn(rng.pick(farOrder.length ? farOrder : m.nodes), 0.6, 3, 10);
      if (it)
        m.injured = { tx: it[0], ty: it[1], dex: e.dex, pocket: p ? p.id : -1 };
    }

    // ---------- 13. props (scenery, plus a few solid trees and rocks) ----------
    const keep = new Uint8Array(N);
    const feats = [
      m.start.spawn,
      sg,
      rg,
      ...m.camps,
      ...m.sites,
      ...m.hidden,
      ...m.spawns,
      ...(m.landmark ? [m.landmark] : []),
      ...(m.injured ? [m.injured] : []),
    ];
    for (const f of feats) stamp(keep, f.tx, f.ty, 2);
    for (const o of m.obstacles)
      for (const [x, y] of o.tiles) stamp(keep, x, y, 2);
    const dens = B.density;
    for (let y = bd; y < Hh - bd; y++)
      for (let x = bd; x < W - bd; x++) {
        const i = at(x, y);
        if (m.terr[i] !== FLOOR || keep[i] || m.obst[i]) continue;
        const h = H(x, y, seed + 404),
          grove = fbm(x / 9, y / 9, seed + 505) > 0.58;
        let allFloor = true;
        for (let j = -1; j <= 1 && allFloor; j++)
          for (let k = -1; k <= 1; k++)
            if (m.terr[at(x + k, y + j)] !== FLOOR || m.solid[at(x + k, y + j)])
              allFloor = false;
        const pTree = grove ? dens.tree * 3.2 : dens.tree * 0.35;
        if (allFloor && !m.haz[i] && h < pTree) {
          m.props.push({ type: "tree", tx: x, ty: y, solid: true });
          m.solid[i] = 1;
        } else if (allFloor && !m.haz[i] && h > 1 - dens.rock) {
          m.props.push({ type: "rock", tx: x, ty: y, solid: true });
          m.solid[i] = 1;
        } else if (
          dens.grass &&
          fbm(x / 5, y / 5, seed + 707) > 0.62 &&
          H(x, y, seed + 808) < 0.75
        )
          m.props.push({ type: "grass", tx: x, ty: y, solid: false });
      }

    // Safety net: props may never cut a route. If one did, drop them all (the map stays valid).
    const ds = reach(m, m.start.spawn.tx, m.start.spawn.ty, null);
    const must = [
      rg,
      ...m.camps,
      ...m.sites.filter((s) => s.pocket < 0),
      ...m.hidden.filter((s) => s.pocket < 0),
      ...m.spawns,
      ...(m.landmark ? [m.landmark] : []),
    ];
    if (must.some((f) => ds[at(f.tx, f.ty)] < 0)) {
      m.solid.fill(0);
      m.props = m.props.filter((p) => !p.solid);
    }
    return m;
  }

  /** Tile index helper and queries shared by the other modules. */
  const api = {
    FLOOR,
    WALL,
    LIQUID,
    generate,
    reach,
    fbm,
    idx: (m, tx, ty) => ty * m.w + tx,
    inBounds: (m, tx, ty) => tx >= 0 && ty >= 0 && tx < m.w && ty < m.h,
    terrainAt: (m, tx, ty) =>
      tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? WALL : m.terr[ty * m.w + tx],
    /** The pocket (if any) whose sealed area contains this tile. */
    pocketAt: (m, tx, ty) =>
      m.pockets.find(
        (p) => Math.hypot(tx + 0.5 - p.cx, ty + 0.5 - p.cy) <= p.r + 1.5,
      ) || null,
  };
  return api;
})();
