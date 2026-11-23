// Headless tests of the Survivor link rules (js/link/*) and its save section (js/core/db.js).
//   node --test tests/link-rules.test.cjs
// Covers: the reward table (monotonic, caps, 5/15/40 minute values), recording a run, idempotent claims (double claim, two devices,
// replays), the companion rules (no exploit loop, nothing minted), the weekly gift, the partner eligibility table, shared shinies,
// link sanitize / merge (tampered values, caps, unknown species, size), migration of old saves and that db.js is unchanged for the
// old fields.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const G = fx.boot();
const P = G.Park,
  L = G.Link,
  LP = G.Link.Park,
  C = G.LinkConfig;
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
/** deepStrictEqual across the vm boundary (the objects of the game have another Object.prototype): compares the JSON. */
const same = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);
const MIN = 60;
const T0 = new Date(2026, 10, 23, 12, 0, 0).getTime(); // a Monday, 2026-W48
const DAYMS = 86400000;

/** A Survivor-like save around a fresh park (rank by reputation); `owned` lists the species the player owns in Survivor. */
function saveWith(o = {}) {
  const p = P.create(7, 'Calm');
  p.rep = o.rep != null ? o.rep : 25; // rank 3
  const save = { v: 3, name: 't', coins: 0, owned: {}, shiny: {}, partner: 7, tickets: { t1: 0, t10: 0 }, stats: { runs: 0, riftWins: 0 }, park: p, link: null };
  for (const d of o.owned || []) save.owned[d] = { at: T0, from: 'gacha' };
  for (const d of o.shiny || []) save.shiny[d] = { at: T0, from: 'gacha' };
  return save;
}
const run = (save, sec, bosses = 0, rifts = 0, at = T0, counts = true) => L.recordRun(save, { sec, bosses, rifts, counts }, at, () => Math.random());

// ---------------------------------------------------------------- configuration

test('the config agrees with the park: ranks, title lengths, gift table, file layout', () => {
  same(C.RANK_REP, P.Economy.RANKS.map(r => r[0]), 'Survivor keeps its own copy of the rank thresholds: they must match Economy.RANKS');
  assert.equal(C.GIFT_BY_RANK.length, P.Economy.RANKS.length);
  for (const t of C.TITLES) assert.ok(t.title.length > 0 && t.title.length <= C.TITLE_MAX, t.title);
  assert.equal(new Set(C.TITLES.map(t => t.id)).size, C.TITLES.length);
  assert.equal(new Set(C.TITLES.map(t => t.title)).size, C.TITLES.length);
  assert.equal(C.RUN.minSec, 120, 'a run counts like a ranking run (js/net/ranking.js MIN_T)');
  const fs = require('node:fs'),
    path = require('node:path');
  assert.match(fs.readFileSync(path.join(__dirname, '../js/net/ranking.js'), 'utf8'), /MIN_T = 120;/);
});

// ---------------------------------------------------------------- 1. the reward table

test('reward formula: monotonic in time, bosses and rifts; capped per delivery; zero below nothing', () => {
  let prev = { coins: -1, berries: -1, rp: -1 };
  for (let m = 2; m <= 80; m++) {
    const x = L.payOf(m * MIN, 0, 0);
    for (const k of C.RES) {
      assert.ok(x[k] >= prev[k], `${k} grows with the minutes (${m})`);
      assert.ok(x[k] <= C.PAY.perDelivery[k], `${k} stays under the per-delivery cap`);
    }
    prev = x;
  }
  for (const m of [2, 5, 15, 40]) {
    let p0 = L.payOf(m * MIN, 0, 0);
    for (let b = 1; b <= 8; b++) {
      const x = L.payOf(m * MIN, b, 0);
      for (const k of C.RES) assert.ok(x[k] >= p0[k]);
      p0 = x;
    }
    p0 = L.payOf(m * MIN, 0, 0);
    for (let r = 1; r <= 8; r++) {
      const x = L.payOf(m * MIN, 0, r);
      for (const k of C.RES) assert.ok(x[k] >= p0[k]);
      p0 = x;
    }
  }
  // a long run is capped in minutes (45) and in bosses / rifts: a 3 hour run pays the same as 45 minutes
  same(L.payOf(180 * MIN, 5, 5), L.payOf(45 * MIN, 5, 5));
  same(L.payOf(45 * MIN, 99, 99), L.payOf(45 * MIN, 5, 5));
  // nothing is negative or fractional, garbage in gives a plain number out
  for (const x of [L.payOf(-5, -1, -1), L.payOf(NaN, NaN, NaN), L.payOf('abc')]) for (const k of C.RES) assert.ok(Number.isInteger(x[k]) && x[k] >= 0);
});

test('reward formula: the values of a 5, 15 and 40 minute run (the numbers of the design doc)', () => {
  // with no boss and no rift, and with the typical ones (bosses at 3, 6, 9, 12, 15 minutes; about one rift every 5 minutes, at most 5 count)
  const rows = [
    [5, 0, 0, { coins: 5, berries: 2, rp: 0 }],
    [15, 0, 0, { coins: 15, berries: 6, rp: 1 }],
    [40, 0, 0, { coins: 30, berries: 12, rp: 2 }],
    [5, 1, 1, { coins: 12, berries: 4, rp: 1 }],
    [15, 4, 3, { coins: 39, berries: 13, rp: 3 }],
    [40, 5, 5, { coins: 60, berries: 20, rp: 5 }],
  ];
  for (const [m, b, r, want] of rows) {
    const x = L.payOf(m * MIN, b, r);
    same({ coins: x.coins, berries: x.berries, rp: x.rp }, want, `${m} min, ${b} bosses, ${r} rifts`);
  }
});

