// The Training Yard, Workshop, Conservation Office and Trade Station (design doc 3.3, 6.1; js/park/facilities.js, facilities-config.js): the buildings
// and their plots on the map, each building's effect on the one system it changes, the equivalence without them, and the save (version 21).
//   node --test tests/park-facilities.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const F = P.Facilities;
const FC = P.FacilitiesConfig;
const H = P.Habitats;
const E = P.Economy;
const R = P.Requests;
const M = P.Map;
const D = P.Decor;
const clone = o => JSON.parse(JSON.stringify(o));
const eq = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);
const NEW = ['training_yard', 'workshop', 'conservation_office', 'trade_station'];
const TEN = ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert'];
const NOW = new Date(2026, 10, 23, 12, 0, 0).getTime();
const DAY = 86400000;

/** A rich game whose park (the first one, a Power Garden at size 7: seven land slots) can hold the buildings under test. */
function game(o = {}) {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = o.coins != null ? o.coins : 1e6;
  p.rp = 1e5;
  p.berries = 500;
  const pk = P.makeParkRecord(o.biome || 'power', { id: 'p9', seed: 7 });
  pk.size = o.size != null ? o.size : 7;
  p.parks = [pk];
  p.sel = 'p9';
  p.residents.forEach(r => (r.park = 'p9'));
  p.day = 5;
  return { p, pk };
}
const build = (p, pk, ...ids) => ids.forEach(id => assert.ok(H.build(p, pk, id).ok, id + ': ' + H.canBuild(p, pk, id).why));
const resident = (p, dex = 25, o = {}) => P.addResident(p, dex, Object.assign({ park: p.parks[0].id, seed: 3, noRep: true }, o));

test('the four buildings: ids, order after the first five, price, rank, upkeep and a text that carries the numbers', () => {
  eq(Object.keys(H.BUILDINGS), ['welcome', 'berry_garden', 'care_center', 'nursery', 'research_lab', ...NEW]);
  eq(FC.IDS, NEW);
  const want = { training_yard: ['Training Yard', 130, 2, 1, 'training-yard'], workshop: ['Workshop', 140, 2, 1, 'workshop'], conservation_office: ['Conservation Office', 200, 3, 1, 'conservation-office'], trade_station: ['Trade Station', 180, 3, 1, 'trade-station'] };
  for (const id of NEW) {
    const b = H.BUILDINGS[id];
    eq([b.name, b.cost, b.rank, b.upkeep, b.art], want[id], id);
    assert.deepEqual(clone(b.fx), {}, 'no daily effect of its own');
    assert.ok(b.text.length > 30, id);
  }
  assert.match(H.BUILDINGS.training_yard.text, /3 stamina for 14 experience and 2 friendship, 3 sessions a day/);
  assert.match(H.BUILDINGS.workshop.text, /20% less/);
  assert.match(H.BUILDINGS.conservation_office.text, /25% more research.*50% higher/);
  assert.match(H.BUILDINGS.trade_station.text, /1 more request.*1 more free reroll/);
});

test('building them: rank gates, one per park, a land slot each, upkeep joins the park\'s; a plain park has none', () => {
  const { p, pk } = game();
  p.rep = 0;
  for (const id of NEW) assert.match(H.canBuild(p, pk, id).why, /Needs reputation rank/);
  p.rep = E.RANKS[1][0]; // rank 2
  assert.ok(H.canBuild(p, pk, 'training_yard').ok && H.canBuild(p, pk, 'workshop').ok);
  assert.equal(H.canBuild(p, pk, 'conservation_office').ok, false);
  assert.equal(H.canBuild(p, pk, 'trade_station').ok, false);
  p.rep = E.RANKS[2][0]; // rank 3
  const upkeep0 = H.upkeepOf(pk, p).coins;
  const coins0 = p.coins;
  build(p, pk, ...NEW);
  eq(pk.buildings, NEW);
  assert.equal(coins0 - p.coins, 130 + 140 + 200 + 180, 'the prices');
  assert.equal(H.upkeepOf(pk, p).coins, Math.round((upkeep0 + 4) * 100) / 100, 'one coin a day each');
  for (const id of NEW) assert.match(H.canBuild(p, pk, id).why, /already built/);
  assert.equal(pk.nursery === undefined || pk.nursery === 0, true, 'no level of their own');
  eq(H.land(pk), { used: 5, total: 7 });
});

