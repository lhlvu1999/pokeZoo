// The Research Lab and the research tree (design doc 3.3 and 8.4): the table of nodes (ids, prerequisites, tiers, prices, bounds, every key read by
// code), the accessor, the Lab building (rank, price, land, upkeep, levels), buying (prerequisites, Lab level, research and coins, idempotent,
// never refunded), every effect at its hook with and without the node, the equivalence of a park with no research to the code before the tree,
// the walk's optional field rules, and the save (version 16: migration, sanitize with its one-time repair, the merge as a union with the highest Lab level).
//   node --test tests/park-research.test.cjs
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const snap = require('./park-research-snapshot.cjs');
const clone = o => (o === undefined ? undefined : fx.clone(o));
const same = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);

const G = fx.boot();
const P = G.Park,
  R = P.Research,
  RC = P.ResearchConfig,
  H = P.Habitats,
  E = P.Economy,
  B = P.Biomes;
const root = path.join(__dirname, '..');
const ids = RC.NODES.map(n => n.id);
// The AUTHORED base prices (the shape of the tree), pinned ONCE here; every research price of the game is base x RC.RP_MUL, the one scale
// (research-config.js). Everything below reads prices and the scale from the config, so the tests do not depend on the multiplier.
const BASE_RP = { 1: 6, 2: 12, 3: 24 };
const BASE_LAB = { 2: 15, 3: 35 };
const cost = id => RC.BY_ID[id].price.rp;
const LAB_RP = RC.LAB.levels[2].up.rp + RC.LAB.levels[3].up.rp; // the research of both Lab upgrades
const ALL_RP = RC.TOTAL.rp + LAB_RP; // the whole tree and the Lab at level 3
const BRANCHES = ['habitat', 'field', 'care', 'ops'];

/** A rich game at rank 5 whose Meadow park has the land (size 3 and 6 give the slots) and the Research Lab built. */
function game(o = {}) {
  const p = P.create(7, 'Calm');
  Object.assign(p, { rep: 100, coins: 90000, berries: 300, rp: o.rp != null ? o.rp : ALL_RP });
  const pk = p.parks[0];
  pk.buildings = pk.buildings.filter(b => b !== 'welcome'); // a new game inherits a Welcome Center (design 10.2): these tests start from the bare park they were written for
  pk.size = o.size != null ? o.size : 3;
  pk.habitats[pk.biome].fence = 1;
  if (o.lab !== false) assert.equal(H.build(p, pk, 'research_lab').ok, true);
  if (o.level > 1) {
    pk.lab = o.level;
  }
  return { p, pk };
}
/** Buys a node with everything it needs (the Lab level, the prerequisites first). */
function own(p, id) {
  for (const pk of p.parks) if (R.hasLab(pk)) pk.lab = 3; // (a test helper: the Lab level is tested on its own)
  for (const r of RC.BY_ID[id].req) if (!R.isBought(p, r)) own(p, r);
  p.rp = Math.max(p.rp, ALL_RP);
  p.coins = Math.max(p.coins, 5000);
  const c = R.buy(p, id);
  assert.equal(c.ok, true, id + ': ' + c.why);
}
const ownAll = p => ids.forEach(id => own(p, id));
const level3 = (p, pk) => (pk.lab = 3);

// ============================ the table ============================

test('the tree: four branches of 4 to 5 nodes, tiers 1 to 3, unique ids and names, a text and a short line each, one effect each', () => {
  same(RC.BRANCHES.map(b => b.id), BRANCHES);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  assert.equal(new Set(RC.NODES.map(n => n.name)).size, ids.length, 'names are unique');
  assert.ok(ids.length >= 18 && ids.length <= 20, 'about eighteen nodes: ' + ids.length);
  for (const b of BRANCHES) {
    const list = RC.NODES.filter(n => n.branch === b);
    assert.ok(list.length >= 4 && list.length <= 5, `${b} has ${list.length} nodes`);
    assert.ok(list.some(n => n.tier === 1) && list.some(n => n.tier === 3), `${b} reaches from tier 1 to tier 3`);
  }
  for (const n of RC.NODES) {
    assert.ok([1, 2, 3].includes(n.tier), n.id);
    assert.ok(n.name && n.text && n.short && RC.BRANCHES.some(b => b.id === n.branch), n.id);
    assert.equal(Object.keys(n.fx).length, 1, n.id + ' buys one effect');
    assert.ok(n.text.length <= 190, n.id + ' has a short text');
  }
  same(RC.BRANCHES.map(b => b.icon), ['research-habitat', 'research-field', 'research-care', 'research-ops']);
});

test('the tree: prerequisites exist, stay in their branch, sit on a lower tier (so the graph has no cycle) and a tier 1 node needs none', () => {
  for (const n of RC.NODES) {
    if (n.tier === 1) same(n.req, [], n.id + ' is a root');
    else assert.ok(n.req.length >= 1, n.id + ' needs something');
    for (const r of n.req) {
      const q = RC.BY_ID[r];
      assert.ok(q, `${n.id} needs ${r}`);
      assert.equal(q.branch, n.branch, `${n.id}: same branch as ${r}`);
      assert.ok(q.tier < n.tier, `${n.id}: ${r} is a lower tier`);
    }
  }
  // a depth-first walk finds no cycle and every node can be reached from the roots
  const seen = new Set(),
    stack = new Set();
  const visit = id => {
    assert.ok(!stack.has(id), 'cycle at ' + id);
    if (seen.has(id)) return;
    stack.add(id);
    RC.BY_ID[id].req.forEach(visit);
    stack.delete(id);
    seen.add(id);
  };
  ids.forEach(visit);
  assert.equal(seen.size, ids.length);
});

test('the tree: research costs rise with the tier (base 6, 12, 24 x RP_MUL, the one scale), coins never fall with it, and the Lab level opens the tiers in order', () => {
  const byTier = t => RC.NODES.filter(n => n.tier === t);
  for (const t of [1, 2, 3]) assert.ok(byTier(t).length >= 4, 'tier ' + t);
  assert.ok(Number.isInteger(RC.RP_MUL) && RC.RP_MUL >= 1, 'RP_MUL is a whole number from 1');
  for (const t of [1, 2, 3]) for (const n of byTier(t)) assert.equal(n.price.rp, BASE_RP[t] * RC.RP_MUL, n.id + ' costs its tier base x RP_MUL');
  assert.ok(cost('hab_space') < cost('hab_comfort') && cost('hab_comfort') < cost('hab_climate'), 'research rises with the tier');
  for (const t of [1, 2]) assert.ok(Math.max(...byTier(t).map(n => n.price.coins)) <= Math.min(...byTier(t + 1).map(n => n.price.coins)), 'coins by tier');
  for (const n of RC.NODES) assert.ok(n.price.coins >= 0 && Number.isInteger(n.price.coins) && Number.isInteger(n.price.rp));
  same(RC.LAB.levels.slice(1).map(l => l.tier), [1, 2, 3]);
  same([1, 2, 3].map(R.levelForTier), [1, 2, 3]);
  same([RC.TOTAL.rp, RC.TOTAL.coins], [RC.NODES.reduce((t, n) => t + n.price.rp, 0), RC.NODES.reduce((t, n) => t + n.price.coins, 0)]);
  const baseTotal = RC.NODES.reduce((t, n) => t + BASE_RP[n.tier], 0);
  assert.equal(baseTotal, 252, 'the authored tree is 252 research before the scale');
  assert.equal(RC.TOTAL.rp, baseTotal * RC.RP_MUL, 'the total follows the one scale');
  assert.equal(RC.TOTAL.coins, 1560, 'coins are not scaled');
});

