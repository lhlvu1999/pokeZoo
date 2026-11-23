// Dev mode must never reach the release: tools/build_park.js is run on a TEMPORARY copy of the repository and the page and the bundle are
// searched for dev code. (No terser, no network: build({ minify: false, expose: true }) writes the joined bundle as it is.)
//   node --test tests/park-dev-build.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../tools/build_park.js');
const root = path.join(__dirname, '..');

/** A copy of what the build reads: the page, the three stylesheets and js/ (the dev files included, as in the repository). */
function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'park-build-'));
  fs.cpSync(path.join(root, 'js'), path.join(tmp, 'js'), { recursive: true, filter: f => !/park\.min\.js$|app\.min\.js$/.test(f) });
  fs.cpSync(path.join(root, 'css'), path.join(tmp, 'css'), { recursive: true });
  fs.copyFileSync(path.join(root, 'dev-park.html'), path.join(tmp, 'dev-park.html'));
  return tmp;
}
const DEV = /G\.ParkDev|ParkDevData|pk\.dev\.|park-dev|dev-data|dev-lab|dev-nursery|ParkDev/;

test('the source page has one dev block and the dev files exist (so the exclusion below is a real test)', () => {
  const html = fs.readFileSync(path.join(root, 'dev-park.html'), 'utf8');
  assert.equal(html.split('<!-- dev:begin -->').length, 2);
  for (const f of ['js/park/dev-data.js', 'js/park/dev.js', 'js/park/dev-lab.js', 'js/park/dev-nursery.js', 'js/ui/park-dev-ui.js', 'css/park-dev.css']) assert.ok(fs.existsSync(path.join(root, f)), f);
  assert.match(fs.readFileSync(path.join(root, 'js/park/dev.js'), 'utf8'), /G\.ParkDev/);
});

test('the release build strips the dev block: park.html and the bundle have no dev code and no G.ParkDev', () => {
  const tmp = copyRepo();
  try {
    build({ root: tmp, expose: true, minify: false });
    const page = fs.readFileSync(path.join(tmp, 'park.html'), 'utf8');
    const bundle = fs.readFileSync(path.join(tmp, 'js', 'park.min.js'), 'utf8');
    assert.ok(bundle.length > 100000, 'the bundle was written');
    assert.doesNotMatch(page, DEV, 'park.html mentions dev mode');
    assert.doesNotMatch(page, /dev:begin|dev:end/);
    assert.doesNotMatch(bundle, DEV, 'the bundle contains dev code');
    assert.ok(!bundle.includes('G.ParkDev'));
    assert.ok(!/\/\* js\/(park|ui)\/(park-)?dev[^ ]*\.js \*\//.test(bundle));
    assert.doesNotMatch(page, /park-dev\.css/);
    assert.match(page, /js\/park\.min\.js\?v=/);
    // the game itself is there (the guard did not strip too much) and the generic hooks are inert without a dev page
    assert.ok(bundle.includes('G.Park.ExploreHost') && bundle.includes('rescene'));
    assert.ok(bundle.includes('debug hook'), 'the optional explore hooks are the only trace');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the build refuses to go on when dev code leaks outside the dev block', () => {
  // a dev script listed with the game scripts
  let tmp = copyRepo();
  try {
    const f = path.join(tmp, 'dev-park.html');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<script defer src="js/ui/park-ui.js"></script>', '<script defer src="js/park/dev.js"></script>\n<script defer src="js/ui/park-ui.js"></script>'));
    assert.throws(() => build({ root: tmp, expose: true, minify: false }), /dev-mode file|dev block/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  // the dev block missing, or twice
  for (const edit of [h => h.replace('<!-- dev:begin -->', ''), h => h.replace('<!-- dev:end -->', '<!-- dev:end --><!-- dev:begin --><!-- dev:end -->')]) {
    tmp = copyRepo();
    try {
      const f = path.join(tmp, 'dev-park.html');
      fs.writeFileSync(f, edit(fs.readFileSync(f, 'utf8')));
      assert.throws(() => build({ root: tmp, expose: true, minify: false }), /dev block|markers/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  // a game script that mentions G.ParkDev
  tmp = copyRepo();
  try {
    const f = path.join(tmp, 'js/park/updater.js');
    fs.appendFileSync(f, '\n;if (G.ParkDev) G.ParkDev.x();\n');
    assert.throws(() => build({ root: tmp, expose: true, minify: false }), /dev-mode code/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('no production script or page outside the dev block mentions dev mode (only the optional hooks of js/explore and park-ui)', () => {
  const html = fs.readFileSync(path.join(root, 'dev-park.html'), 'utf8');
  const outside = html.replace(/<!-- dev:begin -->[\s\S]*?<!-- dev:end -->/, '');
  assert.doesNotMatch(outside, DEV);
  const files = [...html.matchAll(/src="(js\/[^"]+\.js)"/g)].map(m => m[1]).filter(f => !/dev-data|park\/dev\.js|dev-lab|dev-nursery|dev-link|dev-shiny|dev-requests|dev-research|dev-legends|dev-bond|dev-staff-events|dev-audio|park-dev-ui/.test(f));
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /ParkDev/, f);
});
