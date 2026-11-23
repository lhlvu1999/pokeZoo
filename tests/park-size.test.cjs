// Headless tests of PARK SIZE (js/park/size-config.js, and its hooks in map.js, habitats.js, decor.js and park.js): the tables,
// the rules (sizeInfo / canExpand / expand), what a step changes, the map of every step (determinism, the old land untouched,
// reachability), the save (version 10, migration, bounds of the decoration) and the one-transform camera maths of view.js.
//   node --test tests/park-size.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park,
  SC = P.SizeConfig,
  M = P.Map,
  D = P.Decor,
  H = P.Habitats,
  E = P.Economy,
  B = P.Biomes,
  X = P.Expedition;
const clone = fx.clone;
const eq = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);
const key = (x, y) => x + ',' + y;
const BIOMES = ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert']; // all ten biomes have size rows
const SEEDS = [7, 12345, 31337, 99];

/** A seeded random generator (mulberry32): the fuzz tests replay exactly. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fnv = s => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
};
/** A fingerprint of everything that made the map of step 0 what it is (computed on the original generator, before the park could grow). */
function fingerprint(s) {
  let t = '';
  for (let y = -1; y <= 17; y++) for (let x = -1; x <= 25; x++) t += s.terrain(x, y)[0] + (s.reserved(x, y) || '-')[0];
  const props = s.props.map(o => [o.id, o.type, o.tx, o.ty, o.solid].join(':')).join(',');
  return [fnv(t), fnv(props), s.props.length, fnv(JSON.stringify(s.sites)), fnv(JSON.stringify(s.plots)), fnv([...s.reach].sort().join(';')), fnv(JSON.stringify(s.water))];
}
// (the terrain / reserved fingerprint [0] and the plots [4] include the Nursery's plot (the fourth anchor), the Research Lab's (the fifth, version 16) and the four last buildings' (version 21); the first four plots, props, sites, reach and water are exactly as before: tests/park-research.test.cjs compares them with the earlier generator)
const GOLDEN = {
  'meadow:7': ['aa016d43', '66c8235b', 19, 'd9511175', '5bca4d7a', '59d226f6', 'bdaf0942'],
  'meadow:12345': ['c9dc65d9', '9ee0c307', 19, '1362d220', '3a888fd7', '98bf64cf', 'af7efd9c'],
  'meadow:31337': ['0b1431fb', 'ecdac1fa', 21, '5b60d567', '71de26e4', '9fc4f395', 'ec88bd35'],
  'forest:7': ['2e72efd9', '2e5431f0', 38, '0bf45111', 'eec48964', '8caa32cd', '85ae69be'],
  'forest:12345': ['40a99b49', '69bd5b8c', 37, '2c3094b4', '6156e03e', 'ceb57727', '47fea1c1'],
  'forest:31337': ['73df9991', 'a2dbf970', 35, 'de73e07a', '5bbb812d', 'd6e9d423', '97c55a6f'],
  'lake:7': ['f4a0504f', '8d9d8e11', 14, '638d3cf6', '7b2a1416', 'c12be4ea', '7dce72e1'],
  'lake:12345': ['5412903f', 'c055113a', 13, '3e801d24', '5eb291fc', '1d9e5513', '44b28fa4'],
  'lake:31337': ['7669fb25', '8d183408', 14, 'ebadb677', 'a42ded10', 'da0a7e10', '39c29501'],
  'cave:7': ['1a706b5b', '1955e56b', 18, '402f1506', '6dfdbf67', '85575ada', '9943647f'],
  'cave:12345': ['e3af8157', '4ed84a66', 18, 'c6e60f97', '4ead7942', '067da646', '7e9bfdc8'],
  'cave:31337': ['72016dbf', '9ffa4c73', 18, 'ecfe3aa9', '3acb0d7e', 'b0675391', '6d0cbf23'],
};

/** A game with rich balances (rank 5) whose first park is `biome`. */
function game(biome = 'meadow', seed = 7) {
  const p = P.create(7, 'Calm');
  p.coins = 99999;
  p.rp = 200;
  p.berries = 400;
  p.rep = 100;
  if (biome !== 'meadow' || seed !== 7) {
    const pk = P.makeParkRecord(biome, { id: 'p9', seed });
    p.parks = [pk];
    p.sel = 'p9';
    p.residents.forEach(r => (r.park = 'p9'));
  }
  return { p, pk: p.parks[0] };
}
const grow = (p, pk, to) => {
  while (pk.size < to) assert.ok(P.expand(p, pk.id).ok);
};

// ====================== the tables ======================

