// The land policy switch (design doc 22.5, js/park/land-policy.js): A accept, B one more slot at the last size step where five buildings do not fit
// (the shipped default), C the habitat is free. The tables, what a park can hold, the map (not touched by the policy) and the save repair.
//   node --test tests/park-land-policy.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const LP = P.LandPolicy;
const H = P.Habitats;
const SC = P.SizeConfig;
const B = P.Biomes;
const M = P.Map;
const clone = o => JSON.parse(JSON.stringify(o));
const eq = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);
const TEN = ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert'];
const SHORT = ['forest', 'cave', 'cold', 'swamp', 'desert']; // never six slots in the tables

/** Runs `fn` with a land policy and puts the previous one back, whatever happens. */
function under(id, fn) {
  const was = LP.use(id);
  try {
    return fn();
  } finally {
    LP.use(was);
  }
}
/** A rich game whose first park is `biome` at size `step`. */
function game(biome, step, seed = 7) {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 9e6;
  p.rp = 9e5;
  const pk = P.makeParkRecord(biome, { id: 'p9', seed });
  pk.size = step;
  p.parks = [pk];
  p.sel = 'p9';
  p.residents.forEach(r => (r.park = 'p9'));
  return { p, pk };
}
const total = (biome, step) => B.get(biome).land + SC.at(biome, step).land;
/** How many of the nine buildings a park of this biome and size can be made to build, in the order of the Land card. */
function builtCount(biome, step) {
  const { p, pk } = game(biome, step);
  let n = 0;
  for (const id of Object.keys(H.BUILDINGS)) if (H.build(p, pk, id).ok) n++;
  return n;
}

test('the switch: B is what ships; use() changes it and hands back the old one; an unknown id changes nothing', () => {
  assert.equal(LP.ACTIVE, 'B');
  assert.equal(LP.active, 'B');
  assert.equal(LP.TARGET_BUILDINGS, 5);
  eq(Object.keys(LP.POLICIES), ['A', 'B', 'C']);
  assert.equal(LP.use('A'), 'B');
  assert.equal(LP.active, 'A');
  assert.equal(LP.use('Z'), 'A', 'an unknown policy is ignored');
  assert.equal(LP.active, 'A');
  assert.equal(LP.use('B'), 'A');
  assert.equal(LP.active, 'B');
  assert.equal(LP.habitatCost('A'), 1);
  assert.equal(LP.habitatCost('B'), 1);
  assert.equal(LP.habitatCost('C'), 0);
  assert.equal(LP.things(6, 'A'), 5);
  assert.equal(LP.things(6, 'C'), 6);
  assert.equal(LP.things(0, 'A'), 0, 'never negative');
});

test('the bonus of B: only at the last size step, only where six slots are not there, and it is exactly what is missing', () => {
  assert.equal(LP.lastStepBonus(5, 0, 7, 7, 'B'), 1, 'a Forest: 5 slots, 6 wanted');
  assert.equal(LP.lastStepBonus(3, 2, 7, 7, 'B'), 1, 'a Desert: 5 slots');
  assert.equal(LP.lastStepBonus(3, 0, 7, 7, 'B'), 3, 'whatever is short is added, not a fixed one');
  assert.equal(LP.lastStepBonus(6, 0, 7, 7, 'B'), 0, 'already six');
  assert.equal(LP.lastStepBonus(5, 3, 7, 7, 'B'), 0, 'more than six');
  assert.equal(LP.lastStepBonus(5, 0, 6, 7, 'B'), 0, 'not before the last step');
  assert.equal(LP.lastStepBonus(5, 0, 0, 0, 'B'), 0, 'a biome that cannot grow gets nothing');
  assert.equal(LP.lastStepBonus(5, 0, 7, 7, 'A'), 0);
  assert.equal(LP.lastStepBonus(5, 0, 7, 7, 'C'), 0);
});

