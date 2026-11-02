// Releasing a Pokémon into the wild (design doc 4.3, 8.1): the pure rules, the reward table, the save (version 6) and the
// confirmation popup. Since the Storage (tests/park-storage.test.cjs) a Pokémon is released ONLY from Storage: a resident or a
// newcomer goes there first, so these tests release through `rel` / fx.releasePending (store, then release from the box).
// The rules need no DOM; the popup tests use jsdom through tests/park-dom.cjs (skipped when it is absent).
//   node --test tests/park-release.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const { opts, boot, bootClean, ids, live, backdrop, wait } = require('./park-dom.cjs');

const G = fx.boot();
const P = G.Park,
  E = P.Economy,
  H = P.Habitats,
  R = E.RELEASE,
  St = P.Storage;
/** Releases a resident the only way there is: through Storage. */
const rel = (p, id, o) => fx.releaseResident(G, p, id, o);
const clone = o => JSON.parse(JSON.stringify(o));
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
const NOW = new Date(2026, 9, 27, 12, 0, 0).getTime(); // 27 Oct 2026, local noon
const DAY = 24 * 3600 * 1000;

/** A new Squirtle game (8 residents, the starter on a job). */
const game = () => P.create(7, 'Calm');
/** Opens a park in `biome` the way the player would. */
function openPark(p, biome) {
  p.rep = 999;
  p.coins = 99999;
  const r = P.unlockPark(p, biome, { seed: 99 });
  assert.ok(r.ok, r.why);
  return r.park;
}

// ---------------- the rules ----------------

test('releasing a resident: it leaves the team, its job slot, the park space and the scene; the species stays discovered', () => {
  const p = game();
  const pk = p.parks[0];
  const pikachu = byDex(p, 25),
    squirtle = byDex(p, 7);
  assert.ok(H.setDuty(p, pikachu.id, true).ok);
  P.setTeam(p, [squirtle.id, pikachu.id, byDex(p, 16).id]);
  const used = H.health(p, pk).capacity.used,
    size = H.sizeOf(pikachu);
  const n = p.residents.length,
    rp = p.rp;
  const res = rel(p, pikachu.id, { now: NOW });
  assert.ok(res.ok, res.why);
  assert.equal(res.name, 'Pikachu');
  assert.equal(p.residents.length, n - 1);
  assert.ok(!P.find(p, pikachu.id), 'the record is gone');
  assert.deepEqual(clone(p.team), [squirtle.id, byDex(p, 16).id], 'removed from the team, the others stay in order');
  assert.equal(H.health(p, pk).capacity.used, used - size, 'its space in the park is free again');
  assert.ok(!H.onDuty(p, pk).some(r => r.id === pikachu.id), 'its job slot is free');
  assert.equal(p.seen[25], 1, 'still seen');
  assert.equal(p.caught[25], 1, 'still owned: a species stays discovered');
  assert.equal(p.rp, rp + res.reward.rp);
  assert.equal(p.stats.released, 1);
  assert.deepEqual(clone(p.released), [{ dex: 25, name: 'Pikachu', at: NOW, parkId: pk.id }]);
  assert.equal(p.conserve.species[25], 1);
  assert.equal(p.nextId > pikachu.id, true, 'ids are never reused');
  assert.deepEqual(clone(P.sanitize(clone(p))), clone(p), 'the saved result is a valid park');
});

test('a released resident frees its duty slot: the slots can be filled again, in its own park', () => {
  const p = game();
  const pk = p.parks[0];
  const slots = H.defOf(pk).dutySlots;
  for (const r of p.residents) H.setDuty(p, r.id, true);
  assert.equal(H.onDuty(p, pk).length, slots, 'all duty slots are taken');
  const free = p.residents.find(r => !r.job);
  assert.equal(H.setDuty(p, free.id, true).ok, false);
  const worker = H.onDuty(p, pk)[0];
  assert.ok(rel(p, worker.id).ok);
  assert.ok(H.setDuty(p, free.id, true).ok, 'the freed slot goes to someone else');
  // A resident of a second park frees THAT park's space, not the first one's.
  const lake = openPark(p, 'lake');
  const swimmer = P.addResident(p, 54, { park: lake.id });
  const before = [H.health(p, pk).capacity.used, H.health(p, lake).capacity.used];
  assert.ok(rel(p, swimmer.id).ok);
  assert.deepEqual([H.health(p, pk).capacity.used, H.health(p, lake).capacity.used], [before[0], before[1] - H.sizeOf(swimmer)]);
  assert.equal(p.released.at(-1).parkId, lake.id);
});