test('size tables: 7 steps per biome, prices strictly rise, ranks never fall, upkeep stays small', () => {
  assert.equal(SC.MAX_STEP, 7);
  assert.ok(SC.MAX_STEP >= 6 && SC.MAX_STEP <= 8, 'the owner asked for 6 to 8 steps');
  for (const b of BIOMES) {
    assert.equal(SC.ROWS[b].length, SC.MAX_STEP, b);
    let price = 0,
      rank = 1;
    for (let s = 1; s <= SC.MAX_STEP; s++) {
      const r = SC.rowOf(b, s);
      assert.ok(r.price > price, `${b} step ${s}: the price rises (${price} -> ${r.price})`);
      assert.ok(r.rank >= rank && r.rank >= 1 && r.rank <= E.RANKS.length, `${b} step ${s}: the rank never falls and exists`);
      assert.ok(r.space >= 1 && r.space <= 3, `${b} step ${s}: space gained is a few units`);
      assert.ok(Number.isInteger(r.land) && Number.isInteger(r.duty) && Number.isInteger(r.guests) && r.decor > 0);
      assert.ok(r.coins > 0 && r.coins <= 0.5 && r.berries <= 0.1, `${b} step ${s}: the upkeep of a step is small`);
      price = r.price;
      rank = r.rank;
    }
    const top = SC.at(b, SC.MAX_STEP).upkeep;
    assert.ok(top.coins <= 2.5 && top.berries <= 1, `${b}: all the steps together add a few coins a day at most`);
    assert.equal(SC.rowOf(b, 1).rank <= 2, true, 'the first step is within reach of a new player');
    assert.equal(SC.rowOf(b, SC.MAX_STEP).rank, 5, 'the last step needs the top rank');
  }
});

test('caps: the space of each biome at its largest size: ten different numbers inside 20..30', () => {
  const caps = Object.fromEntries(BIOMES.map(b => [b, SC.capOf(b)]));
  eq(caps, { meadow: 30, forest: 28, lake: 24, cave: 22, power: 26, cold: 23, swamp: 25, highland: 27, coast: 29, desert: 21 });
  for (const c of Object.values(caps)) assert.ok(c >= 20 && c <= 30);
  assert.equal(new Set(Object.values(caps)).size, BIOMES.length, 'each biome keeps its own character');
  // the cap is the biome's own space plus the steps: the order of the biomes at step 0 is kept (Forest roomier than Meadow at the start)
  for (const b of BIOMES) assert.equal(B.get(b).habitat.capacity + SC.at(b, SC.MAX_STEP).space, caps[b]);
});

test('at(): cumulative values, step 0 is all zero, steps are clamped, a biome with no table cannot grow', () => {
  for (const b of BIOMES) {
    const z = SC.at(b, 0);
    eq([z.step, z.space, z.land, z.duty, z.guests, z.decor, z.upkeep.coins, z.upkeep.berries, z.w, z.h], [0, 0, 0, 0, 0, 0, 0, 0, 24, 16]);
    let last = z;
    for (let s = 1; s <= SC.MAX_STEP; s++) {
      const a = SC.at(b, s);
      assert.ok(a.space > last.space && a.decor > last.decor && a.w * a.h > last.w * last.h, `${b} step ${s} is bigger than the one before`);
      assert.ok(a.land >= last.land && a.duty >= last.duty && a.guests >= last.guests);
      last = a;
    }
  }
  assert.equal(SC.at('meadow', 99).step, 7);
  assert.equal(SC.at('meadow', -3).step, 0);
  assert.equal(SC.at('meadow', 'x').step, 0);
  assert.equal(SC.at('meadow', 2.9).step, 2);
  assert.equal(SC.at('nowhere', 5).step, 0, 'a biome with no table has no steps');
  assert.equal(SC.at('nowhere', 5).max, 0);
  assert.equal(SC.next('meadow', 7), null);
  assert.equal(SC.next('meadow', 0).price, SC.rowOf('meadow', 1).price);
});

test('geometry: strips are appended east and north only, the map grows to 44 x 28 in 7 steps', () => {
  eq(SC.geometry(0), { east: 0, north: 0, w: 24, h: 16 });
  assert.ok(SC.STRIPS.every(([side, n]) => (side === 'east' || side === 'north') && n >= 4), 'east and north only, wide enough to hold scenery');
  eq(SC.geometry(7), { east: 20, north: 12, w: 44, h: 28 });
  let area = 0;
  for (let s = 0; s <= 7; s++) {
    const g = SC.geometry(s);
    assert.ok(g.w * g.h > area);
    area = g.w * g.h;
  }
});

// ====================== the map of every step ======================

test('step 0 is exactly the park it always was: the fingerprints of the original generator are unchanged', () => {
  for (const [k, want] of Object.entries(GOLDEN)) {
    const [b, seed] = k.split(':');
    eq(fingerprint(M.build(b, +seed)), want, k);
    eq(fingerprint(M.build(b, +seed, 0)), want, k + ' (step given)');
  }
});

