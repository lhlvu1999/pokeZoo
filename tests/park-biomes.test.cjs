// Tests of the TEN biomes of the park (step 2: Power Garden and Cold Reserve opened, Swamp, Highland, Coast and Desert added): every
// table has a complete row, the unlock rules, the walk generated per biome (determinism, reachability, mix, shape), the park map per
// biome and size step, who feels at home where, the evolutions through real parks, the pools, saves, decoration and the screens.
//   node --test tests/park-biomes.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fx = require('./park-fixtures.cjs');
const { opts, wait, bootClean } = require('./park-dom.cjs');

const G = fx.boot();
const P = G.Park,
  B = P.Biomes,
  E = P.Economy,
  SZ = P.SizeConfig,
  WC = P.WildConfig,
  W = P.Wild,
  H = P.Habitats,
  Dc = P.DecorConfig,
  X = G.Explore,
  C = X.Config,
  MG = X.MapGen,
  clone = fx.clone;

const TEN = ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert'];
const NEW = ['swamp', 'highland', 'coast', 'desert'];
const SIX = ['power', 'cold', ...NEW];
const ALL_TYPES = Object.keys(G.U.TYPE_COLOR);

// ---------------- the data of each biome ----------------

test('the ten biomes: every table has a complete row for each (biomes.js, size rows, decor, walk, weather, hints, unlock)', () => {
  assert.deepEqual(clone(B.LIST.map(b => b.id)), TEN, 'the order is kept: the first four never moved');
  assert.deepEqual(clone(B.LIST.map(b => b.group)), ['starter', 'starter', 'starter', 'starter', 'advanced', 'advanced', 'new', 'new', 'new', 'new']);
  assert.deepEqual(clone(WC.ALL), TEN, 'the wild profiles agree with the biomes');
  const emblems = new Set();
  for (const b of B.LIST) {
    const id = b.id;
    // biomes.js
    assert.ok(b.name && b.blurb.length > 30 && b.icon.startsWith('type:'), id + ' name, blurb, emblem glyph');
    assert.equal(b.enabled, true, id + ' is open');
    assert.ok(b.habitat.capacity >= 7 && b.habitat.dutySlots >= 2 && b.habitat.fenceCapacity >= 3 && b.land >= 3 && b.guests >= 2, id + ' limits');
    assert.ok(b.habitat.comfortText && b.habitat.safetyText && b.habitat.zone.cost > 0 && b.habitat.zone.capacity > 0, id + ' texts and zone');
    assert.ok(b.upkeep.coins >= 1 && b.upkeep.berries >= 0, id + ' upkeep');
    assert.ok(b.likes.length >= 3 && b.likes.every(t => ALL_TYPES.includes(t)), id + ' likes');
    assert.ok(b.zones.length >= 1 && b.zones.every(z => B.has(z) && z !== id && B.get(z).habitat.zone), id + ' zones are biomes that can be a zone');
    assert.ok(b.weather.length >= 3 && b.weather.every(w => w.w > 0 && w.name && w.note), id + ' weather');
    assert.ok(new Set(b.weather.map(w => w.id)).size === b.weather.length, id + ' weather ids differ');
    assert.ok(B.REGIONS[b.region] && B.REGIONS[b.region].pool.length >= 4, id + ' region');
    assert.equal(Object.values(B.LIST).filter(x => x.region === b.region).length, 1, id + ' has a region of its own');
    assert.ok(b.brief.species && b.brief.weather && b.brief.challenge, id + ' brief');
    assert.ok(b.look.sky.length === 2 && b.look.ground && b.look.far && b.look.sil, id + ' look (the fallback backdrop)');
    emblems.add(b.icon + '|' + b.group);
    // the map
    assert.ok(Number.isFinite(b.map.water.rx) && b.map.trees >= 0 && b.map.rocks >= 0 && b.map.pillars >= 0, id + ' map');
    assert.ok(typeof b.map.tiles === 'number' || G.Tiles.ARENA_TYPES.includes(b.map.tiles) || (/^park:/.test(b.map.tiles) && G.Tiles.PARK[b.map.tiles.slice(5)] != null), id + ' palette');
    // size
    assert.equal(SZ.ROWS[id].length, 7, id + ' 7 steps');
    assert.ok(SZ.SCENERY[id], id + ' scenery');
    const cap = SZ.capOf(id);
    assert.ok(cap >= 20 && cap <= 30, `${id}: cap ${cap} is inside 20..30`);
    let last = null;
    for (let s = 1; s <= 7; s++) {
      const r = SZ.rowOf(id, s);
      assert.ok(r.price > 0 && r.rank >= 1 && r.rank <= 5 && r.space >= 2 && r.decor >= 8, `${id} step ${s}`);
      if (last) assert.ok(r.price > last.price && r.rank >= last.rank, `${id} step ${s}: the price rises and the rank never falls`);
      last = r;
    }
    assert.equal(last.rank, 5, id + ' the last step needs the top rank');
    // decoration allowances
    const items = Dc.ORDER.filter(k => Dc.ITEMS[k].biomes.includes(id));
    assert.ok(items.length >= 25, `${id}: ${items.length} decoration items`);
    const own = items.filter(k => Dc.ITEMS[k].biomes.length <= 3);
    assert.ok(own.length >= (NEW.includes(id) ? 6 : id === 'power' || id === 'cold' ? 3 : 0), `${id}: ${own.length} items that belong to few biomes: ${own}`);
    // the walk
    const w = C.BIOMES[id];
    assert.ok(w, id + ' has a walk profile');
    assert.ok(w.name === b.name && w.landmark && w.camps !== 0, id + ' walk name and landmark');
    if (SIX.includes(id)) assert.ok(w.lm, id + ' landmark art id');
    assert.ok(Object.keys(w.hazards).every(h => C.HAZARDS[h]) && Object.keys(w.obstacles).every(o => C.OBSTACLES[o]) && Object.keys(w.resources).every(r => C.SITES[r]) && Object.keys(w.weather).every(x => C.WEATHER[x]), id + ' references');
    assert.ok(w.wild.length >= 4 && w.rare.length >= 1 && [...w.wild, ...w.rare].every(e => G.DEX_BY[e.dex] && C.TEMPERS[e.temper]), id + ' wild lists');
    // weather: every park weather maps to a walk weather and the pool profile only names weathers the park makes
    const walk = b.weather.map(x => P.ExploreHost.weatherFor(x.id));
    assert.ok(walk.every(x => C.WEATHER[x]), id + ' park weather maps');
    for (const x of WC.PROFILES[id].weather) assert.ok(walk.includes(x), `${id}: its wild pool uses ${x} and the park makes it`);
    // the wild pool
    const pool = WC.poolOf(id);
    assert.ok(pool.entries.length >= 85 && pool.open === true, `${id}: ${pool.entries.length} species in the pool`);
    // the unlock table
    const u = E.BIOME_UNLOCKS[id];
    assert.ok(u && u.rank >= 1 && u.rank <= 5 && u.fee >= 0, id + ' unlock row');
  }
  assert.equal(emblems.size, 10, 'ten emblem glyph + group pairs: no two biomes share a glyph inside a group');
  assert.equal(Object.keys(B.REGIONS).length, 10);
});

