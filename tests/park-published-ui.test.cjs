// Published parks in the park page (js/ui/park-trainer-ui.js + js/park/published.js): "Publish my park" (the line about what becomes public, the box, one
// publish a day, Stop), and "Look at a code" taking a trainer id (the published card and park, checked, Visit, Hide this trainer, Report). The server is a fake
// (a recording Firestore and a fake HTTP read): NO live Firebase.  jsdom through tests/park-dom.cjs (skipped when absent):  node --test tests/park-published-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, bootClean, live, wait } = require('./park-dom.cjs');

async function game() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  t.P = t.G.Park;
  t.T = t.P.Trainer;
  t.ui.trainer.reset();
  t.p = t.park();
  // a file:// page has no localStorage in jsdom: the device cache and the hidden list need one
  const mem = new Map();
  Object.defineProperty(t.w, 'localStorage', {
    configurable: true,
    value: { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), clear: () => mem.clear() }
  });
  return t;
}
const openTrainer = t => (t.ui.closeAll(), t.ui.open('trainer'), live(t));
const type = (t, id, v) => {
  const el = t.q('#' + id);
  el.value = v;
  return el;
};
const settle = async (t, sel, n = 100) => {
  for (let i = 0; i < n && !t.q(sel); i++) await wait(20);
  return t.q(sel);
};

/** A signed-in page: a recording fake Firestore behind G.DB.fb, the server timestamp, and an HTTP read of the same documents. */
function online(t, uid = 'uid-test-1') {
  const docs = new Map();
  const log = [];
  const ts = { __ts: true };
  const put = (k, data) => docs.set(k, Object.fromEntries(Object.entries(data).map(([a, b]) => [a, b && b.__ts ? { toMillis: () => Date.now() } : b])));
  const fb = {
    uid,
    fs: {
      collection: col => ({
        doc: id => ({
          get: async () => ({ exists: docs.has(`${col}/${id}`), data: () => docs.get(`${col}/${id}`) }),
          delete: async () => (log.push(['delete', `${col}/${id}`]), docs.delete(`${col}/${id}`)),
          set: async data => (log.push(['set', `${col}/${id}`, data]), put(`${col}/${id}`, data))
        })
      }),
      batch: () => {
        const ops = [];
        return {
          set: (r, d) => ops.push([r, d]),
          commit: async () => {
            log.push(['commit', ops.length]);
            for (const [r, d] of ops) await r.set(d);
          }
        };
      }
    }
  };
  const dbReal = t.G.DB;
  t.G.DB = Object.create(dbReal, { fb: { get: () => fb } });
  t.w.firebase = { firestore: { FieldValue: { serverTimestamp: () => ts } } };
  const calls = [];
  t.w.fetch = async url => {
    calls.push(url);
    if (t.w.__offline) throw new Error('offline');
    const m = /parkVisits\/([^?]+)\?/.exec(url);
    const d = m && docs.get('parkVisits/' + m[1]);
    if (!d) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ fields: { v: { integerValue: '1' }, card: { stringValue: d.card }, park: { stringValue: d.park }, at: { timestampValue: new Date().toISOString() } } }) };
  };
  return { docs, log, calls, fb };
}

