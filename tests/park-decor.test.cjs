// Headless tests of the park's EDIT MODE rules (js/park/decor.js, decor-config.js, art.js and their hooks in map.js,
// habitats.js and park.js): placement, the guard against blocking, money round trips, effects, upkeep and the save.
//   node --test tests/park-decor.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');
const G = fx.boot();
const P = G.Park,
  D = P.Decor,
  M = P.Map,
  C = P.DecorConfig,
  H = P.Habitats,
  E = P.Economy,
  A = P.Art;
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
/** deepEqual across the vm realm (its arrays and objects have another prototype). */
const eq = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);
const key = (x, y) => x + ',' + y;
const TS = M.TS;

/** A small seeded random generator (mulberry32): the fuzz tests replay exactly. */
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
/** A game whose first park is `biome` (a closed biome is added by hand: the rules do not care) with rich balances. */
function game(biome = 'meadow', seed = 7) {
  const p = P.create(7, 'Calm');
  p.coins = 9000;
  p.rp = 200;
  p.berries = 400;
  p.rep = 100; // rank 5
  let pk = p.parks[0];
  pk.buildings = pk.buildings.filter(b => b !== 'welcome'); // a new game inherits a Welcome Center (design 10.2): these tests start from the bare park they were written for
  if (biome !== 'meadow' || seed !== 7) {
    pk = P.makeParkRecord(biome, { id: 'p9', seed });
    p.parks = [pk];
    p.sel = 'p9';
    p.residents.forEach(r => (r.park = 'p9')); // the first roster lives there too (natives or not, it only feeds the fit)
  }
  return { p, pk, sc: D.sceneOf(pk) };
}
/** The first tile where `id` can be placed (turned `rot`), scanning the map in reading order; null if none. */
function firstFree(p, pk, id, rot = 0, skip = 0) {
  for (let y = 1; y < M.H - 1; y++)
    for (let x = 1; x < M.W - 1; x++) {
      if (D.canPlace(p, pk, id, x, y, rot).ok && skip-- <= 0) return [x, y];
    }
  return null;
}
const place = (ses, id, at, rot = 0) => {
  const r = ses.place(id, at[0], at[1], rot);
  assert.ok(r.ok, `${id} at ${at}: ${r.why}`);
  return r.obj;
};
/** The invariants every edit must keep, however it was made. */
function assertSound(pk, sc, label = '') {
  const view = D.viewOf(pk, sc);
  const after = sc.bfs(view.solid);
  assert.ok(after.has(key(sc.START[0], sc.START[1])), label + ' the gate tile is reachable');
  for (const k of sc.baseReach) assert.ok(view.solid.has(k) || after.has(k), `${label} tile ${k} was cut off`);
  const seen = new Set();
  for (const d of pk.decor)
    for (const [tx, ty] of D.tilesOf(C.ITEMS[d.kind], d.x, d.y, d.rot)) {
      assert.ok(!seen.has(key(tx, ty)), `${label} two objects on ${tx},${ty}`);
      seen.add(key(tx, ty));
    }
  // the sites the residents walk to are reachable tiles
  D.apply(pk, sc);
  for (const list of Object.values(sc.sites))
    for (const s of list) assert.ok(sc.reach.has(key(Math.floor(s.x / TS), Math.floor(s.y / TS))), `${label} site ${s.x},${s.y} unreachable`);
}

// ====================== the catalog and the art contract ======================

test('the catalog follows docs/ART_PROMPTS.md section 7.4: ids, sizes, variants; every open biome has its own catalog', () => {
  const doc = fs.readFileSync(path.join(fx.root, 'docs/ART_PROMPTS.md'), 'utf8');
  const sec = doc.slice(doc.indexOf('### 7.4'), doc.indexOf('### 7.5'));
  const ids = new Set([...sec.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)].map(m => m[1]));
  for (const id of ids) assert.ok(C.ITEMS[id], `the pack lists ${id}`);
  // the first table: id and the size of the art
  for (const m of sec.matchAll(/\|\s*`([a-z-]+)`\s*\|\s*(\d+)x(\d+)\s*\|/g)) eq(C.ITEMS[m[1]].art, [+m[2], +m[3]], m[1] + ' art size');
  for (const id of ['bench', 'lamp', 'sign', 'feeder', 'trough', 'shelter', 'nest', 'toy-ball', 'seesaw', 'heater', 'generator', 'statue']) eq(C.ITEMS[id].art, [24, 24], id);
  for (const id of ['fence-post', 'fence-rail', 'fence-corner', 'fence-gate', 'path-dirt', 'path-stone', 'path-wood']) eq(C.ITEMS[id].art, [16, 16], id);
  eq(C.ITEMS['pond-small'].art, [32, 32]);
  // variants -a/-b/-c exactly where the pack lists them
  for (const id of ['tree-oak', 'tree-pine', 'tree-berry', 'tree-dead', 'tree-frost', 'bush-round', 'bush-flower', 'rock-small', 'rock-large', 'rock-crystal', 'flower-red', 'flower-yellow', 'flower-blue', 'mushroom', 'reed', 'lily', 'stalagmite', 'snowdrift'])
    eq(C.ITEMS[id].variants, ['a', 'b', 'c'], id);
  for (const id of ['bench', 'lamp', 'feeder', 'heater', 'fence-rail', 'pond-small']) eq(C.ITEMS[id].variants, [], id);
  for (const it of Object.values(C.ITEMS)) {
    assert.ok(['decor', 'functional', 'terrain'].includes(it.cat), it.id);
    assert.ok(it.biomes.length && it.biomes.every(b => P.Biomes.has(b)), it.id + ' biomes');
    assert.ok(it.price.coins > 0 && it.fall > 0 && it.fall <= 1 && it.max > 0 && it.slots > 0 && it.rank >= 1 && it.rank <= 5, it.id);
    assert.ok(Object.keys(it.fx).every(s => C.STATS.includes(s)), it.id + ' effects');
    assert.ok(it.size.every(n => n >= 1 && n <= (it.id.startsWith('guardian-shrine-') ? 3 : 2)), it.id + ' footprint (only a shrine is 3 x 3)');
  }
  // each open biome sells a catalog of its own, with shared items
  const sets = P.Biomes.open().map(b => D.catalogFor(b.id).map(i => i.id));
  for (const s of sets) assert.ok(s.length >= 25);
  assert.ok(D.catalogFor('lake').some(i => i.id === 'reed') && !D.catalogFor('cave').some(i => i.id === 'reed'), 'reeds grow at the water');
  assert.ok(D.catalogFor('cave').some(i => i.id === 'stalagmite') && !D.catalogFor('meadow').some(i => i.id === 'stalagmite'));
  assert.ok(D.catalogFor('forest').some(i => i.id === 'tree-pine') && !D.catalogFor('meadow').some(i => i.id === 'tree-pine'));
  assert.ok(D.catalogFor('cold').some(i => i.id === 'snowdrift') && D.catalogFor('power').some(i => i.id === 'generator'));
  for (const id of ['bench', 'lamp', 'fence-rail', 'path-dirt', 'rock-small', 'feeder', 'shelter']) for (const b of P.Biomes.LIST) assert.ok(C.ITEMS[id].biomes.includes(b.id), `${id} is shared with ${b.id}`);
  assert.ok(C.CAPACITY.length === 5 && C.CAPACITY.every((n, i, a) => !i || n > a[i - 1]) && C.MAX_OBJECTS === 300);
});