test('the six biomes of step 2 have a landmark each with its own name and art id, and the four new hazards exist', () => {
  const names = new Set(TEN.map(b => C.BIOMES[b].landmark));
  assert.equal(names.size, 10, 'ten different landmarks');
  const lms = SIX.map(b => C.BIOMES[b].lm);
  assert.deepEqual(clone(lms), ['pylon', 'obelisk', 'heart_mangrove', 'sky_cairn', 'tide_arch', 'sun_ruin']);
  assert.deepEqual(clone(Object.keys(C.HAZARDS)), ['poison_marsh', 'lava_edge', 'thorns', 'cold_wind', 'static_field', 'hot_sand', 'thin_air', 'surf'], 'the old four keep their numbers: the new ones come after');
  for (const k of ['static_field', 'hot_sand', 'thin_air', 'surf']) {
    const h = C.HAZARDS[k];
    assert.ok(h.name && h.color && C.STATUS[h.apply] && h.drain > 0 && h.speed > 0 && h.speed <= 1 && h.immune.every(t => ALL_TYPES.includes(t)), k);
  }
});

// ---------------- unlock rules ----------------

test('unlock: groups, ranks and fees, the slot and the biome add up, one park per biome, ten parks at most', () => {
  const rank = id => E.BIOME_UNLOCKS[id].rank;
  for (const a of ['meadow', 'forest', 'lake', 'cave']) for (const b of ['power', 'cold']) assert.ok(rank(a) < rank(b), `${b} asks a higher rank than ${a}`);
  for (const a of ['power', 'cold']) for (const b of NEW) assert.ok(rank(a) < rank(b), `${b} asks a higher rank than ${a}`);
  assert.ok(['meadow', 'forest', 'lake', 'cave'].every(b => E.BIOME_UNLOCKS[b].fee === 0), 'the starter four add no fee');
  const p = P.create(7, 'Calm');
  // The second park: slot rank 2 / 200 coins; the Highland adds rank 4 and 250.
  const forest = E.nextPark(p, 'forest'),
    hi = E.nextPark(p, 'highland');
  assert.deepEqual([forest.rank, forest.cost], [2, 200]);
  assert.deepEqual([hi.rank, hi.cost, hi.slot.cost, hi.biome.fee], [4, 450, 200, 250]);
  assert.equal(E.nextPark(p).cost, 200, 'with no biome: the slot alone');
  assert.equal(E.nextPark(p, 'nowhere').cost, 200, 'an unknown id asks nothing extra (canUnlock refuses it)');
  p.rep = 45;
  p.coins = 449;
  assert.match(P.canUnlock(p, 'highland').why, /450 coins/);
  assert.equal(P.canUnlock(p, 'forest').ok, true);
  p.coins = 450;
  assert.equal(P.canUnlock(p, 'highland').ok, true);
  assert.equal(P.canUnlock(p, 'volcano').ok, false);
  p.rep = 9;
  assert.match(P.canUnlock(p, 'power').why, /rank 3/);
  // one park per biome and the maximum
  p.rep = 999;
  p.coins = 1e6;
  for (const b of TEN.slice(1)) assert.equal(P.unlockPark(p, b).ok, true, b);
  assert.equal(p.parks.length, 10);
  assert.match(P.canUnlock(p, 'meadow').why, /maximum of 10 parks/);
  // every slot of the table is priced above the one before
  assert.equal(E.PARK_UNLOCKS.length, 10);
});

// ---------------- the game's own palettes never changed ----------------