test('reward scale: a park earns far more by itself, and the daily caps hold a whole day of runs to a few park minutes', () => {
  const E = P.Economy;
  const perTick = E.incomePerTick(100, 0, 1); // a thriving park, no tips: coins per 30 s tick
  const perMinute = perTick * 2;
  const run15 = L.payOf(15 * MIN, 4, 3);
  assert.ok(run15.coins <= perMinute * 8, '15 minutes of Survivor are worth less than 8 minutes of a thriving park');
  // the cheapest park step costs more than the day's coins from one 40 minute delivery
  assert.ok(C.PAY.perDelivery.coins <= 60 && C.PAY.perDay.coins <= 150);
  assert.ok(C.PAY.perDay.rp <= 8 && C.PAY.perDay.rp < P.Economy.RELEASE.dailyCap, 'research stays the scarcest: under the release cap');
});

test('recording a run: only a run that counts like a ranking run, for an account with a park', () => {
  const s = saveWith();
  assert.equal(run(s, 119).why, 'short');
  assert.equal(s.link, null, 'a run that does not count leaves the section untouched (null until used)');
  assert.equal(run(s, 600, 0, 0, T0, false).why, 'nocount', 'test shortcuts do not count');
  assert.equal(s.link, null);
  const ok = run(s, 120);
  assert.ok(ok.ok);
  assert.equal(s.link.deliveries.length, 1);
  same(s.link.deliveries[0], { id: ok.delivery.id, at: T0, runSec: 120, bosses: 0, rifts: 0 });
  assert.equal(s.link.tot.runs, 1);
  // no park: nothing is written at all
  const none = saveWith();
  none.park = null;
  assert.equal(run(none, 900).why, 'nopark');
  assert.equal(none.link, null);
  // a park that was not started
  none.park = { started: false };
  assert.equal(run(none, 900).why, 'nopark');
  // values are clamped to what a run can have
  const big = saveWith();
  run(big, 99999, 500, 500);
  same([big.link.deliveries[0].runSec, big.link.deliveries[0].bosses, big.link.deliveries[0].rifts], [C.RUN.maxSec, C.RUN.maxBosses, C.RUN.maxRifts]);
});

test('the queue is capped (offline accumulation) and ids are unique and sort in time order', () => {
  const s = saveWith();
  for (let i = 0; i < 30; i++) run(s, 300, 0, 0, T0 + i * 1000);
  assert.equal(s.link.deliveries.length, C.QUEUE.max);
  const ids = s.link.deliveries.map(d => d.id);
  assert.equal(new Set(ids).size, ids.length);
  same(ids, [...ids].sort());
  assert.equal(s.link.deliveries[0].at, T0 + (30 - C.QUEUE.max) * 1000, 'the oldest drop first');
  // old deliveries are not waiting any more
  assert.equal(L.pending(s, T0 + 8 * DAYMS).length, 0);
  assert.equal(L.pending(s, T0 + 2 * DAYMS).length, C.QUEUE.max);
});

// ---------------------------------------------------------------- idempotent claims

test('claiming pays the park once: berries, coins and research by the formula, then nothing', () => {
  const s = saveWith();
  run(s, 15 * MIN, 4, 3);
  const p = s.park,
    before = { coins: p.coins, berries: p.berries, rp: p.rp };
  const c = LP.claimSupplies(s, T0);
  assert.equal(c.n, 1);
  same(c.paid, { coins: 39, berries: 13, rp: 3 });
  assert.equal(p.coins, before.coins + 39);
  assert.equal(p.berries, before.berries + 13);
  assert.equal(p.rp, before.rp + 3);
  assert.equal(s.link.deliveries.length, 0);
  assert.equal(s.link.claimed.length, 1);
  assert.equal(s.link.log.length, 1);
  // a second claim, and a replay of the delivery record, pay nothing
  const snap = clone(p);
  assert.equal(LP.claimSupplies(s, T0 + 1000).n, 0);
  same(p, snap);
  const again = clone(s);
  again.link.deliveries.push({ id: s.link.claimed[0], at: T0, runSec: 900, bosses: 4, rifts: 3 });
  assert.equal(LP.claimSupplies(again, T0 + 2000).n, 0, 'a replayed record is already claimed');
});

test('per-day cap: a delivery that the cap leaves with nothing waits for tomorrow; a partly cut one pays what is left', () => {
  const s = saveWith();
  for (let i = 0; i < 6; i++) run(s, 40 * MIN, 5, 5, T0 + i * 1000); // 60 coins each: 360 in all
  const c = LP.claimSupplies(s, T0 + 10000);
  assert.equal(c.paid.coins, C.PAY.perDay.coins, 'never more than the day cap');
  assert.ok(c.paid.berries <= C.PAY.perDay.berries && c.paid.rp <= C.PAY.perDay.rp);
  assert.ok(c.cut);
  const left = L.pending(s, T0 + 10000);
  assert.ok(left.length >= 1, 'the rest waits');
  assert.equal(LP.claimSupplies(s, T0 + 20000).n, 0, 'the same day: still nothing');
  // tomorrow the waiting ones are paid, again up to the cap
  const t = LP.claimSupplies(s, T0 + DAYMS + 1000);
  assert.ok(t.n >= 1);
  assert.ok(t.paid.coins <= C.PAY.perDay.coins);
  // the whole queue is empty after enough days, and what was paid in each day never passed the cap
  for (let d = 2; d < 6; d++) {
    const x = LP.claimSupplies(s, T0 + d * DAYMS + 1000);
    assert.ok(x.paid.coins <= C.PAY.perDay.coins);
  }
  assert.equal(L.pending(s, T0 + 6 * DAYMS - 5).length, 0);
});

test('a clock set back keeps the tighter ledger (the day cap cannot be reset by going back)', () => {
  const s = saveWith();
  for (let i = 0; i < 4; i++) run(s, 40 * MIN, 5, 5, T0 + DAYMS + i * 1000);
  LP.claimSupplies(s, T0 + DAYMS + 5000);
  const paid = s.link.day.coins;
  run(s, 40 * MIN, 5, 5, T0 + DAYMS + 9000);
  const c = LP.claimSupplies(s, T0 + 100); // a clock that went back a day
  assert.equal(s.link.day.coins, paid, 'the ledger of the later day stays');
  assert.equal(c.n, 0);
});

