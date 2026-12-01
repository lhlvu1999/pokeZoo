#!/usr/bin/env node
/* ============ deploy_check.js: is the artifact set ready to upload? (docs/park-deploy-runbook.md) ============
 *   node tools/deploy_check.js            checks the repository as it is (no build, no network, nothing is changed)
 *   node tools/deploy_check.js --json     the same, as JSON (for a script)
 *   node tools/deploy_check.js --remote https://pokesurvivor.com/   AFTER an upload: reads the live site (version.json, park-version.json, the two pages,
 *                                         sw.js, a prepared art file, the language bundles) and says whether it is the release in this folder
 * It answers one question: "if this tree is what the site serves, does it hold together?" It checks that every file a release needs exists, that the
 * version fingerprints in the pages match version.json and park-version.json, that no Dev mode and no secret is in what ships, that nothing is over
 * the host's file limit, and that the tree is committed. Exit code 0 = all good (warnings allowed), 1 = something must be fixed first.
 */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.join(__dirname, '..');
const abs = (f) => path.join(ROOT, f);
const exists = (f) => fs.existsSync(abs(f));
const read = (f) => fs.readFileSync(abs(f), 'utf8');
const json = (f) => JSON.parse(read(f));
const MB = 1024 * 1024;

const results = [];
const ok = (name, detail = '') => results.push({ level: 'ok', name, detail });
const warn = (name, detail = '') => results.push({ level: 'warn', name, detail });
const bad = (name, detail = '') => results.push({ level: 'fail', name, detail });
const check = (cond, name, detail = '', soft = false) => (cond ? ok(name) : soft ? warn(name, detail) : bad(name, detail));

const git = (args) => {
  try {
    return cp.execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * MB }).trim();
  } catch (e) {
    return null;
  }
};

/** Files a release cannot ship without. */
const REQUIRED = [
  'index.html', 'park.html', '404.html', 'CNAME', 'robots.txt', 'sitemap.xml', 'manifest.webmanifest', 'sw.js', 'favicon.ico',
  'js/app.min.js', 'js/park.min.js', 'version.json', 'park-version.json', 'js/core/updater.js', 'js/park/updater.js',
  'js/core/firebase-config.js', 'js/core/locales.js', 'firestore.rules', 'firebase.json', 'firestore.indexes.json',
  'assets/park/manifest.js', 'assets/park/manifest.json', 'css/style.css', 'css/park.css',
];
const LANGS = ['fr', 'it', 'pt-BR', 'zh-Hans', 'zh-Hant'];

function files() {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(abs(d), { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const rel = d ? d + '/' + e.name : e.name;
      if (e.isDirectory()) walk(rel);
      else out.push(rel);
    }
  };
  walk('');
  return out;
}

