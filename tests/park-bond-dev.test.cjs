// DEV MODE's Bond lab (js/park/dev-bond.js, the "Bond lab" sections of the Tools tab, the "Bond lab" scenario): the partner and the tiers through the
// rules, the moments, every line of any cell as a text list, the validation of the dialogue tables, 1000 selections for the variety, and that nothing of
// it reaches a release.
//   node --test tests/park-bond-dev.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');
const { opts, wait, bootDev } = require('./park-dev-dom.cjs');

const clone = o => JSON.parse(JSON.stringify(o));
const same = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);
const open = async t => {
  t.click('#dv-launch');
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await wait(10);
  t.tab('tools');
};

test('the lab without a page: the self-check passes for every cell, the tables validate, a simulation shows variety and no repeat in a row', () => {
  const G = fx.boot({ dev: true });
  const K = G.ParkDev.bond;
  const r = K.selfCheck();
  same(r.problems, []);
  assert.equal(r.ok, true);
  assert.equal(r.cells, 5 * 4 * 21, '5 personalities x 4 tiers x 21 events');
  assert.ok(r.counts.voiceLines >= 500);
  const c = K.check();
  assert.equal(c.ok, true);
  const s = K.simulate(1000, 'Shy', 3, 'tap');
  assert.equal(s.n, 1000);
  assert.equal(s.immediateRepeats, 0);
  assert.ok(s.distinct >= 5, 'variety: ' + s.distinct);
  // the lines of a cell as a list, with the tone group the tier speaks in
  const l = K.lines('Protective', 3, 'return');
  assert.equal(l.ok, true);
  assert.equal(l.group, 'c');
  assert.ok(l.lines[0].text.length >= 3);
  assert.equal(K.lines('Nobody', 1, 'tap').ok, false);
  assert.equal(K.lines('Calm', 1, 'nonsense').ok, false);
  assert.equal(K.lines('Calm', 0, 'store').group, 'lo');
  assert.ok(K.lines('Curious', 1, 'weather').lines.length >= 7, 'a weather cell also lists the weather pools');
  assert.equal(K.say('Energetic', 2, 'gift', 3).line.group, 'hi');
  assert.equal(K.say('Calm', 1, 'nonsense').ok, false);
});

test('the lab notices a broken table (a line that is too long, a missing cell)', () => {
  const G = fx.boot({ dev: true });
  G.Park.DialogueConfig.VOICES.Shy.rest.b = ['Too short.'];
  assert.equal(G.ParkDev.bond.check().ok, false);
  const r = G.ParkDev.bond.selfCheck();
  assert.equal(r.ok, false);
  assert.ok(r.problems.some(x => /Shy\.rest\.b: 1 lines/.test(x)));
  const G2 = fx.boot({ dev: true });
  G2.Park.DialogueConfig.VOICES.Calm.tap.a[0] = 'x'.repeat(100);
  assert.match(G2.ParkDev.bond.check().errors.join('\n'), /100 characters/);
});

test('the Bond lab scenario: eight residents with the five personalities and every tier, the second one is the partner, nothing replays, the one at 39 is one point short', opts, async () => {
  const t = await bootDev();
  const r = t.G.ParkDev.scenarios.apply('bond-lab');
  assert.ok(r.ok);
  const p = t.park();
  assert.equal(p.residents.length, 8);
  same(p.residents.map(x => Math.floor(x.friend)), [100, 75, 45, 20, 55, 99, 39, 10]);
  assert.equal(new Set(p.residents.map(x => x.pers)).size, 5);
  assert.equal(p.partner, p.residents[1].id);
  assert.equal(t.G.Park.Partner.get(p).friend, 75);
  const B = t.G.Park.Partner;
  same(p.residents.map(x => B.seenOf(x)), [7, 3, 1, 0, 1, 3, 0, 0], 'the tiers already reached are seen: no burst of moments');
  assert.equal(t.G.Park.Talk.momentsWaiting(), 0);
  assert.ok(p.residents.every(x => !x.hist.some(h => h.k === 'tier')));
  assert.equal(p.settings.moments, true, 'the Bond lab plays its moments');
  // every other scenario, and the sandbox's own new game, start with the switch off: fast-forwarded time never opens a popup over the screen under test
  for (const id of ['fresh', 'mid', 'nursery-lab', 'link-lab']) {
    assert.ok(t.G.ParkDev.scenarios.apply(id).ok);
    assert.equal(t.park().settings.moments, false, id);
    assert.equal(t.G.Park.Talk.momentsWaiting(), 0, id + ': no burst of moments');
  }
  t.G.ParkDev.sandbox.reset();
  assert.equal(t.park().settings.moments, false, 'a new sandbox game');
});