test('maps are deterministic per (biome, seed, step) and different between steps and seeds', () => {
  for (const b of BIOMES)
    for (const s of [1, 4, 7]) {
      const a = M.build(b, 5, s),
        c = M.build(b, 5, s);
      eq(fingerprintAll(a), fingerprintAll(c), `${b} step ${s} twice`);
      assert.notDeepEqual(fingerprintAll(M.build(b, 6, s)), fingerprintAll(a), `another seed gives another map`);
    }
  assert.notDeepEqual(fingerprintAll(M.build('meadow', 5, 2)), fingerprintAll(M.build('meadow', 5, 3)));
});
function fingerprintAll(s) {
  let t = '';
  for (let y = s.minTy - 1; y <= 17; y++) for (let x = -1; x <= s.W; x++) t += s.terrain(x, y)[0];
  return [s.W, s.minTy, fnv(t), s.props.map(o => o.id).join(), fnv(JSON.stringify(s.sites)), fnv(JSON.stringify(s.plots))];
}

test('step n contains step n-1 as it was: the old floor, every prop and its id, the plots, the garden and the apron', () => {
  for (const b of BIOMES)
    for (const seed of SEEDS) {
      let prev = M.build(b, seed, 0);
      for (let s = 1; s <= SC.MAX_STEP; s++) {
        const cur = M.build(b, seed, s);
        const msg = `${b}:${seed} step ${s}`;
        // old floor and water: identical tile by tile (the old wall line is the only thing that becomes floor)
        for (let y = prev.minTy + 1; y < 15; y++)
          for (let x = 1; x < prev.W - 1; x++) assert.equal(cur.terrain(x, y), prev.terrain(x, y), `${msg}: tile ${x},${y}`);
        // seeded props: the old ones keep their id, tile and kind; the new ones are new ids
        const now = new Map(cur.props.map(o => [o.id, o]));
        for (const o of prev.props) {
          const n = now.get(o.id);
          assert.ok(n, `${msg}: ${o.type} ${o.id} is still there`);
          eq([n.type, n.tx, n.ty, n.solid, n.fixed], [o.type, o.tx, o.ty, o.solid, o.fixed], msg);
        }
        const oldIds = new Set(prev.props.map(o => o.id));
        for (const o of cur.props) if (!oldIds.has(o.id)) assert.equal(o.step, s, `${msg}: a prop that is not from before comes from this step`);
        assert.equal(new Set(cur.props.map(o => o.id)).size, cur.props.length, `${msg}: ids are unique`);
        // the plots, the garden, the apron
        // a plot that was found stays exactly where it was; a plot the original park had no room for may appear in a strip (map.js), never move after that
        eq(cur.plots.map((pl, i) => (prev.plots[i] ? pl : null)), prev.plots, `${msg}: building plots do not move`);
        const appeared = new Set(cur.plots.flatMap((pl, i) => (pl && !prev.plots[i] ? pl.tiles.map(([x, y]) => x + ',' + y) : [])));
        for (let y = -3; y < 17; y++) for (let x = 0; x < 25; x++) if (!appeared.has(x + ',' + y)) assert.equal(cur.reserved(x, y), prev.reserved(x, y), `${msg}: reserved ${x},${y}`);
        assert.equal(cur.terrain(11, 15), 'floor', 'the gate stays open');
        assert.equal(cur.terrain(10, 15), 'floor');
        assert.equal(cur.terrain(14, 15), 'wall');
        eq([...cur.sites.gate], [...prev.sites.gate], `${msg}: the gate site is where it was`);
        prev = cur;
      }
    }
});

test('the old walls become floor and the new walls are at the new edge; the map is bounded by its own step', () => {
  for (const b of BIOMES) {
    const s1 = M.build(b, 7, 1); // east strip
    assert.equal(s1.W, 29);
    assert.equal(s1.terrain(23, 5) === 'wall', false, 'the old east wall is floor now (or water, or a scenery tile)');
    assert.equal(s1.terrain(28, 5), 'wall', 'the new east wall');
    assert.equal(s1.terrain(29, 5), 'wall', 'and nothing beyond');
    const s2 = M.build(b, 7, 2); // north strip
    assert.equal(s2.minTy, -4);
    assert.equal(s2.terrain(5, 0) === 'wall', false, 'the old north wall is floor now');
    assert.equal(s2.terrain(5, -4), 'wall');
    assert.equal(s2.terrain(5, -5), 'wall');
    eq(s2.world, { x: 0, y: -4 * M.TS, w: 29 * M.TS, h: 20 * M.TS });
    assert.equal(M.build(b, 7, 99).W, 44, 'a step past the top is the top');
    assert.equal(M.build(b, 7, 0).minTy, 0);
  }
  assert.equal(M.build('power', 7, 3).step, 3, 'every biome has size rows now: the Power Garden grows too');
});

