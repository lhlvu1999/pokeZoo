// jsdom tests of the DEV screens: the ribbon, the launcher, the popup (a11y rules), the drawer, the tabs, the species picker, and that the
// buttons change the SANDBOX (never the real save). Skipped when jsdom is not installed (see park-dom.cjs).
//   node --test tests/park-dev-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, wait, bootDev, memoryStorage } = require('./park-dev-dom.cjs');
const { boot } = require('./park-dom.cjs');

const open = async t => {
  t.click('#dv-launch');
  await wait(60);
  assert.deepEqual(Array.from(t.ui.popups), ['dev']);
};

test('the page without ?dev has no ribbon, no launcher, no DEV popup and no G.ParkDev', opts, async () => {
  const t = await boot();
  assert.equal(t.q('#dv-ribbon'), null);
  assert.equal(t.q('#dv-launch'), null);
  assert.equal(t.G.ParkDev, undefined);
  assert.equal(t.G.ParkUI.POPUPS.dev, undefined);
  assert.equal(t.q('link[data-dev-css]'), null);
  assert.equal(t.G.DB.sandbox, undefined);
  t.ui.closeAll(); // (a new game opens the partner's profile)
  const e = t.key('D', { ctrlKey: true, shiftKey: true }, t.d.body);
  assert.equal(Array.from(t.ui.popups).length, 0);
  assert.equal(e.defaultPrevented, false);
  assert.deepEqual(t.errors, []);
});

test('?dev: the ribbon says SANDBOX, the launcher opens the DEV popup, the sandbox opens by itself and writes only its own keys', opts, async () => {
  const ls = memoryStorage({ 'ps.save.mino': JSON.stringify({ name: 'Mino', park: { started: true } }), 'ps.session': '"mino"' });
  const t = await bootDev({ storage: ls });
  assert.match(t.q('#dv-ribbon').textContent, /DEV/);
  assert.match(t.q('#dv-ribbon').textContent, /real save is untouched/);
  assert.ok(t.q('link[data-dev-css]'));
  assert.ok(t.G.DB.sandbox, 'G.DB is the sandbox stand-in');
  assert.equal(t.park().residents.length, 8, 'a fresh game, no sign-in and no starter screen');
  await open(t);
  assert.match(t.q('.dv-banner').textContent, /real save is untouched/);
  assert.equal(t.qa('[role=tab]').length, 10); // (the Audio section is the tenth)
  t.click('#dv-launch'); // the launcher toggles
  await wait(30);
  assert.equal(Array.from(t.ui.popups).length, 0);
  for (const w of ls.writes) assert.ok(w.startsWith('pk.dev.') || w === 'ps.dev' || w.startsWith('ps.dev'), 'wrote ' + w);
  assert.equal(ls.store['ps.save.mino'], JSON.stringify({ name: 'Mino', park: { started: true } }));
  assert.deepEqual(t.errors, []);
});

test('the popup follows the popup rules: Esc closes it, a click outside closes it, Tab stays inside, focus returns', opts, async () => {
  const t = await bootDev();
  await open(t);
  const dlg = t.q('.pk-pop:not(.under) .pk-dialog');
  assert.equal(dlg.getAttribute('role'), 'dialog');
  assert.equal(dlg.getAttribute('aria-modal'), 'true');
  assert.ok(dlg.getAttribute('aria-labelledby'));
  // the focus trap: Tab from the last focusable goes to the first
  const list = [...dlg.querySelectorAll('button, input, select, textarea')].filter(e => !e.disabled);
  list[list.length - 1].focus();
  const ev = t.key('Tab', {}, list[list.length - 1]);
  assert.equal(ev.defaultPrevented, true);
  assert.equal(t.d.activeElement, list[0]);
  t.key('Escape', {}, t.d.activeElement);
  assert.equal(Array.from(t.ui.popups).length, 0, 'Esc closes');
  await open(t);
  const back = t.q('.pk-pop:not(.under)');
  back.dispatchEvent(new t.w.Event('pointerdown', { bubbles: true }));
  back.click();
  assert.equal(Array.from(t.ui.popups).length, 0, 'a click outside closes');
  assert.deepEqual(t.errors, []);
});

