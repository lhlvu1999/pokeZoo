// jsdom tests of the NURSERY SCREENS (js/ui/park-nursery-ui.js): the Park popup's Nursery card and the badges, the Nursery popup, the pair-up flow
// with its reasons and the mystery-egg rule, the care buttons, the skippable hatch scene, the profile (trait, Pair up…), the Residents link, the Pokédex
// entry (egg group, partners without leaks) and the trip report. Skipped when jsdom is not installed (see park-dom.cjs).
//   node --test tests/park-nursery-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, wait, bootClean, ids, live, backdrop, alerts, press } = require('./park-dom.cjs');

/** A clean game with the Nursery built (rank 5, money, a bigger Meadow) and friendly, happy residents with set genders. */
async function nurseryGame(build = true) {
  const t = await bootClean();
  const p = t.park(),
    P = t.G.Park,
    pk = P.currentPark(p);
  Object.assign(p, { rep: 100, coins: 9000, berries: 300, rp: 100 });
  pk.size = 3;
  pk.habitats[pk.biome].fence = 1;
  const by = dex => p.residents.find(r => r.dex === dex);
  for (const [dex, g] of [[19, 'male'], [52, 'female'], [50, 'male'], [25, 'female'], [183, 'female']]) by(dex).gender = g;
  for (const r of p.residents) Object.assign(r, { friend: 80, happy: 90 });
  if (build) assert.equal(P.Habitats.build(p, pk, 'nursery').ok, true);
  t.ui.render();
  return Object.assign(t, { p, P, pk, by, N: P.Nursery });
}
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const dialog = t => live(t);

test('the Park popup has a Nursery card: how to build one before, eggs and the next hatch after, and a ready badge', opts, async () => {
  const t = await nurseryGame(false);
  t.ui.open('park');
  await wait(20);
  let card = t.q('[data-nursery-card]');
  assert.equal(card.dataset.nurseryCard, 'none');
  assert.match(text(card), /Nursery not built/);
  assert.match(text(card), /rank 2, 150 coins/);
  t.ui.closeAll();
  assert.equal(t.P.Habitats.build(t.p, t.pk, 'nursery').ok, true);
  t.ui.open('park');
  await wait(20);
  card = t.q('[data-nursery-card]');
  assert.equal(card.dataset.nurseryCard, 'built');
  assert.match(text(card), /Nursery level 1/);
  assert.match(text(card), /Eggs 0\/3 · no eggs yet/);
  // an egg in progress shows the next hatch; a ready one shows the badge
  const e = t.N.giveEgg(t.p, t.pk.id, { dex: 25, prog: 2 }).egg;
  t.ui.render();
  assert.match(text(t.q('[data-nursery-card]')), /next hatch in/);
  e.prog = e.need;
  t.ui.render();
  card = t.q('[data-nursery-card]');
  assert.equal(card.dataset.nurseryCard, 'ready');
  assert.ok(card.querySelector('[data-egg-ready]'));
  assert.match(text(card), /1 ready!/);
  assert.deepEqual(t.errors, []);
});

test('an egg ready to hatch shows on the Park launcher, in the bar\'s alerts and opens the Nursery; the bar keeps its seven launchers', opts, async () => {
  const t = await nurseryGame();
  const launchers = () => t.qa('#park-bar-tabs .pk-btab');
  assert.equal(launchers().length, 7, 'Park, Residents, Expedition, Evolve, Pokédex, Bag, Edit: no eighth');
  assert.equal(t.q('#park-bar-tabs [data-arg="park"] .pk-count'), null);
  const mine = () => alerts(t).filter(a => a !== 'evolve' && a !== 'requests'); // (a resident may be ready to evolve, and the inherited Welcome Center has a visitor board: those are other alerts)
  assert.deepEqual(mine(), []);
  const e = t.N.giveEgg(t.p, t.pk.id, { dex: 25, prog: 3 }).egg;
  t.ui.render();
  assert.deepEqual(mine(), []);
  e.prog = e.need;
  t.ui.render();
  assert.deepEqual(mine(), ['nursery']);
  assert.equal(launchers().length, 7);
  assert.equal(t.q('#park-bar-tabs [data-arg="park"] .pk-count').textContent, '1', 'the Park launcher counts it');
  assert.match(t.q('#park-bar-tabs [data-arg="park"]').getAttribute('aria-label'), /ready/);
  assert.match(t.q('[data-alert="nursery"]').getAttribute('aria-label'), /ready to hatch/);
  t.click('[data-alert="nursery"]');
  await wait(20);
  assert.deepEqual(ids(t), ['nursery']);
  assert.equal(dialog(t).querySelector('[data-egg-state="ready"]') !== null, true);
  // a toast tells the player once when an egg becomes ready
  t.ui.closeAll();
  const f = t.N.giveEgg(t.p, t.pk.id, { dex: 4, prog: 0 }).egg;
  t.ui.render();
  f.prog = f.need;
  t.ui.render();
  assert.match(text(t.q('.toast') || t.d.body), /ready to hatch/);
  assert.deepEqual(t.errors, []);
});