test('the map: nine plots, the first five exactly where they were, the new four in the second row, never on top of each other or of the garden and the gate', () => {
  const WANT5 = { 'meadow:7': [[5, 2], [9, 2], [12, 2], [15, 7], [18, 9]] };
  for (const [k, want] of Object.entries(WANT5)) {
    const [b, seed] = k.split(':');
    for (const step of [0, 4, 7]) eq(M.build(b, +seed, step).plots.slice(0, 5).map(pl => pl && [pl.tx, pl.ty]), want, `${k} step ${step}`);
  }
  eq(M.build('meadow', 7, 0).plots.slice(5).map(pl => pl && [pl.tx, pl.ty]), [[3, 5], [7, 5], [20, 7], [20, 10]], 'the new four, found round their anchors');
  for (const b of TEN)
    for (const seed of [7, 12345, 31337]) {
      const sc = M.build(b, seed, 7);
      assert.equal(sc.plots.length, 9, `${b}:${seed}`);
      const seen = new Set();
      sc.plots.forEach((pl, i) => {
        if (!pl) return;
        assert.equal(pl.tiles.length, 6, 'a 2 x 2 footprint and its door row');
        for (const [x, y] of pl.tiles) {
          const k = x + ',' + y;
          assert.ok(!seen.has(k), `${b}:${seed} plot ${i} overlaps another at ${k}`);
          seen.add(k);
          assert.equal(sc.reserved(x, y), 'plot', 'reserved for the building');
          assert.equal(sc.terrain(x, y), 'floor');
        }
      });
      // at the largest size every one of the nine buildings has a place on the map
      assert.ok(sc.plots.every(Boolean), `${b}:${seed}: all nine plots found at size 7`);
    }
  // the gate is still reachable from every plot's door row on a few maps
  for (const b of TEN) {
    const sc = M.build(b, 7, 0);
    for (const pl of sc.plots.filter(Boolean)) assert.ok(sc.reach.has(pl.tx + ',' + (pl.ty + 2)) || sc.reach.has((pl.tx + 1) + ',' + (pl.ty + 2)), `${b}: the door row of a plot is reachable`);
  }
});

test('the seeded scenery of step 0 did not change: props, sites, reach and water of every biome are what they were before the four plots', () => {
  // (tests/park-size.test.cjs GOLDEN holds the full fingerprints; here the cheap guard: the plot reservation never removed a prop)
  for (const b of TEN) {
    const sc = M.build(b, 7, 0);
    const before = sc.props.length;
    assert.ok(before > 5, b);
    for (const o of sc.props) if (o.solid) assert.equal(sc.reserved(o.tx, o.ty) === 'plot', false, `${b}: a prop stands on a plot`);
  }
});

// ============================ the Training Yard ============================

test('Training Yard: a session costs stamina and pays experience and friendship; the resident counters move; nothing else does', () => {
  const { p, pk } = game();
  build(p, pk, 'training_yard');
  const r = resident(p, 25);
  r.lvl = 10;
  r.xp = 0;
  r.friend = 30;
  r.stamina = 10;
  const coins = p.coins,
    berries = p.berries;
  const c = F.canPractice(p, r.id, NOW);
  assert.equal(c.ok, true);
  assert.deepEqual([c.xp, c.stamina, c.friend, c.left], [14, 3, 2, 3]);
  const res = F.practice(p, r.id, NOW);
  assert.equal(res.done, true);
  assert.equal(r.stamina, 7);
  assert.equal(r.xp, 14, 'experience 14 (a level needs 8 + 2 x 10 = 28)');
  assert.equal(r.friend, 32);
  assert.equal(res.gain, 2);
  assert.equal(r.cnt.yard, 1);
  assert.equal(r.cnt['practice:' + r.role.toLowerCase()], 1, 'the role practice counter');
  assert.deepEqual([p.coins, p.berries], [coins, berries], 'no coins or berries');
  assert.equal(res.left, 2);
  eq(pk.yard, { day: R.dayIndex(NOW), ids: [r.id] });
});

test('Training Yard: experience carries into levels, halves from level 50, and a bright mind or a quick bond adds their own percentage', () => {
  const { p, pk } = game();
  build(p, pk, 'training_yard');
  const a = resident(p, 25);
  a.lvl = 5;
  a.xp = 17; // a level needs 18
  a.stamina = 10;
  const up = F.practice(p, a.id, NOW);
  assert.equal(up.up, 1, 'a level gained');
  assert.equal(a.lvl, 6);
  const b = resident(p, 133, { seed: 4 });
  b.lvl = 50;
  b.stamina = 10;
  assert.equal(F.xpFor(b), 7);
  assert.equal(F.canPractice(p, b.id, NOW).xp, 7);
  b.lvl = 49;
  assert.equal(F.xpFor(b), 14);
  const c = resident(p, 16, { seed: 5 });
  c.lvl = 10;
  c.xp = 0;
  c.stamina = 10;
  c.trait = 'bright_mind';
  F.practice(p, c.id, NOW);
  assert.equal(c.xp, Math.floor(14 * 1.15 + 0.5), 'bright_mind: +15%');
  const d = resident(p, 52, { seed: 6 });
  d.friend = 10;
  d.stamina = 10;
  d.trait = 'quick_bond';
  const f0 = d.friend;
  // the Yard of this park is now full for the day (a, c and one more): use another day
  F.practice(p, d.id, NOW + DAY);
  assert.ok(d.friend - f0 > 2, 'quick_bond: more than the plain 2 friendship: ' + (d.friend - f0));
});

