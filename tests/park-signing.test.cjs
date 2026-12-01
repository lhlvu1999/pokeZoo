// Signed trainer codes (F-SOC tier 1, js/park/signing.js and trainer.js): the key pair (Ed25519, or ECDSA P-256 where Ed25519 is missing), the trainer id,
// the PPK2 code, sign / verify / tamper, the book (a signed entry belongs to its trainer id), the save (the key survives sanitize and merge). No server.
//   node --test tests/park-signing.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const T = P.Trainer;
const S = P.Signing;
const clone = fx.clone;

const game = (name = 'Misty', starter = 25) => {
  const p = P.create(starter, 'Calm');
  T.setProfile(p, { name, motto: 'Water first' });
  return p;
};
const flip = (code, at) => code.slice(0, at) + (code[at] === 'A' ? 'B' : 'A') + code.slice(at + 1);
// the base64url alphabet has '-' too: split a code by its fixed-size tail, never by the dashes
const parts = code => {
  const m = /^(PPK2)-(.+)-([0-9a-hjkmnp-tv-z]{10})-([A-Za-z0-9_-]{86})$/.exec(code);
  return [m[1], m[2], m[3], m[4]];
};
const b64 = s => T.codec.toBase64Url(s);

test('the algorithms: Ed25519 and ECDSA P-256 both make a key whose id is the hash of its public key, and the same key is always the same id', async () => {
  assert.equal(S.available(), true);
  for (const a of ['e', 'p']) {
    const k = await S.generate(a);
    assert.equal(k.a, a);
    assert.equal(S.keyLen(a), a === 'e' ? 32 : 65);
    assert.ok(S.wellFormedKey(a, k.k));
    assert.match(k.id, /^[0-9a-hjkmnp-tv-z]{10}$/);
    assert.equal(await S.idOf(a, k.k), k.id, 'the id is a function of the key');
    assert.equal(S.showId(k.id), k.id.slice(0, 5) + '-' + k.id.slice(5));
    assert.ok(S.cleanJwk(a, k.jwk), 'the private key is a whole JWK');
    const sig = await S.sign(k, 'payload');
    assert.equal(S.fromB64(sig).length, S.SIG_LEN);
    assert.equal(await S.verify(a, k.k, sig, 'payload'), true);
    assert.equal(await S.verify(a, k.k, sig, 'payloae'), false, 'another text');
    assert.equal(await S.verify(a, k.k, flip(sig, 3), 'payload'), false, 'a changed signature');
    const other = await S.generate(a);
    assert.notEqual(other.id, k.id);
    assert.equal(await S.verify(a, other.k, sig, 'payload'), false, 'another key');
  }
  // a key is not valid for the other algorithm, and rubbish never throws
  const e = await S.generate('e');
  assert.equal(S.wellFormedKey('p', e.k), false);
  assert.equal(await S.verify('p', e.k, 'x', 'y'), false);
  assert.equal(await S.verify('z', e.k, 'x', 'y'), false);
  assert.equal(await S.verify('e', 'not a key', 'x', 'y'), false);
});

test('a signed card: shareSigned makes the key pair on the first use, the code is PPK2, and verify() trusts it with the right id', async () => {
  const p = game();
  assert.equal(T.ownId(p), '', 'no key before the first signed code');
  const r = await T.shareSigned(p, 'card');
  assert.equal(r.ok, true);
  assert.equal(r.signed, true);
  assert.equal(r.created, true, 'the caller is told to save');
  assert.match(r.code, /^PPK2-[A-Za-z0-9_-]+-[0-9a-hjkmnp-tv-z]{10}-[A-Za-z0-9_-]{80,100}$/);
  assert.ok(r.code.length <= P.TrainerConfig.LIMITS.code, 'it fits the limit: ' + r.code.length);
  assert.equal(parts(r.code)[2], r.id);
  assert.equal(T.ownId(p), r.id);
  const d = T.decode(r.code);
  assert.equal(d.ok, true);
  assert.equal(d.view.name, 'Misty');
  assert.equal(d.signed.id, r.id, 'the shape says the id; it is not trusted yet');
  const v = await T.verify(d);
  assert.deepEqual(clone(v), { ok: true, signed: true, id: r.id });
  const again = await T.shareSigned(p, 'card');
  assert.equal(again.created, false, 'the same key the second time');
  assert.equal(again.id, r.id);
  assert.equal((await T.shareSigned(p, 'park', p.parks[0].id)).id, r.id, 'a park of the same account has the same trainer id');
});

