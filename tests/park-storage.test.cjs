// The Storage (design doc 4.3, 8.1, 10.4): a box for Pokémon that live in no park. The rules (js/park/storage.js) need no DOM:
// capacity and purchases, store and withdraw, the blocked states, release only from Storage, the last-Pokémon guard, the save
// (version 9: migration, sanitize, ids unique across residents / waiting / box, the rev merge rule) and a fuzz that no Pokémon is
// ever duplicated or lost. The popups use jsdom through tests/park-dom.cjs (skipped when it is absent).
//   node --test tests/park-storage.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const { opts, wait, boot, bootClean, ids, live, backdrop } = require('./park-dom.cjs');

const G = fx.boot();
const P = G.Park,
  E = P.Economy,
  H = P.Habitats,
  St = P.Storage,
  T = E.STORAGE;
const clone = o => JSON.parse(JSON.stringify(o));
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
const NOW = new Date(2026, 9, 27, 12, 0, 0).getTime();

const game = () => P.create(7, 'Calm');
function openPark(p, biome) {
  p.rep = 999;
  p.coins = 99999;
  const r = P.unlockPark(p, biome, { seed: 99 });
  assert.ok(r.ok, r.why);
  return r.park;
}
/** Every Pokémon the player owns, by id, across the three places. */
const everyId = p => [...p.residents.map(r => r.id), ...St.box(p).map(r => r.id), ...p.pending.map(w => w.id)];
const unique = list => new Set(list).size === list.length;

// ---------------- capacity ----------------

test('capacity table: 12 base slots, +6 per reputation rank above the first, expansions bought with coins, never more than 60', () => {
  assert.deepEqual([T.base, T.perRank, T.step, T.max], [12, 6, 6, 60]);
  assert.ok(T.prices.every((c, i, a) => i === 0 || c > a[i - 1]), 'every expansion costs more than the one before');
  assert.equal(T.prices.length * T.step + T.base, T.max, 'from rank 1 the purchases reach exactly the maximum');
  const p = game();
  const at = rep => {
    p.rep = rep;
    return St.capacity(p);
  };
  assert.deepEqual([at(0).total, at(10).total, at(25).total, at(45).total, at(70).total], [12, 18, 24, 30, 36], 'ranks 1 to 5');
  assert.deepEqual([at(0).base, at(25).rankBonus, at(25).rank, at(0).used, at(0).free, at(0).max], [12, 12, 3, 0, 12, 60]);
  assert.equal(at(1e6).total, 36, 'reputation above the top rank adds nothing');
});

test('expansions: +6 slots each at a rising price, refused without coins with the reason, capped at 60 in all', () => {
  const p = game();
  p.rep = 0;
  p.coins = 0;
  const poor = St.expand(p);
  assert.equal(poor.ok, false);
  assert.match(poor.why, /Needs 80 coins; you have 0/);
  assert.equal(St.capacity(p).total, 12, 'nothing was bought');
  p.coins = 1e5;
  const paid = [];
  for (let i = 0; i < T.prices.length; i++) {
    const before = p.coins,
      slots = St.capacity(p).total;
    const n = St.nextExpansion(p);
    assert.equal(n.cost, T.prices[i]);
    assert.ok(n.ok);
    assert.ok(St.expand(p).ok);
    paid.push(before - p.coins);
    assert.equal(St.capacity(p).total, slots + T.step);
  }
  assert.deepEqual(paid, clone(T.prices), 'each purchase paid the table price');
  assert.equal(St.capacity(p).total, 60);
  assert.equal(St.capacity(p).buys, T.prices.length);
  const done = St.expand(p);
  assert.equal(done.ok, false);
  assert.match(done.why, /most slots it can hold \(60\)/);
  // A high rank shortens the road: rank 5 starts at 36, so the maximum comes after four purchases; the last one never overshoots.
  const q = game();
  q.rep = 70;
  q.coins = 1e5;
  let n = 0;
  while (St.nextExpansion(q).ok && n < 20) {
    assert.ok(St.expand(q).ok);
    n++;
  }
  assert.equal(St.capacity(q).total, 60);
  assert.equal(n, 4, '36 + 4 x 6 = 60');
  assert.equal(St.capacity(q).bought, 24);
  // The ranks that came later do not take the purchases away: capacity is min(max, rank + bought).
  q.rep = 0;
  assert.equal(St.capacity(q).total, 36, '12 + 24 bought');
});

// ---------------- store and withdraw ----------------

