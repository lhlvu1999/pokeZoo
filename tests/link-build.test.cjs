// The builds with the link: both bundles are made in a TEMPORARY copy of the repository (nothing real is built or published).
//   - tools/build.js --expose  (the game: index.html, js/app.min.js, version.json): the published game points its Sanctuary button at park.html (built in
//     the same run); the park scripts are not in the game bundle; version.json is still written (CLAUDE.md: automatic player updates);
//     --no-park publishes the game alone (no hint, no park.html)
//   - tools/build_park.js      (the park: park.html, js/park.min.js): the link scripts are in it in the guarded order, the dev lab is not,
//     the PokéSurvivor hint names the published game
//   node --test tests/link-build.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { build } = require('../tools/build_park.js');
const root = path.join(__dirname, '..');
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');

function copyFor(what) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'link-build-'));
  const keep = f => !/(park|app)\.min\.js$/.test(f);
  fs.cpSync(path.join(root, 'js'), path.join(tmp, 'js'), { recursive: true, filter: keep });
  fs.cpSync(path.join(root, 'css'), path.join(tmp, 'css'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'tools'));
  for (const f of ['build.js', 'build_langs.js', 'zh_hant.js', 'build_park.js', 'make_park_manifest.js']) fs.copyFileSync(path.join(root, 'tools', f), path.join(tmp, 'tools', f));
  for (const f of ['dev.html', 'dev-park.html', 'sw.js']) if (fs.existsSync(path.join(root, f))) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
  return tmp;
}

test('tools/build.js --expose: the published game links to park.html (built in the same run), has no park scripts, and still writes version.json', () => {
  const tmp = copyFor('game');
  try {
    execFileSync(process.execPath, [path.join(tmp, 'tools', 'build.js'), '--expose', '--no-seo'], { cwd: tmp, stdio: 'pipe' });
    const page = read(tmp, 'index.html'),
      bundle = read(tmp, 'js/app.min.js');
    assert.match(page, /<meta name="ps-park" content="park\.html">/, 'the published game points at the published park page');
    assert.doesNotMatch(page, /dev-park\.html/, 'never at the source page');
    assert.ok(fs.existsSync(path.join(tmp, 'park.html')) && fs.existsSync(path.join(tmp, 'js/park.min.js')) && fs.existsSync(path.join(tmp, 'park-version.json')), 'the same run built the park page, its bundle and its version');
    assert.match(page, /data-go="sanctuary"/, 'the (hidden) button is part of the page: without the hint it never shows');
    assert.match(page, /menu-link-note/);
    const v = JSON.parse(read(tmp, 'version.json'));
    assert.match(v.v, /^[0-9a-f]{10}$/, 'version.json is written: players update by themselves');
    assert.ok(read(tmp, 'js/core/updater.js').length > 100);
    assert.ok(bundle.includes('LinkConfig') && bundle.includes('recordRun') && bundle.includes('creditOnce'), 'the link rules are in the game');
    assert.ok(!bundle.includes('G.Link.Park') && !bundle.includes('ParkLinkUI') && !bundle.includes('ParkUI'), 'no park code in the game bundle');
    // the one link a run reaches is recordRun at the end of the run, in the bundle too
    assert.equal((bundle.match(/\.recordRun\(/g) || []).length, 1);
    // the dictionaries were rebuilt with the new strings
    assert.ok(read(tmp, 'js/lang/fr.js').includes('Supplies sent to your sanctuary'));
    assert.ok(read(tmp, 'js/lang/zh-Hant.js').includes('Sanctuary Keeper'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('tools/build.js --no-park --expose: the game alone, no Sanctuary hint and no park page', () => {
  const tmp = copyFor('game');
  try {
    execFileSync(process.execPath, [path.join(tmp, 'tools', 'build.js'), '--expose', '--no-seo', '--no-park'], { cwd: tmp, stdio: 'pipe' });
    const page = read(tmp, 'index.html');
    assert.doesNotMatch(page, /ps-park|dev-park\.html|Entry to the Pok/);
    assert.ok(!fs.existsSync(path.join(tmp, 'park.html')) && !fs.existsSync(path.join(tmp, 'park-version.json')));
    assert.match(read(tmp, 'version.json'), /"v":"[0-9a-f]{10}"/, 'version.json is still written');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the dev page of the game keeps the hint (so the Sanctuary button shows in development) and the published build points it at park.html', () => {
  const dev = read(root, 'dev.html');
  assert.match(dev, /<meta name="ps-park" content="dev-park\.html">/);
  const gen = read(root, 'tools/build.js');
  assert.match(gen, /ps-park/);
  assert.match(gen, /content="park\.html"/);
});

test('tools/build_park.js: the link scripts are in the park bundle in the guarded order, the dev lab is not, the hint names the published game', () => {
  const tmp = copyFor('park');
  try {
    build({ root: tmp, expose: true, minify: false });
    const page = read(tmp, 'park.html'),
      bundle = read(tmp, 'js/park.min.js');
    for (const f of ['link-config', 'link', 'link-park']) assert.ok(bundle.includes(`/* js/link/${f}.js */`), f);
    assert.ok(bundle.includes('/* js/ui/park-link-ui.js */'));
    const at = f => bundle.indexOf(`/* ${f} */`);
    const order = ['js/link/link-config.js', 'js/link/link.js', 'js/park/storage.js', 'js/park/dex.js', 'js/link/link-park.js', 'js/ui/park-link-ui.js', 'js/ui/park-ui.js'].map(at);
    assert.deepEqual([...order].sort((a, b) => a - b), order);
    assert.ok(!bundle.includes('dev-link') && !bundle.includes('G.ParkDev') && !bundle.includes('freshSurvivor'), 'the link lab is dev only');
    assert.match(page, /<meta name="ps-survivor" content="index\.html">/, 'park.html points at the published game');
    assert.doesNotMatch(page, /content="dev\.html"/);
    assert.doesNotMatch(page, /dev-link/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('tools/build_park.js keeps its load-order guards for the link: a missing or misplaced link script stops the build', () => {
  for (const [label, edit, re] of [
    ['link-park missing', h => h.replace('<script defer src="js/link/link-park.js"></script>\n', ''), /must load js\/link\/link\.js and js\/link\/link-park\.js/],
    ['link after db wrong: link.js after the page', h => h.replace('<script defer src="js/link/link.js"></script>\n', '').replace('<script defer src="js/ui/park-ui.js"></script>', '<script defer src="js/link/link.js"></script>\n<script defer src="js/ui/park-ui.js"></script>'), /must load js\/link\/link\.js before/],
    ['config after rules', h => h.replace('<script defer src="js/link/link-config.js"></script>\n', '').replace('<script defer src="js/link/link.js"></script>', '<script defer src="js/link/link.js"></script>\n<script defer src="js/link/link-config.js"></script>'), /must load js\/link\/link-config\.js before js\/link\/link\.js/],
    ['screens after the page', h => h.replace('<script defer src="js/ui/park-link-ui.js"></script>\n', '').replace('<script defer src="js/ui/park-ui.js"></script>', '<script defer src="js/ui/park-ui.js"></script>\n<script defer src="js/ui/park-link-ui.js"></script>'), /must load js\/ui\/park-link-ui\.js before js\/ui\/park-ui\.js/],
  ]) {
    const tmp = copyFor('park');
    try {
      const f = path.join(tmp, 'dev-park.html');
      fs.writeFileSync(f, edit(fs.readFileSync(f, 'utf8')));
      assert.throws(() => build({ root: tmp, expose: true, minify: false }), re, label);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});
