// DEV MODE's Legends lab (js/park/dev-legends.js, the "Legends lab" sections of the Tools tab, the "Legend lab" scenario): the self-check (the tables
// are sound and every trail can be COMPLETED from a fresh sandbox through the real rules, and it notices a table that is broken), each step done
// through the rules, the actions of the lab, and that nothing of it reaches a release. Only pk.dev.* keys are ever written.
//   node --test tests/park-legends-dev.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');
const { opts, wait, bootDev } = require('./park-dev-dom.cjs');

const clone = o => JSON.parse(JSON.stringify(o));
const open = async t => {
  t.click('#dv-launch');
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await wait(10);
  t.tab('tools');
};

test('self-check: the tables are sound and all fifteen trails are completed from a fresh scratch park through the real rules', () => {
  const G = fx.boot({ dev: true });
  const r = G.ParkDev.legends.selfCheck();
  assert.deepEqual(clone(r.problems), []);
  assert.equal(r.ok, true);
  assert.equal(r.trails.length, 15);
  assert.ok(r.trails.every(t => t.ok && t.problems.length === 0));
  assert.deepEqual(clone(G.ParkDev.legends.selfCheck({ only: 'cave-regirock' }).trails.map(t => t.id)), ['cave-regirock']);
  // seeded: the same report twice
  assert.deepEqual(clone(G.ParkDev.legends.selfCheck({ only: 'forest-celebi' })), clone(G.ParkDev.legends.selfCheck({ only: 'forest-celebi' })));
});

test('the self-check notices a broken table: a species that is not legendary, an infeasible objective, a trail with too few paragraphs, a guardian in a wild pool, a rank out of the design', () => {
  const cases = [
    ['a species that is not legendary', t => (t.dex = 25), /not legendary or mythical/],
    ['a species that does not exist', t => (t.dex = 99999), /does not exist/],
    ['a weather its park never has', t => (t.objectives.find(o => o.kind === 'plant') ? (t.objectives.find(o => o.kind === 'weather') || (t.objectives[2] = { kind: 'weather', n: 2, w: 'heat' })).w = 'heat' : 0), /never has heat weather/],
    ['two paragraphs', t => t.story.pop(), /three paragraphs/],
    ['a text that is too long', t => (t.beats[0] = 'x'.repeat(400)), /one beat per round within the limit/],
    ['a rank out of the design', t => (t.rank = 3), /rank out of the design/],
    ['a plant kind the biome does not sell', t => (t.objectives.find(o => o.kind === 'plant').kinds = ['tree-cactus']), /biome does not sell/],
    ['four objectives', t => t.objectives.push({ kind: 'camps', n: 1 }), /three objectives/],
    ['a repeated objective kind', t => (t.objectives[1] = Object.assign({}, t.objectives[0])), /repeated/]
  ];
  for (const [name, mutate, re] of cases) {
    const G = fx.boot({ dev: true });
    const t = G.Park.LegendsConfig.TRAILS.find(x => x.id === 'meadow-shaymin');
    mutate(t);
    const bad = G.Park.Legends.checkTable().join('\n');
    assert.match(bad, re, name);
    assert.equal(G.ParkDev.legends.selfCheck({ only: 'meadow-shaymin' }).ok, false, name + ': the self-check fails');
  }
  // a guardian that is in a wild pool
  const G = fx.boot({ dev: true });
  const pool = G.Park.WildConfig.poolOf('meadow');
  pool.entries.push({ dex: 492, tier: 'common', rank: 1, temper: 'calm', when: null, edge: false, score: 2 });
  assert.match(G.Park.Legends.checkTable().join('\n'), /in a wild pool/);
});