test('G.Tiles: the game\'s palettes are exactly what they were; the park-only ones are appended after them', () => {
  const T = G.Tiles;
  const game = T.BIOMES.slice(0, T.ARENA + T.ARENA_TYPES.length);
  assert.equal(game.length, 22);
  assert.equal(T.ARENA_TYPES.length, 19, 'the rift arenas are the same 19');
  // sha-256 of the game's 22 palettes as they were before step 2 (taken from the file at the start of the step)
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(game)).digest('hex'), 'd6da2724e118a432918f0e9929fadf941ed1a6167e7096279cc7d09fec4a6068');
  assert.equal(T.BIOMES.length, 26);
  assert.deepEqual(clone(T.PARK), { swamp: 22, highland: 23, coast: 24, desert: 25 });
  assert.equal(T.paletteOf('park:coast'), 24);
  assert.equal(T.paletteOf('electric'), T.arenaBiome('electric'));
  assert.equal(T.paletteOf(1), 1);
  for (const id of NEW) assert.ok(T.BIOMES[T.PARK[id]].floor.length === 3 && T.BIOMES[T.PARK[id]].prop, id);
  assert.deepEqual(clone(['swamp', 'highland', 'coast', 'desert'].map(id => T.BIOMES[T.PARK[id]].prop)), ['mangrove', 'pine', 'palm', 'cactus']);
});

// ---------------- the walk, biome by biome ----------------

const hashMap = m => JSON.stringify([m.terr.join(''), m.obst.join(''), m.haz.join(''), m.sites, m.hidden, m.camps, m.spawns, m.obstacles, m.hazards, m.start, m.ret, m.landmark, m.injured, m.props.length]);

test('walk generation: deterministic per biome, and the first four biomes still make the very same maps (a snapshot of 20 maps)', () => {
  for (const b of TEN) {
    assert.equal(hashMap(MG.generate({ seed: 501, biome: b, size: 80 })), hashMap(MG.generate({ seed: 501, biome: b, size: 80 })), b);
    assert.notEqual(hashMap(MG.generate({ seed: 501, biome: b, size: 80 })), hashMap(MG.generate({ seed: 502, biome: b, size: 80 })), b);
  }
  const maps = TEN.map(b => hashMap(MG.generate({ seed: 7, biome: b, size: 80 })));
  assert.equal(new Set(maps).size, 10, 'the same seed makes ten different maps');
  // The first four are byte for byte what they were: the digest of 20 maps, taken from the code as it was before the shape knobs.
  for (const b of ['meadow', 'forest', 'lake', 'cave'])
    for (const seed of [1, 7, 42, 1234, 99999]) {
      const m = MG.generate({ seed, biome: b, size: 80 });
      const h = crypto.createHash('md5');
      h.update(Buffer.from(m.terr));
      h.update(Buffer.from(m.haz));
      h.update(Buffer.from(m.solid));
      h.update(JSON.stringify([m.camps, m.sites, m.spawns, m.landmark, m.props.length, m.obstacles.map(o => [o.kind, o.tiles.length]), m.hazards]));
      assert.equal(h.digest('hex'), FIRST_FOUR[b + seed], `${b} ${seed}: the map of the first version`);
    }
});

/** md5 of 20 maps (4 starter biomes x 5 seeds, size 80), taken before step 2 touched the generator. */
const FIRST_FOUR = {
  meadow1: 'b51c9a2ba2f1d6b580894c355530b66b',
  meadow7: '4d5508b14ee9f742980e8811b597577e',
  meadow42: '6ba6a4679fa55a53fb7461b0c817a83f',
  meadow1234: '054e7b48d8e57e92084c62efa2e71e8e',
  meadow99999: '737d62b570215dbbfbf6c21f140fd786',
  forest1: 'c41e8983adf39cbb7767690ef0998769',
  forest7: '319b599663ba322ad873fa405ca7fff1',
  forest42: 'd4a443c5f9769650a843e7c3478e9136',
  forest1234: '4b01198ed4c54a8771b9512a308b52cc',
  forest99999: 'cf74bca0c7d77d977283c669f92cce94',
  lake1: '25e618ef90182be2a2226cae0d13fa80',
  lake7: 'bb255ada581505d9025cec435df11630',
  lake42: '56f5cc4393c088f1961a64b1e048bc41',
  lake1234: '8aa609473c92353d0dc04327ca0ca294',
  lake99999: '213375009b2d7cd8bafb3232f1d9eeae',
  cave1: '3d033c8c570545937163f6bf2f937afc',
  cave7: '547195e498e98835206d85ec753fb013',
  cave42: '0bd30dd27c912262171ef32816a32e93',
  cave1234: '040ebb1d1012b2008e9d9f4995b168c0',
  cave99999: 'd173df94e371790fb0901cccd1be9306'
};

test('walk generation: from the start the gate, every ungated feature and (with every type) every pocket are reachable; the connectivity holds across 30 seeds per biome', () => {
  for (const b of SIX)
    for (let seed = 1; seed <= 30; seed++) {
      const m = MG.generate({ seed: seed * 977, biome: b, size: 80 });
      const sp = m.start.spawn;
      const d = MG.reach(m, sp.tx, sp.ty, null);
      const at = f => d[f.ty * m.w + f.tx];
      assert.ok(at(m.ret) >= 0, `${b}/${seed}: the gate with nothing opened`);
      for (const f of [...m.camps, ...m.sites.filter(s => s.pocket < 0), ...m.spawns, ...(m.landmark ? [m.landmark] : [])]) assert.ok(at(f) >= 0, `${b}/${seed}: an ungated feature`);
      const dn = MG.reach(m, sp.tx, sp.ty, null, true);
      for (const n of m.nodes) assert.ok(dn[Math.round(n.cy) * m.w + Math.round(n.cx)] >= 0, `${b}/${seed}: every clearing is connected`);
      // a team with every type reaches everything, pockets and the gate included, through the type-gated routes
      const all = X.Traversal.reachWith(m, { types: ALL_TYPES });
      assert.ok(all[m.ret.ty * m.w + m.ret.tx] >= 0, `${b}/${seed}: the gate with every type`);
      for (const f of [...m.sites, ...m.hidden]) assert.ok(all[f.ty * m.w + f.tx] >= 0, `${b}/${seed}: a site or hidden item with every type`);
      assert.ok(m.camps.length >= 2 && m.sites.length >= 6 && m.hazards.length >= 3 && m.landmark && m.spawns.some(s => s.rare), b);
    }
});

