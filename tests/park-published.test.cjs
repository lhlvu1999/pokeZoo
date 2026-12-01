// Published parks (F-SOC tier 2, js/park/published.js and the rules of firestore.rules). NO live Firebase: the server is a fake that records writes, the
// reader's HTTP call is a fake fetch, and the rules are checked as text here (the real rules engine runs in tools/test_rules_emulator.js before a deploy).
//   node --test tests/park-published.test.cjs
// Covers: the trainer id typed by a person, availability (no account, no crypto, switched off), publish (consent, one batch of two documents, the signed
// codes, the daily cap, the error kinds), stop, visit by id (cache, offline copy, every failure kind, a document that does not check out is never shown),
// mute, report, erase, that the save is untouched, that no other module talks to a server, and the rules text (kill switch, no list, claims private).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');

const store = {};
const G = fx.boot({ store });
const P = G.Park;
const T = P.Trainer;
const PB = P.Published;
const C = P.TrainerConfig;
const clone = fx.clone;
const HOUR = 3600 * 1000;
const T0 = Date.UTC(2026, 11, 1, 12, 0, 0);

G.FIREBASE_CONFIG = { apiKey: 'AIzaTestKey', projectId: 'demo-project' };

const game = (name = 'Misty', starter = 25) => {
  const p = P.create(starter, 'Calm');
  T.setProfile(p, { name, motto: 'Water first' });
  return p;
};
const wipe = () => Object.keys(store).forEach(k => delete store[k]);

/** A fake Firestore: documents in a map, a batch that applies on commit, errors on demand, a log of every call. */
function fakeServer(uid = 'u1', o = {}) {
  const docs = new Map();
  const log = [];
  let clock = o.now || T0;
  const fb = { uid };
  const ts = () => ({ __ts: true });
  const resolve = data => {
    const out = {};
    for (const [k, v] of Object.entries(data)) out[k] = v && v.__ts ? { toMillis: () => clock } : v;
    return out;
  };
  const ref = (col, id) => ({ col, id, key: `${col}/${id}` });
  fb.fs = {
    collection: col => ({
      doc: id => {
        const r = ref(col, id);
        return {
          ...r,
          get: async () => {
            log.push(['get', r.key]);
            if (fb.failGet) throw { code: fb.failGet };
            return { exists: docs.has(r.key), data: () => docs.get(r.key) };
          },
          delete: async () => {
            log.push(['delete', r.key]);
            if (fb.fail) throw { code: fb.fail };
            docs.delete(r.key);
          },
          set: async data => {
            log.push(['set', r.key, data]);
            if (fb.fail) throw { code: fb.fail };
            docs.set(r.key, resolve(data));
          }
        };
      }
    }),
    batch: () => {
      const ops = [];
      return {
        set: (r, data) => ops.push(['set', r, data]),
        delete: r => ops.push(['delete', r]),
        commit: async () => {
          log.push(['commit', ops.map(x => [x[0], x[1].key])]);
          if (fb.fail) throw { code: fb.fail };
          for (const [kind, r, data] of ops) {
            if (kind === 'set') docs.set(r.key, resolve(data));
            else docs.delete(r.key);
          }
        }
      };
    }
  };
  return { fb, docs, log, ts, setNow: v => (clock = v), reads: () => log.filter(x => x[0] === 'get').length, writes: () => log.filter(x => x[0] === 'commit' || x[0] === 'set' || x[0] === 'delete') };
}