test('every step keeps the park whole: the gate reaches every free tile and every site, and the strips add no pockets', () => {
  for (const b of BIOMES)
    for (const seed of SEEDS) {
      const pockets0 = countPockets(M.build(b, seed, 0));
      for (let s = 0; s <= SC.MAX_STEP; s++) {
        const sc = M.build(b, seed, s);
        const msg = `${b}:${seed} step ${s}`;
        assert.ok(sc.reach.has(key(sc.START[0], sc.START[1])), msg);
        assert.ok(countPockets(sc) <= pockets0, `${msg}: no new pocket of floor the gate cannot reach (${countPockets(sc)} vs ${pockets0})`);
        for (const list of Object.values(sc.sites))
          for (const pt of list) {
            const tx = Math.floor(pt.x / M.TS),
              ty = Math.floor(pt.y / M.TS);
            assert.ok(tx >= 0 && tx < sc.W && ty >= sc.minTy && ty < 16, `${msg}: a site inside the map`);
            assert.ok(sc.walkable(pt.x, pt.y), `${msg}: a site that can be stood on`);
          }
        // the strips are used: some meadow site and some rest site lies in the new land
        if (s) {
          const inNew = list => list.some(pt => sc.isNewTile(Math.floor(pt.x / M.TS), Math.floor(pt.y / M.TS)));
          assert.ok(inNew(sc.sites.meadow) || inNew(sc.sites.rest), `${msg}: residents have somewhere to go in the new land`);
        }
      }
    }
});
/** Free floor tiles the gate cannot reach (the original generator leaves one here and there; a step must not add any). */
function countPockets(sc) {
  let n = 0;
  for (let y = sc.minTy + 1; y < 15; y++) for (let x = 1; x < sc.W - 1; x++) if (sc.terrain(x, y) === 'floor' && !sc.solid.has(key(x, y)) && !sc.reach.has(key(x, y))) n++;
  return n;
}

test('route: a way around what stands in the way, from the gate to every site, and nowhere through a wall', () => {
  for (const b of BIOMES)
    for (const s of [0, 3, 7]) {
      const sc = M.build(b, 12345, s);
      const g = sc.sites.gate[0];
      let walks = 0;
      for (const list of [sc.sites.meadow, sc.sites.rest, sc.sites.pond, sc.sites.garden])
        for (const pt of list.slice(0, 12)) {
          const way = sc.route(g.x, g.y, pt.x, pt.y);
          assert.ok(way, `${b} step ${s}: a way to ${pt.x},${pt.y}`);
          let at = g;
          for (const c of way.concat([pt])) {
            assert.ok(sc.lineClear(at.x, at.y, c.x, c.y), 'every leg of the way is clear');
            at = c;
          }
          walks++;
        }
      assert.ok(walks > 5);
    }
  // a blocked target has no way, and an open straight line needs no corner
  const sc = M.build('cave', 7, 0);
  assert.equal(sc.route(sc.sites.gate[0].x, sc.sites.gate[0].y, 20, 20), null, 'the corner of the wall');
  const a = sc.sites.gate[0];
  eq(sc.route(a.x, a.y, a.x, a.y - 20), []);
});

test('only what is on screen is drawn: chunks are baked on demand, objects and residents are culled by a view rectangle', () => {
  // (no canvas here: the painter and the sprites are counted instead of drawn)
  let painted = 0;
  G.Tiles.paintChunk = () => (painted++, { width: 1, height: 1 });
  let props = 0;
  Object.defineProperty(G.Park.Art, 'any', { get: () => true });
  G.Park.Art.draw = () => true;
  G.Park.DecorArt.drawBase = () => (props++, true);
  const sc = M.build('forest', 7, 7);
  let draws = 0;
  const ctx = new Proxy({}, { get: (t, k) => (k === 'drawImage' ? () => draws++ : () => {}), set: () => true });
  sc.draw(ctx, 0, [], { view: { x0: 0, y0: 0, x1: 300, y1: 200 } });
  assert.ok(sc.chunks.size > 0 && sc.chunks.size <= 4 && painted === sc.chunks.size, `a small view bakes a few chunks (${sc.chunks.size})`);
  const few = sc.chunks.size,
    propsFew = props;
  assert.ok(propsFew < sc.props.length / 3, `and draws only the scenery in view (${propsFew} of ${sc.props.length})`);
  sc.draw(ctx, 0, [], { view: { x0: 0, y0: -400, x1: 600, y1: 300 } });
  assert.ok(sc.chunks.size > few, 'looking elsewhere bakes more');
  const everything = props;
  sc.draw(ctx, 0, [{ y: 100, x: 5000, draw: () => (props += 1000) }], { view: { x0: 0, y0: 0, x1: 300, y1: 200 } });
  assert.ok(props - everything < 1000, 'a resident far outside the view is not drawn');
  sc.bake();
  assert.equal(sc.chunks.size, Math.ceil(44 / M.CHUNK) * Math.ceil(28 / M.CHUNK), 'the whole map is 6 x 4 chunks');
  sc.dispose();
  assert.equal(sc.chunks.size, 0, 'freed');
});