test('the tree: every effect key is declared, every declared key is bought by a node, and every value and every total is inside its bounds', () => {
  const used = new Set();
  for (const n of RC.NODES) {
    const [k, v] = Object.entries(n.fx)[0];
    used.add(k);
    const key = RC.KEYS[k];
    assert.ok(key, `${n.id}: key ${k} is declared`);
    assert.ok(['add', 'mul'].includes(key.kind));
    assert.ok(v >= key.min && v <= key.max, `${n.id}: ${v} inside [${key.min}, ${key.max}]`);
    if (key.kind === 'mul') assert.ok(v !== 1, n.id + ' multiplies by something');
    else assert.ok(v > 0, n.id);
  }
  same([...used].sort(), Object.keys(RC.KEYS).sort(), 'every key has a node');
  // the raw total of ALL nodes is within the bounds of each key without clamping, so the bound is never what limits a player
  for (const [k, key] of Object.entries(RC.KEYS)) {
    const vals = RC.NODES.filter(n => n.fx[k] != null).map(n => n.fx[k]);
    const raw = key.kind === 'mul' ? vals.reduce((t, v) => t * v, 1) : vals.reduce((t, v) => t + v, 0);
    assert.ok(raw >= key.min - 1e-9 && raw <= key.max + 1e-9, `${k}: raw total ${raw}`);
  }
  // the bounds are small: nothing more than +1 space or guest, 15% on a draw weight, 10% on prices and income, 6 slots...
  assert.ok(RC.KEYS.space.max <= 1 && RC.KEYS.guests.max <= 1 && RC.KEYS.rareTier.max <= 1.15 && RC.KEYS.build.min >= 0.9 && RC.KEYS.upkeep.min >= 0.9);
  assert.ok(RC.KEYS.jobCoins.max <= 1.1 && RC.KEYS.reward.max <= 1.1 && RC.KEYS.hatch.max <= 1.1 && RC.KEYS.storage.max <= 6 && RC.KEYS.stamina.max <= 0.25);
  assert.ok(RC.KEYS.medicine.max <= 3 && RC.KEYS.happy.max <= 3 && RC.KEYS.ambush.max <= 1 && RC.KEYS.spotRange.max <= 1 && RC.KEYS.mapReveal.max <= 0.1);
});

test('scan: every effect key is read by game code (Research.effect or scale), outside the research files themselves', () => {
  const files = [];
  const walk = d => {
    for (const f of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(d, f.name));
      else if (/\.js$/.test(f.name) && !/^research(-config)?\.js$/.test(f.name) && !/^(dev|park-dev)/.test(f.name)) files.push(path.join(d, f.name));
    }
  };
  walk('js/park');
  walk('js/explore');
  const text = files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  for (const k of Object.keys(RC.KEYS)) {
    const re = new RegExp(`(effect|scale)\\(\\s*[A-Za-z_.()]+,\\s*["']${k}["']`);
    assert.match(text, re, `the key ${k} is read by a hook`);
  }
  // and the other way: nothing reads a key that is not in the table
  for (const m of text.matchAll(/Research\)?\s*\.?\s*(?:effect|scale)\(\s*[A-Za-z_.()]+,\s*["']([A-Za-z]+)["']/g)) assert.ok(RC.KEYS[m[1]], 'unknown key ' + m[1]);
});

// ============================ the accessor ============================

test('effect: neutral with nothing bought (0 for add, 1 for mul), unknown keys are neutral, the nodes combine and the result is rounded and clamped', () => {
  const { p } = game();
  for (const [k, key] of Object.entries(RC.KEYS)) assert.equal(R.effect(p, k), key.kind === 'mul' ? 1 : 0, k);
  assert.equal(R.effect(p, 'nonsense'), 0);
  assert.equal(R.effect(null, 'space'), 0);
  assert.equal(R.effect({}, 'build'), 1);
  same(R.totals(p), {});
  own(p, 'hab_space');
  assert.equal(R.effect(p, 'space'), 1);
  same(R.totals(p), { space: 1 });
  own(p, 'care_medic');
  assert.equal(R.effect(p, 'medicine'), 2);
  own(p, 'care_medic2');
  assert.equal(R.effect(p, 'medicine'), 3, 'two nodes add');
  own(p, 'ops_build');
  assert.equal(R.effect(p, 'build'), 0.9);
  // a tampered record cannot push a total beyond its bound: the accessor clamps
  const q = clone(p);
  RC.NODES[0].fx.space = 5; // (a test mutation of the table, put back below)
  try {
    assert.equal(R.effect(q, 'space'), 1, 'clamped to the bound');
  } finally {
    RC.NODES[0].fx.space = 1;
  }
  assert.equal(R.neutral(p, 'ambush'), true);
  assert.equal(R.neutral(p, 'medicine'), false);
  assert.equal(R.scale(p, 'build', 80), 72);
  assert.equal(R.scale(p, 'rareTier', 80), 80, 'a neutral key leaves the number alone');
  assert.equal(R.scale(p, 'build', 0), 0);
  assert.equal(R.scale(p, 'build', 1), 1, 'never below 1 for a price above 0');
});

test('fmt: the text of a total for the cards', () => {
  assert.equal(R.fmt('space', 1), '+1 space');
  assert.equal(R.fmt('stamina', 0.25), '+0.25 stamina a day');
  assert.equal(R.fmt('weatherCut', 0.5), '50% less');
  assert.equal(R.fmt('mapReveal', 0.1), '10% of the map');
  assert.match(R.fmt('rareTier', 1.15), /^x1\.15/);
  assert.equal(R.fmt('nonsense', 3), '3');
});

// ============================ the Lab ============================

test('the Research Lab is a real building: rank 3, 240 coins, one per park, one land slot, a plot on the map, an upkeep that grows with its level', () => {
  const b = H.BUILDINGS.research_lab;
  same([b.name, b.cost, b.rank, b.art, b.upkeep], ['Research Lab', 240, 3, 'research-lab', 1]);
  same([RC.LAB.id, RC.LAB.rank, RC.LAB.cost, RC.LAB.upkeep], ['research_lab', 3, 240, 1]);
  assert.equal(Object.keys(H.BUILDINGS)[4], 'research_lab', 'the fifth plot of the map');
  const p = P.create(7, 'Calm');
  const pk = p.parks[0];
  pk.size = 3;
  p.coins = 9999;
  const low = H.canBuild(p, pk, 'research_lab');
  assert.equal(low.ok, false);
  assert.match(low.why, /Needs reputation rank 3/);
  assert.equal(R.hasLab(pk), false);
  p.rep = 25;
  assert.equal(E.rank(p.rep), 3);
  const land = H.land(pk);
  assert.equal(H.canBuild(p, pk, 'research_lab').ok, true);
  const r = H.build(p, pk, 'research_lab');
  assert.equal(r.ok, true);
  assert.equal(p.coins, 9999 - 240);
  assert.equal(pk.lab, 1, 'level 1 on building');
  assert.equal(R.labLevel(pk), 1);
  assert.equal(H.land(pk).used, land.used + 1, 'one land slot');
  assert.equal(H.canBuild(p, pk, 'research_lab').ok, false, 'one per park');
  assert.match(H.canBuild(p, pk, 'research_lab').why, /already built/);
  const sc = P.Map.build('meadow', 7);
  assert.equal(sc.plots.length, 9, 'one plot per building: the last four came with the Training Yard, Workshop, Conservation Office and Trade Station');
  assert.ok(sc.plots[4], 'the Lab plot is found on this map');
  // its upkeep: 1, 1.5 and 2 coins a day on top of the park's own
  const base = H.upkeepOf(pk, p).coins;
  pk.lab = 2;
  assert.equal(H.upkeepOf(pk, p).coins, Math.round((base + 0.5) * 100) / 100);
  pk.lab = 3;
  assert.equal(H.upkeepOf(pk, p).coins, Math.round((base + 1) * 100) / 100);
  assert.equal(R.labUpkeep(pk), 2);
  assert.equal(R.labUpkeep({ buildings: [] }), 0);
});

test('the Lab needs a free land slot: no room, no Lab (a Meadow has it at size 3); every biome can hold the Lab alone', () => {
  const p = P.create(7, 'Calm');
  p.rep = 100;
  p.coins = 9999;
  const pk = p.parks[0];
  assert.ok(pk.buildings.includes('welcome'), 'a new game inherits a Welcome Center (design 10.2)');
  for (const id of ['berry_garden', 'care_center']) assert.equal(H.build(p, pk, id).ok, true);
  assert.equal(H.land(pk).used, H.land(pk).total, 'the Meadow is full at size 0');
  const no = H.canBuild(p, pk, 'research_lab');
  assert.equal(no.ok, false);
  assert.match(no.why, /no free land/);
  pk.size = 3;
  assert.equal(H.canBuild(p, pk, 'research_lab').ok, true);
  for (const b of B.open().map(x => x.id)) {
    const rec = P.makeParkRecord(b, { id: 'p9', seed: 5 });
    assert.ok(H.land(rec).total >= 3, `${b} holds the Lab: ${H.land(rec).total} slots at size 0`);
  }
});

test('Lab levels: upgrade prices in coins and research, a rank each, the tier each opens, the best Lab of the account counts', () => {
  same(RC.LAB.levels.slice(2).map(l => l.up), [{ rank: 3, coins: 200, rp: BASE_LAB[2] * RC.RP_MUL }, { rank: 4, coins: 420, rp: BASE_LAB[3] * RC.RP_MUL }]);
  const up2 = RC.LAB.levels[2].up.rp,
    up3 = RC.LAB.levels[3].up.rp;
  const { p, pk } = game({ rp: 0, coins: 0 });
  p.coins = 150;
  p.rp = up2 - 1;
  let u = R.upgradeInfo(p, pk);
  assert.equal(u.ok, false);
  assert.equal(u.next, 2);
  assert.equal(u.reasons.length, 2, 'coins and research are both short');
  assert.match(u.why, /Needs 200 coins/);
  assert.equal(R.upgrade(p, pk).ok, false);
  assert.equal(pk.lab, 1);
  p.coins = 500;
  p.rp = up2;
  u = R.upgrade(p, pk);
  assert.equal(u.ok, true);
  assert.equal(pk.lab, 2);
  same([p.coins, p.rp], [300, 0]);
  p.rep = 25; // rank 3: level 3 needs rank 4
  p.coins = 9999;
  p.rp = up3 + 99;
  assert.match(R.upgradeInfo(p, pk).why, /Needs reputation rank 4/);
  p.rep = 50;
  assert.equal(R.upgrade(p, pk).ok, true);
  assert.equal(pk.lab, 3);
  const top = R.upgradeInfo(p, pk);
  assert.equal(top.atMax, true);
  assert.equal(R.upgrade(p, pk).ok, false);
  assert.equal(pk.lab, 3, 'no level 4');
  assert.equal(R.upgradeInfo(p, { name: 'x', buildings: [] }).level, 0);
  // the best Lab of the account decides how deep the tree goes
  const q = game({ lab: false }).p;
  assert.equal(R.bestLab(q).level, 0);
  assert.equal(R.openTier(q), 0);
  q.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 4 }));
  q.parks[1].buildings.push('research_lab');
  q.parks[1].lab = 2;
  same([R.bestLab(q).level, R.bestLab(q).park.id, R.openTier(q)], [2, 'p2', 2]);
  q.parks[0].buildings.push('research_lab');
  q.parks[0].lab = 3;
  assert.equal(R.openTier(q), 3);
});