test('two devices: a delivery claimed anywhere stays claimed after the merge, and is never paid twice', () => {
  const base = saveWith();
  run(base, 15 * MIN, 4, 3);
  run(base, 5 * MIN, 1, 1, T0 + 5000);
  const A = clone(base),
    B = clone(base);
  // device A claims both; device B (offline) claims both too
  LP.claimSupplies(A, T0 + 10000);
  A.park.rev++;
  LP.claimSupplies(B, T0 + 20000);
  B.park.rev += 2; // the other device's park copy is the newer one
  A.updated = 1;
  B.updated = 2;
  const m = G.DB.merge(A, B);
  assert.equal(m.link.deliveries.length, 0);
  assert.equal(m.link.claimed.length, 2);
  // the park of ONE device survived (merged whole by its revision): what it paid is paid once, never doubled
  const once = base.park.coins + 39 + 12;
  assert.equal(m.park.coins, once, 'the surviving park copy holds the payments exactly once');
  // merging again, in either order, changes nothing
  same(G.DB.merge(m, A).link, m.link);
  same(G.DB.merge(B, A).link.claimed, m.link.claimed);
  // a stale copy (before the claim) cannot bring the deliveries back
  const stale = clone(base);
  stale.updated = 3;
  const m2 = G.DB.merge(m, stale);
  assert.equal(m2.link.deliveries.length, 0);
  assert.equal(L.pending(m2, T0 + 30000).length, 0);
  // and its park (older revision) does not win either
  assert.equal(m2.park.rev >= m.park.rev, true);
});

test('claimed ids are capped, and an id that fell off the list is still refused (the floor)', () => {
  const s = saveWith();
  s.park.rep = 0;
  const all = [];
  for (let i = 0; i < C.QUEUE.claimedMax + 40; i++) {
    run(s, 120, 0, 0, T0 + i * 100);
    all.push(s.link.deliveries[s.link.deliveries.length - 1]);
    // claim on a fresh day each time so the day cap never holds anything back
    LP.claimSupplies(s, T0 + i * 100);
    s.link.day = { d: '', coins: 0, berries: 0, rp: 0 };
  }
  assert.ok(s.link.claimed.length <= C.QUEUE.claimedMax);
  assert.ok(s.link.floor > '', 'what fell off the list raised the floor');
  // replay the very first delivery: refused
  const before = s.park.coins;
  s.link.deliveries.push(all[0]);
  assert.equal(L.pending(s, T0 + 5000).length, 0);
  assert.equal(LP.claimSupplies(s, T0 + 5000).n, 0);
  assert.equal(s.park.coins, before);
  // sanitize drops it too
  L.sanitize(s.link, T0 + 5000);
  assert.equal(s.link.deliveries.length, 0);
});

// ---------------------------------------------------------------- 2. companions

test('a companion is a copy: Survivor ownership is untouched, the species lives in the park, nothing is minted', () => {
  const s = saveWith({ owned: [25, 6, 150, 7], shiny: [6] });
  const p = s.park,
    before = { coins: p.coins, rp: p.rp, rep: p.rep, berries: p.berries, owned: clone(s.owned), shiny: clone(s.shiny), conserve: clone(p.conserve), stats: clone(p.stats) };
  const list = LP.inviteList(s);
  same(list.map(r => r.dex), [6, 7, 25, 150]);
  assert.equal(list.find(r => r.dex === 150).ok, false, 'legendary: species rules');
  assert.match(list.find(r => r.dex === 150).why, /Legendary/);
  assert.ok(list.find(r => r.dex === 6).shiny);
  const r = LP.invite(s, 25, { seed: 5 });
  assert.ok(r.ok);
  assert.equal(r.kind, 'park');
  const pk = p.residents.find(x => x.dex === 25 && x.from === 'survivor');
  assert.ok(pk, 'it lives in a park');
  assert.equal(pk.friend, C.COMPANION.friend);
  assert.equal(pk.lvl, L.companionLevel(25));
  assert.equal(pk.hist[0].k, 'invite', 'a history line');
  assert.equal(pk.shiny, undefined, 'a normal species: no shiny flag');
  // nothing minted: no coins, no research, no reputation, no Pokédex payout, no release counters
  assert.equal(p.coins, before.coins);
  assert.equal(p.rp, before.rp);
  assert.equal(p.rep, before.rep);
  assert.equal(p.berries, before.berries);
  P.commit(p); // every commit collects the Pokédex steps: the companion's species must not pay any
  assert.equal(p.rp, before.rp, 'the first-time Pokédex research of the species is not paid');
  assert.equal(p.rep, before.rep);
  same(s.owned, before.owned);
  same(s.shiny, before.shiny);
  same(p.conserve, before.conserve);
  assert.ok(s.link.companions[25]);
  // each species once
  assert.equal(LP.canInvite(s, 25).ok, false);
  assert.match(LP.invite(s, 25).why, /once/);
  assert.equal(p.residents.filter(x => x.from === 'survivor').length, 1);
  // not owned in Survivor: refused
  assert.equal(LP.invite(s, 1).ok, false);
  assert.equal(LP.invite(s, 9999).ok, false);
});

