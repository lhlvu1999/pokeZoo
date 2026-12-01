// The trainer card in the park page (js/ui/park-trainer-ui.js): the entry in the Account popup (the bar keeps its seven launchers), the profile,
// the Pokémon on show, Share (a code, Copy, a picture), Look at a code (read only; a stranger's text never becomes markup) and the Trainer book.
// jsdom through tests/park-dom.cjs (skipped when absent):  node --test tests/park-trainer-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, bootClean, ids, live, wait } = require('./park-dom.cjs');

async function game() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  t.P = t.G.Park;
  t.T = t.P.Trainer;
  t.ui.trainer.reset();
  t.p = t.park();
  return t;
}
const openStatus = t => (t.ui.closeAll(), t.ui.open('status'), live(t));
const openTrainer = t => (t.ui.closeAll(), t.ui.open('trainer'), live(t));
const type = (t, id, v) => {
  const el = t.q('#' + id);
  el.value = v;
  return el;
};
const wrap = (T, obj) => {
  const json = JSON.stringify(obj);
  return `PPK1-${Buffer.from(json, 'utf8').toString('base64url')}-${T.codec.hash(json)}`;
};
const bookNames = t => Array.from(t.T.book(t.p), e => e.view.name);

test('the bar still has seven launchers; the Account popup has the Trainer card entry, which opens the trainer popup on top of it', opts, async () => {
  const t = await game();
  assert.equal(t.qa('#park-bar #park-bar-tabs .pk-btab').length, 7);
  const d = openStatus(t);
  const c = d.querySelector('[data-trainer-card]');
  assert.ok(c, 'the entry is in the Account popup');
  assert.match(c.textContent, /Trainer card/);
  assert.match(c.textContent, /Nothing in a code is worth anything/);
  t.click(c.querySelector('[data-act="push"][data-arg="trainer"]'));
  assert.ok(ids(t).includes('trainer'));
  const dd = live(t);
  for (const sel of ['[data-view="card"]', '#pk-tprofile', '#pk-tshare', '#pk-tlook', '#pk-tbook']) assert.ok(dd.querySelector(sel), sel);
  assert.equal(t.qa('#park-bar #park-bar-tabs .pk-btab').length, 7, 'no eighth launcher');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('profile: Save (or Enter) stores the name and the motto; an unusable text says why and changes nothing; the field keeps what was typed', opts, async () => {
  const t = await game();
  openTrainer(t);
  type(t, 'pk-tname', 'Zoë <b>Ash</b> 🎉');
  type(t, 'pk-tmotto', 'Gotta keep going!');
  t.click(live(t).querySelector('[data-act="trainer-save"]'));
  assert.equal(t.p.trainer.name, 'Zoë Ash');
  assert.equal(t.p.trainer.motto, 'Gotta keep going!');
  assert.ok(t.toasts.includes('Profile saved.'));
  assert.match(live(t).querySelector('[data-view="card"]').textContent, /Zoë Ash/);
  assert.match(live(t).querySelector('[data-view="card"]').textContent, /Gotta keep going!/);
  type(t, 'pk-tname', '!!!');
  t.click(live(t).querySelector('[data-act="trainer-save"]'));
  assert.equal(t.p.trainer.name, 'Zoë Ash', 'unchanged');
  assert.match(live(t).querySelector('#pk-tnote').textContent, /at least one letter or number/);
  assert.equal(live(t).querySelector('#pk-tnote').getAttribute('role'), 'alert');
  assert.equal(t.q('#pk-tname').value, '!!!', 'what was typed stays in the field after the redraw');
  type(t, 'pk-tname', 'Eli');
  t.key('Enter', {}, t.q('#pk-tname'));
  assert.equal(t.p.trainer.name, 'Eli', 'Enter saves');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('titles: the unearned ones are disabled with their progress; an earned one is picked and shown on the card', opts, async () => {
  const t = await game();
  openTrainer(t);
  const btns = () => t.qa('#pk-tprofile [data-act="trainer-title"], #pk-tprofile .pk-ttitles button[disabled]');
  const dis = t.qa('#pk-tprofile .pk-ttitles button[disabled]');
  assert.ok(dis.length >= 8, 'most titles are still to earn');
  assert.match(t.q('#pk-tprofile .pk-ttitles button[disabled]').textContent, /\d+\/\d+/);
  assert.equal(t.q('[data-act="trainer-title"][data-id="newcomer"]').getAttribute('aria-pressed'), 'true');
  for (let d = 1; d <= 25; d++) t.p.caught[d] = 1;
  t.ui.render();
  const col = t.q('[data-act="trainer-title"][data-id="collector"]');
  assert.ok(col, 'earned: a real button now');
  t.click(col);
  assert.equal(t.p.trainer.title, 'collector');
  assert.equal(t.q('[data-act="trainer-title"][data-id="collector"]').getAttribute('aria-pressed'), 'true');
  assert.match(live(t).querySelector('[data-view="card"] h3').textContent, /Collector/);
  assert.ok(btns().length > 0);
  t.close();
});

test('on show: a Pokémon is added and taken off by its button, at most three, and the card shows them', opts, async () => {
  const t = await game();
  const mk = (dex, seed) => t.P.addResident(t.p, dex, { park: t.p.parks[0].id, seed, noRep: true });
  const [a, b, c, d] = [mk(25, 1), mk(133, 2), mk(16, 3), mk(52, 4)];
  openTrainer(t);
  const btn = r => t.q(`#pk-tprofile [data-act="trainer-show"][data-id="${r.id}"]`);
  for (const r of [a, b, c]) t.click(btn(r));
  assert.deepEqual(Array.from(t.p.trainer.showcase), [a.id, b.id, c.id]);
  assert.equal(btn(a).getAttribute('aria-pressed'), 'true');
  assert.equal(live(t).querySelectorAll('[data-view="card"] .pk-tmon').length >= 3, true);
  assert.match(live(t).querySelector('[data-view="card"]').textContent, /On show/);
  t.click(btn(d));
  assert.ok(t.toasts.some(m => /At most 3/.test(m)), 'a fourth is refused');
  assert.equal(t.p.trainer.showcase.length, 3);
  t.click(btn(b));
  assert.equal(t.p.trainer.showcase.length, 2);
  t.close();
});

/** Waits for the signed code of the Share card (it is made in the background). */
const signedCode = async t => {
  for (let i = 0; i < 100 && !t.q('#pk-tcode'); i++) await wait(20);
  return t.q('#pk-tcode');
};

test('share: the card and each park show their view and a SIGNED code; the code is the real one; Copy and Save picture work or say why not', opts, async () => {
  const t = await game();
  openTrainer(t);
  assert.match(live(t).querySelector('#pk-tshare [data-signing]').textContent, /Making your signed code/);
  await signedCode(t);
  const code = () => t.q('#pk-tcode').value;
  assert.match(code(), /^PPK2-/);
  assert.deepEqual(JSON.parse(JSON.stringify(t.T.decode(code()).view)), JSON.parse(JSON.stringify(t.T.share(t.p, 'card').view)), 'the same card');
  assert.equal((await t.T.verify(t.T.decode(code()))).ok, true);
  assert.match(live(t).querySelector('#pk-tshare [data-signed="yes"]').textContent, /Signed with your trainer id/);
  assert.equal(t.q('#pk-tcode').readOnly, true);
  assert.ok(t.p.trainer.key, 'the key pair was made and is part of the save');
  const pid = t.p.parks[0].id;
  t.click(t.q(`#pk-tshare [data-act="trainer-sel"][data-id="${pid}"]`));
  await signedCode(t);
  assert.ok(live(t).querySelector('#pk-tshare [data-view="park"]'), 'the snapshot of the park');
  assert.equal(t.T.decode(code()).view.kind, 'park');
  assert.equal(t.q(`#pk-tshare [data-act="trainer-sel"][data-id="${pid}"]`).getAttribute('aria-pressed'), 'true');
  assert.match(live(t).querySelector('#pk-tshare [data-view="park"]').textContent, /Mood/);
  // Copy
  let copied = null;
  Object.defineProperty(t.w.navigator, 'clipboard', { configurable: true, value: { writeText: x => ((copied = x), Promise.resolve()) } });
  t.click(live(t).querySelector('[data-act="trainer-copy"]'));
  await wait(30);
  assert.equal(copied, code());
  assert.match(live(t).querySelector('#pk-tcopied').textContent, /Code copied/);
  // without a clipboard it says how to copy by hand
  Object.defineProperty(t.w.navigator, 'clipboard', { configurable: true, value: undefined });
  t.click(live(t).querySelector('[data-act="trainer-copy"]'));
  assert.match(live(t).querySelector('#pk-tcopied').textContent, /copy it with Ctrl\+C/);
  // Save picture
  const saved = [];
  t.w.HTMLCanvasElement.prototype.toBlob = function (cb) {
    cb(new t.w.Blob(['png'], { type: 'image/png' }));
  };
  t.w.URL.createObjectURL = () => 'blob:test';
  t.w.URL.revokeObjectURL = () => {};
  t.w.HTMLAnchorElement.prototype.click = function () {
    saved.push(this.download);
  };
  t.click(live(t).querySelector('[data-act="trainer-image"]'));
  assert.equal(saved.length, 1);
  assert.match(saved[0], /^pokemon-park-park-.*\.png$/);
  assert.ok(t.toasts.includes('Picture saved.'));
  t.w.HTMLCanvasElement.prototype.toBlob = undefined;
  t.click(live(t).querySelector('[data-act="trainer-image"]'));
  assert.ok(t.toasts.some(m => /Pictures cannot be made here/.test(m)), 'no pictures here: it says so');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('look at a code: a valid code shows its view and changes nothing; a bad one says why; Keep puts it in the book, Open shows it again, Remove takes it out', opts, async () => {
  const t = await game();
  const other = t.P.create(25, 'Calm');
  t.T.setProfile(other, { name: 'Misty', motto: 'Water first' });
  const theirs = t.T.share(other, 'card').code;
  const snap = o => JSON.stringify({ ...o, trainer: undefined, rev: undefined }); // the revision moves when the book is saved: that is the save working
  const before = snap(t.p);
  openTrainer(t);
  type(t, 'pk-timport', 'hello');
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  assert.match(live(t).querySelector('#pk-tlook [role="alert"]').textContent, /does not look like a Pokémon Park code/);
  assert.equal(live(t).querySelector('#pk-tlook [data-view]'), null);
  type(t, 'pk-timport', theirs.replace(/(.{30})/g, '$1\n'));
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  const seen = live(t).querySelector('#pk-tlook [data-view="card"]');
  assert.ok(seen, 'the card of the other trainer');
  assert.match(seen.textContent, /Misty/);
  assert.match(seen.textContent, /Water first/);
  assert.equal(snap(t.p), before, 'looking changed nothing of the game');
  assert.deepEqual(Array.from(t.p.trainer.book), [], 'nor the book');
  t.click(live(t).querySelector('[data-act="trainer-keep"]'));
  assert.deepEqual(bookNames(t), ['Misty']);
  assert.ok(t.toasts.includes('Kept in your book.'));
  assert.equal(snap(t.p), before, 'keeping changed only the book');
  const row = live(t).querySelector('#pk-tbook .pk-tbook-row');
  assert.match(row.textContent, /Misty/);
  assert.match(live(t).querySelector('#pk-tbook h3').textContent, /1 of 8/);
  t.click(live(t).querySelector('[data-act="trainer-forget"]'));
  assert.deepEqual(bookNames(t), []);
  assert.match(live(t).querySelector('#pk-tbook').textContent, /Empty/);
  t.T.keep(t.p, theirs);
  t.ui.render();
  t.click(live(t).querySelector('[data-act="trainer-open"]'));
  assert.match(live(t).querySelector('#pk-tlook [data-view="card"]').textContent, /Misty/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('a stranger\'s code can not put markup on the screen: names and nicknames are text, the lists are cut, nothing is written to the save', opts, async () => {
  const t = await game();
  const evil = wrap(t.T, {
    v: 1,
    kind: 'card',
    name: '<img src=x onerror="window.__pwned=1">Eve<script>window.__pwned=2</script>',
    motto: '"><svg onload=window.__pwned=3>',
    counts: {},
    showcase: [{ dex: 25, lvl: 5, nick: '<img src=y onerror=window.__pwned=4>', tier: 1 }],
  });
  openTrainer(t);
  type(t, 'pk-timport', evil);
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  const box = live(t).querySelector('#pk-tlook');
  assert.match(box.textContent, /Eve/);
  assert.equal(box.querySelectorAll('img, script, svg, [onerror], [onload]').length, 0, 'no element came out of the text');
  assert.equal(t.w.__pwned, undefined);
  assert.doesNotMatch(box.innerHTML, /<img|<script|<svg/i);
  t.click(live(t).querySelector('[data-act="trainer-keep"]'));
  t.ui.render();
  assert.equal(live(t).querySelectorAll('#pk-tbook img, #pk-tbook script, #pk-tbook svg, #pk-tbook [onerror]').length, 0);
  assert.doesNotMatch(JSON.stringify(t.p.trainer), /[<>]/, 'the book holds a clean code');
  assert.equal(t.w.__pwned, undefined);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('the pasted code survives a redraw of the popup (the field is kept) and a new session forgets the code that was looked at', opts, async () => {
  const t = await game();
  openTrainer(t);
  const code = t.T.share(t.p, 'card').code;
  type(t, 'pk-timport', code);
  t.click(t.q('#pk-tshare [data-act="trainer-sel"][data-id="card"]'));
  t.ui.render();
  assert.equal(t.q('#pk-timport').value, code, 'the textarea keeps what was pasted');
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  assert.ok(live(t).querySelector('#pk-tlook [data-view="card"]'));
  t.ui.trainer.reset();
  t.ui.render();
  assert.equal(live(t).querySelector('#pk-tlook [data-view]'), null, 'reset forgets the code that was looked at');
  t.close();
});

// ---------------- the read-only Visit (F-SOC tier 0, docs/park-social-mvp.md) ----------------

const visitPopup = t => t.q('.pk-pop:not(.under) .pk-visit');
/** The whole game state a visit must never touch: the save without the book's own revision counter. */
const gameState = t => JSON.stringify({ ...t.p, rev: undefined });

test('the visit model is pure data from a clean view: card and park, partner first, nothing the code did not say, and nothing for what is not a view', opts, async () => {
  const t = await game();
  const other = t.P.create(25, 'Calm');
  t.T.setProfile(other, { name: 'Misty', motto: 'Water first' });
  const card = t.T.visit(t.T.share(other, 'card').view);
  assert.equal(card.kind, 'card');
  assert.equal(card.name, 'Misty');
  assert.equal(card.motto, 'Water first');
  assert.equal(card.rank, 1);
  assert.equal(card.rankName, t.P.Economy.rankName(1));
  assert.ok(card.stats.some(([k]) => k === 'species owned'));
  assert.deepEqual(Array.from(card.highlights.map(h => h.why)), Array.from(card.highlights.map(h => h.why)).sort((a, b) => (a === 'Partner' ? -1 : b === 'Partner' ? 1 : 0)), 'the partner comes first');
  const park = t.T.visit(t.T.share(other, 'park', other.parks[0].id).view);
  assert.equal(park.kind, 'park');
  assert.equal(park.owner, 'Misty');
  assert.ok(park.park.biome && park.park.mood.overall >= 0 && park.park.moodLabel);
  assert.equal(t.T.visit(null), null);
  assert.equal(t.T.visit({ kind: 'card' }), null, 'an unclean object is not a view');
  assert.equal(t.T.visit({ v: 1, kind: 'park', biome: 'atlantis' }), null);
  // a view with markup keeps it as plain text in the model (the screen escapes it)
  const evil = t.T.visit({ v: 1, kind: 'card', name: 'Eve<b>', counts: {}, showcase: [] });
  assert.doesNotMatch(evil.name, /[<>]/);
  t.close();
});

test('Visit from a code just read: a read-only screen on top of the trainer popup (the plate, the Pokémon they show, the numbers) with one button, and the game is untouched', opts, async () => {
  const t = await game();
  const other = t.P.create(25, 'Calm');
  t.T.setProfile(other, { name: 'Misty', motto: 'Water first' });
  const theirs = t.T.share(other, 'card').code;
  openTrainer(t);
  type(t, 'pk-timport', theirs);
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  const before = gameState(t);
  const btn = live(t).querySelector('#pk-tlook [data-act="trainer-visit"]');
  assert.ok(btn, 'Visit is offered next to Keep');
  t.click(btn);
  assert.deepEqual(ids(t).slice(-2), ['trainer', 'visit'], 'it opens on top of the trainer popup');
  const v = visitPopup(t);
  assert.ok(v && v.dataset.visit === 'card');
  assert.match(v.querySelector('.pk-vro').textContent, /Read-only visit\. You can only look\. Nothing here can be changed, taken or sent, and your own game is not touched\./);
  assert.match(v.textContent, /Misty/);
  assert.match(v.textContent, /Water first/);
  assert.match(v.textContent, /Rank 1:/);
  assert.ok(v.querySelector('.pk-vstage'), 'the stage');
  // nothing that changes anything: the only button is Leave (the header close is the popup's own)
  const acts = Array.from(v.querySelectorAll('button')).map(b => b.dataset.act);
  assert.deepEqual(acts, ['popup-close']);
  assert.equal(v.querySelectorAll('input, textarea, select, a').length, 0);
  assert.equal(gameState(t), before, 'visiting changed nothing of the game');
  assert.deepEqual(Array.from(t.p.trainer.book), [], 'not even the book');
  t.click(v.querySelector('[data-act="popup-close"]'));
  assert.deepEqual(ids(t), ['trainer'], 'Leave goes back to where the player was');
  assert.equal(gameState(t), before);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('Visit from the Trainer book and for a park snapshot: the stage takes the biome, the buildings and the mood come from the code, and no server is asked', opts, async () => {
  const t = await game();
  const other = t.P.create(25, 'Calm');
  other.rep = 60;
  other.coins = 5000;
  t.T.setProfile(other, { name: 'Misty' });
  t.P.Habitats.build(other, other.parks[0], 'welcome');
  const code = t.T.share(other, 'park', other.parks[0].id).code;
  assert.ok(t.T.keep(t.p, code).ok);
  t.ui.render();
  openTrainer(t);
  const before = gameState(t);
  const asked = [];
  t.w.fetch = (...a) => (asked.push(a), Promise.reject(new Error('no server')));
  t.click(live(t).querySelector('#pk-tbook [data-act="trainer-visit"]'));
  const v = visitPopup(t);
  assert.equal(v.dataset.visit, 'park');
  assert.match(v.textContent, /A park of Misty/);
  assert.match(v.textContent, /Mood/);
  assert.match(v.textContent, /Buildings/);
  assert.match(v.querySelector('.pk-vstage').getAttribute('style'), /linear-gradient/);
  assert.match(v.querySelector('.pk-vro').textContent, /Read-only visit/);
  assert.equal(asked.length, 0, 'a visit is made of the code alone: no request');
  assert.equal(gameState(t), before);
  t.click(v.querySelector('[data-act="popup-close"]'));
  assert.equal(gameState(t), before);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('a visit never turns a stranger\'s text into markup, and a code with nobody to show still has a visit', opts, async () => {
  const t = await game();
  const evil = wrap(t.T, { v: 1, kind: 'card', name: '<img src=x onerror="window.__pwned=1">Eve', motto: '"><svg onload=window.__pwned=2>', counts: {}, showcase: [{ dex: 25, lvl: 5, nick: '<img src=y onerror=window.__pwned=3>', tier: 1 }] });
  openTrainer(t);
  type(t, 'pk-timport', evil);
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  t.click(live(t).querySelector('[data-act="trainer-visit"]'));
  const v = visitPopup(t);
  assert.match(v.textContent, /Eve/);
  assert.equal(v.querySelectorAll('script, svg, [onerror], [onload]').length, 0, 'no element or handler came out of the text');
  assert.doesNotMatch(v.innerHTML, /<script|<svg|onerror=|onload=/i);
  assert.equal(t.w.__pwned, undefined);
  t.click(v.querySelector('[data-act="popup-close"]'));
  type(t, 'pk-timport', wrap(t.T, { v: 1, kind: 'card', name: 'Quiet', counts: {}, showcase: [] }));
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
  t.click(live(t).querySelector('[data-act="trainer-visit"]'));
  assert.match(visitPopup(t).textContent, /Nobody is out to meet you today\./);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

// ---------------- signed codes in the screens (F-SOC tier 1) ----------------

/** A signed code of another trainer, made with the platform's own WebCrypto. */
async function theirSigned(t, name = 'Misty', kind = 'card') {
  const other = t.P.create(25, 'Calm');
  t.T.setProfile(other, { name, motto: 'Water first' });
  const r = await t.T.shareSigned(other, kind, other.parks[0].id);
  return { code: r.code, id: r.id, other };
}
const splitSigned = code => {
  const m = /^(PPK2)-(.+)-([0-9a-hjkmnp-tv-z]{10})-([A-Za-z0-9_-]{86})$/.exec(code);
  return [m[1], m[2], m[3], m[4]];
};
const lookAt = async (t, code) => {
  type(t, 'pk-timport', code);
  t.click(live(t).querySelector('[data-act="trainer-look"]'));
};
const settle = async (t, sel) => {
  for (let i = 0; i < 100 && !t.q(sel); i++) await wait(20);
  return t.q(sel);
};

test('Look at a signed code: it says it is checking, then shows the view with the trainer id; Keep and Visit only after that; the book remembers the id', opts, async () => {
  const t = await game();
  const { code, id } = await theirSigned(t);
  openTrainer(t);
  await lookAt(t, code);
  assert.ok(live(t).querySelector('#pk-tlook [data-trust="checking"]') || live(t).querySelector('#pk-tlook [data-trust="ok"]'), 'the check starts at once');
  const ok = await settle(t, '#pk-tlook [data-trust="ok"]');
  assert.ok(ok, 'the signature checked out');
  assert.match(ok.textContent, new RegExp('Signed by trainer ' + id.slice(0, 5) + '-' + id.slice(5)));
  assert.match(ok.textContent, /does not prove that the park is honest/);
  assert.ok(live(t).querySelector('#pk-tlook [data-view="card"]'), 'the view is shown only now');
  const before = JSON.stringify({ ...t.p, rev: undefined, trainer: undefined });
  t.click(live(t).querySelector('#pk-tlook [data-act="trainer-keep"]'));
  assert.deepEqual(Array.from(t.T.book(t.p), e => e.sid), [id]);
  assert.equal(JSON.stringify({ ...t.p, rev: undefined, trainer: undefined }), before);
  t.ui.render();
  assert.match(live(t).querySelector('#pk-tbook').textContent, /Signed/);
  t.click(live(t).querySelector('#pk-tbook [data-act="trainer-visit"]'));
  const v = await settle(t, '.pk-pop:not(.under) .pk-visit');
  assert.ok(v, 'the book entry was checked again and opens');
  assert.equal(v.querySelector('[data-visit-trust]').dataset.visitTrust, 'signed');
  assert.match(v.querySelector('[data-visit-trust]').textContent, new RegExp(id.slice(0, 5) + '-' + id.slice(5)));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('a TAMPERED signed code is never shown: not the view, not Keep, not Visit; a signed code that was damaged in the book does not open either', opts, async () => {
  const t = await game();
  const { code } = await theirSigned(t);
  const [, payload, id, sig] = splitSigned(code);
  const raw = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  raw.w.name = 'Eve';
  const forged = `PPK2-${Buffer.from(JSON.stringify(raw)).toString('base64url')}-${id}-${sig}`;
  openTrainer(t);
  await lookAt(t, forged);
  const bad = await settle(t, '#pk-tlook [role="alert"]');
  assert.match(bad.textContent, /changed after it was made/);
  assert.equal(live(t).querySelector('#pk-tlook [data-view]'), null, 'nothing of the forged code is shown');
  assert.equal(live(t).querySelector('#pk-tlook [data-act="trainer-keep"]'), null);
  assert.equal(live(t).querySelector('#pk-tlook [data-act="trainer-visit"]'), null);
  assert.deepEqual(Array.from(t.p.trainer.book), []);
  // a code that was good, kept, then edited in the save: the book shows it, but Visit and Open check it again and refuse
  const good = await theirSigned(t, 'Brock');
  assert.ok(t.T.keep(t.p, good.code, { verified: true }).ok);
  const e = t.p.trainer.book[0];
  const gp = splitSigned(good.code);
  const gr = JSON.parse(Buffer.from(gp[1], 'base64url').toString('utf8'));
  gr.w.rank = 40;
  e.code = `PPK2-${Buffer.from(JSON.stringify(gr)).toString('base64url')}-${gp[2]}-${gp[3]}`;
  t.ui.render();
  t.click(live(t).querySelector('#pk-tbook [data-act="trainer-visit"]'));
  await wait(150);
  assert.equal(t.q('.pk-pop:not(.under) .pk-visit'), null, 'no visit of a changed code');
  assert.ok(t.toasts.some(m => /changed after it was made/.test(m)));
  t.click(live(t).querySelector('#pk-tbook [data-act="trainer-open"]'));
  assert.ok(await settle(t, '#pk-tlook [role="alert"]'));
  assert.equal(live(t).querySelector('#pk-tlook [data-view]'), null);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('an unsigned older code is still read, marked as unsigned, and its Visit says so', opts, async () => {
  const t = await game();
  const other = t.P.create(25, 'Calm');
  t.T.setProfile(other, { name: 'Old' });
  openTrainer(t);
  await lookAt(t, t.T.share(other, 'card').code);
  const un = live(t).querySelector('#pk-tlook [data-trust="unsigned"]');
  assert.ok(un, 'at once, with no check');
  assert.match(un.textContent, /Unsigned code/);
  assert.ok(live(t).querySelector('#pk-tlook [data-view="card"]'));
  t.click(live(t).querySelector('#pk-tlook [data-act="trainer-visit"]'));
  assert.equal(visitPopup(t).querySelector('[data-visit-trust]').dataset.visitTrust, 'unsigned');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('where the page has no WebCrypto: Share gives the unsigned code and says so, and a signed code is refused with the reason', opts, async () => {
  const t = await bootClean({ noCrypto: true });
  t.toasts = [];
  t.P = t.G.Park;
  t.T = t.P.Trainer;
  t.p = t.park();
  t.ui.trainer.reset();
  assert.equal(t.P.Signing.available(), false);
  openTrainer(t);
  assert.match(t.q('#pk-tcode').value, /^PPK1-/);
  assert.match(live(t).querySelector('#pk-tshare [data-signed="no"]').textContent, /Signatures are not available in this browser/);
  const withKey = t.G.Park.Trainer.codec; // (a code signed elsewhere is made by a second page below)
  assert.ok(withKey);
  const signer = await game();
  const { code } = await theirSigned(signer);
  signer.close();
  await lookAt(t, code);
  const bad = await settle(t, '#pk-tlook [role="alert"]');
  assert.match(bad.textContent, /cannot check signatures/);
  assert.equal(live(t).querySelector('#pk-tlook [data-view]'), null);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('the key pair is saved with the park: the trainer id stays the same after a reload and in a second Share', opts, async () => {
  const t = await game();
  openTrainer(t);
  await signedCode(t);
  const id1 = t.T.ownId(t.p);
  assert.ok(id1);
  const back = t.P.sanitize(JSON.parse(JSON.stringify(t.p)));
  assert.equal(t.T.ownId(back), id1);
  t.click(t.q(`#pk-tshare [data-act="trainer-sel"][data-id="${t.p.parks[0].id}"]`));
  await signedCode(t);
  assert.equal(t.T.ownId(t.p), id1, 'one trainer id for the card and the parks');
  assert.match(live(t).querySelector('#pk-tshare [data-signed="yes"]').textContent, new RegExp(id1.slice(0, 5) + '-' + id1.slice(5)));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});