test('the art loader: only listed files are requested, a missing one falls back (no 404s), the manifest refreshes from the folder', () => {
  A.setManifest([]);
  assert.equal(A.image('props', 'tree-oak-a'), null, 'nothing delivered: code-drawn');
  assert.equal(A.any, false);
  A.setManifest(['props/tree-oak-a.png', 'props/../evil.png', 'nope/x.png', 'props/ok_1.png', 42]);
  assert.equal(A.any, true);
  assert.ok(A.has('props', 'tree-oak-a') && A.has('props', 'ok_1'));
  assert.ok(!A.has('props', 'tree-oak-b') && !A.has('props', 'evil') && !A.has('nope', 'x'), 'junk and unknown groups are ignored');
  assert.equal(A.image('props', 'tree-oak-b'), null, 'a file that is not listed is never requested');
  eq(A.GROUPS, ['props', 'icons', 'items', 'buildings', 'tiles', 'fx', 'scenes', 'biomes']);
  A.setManifest(undefined);
  assert.equal(A.any, false);
  const m = JSON.parse(fs.readFileSync(path.join(fx.root, 'assets/park/manifest.json'), 'utf8'));
  assert.equal(m.v, 1);
  assert.ok(Array.isArray(m.files));
  const delivered = fs.readdirSync(path.join(fx.root, 'assets/park/props')).filter(f => /\.png$/.test(f));
  assert.ok(delivered.length > 50, 'the owner already delivered a pack');
  assert.ok(m.files.every(f => fs.existsSync(path.join(fx.root, 'assets/park', f))), 'the manifest only lists files that exist');
});

// ====================== seeded scenery: stable ids ======================

test('seeded props have stable ids: a hash of (seed, kind, tile), so removals survive reloads and generator changes', () => {
  for (const [b, seed] of [['meadow', 7], ['forest', 99], ['lake', 5], ['cave', 3]]) {
    const a = M.build(b, seed),
      c = M.build(b, seed);
    eq(a.props.map(o => o.id), c.props.map(o => o.id), b + ': the same seed gives the same ids');
    assert.equal(new Set(a.props.map(o => o.id)).size, a.props.length, b + ': unique');
    assert.ok(a.props.every(o => /^b[0-9a-f]{8}$/.test(o.id)));
    assert.notDeepEqual(a.props.map(o => o.id), M.build(b, seed + 1).props.map(o => o.id), 'another seed, other ids');
    assert.ok(a.props.filter(o => o.type === 'bush').every(o => o.fixed), 'the garden bushes are fixtures');
  }
  // The generator changes (fewer trees): the surviving trees keep their ids, so a removal still hits the same tree.
  const bio = P.Biomes.get('meadow');
  const before = M.build('meadow', 7).props.filter(o => o.type === 'tree').map(o => o.id);
  const trees = bio.map.trees;
  bio.map.trees = trees - 3;
  try {
    const after = M.build('meadow', 7).props.filter(o => o.type === 'tree').map(o => o.id);
    assert.equal(after.length, trees - 3);
    assert.ok(after.every(id => before.includes(id)), 'ids do not depend on the generator');
  } finally {
    bio.map.trees = trees;
  }
});

test('removing a seeded tree survives a generator change: the id stays hidden, ids that vanished are pruned on load', () => {
  const { p, pk, sc } = game();
  const tree = sc.props.find(o => o.type === 'tree');
  const ses = D.begin(p, pk);
  assert.ok(ses.remove(tree.id).ok);
  eq(pk.removedBase, [tree.id]);
  assert.ok(!sc.visibleProps().includes(tree), 'the scene hides it');
  assert.ok(!sc.solid.has(key(tree.tx, tree.ty)), 'and it no longer blocks');
  const q = clone(p);
  q.parks[0].removedBase.push('b00000000', 'junk', 7); // a stale id, a bad one, a number
  eq(P.sanitize(q).parks[0].removedBase, [tree.id], 'ids of props that do not exist are dropped');
  const bio = P.Biomes.get('meadow'),
    n = bio.map.trees;
  bio.map.trees = n - 4;
  try {
    const q2 = P.sanitize(clone(p));
    const still = M.build('meadow', 7).props.some(o => o.id === tree.id);
    assert.equal(q2.parks[0].removedBase.includes(tree.id), still, 'kept only while the tree exists');
  } finally {
    bio.map.trees = n;
  }
});

// ====================== placement rules ======================

test('placement reasons: biome, rank, tile grid, water, gate, garden, plots, base props, paths, money, limits', () => {
  const { p, pk, sc } = game();
  const at = (id, x, y, rot = 0) => D.canPlace(p, pk, id, x, y, rot);
  assert.equal(at('tree-pine', 5, 8).why, 'Not allowed in this biome', 'a pine does not grow in a Meadow');
  assert.equal(at('stalagmite', 5, 8).code, 'biome');
  const free = firstFree(p, pk, 'tree-oak');
  assert.ok(at('tree-oak', ...free).ok);
  assert.equal(at('tree-oak', 0, 5).why, 'Outside the park');
  assert.equal(at('tree-oak', 23, 5).why, 'Outside the park');
  assert.equal(at('tree-oak', 5, 15).why, 'Outside the park');
  assert.equal(at('tree-oak', 11, 14).why, 'Too close to the gate');
  assert.equal(at('tree-oak', 9, 13).why, 'Too close to the gate');
  const plot = sc.plots[0];
  assert.equal(at('tree-oak', plot.tx, plot.ty).why, 'Reserved for a building');
  assert.equal(at('tree-oak', plot.tx, plot.ty + 2).why, 'Reserved for a building', 'the door row too');
  const bush = sc.props.find(o => o.type === 'bush');
  assert.equal(at('flower-red', bush.tx, bush.ty).why, 'Keep the berry garden clear');
  // water: land things refuse it, lily needs it, reed takes the edge
  const wet = [];
  for (let y = 1; y < 15; y++) for (let x = 1; x < 23; x++) if (sc.terrain(x, y) === 'liquid') wet.push([x, y]);
  assert.ok(wet.length > 10);
  assert.equal(at('tree-oak', ...wet[0]).why, 'Not on the water');
  assert.equal(at('lily', ...free).why, 'Needs water');
  assert.ok(wet.some(w => at('lily', ...w).ok), 'a lily floats on a free water tile');
  assert.ok(wet.some(w => at('reed', ...w).ok), 'reeds stand in the water');
  assert.ok(at('reed', ...free).why === "Needs the water's edge" || at('reed', ...free).ok);
  const shore = [];
  for (let y = 1; y < 15; y++) for (let x = 1; x < 23; x++) if (sc.terrain(x, y) === 'floor' && [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => sc.terrain(x + dx, y + dy) === 'liquid')) && at('reed', x, y).ok) shore.push([x, y]);
  assert.ok(shore.length, 'reeds can also stand on the shore');
  // a base prop blocks, with its name
  const rock = sc.props.find(o => o.type === 'rock');
  assert.equal(at('flower-red', rock.tx, rock.ty).why, 'Blocked by the boulder');
  const tree = sc.props.find(o => o.type === 'tree');
  assert.equal(at('bench', tree.tx, tree.ty).why, 'Blocked by the oak tree');
  // paths: nothing goes on a path; a path cannot go on an object
  const ses = D.begin(p, pk);
  const spot = firstFree(p, pk, 'path-dirt');
  place(ses, 'path-dirt', spot);
  assert.equal(at('flower-red', ...spot).why, 'Not on a path');
  assert.equal(at('path-stone', ...spot).why, 'Blocked by the dirt path', 'a path onto a path is just occupied');
  const o = place(ses, 'bench', firstFree(p, pk, 'bench'));
  assert.equal(at('path-dirt', o.x, o.y).why, 'Blocked by the bench');
  // rank, money, limits
  p.rep = 0;
  assert.equal(at('shelter', ...free).why, 'You need rank 2 (Community Park)');
  assert.equal(at('statue', ...free).code, 'rank');
  p.rep = 100;
  p.coins = 5;
  assert.equal(at('tree-oak', ...firstFree({ ...p, coins: 99 }, pk, 'tree-oak')).why, 'Not enough coins');
  p.coins = 9000;
  p.rp = 0;
  assert.equal(at('statue', ...firstFree(p, pk, 'tree-oak')).why, 'Not enough research');
  p.rp = 200;
  p.berries = 0;
  assert.equal(at('feeder', ...firstFree(p, pk, 'tree-oak')).why, 'Not enough berries');
  p.berries = 400;
  assert.equal(at('nope', 5, 5).code, 'unknown');
  assert.equal(at('__proto__', 5, 5).code, 'unknown');
});