test('a shiny owned in Survivor makes the companion shiny (flag, saved and sanitized); the flag is only ever true or absent', () => {
  const s = saveWith({ owned: [25], shiny: [25] });
  const inv = LP.invite(s, 25, { seed: 3 });
  assert.ok(inv.ok && inv.shiny);
  const r = s.park.residents.find(x => x.dex === 25 && x.from === 'survivor');
  assert.equal(r.shiny, true);
  const cp = clone(s.park);
  P.sanitize(cp);
  assert.equal(cp.residents.find(x => x.id === r.id).shiny, true);
  // other values are cleaned: only `true` survives, a false one is removed
  cp.residents[0].shiny = 'yes';
  cp.residents[1].shiny = false;
  P.sanitize(cp);
  assert.equal(cp.residents[0].shiny, true);
  assert.ok(!('shiny' in cp.residents[1]));
  assert.ok(!('shiny' in P.makeResident(s.park, 25, { seed: 1 })));
  assert.equal(P.makeResident(s.park, 25, { seed: 1, shiny: true }).shiny, true, 'the hook for the shiny encounters of a later job');
});

test('companions are housed like newcomers: another park, the waiting list, then Storage; nothing is lost; none when everything is full', () => {
  const s = saveWith({ owned: [10, 11, 12, 13, 14, 15] });
  const p = s.park;
  // fill every park: the plan must fall back to the waiting list
  const full = () => {
    for (const pk of p.parks) {
      const cap = P.Habitats.health(p, pk).capacity;
      pk.__cap = cap.max;
    }
  };
  full();
  // force "no room in the park" by making canHouse fail
  const canHouse = P.canHouse;
  P.canHouse = () => ({ ok: false, why: 'full' });
  try {
    for (let i = 0; i < P.MAX_PENDING; i++) p.pending.push({ id: 900 + i, dex: 19, lvl: 3, seed: 1, from: 'expedition', park: p.parks[0].id });
    // the waiting list is full: Storage
    const a = LP.invite(s, 10, { seed: 1 });
    assert.equal(a.kind, 'storage');
    assert.ok(p.box.some(r => r.dex === 10 && r.from === 'survivor' && r.friend === C.COMPANION.friend));
    // Storage full too: refused with the reason, and the record is NOT consumed
    while (P.Storage.capacity(p).free > 0) P.Storage.putNewcomer(p, { dex: 19, lvl: 3, seed: 1, from: 'expedition', park: p.parks[0].id });
    const b = LP.invite(s, 11);
    assert.equal(b.ok, false);
    assert.match(b.why, /No room anywhere/);
    assert.ok(!s.link.companions[11]);
    assert.ok(LP.inviteList(s).find(r => r.dex === 11 && !r.ok), 'the list shows the disabled row and its reason');
    // free one waiting place: it waits for a home (never lost)
    p.pending.pop();
    const c = LP.invite(s, 11, { seed: 2 });
    assert.equal(c.kind, 'pending');
    const w = p.pending.find(x => x.dex === 11);
    assert.equal(w.from, 'survivor');
    assert.equal(w.lvl, L.companionLevel(11));
    // placing it later: friendship 30, no reputation
    P.canHouse = canHouse;
    const rep = p.rep;
    const placed = P.placePending(p, w.id, p.parks[0].id);
    assert.ok(placed.ok, placed.why);
    assert.equal(placed.resident.from, 'survivor');
    assert.equal(placed.resident.friend, 30);
    assert.equal(p.rep, rep, 'a companion brings no reputation, not even when it moves in later');
    assert.equal(placed.resident.hist[0].k, 'invite');
  } finally {
    P.canHouse = canHouse;
  }
});

test('NO EXPLOIT: invite, store, release and invite again mint nothing, and the species cannot be invited twice', () => {
  const s = saveWith({ owned: [25] });
  const p = s.park;
  p.rp = 5;
  const snap = { coins: p.coins, rp: p.rp, rep: p.rep, berries: p.berries };
  LP.invite(s, 25, { seed: 9 });
  const r = p.residents.find(x => x.from === 'survivor');
  // release only from Storage
  assert.ok(P.Storage.store(p, r.id).ok);
  const rec = p.box.find(x => x.id === r.id);
  const reward = P.releaseReward(p, rec);
  assert.equal(reward.rp, 0);
  assert.equal(reward.companion, true);
  const out = P.Storage.release(p, r.id, { confirmLast: true });
  assert.ok(out.ok);
  assert.equal(out.reward.rp, 0, 'releasing a companion pays no research');
  P.commit(p);
  same({ coins: p.coins, rp: p.rp, rep: p.rep, berries: p.berries }, snap, 'no coins, research, reputation or berries came out of it');
  assert.equal(p.conserve.species[25], undefined, 'the release counter of the species is untouched (a real release still pays in full)');
  assert.equal(p.stats.released, 0);
  assert.ok(p.released.some(e => e.dex === 25), 'only the farewell is logged');
  // the record is permanent: it can never be invited again, however it was lost
  assert.equal(LP.canInvite(s, 25).ok, false);
  assert.equal(LP.invite(s, 25).ok, false);
  assert.equal(p.residents.concat(p.box, p.pending).filter(x => x.dex === 25 && x.from === 'survivor').length, 0);
  // a real release of the same species afterwards pays as a first release
  const real = { dex: 25, lvl: 3, friend: 0, from: 'expedition' };
  assert.equal(P.releaseReward(p, real).first, E_FIRST());
  function E_FIRST() {
    return P.Economy.RELEASE.first;
  }
});

test('companion arrival does not pay the Pokédex steps, and the starter roster of the park is not touched', () => {
  const s = saveWith({ owned: [143] });
  const p = s.park,
    before = { rp: p.rp, rep: p.rep };
  LP.invite(s, 143, { seed: 4 });
  P.commit(p);
  assert.equal(p.rp, before.rp);
  assert.equal(p.rep, before.rep);
  assert.ok(p.dex[143].ms.includes('seen') && p.dex[143].ms.includes('caught'), 'marked as done without a payout');
  assert.equal(p.dex[143].caught, 0, 'not counted as welcomed by a catch (the titles and the partner rule do not count it)');
  assert.equal(P.Dex.stateOf(p, 143), 'owned', 'the Pokédex entry opens');
});

// ---------------------------------------------------------------- 3. the weekly gift

