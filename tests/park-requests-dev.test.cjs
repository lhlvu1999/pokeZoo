// DEV MODE's visitor requests lab (js/park/dev-requests.js, the "Visitor requests lab" sections of the Tools tab, the "Request lab" scenario):
// the self-check over the ten biomes and ranks 1 to 5, determinism, the board of the sandbox with its parameters and progress, complete, claim,
// reroll without limit, the park day and the local day, counters, the generator report. Only pk.dev.* keys are ever written.
//   node --test tests/park-requests-dev.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const { opts, wait, bootDev } = require('./park-dev-dom.cjs');

const clone = o => JSON.parse(JSON.stringify(o));
const open = async t => {
  t.click('#dv-launch');
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await wait(10);
  t.tab('tools');
};

test('self-check: every biome and every rank, every request feasible, not met when made, unique per board, deterministic, every template shows up', () => {
  const G = fx.boot({ dev: true });
  const K = G.ParkDev.requests;
  const r = K.selfCheck(60);
  assert.equal(r.cells, 50, 'ten biomes x five ranks');
  assert.deepEqual(clone(r.bad), []);
  assert.equal(r.ok, true);
  assert.deepEqual(clone(r.missing), []);
  assert.ok(r.boards >= 3000 && r.requests >= 6000, `${r.boards} boards, ${r.requests} requests`);
  assert.ok(r.empty < r.boards * 0.1, 'few boards are empty: ' + r.empty);
  // the same call twice gives the same report (seeded)
  assert.deepEqual(clone(K.generate(120, { biome: 'swamp', rank: 4 })), clone(K.generate(120, { biome: 'swamp', rank: 4 })));
});

test('generate: 1000 boards of a chosen biome and rank, with the spread of templates, board sizes and tiers', () => {
  const G = fx.boot({ dev: true });
  const g = G.ParkDev.requests.generate(1000, { biome: 'desert', rank: 5 });
  assert.equal(g.boards, 1000);
  assert.equal(g.ok, true, g.bad.join('\n'));
  assert.ok(g.requests > 2500);
  assert.ok(Object.keys(g.perState).length >= 6, 'seven park states are cycled');
  assert.ok(g.tiers[1] > 0 && g.tiers[2] > 0 && g.tiers[3] > 0);
  assert.ok(Object.keys(g.kinds).length >= 14, 'the kinds of trip, build and care count apart: ' + Object.keys(g.kinds).join());
  const small = G.ParkDev.requests.generate(100, { biome: 'meadow', rank: 1 });
  assert.ok(Object.keys(small.sizes).every(n => +n <= 2), 'rank 1: at most two requests: ' + JSON.stringify(small.sizes));
});

test('the Tools tab has the requests lab (a section, no new tab) and the Request lab scenario sets up a board in two parks', opts, async () => {
  const t = await bootDev();
  const K = t.G.ParkDev.requests;
  assert.ok(K, 'the dev API');
  t.G.ParkDev.scenarios.apply('request-lab');
  await open(t);
  assert.equal(t.qa('[role=tab]').length, 10, 'a section of Tools, not a tab');
  for (const a of ['rqWelcome', 'rqResetBoard', 'rqDay', 'rqToday', 'rqBump', 'rqGen', 'rqCheck']) assert.ok(t.q(`[data-dv="${a}"]`), a);
  const p = t.park();
  assert.equal(p.parks.length, 2);
  assert.ok(p.parks.every(pk => pk.buildings.includes('welcome')));
  const st = K.state();
  assert.equal(st.rank, 3);
  assert.equal(st.slots.length, 3);
  assert.ok(st.slots.every(s => s.feasible && s.params && s.base && s.title));
  const rows = t.qa('[data-rq-board] tr[data-rq]');
  assert.equal(rows.length, 3);
  assert.match(t.q('[data-rq-state]').textContent, /rank 3 · board size 3/);
  assert.match(rows[0].textContent, /feasible/);
  assert.ok(rows[0].querySelector('code'), 'the parameters are shown');
  assert.deepEqual(t.errors, []);
});

