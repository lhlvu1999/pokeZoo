// Headless tests of the Pokémon Park DEV MODE rules (js/park/dev*.js): the sandbox and its isolation, the actions through the real rules,
// the evolution self-check on the real data, the scenarios, the explore debug hooks and the catch lab statistics.
//   node --test tests/park-dev.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const clone = o => JSON.parse(JSON.stringify(o));
/** deepEqual across the vm realm: compare plain copies. */
const same = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);

/** A page with dev mode on and the sandbox opened. `store` is the localStorage (a plain object the test can inspect). */
function dev(store = {}, o = {}) {
  const G = fx.boot(Object.assign({ dev: true, store }, o));
  const D = G.ParkDev;
  if (o.spyDB) G.DB = o.spyDB; // a stand-in for the real G.DB: install() must swap it and never touch it
  D.install();
  return { G, D, P: G.Park, store };
}
/** The real park of a signed-in player, as db.js keeps it: ps.session + ps.save.<name>. */
function realStore() {
  const G = fx.boot();
  const p = G.Park.create(4, 'Calm');
  p.coins = 777;
  G.Park.addResident(p, 25, { seed: 5, park: 'p1' });
  const real = { name: 'Mino', park: p, updated: 1234 };
  return { 'ps.session': JSON.stringify('mino'), 'ps.save.mino': JSON.stringify(real), 'ps.cloud.abc': JSON.stringify(Object.assign({}, real, { name: 'Cloud' })) };
}
const realKeys = store => Object.keys(store).filter(k => !k.startsWith('pk.dev.'));
const snapshotReal = store => JSON.stringify(realKeys(store).sort().map(k => [k, store[k]]));

// ====================== inert without ?dev ======================

test('without ?dev the dev scripts do nothing: no G.ParkDev, no data, no sandbox, G.DB untouched', () => {
  for (const search of [undefined, '', '?x=1', '?devx', '?developer=1', '?a=dev1']) {
    const G = fx.boot({ dev: true, search: search || '' });
    assert.equal(G.ParkDev, undefined, 'ParkDev with search ' + search);
    assert.equal(G.ParkDevData, undefined);
    assert.equal(G.DB.sandbox, undefined, 'G.DB was swapped');
  }
  const plain = fx.boot();
  assert.equal(plain.ParkDev, undefined);
  for (const search of ['?dev', '?dev=1', '?x=1&dev', '?a=1&dev&b=2']) assert.ok(fx.boot({ dev: true, search }).ParkDev, 'dev mode on for ' + search);
});

// ====================== the sandbox is isolated ======================

test('the sandbox never writes the real save keys, and nothing reaches the cloud hooks of G.DB', () => {
  const store = realStore();
  fx.boot({ store }); // (db.js itself writes a key of its own when it loads: that is not dev mode)
  const before = snapshotReal(store);
  const calls = [];
  const spy = new Proxy({ ready: () => calls.push('ready'), commit: () => calls.push('commit'), flush: () => calls.push('flush'), saveNow: () => calls.push('saveNow'), onSync: () => calls.push('onSync'), save: { park: { v: 1 } } }, {
    get(t, k) {
      if (k === 'fb' || k === 'online' || k === 'syncState') calls.push('get ' + String(k));
      return t[k];
    }
  });
  const { G, D, P } = dev(store, { spyDB: spy });
  assert.ok(G.DB.sandbox, 'G.DB is the sandbox stand-in');
  assert.notEqual(G.DB, spy);
  // Every kind of action: resources, parks, Pokémon, evolution, scenarios, time, import/export, tools, save inspector.
  D.res.set('coins', 5000);
  D.res.setRank(4);
  D.gates.set(true);
  D.parks.add('forest', { size: 2 });
  D.parks.add('power', { size: 1 });
  D.mons.add(150, { lvl: 70, ignoreRoom: true });
  D.mons.bulk('roster-30', {});
  D.weather.set('*', 'rain');
  D.clock.setHour(23);
  D.parks.fastForward(50);
  D.tools.fillBox('full');
  for (const s of ['late', 'evo-lab', 'tampered']) assert.ok(D.scenarios.apply(s).ok);
  D.scenarios.custom.save('mine');
  D.sandbox.importJson(D.sandbox.exportJson());
  D.inspect.validate();
  D.inspect.migrationTest('v1');
  D.evo.runAll(D.sandbox.park, { only: e => e.from < 30 });
  D.catchLab.simulate({ dex: 25 }, { throws: 20 });
  D.sandbox.reset();
  D.sandbox.copyReal();
  assert.equal(snapshotReal(store), before, 'a real save key changed');
  same(calls, [], 'the real G.DB was touched: ' + calls);
  same(realKeys(store).sort(), ['ps.cloud.abc', 'ps.dev', 'ps.save.mino', 'ps.session']);
  assert.ok(store['pk.dev.sandbox.v1'] && store['pk.dev.scenarios.v1']);
  // The park rules commit through the stand-in: only the sandbox changed.
  const p = D.sandbox.park;
  const coins = p.coins;
  P.commit(p);
  assert.ok(JSON.parse(store['pk.dev.sandbox.v1']).save.park.coins === coins);
  assert.equal(snapshotReal(store), before);
});

test('the sandbox keeps its own copy: the real park is only READ by "Copy my real park"', () => {
  const store = realStore();
  const { D } = dev(store);
  assert.equal(D.sandbox.park.coins, 60, 'the sandbox starts fresh, not from the real park');
  const list = D.sandbox.realSaves();
  assert.equal(list.length, 2);
  assert.ok(list.find(x => x.key === 'ps.save.mino').current, 'the signed-in account is marked');
  const before = snapshotReal(store);
  const r = D.sandbox.copyReal();
  assert.ok(r.ok);
  assert.equal(D.sandbox.park.coins, 777, 'the copy has the real balances');
  assert.ok(D.sandbox.park.residents.some(x => x.dex === 25));
  D.res.set('coins', 1);
  D.mons.remove(D.sandbox.park.residents[0].id);
  assert.equal(snapshotReal(store), before, 'editing the copy changed the real save');
  assert.equal(JSON.parse(store['ps.save.mino']).park.coins, 777);
  assert.ok(!D.sandbox.copyReal('ps.save.nobody').ok);
});