test('weekly gift by park rank: 0, 1, 1, 2, 3 tickets, once per ISO week, claimed when the Survivor menu opens', () => {
  const rows = [[0, 1, 0], [10, 2, 1], [25, 3, 1], [45, 4, 2], [70, 5, 3]];
  for (const [rep, rank, n] of rows) {
    const s = saveWith({ rep });
    assert.equal(L.parkRank(s), rank);
    const g = L.giftInfo(s, T0);
    assert.equal(g.n, n);
    const r = L.claimGift(s, T0);
    if (!n) {
      assert.equal(r.ok, false);
      assert.equal(s.tickets.t1, 0);
      assert.equal(s.link, null, 'no gift: the section is not even created');
    } else {
      assert.ok(r.ok);
      assert.equal(s.tickets.t1, n);
      assert.equal(L.claimGift(s, T0 + 1000).ok, false, 'the same week: nothing');
      assert.equal(L.claimGift(s, T0 + 5 * DAYMS).ok, false, 'Sunday of the same ISO week: nothing');
      assert.equal(s.tickets.t1, n);
      assert.equal(L.claimGift(s, T0 + 7 * DAYMS).ok, true, 'the next ISO week');
      assert.equal(s.tickets.t1, 2 * n);
    }
  }
  // no park, no gift
  const none = saveWith();
  none.park = null;
  assert.equal(L.claimGift(none, T0).ok, false);
  // a clock set back never pays a week twice
  const s = saveWith();
  L.claimGift(s, T0 + 7 * DAYMS);
  assert.equal(L.claimGift(s, T0).ok, false);
});

test('ISO weeks: Monday starts a week, the year boundary follows ISO 8601', () => {
  const w = (y, m, d) => L.isoWeek(new Date(y, m - 1, d, 12).getTime());
  assert.equal(w(2026, 11, 22), '2026-W47'); // Sunday
  assert.equal(w(2026, 11, 23), '2026-W48'); // Monday
  assert.equal(w(2026, 1, 1), '2026-W01');
  assert.equal(w(2024, 12, 30), '2025-W01');
  assert.equal(w(2027, 1, 3), '2026-W53');
  assert.equal(w(2027, 1, 4), '2027-W01');
});

test('the weekly gift through the real save: two devices that both claim it offline merge into ONE gift', async () => {
  const Gx = fx.boot();
  const r = await Gx.DB.register('gifter', 'pass1234');
  assert.ok(r.ok);
  const sv = Gx.DB.save;
  sv.park = Gx.Park.create(7, 'Calm');
  sv.park.rep = 45; // rank 4: 2 tickets
  const start = sv.tickets.t1;
  const A = JSON.parse(JSON.stringify(sv)),
    B = JSON.parse(JSON.stringify(sv));
  // device A claims through the real save (credited once under a name of the week)
  assert.ok(Gx.Link.claimGift(sv, T0).ok);
  assert.equal(sv.tickets.t1, start + 2);
  // device B only has the old copy: it claims too, with its own save object
  Object.assign(A, JSON.parse(JSON.stringify(sv)));
  const Bsave = B;
  Bsave.tickets = { t1: start, t10: 0 };
  Bsave.led = { base: { c: [Bsave.coins, 0], t1: [start, 0], t10: [0, 0] } };
  Bsave.link = null;
  Bsave.led['gift2026W48'] = { t1: [2, 0] }; // what creditOnce writes on that device
  Bsave.tickets.t1 = start + 2;
  Bsave.link = Gx.Link.blank();
  Bsave.link.gifts = { week: '2026-W48', count: 2 };
  Bsave.updated = (sv.updated || 0) + 10;
  const m = Gx.DB.merge(JSON.parse(JSON.stringify(sv)), Bsave);
  assert.equal(m.tickets.t1, start + 2, 'one gift, not two');
  assert.equal(m.link.gifts.week, '2026-W48');
  assert.equal(Gx.DB.merge(m, sv).tickets.t1, start + 2);
});

// ---------------------------------------------------------------- 4. partners

/** A save whose park has residents of `from` at friendship 100. */
function partnerSave(rows, o = {}) {
  const s = saveWith(o);
  const p = s.park;
  p.residents = [];
  p.box = [];
  for (const [dex, from, extra] of rows) {
    const r = P.makeResident(p, dex, { seed: dex, from, park: p.parks[0].id });
    r.friend = 100;
    Object.assign(r, extra || {});
    p.residents.push(r);
  }
  return s;
}

test('partner eligibility table: the species counts per rarity and what the rules let through', () => {
  const by = {};
  for (const d of G.DEX) {
    const k = d.leg ? 'leg' : d.rarity;
    by[k] = (by[k] || 0) + 1;
  }
  same(by, { 1: 234, 2: 171, 3: 248, 4: 211, 5: 16, leg: 87 }, 'the Pokédex numbers the design doc reports');
  const ok = G.DEX.filter(d => L.partnerSpeciesOk(d.dex));
  assert.equal(ok.length, 234 + 171 + 248, 'rarity 1-3 and not legendary (all have sprites)');
  for (const d of G.DEX) {
    const should = !d.leg && d.rarity <= C.PARTNER.maxRarity;
    assert.equal(L.partnerSpeciesOk(d.dex), should, d.name);
  }
  assert.equal(L.partnerSpeciesOk(150), false); // Mewtwo: legendary
  assert.equal(L.partnerSpeciesOk(149), G.DEX_BY[149].rarity <= 3);
  assert.equal(L.partnerSpeciesOk(99999), false);
  // the species the park can ever give out (caught or hatched there): counted for the owner
  const parkSpecies = G.DEX.filter(d => P.Species.has(d.dex));
  assert.ok(parkSpecies.length >= 900);
});