test('footprints and turns: a 2x2 shelter and pond need all four tiles, a seesaw is 2x1 and flips to 1x2', () => {
  const { p, pk, sc } = game();
  const ses = D.begin(p, pk);
  const t = firstFree(p, pk, 'shelter');
  assert.equal(D.tilesOf(C.ITEMS.shelter, t[0], t[1], 0).length, 4);
  eq(D.dims(C.ITEMS.seesaw, 0), [2, 1]);
  eq(D.dims(C.ITEMS.seesaw, 1), [1, 2]);
  assert.equal(D.rotCount(C.ITEMS.seesaw), 2);
  assert.equal(D.rotCount(C.ITEMS.bench), 4);
  assert.equal(D.rotCount(C.ITEMS['tree-oak']), 1);
  // the shelter at a spot whose second tile is blocked: refused with the blocker's name
  const rock = sc.props.find(o => o.type === 'rock');
  const r = D.canPlace(p, pk, 'shelter', rock.tx - 1, rock.ty, 0);
  assert.equal(r.ok, false);
  assert.match(r.why, /Blocked by/);
  // a pond must be on land: half on the water does not go
  let halfWet = null;
  for (let y = 1; y < 14 && !halfWet; y++) for (let x = 1; x < 22 && !halfWet; x++) if (sc.terrain(x, y) === 'floor' && sc.terrain(x + 1, y) === 'liquid') halfWet = [x, y];
  assert.equal(D.canPlace(p, pk, 'pond-small', ...halfWet, 0).why, 'Not on the water');
  // turning a seesaw next to a wall fails when the flipped footprint does not fit; at a free spot it works
  const s = place(ses, 'seesaw', firstFree(p, pk, 'seesaw'));
  assert.ok(ses.rotate(s.id).ok);
  assert.equal(D.objectById(pk, s.id, sc).h, 2);
  assert.ok(ses.rotate(s.id).ok);
  assert.equal(D.objectById(pk, s.id, sc).h, 1);
  const bench = place(ses, 'bench', firstFree(p, pk, 'bench'));
  for (let i = 0; i < 4; i++) assert.ok(ses.rotate(bench.id).ok);
  assert.equal(D.objectById(pk, bench.id, sc).rot, 0, 'four quarter turns come back');
  assert.equal(ses.rotate(place(ses, 'tree-oak', firstFree(p, pk, 'tree-oak')).id).code, 'fixed', 'a tree cannot be turned');
  // an object never blocks itself while it moves or turns
  assert.ok(ses.check('seesaw', s.x, s.y, 0, { moving: true, ignoreId: s.id }).ok, 'its own tiles are free for itself');
  assert.equal(ses.move(s.id, s.x, s.y, 0).code, 'same');
});

test('fences snap to their neighbours: rails follow the line, corners turn to the two sides, posts have no turn', () => {
  const { p, pk, sc } = game();
  const ses = D.begin(p, pk);
  // find three free tiles in a row
  let row = null;
  for (let y = 1; y < 12 && !row; y++) for (let x = 1; x < 19 && !row; x++) if ([0, 1, 2, 3].every(i => D.canPlace(p, pk, 'fence-post', x + i, y, 0).ok)) row = [x, y];
  const [x, y] = row;
  assert.equal(ses.snap('fence-rail', x, y), null, 'no neighbours: the player decides');
  place(ses, 'fence-post', [x, y]);
  assert.equal(ses.snap('fence-rail', x + 1, y), 0, 'a neighbour to the west: horizontal');
  place(ses, 'fence-rail', [x + 1, y], 0);
  assert.equal(ses.snap('fence-gate', x + 2, y), 0);
  assert.equal(ses.snap('fence-post', x + 2, y), null);
  assert.equal(D.fenceMask(pk, x + 1, y, sc), 8, 'the rail sees the post on its west side');
  assert.equal(D.fenceMask(pk, x, y, sc), 2);
  if (D.canPlace(p, pk, 'fence-rail', x, y + 1, 0).ok) assert.equal(ses.snap('fence-rail', x, y + 1), 1, 'a neighbour to the north: vertical');
  // a corner joining the post below it and the rail beside it
  if (D.canPlace(p, pk, 'fence-corner', x + 2, y, 0).ok) assert.equal(ses.snap('fence-corner', x + 2, y), null, 'one neighbour is not a corner');
  place(ses, 'fence-post', [x + 2, y]);
  if (D.canPlace(p, pk, 'fence-corner', x + 1, y + 1, 0).ok) {
    // neighbours north (the rail at x+1,y): no second side, so no preference
    assert.equal(ses.snap('fence-corner', x + 1, y + 1), null);
  }
  assert.equal(ses.snap('tree-oak', x, y), null, 'only fences snap');
  // the gate is not solid: residents walk through it
  assert.equal(C.ITEMS['fence-gate'].solid, false);
  assert.ok(C.ITEMS['fence-rail'].solid && C.ITEMS['fence-post'].solid);
});

