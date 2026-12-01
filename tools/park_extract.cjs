#!/usr/bin/env node
/* The English texts of the park's data tables that are still without a translation: the mechanical extract that feeds a new
 * js/data/lang-park-NN.js file (docs/park-i18n.md, "What is translated and what is not").
 *
 *   node tools/park_extract.cjs legends       the legend trails' stories, beats, notes, trust scenes (js/park/legends-config.js)
 *   node tools/park_extract.cjs dialogue      the favourite partner's lines (js/park/dialogue-config.js)
 *   node tools/park_extract.cjs help          the catch help panel and the park guide (they are code: a regex scan, so check the output)
 *   --all     also the texts that already have a translation      --json   a JSON array instead of a numbered list
 *
 * A text is "still English" when no language of the park's dictionaries covers it (the fr and zh-Hans dictionaries are asked). Numbers
 * stay as they are in the text: the rows use {x} for them (the key must be the text the page shows, with each number or name as {x}).
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const fx = require(path.join(ROOT, 'tests', 'park-fixtures.cjs'));
const H = require(path.join(ROOT, 'tests', 'park-i18n-harness.cjs'));

const TEXT = /[A-Za-z]{3}.*\s/;
function strings(root, skipKeys = []) {
  const out = new Map();
  (function walk(o, where) {
    if (typeof o === 'string') {
      if (TEXT.test(o) && o.length >= 8 && !out.has(o)) out.set(o, where);
    } else if (Array.isArray(o)) o.forEach((x, i) => walk(x, where + '[' + i + ']'));
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!skipKeys.includes(k) && typeof v !== 'function') walk(v, where + '.' + k);
  })(root, '');
  return out;
}
/** The key of a text as the page shows it: a leading "~" (narration) is dropped, a placeholder ({name}, {park}...) and a number become {x}. */
const norm = s => s.replace(/^~/, '').replace(/\{[a-z]+\}/g, '{x}').replace(/\d[\d,.]*/g, '{x}');

function collect(what) {
  const G = fx.boot();
  if (what === 'legends') return strings(G.Park.LegendsConfig, ['kinds', 'tones']);
  if (what === 'dialogue') {
    const D = G.Park.DialogueConfig;
    const m = new Map();
    for (const k of ['VOICES', 'ABOUT_PARTNER', 'WEATHER', 'TYPES', 'SPECIES', 'MOMENTS', 'HISTORY'])
      for (const [s, w] of strings(D[k] || {})) if (!m.has(s)) m.set(s, k + w);
    return m;
  }
  if (what === 'help') {
    const out = new Map();
    for (const f of ['js/park/catch-help.js', 'js/park/guide.js']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
      src.forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        const re = /(["'`])((?:\\.|(?!\1).)*)\1/g;
        let m;
        while ((m = re.exec(line))) {
          const s = m[2].replace(/\$\{[^}]*\}/g, '{x}');
          if (TEXT.test(s) && s.length >= 8 && !/[<>=]/.test(s) && !out.has(s)) out.set(s, f + ':' + (i + 1));
        }
      });
    }
    return out;
  }
  throw new Error('which table? legends, dialogue or help');
}

if (require.main === module) {
  const what = process.argv[2];
  const all = process.argv.includes('--all');
  const T = [H.translator('fr'), H.translator('zh-Hans')];
  const rows = [];
  for (const [s, where] of collect(what)) {
    const key = norm(s);
    if (all || !T.every(t => t.covers(key.replace(/\{x\}/g, '7')))) rows.push([key, where]);
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows.map(r => r[0]), null, 1));
  else rows.forEach(([s, w], i) => console.log(`${i}\t${w}\t${s}`));
  console.error(`${rows.length} text(s) of ${what}${all ? '' : ' without a translation'}`);
}
module.exports = { collect, strings, norm };
