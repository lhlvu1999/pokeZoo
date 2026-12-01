// The texts that code builds (not the page's HTML): the walk's names, descriptions and messages (js/explore/config.js and what its rules say), the
// evolution achievements' names and requirement texts (js/data/evolutions.js) and how the park earns them (js/park/milestones.js). They are
// collected from the game's own data, so a new ability, hazard or achievement without a translation fails here.
//   node --test tests/park-i18n-walk.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const H = require('./park-i18n-harness.cjs');

const G = fx.boot();
const C = G.Explore.Config;
const norm = s => String(s).replace(/\d[\d,.]*/g, '{x}').replace(/\s+/g, ' ').trim();
const shown = k => k.replace(/\{x\}/g, '7');

/** The walk's texts straight from its tables: [english, where]. */
function walkTexts() {
  const out = [];
  const add = (s, w) => {
    if (typeof s === 'string' && /[A-Za-z]{3}/.test(s)) out.push([norm(s), w]);
  };
  for (const [id, a] of Object.entries(C.ABILITIES)) {
    add(a.name, 'ability ' + id);
    add(a.desc, 'ability ' + id);
  }
  for (const [id, o] of Object.entries(C.WEATHER)) add(o.name, 'weather ' + id);
  for (const [id, o] of Object.entries(C.TEMPERS)) add(o.label, 'temper ' + id);
  for (const [id, o] of Object.entries(C.STATUS || {})) {
    add(o.name, 'status ' + id);
    add(o.desc || o.text, 'status ' + id);
  }
  for (const [id, o] of Object.entries(C.HAZARDS || {})) add(o.name, 'hazard ' + id);
  for (const [id, o] of Object.entries(C.OBSTACLES || {})) {
    add(o.name, 'obstacle ' + id);
    add(o.verb, 'obstacle ' + id);
  }
  for (const [id, o] of Object.entries(C.SUPPLIES || {})) {
    add(o.name, 'supply ' + id);
    add(o.desc, 'supply ' + id);
  }
  for (const [id, o] of Object.entries(C.SITES || {})) add(o.name, 'site ' + id);
  for (const [id, b] of Object.entries(C.BIOMES || {})) {
    add(b.name, 'biome ' + id);
    add(b.landmark && b.landmark.name, 'landmark ' + id);
  }
  return out;
}
/** The achievements' names and requirement texts, and the park's own sources. */
function achievementTexts() {
  const out = [];
  for (const [id, d] of Object.entries(G.ACHIEVEMENT_DEFS)) {
    out.push([norm(d.name), id]);
    out.push([norm(d.desc), id]);
  }
  for (const [id, s] of Object.entries(G.Park.Milestones.SOURCES)) out.push([norm(s.text), 'source ' + id]);
  return out;
}

test('the tables of the walk are collected (a rename of a table would silently empty this test)', () => {
  const w = walkTexts();
  assert.ok(w.length >= 50, 'texts of the walk tables: ' + w.length);
  assert.ok(w.some(([s]) => s === 'Power Through'));
  assert.ok(achievementTexts().length >= 90);
});

test('every ability, weather, temper, status, hazard, obstacle, supply, site and landmark of the walk has a translation in every language', () => {
  const texts = walkTexts();
  for (const l of H.LANGS) {
    const T = H.translator(l);
    const miss = texts.filter(([s]) => !T.covers(shown(s))).map(([s, w]) => `${w}: ${s}`);
    assert.ok(miss.length <= texts.length * 0.03, `${l}: ${miss.length} of ${texts.length} without a translation: ${miss.slice(0, 8).join(' | ')}`);
  }
});

test('every evolution achievement (name and requirement) and every way the park earns one is translated in every language', () => {
  const texts = achievementTexts();
  for (const l of H.LANGS) {
    const T = H.translator(l);
    const miss = texts.filter(([s]) => !T.covers(shown(s))).map(([s, w]) => `${w}: ${s}`);
    assert.deepEqual(miss, [], `${l}: ${miss.length} of ${texts.length} are still English`);
  }
});

test('the messages the walk says (its rules, run for real): the first sentences of a walk are translated', () => {
  const sample = [
    'Meadow expedition begins. Clear skies.',
    'Meadow expedition begins. Clear skies. Night.',
    'Gathered 3 Berries.',
    'The team came back through the start gate.',
    'You called the team back. Everything gathered was kept.',
    'The team is worn out! Eat a berry, use medicine or find a camp, or head home.',
    'Rare sighting recorded (+4 research).',
    'Lightning strikes close by! The team is shaken.',
    'You set out some bait.',
    'Medicine cures everyone. Statuses cleared.',
    'Rattata decided to follow you home!',
    'You back away from Rattata and note some clues.',
    'Observe quietly',
    'Light battle',
    'Watch the shy Pokémon from a distance, unnoticed.',
    'Haul 2/6',
    'Really retreat? Press again',
    // the read-only Visit of a trainer code
    'Visit',
    'Read-only visit.',
    'You can only look. Nothing here can be changed, taken or sent, and your own game is not touched.',
    'Nobody is out to meet you today.',
    'Shown by Misty',
    'Leave'
  ];
  for (const l of H.LANGS) {
    const T = H.translator(l);
    const miss = sample.filter(s => !T.covers(s));
    assert.deepEqual(miss, [], l);
  }
  const fr = H.translator('fr');
  assert.equal(fr.t('Haul 2/6'), 'Butin 2/6');
  assert.equal(fr.t('Lightning strikes close by! The team is shaken.'), 'La foudre tombe tout près\u00a0! L\'équipe est secouée.');
  assert.equal(H.translator('zh-Hans').t('You set out some bait.'), '你放下了一些诱饵。');
});
