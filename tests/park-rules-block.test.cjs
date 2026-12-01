// tools/park_rules_block.js: puts the published-parks rules into the rules that are LIVE (which may be newer than this repository's file) without replacing
// them. Pure text work, no server:  node --test tests/park-rules-block.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const R = require('../tools/park_rules_block.js');
const root = path.join(__dirname, '..');
const own = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const lf = own.replace(/\r\n/g, '\n');
/** The repository's rules without the block: what older live rules look like. */
const older = () => {
  const a = lf.indexOf(R.BEGIN),
    e = lf.indexOf(R.END);
  return lf.slice(0, lf.lastIndexOf('\n', a)) + lf.slice(lf.indexOf('\n', e));
};

test('the block is the whole of the published-parks rules and nothing else: the three collections, the switch, the helpers; none of the old rules', () => {
  const b = R.blockOf(own);
  assert.match(b, /park-published-begin/);
  assert.match(b, /park-published-end/);
  for (const m of ['function parkOpen()', 'function trainerId(', 'function parkCode(', 'match /parkClaims/{id}', 'match /parkVisits/{id}', 'match /parkReports/{rid}']) assert.ok(b.includes(m), m);
  for (const m of ['match /saves/', 'match /lb/', 'match /{document=**}', 'function every(', 'function admin()']) assert.ok(!b.includes(m), 'not in the block: ' + m);
  assert.equal(b.includes('\r'), false);
});

test('merging into older live rules adds the block once, before the closed default, and keeps every old line', () => {
  const live = older();
  assert.ok(!/match\s*\/parkVisits/.test(live));
  const r = R.merge(live, R.blockOf(own));
  assert.equal(r.ok, true, r.why);
  const m = r.merged;
  assert.equal((m.match(/match \/parkVisits\//g) || []).length, 1);
  assert.ok(m.lastIndexOf('match /{document=**}') > m.indexOf('match /parkReports/'), 'the closed default is still the last rule');
  for (const line of live.split('\n').filter((x) => x.trim())) assert.ok(m.includes(line), 'an old line was lost: ' + line.slice(0, 60));
  // the same tool refuses to do it twice
  const again = R.merge(m, R.blockOf(own));
  assert.equal(again.ok, false);
  assert.match(again.why, /already have/);
});

test('line endings are kept: CRLF in, CRLF out; LF in, LF out', () => {
  const b = R.blockOf(own);
  const crlf = R.merge(older().replace(/\n/g, '\r\n'), b).merged;
  assert.ok(crlf.includes('\r\n') && !/[^\r]\n/.test(crlf));
  const plain = R.merge(older(), b).merged;
  assert.equal(plain.includes('\r'), false);
});

test('it refuses what it cannot do safely and says why: a helper missing, no closed default', () => {
  const b = R.blockOf(own);
  for (const h of R.HELPERS) {
    const broken = older().replace(new RegExp('function\\s+' + h + '\\s*\\('), 'function renamed_' + h + '(');
    const r = R.merge(broken, b);
    assert.equal(r.ok, false, h);
    assert.match(r.why, new RegExp(h + '\\(\\)'));
  }
  const noDefault = older().replace('match /{document=**}', 'match /{other=**}');
  assert.match(R.merge(noDefault, b).why, /closed default/);
});

test('the command line: --print gives the block, a file gives the merged rules, --check only checks, a missing file or an already merged file fails', () => {
  const run = (...a) => cp.spawnSync('node', [path.join(root, 'tools/park_rules_block.js'), ...a], { encoding: 'utf8' });
  assert.equal(run('--print').stdout, R.blockOf(own));
  const tmp = path.join(require('node:os').tmpdir(), 'live-rules-test.txt');
  fs.writeFileSync(tmp, older());
  const merged = run(tmp);
  assert.equal(merged.status, 0);
  assert.ok(merged.stdout.includes('match /parkVisits/{id}'));
  const check = run('--check', tmp);
  assert.equal(check.status, 0);
  assert.match(check.stdout, /can be merged/);
  assert.equal(run('--check', tmp + '.nope').status, 2);
  fs.writeFileSync(tmp, merged.stdout);
  assert.equal(run(tmp).status, 1, 'an already merged file is refused');
  fs.unlinkSync(tmp);
});