test('send to storage: it leaves the park, its space, its job slot and the team; level, friendship, history and progress are kept exactly', () => {
  const p = game();
  const pk = p.parks[0];
  const pika = byDex(p, 25),
    squirtle = byDex(p, 7);
  assert.ok(H.setDuty(p, pika.id, true).ok);
  Object.assign(pika, { nick: 'Sparky', lvl: 17, xp: 9, friend: 63, stamina: 6.5, happy: 71, learned: ['double_hit'], cnt: { steps: 40 }, ach: {} });
  pika.hist.push({ at: 5, k: 'lesson', from: 25, to: 25, lvl: 17, m: 'double_hit', park: pk.id });
  P.setTeam(p, [squirtle.id, pika.id, byDex(p, 16).id]);
  const used = H.health(p, pk).capacity.used,
    size = H.sizeOf(pika);
  const rep = p.rep,
    snapshot = clone(pika);
  const res = St.store(p, pika.id, NOW);
  assert.ok(res.ok, res.why);
  assert.equal(res.name, 'Sparky');
  assert.ok(!P.find(p, pika.id), 'no longer a resident');
  assert.equal(St.box(p).length, 1);
  assert.deepEqual(clone(p.team), [squirtle.id, byDex(p, 16).id], 'removed from the team, the others stay in order');
  assert.equal(H.health(p, pk).capacity.used, used - size, 'its space in the park is free again');
  assert.ok(!H.onDuty(p, pk).some(r => r.id === pika.id), 'its job slot is free');
  assert.equal(p.rep, rep, 'no reputation for moving a Pokémon around');
  const rec = St.find(p, pika.id);
  const { job, storedAt, ...kept } = clone(rec);
  const { job: j0, ...was } = snapshot;
  assert.deepEqual(kept, was, 'every field is exactly as it was (level, experience, friendship, stamina, history, lessons, counters...)');
  assert.equal(job, null);
  assert.equal(storedAt, NOW);
  assert.equal(p.caught[25], 1, 'the species stays owned');
  assert.ok(P.Dex.stateOf(p, 25) === 'owned');
  assert.deepEqual(clone(P.sanitize(clone(p))), clone(p), 'the saved result is a valid park');
});

test('stored Pokémon are frozen: park days, upkeep and time away change nothing about them', () => {
  const p = game();
  const r = byDex(p, 52);
  r.stamina = 2;
  r.happy = 20;
  assert.ok(St.store(p, r.id, NOW).ok);
  const before = clone(St.find(p, r.id));
  const coins = p.coins;
  P.tick(p, 40);
  P.catchUp(p, p.tickAt + 5 * P.TICK_MS * 100);
  assert.deepEqual(clone(St.find(p, r.id)), before, 'not a point of stamina, happiness, friendship or experience changed');
  const upkeepOfResidents = H.health(p, p.parks[0]).upkeep.cost;
  assert.equal(typeof upkeepOfResidents.coins, 'number');
  // The park's upkeep is the park's own; a stored Pokémon never adds to the space, the crowding or the guests.
  assert.equal(H.health(p, p.parks[0]).capacity.used, p.residents.reduce((t, x) => t + H.sizeOf(x), 0));
  assert.ok(Number.isFinite(coins));
});

test('blocked states: an expedition member and a full box say why (and point to Storage); a newcomer can be stored too', () => {
  const p = game();
  const team = [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id];
  assert.ok(P.Expedition.start(p, team, 'p1', 7).ok);
  const away = St.canStore(p, byDex(p, 25).id);
  assert.equal(away.ok, false);
  assert.match(away.why, /Pikachu is out on an expedition/);
  assert.equal(St.canStore(p, 99999).ok, false);
  assert.ok(St.canStore(p, byDex(p, 50).id).ok, 'a resident at home can go even while the team is away');
  const snap = clone(p);
  assert.equal(St.store(p, byDex(p, 25).id).ok, false);
  assert.deepEqual(clone(p), snap, 'a refused store changes nothing');
});

test('a full box refuses with the way out; a newcomer that cannot be housed is offered Storage, never moved by itself', () => {
  const p = game();
  // Fill the box with 12 Pokémon (welcoming them earned reputation: back to rank 1, 12 slots).
  while (St.box(p).length < 12) P.addResident(p, 16, { seed: St.box(p).length + 1 }) && St.store(p, p.residents.at(-1).id);
  p.rep = 0;
  assert.equal(St.capacity(p).free, 0);
  const full = St.canStore(p, byDex(p, 25).id);
  assert.equal(full.ok, false);
  assert.equal(full.full, true);
  assert.match(full.why, /Storage is full \(12\/12\)\. Open Storage to release a Pokémon, send one to a park, or buy more slots\./);
  p.pending.push({ id: p.nextId++, dex: 41, lvl: 4, seed: 3, from: 'expedition', park: 'p1' });
  const w = St.canStorePending(p, p.pending[0].id);
  assert.equal(w.ok, false);
  assert.equal(w.full, true);
  assert.equal(p.pending.length, 1, 'it waits, as before: nothing moves on its own');
  // Making room (a purchase) opens it again.
  p.coins = 500;
  assert.ok(St.expand(p).ok);
  assert.ok(St.canStorePending(p, p.pending[0].id).ok);
  const s = St.storePending(p, p.pending[0].id, NOW);
  assert.ok(s.ok);
  assert.equal(p.pending.length, 0);
  const rec = St.find(p, s.id);
  assert.equal(rec.dex, 41);
  assert.equal(rec.lvl, 4);
  assert.equal(rec.job, null);
  assert.equal(rec.friend, 30, 'welcomed into your care, as a park would');
  assert.ok(unique(everyId(p)));
  assert.equal(St.canStorePending(p, 12345).ok, false);
});