test('partner unlock: friendship 100, caught or hatched in the park, normal form, rarity <= 3, not legendary', () => {
  const s = partnerSave([
    [16, 'expedition'], // Pidgey: ok
    [41, 'hatched'], // Zubat: ok
    [130, 'expedition'], // Gyarados: rarity 4
    [150, 'expedition'], // Mewtwo: legendary
    [129, 'expedition', { shiny: true }], // shiny: never
    [19, 'start'], // the starting roster
    [52, 'survivor'], // a companion
    [27, 'expedition', { friend: 99 }], // not yet
    [10, 'expedition'], // Caterpie: ok but owned already
  ]);
  s.owned[10] = { at: T0, from: 'gacha' };
  same(L.partnerCandidates(s), [16, 41]);
  const before = clone(s.park);
  const got = L.unlockPartners(s, T0);
  same(got, [16, 41]);
  assert.equal(s.owned[16].from, 'park');
  assert.equal(s.owned[41].from, 'park');
  same(Object.keys(s.link.partners).sort(), ['16', '41']);
  assert.equal(s.link.tot.partners, 2);
  same(s.park, before, 'unlocking never consumes or changes the resident (nor anything in the park)');
  for (const d of [130, 150, 129, 19, 52, 27]) assert.ok(!s.owned[d], 'not unlocked: ' + d);
  assert.equal(s.owned[10].from, 'gacha', 'a species already owned keeps its own record');
  // once per species
  same(L.unlockPartners(s, T0 + DAYMS), []);
});

test('partner unlock: at most 2 a week, the rest wait for the next ISO week; once per species forever', () => {
  const s = partnerSave([[16, 'expedition'], [41, 'expedition'], [19, 'expedition'], [21, 'expedition']]);
  assert.equal(L.partnerRoom(s, T0), 2);
  same(L.unlockPartners(s, T0), [16, 19]);
  assert.equal(L.partnerRoom(s, T0), 0);
  same(L.unlockPartners(s, T0 + 3 * DAYMS), [], 'same week');
  same(L.unlockPartners(s, T0 + 7 * DAYMS), [21, 41], 'next week: the rest');
  // the weekly counter cannot be reset by losing the species: it is recorded in the link section
  delete s.owned[16];
  same(L.unlockPartners(s, T0 + 14 * DAYMS), [], 'already unlocked once: never again');
  assert.ok(!s.owned[16]);
});

test('partner unlock also reads Storage, and a released resident does not matter once unlocked', () => {
  const s = partnerSave([[16, 'expedition']]);
  const p = s.park;
  const r = p.residents.pop();
  r.storedAt = T0;
  p.box.push(r);
  same(L.unlockPartners(s, T0), [16]);
});

// ---------------------------------------------------------------- 5. shared shinies, titles

test('shared shinies: save.shiny drives the park; the companion and the flag are the only things that change', () => {
  const s = saveWith({ owned: [25, 6], shiny: [6] });
  assert.equal(L.shinyOwned(s, 6), true);
  assert.equal(L.shinyOwned(s, 25), false);
  assert.equal(LP.shinyOf(s, 6), true);
  assert.equal(L.shinyOwned(null, 6), false);
});

test('park titles: rank, species caught, hatched, parks owned, all biomes; ids and names are unique and at most 40 characters', () => {
  const s = saveWith({ rep: 0 });
  const names = () => L.titles(s).map(t => t.title);
  same(names(), ['Sanctuary Keeper']);
  s.park.rep = 70;
  same(names().slice(0, 5), ['Sanctuary Keeper', 'Community Host', 'Reserve Warden', 'Research Chief', 'World Guardian']);
  for (let i = 0; i < 25; i++) s.park.dex[1000 + i] = { caught: 1 };
  assert.ok(names().includes('Wild Friend'));
  assert.ok(!names().includes('Species Scout'));
  for (let i = 0; i < 75; i++) s.park.dex[2000 + i] = { caught: 2 };
  assert.ok(names().includes('Species Scout'));
  s.park.stats.hatched = 10;
  assert.ok(names().includes('Egg Whisperer'));
  s.park.parks = ['meadow', 'forest', 'lake'].map((b, i) => ({ id: 'p' + (i + 1), biome: b }));
  assert.ok(names().includes('Landowner'));
  assert.ok(!names().includes('Biome Master'));
  s.park.parks = P.Biomes.LIST.map((b, i) => ({ id: 'p' + (i + 1), biome: b.id }));
  assert.ok(names().includes('Biome Master'));
  // a companion is not a "species caught"
  const c = saveWith({ owned: [143], rep: 0 });
  const facts0 = L.parkFacts(c.park).species;
  assert.ok(LP.invite(c, 143).ok);
  assert.equal(L.parkFacts(c.park).species, facts0, 'an invited companion is not a species caught or hatched in the park');
  assert.equal(c.park.dex[143].caught, 0);
  // no park, no titles
  same(L.titles({ park: null }), []);
  same(L.titles(null), []);
});

// ---------------------------------------------------------------- link sanitize and merge

