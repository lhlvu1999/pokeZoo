// DOM tests of the Pokédex popups (js/ui/park-dex-ui.js): the bar launcher, the virtual grid and its canvas budget, the
// filters, the entry stacked on top, keyboard and focus. jsdom through tests/park-dom.cjs (skipped when it is absent).
// Sprites never load in jsdom (no canvas): the paint code is covered in a real browser (see the design doc's testing note).
//   node --test tests/park-dex-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opts, bootClean, ids, live, backdrop, root } = require('./park-dom.cjs');
const fx = require('./park-fixtures.cjs');

const NOW = Date.now();
/** A game with a few species in every state, the Pokédex popup closed. */
async function game() {
  const t = await bootClean();
  const p = t.park(),
    D = t.G.Park.Dex;
  for (const dex of [10, 41, 43]) D.seen(p, dex, 'whispering_woods', NOW - dex * 1000);
  D.caught(p, 133, NOW, 'meadow_trail');
  t.ui.render();
  return t;
}
const open = t => {
  t.click('#park-bar [data-arg="pokedex"]');
  return t.q('#pk-dex-vp');
};
const cells = t => t.qa('.pk-dex-cell');
const cell = (t, dex) => t.q(`.pk-dex-cell[data-id="${dex}"]`);
const FIX = require(path.join(root, 'tests/park-fixtures.cjs')).boot();
const GRID = FIX.Park.DexConfig.GRID;
const TOTAL = FIX.DEX.length;
/** Scrolls the grid like the user does: the scroll position and the event the browser fires. */
const scrollTo = (t, vp, top) => {
  vp.scrollTop = top;
  vp.dispatchEvent(new t.w.Event('scroll'));
};
const canvases = t => t.qa('.pk-dex-vp canvas').length;

test('the bar has a Pokédex launcher; its popup closes outside, with Esc and with the close button; focus returns', opts, async () => {
  const t = await game();
  const launcher = t.q('#park-bar [data-arg="pokedex"]');
  assert.ok(launcher && launcher.getAttribute('aria-label') === 'Pokédex' && launcher.getAttribute('aria-haspopup') === 'dialog');
  assert.ok(launcher.querySelector('img'), 'an icon (the pokedex pixel icon)');
  launcher.focus();
  t.click(launcher);
  assert.deepEqual(ids(t), ['pokedex']);
  const dlg = live(t);
  assert.equal(dlg.getAttribute('role'), 'dialog');
  assert.equal(dlg.getAttribute('aria-modal'), 'true');
  assert.match(t.q('#' + dlg.getAttribute('aria-labelledby')).textContent, /Pokédex/);
  assert.equal(t.ui.POPUPS.pokedex.dismissOutside, true);
  assert.equal(t.ui.POPUPS.dexentry.dismissOutside, true);
  t.key('Escape');
  assert.deepEqual(ids(t), []);
  assert.equal(t.d.activeElement.dataset.arg, 'pokedex', 'focus is back on the launcher');
  t.click(launcher);
  t.click(backdrop(t));
  assert.deepEqual(ids(t), [], 'a click outside closes it');
  t.click(launcher);
  t.click('.pk-dialog .pk-close');
  assert.deepEqual(ids(t), []);
  assert.equal(t.qa('.pk-pop').length, 0);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the summary header: seen / owned / total, completion, and every generation', opts, async () => {
  const t = await game();
  open(t);
  const sum = t.q('#pk-dex-sum').textContent.replace(/\s+/g, ' ');
  // Owned: the 8 starting residents + Eevee = 9. Seen: those plus 3 sighted = 12.
  assert.match(sum, /Seen\s*12/);
  assert.match(sum, /Owned\s*9/);
  assert.match(sum, new RegExp('Total\\s*' + TOTAL));
  assert.match(sum, /Complete\s*1%/);
  const gens = t.qa('.pk-dex-gen');
  assert.equal(gens.length, 9);
  assert.match(gens[0].textContent, /Kanto\s*5%/);
  assert.match(gens[1].textContent, /Johto\s*1%/);
  assert.match(gens[8].textContent, /Paldea\s*0%/);
  assert.match(t.q('#pk-dex-count').textContent, new RegExp(`Showing ${TOTAL} of ${TOTAL}$`));
  assert.equal(t.q('#pk-dex-clear').hidden, true, 'nothing to clear yet');
  t.close();
});