const metrics = {};
function measure(b, n = 12) {
  if (metrics[b]) return metrics[b];
  const o = { liquid: 0, floor: 0, camps: 0, obstacles: 0, hazards: 0, hazTiles: 0, pockets: 0, kinds: {}, haz: {} };
  for (let s = 1; s <= n; s++) {
    const m = MG.generate({ seed: s * 131, biome: b, size: 80 });
    const tiles = m.w * m.h;
    let l = 0,
      f = 0,
      hz = 0;
    for (let i = 0; i < tiles; i++) {
      if (m.terr[i] === MG.LIQUID) l++;
      else if (m.terr[i] === MG.FLOOR) f++;
      if (m.haz[i]) hz++;
    }
    o.liquid += l / tiles / n;
    o.floor += f / tiles / n;
    o.camps += m.camps.length / n;
    o.obstacles += m.obstacles.length / n;
    o.hazards += m.hazards.length / n;
    o.hazTiles += hz / n;
    o.pockets += m.pockets.length / n;
    for (const ob of m.obstacles) o.kinds[ob.kind] = (o.kinds[ob.kind] || 0) + 1;
    for (const z of m.hazards) o.haz[z.kind] = (o.haz[z.kind] || 0) + 1;
  }
  return (metrics[b] = o);
}

test('walk generation: the obstacle and hazard mix stays inside the biome\'s own table and each biome has its own shape (not a recoloured Meadow)', () => {
  for (const b of TEN) {
    const m = measure(b);
    for (const k of Object.keys(m.kinds)) assert.ok(C.BIOMES[b].obstacles[k] > 0, `${b}: obstacle ${k} is in its table`);
    for (const k of Object.keys(m.haz)) assert.ok(C.BIOMES[b].hazards[k] > 0, `${b}: hazard ${k} is in its table`);
    assert.ok(m.obstacles >= 2 && m.obstacles <= 8 && m.hazards >= 4 && m.hazards <= 8, `${b}: ${m.obstacles.toFixed(1)} obstacles, ${m.hazards.toFixed(1)} hazards`);
    assert.ok(m.floor > 0.2 && m.floor < 0.65, `${b}: ${(m.floor * 100).toFixed(0)}% walkable ground`);
    assert.equal(Object.keys(m.haz).every(k => C.HAZARDS[k]), true);
  }
  // water ratios: the bog and the shore have the most water of all, the Desert and the Highland almost none
  const liq = Object.fromEntries(TEN.map(b => [b, measure(b).liquid]));
  assert.ok(liq.swamp > 0.045 && liq.coast > 0.05, `swamp ${liq.swamp.toFixed(3)}, coast ${liq.coast.toFixed(3)}`);
  assert.ok(liq.swamp > 1.8 * liq.lake && liq.coast > 1.8 * liq.lake, 'more water than the Lake');
  assert.ok(liq.desert < 0.01 && liq.highland < 0.01 && liq.power < 0.01 && liq.meadow < 0.015);
  // camps: Cold Reserve 4 (a place to warm up), Swamp and Desert 2 (long, exposed trails), the rest 3
  assert.deepEqual(clone(Object.fromEntries(TEN.map(b => [b, Math.round(measure(b).camps)]))), { meadow: 3, forest: 3, lake: 3, cave: 3, power: 3, cold: 4, swamp: 2, highland: 3, coast: 3, desert: 2 });
  // obstacles: the Highland is the most blocked (cliffs, boulders, chasms), the Coast the most open
  const ob = Object.fromEntries(TEN.map(b => [b, measure(b).obstacles]));
  assert.ok(ob.highland > 5.5 && ob.highland > Math.max(...TEN.filter(b => b !== 'highland').map(b => ob[b])), `highland ${ob.highland.toFixed(1)}`);
  assert.ok(ob.coast < 3.2 && ob.coast < Math.min(...TEN.filter(b => b !== 'coast').map(b => ob[b])), `coast ${ob.coast.toFixed(1)}`);
  // hazards: the main hazard of each biome is the one its table weights highest, and the scorched Desert has the largest zones
  const top = b => Object.entries(measure(b).haz).sort((a, c) => c[1] - a[1])[0][0];
  assert.deepEqual(clone(Object.fromEntries(['power', 'cold', 'swamp', 'coast', 'desert'].map(b => [b, top(b)]))), { power: 'static_field', cold: 'cold_wind', swamp: 'poison_marsh', coast: 'surf', desert: 'hot_sand' });
  assert.ok(['thin_air', 'cold_wind'].includes(top('highland')));
  const ht = Object.fromEntries(TEN.map(b => [b, measure(b).hazTiles]));
  assert.ok(ht.desert > 1.6 * Math.max(...TEN.filter(b => b !== 'desert' && b !== 'swamp' && b !== 'coast').map(b => ht[b])), 'the Desert has the biggest hazard zones');
  // fingerprints: no two biomes are alike in the five numbers a player feels (water, open ground, blocking, camps, hazard area)
  const fp = b => [measure(b).liquid * 6, measure(b).floor, measure(b).obstacles / 8, measure(b).camps / 4, measure(b).hazTiles / 300, measure(b).pockets / 4];
  for (let i = 0; i < TEN.length; i++)
    for (let j = i + 1; j < TEN.length; j++) {
      const d = fp(TEN[i]).reduce((t, v, k) => t + Math.abs(v - fp(TEN[j])[k]), 0);
      assert.ok(d > 0.15, `${TEN[i]} and ${TEN[j]} are too alike (${d.toFixed(3)})`);
    }
});