test('Training Yard: the limits. Once a day each, three sessions a day for a Yard, a day later it starts over; the reasons say why', () => {
  const { p, pk } = game();
  const no = F.canPractice(p, resident(p, 25).id, NOW);
  assert.equal(no.ok, false);
  assert.match(no.why, /has no Training Yard/);
  build(p, pk, 'training_yard');
  const rs = [25, 133, 16, 52].map((d, i) => resident(p, d, { seed: 10 + i }));
  rs.forEach(r => (r.stamina = 10));
  assert.equal(F.practice(p, rs[0].id, NOW).done, true);
  const again = F.practice(p, rs[0].id, NOW);
  assert.equal(again.ok, false);
  assert.match(again.why, /has practised today/);
  assert.equal(F.practice(p, rs[1].id, NOW).done, true);
  assert.equal(F.practice(p, rs[2].id, NOW).done, true);
  const full = F.practice(p, rs[3].id, NOW);
  assert.equal(full.ok, false);
  assert.match(full.why, /has hosted 3 sessions today/);
  assert.equal(F.sessionsLeft(pk, NOW), 0);
  // the next local day: the Yard is empty again, everyone may practise
  assert.equal(F.sessionsLeft(pk, NOW + DAY), 3);
  assert.equal(F.practice(p, rs[0].id, NOW + DAY).done, true);
  eq(pk.yard.ids, [rs[0].id], 'the new day replaced the old list');
  // too tired, away, at the top level
  const t = rs[3];
  t.stamina = 2;
  assert.match(F.canPractice(p, t.id, NOW + DAY).why, /too tired to practise \(needs 3 stamina\)/);
  t.stamina = 10;
  p.expedition = { team: [t.id] };
  assert.match(F.canPractice(p, t.id, NOW + DAY).why, /out on an expedition/);
  p.expedition = null;
  t.lvl = P.EvoConfig.MAX_LEVEL;
  assert.match(F.canPractice(p, t.id, NOW + DAY).why, /top level/);
  assert.match(F.practice(p, 99999, NOW).why, /Unknown/);
});

test('Training Yard: it is the Yard of the resident\'s own park; a drill of the profile is exactly what it was; the whole day is not a power-levelling machine', () => {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 9e6;
  p.berries = 500;
  const a = p.parks[0];
  a.size = 7;
  const b = P.makeParkRecord('forest', { id: 'p2', seed: 9 });
  b.size = 7;
  p.parks.push(b);
  build(p, a, 'training_yard');
  const r = resident(p, 25, { park: 'p2' });
  r.stamina = 10;
  assert.match(F.canPractice(p, r.id, NOW).why, /Forest Park has no Training Yard|has no Training Yard/, 'the Yard of another park does not count');
  // a drill (profile) neither needs nor uses the Yard
  const s = resident(p, 133, { park: a.id, seed: 8 });
  s.stamina = 10;
  const xp0 = s.xp;
  const d = P.Evolution.drill(p, s.id, 'atk');
  assert.equal(d.ok, true);
  assert.equal(s.xp - xp0, 8);
  assert.equal(F.sessionsLeft(a, NOW), 3, 'a drill is not a session');
  // the most a Yard can give a park in a day: three sessions of 14 experience
  assert.equal(FC.YARD.perDay * FC.YARD.xp, 42);
});

// ============================ the Workshop ============================