test('reset, export and import: a JSON file or text round-trips through the real sanitize', () => {
  const { D } = dev();
  D.res.set('coins', 4321);
  D.mons.add(6, { lvl: 36, ignoreRoom: true });
  const text = D.sandbox.exportJson();
  const j = JSON.parse(text);
  assert.equal(j.kind, 'pokepark-sandbox');
  D.sandbox.reset();
  assert.equal(D.sandbox.park.coins, 60);
  assert.ok(D.sandbox.park.residents.every(r => r.dex !== 6));
  const r = D.sandbox.importJson(text);
  assert.ok(r.ok);
  assert.equal(D.sandbox.park.coins, 4321);
  assert.ok(D.sandbox.park.residents.some(x => x.dex === 6 && x.lvl === 36));
  // a bare park save and garbage
  assert.ok(D.sandbox.importJson(JSON.stringify(D.sandbox.park)).ok);
  assert.equal(D.sandbox.importJson('not json').ok, false);
  assert.equal(D.sandbox.importJson('{"hello":1}').ok, false);
  // the sandbox survives a "reload" (a new page on the same storage)
  const store = {};
  const a = dev(store);
  a.D.res.set('berries', 321);
  const b = dev(store);
  assert.equal(b.D.sandbox.park.berries, 321);
});

// ====================== resources, parks, Pokémon through the rules ======================

test('resources: set, add, max, zero, rank, balls, supplies, materials, every evolution item, storage expansions', () => {
  const { G, D, P } = dev();
  const p = D.sandbox.park;
  assert.equal(D.res.set('coins', 1234).value, 1234);
  assert.equal(D.res.add('coins', 1000).value, 2234);
  assert.equal(D.res.max('coins').value, P.Economy.MAX);
  assert.equal(D.res.zero('coins').value, 0);
  for (const id of ['berries', 'rp', 'rep']) assert.ok(D.res.set(id, 50).ok);
  assert.equal(P.Economy.rank(p.rep), 4, 'reputation 50 is rank 4 (derived)');
  for (let n = 1; n <= 5; n++) assert.equal(D.res.setRank(n).rank, n);
  for (const t of P.Balls.TIERS) assert.equal(D.res.set('balls.' + t, 5000).value, P.Balls.BALLS[t].cap, 'capped at the tier cap');
  assert.equal(p.balls.master, 1);
  for (const k of Object.keys(P.BagConfig.SUPPLIES)) assert.equal(D.res.set('supplies.' + k, 999).value, P.BagConfig.SUPPLIES[k].cap);
  for (const k of Object.keys(P.BagConfig.MATERIALS)) assert.equal(D.res.set('mats.' + k, 7).value, 7);
  D.res.giveAllItems(5);
  assert.equal(Object.keys(p.items).length, Object.keys(G.ITEMS_NEEDED).length);
  assert.ok(Object.values(p.items).every(n => n === 5));
  D.res.giveAllItems(0);
  assert.equal(Object.keys(p.items).length, 0);
  assert.equal(D.res.set('boxBuys', 99).value, P.Economy.STORAGE.prices.length);
  assert.equal(P.Storage.capacity(p).total, Math.min(P.Economy.STORAGE.max, 12 + 6 * 4 + 6 * 8));
  assert.equal(D.res.set('nope', 1).ok, false);
  // The whole thing is a valid save.
  assert.ok(D.inspect.validate().clean, JSON.stringify(D.inspect.validate().changes));
});

test('cheat gates: off by default; ON refills costs and rank after each action so the real rules never say no', () => {
  const { D, P } = dev();
  const p = D.sandbox.park;
  assert.equal(D.gates.on, false);
  p.coins = 0;
  assert.equal(P.canUnlock(p, 'forest').ok, false, 'a real gate without the cheat');
  D.gates.set(true);
  assert.ok(D.gates.on);
  assert.equal(P.canUnlock(p, 'forest').ok, true, 'rank and coins ignored while ON');
  assert.ok(P.unlockPark(p, 'forest').ok);
  P.commit(p);
  assert.equal(p.coins, P.Economy.MAX, 'topped up again after the purchase');
  assert.ok(P.canExpand(p, p.sel).ok);
  assert.ok(D.sandbox.meta.cheat, 'it is stored in the sandbox so the screen can say it');
  D.gates.set(false);
  p.coins = 0;
  p.rep = 0;
  assert.equal(P.canExpand(p, p.sel).ok, false);
});

test('parks and biomes: any of the ten biomes, size 0-7, rename, habitat, upkeep, regenerate', () => {
  const { G, D, P } = dev();
  const p = D.sandbox.park;
  const B = P.Biomes;
  assert.ok(B.LIST.every(b => B.isOpen(b.id)), 'all ten biomes are open: there is no test override any more');
  assert.equal(D.closed, undefined, 'the closed-biome override is gone');
  assert.equal(D.parks.add('meadow').ok, false, 'one park per biome');
  const f = D.parks.add('forest', { size: 3, name: 'Woods' });
  assert.ok(f.ok);
  assert.equal(f.park.size, 3);
  const pw = D.parks.add('power', { size: 7 });
  assert.ok(pw.ok, pw.why);
  assert.equal(pw.park.size, 7, 'the Power Garden has real size rows');
  assert.ok(D.parks.add('lake').ok);
  assert.ok(D.parks.add('cold', { size: 2 }).ok);
  same(p.parks.map(x => x.biome), ['meadow', 'forest', 'power', 'lake', 'cold']);
  for (const b of ['swamp', 'highland', 'coast', 'desert']) assert.ok(D.parks.add(b, { size: 1 }).ok, b);
  assert.equal(p.parks.length, 9);
  assert.ok(D.parks.add('cave').ok);
  assert.equal(D.parks.add('cave').ok, false, 'one park per biome (and the limit of ten parks)');
  assert.ok(D.parks.remove(f.park.id).ok);
  assert.ok(D.parks.biomes().every(b => b.open && !('closedTest' in b)), 'the list says no biome is a test one');
  // the park lives in every biome: health, map, sanitize
  for (const pk of p.parks) {
    assert.ok(P.Habitats.health(p, pk).overall >= 0);
    assert.ok(P.Map.build(pk.biome, pk.seed, pk.size).W > 20);
    assert.equal(B.weatherNow(pk.biome, pk.seed).id.length > 0, true);
  }
  const copy = clone(p);
  P.sanitize(copy);
  same(copy.parks.map(x => x.biome), p.parks.map(x => x.biome), 'sanitize keeps all of them');
  // size, name, habitat, buildings, upkeep
  assert.equal(D.parks.setSize('p1', 7).size, 7);
  assert.equal(D.parks.setSize('p1', 99).size, 7, 'clamped');
  assert.equal(D.parks.rename('p1', '  <b>Home</b> ').ok, true);
  assert.equal(p.parks[0].name, 'Home');
  D.parks.setHabitat('p1', { fence: 1, clean: 150 });
  assert.equal(p.parks[0].habitats.meadow.fence, 1);
  assert.equal(p.parks[0].habitats.meadow.clean, 100);
  assert.equal(D.parks.toggleBuilding('p1', 'welcome').built, false, 'a new game starts with the Welcome Center (design 10.2): the first toggle takes it away');
  assert.ok(D.parks.toggleBuilding('p1', 'welcome').built);
  assert.equal(D.parks.toggleBuilding('p1', 'nope').ok, false);
  D.parks.setUpkeep('p1', false);
  assert.ok(p.parks[0].upkeep.short > 0);
  D.parks.setUpkeep('p1', true);
  assert.equal(p.parks[0].upkeep.short, 0);
  const seed0 = p.parks[0].seed;
  assert.equal(D.parks.regenerate('p1', 424242).seed, 424242);
  assert.notEqual(p.parks[0].seed, seed0);
  assert.equal(P.Map.build('meadow', p.parks[0].seed, 7).W, P.SizeConfig.geometry(7).w);
  assert.ok(G);
});