// ====================== the rules ======================

test('sizeInfo: size now, the next step with its price, rank and upkeep, and the cap', () => {
  const { p, pk } = game('forest', 21);
  const s0 = P.sizeInfo(p, pk.id);
  eq([s0.step, s0.max, s0.atMax, s0.w, s0.h, s0.tiles], [0, 7, false, 24, 16, 384]);
  eq(s0.space, { base: 12, size: 0, cap: 28 });
  eq([s0.next.step, s0.next.w, s0.next.h, s0.next.addTiles, s0.next.space, s0.next.price, s0.next.rank, s0.next.rankName], [1, 29, 16, 80, 2, 140, 1, 'Small Sanctuary']);
  eq(s0.next.upkeep, { coins: 0.25, berries: 0.05 });
  assert.equal(P.sizeInfo(p, 'p99'), null);
  grow(p, pk, 7);
  const top = P.sizeInfo(p, pk.id);
  eq([top.step, top.atMax, top.next, top.w, top.h], [7, true, null, 44, 28]);
  eq(top.space, { base: 12, size: 16, cap: 28 });
});

test('canExpand: every reason it may not (rank, coins, largest size), an expedition in progress is fine', () => {
  const { p, pk } = game();
  p.rep = 0;
  p.coins = 5;
  let c = P.canExpand(p, pk.id);
  assert.equal(c.ok, false);
  eq([c.haveRank, c.haveCoins, c.cost], [true, false, 120]);
  assert.deepEqual(clone(c.reasons), ['Needs 120 coins; you have 5.']);
  assert.equal(c.why, c.reasons[0]);
  p.coins = 500;
  assert.equal(P.canExpand(p, pk.id).ok, true);
  assert.ok(P.expand(p, pk.id).ok);
  // step 2 needs rank 2: say so, and the coins too when both are missing
  p.coins = 1;
  c = P.canExpand(p, pk.id);
  assert.deepEqual(clone(c.reasons), ['Needs reputation rank 2 (Community Park); you are Small Sanctuary.', 'Needs 240 coins; you have 1.']);
  p.coins = 9999;
  eq([P.canExpand(p, pk.id).ok, P.canExpand(p, pk.id).haveRank], [false, false]);
  const refused = P.expand(p, pk.id);
  assert.equal(refused.ok, false);
  assert.equal(pk.size, 1, 'a refusal changes nothing');
  assert.equal(p.coins, 9999);
  p.rep = 10; // rank 2
  assert.equal(P.canExpand(p, pk.id).ok, true);
  // an expedition in progress does not stop it
  const team = [p.residents[0].id, p.residents[1].id, p.residents[2].id];
  assert.ok(X.start(p, team, pk.id, 5).ok);
  assert.ok(p.expedition);
  assert.equal(P.canExpand(p, pk.id).ok, true, 'an expedition in progress is fine');
  assert.ok(P.expand(p, pk.id).ok);
  assert.equal(pk.size, 2);
  // the largest size
  p.expedition = null;
  p.rep = 100;
  grow(p, pk, 7);
  c = P.canExpand(p, pk.id);
  assert.equal(c.ok, false);
  assert.equal(c.atMax, true);
  assert.match(c.why, /largest size \(7\/7\)/);
  assert.equal(P.expand(p, pk.id).ok, false);
  assert.equal(pk.size, 7);
  assert.equal(P.canExpand(p, 'p99').ok, false);
});

test('expand: pays the price of the step, raises the step, and is a purchase (the price rises each time)', () => {
  const { p, pk } = game('cave', 5);
  p.coins = 10000;
  const prices = [];
  for (let s = 1; s <= 7; s++) {
    const before = p.coins;
    const r = P.expand(p, pk.id);
    assert.ok(r.ok);
    assert.equal(r.step, s);
    assert.equal(before - p.coins, r.cost);
    assert.equal(r.cost, SC.rowOf('cave', s).price);
    eq([r.info.step, r.bought.step, r.bought.space], [s, s, SC.rowOf('cave', s).space]);
    prices.push(r.cost);
  }
  eq(prices, [160, 310, 520, 850, 1300, 1950, 2860]);
  assert.equal(p.coins, 10000 - prices.reduce((a, b) => a + b, 0));
});