test('the Land popup sells the Nursery (rank 2, 150 coins, one land slot) and builds it with a click', opts, async () => {
  const t = await nurseryGame(false);
  t.p.rep = 0;
  t.ui.open('land');
  await wait(20);
  let b = t.q('[data-act="build"][data-arg="nursery"]');
  assert.ok(b.disabled);
  assert.match(text(b.parentElement), /Needs reputation rank 2/);
  t.p.rep = 12;
  t.ui.render();
  b = t.q('[data-act="build"][data-arg="nursery"]');
  assert.equal(b.disabled, false);
  assert.match(text(b), /Nursery \(150 coins\)/);
  t.click(b);
  assert.equal(t.N.levelOf(t.pk), 1);
  assert.equal(t.p.coins, 9000 - 150);
  assert.equal(t.q('[data-act="build"][data-arg="nursery"]'), null, 'one per park');
  assert.deepEqual(t.errors, []);
});

test('the Nursery popup: slots, eggs with progress and the estimated time, care buttons, the upgrade card and the rules help; it dismisses outside and with Esc', opts, async () => {
  const t = await nurseryGame();
  t.N.giveEgg(t.p, t.pk.id, { dex: 52, prog: 3, trait: 'quick_bond', pa: 19, pb: 52 });
  t.ui.open('park');
  await wait(10);
  t.click('[data-nursery-card] [data-act="goto"]');
  await wait(20);
  assert.deepEqual(ids(t), ['nursery']);
  const d = dialog(t);
  assert.match(text(d.querySelector('h2')), /Nursery · Meadow Park/);
  assert.match(text(d), /Level1\/3.*Eggs1\/3.*Speedx1\.\d+/);
  const card = d.querySelector('[data-egg]');
  assert.equal(card.dataset.eggState, 'growing');
  assert.match(text(card), /Meowth egg|Mystery egg/);
  assert.match(text(card), /Development/);
  assert.match(text(card), /Parents: Rattata and Meowth/);
  assert.match(text(card), /temperament and trait are a surprise/);
  assert.doesNotMatch(text(card), /Quick bond/, 'the egg\'s trait is not shown before it hatches');
  assert.match(text(card), /about \d+ minutes?|less than a minute/);
  assert.ok(card.querySelector('.pk-egg'), 'the egg picture');
  assert.match(text(d), /Warm it \(1 berry, \+45 s\)/);
  assert.match(text(d), /Turn it \(4 left today, \+12 s\)/);
  assert.match(text(d), /Upgrade the Nursery/);
  assert.match(text(d.querySelector('[data-upgrade]')), /220 coins.*12 research.*Rank 3/);
  assert.ok(d.querySelector('[data-nursery-help]'));
  assert.match(text(d.querySelector('[data-nursery-help]')), /It is optional/);
  // the dialog is a proper dialog and every button has a name
  assert.equal(d.getAttribute('role'), 'dialog');
  for (const b of d.querySelectorAll('button')) assert.ok(text(b) || b.getAttribute('aria-label'), 'a button without a name');
  // Esc closes it, and so does a click outside
  t.key('Escape', {}, t.d.activeElement);
  assert.deepEqual(ids(t), []);
  t.ui.open('nursery');
  await wait(20);
  press(t, backdrop(t));
  backdrop(t).click();
  assert.deepEqual(ids(t), [], 'a click outside closes the Nursery');
  assert.deepEqual(t.errors, []);
});

