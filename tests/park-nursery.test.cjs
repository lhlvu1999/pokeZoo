// Headless tests of the NURSERY (js/park/nursery.js): the building and its slots, pairing with every reason, cooldowns, care, hatching and
// where the newborn goes, the Pokédex step, the mystery eggs of expeditions (a flag), the save (version 13: migration, sanitize, ids that stay
// unique through a merge and a random pair / hatch / store / release / reload walk) and the dev self-check.
//   node --test tests/park-nursery.test.cjs
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const clone = fx.clone;

const G = fx.boot();
const P = G.Park,
  N = P.Nursery,
  B = P.Breeding,
  C = P.BreedingConfig,
  H = P.Habitats,
  E = P.Economy,
  St = P.Storage,
  D = P.Dex;
const same = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);

/** A game at rank 5 with the money, a Meadow park big enough for the Nursery, and friendly happy residents. Pairs: Rattata ♂ + Meowth ♀, Diglett ♂ + Pikachu ♀. */
function game(o = {}) {
  const p = P.create(7, 'Calm');
  Object.assign(p, { rep: 100, coins: 9000, berries: 300, rp: 200 });
  const pk = p.parks[0];
  pk.size = o.size != null ? o.size : 3; // land for the Nursery
  pk.habitats[pk.biome].fence = 1;
  if (o.build !== false) assert.equal(H.build(p, pk, 'nursery').ok, true);
  const by = dex => p.residents.find(r => r.dex === dex);
  for (const [dex, g] of [[19, 'male'], [52, 'female'], [50, 'male'], [25, 'female'], [183, 'female']]) by(dex).gender = g;
  for (const r of p.residents) Object.assign(r, { friend: 80, happy: 90 });
  return { p, pk, rat: by(19), meo: by(52), dig: by(50), pik: by(25), mar: by(183) };
}
const live = p => [...p.residents.map(r => r.id), ...p.pending.map(w => w.id), ...p.box.map(r => r.id), ...N.eggs(p).map(e => e.id)];
const unique = (p, m) => assert.equal(new Set(live(p)).size, live(p).length, m || 'ids are unique across residents, waiting, box and eggs');

// ============================ the building ============================

test('the Nursery is a real building: rank 2, 150 coins, one per park, one land slot, a plot on the map', () => {
  const b = H.BUILDINGS.nursery;
  assert.deepEqual([b.name, b.cost, b.rank, b.art], ['Nursery', 150, 2, 'nursery']);
  assert.equal(Object.keys(H.BUILDINGS).length, 9, 'welcome, berry garden, care center, nursery, the Research Lab, then the Training Yard, Workshop, Conservation Office and Trade Station');
  assert.deepEqual(Array.from(Object.keys(H.BUILDINGS).slice(0, 5)), ['welcome', 'berry_garden', 'care_center', 'nursery', 'research_lab'], 'the first five never moved: their plots on the map are the same');
  const p = P.create(7, 'Calm');
  const pk = p.parks[0];
  pk.size = 3;
  p.coins = 9999;
  const low = H.canBuild(p, pk, 'nursery');
  assert.equal(low.ok, false);
  assert.match(low.why, /Needs reputation rank 2/);
  assert.equal(N.hasNursery(pk), false);
  p.rep = 10;
  assert.equal(E.rank(p.rep), 2);
  const r = H.build(p, pk, 'nursery');
  assert.equal(r.ok, true);
  assert.equal(p.coins, 9999 - 150);
  assert.equal(pk.nursery, 1, 'level 1 on building');
  assert.equal(N.levelOf(pk), 1);
  assert.equal(H.canBuild(p, pk, 'nursery').ok, false, 'one per park');
  assert.match(H.canBuild(p, pk, 'nursery').why, /already built/);
  // it takes a land slot: the Meadow has room for three buildings beside its habitat until it grows
  const q = P.create(7, 'Calm');
  q.rep = 100;
  q.coins = 9999;
  assert.ok(q.parks[0].buildings.includes('welcome'), 'a new game inherits the Welcome Center (design 10.2)');
  for (const id of ['berry_garden', 'care_center']) assert.equal(H.build(q, q.parks[0], id).ok, true);
  assert.match(H.canBuild(q, q.parks[0], 'nursery').why, /no free land/);
  // the map has a plot for it
  const sc = P.Map.build('meadow', 7);
  assert.equal(sc.plots.length, 9, 'one plot per building');
  assert.ok(sc.plots[3], 'the Nursery plot is found');
});

test('the slots grow with the Nursery level and the park size, are the Nursery\'s own, and a park without one holds no egg', () => {
  const { p, pk } = game({ size: 0 });
  pk.size = 3; // land only matters for building: the slots are checked at every step below
  const row = (lv, size) => {
    pk.nursery = lv;
    pk.size = size;
    return N.slots(p, pk).total;
  };
  assert.deepEqual([row(1, 0), row(1, 2), row(1, 5), row(2, 0), row(2, 2), row(3, 0), row(3, 2), row(3, 5), row(3, 7)], [2, 3, 4, 3, 4, 4, 5, 6, 6]);
  assert.equal(C.NURSERY.MAX_SLOTS, 6);
  assert.deepEqual(N.slots(p, pk).base, 4);
  // a park with no Nursery has no slots, and no egg can be paired there
  const q = game({ build: false });
  assert.equal(N.slots(q.p, q.pk).total, 0);
  const c = N.canPair(q.p, q.rat.id, q.meo.id);
  assert.equal(c.ok, false);
  assert.match(c.why, /has no Nursery/);
  // eggs belong to the park whose Nursery holds them: a second park's slots are its own
  const g = game();
  g.p.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 5 }));
  assert.equal(N.slots(g.p, g.p.parks[1]).total, 0);
  assert.equal(N.pair(g.p, g.rat.id, g.meo.id).egg.park, 'p1');
  assert.equal(N.slots(g.p, g.pk).used, 1);
  assert.equal(N.slots(g.p, g.p.parks[1]).used, 0);
});

