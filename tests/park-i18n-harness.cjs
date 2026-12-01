// A page-less run of js/core/i18n.js for the translation tests: the real translator, a stub of the few browser objects it touches at load.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const CHOICES = [['en', 'English', 'en-GB'], ['fr', 'Français', 'fr-FR'], ['it', 'Italiano', 'it-IT'], ['pt-BR', 'Português (Brasil)', 'pt-BR'], ['zh-Hans', '简体中文', 'zh-CN'], ['zh-Hant', '繁體中文', 'zh-TW']];
const LANGS = ['fr', 'it', 'pt-BR', 'zh-Hans', 'zh-Hant'];

/** G.I18n for `lang`, with the game's dictionary and the park's (as the park page loads them) unless `o.park === false`. */
function translator(lang, o = {}) {
  const sb = {
    console,
    CanvasRenderingContext2D: class {
      fillText() {}
      strokeText() {}
      measureText() { return { width: 1 }; }
    },
    NodeFilter: {},
    MutationObserver: class {},
    document: { documentElement: { hasAttribute: () => false }, title: '', body: {} },
    localStorage: { getItem: () => null, setItem() {} },
    location: { reload() {} },
    confirm: () => true,
    alert() {}
  };
  sb.window = sb;
  sb.G = {};
  sb.PS_LOCALES = { choices: CHOICES, lang, locale: (CHOICES.find(c => c[0] === lang) || CHOICES[0])[2] };
  sb.PS_LANG_Q = [];
  vm.createContext(sb);
  if (lang !== 'en') {
    vm.runInContext(read(`js/lang/${lang}.js`), sb, { filename: `js/lang/${lang}.js` });
    if (o.park !== false) vm.runInContext(read(`js/lang/park-${lang}.js`), sb, { filename: `js/lang/park-${lang}.js` });
  }
  vm.runInContext(read('js/core/i18n.js'), sb, { filename: 'js/core/i18n.js' });
  return sb.G.I18n;
}

/** The corpus of the park page's texts (tools/park_strings.cjs), a sentence each: [[english with {x}, where seen], ...] */
const corpus = () => JSON.parse(read('tests/park-i18n-corpus.json'));
/** Prepares a corpus entry as the page would show it: the slots hold a number or a name. */
const shown = k => k.replace(/\{x\}/g, '7');

module.exports = { translator, corpus, shown, LANGS, CHOICES, read, root };