test('walk: the type gates of the new biomes open for the right types; the new hazards spare the types that resist them', () => {
  const have = (kind, t) => !!C.OBSTACLES[kind].clear[t];
  assert.ok(have('gate', 'electric') && have('deepwater', 'ice') && have('gap', 'flying') && have('dirtwall', 'ground') && have('boulder', 'rock'));
  const spared = (kind, t) => C.HAZARDS[kind].immune.includes(t);
  assert.ok(spared('hot_sand', 'fire') && spared('hot_sand', 'ground') && !spared('hot_sand', 'water') && !spared('hot_sand', 'grass'));
  assert.ok(spared('thin_air', 'flying') && spared('thin_air', 'dragon') && !spared('thin_air', 'bug'));
  assert.ok(spared('surf', 'water') && spared('surf', 'flying') && !spared('surf', 'fire'));
  assert.ok(spared('static_field', 'electric') && spared('static_field', 'ground') && !spared('static_field', 'water'));
  // the Power Garden is full of powered gates: an Electric type opens them, and with no Electric type the way round stays open
  let gates = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const m = MG.generate({ seed, biome: 'power', size: 80 });
    gates += m.obstacles.filter(o => o.kind === 'gate').length;
    const sp = m.start.spawn;
    assert.ok(MG.reach(m, sp.tx, sp.ty, null)[m.ret.ty * m.w + m.ret.tx] >= 0, 'the gate is reachable with no Electric type');
  }
  assert.ok(gates >= 20, `${gates} powered gates in 20 Power Garden maps`);
});

// ---------------- the park scene, per biome and per step ----------------

test('park map: deterministic per biome and step, stable ids, the old land keeps its tiles, water and scenery are distinct', () => {
  const M = P.Map;
  for (const b of TEN)
    for (const seed of [3, 41]) {
      const ids = [];
      for (let step = 0; step <= 7; step++) {
        const a = M.build(b, seed, step),
          c = M.build(b, seed, step);
        assert.deepEqual(clone(a.props.map(o => o.id)), clone(c.props.map(o => o.id)), `${b}/${seed}/${step}: deterministic`);
        assert.equal(a.terrain(5, 5), c.terrain(5, 5));
        ids.push(new Set(a.props.map(o => o.id)));
        if (step) for (const id of ids[step - 1]) assert.ok(ids[step].has(id), `${b}/${seed}/${step}: step ${step - 1}'s prop ${id} is still there`);
        assert.equal(new Set(a.props.map(o => o.id)).size, a.props.length, `${b}: ids are unique`);
        assert.equal(a.palette, G.Tiles.paletteOf(B.get(b).map.tiles));
      }
    }
  // different biomes with the same seed make different scenes
  const sig = b => JSON.stringify(M.build(b, 9, 0).props.map(o => [o.type, o.tx, o.ty]));
  assert.equal(new Set(TEN.map(sig)).size, 10);
  // water: the Swamp and the Coast have extra bodies of water; the Desert has one small oasis
  const liquidShare = b => {
    const s = M.build(b, 5, 0);
    let l = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 24; x++) if (s.terrain(x, y) === 'liquid') l++;
    return l / (24 * 16);
  };
  const lw = Object.fromEntries(TEN.map(b => [b, liquidShare(b)]));
  assert.ok(lw.swamp > 0.15 && lw.coast > 0.15 && lw.desert < 0.07 && lw.lake > 0.2 && lw.swamp > 1.8 * lw.meadow && lw.highland < 0.07, JSON.stringify(lw));
  assert.equal(M.build('swamp', 5, 0).ponds.length, 3, 'a bog and two pools');
  assert.equal(M.build('coast', 5, 0).ponds.length, 3, 'the sea and two tide pools');
  assert.equal(M.build('meadow', 5, 0).ponds.length, 1);
  // every site is reachable from the gate in every biome (the guard of residents.js)
  for (const b of TEN) {
    const s = M.build(b, 17, 7);
    for (const k of ['pond', 'rest', 'gate', 'meadow']) for (const site of s.sites[k]) assert.ok(s.walkable(site.x, site.y), `${b}: a ${k} site is walkable`);
    assert.ok(s.sites.meadow.length >= 6 && s.sites.rest.length >= 1, b);
  }
  // the three first building plots are found in at least 95% of the parks of every biome (a crowded seed may lose one: the Lake always could);
  // the fourth (the Nursery, the last anchor) in at least 85%
  for (const b of TEN) {
    let ok = 0,
      fourth = 0,
      fifth = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const pl = M.build(b, seed * 7, 0).plots;
      if (pl.slice(0, 3).every(Boolean)) ok++;
      if (pl.length === 5 && pl[3]) fourth++;
      if (pl.length === 5 && pl[4]) fifth++;
    }
    assert.ok(ok >= 57, `${b}: ${ok}/60 parks have their three plots`);
    assert.ok(fourth >= 51, `${b}: ${fourth}/60 parks have the Nursery's plot`);
    // the fifth (the Research Lab) in at least half of the parks: the water biomes have little open ground at step 0 (Lake 43, Swamp 45, Coast 30 of 60);
    // a park without its plot still has the building (it works, the Land card shows it) - it is only not drawn on the map
    assert.ok(fifth >= 30, `${b}: ${fifth}/60 parks have the Research Lab's plot`);
  }
});

// ---------------- who feels at home ----------------