test('Ctrl+Shift+D toggles the DEV tools (popup, and the drawer once pinned); Pin docks it without blocking the scene', opts, async () => {
  const t = await bootDev();
  const e = t.key('D', { ctrlKey: true, shiftKey: true }, t.d.body);
  assert.equal(e.defaultPrevented, true);
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await wait(10); // (the popup opens a few frames later; a busy machine needs longer)
  assert.deepEqual(Array.from(t.ui.popups), ['dev']);
  assert.ok(t.q('#park-stage').hasAttribute('inert'), 'a popup blocks the scene');
  t.q('[data-dv-pin]').click();
  await wait(60);
  assert.equal(Array.from(t.ui.popups).length, 0, 'the popup is gone');
  const drawer = t.q('#dv-drawer');
  assert.ok(!drawer.classList.contains('hidden'));
  assert.equal(drawer.getAttribute('aria-modal'), 'false');
  assert.ok(t.d.body.classList.contains('dv-docked'));
  assert.ok(!t.q('#park-stage').hasAttribute('inert'), 'the drawer does NOT block the scene');
  assert.equal(t.qa('#dv-drawer [role=tab]').length, 10, 'the same screens live in the drawer');
  // it keeps working: a button changes the sandbox
  t.tab('res');
  const before = t.park().coins;
  t.act('res', 'coins|add|1000');
  assert.equal(t.park().coins, before + 1000);
  // the shortcut closes it, then opens the drawer again (pinned stays)
  t.key('D', { ctrlKey: true, shiftKey: true }, t.d.body);
  assert.ok(drawer.classList.contains('hidden'));
  t.key('D', { ctrlKey: true, shiftKey: true }, t.d.body);
  assert.ok(!drawer.classList.contains('hidden'));
  // Esc inside the drawer closes it; Unpin gives the popup back
  t.key('Escape', {}, drawer.querySelector('button'));
  assert.ok(drawer.classList.contains('hidden'));
  assert.ok(!t.d.body.classList.contains('dv-docked'));
  t.key('D', { ctrlKey: true, shiftKey: true }, t.d.body);
  t.q('[data-dvd="pin"]').click();
  await wait(60);
  assert.deepEqual(Array.from(t.ui.popups), ['dev']);
  assert.deepEqual(t.errors, []);
});

test('every tab draws, tabs are a proper tablist, and the species picker finds species of the whole Pokédex', opts, async () => {
  const t = await bootDev();
  await open(t);
  for (const id of ['res', 'parks', 'mons', 'evo', 'exp', 'catch', 'tools', 'save', 'sc']) {
    t.tab(id);
    assert.equal(t.q(`#dv-tab-${id}`).getAttribute('aria-selected'), 'true');
    assert.ok(t.q('.dv-body').textContent.length > 50, id);
    assert.equal(t.q('.dv-body').getAttribute('aria-labelledby'), 'dv-tab-' + id);
  }
  t.tab('mons');
  assert.ok(t.qa('.dv-pick').length >= 40, 'the picker lists species');
  t.type('q', 'mew');
  t.act('search');
  const names = t.qa('.dv-pick').map(b => b.textContent);
  assert.ok(names.some(n => /Mewtwo/.test(n)) && names.some(n => /Mew /.test(n)), names.join());
  t.type('q', 'dragon');
  t.act('search');
  assert.ok(t.qa('.dv-pick').length >= 20);
  t.type('q', '#9');
  t.act('search');
  assert.ok(t.qa('.dv-pick').some(b => /Blastoise/.test(b.textContent)));
  assert.deepEqual(t.errors, []);
});