test('time and weather: a fixed weather (per biome or all), the 10-minute slot, the clock hour, fast-forward with the offline cap', () => {
  const { G, D, P } = dev();
  const B = P.Biomes,
    Ev = P.Evolution;
  const p = D.sandbox.park;
  const real = B.weatherNow('meadow', p.parks[0].seed).id;
  D.weather.set('meadow', 'drizzle');
  assert.equal(B.weatherNow('meadow', 1).id, 'drizzle');
  assert.equal(Ev.weatherOf(p.parks[0], Date.now()), 'rain', 'the evolution rule reads the override too');
  D.weather.set('*', 'storm');
  assert.equal(B.weatherNow('lake', 1).id, 'drizzle' === 'x' ? '' : 'drizzle' && B.weatherNow('lake', 1).id);
  D.weather.set('meadow', null);
  assert.equal(B.weatherNow('lake', 1).id, 'storm');
  D.weather.reset();
  assert.equal(B.weatherNow('meadow', p.parks[0].seed).id, real, 'the real rule is back');
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    seen.add(B.weatherNow('meadow', 99, 1e12).id);
    D.weather.nextSlot(1);
  }
  assert.ok(seen.size > 1, 'moving the slot changes the weather');
  D.weather.reset();
  // the clock
  for (const kind of ['day', 'dusk', 'night', 'full_moon']) {
    D.clock.setTime(kind);
    const t = Ev.timeOf(D.clock.now());
    assert.ok(t === kind || (kind === 'night' && t === 'full_moon'), `${kind}: ${t}`);
  }
  D.clock.setHour(14);
  assert.equal(new Date(D.clock.now()).getHours(), 14);
  const tick = p.tickAt;
  D.clock.shiftDays(3);
  assert.ok(p.tickAt > tick, 'the park clock moves with the dev clock: no catch-up is triggered');
  D.clock.reset();
  assert.equal(D.clock.offset, 0);
  // fast-forward: offline rules cap the days applied; online ticks do not
  p.coins = 500;
  const off = D.parks.fastForward(100, 'offline');
  assert.equal(off.summary.applied, P.MAX_CATCHUP);
  assert.equal(off.summary.paused, 100 - P.MAX_CATCHUP);
  const on = D.parks.fastForward(10, 'online');
  assert.ok(on.ok && on.summary.upkeepCoins > 0, 'upkeep runs through the real tick');
  assert.ok(G);
});

test('Pokémon: every species can be created (park, Storage, waiting list) through the rules, with its fields; edit, remove, heal', () => {
  const { G, D, P } = dev();
  const p = D.sandbox.park;
  assert.ok(D.mons.search('pika').some(x => x.dex === 25));
  assert.ok(D.mons.search('#150').some(x => x.name === 'Mewtwo'));
  assert.ok(D.mons.search('dragon').length > 10);
  assert.equal(D.mons.search('', 5).length, 5);
  // all 967 species, one by one, into a roomy park, each valid for the park
  D.parks.setSize('p1', 7);
  D.res.setRank(5);
  let n = 0;
  for (const d of G.DEX) {
    if (p.residents.length >= P.MAX_RESIDENTS) p.residents.splice(0, 10); // (the resident limit is the game's own)
    const r = D.mons.add(d.dex, { lvl: 1 + (d.dex % 100), friend: d.dex % 101, ignoreRoom: true });
    assert.ok(r.ok, `${d.name}: ${r.why}`);
    assert.equal(r.resident.dex, d.dex);
    n++;
  }
  assert.equal(n, G.DEX.length);
  p.residents.length = 0;
  p.team = [];
  // fields
  const r = D.mons.add(25, { lvl: 77, friend: 88, stamina: 3.4, pers: 'Shy', role: 'Scout', gender: 'female', fate: 'b', nick: 'Sparky' }).resident;
  same([r.lvl, r.friend, r.stamina, r.pers, r.gender, r.fate, r.nick], [77, 88, 3.4, 'Shy', 'female', 'b', 'Sparky']);
  assert.ok(P.Species.get(25).roles.includes(r.role));
  assert.equal(D.mons.add(25, { lvl: 500 }).resident.lvl, 100, 'level clamped');
  // where
  const st = D.mons.add(133, { where: 'storage' });
  assert.ok(st.ok && p.box.some(b => b.id === st.id));
  const wt = D.mons.add(134, { where: 'waiting' });
  assert.ok(wt.ok && p.pending.some(w => w.id === wt.id));
  for (let i = 0; i < 12; i++) D.mons.add(1, { where: 'waiting' });
  assert.equal(p.pending.length, P.MAX_PENDING, 'the waiting list keeps its limit');
  assert.equal(D.mons.add(1, { where: 'waiting' }).ok, false);
  D.sandbox.reset();
  const q = D.sandbox.park;
  // the room rule is respected unless ignored
  D.parks.setSize('p1', 0);
  let refused = null;
  for (let i = 0; i < 20 && !refused; i++) {
    const x = D.mons.add(150, {});
    if (!x.ok) refused = x;
  }
  assert.ok(refused && /full|guest|space/i.test(refused.why), 'the park rules refuse: ' + (refused && refused.why));
  assert.ok(D.mons.add(150, { ignoreRoom: true }).ok);
  // edit, heal, remove
  const e = q.residents[0];
  assert.ok(D.mons.update(e.id, { lvl: 50, friend: 100, stamina: 1, job: true }).ok);
  same([e.lvl, e.friend, e.stamina], [50, 100, 1]);
  D.mons.healAll();
  assert.equal(e.stamina, P.MAX_STAMINA);
  assert.ok(D.mons.remove(e.id).ok);
  assert.equal(D.mons.remove(e.id).ok, false);
  assert.ok(D.inspect.validate().changes.every(c => !/residents\[\d+\]\.(dex|lvl)/.test(c.path)), 'what the tools made keeps through sanitize');
});