function run() {
  // 1. the files
  const missing = REQUIRED.filter((f) => !exists(f));
  check(!missing.length, 'every required file exists', 'missing: ' + missing.join(', '));
  const missingLang = LANGS.flatMap((l) => ['js/lang/' + l + '.js', 'js/lang/park-' + l + '.js']).filter((f) => !exists(f));
  check(!missingLang.length, 'the five language bundles and the five park bundles exist', 'missing: ' + missingLang.join(', '));
  if (missing.length) return;

  // 2. the fingerprints
  const index = read('index.html'),
    park = read('park.html'),
    ver = json('version.json'),
    pver = json('park-version.json');
  const tag = (html, re) => (html.match(re) || [])[1] || '';
  check(/^[0-9a-f]{10}$/.test(ver.v || ''), 'version.json has a 10-digit fingerprint', String(ver.v));
  check(/^[0-9a-f]{10}$/.test(pver.v || ''), 'park-version.json has a 10-digit fingerprint', String(pver.v));
  check(tag(index, /app\.min\.js\?v=([0-9a-f]+)/) === ver.v, 'index.html loads the game bundle of version.json', `${tag(index, /app\.min\.js\?v=([0-9a-f]+)/)} vs ${ver.v}`);
  check(tag(park, /park\.min\.js\?v=([0-9a-f]+)/) === pver.v, 'park.html loads the park bundle of park-version.json', `${tag(park, /park\.min\.js\?v=([0-9a-f]+)/)} vs ${pver.v}`);
  check(tag(index, /locales\.js\?v=([0-9a-f]+)/) === tag(park, /locales\.js\?v=([0-9a-f]+)/), 'both pages carry the same translation version', 'rebuild with node tools/build.js');
  const mjs = read('assets/park/manifest.js'),
    mjson = json('assets/park/manifest.json');
  check(tag(park, /manifest\.js\?v=([0-9a-f]+)/) !== '' && mjs.includes(mjson.ver), 'park.html points at the art manifest and the manifest is the one listed', `manifest ver ${mjson.ver}`);

  // 3. the park art
  const listed = mjson.files || [];
  const lost = listed.filter((f) => !exists('assets/park/' + f));
  check(listed.length >= 250 && !lost.length, `the hand-made art is on disk (${listed.length} files listed)`, lost.slice(0, 5).join(', '));
  const ready = exists('assets/park/ready') ? files().filter((f) => f.startsWith('assets/park/ready/') && f.endsWith('.png')).length : 0;
  check(ready >= 250, `the prepared art exists (${ready} files)`, 'run node tools/prepare_park_art.js');

  // 4. nothing that must not ship
  check(/<meta name="robots" content="noindex">/.test(park), 'park.html keeps noindex until it is decided to index it', '', true);
  const parkJs = read('js/park.min.js'),
    appJs = read('js/app.min.js');
  check(!/ParkDev|park-dev|\?dev\b/.test(parkJs) && !/ParkDev|park-dev/.test(park), 'no Dev mode in the park page or its bundle');
  check(!/G\.Park\b|ParkUI/.test(appJs), 'the game bundle holds no park code (Survivor stays separate)');
  check(/MAINTENANCE\s*=\s*false/.test(read('js/main.js')), 'maintenance mode is off (js/main.js MAINTENANCE)', 'MAINTENANCE is not false');
  const sw = read('sw.js');
  check(/park\.html/.test(sw), 'sw.js caches the park page');
  check(read('CNAME').trim() === 'pokesurvivor.com', 'CNAME is pokesurvivor.com', read('CNAME').trim(), true);

  // 5. no secrets and no oversized file in what is tracked
  const tracked = (git(['ls-files']) || '').split('\n').filter(Boolean);
  const secretRe = /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|"private_key"\s*:|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk_live_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}/;
  const leaks = [];
  const big = [];
  for (const f of tracked) {
    if (!exists(f)) continue;
    const st = fs.statSync(abs(f));
    if (st.size > 50 * MB) big.push(`${f} (${(st.size / MB).toFixed(0)} MB)`);
    if (st.size > 3 * MB || /\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|mp3|ogg|wav|zip)$/i.test(f)) continue;
    if (f === 'tools/deploy_check.js' || f === 'docs/park-deploy-runbook.md') continue; // they name the patterns
    if (secretRe.test(fs.readFileSync(abs(f), 'utf8'))) leaks.push(f);
  }
  check(tracked.length > 0, 'the tree is a git repository', 'no git data: the secret scan was skipped', true);
  check(!leaks.length, 'no private key or token in a tracked file', leaks.join(', '));
  check(!big.length, 'no file over 50 MB (GitHub warns at 50 MB and refuses 100 MB)', big.join(', '));
  check(!tracked.some((f) => /(^|\/)(serviceAccount|service-account)[^/]*\.json$|\.env$/i.test(f)), 'no service-account file or .env is tracked');

  // 6. the rules the site depends on
  const rules = read('firestore.rules');
  check(/match \/saves\/\{uid\}/.test(rules) && /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/.test(rules), 'firestore.rules keeps the saves rules and the closed default');
  if (/parkVisits/.test(rules)) {
    check(/function parkOpen\(\)/.test(rules), 'firestore.rules has the published-parks kill switch (parkOpen)');
    check(!/identity.?platform|blocking/i.test(rules + read('firebase.json')), 'nothing turns on Identity Platform (CLAUDE.md)');
  }

  // 7. the tree is committed (a deploy uploads what git has)
  const dirty = git(['status', '--porcelain']);
  check(dirty === '', 'every change is committed', dirty ? `${dirty.split('\n').length} changed file(s): ${dirty.split('\n').slice(0, 4).join(' | ')}` : 'git status unavailable', true);
}