test('care: warming spends a berry and helps less each time, turning is free and limited; nothing is a punishment', opts, async () => {
  const t = await nurseryGame();
  const e = t.N.giveEgg(t.p, t.pk.id, { dex: 52 }).egg;
  t.ui.open('nursery');
  await wait(20);
  const berries = t.p.berries;
  t.click('[data-act="egg-warm"]');
  assert.equal(t.p.berries, berries - 1);
  assert.equal(e.warm, 1);
  assert.equal(e.prog, 1.5);
  const first = text(t.q('[data-act="egg-warm"]'));
  assert.match(first, /\+27 s/, 'the second warming helps less: ' + first);
  for (let i = 0; i < 4; i++) t.click('[data-act="egg-turn"]');
  assert.equal(e.turn.n, 4);
  assert.equal(t.q('[data-act="egg-turn"]').disabled, true, 'four turns a day');
  assert.match(t.q('[data-act="egg-turn"]').title, /4 times today/);
  assert.equal(t.p.berries, berries - 1, 'turning is free');
  // no berries: warming is off with the reason
  t.p.berries = 0;
  t.ui.render();
  assert.equal(t.q('[data-act="egg-warm"]').disabled, true);
  assert.match(t.q('[data-act="egg-warm"]').title, /costs 1 berry/);
  assert.deepEqual(t.errors, []);
});

test('the pair-up flow: the list says why each resident is disabled, the second list shows the compatibility reason, the preview hides an undiscovered species', opts, async () => {
  const t = await nurseryGame();
  const { by, p } = t;
  by(52).friend = 10; // Meowth is not friendly enough
  t.ui.open('nursery');
  await wait(20);
  t.click('[data-act="push"][data-arg="pairup"]');
  await wait(20);
  assert.deepEqual(ids(t), ['nursery', 'pairup']);
  const rows = () => t.qa('[data-act="pair-pick"]');
  const row = dex => rows().find(b => b.dataset.id === String(by(dex).id));
  assert.equal(rows().length, p.residents.length);
  assert.equal(row(52).disabled, true);
  assert.match(text(row(52)), /needs friendship 40 first \(it is 10\)/);
  assert.equal(row(19).disabled, false);
  assert.match(text(row(19)), /Can be a parent/);
  assert.match(text(row(19)), /♂ · Lv \d+ · friendship 80 · Field/);
  by(52).friend = 80;
  t.ui.render();
  // pick the first parent: Rattata
  t.click(row(19));
  assert.equal(t.ui.nursery.pair.a, by(19).id);
  assert.match(text(dialog(t)), /Choose the second parent/);
  assert.equal(rows().length, p.residents.length - 1, 'the first parent is no longer in the list');
  assert.equal(row(50).disabled, true, 'Diglett is male too');
  assert.match(text(row(50)), /one male and one female: both are male/);
  assert.match(text(row(16)), /share no egg group/);
  assert.equal(row(16).disabled, true);
  assert.equal(row(25).disabled, false);
  // the second parent: Pikachu (female): the mother decides the species: Pichu, which the player has never met
  t.click(row(25));
  await wait(10);
  const prev = dialog(t).querySelector('[data-pair-preview]');
  assert.ok(prev);
  assert.match(text(prev), /Compatible: they share the Field egg group/);
  assert.match(text(prev), /It will be a mystery egg, ready in/);
  assert.doesNotMatch(text(dialog(t)), /Pichu/, 'an undiscovered species is never named');
  assert.match(text(prev), /Costs 14 berries|Costs \d+ berries as food/);
  assert.ok(prev.querySelector('[data-pair-ok]'));
  const go = prev.querySelector('[data-act="pair-do"]');
  assert.equal(go.disabled, false);
  // a refusal: too few berries are listed, and the button is off
  p.berries = 1;
  t.ui.render();
  assert.equal(t.q('[data-act="pair-do"]').disabled, true);
  assert.match(text(t.q('[data-pair-unmet]')), /needs \d+ berries as food; you have 1/);
  p.berries = 300;
  t.ui.render();
  // make the egg: back to the Nursery, with the egg in it and the parents resting
  const before = p.berries;
  t.click('[data-act="pair-do"]');
  await wait(20);
  assert.deepEqual(ids(t), ['nursery']);
  assert.equal(t.N.eggs(p).length, 1);
  assert.equal(t.N.eggs(p)[0].dex, 172);
  assert.ok(p.berries < before);
  assert.match(text(dialog(t)), /Mystery egg/);
  assert.match(text(t.q('.toast')), /made an egg/);
  assert.match(text(dialog(t)), /Eggs1\/3/);
  // the same parents cannot pair again at once: the list says they rest
  t.click('[data-act="push"][data-arg="pairup"]');
  await wait(20);
  assert.match(text(row(19)), /resting from its last egg/);
  assert.equal(row(19).disabled, true);
  assert.deepEqual(t.errors, []);
});

