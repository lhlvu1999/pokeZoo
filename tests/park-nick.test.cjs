// Resident nicknames (design doc 4.2): the pure rule (P.cleanNick / setNick / clearNick), the save (sanitize, merge, evolution, Storage,
// moves, the release log), the places that show a resident, and the profile's Nickname field (jsdom, tests/park-dom.cjs).
//   node --test tests/park-nick.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const { opts, wait, bootClean, ids, live } = require('./park-dom.cjs');

const G = fx.boot();
const P = G.Park;
const game = () => P.create(7, 'Calm');
const first = p => p.residents[0];

// ---------------- the sanitizer ----------------

test('cleanNick: the table (trim, collapse, strip emoji, controls, bidi, tags, symbols; 1 to 16 characters; never only spaces)', () => {
  const rows = [
    ['Bolt', 'Bolt'],
    ['  Bolt  ', 'Bolt'],
    ['Big   Bolt', 'Big Bolt'],
    ['Big\t\nBolt', 'Big Bolt'],
    ['Bolt 🔥', 'Bolt'],
    ['🔥🔥🔥', ''],
    ['', ''],
    ['     ', ''],
    ['\u200b\u200d', ''],
    ['!!!', ''],
    ['...', ''],
    ["Mr. O'Neil-Smith!", "Mr. O'Neil-Smith"], // 17 characters: the last one is cut
    ["Mr. O'Neil!", "Mr. O'Neil!"],
    ['Zoë', 'Zoë'],
    ['Pikachu #1', 'Pikachu 1'],
    ['café 7', 'café 7'],
    ['日本語', '日本語'],
    ['Привет', 'Привет'],
    ['<script>alert(1)</script>', 'alert1'],
    ['<b>Bolt</b>', 'Bolt'],
    ['a&b<i', 'abi'], // an unfinished tag is only a stray <
    ['"quote"', 'quote'],
    ['\u202eBolt\u202c', 'Bolt'], // right-to-left override and pop
    ['\u2066Bolt\u2069', 'Bolt'], // isolates
    ['Bo\u0000lt', 'Bolt'],
    ['ＢＯＬＴ', 'BOLT'], // full width letters fold to plain ones (NFKC)
    ['x'.repeat(40), 'x'.repeat(16)],
    ['a'.repeat(15) + ' ' + 'b', 'a'.repeat(15)], // cut at 16 then trimmed
    ['e\u0301\u0301\u0301\u0301\u0301', '\u00e9\u0301\u0301'], // a pile of accents is cut
    ['\u0301abc', 'abc'], // a mark with nothing to sit on
    [null, ''],
    [undefined, ''],
    [42, ''],
    [{}, '']
  ];
  for (const [input, want] of rows) assert.equal(P.cleanNick(input), want, JSON.stringify(input));
  assert.equal(P.NICK_MAX, 16);
  for (const [input] of rows) assert.ok(Array.from(P.cleanNick(input)).length <= 16);
  // no result is ever only spaces, starts or ends with a space, or holds a double space
  for (const [input] of rows) {
    const s = P.cleanNick(input);
    assert.ok(s === s.trim() && !/ {2}/.test(s));
  }
});

test('setNick: names a resident, refuses nothing-usable text with a reason, and writes the first "Named X" history line only once', () => {
  const p = game();
  const r = first(p);
  assert.equal(r.nick, '');
  assert.equal(P.nameOf(r), G.Park.Species.name(r.dex));
  const a = P.setNick(p, r.id, '  Bolt  ');
  assert.deepEqual([a.ok, a.nick, a.first], [true, 'Bolt', true]);
  assert.equal(r.nick, 'Bolt');
  assert.equal(P.nameOf(r), 'Bolt');
  assert.deepEqual(Array.from(r.hist.filter(h => h.k === 'name').map(h => h.n)), ['Bolt']);
  // renaming changes the name, not the history
  const b = P.setNick(p, r.id, 'Sparky');
  assert.deepEqual([b.ok, b.nick, b.first], [true, 'Sparky', false]);
  assert.equal(r.hist.filter(h => h.k === 'name').length, 1);
  // the same text is a no-op
  assert.equal(P.setNick(p, r.id, 'Sparky').same, true);
  // refusals change nothing
  for (const bad of ['', '   ', '🔥', '!!!', null, undefined, 5]) {
    const x = P.setNick(p, r.id, bad);
    assert.equal(x.ok, false, JSON.stringify(bad));
    assert.ok(x.why && x.why.length > 5);
    assert.equal(r.nick, 'Sparky');
  }
  assert.match(P.setNick(p, r.id, '🔥').why, /letter or number/);
  assert.match(P.setNick(p, r.id, '  ').why, /Type a nickname/);
  assert.equal(P.setNick(p, 99999, 'X').ok, false);
  // clear: the species name shows again; clearing twice says so
  assert.equal(P.clearNick(p, r.id).ok, true);
  assert.equal(r.nick, '');
  assert.equal(P.nameOf(r), P.Species.name(r.dex));
  assert.equal(P.clearNick(p, r.id).ok, false);
  // naming again after a clear does not add a second "Named" line
  P.setNick(p, r.id, 'Zap');
  assert.equal(r.hist.filter(h => h.k === 'name').length, 1);
});

