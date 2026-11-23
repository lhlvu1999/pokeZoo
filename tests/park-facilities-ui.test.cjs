// The Training Yard, Workshop, Conservation Office and Trade Station in the park page (js/ui/park-facilities-ui.js): the Land card (the four are
// built from it like the others, with their notes), the Yard's practice block in a profile, the Workshop popup's card, the release note of the Office.
// jsdom through tests/park-dom.cjs (skipped when absent):  node --test tests/park-facilities-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, bootClean, ids, live } = require('./park-dom.cjs');

const NEW = ['training_yard', 'workshop', 'conservation_office', 'trade_station'];

async function game() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  t.P = t.G.Park;
  t.p = t.park();
  t.pk = t.p.parks[0];
  t.p.rep = 999;
  t.p.coins = 99999;
  t.p.rp = 9999;
  t.p.berries = 500;
  t.pk.size = 7; // a Meadow of size 7 has 6 slots: the habitat and five buildings
  t.ui.rescene();
  return t;
}
const openLand = t => (t.ui.closeAll(), t.ui.open('land'), live(t));
const openProfile = (t, id) => (t.ui.closeAll(), t.ui.open('profile', id), live(t));
const starter = t => t.p.residents.find(r => r.from === 'starter');

test('the Land card offers the eight buildings that are not built yet (the Welcome Center is inherited; the four last with their prices) and the bar keeps seven launchers', opts, async () => {
  const t = await game();
  const d = openLand(t);
  const btns = [...d.querySelectorAll('[data-act="build"]')].map(b => b.dataset.arg);
  assert.deepEqual(btns, Object.keys(t.P.Habitats.BUILDINGS).filter(id => id !== 'welcome'), 'every unbuilt building has its button, in order: the Welcome Center is already there (design 10.2)');
  for (const [id, price] of [['training_yard', 130], ['workshop', 140], ['conservation_office', 200], ['trade_station', 180]]) {
    const b = d.querySelector(`[data-act="build"][data-arg="${id}"]`);
    assert.ok(b, id);
    assert.match(b.textContent, new RegExp(`${price} coins`));
    assert.equal(b.disabled, false, id);
  }
  assert.equal(t.qa('#park-bar #park-bar-tabs .pk-btab').length, 7);
  assert.match(d.textContent, /The main habitat takes one slot/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('building the Training Yard by its button: the Land card lists it with its numbers and its sessions today; a sixth building is refused for lack of land', opts, async () => {
  const t = await game();
  let d = openLand(t);
  t.click(d.querySelector('[data-act="build"][data-arg="training_yard"]'));
  assert.ok(t.pk.buildings.includes('training_yard'));
  d = live(t);
  const row = [...d.querySelectorAll('.pk-bld')].find(li => /Training Yard/.test(li.textContent));
  assert.ok(row, 'listed as built');
  assert.match(row.textContent, /3 stamina for 14 experience and 2 friendship/);
  assert.match(row.textContent, /Sessions today: 0 of 3/);
  // fill the five slots, the next ones say why they cannot be built
  for (const id of ['welcome', 'berry_garden', 'care_center', 'nursery']) t.P.Habitats.build(t.p, t.pk, id);
  t.ui.render();
  d = live(t);
  const b = d.querySelector('[data-act="build"][data-arg="workshop"]');
  assert.equal(b.disabled, true);
  assert.match(b.textContent, /no free land/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('a profile in a park with a Training Yard shows the practice block; Practise holds a session; the same Pokémon cannot practise twice a day and the button says why', opts, async () => {
  const t = await game();
  const r = starter(t);
  assert.equal(openProfile(t, r.id).querySelector('[data-yard-card]'), null, 'no Yard, no block');
  t.P.Habitats.build(t.p, t.pk, 'training_yard');
  r.stamina = 10;
  r.lvl = 10;
  r.xp = 0;
  const f0 = r.friend;
  let d = openProfile(t, r.id);
  const card = d.querySelector('[data-yard-card]');
  assert.ok(card);
  assert.match(card.textContent, /0 of 3 sessions today/);
  assert.match(card.querySelector('[data-yard-record]').textContent, /Has not practised yet/);
  assert.match(card.textContent, /3 stamina for 14 experience and 2 friendship/);
  const btn = card.querySelector('[data-act="yard-practice"]');
  assert.equal(btn.disabled, false);
  t.click(btn);
  assert.equal(r.xp, 14);
  assert.equal(r.stamina, 7);
  assert.ok(r.friend > f0);
  assert.ok(t.toasts.some(m => /practised: \+14 experience/.test(m)), t.toasts.join(' | '));
  d = live(t);
  assert.match(d.querySelector('[data-yard-card]').textContent, /1 of 3 sessions today/);
  assert.match(d.querySelector('[data-yard-record]').textContent, new RegExp(`Practised 1 time, 1 as a ${r.role}`), 'the role practice counters are shown');
  assert.equal(d.querySelector('[data-yard-card] [data-act="yard-practice"]').disabled, true);
  assert.match(d.querySelector('[data-yard-why]').textContent, /has practised today/);
  // a tired Pokémon is told so
  const other = t.P.addResident(t.p, 133, { park: t.pk.id, seed: 5, noRep: true });
  other.stamina = 1;
  d = openProfile(t, other.id);
  assert.match(d.querySelector('[data-yard-why]').textContent, /too tired to practise/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('the Workshop popup has a card about the building: how to get it, then what it saves; the prices on screen follow', opts, async () => {
  const t = await game();
  t.ui.closeAll();
  t.ui.open('workshop');
  let d = live(t);
  const card = d.querySelector('[data-workshop-building]');
  assert.ok(card);
  assert.match(card.textContent, /Build a Workshop in any park \(rank 2, 140 coins, one land slot\) and every craft here costs 20% less/);
  const text0 = d.textContent;
  t.P.Habitats.build(t.p, t.pk, 'workshop');
  t.ui.render();
  d = live(t);
  assert.match(d.querySelector('[data-workshop-building]').textContent, /You have one: every craft here costs 20% less/);
  assert.notEqual(d.textContent, text0, 'the recipe prices changed on the screen');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('the Trade Station says it has nothing to help without a Welcome Center', opts, async () => {
  const t = await game();
  t.pk.buildings = t.pk.buildings.filter(b => b !== 'welcome'); // the Welcome Center a new game inherits (design 10.2) would give the Station its board
  t.P.Habitats.build(t.p, t.pk, 'trade_station');
  let d = openLand(t);
  const row = [...d.querySelectorAll('.pk-bld')].find(li => /Trade Station/.test(li.textContent));
  assert.match(row.textContent, /no board to help until this park has a Welcome Center/);
  t.P.Habitats.build(t.p, t.pk, 'welcome');
  t.ui.render();
  d = live(t);
  const row2 = [...d.querySelectorAll('.pk-bld')].find(li => /Trade Station/.test(li.textContent));
  assert.doesNotMatch(row2.textContent, /no board to help/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('the release dialog: with a Conservation Office it names the help and shows the higher daily limit; without one it says nothing of it', opts, async () => {
  const t = await game();
  const r = t.P.addResident(t.p, 133, { park: t.pk.id, seed: 5, noRep: true });
  assert.ok(t.P.Storage.store(t.p, r.id).ok);
  t.ui.closeAll();
  t.ui.open('release', r.id);
  let d = live(t);
  assert.ok(d.querySelector('button'), 'the dialog is there');
  assert.doesNotMatch(d.textContent, /Conservation Office/);
  assert.match(d.textContent, /Research/);
  t.P.Habitats.build(t.p, t.pk, 'conservation_office');
  t.ui.closeAll();
  t.ui.open('release', r.id);
  d = live(t);
  assert.match(d.textContent, /Conservation Office: \+25% research a release, daily limit \+50%/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('under land policy C the Land card says the habitat takes no slot and the used count is the buildings', opts, async () => {
  const t = await game();
  t.P.LandPolicy.use('C');
  try {
    t.ui.render();
    let d = openLand(t);
    assert.match(d.textContent, /The main habitat takes no slot/);
    const landH3 = () => [...live(t).querySelectorAll('.pk-card h3')].find(h => /^Land/.test(h.textContent.trim())).textContent;
    assert.match(landH3(), /1\/6 slots/, 'only the inherited Welcome Center: 1 used, the habitat is free');
    t.P.Habitats.build(t.p, t.pk, 'berry_garden');
    t.ui.render();
    assert.match(landH3(), /2\/6 slots/);
  } finally {
    t.P.LandPolicy.use('B');
  }
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});