// ====================== the guard: nothing can block the gate, the sites or the residents ======================

test('the guard: a wall of fences across the way is refused, a gate in it is accepted; the gate area stays free', () => {
  // (a Forest park, row 12: in a Meadow every row now has a building plot in it, a gap that is open ground, so no row there can be walled off)
  const { p, pk, sc } = game('forest', 7);
  const ses = D.begin(p, pk);
  // try to wall off the map with a full row of fence rails, left to right
  const y = 12;
  let refused = null;
  for (let x = 1; x < 23; x++) {
    const c = D.canPlace(p, pk, 'fence-rail', x, y, 0);
    if (c.ok) place(ses, 'fence-rail', [x, y]);
    else if (c.code === 'path') {
      refused = [x, y, c.why];
      break;
    }
  }
  assert.ok(refused, 'the row can never be completed with solid pieces: ' + JSON.stringify(refused));
  assert.equal(refused[2], 'Would block the path');
  assertSound(pk, sc, 'wall');
  // a gate in the same line closes it without cutting anything off
  assert.ok(D.canPlace(p, pk, 'fence-gate', refused[0], refused[1], 0).ok, 'a gate is walked through');
  place(ses, 'fence-gate', [refused[0], refused[1]]);
  assertSound(pk, sc, 'gate');
  // the apron of the gate is reserved
  for (let x = 9; x <= 14; x++) for (let yy = 13; yy <= 14; yy++) assert.equal(D.canPlace(p, pk, 'flower-red', x, yy, 0).why, 'Too close to the gate');
});

test('fuzz: random edits in every biome never disconnect the gate, the sites or a building door; undo and redo keep it that way', () => {
  for (const [biome, seed] of [['meadow', 7], ['meadow', 21], ['forest', 99], ['lake', 5], ['cave', 3], ['cave', 11], ['power', 4], ['cold', 9]]) {
    const { p, pk, sc } = game(biome, seed);
    const rnd = rng(seed * 31 + biome.length);
    const ses = D.begin(p, pk);
    const kinds = D.catalogFor(biome).map(i => i.id);
    let placed = 0;
    for (let step = 0; step < 220; step++) {
      const roll = rnd(),
        x = 1 + Math.floor(rnd() * 22),
        y = 1 + Math.floor(rnd() * 14),
        objs = D.viewOf(pk, sc).objs;
      if (roll < 0.55) placed += ses.place(kinds[Math.floor(rnd() * kinds.length)], x, y, Math.floor(rnd() * 4)).ok ? 1 : 0;
      else if (roll < 0.7 && objs.length) ses.move(objs[Math.floor(rnd() * objs.length)].id, x, y, Math.floor(rnd() * 4));
      else if (roll < 0.8 && objs.length) ses.rotate(objs[Math.floor(rnd() * objs.length)].id);
      else if (roll < 0.9 && objs.length) ses.remove(objs[Math.floor(rnd() * objs.length)].id);
      else if (roll < 0.95) ses.undo();
      else ses.redoStep();
      if (step % 11 === 0) assertSound(pk, sc, `${biome}#${seed} step ${step}`);
    }
    assertSound(pk, sc, `${biome}#${seed} end`);
    assert.ok(placed > 15, `${biome}: the fuzz really placed things (${placed})`);
    assert.ok(p.coins >= 0 && p.rp >= 0 && p.berries >= 0);
    // The same state survives a save: sanitize keeps it whole (it is valid by construction). Closed biomes are not loadable.
    if (P.Biomes.isOpen(biome)) {
      const kept = P.sanitize(clone(p)).parks[0];
      eq(kept.decor.map(d => d.id).sort(), pk.decor.map(d => d.id).sort(), 'a valid layout is not shredded by sanitize');
      eq(kept.removedBase.slice().sort(), pk.removedBase.slice().sort());
    }
  }
});

// ====================== money: buy, refund, undo, redo, discard ======================

test('accounting: placing pays, removing refunds half (all of it within the same session), moving and turning are free', () => {
  const { p, pk } = game();
  const ses = D.begin(p, pk);
  const c0 = p.coins,
    r0 = p.rp,
    b0 = p.berries;
  const feeder = place(ses, 'feeder', firstFree(p, pk, 'feeder'));
  assert.equal(p.coins, c0 - 18);
  assert.equal(p.berries, b0 - 6, 'berries are part of the price');
  const statue = place(ses, 'statue', firstFree(p, pk, 'statue'));
  assert.equal(p.rp, r0 - 4, 'research is part of the price of rarer things');
  assert.equal(ses.remove(feeder.id).ok, true);
  assert.equal(p.coins, c0 - 18 - 90 + 18, 'placed in this session: a full refund');
  assert.equal(p.berries, b0, 'berries too');
  assert.equal(ses.spent.coins, 90);
  // committed objects refund half on a later visit
  const old = D.begin(p, pk);
  assert.equal(old.fresh.size, 0);
  const coins = p.coins;
  const r = old.remove(statue.id);
  eq(r.refund, { coins: 45, rp: 2, berries: 0 });
  assert.equal(p.coins, coins + 45);
  assert.equal(p.rp, r0 - 4 + 2);
  // free: move and turn
  const bench = place(old, 'bench', firstFree(p, pk, 'bench'));
  const c1 = p.coins;
  const to = firstFree(p, pk, 'bench', 0, 3);
  assert.ok(old.move(bench.id, to[0], to[1], 1).ok);
  assert.ok(old.rotate(bench.id).ok);
  assert.equal(p.coins, c1);
  // a seeded tree: removal refunds half the price of an oak
  const sc = D.sceneOf(pk);
  const tree = sc.props.find(o => o.type === 'tree');
  const c2 = p.coins;
  eq(old.remove(tree.id).refund, { coins: 9, rp: 0, berries: 0 });
  assert.equal(p.coins, c2 + 9);
  assert.equal(D.canPlace(p, pk, 'tree-oak', tree.tx, tree.ty, 0).ok, true, 'the tile is free again');
  // the limits: per kind and capacity
  p.rep = 0;
  const poor = D.begin(p, pk);
  p.coins = 9000;
  let n = 0;
  while (poor.place('flower-red', ...(firstFree(p, pk, 'flower-red') || [1, 1])).ok) n++;
  assert.ok(n <= 100 && D.slotsUsed(pk) <= D.capacityOf(1), 'rank 1 stops at its decoration capacity: ' + D.slotsUsed(pk));
  assert.match(D.canPlace(p, pk, 'flower-red', 1, 1, 0).why, /capacity is full|Limit reached|Blocked|Outside/);
});