// ============================ buying ============================

test('buying: needs a Lab, its level for the tier, the prerequisites, the research and the coins - with the reason of each', () => {
  const { p, pk } = game({ lab: false, rp: cost('hab_space') * 3 });
  let c = R.check(p, 'hab_space');
  same([c.status, c.ok], ['locked', false]);
  assert.match(c.why, /Build a Research Lab first/);
  assert.equal(R.buy(p, 'hab_space').ok, false);
  assert.equal(p.rp, cost('hab_space') * 3, 'nothing was charged');
  assert.equal(H.build(p, pk, 'research_lab').ok, true);
  c = R.check(p, 'hab_space');
  same([c.status, c.ok, c.affordable], ['open', true, true]);
  assert.match(R.check(p, 'hab_comfort').why, /Needs Research Lab level 2/);
  assert.equal(R.check(p, 'hab_comfort').status, 'locked');
  assert.match(R.check(p, 'hab_climate').why, /level 3/);
  pk.lab = 3;
  assert.match(R.check(p, 'hab_comfort').why, /Needs Space planning first/);
  assert.match(R.check(p, 'hab_climate').why, /Needs Habitat enrichment and Mixed-species compatibility first/);
  const one = cost('hab_space'),
    two = cost('hab_comfort');
  p.rp = one - 1;
  c = R.check(p, 'hab_space');
  same([c.status, c.ok, c.affordable], ['open', false, false]);
  assert.match(c.why, new RegExp(`Needs ${one} research; you have ${one - 1}\\.`));
  assert.equal(R.buy(p, 'hab_space').ok, false);
  p.rp = one;
  assert.equal(R.buy(p, 'hab_space').ok, true);
  assert.equal(p.rp, 0, 'exactly the price');
  p.rp = two + 10;
  p.coins = 50;
  assert.match(R.check(p, 'hab_comfort').why, /Needs 60 coins; you have 50/);
  p.coins = 60;
  const b = R.buy(p, 'hab_comfort');
  assert.equal(b.ok, true);
  same([p.rp, p.coins], [10, 0], 'research and coins');
  assert.equal(R.check(p, 'bogus').ok, false);
  assert.match(R.check(p, 'bogus').why, /Unknown/);
});

test('buying: permanent and idempotent - a second press charges nothing, nothing is ever refunded, the day is written down', () => {
  const price = cost('fld_route');
  const { p } = game({ rp: price + 14 });
  p.day = 41;
  const r1 = R.buy(p, 'fld_route');
  assert.equal(r1.ok, true);
  assert.equal(p.rp, 14);
  assert.equal(p.research.bought.fld_route, 41);
  assert.equal(p.research.spent, price);
  const r2 = R.buy(p, 'fld_route');
  same([r2.ok, r2.same, r2.status], [false, true, 'bought']);
  assert.equal(p.rp, 14, 'the second press charged nothing');
  assert.equal(R.check(p, 'fld_route').status, 'bought');
  same(R.boughtIds(p), ['fld_route']);
  // there is no API that takes a node back
  assert.ok(!('refund' in R) && !('sell' in R) && !('reset' in R) && !('unbuy' in R));
  // research keeps its other sinks: the Nursery upgrade still charges the same research
  assert.equal(R.spentOf(p), price);
});

test('buying: the preview shows the effect before and after, the summary counts and the alert says when something can be bought', () => {
  const { p } = game({ rp: cost('care_medic') * 2 });
  const pv = R.check(p, 'care_medic').preview;
  same([pv.key, pv.from, pv.to], ['medicine', 0, 2]);
  assert.equal(pv.text, 'Medicine +2 stamina: none now, +2 stamina after');
  assert.equal(R.available(p), true);
  same(R.summary(p).canBuyNow.sort(), RC.NODES.filter(n => n.tier === 1).map(n => n.id).sort());
  own(p, 'care_medic');
  assert.equal(R.check(p, 'care_medic').preview.text, 'Medicine +2 stamina (active)');
  assert.equal(R.check(p, 'care_medic2').preview.to, 3);
  p.rp = 0;
  assert.equal(R.available(p), false, 'no research: no alert');
  const s = R.summary(p);
  assert.equal(s.done, 1);
  assert.equal(s.total, ids.length);
  assert.equal(s.lab.level, 3, 'the helper raised the Lab');
  assert.equal(s.branches.find(b => b.id === 'care').done, 1);
  const none = game({ lab: false }).p;
  assert.equal(R.available(none), false, 'no Lab: nothing can be bought, so no alert');
});

test('buying: the whole tree can be bought with a level 3 Lab, in an order that respects every prerequisite', () => {
  const { p, pk } = game();
  level3(p, pk);
  const order = RC.NODES.slice().sort((a, b) => a.tier - b.tier);
  p.rp = RC.TOTAL.rp;
  p.coins = RC.TOTAL.coins;
  for (const n of order) assert.equal(R.buy(p, n.id).ok, true, n.id);
  same([p.rp, p.coins], [0, 0], 'the table total is exactly what it costs');
  assert.equal(R.summary(p).done, ids.length);
  assert.equal(R.summary(p).rpLeft, 0);
  assert.equal(R.available(p), false);
  // every key is at its bound
  for (const [k, key] of Object.entries(RC.KEYS)) assert.ok(Math.abs(R.effect(p, k) - (key.kind === 'mul' && key.min < 1 ? key.min : key.max)) < 1e-9, k);
});

// ============================ equivalence: no research = exactly as before ============================

