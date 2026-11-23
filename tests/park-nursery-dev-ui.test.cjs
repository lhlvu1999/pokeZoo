// jsdom test of the DEV mode's Nursery section (js/ui/park-dev-ui.js "Nursery and eggs" in the Pokémon tab, js/park/dev-nursery.js) and the
// "Nursery lab" scenario: give an egg, set its progress, hatch now, fast-forward, pair ignoring cooldowns, the game's reasons, and the breeding
// self-check button. Skipped when jsdom is not installed.
//   node --test tests/park-nursery-dev-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, wait, bootDev } = require('./park-dev-dom.cjs');

const open = async t => {
  t.click('#dv-launch');
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await wait(10);
  t.tab('mons');
};

test('the Pokémon tab has a Nursery section: give an egg of any species with a trait, set its progress, hatch it, all through the game\'s rules', opts, async () => {
  const t = await bootDev();
  t.G.ParkDev.scenarios.apply('nursery-lab');
  await open(t);
  assert.ok(t.q('[data-dv="egGive"]'), 'the Nursery section');
  assert.equal(t.qa('[data-egg-row]').length, 2, 'the two eggs of the lab');
  assert.equal(t.qa('[role=tab]').length, 10, 'no new tab: it is a section of the Pokémon tab');
  t.type('egSp', 'Eevee');
  t.type('egTrait', 'green_thumb');
  t.type('egPers', 'Shy');
  t.act('egGive');
  const p = t.park();
  const e = p.eggs.find(x => x.dex === 133);
  assert.ok(e, 'an Eevee egg');
  assert.deepEqual([e.trait, e.pers], ['green_thumb', 'Shy']);
  assert.equal(t.qa('[data-egg-row]').length, 3);
  // progress and the hatch
  t.act('egProg', e.id + '|half');
  assert.equal(e.prog, e.need / 2);
  t.act('egProg', e.id + '|ready');
  assert.equal(t.G.Park.Nursery.isReady(e), true);
  const n = p.residents.length;
  t.act('egHatch', e.id);
  assert.equal(p.residents.length, n + 1);
  assert.equal(p.residents.at(-1).trait, 'green_thumb');
  assert.equal(p.eggs.some(x => x.id === e.id), false);
  // time: eggs develop without a tick, then a real fast-forward
  const g = p.eggs.find(x => !t.G.Park.Nursery.isReady(x));
  const before = g.prog;
  t.type('egDays', 3);
  t.act('egSkip');
  assert.ok(g.prog > before);
  const day = p.day;
  t.act('egFF');
  assert.equal(p.day, day + 3);
  assert.deepEqual(t.errors, []);
});

test('pair ignoring cooldowns, show the game\'s reasons, reset cooldowns; the dev tools never write the real save', opts, async () => {
  const t = await bootDev();
  t.G.ParkDev.scenarios.apply('nursery-lab');
  await open(t);
  const p = t.park();
  const by = dex => p.residents.find(r => r.dex === dex);
  t.type('egA', by(19).id);
  t.type('egB', by(52).id);
  t.act('egPair');
  assert.equal(p.eggs.length, 3);
  // the same pair again: the game would refuse (they rest), the dev button does not
  t.act('egExplain');
  assert.match(t.q('[data-eg-why]').textContent, /resting from its last egg/);
  t.act('egPair');
  assert.equal(p.eggs.length, 4, 'a dev pair ignores the cooldown (the lab Nursery has 4 slots)');
  t.act('egCool');
  assert.equal(by(19).parent, undefined);
  // two males: the compatibility is still the rule
  t.type('egA', by(19).id);
  t.type('egB', by(50).id);
  t.act('egExplain');
  assert.match(t.q('[data-eg-why]').textContent, /one male and one female/);
  assert.deepEqual(t.errors, []);
});

test('the breeding self-check button runs over every breedable species and reports OK', opts, async () => {
  const t = await bootDev();
  await open(t);
  t.act('egCheck');
  await wait(20);
  assert.match(t.q('#dv-msg').textContent, /Self-check passed for 829 species/);
  assert.deepEqual(t.errors, []);
});