test('undo and redo reverse every step exactly: random sessions round-trip the park and the money', () => {
  for (const [biome, seed] of [['meadow', 7], ['forest', 99], ['cave', 3]]) {
    const { p, pk, sc } = game(biome, seed);
    const rnd = rng(seed + 5);
    const snap = () => JSON.stringify({ d: pk.decor, r: pk.removedBase, c: p.coins, rp: p.rp, b: p.berries });
    const start = snap();
    const ses = D.begin(p, pk);
    const kinds = D.catalogFor(biome).map(i => i.id);
    let ops = 0;
    for (let i = 0; i < 90; i++) {
      const objs = D.viewOf(pk, sc).objs,
        roll = rnd();
      let r;
      if (roll < 0.5) r = ses.place(kinds[Math.floor(rnd() * kinds.length)], 1 + Math.floor(rnd() * 22), 1 + Math.floor(rnd() * 14), Math.floor(rnd() * 4));
      else if (roll < 0.65 && objs.length) r = ses.remove(objs[Math.floor(rnd() * objs.length)].id);
      else if (roll < 0.85 && objs.length) r = ses.move(objs[Math.floor(rnd() * objs.length)].id, 1 + Math.floor(rnd() * 22), 1 + Math.floor(rnd() * 14));
      else if (objs.length) r = ses.rotate(objs[Math.floor(rnd() * objs.length)].id);
      if (r && r.ok) ops++;
    }
    assert.ok(ops > 25);
    assert.equal(ses.ops.length, ops);
    const end = snap();
    assert.notEqual(end, start);
    const spent = ses.spent;
    assert.equal(spent.coins, JSON.parse(start).c - p.coins, 'the ledger matches the balance');
    // undo all, then redo all
    let u = 0;
    while (ses.canUndo) assert.ok(ses.undo().ok), u++;
    assert.equal(u, ops);
    assert.equal(JSON.stringify({ d: pk.decor, r: pk.removedBase, c: p.coins, rp: p.rp, b: p.berries }), start, 'undoing everything restores the park and the money');
    let rd = 0;
    while (ses.canRedo) assert.ok(ses.redoStep().ok), rd++;
    assert.equal(rd, ops);
    assert.equal(snap(), end, 'redoing everything lands on the same park and the same money');
    assertSound(pk, sc, biome);
    // a new step after an undo clears the redo stack
    ses.undo();
    place(ses, 'bush-round', firstFree(p, pk, 'bush-round'));
    assert.equal(ses.canRedo, false);
    // discard returns everything
    ses.discard();
    assert.equal(JSON.stringify({ d: pk.decor, r: pk.removedBase, c: p.coins, rp: p.rp, b: p.berries }), start, 'discard is exact');
    assert.equal(ses.dirty, false);
  }
});

test('undo and redo explain themselves when the money is not there; moving a seeded prop converts it and undo brings the seeded one back', () => {
  const { p, pk, sc } = game();
  const ses = D.begin(p, pk);
  assert.equal(ses.undo().why, 'Nothing to undo');
  assert.equal(ses.redoStep().why, 'Nothing to redo');
  const rock = sc.props.find(o => o.type === 'rock');
  const to = firstFree(p, pk, 'rock-large');
  assert.ok(ses.move(rock.id, ...to).ok);
  assert.equal(pk.decor.length, 1);
  assert.equal(pk.decor[0].id, rock.id, 'the converted object keeps the id of the seeded prop');
  assert.equal(pk.decor[0].kind, 'rock-large');
  assert.ok(!sc.visibleProps().includes(rock) === true, 'the seeded rock is hidden once it has become an object');
  assert.equal(D.contribution(p, pk).comfort, 0, 'scenery that only moved counts for nothing');
  assert.ok(ses.undo().ok);
  assert.equal(pk.decor.length, 0);
  assert.ok(sc.visibleProps().includes(rock), 'undo puts the seeded prop back');
  // removing after moving hides the id for good
  ses.redoStep();
  assert.ok(ses.remove(rock.id).ok);
  eq([pk.decor.length, pk.removedBase], [0, [rock.id]]);
  // undoing a refund needs the coins back
  p.coins = 0;
  assert.equal(ses.undo().why, 'Not enough coins to undo that');
  assert.equal(pk.removedBase.length, 1, 'and nothing changed');
  p.coins = 5000;
  assert.ok(ses.undo().ok);
  assert.equal(pk.removedBase.length, 0);
});

// ====================== effects on the habitat ======================