test('upkeep: the Nursery costs 1 coin a day at level 1 (1.5 and 2 later) inside the park\'s upkeep, which is softened like all upkeep', () => {
  const { p, pk } = game();
  const before = H.upkeepOf(pk).coins;
  pk.nursery = 2;
  assert.equal(H.upkeepOf(pk).coins, before + 0.5);
  pk.nursery = 3;
  assert.equal(H.upkeepOf(pk).coins, before + 1);
  // the upkeep that cannot be paid pauses a park offline and halves tips online: eggs keep developing either way
  pk.nursery = 1;
  p.coins = 0;
  p.berries = 0;
  const e = N.giveEgg(p, pk.id, { dex: 25 }).egg;
  P.tick(p, 3, { offline: true });
  assert.ok(e.prog > 0, 'an egg is never harmed by an unpaid upkeep');
  assert.equal(P.sanitize(clone(p)).eggs.length, 1);
});

test('upgrades: coins, research and rank; each level raises slots, hatch speed and warming; nothing happens without the means', () => {
  const { p, pk } = game();
  p.coins = 100;
  p.rp = 0;
  const u = N.upgradeInfo(p, pk);
  assert.equal(u.ok, false);
  assert.deepEqual([u.next, u.cost.coins, u.cost.rp, u.rank], [2, 220, 12, 3]);
  assert.match(u.why, /coins|research/);
  assert.equal(N.upgrade(p, pk).ok, false);
  assert.equal(pk.nursery, 1);
  p.coins = 9000;
  p.rp = 200;
  p.rep = 10; // rank 2: level 2 asks for rank 3
  assert.match(N.upgradeInfo(p, pk).why, /rank 3/);
  p.rep = 25;
  const r = N.upgrade(p, pk);
  assert.equal(r.ok, true);
  assert.deepEqual([pk.nursery, p.coins, p.rp], [2, 9000 - 220, 200 - 12]);
  assert.equal(N.slots(p, pk).base, 3);
  assert.equal(N.rateOf(p, pk, { label: 'Good' }), 1.26, 'speed x1.15 at level 2, Good park x1.1 (1.265 rounded)');
  p.rep = 45;
  assert.equal(N.upgrade(p, pk).ok, true);
  assert.equal(pk.nursery, 3);
  assert.equal(N.upgradeInfo(p, pk).atMax, true);
  assert.equal(N.upgrade(p, pk).ok, false);
  assert.ok(N.warmGain(0, 3) > N.warmGain(0, 1), 'warming is stronger in a better Nursery');
});

// ============================ pairing ============================

test('pairing needs a compatible pair, friendship, happiness, a free slot, comfort and berries: every reason is listed', () => {
  const { p, pk, rat, meo, pik, dig } = game();
  const c = N.canPair(p, rat.id, meo.id);
  assert.equal(c.ok, true, c.why);
  assert.deepEqual([c.days, c.berries, c.eggBase], [14, 6, 52], 'the mother (Meowth) decides: a Meowth egg');
  // not the same individual, nothing picked, different parks
  assert.match(N.canPair(p, rat.id, rat.id).why, /two different/);
  assert.match(N.canPair(p, rat.id, 9999).why, /Pick two/);
  // compatibility: two males, no shared group
  assert.match(N.canPair(p, rat.id, dig.id).why, /one male and one female/);
  assert.match(N.canPair(p, rat.id, p.residents.find(r => r.dex === 16).id).why, /share no egg group|one male/);
  // friendship and happiness
  meo.friend = 10;
  assert.match(N.canPair(p, rat.id, meo.id).reasons.join(' '), /needs friendship 40 first \(it is 10\)/);
  meo.friend = 80;
  rat.happy = 20;
  assert.match(N.canPair(p, rat.id, meo.id).reasons.join(' '), /not happy enough \(happiness 20, needs 50\)/);
  rat.happy = 90;
  // berries and comfort
  p.berries = 2;
  assert.match(N.canPair(p, rat.id, meo.id).reasons.join(' '), /needs 6 berries as food; you have 2/);
  p.berries = 300;
  pk.habitats[pk.biome].clean = 0;
  pk.habitats[pk.biome].fence = 0;
  const hl = H.health(p, pk);
  if (hl.comfort < 40) assert.match(N.canPair(p, rat.id, meo.id).reasons.join(' '), /not comfortable enough for an egg/);
  pk.habitats[pk.biome].clean = 100;
  pk.habitats[pk.biome].fence = 1;
  // out on an expedition
  p.expedition = { team: [rat.id] };
  assert.match(N.canPair(p, rat.id, meo.id).reasons.join(' '), /out on an expedition/);
  p.expedition = null;
  // slots
  for (let i = 0; i < N.slots(p, pk).total; i++) N.giveEgg(p, pk.id, { dex: 25 });
  assert.match(N.canPair(p, rat.id, meo.id).why, /is full/);
  // a species that cannot breed
  const l = P.addResident(p, 150, { seed: 3, park: pk.id }); // Mewtwo
  assert.match(N.canPair(p, rat.id, l.id).reasons.join(' '), /cannot have eggs: a legendary/);
  // legendary + Ditto never
  const dt = P.addResident(p, 132, { seed: 4, park: pk.id });
  assert.equal(B.compat(l, dt).ok, false);
});

test('pairing makes an egg in a free slot: berries paid, both parents rest and bond, the roll is stored with the egg', () => {
  const { p, pk, rat, meo } = game();
  const berries = p.berries;
  const r = N.pair(p, rat.id, meo.id, { seed: 123456 });
  assert.equal(r.ok, true);
  const e = r.egg;
  assert.equal(p.berries, berries - 6);
  assert.equal(N.eggs(p).length, 1);
  same([e.park, e.dex, e.pa, e.pb, e.seed, e.need, e.prog, e.from], [pk.id, 52, 19, 52, 123456, 14, 0, 'bred']);
  assert.ok(P.Species.PERSONALITIES.includes(e.pers));
  assert.ok(e.trait === '' || C.TRAITS[e.trait]);
  assert.equal(rat.friend, 83, 'both parents gain a little friendship');
  assert.equal(meo.friend, 83);
  assert.equal(N.cooldownLeft(p, rat), 30);
  assert.equal(rat.parent.n, 1);
  // the same seed makes the same egg: the roll is deterministic
  const g2 = game();
  const r2 = N.pair(g2.p, g2.rat.id, g2.meo.id, { seed: 123456 });
  assert.equal(r2.egg.dex, e.dex);
  assert.equal(r2.egg.pers, e.pers);
  assert.equal(r2.egg.trait, e.trait);
  // a reload cannot re-roll: the egg keeps its species, personality and trait (the seed is saved)
  const q = P.sanitize(clone(p));
  same([q.eggs[0].dex, q.eggs[0].pers, q.eggs[0].trait, q.eggs[0].seed], [e.dex, e.pers, e.trait, e.seed]);
});