test('each step is fulfilled by doing it: gate (rank, park, region studied), start, restore, clues, answer, habitat; a step before its turn says why', () => {
  const G = fx.boot({ dev: true });
  const K = G.ParkDev.legends,
    L = G.Park.Legends;
  const { p } = K.scratch('forest', 3);
  assert.equal(K.doStep(p, 'forest-virizion', 'restore').ok, false, 'not started');
  assert.match(K.doStep(p, 'forest-virizion', 'restore').why, /Start the trail first/);
  assert.equal(L.gate(p, L.trailOf('forest-virizion')).ok, false);
  assert.ok(K.doStep(p, 'forest-virizion', 'gate').ok);
  assert.equal(p.rep >= G.Park.Economy.RANKS[3][0], true, 'the rank');
  assert.ok(L.gate(p, L.trailOf('forest-virizion')).research.pct >= 40, 'the region');
  assert.ok(K.doStep(p, 'forest-virizion', 'start').ok);
  assert.equal(L.stageOf(p, 'forest-virizion'), 1);
  assert.ok(K.doStep(p, 'forest-virizion', 'restore').ok);
  assert.ok(L.objectives(p, L.trailOf('forest-virizion')).every(o => o.done));
  assert.equal(L.stageOf(p, 'forest-virizion'), 1, 'the clues are still missing');
  assert.ok(K.doStep(p, 'forest-virizion', 'clues').ok);
  assert.equal(L.stageOf(p, 'forest-virizion'), 2);
  assert.ok(K.doStep(p, 'forest-virizion', 'answer').ok);
  assert.equal(L.stageOf(p, 'forest-virizion'), 3);
  assert.ok(K.doStep(p, 'forest-virizion', 'habitat').ok);
  assert.equal(L.stageOf(p, 'forest-virizion'), 4);
  assert.equal(K.doStep(p, 'forest-virizion', 'bogus').ok, false);
  assert.equal(K.doStep(p, 'nope', 'gate').ok, false);
  assert.equal(K.runAll(p, 'forest-virizion').ok, true, 'running it again changes nothing and fails nothing');
  assert.equal([...p.residents, ...p.box, ...p.pending].filter(r => r.dex === 640).length, 1);
});

test('a failed trust scene is tried again the next day by the script (the gentle failure is real), and a forced low trust still ends well', () => {
  const G = fx.boot({ dev: true });
  const K = G.ParkDev.legends,
    L = G.Park.Legends;
  const { p } = K.scratch('lake', 4);
  for (const s of ['gate', 'start', 'restore', 'clues']) assert.ok(K.doStep(p, 'lake-suicune', s).ok);
  const r = K.doStep(p, 'lake-suicune', 'answer', { trust: 0 });
  assert.ok(r.ok, r.why);
  assert.equal(L.stageOf(p, 'lake-suicune'), 3);
  G.Park.Requests.clock.offsetDays = 0;
});

test('the Tools tab has the Legends lab (a section, no new tab); its buttons act through the rules on the sandbox and the scenario sets the park up', opts, async () => {
  const t = await bootDev();
  const K = t.G.ParkDev.legends;
  assert.ok(K, 'the dev API');
  assert.ok(t.G.ParkDev.scenarios.list().some(s => s.id === 'legend-lab'));
  assert.ok(t.G.ParkDev.scenarios.apply('legend-lab').ok);
  await open(t);
  assert.equal(t.qa('[role=tab]').length, 10, 'a section of Tools, not a tab');
  for (const a of ['lgStep', 'lgAll', 'lgReset', 'lgSpawn', 'lgShrine', 'lgForce', 'lgSetTrust', 'lgDay', 'lgCheck']) assert.ok(t.q(`[data-dv="${a}"]`), a);
  assert.equal(t.qa('[data-lg-table] tr[data-lg]').length, 15);
  const p = t.park();
  assert.equal(p.parks.length, 2);
  assert.equal(p.rep, t.G.Park.Economy.RANKS[3][0]);
  const L = t.G.Park.Legends;
  assert.equal(L.gate(p, L.trailOf('meadow-shaymin')).ok, true, 'the scenario opens the gate of Shaymin');
  assert.equal(L.gate(p, L.trailOf('forest-virizion')).ok, true, 'and of Virizion');
  assert.match(t.q('[data-lg-state]').textContent, /0\/15 guardians/);
  // a step
  t.act('lgStep', 'meadow-shaymin:start');
  assert.equal(L.stageOf(p, 'meadow-shaymin'), 1);
  assert.match(t.q('tr[data-lg="meadow-shaymin"]').textContent, /stage 1/);
  t.act('lgStep', 'meadow-shaymin:restore');
  assert.ok(L.objectives(p, L.trailOf('meadow-shaymin')).every(o => o.done));
  t.act('lgStep', 'meadow-shaymin:clues');
  assert.equal(L.stageOf(p, 'meadow-shaymin'), 2);
  // all steps
  t.act('lgAll', 'forest-virizion');
  assert.equal(L.stageOf(p, 'forest-virizion'), 4);
  assert.ok(p.residents.some(r => r.dex === 640 && r.legend));
  assert.match(t.q('[data-lg-state]').textContent, /1\/15 guardians/);
  // reset: the guardian rests in Storage, nobody is deleted
  t.act('lgReset', 'forest-virizion');
  assert.equal(L.stageOf(p, 'forest-virizion'), 0);
  assert.ok(p.box.some(r => r.dex === 640 && r.legend), 'it rests in Storage');
  // the shrine and the guardian by hand
  t.act('lgShrine', 'meadow-shaymin');
  assert.ok(p.parks[0].decor.some(d => d.kind === 'guardian-shrine-meadow'));
  t.act('lgSpawn', 'forest-celebi');
  assert.ok([...p.residents, ...p.box].some(r => r.dex === 251 && r.legend));
  assert.equal(L.stageOf(p, 'forest-celebi'), 4);
  // the clock
  const off = t.G.Park.Requests.clock.offsetDays;
  t.act('lgDay');
  assert.equal(t.G.Park.Requests.clock.offsetDays, off + 1);
  t.G.Park.Requests.clock.offsetDays = 0;
  // force the encounter: steps 1 to 3 and a guardian trip from the park of its biome
  t.act('lgForce', 'cave-regirock');
  assert.ok(p.expedition && p.expedition.legend && p.expedition.legend.trail === 'cave-regirock');
  assert.equal(L.stageOf(p, 'cave-regirock'), 2);
  assert.equal(p.expedition.park, p.parks.find(x => x.biome === 'cave').id);
  // the self-check button
  t.act('lgCheck');
  assert.match(t.q('[data-lg-check]').textContent, /15 trails checked/);
  assert.ok(t.q('[data-lg-check]').classList.contains('ok'));
  assert.deepEqual(t.errors, []);
});