// The hash of snapshot() recorded on the code of the commit before the tree (23f9590d). If a hook ever changes a plain number this fails.
// (Unchanged by version 21 and the land policy: the four last buildings, their plots and the land policy B leave a plain game's numbers alone.)
// Re-recorded once for Phase 4 (2026-12-01): the walk's rules now also say `groups` (pack leaders) and the time of day of the departure
// hour (`tod`), which the snapshot hashes inside rulesFor(). Every number of the park itself is unchanged: 78380cf19ed0bc72 before.
const GOLDEN_SNAPSHOT = '33698504d014691a';

test('equivalence: a park with no research bought plays exactly as it did before the tree (health, ticks, upkeep, income, nursery, storage, medicine, requests, wild draws, the walk)', () => {
  const g = snap.boot();
  assert.equal(snap.hash(snap.snapshot(g)), GOLDEN_SNAPSHOT);
  // and the same with the research record empty or even missing (an old save before sanitize)
  const g2 = snap.boot();
  const orig = g2.Park.create;
  g2.Park.create = (...a) => {
    const q = orig(...a);
    delete q.research;
    return q;
  };
  assert.equal(snap.hash(snap.snapshot(g2)), GOLDEN_SNAPSHOT, 'a save with no research field');
});

test('equivalence: the first four building plots of the map never moved, and props, sites and water are those of the map before the Lab', () => {
  // the plots of the original four anchors on the earlier generator (tools: git 23f9590d), as [tx, ty] per plot
  const WANT = {
    'meadow:7': [[5, 2], [9, 2], [12, 2], [15, 7]],
    'forest:7': [[8, 2], [12, 2], [14, 3], [20, 2]],
    'lake:7': [[15, 10], [16, 7], [20, 5], [18, 9]],
    'cave:7': [[6, 3], [8, 2], [14, 2], [19, 2]],
    'power:7': [[7, 2], [9, 2], [13, 2], [20, 2]],
    'cold:7': [[4, 2], [9, 2], [16, 7], [20, 5]],
    'desert:7': [[7, 6], [9, 2], [15, 2], [18, 2]]
  };
  for (const [k, want] of Object.entries(WANT)) {
    const [b, seed] = k.split(':');
    for (const step of [0, 3, 7]) {
      const plots = P.Map.build(b, +seed, step).plots;
      same(plots.slice(0, 4).map(pl => pl && [pl.tx, pl.ty]), want, `${k} step ${step}`);
      assert.equal(plots.length, 9);
    }
  }
});

test('the Lab\'s plot: where the original park has no room it is found in the first expansion strip with room, then it never moves', () => {
  const M = P.Map;
  let missing0 = 0,
    missing1 = 0,
    total = 0;
  for (const b of B.open().map(x => x.id))
    for (let seed = 1; seed <= 30; seed++) {
      total++;
      const at = step => M.build(b, seed * 7, step).plots;
      const p0 = at(0);
      if (!p0[4]) missing0++;
      const p1 = at(1);
      if (!p1[4]) missing1++;
      let prev = p0;
      for (const step of [1, 2, 4, 7]) {
        const cur = at(step);
        prev.forEach((pl, i) => {
          if (pl) same(cur[i], pl, `${b}:${seed} plot ${i} stays where it was (step ${step})`);
        });
        prev = cur;
      }
      // a plot that exists is a free 2x2 with a door row, reachable, on the floor, and nobody else's
      const sc = M.build(b, seed * 7, 7);
      const seen = new Set();
      sc.plots.forEach(pl => {
        for (const [x, y] of pl.tiles) {
          assert.equal(sc.terrain(x, y), 'floor', `${b}:${seed} plot tile ${x},${y} is floor`);
          assert.ok(!sc.solid.has(x + ',' + y), 'no prop on a plot');
          assert.ok(sc.reach.has(x + ',' + y), 'a plot is reachable');
          assert.ok(!seen.has(x + ',' + y), 'plots do not overlap');
          seen.add(x + ',' + y);
        }
      });
      assert.equal(sc.plots.every(Boolean), true, `${b}:${seed}: all five plots at the largest size`);
    }
  assert.ok(missing0 > 20, 'the original park alone leaves the Lab without a plot in many water seeds: ' + missing0);
  assert.ok(missing1 <= 2, `after one expansion only ${missing1} of ${total} lack the Lab's plot`);
});

test('land: five buildings need six slots. Policy A (accept): Forest, Cave, Cold Reserve, Swamp and Desert never get there; policy B (the default): they get there at their last size step; C leaves the tables alone', () => {
  const first = b => {
    for (let step = 0; step <= 7; step++) if (H.land({ biome: b, size: step, buildings: [], habitats: { [b]: {} } }).total >= 6) return step;
    return null;
  };
  const LP = P.LandPolicy;
  assert.equal(LP.active, 'B', 'the shipped default');
  const was = LP.use('A');
  try {
    same(B.open().map(x => [x.id, first(x.id)]), [['meadow', 6], ['forest', null], ['lake', 7], ['cave', null], ['power', 3], ['cold', null], ['swamp', null], ['highland', 5], ['coast', 6], ['desert', null]]);
    LP.use('B');
    same(B.open().map(x => [x.id, first(x.id)]), [['meadow', 6], ['forest', 7], ['lake', 7], ['cave', 7], ['power', 3], ['cold', 7], ['swamp', 7], ['highland', 5], ['coast', 6], ['desert', 7]]);
    LP.use('C');
    same(B.open().map(x => [x.id, first(x.id)]), [['meadow', 6], ['forest', null], ['lake', 7], ['cave', null], ['power', 3], ['cold', null], ['swamp', null], ['highland', 5], ['coast', 6], ['desert', null]]);
  } finally {
    LP.use(was);
  }
});

// ============================ the effects at their hooks ============================

const withAll = (p, pk) => {
  level3(p, pk);
  ownAll(p);
};
/** Two copies of the same game, one with the node bought (and its prerequisites), one without. */
function pair(id, o) {
  const a = game(o),
    b = game(o);
  a.pk.lab = 3; // the same Lab level in both (its upkeep counts)
  own(b.p, id);
  return { off: a, on: b };
}

test('hook space: +1 space in every park (a line in "Why these values?"), and nothing without the node', () => {
  const { off, on } = pair('hab_space');
  const a = H.health(off.p, off.pk),
    b = H.health(on.p, on.pk);
  assert.equal(b.capacity.max, a.capacity.max + 1);
  assert.ok(b.reasons.space.some(r => r.v === 1 && /Research: space planning/.test(r.text)));
  assert.ok(!a.reasons.space.some(r => /Research/.test(r.text)));
  // every park of the account gets it (a second park too)
  const f = P.unlockPark(on.p, 'forest', { seed: 3 });
  assert.equal(f.ok, true);
  const plain = P.makeParkRecord('forest', { id: 'p9', seed: 3 });
  assert.equal(H.health(on.p, f.park).capacity.max, H.health(off.p, plain).capacity.max + 1);
  assert.equal(P.canHouse(on.p, 16, on.pk.id).ok, true);
});

test('hook guests: one more guest place in every park, and a guest that was refused moves in', () => {
  const { off, on } = pair('hab_mixed');
  assert.equal(H.guests(on.p, on.pk).max, H.guests(off.p, off.pk).max + 1);
  assert.equal(H.guests(off.p, off.pk).max, B.get('meadow').guests + H.grown(off.pk).guests);
});

test('hook comfort from decoration: +2 comfort only in a park that has comfort decoration', () => {
  const { off, on } = pair('hab_comfort');
  const same = H.health(on.p, on.pk).comfort === H.health(off.p, off.pk).comfort;
  assert.equal(same, true, 'no decoration: no change');
  for (const x of [off, on]) x.pk.decor.push({ id: 'd1', kind: 'tree-oak', x: 3, y: 3, rot: 0, variant: 'a', placedAt: 0 });
  const a = H.health(off.p, off.pk),
    b = H.health(on.p, on.pk);
  assert.ok(a.decor.comfort > 0);
  assert.equal(b.comfort, Math.min(100, a.comfort + 2));
  assert.ok(b.reasons.comfort.some(r => r.v === 2 && /habitat enrichment/.test(r.text)));
  assert.ok(!a.reasons.comfort.some(r => /enrichment/.test(r.text)));
});

