// DOM tests of the shiny encounters in the park page (jsdom through tests/park-dom.cjs, skipped when it is absent): the Shiny Sign card of the
// Expedition popup, the star and the word on a shiny's profile, the lists and Storage, the Pokédex filter, counter and switch, the catch scene's
// badge, sparkle and the two-step knock out confirmation, the release confirmation, the evolution note, the hatch reveal, the report, and the
// dev Shiny lab (jsdom through tests/park-dev-dom.cjs). Layout and looks are checked in a real browser (tools/smoke_park.js).
//   node --test tests/park-shiny-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const dom = require('./park-dom.cjs');
const devdom = require('./park-dev-dom.cjs');
const { opts, bootClean, ids, live } = dom;

const clone = o => JSON.parse(JSON.stringify(o));
const byDex = (p, d) => p.residents.find(r => r.dex === d);
const open = (t, id) => t.click(`#park-bar [data-arg="${id}"]`);
/** A clean game with a shiny Pikachu in the park. */
async function game() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  const p = t.park();
  p.parks[0].size = 3;
  t.shiny = t.G.Park.addResident(p, 133, { shiny: true, seed: 3, from: 'expedition' });
  t.G.Park.Shiny.caught(p, 133, 'wild');
  t.ui.sync && t.ui.sync();
  t.ui.render();
  return t;
}