test('send to a park: the room, species and travel rules and costs of moving a resident; the record arrives whole, off duty, with no reputation', () => {
  const p = game();
  const pk = p.parks[0];
  const r = byDex(p, 25);
  r.lvl = 22;
  r.friend = 80;
  r.hist.push({ at: 3, k: 'bond', from: 25, to: 52, lvl: 22, park: pk.id });
  assert.ok(St.store(p, r.id, NOW).ok);
  const rep = p.rep,
    was = clone(St.find(p, r.id));
  const ok = St.canWithdraw(p, r.id, pk.id);
  assert.ok(ok.ok);
  assert.deepEqual(clone(ok.cost), { stamina: P.MOVE_STAMINA }, 'the same price as moving: 2 stamina');
  const done = St.withdraw(p, r.id, pk.id);
  assert.ok(done.ok);
  assert.equal(St.box(p).length, 0);
  const back = P.find(p, r.id);
  assert.equal(back.park, pk.id);
  assert.equal(back.job, null, 'it arrives off duty');
  assert.equal(back.lvl, 22);
  assert.equal(back.friend, 80);
  assert.deepEqual(clone(back.hist), was.hist);
  assert.equal(back.stamina, was.stamina - P.MOVE_STAMINA);
  assert.equal(p.rep, rep, 'no reputation: it was already welcomed once');
  assert.equal(p.nextId > r.id, true);
  // Too tired to walk: carried for coins; too tired and poor: refused with the reason.
  assert.ok(St.store(p, r.id).ok);
  St.find(p, r.id).stamina = 1;
  const carried = St.canWithdraw(p, r.id, pk.id);
  assert.deepEqual(clone(carried.cost), { coins: P.MOVE_COINS });
  const coins = p.coins;
  assert.ok(St.withdraw(p, r.id, pk.id).ok);
  assert.equal(p.coins, coins - P.MOVE_COINS);
  assert.ok(St.store(p, r.id).ok);
  St.find(p, r.id).stamina = 0;
  p.coins = 3;
  const poor = St.canWithdraw(p, r.id, pk.id);
  assert.equal(poor.ok, false);
  assert.match(poor.why, /too tired to travel/);
  assert.equal(St.canWithdraw(p, r.id, 'p9').ok, false, 'a park that does not exist');
  assert.equal(St.canWithdraw(p, 424242, pk.id).ok, false, 'a Pokémon that is not stored');
});

