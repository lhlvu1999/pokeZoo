// firestore.rules stays consistent with the new top-level section `link` and with the park section, and the biggest possible save
// (a maxed park, a full link section, the whole Pokédex owned with every upgrade) fits the document limit (1 MiB).
// The repository has no emulator in its tests: the rule text is checked and a faithful JavaScript mirror of it is run on real saves.
//   node --test tests/link-firestore.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const fx = require('./park-fixtures.cjs');
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n');
const clone = o => JSON.parse(JSON.stringify(o));

/** The mirror of saneSave / saneSection (the test below proves the text of the rules is the one this mirrors). */
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const get = (m, k, d) => (isMap(m) && k in m ? m[k] : d);
const saneSection = (s, k, maxKeys) => get(s, k, null) === null || (isMap(get(s, k, null)) && Object.keys(get(s, k, {})).length <= maxKeys);
const tk = (s, k) => get(get(s, 'tickets', {}), k, 0);
const isNum = v => typeof v === 'number';
function saneSave(s) {
  return isNum(get(s, 'coins', 0)) && get(s, 'coins', 0) >= 0 && isNum(tk(s, 't1')) && tk(s, 't1') >= 0 && isNum(tk(s, 't10')) && tk(s, 't10') >= 0 && saneSection(s, 'link', 12) && saneSection(s, 'park', 80);
}