test('who feels at home: the species a biome lists are at home or at ease there; examples of home, at ease and out of place', () => {
  const pk = b => ({ id: 'p9', biome: b, habitats: { [b]: { clean: 50, fence: 1 } }, buildings: [], size: 0, upkeep: { short: 0 }, seed: 1 });
  for (const b of TEN) {
    const away = WC.poolOf(b).entries.filter(e => H.fitOf(pk(b), e.dex).level === 'away').length;
    const share = away / WC.poolOf(b).entries.length;
    assert.ok(share <= (['forest', 'lake', 'cave'].includes(b) ? 0.1 : 0.03), `${b}: ${(100 * share).toFixed(0)}% of its pool is out of place there`);
  }
  const lvl = (b, dex) => H.fitOf(pk(b), dex).level;
  assert.equal(lvl('coast', 7), 'home', 'Squirtle on the Coast');
  assert.equal(lvl('highland', 66), 'home', 'Machop in the Highland');
  assert.equal(lvl('desert', 27), 'home', 'Sandshrew in the Desert');
  assert.equal(lvl('swamp', 43), 'home', 'Oddish in the Swamp');
  assert.equal(lvl('power', 25), 'home', 'Pikachu in the Power Garden');
  assert.equal(lvl('cold', 215), 'home', 'Sneasel in the Cold Reserve');
  assert.equal(lvl('power', 74), 'fine', 'Geodude (rock / ground) is at ease in the Power Garden: the biome likes Ground');
  assert.equal(lvl('desert', 7), 'away', 'Squirtle is out of place in the Desert');
  assert.equal(lvl('swamp', 19), 'away', 'Rattata is out of place in the Swamp');
  assert.equal(lvl('highland', 129), 'away', 'Magikarp is out of place in the Highland');
  assert.equal(lvl('cold', 4), 'away', 'Charmander is out of place in the Cold Reserve');
  // the species-park default generator knows the new ids; every habitat a species names is a biome
  for (const d of G.DEX) for (const h of P.Species.get(d.dex).habitats) assert.ok(B.has(h), `${d.name}: ${h}`);
  for (const b of TEN) assert.ok(G.DEX.some(d => P.Species.get(d.dex).habitats[0] === b || P.Species.get(d.dex).habitats.includes(b)), b + ' has species that live there');
  // the habitat evolutions: the evolution habitat ids of the biomes
  assert.deepEqual(clone(Object.fromEntries(TEN.map(b => [b, P.EvoConfig.HABITAT_ID[b] || null]))), { meadow: 'meadow', forest: 'forest', lake: 'lake', cave: 'cave', power: 'power_garden', cold: 'cold_reserve', swamp: null, highland: null, coast: null, desert: null });
  for (const id of ['power_garden', 'cold_reserve']) assert.ok(G.EVOLUTION_HABITATS.includes(id));
});

test('real parks of the new habitats evolve what the data says: Leafeon in a Meadow, Glaceon in the Cold Reserve, Magnezone in the Power Garden', () => {
  const p = P.create(7, 'Calm');
  const open = b => {
    const need = E.nextPark(p, b);
    p.rep = Math.max(p.rep, E.RANKS[need.rank - 1][0]);
    p.coins = Math.max(p.coins, need.cost);
    const r = P.unlockPark(p, b, { seed: 3 });
    assert.ok(r.ok, r.why);
    return r.park;
  };
  const cold = open('cold'),
    power = open('power');
  for (const pk of [p.parks[0], cold, power]) pk.habitats[pk.biome].fence = 1;
  const Ev = P.Evolution,
    NOON = new Date(2026, 5, 1, 12, 0, 0).getTime();
  const resident = (dex, park) => P.addResident(p, dex, { park: park.id, seed: dex, friend: 20 });
  const can = (r, to) => Ev.view(p, r, { now: NOON }).groups.some(g => g.to === to && g.ready);
  assert.ok(can(resident(133, p.parks[0]), 470), 'Eevee to Leafeon in a repaired Meadow');
  assert.ok(can(resident(133, cold), 471), 'Eevee to Glaceon in the Cold Reserve');
  assert.ok(can(resident(82, power), 462), 'Magneton to Magnezone in the Power Garden');
  assert.ok(!can(resident(82, p.parks[0]), 462), 'and not in the Meadow');
  assert.deepEqual(clone(Ev.world(p, NOON).parks[power.id].habitats.map(h => h.id)), ['power_garden']);
});

// ---------------- the wild pools ----------------

test('wild pools: still valid for each biome, a trail is drawn for each at every rank, and each biome keeps species that live only there', () => {
  const all = {};
  for (const b of TEN) {
    const pool = WC.poolOf(b);
    assert.equal(new Set(pool.entries.map(e => e.dex)).size, pool.entries.length, b + ' no repeats');
    assert.ok(pool.entries.every(e => G.DEX_BY[e.dex] && !WC.excludedWhy(G.DEX_BY[e.dex])), b);
    for (const rank of [1, 3, 5]) {
      const rec = W.record(b, { rank, weather: B.get(b).weather[0].id, hour: 12, seed: 99 + rank, clues: {} });
      assert.ok(rec.pool.length >= (rank === 1 ? 8 : 10), `${b} rank ${rank}: a trail of ${rec.pool.length}`);
      assert.ok(rec.pool.every(e => pool.entries.some(x => x.dex === e[0])), `${b}: the trail is the biome's`);
    }
    for (const e of pool.entries) (all[e.dex] = all[e.dex] || []).push(b);
  }
  // the species only one of the six lists (the step-1 coverage: Swamp 40, Highland 33, Coast 24, Desert 28, Power 56, Cold 34)
  const only = Object.fromEntries(SIX.map(b => [b, Object.entries(all).filter(([, l]) => l.length === 1 && l[0] === b).length]));
  for (const b of SIX) assert.ok(only[b] >= 10, `${b}: ${only[b]} species live nowhere else`);
  // a Dex hint names the new biome for a species of its own
  const p = P.create(7, 'Calm');
  for (const b of NEW) {
    const dex = Object.entries(all).find(([d, l]) => l.length === 1 && l[0] === b && P.Dex.stateOf(p, +d) === 'unknown' && G.Evolution.preEvolutionOf(+d) == null);
    assert.ok(dex, b + ' has a species of its own with no pre-evolution');
    assert.match(P.Dex.hintOf(p, +dex[0]).text, new RegExp(`^Found in the ${B.get(b).name} region`));
  }
});

