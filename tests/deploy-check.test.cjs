// tools/deploy_check.js: the artifact-set check of docs/park-deploy-runbook.md. A tiny valid release is made in a temp folder (every file the check needs,
// a git repository with no secrets), the check passes on it, and each way a release can be wrong makes it fail: a stale fingerprint, a Dev mode in the park
// bundle, a park in the game bundle, a missing language bundle, a token in a tracked file, an open maintenance switch, a missing kill switch.
//   node --test tests/deploy-check.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.join(__dirname, '..');
const LANGS = ['fr', 'it', 'pt-BR', 'zh-Hans', 'zh-Hant'];

function release() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploycheck-'));
  const put = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  };
  put('tools/deploy_check.js', fs.readFileSync(path.join(root, 'tools/deploy_check.js'), 'utf8'));
  const V = 'abcdef0123',
    PV = '0123456789',
    L = 'fedcba9876',
    M = '1122334455';
  put('index.html', `<script src="js/core/locales.js?v=${L}"></script><script defer src="js/app.min.js?v=${V}"></script>`);
  put('park.html', `<meta name="robots" content="noindex"><script src="js/core/locales.js?v=${L}" data-park></script><script src="assets/park/manifest.js?v=${M}"></script><script defer src="js/park.min.js?v=${PV}"></script>`);
  put('version.json', JSON.stringify({ v: V, at: 'x' }));
  put('park-version.json', JSON.stringify({ v: PV, at: 'x' }));
  put('js/app.min.js', 'var game=1;');
  put('js/park.min.js', 'var park=1;');
  put('js/main.js', 'const MAINTENANCE = false;');
  const files = Array.from({ length: 260 }, (_, i) => `props/p${i}.png`);
  put('assets/park/manifest.json', JSON.stringify({ v: 1, ver: 'verOfArt', files }));
  put('assets/park/manifest.js', 'window.PARK_ART={"ver":"verOfArt"};');
  for (const f of files) put('assets/park/' + f, 'png');
  for (let i = 0; i < 260; i++) put(`assets/park/ready/props/p${i}.png`, 'png');
  for (const f of ['404.html', 'robots.txt', 'sitemap.xml', 'manifest.webmanifest', 'favicon.ico', 'js/core/updater.js', 'js/park/updater.js', 'js/core/firebase-config.js', 'js/core/locales.js', 'firestore.indexes.json', 'css/style.css', 'css/park.css'])
    put(f, 'x');
  put('CNAME', 'pokesurvivor.com\n');
  put('sw.js', "const first = ['./park.html'];");
  put('firebase.json', '{"firestore":{"rules":"firestore.rules"}}');
  put('firestore.rules', "service cloud.firestore {\n match /databases/{d}/documents {\n match /saves/{uid} { allow read: if true; }\n function parkOpen() { return true; }\n match /parkVisits/{id} { allow get: if parkOpen(); }\n match /{document=**} {\n allow read, write: if false;\n }\n }\n}\n");
  for (const l of LANGS) {
    put(`js/lang/${l}.js`, 'x');
    put(`js/lang/park-${l}.js`, 'x');
  }
  const git = (...a) => cp.execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'release');
  return {
    dir,
    put,
    commit: () => (git('add', '-A'), git('commit', '-q', '-m', 'change')),
    run: () => {
      const r = cp.spawnSync('node', ['tools/deploy_check.js', '--json'], { cwd: dir, encoding: 'utf8' });
      const j = JSON.parse(r.stdout);
      return { status: r.status, fails: j.results.filter(x => x.level === 'fail').map(x => x.name), warns: j.results.filter(x => x.level === 'warn').map(x => x.name), all: j };
    }
  };
}

test('a complete release passes: every check is ok and the exit code is 0', () => {
  const r = release();
  const x = r.run();
  assert.deepEqual(x.fails, []);
  assert.equal(x.status, 0);
  assert.equal(x.warns.length, 0, x.warns.join('; '));
  assert.ok(x.all.results.length >= 20, 'the checks ran: ' + x.all.results.length);
  assert.equal(x.all.ok, true);
});

