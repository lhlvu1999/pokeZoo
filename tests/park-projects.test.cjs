// The prestige projects of rank 5 (feature program F-R5: js/park/projects.js, projects-config.js; the titles of trainer.js): a long, multi-stage sink in
// coins and research that pays only prestige. Pinned prices are in tests/park-decisions.test.cjs.
//   node --test tests/park-projects.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const Pr = P.Projects;
const PC = P.ProjectsConfig;
const clone = o => JSON.parse(JSON.stringify(o));

const game = (rep = 70, coins = 1e6, rp = 1e5) => {
  const p = P.create(7, 'Calm');
  p.rep = rep;
  p.coins = coins;
  p.rp = rp;
  return p;
};

test('the tables: three projects of three stages, prices that grow, a title each, rank 5', () => {
  assert.equal(PC.RANK, 5);
  assert.equal(PC.PROJECTS.length, 3);
  assert.equal(PC.MAX_STAGE, 3);
  assert.equal(new Set(PC.PROJECTS.map(x => x.id)).size, 3);
  for (const x of PC.PROJECTS) {
    assert.equal(x.stages.length, 3, x.id);
    assert.ok(x.title && x.name && x.text.length > 30, x.id);
    x.stages.forEach((s, i) => {
      assert.ok(Number.isInteger(s.coins) && s.coins > 0 && Number.isInteger(s.rp) && s.rp > 0, x.id);
      if (i) assert.ok(s.coins > x.stages[i - 1].coins && s.rp > x.stages[i - 1].rp, x.id + ' grows');
    });
  }
  assert.deepEqual(clone(PC.REWARD), { stage: { rep: 0.5 }, done: { rep: 1 } });
});

test('before rank 5 nothing opens and the card says what is needed; at rank 5 everything is there', () => {
  const low = game(45);
  const v = Pr.view(low);
  assert.equal(v.open, false);
  assert.match(v.why, /open at reputation rank 5 \(World Sanctuary\)/);
  assert.ok(v.projects.every(x => !x.can));
  assert.match(Pr.fund(low, 'observatory').why, /rank 5/);
  assert.equal(low.coins, 1e6, 'nothing was paid');
  const v2 = Pr.view(game(70));
  assert.equal(v2.open, true);
  assert.ok(v2.projects.every(x => x.can && x.stage === 0 && x.next));
  assert.equal(v2.total, 9);
});

test('funding pays the next stage whole, in order, with half a reputation a stage and one more for a finished project; it needs the coins and the research', () => {
  const p = game(70, 1e6, 1e5);
  const x = PC.PROJECTS[0];
  let coins = p.coins,
    rp = p.rp,
    rep = p.rep;
  for (let s = 0; s < 3; s++) {
    const r = Pr.fund(p, 'observatory');
    assert.ok(r.ok, 'stage ' + (s + 1));
    assert.equal(r.stage, s + 1);
    assert.equal(coins - p.coins, x.stages[s].coins);
    assert.equal(rp - p.rp, x.stages[s].rp);
    assert.equal(p.rep - rep, s < 2 ? 0.5 : 1.5, s < 2 ? 'a stage pays half a reputation' : 'the last stage pays that and one more');
    assert.equal(r.finished, s === 2);
    coins = p.coins;
    rp = p.rp;
    rep = p.rep;
  }
  assert.equal(Pr.stageOf(p, 'observatory'), 3);
  assert.equal(Pr.doneCount(p), 1);
  assert.match(Pr.fund(p, 'observatory').why, /is finished/);
  assert.equal(p.coins, coins, 'a finished project asks nothing more');
  assert.equal(Pr.fund(p, 'nonsense').ok, false);
  // short of coins or research: refused, nothing paid
  const q = game(70, 100, 1e5);
  assert.match(Pr.fund(q, 'garden').why, /Needs 4000 coins; you have 100/);
  const q2 = game(70, 1e6, 10);
  assert.match(Pr.fund(q2, 'archive').why, /Needs 250 research; you have 10/);
  assert.deepEqual([q.coins, q.rp, q2.coins, q2.rp], [100, 1e5, 1e6, 10]);
});