test('send to a park: a full park and the guest limit refuse with the same messages as a move; the resident limit too', () => {
  const p = game();
  const r = P.addResident(p, 74, {});
  assert.ok(St.store(p, r.id).ok);
  const pk = p.parks[0];
  while (H.health(p, pk).capacity.used < H.health(p, pk).capacity.max) P.addResident(p, 16, { park: pk.id });
  const full = St.canWithdraw(p, r.id, pk.id);
  assert.equal(full.ok, false);
  assert.match(full.why, /Meadow Park is full \(\d+\/\d+ space used/);
  assert.equal(full.why, P.canHouse(p, 74, pk.id).why, 'the very same words as the move rules');
  const cave = openPark(p, 'cave');
  const ok = St.canWithdraw(p, r.id, cave.id);
  assert.equal(ok.ok, true);
  // Guests: fill the cave's guest slots with species that do not belong, then a stored one that does not either is refused.
  const g = H.guests(p, cave);
  for (let i = 0; i < g.max; i++) P.addResident(p, 54, { park: cave.id }); // Psyduck: not a cave species
  const dux = P.addResident(p, 54, { park: pk.id });
  assert.ok(St.store(p, dux.id).ok);
  const guest = St.canWithdraw(p, dux.id, cave.id);
  assert.equal(guest.ok, false);
  assert.match(guest.why, /already hosts \d+ guests? that do not belong/);
  // The resident limit.
  const q = game();
  const x = byDex(q, 25);
  assert.ok(St.store(q, x.id).ok);
  while (q.residents.length < P.MAX_RESIDENTS) q.residents.push(P.makeResident(q, 16, { park: 'p1' }));
  assert.match(St.canWithdraw(q, x.id, 'p1').why, /resident limit/);
});

// ---------------- release only from storage ----------------

test('release is possible only from Storage: the park\'s own paths refuse, Storage pays through the same reward function', () => {
  const p = game();
  const pika = byDex(p, 25);
  const snap = clone(p);
  for (const bad of [P.releaseResident(p, pika.id, { confirmLast: true }), P.releasePending(p, 1), P.canRelease(p, pika.id)]) {
    assert.equal(bad.ok, false);
    assert.match(bad.why, /released from Storage/);
  }
  assert.deepEqual(clone(p), snap, 'nothing was released by asking');
  assert.equal(St.release(p, pika.id).ok, false, 'a resident is not in the box: it has to be stored first');
  const s = St.store(p, pika.id, NOW);
  const preview = P.releaseReward(p, St.find(p, s.id), NOW);
  const out = St.release(p, s.id, { now: NOW });
  assert.ok(out.ok);
  assert.equal(out.reward.rp, preview.rp, 'the reward the confirmation shows is the reward paid');
  assert.equal(p.stats.released, 1);
  assert.deepEqual(clone(p.released), [{ dex: 25, name: 'Pikachu', at: NOW, parkId: p.parks[0].id }]);
  assert.equal(St.box(p).length, 0);
  assert.equal(p.caught[25], 1, 'still owned in the Pokédex');
  assert.equal(St.release(p, s.id).ok, false, 'already gone');
});

test('the last-Pokémon guard counts residents, Storage and newcomers waiting for a home together', () => {
  const p = game();
  p.residents = [p.residents[0]];
  p.team = [];
  const s = St.store(p, p.residents[0].id);
  assert.equal(St.total(p), 1);
  assert.equal(St.canRelease(p, s.id).last, true);
  p.pending.push({ id: p.nextId++, dex: 41, lvl: 3, seed: 2, from: 'expedition', park: 'p1' });
  assert.equal(St.total(p), 2);
  assert.equal(St.canRelease(p, s.id).last, false, 'a waiting newcomer is owned too');
  p.pending.length = 0;
  P.addResident(p, 16, {});
  assert.equal(St.canRelease(p, s.id).last, false, 'a resident of any park is owned');
});

// ---------------- evolution and the Pokédex ----------------

test('stored Pokémon cannot evolve, are not "ready", and still count as owned in the Pokédex', () => {
  const p = game();
  const r = P.addResident(p, 133, { lvl: 30, friend: 100 }); // Eevee has several routes
  r.friend = 100;
  assert.ok(St.store(p, r.id).ok);
  const ev = P.Evolution.evolve(p, r.id, 134);
  assert.equal(ev.ok, false);
  assert.match(ev.why, /is in Storage: send it to a park to evolve/);
  assert.ok(!P.Evolution.readyList(p).some(x => x.r.id === r.id), 'not in the ready list');
  assert.equal(P.Dex.stateOf(p, 133), 'owned');
  assert.equal(P.Dex.individuals(p, 133).stored.length, 1);
  assert.equal(P.Dex.individuals(p, 133).residents.length, 0);
  // Owned for good: a species that lives only in the box is still owned after a reload.
  const q = P.sanitize(clone(p));
  assert.equal(q.caught[133], 1);
  assert.equal(P.Dex.stateOf(q, 133), 'owned');
});

test('a catch with no room goes to waiting (as before); storing it is the player\'s choice', () => {
  const p = game();
  const pk = p.parks[0];
  while (H.health(p, pk).capacity.used < H.health(p, pk).capacity.max) P.addResident(p, 74, { park: pk.id });
  const w = P.Expedition.welcome(p, { dex: 41, lvl: 5 }, pk, 9);
  assert.equal(w.resident, null);
  assert.ok(w.waiting, 'waiting for a home');
  assert.equal(St.box(p).length, 0, 'never stored by itself');
  assert.equal(P.Expedition.canStart(p, [], pk.id).ok, false);
  assert.match(P.Expedition.canStart(p, [], pk.id).why, /place it in a park or send it to Storage first/);
});

// ---------------- the save ----------------

test('save version 9: an older save gets an empty box, no purchases and no stock; the revision goes up once', () => {
  assert.ok(P.VERSION >= 9, 'the Storage and the Bag made it version 9 (the park size made it 10)');
  const fresh = game();
  assert.deepEqual(clone(fresh.box), []);
  assert.equal(fresh.boxBuys, 0);
  assert.deepEqual(clone(fresh.supplies), { medicine: 0, bait: 0, tools: 0 });
  assert.deepEqual(clone(fresh.mats), { herbs: 0, ore: 0, wood: 0 });
  const old = clone(fresh);
  old.v = 8;
  old.rev = 9;
  for (const k of ['box', 'boxBuys', 'supplies', 'mats']) delete old[k];
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 10, 'the upgraded copy wins a merge');
  assert.deepEqual([clone(q.box), q.boxBuys, clone(q.supplies), clone(q.mats)], [[], 0, { medicine: 0, bait: 0, tools: 0 }, { herbs: 0, ore: 0, wood: 0 }]);
  assert.equal(P.sanitize(clone(q)).rev, 10, 'and not again');
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'stable');
  assert.equal(q.residents.length, fresh.residents.length, 'nobody was lost');
});