test('with no account the Publish card says why in one line, has no button, and the Look card still takes codes; a trainer id without a connection says so', opts, async () => {
  const t = await game();
  const d = openTrainer(t);
  const pc = d.querySelector('#pk-tpublish');
  assert.ok(pc, 'the card is there');
  assert.equal(pc.dataset.publish, 'unavailable');
  assert.match(pc.textContent, /signed in on this page/);
  assert.equal(pc.querySelector('button'), null, 'nothing to press');
  assert.match(d.querySelector('#pk-tlook').textContent, /trainer id/);
  type(t, 'pk-timport', 'abcde-fghjk');
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  const bad = await settle(t, '#pk-tlook .pk-nick-err');
  assert.ok(bad, 'a lookup that cannot reach the server answers');
  assert.match(bad.textContent, /offline|set up/i);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('Publish my park: the privacy line is shown first, the button waits for the box, one press writes the two documents, the card says Published and the trainer id, and Stop deletes the public copy', opts, async () => {
  const t = await game();
  const s = online(t);
  openTrainer(t);
  const pc = await settle(t, '#pk-tpublish [data-publish-state="off"]');
  assert.ok(pc, 'the status was read');
  const card = live(t).querySelector('#pk-tpublish');
  assert.match(card.querySelector('[data-publish-privacy]').textContent, /signed copy/);
  assert.match(card.querySelector('[data-publish-privacy]').textContent, /anyone who knows your trainer id/);
  assert.match(card.querySelector('[data-publish-privacy]').textContent, /stop at any time/);
  assert.match(card.querySelector('[data-publish-privacy]').textContent, /one update a day/);
  const btn = () => live(t).querySelector('[data-act="trainer-publish"]');
  assert.equal(btn().disabled, true, 'nothing can be published before the box');
  t.click(btn()); // a disabled button does nothing
  assert.equal(s.log.length, 0);
  t.click(live(t).querySelector('#pk-tpubok'));
  assert.equal(btn().disabled, false);
  t.click(btn());
  const on = await settle(t, '#pk-tpublish [data-publish-state="on"]');
  assert.ok(on, 'Published');
  const id = t.T.ownId(t.p);
  assert.match(id, /^[0-9a-hjkmnp-tv-z]{10}$/);
  assert.match(on.textContent, new RegExp(id.slice(0, 5) + '-' + id.slice(5)));
  assert.match(live(t).querySelector('#pk-tpubmsg').textContent, /Published\. Others can visit you/);
  assert.deepEqual(Array.from(s.docs.keys()).sort(), [`parkClaims/${id}`, `parkVisits/${id}`]);
  assert.equal(s.docs.get(`parkClaims/${id}`).uid, 'uid-test-1');
  assert.equal(live(t).querySelector('[data-act="trainer-publish"]').disabled, true, 'the box is cleared and today\'s publish is used');
  assert.match(live(t).querySelector('#pk-tpublish').textContent, /next update opens/);
  // Stop
  t.click(live(t).querySelector('[data-act="trainer-unpublish"]'));
  const off = await settle(t, '#pk-tpublish [data-publish-state="off"]');
  assert.ok(off, 'stopped');
  assert.equal(s.docs.has(`parkVisits/${id}`), false);
  assert.match(live(t).querySelector('#pk-tpubmsg').textContent, /Stopped/);
  assert.match(off.textContent, /publish again/, 'and it says when the next publish opens');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('publishing needs the box every time and changes nothing in the park save but the key pair', opts, async () => {
  const t = await game();
  online(t);
  const before = JSON.stringify({ ...t.p, rev: undefined, trainer: undefined });
  openTrainer(t);
  await settle(t, '#pk-tpublish [data-publish-state="off"]');
  const r = await t.P.Published.publish(t.p, t.p.parks[0].id, { consent: false });
  assert.equal(r.kind, 'consent');
  t.click(live(t).querySelector('#pk-tpubok'));
  t.click(live(t).querySelector('[data-act="trainer-publish"]'));
  await settle(t, '#pk-tpublish [data-publish-state="on"]');
  assert.equal(JSON.stringify({ ...t.p, rev: undefined, trainer: undefined }), before);
  assert.ok(t.p.trainer.key, 'the key pair is part of the save');
  t.close();
});

test('visit by trainer id: type the id, the published card is read, checked and shown with the id; Visit opens the read-only screen; the park tab shows the park; the save is untouched', opts, async () => {
  const t = await game();
  const s = online(t);
  openTrainer(t);
  await settle(t, '#pk-tpublish [data-publish-state="off"]');
  t.click(live(t).querySelector('#pk-tpubok'));
  t.click(live(t).querySelector('[data-act="trainer-publish"]'));
  await settle(t, '#pk-tpublish [data-publish-state="on"]');
  const id = t.T.ownId(t.p);
  const before = JSON.stringify({ ...t.p, rev: undefined });
  type(t, 'pk-timport', t.P.Signing.showId(id).toUpperCase());
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  const shown = await settle(t, '#pk-tlook [data-remote]');
  assert.ok(shown, 'the published copy is shown');
  assert.equal(s.calls.length, 1, 'one read');
  assert.match(s.calls[0], new RegExp('parkVisits/' + id));
  assert.match(live(t).querySelector('#pk-tlook').textContent, new RegExp('Signed by trainer ' + id.slice(0, 5) + '-' + id.slice(5)));
  assert.ok(live(t).querySelector('#pk-tlook [data-view="card"]'), 'the card first');
  t.click(live(t).querySelector('#pk-tlook [data-act="trainer-remote-tab"][data-id="1"]'));
  assert.ok(live(t).querySelector('#pk-tlook [data-view="park"]'), 'then the park');
  t.click(live(t).querySelector('#pk-tlook [data-act="trainer-visit"]'));
  const v = await settle(t, '.pk-pop:not(.under) .pk-visit');
  assert.ok(v, 'the visit opens');
  assert.equal(v.querySelector('[data-visit-trust]').dataset.visitTrust, 'signed');
  assert.ok(v.querySelector('.pk-vro'), 'read-only');
  t.ui.closeAll();
  openTrainer(t);
  assert.equal(JSON.stringify({ ...t.p, rev: undefined }), before, 'a visit changes nothing');
  t.close();
});

test('visit by id: not found, offline (the older copy is shown), Hide this trainer and Show again, and Report with a fixed reason', opts, async () => {
  const t = await game();
  const s = online(t);
  openTrainer(t);
  await settle(t, '#pk-tpublish [data-publish-state="off"]');
  t.click(live(t).querySelector('#pk-tpubok'));
  t.click(live(t).querySelector('[data-act="trainer-publish"]'));
  await settle(t, '#pk-tpublish [data-publish-state="on"]');
  const id = t.T.ownId(t.p);
  const look = async v => {
    type(t, 'pk-timport', v);
    t.click(live(t).querySelector('[data-act="trainer-look"]'));
  };
  await look('aaaaa-bbbbb');
  const nf = await settle(t, '#pk-tlook .pk-nick-err');
  assert.match(nf.textContent, /Nobody has published/);
  await look(id);
  assert.ok(await settle(t, '#pk-tlook [data-remote]'));
  // offline now: the copy kept on the device is still shown, and says so
  t.w.__offline = true;
  t.w.localStorage.setItem('pk.visits.v1', JSON.stringify({ [id]: { at: Date.now() - 30 * 3600 * 1000, doc: JSON.parse(t.w.localStorage.getItem('pk.visits.v1'))[id].doc } }));
  await look(id);
  const old = await settle(t, '#pk-tlook [data-remote]');
  assert.match(old.textContent, /copy saved on this device/);
  t.w.__offline = false;
  // report: a fixed list of reasons, one tap
  const sel = live(t).querySelector('#pk-treason');
  assert.deepEqual(Array.from(sel.options, o => o.value), ['offensive', 'impersonation', 'spam', 'other']);
  sel.value = 'spam';
  t.click(live(t).querySelector('[data-act="trainer-report"]'));
  for (let i = 0; i < 50 && !t.toasts.some(m => /report was sent/.test(m)); i++) await wait(20);
  assert.ok(t.toasts.some(m => /Thank you\. The report was sent/.test(m)));
  assert.ok(s.docs.has(`parkReports/${id}__uid-test-1`));
  // hide: gone, and a lookup says so without asking the server
  t.click(live(t).querySelector('[data-act="trainer-mute"]'));
  assert.match(live(t).querySelector('#pk-tlook .pk-nick-err').textContent, /Hidden on this device/);
  const asked = s.calls.length;
  await look(id);
  const hid = await settle(t, '#pk-tlook [data-act="trainer-unmute"]');
  assert.ok(hid, 'Show this trainer again');
  assert.equal(s.calls.length, asked, 'no read for a hidden trainer');
  t.click(hid);
  await look(id);
  assert.ok(await settle(t, '#pk-tlook [data-remote]'), 'shown again');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('a stranger\'s published text never becomes markup: the card of a published park with markup in its names is shown as text', opts, async () => {
  const t = await game();
  const s = online(t);
  t.T.setProfile(t.p, { name: 'Ash<b>x</b>', motto: '<img src=x onerror=alert(1)>' });
  openTrainer(t);
  await settle(t, '#pk-tpublish [data-publish-state="off"]');
  t.click(live(t).querySelector('#pk-tpubok'));
  t.click(live(t).querySelector('[data-act="trainer-publish"]'));
  await settle(t, '#pk-tpublish [data-publish-state="on"]');
  type(t, 'pk-timport', t.P.Signing.showId(t.T.ownId(t.p)));
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  await settle(t, '#pk-tlook [data-remote]');
  assert.equal(t.qa('#pk-tlook img').length, 0);
  assert.equal(t.qa('#pk-tlook b').filter(b => b.textContent === 'x').length, 0);
  assert.equal(s.calls.length, 1);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});