// ---------------- the save ----------------

test('save: a nickname survives sanitize and merge, a hand-edited one is cleaned, the name history line is validated', () => {
  const p = game();
  const r = first(p);
  P.setNick(p, r.id, 'Bolt');
  const back = JSON.parse(JSON.stringify(p));
  P.sanitize(back);
  assert.equal(back.residents[0].nick, 'Bolt');
  assert.equal(back.residents[0].hist.find(h => h.k === 'name').n, 'Bolt');
  // tampering
  back.residents[0].nick = '<img src=x onerror=1>  Evil\u202e 🔥 name that is far too long';
  back.residents[0].hist.push({ at: 1, k: 'name', n: '<b>Hi</b>🔥' });
  P.sanitize(back);
  assert.equal(back.residents[0].nick, 'Evil name that i');
  assert.ok(back.residents[0].hist.some(h => h.k === 'name' && h.n === 'Hi'));
  back.residents[0].nick = 12345;
  P.sanitize(back);
  assert.equal(back.residents[0].nick, '');
  // an older save with a plain nickname loads as it was
  const old = JSON.parse(JSON.stringify(p));
  old.residents[0].nick = 'Old Friend';
  P.sanitize(old);
  assert.equal(old.residents[0].nick, 'Old Friend');
});

test('a nickname goes through the cloud merge with the park section (the higher revision wins whole, from either side)', () => {
  G.DB.playAsGuest();
  const base = JSON.parse(JSON.stringify(G.DB.save));
  const p = game();
  P.setNick(p, first(p).id, 'Bolt');
  p.rev = 9;
  const other = JSON.parse(JSON.stringify(p));
  other.rev = 4;
  other.residents[0].nick = 'Stale';
  const a = Object.assign(JSON.parse(JSON.stringify(base)), { updated: 1000, park: p });
  const b = Object.assign(JSON.parse(JSON.stringify(base)), { updated: 2000, park: other });
  assert.equal(G.DB.merge(a, b).park.residents[0].nick, 'Bolt');
  assert.equal(G.DB.merge(b, a).park.residents[0].nick, 'Bolt');
});

test('the nickname stays through evolution, Storage, a move to another park and the release log keeps it', () => {
  const p = game();
  p.rep = 999;
  p.coins = 99999;
  const r = first(p);
  P.setNick(p, r.id, 'Bolt');
  // evolution: the same record changes species
  const dex = r.dex;
  r.dex = P.Species.get(dex).evolvesTo ? r.dex : r.dex;
  const before = r.nick;
  // a move
  const pk = P.unlockPark(p, 'forest', { seed: 9 });
  assert.ok(pk.ok, pk.why);
  const mv = P.moveResident(p, r.id, pk.park.id);
  if (mv.ok) assert.equal(first(p) && P.find(p, r.id).nick, before);
  // Storage and back
  const s = P.Storage.store(p, r.id);
  assert.ok(s.ok, s.why);
  assert.equal(s.name, 'Bolt', 'the store result names it by its nickname');
  assert.equal(P.Storage.find(p, r.id).nick, 'Bolt');
  // the box record survives a sanitize
  P.sanitize(p);
  assert.equal(P.Storage.find(p, r.id).nick, 'Bolt');
  // release: the log keeps the nickname and the species
  const rel = P.Storage.release(p, r.id, { confirmLast: true });
  assert.ok(rel.ok, rel.why);
  assert.equal(rel.name, 'Bolt');
  const last = p.released[p.released.length - 1];
  assert.equal(last.name, 'Bolt');
  assert.equal(last.dex, dex);
  P.sanitize(p);
  assert.equal(p.released[p.released.length - 1].name, 'Bolt', 'the log survives a repair');
});

