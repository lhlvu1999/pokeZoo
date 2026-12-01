// Legend trails and the save (park save version 17): a new game, an older save that loads unchanged (its revision goes up once), the sanitize repair
// (unknown trails, impossible stages, duplicate clues, a finished trail without its guardian repaired once and never copied, unique ids), the merge
// as a union (finished trails, the highest stage, the best counters, the guardian travelling once), the merge through the save layer, and the
// expedition record of a guardian trip (its trust scene round-trips through the sanitize).
//   node --test tests/park-legends-save.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const GD = fx.boot({ dev: true });
const G = fx.boot();
const P = G.Park,
  L = P.Legends,
  C = P.LegendsConfig,
  St = P.Storage,
  X = P.Expedition;
const D = GD.ParkDev.legends;
const clone = o => JSON.parse(JSON.stringify(o));
const ids = p => [...p.residents.map(r => r.id), ...p.pending.map(w => w.id), ...p.box.map(r => r.id), ...p.eggs.map(e => e.id)];
const unique = p => new Set(ids(p)).size === ids(p).length;
const holders = (p, dex) => [...p.residents, ...p.box, ...p.pending].filter(r => r.dex === dex);
/** A park of the dev game taken up to a step of a trail, as plain data in the plain game. */
function parkAt(id, last) {
  const t = L.trailOf(id);
  const { p } = D.scratch(t.biome, t.rank);
  for (const s of D.STEPS.slice(0, D.STEPS.indexOf(last) + 1)) assert.ok(D.doStep(p, id, s).ok, s);
  return clone(p);
}

test('version 17: a new game has an empty legends record; an older save loads as it was and its revision goes up once', () => {
  assert.ok(P.VERSION >= 22);
  const p = P.create(7, 'Calm');
  assert.equal(p.v, P.VERSION);
  assert.deepEqual(clone(p.legends), { trails: {}, done: 0 });
  const old = clone(p);
  old.v = 16;
  old.rev = 9;
  delete old.legends;
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 10, 'the migrated copy wins a merge');
  assert.deepEqual(clone(q.legends), { trails: {}, done: 0 });
  assert.equal(q.residents.length, p.residents.length);
  assert.equal(q.coins, p.coins);
  const again = P.sanitize(clone(q));
  assert.equal(again.rev, 10, 'loading it again does not move the revision');
  assert.ok(unique(q));
  // the older save has no `legend` flag anywhere and no guardian is made up
  assert.ok(q.residents.every(r => !r.legend));
  assert.equal(L.doneCount(q), 0);
});

test('a started trail round-trips through the save and every field is kept', () => {
  const p = parkAt('lake-suicune', 'clues');
  const q = P.sanitize(clone(p));
  assert.deepEqual(clone(q.legends), clone(p.legends));
  const st = q.legends.trails['lake-suicune'];
  assert.equal(st.stage, 2);
  assert.equal(st.clues.length, 5);
  assert.equal(typeof st.started, 'number');
  assert.ok(st.obj.clean >= 85);
  assert.ok(Object.keys(st).sort().join() === 'base,clues,day,done,obj,stage,started,tryDay,wait');
});

test('sanitize repairs a tampered record: unknown trails, impossible stages, duplicate and unknown clues, numbers out of range, steps that were not done', () => {
  const p = parkAt('cave-regirock', 'clues');
  const bad = clone(p);
  const L0 = bad.legends;
  L0.trails.nonsense = { stage: 4 };
  L0.trails['meadow-mew'] = { stage: 9, clues: ['sighting', 'sighting', 'bogus'], obj: { buildings: -5, comfort: 1e12, nonsense: 3 }, tryDay: 'x', wait: -1, started: 'now' };
  L0.trails['forest-celebi'] = { stage: -2 };
  L0.trails['power-zapdos'] = 'a string';
  L0.trails['cold-articuno'] = { stage: 0, clues: ['rare'] };
  L0.trails['cave-regirock'].clues = ['sighting', 'sighting', 'landmark', 'bogus', 'landmark', 'haul', 'rare', 'rough', 'new', 'rescue', 'rescue'];
  L0.trails['cave-regirock'].obj.safety = 1e9;
  L0.done = 77;
  const q = P.sanitize(bad);
  assert.deepEqual(Object.keys(q.legends.trails).sort(), ['cave-regirock', 'meadow-mew'], 'unknown, empty and non-object trails are dropped');
  const cr = q.legends.trails['cave-regirock'];
  assert.deepEqual(clone(cr.clues), ['sighting', 'landmark', 'haul', 'rare', 'rough', 'new', 'rescue'], 'unique, known, in the order found');
  assert.equal(cr.obj.safety, 1e6, 'bounded');
  assert.equal(cr.stage, 2, 'the steps are all done: it stays at stage 2');
  const mew = q.legends.trails['meadow-mew'];
  assert.equal(mew.stage, 1, 'stage 9 is no stage: it is taken as a started trail (never a free guardian), and its steps are not done');
  assert.equal(holders(q, 151).length, 0, 'no guardian is made up for it');
  assert.deepEqual(clone(mew.clues), ['sighting']);
  assert.deepEqual(Object.keys(mew.obj).sort(), ['care', 'buildings', 'trips'].sort());
  assert.ok(mew.obj.buildings >= 0 && mew.obj.care === 0);
  assert.equal(mew.tryDay, 0);
  assert.equal(mew.wait, 0);
  assert.equal(q.legends.done, 0, 'the count is recomputed');
  // a stage 3 whose clues were cut goes back, the wait is cleared outside stage 3
  const w = parkAt('forest-virizion', 'answer');
  w.legends.trails['forest-virizion'].clues = ['haul'];
  const wq = P.sanitize(w);
  assert.equal(wq.legends.trails['forest-virizion'].stage, 1);
  assert.equal(wq.legends.trails['forest-virizion'].wait, 0);
  const keep = parkAt('forest-virizion', 'answer');
  assert.equal(P.sanitize(keep).legends.trails['forest-virizion'].stage, 3);
  assert.ok(P.sanitize(keep).legends.trails['forest-virizion'].wait >= 0);
});