test('sanitize repairs a tampered box: unknown species, duplicate ids, caps, values, jobs, parks; nobody that can be kept is deleted', () => {
  const p = game();
  for (const dex of [25, 52, 16]) assert.ok(St.store(p, byDex(p, dex).id, NOW).ok);
  const resIds = p.residents.map(r => r.id);
  const bad = clone(p);
  const [a, b, c] = bad.box;
  a.id = resIds[0]; // collides with a resident
  b.id = c.id; // collides with another stored one
  c.lvl = 9999;
  c.friend = -4;
  c.stamina = 'lots';
  c.job = 'meadow';
  c.park = '../x';
  c.storedAt = 'yesterday';
  bad.box.push({ id: 5, dex: 99999, lvl: 3 }, null, 'text', { dex: 25, id: 777, park: 'p1' });
  bad.boxBuys = 99;
  bad.team = [a.id, b.id, resIds[1]];
  const s = P.sanitize(bad);
  assert.equal(s.box.length, 4, 'the unknown species and the junk are dropped; the minimal record is repaired and kept');
  assert.ok(unique(everyId(s)), 'ids are unique across residents, waiting and box');
  assert.ok(s.box.every(r => P.Species.has(r.dex) && r.job === null && r.lvl >= 1 && r.lvl <= 100 && r.friend >= 0 && r.stamina >= 0 && r.stamina <= P.MAX_STAMINA));
  assert.ok(s.box.every(r => s.parks.some(pk => pk.id === r.park)), 'a park that does not exist becomes the first one');
  assert.ok(s.box.every(r => Number.isFinite(r.storedAt)));
  assert.equal(s.boxBuys, T.prices.length, 'purchases are capped');
  assert.ok(s.team.every(id => s.residents.some(r => r.id === id)), 'the team only holds residents, never a stored Pokémon');
  assert.ok(s.nextId > Math.max(...everyId(s)), 'the id counter stays ahead of every id');
  assert.deepEqual(clone(P.sanitize(clone(s))), clone(s), 'stable');
  // A box above the hard cap spills into the waiting list while that has room, the rest is cut: a repair never grows a list without bound.
  const huge = clone(p);
  huge.box = Array.from({ length: 80 }, (_, i) => Object.assign(clone(p.box[0]), { id: 5000 + i }));
  const h = P.sanitize(huge);
  assert.equal(h.box.length, T.max);
  assert.equal(h.pending.length, P.MAX_PENDING);
  assert.ok(unique(everyId(h)));
  // The waiting list and the box share the id space.
  const clash = clone(p);
  clash.pending = [{ id: clash.box[0].id, dex: 41, lvl: 3, seed: 1, from: 'expedition', park: 'p1' }];
  assert.ok(unique(everyId(P.sanitize(clash))));
});

test('the rev merge rule keeps working with a box: the park with the higher revision wins whole, so nobody is in two places', () => {
  const p = game();
  const r = byDex(p, 25);
  G.DB.playAsGuest();
  const a = clone(p), // the older device: Pikachu lives in the park
    b = clone(p);
  assert.ok(St.store(b, r.id).ok); // the newer one: stored
  a.rev = 3;
  b.rev = 8;
  const older = clone(G.DB.save),
    newer = clone(G.DB.save);
  older.updated = 1000;
  newer.updated = 2000;
  older.park = b;
  newer.park = a;
  let merged = G.DB.merge(older, newer);
  assert.equal(merged.park.rev, 8);
  assert.equal(merged.park.box.length, 1);
  assert.ok(!merged.park.residents.some(x => x.id === r.id), 'stored there, not also a resident');
  older.park = a;
  newer.park = b;
  b.rev = 2;
  merged = G.DB.merge(older, newer);
  assert.equal(merged.park.rev, 3);
  assert.equal(merged.park.box.length, 0);
  assert.ok(merged.park.residents.some(x => x.id === r.id), 'a resident there, not also stored');
  assert.ok(unique(everyId(merged.park)));
});

test('fuzz: random store, send, place, release, move and save/load never duplicate or lose a Pokémon', () => {
  let seed = 12345;
  const rnd = n => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  for (let round = 0; round < 8; round++) {
    const p = game();
    p.rep = 999;
    p.coins = 99999;
    p.berries = 999;
    assert.ok(P.unlockPark(p, 'forest', { seed: 7 }).ok);
    const park = () => p.parks[rnd(p.parks.length)];
    let released = 0,
      born = p.residents.length;
    for (let step = 0; step < 220; step++) {
      const op = rnd(9);
      const n0 = p.residents.length + St.box(p).length + p.pending.length;
      if (op === 0 && p.residents.length) St.store(p, p.residents[rnd(p.residents.length)].id, NOW + step);
      else if (op === 1 && St.box(p).length) St.withdraw(p, St.box(p)[rnd(St.box(p).length)].id, park().id);
      else if (op === 2 && p.pending.length) St.storePending(p, p.pending[rnd(p.pending.length)].id, NOW + step);
      else if (op === 3 && p.pending.length) P.placePending(p, p.pending[rnd(p.pending.length)].id, park().id);
      else if (op === 4 && St.box(p).length) {
        const out = St.release(p, St.box(p)[rnd(St.box(p).length)].id, { confirmLast: true, now: NOW + step * 1000 });
        if (out.ok) released++;
      } else if (op === 5 && p.residents.length) P.moveResident(p, p.residents[rnd(p.residents.length)].id, park().id);
      else if (op === 6 && born < 50) {
        const w = P.Expedition.welcome(p, { dex: [16, 19, 25, 41, 52, 74, 133][rnd(7)], lvl: 3 + rnd(20) }, park(), step + 1);
        if (w.resident || w.waiting) born++;
      } else if (op === 7 && St.capacity(p).free === 0) St.expand(p);
      else if (op === 8) {
        const q = P.sanitize(clone(p)); // a reload in the middle of it all
        assert.deepEqual(clone(q), clone(p), 'a reload changes nothing');
      }
      const n1 = p.residents.length + St.box(p).length + p.pending.length;
      assert.ok(n1 === n0 || (op === 4 && n1 === n0 - 1) || (op === 6 && n1 === n0 + 1) || (op === 6 && n1 === n0), `step ${step} op ${op}: ${n0} -> ${n1}`);
      assert.ok(unique(everyId(p)), `step ${step}: ids are unique`);
      assert.ok(St.box(p).length <= St.capacity(p).total, 'the box never exceeds its slots');
      assert.ok(p.team.every(id => P.find(p, id)), 'the team never holds a stored Pokémon');
    }
    assert.equal(p.residents.length + St.box(p).length + p.pending.length, born - released, 'every Pokémon ever won is somewhere, or was released on purpose');
    const q = P.sanitize(clone(p));
    assert.equal(q.residents.length + q.box.length + q.pending.length, born - released, 'and survives a reload');
  }
});

