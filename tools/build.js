/* Bundles the game for release: a single minified JS file instead of ~60.
 *   node tools/build.js
 *
 * - dev.html is the "source" page: it loads each script separately (for
 *   convenient development and debugging). EDIT dev.html, not index.html.
 * - index.html is generated from dev.html, replacing the script block
 *   with js/app.min.js (with the hash in the URL so it doesn't stay cached).
 * - node tools/build.js --no-seo  ->  without the SEO parts (until pokesurvivor.com is set up).
 * - node tools/build.js --no-park ->  the game alone: no park.html and no Sanctuary button (by default the park page is built in the same run).
 * - Afterwards, regenerate en/index.html: python tools/make_seo_pages.py
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const DEV = path.join(ROOT, 'dev.html'), OUT = path.join(ROOT, 'index.html');
const BEGIN = '<!-- scripts:begin -->', END = '<!-- scripts:end -->';

const dev = fs.readFileSync(DEV, 'utf8');
const i = dev.indexOf(BEGIN), j = dev.indexOf(END);
if (i < 0 || j < 0) throw new Error('dev.html does not have the markers ' + BEGIN + ' / ' + END);
const block = dev.slice(i, j + END.length);
const files = [...block.matchAll(/<script[^>]*src="(js\/[^"]+\.js)"/g)].map(m => m[1]);

// Joins the files in order, each separated by ';' in case one doesn't end with a semicolon.
let joined = files.map(f => `/* ${f} */\n` + fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
// Anti-cheat: in the released version the game is WRAPPED in a function:
// G no longer exists in the browser console (F12), and with it the shortcuts to
// become invincible, skip the clock, etc. (dev.html stays the same, for development).
//   --expose   no wrapping or obfuscation (for the automated tests)
const EXPOSE = process.argv.includes('--expose');
if (!EXPOSE) {
  const WIN_G = 'window.G = window.G || {};';
  if (!joined.includes(WIN_G)) throw new Error('util.js no longer creates G as expected: check build.js');
  joined = '(() => {\n' + joined.replace(WIN_G, 'var G = {};') + '\n})();\n';
}
const tmp = path.join(ROOT, 'tools', 'cache', 'app.js');
fs.mkdirSync(path.dirname(tmp), { recursive: true });
fs.writeFileSync(tmp, joined);
const outJs = path.join(ROOT, 'js', 'app.min.js');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const shell = process.platform === 'win32';
execFileSync(npx, ['--yes', 'terser@5', tmp, '--compress', 'passes=1', '--mangle', '--comments', 'false', '--ecma', '2020', '-o', outJs],
  { stdio: 'inherit', shell });
// And obfuscated: the code becomes unreadable and breaks by itself if reformatted
// to tamper with it. Strings go into an encoded table (only some, so as not to slow
// the game down). Fixed seed: the same code always produces the same file.
if (!EXPOSE) {
  execFileSync(npx, ['--yes', 'javascript-obfuscator@4.1.1', outJs, '--output', outJs,
    '--compact', 'true', '--self-defending', 'true', '--seed', '7',
    '--string-array', 'true', '--string-array-encoding', 'base64', '--string-array-threshold', '0.1',
    '--identifier-names-generator', 'hexadecimal', '--rename-globals', 'false', '--transform-object-keys', 'false',
    '--split-strings', 'false', '--control-flow-flattening', 'false', '--dead-code-injection', 'false',
    '--unicode-escape-sequence', 'false', '--target', 'browser'], { stdio: 'inherit', shell });
}
const min = fs.readFileSync(outJs);
// The hash also includes the CSS: a style-only change is a new version (version.json).
const hash = crypto.createHash('sha1').update(min).update(fs.readFileSync(path.join(ROOT, 'css', 'style.css'))).digest('hex').slice(0, 10);

// French, Italian, Portuguese and Chinese dictionaries (js/lang/), one per language: locales.js
// requests them with the same ?v= hash, so they don't stay cached when they change.
const { build: buildLangs } = require('./build_langs');
const langSizes = buildLangs();
const LOC = '<script src="js/core/locales.js"></script>';
const locHash = crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'js', 'core', 'locales.js')));
for (const f of fs.readdirSync(path.join(ROOT, 'js', 'lang')).sort()) locHash.update(fs.readFileSync(path.join(ROOT, 'js', 'lang', f)));
if (!dev.includes(LOC)) throw new Error('dev.html does not load ' + LOC + ' as expected: check build.js');

let html = dev.slice(0, i) + `<script defer src="js/app.min.js?v=${hash}"></script>` + dev.slice(j + END.length);
html = html.replace(LOC, `<script src="js/core/locales.js?v=${locHash.digest('hex').slice(0, 10)}"></script>`);
// The stylesheet gets the hash too: otherwise the browser may combine the new page
// with the old style.css it has cached.
const CSS = '<link rel="stylesheet" href="css/style.css">';
if (!dev.includes(CSS)) throw new Error('dev.html no carga ' + CSS + ' como se esperaba: revisa build.js');
const cssHash = crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'css', 'style.css'))).digest('hex').slice(0, 10);
html = html.replace(CSS, `<link rel="stylesheet" href="css/style.css?v=${cssHash}">`);
html = html.replace(/<meta name="robots" content="noindex">\s*/, '');
// The Pokémon Park page is PUBLISHED with the game: the Sanctuary button of the menu appears when <meta name="ps-park"> is present, so the
// hint of dev.html (dev-park.html) is pointed at the generated page (park.html), which this same run builds below. --no-park publishes the
// game alone: the hint is removed (no dead Sanctuary button) and the park page is not built.
const NO_PARK = process.argv.includes('--no-park');
if (NO_PARK) html = html.replace(/<!-- Entry to the Pok[^>]*?-->\s*<meta name="ps-park"[^>]*>\s*/, '').replace(/<meta name="ps-park"[^>]*>\s*/, '');
else {
  if (!html.includes('<meta name="ps-park" content="dev-park.html">')) throw new Error('dev.html no longer carries the ps-park hint as expected: check build.js');
  html = html.replace('<meta name="ps-park" content="dev-park.html">', '<meta name="ps-park" content="park.html">');
}
// --no-seo: no canonical/social tags/structured data or links to the pages
// (for publishing before having the pokesurvivor.com domain).
const NO_SEO = process.argv.includes('--no-seo');
html = NO_SEO ? html.replace(/<!-- seo:begin -->[\s\S]*?<!-- seo:end -->\n?/g, '') : html.replace(/<!-- seo:(begin|end) -->\n?/g, '');
html = html.replace(/<!-- dev\.html: source page[^>]*-->/, '<!-- GENERATED from dev.html by tools/build.js: do not edit by hand (edit dev.html). -->');
fs.writeFileSync(OUT, html);
// Released version: players check it every 5 min and, if it changes, the game
// updates itself (in the menu, or when the game ends). See js/core/updater.js.
// --force: mandatory version, also interrupts games in progress (saving them).
const FORCE = process.argv.includes('--force');
fs.writeFileSync(path.join(ROOT, 'version.json'), JSON.stringify(Object.assign({ v: hash, at: new Date().toISOString() }, FORCE ? { force: true } : {})) + '\n');
console.log('ok: dictionaries ' + langSizes.join(' · '));
console.log(`${FORCE ? '[MANDATORY] ' : ''}${NO_SEO ? '[no SEO] ' : ''}${EXPOSE ? '[UNPROTECTED, tests only] ' : ''}ok: ${files.length} scripts · ${(joined.length / 1024).toFixed(0)} KB -> ${(min.length / 1024).toFixed(0)} KB (app.min.js?v=${hash})`);
// Pokémon Park page (dev-park.html -> park.html, js/park.min.js, park-version.json): built in the same run, so the Sanctuary button never points at
// a page that is not there. It has its own bundle and its own version (park-version.json), so a release of one never reloads the other player base:
// `node tools/build_park.js` still builds it on its own. --no-park: the game alone (and no Sanctuary button). (--park is accepted and does nothing.)
if (!NO_PARK) require('./build_park.js').build({ expose: EXPOSE, force: FORCE });