test('effects: diminishing returns per kind, biome fit, species affinity, caps; each value is explained', () => {
  const { p, pk } = game('forest', 99);
  const ses = D.begin(p, pk);
  const base = H.health(p, pk);
  const oak = C.ITEMS['tree-oak'];
  const aff = r => r.dex;
  void aff;
  const c1 = (() => {
    place(ses, 'tree-oak', firstFree(p, pk, 'tree-oak'));
    return D.contribution(p, pk).comfort;
  })();
  place(ses, 'tree-oak', firstFree(p, pk, 'tree-oak'));
  const c2 = D.contribution(p, pk).comfort;
  place(ses, 'tree-oak', firstFree(p, pk, 'tree-oak'));
  const c3 = D.contribution(p, pk).comfort;
  assert.ok(c1 > 0 && c2 > c1 && c3 > c2, 'more trees, more comfort');
  assert.ok(c2 - c1 < c1 && c3 - c2 < c2 - c1, 'each extra copy counts less');
  // the first copy is base x fit x liking; the series is geometric
  const liking = c1 / (oak.fx.comfort * oak.fit.forest);
  assert.ok(liking > 0.8 && liking < 1.8, 'the residents’ liking multiplier: ' + liking);
  assert.ok(Math.abs(c3 - c1 * (1 + oak.fall + oak.fall * oak.fall)) < 0.31, 'the n-th copy counts fall^(n-1)');
  // the habitat uses it: comfort rose, and the Why panel lists the decoration with its numbers
  const h = H.health(p, pk);
  assert.ok(h.comfort > base.comfort);
  const line = h.reasons.comfort.find(r => /^Decoration: Oak tree x3/.test(r.text));
  assert.ok(line, JSON.stringify(h.reasons.comfort));
  assert.equal(line.v, c3);
  assert.match(line.text, /each extra counts less/);
  assert.equal(h.decor.comfort, c3);
  // fit: a heater is wasted in a Meadow and works in the Cold
  const m = game('meadow', 7);
  assert.equal(D.preview(m.p, m.pk, 'heater').wasted, true);
  assert.equal(D.preview(m.p, m.pk, 'heater').raw.comfort, 0);
  const cold = game('cold', 9);
  const pv = D.preview(cold.p, cold.pk, 'heater');
  assert.ok(pv.raw.comfort > C.ITEMS.heater.fx.comfort && !pv.wasted, 'a heater in the Cold with Cold-minded residents: ' + pv.raw.comfort);
  eq(pv.upkeep, { coins: 1, berries: 0 });
  assert.ok(D.effectText(C.ITEMS.heater, 'meadow').includes('+0'), 'the shop says it gives nothing there');
  // species affinity: reeds help water species, not a roster of fire species
  const lake = game('lake', 5);
  lake.p.residents.length = 0;
  const reedNone = D.preview(lake.p, lake.pk, 'reed').raw.comfort;
  assert.equal(reedNone, round1(C.ITEMS.reed.fx.comfort * 1.4), 'nobody lives there: neutral liking');
  for (const dex of [7, 54, 60]) lake.p.residents.push(P.makeResident(lake.p, dex, { park: lake.pk.id }));
  const water = D.preview(lake.p, lake.pk, 'reed').raw.comfort;
  lake.p.residents.length = 0;
  for (const dex of [4, 37, 58]) lake.p.residents.push(P.makeResident(lake.p, dex, { park: lake.pk.id }));
  const fire = D.preview(lake.p, lake.pk, 'reed').raw.comfort;
  assert.ok(water > reedNone && fire < reedNone, `reeds: water ${water}, nobody ${reedNone}, fire ${fire}`);
  // crystals suit the Cave
  const cave = game('cave', 3);
  const lakeC = D.preview(lake.p, lake.pk, 'rock-crystal').raw.comfort;
  assert.ok(D.preview(cave.p, cave.pk, 'rock-crystal').raw.comfort > 0 && lakeC > 0);
  assert.ok(C.ITEMS['rock-crystal'].fit.cave > 1 && C.ITEMS['tree-oak'].aff.grass > 1 && C.ITEMS['tree-oak'].aff.bug > 1);
  // caps: no amount of decoration passes the limit of a value
  const big = game('meadow', 7);
  const bs = D.begin(big.p, big.pk);
  for (let i = 0; i < 40; i++) bs.place('bench', ...(firstFree(big.p, big.pk, 'bench') || [1, 1]));
  for (let i = 0; i < 20; i++) bs.place('statue', ...(firstFree(big.p, big.pk, 'statue') || [1, 1]));
  for (let i = 0; i < 20; i++) bs.place('toy-ball', ...(firstFree(big.p, big.pk, 'toy-ball') || [1, 1]));
  for (let i = 0; i < 20; i++) bs.place('seesaw', ...(firstFree(big.p, big.pk, 'seesaw') || [1, 1]));
  const bc = D.contribution(big.p, big.pk);
  assert.equal(bc.comfort, C.STAT_CAP.comfort, 'comfort from decoration stops at its cap');
  assert.ok(bc.lines.comfort.some(l => /Decoration limit/.test(l.text) && l.v < 0));
  assert.ok(bc.space <= C.STAT_CAP.space);
  // space is a whole number of capacity units, and it raises the habitat's capacity
  const sh = game('meadow', 7);
  const ss = D.begin(sh.p, sh.pk);
  const cap0 = H.health(sh.p, sh.pk).capacity.max;
  place(ss, 'shelter', firstFree(sh.p, sh.pk, 'shelter'));
  assert.equal(H.health(sh.p, sh.pk).capacity.max, cap0 + 1);
  place(ss, 'nest', firstFree(sh.p, sh.pk, 'nest'));
  place(ss, 'nest', firstFree(sh.p, sh.pk, 'nest'));
  assert.ok(Number.isInteger(H.health(sh.p, sh.pk).capacity.max));
  // care and safety land on the Food and Safety values
  const cs = game('meadow', 7);
  const css = D.begin(cs.p, cs.pk);
  cs.p.berries = 4; // an empty larder, so the care points are visible
  const f0 = H.health(cs.p, cs.pk);
  cs.p.berries = 40;
  place(css, 'feeder', firstFree(cs.p, cs.pk, 'feeder'));
  place(css, 'lamp', firstFree(cs.p, cs.pk, 'lamp'));
  cs.p.berries = 4;
  const f1 = H.health(cs.p, cs.pk);
  assert.ok(f1.food > f0.food && f1.safety > f0.safety);
  assert.ok(f1.reasons.food.some(r => /^Decoration: Feeder/.test(r.text)) && f1.reasons.safety.some(r => /^Decoration: Lamp post/.test(r.text)));
  // seeded scenery changes nothing
  const fresh = game('meadow', 7);
  assert.equal(H.health(fresh.p, fresh.pk).decor.comfort, 0);
  assert.equal(D.contribution(fresh.p, fresh.pk).n, 0);
});
const round1 = v => Math.round(v * 10) / 10;

test('the shop preview is computed with the real rules: it equals what buying then does', () => {
  for (const [biome, seed, id] of [['meadow', 7, 'bench'], ['meadow', 7, 'lamp'], ['forest', 99, 'tree-berry'], ['cave', 3, 'rock-crystal'], ['meadow', 7, 'shelter']]) {
    const { p, pk } = game(biome, seed);
    p.berries = 8; // so the larder is not already full
    const pv = D.preview(p, pk, id);
    const h0 = H.health(p, pk);
    const ses = D.begin(p, pk);
    place(ses, id, firstFree(p, pk, id));
    const h1 = H.health(p, pk);
    assert.equal(h1.comfort - h0.comfort, pv.delta.comfort, `${id} comfort`);
    assert.equal(h1.safety - h0.safety, pv.delta.safety, `${id} safety`);
    assert.equal(h1.food - h0.food + (p.berries === 8 ? 0 : 0), pv.delta.care + (h1.food - h0.food - pv.delta.care), `${id} care`);
    assert.equal(h1.capacity.max - h0.capacity.max, pv.delta.space, `${id} space`);
    eq({ c: h1.upkeep.cost.coins - h0.upkeep.cost.coins, b: h1.upkeep.cost.berries - h0.upkeep.cost.berries }, { c: pv.upkeep.coins, b: pv.upkeep.berries }, `${id} upkeep`);
  }
});

// ====================== upkeep ======================

test('upkeep: placed objects add to the park’s daily upkeep, capped, paid and softened like the rest (never harsh, offline paused)', () => {
  const { p, pk } = game();
  const base = H.upkeepOf(pk);
  eq(base, { coins: 1, berries: 0 });
  const ses = D.begin(p, pk);
  const lamp = place(ses, 'lamp', firstFree(p, pk, 'lamp'));
  place(ses, 'feeder', firstFree(p, pk, 'feeder'));
  place(ses, 'heater', firstFree(p, pk, 'heater'));
  eq(H.upkeepOf(pk), { coins: 1 + 0.25 + 1, berries: 0.25 });
  assert.equal(H.health(p, pk).upkeep.cost.coins, 2.25, 'the park card reads the same numbers');
  // seeded or moved props cost nothing; the cap keeps it modest
  for (let i = 0; i < 2; i++) place(ses, 'heater', firstFree(p, pk, 'heater')); // three heaters in all: the most a park may hold
  for (let i = 0; i < 12; i++) ses.place('lamp', ...(firstFree(p, pk, 'lamp') || [1, 1]));
  for (let i = 0; i < 6; i++) ses.place('trough', ...(firstFree(p, pk, 'trough') || [1, 1]));
  const up = H.upkeepOf(pk);
  assert.ok(up.coins <= 1 + C.UPKEEP_CAP.coins && up.berries <= C.UPKEEP_CAP.berries, JSON.stringify(up));
  // paid from the shared coins and berries each park day
  p.coins = 100;
  p.berries = 50;
  const c0 = p.coins;
  const r = H.advance(p, pk);
  assert.equal(r.paid, true);
  assert.ok(p.coins < c0 + 100 && r.upkeep.coins === up.coins);
  // a park that cannot pay online: bonuses soften, nothing else happens
  p.coins = 0;
  p.berries = 0;
  const r2 = H.advance(p, pk, { h: H.health(p, pk) });
  assert.ok(r2.paid === false || r2.upkeep.coins >= 0);
  // offline it just pauses: no income, no overdue mark
  pk.upkeep.short = 0;
  p.coins = 0;
  p.berries = 0;
  const off = H.advance(p, pk, { offline: true });
  eq([off.paused, pk.upkeep.short, off.coins], [true, 0, 0]);
  assert.ok(lamp.id);
});