test('both algorithms make codes that verify (a browser without Ed25519 gets P-256)', async () => {
  for (const a of ['e', 'p']) {
    const p = game();
    p.trainer.key = await S.generate(a);
    const r = await T.shareSigned(p, 'park', p.parks[0].id);
    assert.equal(r.created, false);
    const d = T.decode(r.code);
    assert.equal(d.signed.a, a);
    assert.equal((await T.verify(d)).ok, true, a);
  }
});

test('TAMPER: any change to the payload, the id, the signature or the key makes verify() refuse, and nothing signed is trusted by decode() alone', async () => {
  const p = game();
  const r = await T.shareSigned(p, 'card');
  const [, payload, id, sig] = parts(r.code);
  const text = Buffer.from(payload, 'base64url').toString('utf8');
  const edited = o => `PPK2-${b64(JSON.stringify(o))}-${id}-${sig}`;
  const raw = JSON.parse(text);
  const cases = {
    'a changed name': edited({ ...raw, w: { ...raw.w, name: 'Eve' } }),
    'a changed rank': edited({ ...raw, w: { ...raw.w, rank: 9 } }),
    'a changed signature': `PPK2-${payload}-${id}-${flip(sig, 5)}`,
    'another id': `PPK2-${payload}-${id.slice(0, 9)}${id[9] === '0' ? '1' : '0'}-${sig}`,
    'the key of someone else': await (async () => {
      const k = await S.generate('e');
      return `PPK2-${b64(JSON.stringify({ ...raw, a: 'e', k: k.k }))}-${id}-${sig}`;
    })(),
    'a signature of another code': await (async () => {
      const q = game('Eve');
      q.trainer.key = p.trainer.key; // the same key signs something else
      const other = await T.shareSigned(q, 'card');
      return `PPK2-${payload}-${id}-${parts(other.code)[3]}`;
    })()
  };
  for (const [what, code] of Object.entries(cases)) {
    const d = T.decode(code);
    if (d.ok) {
      assert.ok(d.signed, what + ': a signed code reads as signed (and untrusted)');
      const v = await T.verify(d);
      assert.equal(v.ok, false, what);
      assert.match(v.why, /changed after it was made|damaged/, what);
    } else assert.match(d.why, /damaged|does not look/, what); // cut off by the shape check: also a refusal
  }
  // the keep() of a signed code needs the verified answer
  const d = T.decode(r.code);
  const q = game('Brock');
  assert.equal(T.keep(q, r.code).ok, false, 'not without verify');
  assert.match(T.keep(q, r.code).why, /Check the signature/);
  assert.deepEqual(Array.from(q.trainer.book), []);
  assert.equal(T.keep(q, r.code, { verified: true }).ok, true);
});

test('shape errors: wrong prefix, wrong lengths, a PPK1 body under a PPK2 name, the older versions, rubbish', async () => {
  const p = game();
  const r = await T.shareSigned(p, 'card');
  const [, payload, id, sig] = parts(r.code);
  for (const bad of [
    `PPK2-${payload}-${id}-${sig.slice(0, 60)}`,
    `PPK2-${payload}-${id.slice(0, 8)}-${sig}`,
    `PPK2-${payload}-${id}`,
    `PPK2--${id}-${sig}`,
    `PPK2-${payload.slice(0, 40)}-${id}-${sig}`,
    `PPK2-${b64('{"v":2}')}-${id}-${sig}`,
    `PPK2-${b64(JSON.stringify({ v: 3, a: 'e', k: 'x', w: {} }))}-${id}-${sig}`,
    `PPK2-${payload}-${id}-${sig}-extra`,
    `PPK3-${payload}-${id}-${sig}`,
    'PPK2-' + 'A'.repeat(4000)
  ])
    assert.equal(T.decode(bad).ok, false, bad.slice(0, 50));
  assert.match(T.decode(`PPK3-${payload}-${id}-${sig}`).why, /different version/);
});

test('an unsigned PPK1 code still reads and is still unsigned; it never claims an id', async () => {
  const p = game();
  const old = T.share(p, 'card').code;
  const d = T.decode(old);
  assert.equal(d.ok, true);
  assert.equal(d.signed, undefined);
  assert.deepEqual(clone(await T.verify(d)), { ok: true, signed: false });
  assert.equal(T.keep(p, old).ok, true, 'it is kept as before');
  assert.equal(T.book(p)[0].sid, '');
});