test('hook climate control: the comfort penalty of a bad weather is halved, a good weather is left alone (in every biome that has a bad one)', () => {
  const { p } = game();
  own(p, 'hab_climate');
  const bare = clone(p);
  bare.research = R.blank();
  let tested = 0;
  for (const bio of B.open()) {
    const rec = P.makeParkRecord(bio.id, { id: 'p9', seed: 3 });
    for (const w of bio.weather.filter(x => x.comfort !== 0)) {
      let seed = 0;
      while (seed < 3000 && B.weatherNow(bio.id, seed).id !== w.id) seed++;
      assert.ok(seed < 3000, `${bio.id}/${w.id} comes up`);
      rec.seed = seed;
      const q = clone(p),
        r = clone(bare);
      q.parks = r.parks = [rec];
      q.residents = r.residents = [];
      const a = H.health(r, rec),
        b = H.health(q, rec);
      if (B.weatherNow(bio.id, seed).id !== w.id) continue; // the 10-minute slot turned between the two calls
      const want = w.comfort < 0 ? Math.round(w.comfort * 0.5) - w.comfort : 0;
      assert.equal(b.comfort - a.comfort, Math.min(100, a.comfort + want) - a.comfort, `${bio.id}/${w.id}: ${w.comfort}`);
      if (w.comfort < 0 && Math.round(w.comfort * 0.5) !== 0) assert.ok(b.reasons.comfort.some(x => /climate control/.test(x.text)), bio.id);
      if (w.comfort < 0) tested++;
    }
  }
  assert.ok(tested >= 3, 'biomes with a real penalty were checked: ' + tested);
});

test('hook stamina and happiness: residents recover 0.25 more at home and settle 3 higher (never above 100)', () => {
  const rest = pair('care_rest'),
    happy = pair('care_happy');
  for (const x of [rest.off, rest.on]) for (const r of x.p.residents) r.stamina = 2;
  P.tick(rest.off.p, 1);
  P.tick(rest.on.p, 1);
  const s = i => rest.on.p.residents[i].stamina - rest.off.p.residents[i].stamina;
  assert.ok(rest.on.p.residents.every((r, i) => s(i) >= 0.2 - 1e-9 && s(i) <= 0.3 + 1e-9), 'about +0.25 per day (stamina is kept in tenths)');
  // over a long time the sum is the 0.25 a day (it rounds to tenths each tick)
  for (const x of [rest.off, rest.on]) for (const r of x.p.residents) r.stamina = 0;
  for (let i = 0; i < 4; i++) {
    P.tick(rest.off.p, 1);
    P.tick(rest.on.p, 1);
  }
  assert.ok(rest.on.p.residents.every((r, i) => r.stamina >= rest.off.p.residents[i].stamina));
  for (const x of [happy.off, happy.on]) for (const r of x.p.residents) r.happy = 40;
  for (let i = 0; i < 12; i++) {
    P.tick(happy.off.p, 1);
    P.tick(happy.on.p, 1);
  }
  for (const [i, r] of happy.on.p.residents.entries()) {
    const was = happy.off.p.residents[i].happy;
    assert.ok(r.happy <= 100);
    assert.equal(r.happy, Math.min(100, was + 3), 'settles 3 higher');
  }
  for (const r of happy.on.p.residents) r.happy = 99;
  P.tick(happy.on.p, 3);
  assert.ok(happy.on.p.residents.every(r => r.happy <= 100));
});

test('hook medicine: +2 and +1 more stamina (3 in all), up to the stamina maximum, never without the nodes', () => {
  const { off, on } = pair('care_medic2');
  for (const x of [off, on]) {
    x.p.supplies.medicine = 4;
    x.p.residents[0].stamina = 1;
  }
  const a = P.Bag.canUseMedicine(off.p, off.p.residents[0].id),
    b = P.Bag.canUseMedicine(on.p, on.p.residents[0].id);
  assert.equal(a.to, 6, 'plain medicine restores 5');
  assert.equal(b.to, 9, '5 + 2 + 1');
  assert.equal(P.Bag.useMedicine(on.p, on.p.residents[0].id).ok, true);
  assert.equal(on.p.residents[0].stamina, 9);
  on.p.residents[0].stamina = 6;
  assert.equal(P.Bag.canUseMedicine(on.p, on.p.residents[0].id).to, P.MAX_STAMINA, 'capped at the maximum');
});

test('hook nursery support: eggs develop 10% faster, shown in the rate; a park without a Nursery has no rate at all', () => {
  const { off, on } = pair('care_nursery');
  for (const x of [off, on]) {
    x.pk.size = 6;
    assert.equal(H.build(x.p, x.pk, 'nursery').ok, true);
  }
  const a = P.Nursery.rateOf(off.p, off.pk),
    b = P.Nursery.rateOf(on.p, on.pk);
  assert.ok(Math.abs(b / a - 1.1) < 0.011, `${b} / ${a}`);
  assert.equal(P.Nursery.rateOf(off.p, off.pk), a);
  P.Nursery.giveEgg(on.p, on.pk.id, { dex: 172, prog: 0, pa: 25, pb: 25 });
  P.Nursery.giveEgg(off.p, off.pk.id, { dex: 172, prog: 0, pa: 25, pb: 25 });
  P.tick(on.p, 3);
  P.tick(off.p, 3);
  const e1 = P.Nursery.eggs(on.p).find(e => e.park === on.pk.id),
    e0 = P.Nursery.eggs(off.p).find(e => e.park === off.pk.id);
  assert.ok(e1.prog > e0.prog, 'the egg is ahead');
  const bare = game({ lab: true });
  assert.equal(P.Nursery.rateOf(bare.p, bare.pk), 0);
});

test('hook visitor flow: park income x1.1 (coins keep two decimals), never without the node, and a park with nobody earns nothing', () => {
  const { off, on } = pair('ops_flow');
  for (const x of [off, on]) x.p.coins = 1000;
  const a = H.advance(off.p, off.pk),
    b = H.advance(on.p, on.pk);
  assert.ok(a.coins > 0);
  assert.equal(b.coins, Math.round(a.coins * 1.1 * 100) / 100);
  const empty = game();
  own(empty.p, 'ops_flow');
  empty.p.residents.forEach(r => (r.park = 'p-none'));
  assert.equal(H.advance(empty.p, empty.pk).coins, 0, 'nobody lives there: nobody visits');
});

test('hook construction crew: buildings and park expansions cost 10% less, charged and shown the same, the Lab itself too; upgrades are unchanged', () => {
  const { off, on } = pair('ops_build');
  off.p.coins = on.p.coins = 99999;
  assert.equal(H.buildCost(off.p, 'nursery'), 150);
  assert.equal(H.buildCost(on.p, 'nursery'), 135);
  assert.equal(H.buildCost(on.p, 'research_lab'), 216);
  assert.equal(H.canBuild(on.p, on.pk, 'welcome').cost, 72);
  const before = on.p.coins;
  assert.equal(H.build(on.p, on.pk, 'welcome').ok, true);
  assert.equal(before - on.p.coins, 72);
  const sa = P.sizeInfo(off.p, off.pk.id).next.price,
    sb = P.sizeInfo(on.p, on.pk.id).next.price;
  assert.equal(sb, Math.round(sa * 0.9));
  const c = P.canExpand(on.p, on.pk.id);
  assert.equal(c.cost, sb);
  const coins = on.p.coins;
  assert.equal(P.expand(on.p, on.pk.id).ok, true);
  assert.equal(coins - on.p.coins, sb);
  // the poor player is told the discounted price
  on.p.coins = 50;
  assert.match(H.canBuild(on.p, on.pk, 'berry_garden').why, /You need 54 coins/);
  on.pk.lab = 1;
  assert.equal(R.upgradeInfo(on.p, on.pk).cost.coins, 200, 'upgrades are not discounted');
});

test('hook storage logistics: +6 Storage slots, still inside the maximum of 60', () => {
  const { off, on } = pair('ops_storage');
  const a = P.Storage.capacity(off.p),
    b = P.Storage.capacity(on.p);
  assert.equal(b.total, a.total + 6);
  assert.equal(b.research, 6);
  assert.equal(a.research, 0);
  on.p.boxBuys = 8;
  off.p.boxBuys = 8;
  assert.equal(P.Storage.capacity(on.p).total, 60, 'the maximum is the maximum');
  assert.equal(P.Storage.capacity(off.p).total, 60);
  on.p.boxBuys = 0;
  on.p.rep = 0;
  assert.equal(P.Storage.capacity(on.p).total, 12 + 6);
});