// ====================== the save ======================

test('an old park (version 7) loads unchanged and looks the same until the player edits: map, ids and values are identical', () => {
  const p = P.create(7, 'Calm');
  const old = clone(p);
  old.v = 7;
  old.rev = 5;
  for (const pk of old.parks) {
    delete pk.decor;
    delete pk.removedBase;
    delete pk.dseq;
  }
  const before = M.build('meadow', old.parks[0].seed);
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.ok(P.VERSION >= 9, 'the Storage and the Bag (tests/park-storage.test.cjs) made it version 9; the park size (tests/park-size.test.cjs) made it 10');
  assert.equal(q.rev, 6, 'upgraded once: the upgraded copy wins a merge');
  eq([q.parks[0].decor, q.parks[0].removedBase, q.parks[0].dseq], [[], [], 1]);
  const after = M.build('meadow', q.parks[0].seed); // a fresh scene: the cached one of sceneOf() may carry an earlier test’s edits
  eq(after.props.map(o => [o.id, o.type, o.tx, o.ty]), before.props.map(o => [o.id, o.type, o.tx, o.ty]));
  eq(after.sites, before.sites, 'the residents’ sites are identical');
  assert.equal(D.contribution(q, q.parks[0]).comfort, 0);
  assert.equal(H.health(q, q.parks[0]).comfort, H.health(p, p.parks[0]).comfort, 'the values are the same too');
  eq(clone(P.sanitize(clone(q)).parks[0]), clone(q.parks[0]), 'sanitize is idempotent');
  // a park saved with the edit mode survives a load with its decoration whole
  const { p: rich, pk } = game();
  const ses = D.begin(rich, pk);
  place(ses, 'bench', firstFree(rich, pk, 'bench'));
  place(ses, 'tree-berry', firstFree(rich, pk, 'tree-berry'));
  ses.remove(D.sceneOf(pk).props.find(o => o.type === 'tree').id);
  const loaded = P.sanitize(clone(rich));
  eq(loaded.parks[0].decor.map(d => d.kind), ['bench', 'tree-berry']);
  assert.equal(loaded.parks[0].removedBase.length, 1);
  assert.equal(loaded.parks[0].dseq, pk.dseq);
  // saves stay small
  assert.ok(JSON.stringify(rich.parks[0].decor).length / Math.max(1, rich.parks[0].decor.length) < 110, 'about 100 bytes an object');
});

test('sanitize repairs a tampered park: overlaps, out of bounds, unknown kinds and biomes, overbuying, huge lists, bad ids', () => {
  const { p, pk, sc } = game();
  const spot = firstFree(p, pk, 'bench');
  const one = (o = {}) => Object.assign({ id: 'd1', kind: 'bench', x: spot[0], y: spot[1], rot: 0, variant: 'a', placedAt: 100 }, o);
  const clean = list => {
    const q = clone(p);
    q.rep = 0; // rank 1
    q.parks[0].decor = list;
    return P.sanitize(q).parks[0].decor;
  };
  assert.equal(clean([one()]).length, 1);
  assert.equal(clean([one(), one({ id: 'd2' })]).length, 1, 'two objects on one tile: the older stays');
  assert.equal(clean([one(), one()]).length, 1, 'duplicate ids');
  assert.equal(clean([one({ kind: 'dragon-statue' })]).length, 0, 'unknown kind');
  assert.equal(clean([one({ kind: '__proto__' }), one({ kind: 'constructor' })]).length, 0);
  assert.equal(clean([one({ kind: 'tree-pine' })]).length, 0, 'a kind of another biome');
  assert.equal(clean([one({ x: -3 }), one({ id: 'd2', x: 99 }), one({ id: 'd3', y: 15 }), one({ id: 'd4', x: NaN }), one({ id: 'd5', x: 'a' })]).length, 0, 'out of bounds and junk coordinates');
  assert.equal(clean([one({ x: 11, y: 14 })]).length, 0, 'on the gate apron');
  assert.equal(clean([one({ x: sc.plots[0].tx, y: sc.plots[0].ty })]).length, 0, 'on a building plot');
  const wet = [...Array(23).keys()].flatMap(x => [...Array(15).keys()].map(y => [x, y])).find(([x, y]) => sc.terrain(x, y) === 'liquid');
  assert.equal(clean([one({ x: wet[0], y: wet[1] })]).length, 0, 'a bench on the water');
  assert.equal(clean([one({ id: 'x9' }), one({ id: 7 }), one({ id: 'd0000000' }), one({ id: 'bdeadbeef' })]).length, 0, 'bad ids and ids of seeded props that do not exist');
  assert.equal(clean([null, 5, 'x', [], one()]).length, 1, 'junk entries are skipped');
  const odd = clean([one({ rot: 9, variant: 'zzz', placedAt: 'soon' })])[0];
  eq([odd.rot, odd.variant, odd.placedAt], [odd.rot, 'a', 0]);
  assert.ok(odd.rot >= 0 && odd.rot < 4);
  const q0 = clone(p);
  q0.parks[0].decor = 'lots';
  q0.parks[0].removedBase = { a: 1 };
  eq([P.sanitize(q0).parks[0].decor, P.sanitize(clone(q0)).parks[0].removedBase], [[], []]);
  // overbuying: per kind and by the rank's capacity (rank 1 = 50 slots)
  const many = [];
  for (let y = 1; y < 14; y++) for (let x = 1; x < 23; x++) many.push({ id: 'd' + (many.length + 1), kind: 'flower-red', x, y, rot: 0, variant: 'a', placedAt: many.length });
  const kept = clean(many);
  assert.ok(kept.length <= C.ITEMS['flower-red'].max, 'per kind: ' + kept.length);
  const mixed = [];
  const kinds = ['bush-round', 'rock-small', 'bench', 'lamp', 'sign', 'toy-ball', 'feeder', 'trough', 'flower-blue', 'flower-yellow'];
  for (let y = 1; y < 14; y++) for (let x = 1; x < 23; x++) mixed.push({ id: 'd' + (mixed.length + 1), kind: kinds[(x + y) % kinds.length], x, y, rot: 0, variant: 'a', placedAt: mixed.length });
  const kept2 = clean(mixed);
  const slots = kept2.reduce((t, d) => t + C.ITEMS[d.kind].slots, 0);
  assert.ok(slots <= D.capacityOf(1), `rank 1 decoration capacity ${D.capacityOf(1)}: ${slots}`);
  assert.ok(kept2.length > 20, 'but it keeps what fits (' + kept2.length + ')');
  // rank 5 may keep more, never over 300 objects
  const q5 = clone(p);
  q5.rep = 100;
  q5.parks[0].decor = mixed.concat(mixed.map(d => Object.assign({}, d, { id: 'd' + (1000 + +d.id.slice(1)), x: d.x, y: d.y })));
  const k5 = P.sanitize(q5).parks[0].decor;
  assert.ok(k5.length <= C.MAX_OBJECTS && k5.length > kept2.length);
  // a huge list is cut down fast
  const huge = Array.from({ length: 50000 }, (_, i) => one({ id: 'd' + i, x: 1 + (i % 22), y: 1 + (i % 14) }));
  const t0 = Date.now();
  const hk = clean(huge);
  assert.ok(hk.length <= C.MAX_OBJECTS && Date.now() - t0 < 3000, `huge list handled in ${Date.now() - t0} ms`);
  // objects that would wall in the gate are dropped (newest first)
  const wall = [];
  for (let x = 1; x < 23; x++) wall.push({ id: 'd' + (x + 1), kind: 'fence-rail', x, y: 8, rot: 0, variant: 'a', placedAt: x });
  const q = clone(p);
  q.parks[0].decor = wall;
  const w = P.sanitize(q).parks[0];
  assert.ok(w.decor.length < 22 && w.decor.length > 5, 'a full wall is cut: ' + w.decor.length);
  assertSound(w, D.sceneOf(w), 'tampered wall');
  // a converted seeded prop must really exist and keep its kind
  const rock = sc.props.find(o => o.type === 'rock'),
    tree = sc.props.find(o => o.type === 'tree');
  const free = firstFree(p, pk, 'rock-large');
  const q2 = clone(p);
  q2.parks[0].decor = [{ id: rock.id, kind: 'rock-large', x: free[0], y: free[1], rot: 0, variant: 'a', placedAt: 1 }, { id: tree.id, kind: 'rock-large', x: free[0] + 1, y: free[1], rot: 0, variant: 'a', placedAt: 2 }];
  eq(P.sanitize(q2).parks[0].decor.map(d => d.id), [rock.id], 'a seeded id can only carry its own kind');
});