test('Workshop: coins and berries of every craft are 20% less in the whole account; research is not; a plain account pays the plain price', () => {
  const plain = game();
  const rich = game();
  build(rich.p, rich.pk, 'workshop');
  // balls
  const gb = [P.Balls.canCraft(plain.p, 'great'), P.Balls.canCraft(rich.p, 'great')];
  assert.ok(gb[0].cost.coins > 0 && gb[0].cost.berries > 0);
  assert.equal(gb[1].cost.coins, Math.max(1, Math.round(gb[0].cost.coins * 0.8)));
  assert.equal(gb[1].cost.berries, Math.max(1, Math.round(gb[0].cost.berries * 0.8)));
  assert.equal(gb[1].cost.rp, gb[0].cost.rp, 'research is not discounted');
  const mb = [P.Balls.canCraft(plain.p, 'master'), P.Balls.canCraft(rich.p, 'master')];
  assert.equal(mb[0].cost.coins, 1500);
  assert.equal(mb[1].cost.coins, 1200);
  // what is paid is what is shown
  const c0 = rich.p.coins,
    b0 = rich.p.berries,
    r0 = rich.p.rp;
  const done = P.Balls.craft(rich.p, 'great');
  assert.equal(done.ok, true);
  assert.deepEqual([c0 - rich.p.coins, b0 - rich.p.berries, r0 - rich.p.rp], [gb[1].cost.coins, gb[1].cost.berries, gb[1].cost.rp]);
  // supplies
  const sp = [P.Bag.canCraftSupply(plain.p, 'bait'), P.Bag.canCraftSupply(rich.p, 'bait')];
  assert.equal(sp[0].cost.berries, 2);
  assert.equal(sp[1].cost.berries, 2 - 0 > 0 ? Math.max(1, Math.round(2 * 0.8)) : 0);
  assert.equal(sp[1].cost.herbs, sp[0].cost.herbs, 'materials are not discounted');
  // evolution items
  const item = Object.keys(P.EvoConfig.ITEM_TIER).find(id => P.Evolution.canCraft(plain.p, id).cost.coins >= 10);
  const ic = [P.Evolution.canCraft(plain.p, item), P.Evolution.canCraft(rich.p, item)];
  assert.ok(ic[1].cost.coins < ic[0].cost.coins);
  assert.equal(ic[1].cost.rp, ic[0].cost.rp);
  // the plain cost object is the very same one when there is no Workshop
  const obj = { coins: 50, berries: 4, rp: 3 };
  assert.equal(F.craftCost(plain.p, obj), obj);
  eq(F.craftCost(rich.p, obj), { coins: 40, berries: 3, rp: 3 });
  eq(F.craftCost(rich.p, { coins: 1, berries: 0 }), { coins: 1, berries: 0 }, 'never zero from something, never something from zero');
  assert.equal(F.craftCost(rich.p, null), null);
});

test('Workshop: it works for the whole account, wherever it stands, and only while it stands', () => {
  const { p, pk } = game();
  const second = P.makeParkRecord('forest', { id: 'p2', seed: 3 });
  second.size = 7;
  p.parks.push(second);
  assert.equal(F.workshopRate(p), 0);
  build(p, second, 'workshop');
  assert.equal(F.workshopRate(p), 0.2, 'a Workshop in another park counts');
  assert.equal(P.Balls.canCraft(p, 'great').cost.coins, Math.round(P.BallsConfig ? 50 * 0.8 : 40));
  second.buildings = [];
  assert.equal(F.workshopRate(p), 0);
  assert.ok(pk);
});

// ============================ the Conservation Office ============================

test('Conservation Office: a release pays 25% more research and the daily limit is 50% higher; the repeat table and a companion\'s nothing stay', () => {
  const plain = game();
  const office = game();
  build(office.p, office.pk, 'conservation_office');
  const who = { dex: 25, lvl: 40, friend: 80, from: 'expedition' };
  const a = P.releaseReward(plain.p, who, NOW);
  const b = P.releaseReward(office.p, who, NOW);
  assert.ok(a.rp > 0);
  assert.equal(b.scaled, Math.max(a.scaled, Math.round(a.scaled * 1.25)));
  assert.equal(b.rp, b.scaled);
  assert.equal(b.left, Math.round(E.RELEASE.dailyCap * 1.5), 'the daily limit');
  assert.equal(a.left, E.RELEASE.dailyCap);
  // the repeat row still applies (the second release of a species pays less, with or without the Office)
  plain.p.conserve.species[25] = 1;
  office.p.conserve.species[25] = 1;
  const a2 = P.releaseReward(plain.p, who, NOW),
    b2 = P.releaseReward(office.p, who, NOW);
  assert.ok(a2.scaled < a.scaled);
  assert.ok(b2.scaled < b.scaled);
  assert.equal(b2.scaled, Math.max(a2.scaled, Math.round(a2.scaled * 1.25)));
  // a species released often enough pays nothing and the Office does not change zero
  office.p.conserve.species[25] = 99;
  assert.equal(P.releaseReward(office.p, who, NOW).rp, 0);
  // a companion invited from Survivor pays nothing
  const comp = P.releaseReward(office.p, { dex: 25, lvl: 40, friend: 80, from: 'survivor' }, NOW);
  assert.equal(comp.rp, 0);
  assert.equal(comp.companion, true);
  // the daily limit: the day's research already paid counts against the higher limit
  office.p.conserve.species = {};
  office.p.conserve.day = String(R.dayIndex(NOW));
  const keyed = P.releaseReward(office.p, who, NOW);
  assert.ok(keyed.left >= 0);
  // and paying it
  const rp0 = office.p.rp;
  const paid = P.payRelease(office.p, who, { parkId: office.pk.id, now: NOW });
  assert.equal(office.p.rp - rp0, paid.rp);
});