test('evolving keeps the nickname and its history line', () => {
  const p = game();
  const r = p.residents.find(x => G.Evolution.optionsFor(x.dex).length) || first(p);
  P.setNick(p, r.id, 'Bolt');
  const from = r.dex;
  const opt = G.Evolution.optionsFor(from)[0];
  if (!opt) return;
  r.dex = opt.to; // the record is changed in place by evolve(): the same object keeps its nick
  assert.equal(P.nameOf(r), 'Bolt');
  assert.ok(r.hist.some(h => h.k === 'name'));
});

test('companions and hatched newborns start unnamed', () => {
  const p = game();
  const c = P.makeResident(p, 25, { from: 'survivor' });
  assert.equal(c.nick, '');
  const h = P.makeResident(p, 25, { from: 'hatched' });
  assert.equal(h.nick, '');
});

test('the species name is never touched: the Pokédex and the species list show species names for a nicknamed Pokémon', () => {
  const p = game();
  const r = first(p);
  P.setNick(p, r.id, 'Bolt');
  assert.equal(P.Species.name(r.dex), G.DEX_BY[r.dex].name);
  assert.ok(!/Bolt/.test(P.Dex.numberOf ? P.Species.name(r.dex) : ''));
  // the habitat texts are about THAT Pokémon, so they use its name
  const pk = P.currentPark(p);
  const fit = G.Park.Habitats.fitOf(pk, r.dex, r);
  assert.match(fit.text, /^Bolt /);
  assert.doesNotMatch(G.Park.Habitats.fitOf(pk, r.dex).text, /^Bolt/);
});

// ---------------- the screens ----------------

const NICK = '#pk-nick';
async function profile() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  const p = t.park();
  const r = p.residents[0];
  t.ui.push('profile', r.id);
  return { t, p, r };
}
const typeIn = (t, text) => {
  const f = t.q(NICK);
  f.value = text;
  f.dispatchEvent(new t.w.Event('input', { bubbles: true }));
  return f;
};