test('the tables: A is the old land (Forest, Cave, Cold, Swamp and Desert never reach six), B tops exactly those five up at step 7, C leaves the tables alone', () => {
  const t = id => under(id, () => Object.fromEntries(TEN.map(b => [b, Array.from({ length: 8 }, (_, s) => total(b, s))])));
  const A = t('A'),
    Bt = t('B'),
    C = t('C');
  for (const b of TEN) {
    assert.ok(Math.max(...A[b]) >= 3);
    eq(A[b].slice(0, 7), Bt[b].slice(0, 7), `${b}: steps 0 to 6 are the same under A and B`);
    eq(A[b], C[b], `${b}: C does not touch the tables`);
    assert.ok(Bt[b][7] >= 6, `${b}: under B the largest park has six slots`);
    assert.equal(Bt[b][7] - A[b][7], SHORT.includes(b) ? 1 : 0, `${b}: B adds one slot to the five short biomes and nothing to the others`);
    assert.equal(SC.at(b, 7).land, Bt[b][7] - B.get(b).land, 'size-config reports the land with the bonus');
    assert.equal(SC.at(b, 7).landRows, A[b][7] - B.get(b).land, 'and the rows alone');
  }
  for (const b of SHORT) assert.ok(A[b][7] < 6, `${b} is short under A`);
  eq(Bt.desert, [3, 3, 3, 3, 3, 4, 4, 6], 'the Desert: its own fifth slot at step 7 (the rows) and the sixth (the policy)');
  eq(Bt.forest, [5, 5, 5, 5, 5, 5, 5, 6]);
});

test('what a park can build: A holds four of five in the short biomes, B holds five everywhere at the largest size, C holds as many buildings as there is land', () => {
  for (const b of TEN) {
    assert.equal(under('A', () => builtCount(b, 7)), under('A', () => total(b, 7) - 1), `${b} under A`);
    assert.ok(under('B', () => builtCount(b, 7)) >= 5, `${b}: five buildings fit under B at the largest size`);
    assert.equal(under('B', () => builtCount(b, 7)), under('B', () => total(b, 7) - 1), `${b} under B`);
    assert.equal(under('C', () => builtCount(b, 7)), under('C', () => Math.min(9, total(b, 7))), `${b} under C: the habitat costs nothing`);
  }
  for (const b of SHORT) assert.equal(under('A', () => builtCount(b, 7)), 4, `${b}: four of five under A`);
  for (const b of SHORT) assert.equal(under('B', () => builtCount(b, 7)), 5, `${b}: five under B`);
  assert.equal(under('B', () => builtCount('power', 7)), 6, 'Power Garden has seven slots and holds six');
  // below the last step B is A
  for (const b of TEN) assert.equal(under('B', () => builtCount(b, 5)), under('A', () => builtCount(b, 5)), `${b} step 5`);
});

test('the land card numbers follow the policy: used counts the habitat only under A and B; a new game has 1 used (A, B) or 0 used (C)', () => {
  for (const [id, used] of [['A', 1], ['B', 1], ['C', 0]]) {
    under(id, () => {
      const { pk } = game('meadow', 0);
      eq(H.land(pk), { used, total: 4 }, id);
      assert.equal(H.things(pk), 0);
    });
  }
  under('C', () => {
    const { p, pk } = game('meadow', 0);
    assert.ok(H.build(p, pk, 'welcome').ok && H.build(p, pk, 'berry_garden').ok && H.build(p, pk, 'care_center').ok && H.build(p, pk, 'nursery').ok);
    eq(H.land(pk), { used: 4, total: 4 }, 'four buildings in four slots: the habitat is free');
    assert.match(H.canBuild(p, pk, 'research_lab').why, /no free land \(4\/4 slots used\)/);
    assert.equal(H.things(pk), 4);
  });
  under('A', () => {
    const { p, pk } = game('meadow', 0);
    for (const id of ['welcome', 'berry_garden', 'care_center']) assert.ok(H.build(p, pk, id).ok);
    assert.match(H.canBuild(p, pk, 'nursery').why, /no free land \(4\/4 slots used\)/);
  });
});

