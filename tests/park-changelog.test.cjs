// The park's own news (js/park/changelog.js) and its card in the Account popup.
//   node --test tests/park-changelog.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opts, bootClean, live } = require('./park-dom.cjs');

const src = fs.readFileSync(path.join(__dirname, '..', 'js/park/changelog.js'), 'utf8');
const G = { Park: {} };
new Function('G', src)(G);
const L = G.Park.Changelog;

test('the park changelog: newest date first, every entry a title and at least one line in English, no markup, no Spanish', () => {
  assert.ok(Array.isArray(L) && L.length >= 8, 'a milestone each since the first park');
  let prev = '9999';
  for (const e of L) {
    assert.match(e.d, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(e.d <= prev, 'newest first: ' + e.d);
    prev = e.d;
    assert.ok(e.title && e.title.length > 5);
    const lines = [...(e.new || []), ...(e.chg || []), ...(e.fix || [])];
    assert.ok(lines.length >= 1, e.title);
    for (const l of lines) {
      assert.ok(l.length > 30 && l.length < 900, l);
      assert.doesNotMatch(l, /[<>]|[áíóúñ¿¡]/, 'plain English text: ' + l);
    }
  }
  assert.equal(L[L.length - 1].d, '2026-11-03', 'it starts with the first park');
});

test('every milestone of the park since the first slice has an entry', () => {
  const titles = L.map(e => e.title).join(' | ');
  for (const w of ['Buildings', 'Trainer card', 'staff', 'partner', 'Legendary', 'Research', 'requests', 'Shiny', 'Nursery', 'first park']) assert.match(titles, new RegExp(w, 'i'), w);
  const text = JSON.stringify(L);
  for (const w of ['Training Yard', 'Workshop', 'Conservation Office', 'Trade Station', 'Welcome Center', 'Feebas', 'Kubfu', 'recoil']) assert.match(text, new RegExp(w), w);
});

test('the Account popup has the What\'s new card: the newest entry open, the others folded, text escaped', opts, async () => {
  const t = await bootClean();
  t.ui.closeAll();
  t.ui.open('status');
  const d = live(t);
  const card = d.querySelector('[data-park-news]');
  assert.ok(card);
  const ds = [...card.querySelectorAll('details')];
  assert.equal(ds.length, Math.min(12, t.G.Park.Changelog.length));
  assert.equal(ds[0].open, true);
  assert.ok(ds.slice(1).every(x => !x.open));
  assert.ok(ds[0].textContent.includes(t.G.Park.Changelog[0].title));
  assert.equal(card.querySelectorAll('script, img').length, 0);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});