test('a resident on an expedition cannot go to storage, so it cannot be released: the reason says why and nothing changes', () => {
  const p = game();
  const team = [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id];
  assert.ok(P.Expedition.start(p, team, 'p1', 7).ok);
  const away = byDex(p, 25);
  const c = St.canStore(p, away.id);
  assert.equal(c.ok, false);
  assert.match(c.why, /Pikachu is out on an expedition/);
  const snap = clone(p);
  const res = rel(p, away.id, { confirmLast: true });
  assert.equal(res.ok, false);
  assert.match(res.why, /out on an expedition/);
  assert.deepEqual(clone(p), snap, 'a refused release changes nothing');
  // A resident that stayed home can still go; the team on the trail keeps its three.
  const home = byDex(p, 50);
  assert.ok(St.canStore(p, home.id).ok);
  assert.ok(rel(p, home.id).ok);
  assert.equal(p.expedition.team.length, 3);
  assert.equal(St.canRelease(p, 99999).ok, false, 'an unknown id is refused');
  // The park's own release paths no longer exist: a resident goes to Storage first.
  assert.equal(P.releaseResident(p, byDex(p, 52).id).ok, false);
  assert.match(P.releaseResident(p, byDex(p, 52).id).why, /Storage/);
  assert.equal(P.canRelease(p, byDex(p, 52).id).ok, false);
  assert.ok(byDex(p, 52), 'and nobody was released by asking');
});

test('the very last Pokémon of all needs the extra confirmation; Storage and waiting newcomers count as owned', () => {
  const p = game();
  const keep = p.residents[0];
  p.residents = [keep];
  p.team = [keep.id];
  const s = St.store(p, keep.id);
  assert.ok(s.ok);
  const c = St.canRelease(p, s.id);
  assert.ok(c.ok && c.last, 'allowed, but flagged as the last one');
  const refused = St.release(p, s.id);
  assert.equal(refused.ok, false);
  assert.equal(refused.needsLast, true);
  assert.match(refused.why, /last Pokémon you own/);
  assert.equal(St.box(p).length, 1, 'nothing happened');
  const done = St.release(p, s.id, { confirmLast: true });
  assert.ok(done.ok);
  assert.equal(p.residents.length + St.box(p).length, 0);
  assert.deepEqual(clone(p.team), []);
  // The park survives being empty: time passes, the save loads, an expedition cannot start.
  P.tick(p, 3);
  const q = P.sanitize(clone(p));
  assert.equal(q.residents.length, 0);
  assert.equal(P.Expedition.canStart(q, [], 'p1').ok, false);
  // With a second park holding residents, the first park's last resident is NOT "the last of all".
  const g = game();
  const lake = openPark(g, 'lake');
  P.addResident(g, 54, { park: lake.id });
  for (const r of g.residents.filter(r => r.park === 'p1').slice(1)) rel(g, r.id);
  assert.equal(g.residents.filter(r => r.park === 'p1').length, 1);
  const lastHome = St.store(g, g.residents.find(r => r.park === 'p1').id);
  assert.equal(St.canRelease(g, lastHome.id).last, false, 'a resident of another park is still owned');
  // A Pokémon in Storage counts too: one resident plus one stored is not the last.
  const h = game();
  h.residents = [h.residents[0], h.residents[1]];
  const boxed = St.store(h, h.residents[1].id);
  assert.equal(St.canRelease(h, boxed.id).last, false, 'a resident remains');
  h.residents = [];
  assert.equal(St.canRelease(h, boxed.id).last, true, 'nobody else anywhere');
  h.pending.push({ id: h.nextId++, dex: 41, lvl: 3, seed: 2, from: 'expedition', park: 'p1' });
  assert.equal(St.canRelease(h, boxed.id).last, false, 'a newcomer waiting for a home counts too');
});