// ---------------- listing ----------------

test('search, type filter and sort of the box; the box itself is never reordered', () => {
  const p = game();
  for (const dex of [25, 52, 16, 19, 183]) assert.ok(St.store(p, byDex(p, dex).id, NOW + dex).ok);
  byDex(p, 50) && St.store(p, byDex(p, 50).id, NOW + 1);
  St.find(p, byDex({ residents: St.box(p) }, 25).id).lvl = 40;
  const names = f => [...St.list(p, f).map(r => P.Species.name(r.dex))];
  assert.equal(St.list(p).length, St.box(p).length);
  assert.deepEqual(names({ q: 'pika', type: '', sort: 'name' }), ['Pikachu']);
  assert.equal(names({ q: '#25', type: '', sort: 'name' }).length, 0, 'a number is searched without #');
  assert.deepEqual(names({ q: '25', type: '', sort: 'name' }), ['Pikachu']);
  assert.ok(names({ q: '', type: 'electric', sort: 'name' }).every(n => ['Pikachu'].includes(n)));
  assert.deepEqual(names({ q: '', type: '', sort: 'level', desc: false })[0], 'Pikachu', 'highest level first');
  assert.equal(St.list(p, { sort: 'recent' })[0].storedAt, Math.max(...St.box(p).map(r => r.storedAt)), 'newest first');
  assert.deepEqual(clone(St.list(p, { sort: 'dex', desc: true }).map(r => r.dex)), clone(St.list(p, { sort: 'dex' }).map(r => r.dex).reverse()));
  assert.equal(St.list(p, { sort: 'nonsense' }).length, St.box(p).length, 'an unknown sort falls back to the default');
});

// ---------------- the popups ----------------

const store = (t, dex) => {
  const p = t.park();
  const s = t.G.Park.Storage.store(p, p.residents.find(r => r.dex === dex).id, NOW);
  assert.ok(s.ok, s.why);
  t.ui.render();
  return t.G.Park.Storage.find(p, s.id);
};

test('the profile offers Send to storage; it stores the resident, closes the profile and says what was kept', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const r = p.residents.find(x => x.dex === 25);
  t.ui.open('profile', r.id);
  const btn = t.q('[data-act="store"]');
  assert.ok(btn && /Send to storage/.test(btn.textContent) && !btn.disabled);
  assert.equal(t.q('[data-arg="release"]'), null);
  t.click(btn);
  assert.equal(St_(t).find(p, r.id) != null, true);
  assert.ok(!p.residents.some(x => x.id === r.id));
  assert.deepEqual(ids(t), [], 'the profile closed: it is not in the park any more');
  assert.match(t.q('.toast').textContent, /Pikachu is in Storage\. Its level, friendship and history are kept/);
  assert.deepEqual(t.errors, []);
  t.close();
});
const St_ = t => t.G.Park.Storage;

test('the button is disabled with the reason while the resident is on an expedition, and when the box is full it explains and opens Storage', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const team = [p.residents[0].id, p.residents.find(x => x.dex === 16).id, p.residents.find(x => x.dex === 25).id];
  assert.ok(t.G.Park.Expedition.start(p, team, 'p1', 7).ok);
  const away = p.residents.find(x => x.dex === 25);
  t.ui.open('profile', away.id);
  let btn = t.q('[data-act="store"]');
  assert.ok(btn.disabled);
  assert.match(btn.getAttribute('title'), /out on an expedition/);
  assert.match(live(t).textContent, /Pikachu is out on an expedition\. It can go to storage once it is back\./, 'the reason is on the page');
  t.click(btn);
  assert.equal(St_(t).box(p).length, 0, 'a disabled button does nothing');
  // A full box.
  t.ui.closeAll();
  p.expedition = null;
  p.rep = 0;
  p.box = Array.from({ length: 12 }, (_, i) => Object.assign(clone(p.residents[1]), { id: 7000 + i, job: null, storedAt: NOW }));
  t.ui.render();
  const pika = p.residents.find(x => x.dex === 25);
  t.ui.open('profile', pika.id);
  btn = t.q('[data-act="store"]');
  assert.ok(btn.disabled);
  assert.match(live(t).textContent, /Storage is full \(12\/12\)/);
  assert.match(live(t).textContent, /release a Pokémon, send one to a park, or buy more slots/);
  t.click('.pk-dialog [data-act="push"][data-arg="storage"]');
  assert.deepEqual(ids(t), ['profile', 'storage'], 'the note points to Storage, on top of the profile');
  assert.match(live(t).textContent, /12\/12/);
  t.close();
});