test('a discovered species is named in the preview ("a Meowth egg"), a Ditto pairs with anything and a legendary says why it cannot', opts, async () => {
  const t = await nurseryGame();
  const { p, P, pk } = t;
  P.addResident(p, 132, { seed: 3, park: pk.id });
  P.addResident(p, 150, { seed: 3, park: pk.id }); // Mewtwo
  for (const r of p.residents) Object.assign(r, { friend: 80, happy: 90 });
  t.ui.open('pairup');
  await wait(20);
  const row = dex => t.qa('[data-act="pair-pick"]').find(b => b.dataset.id === String(p.residents.find(r => r.dex === dex).id));
  assert.equal(row(150).disabled, true);
  assert.match(text(row(150)), /cannot have eggs: a legendary or mythical Pokémon never has eggs/);
  t.click(row(132));
  await wait(10);
  assert.equal(row(19).disabled, false, 'a Ditto and a Rattata');
  assert.match(text(row(150)), /cannot have eggs/);
  t.click(row(52));
  await wait(10);
  assert.match(text(t.q('[data-pair-preview]')), /Compatible: a Ditto pairs with any Pokémon that can have eggs/);
  assert.match(text(t.q('[data-pair-preview]')), /It will be a Meowth egg/);
  // changing the second parent goes back to the list
  t.click('[data-act="pair-clear"][data-arg="b"]');
  assert.equal(t.q('[data-pair-preview]'), null);
  assert.match(text(dialog(t)), /Choose the second parent/);
  t.click('[data-act="pair-clear"][data-arg="a"]');
  assert.match(text(dialog(t)), /Choose the first parent/);
  assert.deepEqual(t.errors, []);
});