// ---------------- the reward ----------------

/** The reward worked out by hand from the table and the Pokédex (not by the code under test). */
function byHand(dex, lvl, friend, prior, spentToday) {
  const rar = G.DEX_BY[dex].rarity;
  const raw = R.base[rar - 1] + Math.min(R.level.max, Math.floor(lvl / R.level.per)) + Math.min(R.friend.max, Math.floor(friend / R.friend.per)) + (prior ? 0 : R.first);
  const row = R.repeat[Math.min(prior, R.repeat.length - 1)];
  const scaled = row.mul ? Math.max(row.min, Math.round(raw * row.mul)) : 0;
  return Math.min(scaled, Math.max(0, R.dailyCap - spentToday));
}

test('reward table: base by rarity, level and friendship bonuses (capped), first release of a species', () => {
  assert.deepEqual(clone(R.base), [2, 3, 4, 6, 8], 'rarity 1..5');
  const p = game();
  const at = (dex, lvl, friend) => P.releaseReward(p, { dex, lvl, friend }, NOW);
  // Zubat: rarity 1 -> base 2, first release +3, nothing else at level 6 / no bond.
  const z = at(41, 6, 0);
  assert.deepEqual([z.base, z.levelBonus, z.friendBonus, z.first, z.raw, z.rp], [2, 0, 0, 3, 5, 5]);
  // Level +1 per 10 (max 3), friendship +1 per 25 (max 3).
  assert.equal(at(41, 10, 0).levelBonus, 1);
  assert.equal(at(41, 30, 0).levelBonus, 3);
  assert.equal(at(41, 100, 0).levelBonus, 3, 'capped');
  assert.equal(at(41, 5, 24).friendBonus, 0);
  assert.equal(at(41, 5, 25).friendBonus, 1);
  assert.equal(at(41, 5, 75).friendBonus, 3);
  assert.equal(at(41, 5, 100).friendBonus, 3, 'capped');
  // Rarity: a Mewtwo is worth more than a Zubat; the table is what decides.
  assert.equal(at(150, 5, 0).base, 8);
  assert.equal(at(25, 5, 0).base, 3);
  for (const [dex, lvl, friend] of [[41, 6, 0], [25, 22, 60], [150, 70, 100], [7, 1, 0]]) assert.equal(at(dex, lvl, friend).rp, byHand(dex, lvl, friend, 0, 0), `species ${dex}`);
  // Pure: asking changes nothing.
  assert.equal(p.rp, 0);
  assert.equal(p.released.length, 0);
});

test('diminishing returns per species keep the +2 floor for the first two releases, then fade to nothing', () => {
  const p = game();
  const got = [];
  for (let i = 0; i < 6; i++) {
    const w = P.addResident(p, 41, { lvl: 6, friend: 0 });
    const rw = rel(p, w.id, { now: NOW }).reward;
    got.push(rw.rp);
    assert.equal(rw.rp, byHand(41, 6, 0, i, got.slice(0, i).reduce((a, b) => a + b, 0)), 'release ' + (i + 1));
  }
  assert.deepEqual(got, [5, 2, 1, 0, 0, 0], 'first 5 (2 + 3 first), then the floor of 2, then 1, then nothing');
  assert.ok(got[0] >= 2 && got[1] >= 2, 'the first prototype paid a flat +2: it stays the floor of the first two releases');
  assert.equal(p.conserve.species[41], 6);
  assert.equal(R.repeat.at(-1).mul, 0, 'the last row repeats and pays nothing');
  // A different species is unaffected.
  const other = P.addResident(p, 52, { lvl: 6, friend: 0 });
  assert.equal(rel(p, other.id, { now: NOW }).reward.rp, 5);
  // The log and the counters moved with every release.
  assert.equal(p.stats.released, 7);
  assert.equal(p.released.length, 7);
});

