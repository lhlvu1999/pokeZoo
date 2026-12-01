// "Next up" (js/park/guide.js): what the Park popup suggests in the first hour. Pure rules over the park and the shared save, so every line must go away
// by itself when its state does, never nag, and never touch a number of the economy.
//   node --test tests/park-guide.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const Gd = P.Guide;
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const ids = (p, o) => Array.from(Gd.hints(p, o).map(h => h.id));

/** A park of a new game (Welcome Center inherited, nobody on a team, nothing done). */
const game = () => P.create(7, 'Calm');
/** A Survivor-like save around a park, signed in (it has a link section) and owning `owned` species. */
function saveWith(p, owned = []) {
  const save = { v: 3, name: 't', coins: 0, owned: {}, shiny: {}, partner: 7, tickets: { t1: 0, t10: 0 }, stats: { runs: 0, riftWins: 0 }, park: p, link: null };
  for (const d of owned) save.owned[d] = { at: Date.now(), from: 'gacha' };
  G.Link.ensure ? G.Link.ensure(save) : (save.link = G.Link.blank());
  return save;
}

test('a new game: launch the first expedition, then finish a visitor request at the inherited Welcome Center (and nothing else yet)', () => {
  const p = game();
  assert.deepEqual(ids(p), ['expedition', 'request']);
  const h = clone(Gd.hints(p));
  assert.match(h[0].text, /pick three residents/);
  assert.equal(h[0].go, 'expedition');
  assert.equal(h[1].go, 'requests');
  assert.match(h[1].text, /Welcome Center/);
});

test('a line goes away when its state does: the expedition once launched or done, the request once one was claimed', () => {
  const p = game();
  p.trainer = { name: 'Ash' }; // (the card is not what this test is about)
  p.expedition = { fake: true };
  assert.deepEqual(ids(p), ['request'], 'an expedition on the way needs no hint to launch one');
  p.expedition = null;
  p.flags.first_expedition = 1;
  assert.deepEqual(ids(p), ['request']);
  p.stats.requests = 1;
  assert.deepEqual(ids(p), []);
});

test('the hint of the team says so when three are chosen', () => {
  const p = game();
  const r = p.residents[0];
  p.team = [r.id, r.id + 1, r.id + 2];
  assert.match(clone(Gd.hints(p))[0].text, /team of three is ready/);
});

test('"Hide tips" is saved in the park flags and silences everything; a flag cannot be mistaken for a number of the economy', () => {
  const p = game();
  p.flags.hints_off = 1;
  assert.equal(Gd.hints(p, { save: saveWith(p, [25]), survivor: 'index.html' }).length, 0);
  const before = clone({ coins: p.coins, rp: p.rp, rep: p.rep, berries: p.berries });
  p.flags.hints_off = 0;
  Gd.hints(p);
  assert.deepEqual(clone({ coins: p.coins, rp: p.rp, rep: p.rep, berries: p.berries }), before, 'reading the hints changes nothing');
  assert.ok(/^[a-z_]{1,24}$/.test('hints_off') && /^[a-z_]{1,24}$/.test('walk_tips_seen'), 'both flags survive the save repair');
});

test('at most three lines, the most useful first', () => {
  const p = game();
  p.rep = 25;
  p.rp = 80;
  const save = saveWith(p, [25, 4, 1]);
  const l = Array.from(Gd.hints(p, { save, survivor: 'index.html' }).map(h => h.id));
  assert.equal(l.length, Gd.MAX);
  assert.equal(l[0], 'expedition');
  assert.equal(l[1], 'request');
});