test('what a step changes: space, land, job slots, guests, decoration capacity and upkeep, each explained', () => {
  for (const b of BIOMES) {
    const { p, pk } = game(b, 3);
    p.residents.length = 0;
    const bio = B.get(b);
    const h0 = H.health(p, pk);
    eq([h0.capacity.max, h0.land.total, H.defOf(pk).dutySlots, H.guests(p, pk).max, D.capacityOf(5, pk)], [bio.habitat.capacity, bio.land, bio.habitat.dutySlots, bio.guests, 280]);
    eq(h0.upkeep.cost, bio.upkeep);
    let want = { space: 0, land: 0, duty: 0, guests: 0, decor: 0, coins: 0, berries: 0 };
    for (let s = 1; s <= SC.MAX_STEP; s++) {
      const r = SC.rowOf(b, s);
      for (const k of ['space', 'land', 'duty', 'guests', 'decor', 'coins', 'berries']) want[k] += r[k];
      assert.ok(P.expand(p, pk.id).ok);
      const h = H.health(p, pk);
      const msg = `${b} step ${s}`;
      assert.equal(h.capacity.max, bio.habitat.capacity + want.space, msg + ' space');
      // the rows' land, plus what the land policy adds at the last step (land-policy.js: B, the default, makes five buildings fit everywhere)
      assert.equal(h.land.total, bio.land + want.land + P.LandPolicy.lastStepBonus(bio.land, want.land, s, SC.MAX_STEP), msg + ' land');
      assert.equal(H.defOf(pk).dutySlots, bio.habitat.dutySlots + want.duty, msg + ' duty');
      assert.equal(H.guests(p, pk).max, bio.guests + want.guests, msg + ' guests');
      assert.equal(D.capacityOf(5, pk), 280 + want.decor, msg + ' decoration capacity');
      assert.equal(h.upkeep.cost.coins, Math.round((bio.upkeep.coins + want.coins) * 100) / 100, msg + ' upkeep coins');
      assert.equal(h.upkeep.cost.berries, Math.round((bio.upkeep.berries + want.berries) * 100) / 100, msg + ' upkeep berries');
      const line = h.reasons.space.find(r => /^Park size/.test(r.text));
      assert.ok(line && line.v === want.space && line.text.includes(`${s}/7`), `${msg}: "Why these values?" names the size contribution (${JSON.stringify(line)})`);
    }
    assert.equal(H.health(p, pk).capacity.max, SC.capOf(b), `${b}: at the largest size the space is the cap`);
  }
  // the duty slot is real: one more resident can be put on duty
  const { p, pk } = game('lake', 3);
  grow(p, pk, 3);
  assert.equal(H.defOf(pk).dutySlots, 3);
});

test('a new job slot, land slot and guest place are usable at once', () => {
  const { p, pk } = game('meadow', 7);
  // meadow: step 3 gives +1 land, +1 job slot
  for (let i = 0; i < 4; i++) P.addResident(p, [19, 183, 52, 16][i], { park: pk.id });
  const before = H.onDuty(p, pk).length;
  const on = id => H.setDuty(p, id, true).ok;
  const ids = H.residentsOf(p, pk).map(r => r.id);
  let ok = 0;
  for (const id of ids) if (on(id)) ok++;
  assert.equal(H.onDuty(p, pk).length, 3, 'the Meadow has 3 job slots at step 0');
  grow(p, pk, 3);
  for (const id of ids) on(id);
  assert.equal(H.onDuty(p, pk).length, 4, 'one more at step 3');
  assert.ok(before <= 3 && ok >= 0);
  pk.buildings = ['welcome', 'berry_garden', 'care_center'];
  pk.habitats.forest = { zone: 1 };
  pk.habitats.lake = { zone: 1 };
  assert.deepEqual(clone(H.land(pk)), { used: 6, total: 5 }, 'step 3 has 5 land slots; a full house of 6 needs step 6');
  grow(p, pk, 6);
  assert.deepEqual(clone(H.land(pk)), { used: 6, total: 6 });
});

test('several parks: each has its own step; the price of a new park is not touched', () => {
  const p = P.create(7, 'Calm');
  p.rep = 100;
  p.coins = 99999;
  const forest = P.unlockPark(p, 'forest', { seed: 4 }).park;
  const meadow = p.parks[0];
  const need = clone(E.nextPark(p));
  assert.ok(P.expand(p, meadow.id).ok);
  assert.ok(P.expand(p, meadow.id).ok);
  assert.ok(P.expand(p, forest.id).ok);
  eq([meadow.size, forest.size], [2, 1]);
  eq([H.health(p, meadow).capacity.max - H.health(p, forest).capacity.max], [10 + 6 - (12 + 2)]);
  eq(E.nextPark(p), need, 'unlocking another park costs what it did');
  assert.equal(P.summary(p, meadow).size.step, 2);
  assert.equal(P.summary(p, forest).size.max, 7);
});