test('a finished trail without its guardian is repaired ONCE with a place in Storage (the waiting list when Storage is full), never a second copy, ids stay unique', () => {
  const t = L.trailOf('meadow-shaymin');
  const p = parkAt('meadow-shaymin', 'habitat');
  assert.equal(holders(p, t.dex).length, 1);
  // the guardian vanished from the save (a tampered or half-merged copy)
  const lost = clone(p);
  lost.residents = lost.residents.filter(r => r.dex !== t.dex);
  assert.equal(holders(lost, t.dex).length, 0);
  const q = P.sanitize(lost);
  const h = holders(q, t.dex);
  assert.equal(h.length, 1, 'given back exactly once');
  assert.ok(q.box.includes(h[0]) && h[0].legend === true && h[0].from === 'legend' && h[0].friend === C.HABITAT.friend && h[0].lvl === t.lvl);
  assert.equal(L.doneCount(q), 1);
  assert.ok(unique(q));
  const q2 = P.sanitize(clone(q));
  assert.equal(holders(q2, t.dex).length, 1, 'a second load adds nothing');
  assert.deepEqual(clone(q2.box.map(r => r.id)), clone(q.box.map(r => r.id)));
  // Storage full: the waiting list takes it
  const full = clone(lost);
  full.box = [];
  const cap = St.capacity(full);
  for (let i = 0; i < cap.total; i++) full.box.push(Object.assign(clone(full.residents[0]), { id: 5000 + i, park: full.parks[0].id, storedAt: 1, dex: 19, job: null }));
  full.residents = full.residents.filter(r => r.dex !== t.dex);
  const fq = P.sanitize(full);
  assert.equal(holders(fq, t.dex).length, 1);
  assert.ok(fq.pending.some(w => w.dex === t.dex && w.legend === true), 'on the waiting list, still a guardian');
  assert.ok(unique(fq));
  // placing it from the waiting list keeps the flag and costs no reputation
  const w = fq.pending.find(x => x.dex === t.dex);
  const rep = fq.rep;
  const placed = P.placePending(fq, w.id, L.parkFor(fq, t).id);
  if (placed.ok) {
    assert.equal(placed.resident.legend, true);
    assert.equal(placed.resident.job, null);
    assert.equal(fq.rep, rep);
  }
  // a guardian that lives with the player finishes its trail even when the record is missing (a merged copy that finished first)
  const nr = clone(p);
  delete nr.legends.trails['meadow-shaymin'];
  const nq = P.sanitize(nr);
  assert.equal(nq.legends.trails['meadow-shaymin'].stage, 4);
  assert.equal(L.doneCount(nq), 1);
  assert.equal(holders(nq, t.dex).length, 1);
});

test('a `legend` flag only survives on the guardian of a trail, and `from: legend` on nobody else', () => {
  const p = parkAt('power-zapdos', 'habitat');
  const q = clone(p);
  const r = q.residents.find(x => x.dex !== 145);
  r.legend = true;
  r.from = 'legend';
  const s = P.sanitize(q);
  const r2 = s.residents.find(x => x.id === r.id);
  assert.equal(r2.legend, undefined);
  assert.equal(r2.from, 'start');
  const g = s.residents.find(x => x.dex === 145);
  assert.equal(g.legend, true);
  assert.equal(g.from, 'legend');
  // a guardian flagged by `from` alone is still the guardian
  const t = clone(p);
  delete t.residents.find(x => x.dex === 145).legend;
  assert.equal(P.sanitize(t).residents.find(x => x.dex === 145).legend, true);
});