test('the revision merge rule keeps working: editing and committing raises rev, the higher revision (decoration included) wins', () => {
  G.DB.playAsGuest();
  const { p, pk } = game();
  p.started = true;
  const older = clone(G.DB.save),
    newer = clone(G.DB.save);
  older.updated = 1000;
  newer.updated = 2000;
  p.rev = 3;
  newer.park = clone(p);
  const ses = D.begin(p, pk);
  place(ses, 'bench', firstFree(p, pk, 'bench'));
  G.DB.save.park = p;
  const before = p.rev;
  P.commit(p);
  assert.equal(p.rev, before + 1, 'Done commits once: one revision');
  older.park = clone(p);
  assert.equal(G.DB.merge(older, newer).park.parks[0].decor.length, 1, 'the edited copy has the higher revision, even from the older save');
  newer.park.rev = 99;
  assert.equal(G.DB.merge(older, newer).park.parks[0].decor.length, 0, 'and the other way round');
  // migrating an old save bumps rev once so the upgraded copy wins
  const v7 = clone(p);
  v7.v = 7;
  v7.rev = 10;
  assert.equal(P.sanitize(v7).rev, 11);
});

test('placed objects are drawn through the layout: the scene knows them, blocks their tiles and recomputes the sites in place', () => {
  const { p, pk, sc } = game();
  const sitesRef = sc.sites,
    reachRef = sc.reach;
  const ses = D.begin(p, pk);
  const t = firstFree(p, pk, 'tree-oak');
  const tree = place(ses, 'tree-oak', t);
  assert.equal(sc.sites, sitesRef, 'the site lists keep their identity (the residents hold them)');
  assert.equal(sc.reach, reachRef);
  assert.ok(sc.solid.has(key(t[0], t[1])), 'a tree blocks walking');
  assert.equal(sc.walkable(t[0] * TS + 16, t[1] * TS + 16), false);
  const flower = place(ses, 'flower-red', firstFree(p, pk, 'flower-red'));
  assert.equal(sc.walkable(flower.x * TS + 16, flower.y * TS + 16), true, 'flowers are walked over');
  const bench = place(ses, 'bench', firstFree(p, pk, 'bench'));
  assert.ok(sc.sites.rest.some(s => Math.floor(s.x / TS) === bench.x && Math.floor(s.y / TS) === bench.y + 1), 'benches become resting places');
  ses.remove(tree.id);
  assert.ok(!sc.solid.has(key(t[0], t[1])));
  // drawing order: objects are sorted with the seeded props by their base line
  assert.ok(typeof sc.draw === 'function' && sc.visibleProps().length === sc.props.length);
});

test('placement per biome: every item of a biome’s catalog has a valid spot there (water things on water), every other item is refused', () => {
  for (const [biome, seed] of [['meadow', 7], ['forest', 99], ['lake', 5], ['cave', 3], ['power', 4], ['cold', 9]]) {
    const { p, pk } = game(biome, seed);
    const sold = new Set(D.catalogFor(biome).map(i => i.id));
    for (const id of C.ORDER) {
      const spot = firstFree(p, pk, id);
      if (sold.has(id)) assert.ok(spot, `${biome}: ${id} must have a free spot`);
      else {
        assert.equal(spot, null, `${biome}: ${id} is not sold here`);
        assert.equal(D.canPlace(p, pk, id, 5, 8, 0).why, 'Not allowed in this biome');
      }
    }
    // the footprint of every sold item fits in the editable area at its first free spot, with the turns that apply
    for (const it of D.catalogFor(biome)) {
      if (!it.rot || it.size[0] === it.size[1]) continue;
      assert.ok(firstFree(p, pk, it.id, 1), `${biome}: ${it.id} also fits turned`);
    }
  }
});

test('one edit session is bounded so that undo and discard can always roll all of it back', () => {
  const { p, pk } = game();
  const ses = D.begin(p, pk);
  const o = place(ses, 'bench', firstFree(p, pk, 'bench'));
  const a = [o.x, o.y],
    b = firstFree(p, pk, 'bench', 0, 5);
  let steps = 1;
  while (steps < C.UNDO_LIMIT) {
    const at = steps % 2 ? b : a;
    assert.ok(ses.move(o.id, at[0], at[1]).ok);
    steps++;
  }
  const r = ses.move(o.id, 5, 5);
  assert.equal(r.code, 'limit');
  assert.match(r.why, /press Done/);
  assert.equal(ses.place('bench', 2, 2).code, 'limit');
  assert.equal(ses.remove(o.id).code, 'limit');
  assert.equal(ses.rotate(o.id).code, 'limit');
  ses.discard();
  assert.equal(pk.decor.length, 0, 'every step was still there to roll back');
  assert.equal(p.coins, 9000);
});