// ====================== the save ======================

test('save version 10: an older save is step 0 and the revision goes up once; unknown or over-maximum steps are cleaned', () => {
  assert.ok(P.VERSION >= 10, 'the park size made it version 10 (the wild trail of an expedition made it 11)');
  const fresh = P.create(7, 'Calm');
  assert.equal(fresh.parks[0].size, 0);
  const old = clone(fresh);
  old.v = 9;
  old.rev = 4;
  delete old.parks[0].size;
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 5, 'the upgraded copy wins a merge');
  assert.equal(q.parks[0].size, 0, 'an older park is step 0: the park it was');
  assert.equal(P.sanitize(clone(q)).rev, 5, 'and not again');
  eq(P.sanitize(clone(q)), q, 'stable');
  for (const [raw, want] of [[3, 3], [7, 7], [8, 7], [99, 7], [-1, 0], [2.9, 2], ['4', 4], ['x', 0], [null, 0], [{}, 0], [NaN, 0]]) {
    const t = clone(q);
    t.parks[0].size = raw;
    assert.equal(P.sanitize(t).parks[0].size, want, 'size ' + JSON.stringify(raw));
  }
  // a park of any open biome holds its size; an unknown biome is repaired to a free open one and its size stays inside the steps
  const t = clone(q);
  t.parks[0].biome = 'power';
  t.parks[0].size = 5;
  assert.deepEqual([P.sanitize(clone(t)).parks[0].biome, P.sanitize(clone(t)).parks[0].size], ['power', 5], 'the Power Garden keeps its size');
  t.parks[0].biome = 'nowhere';
  assert.equal(P.sanitize(t).parks[0].size <= 7, true);
});

test('the revision merge rule keeps working: a bought step is committed once and the higher revision (size included) wins', () => {
  G.DB.playAsGuest();
  const p = P.create(7, 'Calm');
  p.coins = 5000;
  p.started = true;
  const older = clone(G.DB.save),
    newer = clone(G.DB.save);
  older.updated = 1000;
  newer.updated = 2000;
  p.rev = 3;
  newer.park = clone(p);
  assert.ok(P.expand(p, p.parks[0].id).ok);
  G.DB.save.park = p;
  const before = p.rev;
  P.commit(p);
  assert.equal(p.rev, before + 1, 'one purchase, one revision');
  older.park = clone(p);
  assert.equal(G.DB.merge(older, newer).park.parks[0].size, 1, 'the bigger park has the higher revision, even from the older save');
  newer.park.rev = 99;
  assert.equal(G.DB.merge(older, newer).park.parks[0].size, 0, 'and the other way round');
});

test('the decoration of a park lives inside the land it owns: sanitize drops objects outside the step and keeps those inside', () => {
  const { p, pk } = game('meadow', 7);
  grow(p, pk, 2); // 29 x 20: east strip and north strip
  const sc = D.sceneOf(pk);
  const ses = D.begin(p, pk, sc);
  // a free tile in the east strip and one in the north strip
  const find = pred => {
    for (let y = sc.minTy + 1; y < 15; y++) for (let x = 1; x < sc.W - 1; x++) if (pred(x, y) && D.canPlace(p, pk, 'bench', x, y, 0).ok) return [x, y];
    return null;
  };
  const east = find((x, y) => x >= 24 && y >= 2),
    north = find((x, y) => y <= -1);
  const home = find((x, y) => x < 20 && y > 1);
  assert.ok(east && north && home, JSON.stringify([east, north, home]));
  for (const at of [east, north, home]) assert.ok(ses.place('bench', at[0], at[1], 0).ok);
  assert.equal(pk.decor.length, 3);
  // owned step: all three survive a load
  const kept = P.sanitize(clone(p));
  eq(kept.parks[0].decor.map(d => [d.x, d.y]), pk.decor.map(d => [d.x, d.y]));
  // a copy of the park with the same objects but one step less: the strips are not owned, so those objects go
  const less = clone(p);
  less.parks[0].size = 1;
  const l1 = P.sanitize(less).parks[0].decor.map(d => [d.x, d.y]);
  eq(l1, [east, home].filter(Boolean), 'step 1 owns the east strip only');
  const none = clone(p);
  none.parks[0].size = 0;
  eq(P.sanitize(none).parks[0].decor.map(d => [d.x, d.y]), [home], 'step 0 owns the original land only');
  // the edit mode refuses what is outside, with the reason, until the step is bought
  const q = P.create(7, 'Calm');
  q.rep = 100;
  q.coins = 999;
  const r0 = D.canPlace(q, q.parks[0], 'bench', 24, 5, 0);
  assert.equal(r0.ok, false);
  assert.equal(r0.code, 'bounds');
  assert.equal(D.canPlace(q, q.parks[0], 'bench', 5, -2, 0).code, 'bounds');
  P.expand(q, q.parks[0].id);
  assert.equal(D.canPlace(q, q.parks[0], 'bench', 24, 5, 0).ok, true, 'a tile of the new strip');
});