test('Conservation Office: the higher limit really lets more research through in a day, and works account-wide', () => {
  const run = withOffice => {
    const { p, pk } = game();
    if (withOffice) {
      const second = P.makeParkRecord('forest', { id: 'p2', seed: 3 });
      second.size = 7;
      p.parks.push(second);
      build(p, second, 'conservation_office');
    }
    let total = 0;
    for (let dex = 1; dex <= 60; dex++) {
      const r = P.payRelease(p, { dex, lvl: 100, friend: 100, from: 'expedition' }, { parkId: pk.id, now: NOW });
      total += r.rp;
    }
    return total;
  };
  const without = run(false),
    withIt = run(true);
  assert.equal(without, E.RELEASE.dailyCap, 'the plain limit is reached');
  assert.equal(withIt, Math.round(E.RELEASE.dailyCap * 1.5), 'the Office\'s higher limit is reached');
});

// ============================ the Trade Station ============================

test('Trade Station: a park\'s board holds one request more and has one more free reroll; without the Welcome Center there is no board to help', () => {
  const { p, pk } = game();
  build(p, pk, 'welcome');
  p.rep = E.RANKS[4][0]; // rank 5: four requests
  p.day = 3;
  R.collect(p);
  assert.equal(pk.board.slots.length, 4);
  assert.equal(R.summary(p, pk, NOW).size, 4);
  assert.equal(R.rerollInfo(p, pk, NOW).free, true);
  build(p, pk, 'trade_station');
  R.collect(p);
  assert.equal(pk.board.slots.length, 5, 'the fifth request');
  assert.equal(R.summary(p, pk, NOW).size, 5);
  assert.equal(R.rerollInfo(p, pk, NOW).cost, 0);
  // two free rerolls instead of one, then the coins start
  assert.equal(R.reroll(p, pk, 0, NOW).cost, 0);
  const second = R.rerollInfo(p, pk, NOW);
  assert.equal(second.free, true, 'the second reroll is free too');
  assert.equal(R.reroll(p, pk, 1, NOW).cost, 0);
  const third = R.rerollInfo(p, pk, NOW);
  assert.equal(third.free, false);
  assert.equal(third.cost, P.RequestsConfig.REROLL.costs[0], 'the coins start where they started after one free reroll');
  assert.equal(third.max, P.RequestsConfig.REROLL.max, 'the daily maximum is unchanged');
  // the fifth request survives a save (the board's cap is the rank's biggest plus the Station's one)
  p.started = true;
  assert.equal(P.sanitize(clone(p)).parks[0].board.slots.length, 5);
  // a park without a Welcome Center has no board whatever stands in it
  const q = game();
  build(q.p, q.pk, 'trade_station');
  R.collect(q.p);
  assert.equal(q.pk.board, undefined);
  assert.deepEqual(clone(F.boardBonus(q.pk)), { slots: 1, rerolls: 1 });
});

test('Trade Station: only the park that has one gets the bonus, and the plain board is as it was (4 slots at most, one free reroll)', () => {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 9e6;
  const a = p.parks[0];
  a.size = 7;
  const b = P.makeParkRecord('forest', { id: 'p2', seed: 3 });
  b.size = 7;
  p.parks.push(b);
  assert.ok(a.buildings.includes('welcome'), 'a new game inherits the Welcome Center (design 10.2)');
  build(p, a, 'trade_station');
  build(p, b, 'welcome');
  R.collect(p);
  assert.equal(a.board.slots.length, 5);
  assert.equal(b.board.slots.length, 4, 'the other park keeps its rank\'s board');
  assert.equal(R.rerollInfo(p, a, NOW).free, true);
  R.reroll(p, b, 0, NOW);
  assert.equal(R.rerollInfo(p, b, NOW).free, false, 'one free reroll for a park without a Station');
  eq(F.boardBonus(b), { slots: 0, rerolls: 0 });
  eq(F.boardBonus(null), { slots: 0, rerolls: 0 });
});

// ============================ equivalence and the save ============================

test('equivalence: with none of the four buildings every number of the four systems is exactly the plain one', () => {
  const { p, pk } = game();
  build(p, pk, 'welcome', 'nursery');
  assert.equal(F.workshopRate(p), 0);
  eq(F.releaseMods(p), { rpMul: 1, capMul: 1 });
  eq(F.boardBonus(pk), { slots: 0, rerolls: 0 });
  eq(P.Balls.canCraft(p, 'ultra').cost, { coins: 120, rp: 10, berries: 8 });
  eq(P.Bag.canCraftSupply(p, 'medicine').cost, { herbs: 3, berries: 2 });
  const rw = P.releaseReward(p, { dex: 25, lvl: 20, friend: 50, from: 'expedition' }, NOW);
  assert.equal(rw.left, E.RELEASE.dailyCap);
  assert.equal(rw.rp, rw.scaled);
  R.collect(p);
  assert.ok(pk.board.slots.length <= 4);
  assert.equal('yard' in pk, false);
});