test('the hatch scene: Hatch opens a scene that cannot be dismissed from outside, can be skipped, and ends with the newborn\'s card and its own buttons', opts, async () => {
  const t = await nurseryGame();
  const { p } = t;
  const e = t.N.giveEgg(t.p, t.pk.id, { dex: 25, trait: 'quick_bond', pers: 'Curious', pa: 25, pb: 25, ready: true }).egg;
  const n = p.residents.length;
  t.ui.open('nursery');
  await wait(20);
  assert.match(text(dialog(t)), /Ready to hatch/);
  assert.equal(t.q('[data-act="egg-warm"]'), null, 'a ready egg is opened, not warmed');
  t.click('[data-act="egg-hatch"]');
  await wait(30);
  assert.deepEqual(ids(t), ['nursery', 'hatching']);
  assert.equal(p.residents.length, n + 1, 'the rule has already run: the show is only the show');
  assert.equal(t.N.eggs(p).length, 0);
  assert.ok(t.q('#hatch-cv'));
  assert.equal(t.q('#hatch-cv').getAttribute('aria-label'), 'An egg is hatching');
  assert.equal(t.q('#hatch-msg').getAttribute('role'), 'status');
  assert.equal(t.ui.POPUPS.hatching.dismissOutside, false);
  assert.equal(t.q('.pk-pop:not(.under) .pk-close'), null, 'no close button: the scene has its own buttons');
  // a click outside does not close it
  press(t, backdrop(t));
  backdrop(t).click();
  assert.deepEqual(ids(t), ['nursery', 'hatching']);
  // skip
  assert.equal(text(t.q('#hatch-btn')), 'Skip');
  t.click('#hatch-btn');
  await wait(200);
  const info = t.q('[data-hatch-card]');
  assert.ok(info, 'the newborn\'s card');
  assert.match(text(t.q('#hatch-msg')), /Pikachu hatched!/);
  assert.match(text(info), /Curious/);
  assert.match(text(info), /Quick bond/);
  assert.match(text(info), /Level 1 · friendship 50/);
  assert.match(text(info), /It lives in Meadow Park/);
  assert.ok(t.q('[data-act="hatch-done"][data-arg="profile"]'));
  assert.equal(text(t.q('#hatch-actions button:last-child')), 'Continue');
  // meet it: the profile opens with its trait and its history
  t.click('[data-act="hatch-done"][data-arg="profile"]');
  await wait(30);
  assert.deepEqual(ids(t), ['nursery', 'profile']);
  const pr = text(dialog(t));
  assert.match(pr, /Trait.*hatched.*Quick bond/);
  assert.match(pr, /Friendship.*50/);
  const born = p.residents.find(r => r.from === 'hatched');
  assert.equal(born.trait, 'quick_bond');
  assert.match(pr, /Hatched from an egg of Pikachu and Pikachu in Meadow Park/);
  assert.deepEqual(t.errors, []);
  // Esc skips the scene too; Continue closes it
  const e2 = t.N.giveEgg(t.p, t.pk.id, { dex: 4, ready: true }).egg;
  t.ui.closeAll();
  t.ui.open('nursery');
  await wait(20);
  t.click(`[data-act="egg-hatch"][data-id="${e2.id}"]`);
  await wait(30);
  assert.match(text(dialog(t).querySelector('h2')), /An egg is hatching!/, 'an undiscovered species is not named before the flash');
  assert.doesNotMatch(text(dialog(t)), /Charmander/);
  t.key('Escape', {}, t.d.activeElement);
  await wait(200);
  assert.match(text(dialog(t).querySelector('h2')), /Charmander is hatching!/, 'named once it hatched');
  assert.ok(t.q('[data-hatch-card]'), 'Esc skipped to the end');
  t.click('#hatch-btn');
  await wait(20);
  assert.deepEqual(ids(t), ['nursery'], 'Continue closes the scene');
  assert.ok(e.id > 0);
  assert.deepEqual(t.errors, []);
});

test('a newborn with no room goes to the waiting list and says so; with no room anywhere Hatch explains and the egg stays', opts, async () => {
  const t = await nurseryGame();
  const { p, P } = t;
  while (P.canHouse(p, 25, 'p1').ok && p.residents.length < P.MAX_RESIDENTS) P.addResident(p, 66, { seed: 3, park: 'p1' });
  const e = t.N.giveEgg(p, 'p1', { dex: 25, ready: true }).egg;
  t.ui.open('nursery');
  await wait(20);
  t.click('[data-act="egg-hatch"]');
  await wait(30);
  t.click('#hatch-btn');
  await wait(200);
  assert.match(text(t.q('[data-hatch-card]')), /waiting for a home/);
  assert.equal(p.pending.length, 1);
  t.click('#hatch-actions button:last-child');
  await wait(20);
  // everything full: the egg waits, the button is off with the reason
  while (p.pending.length < P.MAX_PENDING) p.pending.push({ id: p.nextId++, dex: 19, lvl: 1, seed: 1, from: 'expedition', park: 'p1' });
  while (P.Storage.capacity(p).free > 0) P.Storage.box(p).push({ id: p.nextId++, dex: 19, park: 'p1', lvl: 1, friend: 20, storedAt: 1, at: 1, pers: 'Calm', hist: [], learned: [], cnt: {}, ach: {} });
  const f = t.N.giveEgg(p, 'p1', { dex: 4, ready: true }).egg;
  t.ui.render();
  const b = t.q(`[data-act="egg-hatch"][data-id="${f.id}"]`);
  assert.equal(b.disabled, true);
  assert.match(text(t.q('[data-why-hatch]')), /nowhere to live/);
  assert.equal(t.N.eggs(p).some(x => x.id === f.id), true);
  assert.ok(e.id > 0);
  assert.deepEqual(t.errors, []);
});