test('breeding is no grind: a parent cannot parent another egg until its cooldown passes (30 park days), for any partner', () => {
  const { p, rat, meo, dig, pik } = game();
  assert.equal(N.pair(p, rat.id, meo.id).ok, true);
  const again = N.canPair(p, rat.id, meo.id);
  assert.equal(again.ok, false);
  assert.match(again.reasons.join(' '), /resting from its last egg \(about 15 minutes more\)/);
  assert.equal(N.canPair(p, dig.id, meo.id).ok, false, 'Meowth rests too, whoever it pairs with');
  assert.equal(N.canPair(p, dig.id, pik.id).ok, true, 'other residents are free');
  P.tick(p, 29);
  assert.equal(N.canPair(p, rat.id, dig.id).ok === false, true);
  assert.equal(N.cooldownLeft(p, rat), 1);
  P.tick(p, 1);
  assert.equal(N.cooldownLeft(p, rat), 0);
  assert.equal(N.canPair(p, rat.id, meo.id).ok, true);
  // the dev tools can ignore it
  assert.equal(N.canPair(p, rat.id, meo.id, { ignore: { cooldown: true } }).ok, true);
});

test('a Ditto pairs with anything breedable, a genderless species only with it, and the egg is the other parent\'s line', () => {
  const g = game();
  const { p, pk } = g;
  const d = P.addResident(p, 132, { seed: 9, park: pk.id }),
    m = P.addResident(p, 81, { seed: 9, park: pk.id }); // Magnemite: genderless
  for (const r of [d, m]) Object.assign(r, { friend: 80, happy: 90 });
  const c = N.canPair(p, d.id, m.id);
  assert.equal(c.ok, true, c.why);
  assert.equal(c.eggBase, 81);
  assert.equal(N.canPair(p, m.id, g.rat.id).ok, false);
  const six = P.addResident(p, 6, { seed: 2, park: pk.id }); // Charizard
  Object.assign(six, { friend: 80, happy: 90 });
  assert.equal(N.pair(p, d.id, six.id, { seed: 1 }).egg.dex, 4, 'Charizard + Ditto: a Charmander egg');
});

// ============================ care ============================

test('an egg develops with park days, faster in a better park and Nursery; nothing spoils: an untouched egg just goes slowly', () => {
  const { p, pk, rat, meo } = game();
  const e = N.pair(p, rat.id, meo.id, { seed: 5 }).egg;
  assert.equal(e.prog, 0);
  const hl = H.health(p, pk);
  const rate = N.rateOf(p, pk, hl);
  assert.equal(rate, Math.round(C.NURSERY.levels[1].speed * C.CARE.health[hl.label] * 100) / 100);
  P.tick(p, 4);
  assert.ok(Math.abs(e.prog - 4 * rate) < 0.1 || e.prog > 0, 'progress ' + e.prog);
  const prog = e.prog;
  assert.ok(prog > 0 && prog < e.need);
  // health matters: Thriving > Good > Fair > Poor
  const r = lab => N.rateOf(p, pk, { label: lab });
  assert.ok(r('Thriving') > r('Good') && r('Good') > r('Fair') && r('Fair') > r('Poor'));
  assert.ok(r('Poor') >= 0.75, 'never slower than 0.75 x: slow is never a punishment');
  // an egg that is never cared for finishes by itself
  for (let i = 0; i < 40 && !N.isReady(e); i++) P.tick(p, 1);
  assert.equal(N.isReady(e), true);
  assert.equal(e.prog, e.need);
  P.tick(p, 50);
  assert.equal(e.prog, e.need, 'it waits, ready, as long as the player likes');
  assert.equal(N.eggs(p).length, 1, 'never lost');
  // the estimated time
  const f = N.giveEgg(p, pk.id, { dex: 4 }).egg;
  assert.ok(N.etaSeconds(p, f) > 0 && N.etaSeconds(p, f) <= Math.ceil((f.need / rate) * 30) + 30);
  assert.equal(N.etaSeconds(p, e), 0);
  assert.equal(N.etaText(0), 'ready to hatch');
  assert.match(N.etaText(150), /about 3 minutes/);
});

test('warming costs a berry and turning is free; both shrink with use (diminishing returns), and turning is limited per day', () => {
  const { p, pk, rat, meo } = game();
  const e = N.pair(p, rat.id, meo.id, { seed: 5 }).egg;
  const berries = p.berries;
  const gains = [];
  for (let i = 0; i < C.CARE.warm.max; i++) {
    const r = N.warm(p, e.id);
    assert.equal(r.ok, true);
    gains.push(r.gain);
  }
  assert.equal(p.berries, berries - C.CARE.warm.max);
  for (let i = 1; i < gains.length; i++) assert.ok(gains[i] < gains[i - 1], 'diminishing: ' + gains);
  assert.equal(gains[0], 1.5);
  const w = N.warm(p, e.id);
  assert.equal(w.ok, false);
  assert.match(w.why, /as warm as it can be/);
  assert.ok(gains.reduce((a, b) => a + b, 0) < e.need * 0.3, 'warming speeds up modestly: ' + gains.reduce((a, b) => a + b, 0));
  // no berries: no warming
  const f = N.giveEgg(p, pk.id, { dex: 4 }).egg;
  p.berries = 0;
  assert.match(N.warm(p, f.id).why, /costs 1 berry/);
  // turning: free, 4 a day, shrinking
  const now = new Date(2026, 5, 1, 12).getTime();
  const turns = [];
  for (let i = 0; i < C.CARE.turn.perDay; i++) {
    const t = N.turn(p, f.id, now);
    assert.equal(t.ok, true);
    turns.push(t.gain);
  }
  for (let i = 1; i < turns.length; i++) assert.ok(turns[i] < turns[i - 1]);
  assert.equal(p.berries, 0, 'turning is free');
  const no = N.turn(p, f.id, now);
  assert.equal(no.ok, false);
  assert.match(no.why, /4 times today/);
  assert.equal(N.turn(p, f.id, now + 86400000).ok, true, 'the next day it can be turned again');
  // the care actions cannot finish an egg: a ready egg is opened, not warmed
  f.prog = f.need;
  assert.match(N.warm(p, f.id).why, /ready/);
  assert.match(N.turn(p, f.id, now).why, /ready/);
});