test('the save is repaired (unknown projects dropped, stages whole numbers 0..3, an older save has none) and survives sanitize', () => {
  const p = game();
  p.projects = { v: 9, stage: { observatory: 99, archive: -3, garden: 1.9, ghost: 2 } };
  Pr.clean(p);
  assert.deepEqual(clone(p.projects), { v: 1, stage: { observatory: 3, garden: 1 } });
  const again = clone(p.projects);
  Pr.clean(p);
  assert.deepEqual(clone(p.projects), again);
  const q = game();
  q.projects = null;
  assert.deepEqual(clone(Pr.clean(q)), { v: 1, stage: {} });
  const fresh = game();
  assert.deepEqual(clone(fresh.projects), { v: 1, stage: {} }, 'a new game starts blank');
  Pr.fund(p, 'garden');
  const back = P.sanitize(clone(p));
  assert.equal(back.projects.stage.garden, 2);
});

test('the merge takes the higher stage and charges its coins and research once; merging again or with nothing changes nothing', () => {
  const win = game(70, 50000, 5000),
    lose = game(70);
  lose.projects = { v: 1, stage: { observatory: 2, garden: 1 } };
  Pr.mergeInto(win, lose);
  assert.equal(win.projects.stage.observatory, 2);
  assert.equal(win.projects.stage.garden, 1);
  const cost = { coins: 2500 + 4000 + 4000, rp: 120 + 200 + 40 };
  assert.equal(win.coins, 50000 - cost.coins);
  assert.equal(win.rp, 5000 - cost.rp);
  const snap = clone({ c: win.coins, r: win.rp, s: win.projects });
  Pr.mergeInto(win, lose);
  assert.deepEqual(clone({ c: win.coins, r: win.rp, s: win.projects }), snap, 'again: nothing');
  Pr.mergeInto(win, null);
  Pr.mergeInto(win, {});
  const poor = game(70, 100, 1);
  Pr.mergeInto(poor, lose);
  assert.equal(poor.coins, 0, 'never below zero');
  assert.equal(poor.rp, 0);
});

test('trainer titles: a title for each finished project and one for all three; the facts the titles read exist', () => {
  const T = P.Trainer,
    TC = P.TrainerConfig;
  for (const f of ['projects', 'observatory', 'archive', 'garden']) assert.ok(TC.FACTS.includes(f), f);
  const p = game();
  const has = id => T.titles(p).find(t => t.id === id);
  for (const id of ['star_observer', 'archive_keeper', 'garden_warden', 'world_builder']) assert.equal(has(id).earned, false, id);
  for (let i = 0; i < 3; i++) Pr.fund(p, 'observatory');
  assert.equal(has('star_observer').earned, true);
  assert.equal(has('world_builder').earned, false);
  for (let i = 0; i < 3; i++) (Pr.fund(p, 'archive'), Pr.fund(p, 'garden'));
  assert.ok(['star_observer', 'archive_keeper', 'garden_warden', 'world_builder'].every(id => has(id).earned));
  assert.ok(T.titles(p).every(t => t.name.length <= 40), 'fits a profile line');
});

test('Next up: the world projects are mentioned once at rank 5 until the first stage is built', () => {
  const p = game(70);
  p.flags.first_expedition = 1;
  p.stats.requests = 1;
  p.trainer = { name: 'Ash' };
  assert.ok(Array.from(P.Guide.hints(p).map(h => h.id)).includes('projects'));
  Pr.fund(p, 'garden');
  assert.ok(!Array.from(P.Guide.hints(p).map(h => h.id)).includes('projects'));
  const low = game(45);
  low.flags.first_expedition = 1;
  low.stats.requests = 1;
  low.trainer = { name: 'Ash' };
  assert.ok(!Array.from(P.Guide.hints(low).map(h => h.id)).includes('projects'));
});