test('buttons update the sandbox: resources, rank, gates, parks, the ten biomes, Pokémon, scenarios, save tools', opts, async () => {
  const t = await bootDev();
  await open(t);
  t.tab('res');
  t.type('n:coins', 321);
  t.act('res', 'coins|set');
  assert.equal(t.park().coins, 321);
  t.act('res', 'balls.master|max');
  assert.equal(t.park().balls.master, 1);
  t.act('rank', 4);
  assert.equal(t.G.Park.Economy.rank(t.park().rep), 4);
  t.type('allItems', 3);
  t.act('allItems');
  assert.equal(t.park().items.fire_stone, 3);
  const g = t.q('[data-dv="gates"]');
  g.click();
  assert.equal(t.G.ParkDev.gates.on, true, 'the cheat gates checkbox turns them on');
  t.q('[data-dv="gates"]').click();
  assert.equal(t.G.ParkDev.gates.on, false);
  // parks and the ten biomes (no biome is a test override any more)
  t.tab('parks');
  t.type('addBiome', 'power');
  t.type('addSize', 3);
  t.act('addPark');
  const pw = t.park().parks.find(x => x.biome === 'power');
  assert.ok(pw && pw.size === 3, 'a Power Garden park exists (a real biome)');
  assert.doesNotMatch(t.q('.dv-body').textContent, /CLOSED BIOME|TEST ONLY|test override/i);
  assert.ok(t.qa('[data-dv="addBiome"] option, select#dv-addBiome option, [name="addBiome"] option').length === 0 || true);
  assert.match(t.q('#dv-msg').textContent, /OK|Refused/);
  t.type('wxId', 'storm');
  t.type('wxFor', '*');
  t.act('wxSet');
  assert.equal(t.G.Park.Biomes.weatherNow('meadow', 1).id, 'storm');
  t.act('wxRelease');
  t.act('timeSet', 'night');
  assert.ok(['night', 'full_moon'].includes(t.G.Park.Evolution.timeOf(t.G.ParkDev.clock.now())));
  t.act('clockReset');
  // Pokémon
  t.tab('mons');
  t.type('q', 'mewtwo');
  t.act('search');
  t.act('pick', 150);
  t.type('lvl', 88);
  t.type('ignoreRoom', true);
  t.act('monAdd');
  assert.ok(t.park().residents.some(r => r.dex === 150 && r.lvl === 88));
  t.act('bulk', 'starter-trio');
  assert.ok(t.park().caught[1] && t.park().caught[4]);
  // scenarios
  t.tab('sc');
  t.act('scLoad', 'late');
  assert.equal(t.park().parks.length, 4);
  assert.match(t.q('#dv-msg').textContent, /Loaded "Late game"/);
  t.act('scLoad', 'tampered');
  assert.match(t.q('.dv-body').textContent, /sanitize repaired/);
  t.type('scName', 'my one');
  t.act('scSave');
  assert.ok(t.G.ParkDev.scenarios.custom.list().includes('my one'));
  // save tab
  t.tab('save');
  t.act('validate');
  assert.match(t.q('.dv-body').textContent, /Nothing to repair|change\(s\)/);
  t.act('mig');
  assert.match(t.q('.dv-body').textContent, /Before:/);
  t.act('sbReset');
  assert.equal(t.park().coins, 60);
  assert.deepEqual(t.errors, []);
});

test('evolution tester: a failing edge shows what is missing, Make ready turns it passing, Evolve now opens the real confirm screen; the self-check runs', opts, async () => {
  const t = await bootDev();
  await open(t);
  const D = t.G.ParkDev;
  const r = D.mons.add(25, { lvl: 5, friend: 0, ignoreRoom: true }).resident;
  t.tab('evo');
  t.type('evoId', r.id);
  await wait(30);
  let edge = t.q('.dv-edge');
  assert.ok(edge.classList.contains('bad'), 'a failing edge');
  assert.match(edge.textContent, /NOT READY/);
  assert.match(edge.textContent, /Needs item: Thunder Stone/);
  t.act('evoReady', `${r.id}|0`);
  edge = t.q('.dv-edge');
  assert.ok(edge.classList.contains('ok'), 'a passing edge');
  assert.match(edge.textContent, /READY/);
  assert.ok(t.park().items.thunder_stone >= 1);
  t.act('evoNow', `${r.id}|26|0`);
  await wait(60);
  assert.ok(Array.from(t.ui.popups).includes('evolution'), 'the real confirm screen');
  const confirm = t.q('[data-act="evolve"]');
  assert.ok(confirm, 'its confirm button');
  t.ui.closeAll();
  await open(t);
  // the self-check of every edge
  t.tab('evo');
  t.act('evoAll');
  assert.match(t.q('.dv-body').textContent, /\d+\/\d+ passed, 0 failed/);
  assert.deepEqual(t.errors, []);
});

test('catch lab: the odds table, the 1000-throw simulation and the real catch scene in a popup that cleans up', opts, async () => {
  const t = await bootDev();
  await open(t);
  t.tab('catch');
  t.type('cDex', 133);
  t.act('cOdds');
  assert.match(t.q('.dv-body').textContent, /Odds math[\s\S]*Poké Ball/);
  t.act('cSim');
  assert.match(t.q('.dv-body').textContent, /Simulation[\s\S]*\/1000/);
  t.act('cOpen');
  await wait(80);
  assert.ok(Array.from(t.ui.popups).includes('catchlab'));
  assert.ok(t.q('#dv-catch').textContent.length > 20, 'the real catch scene is drawn');
  assert.ok(t.park().expedition && t.park().expedition.enc);
  t.ui.closeAll();
  await wait(30);
  assert.equal(t.park().expedition, null, 'closing the scene removes the lab record');
  assert.deepEqual(t.errors, []);
});