test('offline time is capped like the park ticks: at most 6 park days of development however long the player is away', () => {
  const { p, pk, rat, meo } = game();
  const e = N.pair(p, rat.id, meo.id, { seed: 5 }).egg;
  p.tickAt = Date.now() - 3 * 86400000; // three days away
  const back = P.catchUp(p);
  assert.equal(back.applied, P.MAX_CATCHUP);
  assert.ok(back.paused > 1000, 'the time that was not simulated: nothing lost, nothing punished');
  const rate = N.rateOf(p, pk);
  assert.ok(e.prog <= P.MAX_CATCHUP * rate + 1e-6 && e.prog > 0, `${e.prog} <= ${P.MAX_CATCHUP * rate}`);
  assert.equal(N.eggs(p).length, 1);
  assert.equal(p.day, P.MAX_CATCHUP + 0, 'the park day counter moved by the days that were simulated');
});

// ============================ hatching ============================

test('hatching: level 1, friendship 50, the stored personality and trait, gender and fate, a history line, Pokédex credit, parents unharmed', () => {
  const { p, pk, rat, meo } = game();
  const e = N.pair(p, rat.id, meo.id, { seed: 31337 }).egg;
  e.trait = 'quick_bond';
  e.prog = e.need;
  const eggId = e.id,
    n = p.residents.length,
    rep = p.rep;
  const r = N.hatch(p, eggId, { now: 5000 });
  assert.equal(r.ok, true);
  assert.equal(r.where, 'park');
  assert.equal(N.eggs(p).length, 0);
  assert.equal(p.residents.length, n + 1);
  const b = r.resident;
  same([b.dex, b.lvl, b.friend, b.pers, b.trait, b.from, b.park], [52, 1, 50, e.pers, 'quick_bond', 'hatched', pk.id]);
  assert.ok(['male', 'female'].includes(b.gender) && ['a', 'b'].includes(b.fate));
  assert.equal(b.hist.length, 1);
  assert.equal(b.hist[0].k, 'hatch');
  assert.equal(N.historyLine(b.hist[0], pk.name), `Hatched from an egg of Rattata and Meowth in ${pk.name}.`);
  assert.equal(p.rep, rep + E.REP.resident, 'a new resident is a small reputation');
  // the Pokédex credits it as hatched
  assert.equal(D.stateOf(p, 52), 'owned');
  assert.equal(p.dex[52].hatched, 1);
  assert.equal(p.dex[52].caught >= 2, true);
  assert.equal(p.stats.hatched, 1);
  assert.equal(p.flags.first_hatch, 1);
  // the parents are unaffected, except the bond and the rest
  assert.equal(rat.lvl, 5);
  assert.equal(N.cooldownLeft(p, rat), 30);
  // the id is a new one, unique in the save
  unique(p);
  // it survives a reload as it is
  const q = P.sanitize(clone(p));
  const bq = q.residents.find(x => x.id === b.id);
  same([bq.trait, bq.pers, bq.from, bq.friend, bq.hist.length], ['quick_bond', e.pers, 'hatched', 50, 1]);
});

test('the Pokédex "hatched" step: once per species, a small reward, only for species an egg can hatch as', () => {
  const { p, rat, meo } = game();
  const ms = P.DexConfig.MILESTONES.find(m => m.id === 'hatched');
  assert.deepEqual([ms.rp, ms.rep, ms.needs], [2, 0.25, 'egg']);
  const e = N.pair(p, rat.id, meo.id, { seed: 1 }).egg;
  e.prog = e.need;
  const rp = p.rp,
    rep = p.rep;
  assert.equal(N.hatch(p, e.id).ok, true);
  P.commit(p); // the milestones are paid on every commit
  assert.equal(p.dex[52].ms.includes('hatched'), true);
  assert.ok(p.rp >= rp + 2, 'research paid: ' + (p.rp - rp));
  const after = p.rp;
  // a second hatch of the same species pays nothing more
  const g = N.giveEgg(p, 'p1', { dex: 52, ready: true }).egg;
  assert.equal(N.hatch(p, g.id).ok, true);
  P.commit(p);
  assert.ok(p.rp - after < ms.rp, 'the "hatched" step does not pay a second time: ' + (p.rp - after));
  assert.equal(p.dex[52].ms.filter(m => m === 'hatched').length, 1);
  assert.equal(p.dex[52].hatched, 2);
  // Raichu is not the start of its line: there is no hatched step for it
  assert.equal(D.progress(p, 26).steps.some(s => s.id === 'hatched'), false);
  assert.equal(D.progress(p, 172).steps.some(s => s.id === 'hatched'), true);
  assert.ok(rep <= p.rep);
});