test('hook staff efficiency: the coins of a request reward are 10% higher (rounded), the rest of the reward is untouched', () => {
  const { off, on } = pair('ops_staff');
  for (const x of [off, on]) assert.equal(H.build(x.p, x.pk, 'welcome').ok, true);
  for (const x of [off, on]) P.Requests.collect(x.p);
  const req = { tpl: 'welcome', seed: 777, params: {}, base: {}, rk: 5 };
  const a = P.Requests.rewardOf(off.p, req, Date.now()),
    b = P.Requests.rewardOf(on.p, req, Date.now());
  assert.equal(b.coins, Math.round(a.coins * 1.1));
  same([b.rp, b.rep, b.berries, b.item], [a.rp, a.rep, a.berries, a.item]);
  const c0 = on.p.coins;
  on.pk.board.slots[0] = Object.assign({}, req, { tpl: 'welcome' });
  const claim = P.Requests.claim(on.p, on.pk, 0);
  if (claim.ok) assert.equal(on.p.coins - c0, claim.reward.coins);
});

test('hook energy savings: upkeep is 10% lower (coins and berries), in the park card, the payment and the tick', () => {
  const { off, on } = pair('ops_energy');
  for (const x of [off, on]) for (const id of ['welcome', 'care_center']) H.build(x.p, x.pk, id);
  const a = H.upkeepOf(off.pk, off.p),
    b = H.upkeepOf(on.pk, on.p);
  assert.ok(a.coins > 3);
  assert.equal(b.coins, Math.round(a.coins * 0.9 * 100) / 100);
  assert.equal(H.upkeepOf(on.pk).coins, a.coins, 'without the park the plain number is given (old callers)');
  assert.equal(H.health(on.p, on.pk).upkeep.cost.coins, b.coins);
  off.p.coins = on.p.coins = 1000;
  const ra = H.advance(off.p, off.pk),
    rb = H.advance(on.p, on.pk);
  assert.equal(ra.upkeep.coins, a.coins);
  assert.equal(rb.upkeep.coins, b.coins);
});

// ---------------- the walk: the optional field rules ----------------

/** A walk started from the park's own host input (the research bonuses come in `rules.field`). */
function walk(p, pk, seed = 4242) {
  const home = p.residents.filter(r => r.park === pk.id).slice(0, 3);
  for (const r of home) r.stamina = 10;
  const s = P.Expedition.start(p, home.map(r => r.id), pk.id, seed);
  assert.ok(s.ok, s.why);
  const inp = P.ExploreHost.input(p, p.expedition);
  const events = [];
  inp.onEncounter = e => events.push(e);
  inp.onFinish = () => {};
  return { sess: G.Explore.start(inp), inp, events };
}
const seenCount = s => s.seen.reduce((t, v) => t + v, 0);

test('hook route information: a walk starts with ~10% of the map revealed round the gate; without the node it starts as it always did', () => {
  const a = game(),
    b = game();
  b.pk.lab = 3;
  own(b.p, 'fld_route');
  const w0 = walk(a.p, a.pk),
    w1 = walk(b.p, b.pk);
  assert.equal(w0.inp.rules.field, undefined, 'no research: no field rules at all');
  same(w1.inp.rules.field, { reveal: 0.1 });
  const area = w1.sess.map.w * w1.sess.map.h;
  const extra = seenCount(w1.sess) - seenCount(w0.sess);
  assert.ok(extra > 0.05 * area && extra < 0.12 * area, `about 10% of ${area} tiles: ${extra}`);
  same(w0.sess.serialize().rules.field, undefined);
  same(w1.sess.serialize().rules.field, { reveal: 0.1 }, 'the run keeps the bonus it began with');
  const again = G.Explore.resume(w1.sess.serialize(), { onEncounter() {}, onFinish() {} });
  assert.equal(seenCount(again), seenCount(w1.sess), 'a resumed run is as it was (the reveal is not applied twice)');
});

test('hook Scout training: the Spot ability reaches one tile farther (a wild Pokémon just beyond the plain range is revealed)', () => {
  for (const more of [0, 1]) {
    const { p, pk } = game();
    if (more) {
      pk.lab = 3;
      own(p, 'fld_spot');
    }
    const home = p.residents.filter(r => r.park === pk.id);
    const scout = home.find(r => r.role === 'Scout') || home[0];
    scout.role = 'Scout';
    const { sess } = walk(p, pk);
    const m = sess.members.find(x => x.role === 'Scout') || sess.members[0];
    m.role = 'Scout';
    const TS = G.Explore.Config.TS,
      def = G.Explore.Config.ABILITIES.Scout;
    const w = sess.wild[0];
    // put one wild Pokémon exactly 0.5 tile beyond the plain range
    const far = def.r * G.Explore.Abilities.power(m) + 0.5;
    Object.assign(w, { x: m.x + far * TS, y: m.y, gone: false, rev: -1 });
    for (const o of sess.wild.slice(1)) o.gone = true;
    m.cd = 0;
    const res = G.Explore.Abilities.use(sess, sess.members.indexOf(m));
    assert.ok(res.ok, res.why);
    if (more) assert.ok(w.rev > sess.t, 'revealed with the extra tile');
    else assert.ok(!(w.rev > sess.t), 'out of range without it');
  }
});

test('hook safer travel: an ambush costs 1 energy less, and exactly the plain damage without the node', () => {
  for (const less of [0, 1]) {
    const { p, pk } = game();
    if (less) {
      pk.lab = 3;
      own(p, 'fld_safety');
    }
    const { sess } = walk(p, pk);
    const before = sess.pool;
    sess.requestEncounter(sess.wild.find(w => !w.gone), true);
    const lost = before - sess.pool;
    assert.ok(Math.abs(lost - (G.Explore.Config.STAMINA.ambush - less)) < 1e-9, `lost ${lost}`);
  }
});

test('the walk: bad or absent field rules change nothing (bounds, junk values, no rules at all)', () => {
  const base = () => {
    const { p, pk } = game();
    return walk(p, pk);
  };
  const plain = base();
  const seen0 = seenCount(plain.sess),
    pool0 = plain.sess.pool;
  for (const field of [{}, { reveal: -1, spot: 'x', ambush: NaN }, { reveal: 0, spot: 0, ambush: 0 }, null, 7]) {
    const { p, pk } = game();
    walk(p, pk);
    const inp = P.ExploreHost.input(p, p.expedition);
    inp.rules.field = field;
    const s = G.Explore.start(Object.assign(inp, { onEncounter() {}, onFinish() {} }));
    assert.equal(seenCount(s), seen0, JSON.stringify(field));
    s.requestEncounter(s.wild.find(x => !x.gone), true);
    assert.ok(Math.abs(pool0 - s.pool - G.Explore.Config.STAMINA.ambush) < 1e-9, JSON.stringify(field));
  }
  // the bounds hold: a huge request is cut to the module's own limit
  const { p, pk } = game();
  walk(p, pk);
  const inp = P.ExploreHost.input(p, p.expedition);
  inp.rules.field = { reveal: 5, spot: 50, ambush: 99 };
  const s = G.Explore.start(Object.assign(inp, { onEncounter() {}, onFinish() {} }));
  assert.ok(seenCount(s) < 0.4 * s.map.w * s.map.h, 'the reveal is capped at 25% of the map');
  const pool = s.pool;
  s.requestEncounter(s.wild.find(x => !x.gone), true);
  assert.ok(pool - s.pool >= G.Explore.Config.STAMINA.ambush - 2 - 1e-9, 'an ambush never costs less than the plain damage minus 2');
});

