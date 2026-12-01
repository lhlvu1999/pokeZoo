#!/usr/bin/env node
/* ============ test_rules_emulator.js: the published-parks rules, against the REAL Firestore rules engine (the emulator) ============
 * Not part of `node --test tests/*.test.cjs` (it needs Java and a few npm packages, and the suite stays offline): run it before deploying the rules.
 *
 *   mkdir -p ~/.cache/rulestest && cd ~/.cache/rulestest && npm init -y && npm i firebase-tools @firebase/rules-unit-testing firebase
 *   cd ~/.cache/rulestest && npx firebase emulators:exec --only firestore --project demo-park --config <repo>/firebase.json \
 *       "RULES_ROOT=<repo> node <repo>/tools/test_rules_emulator.js"
 *
 * (the packages are looked up in the folder you run it from, or in RULES_MODULES). It never talks to the live project: `demo-park` is an emulator-only id.
 * Covers: publish (claim + visit in one batch), public read by id and no list, the 20-hour cap, a stranger cannot take or overwrite or delete, the shape
 * of every field, reports, the admin, the kill switch, and that the old rules (the saves) still hold.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const modules = process.env.RULES_MODULES || path.join(process.cwd(), 'node_modules');
const req = (m) => require(require.resolve(m, { paths: [modules] }));
const { initializeTestEnvironment, assertSucceeds, assertFails } = req('@firebase/rules-unit-testing');
const firebase = req('firebase/compat/app');
req('firebase/compat/firestore');
firebase.firestore.setLogLevel('silent'); // a refused write is the expected answer in most of these checks

const ROOT = process.env.RULES_ROOT || path.join(__dirname, '..');
const RULES = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const ADMIN = 'rshaa5gKD3fXw6lE4PPXITbowaG2';
const ID = 'abcde0fghj';
const OTHER = 'k1m2n3p4q5';
const SIG = 'A'.repeat(86);
const code = (id, pad = 200) => `PPK2-${'x'.repeat(pad)}-${id}-${SIG}`;
const now = () => firebase.firestore.FieldValue.serverTimestamp();
const visit = (id = ID, extra = {}) => Object.assign({ v: 1, at: now(), card: code(id), park: code(id) }, extra);
const claim = (uid) => ({ uid, at: now() });

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

async function publish(db, uid, id = ID, v = visit(id)) {
  const b = db.batch();
  b.set(db.doc(`parkClaims/${id}`), claim(uid));
  b.set(db.doc(`parkVisits/${id}`), v);
  return b.commit();
}

async function main() {
  const open = async (rules) => initializeTestEnvironment({ projectId: 'demo-park', firestore: { rules, host: '127.0.0.1', port: 8080 } });
  let env = await open(RULES);
  const as = (uid) => env.authenticatedContext(uid).firestore();
  const anon = () => env.unauthenticatedContext().firestore();
  const reset = () => env.clearFirestore();

  test('the owner publishes the card and the park in one batch; the public reads it by id; nobody can list', async () => {
    await assertSucceeds(publish(as('u1'), 'u1'));
    await assertSucceeds(anon().doc(`parkVisits/${ID}`).get());
    await assertSucceeds(as('u2').doc(`parkVisits/${ID}`).get());
    await assertFails(anon().collection('parkVisits').get());
    await assertFails(as('u2').collection('parkVisits').get());
    await assertFails(as('u2').collection('parkVisits').where('v', '==', 1).get());
  });

  test('a second publish inside the cap is refused (both documents), and so is deleting the claim to get around it', async () => {
    await assertSucceeds(publish(as('u1'), 'u1'));
    await assertFails(publish(as('u1'), 'u1'));
    await assertFails(as('u1').doc(`parkVisits/${ID}`).set(visit()));
    await assertSucceeds(as('u1').doc(`parkVisits/${ID}`).delete()); // stopping is always allowed
    await assertFails(as('u1').doc(`parkClaims/${ID}`).delete()); // ... but the claim stays for the 20 hours
    await assertFails(publish(as('u1'), 'u1')); // so publishing again the same day is refused too
  });

  test('a stranger cannot take the id, overwrite, or delete a published park', async () => {
    await assertSucceeds(publish(as('u1'), 'u1'));
    await assertFails(publish(as('u2'), 'u2'));
    await assertFails(as('u2').doc(`parkVisits/${ID}`).set(visit()));
    await assertFails(as('u2').doc(`parkClaims/${ID}`).set(claim('u2')));
    await assertFails(as('u2').doc(`parkVisits/${ID}`).delete());
    await assertFails(as('u2').doc(`parkClaims/${ID}`).delete());
    await assertFails(anon().doc(`parkVisits/${ID}`).set(visit()));
    await assertFails(anon().doc(`parkVisits/${ID}`).delete());
  });

  test('a visit written without its claim, or under a claim of someone else, is refused', async () => {
    await assertFails(as('u1').doc(`parkVisits/${ID}`).set(visit()));
    await assertSucceeds(as('u2').doc(`parkClaims/${OTHER}`).set(claim('u2')));
    await assertFails(as('u1').doc(`parkVisits/${OTHER}`).set(visit(OTHER)));
  });

  test('the claim is private: its owner and the admin read it, a stranger and a visitor do not', async () => {
    await assertSucceeds(publish(as('u1'), 'u1'));
    await assertSucceeds(as('u1').doc(`parkClaims/${ID}`).get());
    await assertSucceeds(as(ADMIN).doc(`parkClaims/${ID}`).get());
    await assertFails(as('u2').doc(`parkClaims/${ID}`).get());
    await assertFails(anon().doc(`parkClaims/${ID}`).get());
    await assertFails(as('u2').collection('parkClaims').get());
    await assertSucceeds(as('u2').doc('parkClaims/zzzzzzzzzz').get()); // a missing one reads as missing
  });

  test('every field is checked: id, keys, version, time, the id inside the code, its shape, its size', async () => {
    const t = (id, v, uid = 'u1') => publish(as(uid), uid, id, v);
    await assertFails(t('ABCDE0FGHJ', visit('ABCDE0FGHJ'))); // upper case
    await assertFails(t('abcde0fgh', visit('abcde0fgh'))); // 9 characters
    await assertFails(t('abcde0fghu', visit('abcde0fghu'))); // u is not in the alphabet
    await assertFails(t(ID, visit(ID, { extra: 'x' })));
    await assertFails(t(ID, visit(ID, { v: 2 })));
    await assertFails(t(ID, visit(ID, { at: new Date(Date.now() - 86400000) }))); // a time the client chose
    await assertFails(t(ID, visit(ID, { card: code(OTHER) }))); // a code of another trainer
    await assertFails(t(ID, visit(ID, { park: code(OTHER) })));
    await assertFails(t(ID, visit(ID, { card: `PPK1-abc-12345678` })));
    await assertFails(t(ID, visit(ID, { card: `PPK2-abc-${ID}-short` })));
    await assertFails(t(ID, visit(ID, { card: code(ID, 3500) }))); // over 3400 characters
    await assertFails(t(ID, { v: 1, at: now(), card: code(ID) })); // the park is part of it
    await assertFails(t(ID, visit(ID, { card: 5 })));
    await assertSucceeds(t(ID, visit(ID, { card: code(ID, 3000), park: code(ID, 3000) })));
  });

  test('stopping publishing: the owner deletes the public document at once; a stranger cannot; the admin can', async () => {
    await assertSucceeds(publish(as('u1'), 'u1'));
    await assertFails(as('u2').doc(`parkVisits/${ID}`).delete());
    await assertSucceeds(as(ADMIN).doc(`parkVisits/${ID}`).delete());
    await assertSucceeds(as(ADMIN).doc(`parkClaims/${ID}`).delete()); // a squatted id is freed by the admin
    await assertSucceeds(publish(as('u2'), 'u2')); // and the real owner can take it
  });

  test('reports: a fixed reason, one per account and trainer, written by the reporter, read only by the admin', async () => {
    const r = (db, uid, id = ID, why = 'spam', rid = `${id}__${uid}`, extra = {}) => db.doc(`parkReports/${rid}`).set(Object.assign({ id, why, by: uid, at: now() }, extra));
    await assertSucceeds(r(as('u2'), 'u2'));
    await assertFails(r(as('u2'), 'u2')); // the same account, the same trainer: no second one
    await assertFails(r(as('u3'), 'u3', ID, 'rude')); // not a reason on the list
    await assertFails(r(as('u3'), 'u3', ID, 'spam', `${ID}__u2`)); // the id of someone else's report
    await assertFails(r(as('u3'), 'u2')); // `by` is another account
    await assertFails(r(as('u3'), 'u3', 'BAD', 'spam', 'BAD__u3'));
    await assertFails(r(as('u3'), 'u3', ID, 'spam', undefined, { note: 'free text' }));
    await assertFails(r(anon(), 'x'));
    await assertFails(as('u2').doc(`parkReports/${ID}__u2`).get());
    await assertFails(as('u2').collection('parkReports').get());
    await assertSucceeds(as(ADMIN).doc(`parkReports/${ID}__u2`).get());
    await assertSucceeds(as(ADMIN).doc(`parkReports/${ID}__u2`).delete());
  });

  test('the kill switch: with parkOpen() false nothing can be read, published or reported; an owner can still delete', async () => {
    await assertSucceeds(publish(as('u1'), 'u1'));
    const off = RULES.replace('function parkOpen() { return true; }', 'function parkOpen() { return false; }');
    assert.notEqual(off, RULES, 'the switch is in the file');
    await env.cleanup();
    env = await open(off);
    // (the emulator was cleared by the new environment: put the documents in with the rules disabled)
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`parkClaims/${ID}`).set({ uid: 'u1', at: new Date() });
      await ctx.firestore().doc(`parkVisits/${ID}`).set({ v: 1, at: new Date(), card: code(ID), park: code(ID) });
    });
    await assertFails(anon().doc(`parkVisits/${ID}`).get());
    await assertFails(publish(as('u2'), 'u2', OTHER, visit(OTHER)));
    await assertFails(as('u3').doc(`parkReports/${ID}__u3`).set({ id: ID, why: 'spam', by: 'u3', at: now() }));
    await assertSucceeds(as('u1').doc(`parkVisits/${ID}`).delete());
    await env.cleanup();
    env = await open(RULES);
  });

  test('the old rules still hold: the saves are owner-only, the closed default stays closed, the leaderboard reads need sign-in', async () => {
    await assertFails(as('u2').doc('saves/u1').get());
    await assertFails(anon().doc('saves/u1').get());
    await assertSucceeds(as('u1').doc('saves/u1').get());
    await assertFails(as('u1').doc('somethingElse/x').set({ a: 1 }));
    await assertFails(anon().doc('lb/s_x/e/u1').get());
  });

  for (const [name, fn] of tests) {
    await reset();
    try {
      await fn();
      passed++;
      console.log('ok   ' + name);
    } catch (e) {
      console.log('FAIL ' + name + '\n     ' + String(e && e.stack ? e.stack : e).split('\n').slice(0, 6).join('\n     '));
      process.exitCode = 1;
    }
  }
  await env.cleanup();
  console.log(`\nrules emulator: ${passed} of ${tests.length} passed`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