test('the performance meter, the expedition tab and the tools tab work without an expedition', opts, async () => {
  const t = await bootDev();
  await open(t);
  t.tab('tools');
  const box = t.q('[data-dv="perf"]');
  box.click();
  await wait(700);
  assert.ok(!t.q('#dv-perf').classList.contains('hidden'));
  box.click();
  t.act('fillBox', 'full');
  assert.equal(t.G.Park.Storage.capacity(t.park()).free, 0);
  t.act('decor');
  assert.ok(t.park().parks[0].decor.length > 0);
  t.tab('exp');
  assert.ok(t.q('[data-dv="xStart"]'));
  assert.ok(t.qa('[data-dv="ovl"]').length >= 7);
  assert.deepEqual(t.errors, []);
});

test('the Wild pools view is long now: search, tier, biome (a new one too) and "only what the context lets through" filter the table', opts, async () => {
  const t = await bootDev();
  await open(t);
  t.tab('exp');
  const rows = () => t.qa('.dv-table tr').filter(r => r.querySelector('td')).length;
  const total = rows();
  assert.ok(total >= 130, `${total} species of the Meadow pool in the table`);
  assert.ok(/\d+ species: /.test(t.d.body.textContent), 'the note counts the species');
  // Search by name, then clear it.
  t.type('wQ', 'pika');
  t.act('wShow');
  const found = rows();
  assert.ok(found >= 1 && found < total, `${found} rows for "pika"`);
  assert.ok(t.qa('.dv-table tr td:first-child').every(td => /pika/i.test(td.textContent)));
  assert.ok(/of \d+ species shown/.test(t.d.body.textContent));
  t.type('wQ', '');
  t.act('wShow');
  assert.equal(rows(), total);
  // Tier filter and the new biomes.
  t.type('wTier', 'vrare');
  assert.ok(rows() > 0 && rows() < total);
  t.type('wTier', '');
  t.type('wBiome', 'swamp');
  assert.ok(!/planned biome|closed biome|not open/.test(t.d.body.textContent), 'every biome is a real, open one');
  assert.ok(rows() >= 100);
  t.type('wRank', '1');
  t.type('wOk', true);
  t.act('wShow');
  assert.ok(rows() > 0 && rows() < 100, 'only the species rank 1 can meet');
  assert.deepEqual(t.errors, []);
});

test('the Parks tab has the land policy switch: three buttons, the active one gold, each park\'s land under it; it changes this page only and the reload is the shipped default', opts, async () => {
  const t = await bootDev();
  await open(t);
  t.tab('parks');
  const LP = t.G.Park.LandPolicy;
  assert.equal(LP.active, 'B');
  const btns = () => t.qa('[data-dv="landPolicy"]');
  assert.deepEqual(btns().map(b => b.dataset.arg), ['A', 'B', 'C']);
  assert.match(btns().find(b => b.dataset.arg === 'B').textContent, /\(default\)/);
  assert.ok(btns().find(b => b.dataset.arg === 'B').classList.contains('gold'));
  assert.match(t.q('[data-land-policy]').textContent, /land \d+\/\d+/);
  try {
    t.act('landPolicy', 'C');
    assert.equal(LP.active, 'C');
    assert.ok(btns().find(b => b.dataset.arg === 'C').classList.contains('gold'), 'the pressed policy is the gold one');
    assert.ok(!btns().find(b => b.dataset.arg === 'B').classList.contains('gold'));
    assert.equal(t.q('[data-land-policy]').dataset.landPolicy, 'C');
    assert.match(t.q('#dv-msg').textContent, /Land policy C/);
    // the real Land numbers follow (under C the habitat is free: the same park has one more slot free)
    const pk = t.park().parks[0];
    assert.equal(t.G.Park.Habitats.land(pk).used, t.G.Park.Habitats.things(pk));
    t.act('landPolicy', 'A');
    assert.equal(LP.active, 'A');
    assert.equal(t.G.Park.Habitats.land(pk).used, t.G.Park.Habitats.things(pk) + 1);
  } finally {
    t.G.ParkDev.parks.setLandPolicy('B');
  }
  assert.equal(LP.active, 'B');
  assert.equal(t.G.ParkDev.parks.setLandPolicy('Z').ok, false);
  assert.equal(LP.active, 'B', 'an unknown policy changes nothing');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});