test('hook rare-spawn clues: the rare tier is drawn 15% more often (weight 1.5 -> 1.725), the other tiers keep the table, a plain trip is the table', () => {
  const W = P.Wild,
    WC = P.WildConfig;
  const a = game({ rp: 0 }),
    b = game();
  b.pk.lab = 3;
  own(b.p, 'fld_clues');
  let rareSeen = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const r0 = W.forDeparture(a.p, a.pk, 'sun', seed, snap.FIXED),
      r1 = W.forDeparture(b.p, b.pk, 'sun', seed, snap.FIXED);
    same(r0.pool.map(e => e.slice(0, 2).concat(e[3])), r1.pool.map(e => e.slice(0, 2).concat(e[3])), 'the same species are on the trail');
    r0.pool.forEach((e, i) => {
      assert.equal(e[2], WC.TIER[e[3]].w, 'a plain trip keeps the table');
      const f = r1.pool[i];
      if (e[3] === 'rare') {
        rareSeen++;
        assert.equal(f[2], Math.round(WC.TIER.rare.w * 1.15 * 1000) / 1000);
      } else assert.equal(f[2], e[2], 'the other tiers are unchanged');
    });
  }
  assert.ok(rareSeen > 20, 'rare species were on the trails: ' + rareSeen);
  // the walk's pool really uses the stored weights, and the record survives a save
  const rec = W.forDeparture(b.p, b.pk, 'sun', 5, snap.FIXED);
  const rules = W.rules(rec);
  assert.ok(rules.wildPool.every(e => e.w <= 100));
  same(clone(W.clean(clone(rec))).pool, clone(rec).pool);
});

test('tier shares: the rare tier\'s share of the draw weight on a trail rises by about 15% (documented), the common tiers\' share falls a little', () => {
  const W = P.Wild;
  const a = game({ rp: 0 }),
    b = game();
  b.pk.lab = 3;
  own(b.p, 'fld_clues');
  const share = x => {
    const t = { common: 0, uncommon: 0, rare: 0, vrare: 0 };
    for (let seed = 1; seed <= 300; seed++) for (const e of W.forDeparture(x.p, x.pk, 'sun', seed, snap.FIXED).pool) t[e[3]] += e[2];
    const sum = Object.values(t).reduce((s, v) => s + v, 0);
    return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v / sum]));
  };
  const s0 = share(a),
    s1 = share(b);
  assert.ok(s1.rare > s0.rare * 1.12 && s1.rare < s0.rare * 1.16, `rare share ${s0.rare} -> ${s1.rare}`);
  assert.ok(s1.rare < 0.1, 'the rare tier stays rare: ' + s1.rare);
  assert.ok(s1.common < s0.common && s1.common > s0.common * 0.97, 'the commons lose at most 3% of their share');
  assert.ok(Math.abs(s0.common + s0.uncommon + s0.rare + s0.vrare - 1) < 1e-9);
});

test('hook tracking: each new sighting counts double for the Shiny Sign (the daily cap and the meter maximum still hold); absent = the plain points', () => {
  const SH = P.Shiny;
  const info = { how: 'complete', sightings: 3, rare: true, caught: 2 };
  const plain = SH.pointsFor(info);
  assert.equal(plain, 3 + 1.5 + 1.5 + 0.5);
  assert.equal(SH.pointsFor(Object.assign({ sightMul: 2 }, info)), plain + 1.5, 'the sighting part doubled');
  assert.equal(SH.pointsFor(Object.assign({ sightMul: 99 }, info)), plain + 1.5, 'never more than double');
  assert.equal(SH.pointsFor(Object.assign({ sightMul: 0.3 }, info)), plain, 'never less than the plain points');
  assert.equal(SH.pointsFor(Object.assign({ sightMul: 'x' }, info)), plain);
  // through a real trip's end
  for (const mul of [1, 2]) {
    const { p, pk } = game();
    if (mul > 1) {
      pk.lab = 3;
      own(p, 'fld_tracking');
    }
    const home = p.residents.filter(r => r.park === pk.id).slice(0, 3);
    assert.ok(P.Expedition.start(p, home.map(r => r.id), pk.id, 99).ok);
    const dex = [10, 11, 13];
    const res = fx.result(G, p, { sightings: dex, stats: { dist: 40, gathers: 2, cleared: 1, rests: 0, encounters: 1 } });
    const before = p.shiny.meter;
    P.Expedition.finish(p, res);
    const gain = p.shiny.meter - before;
    assert.ok(gain > 0);
    if (mul === 1) assert.equal(gain, 3 + 3 * 0.5 + 0, 'plain');
    else assert.equal(gain, 3 + 3 * 1);
  }
});

// ============================ the save ============================

test('save: version 16 - a new game has an empty research record and no Lab; an older save loads as it was and its revision goes up once', () => {
  assert.ok(P.VERSION >= 22);
  const p = P.create(7, 'Calm');
  assert.equal(p.v, P.VERSION);
  same(clone(p.research), { bought: {}, spent: 0 });
  assert.equal(p.parks[0].lab, 0);
  const old = clone(p);
  old.v = 15;
  old.rev = 9;
  delete old.research;
  delete old.parks[0].lab;
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 10, 'the migrated copy wins a merge');
  same(clone(q.research), { bought: {}, spent: 0 });
  assert.equal(q.parks[0].lab, 0);
  assert.equal(q.residents.length, p.residents.length);
  assert.equal(P.sanitize(clone(q)).rev, 10, 'a current save keeps its revision');
});

test('sanitize: unknown nodes dropped, junk days cleaned, spent recomputed, the Lab level kept only with the building and clamped to 1..3', () => {
  const { p, pk } = game();
  pk.lab = 2;
  own(p, 'hab_space');
  own(p, 'fld_route');
  const raw = clone(p);
  raw.research.bought.nonsense = 3;
  raw.research.bought.fld_spot = 'abc';
  raw.research.spent = 9999;
  raw.research.bought.hab_space = -5;
  const q = P.sanitize(raw);
  same(Object.keys(q.research.bought).sort(), ['fld_route', 'fld_spot', 'hab_space']);
  assert.equal(q.research.bought.hab_space, 0, 'a negative day is cleaned');
  assert.equal(q.research.bought.fld_spot, 0);
  assert.equal(q.research.spent, cost('hab_space') + cost('fld_route') + cost('fld_spot'), 'spent is what the table says');
  assert.equal(q.rp, p.rp, 'a clean repair gives nothing back');
  for (const bad of [null, 7, 'x', [], { bought: 5 }, { bought: [] }]) {
    const r = clone(p);
    r.research = bad;
    same(clone(P.sanitize(r).research), { bought: {}, spent: 0 }, JSON.stringify(bad));
  }
  const lv = clone(p);
  lv.parks[0].lab = 99;
  assert.equal(P.sanitize(lv).parks[0].lab, 3);
  lv.parks[0].lab = -4;
  assert.equal(P.sanitize(lv).parks[0].lab, 1);
  lv.parks[0].lab = 2;
  lv.parks[0].buildings = lv.parks[0].buildings.filter(b => b !== 'research_lab');
  assert.equal(P.sanitize(lv).parks[0].lab, 0, 'no building, no level');
  const no = clone(p);
  delete no.parks[0].lab;
  assert.equal(P.sanitize(no).parks[0].lab, 1, 'a missing level is level 1');
});

test('sanitize repair: a node whose prerequisites are missing is dropped and its research given back ONCE; the dependants go with it', () => {
  const { p } = game({ rp: 0 });
  const raw = clone(p);
  // hab_climate needs hab_comfort and hab_mixed which need hab_space (all missing); fld_tracking needs fld_clues (missing); care_medic2 needs care_medic (bought)
  raw.research = { bought: { hab_climate: 5, fld_tracking: 6, care_medic: 7, care_medic2: 8, hab_comfort: 9 }, spent: 0 };
  raw.rp = 10;
  const q = P.sanitize(raw);
  same(Object.keys(q.research.bought).sort(), ['care_medic', 'care_medic2'].sort());
  assert.equal(q.rp, 10 + cost('hab_climate') + cost('fld_tracking') + cost('hab_comfort'), 'climate control, tracking and enrichment came back');
  assert.equal(q.research.spent, cost('care_medic') + cost('care_medic2'));
  const again = P.sanitize(clone(q));
  assert.equal(again.rp, q.rp, 'the repair is one time: the next load finds nothing to drop');
  same(clone(again.research), clone(q.research));
  // order of the keys in the save does not matter
  const flipped = clone(raw);
  flipped.research.bought = Object.fromEntries(Object.entries(raw.research.bought).reverse());
  same(clone(P.sanitize(flipped).research), clone(q.research));
  // the research balance stays capped
  const rich = clone(p);
  rich.research = { bought: { hab_climate: 5 }, spent: 0 };
  rich.rp = E.MAX - 1;
  assert.equal(P.sanitize(rich).rp, E.MAX);
});