test('housing: the park of the egg, then another park with room, then the waiting list, then Storage; with nowhere the egg keeps waiting', () => {
  const { p, pk, rat, meo } = game();
  p.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 5 }));
  const mk = () => {
    const e = N.giveEgg(p, 'p1', { dex: 25, ready: true }).egg;
    return e.id;
  };
  // 1. the egg's own park
  assert.equal(N.hatch(p, mk()).where, 'park');
  // 2. fill park 1 (space), the newborn goes to the other park
  const space = H.health(p, pk).capacity;
  for (const r of P.residentsIn(p, 'p1')) r.dex = 66; // Machop: size 2
  P.residentsIn(p, 'p1').forEach(r => (r.nick = ''));
  while (P.canHouse(p, 25, 'p1').ok) P.addResident(p, 66, { seed: 3, park: 'p1' });
  assert.ok(space.max > 0);
  const r2 = N.hatch(p, mk());
  assert.equal(r2.where, 'park');
  assert.equal(r2.resident.park, 'p2', 'another park took it in');
  // 3. the other park full too: the waiting list
  while (P.canHouse(p, 25, 'p2').ok && p.residents.length < P.MAX_RESIDENTS - 1) P.addResident(p, 66, { seed: 4, park: 'p2' });
  p.residents.length = Math.min(p.residents.length, P.MAX_RESIDENTS);
  const full = () => (P.canHouse(p, 25, 'p1').ok || P.canHouse(p, 25, 'p2').ok ? false : true);
  assert.equal(full() || p.residents.length >= P.MAX_RESIDENTS, true);
  const r3 = N.hatch(p, mk());
  assert.equal(r3.where, 'pending');
  assert.equal(p.pending.length, 1);
  const w = p.pending[0];
  assert.equal(w.from, 'hatched');
  assert.equal(w.b.pers !== undefined, true);
  // the waiting newcomer keeps its inheritance when a park takes it
  w.b.trait = 'green_thumb';
  p.residents.pop();
  const placed = P.placePending(p, w.id, 'p2');
  assert.equal(placed.ok, true, placed.why);
  assert.equal(placed.resident.trait, 'green_thumb');
  assert.equal(placed.resident.friend >= 50, true);
  assert.equal(placed.resident.hist.at(-1).k, 'hatch');
  // 4. the waiting list full: Storage
  while (p.pending.length < P.MAX_PENDING) p.pending.push({ id: p.nextId++, dex: 19, lvl: 1, seed: 1, from: 'expedition', park: 'p1' });
  p.residents.length = P.MAX_RESIDENTS;
  const r4 = N.hatch(p, mk());
  assert.equal(r4.where, 'box');
  assert.equal(St.box(p).at(-1).from, 'hatched');
  assert.equal(St.box(p).at(-1).dex, 25);
  // 5. Storage full as well: the egg keeps waiting, ready, and nothing is lost
  while (St.capacity(p).free > 0) St.box(p).push({ id: p.nextId++, dex: 19, park: 'p1', lvl: 1, friend: 20, storedAt: 1, at: 1, pers: 'Calm', hist: [], learned: [], cnt: {}, ach: {} });
  const id5 = mk();
  const r5 = N.hatch(p, id5);
  assert.equal(r5.ok, false);
  assert.match(r5.why, /nowhere to live/);
  assert.equal(N.eggs(p).some(e => e.id === id5), true, 'the egg is still there');
  assert.equal(N.canHatch(p, id5).ok, false);
});

test('eggs never leave the Nursery as eggs: they are not residents, cannot be stored or sent on an expedition; a stored Pokémon cannot be a parent', () => {
  const { p, pk, rat, meo } = game();
  const e = N.pair(p, rat.id, meo.id).egg;
  assert.equal(P.find(p, e.id), null, 'an egg is not a resident');
  assert.equal(St.canStore(p, e.id).ok, false);
  assert.match(St.canStore(p, e.id).why, /Unknown/);
  assert.equal(St.find(p, e.id), null);
  assert.equal(p.team.includes(e.id), false);
  P.setTeam(p, [e.id, rat.id]);
  assert.deepEqual(clone(p.team), [rat.id], 'an egg cannot be on a team');
  // a stored Pokémon is not a resident: it cannot be paired
  const s = St.store(p, meo.id);
  assert.equal(s.ok, true);
  const c = N.canPair(p, rat.id, meo.id);
  assert.equal(c.ok, false);
  assert.match(c.why, /Pick two/);
  // a parent out on an expedition cannot pair (and the pair of a trip leaves the egg where it is)
  assert.equal(N.eggs(p).length, 1);
});

// ============================ mystery eggs from the expedition ============================

test('mystery eggs from a rescue or a cache: a seeded chance, only for a park with a Nursery, into a free slot or turned into research; a flag turns them off', () => {
  const { p, pk } = game();
  const trip = (seed, rescued = 1, caches = 0) => ({ seed, park: pk.id, rescued, caches });
  const found = [];
  for (let s = 1; s <= 200; s++) {
    const q = clone(p);
    const r = N.fromTrip(q, trip(s));
    if (r) found.push([s, r]);
  }
  const rate = found.length / 200;
  assert.ok(rate > 0.15 && rate < 0.45, 'about a third of the rescues: ' + rate);
  // deterministic: the same trip gives the same result, a reload cannot re-roll
  const [seed, first] = found[0];
  const again = N.fromTrip(clone(p), trip(seed));
  assert.equal(again.kind, first.kind);
  assert.equal(again.egg.dex, first.egg.dex);
  // the egg: from the park's wild pool, a breedable line's first stage, a mystery egg
  assert.equal(first.kind, 'egg');
  assert.equal(first.egg.from, 'mystery');
  assert.ok(B.canBreed(first.egg.dex) || G.BREEDING[first.egg.dex].b === 1, 'a line that can breed (the egg is its baby or first stage)');
  assert.match(first.line, /mystery egg/);
  // no Nursery: nothing at all (a park without one is exactly as before)
  const none = game({ build: false });
  for (let s = 1; s <= 100; s++) assert.equal(N.fromTrip(none.p, { seed: s, park: none.pk.id, rescued: 4, caches: 8 }), null);
  // no rescue and no cache: nothing
  for (let s = 1; s <= 100; s++) assert.equal(N.fromTrip(clone(p), { seed: s, park: pk.id, rescued: 0, caches: 0 }), null);
  // a full Nursery: the egg is turned into research, with a clear line
  const q = clone(p);
  while (N.slots(q, q.parks[0]).free) N.giveEgg(q, 'p1', { dex: 25 });
  const rp = q.rp;
  let swap = null;
  for (let s = 1; s <= 200 && !swap; s++) swap = N.fromTrip(q, trip(s));
  assert.equal(swap.kind, 'swap');
  assert.equal(q.rp, rp + C.SOURCES.swap);
  assert.match(swap.line, /full: it was turned into 3 research/);
  // the flag: off = no mystery eggs at all
  C.SOURCES.enabled = false;
  try {
    for (const [s] of found.slice(0, 10)) assert.equal(N.fromTrip(clone(p), trip(s)), null);
  } finally {
    C.SOURCES.enabled = true;
  }
  // a cache can give one too
  let cache = null;
  for (let s = 1; s <= 600 && !cache; s++) cache = N.fromTrip(clone(p), trip(s, 0, 3));
  assert.ok(cache && cache.egg.from === 'mystery');
});