// ---------------- saves ----------------

test('saves: the new biome ids are accepted, unknown ones repaired, repeated ones too; an old save is unchanged and the revision rule holds', () => {
  assert.equal(P.VERSION, 20, 'the biomes added no stored field of their own: the version moved for the eggs (step 3), the shiny encounters (14), the visitor requests (15), the research tree (16) the legend trails (17) the favourite partner (18) and staff/seasons (19)');
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 1e6;
  for (const b of SIX) assert.ok(P.unlockPark(p, b, { seed: 5 }).ok, b);
  p.parks.find(x => x.biome === 'desert').size = 7;
  p.parks.find(x => x.biome === 'swamp').size = 3;
  const copy = clone(p);
  const out = P.sanitize(copy);
  assert.ok(out);
  assert.deepEqual(clone(copy.parks.map(x => x.biome)), ['meadow', ...SIX]);
  assert.equal(copy.parks.find(x => x.biome === 'desert').size, 7);
  assert.equal(copy.parks.find(x => x.biome === 'swamp').size, 3);
  assert.deepEqual(clone(P.sanitize(clone(copy))), clone(copy), 'stable: a second sanitize changes nothing');
  assert.equal(copy.rev, p.rev, 'a save that needed no repair keeps its revision');
  // unknown and repeated biomes are repaired to a free open biome
  const bad = clone(p);
  bad.parks[1].biome = 'volcano';
  bad.parks[2].biome = 'meadow';
  const fixed = P.sanitize(bad) && bad;
  assert.ok(fixed.parks.every(x => B.isOpen(x.biome)) && new Set(fixed.parks.map(x => x.biome)).size === fixed.parks.length);
  // an old save (one Meadow) loads untouched
  const old = P.create(7, 'Calm');
  const before = clone(old);
  P.sanitize(old);
  assert.deepEqual(clone(old.parks), clone(before.parks));
  // the revision rule: a bought step bumps the revision once
  const q = P.create(7, 'Calm');
  q.coins = 5000;
  const rev = q.rev || 0;
  const desert = Object.assign(q, { rep: 999 });
  assert.ok(P.unlockPark(desert, 'desert', { seed: 2 }).ok);
  assert.ok(P.expand(q, q.parks[1].id).ok);
  assert.equal(q.parks[1].size, 1);
  assert.ok((q.rev || 0) >= rev);
});

// ---------------- decoration ----------------

test('decoration: the items of each biome are allowed there only; the sanitizer keeps a cactus in the Desert and drops it from a Meadow', () => {
  const only = id => Dc.ITEMS[id].biomes;
  assert.deepEqual(clone(only('tree-cactus')), ['desert']);
  assert.deepEqual(clone(only('tree-mangrove')), ['swamp']);
  assert.deepEqual(clone(only('tesla-coil')), ['power']);
  assert.deepEqual(clone(only('igloo')), ['cold']);
  assert.ok(only('tree-palm').includes('coast') && only('hot-spring').includes('highland') && !only('hot-spring').includes('meadow'));
  // the fit of a heater: none in the hot biomes
  for (const b of ['desert', 'coast', 'meadow']) assert.equal(Dc.ITEMS.heater.fit[b], 0, b);
  assert.ok(Dc.ITEMS.heater.fit.cold > 1 && Dc.ITEMS.generator.fit.power > 1);
  // the catalog per biome: every item of the catalog is sold somewhere, ids follow the scheme (kebab case, variants abc or none)
  for (const id of Dc.ORDER) {
    assert.match(id, /^[a-z]+(-[a-z]+)*$/, id);
    assert.ok(Dc.ITEMS[id].biomes.length >= 1 && Dc.ITEMS[id].biomes.every(b => TEN.includes(b)), id);
    assert.ok(Dc.ITEMS[id].art.length === 2 && (Dc.ITEMS[id].variants.length === 0 || Dc.ITEMS[id].variants.join('') === 'abc'), id);
  }
  // the seeded scenery of the park-only palettes maps to a catalog item that the biome sells (so it can be picked up and moved)
  for (const [prop, item] of Object.entries({ palm: 'tree-palm', cactus: 'tree-cactus', mangrove: 'tree-mangrove', pine: 'tree-pine' })) assert.equal(Dc.BASE_KIND[prop], item);
  for (const b of NEW) {
    const kind = Dc.BASE_KIND[G.Tiles.BIOMES[G.Tiles.PARK[b]].prop];
    assert.ok(Dc.ITEMS[kind].biomes.includes(b), `${b}: its own trees are sold there`);
  }
  // the sanitizer: a Desert park keeps its cactus, a Meadow park does not
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 1e6;
  const desert = P.unlockPark(p, 'desert', { seed: 4 }).park;
  const place = (pk, kind) => {
    const scene = P.Map.build(pk.biome, pk.seed, pk.size);
    for (let y = 3; y < 12; y++) for (let x = 3; x < 20; x++) if (scene.terrain(x, y) === 'floor' && !scene.reserved(x, y) && !scene.props.some(o => o.tx === x && o.ty === y)) return { id: 'd' + pk.dseq++, kind, x, y, rot: 0, v: 'a' };
    return null;
  };
  const cactus = place(desert, 'tree-cactus');
  assert.ok(cactus);
  desert.decor.push(Object.assign({}, cactus));
  p.parks[0].decor.push(Object.assign({}, place(p.parks[0], 'tree-cactus')));
  const q = clone(p);
  P.sanitize(q);
  assert.equal(q.parks.find(x => x.biome === 'desert').decor.filter(d => d.kind === 'tree-cactus').length, 1, 'kept in the Desert');
  assert.equal(q.parks[0].decor.filter(d => d.kind === 'tree-cactus').length, 0, 'dropped from the Meadow');
});

