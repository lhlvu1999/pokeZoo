// The Research Lab and the research tree in the park page (js/ui/park-research-ui.js): the Research Lab card of the Park popup and of Land and
// buildings, the Research popup (four branches, locked / available / researched nodes with the reason), the confirm step with the effect preview,
// the Lab upgrade, the "research available" alert, the seven launchers of the bar, the links from Evolve and the Workshop, keyboard and outside
// clicks. jsdom through tests/park-dom.cjs (skipped when it is absent); layout and looks are checked in a browser by tools/smoke_park.js.
//   node --test tests/park-research-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opts, bootClean, ids, live, backdrop, alerts, press, root } = require('./park-dom.cjs');

// Prices and the scale come from the config (research-config.js, RP_MUL), so these tests do not depend on the multiplier.
const RCfg = require('./park-fixtures.cjs').boot().Park.ResearchConfig;
const price = id => RCfg.BY_ID[id].price.rp;
const labUp = lv => RCfg.LAB.levels[lv].up.rp;
const ALL_RP = RCfg.TOTAL.rp + labUp(2) + labUp(3);

/** A clean park game (rank 5, rich, size 3 so there is land) with the Lab built when `lab` is true. */
async function game(lab = true, rp = ALL_RP) {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  const p = t.park();
  Object.assign(p, { rep: 100, coins: 5000, rp });
  p.parks[0].size = 3;
  if (lab) assert.ok(t.G.Park.Habitats.build(p, p.parks[0], 'research_lab').ok);
  t.ui.render();
  return t;
}
const R = t => t.G.Park.Research;
const openPark = t => t.click('#park-bar [data-arg="park"]');
const node = (t, id) => t.q(`[data-node="${id}"]`);
const openResearch = t => {
  openPark(t);
  t.click('[data-lab-card] [data-arg="research"]');
};

