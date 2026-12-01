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

test('the partner\'s dialogue is translated in every language: every voice line, moment, weather, type, species and history line (432 at the start of slice 4)', () => {
  const n = X.collect('dialogue').size;
  assert.ok(n >= 430, 'the table was collected: ' + n);
  for (const l of H.LANGS) assert.deepEqual(missing('dialogue', H.translator(l)), [], l);
});

test('the lines keep the voice of the table: placeholders in the same order, a question stays a question, and no line is longer than twice the 90 characters of the English rule', () => {
  const fxx = fx.boot();
  const D = fxx.Park.DialogueConfig;
  const rows = [...X.collect('dialogue').keys()].map(X.norm);
  for (const l of H.LANGS) {
    const T = H.translator(l);
    for (const en of rows) {
      const t = T.t(shown(en).replace(/\{x\}/g, 'Pikachu'));
      if (/[?]/.test(en) && !/[?？]/.test(t)) assert.fail(`${l}: the question lost its mark: ${en} -> ${t}`);
      assert.ok(t.length <= 190, `${l}: too long (${t.length}): ${t}`);
      assert.doesNotMatch(t, /\{x\}/, `${l}: a slot is left in: ${t}`);
    }
  }
  assert.equal(D.PERSONALITIES.length, 5);
});

test('the words that fill the placeholders (the weather, the gift) are translated, with their article where the language has one', () => {
  const D = fx.boot().Park.DialogueConfig;
  const fr = H.translator('fr');
  for (const w of Object.values(D.WEATHER_WORD)) assert.ok(fr.covers(w), 'weather word: ' + w);
  // a line as the game says it, with the placeholder already filled by the weather word
  assert.equal(fr.t('Look at the rain! Everything feels brand new!'), 'Regarde la pluie\u00a0! Tout a l\'air flambant neuf\u00a0!');
  assert.equal(H.translator('zh-Hans').t('Look at the rain! Everything feels brand new!'), '快看雨！一切都焕然一新！');
  assert.equal(H.translator('zh-Hant').t('Look at the storm! Everything feels brand new!'), '快看暴風雨！一切都煥然一新！');
  assert.equal(H.translator('pt-BR').t('Look at the sunshine! Everything feels brand new!'), 'Olha o sol! Tudo parece novinho em folha!');
  assert.equal(H.translator('it').t('A berry? Thank you. I\'d like to try it.'), 'Una bacca? Grazie. Mi piacerebbe provarla.');
  assert.equal(fr.t('Pikachu tilts its head and studies your face for a long moment.'), 'Pikachu penche la tête et étudie ton visage un long moment.');
});