test('Residents has a Storage button with used/total; the Storage popup lists each Pokémon and closes with Esc and the backdrop', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  t.ui.open('residents');
  const b = t.q('.pk-dialog [data-act="push"][data-arg="storage"]');
  assert.ok(b && /Storage/.test(b.textContent) && /0\/12/.test(b.textContent), 'at the top of the popup, with used/total');
  assert.equal(b.getAttribute('aria-label'), 'Storage, 0 of 12 slots used');
  assert.ok(t.q('.pk-dialog .pk-links') === b.parentElement && b.parentElement === live(t).querySelector('.pk-dlg-body').firstElementChild, 'first thing in the popup');
  const r = store(t, 25);
  assert.match(t.q('.pk-dialog [data-arg="storage"]').textContent, /1\/12/, 'the count follows');
  t.click('.pk-dialog [data-act="push"][data-arg="storage"]');
  assert.deepEqual(ids(t), ['residents', 'storage']);
  assert.equal(t.ui.POPUPS.storage.dismissOutside, true);
  const card = t.q('.pk-store-item');
  assert.ok(card.querySelector('canvas'), 'a sprite');
  assert.match(card.textContent, /Pikachu/);
  assert.match(card.textContent, new RegExp(`Lv ${r.lvl}`));
  assert.match(card.textContent, new RegExp(`friendship ${Math.floor(r.friend)}`));
  assert.ok(card.querySelector('.pk-type, [class*="type"], img'), 'its types');
  assert.match(card.textContent, /Stored 10\/27\/2026|Stored 27\/10\/2026|Stored 2026/, 'the date stored');
  assert.deepEqual(['Send to a park…', 'Open profile', 'Release into the wild'], t.qa('.pk-store-item .pk-actions .btn').map(x => x.textContent.trim()));
  assert.match(live(t).textContent, /1\/12/);
  t.click(backdrop(t));
  assert.deepEqual(ids(t), ['residents'], 'a click outside closes only Storage');
  t.click('.pk-dialog [data-act="push"][data-arg="storage"]');
  t.key('Escape');
  assert.deepEqual(ids(t), ['residents']);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Storage: search, type filter and sort live in the popup and survive redraws of the park', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  for (const dex of [25, 52, 16]) store(t, dex);
  t.ui.open('storage');
  const cards = () => t.qa('.pk-store-item').map(c => c.querySelector('b').textContent);
  assert.equal(cards().length, 3);
  const q = t.q('#st-q');
  q.value = 'pika';
  q.dispatchEvent(new t.w.Event('input', { bubbles: true }));
  assert.deepEqual(cards(), ['Pikachu']);
  assert.match(t.q('#st-count').textContent, /1 of 3 stored match/);
  t.ui.render(); // the park clock redraws the live popup: the typed text must not be lost
  assert.equal(t.q('#st-q').value, 'pika');
  assert.deepEqual(cards(), ['Pikachu']);
  q.value = 'zzz';
  q.dispatchEvent(new t.w.Event('input', { bubbles: true }));
  assert.match(live(t).textContent, /No stored Pokémon match these filters/);
  q.value = '';
  q.dispatchEvent(new t.w.Event('input', { bubbles: true }));
  const sort = t.q('#st-sort');
  sort.value = 'name';
  sort.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  assert.deepEqual(cards(), ['Meowth', 'Pidgey', 'Pikachu'].filter(n => cards().includes(n)).sort());
  const type = t.q('#st-type');
  type.value = 'electric';
  type.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  assert.deepEqual(cards(), ['Pikachu']);
  t.click('#st-desc');
  assert.equal(t.q('#st-desc').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Storage: Send to a park lists every park with its cost or reason; choosing one brings the Pokémon back whole', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.coins = 900;
  p.rep = 40;
  assert.ok(t.G.Park.unlockPark(p, 'cave', { seed: 3 }).ok);
  t.ui.render();
  t.G.Park.addResident(p, 74, { park: p.sel }); // Geodude: a cave species
  const rec = store(t, 74);
  rec.lvl = 31;
  t.ui.open('storage');
  t.click('.pk-store-item [data-arg="storepark"]');
  assert.deepEqual(ids(t), ['storage', 'storepark']);
  assert.match(live(t).querySelector('h2').textContent, /Send Geodude to a park/);
  const opts2 = t.qa('.pk-dialog [data-act="store-send"]');
  assert.equal(opts2.length, 2, 'one option per park');
  const first = t.q('.pk-dialog [data-act="store-send"][data-arg="p1"]');
  assert.ok(first.disabled, 'Meadow Park has 9/10 space used: Geodude needs 2');
  assert.match(first.textContent, /Meadow Park is full \(9\/10 space used, Geodude needs 2\)/, 'the reason is on the option');
  assert.match(t.q('.pk-dialog [data-act="store-send"][data-arg="p2"]').textContent, /Costs 2 stamina\. Space \d+\/\d+/, 'the cost is shown');
  const cave = t.q('.pk-dialog [data-act="store-send"][data-arg="p2"]');
  assert.ok(!cave.disabled);
  t.click(cave);
  assert.deepEqual(ids(t), ['storage'], 'back to Storage');
  const back = t.G.Park.find(p, rec.id);
  assert.equal(back.park, 'p2');
  assert.equal(back.lvl, 31);
  assert.equal(t.qa('.pk-store-item').length, 0, 'the box is empty again');
  assert.match(t.q('.toast').textContent, /Geodude joined/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Open profile: a read-only profile of a stored Pokémon with the evolution panel off and a clear note', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const eevee = t.G.Park.addResident(p, 133, { seed: 3, lvl: 40, friend: 100 });
  eevee.friend = 100;
  const rec = (() => {
    const s = t.G.Park.Storage.store(p, eevee.id, NOW);
    assert.ok(s.ok);
    return t.G.Park.Storage.find(p, s.id);
  })();
  t.ui.open('storage');
  t.click('.pk-store-item [data-arg="storedprofile"]');
  assert.deepEqual(ids(t), ['storage', 'storedprofile']);
  const dlg = live(t);
  assert.match(dlg.querySelector('h2').textContent, /Eevee · Lv 40/);
  const txt = dlg.textContent;
  for (const w of ['Stamina', 'Happiness', 'Friendship', 'In Storage', 'frozen']) assert.match(txt, new RegExp(w));
  assert.match(txt, /Evolution/);
  assert.match(txt, /In Storage: it cannot evolve/);
  assert.equal(dlg.querySelector('[data-act="evolve"], [data-act="craft"], [data-act="learn"], [data-act="feed"], [data-act="drill"]'), null, 'no evolve, craft, feed or drill button');
  assert.ok(dlg.querySelector('[data-act="push"][data-arg="storepark"]'), 'but a way to send it to a park');
  t.key('Escape');
  assert.deepEqual(ids(t), ['storage']);
  assert.ok(rec);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Waiting for a home: Send to storage replaces Release; a full box explains and opens Storage', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.pending.push({ id: p.nextId++, dex: 41, lvl: 6, seed: 3, from: 'expedition', park: 'p1' });
  t.ui.render();
  t.ui.open('home');
  assert.equal(t.q('[data-act="release"]'), null);
  const b = t.q('[data-act="store-pending"]');
  assert.ok(b && !b.disabled && /Send to storage/.test(b.textContent));
  // Full box.
  p.rep = 0;
  p.box = Array.from({ length: 12 }, (_, i) => Object.assign(clone(p.residents[1]), { id: 7000 + i, job: null, storedAt: NOW }));
  t.ui.render();
  assert.ok(t.q('[data-act="store-pending"]').disabled);
  assert.match(live(t).textContent, /Storage is full \(12\/12\)/);
  t.click('.pk-dialog [data-act="push"][data-arg="storage"]');
  assert.deepEqual(ids(t), ['home', 'storage']);
  assert.equal(p.pending.length, 1, 'it still waits');
  t.close();
});

test('the Pokédex entry shows an "In storage" state with Open in Storage; the Evolve list says withdraw to evolve', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const eevee = t.G.Park.addResident(p, 133, { seed: 3, lvl: 40 });
  const s = t.G.Park.Storage.store(p, eevee.id, NOW);
  t.ui.render();
  t.ui.open('dexentry', 133);
  assert.match(live(t).textContent, /In storage/);
  assert.match(live(t).textContent, /Frozen in Storage/);
  assert.match(live(t).textContent, /Owned/);
  t.click('.pk-dialog [data-act="store-open"]');
  assert.deepEqual(ids(t), ['dexentry', 'storage'], 'Storage opens on top of the entry');
  assert.ok(t.q(`.pk-store-item[data-box="${s.id}"].on`), 'the Pokémon is marked');
  t.ui.closeAll();
  t.ui.open('evolve');
  assert.match(live(t).textContent, /In Storage \(1\)/);
  assert.match(live(t).textContent, /In storage: withdraw to evolve/);
  t.click('.pk-dialog [data-act="store-open"]');
  assert.deepEqual(ids(t), ['evolve', 'storage']);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('buying more slots in Storage: the price rises, the button says why it is off, and a purchase is saved', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.coins = 50;
  t.ui.open('storage');
  let b = t.q('[data-act="store-expand"]');
  assert.ok(b.disabled);
  assert.match(live(t).textContent, /Needs 80 coins; you have 50/);
  p.coins = 500;
  t.ui.render();
  b = t.q('[data-act="store-expand"]');
  assert.ok(!b.disabled);
  assert.match(b.textContent, /\+6 slots \(80 coins\)/);
  t.click(b);
  assert.equal(p.coins, 420);
  assert.equal(p.boxBuys, 1);
  assert.match(live(t).textContent, /0\/18/);
  assert.match(t.q('[data-act="store-expand"]').textContent, /\(160 coins\)/);
  assert.deepEqual(clone(t.G.Park.sanitize(clone(p)).boxBuys), 1, 'saved');
  t.close();
});

test('the Storage popup is a normal popup: Tab stays inside, focus returns to the button that opened it', opts, async () => {
  const t = await bootClean();
  store(t, 25);
  t.ui.open('residents');
  const opener = t.q('.pk-dialog [data-act="push"][data-arg="storage"]');
  opener.focus();
  t.click(opener);
  const dlg = live(t);
  assert.equal(dlg.getAttribute('role'), 'dialog');
  assert.equal(dlg.getAttribute('aria-modal'), 'true');
  assert.match(t.q('#' + dlg.getAttribute('aria-labelledby')).textContent, /Storage/);
  t.key('Escape');
  assert.equal(t.d.activeElement.dataset.arg, 'storage', 'the focus is back on the Storage button of Residents');
  t.close();
});