test('the Tools tab has the Bond lab: partner, tiers and moments through the rules, the lines as text lists, the validation and the variety', opts, async () => {
  const t = await bootDev();
  t.G.ParkDev.scenarios.apply('bond-lab');
  await open(t);
  const p = t.park(),
    K = t.G.Park;
  const table = t.q('[data-bd-table]');
  assert.ok(table, 'the lab is on the tab');
  assert.equal(table.querySelectorAll('[data-bd-res]').length, 8);
  assert.match(t.q('[data-bd-state]').textContent, /Partner: #\d+ · Dialogue moments: on · moments waiting: 0/);
  const ids = p.residents.map(r => r.id);
  // choose the partner
  t.act('bdPartner', ids[3]);
  assert.equal(p.partner, ids[3]);
  t.act('bdClear');
  assert.equal(p.partner, null);
  // a tier is the lowest friendship of it, and the commit writes the moment
  const r6 = p.residents[6];
  t.act('bdTier', `${r6.id}:1`);
  assert.equal(p.residents[6].friend, 40);
  assert.equal(K.Partner.seenOf(p.residents[6]), 1);
  assert.equal(p.residents[6].memories.length, 1);
  assert.match(t.q('[data-bd-state]').textContent, /moments waiting: 1/);
  assert.equal(t.q(`[data-bd-res="${r6.id}"]`).textContent.includes('tier 1: Friend'), true);
  // forget the tiers: it can come again
  t.act('bdReset', r6.id);
  assert.equal(K.Partner.seenOf(p.residents[6]), 0);
  assert.ok(!p.residents[6].memories);
  assert.ok(!p.residents[6].hist.some(h => h.k === 'tier'));
  assert.equal(p.residents[6].friend, 39, 'friendship is held under the first tier');
  // the friendship field
  t.type('bdRes', String(r6.id));
  t.type('bdFriend', '72');
  t.act('bdFriend');
  assert.equal(Math.floor(p.residents[6].friend), 72);
  assert.equal(K.Partner.tierOf(p.residents[6].friend), 2);
  // queue and open a moment
  K.Talk.clearMoments();
  t.type('bdMomentTier', '3');
  t.act('bdQueue');
  assert.equal(K.Talk.momentsWaiting(), 1);
  t.act('bdView');
  assert.ok(t.ui.popups.includes('moment'), 'the moment opens now');
  t.ui.close();
  // the lines of a cell as a text list
  t.type('bdPers', 'Shy');
  t.type('bdTier', '3');
  t.type('bdEvent', 'rest');
  t.act('bdLines');
  const out = t.q('[data-bd-out]');
  assert.ok(out);
  assert.match(out.textContent, /Shy · tier 3 · rest · group c/);
  const li = [...out.querySelectorAll('[data-bd-lines] li')];
  assert.equal(li.length, K.DialogueConfig.VOICES.Shy.rest.c.length);
  assert.ok(li.every(x => x.textContent.length > 5));
  // one line
  t.type('bdN', '2');
  t.act('bdSay');
  assert.ok(t.q('[data-bd-line]').textContent.length > 5);
  // validation, variety and the self-check
  t.act('bdCheck');
  assert.match(t.q('[data-bd-check]').textContent, /The tables are valid: \d+ lines/);
  assert.ok(t.q('[data-bd-check]').classList.contains('ok'));
  t.act('bdSim');
  assert.match(t.q('[data-bd-check]').textContent, /1000 selections: \d+ different lines, 0 immediate repeats/);
  t.act('bdSelf');
  assert.match(t.q('[data-bd-check]').textContent, /Every one of 420 cells/);
  assert.deepEqual(t.errors, []);
});

test('nothing of the lab is in a release: the dev file sits inside the dev block and no other script mentions it', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'dev-park.html'), 'utf8');
  const dev = html.match(/<!-- dev:begin -->[\s\S]*?<!-- dev:end -->/)[0];
  assert.ok(dev.includes('js/park/dev-bond.js'));
  const outside = html.replace(dev, '');
  assert.ok(!outside.includes('dev-bond'));
  for (const f of fs.readdirSync(path.join(root, 'js/park')).filter(f => !/^dev/.test(f)).map(f => 'js/park/' + f).concat(fs.readdirSync(path.join(root, 'js/ui')).filter(f => !/dev/.test(f)).map(f => 'js/ui/' + f)))
    assert.ok(!/ParkDev|dev-bond/.test(fs.readFileSync(path.join(root, f), 'utf8')), f + ' does not mention dev mode');
});