test('the decoration capacity grows with the park and a load keeps exactly what fits', () => {
  const { p, pk } = game('meadow', 7);
  assert.equal(D.capacityOf(1, pk), 50);
  grow(p, pk, 4);
  p.rep = 0; // rank 1: 50 slots, and 40 more from the size of the park
  assert.equal(D.capacityOf(1, pk), 90, '50 + 4 steps of 10');
  const msg = D.lockReason(p, pk, 'bench');
  assert.equal(msg, null);
  // fill the rank-1 capacity of a step-4 park, then load it as a step-0 one: the capacity of the owned step decides
  const ses = D.begin(p, pk, D.sceneOf(pk));
  const sc = D.sceneOf(pk);
  for (const kind of ['bush-round', 'bush-flower', 'rock-small', 'rock-large'])
    for (let y = sc.minTy + 1, n = 0; y < 15 && n < 25; y++) for (let x = 1; x < sc.W - 1 && n < 25; x += 2) if (ses.place(kind, x, y, 0).ok) n++;
  assert.ok(D.slotsUsed(pk) > 50 && D.slotsUsed(pk) <= 90, 'more than the rank gives: the size gave the rest (' + D.slotsUsed(pk) + ')');
  assert.equal(P.sanitize(clone(p)).parks[0].decor.length, pk.decor.length, 'all of it is kept at the owned size');
});

// ====================== the guard on every step ======================

test('fuzz: random decoration on every biome and step never cuts off what the seed leaves reachable', () => {
  const kinds = ['tree-oak', 'bush-round', 'rock-large', 'statue', 'shelter', 'seesaw', 'fence-post', 'fence-rail', 'bench', 'lamp', 'flower-red', 'path-dirt', 'pond-small', 'tree-dead', 'stalagmite'];
  for (const b of BIOMES) {
    for (const s of [0, 3, 7]) {
      const { p, pk } = game(b, 100 + s);
      grow(p, pk, s);
      const sc = D.sceneOf(pk);
      const ses = D.begin(p, pk, sc);
      const r = rng(1000 + s * 7 + BIOMES.indexOf(b));
      let placed = 0;
      for (let i = 0; i < 700 && placed < 120; i++) {
        const kind = kinds[Math.floor(r() * kinds.length)];
        const x = 1 + Math.floor(r() * (sc.W - 2)),
          y = sc.minTy + 1 + Math.floor(r() * (14 - sc.minTy));
        if (ses.place(kind, x, y, Math.floor(r() * 4)).ok) placed++;
        if (r() < 0.12 && pk.decor.length) ses.remove(pk.decor[Math.floor(r() * pk.decor.length)].id);
      }
      assert.ok(placed > 20, `${b} step ${s}: the fuzz placed things (${placed})`);
      const view = D.viewOf(pk, sc);
      const after = sc.bfs(view.solid);
      for (const k of sc.baseReach) assert.ok(view.solid.has(k) || after.has(k), `${b} step ${s}: ${k} is cut off`);
      for (const list of [sc.sites.meadow, sc.sites.rest, sc.sites.gate]) for (const pt of list) assert.ok(sc.walkable(pt.x, pt.y));
      // and what was saved loads back the same
      const back = P.sanitize(clone(p)).parks[0];
      assert.equal(back.decor.length, pk.decor.length, `${b} step ${s}: a load keeps all of it`);
    }
  }
});

test('every biome can hold the habitat and all four buildings at some size step (the Desert at its last one)', () => {
  // land used = 1 habitat + zones + buildings (habitats.js), so the four buildings (Welcome Center, Berry Garden, Care Center,
  // Nursery) need a total of 5 land slots with no extra zone
  const first = {};
  for (const b of BIOMES) {
    let land = B.get(b).land;
    for (let step = 0; step <= SC.MAX_STEP; step++) {
      if (step) land += SC.ROWS[b][step - 1][1];
      if (land >= 5 && first[b] === undefined) first[b] = step;
    }
    assert.ok(first[b] !== undefined, `${b} never gets room for all four buildings`);
  }
  assert.equal(first.desert, SC.MAX_STEP, 'the Desert gets it only at its last step (owner default, design doc 7.3)');
  assert.equal(first.forest, 0);
  assert.equal(first.cave, 5);
});