test('the profile shows the trait and "Pair up…" for a Pokémon that can breed (with the reason when it cannot yet), and says plainly that a legendary cannot', opts, async () => {
  const t = await nurseryGame();
  const { p, P, pk, by } = t;
  by(52).trait = 'keen_scout';
  t.ui.open('profile', by(52).id);
  await wait(20);
  let d = dialog(t);
  assert.match(text(d.querySelector('[data-trait-box]')), /Trait Keen scout Expedition abilities cool down 10% faster/);
  let pair = d.querySelector('[data-act="push"][data-arg="pairup"]');
  assert.ok(pair && !pair.classList.contains('ghost'), 'eligible: a normal button');
  // not friendly enough: the button stays, with the reason shown
  by(52).friend = 5;
  t.ui.render();
  d = dialog(t);
  assert.match(text(d.querySelector('[data-why-pair]')), /needs friendship 40/);
  assert.ok(d.querySelector('[data-act="push"][data-arg="pairup"]').title);
  by(52).friend = 80;
  // the button opens the flow with this resident picked
  t.ui.render();
  t.click('[data-act="push"][data-arg="pairup"]');
  await wait(20);
  assert.deepEqual(ids(t), ['profile', 'pairup']);
  assert.equal(t.ui.nursery.pair.a, by(52).id);
  assert.match(text(dialog(t)), /Choose the second parent/);
  t.ui.closeAll();
  // no trait
  t.ui.open('profile', by(19).id);
  await wait(10);
  assert.match(text(dialog(t).querySelector('[data-trait-box]')), /no special trait/);
  t.ui.closeAll();
  // no Nursery in a park: the button explains
  t.pk.buildings = [];
  t.pk.nursery = 0;
  t.ui.open('profile', by(19).id);
  await wait(10);
  assert.match(text(dialog(t).querySelector('[data-why-pair]')), /no Nursery yet/);
  t.ui.closeAll();
  // a legendary resident
  const l = P.addResident(p, 150, { seed: 3, park: pk.id });
  t.ui.open('profile', l.id);
  await wait(10);
  assert.match(text(dialog(t).querySelector('[data-trait-box]')), /cannot have eggs: a legendary or mythical Pokémon never has eggs. It is just as valuable/);
  assert.equal(dialog(t).querySelector('[data-act="push"][data-arg="pairup"]'), null);
  assert.deepEqual(t.errors, []);
});

test('the Residents popup links to the Nursery with its eggs count', opts, async () => {
  const t = await nurseryGame();
  t.N.giveEgg(t.p, t.pk.id, { dex: 25 });
  t.ui.open('residents');
  await wait(20);
  const b = dialog(t).querySelector('.pk-links [data-arg="nursery"]');
  assert.ok(b);
  assert.match(text(b), /Nursery 1\/3/);
  assert.match(b.getAttribute('aria-label'), /1 of 3 egg slots used/);
  t.click(b);
  await wait(20);
  assert.deepEqual(ids(t), ['residents', 'nursery']);
  assert.deepEqual(t.errors, []);
});