test('the daily cap: research from releases stops at the limit, resets on a new day, the release still goes through', () => {
  const p = game();
  const paid = [];
  // Rare Pokémon pay a lot: a level 100, bonded Mewtwo is 8 + 3 + 3 + 3 = 17.
  const rare = (dex) => P.addResident(p, dex, { lvl: 100, friend: 100 });
  const a = rare(150),
    b = rare(249),
    c = rare(150);
  const r1 = rel(p, a.id, { now: NOW }).reward;
  assert.equal(r1.rp, 17);
  assert.equal(r1.left, R.dailyCap);
  const r2 = rel(p, b.id, { now: NOW + 1000 }).reward;
  assert.equal(r2.scaled, 17, 'Lugia: first release of its own species');
  assert.equal(r2.rp, R.dailyCap - 17, 'cut by the daily cap');
  assert.equal(r2.capped, true);
  paid.push(r1.rp, r2.rp);
  assert.equal(p.conserve.rp, R.dailyCap);
  const r3 = rel(p, c.id, { now: NOW + 2000 }).reward;
  assert.equal(r3.rp, 0, 'nothing more today');
  assert.equal(p.rp, paid.reduce((x, y) => x + y, 0), 'research went up by exactly what was paid');
  assert.ok(p.residents.every(r => ![a.id, b.id, c.id].includes(r.id)), 'all three still left');
  // The next calendar day starts a new allowance (Mewtwo is now on its 3rd release: x0.25 of 14).
  const d = rare(150);
  const next = rel(p, d.id, { now: NOW + DAY }).reward;
  assert.equal(next.left, R.dailyCap);
  assert.equal(next.rp, byHand(150, 100, 100, 2, 0));
  assert.equal(p.conserve.day, P.dayKey(NOW + DAY));
  assert.equal(p.conserve.rp, next.rp);
  assert.equal(R.dailyCap, 20);
});

test('a newcomer waiting for a home and a resident pay the same reward (the old flat +2 is now the floor)', () => {
  const p = game();
  p.pending.push({ id: p.nextId++, dex: 41, lvl: 6, seed: 3, from: 'expedition', park: 'p1' });
  const w = p.pending[0];
  // In Storage a newcomer is a full record at friendship 30 (as when a park welcomes it): that step of the reward counts.
  const preview = P.releaseReward(p, { dex: 41, lvl: 6, friend: 30 }).rp;
  const res = fx.releasePending(G, p, w.id);
  assert.ok(res.ok);
  assert.equal(res.reward.rp, preview);
  assert.equal(p.rp, preview);
  assert.equal(p.released.at(-1).dex, 41);
  assert.equal(p.stats.released, 1);
  assert.equal(fx.releasePending(G, p, w.id).ok, false, 'already gone');
  assert.equal(P.releasePending(p, 12345).ok, false, 'and the park function refuses: release is from Storage only');
  // A catch with no room anywhere (waiting list full): the box takes it when it has room...
  const q = game();
  q.pending = Array.from({ length: P.MAX_PENDING }, (_, i) => ({ id: 900 + i, dex: 133, lvl: 3, seed: 1, from: 'expedition', park: 'p1' }));
  q.nextId = 1000;
  while (H.health(q, q.parks[0]).capacity.used < H.health(q, q.parks[0]).capacity.max) P.addResident(q, 74, { park: 'p1' });
  const kept = P.Expedition.welcome(q, { dex: 41, lvl: 6 }, q.parks[0], 5);
  assert.equal(kept.released, false);
  assert.match(kept.why, /waiting list is full, so it went to Storage \(1\/\d+ slots used\)/);
  assert.equal(q.stats.released, 0);
  assert.equal(q.box.at(-1).dex, 41);
  assert.equal(q.box.at(-1).friend, 30, 'a full record, as when a park welcomes it');
  // ...and only when the box is full too is it released, as the last resort, through the same reward function.
  const cap = P.Storage.capacity(q);
  while (P.Storage.capacity(q).free) q.box.push(Object.assign(P.makeResident(q, 133, { park: 'p1' }), { storedAt: 1 }));
  assert.equal(P.Storage.capacity(q).used, cap.total);
  const out = P.Expedition.welcome(q, { dex: 41, lvl: 6 }, q.parks[0], 5);
  assert.equal(out.released, true);
  assert.match(out.why, /waiting list and Storage are both full, so it went back to the wild \(\+5 research\)/);
  assert.equal(q.stats.released, 1);
  assert.equal(q.conserve.species[41], 1);
  assert.equal(q.box.length, cap.total, 'the box did not grow');
});