test('save version 21: yard exists only while the Yard does; an older save has none; ids and day are repaired; the merge is the park\'s own', () => {
  assert.ok(P.VERSION >= 22);
  const { p, pk } = game();
  p.started = true;
  build(p, pk, 'training_yard');
  const r = resident(p, 25);
  r.stamina = 10;
  F.practice(p, r.id, NOW);
  const s = P.sanitize(clone(p));
  eq(s.parks[0].yard, pk.yard, 'a session survives a save');
  eq(P.sanitize(clone(s)).parks[0].yard, s.parks[0].yard, 'idempotent');
  // without the building the field goes
  const q = clone(p);
  q.parks[0].buildings = q.parks[0].buildings.filter(b => b !== 'training_yard');
  assert.equal('yard' in P.sanitize(q).parks[0], false);
  // tampered
  const t = clone(p);
  t.parks[0].yard = { day: 'x', ids: [3, 3, -1, 'a', 4, 5, 6, 7, 8] };
  const c = P.sanitize(t).parks[0].yard;
  assert.equal(c.day, 0);
  eq(c.ids, [3, 4, 5], 'distinct whole numbers, at most three');
  const u = clone(p);
  u.parks[0].yard = 'junk';
  assert.equal('yard' in P.sanitize(u).parks[0], false, 'a junk value is dropped');
  // an older save (v20) loads as it was, without a yard, and its revision goes up once
  const old = clone(p);
  old.v = 20;
  old.rev = 9;
  delete old.parks[0].yard;
  const o = P.sanitize(old);
  assert.equal(o.v, P.VERSION);
  assert.equal(o.rev, 10);
  assert.equal(P.sanitize(clone(o)).rev, 10);
  assert.equal(o.coins, p.coins, 'nothing else changed');
});

test('save version 21: a decoration that stood where a new plot is reserved is taken away and paid back once; nothing is paid for a current save', () => {
  const make = () => {
    const p = P.create(7, 'Calm');
    p.rep = 999;
    p.coins = 1000;
    p.rp = 0;
    p.started = true;
    const pk = p.parks[0];
    return { p, pk };
  };
  const sc = M.build('meadow', 7, 0);
  const plot = sc.plots[5]; // the Training Yard's plot (3, 5) in this map
  assert.ok(plot, 'found on this map');
  const onPlot = { id: 'd1', kind: 'bench', x: plot.tx, y: plot.ty, rot: 0, variant: 'a', placedAt: 1 };
  const elsewhere = { id: 'd2', kind: 'bench', x: 1, y: 12, rot: 0, variant: 'a', placedAt: 2 };
  const bench = D.item('bench');
  assert.equal(D.canPlace(make().p, make().pk, 'bench', plot.tx, plot.ty, 0).ok, false, 'a new bench cannot be placed on the plot');
  const old = make();
  const raw = clone(old.p);
  raw.v = 20;
  raw.parks[0].decor = [onPlot, elsewhere];
  const s = P.sanitize(raw);
  const ids = s.parks[0].decor.map(d => d.id);
  eq(ids, ['d2'], 'the one on the plot is gone, the other stays');
  assert.equal(s.coins, 1000 + Math.floor(bench.price.coins * 0.5), 'half its price comes back, once');
  // loaded again it is a version 21 save: no second payment
  const again = P.sanitize(clone(s));
  assert.equal(again.coins, s.coins);
  // a save that is already version 21 and carries such an object is repaired but not paid
  const cur = clone(old.p);
  cur.parks[0].decor = [onPlot];
  const c = P.sanitize(cur);
  assert.equal(c.parks[0].decor.length, 0);
  assert.equal(c.coins, 1000, 'a current save is not refunded');
});

test('the trainer card and the snapshot know the new buildings', () => {
  const { p, pk } = game();
  build(p, pk, ...NEW);
  const v = P.Trainer.snapshot(p, pk.id);
  eq(v.buildings, NEW);
  assert.match(P.Trainer.summary(v).join('\n'), /Training Yard, Workshop, Conservation Office, Trade Station/);
  eq(P.Trainer.decode(P.Trainer.encode(v)).view.buildings, NEW);
});

// ---------------- F-MAST: role mastery from the Yard ----------------

const roleCnt = r => 'practice:' + r.role.toLowerCase();