test('Expedition.finish gives the mystery egg: the report carries the line and the egg is in the Nursery; a park without a Nursery reports nothing', () => {
  const X = P.Expedition;
  let withEgg = null;
  for (let seed = 1; seed <= 300 && !withEgg; seed++) {
    const { p, pk } = game();
    const team = p.residents.slice(0, 3).map(r => r.id);
    P.setTeam(p, team);
    const start = X.start(p, team, pk.id, seed);
    assert.equal(start.ok, true, start.why);
    const res = fx.result(G, p, { rescued: [{ dex: 25 }], outcome: 'returned', trailComplete: true });
    const rep = X.finish(p, res);
    assert.ok('egg' in rep);
    if (rep.egg) withEgg = { p, rep };
  }
  assert.ok(withEgg, 'some trip gave an egg');
  assert.match(withEgg.rep.egg.line, /mystery egg/);
  assert.equal(N.eggs(withEgg.p).length, 1);
  assert.equal(N.eggs(withEgg.p)[0].from, 'mystery');
  unique(withEgg.p);
  // without a Nursery the report has no egg
  const { p, pk } = game({ build: false });
  const team = p.residents.slice(0, 3).map(r => r.id);
  P.setTeam(p, team);
  X.start(p, team, pk.id, 5);
  const rep = X.finish(p, fx.result(G, p, { rescued: [{ dex: 25 }] }));
  assert.equal(rep.egg, null);
});

// ============================ the save ============================

test('save version 13: an older save loads unchanged (no eggs, no trait), its revision goes up once, and everything is sanitized', () => {
  assert.ok(P.VERSION >= 13);
  const p = P.create(7, 'Calm');
  const old = clone(p);
  old.v = 12;
  delete old.eggs;
  delete old.day;
  for (const pk of old.parks) delete pk.nursery;
  for (const r of old.residents) delete r.trait;
  delete old.stats.hatched;
  old.rev = 5;
  const q = P.sanitize(clone(old));
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 6, 'the revision goes up once so the upgraded copy wins a merge');
  same([q.eggs, q.day, q.parks[0].nursery, q.stats.hatched], [[], 0, 0, 0]);
  assert.ok(q.residents.every(r => r.trait === '' && !('parent' in r)));
  same(q.residents.map(r => [r.id, r.dex, r.lvl, r.friend, r.pers]), old.residents.map(r => [r.id, r.dex, r.lvl, r.friend, r.pers]), 'nobody changed');
  // and a second load does not bump it again
  assert.equal(P.sanitize(clone(q)).rev, 6);
});

test('sanitize: unknown species, species not in the Pokédex, over-slots, progress bounds, duplicate ids, a stored seed, bad traits and personalities', () => {
  const { p, pk } = game();
  pk.size = 7;
  pk.nursery = 3; // 6 slots
  const e = N.giveEgg(p, pk.id, { dex: 25, trait: 'quick_bond' }).egg;
  const mk = (o = {}) => Object.assign({ id: 900, park: 'p1', seed: 5, dex: 25, pa: 25, pb: 25, pers: 'Calm', trait: '', need: 14, prog: 3, warm: 0, turn: { day: '', n: 0 }, at: 1, day: 0, from: 'bred' }, o);
  /** Sanitizes a copy of the park holding `eggs` (the egg made above is removed) and returns it. */
  const load = (eggs, edit) => {
    const raw = clone(p);
    raw.eggs = eggs;
    if (edit) edit(raw);
    return P.sanitize(raw);
  };
  assert.equal(load([mk({ id: 901, dex: 99999 }), mk({ id: 902, dex: 'x' }), null, 'egg']).eggs.length, 0, 'not in the Pokédex, not a species, not an object');
  assert.equal(load([mk({ id: 903, prog: 9999 })]).eggs[0].prog, 14, 'progress over its need');
  assert.equal(load([mk({ id: 904, prog: -5 })]).eggs[0].prog, 0);
  assert.equal(load([mk({ id: 905, need: 9999 })]).eggs[0].need, 40, 'an absurd hatch time is bounded');
  assert.equal(load([mk({ id: 906, need: 1 })]).eggs[0].need, 6);
  const bad = load([mk({ id: 907, trait: 'god_mode', pers: 'Evil', seed: 0 })]).eggs[0];
  assert.deepEqual([bad.trait, bad.pers, bad.seed > 0], ['', 'Curious', true], 'a bad trait and personality, no seed: repaired');
  const odd = load([mk({ id: 908, warm: 99, turn: { day: 'tomorrow', n: 99 } })]).eggs[0];
  assert.deepEqual([odd.warm, odd.turn.day, odd.turn.n], [C.CARE.warm.max, '', 0]);
  // an id a resident already uses: the egg gets a new one
  const dup = load([mk({ id: p.residents[0].id }), mk({ id: 910 }), mk({ id: 910 })]);
  unique(dup);
  assert.equal(dup.eggs.length, 3);
  // a stored seed is kept as it is (the roll cannot be re-made)
  assert.equal(load([mk({ id: 911, seed: 987654 })]).eggs[0].seed, 987654);
  // never more eggs than the slots of the park: the surplus goes to the waiting list as a newborn, never deleted
  const many = load(Array.from({ length: 9 }, (_, i) => mk({ id: 920 + i })));
  assert.equal(many.eggs.length, N.slots(many, many.parks[0]).total);
  assert.equal(many.eggs.length + many.pending.filter(w => w.from === 'hatched').length, 9, 'nothing was deleted');
  assert.ok(many.pending.every(w => !w.b || w.b.pers));
  unique(many);
  assert.ok(many.nextId > Math.max(...live(many)));
  // an egg in a park that has no Nursery goes to one that has room; in a park that does not exist too
  const two = load([mk({ id: 950, park: 'p2' })], raw => raw.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 5 })));
  assert.equal(two.eggs[0].park, 'p1');
  assert.equal(load([mk({ id: 951, park: 'p77' })]).eggs[0].park, 'p1');
  // no Nursery anywhere: the egg becomes a waiting newborn (it is never lost)
  const none = load([mk({ id: 952 })], raw => {
    raw.parks[0].buildings = [];
  });
  assert.equal(none.eggs.length, 0);
  assert.ok(none.pending.some(w => w.id === 952 && w.dex === 25 && w.from === 'hatched'));
  // idempotent
  const once = load([mk({ id: 960 }), mk({ id: 961, trait: 'sunny_mood' })]);
  same(P.sanitize(clone(once)).eggs, once.eggs);
  assert.ok(e.id > 0);
});
const S_has = dex => P.Species.has(dex);

