// DEV MODE's research lab (js/park/dev-research.js, the "Research lab" sections of the Tools tab, the "Research lab" scenario): the Lab shortcut,
// buying a node together with its prerequisites ignoring the price, taking one away with the nodes that need it, buy all, reset with and without
// the refund, the effect totals, and the self-check (the table and every key applied at its hook). Only the sandbox is ever changed.
//   node --test tests/park-research-dev.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const { opts, wait, bootDev, memoryStorage } = require('./park-dev-dom.cjs');

const clone = o => JSON.parse(JSON.stringify(o));
const open = async t => {
  t.click('#dv-launch');
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await wait(10);
  t.tab('tools');
};

/** A sandbox park for the headless API: the dev scripts need D.sandbox, so the tests below use the page; this builds the plain game for the rules. */
test('self-check: the table is sound and every one of the 18 effect keys is applied at its hook, on scratch games', () => {
  const G = fx.boot({ dev: true });
  const K = G.ParkDev.research;
  assert.ok(K, 'the dev API');
  const r = K.selfCheck();
  assert.deepEqual(clone(r.failures), []);
  assert.equal(r.ok, true);
  assert.equal(r.keys, Object.keys(G.Park.ResearchConfig.KEYS).length);
  assert.equal(r.checked, G.Park.ResearchConfig.NODES.length);
  for (const [k, [a, b]] of Object.entries(r.applied)) assert.notEqual(a, b, k + ' changes at its hook');
  assert.equal(r.applied.space[1], r.applied.space[0] + 1);
  assert.equal(r.applied.build[1] < r.applied.build[0], true, 'the prices fall');
  assert.equal(r.applied.upkeep[1] < r.applied.upkeep[0], true);
  // the same call twice gives the same report
  assert.deepEqual(clone(K.selfCheck().applied), clone(r.applied));
});

test('self-check: a broken table is reported (a missing key, a bad prerequisite, a price off the tier, a value out of its bounds)', () => {
  const G = fx.boot({ dev: true });
  const K = G.ParkDev.research,
    RC = G.Park.ResearchConfig;
  const n = RC.BY_ID.hab_comfort;
  const saved = clone({ req: n.req, price: n.price, fx: n.fx });
  try {
    n.req = ['nope'];
    n.price = { rp: n.price.rp + 1, coins: 0 };
    n.fx = { space: 9 };
    const r = K.selfCheck();
    assert.equal(r.ok, false);
    const text = r.failures.join('\n');
    assert.match(text, /hab_comfort: needs nope, which does not exist/);
    assert.match(text, new RegExp(`research price of tier 2 is not ${12 * RC.RP_MUL} \\(base x ${RC.RP_MUL}\\)`));
    assert.match(text, /space 9 is out of its bounds/);
    assert.match(text, /comfortDecor is bought by no node|key comfortDecor/);
  } finally {
    Object.assign(n, { req: saved.req, price: saved.price, fx: saved.fx });
  }
  assert.equal(K.selfCheck().ok, true, 'restored');
});