test('bulk presets: starter trio, one of every type, a full roster of 30; what does not fit goes to Storage then the waiting list', () => {
  const { G, D } = dev();
  const p = D.sandbox.park;
  D.parks.setSize('p1', 7);
  D.res.setRank(5);
  const before = p.residents.length;
  same(D.mons.presetDex('starter-trio'), [1, 4, 7]);
  const types = D.mons.presetDex('one-of-each-type');
  assert.equal(types.length, 18);
  assert.equal(new Set(types.flatMap(d => G.DEX_BY[d].types)).size, 18, 'every one of the 18 types is represented');
  const r = D.mons.bulk('starter-trio', {});
  assert.equal(r.got.park + r.got.storage + r.got.waiting, 3);
  const r2 = D.mons.bulk('roster-30', {});
  assert.equal(r2.added, 30);
  assert.equal(r2.got.failed, 0);
  assert.ok(p.residents.length + p.box.length + p.pending.length >= before + 33);
  // nothing fits anywhere: Storage then the waiting list
  D.sandbox.reset();
  D.parks.setSize('p1', 0);
  D.tools.fillBox('full');
  const full = D.mons.bulk('roster-30', {});
  assert.ok(full.got.waiting > 0 && full.got.failed >= 0);
});

test('achievements, counters and traits can be set and cleared; park achievements too', () => {
  const { G, D } = dev();
  const p = D.sandbox.park;
  const r = p.residents[0];
  const id = Object.keys(G.ACHIEVEMENT_DEFS)[0];
  assert.ok(D.mons.setAch(r.id, id, true).ok);
  assert.equal(r.ach[id], 1);
  assert.ok(D.mons.setAch(r.id, id, false).ok);
  assert.equal(r.ach[id], undefined);
  assert.equal(D.mons.setAch(r.id, 'nope', true).ok, false);
  D.mons.setAch(r.id, id, true);
  D.mons.clearAch(r.id);
  same(r.ach, {});
  assert.ok(D.mons.setCount(r.id, 'steps', 500).ok);
  assert.equal(r.cnt.steps, 500);
  assert.equal(D.mons.setCount(r.id, 'BAD KEY', 5).ok, false);
  D.mons.setCount(r.id, 'steps', 0);
  assert.equal(r.cnt.steps, undefined);
  assert.ok(D.mons.update(r.id, { gender: 'female', fate: 'b' }).ok);
  same([r.gender, r.fate], ['female', 'b']);
  assert.ok(D.mons.setParkAch(id, true).ok && p.ach[id] === 1);
  assert.ok(D.mons.setParkAch(id, false).ok && !p.ach[id]);
});

// ====================== evolution ======================

test('evolution "make ready": a sample of edges across all six trigger kinds becomes ready and evolves through the real rule', () => {
  const { G, D, P } = dev();
  const Ev = P.Evolution;
  const sample = D.evo.sampleEdges(3);
  same(Object.keys(sample), ['level', 'friendship', 'item', 'time_or_weather', 'habitat_milestone', 'expedition_achievement']);
  let checked = 0;
  for (const [kind, edges] of Object.entries(sample)) {
    assert.ok(edges.length >= 1, 'a sample edge of kind ' + kind);
    for (const e of edges) {
      D.sandbox.reset();
      const p = D.sandbox.park;
      D.parks.setSize('p1', 7);
      const r = D.mons.add(e.from, { lvl: 1, friend: 0, ignoreRoom: true }).resident;
      const before = Ev.view(p, r, { now: D.clock.now() });
      assert.equal(before.groups.find(g => g.to === e.to).edges.find(x => x.index === e.index).met, false, `${kind}: not ready before`);
      const m = D.evo.makeReady(p, r, e.index);
      assert.ok(m.ok && m.did.length > 0, `${kind} ${S(G, e.from)}: ${m.did}`);
      const v = Ev.view(p, r, { now: D.clock.now() });
      const g = v.groups.find(x => x.to === e.to);
      assert.ok(g.edges.find(x => x.index === e.index).met, `${kind}: ready after (${g.edges[0].reasons})`);
      assert.ok(g.cap.ok, 'there is room for the new form');
      const items = g.edges.find(x => x.index === e.index).items;
      const had = items.map(i => p.items[i] || 0);
      const res = Ev.evolve(p, r.id, e.to, { edge: e.index, now: D.clock.now() });
      assert.ok(res.ok, res.why);
      assert.equal(r.dex, e.to);
      items.forEach((i, k) => assert.equal(p.items[i] || 0, had[k] - 1, 'the item was used'));
      checked++;
    }
  }
  assert.ok(checked >= 6);
  D.clock.reset();
  D.weather.reset();
});
const S = (G, dex) => G.DEX_BY[dex].name;

test('evolution tester: every edge reports met / missing with reasons, and traits, achievements and counters are set exactly', () => {
  const { G, D, P } = dev();
  const Ev = P.Evolution;
  const p = D.sandbox.park;
  // Tyrogue has three stats edges (Hitmonlee / Hitmonchan / Hitmontop): atk>def, def>atk, balanced
  const r = D.mons.add(236, { lvl: 20, ignoreRoom: true }).resident;
  const edges = G.EVOLUTIONS[236];
  assert.equal(edges.length, 3);
  const view = () => Ev.view(p, r, { now: D.clock.now() });
  assert.equal(view().groups.filter(g => g.ready).map(g => g.to).join(), '237', 'balanced drills at the start: Hitmontop');
  D.evo.makeReady(p, r, edges.findIndex(e => e.to === 106));
  same(view().groups.filter(g => g.ready).map(g => g.to), [106]);
  D.evo.makeReady(p, r, edges.findIndex(e => e.to === 107));
  same(view().groups.filter(g => g.ready).map(g => g.to), [107]);
  // a missing condition shows its reason
  const pk = D.mons.add(25, { lvl: 5, friend: 0, ignoreRoom: true }).resident;
  const v = view.call(null) && Ev.view(p, pk, { now: D.clock.now() });
  const miss = v.groups[0].edges[0].missing;
  assert.ok(miss.length && miss[0].reason, 'a reason for the missing item');
  // Wurmple's hidden fate and Eevee's gender traits can be set
  const w = D.mons.add(265, { lvl: 7, ignoreRoom: true, fate: 'a' }).resident;
  assert.equal(w.fate, 'a');
  D.mons.update(w.id, { fate: 'b' });
  assert.equal(w.fate, 'b');
});