test('sanitize: tampered values, unknown species, bad ids, caps and unknown keys are repaired', () => {
  const id = i => L.newId(T0 + i, () => 0.5);
  const raw = {
    v: 99,
    hack: 'x',
    deliveries: [
      { id: id(1), at: T0, runSec: 1e12, bosses: -3, rifts: 'many' },
      { id: 'not an id', at: T0, runSec: 5 },
      { id: id(1), at: T0, runSec: 120 }, // a duplicate
      null,
      { id: id(2), at: T0 - 10 * DAYMS, runSec: 600 }, // too old
      ...Array.from({ length: 40 }, (_, i) => ({ id: id(100 + i), at: T0 - 1000, runSec: 300, bosses: 1, rifts: 1 })),
    ],
    claimed: [id(1000), id(1000), 5, 'x', ...Array.from({ length: 400 }, (_, i) => id(2000 + i))],
    floor: 'garbage',
    log: [{ id: id(1), at: T0, runSec: 5, coins: 1e12, berries: -1, rp: 'x' }, { id: 'no' }, ...Array.from({ length: 30 }, (_, i) => ({ id: id(500 + i), at: T0 + i, runSec: 300, coins: 3, berries: 1, rp: 0 }))],
    day: { d: 'yesterday', coins: 5 },
    companions: { 25: { at: T0 }, 99999: { at: T0 }, abc: { at: 1 }, 6: 'x', 7: { at: 'x' } },
    partners: { 16: { at: T0, told: 1 }, 0: { at: 1 }, 150: { at: T0 } },
    gifts: { week: 'someday', count: 1e9 },
    pw: { week: '2026-W48', n: -4 },
    tot: { runs: 1e15, coins: 'x', hack: 1 },
  };
  const out = L.sanitize(clone(raw), T0);
  same(Object.keys(out).sort(), Object.keys(L.blank()).sort(), 'only the known keys');
  assert.equal(out.v, 1);
  assert.ok(out.deliveries.length <= C.QUEUE.max);
  assert.ok(out.deliveries.every(d => d.runSec <= C.RUN.maxSec && d.bosses >= 0 && Number.isInteger(d.rifts)));
  assert.equal(new Set(out.deliveries.map(d => d.id)).size, out.deliveries.length);
  assert.ok(out.deliveries.every(d => T0 - d.at <= C.QUEUE.maxAgeDays * DAYMS));
  assert.ok(out.claimed.length <= C.QUEUE.claimedMax);
  assert.ok(out.claimed.every(x => /^[0-9a-z]{9}-[0-9a-z]{4}$/.test(x)));
  assert.ok(out.floor > '', 'what was cut from the claimed ids is covered by the floor');
  assert.ok(out.deliveries.every(d => d.id > out.floor && !out.claimed.includes(d.id)));
  assert.ok(out.log.length <= C.QUEUE.logMax);
  assert.ok(out.log.every(e => e.coins <= 1e5 && e.berries >= 0));
  assert.equal(out.day.d, '');
  same(Object.keys(out.companions), ['7', '25']);
  assert.equal(out.companions[7].at, 0);
  same(out.partners, { 16: { at: T0, told: 1 }, 150: { at: T0 } }, 'known species only (a legendary record is kept as data: the rules never unlock it)');
  same(out.gifts, { week: '', count: 1000 });
  same(out.pw, { week: '2026-W48', n: 0 });
  assert.ok(out.tot.runs <= 1e9 && out.tot.coins === 0 && !('hack' in out.tot));
  // sanitize is idempotent and works in place
  const twice = clone(out);
  L.sanitize(twice, T0);
  same(twice, out);
  const holder = { a: 1 };
  assert.equal(L.sanitize(holder, T0), holder);
  assert.equal(L.sanitize(null), null);
  assert.equal(L.sanitize([]), null);
  assert.equal(L.sanitize('x'), null);
});

test('merge: union and max, commutative, idempotent; counters take the max; nobody undoes anybody', () => {
  const A = saveWith({ owned: [25] }),
    B = clone(A);
  run(A, 300, 1, 1, T0);
  run(B, 600, 2, 1, T0 + 5000);
  LP.invite(A, 25, { seed: 1 });
  B.link = B.link || L.ensure(B);
  B.link.partners[16] = { at: T0 + 10 };
  B.link.gifts = { week: '2026-W48', count: 2 };
  A.link.gifts = { week: '2026-W47', count: 3 };
  A.link.pw = { week: '2026-W48', n: 1 };
  B.link.pw = { week: '2026-W48', n: 2 };
  A.link.day = { d: '2026-11-22', coins: 90, berries: 1, rp: 1 };
  B.link.day = { d: '2026-11-23', coins: 10, berries: 2, rp: 0 };
  A.link.tot.coins = 70;
  B.link.tot.coins = 30;
  const m = L.merge(A.link, B.link, T0 + 20000);
  const m2 = L.merge(B.link, A.link, T0 + 20000);
  same(m, m2, 'commutative');
  same(L.merge(m, m, T0 + 20000), m, 'idempotent');
  same(L.merge(m, A.link, T0 + 20000), m);
  assert.equal(m.deliveries.length, 2, 'both devices\' runs');
  assert.ok(m.companions[25] && m.partners[16]);
  same(m.gifts, { week: '2026-W48', count: 2 }, 'the later week wins');
  same(m.pw, { week: '2026-W48', n: 2 }, 'same week: the max');
  same(m.day, { d: '2026-11-23', coins: 10, berries: 2, rp: 0 }, 'the later day wins');
  assert.equal(m.tot.coins, 70);
  assert.equal(m.tot.runs, 1, 'a ledger counter takes the max of the two, it never adds');
  // a claimed id stays claimed and removes the delivery of the other side
  const id0 = A.link.deliveries[0].id;
  const C1 = clone(A.link);
  C1.deliveries = [];
  C1.claimed = [id0];
  const mm = L.merge(A.link, C1, T0 + 20000);
  assert.ok(!mm.deliveries.some(d => d.id === id0));
  assert.ok(mm.claimed.includes(id0));
  // null sides
  same(L.merge(null, null), null);
  same(L.merge(A.link, null, T0 + 20000), L.sanitize(clone(A.link), T0 + 20000));
  same(L.merge(undefined, B.link, T0 + 20000), L.sanitize(clone(B.link), T0 + 20000));
  assert.equal(L.merge('x', 5), null);
});