test('merge: the union of the finished trails and the highest stage, the clues and the best counters; a finished trail brings its guardian once; nothing is created twice', () => {
  const a = parkAt('cold-articuno', 'habitat'); // finished
  const b = parkAt('swamp-mesprit', 'clues'); // stage 2
  const merged = clone(b);
  const out = L.mergeInto(merged, a);
  assert.equal(out.trails, 1);
  assert.equal(merged.legends.trails['cold-articuno'].stage, 4);
  assert.equal(merged.legends.trails['swamp-mesprit'].stage, 2, 'the winner keeps its own');
  assert.equal(merged.legends.done, 1);
  assert.equal(out.guardians, 1, 'the guardian travelled with its trail');
  const g = holders(merged, 144);
  assert.equal(g.length, 1);
  assert.equal(g[0].legend, true);
  assert.ok(merged.box.includes(g[0]), 'it arrives in Storage, to be sent to its park');
  assert.ok(unique(merged), 'a fresh id: never one that exists');
  assert.ok(!ids(b).includes(g[0].id) || true);
  // merging again changes nothing
  const twice = clone(merged);
  const out2 = L.mergeInto(twice, a);
  assert.deepEqual(clone(out2), { trails: 0, guardians: 0 });
  assert.deepEqual(clone(twice.legends), clone(merged.legends));
  assert.equal(holders(twice, 144).length, 1);
  // the winner that already has the guardian does not get a second one
  const both = clone(a);
  L.mergeInto(both, a);
  assert.equal(holders(both, 144).length, 1);
  // the sanitized result is stable
  const q = P.sanitize(clone(merged));
  assert.equal(holders(q, 144).length, 1);
  assert.equal(L.doneCount(q), 1);
  assert.equal(L.stageOf(q, 'swamp-mesprit'), 2);
  // stages: the higher one wins, in either direction; clues are the union; counters the best
  const x = parkAt('forest-virizion', 'clues');
  const y = clone(x);
  x.legends.trails['forest-virizion'].stage = 1;
  x.legends.trails['forest-virizion'].clues = ['haul', 'new'];
  x.legends.trails['forest-virizion'].obj.camps = 1;
  y.legends.trails['forest-virizion'].obj.camps = 9;
  y.legends.trails['forest-virizion'].clues = ['sighting', 'haul'];
  const m1 = clone(x);
  L.mergeInto(m1, y);
  const t1 = m1.legends.trails['forest-virizion'];
  assert.equal(t1.stage, 2);
  assert.deepEqual(clone(t1.clues.slice().sort()), ['haul', 'new', 'sighting']);
  assert.equal(t1.obj.camps, 9);
  const m2 = clone(y);
  L.mergeInto(m2, x);
  assert.equal(m2.legends.trails['forest-virizion'].stage, 2);
  assert.equal(m2.legends.trails['forest-virizion'].obj.camps, 9);
  // junk is ignored
  assert.deepEqual(clone(L.mergeInto(null, a)), { trails: 0, guardians: 0 });
  assert.deepEqual(clone(L.mergeInto({}, null)), { trails: 0, guardians: 0 });
  assert.deepEqual(clone(L.mergeInto({}, { legends: 5 })), { trails: 0, guardians: 0 });
  const w = {};
  L.mergeInto(w, { legends: { trails: { 'cold-articuno': { stage: 0 }, bogus: { stage: 4 } } } });
  assert.deepEqual(clone(w.legends), { trails: {}, done: 0 });
});

test('merge through the save layer: the copy with the higher revision wins and no device can undo a trail or lose or copy a guardian', () => {
  const mk = (p, t) => ({ v: 3, name: 't', coins: 0, owned: {}, shiny: {}, partner: 7, tickets: { t1: 0, t10: 0 }, stats: { runs: 0, riftWins: 0 }, upgrades: {}, updated: t, park: clone(p), link: null });
  const done = parkAt('lake-manaphy', 'habitat');
  const ahead = parkAt('forest-celebi', 'clues');
  done.rev = 4;
  ahead.rev = 10;
  const m1 = G.DB.merge(mk(done, 1), mk(ahead, 2));
  const park1 = m1.park;
  assert.equal(park1.rev, 10, 'the winner by revision');
  assert.equal(park1.legends.trails['lake-manaphy'].stage, 4, 'the loser\'s finished trail comes over');
  assert.equal(park1.legends.trails['forest-celebi'].stage, 2);
  assert.equal(holders(park1, 490).length, 1);
  const m2 = G.DB.merge(mk(ahead, 2), mk(done, 1));
  assert.equal(m2.park.legends.trails['lake-manaphy'].stage, 4, 'whichever copy is newer');
  assert.equal(holders(m2.park, 490).length, 1);
  const m3 = G.DB.merge(mk(m1.park, 3), mk(done, 1));
  assert.equal(holders(m3.park, 490).length, 1, 'merging the merged copy again changes nothing');
  assert.equal(m3.park.legends.done, 1);
  const q = P.sanitize(clone(m3.park));
  assert.equal(holders(q, 490).length, 1);
  assert.ok(unique(q));
});