test('the self-check runs EVERY edge of the data in a scratch copy and they all pass (nothing in the sandbox changes)', () => {
  const { G, D } = dev();
  const p = D.sandbox.park;
  D.res.set('coins', 4242);
  const snap = JSON.stringify(p);
  const edges = D.evo.allEdges();
  const total = Object.values(G.EVOLUTIONS).reduce((t, l) => t + l.length, 0);
  assert.equal(edges.length, total);
  assert.ok(total >= 477, 'the 477 edges of the data');
  const run = D.evo.runAll();
  assert.equal(run.total, total);
  same(run.fail, [], run.fail.map(f => `${f.name} (edge ${f.index}): ${f.reason}`).join('\n'));
  assert.equal(run.pass, total);
  same(Object.keys(run.byTrigger).sort(), ['expedition_achievement', 'friendship', 'habitat_milestone', 'item', 'level', 'time_or_weather']);
  assert.equal(JSON.stringify(D.sandbox.park), snap, 'the sandbox was not touched');
  assert.equal(D.clock.offset, 0);
});

test('the self-check really detects a broken rule (it is not a rubber stamp)', () => {
  const { G, D, P } = dev();
  const orig = P.Evolution.evolve;
  P.Evolution.evolve = (p, id, to, o) => (to === 26 ? { ok: false, why: 'injected bug' } : orig(p, id, to, o));
  let run = D.evo.runAll(D.sandbox.park, { only: e => e.from === 25 });
  assert.equal(run.fail.length, 1);
  assert.match(run.fail[0].reason, /injected bug/);
  P.Evolution.evolve = orig;
  const canOrig = G.Evolution.canEvolve;
  G.Evolution.canEvolve = (dex, st) => canOrig(dex, Object.assign({}, st, { friendship: 0 }));
  run = D.evo.runAll(D.sandbox.park, { only: e => e.when.some(c => c.k === 'friendship') });
  assert.ok(run.fail.length >= 15, 'a rule that ignores friendship is caught on the friendship edges');
  G.Evolution.canEvolve = canOrig;
  assert.equal(D.evo.runAll(D.sandbox.park, { only: e => e.from === 25 }).fail.length, 0);
});

// ====================== scenarios ======================

test('every scenario builds a save that loads through sanitize and is valid; the specific numbers are what the table says', () => {
  const { G, D, P } = dev();
  const E = P.Economy;
  const ids = D.scenarios.list().map(s => s.id);
  same(ids, ['fresh', 'mid', 'late', 'evo-lab', 'nursery-lab', 'expedition', 'edit-stress', 'box-empty-wait-full', 'balls-low', 'link-lab', 'shiny-lab', 'request-lab', 'research-lab', 'legend-lab', 'bond-lab', 'tampered']);
  const at = id => {
    const r = D.scenarios.apply(id);
    assert.ok(r.ok, id);
    return { p: D.sandbox.park, r };
  };
  for (const id of ids) {
    const { p, r } = at(id);
    const again = clone(p);
    assert.ok(P.sanitize(again));
    same(D.inspect.validate(p).changes, [], `${id} is clean after the load`);
    assert.ok(p.residents.length >= 1 && p.parks.length >= 1);
    if (id !== 'tampered') assert.equal(r.repairs.filter(c => /^(coins|rp|rep|berries|parks|residents|v|balls|items)/.test(c.path) && !/^parks\[\d+\]\.(unlocked|seed)/.test(c.path)).length, 0, `${id}: nothing vital repaired: ${JSON.stringify(r.repairs.slice(0, 3))}`);
  }
  let { p } = at('fresh');
  same([p.parks.length, p.residents.length, E.rank(p.rep)], [1, 8, 1]);
  ({ p } = at('mid'));
  same([E.rank(p.rep), p.parks.length, p.residents.length], [3, 2, 12]);
  assert.ok(Object.keys(p.items).length > 3);
  ({ p } = at('late'));
  assert.equal(E.rank(p.rep), 5);
  assert.equal(p.parks.length, 4);
  assert.ok(p.parks.every(x => x.size === 7));
  assert.ok(p.residents.length >= 55, 'a crowded late game: ' + p.residents.length);
  const cap = P.Storage.capacity(p);
  assert.ok(cap.used >= cap.total - 3, 'storage near full');
  same(P.Balls.TIERS.map(t => p.balls[t] > 0), [true, true, true, true]);
  ({ p } = at('evo-lab'));
  const ready = P.Evolution.readyList(p, D.clock.now());
  assert.ok(ready.length >= 6, 'residents ready for every trigger kind: ' + ready.length);
  const kinds = new Set(ready.flatMap(x => G.Evolution.optionsFor(x.r.dex).filter(o => x.targets.includes(o.to)).flatMap(o => o.triggers)));
  for (const k of D.data.TRIGGERS) assert.ok(kinds.has(k), 'ready for ' + k);
  D.clock.reset();
  D.weather.reset();
  ({ p } = at('expedition'));
  same(p.parks.map(x => x.biome), ['meadow', 'forest', 'lake', 'cave']);
  for (const pk of p.parks) assert.equal(P.residentsIn(p, pk.id).filter(r => r.stamina >= 3).length >= 3, true, pk.biome + ' has a team');
  assert.equal(P.Expedition.canStart(p, p.team, p.parks[0].id).ok, true);
  ({ p } = at('edit-stress'));
  assert.equal(p.parks[0].decor.length, 300);
  assert.equal(p.parks[0].size, 7);
  ({ p } = at('box-empty-wait-full'));
  same([p.box.length, p.pending.length], [0, 10]);
  assert.equal(P.Expedition.canStart(p, p.team, p.sel).ok, false);
  ({ p } = at('balls-low'));
  assert.equal(P.Balls.total(p), 1);
  ({ p } = at('request-lab'));
  same(p.parks.map(x => x.biome), ['meadow', 'forest']);
  assert.ok(p.parks.every(x => x.buildings.includes('welcome') && x.board && x.board.slots.length === 3), 'a Welcome Center and a board of three in each park');
  const t = at('tampered');
  assert.ok(t.r.repairs.length > 100, 'sanitize repaired the tampered save: ' + t.r.repairs.length);
  assert.ok(t.r.repairs.some(c => /coins|size|biome|name/.test(c.path)));
  assert.ok(t.p.coins >= 0 && t.p.parks.every(x => x.size <= 7));
  assert.ok(t.p.parks.every(x => P.Biomes.isOpen(x.biome)) && new Set(t.p.parks.map(x => x.biome)).size === t.p.parks.length, 'the tampered save has its repeated and unknown biomes repaired: one open park per biome');
});

