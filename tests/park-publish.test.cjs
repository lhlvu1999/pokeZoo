// Publishing the Pokémon Park page with the game (docs/PUBLICAR.md): what the release needs is in the repository and holds together.
//   - the hand-made art is prepared and listed (assets/park/ready + manifest.js/json are not stale, every prepared file exists)
//   - every script and style of the source page exists, and a release build of the page and its version are well formed
//   - sw.js caches the park page without letting one missing file empty the cache, and serves the park network first
//   - the publishing guide says how
//   node --test tests/park-publish.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../tools/build_park.js');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('the art is shippable: the manifests are not stale and every prepared file of the manifest is on disk', () => {
  const artDir = path.join(root, 'assets', 'park');
  const m = require('../tools/make_park_manifest').build(artDir, false);
  assert.deepEqual(Array.from(m.stale), [], 'run node tools/prepare_park_art.js: ' + m.stale.join(', '));
  const files = m.payload.files;
  assert.ok(files.length >= 250, 'the pack is listed');
  let n = 0;
  for (const [key, res] of Object.entries(m.payload.ready)) {
    const [group, id] = key.split('/');
    for (const r of Object.keys(res)) {
      const f = path.join(artDir, 'ready', r === '1' ? '1x' : '', group, id + '.png');
      assert.ok(fs.existsSync(f), 'missing prepared file ' + path.relative(root, f));
      n++;
    }
  }
  assert.ok(n >= 250, 'prepared files checked: ' + n);
  const page = read('dev-park.html');
  assert.match(page, /<script src="assets\/park\/manifest\.js(\?v=[A-Za-z0-9]+)?"><\/script>/, 'the page carries the manifest tag the release versions');
});

test('every script and style the source page loads exists (a release cannot point at a missing file)', () => {
  const page = read('dev-park.html');
  const refs = [...page.matchAll(/<(?:script|link)[^>]*(?:src|href)="((?:js|css|assets)\/[^"?]+)/g)].map(m => m[1]);
  assert.ok(refs.length > 100);
  const missing = refs.filter(f => !fs.existsSync(path.join(root, f)));
  assert.deepEqual(missing, []);
});

test('a release build of the page: noindex kept, the game linked, a well-formed version, the hashed bundle and styles, no dev mode', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'park-publish-'));
  try {
    fs.cpSync(path.join(root, 'js'), path.join(tmp, 'js'), { recursive: true, filter: f => !/park\.min\.js$|app\.min\.js$/.test(f) });
    fs.cpSync(path.join(root, 'css'), path.join(tmp, 'css'), { recursive: true });
    fs.copyFileSync(path.join(root, 'dev-park.html'), path.join(tmp, 'dev-park.html'));
    const hash = build({ root: tmp, expose: true, minify: false });
    const page = fs.readFileSync(path.join(tmp, 'park.html'), 'utf8');
    assert.match(hash, /^[0-9a-f]{10}$/);
    assert.match(page, new RegExp(`<script defer src="js/park\\.min\\.js\\?v=${hash}"></script>`));
    assert.match(page, /<link rel="stylesheet" href="css\/park\.css\?v=[0-9a-f]{10}">/);
    assert.match(page, /<meta name="robots" content="noindex">/, 'not indexed until the owner decides');
    assert.match(page, /<meta name="ps-survivor" content="index\.html">/);
    assert.match(page, /GENERATED from dev-park\.html/);
    assert.doesNotMatch(page, /dev-park\.html"|dev:begin|\?dev/);
    const v = JSON.parse(fs.readFileSync(path.join(tmp, 'park-version.json'), 'utf8'));
    assert.equal(v.v, hash);
    assert.ok(!('force' in v), 'a normal release never interrupts a walk');
    assert.ok(Date.parse(v.at) > 0);
    // the updater reads exactly this file and never interrupts a walk (js/park/updater.js)
    const upd = read('js/park/updater.js');
    assert.match(upd, /park-version\.json/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('sw.js: the park page and its styles are cached on install, one file at a time, and the park is served network first', () => {
  const sw = read('sw.js');
  assert.match(sw, /'\.\/park\.html'/);
  assert.match(sw, /'\.\/css\/park\.css'/);
  assert.doesNotMatch(sw, /addAll/, 'one missing file (a build with --no-park has no park.html) must not empty the whole cache');
  assert.match(sw, /c\.add\(u\)\.catch/);
  const artRule = sw.match(/const art = (\/[^\n]+\/)\.test/);
  assert.ok(artRule, 'the immutable-art rule is still there');
  assert.ok(!/park/.test(artRule[1]), 'the park art can change with a release: it is not served cache first');
});

test('the publishing guide says how: one build, the files to upload, --no-park, and the rules that stay true', () => {
  const g = read('docs/PUBLICAR.md');
  for (const w of ['park.html', 'js/park.min.js', 'park-version.json', 'assets/park/ready', '--no-park', 'noindex', 'tools/build.js']) assert.ok(g.includes(w), w);
});