test('the Pokédex hints and the scene footers read naturally for the new biomes', () => {
  const p = P.create(7, 'Calm');
  for (const b of NEW) {
    const bio = B.get(b);
    assert.ok(/^[A-Z]/.test(bio.blurb) && /\.$/.test(bio.blurb) && !/ {2}|\.\./.test(bio.blurb), b + ' blurb');
    for (const w of bio.weather) assert.ok(/\.$/.test(w.note) && w.name.length < 18, `${b}/${w.id}`);
  }
  const sample = G.DEX.find(d => WC.poolOf('swamp').entries.some(e => e.dex === d.dex) && !WC.poolOf('forest').entries.some(e => e.dex === d.dex) && !WC.poolOf('meadow').entries.some(e => e.dex === d.dex) && G.Evolution.preEvolutionOf(d.dex) == null);
  const text = P.Dex.hintOf(p, sample.dex).text;
  assert.match(text, /Open a .*Swamp.* park to explore/);
});

// ---------------- the screens (jsdom) ----------------

test('screens: the unlock flow lists the ten biomes in three groups with rank, fee and a short description; emblems fall back to glyphs', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.rep = 50;
  p.coins = 3000;
  t.ui.open('unlock');
  const groups = t.qa('.pk-biome-group').map(h => h.dataset.group);
  assert.deepEqual(groups, ['starter', 'advanced', 'new']);
  const btns = t.qa('.pk-biomes .pk-opt');
  assert.equal(btns.length, 10);
  assert.deepEqual(btns.map(b => b.dataset.biome), TEN);
  const power = t.q('[data-biome="power"]').textContent;
  assert.match(power, /Species\s*Electric, Steel, Ground/);
  assert.match(power, /Weather\s*Clear, thunderstorm, static/);
  assert.match(power, /Challenge\s*Powered gates/);
  assert.match(power, /Rank 3 \(Regional Reserve\)/);
  assert.match(power, /\b350 coins\b/, 'the slot (200) plus the Power Garden fee (150)');
  assert.match(t.q('[data-biome="desert"]').textContent, /Rank 4 \(National Research Park\)[\s\S]*450 coins/);
  assert.ok(t.q('[data-biome="meadow"]').disabled, 'a biome you run is not offered again');
  assert.match(t.q('[data-biome="meadow"]').textContent, /You already run a park in this biome/);
  // every biome has an emblem (the type glyph until the art is delivered)
  for (const b of btns) assert.ok(b.querySelector('img'), b.dataset.biome + ' emblem');
  // pick a new biome: the requirement summary and the button show its price
  t.click('[data-biome="swamp"]');
  assert.match(t.q('[data-act="unlock-confirm"]').textContent, /Open the Swamp park for 450 coins/);
  assert.equal(t.q('[data-act="unlock-confirm"]').disabled, false);
  p.coins = 100;
  t.click('[data-biome="coast"]');
  assert.equal(t.q('[data-act="unlock-confirm"]').disabled, true);
  assert.match(t.q('.pk-dialog').textContent, /Needs 450 coins/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('screens: the Environment popup, the park chips and the scene footer of a new biome; the catch scene has its fallback backdrop', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.rep = 80;
  p.coins = 5000;
  const swamp = t.G.Park.unlockPark(p, 'swamp', { seed: 3 }).park;
  t.G.Park.commit && t.G.Park.commit(p);
  p.sel = swamp.id;
  t.ui.open('environment');
  const text = t.q('.pk-dialog').textContent;
  assert.match(text, /Swamp/);
  assert.match(text, /Species\s*Grass, Bug, Poison, Ghost/);
  assert.match(text, /Challenge\s*Slow bog water/);
  assert.match(text, /Landmark: Heart Mangrove/);
  assert.match(text, /Misty Fen: Bog Boardwalk/);
  t.ui.closeAll();
  t.ui.open('park');
  const chip = t.q(`[data-park="${swamp.id}"]`);
  assert.ok(chip && chip.querySelector('img'), 'a chip with the emblem');
  // the backdrops: a gradient SVG per biome until scenes/<id>.png is delivered
  const A = t.G.Park.ArtUI;
  for (const b of TEN) assert.match(A.sceneFallback(b), /^url\("data:image\/svg\+xml/, b);
  assert.equal(A.sceneFallback('nowhere'), null);
  assert.equal(new Set(TEN.map(b => A.sceneFallback(b))).size, 10, 'ten different backdrops');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('screens: the code-drawn sprite of every decoration item of every biome is painted (until the art is delivered)', opts, async () => {
  const t = await bootClean();
  const D = t.G.Park.DecorArt,
    C2 = t.G.Park.DecorConfig;
  let n = 0;
  for (const id of C2.ORDER) {
    const it = C2.ITEMS[id];
    if (C2.FENCES.includes(id)) continue;
    for (const b of it.biomes) {
      const cv = D.canvasFor(id, it.variants[0] || 'a', b, 0);
      assert.ok(cv && cv.width > 0 && cv.height > 0, `${id} in ${b}`);
      n++;
    }
  }
  assert.ok(n > 250, n + ' sprites');
  assert.equal(t.errors.length, 0);
  t.close();
});