test('size: the largest link section stays small (every list capped, every species once)', () => {
  const l = L.blank();
  const rnd = () => 0.7;
  for (let i = 0; i < 50; i++) l.deliveries.push({ id: L.newId(T0 + i, rnd), at: T0, runSec: 7200, bosses: 20, rifts: 40 });
  for (let i = 0; i < 500; i++) l.claimed.push(L.newId(T0 + i, rnd));
  for (let i = 0; i < 30; i++) l.log.push({ id: L.newId(T0 + i, rnd), at: T0, runSec: 7200, coins: 99999, berries: 99999, rp: 99999 });
  for (const d of G.DEX) {
    l.companions[d.dex] = { at: T0 };
    l.partners[d.dex] = { at: T0, told: 1 };
  }
  L.sanitize(l, T0 + 1000);
  const bytes = JSON.stringify(l).length;
  assert.ok(bytes < 90000, 'the link section is at most about 90 KB even with every species in both lists: ' + bytes);
  assert.ok(l.deliveries.length <= C.QUEUE.max && l.claimed.length <= C.QUEUE.claimedMax && l.log.length <= C.QUEUE.logMax);
  assert.equal(Object.keys(l).length, 11);
});

// ---------------------------------------------------------------- the save (db.js)

test('db.js: a new save has link: null; sanitize and merge carry the section; an old save without it migrates untouched', async () => {
  const Gx = fx.boot();
  await Gx.DB.register('olduser', 'pass1234');
  const s = Gx.DB.save;
  assert.equal(s.link, null);
  assert.equal(s.v, 3, 'the Survivor save VERSION is unchanged: a null section needs no migration');
  // an old save: no link key at all
  const old = JSON.parse(JSON.stringify(s));
  delete old.link;
  const merged = Gx.DB.merge(old, JSON.parse(JSON.stringify(s)));
  assert.equal(merged.link, null);
  // a save with a link merges with one without it: the link is kept
  const withLink = JSON.parse(JSON.stringify(s));
  withLink.park = Gx.Park.create(7, 'Calm');
  Gx.Link.recordRun(withLink, { sec: 300, bosses: 1, rifts: 0, counts: true }, Date.now());
  withLink.updated = (s.updated || 0) + 1;
  const m = Gx.DB.merge(JSON.parse(JSON.stringify(old)), withLink);
  assert.equal(m.link.deliveries.length, 1);
  assert.equal(Gx.DB.merge(withLink, old).link.deliveries.length, 1);
  // loading through the real path (login -> migrate -> sanitize) repairs a tampered section
  const store = {};
  const G2 = fx.boot({ store });
  await G2.DB.register('tamper', 'pass1234');
  const key = 'ps.save.tamper';
  const raw = JSON.parse(store[key]);
  raw.link = { deliveries: [{ id: 'zzz' }], companions: { 99999: { at: 1 } }, junk: true };
  store[key] = JSON.stringify(raw);
  const out = await G2.DB.login('tamper', 'pass1234');
  assert.ok(out.ok);
  same(Object.keys(G2.DB.save.link).sort(), Object.keys(G2.Link.blank()).sort());
  same(G2.DB.save.link.companions, {});
  raw.link = 'a string';
  store[key] = JSON.stringify(raw);
  await G2.DB.login('tamper', 'pass1234');
  assert.equal(G2.DB.save.link, null);
});

test('db.js: the old fields behave as before (merge of owned, shiny, coins and tickets ledgers, upgrades, stats)', async () => {
  const Gx = fx.boot();
  await Gx.DB.register('ledger', 'pass1234');
  const base = Gx.DB.save;
  const a = JSON.parse(JSON.stringify(base)),
    b = JSON.parse(JSON.stringify(base));
  a.owned[1] = { at: 5, from: 'gacha' };
  b.owned[1] = { at: 9, from: 'wild' };
  b.shiny[4] = { at: 7, from: 'gacha' };
  a.stats.runs = 3;
  b.stats.runs = 8;
  a.updated = 10;
  b.updated = 20;
  const m = Gx.DB.merge(a, b);
  same(m.owned[1], { at: 5, from: 'gacha' }, 'the earliest acquisition wins');
  assert.ok(m.shiny[4]);
  assert.equal(m.stats.runs, 8);
  assert.equal(m.park, null);
  assert.equal(m.link, null);
  // the ledger: two devices' earnings add up
  a.led = { d1: { c: [100, 0], t1: [5, 0] } };
  b.led = { d2: { c: [50, 0], t1: [2, 0] } };
  a.coins = 100;
  a.tickets = { t1: 5, t10: 0 };
  b.coins = 50;
  b.tickets = { t1: 2, t10: 0 };
  const m2 = Gx.DB.merge(a, b);
  assert.equal(m2.coins, 150);
  assert.equal(m2.tickets.t1, 7);
  // the park section is still merged whole by its revision
  a.park = { rev: 3, v: 13, tag: 'a' };
  b.park = { rev: 5, v: 13, tag: 'b' };
  assert.equal(Gx.DB.merge(a, b).park.tag, 'b');
  assert.equal(Gx.DB.merge(b, a).park.tag, 'b');
});

test('db.js creditOnce: a named credit is applied once, survives a merge once, and refuses guests and bad names', async () => {
  const Gx = fx.boot();
  Gx.DB.playAsGuest();
  assert.equal(Gx.DB.creditOnce('gift2026W48', 't1', 2), false, 'a guest has no ledger');
  const Gy = fx.boot();
  await Gy.DB.register('credit', 'pass1234');
  assert.equal(Gy.DB.creditOnce('bad name!', 't1', 1), false);
  assert.equal(Gy.DB.creditOnce('gift2026W48', 'nope', 1), false);
  assert.equal(Gy.DB.creditOnce('gift2026W48', 't1', 0), false);
  const t0 = Gy.DB.save.tickets.t1;
  assert.ok(Gy.DB.creditOnce('gift2026W48', 't1', 3));
  assert.equal(Gy.DB.creditOnce('gift2026W48', 't1', 3), false);
  assert.equal(Gy.DB.save.tickets.t1, t0 + 3);
  assert.ok(Gy.DB.creditOnce('gift2026W49', 't1', 1), 'another week is another credit');
  assert.equal(Gy.DB.save.tickets.t1, t0 + 4);
});