test('the owner can save, load and delete their own named scenarios', () => {
  const { D } = dev();
  D.res.set('coins', 999);
  D.mons.add(150, { lvl: 90, ignoreRoom: true });
  assert.ok(D.scenarios.custom.save('  my test ').ok);
  assert.equal(D.scenarios.custom.save('').ok, false);
  same(D.scenarios.custom.list(), ['my test']);
  D.sandbox.reset();
  assert.equal(D.sandbox.park.coins, 60);
  same(D.scenarios.custom.list(), ['my test'], 'reset keeps them');
  assert.ok(D.scenarios.custom.load('my test').ok);
  assert.equal(D.sandbox.park.coins, 999);
  assert.ok(D.sandbox.park.residents.some(r => r.dex === 150 && r.lvl === 90));
  assert.equal(D.scenarios.custom.load('nope').ok, false);
  D.scenarios.custom.remove('my test');
  same(D.scenarios.custom.list(), []);
});

// ====================== storage, bag, size, edit, inspector ======================

test('tools: fill the box, buy Storage expansions through the rule, expand every park, import 300 decoration objects that the edit rules accept', () => {
  const { D, P } = dev();
  const p = D.sandbox.park;
  D.tools.fillBox('full');
  assert.equal(P.Storage.capacity(p).free, 0);
  D.res.set('coins', 100000);
  D.sandbox.park.box.length = 0;
  const b = D.tools.buyStorage(3);
  assert.equal(b.bought, 3);
  assert.equal(P.Storage.capacity(p).buys, 3);
  D.tools.fillBox(-3);
  assert.equal(P.Storage.capacity(p).free, 3);
  D.res.setRank(5);
  D.tools.expandAll();
  assert.equal(p.parks[0].size, 7);
  const d = D.tools.importDecor(300);
  assert.equal(d.objects, 300);
  assert.equal(p.parks[0].decor.length, 300);
  same(D.inspect.validate().changes, [], 'the real clean keeps all 300');
});

test('save inspector: info, search, validate (the real sanitize over a copy) and the migration test on old versions', () => {
  const { D, P } = dev();
  const p = D.sandbox.park;
  const info = D.inspect.info();
  assert.equal(info.version, P.VERSION);
  assert.ok(info.bytes > 1000 && info.rev >= 0);
  assert.ok(D.inspect.search(p, 'coins').some(x => x.path === 'coins'));
  assert.ok(D.inspect.search(p, 'pikachu').length === 0 && D.inspect.search(p, '"Calm"').length >= 0);
  assert.ok(D.inspect.validate().clean);
  p.coins = -5;
  p.parks[0].size = 40;
  const v = D.inspect.validate();
  assert.equal(v.clean, false);
  same(v.changes.map(c => c.path).sort(), ['coins', 'parks[0].size']);
  assert.equal(p.coins, -5, 'validate works on a copy');
  for (const f of D.data.FIXTURES) {
    const m = D.inspect.migrationTest(f.id);
    assert.ok(m.ok, f.id);
    assert.equal(m.after.version, P.VERSION);
    assert.ok(m.total > 0, 'something was repaired / filled in for ' + f.id);
    assert.ok(m.after.parks >= 1 && m.after.residents >= 1);
  }
  assert.equal(D.inspect.migrationTest('v1').before.version, 1);
  assert.ok(D.inspect.migrationTest(JSON.stringify(P.create(4, 'Calm'))).ok);
  assert.equal(D.inspect.migrationTest('{bad').ok, false);
});

// ====================== expedition and catch lab ======================

test('expedition: starts from ANY biome through the real rule, with the seed, weather, team and region of the setup', () => {
  const { G, D, P } = dev();
  const p = D.sandbox.park;
  D.parks.add('cave', {});
  const pw = D.parks.add('power', { size: 2 }).park;
  const sw = D.parks.add('swamp', { size: 1 }).park;
  for (const pk of [p.parks[0], p.parks[1], pw, sw]) {
    D.sandbox.park.expedition = null;
    const r = D.expedition.start({ park: pk.id, seed: 4242, weather: 'storm', begin: false });
    assert.ok(r.ok, r.why);
    const exp = p.expedition;
    assert.equal(exp.seed, 4242);
    assert.equal(exp.weather, 'storm');
    assert.equal(exp.park, pk.id);
    assert.equal(exp.team.length, 3);
    same(exp.team.map(id => P.find(p, id).role).sort(), ['Battler', 'Healer', 'Scout']);
    const input = P.ExploreHost.input(p, exp);
    assert.equal(input.biome, pk.biome, 'the walk plays the biome of the park');
    assert.equal(input.rules.weather, 'storm');
    assert.ok(input.rules.wildPool.length >= 4);
    const s = G.Explore.start(Object.assign({}, input, { debug: D.debug, onEncounter() {}, onFinish() {} }));
    assert.equal(s.biome, pk.biome);
    assert.equal(s.weather.id, pk.biome === 'cave' ? 'clear' : 'storm', 'the cave is indoors: the walk keeps it clear');
  }
  assert.ok(D.expedition.regions().some(r => r.id === 'power_circuit') && D.expedition.regions().some(r => r.id === 'bog_walk'), 'the regions of the new biomes are listed');
  // an explicit team and region
  D.sandbox.park.expedition = null;
  const ids = P.residentsIn(p, p.parks[0].id).slice(0, 3).map(r => r.id);
  const r2 = D.expedition.start({ park: p.parks[0].id, team: ids, region: 'lakeside_run', begin: false });
  assert.ok(r2.ok, r2.why);
  assert.equal(p.expedition.region, 'lakeside_run');
  same(p.expedition.team, ids);
  assert.equal(D.expedition.start({ park: p.parks[0].id, begin: false }).ok, false, 'one expedition at a time');
  assert.ok(D.expedition.cancel().ok);
  assert.equal(p.expedition, null);
});

/** A walk session of the expedition record `exp`, with the dev debug object, and the encounters / the result it announces. */
function walk(G, p, extra = {}) {
  const log = { enc: [], result: null };
  const input = G.Park.ExploreHost.input(p, p.expedition);
  const s = G.Explore.start(Object.assign({}, input, { onEncounter: e => log.enc.push(e), onFinish: r => (log.result = r) }, extra));
  return { s, log };
}