test('the rule text: the saves document keeps its keys; saneSave checks coins, tickets, link and park exactly as the mirror does', () => {
  assert.match(rules, /request\.resource\.data\.keys\(\)\.hasOnly\(\['save', 'updatedAt', 'v', 'sus', 'ban'\]\)/, 'the document keys did not change: link lives INSIDE save');
  const fn = rules.slice(rules.indexOf('function saneSection'), rules.indexOf('// ---------- nicknames'));
  assert.ok(fn.includes("function saneSection(s, k, maxKeys) {"));
  assert.ok(fn.includes("return s.get(k, null) == null || (s.get(k, null) is map && s.get(k, {}).size() <= maxKeys);"));
  assert.ok(fn.includes("&& saneSection(s, 'link', 12)"));
  assert.ok(fn.includes("&& saneSection(s, 'park', 80);"));
  for (const k of ["s.get('coins', 0) is number", "tk(s, 't1') >= 0", "tk(s, 't10') >= 0"]) assert.ok(fn.includes(k), k);
  // the create and update rules still call it with the whole save map, and the write cap is untouched
  assert.equal((rules.match(/saneSave\(request\.resource\.data\.save\)/g) || []).length, 2);
  assert.match(rules, /every\(resource\.data\.updatedAt, 20\)/);
  // the leaderboard, profile and friends rules do not know the link at all
  assert.doesNotMatch(rules.replace(fn, ''), /saneSection|'link'/);
  assert.equal(fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8').includes('\r\n'), true, 'the file keeps its CRLF line endings');
});

test('the mirror accepts every save the games make and rejects broken sections', () => {
  const G = fx.boot();
  const base = { coins: 5, tickets: { t1: 1, t10: 0 }, owned: {}, park: null, link: null };
  assert.ok(saneSave(base));
  assert.ok(saneSave({ coins: 5, tickets: { t1: 1, t10: 0 } }), 'an old save with neither key');
  const p = G.Park.create(7, 'Calm');
  assert.ok(Object.keys(p).length <= 80, 'the park has ' + Object.keys(p).length + ' keys');
  assert.ok(saneSave(Object.assign(clone(base), { park: clone(p), link: clone(G.Link.blank()) })));
  assert.equal(Object.keys(G.Link.blank()).length, 11);
  assert.ok(Object.keys(G.Link.blank()).length <= 12);
  assert.ok(!saneSave(Object.assign(clone(base), { link: 'x' })));
  assert.ok(!saneSave(Object.assign(clone(base), { park: [1, 2] })));
  const wide = Object.fromEntries(Array.from({ length: 13 }, (_, i) => ['k' + i, 1]));
  assert.ok(!saneSave(Object.assign(clone(base), { link: wide })));
  assert.ok(!saneSave(Object.assign(clone(base), { coins: -1 })));
  // after a sanitize the link never has more keys than the rules allow
  const l = G.Link.sanitize({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8, i: 9, j: 10, k: 11, l: 12, m: 13, n: 14 });
  assert.equal(Object.keys(l).length, 11);
});

test('the largest possible save fits a Firestore document: maxed park, full link section, every species and shiny, every upgrade', () => {
  const G = fx.boot({ dev: true });
  // the biggest park the dev tools can build: every park at the largest size, 60 residents, a full Storage, waiting list, eggs, decoration
  const D = G.ParkDev;
  assert.ok(D, 'the dev tools are loaded in the test context');
  const bytes = {};
  const p = G.Park.create(7, 'Calm');
  p.rep = 9999;
  p.parks = G.Park.Biomes.LIST.map((b, i) => Object.assign(G.Park.makeParkRecord(b.id, { id: 'p' + (i + 1), seed: 9 + i }), { size: 7 }));
  p.sel = 'p1';
  p.nextParkId = 11;
  const dexes = G.DEX.map(d => d.dex);
  let id = 100;
  for (let i = 0; i < 60; i++) {
    const r = G.Park.makeResident(p, dexes[i * 7], { seed: i + 1, park: p.parks[i % 10].id });
    r.id = id++;
    r.hist = Array.from({ length: 24 }, () => ({ at: 1, k: 'evolve', from: 1, to: 2, lvl: 50, park: 'p1', m: 'x' }));
    p.residents.push(r);
  }
  for (let i = 0; i < 60; i++) {
    const r = G.Park.makeResident(p, dexes[i * 5 + 1], { seed: i + 1, park: 'p1' });
    r.id = id++;
    r.storedAt = 1;
    p.box.push(r);
  }
  p.nextId = id;
  for (const d of dexes) p.dex[d] = { seen: 1, own: 1, where: 'park', caught: 5, evolved: 2, hatched: 3, bond: 100, ms: ['seen', 'caught', 'friend', 'evolved', 'ko', 'released', 'hatched'] };
  for (const d of dexes) {
    p.seen[d] = 1;
    p.caught[d] = 1;
  }
  const park = clone(p);
  const link = G.Link.blank();
  for (let i = 0; i < 12; i++) link.deliveries.push({ id: G.Link.newId(1e12 + i, () => 0.9), at: 1, runSec: 7200, bosses: 20, rifts: 40 });
  for (let i = 0; i < 300; i++) link.claimed.push(G.Link.newId(1e12 + i, () => 0.1));
  for (const d of G.DEX) {
    link.companions[d.dex] = { at: 1e12 };
    link.partners[d.dex] = { at: 1e12, told: 1 };
  }
  // the Survivor side: every species and shiny owned, every upgrade maxed for every species, favourites, stats
  const save = { v: 3, name: 'x'.repeat(16), created: 1, updated: 1, coins: 999999, owned: {}, shiny: {}, partner: 1, tickets: { t1: 9999, t10: 999 }, pupg: {}, dfav: {}, pused: {}, pstart: {}, pbind: {}, pban: {}, ach: {}, legends: {}, arenas: {}, itemsFound: {}, evoMoves: {}, missions: {}, profile: { favs: [], title: '' }, stats: {}, led: { base: { c: [1, 0], t1: [1, 0], t10: [1, 0] } } };
  for (const d of G.DEX) {
    save.owned[d.dex] = { at: 1795410000000, from: 'gacha' };
    save.shiny[d.dex] = { at: 1795410000000, from: 'gacha' };
    save.pupg[d.dex] = Object.fromEntries(['hp', 'speed', 'damage', 'magnet', 'regen', 'crit', 'cooldown', 'xp', 'coins', 'ban', 'start', 'rerolls'].map(k => [k, 5]));
    save.dfav[d.dex] = 1795410000000;
    save.pused[d.dex] = 999;
  }
  for (let i = 0; i < 40; i++) save.led['d' + i] = { c: [1e6, 1e5], t1: [1e4, 1e3], t10: [1e3, 1e2] };
  save.park = park;
  save.link = link;
  const total = JSON.stringify({ save, updatedAt: 1, v: 3 }).length;
  Object.assign(bytes, { park: JSON.stringify(park).length, link: JSON.stringify(link).length, survivor: total - JSON.stringify(park).length - JSON.stringify(link).length, total });
  assert.ok(total < 1000000, `a maxed save is ${total} bytes (limit 1,048,576): ${JSON.stringify(bytes)}`);
  assert.ok(bytes.link < 90000, 'the link section: ' + bytes.link);
  assert.ok(saneSave(save));
  // after the real sanitize it still fits (sanitize only removes)
  const after = clone(save);
  G.Park.sanitize(after.park);
  G.Link.sanitize(after.link);
  assert.ok(JSON.stringify(after).length <= total + 1000);
  console.log('# largest save (bytes):', JSON.stringify(bytes));
});