// ---------------- the save ----------------

test('save version 6: the released log and the conservation counters are filled in, capped and sanitized; the revision goes up once', () => {
  assert.ok(P.VERSION >= 6);
  const fresh = game();
  assert.deepEqual(clone(fresh.released), []);
  assert.deepEqual(clone(fresh.conserve), { day: '', rp: 0, species: {} });
  assert.equal(fresh.stats.released, 0);
  // A version-5 save has none of it.
  const old = clone(fresh);
  old.v = 5;
  old.rev = 9;
  delete old.released;
  delete old.conserve;
  delete old.stats.released;
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 10, 'the revision goes up once, so the upgraded copy wins a merge');
  assert.deepEqual(clone(q.released), []);
  assert.deepEqual(clone(q.conserve), { day: '', rp: 0, species: {} });
  assert.equal(q.stats.released, 0);
  assert.equal(P.sanitize(clone(q)).rev, 10, 'and not again');
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'stable');
  // Tampered values: unknown species dropped, names cleaned, counters clamped, the log capped at 50 (newest kept).
  const bad = clone(q);
  bad.released = [
    { dex: 99999, name: 'Ghost', at: 5, parkId: 'p1' },
    { dex: 25, name: '<b>Sparky</b>\u0000', at: -4, parkId: '../x' },
    { dex: 41, name: 'x'.repeat(200), at: 7, parkId: 'p1' },
    ...Array.from({ length: 80 }, (_, i) => ({ dex: 16, name: 'Pidgey', at: 100 + i, parkId: 'p1' }))
  ];
  const rawLog = clone(bad.released);
  bad.conserve = { day: 'yesterday', rp: -3, species: { 25: 5, 99999: 3, 16: 'many', 41: 5000, 52: 0 } };
  bad.stats.released = -7;
  const s = P.sanitize(bad);
  assert.equal(s.released.length, R.logMax);
  assert.deepEqual(clone(s.released.at(-1)), { dex: 16, name: 'Pidgey', at: 179, parkId: 'p1' });
  assert.ok(s.released.every(e => e.name.length <= P.NAME_MAX && P.Species.has(e.dex)));
  assert.deepEqual(clone(s.conserve), { day: '', rp: 0, species: { 25: 5, 41: 999 } });
  assert.equal(s.stats.released, 0);
  const short = P.sanitize({ ...clone(q), released: rawLog.slice(0, 3) });
  assert.deepEqual(clone(short.released.map(e => [e.dex, e.name, e.at, e.parkId])), [[25, 'Sparky', 0, ''], [41, 'x'.repeat(P.NAME_MAX), 7, 'p1']]);
});

test('the log keeps at most 50 farewells; the rev merge rule still lets the newest revision win', () => {
  const p = game();
  for (let i = 0; i < 60; i++) {
    const r = P.addResident(p, 16, { lvl: 3, friend: 0 });
    assert.ok(rel(p, r.id, { now: NOW + i * 1000 }).ok);
  }
  assert.equal(p.released.length, R.logMax);
  assert.equal(p.stats.released, 60, 'the counter is not capped by the log');
  assert.equal(p.released[0].at, NOW + 10 * 1000, 'the oldest ten fell off');
  // Merge: the copy with the higher revision wins, with its release data intact.
  G.DB.playAsGuest();
  const a = clone(p),
    b = clone(p);
  a.rev = 3;
  b.rev = 8;
  b.stats.released = 61;
  const older = clone(G.DB.save),
    newer = clone(G.DB.save);
  older.updated = 1000;
  newer.updated = 2000;
  older.park = b;
  newer.park = a;
  const merged = G.DB.merge(older, newer);
  assert.equal(merged.park.rev, 8);
  assert.equal(merged.park.stats.released, 61);
  assert.equal(merged.park.released.length, R.logMax);
});