test('the park health report and the summary carry the same land under every policy', () => {
  for (const id of ['A', 'B', 'C']) {
    under(id, () => {
      const { p, pk } = game('forest', 7);
      const hl = H.health(p, pk).land;
      eq(hl, H.land(pk));
      eq(P.summary(p, pk).land, hl);
      assert.equal(hl.total, id === 'B' ? 6 : 5, id);
    });
  }
});

test('the size card says what the last step gives: the extra slot of B shows as +1 land at step 7 and at no other step', () => {
  under('B', () => {
    const { p, pk } = game('forest', 6);
    p.rep = 999;
    p.coins = 9e6;
    const info = P.sizeInfo(p, pk.id);
    assert.equal(info.next.step, 7);
    assert.equal(info.next.land, 1, 'the one slot of the policy; the Forest rows add none at 7');
    pk.size = 3;
    assert.equal(P.sizeInfo(p, pk.id).next.land, SC.rowOf('forest', 4).land);
  });
  under('A', () => {
    const { p, pk } = game('forest', 6);
    assert.equal(P.sizeInfo(p, pk.id).next.land, 0);
  });
});

test('the map does not depend on the policy: every plot is reserved from the start, in the same place, whatever the land', () => {
  const plots = id => under(id, () => TEN.map(b => M.build(b, 7, 0).plots.map(pl => pl && [pl.tx, pl.ty])));
  eq(plots('A'), plots('B'));
  eq(plots('A'), plots('C'));
  for (const b of TEN) assert.equal(M.build(b, 7, 0).plots.length, Object.keys(H.BUILDINGS).length, b);
});

test('a save repair keeps what the ACTIVE policy allows: a park that fills the Forest\'s sixth slot keeps its five buildings under B and C and loses the last one under A', () => {
  const ids = ['welcome', 'berry_garden', 'care_center', 'nursery', 'research_lab'];
  const raw = (() => {
    const { p, pk } = game('forest', 7);
    for (const id of ids) assert.ok(H.build(p, pk, id).ok, id);
    p.started = true;
    return clone(p);
  })();
  const kept = id => under(id, () => P.sanitize(clone(raw)).parks[0].buildings);
  eq(kept('B'), ids, 'B: all five (the Forest has six slots at size 7)');
  eq(kept('C'), ids, 'C: all five');
  eq(kept('A'), ids.slice(0, 4), 'A: the last one is trimmed at the next load (flipping down is the one thing that can cost a building: decide before a release)');
  // flipping up loses nothing: four buildings are inside every policy
  const four = clone(raw);
  four.parks[0].buildings = ids.slice(0, 4);
  for (const id of ['A', 'B', 'C']) eq(under(id, () => P.sanitize(clone(four)).parks[0].buildings), ids.slice(0, 4), `four buildings survive ${id}`);
});

test('under C a repair also gives the habitat\'s slot back: a Meadow of size 0 keeps four buildings, under A and B three', () => {
  const raw = (() => {
    const { p, pk } = game('meadow', 0);
    pk.buildings = ['welcome', 'berry_garden', 'care_center', 'nursery'];
    return clone(p);
  })();
  eq(under('C', () => P.sanitize(clone(raw)).parks[0].buildings), ['welcome', 'berry_garden', 'care_center', 'nursery']);
  eq(under('B', () => P.sanitize(clone(raw)).parks[0].buildings), ['welcome', 'berry_garden', 'care_center']);
  eq(under('A', () => P.sanitize(clone(raw)).parks[0].buildings), ['welcome', 'berry_garden', 'care_center']);
});

test('the policies and the rest of the game: no policy changes a number of a park with nothing built (health, upkeep, capacity)', () => {
  const read = id =>
    under(id, () => {
      const { p, pk } = game('cave', 3);
      const h = H.health(p, pk);
      return clone({ cap: h.capacity, comfort: h.comfort, food: h.food, safety: h.safety, up: H.upkeepOf(pk, p), land: h.land.total });
    });
  eq(read('A'), read('B'));
  eq(read('A'), read('C'));
});