test('the bar keeps seven launchers: the tree adds none', opts, async () => {
  const t = await game();
  assert.deepEqual(t.qa('#park-bar-tabs .pk-btab').map(b => b.dataset.arg || b.dataset.act), ['park', 'residents', 'expedition', 'evolve', 'pokedex', 'bag', 'edit-toggle']);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the Park popup has a Research Lab card: how to build one before, its level and the way to the tree after', opts, async () => {
  const t = await game(false);
  openPark(t);
  let card = t.q('[data-lab-card]');
  assert.equal(card.dataset.labCard, 'none');
  assert.match(card.textContent, /Research Lab/);
  assert.match(card.textContent, /rank 3/);
  assert.match(card.textContent, /240 coins/);
  assert.ok(card.querySelector('[data-act="goto"][data-arg="land"]'), 'the way to Land and buildings');
  assert.equal(card.querySelector('[data-arg="research"]'), null, 'no tree without a Lab');
  assert.ok(t.G.Park.Habitats.build(t.park(), t.park().parks[0], 'research_lab').ok);
  t.ui.render();
  card = t.q('[data-lab-card]');
  assert.equal(card.dataset.labCard, 'built');
  assert.match(card.textContent, /level 1/);
  assert.match(card.textContent, /0\/19 researched/);
  assert.match(card.textContent, /opens tier 1/);
  assert.match(card.querySelector('[data-arg="research"]').textContent, /Open research/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('Land and buildings lists the Lab with its price, builds it through the game rule, and then shows the Lab card with the way to the tree', opts, async () => {
  const t = await game(false);
  const p = t.park();
  openPark(t);
  t.click('[data-act="goto"][data-arg="land"]');
  const btn = () => t.q('[data-act="build"][data-arg="research_lab"]');
  assert.ok(btn(), 'a build button for the Lab');
  assert.match(btn().textContent, /Research Lab \(240 coins\)/);
  assert.equal(btn().disabled, false);
  const coins = p.coins;
  t.click(btn());
  assert.ok(p.parks[0].buildings.includes('research_lab'));
  assert.equal(coins - p.coins, 240);
  assert.equal(p.parks[0].lab, 1);
  assert.equal(btn(), null, 'built: the button is gone');
  const card = t.q('[data-lab-land]');
  assert.ok(card, 'the Lab card');
  assert.match(card.textContent, /level 1\/3/);
  assert.match(card.textContent, /1 coin a day/);
  t.click(card.querySelector('[data-arg="research"]'));
  assert.deepEqual(ids(t), ['land', 'research']);
  assert.match(live(t).querySelector('h2').textContent, /Research/);
  // a low rank says why
  p.rep = 10;
  p.parks[0].buildings = [];
  p.parks[0].lab = 0;
  t.ui.closeAll();
  t.ui.render();
  openPark(t);
  t.click('[data-act="goto"][data-arg="land"]');
  assert.equal(btn().disabled, true);
  assert.match(btn().textContent, /Needs reputation rank 3/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the Research popup: strip, the four branches with nodes grouped by tier, states with reasons (researched, available, locked)', opts, async () => {
  const rp0 = price('hab_space') + price('fld_route') + 20;
  const t = await game(true, rp0);
  openResearch(t);
  assert.deepEqual(ids(t), ['park', 'research'], 'stacked on the Park popup');
  assert.equal(t.qa('[data-branch]').length, 4);
  assert.deepEqual(t.qa('[data-branch]').map(b => b.dataset.branch), ['habitat', 'field', 'care', 'ops']);
  assert.equal(t.qa('[data-node]').length, 19);
  const strip = live(t).querySelector('.pk-strip').textContent;
  assert.match(strip, new RegExp('Research' + rp0));
  assert.match(strip, /Lablevel 1/);
  assert.match(strip, /Openstier 1/);
  // tier 1: available; tier 2: locked by the Lab level (and a prerequisite)
  const space = node(t, 'hab_space');
  assert.equal(space.dataset.state, 'open');
  assert.match(space.textContent, /\+1 space in every park/);
  assert.match(space.textContent, new RegExp(price('hab_space') + ' research'));
  assert.equal(space.querySelector('[data-act="research-pick"]').disabled, false);
  const comfort = node(t, 'hab_comfort');
  assert.equal(comfort.dataset.state, 'locked');
  assert.match(comfort.querySelector('[data-why-locked]').textContent, /Needs Research Lab level 2/);
  assert.match(comfort.querySelector('[data-why-locked]').textContent, /Needs Space planning first/);
  assert.equal(comfort.querySelector('[data-act="research-pick"]'), null, 'a locked node has no button');
  assert.match(node(t, 'hab_climate').textContent, /level 3/);
  // one researched
  R(t).buy(t.park(), 'hab_space');
  t.ui.render();
  assert.equal(node(t, 'hab_space').dataset.state, 'bought');
  assert.match(node(t, 'hab_space').textContent, /Researched/);
  assert.equal(node(t, 'hab_space').querySelector('[data-act="research-pick"]'), null);
  assert.match(t.q('[data-branch="habitat"] [data-branch-count]').textContent, /1\/4/);
  assert.match(t.q('[data-research-totals]').textContent, /\+1 space/);
  // a node that costs more than the player has is shown with the reason and a disabled button
  t.park().rp = price('fld_route') - 3;
  t.ui.render();
  const poor = node(t, 'fld_route');
  assert.equal(poor.dataset.state, 'open');
  assert.equal(poor.querySelector('[data-act="research-pick"]').disabled, true);
  assert.match(poor.querySelector('[data-why-short]').textContent, new RegExp(`Needs ${price('fld_route')} research; you have ${price('fld_route') - 3}\\.`));
  assert.ok(t.q('details[data-research-help] summary').textContent.includes('How research works'));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('without a Lab the popup says how to get one and no node can be bought', opts, async () => {
  const t = await game(false);
  t.ui.open('research');
  assert.ok(t.q('[data-lab-none]'));
  assert.match(t.q('[data-lab-none]').textContent, /No Research Lab yet/);
  assert.match(node(t, 'hab_space').querySelector('[data-why-locked]').textContent, /Build a Research Lab first/);
  assert.equal(t.qa('[data-act="research-pick"]').length, 0);
  assert.ok(!alerts(t).includes('research'), 'nothing to buy: no alert');
});

test('the buy flow: a node opens a confirm step with the effect before and after, Cancel changes nothing, Confirm pays once and the node is researched', opts, async () => {
  const medic = price('care_medic');
  const t = await game(true, medic + 14);
  const p = t.park();
  openResearch(t);
  t.click(node(t, 'care_medic').querySelector('[data-act="research-pick"]'));
  assert.deepEqual(ids(t), ['park', 'research', 'researchbuy']);
  const dlg = live(t);
  assert.match(dlg.querySelector('h2').textContent, /Research: Status treatment/);
  assert.match(dlg.querySelector('[data-preview]').textContent, /Medicine \+2 stamina: none now, \+2 stamina after/);
  assert.match(dlg.textContent, /14 research left/, 'what is left after the price');
  assert.match(dlg.textContent, /cannot be undone or refunded/);
  // Cancel: only the confirm step closes, nothing is charged
  t.click(dlg.querySelector('[data-act="popup-close"]'));
  assert.deepEqual(ids(t), ['park', 'research']);
  assert.equal(p.rp, medic + 14);
  assert.equal(R(t).isBought(p, 'care_medic'), false);
  // Esc closes it too, and a press on the backdrop
  t.click(node(t, 'care_medic').querySelector('[data-act="research-pick"]'));
  t.key('Escape');
  assert.deepEqual(ids(t), ['park', 'research']);
  t.click(node(t, 'care_medic').querySelector('[data-act="research-pick"]'));
  const bd = backdrop(t);
  press(t, bd);
  bd.click();
  assert.deepEqual(ids(t), ['park', 'research'], 'outside closes the confirm step');
  // Confirm
  t.click(node(t, 'care_medic').querySelector('[data-act="research-pick"]'));
  t.click('[data-act="research-buy"][data-arg="care_medic"]');
  assert.deepEqual(ids(t), ['park', 'research'], 'back on the tree');
  assert.equal(p.rp, 14);
  assert.equal(R(t).isBought(p, 'care_medic'), true);
  assert.equal(node(t, 'care_medic').dataset.state, 'bought');
  assert.ok(t.toasts.some(s => /Researched Status treatment/.test(s)), t.toasts.join('|'));
  assert.ok(t.park().rev > 0);
  // the next node of the line is open now only with the Lab level: still locked for the level
  assert.equal(node(t, 'care_medic2').dataset.state, 'locked');
  // a second confirm of the same node (a stale button) charges nothing
  const again = R(t).buy(p, 'care_medic');
  assert.equal(again.ok, false);
  assert.equal(p.rp, 14);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('a node that cannot be bought has no confirm step: the press says why', opts, async () => {
  const t = await game(true, price('hab_space') - 4);
  openResearch(t);
  assert.equal(node(t, 'hab_space').querySelector('[data-act="research-pick"]').disabled, true);
  // a stale press (the button was enabled when drawn) is refused with a toast and opens nothing
  const b = node(t, 'hab_space').querySelector('[data-act="research-pick"]');
  b.disabled = false;
  b.click();
  assert.deepEqual(ids(t), ['park', 'research']);
  assert.ok(t.toasts.some(s => new RegExp(`Needs ${price('hab_space')} research`).test(s)));
});

test('the Lab upgrade: the card shows what level 2 opens and costs; the press pays coins and research and opens the next tier', opts, async () => {
  const t = await game(true, labUp(2) + 25);
  const p = t.park();
  openResearch(t);
  const card = t.q('[data-lab-upgrade]');
  assert.match(card.textContent, /Upgrade the Research Lab/);
  assert.match(card.textContent, /Level 2 opens tier 2/);
  assert.match(card.textContent, /200 coins/);
  assert.match(card.textContent, new RegExp(labUp(2) + ' research'));
  const btn = card.querySelector('[data-act="lab-upgrade"]');
  assert.equal(btn.disabled, false);
  assert.match(node(t, 'hab_comfort').textContent, /Research Lab level 2/);
  const coins = p.coins;
  t.click(btn);
  assert.equal(p.parks[0].lab, 2);
  assert.equal(coins - p.coins, 200);
  assert.equal(p.rp, 25);
  assert.match(t.q('[data-lab-upgrade]').textContent, /level 2\/3/);
  assert.doesNotMatch(node(t, 'hab_comfort').querySelector('[data-why-locked]').textContent, /Lab level/);
  assert.match(node(t, 'hab_comfort').textContent, /Needs Space planning first/, 'only the prerequisite is left');
  // too poor: the button is off with the reasons
  p.coins = 10;
  t.ui.render();
  const off = t.q('[data-lab-upgrade] [data-act="lab-upgrade"]');
  assert.equal(off.disabled, true);
  assert.match(t.q('[data-why-upgrade]').textContent, /Needs 420 coins/, 'coins are not scaled');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the alert badge: "research available" when a node can be bought and was not seen, gone after looking, back when a new one becomes affordable', opts, async () => {
  const t = await game(true, 0);
  assert.ok(!alerts(t).includes('research'), 'no research: no alert');
  t.park().rp = price('hab_space');
  t.ui.render();
  assert.ok(alerts(t).includes('research'));
  const a = () => t.q('#park-bar [data-alert="research"]');
  assert.match(a().textContent, /research available/);
  assert.equal(a().querySelector('b').textContent, String(R(t).summary(t.park()).canBuyNow.length));
  assert.equal(t.qa('#park-bar-tabs .pk-btab').length, 7, 'still seven launchers');
  t.click(a());
  assert.deepEqual(ids(t), ['research']);
  t.ui.closeAll();
  t.ui.render();
  assert.ok(!alerts(t).includes('research'), 'looked at: nothing new');
  // a Lab level opens tier 2 and the player can afford a new node: the badge comes back
  const p = t.park();
  p.parks[0].lab = 2;
  R(t).buy(p, 'hab_space');
  p.rp = price('hab_comfort');
  p.coins = 500;
  t.ui.render();
  assert.ok(alerts(t).includes('research'), 'new nodes can be bought');
  assert.match(a().getAttribute('aria-label'), /can be bought now/);
  // research spent elsewhere and earned again: the nodes that could not be bought are announced again
  t.click(a());
  t.ui.closeAll();
  t.ui.render();
  assert.ok(!alerts(t).includes('research'));
  p.rp = 0;
  t.ui.render();
  assert.ok(!alerts(t).includes('research'));
  p.rp = price('hab_comfort');
  t.ui.render();
  assert.ok(alerts(t).includes('research'), 'announced again once it can be bought again');
});

test('Evolve and the Workshop have a way to the research tree, stacked so Back returns', opts, async () => {
  const t = await game(true, 10);
  t.click('#park-bar [data-arg="evolve"]');
  const link = t.q('[data-act="push"][data-arg="research"]');
  assert.ok(link, 'Evolve links to the tree');
  assert.match(link.textContent, /Research tree/);
  t.click(link);
  assert.deepEqual(ids(t), ['evolve', 'research']);
  t.click('[data-act="popup-close"]');
  assert.deepEqual(ids(t), ['evolve']);
  t.click('[data-act="goto"][data-arg="workshop"]');
  const w = t.q('[data-act="push"][data-arg="research"]');
  assert.ok(w, 'the Workshop links to the tree');
  t.click(w);
  assert.deepEqual(ids(t), ['workshop', 'research']);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('keyboard: Esc closes the tree, every control is a real button with a name', opts, async () => {
  const t = await game(true, 20);
  openResearch(t);
  const dlg = live(t);
  assert.equal(dlg.getAttribute('role'), 'dialog');
  for (const b of dlg.querySelectorAll('button')) assert.ok((b.textContent || b.getAttribute('aria-label') || '').trim().length > 0, 'a name: ' + b.outerHTML.slice(0, 80));
  t.key('Escape');
  assert.deepEqual(ids(t), ['park']);
  t.key('Escape');
  assert.deepEqual(ids(t), []);
});

test('the phone layout and reduced motion: the buttons are 44 px, nothing in the tree animates', opts, async () => {
  const css = fs.readFileSync(path.join(root, 'css/park.css'), 'utf8');
  const part = css.slice(css.indexOf('The research tree (js/ui/park-research-ui.js)'));
  assert.match(part, /\.pk-rnode \.pk-actions \.btn\s*\{\s*min-height: 44px/);
  assert.doesNotMatch(part, /animation|transition|@keyframes/, 'no motion to reduce');
  assert.doesNotMatch(part, /position:\s*fixed|width:\s*\d{3,}px/, 'no fixed widths that could overflow a phone');
});

test('the four branch icons are code-drawn 12 x 12 glyphs until delivered, and every branch card shows its icon', opts, async () => {
  const t = await game(true, 20);
  const RC = t.G.Park.ResearchConfig;
  for (const b of RC.BRANCHES) {
    const g = t.G.Icons.UI[b.icon];
    assert.ok(g, b.icon + ' is registered');
    assert.equal(g.rows.length, 12);
    assert.ok(g.rows.every(r => r.length === 12), b.icon + ' rows are 12 wide');
  }
  openResearch(t);
  for (const b of RC.BRANCHES) assert.ok(t.q(`[data-branch="${b.id}"] h3 img`), `${b.id} shows its icon`);
});