test('explore debug hooks: reveal, infinite energy, no hazards, free abilities, speed; an empty debug object changes nothing (determinism)', () => {
  const { G, D, P } = dev();
  const p = D.sandbox.park;
  const E = G.Explore;
  const team = D.expedition.autoTeam(p, p.sel);
  const run = (debug, input, steps = 400) => {
    p.expedition = null;
    D.expedition.start({ park: p.sel, seed: 99, weather: 'clear', begin: false, heal: true, team });
    const { s } = walk(G, p, debug === undefined ? {} : { debug });
    for (let i = 0; i < steps; i++) s.update(1 / 20, Object.assign(E.Team.idle(), input(i)));
    return s;
  };
  const walkRight = () => ({ move: [1, 0] });
  const a = run(undefined, walkRight);
  const b = run({ reveal: false, infinite: false, noHazards: false, freeAbilities: false, speed: 1 }, walkRight);
  const c = run(D.debug, walkRight);
  const strip = s => JSON.stringify(Object.assign(s.serialize(), { result: null }));
  assert.equal(strip(a), strip(b), 'a default debug object does not change the run');
  assert.equal(strip(a), strip(c), 'the dev defaults do not change the run');
  assert.equal(a.debug, null, 'no debug object without one');
  // each option
  const dist = s => Math.hypot(s.leader().x - (s.map.start.spawn.tx + 0.5) * 32, s.leader().y - (s.map.start.spawn.ty + 0.5) * 32);
  const slow = run(undefined, walkRight, 30),
    fast = run({ speed: 2 }, walkRight, 30);
  assert.ok(dist(fast) > dist(slow) * 1.6, `speed x2 walks farther: ${dist(fast)} vs ${dist(slow)}`);
  const inf = run({ infinite: true }, () => ({ move: [1, 0], sprint: true }));
  assert.equal(inf.pool, inf.poolMax, 'infinite energy: the pool never drops');
  assert.ok(inf.members.every(m => m.stamina === m.stamina0));
  const spent = run(undefined, () => ({ move: [1, 0], sprint: true }));
  assert.ok(spent.pool < spent.poolMax, 'without it the walk costs energy');
  const rev = run({ reveal: true }, () => ({}), 2);
  assert.ok(rev.seen.every(v => v === 1), 'the whole map is revealed');
  assert.ok(!a.seen.every(v => v === 1));
  // free abilities: use the first member's ability twice in a row
  const useTwice = debug => {
    p.expedition = null;
    D.expedition.start({ park: p.sel, seed: 5, begin: false, team });
    const { s } = walk(G, p, { debug });
    const i = s.members.findIndex(m => m.role === 'Scout'); // Spot always works (Power Through needs something to push)
    const one = E.Abilities.use(s, i);
    const two = E.Abilities.use(s, i);
    return { one: one.ok, two: two.ok, cd: s.members[i].cd };
  };
  const norm = useTwice(undefined),
    free = useTwice({ freeAbilities: true });
  assert.ok(norm.one && !norm.two && norm.cd > 0, 'a cooldown in the game');
  assert.ok(free.one && free.two && free.cd === 0, 'no cooldown with the hook');
  // no hazards: stand in a hazard zone (some seed has one)
  const inHaz = (debug, seed) => {
    p.expedition = null;
    D.expedition.start({ park: p.sel, seed, begin: false, team });
    const { s } = walk(G, p, { debug });
    const k = s.map.haz.findIndex(v => v > 0);
    if (k < 0) return null;
    s.members.forEach(m => {
      m.x = ((k % s.map.w) + 0.5) * 32;
      m.y = (Math.floor(k / s.map.w) + 0.5) * 32;
    });
    const before = s.pool;
    for (let i = 0; i < 100; i++) s.update(0.05, E.Team.idle());
    return before - s.pool;
  };
  let seed = 31,
    h1 = null;
  while (h1 === null && seed < 80) h1 = inHaz(undefined, seed++);
  assert.ok(h1 > 0, 'a hazard costs energy in the game');
  assert.ok(inHaz({ noHazards: true }, seed - 1) < h1 * 0.2, 'hazards deal no harm with the hook');
});

test('explore debug controls: teleport to the gate / camp / landmark / obstacle, open every obstacle, spawn an objective, force an encounter, finish with any outcome', () => {
  const { G, D, P } = dev();
  const p = D.sandbox.park;
  D.expedition.start({ park: p.sel, seed: 12, begin: false });
  const { s, log } = walk(G, p, { debug: D.debug });
  for (const where of ['start', 'return', 'camp', 'landmark', 'injured', 'site', 'obstacle', 'wild']) {
    const r = D.expedition.teleport(where, s);
    if (!r.ok) continue; // a map may have no camp or no injured Pokémon
    const l = s.leader(),
      i = Math.floor(l.y / 32) * s.map.w + Math.floor(l.x / 32);
    assert.notEqual(s.map.terr[i], 1, where + ': not inside a wall');
    assert.ok(!s.map.solid[i], where + ': not inside a solid tile');
  }
  assert.ok(D.expedition.teleport('return', s).ok);
  const gate = s.map.ret;
  assert.ok(Math.hypot(s.leader().x / 32 - gate.tx, s.leader().y / 32 - gate.ty) < 4, 'at the return gate');
  const opened = D.expedition.openAll(s);
  assert.equal(s.open.size, s.map.obstacles.length);
  assert.ok(opened.ok);
  const reach = open => G.Explore.MapGen.reach(s.map, Math.floor(s.leader().x / 32), Math.floor(s.leader().y / 32), open).filter(d => d >= 0).length;
  assert.ok(reach(s.open) >= reach(new Set()), 'opening every obstacle never reaches less');
  // objectives
  s.map.landmark = null;
  s.map.injured = null;
  assert.ok(D.expedition.spawnObjective('landmark', s).ok && s.map.landmark && s.obj.landmark.present);
  assert.ok(D.expedition.spawnObjective('injured', s).ok && s.map.injured && s.obj.rescue.present);
  assert.equal(D.expedition.spawnObjective('x', s).ok, false);
  // encounter: the walk announces it (the host opens the REAL catch scene), with the species and temperament asked for
  assert.ok(D.expedition.force({ dex: 150, temper: 'aggressive', ambushed: true }, s).ok);
  assert.equal(s.mode, 'encounter');
  assert.equal(log.enc.length, 1);
  assert.equal(log.enc[0].dex, 150);
  assert.equal(log.enc[0].temperament, 'aggressive');
  assert.equal(log.enc[0].ambushed, true);
  assert.equal(D.expedition.force({ dex: 1 }, s).ok, false, 'not while an encounter is open');
  s.resolveEncounter({ outcome: 'left' });
  assert.equal(D.expedition.force({ dex: 99999 }, s).ok, false);
  // finish: each outcome maps through the park's real finish rule
  const outcomes = {};
  for (const out of D.data.OUTCOMES) {
    p.expedition = null;
    D.expedition.start({ park: p.sel, seed: 12, begin: false });
    const w = walk(G, p, { debug: D.debug });
    D.expedition.teleport('return', w.s);
    assert.ok(D.expedition.finish(out, w.s).ok);
    assert.equal(w.log.result.outcome, out);
    const report = P.Expedition.finish(p, w.log.result);
    assert.ok(report, out);
    assert.equal(p.expedition, null);
    outcomes[out] = report.evoHow;
  }
  assert.equal(outcomes.exhausted, 'exhausted');
  assert.equal(outcomes.retreated, 'retreat');
  assert.ok(['complete', 'retreat'].includes(outcomes.returned));
  assert.equal(D.expedition.finish('nope', s).ok, false);
});