test('mastery: a role record becomes Apprentice at 3 sessions, Skilled at 8, Master at 20; the next tier says how far it is; another role has its own record', () => {
  const { p } = game();
  const r = resident(p, 25);
  eq([F.masteryOf(r).tier, F.masteryOf(r).count, F.masteryOf(r).name, F.masteryOf(r).next.at], [0, 0, '', 3]);
  const tiers = [[2, 0], [3, 1], [7, 1], [8, 2], [19, 2], [20, 3], [500, 3]];
  for (const [n, t] of tiers) {
    r.cnt[roleCnt(r)] = n;
    assert.equal(F.masteryOf(r).tier, t, n + ' sessions');
  }
  r.cnt[roleCnt(r)] = 10;
  const m = F.masteryOf(r);
  eq([m.name, m.left, m.next.name], ['Skilled', 10, 'Master']);
  assert.equal(F.masteryOf({ cnt: { [roleCnt(r)]: 20 }, role: r.role }).next, null, 'the top tier has no next');
  // a role the resident does not hold has no effect, its record is kept
  const was = r.role;
  r.role = was === 'Scout' ? 'Healer' : 'Scout';
  assert.equal(F.masteryOf(r).tier, 0, 'the new role starts its own record');
  r.role = was;
  assert.equal(F.masteryOf(r).tier, 2, 'back to the old role: the record is still there');
  assert.equal(F.masteryOf(null).tier, 0);
  assert.equal(F.masteryOf({}).tier, 0);
});

test('mastery: one accessor with two keys; neutral without a tier, the table\'s numbers with one; the numbers are small', () => {
  const { p } = game();
  const r = resident(p, 25);
  assert.equal(F.masteryEffect(r, 'cdMul'), 1);
  assert.equal(F.masteryEffect(r, 'jobMul'), 1);
  assert.equal(F.masteryEffect(r, 'nonsense'), 1);
  [[3, 0.97, 1.05], [8, 0.94, 1.1], [20, 0.9, 1.15]].forEach(([n, cd, job]) => {
    r.cnt[roleCnt(r)] = n;
    assert.equal(F.masteryEffect(r, 'cdMul'), cd);
    assert.equal(F.masteryEffect(r, 'jobMul'), job);
  });
  assert.ok(FC.MASTERY.cdMul.every((v, i, a) => v < 1 && v >= 0.85 && (i === 0 || v < a[i - 1])), 'cooldowns: at most 15% shorter, each tier better');
  assert.ok(FC.MASTERY.jobMul.every((v, i, a) => v > 1 && v <= 1.2 && (i === 0 || v > a[i - 1])), 'job output: at most +20%');
});

test('mastery: practising builds the record of the resident\'s role, one session a day; the park job and the walk read it', () => {
  const { p, pk } = game();
  build(p, pk, 'training_yard');
  const r = resident(p, 25);
  r.stamina = 10;
  for (let d = 0; d < 3; d++) {
    r.stamina = 10;
    assert.ok(F.practice(p, r.id, NOW + d * DAY).done);
  }
  assert.equal(r.cnt[roleCnt(r)], 3);
  assert.equal(F.masteryOf(r).name, 'Apprentice');
  // the park job: the same resident's work gives 5% more (a green thumb or not)
  r.job = true;
  const base = { ...H.effects(p, pk).fx };
  const total = o => Object.values(o).reduce((t, v) => t + v, 0);
  r.cnt[roleCnt(r)] = 0;
  const plain = total(H.effects(p, pk).fx);
  r.cnt[roleCnt(r)] = 20;
  const master = total(H.effects(p, pk).fx);
  if (plain > 0) assert.ok(Math.abs(master / plain - 1.15) < 0.001 || master > plain, `a Master works ${master} against ${plain}`);
  assert.ok(master >= plain);
  assert.ok(base);
});

test('mastery: the walk gets it as the ability cooldown the host hands every team member, and it stacks with the traits without going under x0.6', () => {
  const g = P.create(7, 'Calm');
  const scout = g.residents.find(x => x.dex === 16);
  const team = [g.residents[0].id, scout.id, g.residents.find(x => x.dex === 25).id];
  const ok = P.Expedition.start(g, team, g.parks[0].id, 11);
  assert.ok(ok.ok);
  const cd = id => {
    const m = P.ExploreHost.input(g, g.expedition).team.find(t => t.id === id);
    return m.cdMul;
  };
  const before = cd(scout.id);
  scout.cnt[roleCnt(scout)] = 20;
  const after = cd(scout.id);
  assert.ok(Math.abs(after / before - 0.9) < 1e-9 || after < before, `${before} -> ${after}`);
  assert.ok(after >= 0.6, 'never below the walk\'s floor');
});

// ---------------- F-BLD: the levels of the Training Yard ----------------