test('the Tools tab has the research lab (sections, no new tab): the Lab, every node, the totals and the self-check', opts, async () => {
  const t = await bootDev();
  const K = t.G.ParkDev.research;
  assert.ok(K);
  t.G.ParkDev.scenarios.apply('research-lab');
  await open(t);
  assert.equal(t.qa('[role=tab]').length, 10, 'a section of Tools, not a tab');
  for (const a of ['rsLab', 'rsGive', 'rsAll', 'rsCheck']) assert.ok(t.q(`[data-dv="${a}"]`), a);
  const p = t.park();
  assert.equal(p.parks[0].lab, 2);
  assert.equal(t.G.Park.Research.bestLab(p).level, 2);
  assert.deepEqual(Object.keys(p.research.bought).sort(), ['care_rest', 'hab_space', 'ops_flow']);
  const RCd = t.G.Park.ResearchConfig;
  assert.equal(p.rp, 3000);
  assert.ok(p.rp >= RCd.TOTAL.rp + RCd.LAB.levels[2].up.rp + RCd.LAB.levels[3].up.rp, 'enough research for the whole tree and both Lab upgrades, whatever RP_MUL is');
  assert.equal(t.qa('[data-rs-node]').length, 19);
  assert.equal(t.q('[data-rs-node="hab_space"] .dv-tag').textContent, 'bought');
  assert.equal(t.qa('[data-rs-totals] tr[data-rs-key]').length, Object.keys(t.G.Park.ResearchConfig.KEYS).length);
  // buy a tier 3 node: its prerequisites come with it, the price is ignored
  const rp = p.rp;
  t.act('rsBuy', 'hab_climate');
  for (const id of ['hab_space', 'hab_comfort', 'hab_mixed', 'hab_climate']) assert.ok(t.G.Park.Research.isBought(p, id), id);
  assert.equal(p.rp, rp, 'no research was taken');
  assert.equal(p.research.spent, t.G.Park.Research.spentOf(p));
  assert.equal(t.q('[data-rs-key="weatherCut"] .dv-tag').textContent, '0.5');
  // take away: the nodes that need it go too
  t.act('rsOff', 'hab_comfort');
  assert.equal(t.G.Park.Research.isBought(p, 'hab_comfort'), false);
  assert.equal(t.G.Park.Research.isBought(p, 'hab_climate'), false, 'it needed enrichment');
  assert.equal(t.G.Park.Research.isBought(p, 'hab_space'), true);
  // the Lab
  t.type('rsLevel', '3');
  t.act('rsLab');
  assert.equal(p.parks[0].lab, 3);
  t.type('rsLevel', '0');
  t.act('rsLab');
  assert.equal(p.parks[0].buildings.includes('research_lab'), false);
  assert.equal(p.parks[0].lab, 0);
  // buy all, reset (with and without the refund)
  t.act('rsAll');
  assert.equal(Object.keys(p.research.bought).length, 19);
  const before = p.rp;
  t.act('rsReset', '1');
  assert.deepEqual(clone(p.research), { bought: {}, spent: 0 });
  assert.equal(p.rp, before + t.G.Park.ResearchConfig.TOTAL.rp, 'the refund');
  t.act('rsAll');
  const rp2 = p.rp;
  t.act('rsReset', '0');
  assert.equal(p.rp, rp2, 'no refund');
  // research points
  t.type('rsRp', '25');
  t.act('rsGive');
  assert.equal(p.rp, rp2 + 25);
  // the pace of research
  t.type('rsHours', '30');
  t.act('rsSim');
  assert.equal(t.qa('[data-rs-sim] tr').length >= 3, true);
  assert.match(t.q('[data-rs-sim]').parentElement.textContent, /By source over 30 hours/);
  // the self-check button
  t.act('rsCheck');
  assert.match(t.q('.dv-tag.ok').parentElement.textContent, /OK: 19 nodes, 18 keys/);
  assert.ok(t.q('[data-rs-applied]'), 'what each key read before and after');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('simulate: the pace of research from the existing sources is seeded, reports every source and changes nothing', () => {
  const G = fx.boot({ dev: true });
  const K = G.ParkDev.research;
  const before = JSON.stringify(G.Park.ResearchConfig.NODES) + JSON.stringify(G.Park.Economy.RELEASE) + JSON.stringify(G.Park.DexConfig.MILESTONES) + JSON.stringify(G.Park.RequestsConfig.REWARD);
  const a = K.simulate({ hours: 40 });
  assert.deepEqual(clone(K.simulate({ hours: 40 })), clone(a), 'seeded: the same call gives the same report');
  assert.equal(a.perHour.length, 40);
  assert.deepEqual(Object.keys(a.bySource).sort(), ['catch', 'dex', 'release', 'requests', 'sighting', 'survivor', 'walk']);
  assert.ok(a.perHour.every(v => v > 5), 'research keeps coming every hour');
  assert.ok(a.cumulative.every((v, i) => i === 0 || v >= a.cumulative[i - 1]), 'cumulative');
  const total = Object.values(a.bySource).reduce((t, v) => t + v, 0);
  assert.ok(Math.abs(total - a.cumulative[39]) < 1, 'the sources add up to the total');
  // dearer prices take longer, a slower player takes longer, and the milestones come in order
  // priceMul 1 is the game as it ships (the prices already include RP_MUL); a longer run reaches the whole tree
  const WHOLE = 'the whole tree and Lab level 3';
  const long = K.simulate({ hours: 200 });
  const slow = K.simulate({ hours: 200, trips: 1, catchRate: 0.4, requests: 2, releases: 0 });
  const dear = K.simulate({ hours: 200, priceMul: 2 });
  const cheap = K.simulate({ hours: 200, priceMul: 0.5 });
  const h = r => Object.values(r.hoursTo);
  assert.ok(h(long).every((v, i, l) => v != null && (i === 0 || v >= l[i - 1])), 'ordered: ' + h(long));
  assert.ok(dear.hoursTo[WHOLE] > long.hoursTo[WHOLE] * 1.8 && cheap.hoursTo[WHOLE] < long.hoursTo[WHOLE] * 0.6, 'the milestones follow the price');
  assert.ok(slow.hoursTo[WHOLE] > long.hoursTo[WHOLE]);
  // the real pace of the shipped table (RP_MUL 9; the numbers of design doc 8.4, re-run with G.ParkDev.research.simulate when RP_MUL or a source changes)
  if (G.Park.ResearchConfig.RP_MUL === 9) {
    const t = long.hoursTo;
    assert.deepEqual([t['first tier 1 node'], t['all of tier 1'], t['tier 1 and Lab level 2'], t['tiers 1 and 2 and Lab level 2'], t[WHOLE]], [0.7, 4.7, 6.9, 19.6, 41.9]);
    assert.ok(t['first tier 1 node'] < 1, 'the first node in under an hour');
    assert.equal(slow.hoursTo['first tier 1 node'], 1.7);
    assert.equal(slow.hoursTo[WHOLE], 95.5);
  }
  assert.ok(K.simulate({ hours: 10, survivor: 3 }).bySource.survivor === 30);
  assert.equal(JSON.stringify(G.Park.ResearchConfig.NODES) + JSON.stringify(G.Park.Economy.RELEASE) + JSON.stringify(G.Park.DexConfig.MILESTONES) + JSON.stringify(G.Park.RequestsConfig.REWARD), before, 'no source was changed');
});

test('the dev tools only touch the sandbox: only its own keys are written', opts, async () => {
  const ls = memoryStorage();
  const t = await bootDev({ storage: ls });
  t.G.ParkDev.scenarios.apply('research-lab');
  t.G.ParkDev.research.buyAll();
  t.G.ParkDev.research.lab(undefined, 1);
  assert.ok(ls.writes.length > 0);
  for (const w of ls.writes) assert.ok(w.startsWith('pk.dev.') || w.startsWith('ps.dev'), 'wrote ' + w);
});

test('the Research lab scenario is a valid, loadable save with the tree in the state it says', () => {
  const G = fx.boot({ dev: true });
  const P = G.Park;
  // the scenario function itself runs on a raw park inside the page; here its numbers are checked through the same rules
  const p = P.create(7, 'Calm');
  const pk = p.parks[0];
  pk.size = P.SizeConfig.at(pk.biome, 6).step;
  pk.buildings.push('research_lab', 'welcome');
  pk.lab = 2;
  p.research = { bought: { hab_space: 0, care_rest: 0, ops_flow: 0 }, spent: 18 };
  p.rep = P.Economy.RANKS[3][0];
  const q = P.sanitize(clone(p));
  assert.deepEqual(clone(q.research.bought), { hab_space: 0, care_rest: 0, ops_flow: 0 });
  assert.equal(q.parks[0].lab, 2);
  assert.equal(P.Research.openTier(q), 2);
});