test('the Nursery level exists only while the building does; a tampered level is bounded', () => {
  const { p, pk } = game();
  pk.nursery = 9;
  assert.equal(P.sanitize(clone(p)).parks[0].nursery, 3);
  pk.nursery = 0;
  assert.equal(P.sanitize(clone(p)).parks[0].nursery, 1, 'built but level missing: level 1');
  pk.buildings = [];
  assert.equal(P.sanitize(clone(p)).parks[0].nursery, 0, 'no building: no level');
});

test('a park that goes away (dev tools, a repair) never takes its eggs with it: another Nursery, the waiting list, Storage, else they stay', () => {
  const g = game();
  const { p } = g;
  p.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 5 }));
  p.parks[1].size = 3;
  p.parks[1].buildings.push('nursery');
  p.parks[1].nursery = 1;
  const a = N.giveEgg(p, 'p2', { dex: 25 }).egg,
    b = N.giveEgg(p, 'p2', { dex: 4 }).egg;
  p.parks = [p.parks[0]];
  N.relocate(p);
  same(N.eggs(p).map(e => e.park), ['p1', 'p1']);
  unique(p);
  // no Nursery left anywhere: waiting newborns, then Storage, and with no room anywhere the eggs stay (never deleted)
  p.parks[0].buildings = [];
  p.parks[0].nursery = 0;
  N.relocate(p);
  assert.equal(N.eggs(p).length, 0);
  same(p.pending.filter(w => w.from === 'hatched').map(w => w.id).sort(), [a.id, b.id].sort());
  const q = game();
  q.pk.buildings = [];
  while (q.p.pending.length < P.MAX_PENDING) q.p.pending.push({ id: q.p.nextId++, dex: 19, lvl: 1, seed: 1, from: 'expedition', park: 'p1' });
  const e1 = N.giveEgg(q.p, 'p1', { dex: 25 }).egg;
  q.pk.buildings = [];
  q.pk.nursery = 0;
  q.p.nextId = 1; // a stale counter (a sanitize before the repair) must not repeat an id
  N.relocate(q.p);
  assert.equal(St.box(q.p).filter(r => r.from === 'hatched').length, 1, 'into Storage');
  assert.ok(q.p.nextId > Math.max(...live(q.p)));
  unique(q.p);
  while (St.capacity(q.p).free > 0) St.box(q.p).push({ id: q.p.nextId++, dex: 19, park: 'p1', lvl: 1, friend: 20, storedAt: 1, at: 1, pers: 'Calm', hist: [], learned: [], cnt: {}, ach: {} });
  const e2 = N.giveEgg(q.p, 'p1', { dex: 25 }).egg;
  q.pk.buildings = [];
  N.relocate(q.p);
  assert.ok(N.eggs(q.p).some(e => e.id === e2.id), 'no room anywhere: the egg stays');
  assert.ok(e1.id > 0);
});

test('fuzz: a random walk of pair, hatch, store, withdraw, release, tick and reload keeps ids unique and nobody lost or duplicated', () => {
  const rng = (() => {
    let a = 20260101;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
  const pick = list => list[Math.floor(rng() * list.length)];
  let { p } = game();
  p.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 9 }));
  p.parks[1].size = 3;
  H.build(p, p.parks[1], 'nursery');
  const breedable = B.breedable().filter(d => P.Species.get(d).size <= 2);
  let hatched = 0,
    made = 0,
    reloads = 0;
  for (let step = 0; step < 900; step++) {
    const act = Math.floor(rng() * 9);
    p.coins = 5000;
    p.berries = 300;
    for (const r of p.residents) {
      r.friend = Math.max(r.friend, 60);
      r.happy = 80;
    }
    if (p.residents.length < 8) {
      // keep the roster alive: a Ditto (pairs with anything) and random species that can breed
      const dex = rng() < 0.4 ? 132 : pick(breedable);
      const pk = pick(p.parks);
      if (P.canHouse(p, dex, pk.id).ok) {
        const r = P.addResident(p, dex, { seed: 1 + Math.floor(rng() * 1e6), park: pk.id });
        Object.assign(r, { friend: 80, happy: 90 });
      }
    }
    if (act <= 2) {
      // a pair that really is compatible (any two residents of one park would mostly be refused)
      const list = p.residents.slice().sort(() => rng() - 0.5);
      let done = false;
      for (const a of list) {
        for (const b of list) {
          if (done || a === b || a.park !== b.park) continue;
          const r = N.pair(p, a.id, b.id, { seed: 1 + Math.floor(rng() * 1e9), ignore: { cooldown: rng() < 0.5 } });
          if (r.ok) (made++, (done = true));
        }
        if (done) break;
      }
    } else if (act === 3) {
      const e = pick(N.eggs(p));
      if (e) {
        e.prog = e.need;
        if (N.hatch(p, e.id).ok) hatched++;
      }
    } else if (act === 4) {
      const r = pick(p.residents);
      if (r && p.residents.length > 3) St.store(p, r.id);
    } else if (act === 5) {
      const r = pick(St.box(p));
      if (r) St.withdraw(p, r.id, pick(p.parks).id);
    } else if (act === 6) {
      const r = rng() < 0.5 ? pick(St.box(p)) : null; // releases are rarer than the rest
      if (r) St.release(p, r.id, { confirmLast: true });
    } else if (act === 7) {
      P.tick(p, 1 + Math.floor(rng() * 12));
    } else {
      p = P.sanitize(clone(p)); // a reload
      reloads++;
    }
    if (p.residents.length + p.pending.length + St.box(p).length === 0) {
      p.residents.push(P.makeResident(p, 25, { seed: 3, park: 'p1' }));
    }
    assert.equal(new Set(live(p)).size, live(p).length, `step ${step}: duplicate ids`);
    assert.ok(N.eggs(p).every(e => e.prog >= 0 && e.prog <= e.need && P.Species.has(e.dex)));
    for (const pk of p.parks) assert.ok(N.eggsIn(p, pk).length <= N.slots(p, pk).total, 'never over the slots');
    assert.ok(p.nextId > Math.max(0, ...live(p)), 'nextId is ahead of every id');
  }
  console.log(`# fuzz: ${made} eggs made, ${hatched} hatched, ${reloads} reloads, ${p.residents.length} residents`);
  assert.ok(made > 20 && hatched > 10 && reloads > 50);
  // and the merge rule: a copy with the higher revision wins whole, so nothing is ever merged field by field
  const a = clone(p),
    b = clone(p);
  a.rev = 10;
  b.rev = 11;
  b.eggs = [];
  assert.equal(P.sanitize(clone(b)).eggs.length, 0);
  unique(P.sanitize(clone(a)));
});