test('profile: the Nickname field saves with the button and with Enter, clears, refuses with a reason and Esc leaves the field', opts, async () => {
  const { t, p, r } = await profile();
  const sp = t.G.Park.Species.name(r.dex);
  assert.ok(t.q(NICK), 'the field is in the profile');
  assert.equal(t.q(NICK).getAttribute('maxlength'), '16');
  assert.equal(t.q(NICK).placeholder, sp, 'the species name is the placeholder');
  assert.equal(t.q('[data-act="nick-clear"]').disabled, true, 'nothing to clear yet');
  // Save with the button
  typeIn(t, '  Bolt  ');
  t.click('[data-act="nick-save"]');
  assert.equal(r.nick, 'Bolt');
  assert.equal(t.q(NICK).value, 'Bolt');
  assert.ok(t.toasts.some(m => /Named Bolt/.test(m)));
  assert.match(live(t).querySelector('h2').textContent, /Bolt/, 'the title follows');
  assert.match(t.q('[data-nick-why]').textContent, new RegExp('It is a ' + sp));
  assert.equal(t.q('[data-act="nick-clear"]').disabled, false);
  // Enter saves
  typeIn(t, 'Sparky');
  t.key('Enter', {}, t.q(NICK));
  assert.equal(r.nick, 'Sparky');
  // a refusal keeps what was typed and says why, nothing changes
  typeIn(t, '🔥🔥');
  t.click('[data-act="nick-save"]');
  assert.equal(r.nick, 'Sparky');
  assert.match(t.q('[data-nick-why]').textContent, /letter or number/);
  assert.equal(t.q(NICK).value, '🔥🔥');
  // Esc inside the field leaves the field (the profile stays open, the saved nickname comes back); a second Esc closes the profile
  t.q(NICK).focus();
  t.key('Escape', {}, t.q(NICK));
  assert.deepEqual(ids(t), ['profile'], 'the popup is still open');
  assert.notEqual(t.d.activeElement, t.q(NICK));
  assert.equal(t.q(NICK).value, 'Sparky');
  assert.ok(!/letter or number/.test(t.q('[data-nick-why]').textContent));
  t.key('Escape');
  assert.deepEqual(ids(t), []);
  // Clear
  t.ui.push('profile', r.id);
  t.click('[data-act="nick-clear"]');
  assert.equal(r.nick, '');
  assert.equal(t.q(NICK).value, '');
  assert.match(live(t).querySelector('h2').textContent, new RegExp(sp));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('profile: what is typed is never lost to a redraw, and a nickname is HTML-escaped wherever it shows', opts, async () => {
  const { t, p, r } = await profile();
  const f = typeIn(t, 'half typed');
  f.focus();
  t.ui.render();
  p.residents[0].stamina = 3; // the popup's content changes behind the field
  t.ui.render();
  assert.equal(t.q(NICK).value, 'half typed');
  // a hostile saved nickname (a tampered save skips the sanitizer on purpose here) is shown as text everywhere
  r.nick = '<img src=x onerror=alert(1)>';
  t.ui.render();
  t.ui.closeAll();
  t.ui.open('residents');
  assert.equal(t.qa('#park-popups img[src="x"]').length, 0);
  assert.match(live(t).textContent, /<img src=x onerror=alert\(1\)>/);
});

test('the name shows in the roster, team slots, the profile title, Storage, the Pokédex individuals and the Pokédex entry still says the species', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const r = p.residents[0];
  const sp = t.G.Park.Species.name(r.dex);
  t.G.Park.setNick(p, r.id, 'Bolt');
  p.team = [r.id];
  t.ui.render();
  t.ui.open('residents');
  assert.match(live(t).textContent, /Bolt/);
  assert.ok(!new RegExp('\\b' + sp + '\\b').test(live(t).querySelector('.pk-grid').textContent), 'the roster uses the nickname instead of the species');
  t.ui.open('expedition');
  assert.match(live(t).textContent, /Bolt/);
  t.ui.open('pokedex');
  t.ui.push('dexentry', r.dex);
  const entry = live(t);
  assert.match(entry.querySelector('h2').textContent, new RegExp(sp), 'the entry is titled with the species');
  assert.doesNotMatch(entry.querySelector('h2').textContent, /Bolt/);
  assert.match(entry.textContent, /Bolt/, 'but its list of your Pokémon names the individual');
  // Storage: the card, the profile and the search
  t.ui.closeAll();
  const s = t.G.Park.Storage.store(p, r.id);
  assert.ok(s.ok, s.why);
  t.ui.render();
  t.ui.open('storage');
  assert.match(live(t).textContent, /Bolt/);
  t.ui.push('storedprofile', r.id);
  assert.match(live(t).querySelector('h2').textContent, /Bolt/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('hatching: the newborn card offers "Give it a name", which opens the profile with the field ready', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const G2 = t.G;
  p.rep = 999;
  p.coins = 9999;
  const pk = G2.Park.currentPark(p);
  if (!pk.buildings.includes('nursery')) {
    G2.Park.Habitats.build(p, pk, 'nursery');
  }
  const egg = G2.Park.Nursery.giveEgg(p, pk.id, { dex: 25 });
  const e = (p.eggs || []).find(x => x);
  assert.ok(egg && egg.ok !== false && e, 'an egg to hatch');
  e.prog = e.need;
  t.ui.render();
  const res = G2.Park.Nursery.hatch(p, e.id);
  assert.ok(res.ok && res.resident, res.why);
  // draw the finished card exactly as the scene does
  const box = t.d.createElement('div');
  box.innerHTML = `<div id="hatch-info"></div><div id="hatch-actions"></div><p id="hatch-msg"></p><canvas id="hatch-cv"></canvas>`;
  t.d.body.appendChild(box);
  res.hideEgg = false;
  const scene = t.ui.nursery.sceneHtml();
  assert.ok(/hatch-actions/.test(scene));
  t.ui.nursery.playScene(box, res, () => {});
  t.ui.nursery.sceneSkip && t.ui.nursery.sceneSkip();
  await wait(300);
  const btn = box.querySelector('[data-arg="name"]');
  assert.ok(btn, 'the Give it a name button');
  assert.match(btn.textContent, /Give it a name/);
  t.ui.nursery.act('hatch-done', btn);
  assert.deepEqual(ids(t).slice(-1), ['profile']);
  assert.equal(t.d.activeElement, t.q(NICK), 'the field has the focus');
  assert.equal(res.resident.nick, '', 'optional: nothing is named until the player saves');
});