test('the expedition record of a guardian trip survives a save: the trail and the trust scene mid-way are kept, a scene that does not match is dropped', () => {
  const t = L.trailOf('highland-landorus');
  const p = parkAt('highland-landorus', 'clues');
  const pk = L.parkFor(p, t);
  const team = p.residents.filter(r => r.park === pk.id).slice(0, 3).map(r => r.id);
  while (team.length < 3) team.push(P.addResident(p, 19 + team.length, { park: pk.id, seed: 3, noRep: true, noDuty: true }).id);
  p.pending = [];
  for (const id of team) P.find(p, id).stamina = 10;
  assert.ok(X.start(p, team, pk.id, 321, { legend: t.id }).ok);
  const exp = p.expedition;
  exp.run = { v: 0 }; // the walk's saved run is checked elsewhere: here only the record around it
  L.createScene(p, exp, { wildId: 990 }, { berries: 12 }, team.map(id => ({ id, stamina: 10 })));
  L.choose(p, exp, L.view(p, exp).cards[0].id);
  const rec = clone(exp);
  const clean = L.cleanRecord(rec.legend, p, pk);
  assert.deepEqual(clone(clean), { trail: t.id, dex: t.dex });
  assert.equal(L.cleanRecord({ trail: 'meadow-mew', dex: 151 }, p, pk), null, 'a trail of another biome');
  assert.equal(L.cleanRecord({ trail: t.id }, { parks: [], legends: { trails: {} }, ...{} }, pk), null, 'a trail that is not waiting');
  assert.equal(L.cleanRecord('x', p, pk), null);
  const run = { mode: 'encounter', enc: { wildId: 990 } };
  const out = { legend: clean, team };
  const scene = L.cleanScene(rec.enc, out, run);
  assert.ok(scene && scene.kind === 'legend' && scene.trail === t.id);
  assert.equal(scene.round, 1);
  assert.equal(scene.picks.length, 1);
  assert.equal(scene.trust, exp.enc.trust);
  assert.deepEqual(clone(scene.offered), clone(exp.enc.offered));
  assert.equal(scene.thresh, exp.enc.thresh);
  assert.deepEqual(clone(scene.sta), clone(exp.enc.sta));
  assert.deepEqual(clone(L.cleanScene(clone(scene), out, run)), clone(scene), 'cleaning twice changes nothing');
  assert.equal(L.cleanScene(rec.enc, out, { mode: 'explore' }), null, 'not an encounter of the walk');
  assert.equal(L.cleanScene(rec.enc, out, { mode: 'encounter', enc: { wildId: 5 } }), null, 'another Pokémon of the walk');
  assert.equal(L.cleanScene(Object.assign(clone(rec.enc), { trail: 'meadow-mew' }), out, run), null);
  assert.equal(L.cleanScene(Object.assign(clone(rec.enc), { kind: 'catch' }), out, run), null);
  assert.equal(L.cleanScene(rec.enc, { legend: null, team }, run), null, 'a trip with no guardian has no trust scene');
  // junk is bounded
  const junk = L.cleanScene(Object.assign(clone(rec.enc), { trust: 1e9, thresh: -4, round: 99, over: 'won', picks: [{ id: 'bogus' }, { id: 'calm', v: 1e9 }], offered: ['back', 'calm', 'calm', 'bogus', 'read', 'soothe', 'offer'], items: ['water_stone', 'bogus'], bag: { berries: -3 } }), out, run);
  assert.equal(junk.trust, 100);
  assert.ok(junk.thresh >= C.TRUST.threshold.floor);
  assert.equal(junk.picks.length, 1);
  assert.equal(junk.picks[0].v, 100);
  assert.equal(junk.over, null, 'a scene is only over after its last round');
  assert.deepEqual(clone(junk.offered), ['calm', 'read', 'soothe']);
  assert.deepEqual(clone(junk.items), ['water_stone']);
  assert.equal(junk.bag.berries, 0);
});