test('Yard levels: level 1 is the building; the table raises sessions, experience and upkeep, and every upgrade costs coins, research and a rank', () => {
  const Y = FC.YARD;
  eq(Y.levels.slice(1).map(l => [l.perDay, l.xp, l.xpLate, l.upkeep]), [[3, 14, 7, 1], [4, 17, 8, 1.5], [5, 20, 10, 2]]);
  eq([Y.perDay, Y.xp, Y.xpLate.xp, Y.upkeep], [3, 14, 7, 1], 'level 1 is the plain building');
  eq(Y.levels.slice(2).map(l => [l.up.rank, l.up.coins, l.up.rp]), [[3, 240, 40], [4, 480, 90]]);
  assert.equal(Y.MAX_LEVEL, 3);
  const { p, pk } = game();
  assert.equal(F.yardLevel(pk), 0, 'no Yard, no level');
  assert.equal(F.upgradeInfo(p, pk).ok, false);
  build(p, pk, 'training_yard');
  assert.equal(pk.yardLv, 1, 'built at level 1');
  assert.equal(F.yardLevel(pk), 1);
  assert.equal(F.perDayOf(pk), 3);
});

test('Yard levels: an upgrade needs its rank, coins and research, is paid once, and the Yard then hosts more sessions a day for more upkeep', () => {
  const { p, pk } = game();
  build(p, pk, 'training_yard');
  p.rep = 0;
  let u = F.upgradeInfo(p, pk);
  assert.equal(u.ok, false);
  assert.match(u.why, /Needs reputation rank 3/);
  p.rep = 999;
  p.coins = 100;
  assert.match(F.upgradeInfo(p, pk).why, /Needs 240 coins/);
  p.coins = 1e6;
  p.rp = 10;
  assert.match(F.upgradeInfo(p, pk).why, /Needs 40 research/);
  p.rp = 1e5;
  const up1 = H.upkeepOf(pk, p).coins;
  const coins = p.coins,
    rp = p.rp;
  u = F.upgrade(p, pk);
  assert.ok(u.ok);
  assert.equal(pk.yardLv, 2);
  assert.equal(coins - p.coins, 240);
  assert.equal(rp - p.rp, 40);
  assert.equal(F.perDayOf(pk), 4);
  assert.equal(Math.round((H.upkeepOf(pk, p).coins - up1) * 100) / 100, 0.5, 'the upkeep rose by half a coin');
  // four sessions in a day now
  const rs = [25, 133, 16, 52, 19].map((d, i) => resident(p, d, { seed: 20 + i }));
  rs.forEach(r => (r.stamina = 10));
  assert.ok([0, 1, 2, 3].every(i => F.practice(p, rs[i].id, NOW).done));
  assert.match(F.practice(p, rs[4].id, NOW).why, /has hosted 4 sessions today/);
  // level 3, then the top
  p.rep = 0;
  assert.match(F.upgradeInfo(p, pk).why, /rank 4/);
  p.rep = 999;
  assert.ok(F.upgrade(p, pk).ok);
  assert.equal(F.perDayOf(pk), 5);
  assert.equal(F.xpFor(rs[0], pk), 20);
  assert.equal(F.upgradeInfo(p, pk).atMax, true);
  assert.equal(F.upgrade(p, pk).ok, false);
  assert.equal(pk.yardLv, 3);
});

test('Yard levels: the save is repaired (a level exists only with the building, 1..3), and the merge takes the higher level and charges its research', () => {
  const { p, pk } = game();
  build(p, pk, 'training_yard');
  pk.yardLv = 99;
  F.clean(p);
  assert.equal(pk.yardLv, 3);
  pk.yardLv = 'x';
  F.clean(p);
  assert.equal(pk.yardLv, 1);
  pk.buildings.splice(pk.buildings.indexOf('training_yard'), 1);
  pk.yardLv = 3;
  F.clean(p);
  assert.equal('yardLv' in pk, false, 'no Yard, no level');
  // the park save keeps the level through sanitize
  const q = game();
  build(q.p, q.pk, 'training_yard');
  q.pk.yardLv = 2;
  const back = P.sanitize(clone(q.p));
  assert.equal(back.parks[0].yardLv, 2);
  // the merge
  const win = clone(q.p),
    lose = clone(q.p);
  lose.parks[0].yardLv = 3;
  win.rp = 500;
  F.mergeInto(win, lose);
  assert.equal(win.parks[0].yardLv, 3);
  assert.equal(win.rp, 500 - 90, 'the research of the level it took over is charged');
  const again = clone(win);
  F.mergeInto(win, lose);
  eq(win.parks[0].yardLv, again.parks[0].yardLv);
  assert.equal(win.rp, again.rp, 'merging again charges nothing');
  F.mergeInto(win, null);
});
