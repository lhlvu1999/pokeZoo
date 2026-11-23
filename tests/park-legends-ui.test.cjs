// The legend trails in the park page (js/ui/park-legends-ui.js): the bar keeps its seven launchers, the Legend trails card of the Park popup, the
// stacked Legends popup in every state (locked with the reason, ready, in progress with the five steps and the clue collage, the guardian answers,
// waiting at the edge of the park, done), the alert badge, the guardian expedition from the Expedition popup, the Pokédex marker and button, the
// Storage rule, and the trust scene (its cards, notes, keyboard, meter, the end). jsdom through tests/park-dom.cjs (skipped when it is absent).
//   node --test tests/park-legends-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const { opts, bootClean, ids, live, backdrop, alerts } = require('./park-dom.cjs');

const GD = fx.boot({ dev: true });
const D = GD.ParkDev.legends;
const L = GD.Park.Legends;
const clone = o => JSON.parse(JSON.stringify(o));

/** The state of a scratch park of a trail taken up to a step ('gate' ... 'habitat'), or an empty rich park when `last` is null. */
function stateAt(id, last, o = {}) {
  const t = L.trailOf(id);
  const { p } = D.scratch(t.biome, t.rank);
  if (last) for (const s of D.STEPS.slice(0, D.STEPS.indexOf(last) + 1)) assert.ok(D.doStep(p, id, s).ok, s);
  if (o.fn) o.fn(p, t);
  return clone(p);
}
/** Puts a prepared park into the page, IN PLACE (the page keeps its object), and redraws. */
function load(t, state) {
  const p = t.park();
  for (const k of Object.keys(p)) delete p[k];
  Object.assign(p, t.w.JSON.parse(JSON.stringify(state)));
  t.w.G.Park.sanitize(p);
  p.sel = p.parks.find(x => x.id === state.sel) ? state.sel : p.parks[0].id;
  t.ui.rescene();
  t.ui.render();
  return p;
}
async function game(state) {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  if (state) load(t, state);
  return t;
}
const launchers = t => t.qa('#park-bar #park-bar-tabs .pk-btab').length;
const openLegends = t => {
  t.ui.closeAll();
  t.ui.open('legends');
  return live(t);
};
const card = (t, id) => t.q(`[data-trail="${id}"].pk-lg`);