/** The reader's HTTP call: the Firestore REST document of a fake server's parkVisits/<id> (or a status code). */
function restOf(server, o = {}) {
  const calls = [];
  const f = async url => {
    calls.push(url);
    if (o.reject) throw new Error('offline');
    if (o.status) return { ok: false, status: o.status, json: async () => ({}) };
    const m = /parkVisits\/([^?]+)\?key=(.+)$/.exec(url);
    const d = m && server.docs.get('parkVisits/' + m[1]);
    if (!d) return { ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND' } }) };
    const fields = { v: { integerValue: String(d.v) }, card: { stringValue: d.card }, park: { stringValue: d.park }, at: { timestampValue: new Date(d.at.toMillis()).toISOString() } };
    return { ok: true, status: 200, json: async () => ({ name: 'x', fields: o.tamper ? o.tamper(fields) : fields }) };
  };
  f.calls = calls;
  return f;
}

/** Publishes `p` to a fake server and returns what a visitor's fetch will see. */
async function published(p, uid = 'u1', now = T0) {
  const s = fakeServer(uid, { now });
  const r = await PB.publish(p, p.parks[0].id, { consent: true, fb: s.fb, now, serverTimestamp: s.ts });
  assert.equal(r.ok, true, JSON.stringify(r));
  return { s, r, id: r.id };
}

// ---------------------------------------------------------------- the id a person types

test('a trainer id is read the way a person types it: dashes and spaces ignored, capitals fine, look-alikes (i l o) fixed; a code or a word is not an id', async () => {
  const k = await P.Signing.generate('e');
  const shown = P.Signing.showId(k.id);
  assert.equal(PB.idFromInput(shown), k.id);
  assert.equal(PB.idFromInput('  ' + shown.toUpperCase() + '  '), k.id);
  assert.equal(PB.idFromInput(shown.replace('-', ' ')), k.id);
  assert.equal(PB.idFromInput('abcdeIfghj'), 'abcde1fghj', 'I is read as 1');
  assert.equal(PB.idFromInput('abcdeOfghj'), 'abcde0fghj', 'O is read as 0');
  for (const bad of ['', null, undefined, 'abcde', 'abcde-fghij-k', 'abcde-fghiu', 'PPK1-abc-12345678', 'unicorns12', 'zzzzzzzzzu', '0123456789012']) assert.equal(PB.idFromInput(bad), '', String(bad));
});

// ---------------------------------------------------------------- availability

test('availability: no account, a guest, no signatures or a switch that is off each say why, in one line, and the codes keep working', async () => {
  const s = fakeServer();
  assert.equal(PB.availability({ fb: s.fb }).ok, true);
  for (const fb of [null, {}, { fs: s.fb.fs }, { uid: 'u', fs: null }]) {
    const a = PB.availability({ fb });
    assert.equal(a.ok, false);
    assert.equal(a.kind, 'signin');
    assert.match(a.why, /account that is signed in/);
  }
  C.PUBLISH.enabled = false;
  try {
    assert.equal(PB.availability({ fb: s.fb }).kind, 'off');
    assert.equal((await PB.lookup('abcde0fghj', { fetch: () => assert.fail('no request when switched off') })).kind, 'off');
    assert.equal((await PB.publish(game(), 'x', { consent: true, fb: s.fb })).kind, 'off');
  } finally {
    C.PUBLISH.enabled = true;
  }
  const p = game();
  assert.equal((await PB.status(p, { fb: null })).ok, false);
  assert.equal((await PB.publish(p, p.parks[0].id, { consent: true, fb: null })).kind, 'signin');
  assert.equal(T.share(p, 'card').ok, true, 'codes still work');
});

// ---------------------------------------------------------------- publish

test('publish needs consent: without it nothing is written, not even a signed code is made', async () => {
  const p = game();
  const s = fakeServer();
  for (const consent of [undefined, false, 'yes', 1]) {
    const r = await PB.publish(p, p.parks[0].id, { consent, fb: s.fb, now: T0, serverTimestamp: s.ts });
    assert.equal(r.ok, false);
    assert.equal(r.kind, 'consent');
  }
  assert.equal(s.log.length, 0, 'the server was not touched');
  assert.equal(T.ownId(p), '', 'and no key pair was made for it');
});

test('publish writes ONE batch of two documents: the private claim {uid, at} and the public {v, at, card, park}; both codes are signed by the trainer id of the documents', async () => {
  const p = game();
  const { s, r, id } = await published(p, 'acct-uid-ZZ9q');
  assert.equal(r.created, true, 'the first publish made the key pair: the caller saves the park');
  assert.equal(id, T.ownId(p));
  assert.deepEqual(s.writes().map(x => x[0]), ['commit'], 'one batch, no other write');
  assert.deepEqual(s.log.find(x => x[0] === 'commit')[1], [['set', `parkClaims/${id}`], ['set', `parkVisits/${id}`]]);
  const claim = s.docs.get(`parkClaims/${id}`);
  assert.deepEqual(Object.keys(claim).sort(), ['at', 'uid']);
  assert.equal(claim.uid, 'acct-uid-ZZ9q');
  const v = s.docs.get(`parkVisits/${id}`);
  assert.deepEqual(Object.keys(v).sort(), ['at', 'card', 'park', 'v'], 'nothing else: no account id, no email, no free text');
  assert.equal(v.v, 1);
  assert.doesNotMatch(JSON.stringify([v.card, v.park, v.v]), /acct-uid-ZZ9q/, 'the account id is not in the public document');
  for (const [kind, code] of [['card', v.card], ['park', v.park]]) {
    const d = T.decode(code);
    assert.equal(d.ok, true);
    assert.equal(d.view.kind, kind);
    assert.equal(d.signed.id, id);
    assert.equal((await T.verify(d)).ok, true, kind + ' verifies');
    assert.ok(code.length <= C.LIMITS.code);
  }
  assert.ok(v.card.length + v.park.length <= C.PUBLISH.docChars);
  assert.equal(JSON.parse(store['pk.pub.v1']).id, id, 'the device remembers when');
});

test('the codes a real publish makes fit the rule: the id is 10 characters, a code is PPK2-<payload>-<id>-<86 signature characters> of at most 3400 characters', async () => {
  const rules = fs.readFileSync(path.join(fx.root, 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n');
  const idRe = /function trainerId\(s\) \{ return s is string && s\.matches\('([^']+)'\); \}/.exec(rules);
  const codeRe = /function parkCode\(c, id\) \{ return c is string && c\.size\(\) <= (\d+) && c\.matches\('([^']+)' \+ id \+ '([^']+)'\); \}/.exec(rules);
  assert.ok(idRe && codeRe, 'the two helpers are in the rules');
  assert.equal(+codeRe[1], C.LIMITS.code, 'the rule limit is the code limit of the game');
  const id = new RegExp(idRe[1]);
  const code = (i) => new RegExp(codeRe[2] + i + codeRe[3]);
  for (const [name, mk] of [['plain', game], ['multi-byte names', () => game('日'.repeat(C.LIMITS.name), 25)]]) {
    const p = mk();
    const { s, id: tid } = await published(p);
    assert.match(tid, id, name);
    const v = s.docs.get(`parkVisits/${tid}`);
    assert.match(v.card, code(tid), name + ' card');
    assert.match(v.park, code(tid), name + ' park');
    assert.doesNotMatch(v.card, code('abcde0fghj'), 'a code of another trainer does not fit');
  }
  assert.doesNotMatch('ABCDE0FGHJ', id);
  assert.doesNotMatch('abcde0fgh', id);
  assert.doesNotMatch('abcde0fghu', id, 'u is not in the alphabet');
});

test('the daily cap: a second publish inside the window is refused before any write; after the window it works; stopping does not open it', async () => {
  const p = game();
  const { s, id } = await published(p);
  const again = async at => PB.publish(p, p.parks[0].id, { consent: true, fb: s.fb, now: at, serverTimestamp: s.ts });
  s.log.length = 0;
  const early = await again(T0 + 2 * HOUR);
  assert.equal(early.ok, false);
  assert.equal(early.kind, 'cooldown');
  assert.ok(early.nextAt >= T0 + 22 * HOUR);
  assert.deepEqual(s.writes(), [], 'refused on the device, no write was tried');
  const st = await PB.status(p, { fb: s.fb, now: T0 + HOUR });
  assert.equal(JSON.stringify([st.ok, st.published, st.id]), JSON.stringify([true, true, id]));
  assert.ok(st.nextAt >= T0 + 22 * HOUR);
  // stop: the public document is deleted at once (the claim stays), and publishing again the same day is still refused
  const stop = await PB.unpublish(p, { fb: s.fb });
  assert.equal(stop.ok, true);
  assert.equal(s.docs.has(`parkVisits/${id}`), false);
  assert.equal(s.docs.has(`parkClaims/${id}`), true, 'the claim stays so the cap holds');
  assert.equal((await again(T0 + 3 * HOUR)).kind, 'cooldown');
  s.setNow(T0 + 23 * HOUR);
  const later = await again(T0 + 23 * HOUR);
  assert.equal(later.ok, true, JSON.stringify(later));
  assert.equal(later.created, false, 'the key pair already existed');
  assert.equal(s.docs.has(`parkVisits/${id}`), true);
});

test('the server\'s answers: permission-denied, resource-exhausted, sign in and a lost connection each have their own kind and line; nothing is remembered as published', async () => {
  const cases = [['permission-denied', 'denied', /did not accept/], ['resource-exhausted', 'resting', /resting today/], ['unauthenticated', 'signin', /Sign in again/], ['unavailable', 'offline', /offline/], [undefined, 'offline', /offline/]];
  for (const [code, kind, why] of cases) {
    wipe();
    const p = game();
    const s = fakeServer();
    s.fb.fail = code === undefined ? 'network' : code;
    const r = await PB.publish(p, p.parks[0].id, { consent: true, fb: s.fb, now: T0, serverTimestamp: s.ts });
    assert.equal(r.ok, false, kind);
    assert.equal(r.kind, kind);
    assert.match(r.why, why);
    assert.equal(store['pk.pub.v1'], undefined, 'not remembered');
    assert.equal(s.docs.size, 0);
  }
});

test('publish never changes the save beyond the key pair; a park that does not exist is refused; publishing is the same for a trainer with several parks (only the chosen one goes)', async () => {
  const p = game();
  const before = JSON.stringify({ ...p, trainer: undefined });
  const s = fakeServer();
  assert.equal((await PB.publish(p, 'nope', { consent: true, fb: s.fb, now: T0, serverTimestamp: s.ts })).kind, 'park');
  const { s: s2, id } = await published(p);
  assert.equal(JSON.stringify({ ...p, trainer: undefined }), before, 'coins, residents, buildings, everything stays');
  assert.deepEqual(Object.keys(p.trainer.key).sort(), ['a', 'jwk', 'id', 'k'].sort());
  const parkView = T.decode(s2.docs.get(`parkVisits/${id}`).park).view;
  assert.equal(parkView.name, p.parks[0].name);
});

// ---------------------------------------------------------------- visit by id

test('visit by id: ONE plain read, no sign-in (REST with the project and the public key), the codes are decoded and verified, and the result is the signed card and park of that id', async () => {
  const p = game();
  const { s, id } = await published(p);
  const f = restOf(s);
  const r = await PB.lookup(P.Signing.showId(id), { fetch: f, now: T0 + HOUR });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(f.calls.length, 1, 'one read');
  assert.match(f.calls[0], new RegExp(`^https://firestore\\.googleapis\\.com/v1/projects/demo-project/databases/\\(default\\)/documents/parkVisits/${id}\\?key=AIzaTestKey$`));
  assert.deepEqual(Array.from(r.items, i => i.kind), ['card', 'park']);
  for (const it of r.items) {
    assert.equal(it.sid, id);
    assert.equal(it.view.kind, it.kind);
    assert.equal((await T.verify(T.decode(it.code))).ok, true);
  }
  assert.equal(r.items[0].view.name, 'Misty');
  assert.equal(r.stale, false);
  assert.equal(r.at, T0);
  assert.equal(s.reads(), 0, 'the SDK is not used to read');
});

test('a visit is kept a day on the device (no second read), an older copy is shown when the server cannot be reached, and a refresh asks again', async () => {
  wipe();
  const { s, id } = await published(game());
  const f = restOf(s);
  await PB.lookup(id, { fetch: f, now: T0 });
  assert.equal(f.calls.length, 1);
  const again = await PB.lookup(id, { fetch: f, now: T0 + 5 * HOUR });
  assert.equal(again.ok, true);
  assert.equal(f.calls.length, 1, 'served from the device');
  assert.equal(again.stale, false);
  const past = T0 + 30 * HOUR;
  const dead = restOf(s, { reject: true });
  const old = await PB.lookup(id, { fetch: dead, now: past });
  assert.equal(old.ok, true, 'offline: the older copy');
  assert.equal(old.stale, true);
  assert.equal(dead.calls.length, 1, 'the server was tried first');
  const closed = await PB.lookup(id, { fetch: restOf(s, { status: 403 }), now: past });
  assert.equal(JSON.stringify([closed.ok, closed.kind]), JSON.stringify([false, 'closed']), 'a closed server shows nothing, not even the copy');
  const gone = await PB.lookup(id, { fetch: restOf(fakeServer()), now: past });
  assert.equal(JSON.stringify([gone.ok, gone.kind]), JSON.stringify([false, 'notfound']), 'a park that was stopped is not shown from the copy either');
  const resting = await PB.lookup(id, { fetch: restOf(s, { status: 429 }), now: past });
  assert.equal(resting.ok, true, 'a quota that is out also falls back to the copy');
  assert.equal(resting.stale, true);
  const fresh = await PB.lookup(id, { fetch: f, now: past, refresh: true });
  assert.equal(fresh.stale, false);
  assert.equal(f.calls.length, 2);
  // the cache keeps at most `cacheMax` trainers
  const c = JSON.parse(store['pk.visits.v1']);
  assert.ok(Object.keys(c).length <= C.PUBLISH.cacheMax);
});

test('every failure of a visit has its own kind and one line, and a failed visit shows nothing: not found, resting, closed, offline, a bad id, no config', async () => {
  wipe();
  const s = fakeServer();
  const id = 'abcde0fghj';
  const k = async (o, input = id) => PB.lookup(input, { now: T0, ...o });
  assert.equal((await k({ fetch: restOf(s) })).kind, 'notfound');
  assert.match((await k({ fetch: restOf(s) })).why, /Nobody has published/);
  assert.equal((await k({ fetch: restOf(s, { status: 429 }) })).kind, 'resting');
  assert.match((await k({ fetch: restOf(s, { status: 429 }) })).why, /resting today.*code/i);
  for (const st of [401, 403]) assert.equal((await k({ fetch: restOf(s, { status: st }) })).kind, 'closed');
  assert.equal((await k({ fetch: restOf(s, { status: 500 }) })).kind, 'error');
  assert.equal((await k({ fetch: restOf(s, { reject: true }) })).kind, 'offline');
  assert.equal((await k({ fetch: null })).kind, 'offline');
  assert.equal((await k({ fetch: restOf(s) }, 'not an id')).kind, 'badid');
  const had = G.FIREBASE_CONFIG;
  G.FIREBASE_CONFIG = null;
  try {
    assert.equal((await k({ fetch: restOf(s) })).kind, 'off');
  } finally {
    G.FIREBASE_CONFIG = had;
  }
});

test('a published document that does not check out is NEVER shown: a tampered code, a code of another trainer, the wrong kind, a missing card, an unsigned code', async () => {
  wipe();
  const mine = await published(game('Misty'), 'u1');
  const other = await published(game('Brock', 74), 'u2');
  const vm = mine.s.docs.get(`parkVisits/${mine.id}`);
  const vo = other.s.docs.get(`parkVisits/${other.id}`);
  const flip = (code, at) => code.slice(0, at) + (code[at] === 'A' ? 'B' : 'A') + code.slice(at + 1);
  const look = async (tamper, id = mine.id) => PB.lookup(id, { fetch: restOf(mine.s, { tamper }), now: T0, refresh: true });
  const str = v => ({ stringValue: v });
  // a signature that was changed
  let r = await look(f => ({ ...f, card: str(flip(vm.card, vm.card.length - 5)), park: str(flip(vm.park, vm.park.length - 5)) }));
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'invalid');
  // a payload that was changed
  r = await look(f => ({ ...f, card: str(flip(vm.card, 20)), park: str(flip(vm.park, 20)) }));
  assert.equal(r.ok, false, 'a changed payload');
  // the document of another trainer put under this id (a squatter copying a valid code of someone else)
  r = await look(f => ({ ...f, card: str(vo.card), park: str(vo.park) }));
  assert.equal(r.ok, false, 'a valid code, but not signed by this id');
  assert.equal(r.kind, 'invalid');
  // one good and one bad: only the good one is shown
  r = await look(f => ({ ...f, park: str(vo.park) }));
  assert.equal(r.ok, true);
  assert.deepEqual(Array.from(r.items, i => i.kind), ['card']);
  // a card code where the park should be: the wrong kind is dropped
  r = await look(f => ({ ...f, park: str(vm.card) }));
  assert.deepEqual(Array.from(r.items, i => i.kind), ['card']);
  // no card at all, an unsigned PPK1 code, rubbish, too long
  assert.equal((await look(f => ({ ...f, card: str('') }))).ok, false);
  assert.equal((await look(f => ({ ...f, card: str(T.share(game(), 'card').code), park: str('') }))).ok, false, 'an unsigned older code is not a published park');
  assert.equal((await look(f => ({ ...f, card: str('<img src=x onerror=alert(1)>'), park: str('') }))).ok, false);
  assert.equal((await look(f => ({ ...f, card: str('A'.repeat(C.LIMITS.code + 1)) }))).ok, false);
  // a bad document is not cached: the next honest read shows the park
  const good = await PB.lookup(mine.id, { fetch: restOf(mine.s), now: T0 + 1, refresh: true });
  assert.equal(good.ok, true);
});

test('hide a trainer: a lookup of a hidden id says so and asks nothing; show again undoes it; the list is cut at the maximum', async () => {
  wipe();
  const { s, id } = await published(game());
  const f = restOf(s);
  assert.equal(PB.mute(id).ok, true);
  assert.equal(PB.isMuted(id), true);
  const r = await PB.lookup(id, { fetch: f, now: T0 });
  assert.equal(JSON.stringify([r.ok, r.kind, r.id]), JSON.stringify([false, 'muted', id]));
  assert.equal(f.calls.length, 0);
  PB.unmute(id);
  assert.equal((await PB.lookup(id, { fetch: f, now: T0 })).ok, true);
  assert.equal(PB.mute('nonsense').ok, false);
  for (let i = 0; i < C.PUBLISH.mutedMax + 10; i++) PB.mute(('0000000000' + i.toString(32)).slice(-10));
  assert.equal(PB.muted().length, C.PUBLISH.mutedMax);
});

// ---------------------------------------------------------------- report

test('report: a fixed reason, written by the reporter to parkReports/<id>__<uid>, three a day per device, already-reported is fine, and a guest cannot', async () => {
  wipe();
  const s = fakeServer('u7');
  const id = 'abcde0fghj';
  const ts = s.ts;
  assert.equal((await PB.report(id, 'because I said so', { fb: s.fb, now: T0, serverTimestamp: ts })).kind, 'reason');
  assert.equal((await PB.report('bad id', 'spam', { fb: s.fb, now: T0, serverTimestamp: ts })).kind, 'badid');
  assert.equal((await PB.report(id, 'spam', { fb: null, now: T0 })).kind, 'signin');
  assert.equal(s.docs.size, 0);
  const r = await PB.report(P.Signing.showId(id), 'impersonation', { fb: s.fb, now: T0, serverTimestamp: ts });
  assert.equal(r.ok, true);
  const doc = s.docs.get(`parkReports/${id}__u7`);
  assert.deepEqual(Object.keys(doc).sort(), ['at', 'by', 'id', 'why']);
  assert.equal(JSON.stringify([doc.id, doc.why, doc.by]), JSON.stringify([id, 'impersonation', 'u7']));
  for (const x of ['aaaaa00000', 'bbbbb00000']) assert.equal((await PB.report(x, 'spam', { fb: s.fb, now: T0, serverTimestamp: ts })).ok, true);
  const fourth = await PB.report('ccccc00000', 'spam', { fb: s.fb, now: T0, serverTimestamp: ts });
  assert.equal(fourth.kind, 'limit');
  assert.equal(s.docs.has('parkReports/ccccc00000__u7'), false);
  assert.equal((await PB.report('ccccc00000', 'spam', { fb: s.fb, now: T0 + 25 * HOUR, serverTimestamp: ts })).ok, true, 'a new day');
  const dup = fakeServer('u7');
  dup.fb.fail = 'permission-denied';
  wipe();
  assert.equal(JSON.stringify(await PB.report(id, 'spam', { fb: dup.fb, now: T0, serverTimestamp: ts })), '{"ok":true,"again":true}', 'the same account twice: nothing more to do');
});

// ---------------------------------------------------------------- erase

test('deleting the account deletes the public document (and the claim when the rules allow it); it never throws', async () => {
  wipe();
  const p = game();
  const { s, id } = await published(p);
  G.DB = { save: { park: p } };
  await PB.erase({ fb: s.fb });
  assert.equal(s.docs.has(`parkVisits/${id}`), false);
  assert.equal(s.docs.has(`parkClaims/${id}`), false);
  assert.equal(store['pk.pub.v1'], 'null');
  const bad = fakeServer();
  bad.fb.fail = 'permission-denied';
  await PB.erase({ fb: bad.fb });
  await PB.erase({ fb: null });
  delete G.DB;
});

// ---------------------------------------------------------------- nothing else talks to a server, and Survivor is untouched

test('only published.js talks to a server: no other park module, and no screen, has a request in it; published.js holds no Survivor and no save code', () => {
  const strip = s => s.replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, '$1');
  const read = f => strip(fs.readFileSync(path.join(fx.root, f), 'utf8'));
  for (const f of ['js/park/signing.js', 'js/park/trainer.js', 'js/park/trainer-config.js', 'js/ui/park-trainer-ui.js'])
    assert.doesNotMatch(read(f), /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|firebase|firestore|import\(/i, f);
  const src = read('js/park/published.js');
  assert.doesNotMatch(src, /G\.Link|G\.Survivor|G\.DB\.commit|G\.DB\.save\s*=|Math\.random/, 'it never writes the save and never touches the Survivor link');
  assert.match(src, /firestore\.googleapis\.com/);
  const ls = (src.match(/localStorage\.[a-z]+Item\(\s*[a-zA-Z]+/g) || []).length;
  assert.ok(ls <= 3);
});

test('Survivor stays separate: the game bundle sources hold no Published, and the Survivor link never reads the published documents', () => {
  const index = fs.readFileSync(path.join(fx.root, 'dev.html'), 'utf8');
  assert.doesNotMatch(index, /park\/published\.js/, 'the game page does not load it');
  const park = fs.readFileSync(path.join(fx.root, 'dev-park.html'), 'utf8');
  assert.match(park, /<script defer src="js\/park\/published\.js"><\/script>/);
  for (const f of fs.readdirSync(path.join(fx.root, 'js/link')).filter(n => n.endsWith('.js')))
    assert.doesNotMatch(fs.readFileSync(path.join(fx.root, 'js/link', f), 'utf8'), /Published|parkVisits|parkClaims/, f);
});

// ---------------------------------------------------------------- the rules text

test('the rules text: a kill switch, public read by id and no list, the claim private and capped, owner-only writes, a fixed list of reasons, the closed default last', () => {
  const raw = fs.readFileSync(path.join(fx.root, 'firestore.rules'), 'utf8');
  assert.ok(raw.includes('\r\n'), 'the file keeps its CRLF line endings');
  const rules = raw.replace(/\r\n/g, '\n');
  const at = rules.indexOf('published parks (Pokémon Park tier 2');
  assert.ok(at > 0);
  const block = rules.slice(at, rules.indexOf('// To delete all your records on account deletion'));
  assert.match(block, /function parkOpen\(\) \{ return true; \}/, 'the switch ships open');
  assert.equal((block.match(/parkOpen\(\)/g) || []).length >= 6, true, 'every read, publish and report goes through it');
  assert.match(block, /match \/parkVisits\/\{id\} \{\n\s+allow get: if parkOpen\(\);\n\s+allow list: if false;/, 'public by id, never listed');
  assert.match(block, /allow delete: if signedIn\(\) && \(get\(claimPath\(id\)\)\.data\.uid == me\(\) \|\| admin\(\)\);/, 'an owner can always stop (not behind the switch)');
  assert.match(block, /getAfter\(claimPath\(id\)\)\.data\.uid == me\(\)/, 'a visit only with the claim of the same account');
  assert.match(block, /d\.keys\(\)\.hasOnly\(\['v', 'at', 'card', 'park'\]\)/);
  assert.match(block, /d\.at == request\.time/, 'the time is the server\'s');
  assert.equal((block.match(/every\(resource\.data\.at, 72000\)/g) || []).length, 2, 'the 20-hour cap on the claim and on the visit');
  assert.match(block, /allow get: if signedIn\(\) && \(resource == null \|\| resource\.data\.uid == me\(\) \|\| admin\(\)\);/, 'the claim is private');
  assert.match(block, /request\.time > resource\.data\.at \+ duration\.value\(72000, 's'\)/, 'a claim cannot be deleted to get around the cap');
  assert.match(block, /request\.resource\.data\.why in \['offensive', 'impersonation', 'spam', 'other'\]/);
  assert.equal(JSON.stringify(C.PUBLISH.reasons), JSON.stringify(['offensive', 'impersonation', 'spam', 'other']), 'the client and the rules agree on the reasons');
  assert.match(block, /rid == request\.resource\.data\.id \+ '__' \+ me\(\)/, 'one report per trainer and account');
  assert.match(block, /match \/parkReports\/\{rid\} \{\n\s+allow read, delete: if admin\(\);/);
  assert.doesNotMatch(block, /allow (read|write): if true/);
  // the old rules are untouched and the closed default is still the last match
  assert.match(rules, /match \/saves\/\{uid\}/);
  assert.ok(rules.lastIndexOf('match /{document=**}') > rules.indexOf('match /parkReports/'), 'the closed default comes last');
  assert.equal(C.PUBLISH.cooldownMs, 22 * HOUR, 'the client waits a little longer than the rules do (20 hours)');
});

// ---------------------------------------------------------------- the words of it, in every language

test('every line published.js can say, and the texts of the Publish card and of Look by id, are translated into the five languages', () => {
  const H = require('./park-i18n-harness.cjs');
  const src = fs.readFileSync(path.join(fx.root, 'js/park/published.js'), 'utf8');
  const said = new Set();
  for (const m of src.matchAll(/(?:fail\(\s*"[a-z]+"\s*,\s*|const (?:REST|OFFLINE) = )"((?:[^"\\]|\\.)+)"/g)) said.add(m[1].replace(/\\"/g, '"'));
  for (const m of src.matchAll(/why: "((?:[^"\\]|\\.)+)"/g)) said.add(m[1]);
  assert.ok(said.size >= 22, 'the lines were collected: ' + said.size);
  const ui = [
    'Publish my park', 'Update my published park', 'Stop publishing', 'I understand what becomes public.', 'Published', 'Not published.', 'Last update {x}.',
    'Others find you with the trainer id', 'The next update opens {x}.', 'You can publish again {x}.', 'Publishing…', 'Stopping…', 'Stopped. Your public copy is deleted.',
    'Published. Others can visit you with the trainer id {x}.', 'Shown with your card:', '(choose another park with the buttons in Share)', 'Published by trainer',
    'This is a copy saved on this device: the server could not be reached.', 'Hide this trainer', 'Show this trainer again', 'Report', 'Send report', 'Offensive',
    'Impersonation', 'Spam', 'Something else', 'Thank you. The report was sent.', 'Looking for that trainer…', 'Code or trainer id', 'PPK{x}-… or abcde-fghij',
    'Hidden on this device. You will not see this trainer until you show them again.', 'Your trainer id is made with your first signed code.'
  ];
  const uiSrc = fs.readFileSync(path.join(fx.root, 'js/ui/park-trainer-ui.js'), 'utf8');
  for (const t of ui) assert.ok(uiSrc.includes(t.replace('{x}', '${')) || uiSrc.includes(t.split('{x}')[0]), 'the screen says: ' + t);
  const privacy = /data-publish-privacy>([^<]+)</.exec(uiSrc)[1];
  const opt = /<p class="pk-muted">(Opt in[^<]+)<\/p>/.exec(uiSrc)[1];
  const look = /<p class="pk-muted">(Paste the code[^<]+)<\/p>/.exec(uiSrc)[1];
  for (const l of H.LANGS) {
    const T = H.translator(l);
    for (const t of [...said, ...ui, privacy, opt, look]) assert.ok(T.covers(t.replace(/\{x\}/g, '7')) || T.covers(t), `${l}: not translated: ${t.slice(0, 80)}`);
  }
});