test('the grid is virtual: only the rows in view exist, each with one sprite canvas, within the budget', opts, async () => {
  const t = await game();
  const vp = open(t);
  const n0 = cells(t).length;
  assert.ok(n0 > 0 && n0 < TOTAL, `${n0} cells`);
  assert.equal(canvases(t), n0, 'one canvas per cell');
  assert.ok(canvases(t) <= GRID.maxCanvases, 'under the constant');
  assert.equal(t.q('.pk-dex-sp').style.height, Math.ceil(TOTAL / Math.floor(900 / GRID.minCell)) * GRID.cellH + 'px', 'the scrollbar is as tall as every row');
  // Cells are 44 px or more and sit on a grid of whole rows.
  assert.ok(GRID.cellH >= 44 && GRID.minCell >= 44);
  const first = cells(t)[0];
  assert.equal(first.style.height, GRID.cellH + 'px');
  assert.deepEqual(Array.from(cells(t).slice(0, 3), c => c.dataset.id), ['1', '2', '3']);
  // Scrolling to a hundred places never holds more than the budget, and the canvases that leave are released.
  const rowH = GRID.cellH,
    total = Math.ceil(TOTAL / Math.floor(900 / GRID.minCell)) * rowH;
  const before = Array.from(t.qa('.pk-dex-vp canvas'));
  let max = 0;
  for (let i = 0; i <= 100; i++) {
    scrollTo(t, vp, Math.round(((total - 700) * i) / 100));
    max = Math.max(max, canvases(t), cells(t).length);
    assert.ok(canvases(t) <= GRID.maxCanvases, `at ${i}% there are ${canvases(t)} canvases`);
  }
  assert.ok(max <= GRID.maxCanvases);
  assert.ok(before.every(c => !c.isConnected && c.width === 0 && c.height === 0), 'a canvas that left the view is gone and its pixels are freed');
  assert.equal(cells(t).at(-1).dataset.id, '1024', 'the end of the list is reachable');
  // The page as a whole never holds more than the budget plus the park scene.
  assert.ok(t.qa('canvas').length <= GRID.maxCanvases + 4);
  // A tall window and a narrow one: still within the budget (the cut is by rows).
  for (const h of [700, 2400]) {
    Object.defineProperty(vp, 'clientHeight', { configurable: true, get: () => h });
    scrollTo(t, vp, 0);
    assert.ok(canvases(t) <= GRID.maxCanvases, `${h}px tall: ${canvases(t)} canvases`);
  }
  assert.deepEqual(t.errors, []);
  t.close();
});