test('the bar keeps seven launchers and the Park popup has a Legend trails card that opens the stacked popup', opts, async () => {
  const t = await game();
  assert.equal(launchers(t), 7);
  assert.deepEqual(t.qa('#park-bar-tabs .pk-btab').map(b => b.dataset.arg || b.dataset.act), ['park', 'residents', 'expedition', 'evolve', 'pokedex', 'bag', 'edit-toggle']);
  t.click('#park-bar [data-arg="park"]');
  const c = t.q('[data-card="legends"]');
  assert.ok(c, 'the card is in the Park popup');
  assert.match(c.textContent, /Legend trails/);
  assert.match(c.textContent, /0\/15 guardians/);
  t.click(c.querySelector('[data-arg="legends"]'));
  assert.deepEqual(ids(t), ['park', 'legends'], 'stacked on the Park popup');
  assert.ok(live(t).querySelector('[data-trail]'));
  // Back returns to the Park popup; Esc closes; an outside click closes
  t.click(live(t).querySelector('[data-act="popup-close"]'));
  assert.deepEqual(ids(t), ['park']);
  t.click(t.q('[data-card="legends"] [data-arg="legends"]'));
  t.key('Escape');
  assert.deepEqual(ids(t), ['park']);
  t.click(t.q('[data-card="legends"] [data-arg="legends"]'));
  backdrop(t).dispatchEvent(new t.w.Event('pointerdown', { bubbles: true }));
  backdrop(t).dispatchEvent(new t.w.MouseEvent('click', { bubbles: true }));
  assert.deepEqual(ids(t), ['park'], 'a click outside closes the Legends popup (dismissOutside)');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the popup lists the fifteen trails in three waves grouped by biome, a fresh game has them all locked with their reasons', opts, async () => {
  const t = await game();
  const d = openLegends(t);
  assert.deepEqual(t.qa('.pk-lg-wave').map(w => w.dataset.wave), ['starter', 'advanced', 'new']);
  assert.equal(d.querySelectorAll('article.pk-lg').length, 15);
  assert.deepEqual(t.qa('.pk-lg-wave[data-wave="starter"] .pk-lg-biome').map(b => b.dataset.biome), ['meadow', 'forest', 'lake', 'cave']);
  assert.deepEqual(t.qa('.pk-lg-wave[data-wave="advanced"] .pk-lg-biome').map(b => b.dataset.biome), ['power', 'cold']);
  assert.equal(t.qa('.pk-lg-wave[data-wave="new"] .pk-lg-biome').length, 4);
  assert.equal(t.qa('.pk-lg-biome[data-biome="meadow"] .pk-lg').length, 2, 'Meadow has its legend and its mythical trail');
  for (const c of d.querySelectorAll('article.pk-lg')) {
    assert.equal(c.dataset.state, 'locked', c.dataset.trail);
    assert.match(c.querySelector('[data-trail-state]').textContent, /Locked/);
    assert.ok(c.querySelector('[data-why-locked]').textContent.length > 20, 'the reason is written');
  }
  const m = card(t, 'meadow-shaymin');
  assert.match(m.querySelector('[data-why-locked]').textContent, /rank 4/);
  assert.match(m.textContent, /Rank 4, National Research Park: not yet/);
  assert.match(m.textContent, /40% of the region studied: not yet/);
  assert.ok(m.querySelector('[role="progressbar"][aria-label*="Regional research"]'), 'the live percentage');
  assert.ok(m.querySelector('.pk-lg-sprite.silhouette'), 'a locked trail shows a silhouette');
  assert.equal(m.querySelector('[data-act="legend-start"]'), null);
  assert.match(d.textContent, /How a legend trail works/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('an available trail starts with one press and says that only what happens from then on counts', opts, async () => {
  const t = await game(stateAt('meadow-shaymin', 'gate'));
  const d = openLegends(t);
  const c = card(t, 'meadow-shaymin');
  assert.equal(c.dataset.state, 'available');
  assert.match(c.querySelector('[data-trail-state]').textContent, /Ready to start/);
  const b = c.querySelector('[data-act="legend-start"]');
  assert.ok(b);
  assert.match(c.textContent, /only what you do from now on counts/);
  t.click(b);
  const c2 = card(t, 'meadow-shaymin');
  assert.equal(c2.dataset.state, 'progress');
  assert.equal(c2.querySelectorAll('.pk-lg-step').length, 5);
  assert.ok(t.toasts.some(x => /The trail begins/.test(x)));
  assert.equal(t.park().legends.trails['meadow-shaymin'].stage, 1);
  void d;
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('a trail in progress shows its five steps, the three objectives with bars and the clue collage with found and missing fragments', opts, async () => {
  const state = stateAt('forest-virizion', 'gate', {
    fn: (p, t) => {
      assert.ok(L.start(p, t.id).ok);
      D.fakeTrip(p, L.parkFor(p, t), { stats: { rests: 1 }, objectives: { sighting: true, landmark: true }, weather: 'rain' });
    }
  });
  const t = await game(state);
  openLegends(t);
  const c = card(t, 'forest-virizion');
  assert.equal(c.dataset.state, 'progress');
  assert.deepEqual(t.qa('[data-trail="forest-virizion"] .pk-lg-step').map(s => s.dataset.step), ['gate', 'restore', 'clues', 'answer', 'habitat']);
  assert.equal(c.querySelector('[data-step="gate"]').dataset.done, '1');
  assert.equal(c.querySelector('[data-step="restore"]').dataset.done, '0');
  const objs = c.querySelectorAll('.pk-lg-objs li');
  assert.equal(objs.length, 3);
  for (const o of objs) assert.ok(o.querySelector('[role="progressbar"]') && o.querySelector('[aria-valuenow]'));
  assert.match(c.querySelector('[data-obj="camps"]').textContent, /1 of 3/);
  const clues = c.querySelectorAll('.pk-lg-clue');
  assert.equal(clues.length, 7);
  assert.equal(c.querySelectorAll('.pk-lg-clue[data-got="1"]').length, 3, 'sighting, landmark and the camp in the rain');
  assert.ok(c.querySelector('.pk-lg-clue[data-clue="sighting"][data-got="1"]'));
  assert.match(c.querySelector('.pk-lg-clue[data-clue="haul"][data-got="0"]').textContent, /Finish a trail through the return gate/);
  assert.match(c.querySelector('[data-step="clues"]').textContent, /3 of 5 fragments/);
  assert.match(c.textContent, /The story/);
  assert.ok(c.querySelector('details.pk-why'));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('when the guardian answers: the alert badge says so, the Park launcher counts it, and the card leads to the guardian expedition of the Expedition popup', opts, async () => {
  const t = await game(stateAt('cave-regirock', 'clues'));
  assert.ok(alerts(t).includes('legends'));
  const a = t.q('#park-bar [data-alert="legends"]');
  assert.match(a.textContent, /the guardian answers/);
  assert.equal(a.querySelector('b').textContent, '1');
  assert.match(a.getAttribute('aria-label'), /waiting to be answered/);
  assert.equal(launchers(t), 7);
  const park = t.q('#park-bar [data-arg="park"]');
  assert.match(park.getAttribute('aria-label'), /a guardian answers/);
  t.click(a);
  assert.deepEqual(ids(t), ['legends'], 'the alert opens the Legends popup');
  const c = card(t, 'cave-regirock');
  assert.equal(c.dataset.state, 'answers');
  assert.match(c.querySelector('[data-answer]').textContent, /Regirock answers/);
  assert.match(c.querySelector('[data-answer]').textContent, /about \d+ trust/);
  assert.equal(c.querySelector('[data-step="clues"]').dataset.done, '1');
  assert.equal(c.querySelector('[data-step="answer"]').dataset.done, '0');
  // the way to the expedition
  t.click(c.querySelector('[data-act="legend-answer"]'));
  assert.deepEqual(ids(t), ['expedition']);
  const ex = t.q('[data-card="legends-exp"]');
  assert.ok(ex, 'the Legend trails card of the Expedition popup');
  assert.match(ex.textContent, /Regirock answers at the landmark/);
  const go = ex.querySelector('[data-act="depart"][data-arg="cave-regirock"]');
  assert.ok(go);
  assert.equal(go.disabled, true, 'no team yet');
  assert.match(ex.textContent, /Pick exactly three/);
  // a team of three: the button works and starts a GUARDIAN trip
  const p = t.park();
  const pk = p.parks.find(x => x.biome === 'cave');
  const mine = p.residents.filter(r => r.park === pk.id).slice(0, 3);
  assert.equal(mine.length, 3);
  for (const r of mine) r.stamina = 10;
  p.team = mine.map(r => r.id);
  p.pending = [];
  t.ui.render();
  const go2 = t.q('[data-card="legends-exp"] [data-act="depart"]');
  assert.equal(go2.disabled, false);
  const X = t.G.Park.Expedition;
  const r = X.start(p, p.team, pk.id, 5, { legend: 'cave-regirock' });
  assert.ok(r.ok);
  assert.deepEqual(JSON.parse(JSON.stringify(p.expedition.legend)), { trail: 'cave-regirock', dex: 377 });
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('after a failed try the card says it answers again tomorrow and the departure button is closed with that reason', opts, async () => {
  const state = stateAt('lake-suicune', 'clues', { fn: (p, t) => (L.rec(p, t.id).tryDay = GD.Park.Requests.dayIndex()) });
  const t = await game(state);
  assert.ok(!alerts(t).includes('legends') || !/the guardian answers/.test(t.q('#park-bar [data-alert="legends"]').textContent), 'no badge today');
  const d = openLegends(t);
  const c = card(t, 'lake-suicune');
  assert.equal(c.dataset.state, 'answers');
  assert.match(c.querySelector('[data-answer-why]').textContent, /answer again tomorrow/);
  void d;
  t.ui.closeAll();
  const pk = t.park().parks.find(x => x.biome === 'lake');
  t.ui.open('expedition');
  const go = t.q('[data-card="legends-exp"] [data-act="depart"]');
  assert.equal(go.disabled, true);
  assert.match(t.q('[data-card="legends-exp"]').textContent, /It will answer again tomorrow/);
  void pk;
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('a guardian that waits shows what its home still needs, with the way to the shrine and the park; when it moves in the card is done and the Storage says it stays', opts, async () => {
  const t = await game(stateAt('highland-landorus', 'answer'));
  const d = openLegends(t);
  const c = card(t, 'highland-landorus');
  assert.equal(c.dataset.state, 'waiting');
  const w = c.querySelector('[data-waiting]');
  assert.match(w.textContent, /Landorus trusts you/);
  assert.match(w.textContent, /park days left/);
  assert.equal(w.querySelector('[data-hab="shrine"]').dataset.done, '0');
  assert.match(w.querySelector('[data-hab="shrine"]').textContent, /Place a Ridge shrine/);
  assert.ok(w.querySelector('[data-act="legend-shrine"]'));
  assert.equal(c.querySelector('[data-step="answer"]').dataset.done, '1');
  assert.equal(c.querySelector('[data-step="habitat"]').dataset.done, '0');
  void d;
  // finish: the shrine is placed and the guardian moves in at the next look
  const p = t.park();
  const L2 = t.G.Park.Legends;
  assert.ok(t.G.ParkDev === undefined || true);
  const pk = L2.parkFor(p, L2.trailOf('highland-landorus'));
  p.coins = 99999;
  p.rp = 5000;
  p.berries = 5000;
  pk.habitats[pk.biome].clean = 100;
  if (!pk.habitats[pk.biome].fence) t.G.Park.Habitats.repair(p, pk);
  for (let i = 0; i < 20 && !t.G.Park.canHouse(p, 645, pk.id, { skipGuests: true }).ok; i++) {
    const r = p.residents.filter(x => x.park === pk.id).sort((a, b) => b.at - a.at || b.id - a.id)[0];
    if (!r || !t.G.Park.Storage.store(p, r.id).ok) break;
  }
  const sid = 'guardian-shrine-highland';
  const ses = t.G.Park.Decor.begin(p, pk);
  let at = null;
  for (let y = 1; y < 12 && !at; y++) for (let x = 1; x < 20 && !at; x++) if (t.G.Park.Decor.canPlace(p, pk, sid, x, y, 0).ok) at = [x, y];
  assert.ok(ses.place(sid, at[0], at[1], 0).ok);
  t.G.Park.commit(p);
  t.ui.render();
  const done = card(t, 'highland-landorus');
  assert.equal(done.dataset.state, 'done', 'the guardian moved in');
  assert.match(done.querySelector('[data-done-line]').textContent, /Landorus/);
  assert.match(done.textContent, /stays by its own choice/);
  assert.ok(t.toasts.some(x => /Landorus has moved in/.test(x)));
  const g = p.residents.find(r => r.dex === 645);
  assert.ok(g && g.legend);
  // the Storage: it can rest there, but the release is replaced by the explanation
  t.ui.closeAll();
  assert.ok(t.G.Park.Storage.store(p, g.id).ok);
  t.ui.open('storage');
  const item = t.q('.pk-store-item');
  assert.ok(item);
  assert.equal(item.querySelector('[data-arg="release"]'), null, 'no Release button for a guardian');
  assert.match(item.querySelector('[data-guardian-stays]').textContent, /Stays by its own choice/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the Pokédex: a button to the trails, a Guardian card in the entry of a guardian species and a marker on a befriended one', opts, async () => {
  const t = await game(stateAt('meadow-shaymin', 'habitat'));
  t.ui.closeAll();
  t.ui.open('pokedex');
  const btn = t.q('.pk-dex-legends [data-arg="legends"]');
  assert.ok(btn);
  assert.match(btn.textContent, /Legend trails \(1\/15\)/);
  t.click(btn);
  assert.deepEqual(ids(t), ['pokedex', 'legends']);
  t.ui.closeAll();
  t.ui.open('dexentry', 492);
  const g = t.q('[data-dex-guardian]');
  assert.ok(g);
  assert.match(g.textContent, /Guardian of the Meadow/);
  assert.ok(g.querySelector('[data-befriended]'));
  t.ui.closeAll();
  t.ui.open('dexentry', 151); // Mew, never seen: nothing is given away
  assert.equal(t.q('[data-dex-guardian]'), null);
  t.ui.closeAll();
  t.G.Park.Dex.seen(t.park(), 151);
  t.ui.open('dexentry', 151); // seen, but its trail is not done
  assert.ok(!t.q('[data-dex-guardian] [data-befriended]'));
  assert.match(t.q('[data-dex-guardian]').textContent, /cannot be found in the wild and no ball catches it/);
  t.ui.closeAll();
  t.ui.open('dexentry', 25);
  assert.equal(t.q('[data-dex-guardian]'), null, 'no card for another species');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

/** A trust scene on screen: the page's park with a guardian trip and its first round. */
async function sceneGame(id = 'meadow-shaymin') {
  const state = stateAt(id, 'clues');
  const t = await game(state);
  const p = t.park();
  const L2 = t.G.Park.Legends,
    tr = L2.trailOf(id),
    pk = L2.parkFor(p, tr);
  const team = [];
  for (const role of ['Charmer', 'Scout', 'Healer']) {
    let r = p.residents.find(x => x.park === pk.id && x.role === role && !team.includes(x.id));
    if (!r) {
      const e = t.G.Park.Species.LIST.find(s => t.G.Park.Species.get(s.dex).roles[0] === role && !t.G.DEX_BY[s.dex].leg && !p.residents.some(x => x.dex === s.dex));
      r = t.G.Park.addResident(p, e.dex, { park: pk.id, seed: 5 + e.dex, noRep: true, noDuty: true });
    }
    r.stamina = 10;
    team.push(r.id);
  }
  p.pending = [];
  assert.ok(t.G.Park.Expedition.start(p, team, pk.id, 99, { legend: id }).ok);
  const exp = p.expedition;
  L2.createScene(p, exp, { wildId: 990 }, { berries: 12 }, team.map(i => ({ id: i, stamina: 10 })));
  const box = t.d.createElement('div');
  box.id = 'test-catch';
  t.d.body.appendChild(box);
  t.done = 0;
  t.ui.mountCatch(box, () => t.done++);
  return { t, p, exp, box, id };
}

test('the trust scene: a story panel, the guardian with its aura, the Trust meter with the threshold marked, three round cards with their effect and why, Step back and what is closed', opts, async () => {
  const { t, exp, box } = await sceneGame();
  const s = box.querySelector('[data-legend-scene]');
  assert.ok(s, 'the scene is drawn');
  assert.equal(s.dataset.round, '0');
  assert.equal(s.dataset.tone, 'wary');
  assert.match(box.querySelector('.pk-head h3').textContent, /The guardian answers/);
  assert.match(box.querySelector('.pk-head h3').textContent, /Round 1 of 3/);
  assert.ok(box.querySelector('.pk-lg-aura'), 'the calm aura is drawn in code');
  assert.ok(box.querySelector('#pk-foe canvas'), 'the guardian sprite');
  assert.equal(box.querySelectorAll('.pk-lg-ally').length, 3);
  assert.match(box.querySelector('#pk-lg-beat').textContent, /Shaymin watches from inside the flowers/);
  assert.match(box.querySelector('#pk-lg-beat').textContent, /It feels wary/);
  assert.equal(box.querySelector('#pk-lg-beat').getAttribute('role'), 'status');
  const m = box.querySelector('[role="meter"]');
  assert.equal(m.getAttribute('aria-valuenow'), String(exp.enc.trust));
  assert.match(m.getAttribute('aria-label'), new RegExp(`Trust ${exp.enc.trust} of 100\\. It needs ${exp.enc.thresh} to stay`));
  assert.equal(m.querySelector('.pk-lg-mark').style.left, exp.enc.thresh + '%');
  const cards = box.querySelectorAll('.pk-lg-card');
  assert.equal(cards.length, 3);
  for (const c of cards) {
    assert.equal(c.getAttribute('data-act'), 'legend-pick');
    assert.match(c.querySelector('.pk-lg-v').textContent, /^\+\d+$/);
    assert.ok(c.querySelectorAll('.pk-lg-r').length >= 2, 'the reasons are on the card');
    assert.ok(c.getAttribute('aria-describedby') && box.querySelector('#' + c.getAttribute('aria-describedby')), 'a description for screen readers');
    assert.ok(c.parentElement.querySelector('.pk-info'), 'an (i) button for touch');
  }
  assert.ok(box.querySelector('.pk-lg-card.pk-pri'), 'the best card is marked as suggested');
  assert.equal(box.querySelector('.pk-lg-card.pk-pri').dataset.arg, t.G.Park.Legends.view(t.park(), exp).cards[0].id);
  const back = box.querySelector('[data-arg="back"]');
  assert.ok(back && !back.classList.contains('is-off'), 'Step back is always there');
  assert.ok(box.querySelector('.pk-lg-closed li[data-closed="strength"]'), 'a closed card says why');
  assert.match(box.querySelector('.pk-lg-closed li[data-closed="strength"]').textContent, /Battler/);
  assert.match(box.querySelector('#pk-guide').textContent, new RegExp(`about ${exp.enc.thresh} trust`));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the scene has notes on hover and focus (the catch scene\'s tooltip), and works from the keyboard', opts, async () => {
  const { t, exp, box } = await sceneGame('forest-virizion');
  const first = box.querySelector('.pk-lg-card');
  const key = first.dataset.note;
  assert.ok(t.ui.catchNotes[key] && t.ui.catchNotes[key].title && t.ui.catchNotes[key].preview.length >= 2);
  first.dispatchEvent(new t.w.Event('focusin', { bubbles: true }));
  first.focus();
  t.key('Tab');
  const tip = t.d.getElementById('pk-tip');
  first.dispatchEvent(new t.w.FocusEvent('focusin', { bubbles: true }));
  assert.ok(tip, 'the tooltip element exists once a note was shown');
  // the (i) button pins the note for touch
  const info = first.parentElement.querySelector('.pk-info');
  t.click(info);
  const tip2 = t.d.getElementById('pk-tip');
  assert.equal(tip2.hidden, false);
  assert.match(tip2.textContent, new RegExp(first.querySelector('b').textContent));
  assert.match(tip2.textContent, /\+\d+/);
  t.key('Escape');
  assert.equal(t.d.getElementById('pk-tip').hidden, true);
  // keyboard: a real button, pressed with the keyboard's click, plays the round
  const before = exp.enc.trust;
  first.focus();
  first.click();
  assert.equal(exp.enc.round, 1);
  assert.ok(exp.enc.trust > before);
  assert.match(box.querySelector('.pk-head h3').textContent, /Round 2 of 3/);
  assert.equal(box.querySelector('[data-legend-scene]').dataset.round, '1');
  assert.equal(box.querySelector('[role="meter"]').getAttribute('aria-valuenow'), String(exp.enc.trust));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('playing the three rounds to a win: the meter, the end card with what comes next, Continue calls the host, and the save holds the answer', opts, async () => {
  const { t, p, exp, box } = await sceneGame('lake-suicune');
  const P = t.G.Park;
  for (let i = 0; i < 3; i++) {
    const b = box.querySelector('.pk-lg-card.pk-pri') || box.querySelector('.pk-lg-card');
    assert.ok(b, 'round ' + (i + 1));
    t.click(b);
  }
  assert.equal(exp.enc.over, 'won');
  const end = box.querySelector('[data-legend-scene][data-over="won"]');
  assert.ok(end);
  assert.match(end.textContent, /It trusts you/);
  assert.match(end.textContent, /will wait at the edge of the park|will move in when you get home/);
  assert.ok(end.querySelector('[data-hab]'), 'what the home still needs');
  assert.equal(end.querySelectorAll('.pk-lg-card').length, 0, 'no more cards');
  assert.ok(end.querySelector('[role="meter"]'));
  t.click(end.querySelector('[data-act="continue"]'));
  assert.equal(t.done, 1, 'Continue calls the host');
  // what the host does next: the scene is settled into the trail
  const r = P.Legends.settle(p, exp);
  assert.deepEqual(JSON.parse(JSON.stringify(r)), { won: true, trail: 'lake-suicune' });
  assert.equal(p.legends.trails['lake-suicune'].stage, 3);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('a failed scene is gentle: the end card says it will answer again tomorrow and that nothing was lost', opts, async () => {
  const { t, exp, box } = await sceneGame('coast-lugia');
  exp.enc.thresh = 100;
  exp.enc.trust = 0;
  t.ui.mountCatch(box, () => {});
  for (let i = 0; i < 3; i++) t.click(box.querySelector('[data-arg="back"]'));
  assert.equal(exp.enc.over, 'rest');
  const end = box.querySelector('[data-legend-scene][data-over="rest"]');
  assert.match(end.textContent, /It watches you leave\. It will answer again tomorrow\./);
  assert.match(end.textContent, /Every step is kept/);
  assert.match(end.textContent, /Nothing was spent/);
  assert.ok(end.querySelector('[data-act="continue"]'));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the report of a trip tells the clues it earned and the guardian\'s answer', opts, async () => {
  const t = await game(stateAt('cold-articuno', 'gate', { fn: (p, tr) => L.start(p, tr.id) }));
  const html = t.ui.reportHtml({
    summary: ['x'], got: { berries: 0, coins: 0, rp: 0, sold: 0, mats: {}, balls: 0 }, items: {}, caught: [], waiting: [], stored: [], released: [], rescued: [], earned: [], park: { name: 'Cold Reserve Park' }, knockouts: 0,
    legend: { clues: [{ trail: 'cold-articuno', kind: 'sighting' }], trail: 'cold-articuno', met: true, won: false }
  });
  const text = h => h.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
  assert.match(html, /data-legend-clue="sighting"/);
  assert.match(text(html), /A clue for "The Frost Wing": a rare sighting/);
  assert.match(text(html), /Articuno watched you leave\. It will answer again tomorrow; nothing was lost\./);
  const won = t.ui.reportHtml({ summary: [], got: { berries: 0, coins: 0, rp: 0, sold: 0, mats: {}, balls: 0 }, items: {}, caught: [], waiting: [], stored: [], released: [], rescued: [], earned: [], park: { name: 'x' }, knockouts: 0, legend: { clues: [], trail: 'cold-articuno', met: true, won: true } });
  assert.match(text(won), /Articuno trusts you/);
  assert.ok(!/data-legend-report/.test(t.ui.reportHtml({ summary: [], got: { berries: 0, coins: 0, rp: 0, sold: 0, mats: {}, balls: 0 }, items: {}, caught: [], waiting: [], stored: [], released: [], rescued: [], earned: [], park: { name: 'x' }, knockouts: 0, legend: null })));
});

test('the profile of a guardian: a Guardian chip, Guardian presence, a note that it stays by its own choice, and no duty, team or move buttons', opts, async () => {
  const t = await game(stateAt('forest-virizion', 'habitat'));
  const g = t.park().residents.find(r => r.dex === 640);
  assert.ok(g && g.legend);
  t.ui.closeAll();
  t.ui.open('profile', g.id);
  const d = live(t);
  assert.ok(d.querySelector('[data-guardian-chip]'));
  assert.match(d.textContent, /Guardian presence/);
  assert.match(d.querySelector('[data-guardian-note]').textContent, /stays by its own choice and guards .* it does not work, go on expeditions, move to another park, evolve or have eggs, and it is never released/);
  assert.equal(d.querySelector('[data-act="duty"]'), null);
  assert.equal(d.querySelector('[data-act="team-add"]'), null);
  assert.equal(d.querySelector('[data-arg="move"]'), null);
  assert.ok(d.querySelector('[data-act="push"][data-arg="dexentry"]'), 'the Pokédex is one press away');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});