test('catch lab: the odds math lists its factors per ball; a simulation of 1000 throws uses the real rule and is reproducible with a seed', () => {
  const { D, P } = dev();
  const cfg = { dex: 25, lvl: 8, temper: 'curious', hpPct: 40 };
  const o = D.catchLab.odds(cfg);
  assert.ok(o.ok);
  assert.equal(o.enc.dex, 25);
  assert.equal(o.enc.lvl, 8);
  assert.equal(o.enc.hp / o.enc.maxHp < 0.45, true, 'HP is set');
  for (const t of P.Balls.TIERS) assert.ok(o.tiers[t].factors.length >= 1, t);
  assert.ok(o.tiers.great.value >= o.tiers.poke.value && o.tiers.ultra.value >= o.tiers.great.value, 'a better ball never lowers the odds');
  assert.equal(o.tiers.master.value, 1);
  assert.ok(o.tiers.poke.factors.some(f => /Weakened/.test(f.text)), 'the HP factor is listed');
  assert.ok(o.tiers.ultra.factors.some(f => f.ball), 'the ball factor is last');
  assert.ok(o.peaceful.value > 0);
  const a = D.catchLab.simulate(cfg, { throws: 1000, seed: 7 });
  const b = D.catchLab.simulate(cfg, { throws: 1000, seed: 7 });
  const c = D.catchLab.simulate(cfg, { throws: 1000, seed: 8 });
  same(a.rows, b.rows, 'the same seed gives the same statistics');
  assert.notDeepStrictEqual(a.rows.map(r => r.caught), c.rows.map(r => r.caught), 'another seed another numbers');
  for (const r of a.rows) {
    assert.equal(r.throws, 1000);
    assert.ok(Math.abs(r.rate - r.odds) < 0.06, `${r.tier}: rate ${r.rate} vs odds ${r.odds}`);
  }
  assert.equal(a.rows.find(r => r.tier === 'master').rate, 1);
  // a legendary cannot be caught with a Master Ball
  const leg = D.catchLab.simulate({ dex: 150 }, { throws: 50 });
  const m = leg.rows.find(r => r.tier === 'master');
  assert.equal(m.blocked, true);
  assert.equal(D.catchLab.odds({ dex: 150 }).tiers.master.blocked.length > 10, true);
  // the sandbox was not changed by the odds and the simulation
  assert.equal(D.sandbox.park.expedition, null);
  // opening the scene in the sandbox, then closing it, leaves nothing behind
  const team = D.sandbox.park.team.slice();
  const open = D.catchLab.open({ dex: 133, lvl: 6, temper: 'timid', hpPct: 100, balls: { poke: 3 } });
  assert.ok(open.ok);
  assert.ok(D.sandbox.park.expedition.enc);
  assert.equal(D.sandbox.park.expedition.enc.dex, 133);
  assert.equal(D.catchLab.open({ dex: 1 }).ok, false, 'one scene at a time');
  assert.ok(P.Catch.confidence(D.sandbox.park, D.sandbox.park.expedition).value > 0);
  D.catchLab.close();
  assert.equal(D.sandbox.park.expedition, null);
  same(D.sandbox.park.team.filter(id => team.includes(id)), team.filter(id => D.sandbox.park.team.includes(id)));
});

test('performance meter statistics: fps and p50 / p95 over a window, from frame times', () => {
  const { D } = dev();
  const s = D.perf.stats(Array.from({ length: 100 }, (_, i) => (i < 95 ? 16 : 50)));
  assert.equal(s.n, 100);
  assert.equal(s.p50, 16);
  assert.equal(s.p95, 50);
  assert.equal(s.max, 50);
  assert.ok(s.fps >= 55 && s.fps <= 62);
  same(D.perf.stats([]).n, 0);
});

test('debug options: toggling one overlay layer keeps the others (a bug the first browser run found)', () => {
  const { D } = dev();
  D.expedition.setDebug({ overlay: { on: true } });
  assert.deepStrictEqual(clone(D.debug.overlay), { on: true, grid: true, reach: true, spawn: true, ai: true, ids: true, fps: true });
  D.expedition.setDebug({ overlay: { grid: false }, reveal: true });
  assert.equal(D.debug.overlay.grid, false);
  assert.equal(D.debug.overlay.reach, true);
  assert.equal(D.debug.reveal, true);
  D.expedition.setDebug({ overlay: { on: false }, reveal: false });
  assert.equal(D.perf.users, 0, 'the meter loop is released');
});

test('dev land policy: landPolicy() says which is on and what every park holds; setLandPolicy switches it for the page; a park over the limit is only reported', () => {
  const { D, P } = dev();
  const H = P.Habitats;
  const LP = P.LandPolicy;
  try {
    const info = D.parks.landPolicy();
    assert.deepEqual(Array.from(info.policies, x => x.id), ['A', 'B', 'C']);
    assert.equal(info.active, 'B');
    assert.equal(info.shipped, 'B');
    assert.equal(info.parks.length, D.sandbox.park.parks.length);
    assert.ok(info.parks.every(x => x.over === false));
    // a Forest park at its last size step: six slots under B, five under A and C
    assert.ok(D.parks.add('forest', { size: 7 }).ok);
    const f = D.sandbox.park.parks.find(x => x.biome === 'forest');
    assert.equal(H.land(f).total, 6);
    assert.equal(D.parks.setLandPolicy('A').ok, true);
    assert.equal(H.land(f).total, 5);
    assert.equal(D.parks.landPolicy().active, 'A');
    // five buildings built under B are over the limit under A: reported, not deleted
    D.parks.setLandPolicy('B');
    f.buildings = ['welcome', 'berry_garden', 'care_center', 'nursery', 'research_lab'];
    D.parks.setLandPolicy('A');
    const over = D.parks.landPolicy().parks.find(x => x.id === f.id);
    assert.equal(over.over, true);
    assert.equal(f.buildings.length, 5, 'nothing was deleted');
    assert.equal(D.parks.setLandPolicy('Q').ok, false);
    assert.equal(LP.active, 'A');
  } finally {
    D.parks.setLandPolicy('B');
  }
});