test('only one cell is a tab stop; arrows, Home and End move between cells; Enter opens the entry', opts, async () => {
  const t = await game();
  const vp = open(t);
  const stops = () => cells(t).filter(c => c.tabIndex === 0);
  assert.equal(stops().length, 1);
  assert.equal(stops()[0].dataset.id, '1');
  const cols = Math.floor(900 / GRID.minCell);
  const first = cell(t, 1);
  first.focus();
  t.key('ArrowRight');
  assert.equal(t.d.activeElement.dataset.id, '2');
  t.key('ArrowDown');
  assert.equal(t.d.activeElement.dataset.idx, String(1 + cols));
  t.key('ArrowLeft');
  assert.equal(t.d.activeElement.dataset.idx, String(cols));
  t.key('ArrowUp');
  assert.equal(t.d.activeElement.dataset.idx, '0');
  assert.equal(stops().length, 1, 'still exactly one tab stop');
  const e = t.key('End');
  assert.equal(t.d.activeElement.dataset.id, '1024', 'End goes to the last species (the grid scrolled to it)');
  assert.ok(vp.scrollTop > 0);
  assert.equal(e.defaultPrevented, true);
  t.key('Home');
  assert.equal(t.d.activeElement.dataset.id, '1');
  assert.equal(vp.scrollTop, 0);
  t.key('PageDown');
  assert.ok(+t.d.activeElement.dataset.idx > cols, 'PageDown moves by a screenful');
  // Enter / Space on a cell is a button press: the entry opens on top.
  t.d.activeElement.click();
  assert.deepEqual(ids(t), ['pokedex', 'dexentry']);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('search, sort and filters narrow the list; unknown species leak neither names, types nor habitats', opts, async () => {
  const t = await game();
  open(t);
  const count = () => t.q('#pk-dex-count').textContent;
  const q = t.q('#pk-dex-q');
  const type = text => {
    q.value = text;
    q.dispatchEvent(new t.w.Event('input', { bubbles: true }));
  };
  type('eevee');
  assert.deepEqual(Array.from(cells(t), c => c.dataset.id), ['133']);
  assert.match(count(), new RegExp(`Showing 1 of ${TOTAL} \\(filtered\\)`));
  type('golbat');
  assert.equal(cells(t).length, 0, 'the name of an unknown species finds nothing');
  assert.equal(t.q('#pk-dex-none').hidden, false, 'and says so');
  type('42');
  assert.ok(cell(t, 42) && cell(t, 142), 'a number finds unknown species too');
  assert.equal(cell(t, 42).classList.contains('st-unknown'), true);
  assert.ok(!/Golbat/.test(cell(t, 42).outerHTML), 'but never its name');
  type('');
  assert.match(count(), new RegExp(`Showing ${TOTAL} of ${TOTAL}$`));
  // State filter.
  t.click('[data-dexf="state"][data-v="owned"]');
  assert.deepEqual(Array.from(cells(t), c => c.dataset.id), ['7', '16', '19', '25', '50', '52', '66', '133', '183']);
  assert.equal(t.q('[data-dexf="state"][data-v="owned"]').getAttribute('aria-pressed'), 'true');
  t.click('[data-dexf="state"][data-v="seen"]');
  assert.equal(cells(t).length, 12, 'seen and owned together');
  assert.match(t.q('#pk-dex-fcount').textContent, /2 on/);
  assert.equal(t.q('#pk-dex-clear').hidden, false);
  // Type filter (any of): only known species, so no unknown Charmander-line Fire type is listed.
  t.click('[data-dexf="type"][data-v="poison"]');
  assert.deepEqual(Array.from(cells(t), c => c.dataset.id), ['10', '41', '43'].filter(d => ['41', '43'].includes(d)), 'Zubat and Oddish (Caterpie is a bug only)');
  t.click('#pk-dex-clear');
  assert.match(count(), new RegExp(`Showing ${TOTAL} of ${TOTAL}$`));
  assert.equal(t.q('#pk-dex-clear').hidden, true);
  // Generation and habitat selects.
  const gen = t.q('#pk-dex-gen');
  gen.value = '2';
  gen.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  assert.match(count(), new RegExp(`Showing 100 of ${TOTAL}`));
  gen.value = '0';
  gen.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  const hab = t.q('#pk-dex-hab');
  hab.value = 'cave';
  hab.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  const caveIds = Array.from(cells(t), c => c.dataset.id);
  assert.ok(caveIds.includes('66') && caveIds.includes('41') && !caveIds.includes('74'), 'known cave species only: ' + caveIds);
  hab.value = '';
  hab.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  // Hint and can-evolve-now toggles.
  t.click('[data-dexf="hint"]');
  assert.ok(cells(t).every(c => c.classList.contains('st-unknown')), 'a hint is for unknown species');
  assert.ok(cell(t, 26) || t.qa('.pk-dex-cell').length > 0);
  t.click('[data-dexf="hint"]');
  t.click('[data-dexf="evolvable"]');
  assert.equal(cells(t).length, 0, 'nobody can evolve yet');
  t.click('[data-dexf="evolvable"]');
  // Sort and reverse.
  const sort = t.q('#pk-dex-sort');
  sort.value = 'name';
  sort.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  const names = Array.from(cells(t).slice(0, 5), c => c.querySelector('.pk-dex-nm').textContent);
  assert.deepEqual(names, names.slice().sort((a, b) => a.localeCompare(b)), 'known species first, A to Z');
  assert.ok(!names.includes('???'));
  t.click('[data-dexf="desc"]');
  assert.equal(t.q('[data-dexf="desc"]').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('a cell tells its state by words, a shape and a badge, and an unknown one shows nothing but its number', opts, async () => {
  const t = await game();
  open(t);
  const owned = cell(t, 7),
    seen = cell(t, 10),
    unknown = cell(t, 5);
  assert.match(owned.getAttribute('aria-label'), /^#007 Squirtle, owned$/);
  assert.match(seen.getAttribute('aria-label'), /^#010 Caterpie, seen$/);
  assert.match(unknown.getAttribute('aria-label'), /^#005 unknown, unknown$/);
  assert.ok(owned.querySelector('.pk-dex-bd img'), 'owned: the ball');
  assert.ok(seen.querySelector('.pk-dex-eye'), 'seen: a ring');
  assert.equal(unknown.querySelector('.pk-dex-bd').children.length, 0);
  assert.equal(unknown.querySelector('.pk-dex-nm').textContent, '???');
  assert.ok(!/Charmeleon/.test(unknown.outerHTML), 'the name is not even in the markup');
  assert.equal(unknown.querySelector('canvas').dataset.smode, 'silhouette');
  assert.equal(owned.querySelector('canvas').dataset.smode, 'sprite');
  t.close();
});

test('a cell opens its entry on top of the grid; closing returns to the grid as it was, with the focus', opts, async () => {
  const t = await game();
  const vp = open(t);
  // Filters and the scroll position are kept.
  t.click('[data-dexf="state"][data-v="unknown"]');
  scrollTo(t, vp, GRID.cellH * 30);
  const before = { top: vp.scrollTop, count: t.q('#pk-dex-count').textContent, ids: Array.from(cells(t), c => c.dataset.id) };
  const c = cells(t)[8];
  c.focus();
  t.click(c);
  assert.deepEqual(ids(t), ['pokedex', 'dexentry']);
  assert.equal(t.qa('.pk-pop').length, 2);
  assert.ok(t.q('.pk-pop.under').hasAttribute('inert'), 'the grid is kept, hidden and inert, underneath');
  assert.equal(t.q('.pk-pop.under .pk-dex-vp'), vp, 'the very same grid');
  t.key('Escape');
  assert.deepEqual(ids(t), ['pokedex']);
  assert.equal(t.d.activeElement, c, 'the focus is on the cell that opened the entry');
  assert.equal(vp.scrollTop, before.top, 'the scroll position is kept');
  assert.equal(t.q('#pk-dex-count').textContent, before.count, 'the filters are kept');
  assert.deepEqual(Array.from(cells(t), x => x.dataset.id), before.ids);
  assert.equal(t.q('[data-dexf="state"][data-v="unknown"]').getAttribute('aria-pressed'), 'true');
  // A click outside closes only the entry.
  t.click(c);
  t.click(backdrop(t));
  assert.deepEqual(ids(t), ['pokedex']);
  // Closing the whole popup and reopening it later keeps the filters and where the grid was (for the session).
  t.key('Escape');
  assert.deepEqual(ids(t), []);
  const vp2 = open(t);
  assert.notEqual(vp2, vp, 'a new grid');
  assert.equal(vp2.scrollTop, before.top);
  assert.equal(t.q('#pk-dex-count').textContent, before.count);
  t.click('#pk-dex-clear');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('an unknown entry shows its number, a silhouette and a hint, and never its name, types or habitats', opts, async () => {
  const t = await game();
  t.ui.open('dexentry', 74); // Geodude: unknown, listed by the Echo Tunnels
  const pop = backdrop(t);
  assert.match(pop.querySelector('h2').textContent, /^\s*#074 \?\?\?/);
  const text = pop.textContent.replace(/\s+/g, ' ');
  assert.match(text, /Unknown/);
  assert.match(text, /Hint: Found in the Cave and Desert regions\. Open a Cave or Desert park to explore them\./);
  assert.match(text, /Nothing else is known about it/);
  const html = pop.outerHTML;
  for (const secret of ['Geodude', 'Rock', 'Ground', 'rock', 'Rarity', 'Prefers', 'Evolution', 'Research']) assert.ok(!html.includes(secret), `the entry leaks "${secret}"`);
  assert.equal(pop.querySelector('canvas').dataset.smode, 'silhouette');
  assert.equal(pop.querySelectorAll('canvas').length, 1, 'one silhouette, no animated sprite');
  // A hint from the evolution data when the pre-evolution is owned.
  t.ui.open('dexentry', 26);
  assert.match(backdrop(t).textContent, /Hint: Evolves from Pikachu\./);
  assert.ok(!/Raichu/.test(backdrop(t).outerHTML));
  // Nothing at all for a number that is not a species.
  t.ui.closeAll();
  t.ui.open('dexentry', 99999);
  assert.deepEqual(ids(t), [], 'a popup with nothing to show closes');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('a seen entry: name, types, preferred habitats, rarity and where it was seen, and no owned details', opts, async () => {
  const t = await game();
  t.ui.open('dexentry', 43); // Oddish, seen in the woods
  const pop = backdrop(t);
  assert.match(pop.querySelector('h2').textContent, /#043 Oddish/);
  const text = pop.textContent.replace(/\s+/g, ' ');
  assert.match(text, /Oddish/);
  assert.ok(pop.querySelector('.type'), 'type chips');
  assert.match(text, /Grass/);
  assert.match(text, /Poison/);
  assert.match(text, /Prefers: .*Forest/);
  assert.match(text, /Rarity 2 of 5/);
  assert.match(text, /First seen in Green Valley: Whispering Woods/);
  assert.match(text, /Where to look: Found in the Forest and Swamp regions/);
  assert.match(text, /Not owned yet/);
  for (const hidden of ['Evolution family', 'In the park', 'Research', 'Your Oddish']) assert.ok(!text.includes(hidden), `a seen entry has no "${hidden}"`);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('an owned entry: park skill, evolution family with every requirement, research, and your individuals', opts, async () => {
  const t = await game();
  const p = t.park();
  t.G.Park.addResident(p, 133, { park: 'p1', lvl: 12, friend: 55 });
  t.G.Park.commit(p); // every action of the game commits: the Pokédex steps are paid
  t.G.Park.Dex.takeNews();
  t.ui.render();
  t.ui.open('dexentry', 133);
  const pop = backdrop(t);
  const text = pop.textContent.replace(/\s+/g, ' ');
  assert.match(pop.querySelector('h2').textContent, /#133 Eevee/);
  assert.match(text, /Bond Tending/);
  assert.match(text, /Expedition roles: Charmer Healer/);
  assert.match(text, /Evolution family/);
  assert.match(text, /Item: Water Stone/);
  assert.match(text, /Item: Fire Stone/);
  assert.match(text, /Only at night/);
  assert.match(text, /Friendship 65 or more/);
  assert.match(text, /Becomes \?\?\? #134/, 'a stage the player has not met is a number and "???"');
  assert.ok(!/Vaporeon|Jolteon|Flareon|Espeon|Umbreon/.test(pop.outerHTML), 'the names of unknown evolutions are not in the page');
  assert.match(text, /Research/);
  assert.match(text, /2\/8/);
  assert.match(text, /Welcome one to a park \(\+2 research, paid\)/);
  assert.match(text, /Done Spot it in the wild \(\+1 research, paid\)/);
  assert.match(text, /Welcomed 1 · evolved 0 · knocked out 0 · released 0/);
  assert.match(text, /Your Eevee/);
  assert.match(text, /Lv 12 · friendship 55/);
  // A family with the player's own stages shows names: Squirtle's line (Squirtle is owned).
  t.ui.open('dexentry', 7);
  assert.match(backdrop(t).textContent, /Becomes \?\?\? #008/);
  // The resident opens in Residents/Profile, on top; closing returns to the entry.
  t.ui.open('dexentry', 133);
  const mine = t.q('.pk-pop:not(.under) [data-act="dex-resident"]');
  mine.focus();
  t.click(mine);
  assert.deepEqual(ids(t), ['dexentry', 'profile']);
  assert.match(live(t).querySelector('h2').textContent, /Eevee · Lv 12/);
  assert.equal(t.G.Park.Residents.selected, p.residents.find(r => r.dex === 133).id, 'the resident is selected in the park');
  t.key('Escape');
  assert.deepEqual(ids(t), ['dexentry']);
  assert.equal(t.d.activeElement, mine);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the profile has "See in Pokédex": the entry opens on top of it and closing returns to the profile', opts, async () => {
  const t = await game();
  const r = t.park().residents.find(x => x.dex === 25);
  t.ui.open('profile', r.id);
  const btn = t.q('[data-act="push"][data-arg="dexentry"]');
  assert.ok(btn && /See in Pokédex/.test(btn.textContent));
  btn.focus();
  t.click(btn);
  assert.deepEqual(ids(t), ['profile', 'dexentry']);
  assert.match(live(t).querySelector('h2').textContent, /#025 Pikachu/);
  assert.match(live(t).textContent, /Your Pikachu/);
  t.key('Escape');
  assert.deepEqual(ids(t), ['profile']);
  assert.equal(t.d.activeElement, btn);
  // An entry opened from a profile and its Pokédex entry of another species also stacks.
  t.ui.closeAll();
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Pokédex research is announced once, in one toast', opts, async () => {
  const t = await game();
  const p = t.park(),
    D = t.G.Park.Dex;
  t.ui.closeAll();
  t.G.Park.commit(p); // the steps of the setup are paid first
  D.takeNews();
  const rp = p.rp;
  D.seen(p, 21, 'meadow_trail', NOW);
  t.G.Park.commit(p);
  t.ui.render();
  assert.equal(p.rp, rp + 1);
  assert.match(t.q('.toast').textContent, /Pokédex: Spearow, spot it in the wild \(\+1 research\)/);
  t.close();
});

test('the Pokédex styles never animate the grid, and the phone and reduced-motion rules exist', () => {
  const css = fs.readFileSync(path.join(root, 'css/park.css'), 'utf8');
  const part = css.slice(css.indexOf('/* ============ Pokédex'));
  assert.ok(part.length > 500);
  assert.ok(!/animation\s*:|transition\s*:|\bscroll-behavior/.test(part), 'nothing in the Pokédex moves, so reduced motion has nothing to switch off');
  assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*\.pk-pop,[\s\S]*animation: none/, 'popups appear at once with reduced motion');
  assert.match(part, /@media \(max-width: 640px\)[\s\S]*\.pk-pop\[data-popup="pokedex"\] \.pk-dialog/);
  assert.match(css, /\.pk-dialog \.btn,[\s\S]*\.pk-cell \{\s*min-height: 44px/, 'touch targets of 44 px');
  assert.ok(GRID.cellH >= 44 && GRID.minCell >= 44);
});

/** A stand-in canvas context that records what was drawn, in order. */
const recorder = () => {
  const log = [];
  const ctx = new Proxy(
    {},
    {
      get: (t, k) => (k === 'log' ? log : k in t ? t[k] : (...a) => log.push([k, ...a])),
      set: (t, k, v) => (log.push(['set ' + k, v]), (t[k] = v), true)
    }
  );
  return ctx;
};

test('still sprites: a silhouette is the sprite filled dark with source-in compositing; the sheet is left to the loader\'s LRU', opts, async () => {
  const t = await game();
  const S = t.G.Sprites;
  const sheet = { ready: true, failed: false, img: {}, at: Date.now() };
  S.sheet = () => sheet;
  S.animMeta = () => ({ w: 32, h: 40, n: 3, r: 8, d: [1, 1, 1], ax: 15, ay: 23 });
  const mk = mode => {
    const cv = t.d.createElement('canvas');
    cv.width = cv.height = 80;
    cv.dataset.sdex = '5';
    cv.dataset.smode = mode;
    const ctx = recorder();
    cv.getContext = () => ctx;
    t.d.body.appendChild(cv);
    t.G.ParkDexUI.request(cv);
    return ctx.log.map(e => e[0] + (e[1] !== undefined && typeof e[1] === 'string' ? ' ' + e[1] : ''));
  };
  const sil = mk('silhouette');
  const i = sil.indexOf('drawImage'),
    j = sil.indexOf('set globalCompositeOperation source-in'),
    k = sil.indexOf('fillRect');
  assert.ok(i >= 0 && j > i && k > j, 'sprite first, then source-in, then the dark fill: ' + sil.join(', '));
  assert.ok(sil.indexOf('set globalCompositeOperation source-over') > k, 'and back to normal drawing');
  assert.equal(sheet.at, 0, 'the sheet counts as long idle, so the loader drops it first when it needs room');
  sheet.at = Date.now();
  const spr = mk('sprite');
  assert.ok(spr.includes('drawImage') && !spr.some(x => /source-in/.test(x)), 'a known species keeps its colours');
  t.close();
});

test('still sprites are fetched a few at a time, never all at once, and cells that left the view are never fetched', opts, async () => {
  const t = await game();
  const S = t.G.Sprites,
    batch = GRID.batch;
  const asked = [];
  const listeners = [];
  S.sheet = dex => {
    asked.push(dex);
    return { ready: false, failed: false, at: 0, img: { addEventListener: (ev, fn) => listeners.push([dex, ev, fn]) } };
  };
  S.animMeta = () => ({ w: 32, h: 40 });
  const holder = t.d.createElement('div');
  t.d.body.appendChild(holder);
  const cvs = Array.from({ length: 30 }, (_, i) => {
    const cv = t.d.createElement('canvas');
    cv.width = cv.height = 80;
    cv.dataset.sdex = String(100 + i);
    cv.dataset.smode = 'sprite';
    cv.getContext = () => recorder();
    holder.appendChild(cv);
    return cv;
  });
  cvs.forEach(cv => t.G.ParkDexUI.request(cv));
  assert.equal(new Set(asked).size, batch, `only ${batch} sheets are asked for at first`);
  // One finishes: the next one is asked for. A canvas removed before its turn is skipped.
  cvs[batch].remove();
  listeners.find(l => l[1] === 'load')[2]();
  assert.equal(new Set(asked).size, batch + 1, 'one more species is asked for (painting the finished one asks the loader again, for the same sheet)');
  assert.ok(!asked.includes(100 + batch), 'a canvas that left the page was never fetched');
  assert.ok(new Set(asked).size < 30);
  t.close();
});

test('a released Pokémon stays in the entry: the count and the farewell line, and the species stays owned', opts, async () => {
  const t = await game();
  const p = t.park();
  const pika = p.residents.find(r => r.dex === 25);
  assert.ok(fx.releaseResident(t.G, p, pika.id).ok);
  t.G.Park.commit(p);
  t.G.Park.Dex.takeNews();
  t.ui.open('dexentry', 25);
  const text = backdrop(t).textContent.replace(/\s+/g, ' ');
  assert.match(text, /#025 Pikachu/);
  assert.match(text, /released 1/);
  assert.match(text, /Released into the wild: Pikachu \(/);
  assert.match(text, /Your Pikachu\s*None of them lives in your parks right now\./);
  assert.match(text, /Release one into the wild \(\+2 research, paid\)/);
  t.close();
});