test('the Trainer book: a signed code replaces the older code of the SAME trainer id (whatever the name), never another trainer\'s with the same name, and an unsigned one by name', async () => {
  const me = game('Me');
  const misty = game('Misty');
  const first = await T.shareSigned(misty, 'card');
  assert.equal(T.keep(me, first.code, { verified: true }).replaced, false);
  T.setProfile(misty, { name: 'Misty2' });
  const second = await T.shareSigned(misty, 'card');
  const r = T.keep(me, second.code, { verified: true });
  assert.equal(r.replaced, true, 'the same key, a new name: the newer code replaces the older');
  assert.deepEqual(Array.from(T.book(me), e => e.view.name), ['Misty2']);
  // an impostor with the same NAME has another key: it is another entry
  const eve = game('Misty2');
  const fake = await T.shareSigned(eve, 'card');
  assert.notEqual(fake.id, second.id);
  assert.equal(T.keep(me, fake.code, { verified: true }).replaced, false);
  assert.deepEqual(Array.from(T.book(me), e => e.view.name), ['Misty2', 'Misty2']);
  assert.notEqual(T.book(me)[0].sid, T.book(me)[1].sid);
  // an unsigned code never replaces a signed entry, a signed one replaces the unsigned code of that name
  const unsigned = T.share(game('Misty2'), 'card').code;
  assert.equal(T.keep(me, unsigned).replaced, false);
  assert.equal(T.book(me).length, 3);
  assert.equal(T.keep(me, (await T.shareSigned(eve, 'card')).code, { verified: true }).replaced, true);
  assert.equal(T.book(me).filter(e => !e.sid).length, 0, 'the older unsigned Misty2 was replaced by the signed one of that name');
});

test('the save: the key survives sanitize and a JSON round trip, a damaged key is dropped (and a new one is made), a winner keeps its own key in a merge', async () => {
  const p = game();
  const r = await T.shareSigned(p, 'card');
  const back = P.sanitize(clone(p));
  assert.equal(T.ownId(back), r.id);
  assert.deepEqual(clone(back.trainer.key), clone(p.trainer.key));
  const code = (await T.shareSigned(back, 'card')).code;
  assert.equal((await T.verify(T.decode(code))).ok, true, 'a reloaded save signs with the same key');
  // damage: a missing field, a wrong length, markup, a jwk of another curve
  for (const hurt of [k => { delete k.jwk; }, k => { k.k = k.k.slice(5); }, k => { k.id = '<script>'; }, k => { k.a = 'x'; }, k => { k.jwk.crv = 'P-384'; }, k => { k.jwk.d = '<b>'; }]) {
    const q = clone(p);
    hurt(q.trainer.key);
    assert.equal(P.sanitize(q).trainer.key, null);
  }
  // a key whose id does not match is refused when it is used, and a new one is made
  const liar = clone(p);
  liar.trainer.key.id = 'aaaaaaaaaa';
  const re = await T.shareSigned(P.sanitize(liar), 'card');
  assert.equal(re.created, true);
  assert.notEqual(re.id, 'aaaaaaaaaa');
  // merge: the winner keeps its key; a winner without one takes the loser's
  const w = game('W');
  const l = game('L');
  await T.shareSigned(w, 'card');
  await T.shareSigned(l, 'card');
  const wid = T.ownId(w);
  T.mergeInto(w, l);
  assert.equal(T.ownId(w), wid);
  const none = game('N');
  T.mergeInto(none, l);
  assert.equal(T.ownId(none), T.ownId(l));
});

test('a browser with no WebCrypto: the older unsigned code is made, signed codes are refused with a reason, nothing throws', async () => {
  const G2 = fx.boot({ noCrypto: true });
  const P2 = G2.Park;
  assert.equal(P2.Signing.available(), false);
  const p = P2.create(25, 'Calm');
  const r = await P2.Trainer.shareSigned(p, 'card');
  assert.equal(r.ok, true);
  assert.equal(r.signed, false);
  assert.match(r.code, /^PPK1-/);
  // a signed code made elsewhere
  const signed = (await T.shareSigned(game(), 'card')).code;
  const d = P2.Trainer.decode(signed);
  assert.equal(d.ok, true);
  const v = await P2.Trainer.verify(d);
  assert.equal(v.ok, false);
  assert.equal(v.unavailable, true);
});

test('no server: the signing module and the trainer rules make no request of any kind', () => {
  const fs = require('node:fs');
  const strip = s => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const f of ['js/park/signing.js', 'js/park/trainer.js', 'js/ui/park-trainer-ui.js'])
    assert.doesNotMatch(strip(fs.readFileSync(require('node:path').join(fx.root, f), 'utf8')), /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|firebase|import\(/i, f);
});