test('research: the Lab is suggested at rank 3 once there is research for the first node, and the node itself once it can be bought', () => {
  const p = game();
  p.trainer = { name: 'Ash' };
  p.flags.first_expedition = 1;
  p.stats.requests = 1;
  assert.deepEqual(ids(p), [], 'rank 1, nothing to spend');
  p.rep = 25; // rank 3
  p.rp = 10;
  assert.deepEqual(ids(p), [], 'under the price of the first node (54) nothing is said');
  p.rp = 60;
  const h = clone(Gd.hints(p));
  assert.deepEqual(h.map(x => x.id), ['lab']);
  assert.match(h[0].text, /Research Lab \(240 coins/);
  assert.equal(h[0].go, 'land');
  p.parks[0].buildings.push('research_lab');
  p.parks[0].lab = 1;
  assert.deepEqual(ids(p), ['research'], 'with a Lab and the research, a node is buyable');
  p.rp = 0;
  assert.deepEqual(ids(p), [], 'and the line is gone when it is not');
});

test('the trainer card: suggested once the first expedition is done (or at rank 2) and three residents live in the park, gone when it has a name', () => {
  const p = game();
  p.stats.requests = 1;
  p.flags.first_expedition = 1;
  assert.ok(p.residents.length >= 3, 'a new game starts with a few residents');
  assert.deepEqual(ids(p), ['trainer']);
  const early = game();
  early.stats.requests = 1;
  early.expedition = { fake: true };
  assert.deepEqual(ids(early), [], 'on the first day nobody is asked for a card');
  early.rep = 10; // rank 2
  assert.deepEqual(ids(early), ['trainer']);
  p.trainer = { name: 'Ash' };
  assert.deepEqual(ids(p), []);
});

test('the Survivor loop: nothing without a link; the first run, supplies waiting, then a companion', () => {
  const p = game();
  p.trainer = { name: 'Ash' };
  p.flags.first_expedition = 1;
  p.stats.requests = 1;
  assert.deepEqual(ids(p, { save: { owned: {}, link: null }, survivor: 'index.html' }), [], 'a guest has no link section');
  const save = saveWith(p, []);
  assert.deepEqual(ids(p, { save, survivor: '' }), [], 'no page of the game to send the player to');
  const h = clone(Gd.hints(p, { save, survivor: 'index.html' }));
  assert.deepEqual(h.map(x => x.id), ['runs']);
  assert.equal(h[0].href, 'index.html');
  assert.match(h[0].text, /2 minutes or more/);
  // a finished run waits to be paid
  G.Link.recordRun(save, { sec: 900, bosses: 2, rifts: 1, counts: true }, Date.now(), () => 0.5);
  const w = clone(Gd.hints(p, { save, survivor: 'index.html' }));
  assert.equal(w[0].id, 'supplies');
  assert.match(w[0].text, /1 PokéSurvivor run is waiting/);
  assert.equal(w[0].go, 'supplies');
  // owning species makes a companion possible, until the first one is invited
  const own = saveWith(p, [25, 4]);
  own.link.tot.runs = 3;
  const c = clone(Gd.hints(p, { save: own, survivor: 'index.html' }));
  assert.deepEqual(c.map(x => x.id), ['companion']);
  assert.equal(c[0].push, true);
  own.link.companions[25] = { at: Date.now() };
  assert.deepEqual(ids(p, { save: own, survivor: 'index.html' }), [], 'one companion invited: the line is gone for good');
});

test('first research buy: four steps ticked from the state, gone once a node is bought or the tips are hidden', () => {
  const p = game();
  let f = Gd.firstUpgrade(p);
  assert.ok(f.on);
  assert.deepEqual(clone(f.steps.map(s => s.id)), ['rank', 'lab', 'rp', 'buy']);
  assert.equal(f.current, 'rank');
  assert.match(f.steps[0].text, /rank 3, Regional Reserve \(0\/25\)/);
  p.rep = 25;
  p.rp = 60;
  f = Gd.firstUpgrade(p);
  assert.deepEqual(clone(f.steps.map(s => s.done)), [true, false, true, false]);
  assert.equal(f.current, 'lab');
  p.parks[0].buildings.push('research_lab');
  p.parks[0].lab = 1;
  f = Gd.firstUpgrade(p);
  assert.equal(f.current, 'buy');
  assert.match(f.steps[2].text, /\(60\/54\)/);
  p.research.bought.hab_space = 1;
  assert.ok(!Gd.firstUpgrade(p).on, 'a first node bought: done for good');
  const q = game();
  q.flags.hints_off = 1;
  assert.ok(!Gd.firstUpgrade(q).on);
});

test('Next up explains where research goes before rank 3 (after the first expedition, with research in hand), and not when a Lab or a node exists', () => {
  const p = game();
  p.trainer = { name: 'Ash' };
  p.stats.requests = 1;
  p.rp = 12;
  assert.ok(!ids(p).includes('research_intro'), 'on the first day nobody is told');
  p.flags.first_expedition = 1;
  const h = clone(Gd.hints(p));
  assert.deepEqual(h.map(x => x.id), ['research_intro']);
  assert.match(h[0].text, /You have 12 research\. It is spent in the Research Lab \(rank 3\)/);
  assert.equal(h[0].go, 'research');
  p.rp = 2;
  assert.deepEqual(ids(p), [], 'under 5 research there is nothing to explain yet');
  p.rp = 12;
  p.rep = 25;
  assert.ok(!ids(p).includes('research_intro'), 'at rank 3 the Lab line takes over');
});

test('Next up: a park goal that is done is claimed with one tap (it names the goal and counts how many wait); nothing when none is done', () => {
  const p = game();
  p.flags.first_expedition = 1;
  p.stats.requests = 1;
  p.trainer = { name: 'Ash' };
  p.rep = 10;
  assert.deepEqual(ids(p), [], 'no goal is done');
  const v = P.Goals.view(p);
  const g = v.daily[0];
  P.Goals.note(p, g.kind, g.need);
  let h = clone(Gd.hints(p));
  assert.deepEqual(h.map(x => x.id), ['goals']);
  assert.equal(h[0].act, 'goal-claim');
  assert.equal(h[0].arg, `daily:${g.id}`);
  assert.match(h[0].text, /A park goal is ready to claim/);
  const second = P.Goals.view(p).daily[1];
  P.Goals.note(p, second.kind, second.need);
  h = clone(Gd.hints(p));
  assert.match(h[0].text, /2 park goals are ready to claim/);
  assert.ok(P.Goals.claim(p, 'daily', g.id).ok && P.Goals.claim(p, 'daily', second.id).ok);
  assert.deepEqual(ids(p), [], 'claimed: the line is gone');
});