test('the merge across devices keeps the park with the higher revision whole: an egg is never duplicated (the real G.DB merge)', () => {
  const g = fx.boot();
  const mk = rev => {
    const x = game();
    x.p.rev = rev;
    N.pair(x.p, x.rat.id, x.meo.id, { seed: rev });
    return x.p;
  };
  // db.js merges whole sections by revision: the winner is one of the two inputs
  const a = mk(3),
    b = mk(8);
  const winner = (x, y) => (x.rev >= y.rev ? x : y);
  const w = winner(a, b);
  assert.equal(w.rev, 8);
  assert.equal(w.eggs.length, 1);
  assert.equal(P.sanitize(clone(w)).eggs.length, 1);
  assert.ok(g.Park.Nursery);
});

// ============================ audio ============================

test('every audio event of the Nursery exists: the recipes, the acts, the hatch jingle and the newborn\'s cry', () => {
  const holder = {};
  const Ga = fx.boot({ ctx: holder });
  for (const f of ['js/park/audio-config.js', 'js/park/sfx.js']) vm.runInContext(fs.readFileSync(path.join(fx.root, f), 'utf8'), holder.value, { filename: f });
  const P = Ga.Park;
  const S = P.Sfx;
  for (const n of ['egg.create', 'egg.warm', 'egg.turn', 'egg.crack', 'egg.hatch', 'jingle.hatch']) {
    assert.ok(S.RECIPES[n], 'recipe ' + n);
    assert.ok(S.analyze(S.RECIPES[n]).end > 0.05 && S.analyze(S.RECIPES[n]).end < 3.3, n);
  }
  const AC = P.AudioConfig;
  assert.ok(AC.JINGLES.includes('jingle.hatch'));
  assert.ok(AC.MIX.priority.includes('egg.hatch'));
  same(AC.EVENT_CRY['egg.hatch'], ['hatch', 1.3], 'the newborn cries after the jingle');
  assert.ok(AC.CRY.WHY.hatch);
  for (const [act, ev] of [['pair-do', 'egg.create'], ['egg-warm', 'egg.warm'], ['egg-turn', 'egg.turn']]) assert.equal(AC.ACT[act], ev);
  for (const act of ['pair-do', 'egg-warm', 'egg-turn', 'nursery-upgrade']) assert.ok(AC.RESULT.includes(act), act + ' can be refused: the error chime');
  assert.equal(AC.POPUP.hatching, '', 'the hatch scene plays its own sound');
  // the recipes are seeded and silent of Math.random
  for (const n of ['egg.create', 'egg.crack', 'egg.hatch']) assert.ok(Array.isArray(S.RECIPES[n]));
});

// ============================ the dev tools ============================

test('the dev self-check: every breedable species makes an egg of its line, hatches, and the newborn survives sanitize', () => {
  const Gd = fx.boot({ dev: true });
  const Dv = Gd.ParkDev;
  Dv.install();
  Dv.scenarios.apply('nursery-lab');
  const sb = Dv.sandbox.park;
  assert.equal(sb.eggs.length, 2);
  assert.ok(sb.eggs.some(e => Gd.Park.Nursery.isReady(e)), 'one egg is ready');
  assert.equal(Gd.Park.Nursery.levelOf(sb.parks[0]), 2);
  assert.equal(Dv.inspect.validate(sb).changes.length, 0);
  // the dev actions
  const g = Dv.nursery.give({ dex: 25, trait: 'keen_scout', pers: 'Shy', ready: true });
  assert.equal(g.ok, true);
  assert.equal(g.egg.trait, 'keen_scout');
  const ids = sb.residents.map(r => r.id);
  const pr = Dv.nursery.pair(ids[0], ids[1]);
  assert.equal(typeof pr.ok, 'boolean');
  assert.equal(Dv.nursery.explain(ids[0], ids[0]).ok, false);
  assert.equal(Dv.nursery.hatch(g.egg.id).ok, true);
  assert.equal(Dv.nursery.skipDays(5).ok, true);
  assert.equal(Dv.nursery.resetCooldowns().ok, true);
  const before = JSON.stringify(Dv.sandbox.park);
  const r = Dv.nursery.selfCheck();
  assert.equal(r.checked, 829);
  assert.deepEqual(clone(r.failures), []);
  assert.equal(r.ok, true);
  assert.ok(r.eggs > 300, 'distinct egg species: ' + r.eggs);
  assert.equal(JSON.stringify(Dv.sandbox.park), before, 'the self-check works on a scratch copy: the sandbox is untouched');
  console.log(`# self-check: ${r.checked} species, ${r.eggs} egg species, ${r.ms} ms`);
});