/** The live site against this folder (needs the network; only with --remote). */
async function remote(base) {
  const root = base.replace(/\/+$/, '') + '/';
  const get = async (f) => {
    try {
      const r = await fetch(root + f + (f.endsWith('.json') ? '?nocache=' + Date.now() : ''), { redirect: 'follow' });
      return { ok: r.ok, status: r.status, text: r.ok ? await r.text() : '', type: r.headers.get('content-type') || '' };
    } catch (e) {
      return { ok: false, status: 0, text: '', type: '', why: String(e && e.message) };
    }
  };
  const same = async (f, name) => {
    const live = await get(f);
    if (!live.ok) return bad(`live: ${name}`, `${root}${f} answered ${live.status || live.why}`);
    const mine = read(f);
    check(live.text.trim() === mine.trim(), `live: ${name} is the one in this folder`, 'the site serves another version (is the upload finished? Pages takes 1-2 minutes; a browser cache can also lag)');
  };
  await same('version.json', 'version.json');
  await same('park-version.json', 'park-version.json');
  const pk = await get('park.html');
  check(pk.ok && /park\.min\.js\?v=/.test(pk.text) && pk.text.includes(json('park-version.json').v), 'live: park.html loads the park bundle of this release', `park.html answered ${pk.status}`);
  const ix = await get('index.html');
  check(ix.ok && ix.text.includes(json('version.json').v), 'live: index.html loads the game bundle of this release', `index.html answered ${ix.status}`);
  for (const f of ['sw.js', 'js/park.min.js', 'js/app.min.js', 'assets/park/manifest.json', ...LANGS.map((l) => 'js/lang/park-' + l + '.js')]) {
    const r = await get(f);
    check(r.ok, `live: ${f} is served`, `answered ${r.status || r.why}`);
  }
  const art = json('assets/park/manifest.json').files[0];
  const r = await get('assets/park/' + art);
  check(r.ok && /image\/png/.test(r.type), `live: the hand-made art is served (${art})`, `answered ${r.status || r.why}`);
}

(async () => {
  run();
  const at = process.argv.indexOf('--remote');
  if (at > 0) {
    const base = process.argv[at + 1];
    if (!/^https?:\/\//.test(base || '')) bad('--remote needs the address of the site', 'for example --remote https://pokesurvivor.com/');
    else await remote(base);
  }
  finish();
})();

function finish() {
const asJson = process.argv.includes('--json');
const head = git(['rev-parse', '--short', 'HEAD']);
const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
const failed = results.filter((r) => r.level === 'fail');
if (asJson) {
  console.log(JSON.stringify({ head, branch, results, ok: !failed.length }, null, 2));
} else {
  for (const r of results) console.log(`${r.level === 'ok' ? 'ok   ' : r.level === 'warn' ? 'WARN ' : 'FAIL '} ${r.name}${r.detail && r.level !== 'ok' ? ': ' + r.detail : ''}`);
  console.log(`\n${head ? `commit ${head} on ${branch}` : 'no git'}${exists('version.json') ? ` · game ${json('version.json').v} · park ${exists('park-version.json') ? json('park-version.json').v : '-'}` : ''}`);
  console.log(failed.length ? `deploy_check: ${failed.length} check(s) FAILED: do not upload` : 'deploy_check: ready to upload');
}
process.exit(failed.length ? 1 : 0);
}
