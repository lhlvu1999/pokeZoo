// The park's data tables in every language (tools/park_extract.cjs finds what is left): the legend trails (stories, beats, notes, the trust scene,
// the shrines) and the catch help panel and guide lines are all translated; the partner's dialogue is the open slice (its count is pinned so it
// can only go down). Run `node tools/park_extract.cjs legends|help|dialogue` for the list.
//   node --test tests/park-i18n-data.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const H = require('./park-i18n-harness.cjs');
const X = require('../tools/park_extract.cjs');

const shown = k => k.replace(/\{x\}/g, '7');
const missing = (what, T) => [...X.collect(what).keys()].map(X.norm).filter(k => !T.covers(shown(k)));

test('the legend trails are translated in every language: every story, beat, note, trust choice and shrine name of the table', () => {
  const n = X.collect('legends').size;
  assert.ok(n >= 190, 'the table was collected: ' + n);
  for (const l of H.LANGS) assert.deepEqual(missing('legends', H.translator(l)), [], l);
});

test('the sentences of the objectives (built from their numbers) and the trust scene run in every language', () => {
  const G = fx.boot();
  const LC = G.Park.LegendsConfig;
  const samples = [];
  for (const [id, k] of Object.entries(LC.OBJECTIVE_KINDS)) {
    samples.push(k.label);
    for (const row of [{ n: 3, v: 70, w: 'rain', what: 'plants' }, { n: 1, v: 55, w: 'fog' }]) samples.push(k.fmt(row));
  }
  assert.ok(samples.length >= 24);
  for (const l of H.LANGS) {
    const T = H.translator(l);
    const miss = samples.filter(s => !T.covers(s)).map(s => s);
    assert.ok(miss.length <= samples.length * 0.1, `${l}: ${miss.length} of ${samples.length} objective sentences without a row: ${miss.slice(0, 4).join(' | ')}`);
  }
  // every trail's name and the English-only guardian name inside a story does not hide a gap: the stories themselves are covered above
  for (const l of H.LANGS) assert.deepEqual(missing('legends', H.translator(l)).length, 0, l);
});

test('the catch help panel and the park guide lines are translated in every language', () => {
  assert.ok(X.collect('help').size >= 100);
  for (const l of H.LANGS) assert.deepEqual(missing('help', H.translator(l)), [], l);
});

test('the partner\'s dialogue is the open slice: its untranslated count is pinned and can only go down', () => {
  const fr = H.translator('fr');
  const left = missing('dialogue', fr).length;
  assert.ok(left <= 432, `${left} lines of the partner's dialogue are still English (432 at the start of slice 3)`);
});