test('complete, claim and reroll without limit: the real rules, the real rewards, nothing is paid twice', opts, async () => {
  const t = await bootDev();
  const K = t.G.ParkDev.requests;
  t.G.ParkDev.scenarios.apply('request-lab');
  await open(t);
  const p = t.park(),
    pk = p.parks[0];
  assert.equal(K.state().slots[0].state, 'progress');
  t.act('rqComplete', '0');
  assert.equal(K.state().slots[0].state, 'ready');
  assert.equal(K.state().slots[0].latched, true);
  const rw = K.state().slots[0].reward;
  const c0 = p.coins,
    seed = pk.board.slots[0].seed;
  t.act('rqClaim', '0');
  assert.equal(p.coins, c0 + rw.coins);
  assert.notEqual(pk.board.slots[0].seed, seed);
  assert.equal(pk.board.done, 1);
  t.act('rqClaim', '0');
  assert.match(t.q('#dv-msg').textContent, /Refused/, 'a request that is not done is refused');
  assert.equal(pk.board.done, 1);
  // reroll: more than the six of a day, free
  const coins = p.coins;
  for (let i = 0; i < 9; i++) t.act('rqReroll', String(i % 3));
  assert.equal(p.coins, coins, 'no price');
  assert.equal(pk.board.rerolls.n, 0, 'and the day count is left alone');
  const ids = pk.board.slots.map(s => s.tpl);
  assert.equal(new Set(ids).size, ids.length);
  const third = pk.board.slots[2].seed;
  t.act('rqRemove', '2');
  assert.equal(pk.board.slots.length, 3, 'the look that follows fills the place');
  assert.notEqual(pk.board.slots[2].seed, third);
  const gen = pk.board.gen;
  t.act('rqResetBoard');
  assert.equal(pk.board.slots.length, 3, 'a new board is made at once');
  assert.equal(pk.board.gen, 3, 'from a clean count: ' + gen);
  assert.deepEqual(t.errors, []);
});

test('the park day changes the next draws; the local day gives the free reroll back; counters feed event requests', opts, async () => {
  const t = await bootDev();
  const K = t.G.ParkDev.requests,
    R = t.G.Park.Requests;
  t.G.ParkDev.scenarios.apply('request-lab');
  await open(t);
  const p = t.park(),
    pk = p.parks[0];
  // same park, other day: other draws
  const at = d => {
    p.day = d;
    return R.makeBoard(p, pk, { day: d }).map(s => s.seed).join();
  };
  assert.notEqual(at(5), at(900));
  t.type('rqDay', 123);
  t.act('rqDay');
  assert.equal(p.day, 123);
  // the free reroll and the local day
  const real = R.reroll(p, pk, 0);
  assert.ok(real.ok);
  assert.equal(R.rerollInfo(p, pk).free, false);
  t.act('rqToday', '1');
  try {
    assert.equal(R.rerollInfo(p, pk).free, true, 'tomorrow the first reroll is free again');
    assert.match(t.q('[data-rq-state]').textContent, /local day \d+ \(moved 1\)/);
  } finally {
    t.act('rqToday', '0');
  }
  assert.equal(R.clock.offsetDays, 0);
  // counters
  const before = (pk.board.cnt.hatch || 0) + 0;
  t.act('rqBump', 'hatch');
  assert.equal(pk.board.cnt.hatch, before + 1);
  assert.match(t.q('[data-rq-state]').textContent, /"hatch":1/);
  assert.deepEqual(t.errors, []);
});

test('the lab buttons Generate and Self-check report in the panel; and only pk.dev.* keys are written', opts, async () => {
  const t = await bootDev();
  t.G.ParkDev.scenarios.apply('request-lab');
  await open(t);
  t.type('rqN', 300);
  t.type('rqBiome', 'lake');
  t.type('rqRank', '2');
  t.act('rqGen');
  assert.match(t.q('[data-rq-gen]').textContent, /300 boards \(\d+ requests\) in lake at rank 2: all feasible, new, unique and deterministic/);
  t.act('rqCheck');
  assert.match(t.q('[data-rq-check]').textContent, /50 cells .* every request feasible/);
  assert.ok(t.ls.writes.length > 0);
  assert.ok(t.ls.writes.every(k => /^pk\.dev\./.test(k) || /^ps\.dev/.test(k)), 'only the sandbox keys: ' + [...new Set(t.ls.writes)].join());
  assert.deepEqual(t.errors, []);
});
