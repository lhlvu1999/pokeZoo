// Every NEW Survivor-facing string of the Sanctuary link has fr, it, pt-BR, zh-Hans and zh-Hant entries (js/data/lang-updates.js),
// placeholders match, and the news entry of the day is translated. (The park's own strings stay English only.)
//   node --test tests/link-i18n.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
const langs = require('../tools/build_langs.js');
const LANGS = ['fr', 'it', 'pt-BR', 'zh-Hans', 'zh-Hant'];

const dict = {};
for (const [d, l] of langs.capture(langs.SOURCES, '?')) dict[l] = Object.assign(dict[l] || {}, d);

/** Literal strings a file passes to G.T('...') / G.I18n.f('...', ...) / f('...', ...) (single or double quotes). */
function literals(code) {
  const out = new Set();
  for (const m of code.matchAll(/(?:G\.T|G\.I18n\.f|\bf)\(\s*(?:[a-z.]+\s*===?\s*1\s*\?\s*)?(['"])((?:\\.|(?!\1).)*)\1(?:\s*:\s*(['"])((?:\\.|(?!\3).)*)\3)?/g)) {
    out.add(m[2]);
    if (m[4]) out.add(m[4]);
  }
  return [...out];
}

test('the strings of js/ui/link-ui.js and the Link hooks of the Survivor UI are translated in the five languages', () => {
  const need = new Set();
  for (const f of ['js/ui/link-ui.js']) for (const s of literals(src(f))) need.add(s);
  // strings the menu and dev.html show
  for (const s of ['Joined from your Pokémon Park', 'Sanctuary', 'Your Pokémon Park', 'Start your own sanctuary']) need.add(s);
  assert.ok(need.size >= 10, 'found: ' + [...need].join(' | '));
  for (const s of need) for (const l of LANGS) assert.ok(dict[l][s], `${l}: "${s}"`);
  // the static texts of dev.html are exactly the keys
  const html = src('dev.html');
  assert.match(html, /data-go="sanctuary">Sanctuary<small>Your Pokémon Park<\/small>/);
});

test('the park titles (the profile title list) are translated, and fit the 40 characters of the public profile', () => {
  const fx = require('./park-fixtures.cjs');
  const G = fx.boot();
  for (const t of G.LinkConfig.TITLES) {
    assert.ok(t.title.length <= 40, t.title);
    for (const l of LANGS) {
      assert.ok(dict[l][t.title], `${l}: ${t.title}`);
      assert.ok(dict[l][t.title].length <= 40, `${l}: ${dict[l][t.title]} fits the profile title limit`);
    }
  }
});

test('placeholders match the English key in every language, and no row is empty', () => {
  const rows = [...src('js/data/lang-updates.js').matchAll(/^\s*(\[".*"\]),?\s*$/gm)].map(m => JSON.parse(m[1])).filter(r => r.length === 6);
  assert.ok(rows.length > 100);
  const mine = rows.filter(r => /anctuary|Pokémon Park|Biome Master|Landowner|Egg Whisperer|Species Scout|Wild Friend|Research Chief|World Guardian|Reserve Warden|Community Host|can now join you|\{x\} (coins|berries|research)/.test(r[0]));
  assert.ok(mine.length >= 25, 'the link rows: ' + mine.length);
  for (const r of mine) {
    const slots = s => (s.match(/\{(?:x|name)\}/g) || []).length;
    for (let i = 1; i < 6; i++) {
      assert.ok(r[i] && r[i].trim(), `${LANGS[i - 1]}: ${r[0]}`);
      assert.equal(slots(r[i]), slots(r[0]), `${LANGS[i - 1]}: ${r[0]}`);
    }
  }
});

test('the news entry of the Sanctuary link is in English under today\'s date, in the "new" section, and translated', () => {
  const sb = { G: {} };
  sb.window = sb;
  require('node:vm').createContext(sb);
  require('node:vm').runInContext(src('js/data/changelog.js'), sb);
  const e = sb.G.CHANGELOG.find(x => x.d === '2026-11-23');
  assert.ok(e, 'an entry for 2026-11-23');
  assert.equal(e.title, 'The Sanctuary link');
  assert.ok(e.new.length >= 5 && !e.fix && !e.chg, 'a gameplay addition: the new section');
  for (const s of [e.title, ...e.new]) for (const l of LANGS) assert.ok(dict[l][s], `${l}: ${s}`);
  // nothing about servers, databases or costs
  assert.doesNotMatch(JSON.stringify(e), /Firebase|Firestore|server|database|cost|Cloudflare/i);
  // the newest entry stays on top (later entries may be added above this one)
  const dates = sb.G.CHANGELOG.map(x => x.d);
  assert.equal(dates[0], [...dates].sort().reverse()[0], 'the newest date is on top');
  assert.ok(dates[0] >= '2026-11-23');
});