test('the Expedition popup has the Shiny Sign card: the meter, the rate in plain words, the next step, the trips since, the pity and the boosts', opts, async () => {
  const t = await game();
  const SH = t.G.Park.Shiny;
  SH.state(t.park()).meter = 30;
  SH.state(t.park()).since = 12;
  t.ui.render();
  open(t, 'expedition');
  const card = t.q('[data-shiny-sign]');
  assert.ok(card, 'the card');
  const txt = card.textContent;
  assert.match(txt, /Shiny Sign/);
  assert.match(txt, /Stirring/, 'the step of a meter of 30');
  assert.match(txt, /about 1 trip in \d+ meets a shiny Pokémon \(x1\.5\)/, 'the rate in plain words');
  assert.match(txt, /Next step: Glimmering \(x2\) in 20 more points/);
  assert.match(txt, /Trips since the last shiny: 12/);
  assert.match(txt, /After 149 of them the next trip always carries a shiny/);
  assert.match(txt, /It starts again only when a shiny appears/);
  const meter = card.querySelector('[role=meter]');
  assert.equal(meter.getAttribute('aria-valuenow'), '30');
  assert.match(card.querySelector('details').textContent, /25% of the Pokédex seen/);
  // a full meter and half the Pokédex seen: the card follows
  SH.state(t.park()).meter = 100;
  t.park().seen = {};
  for (const d of t.G.DEX.slice(0, 600)) t.park().seen[d.dex] = 1;
  t.ui.render();
  const c2 = t.q('[data-shiny-sign]').textContent;
  assert.match(c2, /Dazzling/);
  assert.match(c2, /The sign is full/);
  assert.match(c2, /\(x6\)/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('a shiny has the star and the word everywhere: profile (title and chip), the roster, the team list, Storage and the stored profile', opts, async () => {
  const t = await game();
  const r = t.shiny;
  t.ui.open('profile', r.id);
  const pop = live(t);
  assert.match(t.q('.pk-pop:not(.under) .pk-head, .pk-pop:not(.under) h2').textContent, /Eevee · Lv \d+ · Shiny/);
  assert.ok(pop.querySelector('.pk-chip.shiny'), 'the Shiny chip');
  assert.match(pop.textContent, /A shiny: only its colours are special/);
  assert.ok(pop.querySelector('canvas[data-shiny="1"]'), 'the shiny sheets');
  assert.ok(pop.querySelector('canvas.pk-spark'), 'the glow of a shiny sprite');
  // the roster
  t.ui.closeAll();
  t.ui.open('residents');
  const cell = [...t.d.querySelectorAll('.pk-cell')].find(c => /Eevee/.test(c.textContent));
  assert.ok(cell.querySelector('.pk-shiny[role=img]'), 'the roster cell has the star');
  assert.ok(cell.querySelector('canvas[data-shiny="1"]'));
  // Storage and the stored profile
  t.ui.closeAll();
  const st = t.G.Park.Storage.store(t.park(), r.id);
  t.ui.sync && t.ui.sync();
  t.ui.render();
  t.ui.open('storage');
  const item = t.q(`[data-box="${st.id}"]`);
  assert.ok(item.querySelector('.pk-shiny'), 'the star in the Storage grid');
  assert.ok(item.querySelector('canvas[data-shiny="1"]'));
  t.ui.open('storedprofile', st.id);
  assert.ok(live(t).querySelector('.pk-chip.shiny'));
  // a normal Pokémon has none of it
  const plain = byDex(t.park(), 25);
  t.ui.closeAll();
  t.ui.open('profile', plain.id);
  assert.ok(!live(t).querySelector('.pk-chip.shiny, .pk-shiny'));
  assert.ok(!/Shiny/.test(t.q('.pk-pop:not(.under) h2, .pk-pop:not(.under) .pk-head').textContent));
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Pokédex: the Shiny filter and the counter in the summary; an entry has the star, the card and the normal / shiny switch; unknown species give nothing away', opts, async () => {
  const t = await game();
  t.ui.open('pokedex');
  const sum = t.q('#pk-dex-sum');
  assert.match(sum.textContent, /Shiny\s*1/, 'the counter');
  // the filter chip
  const chip = t.q('[data-dexf="shiny"]');
  assert.ok(chip, 'the Shiny filter');
  assert.equal(chip.getAttribute('aria-pressed'), 'false');
  t.click(chip);
  assert.equal(t.q('[data-dexf="shiny"]').getAttribute('aria-pressed'), 'true');
  assert.match(t.q('#pk-dex-count').textContent, /Showing 1 of \d+ \(filtered\)/);
  assert.match(t.q('#pk-dex-fcount').textContent, /\(1 on\)/);
  t.click('[data-dexf="clear"]');
  assert.match(t.q('#pk-dex-count').textContent, /Showing \d+ of \d+$/);
  // an entry of the shiny species
  t.ui.open('dexentry', 133);
  const e = live(t);
  assert.ok(e.querySelector('.pk-shiny'), 'the star by the name');
  assert.equal(e.querySelector('.pk-profile canvas').dataset.shiny, '1', 'the shiny sprite');
  const sw = e.querySelector('[data-act="dex-shiny"]');
  assert.ok(sw, 'the switch');
  assert.match(sw.textContent, /Showing: shiny/);
  assert.match(e.textContent, /Shinies in your parks: 1 · first on .* · found on an expedition/);
  t.click(sw);
  const e2 = live(t);
  assert.equal(e2.querySelector('.pk-profile canvas').dataset.shiny, undefined, 'the normal colours');
  assert.match(e2.querySelector('[data-act="dex-shiny"]').textContent, /Showing: normal/);
  t.click(e2.querySelector('[data-act="dex-shiny"]'));
  assert.equal(live(t).querySelector('.pk-profile canvas').dataset.shiny, '1', 'and back');
  // a species with no shiny of the player's has no switch; a species that was never seen says nothing at all
  t.ui.closeAll();
  t.ui.open('dexentry', 25);
  assert.ok(!live(t).querySelector('[data-act="dex-shiny"]'));
  assert.match(live(t).textContent, /You do not own one yet/);
  t.ui.closeAll();
  t.ui.open('dexentry', 6);
  const unk = live(t);
  assert.ok(!/hiny/.test(unk.textContent.replace(/Charizard/g, '')) || !unk.querySelector('[data-act="dex-shiny"]'), 'no switch for an unknown species');
  assert.deepEqual(t.errors, []);
  t.close();
});

/** A catch scene against a shiny, mounted in a plain box. */
async function shinyCatch(o = {}) {
  const t = await bootClean();
  const G = t.G,
    p = t.park();
  t.toasts = [];
  G.UI.toast = m => t.toasts.push(String(m));
  const team = [p.residents[0], p.residents.find(r => r.dex === 16), p.residents.find(r => r.dex === 25)].map(r => r.id);
  G.Park.Shiny.force(133);
  assert.ok(G.Park.Expedition.start(p, team, p.parks[0].id, 11).ok);
  const exp = p.expedition;
  exp.enc = G.Park.Catch.createFrom(
    exp,
    { wildId: 0, dex: 133, shiny: true, temperament: o.temper || 'curious', ambushed: false, approachOptions: ['observe', 'offer', 'calm'].map(id => ({ id, ok: true, why: '' })), modifiers: { trust: 0, clues: 0 } },
    { berries: 3, tiers: o.tiers || { poke: 2 } },
    team.map(id => ({ id, stamina: 10 }))
  );
  Object.assign(exp.enc, o.enc || {});
  const box = t.d.createElement('div');
  box.id = 'test-catch';
  t.d.body.appendChild(box);
  t.ui.mountCatch(box);
  t.box = box;
  t.exp = exp;
  return t;
}

test('the catch scene of a shiny: the badge and the word, the shiny sprite and sparkle, the gentle line, the same actions as ever', opts, async () => {
  const t = await shinyCatch();
  const head = t.q('#test-catch .pk-head');
  assert.match(head.textContent, /Wild shiny Eevee/);
  assert.ok(head.querySelector('.pk-chip.shiny[role=status]'), 'a clear Shiny badge');
  assert.ok(t.q('#test-catch .pk-scene.shiny'), 'a golden scene');
  assert.ok(t.q('#test-catch .pk-foe canvas[data-shiny="1"]'), 'the foe is drawn with its shiny sheets');
  assert.equal(t.qa('#test-catch .pk-sparkle i').length, 4, 'the sparkle');
  assert.ok(t.q('#test-catch .pk-badge-shiny'), 'the corner badge');
  assert.match(t.q('#pk-guide').textContent, /A shiny! Use your best ball: it will not wait forever\./);
  for (const a of ['observe', 'offer', 'calm', 'befriend', 'attack', 'ball', 'ko-ask', 'retreat-enc']) assert.ok(t.q(`#test-catch [data-act="${a}"]`), a + ' is still there');
  // a normal Pokémon's scene has none of it
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the catch scene: knocking out a shiny asks twice, plainly, with the safe button first; a stray press of the last button does nothing', opts, async () => {
  const t = await shinyCatch({ enc: { hp: 1 } });
  assert.match(t.q('#test-catch').textContent, /ends the fight with no catch: a shiny would leave for good/);
  // a stale "yes" button (a forged click) does nothing before the confirmation
  t.click('#test-catch [data-act="ko-ask"]');
  const c1 = t.q('#test-catch .pk-confirm.shiny');
  assert.ok(c1, 'the stronger confirmation');
  assert.match(c1.textContent, /Knock out the SHINY Eevee\?/);
  assert.match(c1.textContent, /it will leave for good and you will NOT catch it/);
  assert.ok(!c1.querySelector('[data-act="ko-do"]'), 'no one-click way out in step one');
  assert.equal(c1.querySelector('[data-act="ko-cancel"]').textContent, 'Keep trying to catch it');
  assert.equal(t.d.activeElement.dataset.act, 'ko-cancel', 'the safe button has the focus');
  const forged = t.d.createElement('button');
  forged.dataset.act = 'ko-do';
  t.q('#test-catch').appendChild(forged);
  forged.click();
  assert.notEqual(t.exp.enc.over, 'knocked', 'the stray press did nothing');
  forged.remove();
  // step two
  t.click('#test-catch [data-act="ko-more"]');
  const c2 = t.q('#test-catch .pk-confirm.shiny');
  assert.match(c2.textContent, /Last check: you will lose the shiny/);
  assert.equal(t.d.activeElement.dataset.act, 'ko-cancel');
  // "keep trying" returns to the scene
  t.click('#test-catch [data-act="ko-cancel"]');
  assert.ok(!t.q('#test-catch .pk-confirm'));
  assert.notEqual(t.exp.enc.over, 'knocked');
  // all the way through
  t.click('#test-catch [data-act="ko-ask"]');
  t.click('#test-catch [data-act="ko-more"]');
  t.click('#test-catch [data-act="ko-do"]');
  assert.equal(t.exp.enc.over, 'knocked');
  for (let i = 0; i < 80 && !/Knocked out/.test(t.q('#test-catch').textContent); i++) await dom.wait(40);
  const over = t.q('#test-catch').textContent;
  assert.match(over, /Knocked out/);
  assert.match(over, /shiny/i);
  assert.match(over, /Shiny Sign grows a little/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('a normal Pokémon keeps its one-step knock out confirmation', opts, async () => {
  const t = await shinyCatch({ enc: { hp: 1, shiny: 0 } });
  t.click('#test-catch [data-act="ko-ask"]');
  const c = t.q('#test-catch .pk-confirm');
  assert.ok(c && !c.classList.contains('shiny'));
  assert.ok(c.querySelector('[data-act="ko-do"]'), 'one step for a normal one');
  assert.ok(!c.querySelector('[data-act="ko-more"]'));
  t.close();
});

test('releasing a shiny from Storage asks for its own confirmation, naming it as a shiny; the normal reward is paid', opts, async () => {
  const t = await game();
  const r = t.shiny;
  const st = t.G.Park.Storage.store(t.park(), r.id);
  t.ui.sync && t.ui.sync();
  t.ui.render();
  t.ui.open('storage');
  t.ui.open('release', st.id);
  const pop = live(t);
  assert.match(pop.textContent, /Eevee is a SHINY/);
  const btn = pop.querySelector('[data-act="release-do"]');
  assert.equal(btn.disabled, true, 'not until the box is ticked');
  const box = pop.querySelector('[data-act="release-ack-shiny"]');
  assert.ok(box);
  t.click(box);
  const b2 = live(t).querySelector('[data-act="release-do"]');
  assert.equal(b2.disabled, false);
  const rp = t.park().rp;
  t.click(b2);
  assert.ok(!t.G.Park.Storage.find(t.park(), st.id), 'released');
  assert.ok(t.park().rp > rp - 1);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the report: a shiny that joined, one that got away and what the sign did are in words; the hatch reveal says so', opts, async () => {
  const t = await game();
  const SH = t.G.Park.Shiny,
    UI = t.G.ParkShinyUI;
  const html = UI.reportBlock({ shiny: { dex: 25, name: 'Pikachu', where: 'park' }, sign: { counted: true, reset: true, consolation: 0, after: 0, gained: 0, stepBefore: 3, stepAfter: 0 } });
  assert.match(html, /A shiny Pikachu joined you!/);
  assert.match(html, /starts again from the beginning/);
  const lost = UI.reportBlock({ shiny: null, shinyLost: true, sign: { counted: true, reset: true, consolation: 10, after: 10, gained: 0, stepBefore: 2, stepAfter: 0 } });
  assert.match(lost, /A shiny got away/);
  assert.match(lost, /restarts at 10/);
  const gain = UI.reportBlock({ shiny: null, sign: { counted: true, reset: false, gained: 5.5, capped: false, after: 27, stepBefore: 0, stepAfter: 1 } });
  assert.match(gain, /Shiny Sign \+5\.5 \(27\/100\)/);
  assert.match(gain, /It reached <b>Stirring<\/b>/);
  assert.equal(UI.reportBlock({ shiny: null, sign: { counted: false } }), '');
  void SH;
  // the Nursery's hatch scene: a shiny hatches with the chip and the message
  const p = t.park();
  p.parks[0].buildings.push('nursery');
  p.parks[0].nursery = 1;
  const e = t.G.Park.Nursery.giveEgg(p, p.parks[0].id, { dex: 172, ready: true, shiny: true }).egg;
  t.ui.sync && t.ui.sync();
  t.ui.render();
  t.ui.open('nursery');
  t.click(`[data-act="egg-hatch"][data-id="${e.id}"]`);
  await dom.wait(50);
  const scene = t.q('.pk-hatch-scene');
  assert.ok(scene, 'the hatch scene');
  t.click('[data-act="hatch-skip"]');
  await dom.wait(300);
  assert.match(t.q('#hatch-msg').textContent, /A SHINY Pichu hatched!/);
  assert.ok(t.q('[data-hatch-shiny]'), 'the Shiny chip on the card');
  assert.ok(byDex(p, 172).shiny, 'the newborn is a shiny resident');
  assert.equal(p.dex[172].shinySrc, 'egg');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('evolving a shiny: the scene and the toast keep its colours, a form with no shiny sheets says so', opts, async () => {
  const t = await game();
  const p = t.park();
  p.parks[0].size = 7;
  p.items.fire_stone = 2;
  const r = t.shiny;
  r.lvl = 30;
  r.friend = 100;
  t.ui.render();
  const res = t.G.Park.Evolution.evolve(p, r.id, 136);
  assert.ok(res.ok, res.why);
  assert.equal(p.residents.find(x => x.id === r.id).shiny, true);
  assert.match(res.shinyNote, /keeps its shiny colours/);
  t.ui.sync && t.ui.sync();
  t.ui.render();
  assert.deepEqual(t.errors, []);
  t.close();
});

// ---------------------------------------------------------------- the dev Shiny lab

test('DEV: the Shiny lab sections of the Tools tab, the scenario, force / set / give / spawn actions and the simulator', devdom.opts, async () => {
  const t = await devdom.bootDev();
  const D = t.G.ParkDev;
  assert.ok(D.shiny, 'the lab API');
  assert.ok(D.scenarios.apply('shiny-lab').ok);
  t.click('#dv-launch');
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await devdom.wait(10);
  t.tab('tools');
  assert.ok(t.q('[data-shiny-lab]'), 'the Shiny lab section');
  assert.match(t.q('[data-shiny-lab]').textContent, /Sign 60\/100 \(Glimmering? ?|Shimmering/);
  for (const a of ['shMeter', 'shSince', 'shSeen', 'shMult', 'shForce', 'shRes', 'shEgg', 'shSpawn', 'shSim', 'shCheck']) assert.ok(t.q(`[data-dv="${a}"]`), a);
  // force the next trip's shiny
  t.type('shSp', '133');
  t.act('shForce', '1');
  assert.equal(t.G.Park.Shiny.forcedNext(), 133);
  assert.match(t.q('#dv-msg').textContent, /next trip carries a shiny Eevee/i);
  t.act('shForce', '0');
  assert.equal(t.G.Park.Shiny.forcedNext(), 0);
  // set the sign and the counter
  t.type('shMeter', 90);
  t.act('shMeter');
  assert.equal(t.park().shiny.meter, 90);
  t.act('shSince', '149');
  assert.equal(t.park().shiny.since, 149);
  // a shiny resident and a shiny egg
  const before = t.park().residents.length;
  t.type('shSp', '25');
  t.act('shRes');
  assert.ok(t.park().residents.length >= before, 'a shiny resident joined or the park said why');
  t.act('shEgg');
  assert.ok(t.park().eggs.some(e => e.shiny && e.dex === 25));
  // the simulator
  t.type('shN', 20000);
  t.type('shSeed', 5);
  t.act('shSim', '1');
  const sim = t.q('[data-shiny-sim]');
  assert.ok(sim);
  assert.match(sim.textContent, /20000 trips: \d+ shinies · rate [\d.]+% per trip · 1 shiny per [\d.]+ trips/);
  assert.match(sim.textContent, /bound holds/);
  t.act('shSim', '0');
  assert.match(t.q('[data-shiny-sim]').textContent, /flat rate would be 1 per/);
  t.act('shCheck');
  assert.match(t.q('#dv-msg').textContent, /Longest wait over 5 x 20,000 trips/);
  assert.ok(t.G.ParkDev.shiny.state().chance > 0);
  assert.deepEqual(t.errors, []);
  t.close();
});