// ---------------- the merge ----------------

const mkSave = (p) => ({ park: clone(p) });

test('merge: the union of the bought nodes and the highest Lab level of each park; the winner pays the research of what it takes over, so a merge never creates research', () => {
  const a = game(),
    b = game();
  for (const id of ['hab_space', 'care_rest']) own(a.p, id);
  for (const id of ['hab_space', 'fld_route', 'fld_spot']) own(b.p, id);
  a.pk.lab = 3;
  b.pk.lab = 2;
  const take = cost('fld_route') + cost('fld_spot');
  a.p.rp = take + 100;
  b.p.rp = ALL_RP;
  b.p.research.bought.hab_space = 2;
  a.p.research.bought.hab_space = 8;
  // a wins (higher rev); b is the loser
  const win = clone(a.p),
    lose = clone(b.p);
  const out = R.mergeInto(win, lose);
  same(Object.keys(win.research.bought).sort(), ['care_rest', 'fld_route', 'fld_spot', 'hab_space']);
  assert.equal(win.research.bought.hab_space, 2, 'the earlier day of a node both have');
  same([out.nodes, out.levels], [2, 0]);
  assert.equal(out.charged, take, 'fld_route and fld_spot');
  assert.equal(win.rp, 100);
  assert.equal(win.research.spent, cost('hab_space') + cost('care_rest') + take);
  assert.equal(win.parks[0].lab, 3, 'max of 3 and 2');
  // symmetric: the other way round the loser has the higher level
  const win2 = clone(b.p),
    lose2 = clone(a.p);
  const out2 = R.mergeInto(win2, lose2);
  assert.equal(win2.parks[0].lab, 3);
  assert.equal(out2.levels, 1);
  assert.equal(out2.charged, cost('care_rest') + RC.LAB.levels[3].up.rp, 'care_rest and the Lab level 3 upgrade');
  same(Object.keys(win2.research.bought).sort(), Object.keys(win.research.bought).sort(), 'the same union both ways');
  // idempotent: merging again changes nothing and charges nothing
  const rp = win.rp;
  same(R.mergeInto(win, clone(b.p)), { nodes: 0, levels: 0, charged: 0 });
  assert.equal(win.rp, rp);
  // never below 0
  const poor = clone(a.p);
  poor.rp = take - 1;
  R.mergeInto(poor, clone(b.p));
  assert.equal(poor.rp, 0);
  // nothing is lost: no node of either copy is missing from the result
  for (const id of [...Object.keys(a.p.research.bought), ...Object.keys(b.p.research.bought)]) assert.ok(id in win.research.bought, id);
});

test('merge: a Lab level only comes over for a park both copies have with a Lab; unknown nodes and junk are ignored; a copy with no research is a no-op', () => {
  const a = game(),
    b = game({ lab: false });
  b.p.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 4 }));
  b.p.parks[1].buildings.push('research_lab');
  b.p.parks[1].lab = 3;
  const win = clone(a.p);
  const out = R.mergeInto(win, clone(b.p));
  assert.equal(out.levels, 0);
  assert.equal(win.parks[0].lab, 1, 'the other copy has no Lab in this park');
  assert.equal(win.parks.length, 1);
  const junk = clone(b.p);
  junk.research = { bought: { nonsense: 1, hab_space: 'x' } };
  const w2 = clone(a.p);
  R.mergeInto(w2, junk);
  same(Object.keys(w2.research.bought), ['hab_space']);
  const none = clone(a.p);
  delete none.research;
  same(R.mergeInto(none, clone(a.p)), { nodes: 0, levels: 0, charged: 0 });
  same(clone(none.research), { bought: {}, spent: 0 });
  same(R.mergeInto(null, {}), { nodes: 0, levels: 0, charged: 0 });
  same(R.mergeInto({}, null), { nodes: 0, levels: 0, charged: 0 });
});

test('merge through the save layer: G.DB.merge keeps the winner by revision and no device can undo a purchase', () => {
  const a = game(),
    b = game();
  own(a.p, 'hab_space');
  own(b.p, 'fld_route');
  a.p.rev = 10;
  b.p.rev = 5;
  a.p.rp = cost('fld_route') + 100;
  b.p.rp = cost('fld_route') + 100;
  const mk = (p, t) => ({ v: 3, name: 't', coins: 0, owned: {}, shiny: {}, partner: 7, tickets: { t1: 0, t10: 0 }, stats: { runs: 0, riftWins: 0 }, upgrades: {}, updated: t, park: clone(p), link: null });
  const m1 = G.DB.merge(mk(a.p, 2), mk(b.p, 1));
  same(Object.keys(m1.park.research.bought).sort(), ['fld_route', 'hab_space']);
  assert.equal(m1.park.rp, 100, 'the winner paid for the node it took over');
  const m2 = G.DB.merge(mk(b.p, 2), mk(a.p, 1));
  same(Object.keys(m2.park.research.bought).sort(), ['fld_route', 'hab_space'], 'whichever copy is newer');
  assert.equal(m2.park.rev, 10, 'the copy with the higher revision wins');
  assert.equal(m2.park.rp, 100);
  // merging the merged copy again changes nothing
  const m3 = G.DB.merge(mk(m1.park, 3), mk(b.p, 1));
  assert.equal(m3.park.rp, 100);
});

test('art: the Lab uses its delivered building art, and the coverage tool lists the four optional icon ids without adding them to the pack', () => {
  assert.equal(H.BUILDINGS.research_lab.art, 'research-lab');
  assert.ok(fs.existsSync(path.join(root, 'assets/park/buildings/research-lab.png')) && fs.existsSync(path.join(root, 'assets/park/buildings/research-lab-construction.png')));
  const cov = require('../tools/park_art_coverage.js');
  const r = cov.research();
  assert.equal(r.total, 4);
  same(r.icons.map(e => e.id), RC.BRANCHES.map(b => b.icon));
  assert.equal(cov.report().missing.filter(m => /research/.test(m)).length, 0, 'the pack itself gained no id: the four icons are an optional step');
});

// ============================ interplay ============================

test('interplay: buying research does not touch requests, the Pokédex or the other research sinks, and a "build" request can ask for the Lab from rank 3', () => {
  const { p, pk } = game({ lab: false });
  p.rep = 25;
  const before = clone({ dex: p.dex, stats: p.stats, reqs: p.reqs, evos: p.evos, conserve: p.conserve });
  assert.equal(H.build(p, pk, 'research_lab').ok, true);
  own(p, 'hab_space');
  const after = clone({ dex: p.dex, stats: p.stats, reqs: p.reqs, evos: p.evos, conserve: p.conserve });
  same(after, before);
  // the build request lists the Lab only when the rank allows it
  const kinds = P.Requests.LOGIC.build;
  assert.ok(kinds);
  const low = P.create(7, 'Calm');
  low.rep = 10;
  assert.ok(!Object.keys(H.BUILDINGS).filter(id => id !== 'welcome' && (H.BUILDINGS[id].rank || 1) <= 2).includes('research_lab'));
  // the Nursery's upgrade still spends research the same way
  p.rp = 40;
  p.coins = 9999;
  const q = game();
  q.pk.size = 6;
  H.build(q.p, q.pk, 'nursery');
  q.p.rp = 40;
  assert.equal(P.Nursery.upgrade(q.p, q.pk).ok, true);
  assert.equal(q.p.rp, 28);
});

test('interplay: a save with every node and a level 3 Lab round-trips through sanitize unchanged, in every biome', () => {
  for (const b of B.open().map(x => x.id)) {
    const p = P.create(7, 'Calm');
    Object.assign(p, { rep: 100, coins: 90000, rp: ALL_RP });
    const rec = P.makeParkRecord(b, { id: 'p1', seed: 6 });
    rec.size = 7;
    p.parks = [rec];
    p.residents.forEach(r => (r.park = 'p1'));
    assert.equal(H.build(p, rec, 'research_lab').ok, true, b);
    withAll(p, rec);
    const raw = clone(p);
    const q = P.sanitize(clone(raw));
    same(q.research, raw.research, b);
    assert.equal(q.parks[0].lab, 3, b + ' keeps its Lab');
    assert.equal(q.rp, raw.rp, b + ': nothing came back');
  }
});