test('every way a release can be wrong is caught', () => {
  const cases = [
    ['a stale game fingerprint', r => r.put('version.json', JSON.stringify({ v: '9999999999' })), /game bundle of version\.json/],
    ['a stale park fingerprint', r => r.put('park-version.json', JSON.stringify({ v: '9999999999' })), /park bundle of park-version\.json/],
    ['a Dev mode in the park bundle', r => r.put('js/park.min.js', 'G.ParkDev={}'), /no Dev mode/],
    ['park code in the game bundle', r => r.put('js/app.min.js', 'G.Park.Residents={}'), /holds no park code/],
    ['a missing language bundle', r => fs.rmSync(path.join(r.dir, 'js/lang/park-it.js')), /language bundles/],
    ['a missing required file', r => fs.rmSync(path.join(r.dir, 'park.html')), /required file/],
    ['a token in a tracked file', r => r.put('docs/notes.txt', 'token ' + 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'), /private key or token/],
    ['a private key in a tracked file', r => r.put('tools/key.txt', '-----BEGIN ' + 'PRIVATE KEY-----\nabc'), /private key or token/],
    ['a service account file', r => r.put('serviceAccount.json', '{}'), /service-account/],
    ['maintenance left on', r => r.put('js/main.js', 'const MAINTENANCE = true;'), /maintenance mode is off/],
    ['the saves rules gone', r => r.put('firestore.rules', 'service cloud.firestore {}'), /saves rules/],
    ['published-parks rules without the kill switch', r => r.put('firestore.rules', fs.readFileSync(path.join(r.dir, 'firestore.rules'), 'utf8').replace('function parkOpen() { return true; }', '')), /kill switch/],
    ['Identity Platform in the config', r => r.put('firebase.json', '{"firestore":{"rules":"firestore.rules"},"auth":{"blocking":{}}}'), /Identity Platform/],
    ['a Dev tag in park.html', r => r.put('park.html', fs.readFileSync(path.join(r.dir, 'park.html'), 'utf8') + '<script src="js/park/dev.js?park-dev"></script>'), /no Dev mode/]
  ];
  for (const [name, mutate, expect] of cases) {
    const r = release();
    mutate(r);
    r.commit();
    const x = r.run();
    assert.equal(x.status, 1, name + ' must fail the check');
    assert.ok(x.fails.some(f => expect.test(f)), `${name}: ${x.fails.join(' | ')}`);
  }
});

test('an uncommitted change is a warning, not a failure (the runbook says to commit first)', () => {
  const r = release();
  r.put('docs/new.md', 'x');
  const x = r.run();
  assert.equal(x.status, 0);
  assert.ok(x.warns.some(w => /committed/.test(w)));
});

test('this repository passes its own check apart from what is not committed yet (the generated release files hold together)', () => {
  const r = cp.spawnSync('node', ['tools/deploy_check.js', '--json'], { cwd: root, encoding: 'utf8' });
  const j = JSON.parse(r.stdout);
  const fails = j.results.filter(x => x.level === 'fail').map(x => `${x.name}: ${x.detail}`);
  assert.deepEqual(fails, []);
});

test('--remote: after an upload it compares the live site with this folder (the same release passes; another version, a missing file and an unreachable site fail)', async () => {
  const http = require('node:http');
  const r = release();
  const serve = dir => new Promise(resolve => {
    const types = { '.json': 'application/json', '.png': 'image/png', '.html': 'text/html', '.js': 'text/javascript' };
    const srv = http.createServer((req, res) => {
      const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return (res.statusCode = 404), res.end();
      res.setHeader('content-type', types[path.extname(f)] || 'text/plain');
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const check = (srv, cwd = r.dir) => new Promise(resolve => {
    cp.execFile('node', ['tools/deploy_check.js', '--json', '--remote', `http://127.0.0.1:${srv.address().port}/`], { cwd }, (e, out) => {
      const j = JSON.parse(out);
      resolve({ fails: j.results.filter(x => x.level === 'fail').map(x => x.name), live: j.results.filter(x => /^live:/.test(x.name)).length });
    });
  });
  const same = await serve(r.dir);
  try {
    const x = await check(same);
    assert.deepEqual(x.fails, []);
    assert.ok(x.live >= 10, 'the live checks ran: ' + x.live);
  } finally {
    same.close();
  }
  // the site serves an older version
  const old = release();
  old.put('version.json', JSON.stringify({ v: 'ffffffffff' }));
  fs.rmSync(path.join(old.dir, 'js/lang/park-fr.js'));
  const srv = await serve(old.dir);
  try {
    const x = await check(srv);
    assert.ok(x.fails.some(f => /live: version\.json is the one/.test(f)), x.fails.join(' | '));
    assert.ok(x.fails.some(f => /park-fr\.js is served/.test(f)));
  } finally {
    srv.close();
  }
  // nothing there at all
  const dead = http.createServer().listen(0, '127.0.0.1');
  await new Promise(res => dead.on('listening', res));
  const port = dead.address().port;
  dead.close();
  const gone = await new Promise(resolve => cp.execFile('node', ['tools/deploy_check.js', '--json', '--remote', `http://127.0.0.1:${port}/`], { cwd: r.dir }, (e, out) => resolve(JSON.parse(out))));
  assert.equal(gone.ok, false);
});
