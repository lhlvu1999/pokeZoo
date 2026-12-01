// The trainer card, the park snapshot, the share codes and the Trainer book (design doc 16.2): js/park/trainer.js, trainer-config.js.
//   node --test tests/park-trainer.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const T = P.Trainer;
const C = P.TrainerConfig;
const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
const eq = (a, b, m) => assert.deepEqual(clone(a), clone(b), m); // the game lives in another realm: compare plain copies

function game() {
  const p = P.create(7, 'Calm');
  p.coins = 5000;
  return p;
}
/** A hand-made code, the way a stranger's tool could make one: any JSON, correctly wrapped. */
function wrap(obj) {
  const json = JSON.stringify(obj);
  return `${C.PREFIX}-${Buffer.from(json, 'utf8').toString('base64url')}-${T.codec.hash(json)}`;
}
const keysDeep = (o, out = new Set()) => {
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) (out.add(k), keysDeep(v, out));
  return out;
};

test('config: the limits are sane and every title reads a known fact of the save', () => {
  const L = C.LIMITS;
  assert.ok(L.name >= 8 && L.motto >= L.name && L.showcase === 3 && L.book >= 4);
  assert.ok(L.code >= 1500 && L.code <= 6000, 'a code is short enough to paste and to keep');
  const ids = C.TITLES.map(t => t.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  eq(C.TITLES[0].need, ['owned', 0], 'newcomer is always there');
  for (const t of C.TITLES) assert.ok(C.FACTS.includes(t.need[0]), t.id);
  const f = T.facts(game());
  for (const k of C.FACTS) assert.equal(typeof f[k], 'number', k);
});

test('a new game has a blank profile; sanitize leaves it alone; the version is the current one; an older save gets one and its revision goes up once', () => {
  const p = game();
  eq(p.trainer, { v: 1, name: '', motto: '', title: 'newcomer', showcase: [], book: [], key: null });
  assert.ok(P.VERSION >= 22);
  const q = P.sanitize(clone(p));
  eq(q.trainer, p.trainer);
  assert.equal(q.v, P.VERSION);
  const old = clone(p);
  delete old.trainer;
  old.v = 19;
  old.rev = 9;
  const r = P.sanitize(old);
  eq(r.trainer, p.trainer, 'a blank profile');
  assert.equal(r.v, P.VERSION);
  assert.equal(r.rev, 10, 'the migrated copy wins a merge');
  assert.equal(P.sanitize(clone(r)).rev, 10, 'loading it again does not move the revision');
  assert.equal(r.coins, p.coins, 'nothing else changed');
});

test('name and motto: letters of any script, no markup, no emoji, the limit; a text with nothing usable is refused and changes nothing', () => {
  const p = game();
  let r = T.setProfile(p, { name: '  <b>Zoë</b>   Nakamura-Ōtsuka 🎉 the Great ', motto: 'Gotta   keep them all!' });
  assert.equal(r.ok, true);
  assert.equal(p.trainer.name, 'Zoë Nakamura-Ōts');
  assert.equal(p.trainer.name.length <= C.LIMITS.name, true);
  assert.equal(p.trainer.motto, 'Gotta keep them all!');
  assert.equal(T.get(p).shown, 'Zoë Nakamura-Ōts');
  const before = clone(p.trainer);
  r = T.setProfile(p, { name: '!!! ???', motto: 'fine' });
  assert.equal(r.ok, false);
  assert.match(r.why, /at least one letter or number/);
  eq(p.trainer, before, 'a refused field changes nothing at all, not even the other one');
  assert.equal(T.setProfile(p, { name: '' }).ok, true);
  assert.equal(T.get(p).shown, 'Trainer', 'a cleared name shows as Trainer');
  assert.equal(T.text('日本語のなまえ', 16), '日本語のなまえ');
  assert.equal(T.text('a'.repeat(100), 16).length, 16);
  assert.equal(T.text(42, 16), '');
});

test('titles: newcomer from the start, the rest earned by one number each; an unearned title is refused; sanitize puts a faked one back', () => {
  const p = game();
  const list = T.titles(p);
  assert.equal(list.length, C.TITLES.length);
  assert.equal(list.find(t => t.id === 'newcomer').earned, true);
  const col = list.find(t => t.id === 'collector');
  assert.equal(col.earned, false);
  assert.equal(col.need, 25);
  let r = T.setProfile(p, { title: 'collector' });
  assert.equal(r.ok, false);
  assert.match(r.why, /Not earned yet/);
  assert.equal(T.setProfile(p, { title: 'nonsense' }).ok, false);
  for (let d = 1; d <= 25; d++) p.caught[d] = 1;
  assert.equal(T.titles(p).find(t => t.id === 'collector').earned, true);
  assert.equal(T.facts(p).owned >= 25, true);
  r = T.setProfile(p, { title: 'collector' });
  assert.equal(r.ok, true);
  assert.equal(T.get(p).title, 'collector');
  const fake = clone(p);
  fake.trainer.title = 'archivist';
  assert.equal(P.sanitize(fake).trainer.title, 'newcomer', 'a title that was not earned is not kept');
});

test('showcase: up to three Pokémon of a park; one that leaves a park drops out', () => {
  const p = game();
  const a = P.addResident(p, 25, { park: 'p1', seed: 1, noRep: true });
  const b = P.addResident(p, 133, { park: 'p1', seed: 2, noRep: true });
  const c = P.addResident(p, 16, { park: 'p1', seed: 3, noRep: true });
  const d = P.addResident(p, 52, { park: 'p1', seed: 4, noRep: true });
  eq(T.toggleShowcase(p, a.id), { ok: true, on: true });
  T.toggleShowcase(p, b.id);
  T.toggleShowcase(p, c.id);
  const full = T.toggleShowcase(p, d.id);
  assert.equal(full.ok, false);
  assert.match(full.why, /At most 3/);
  eq(T.get(p).showcase, [a.id, b.id, c.id]);
  assert.equal(T.toggleShowcase(p, b.id).on, false, 'toggling again takes it off');
  assert.equal(T.setProfile(p, { showcase: [9999] }).ok, false, 'not a resident');
  assert.equal(T.setProfile(p, { showcase: [a.id, a.id] }).ok, true);
  eq(T.get(p).showcase, [a.id], 'no duplicates');
  p.residents = p.residents.filter(r => r.id !== a.id);
  eq(T.get(p).showcase, [], 'a Pokémon that is gone is not shown');
  eq(P.sanitize(clone(p)).trainer.showcase, []);
});

test('the card: the numbers of the save, the partner and the showcase; it is its own clean view and holds nothing of value or private', () => {
  const p = game();
  const a = P.addResident(p, 25, { park: 'p1', seed: 1, noRep: true });
  a.shiny = true;
  a.nick = 'Sparky';
  a.lvl = 31;
  p.partner = a.id;
  T.toggleShowcase(p, a.id);
  T.setProfile(p, { name: 'Ash', motto: 'Onward' });
  p.stats.expeditions = 4;
  p.rep = 40;
  const v = T.card(p);
  assert.equal(v.kind, 'card');
  assert.equal(v.name, 'Ash');
  assert.equal(v.motto, 'Onward');
  assert.equal(v.rank, P.Economy.rankInfo(p.rep).n);
  assert.equal(v.counts.parks, 1);
  assert.equal(v.counts.residents, p.residents.length);
  assert.equal(v.counts.owned, T.facts(p).owned);
  assert.equal(v.counts.total, G.DEX.length);
  assert.equal(v.counts.expeditions, 4);
  eq(v.partner, { dex: 25, lvl: 31, shiny: 1, nick: 'Sparky', tier: v.partner.tier });
  eq(v.showcase.map(m => m.dex), [25]);
  eq(T.cleanView(clone(v)), v, 'a clean view stays as it is');
  const keys = keysDeep(v);
  for (const k of ['coins', 'berries', 'rp', 'items', 'balls', 'uid', 'email', 'user', 'token', 'seed', 'expedition']) assert.ok(!keys.has(k), 'no ' + k);
  const sum = T.summary(v).join('\n');
  assert.match(sum, /Ash/);
  assert.match(sum, /Partner: Sparky ★ Lv 31/);
});

test('the snapshot of a park: its biome, size, buildings, decoration, mood and best residents; an unknown park is none', () => {
  const p = game();
  const pk = p.parks[0];
  pk.buildings.push('welcome');
  for (let i = 0; i < 9; i++) P.addResident(p, 10 + i, { park: 'p1', seed: i + 1, noRep: true });
  const res = p.residents.filter(r => r.park === 'p1');
  res[3].shiny = true;
  res[5].friend = 90;
  pk.decor.push({ id: 'd1', kind: 'tree-oak', x: 1, y: 1, rot: 0, variant: 'a', placedAt: 0 }, { id: 'd2', kind: 'tree-oak', x: 2, y: 1, rot: 0, variant: 'a', placedAt: 0 });
  const v = T.snapshot(p, 'p1');
  assert.equal(v.kind, 'park');
  assert.equal(v.biome, pk.biome);
  assert.equal(v.name, pk.name.replace(/[^\p{L}\p{N} '\-.!?,]/gu, ''));
  eq(v.buildings, ['welcome']);
  assert.equal(v.size.step, pk.size);
  assert.equal(v.size.max, P.SizeConfig.at(pk.biome, pk.size).max);
  assert.equal(v.residents.count, res.length);
  assert.equal(v.residents.featured.length, C.LIMITS.featured, 'at most six');
  assert.equal(v.residents.featured[0].shiny, 1, 'a shiny first');
  assert.equal(v.residents.featured[1].dex, res[5].dex, 'then the best friend');
  eq(v.decor, { total: 2, top: [{ id: 'tree-oak', n: 2 }] });
  const h = P.Habitats.health(p, pk);
  eq(v.mood, { overall: h.overall, comfort: h.comfort, food: h.food, safety: h.safety });
  for (const [x, w] of [[0, 'Poor'], [34, 'Poor'], [35, 'Fair'], [54, 'Fair'], [55, 'Good'], [74, 'Good'], [75, 'Thriving'], [100, 'Thriving']]) assert.equal(T.moodLabel(x), w);
  assert.equal(T.moodLabel(h.overall), h.label, 'the words are the habitat ones');
  assert.equal(T.snapshot(p, 'nope'), null);
  eq(T.cleanView(clone(v)), v);
  assert.match(T.summary(v).join('\n'), /Buildings: Welcome Center/);
});

test('codes: a card and a snapshot make the round trip exactly, with accents, other scripts and wrapped lines', () => {
  const p = game();
  P.addResident(p, 25, { park: 'p1', seed: 1, noRep: true });
  T.setProfile(p, { name: 'Zoë 日本', motto: 'Café — très bien' });
  T.toggleShowcase(p, p.residents[0].id);
  for (const [kind, id] of [['card'], ['park', 'p1']]) {
    const s = T.share(p, kind, id);
    assert.equal(s.ok, true);
    assert.match(s.code, /^PPK1-[A-Za-z0-9_-]+-[0-9a-f]{8}$/);
    assert.ok(s.code.length < C.LIMITS.code, 'a code is far under the limit: ' + s.code.length);
    const d = T.decode(s.code);
    assert.equal(d.ok, true);
    eq(d.view, s.view);
    assert.equal(T.encode(d.view), s.code, 'stable');
    const wrapped = s.code.replace(/(.{40})/g, '$1\n  ');
    eq(T.decode('\n ' + wrapped + ' \n').view, s.view, 'a code pasted over several lines still reads');
  }
  assert.equal(T.share(p, 'park', 'nope').ok, false);
  assert.equal(T.decode(T.share(p, 'card').code).view.name, 'Zoë 日本');
  for (const s of ['', '   ', null, undefined, 42, {}]) assert.equal(T.decode(s).ok, false);
});

test('codes: a mistyped, cut, foreign or oversized text is refused with a plain reason', () => {
  const p = game();
  const code = T.share(p, 'card').code;
  const mid = Math.floor(code.length / 2);
  const flipped = code.slice(0, mid) + (code[mid] === 'A' ? 'B' : 'A') + code.slice(mid + 1);
  assert.match(T.decode(flipped).why, /damaged or cut short/);
  assert.match(T.decode(code.slice(0, -12)).why, /does not look like|damaged/);
  assert.match(T.decode(code.replace('PPK1', 'PPK3')).why, /different version/); // (PPK2 is the signed code: tests/park-signing.test.cjs));
  assert.match(T.decode('hello there').why, /does not look like/);
  assert.match(T.decode('PPK1-' + 'A'.repeat(C.LIMITS.code) + '-00000000').why, /too long/);
  assert.match(T.decode(wrap({ v: 1, kind: 'bag' })).why, /not a trainer card or a park snapshot/);
  assert.match(T.decode(wrap({ v: 2, kind: 'card' })).why, /not a trainer card/);
  assert.match(T.decode(wrap([1, 2, 3])).why, /not a trainer card/);
  const bad = 'PPK1-' + Buffer.from('{not json', 'utf8').toString('base64url') + '-' + T.codec.hash('{not json');
  assert.match(T.decode(bad).why, /damaged/);
  assert.equal(T.decode('PPK1-%%%-00000000').ok, false);
  assert.equal(T.codec.fromBase64Url('A'), null, 'a lone character is not base64');
  assert.equal(T.codec.fromBase64Url(Buffer.from([0xff, 0xfe, 0xfd]).toString('base64url')), null, 'not UTF-8');
});

test('codes: a stranger\'s code is rebuilt field by field: unknown species, buildings and decoration, extra keys, markup and huge lists never get through', () => {
  const evil = wrap({
    v: 1,
    kind: 'card',
    name: '<img src=x onerror=alert(1)>Eve<script></script>',
    motto: 'x'.repeat(300),
    title: '__proto__',
    rank: 9999,
    day: -5,
    coins: 1e9,
    items: { master: 99 },
    __proto__: { polluted: true },
    counts: { parks: 1e12, owned: -3, total: 'lots', gold: 7 },
    partner: { dex: 999999, lvl: 5 },
    showcase: Array.from({ length: 8 }, (_, i) => ({ dex: i % 2 ? 25 : 99999, lvl: 5000, shiny: 'yes', nick: '<b>' + 'n'.repeat(80) + '</b>', tier: 77, extra: 1 })),
  });
  assert.ok(evil.length < C.LIMITS.code, 'the stress code itself fits: ' + evil.length);
  assert.match(T.decode(wrap({ v: 1, kind: 'card', showcase: Array.from({ length: 300 }, () => ({ dex: 25, lvl: 5, nick: 'n'.repeat(16) })) })).why, /too long/, 'a code with a huge list is refused before it is read');
  const d = T.decode(evil);
  assert.equal(d.ok, true);
  const v = d.view;
  assert.equal(v.name, 'Eve', 'tags dropped whole');
  assert.equal(v.motto.length, C.LIMITS.motto);
  assert.equal(v.title, 'newcomer');
  assert.equal(v.rank, 50);
  assert.equal(v.day, 0);
  assert.equal(v.counts.parks, 99999);
  assert.equal(v.counts.owned, 0);
  assert.equal(v.counts.total, 0);
  assert.ok(!('gold' in v.counts) && !('coins' in v) && !('items' in v) && !('polluted' in v));
  assert.equal(v.partner, null);
  assert.equal(v.showcase.length <= C.LIMITS.showcase, true);
  assert.ok(v.showcase.every(m => m.dex === 25 && m.lvl === 100 && m.shiny === 1 && m.tier === 3 && m.nick.length <= C.LIMITS.name && !/[<>]/.test(m.nick) && Object.keys(m).length === 5));
  eq(T.cleanView(clone(v)), v);
  assert.equal({}.polluted, undefined, 'the prototype is untouched');
  assert.doesNotMatch(JSON.stringify(v), /[<>]/);

  const park = T.decode(
    wrap({
      v: 1,
      kind: 'park',
      owner: 'Eve',
      name: 'Nice Park',
      biome: 'meadow',
      size: { step: 99, max: 5 },
      buildings: ['welcome', 'welcome', 'doomsday', 7, 'constructor', '__proto__', 'toString', ...Array(10).fill('berry_garden')],
      nursery: 99,
      lab: -2,
      decor: { total: 1e9, top: [{ id: 'tree-oak', n: 5 }, { id: 'tree-oak', n: 6 }, { id: 'evil', n: 9 }, { id: 'constructor', n: 9 }, { id: 'hasOwnProperty', n: 9 }, ...Array(6).fill({ id: 'rock-crystal', n: 1 })] },
      residents: { count: 5000, species: -1, featured: Array.from({ length: 12 }, () => ({ dex: 25, lvl: 3 })) },
      mood: { overall: 500, comfort: -5, food: 'x', safety: 50.9 },
    }),
  );
  assert.equal(park.ok, true);
  const w = park.view;
  eq(w.size, { step: 5, max: 5 });
  eq(w.buildings, ['welcome', 'berry_garden']);
  eq([w.nursery, w.lab], [3, 0]);
  eq(w.decor.top.map(t => t.id), ['tree-oak', 'rock-crystal']);
  assert.equal(w.decor.total, 9999);
  assert.equal(w.residents.count, 999);
  assert.equal(w.residents.featured.length, C.LIMITS.featured);
  eq(w.mood, { overall: 100, comfort: 0, food: 0, safety: 50 });
  for (const biome of ['atlantis', 'constructor', '__proto__', 'toString', 7, null]) assert.equal(T.decode(wrap({ v: 1, kind: 'park', biome })).ok, false, 'a biome of this game: ' + biome);
  for (const title of ['constructor', '__proto__', 'toString']) assert.equal(T.setProfile(game(), { title }).ok, false, title);
  assert.ok(JSON.stringify(T.encode(w)).length < C.LIMITS.code * 2);
});

test('the Trainer book: keep, replace the same trainer, the cap, remove; reading a code changes nothing of the game', () => {
  const p = game();
  const mine = T.share(p, 'card').code;
  const snapshotOf = o => JSON.stringify({ ...o, trainer: undefined });
  const before = snapshotOf(p);
  assert.equal(T.decode(mine).ok, true);
  assert.equal(snapshotOf(p), before, 'reading a code is pure');
  assert.equal(T.keep(p, 'nonsense').ok, false);
  eq(p.trainer.book, []);
  const make = n => T.encode({ v: 1, kind: 'card', name: 'Friend' + n, counts: { owned: n }, showcase: [] });
  let r = T.keep(p, make(1));
  assert.equal(r.ok, true);
  assert.equal(r.replaced, false);
  assert.equal(snapshotOf(p), before, 'keeping a code changes only the book: no coins, items or Pokémon');
  p.day = 7;
  r = T.keep(p, T.encode({ v: 1, kind: 'card', name: 'Friend1', counts: { owned: 40 }, showcase: [] }));
  assert.equal(r.replaced, true, 'the same trainer is updated, not listed twice');
  assert.equal(p.trainer.book.length, 1);
  assert.equal(T.book(p)[0].view.counts.owned, 40);
  assert.equal(T.book(p)[0].day, 7);
  for (let i = 2; i <= 12; i++) T.keep(p, make(i));
  assert.equal(p.trainer.book.length, C.LIMITS.book, 'the cap');
  assert.equal(T.book(p)[0].view.name, 'Friend12', 'newest first');
  assert.ok(!T.book(p).some(e => e.view.name === 'Friend1'), 'the oldest went');
  assert.equal(T.forget(p, 99).ok, false);
  assert.equal(T.forget(p, 0).ok, true);
  assert.equal(p.trainer.book.length, C.LIMITS.book - 1);
  const a = T.keep(game(), T.share(p, 'park', 'p1').code);
  assert.equal(a.ok, true, 'a park snapshot is kept too');
  assert.equal(T.keep(game(), mine).view.kind, 'card');
});

test('the book and the profile survive a save: bad entries are dropped, the cap holds, and the same book twice does not duplicate', () => {
  const p = game();
  T.keep(p, T.encode({ v: 1, kind: 'card', name: 'Ann', counts: {}, showcase: [] }));
  const q = clone(p);
  q.trainer.book.push({ code: 'PPK1-junk-00000000', day: 1 }, { code: 5 }, null, ...Array(40).fill({ code: p.trainer.book[0].code, day: 2 }));
  const s = P.sanitize(q);
  assert.equal(s.trainer.book.length, 1, 'junk and copies are gone');
  eq(P.sanitize(clone(s)).trainer, s.trainer, 'idempotent');
  const big = clone(p);
  big.trainer.book = Array.from({ length: 30 }, (_, i) => ({ code: T.encode({ v: 1, kind: 'card', name: 'Tr' + i, counts: {}, showcase: [] }), day: i }));
  assert.equal(P.sanitize(big).trainer.book.length, C.LIMITS.book);
});

test('merging two copies of the save: the winner\'s profile stays, a blank one takes the other\'s, the books are joined', () => {
  const win = game();
  const lose = game();
  T.setProfile(lose, { name: 'Lia', motto: 'Hi' });
  T.keep(lose, T.encode({ v: 1, kind: 'card', name: 'Bo', counts: {}, showcase: [] }));
  T.keep(win, T.encode({ v: 1, kind: 'card', name: 'Cy', counts: {}, showcase: [] }));
  T.mergeInto(win, lose);
  assert.equal(win.trainer.name, 'Lia');
  assert.equal(win.trainer.motto, 'Hi');
  eq(T.book(win).map(e => e.view.name).sort(), ['Bo', 'Cy']);
  T.setProfile(win, { name: 'Win' });
  T.mergeInto(win, lose);
  assert.equal(win.trainer.name, 'Win', 'the winner keeps its own');
  assert.equal(T.book(win).length, 2, 'no duplicates');
  assert.doesNotThrow(() => T.mergeInto(win, { trainer: 'x' }));
  assert.doesNotThrow(() => T.mergeInto(win, {}));
  const old = game();
  delete old.trainer;
  assert.doesNotThrow(() => T.mergeInto(old, lose));
  assert.equal(old.trainer.name, 'Lia');
});

test('equivalence and fairness: the trainer rules touch no number of the game and nothing of PokéSurvivor', () => {
  const p = game();
  const a = JSON.stringify({ ...p, trainer: undefined });
  T.setProfile(p, { name: 'Ash', motto: 'x' });
  T.card(p);
  T.snapshot(p, 'p1');
  T.share(p, 'card');
  T.keep(p, T.share(p, 'park', 'p1').code);
  assert.equal(JSON.stringify({ ...p, trainer: undefined }), a);
  const root = path.join(__dirname, '..');
  for (const f of ['js/park/trainer.js', 'js/park/trainer-config.js', 'js/ui/park-trainer-ui.js']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    assert.doesNotMatch(src, /G\.Link|G\.DB|G\.Social|localStorage|fetch\(|XMLHttpRequest|Math\.random|Date\.now/, f + ' reads or writes nothing outside the park save');
  }
});

test('the longest honest card and snapshot (multi-byte names everywhere, every list full) still fit under the code limit', () => {
  const cjk = '日'.repeat(C.LIMITS.name);
  const mon = { dex: 25, lvl: 100, shiny: 1, nick: cjk, tier: 3 };
  const card = { v: 1, kind: 'card', name: cjk, motto: '日'.repeat(C.LIMITS.motto), title: 'archivist', rank: 50, day: 9999999, counts: Object.fromEntries(['parks', 'residents', 'seen', 'owned', 'total', 'shiny', 'legends', 'research', 'staff', 'achievements', 'hatched', 'expeditions'].map(k => [k, 99999])), partner: mon, showcase: [mon, mon, mon] };
  const ids = Object.keys(P.Habitats.BUILDINGS).slice(0, C.LIMITS.buildings);
  const decor = Object.keys(P.DecorConfig.ITEMS).slice(0, C.LIMITS.decorTop).map(id => ({ id, n: 9999 }));
  const park = { v: 1, kind: 'park', owner: cjk, name: '日'.repeat(24), biome: 'meadow', size: { step: 7, max: 7 }, buildings: ids, nursery: 3, lab: 3, decor: { total: 9999, top: decor }, residents: { count: 999, species: 999, featured: Array(C.LIMITS.featured).fill(mon) }, mood: { overall: 100, comfort: 100, food: 100, safety: 100 } };
  for (const v of [card, park]) {
    const code = T.encode(v);
    assert.ok(code, v.kind + ' encodes');
    assert.ok(code.length <= C.LIMITS.code * 0.85, `${v.kind} code is ${code.length} of ${C.LIMITS.code}`);
    eq(T.decode(code).view, T.cleanView(v));
  }
});