test('the Pokédex entry of an owned species: egg group, who it can breed with (only species already met), the egg species and hatch time; no leaks', opts, async () => {
  const t = await nurseryGame();
  const { p } = t;
  // the player has met Rattata, Meowth, Pikachu...; never Persian's relatives such as Sandshrew or Glameow (unknown)
  assert.equal(t.G.Park.Dex.stateOf(p, 327), 'unknown');
  t.ui.open('dexentry', 52); // Meowth
  await wait(30);
  let b = dialog(t).querySelector('[data-dex-breeding]');
  assert.ok(b, 'the breeding card');
  const s = text(b);
  assert.match(s, /Egg group: Field/);
  assert.match(s, /Can breed with: .*Rattata/);
  assert.match(s, /Its eggs hatch as: Meowth/);
  assert.match(s, /in about \d+ minutes at the base speed/);
  assert.match(s, /A male and a female of a shared egg group, or a Ditto/);
  // the names of species the player has not met are not in the list
  const unknown = t.G.DEX.filter(d => t.G.Park.Dex.stateOf(p, d.dex) === 'unknown' && t.G.Park.Breeding.canBreed(d.dex)).map(d => d.name);
  assert.ok(unknown.length > 500);
  const partnerLine = s.slice(s.indexOf('Can breed with'), s.indexOf('Its eggs hatch as'));
  for (const n of unknown.filter(x => x.length > 4).slice(0, 400)) assert.ok(!partnerLine.includes(n + ','), 'leak: ' + n);
  assert.doesNotMatch(partnerLine, /Sandshrew|Glameow|Skitty|Zigzagoon/);
  // the egg species is "???" while it is unknown (Raichu's eggs hatch as an unmet Pichu)
  p.caught[26] = 1;
  p.seen[26] = 1;
  t.ui.closeAll();
  t.ui.open('dexentry', 26);
  await wait(30);
  assert.match(text(dialog(t).querySelector('[data-dex-breeding]')), /Its eggs hatch as: \?\?\?/);
  assert.doesNotMatch(text(dialog(t).querySelector('[data-dex-breeding]')), /Pichu/);
  // the counters have a hatched count
  assert.match(text(dialog(t)), /released 0 · hatched 0/);
  // a legendary entry says it cannot breed (and no steps for hatching)
  p.caught[150] = 1;
  p.seen[150] = 1;
  t.ui.closeAll();
  t.ui.open('dexentry', 150);
  await wait(30);
  b = dialog(t).querySelector('[data-dex-breeding]');
  assert.match(text(b), /Mewtwo cannot have eggs: a legendary or mythical Pokémon never has eggs/);
  assert.doesNotMatch(text(dialog(t)), /Hatch one from an egg/);
  // an owned individual with a trait shows it in the entry
  t.by(52).trait = 'green_thumb';
  t.ui.closeAll();
  t.ui.open('dexentry', 52);
  await wait(30);
  assert.ok(dialog(t).querySelector('[data-trait="green_thumb"]'));
  assert.deepEqual(t.errors, []);
});

test('the trip report carries the mystery egg line', opts, async () => {
  const t = await nurseryGame();
  const html = t.ui.reportHtml({
    summary: ['A short trip.'],
    got: { berries: 0, coins: 0, rp: 0, balls: 0, sold: 0, mats: { herbs: 0, ore: 0, wood: 0 }, supplies: { medicine: 0, bait: 0, tools: 0 }, ballTiers: { poke: 0, great: 0, ultra: 0, master: 0 } },
    items: {},
    caught: [],
    waiting: [],
    stored: [],
    released: [],
    rescued: [],
    park: t.pk,
    earned: [],
    egg: { kind: 'egg', line: 'A grateful rescued Pokémon left a mystery egg! It is in the Nursery of Meadow Park.' },
  });
  assert.match(html, /data-trip-egg/);
  assert.match(html, /left a mystery egg! It is in the Nursery of Meadow Park/);
});

test('reduced motion: the hatch scene shows its stages without wobble or flash and still ends with the buttons', opts, async () => {
  const t = await nurseryGame();
  t.w.matchMedia = q => ({ matches: /reduce/.test(q), addEventListener() {}, removeEventListener() {} });
  const e = t.N.giveEgg(t.p, t.pk.id, { dex: 25, ready: true }).egg;
  t.ui.open('nursery');
  await wait(20);
  t.click(`[data-act="egg-hatch"][data-id="${e.id}"]`);
  await wait(30);
  const scene = t.ui.nursery.lastScene;
  await wait(2300); // the calm scene lasts about two seconds
  assert.ok(t.q('[data-hatch-card]'), 'the scene ended by itself');
  assert.ok(scene.n > 5);
  assert.deepEqual(t.errors, []);
});