test('the trust of the scene on screen can be set from the lab, and it refuses when there is no scene', opts, async () => {
  const t = await bootDev();
  const K = t.G.ParkDev.legends;
  assert.equal(K.setTrust(50).ok, false);
  assert.match(K.setTrust(50).why, /no trust scene/);
  t.G.ParkDev.scenarios.apply('legend-lab');
  const p = t.park();
  K.step('meadow-shaymin', 'gate');
  K.step('meadow-shaymin', 'start');
  K.step('meadow-shaymin', 'restore');
  K.step('meadow-shaymin', 'clues');
  assert.ok(K.forceEncounter('meadow-shaymin').ok);
  const L = t.G.Park.Legends,
    exp = p.expedition;
  L.createScene(p, exp, { wildId: 990 }, { berries: 12 }, exp.team.map(id => ({ id, stamina: 10 })));
  assert.equal(K.setTrust(77).trust, 77);
  assert.equal(exp.enc.trust, 77);
  assert.equal(K.setTrust(999).trust, 100);
  assert.equal(K.setTrust(-4).trust, 0);
  assert.equal(K.reset('nope').ok, false);
  assert.equal(K.placeShrine('nope').ok, false);
  assert.equal(K.spawnGuardian('nope').ok, false);
  assert.equal(K.forceEncounter('nope').ok, false);
  assert.equal(K.forceEncounter('meadow-shaymin').ok, false, 'an expedition is already underway');
});

test('nothing of the lab is in a release: the dev file sits inside the dev block and no other script mentions it', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'dev-park.html'), 'utf8');
  const dev = html.match(/<!-- dev:begin -->[\s\S]*?<!-- dev:end -->/)[0];
  assert.ok(dev.includes('js/park/dev-legends.js'));
  const outside = html.replace(dev, '');
  assert.ok(!outside.includes('dev-legends'));
  for (const f of fs.readdirSync(path.join(root, 'js/park')).filter(f => !/^dev/.test(f)).map(f => 'js/park/' + f).concat(fs.readdirSync(path.join(root, 'js/ui')).filter(f => !/dev/.test(f)).map(f => 'js/ui/' + f)))
    assert.ok(!/ParkDev|dev-legends/.test(fs.readFileSync(path.join(root, f), 'utf8')), f + ' does not mention dev mode');
});
