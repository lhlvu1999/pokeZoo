// A new game (design doc 10.2): the player inherits a small sanctuary with one damaged Meadow habitat and a basic Welcome Center.
//   node --test tests/park-new-game.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const H = P.Habitats;
const R = P.Requests;
const clone = o => JSON.parse(JSON.stringify(o));
const eq = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);

test('a new game has a damaged Meadow, its starter and a Welcome Center: one land slot, one coin a day, the visitors\' board at the first look', () => {
  const p = P.create(7, 'Calm');
  const pk = p.parks[0];
  eq(pk.buildings, ['welcome']);
  assert.equal(pk.biome, 'meadow');
  eq(pk.habitats.meadow, { clean: 35, fence: 0 }, 'the habitat is still damaged');
  eq(H.land(pk), { used: 2, total: 4 }, 'the habitat and the Welcome Center; two slots left');
  eq(H.upkeepOf(pk, p), { coins: 2, berries: 0 }, 'the Meadow\'s own coin and the Welcome Center\'s');
  assert.equal(H.BUILDINGS.welcome.cost, 80, 'it is the plain building of the Land card, not a special one');
  assert.match(H.canBuild(p, pk, 'welcome').why, /already built/);
  // the visitors have a board from the first look
  assert.equal(pk.board, undefined, 'made on the next look, as for every park');
  R.collect(p);
  assert.ok(pk.board.slots.length >= 1);
  assert.equal(R.summary(p, pk).locked, false);
  // the first steps are open: build two more buildings, no more
  p.coins = 9999;
  assert.ok(H.build(p, pk, 'berry_garden').ok);
  assert.ok(H.build(p, pk, 'care_center').ok);
  assert.match(H.canBuild(p, pk, 'nursery').why, /no free land|Needs reputation/);
  assert.equal(H.land(pk).used, H.land(pk).total);
});

test('the Welcome Center pays its way: +2 coins and -1 upkeep a day on top of what the park did, nothing else moves', () => {
  const a = P.create(7, 'Calm');
  const b = P.create(7, 'Calm');
  b.parks[0].buildings = [];
  const sa = P.tick(a, 1),
    sb = P.tick(b, 1);
  assert.equal(sa.upkeepCoins - sb.upkeepCoins, 1);
  const gain = Math.round((a.coins - b.coins) * 100) / 100;
  assert.ok(gain > 0 && gain <= H.BUILDINGS.welcome.fx.coins - 1, 'the Welcome Center is worth at most its +2 coins less its 1 coin of upkeep: ' + gain);
  eq(a.residents.map(r => [r.dex, r.lvl, r.friend]), b.residents.map(r => [r.dex, r.lvl, r.friend]));
  assert.equal(a.berries, b.berries);
});

test('an older save is not given one: a version 21 save with no building loads with no building, and a save with it keeps it', () => {
  const p = P.create(7, 'Calm');
  p.started = true;
  const bare = clone(p);
  bare.parks[0].buildings = [];
  eq(P.sanitize(bare).parks[0].buildings, [], 'nothing is added to a save that is already on disk');
  eq(P.sanitize(clone(p)).parks[0].buildings, ['welcome']);
  const old = clone(bare);
  old.v = 12;
  old.rev = 3;
  eq(P.sanitize(old).parks[0].buildings, [], 'nor to an older version');
  // the dev lab can take it away and bring it back like any building
  eq(P.sanitize(P.sanitize(clone(p))).parks[0].buildings, ['welcome'], 'idempotent');
});

test('the second park and every park after it start bare: only the first sanctuary is inherited', () => {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 1e6;
  const r = P.unlockPark(p, 'forest', { seed: 11 });
  assert.ok(r.ok, r.why);
  eq(r.park.buildings, []);
  eq(p.parks[0].buildings, ['welcome']);
});