// ---------------- the popup ----------------

/** Stores a resident of the game and returns its box record (the way to its release confirmation). */
const stored = (t, dex) => {
  const p = t.park();
  const r = p.residents.find(x => x.dex === dex);
  const s = t.G.Park.Storage.store(p, r.id);
  assert.ok(s.ok, s.why);
  t.ui.render();
  return t.G.Park.Storage.find(p, s.id);
};
const releaseBtn = t => t.q('[data-act="push"][data-arg="release"]');

test('a stored Pokémon\'s card in Storage opens a release confirmation stacked on Storage, with Keep focused', opts, async () => {
  const t = await bootClean();
  const r = stored(t, 25);
  t.ui.open('storage');
  assert.equal(t.qa('.pk-store-item').length, 1);
  const btn = releaseBtn(t);
  assert.ok(btn && /Release into the wild/.test(btn.textContent) && !btn.disabled);
  btn.focus();
  t.click(btn);
  assert.deepEqual(ids(t), ['storage', 'release']);
  assert.ok(t.q('.pk-pop.under').hasAttribute('inert'), 'Storage is kept underneath');
  const dlg = live(t);
  const txt = dlg.textContent;
  assert.match(dlg.querySelector('h2').textContent, /Release Pikachu\?/);
  assert.match(txt, /Friendship/);
  assert.match(txt, /Level/);
  assert.match(txt, /History/);
  assert.match(txt, /\+\d+/, 'the research reward');
  assert.match(txt, /permanent/i);
  assert.match(txt, /returns to the wild for good and cannot be brought back/);
  const active = t.d.activeElement;
  assert.ok(dlg.contains(active) && /^Keep Pikachu/.test(active.textContent), 'Keep has the focus by default: ' + active.outerHTML);
  assert.equal(dlg.querySelector('[data-act="release-do"]').disabled, false);
  assert.ok(t.G.Park.Storage.find(t.park(), r.id), 'opening the confirmation changes nothing');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('closing the confirmation keeps the Pokémon: Esc, the backdrop, Keep and the close button all return to Storage', opts, async () => {
  const t = await bootClean();
  const r = stored(t, 25);
  t.ui.open('storage');
  const before = JSON.stringify(t.park()).replace(/"rev":\d+/, '');
  const open = () => t.click(releaseBtn(t));
  assert.equal(t.ui.POPUPS.release.dismissOutside, true, 'the flag of the registry');
  open();
  t.key('Escape');
  assert.deepEqual(ids(t), ['storage'], 'Esc keeps');
  assert.equal(t.d.activeElement, releaseBtn(t), 'and gives the focus back to the button that opened it');
  open();
  t.click(backdrop(t));
  assert.deepEqual(ids(t), ['storage'], 'a click outside keeps');
  open();
  t.click('.pk-pop:not(.under) [data-act="popup-close"]:not(.pk-close)');
  assert.deepEqual(ids(t), ['storage'], 'Keep keeps');
  open();
  t.click('.pk-pop:not(.under) .pk-close');
  assert.deepEqual(ids(t), ['storage'], 'the close button keeps');
  assert.equal(JSON.stringify(t.park()).replace(/"rev":\d+/, ''), before, 'nothing changed in the park');
  assert.ok(t.G.Park.Storage.find(t.park(), r.id));
  t.close();
});

test('the profile of a resident has no Release button any more: Send to storage instead', opts, async () => {
  const t = await bootClean();
  const r = t.park().residents.find(x => x.dex === 25);
  t.ui.open('profile', r.id);
  assert.equal(releaseBtn(t), null, 'no way to release from a profile');
  assert.ok(!/Release into the wild/.test(live(t).textContent));
  assert.ok(t.q('[data-act="store"]') && /Send to storage/.test(t.q('[data-act="store"]').textContent));
  t.close();
});

test('confirming releases the Pokémon: the box, the log and the Pokédex follow, a farewell says what it gave', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const r = stored(t, 25);
  t.ui.open('residents');
  t.click('[data-act="push"][data-arg="storage"]');
  t.click(releaseBtn(t));
  assert.deepEqual(ids(t), ['residents', 'storage', 'release']);
  const rp = p.rp;
  const reward = t.G.Park.Storage.canRelease(p, r.id).reward.rp;
  t.click('[data-act="release-do"]');
  assert.ok(!t.G.Park.Storage.find(p, r.id), 'gone');
  assert.deepEqual(ids(t), ['residents', 'storage'], 'the confirmation closed; Storage is back');
  assert.equal(t.q(`.pk-store-item[data-box="${r.id}"]`), null, 'no longer in the box');
  assert.equal(p.rp, rp + reward + 2, 'the release research, and the Pokédex step "released one" (2 research) paid once');
  const toast = t.q('.toast');
  assert.match(toast.textContent, /Pikachu returned to the wild/);
  assert.match(toast.textContent, new RegExp(`\\+${reward} research`));
  assert.match(toast.textContent, /Pokédex: Pikachu, release one into the wild \(\+2 research\)/, 'the Pokédex step is in the farewell');
  t.key('Escape');
  assert.match(live(t).textContent, /Released into the wild \(1\)/);
  assert.equal(p.caught[25], 1, 'Pikachu is still in the Pokédex data');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the last Pokémon of all needs a second box: Release stays off until it is ticked', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const keep = p.residents[0];
  p.residents = [keep];
  p.team = [];
  const s = t.G.Park.Storage.store(p, keep.id);
  t.ui.open('release', s.id);
  const dlg = live(t);
  assert.match(dlg.textContent, /This is the last Pokémon you own/);
  const box = dlg.querySelector('input[data-act="release-ack"]');
  const go = () => live(t).querySelector('[data-act="release-do"]');
  assert.ok(box && !box.checked);
  assert.equal(go().disabled, true, 'off until the player ticks the box');
  t.click(go());
  assert.equal(t.G.Park.Storage.box(p).length, 1, 'a disabled button does nothing');
  assert.ok(/^Keep /.test(t.d.activeElement.textContent), 'Keep is still the default');
  t.click(live(t).querySelector('input[data-act="release-ack"]'));
  assert.equal(go().disabled, false, 'ticked: now it can be pressed');
  t.click(go());
  assert.equal(t.G.Park.Storage.box(p).length, 0);
  assert.equal(p.residents.length, 0);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the waiting newcomer card offers Send to storage and no release; the newcomer can be released from Storage', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.pending.push({ id: p.nextId++, dex: 41, lvl: 6, seed: 3, from: 'expedition', park: 'p1' });
  t.ui.render();
  t.ui.open('home');
  assert.equal(t.q('[data-act="release"]'), null, 'no release button');
  assert.match(live(t).textContent, /Send to storage/);
  t.click('[data-act="store-pending"]');
  assert.equal(p.pending.length, 0);
  assert.equal(p.box.length, 1);
  assert.equal(p.box[0].dex, 41);
  assert.equal(p.stats.released, 0, 'nothing was released by storing');
  t.ui.open('storage');
  t.click(releaseBtn(t));
  const want = t.G.Park.Storage.canRelease(p, p.box[0].id).reward.rp;
  assert.match(live(t).textContent, new RegExp(`\\+${want}`));
  t.click('[data-act="release-do"]');
  assert.equal(p.stats.released, 1);
  assert.match(t.q('.toast').textContent, new RegExp(`\\+${want} research`));
  await wait(10);
  t.close();
});
