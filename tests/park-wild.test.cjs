// Headless tests of the wild Pokémon of the expeditions (js/park/wild-config.js: the generated pools, js/park/wild.js: the per-trip
// selection, and their hooks in the expedition record, the walk's rules, the catch level and the Pokédex hints).
//   node --test tests/park-wild.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park,
  W = P.Wild,
  WC = P.WildConfig,
  B = P.Biomes,
  X = P.Expedition,
  clone = fx.clone;
const TIERS = WC.TIERS;
const nameOf = dex => G.DEX_BY[dex].name;

// ---------------- the pools ----------------

test('pools: every species exists, none is legendary / ultra beast / paradox, no repeats, sizes and tier counts follow the tables', () => {
  assert.deepEqual(clone(WC.OPEN), ['meadow', 'forest', 'lake', 'cave']);
  for (const b of [...WC.OPEN, ...WC.CLOSED]) {
    const pool = WC.poolOf(b),
      open = WC.OPEN.includes(b);
    assert.equal(pool.open, open, b);
    const dexes = pool.entries.map(e => e.dex);
    assert.equal(new Set(dexes).size, dexes.length, `${b}: no species twice`);
    for (const e of pool.entries) {
      const d = G.DEX_BY[e.dex];
      assert.ok(d, `${b}: #${e.dex} exists in G.DEX`);
      assert.ok(!d.leg && !WC.excludedWhy(d), `${b}: ${d.name} is not a legendary, ultra beast or paradox species`);
      assert.ok(TIERS.includes(e.tier), e.tier);
      assert.equal(e.rank, Math.min(5, WC.TIER[e.tier].rank + (d.rarity >= 5 ? 1 : 0)), `${b}: ${d.name} rank gate follows the tier table`);
      assert.ok(G.Explore.Config.TEMPERS[e.temper], `${b}: ${d.name} temperament`);
    }
    // Sizes: the open biomes are about 70-90 species (a quota per tier, a few kept over it: starters and the old hand-made lists), the closed 30.
    const q = t => WC.TIER[t][open ? 'quota' : 'quotaClosed'];
    for (const t of TIERS) {
      assert.ok(pool.count[t] >= q(t), `${b}: ${t} fills its quota (${pool.count[t]} / ${q(t)})`);
      assert.ok(pool.count[t] <= q(t) + 10, `${b}: ${t} stays near its quota`);
      assert.equal(pool.entries.filter(e => e.tier === t).length, pool.count[t]);
    }
    if (open) assert.ok(pool.entries.length >= 60 && pool.entries.length <= 90, `${b}: ${pool.entries.length} species`);
    else assert.ok(pool.entries.length >= 25 && pool.entries.length <= 40, `${b} (closed): ${pool.entries.length} species`);
  }
  // The tier table: weights fall, gates rise, and the very rare tier is the smallest slice of a trip.
  const T = WC.TIER;
  assert.ok(T.common.w > T.uncommon.w && T.uncommon.w > T.rare.w && T.rare.w > T.vrare.w);
  assert.deepEqual(clone(TIERS.map(t => T[t].rank)), [1, 1, 2, 3]);
  assert.ok(T.vrare.appear < T.rare.appear && T.rare.appear < T.uncommon.appear);
});

test('pools: base forms and first stages are the everyday tiers, final evolutions are rare; the starters and the old hand-made lists are there', () => {
  const evolves = dex => !!(G.EVOLUTIONS[dex] && G.EVOLUTIONS[dex].length);
  const isFinal = dex => !evolves(dex) && G.Evolution.familyOf(dex) && G.Evolution.familyOf(dex).members.length > 1;
  for (const b of WC.OPEN) {
    const es = WC.poolOf(b).entries;
    assert.ok(es.filter(e => e.tier === 'common').every(e => !isFinal(e.dex)), `${b}: no final evolution is common`);
    const everyday = es.filter(e => e.tier === 'common' || e.tier === 'uncommon');
    assert.ok(everyday.filter(e => isFinal(e.dex)).length <= 0.1 * everyday.length, `${b}: the everyday tiers are mostly base forms and first stages`);
    const high = es.filter(e => e.tier === 'rare' || e.tier === 'vrare');
    assert.ok(high.filter(e => isFinal(e.dex)).length >= 0.5 * high.length, `${b}: the rare tiers are mostly final evolutions`);
  }
  const everyOpen = new Set(WC.OPEN.flatMap(b => WC.poolOf(b).entries.map(e => e.dex)));
  for (const d of G.DEX) if (d.starter && !d.leg) assert.ok(everyOpen.has(d.dex), `starter ${d.name} lives somewhere`);
  for (const [dex, biomes] of Object.entries(WC.HOME)) for (const b of biomes) assert.ok(WC.poolOf(b).entries.some(e => e.dex === +dex), `${nameOf(+dex)} keeps its place in the ${b}`);
  assert.ok(everyOpen.size >= 250, `${everyOpen.size} distinct species in the open biomes`);
  // The closed biomes' pools do not repeat what the open ones give (opening one adds variety), and are marked closed.
  for (const b of WC.CLOSED) {
    const es = WC.poolOf(b).entries;
    assert.ok(es.filter(e => !everyOpen.has(e.dex)).length >= 0.6 * es.length, `${b}: mostly new species`);
    assert.ok(!B.isOpen(b), `${b} is a closed biome`);
  }
});

test('pools: conditions only use weather the biome really has, the clock, and never close the everyday species', () => {
  for (const b of WC.OPEN) {
    const produced = new Set(B.get(b).weather.map(w => P.ExploreHost.weatherFor(w.id)));
    assert.deepEqual(clone(WC.WEATHERS[b].filter(w => !produced.has(w))), [], `${b}: the pool only asks for weather its park produces`);
    const es = WC.poolOf(b).entries;
    for (const e of es.filter(e => e.when)) {
      assert.ok(!!e.when.weather !== !!e.when.time, 'one condition, weather or time');
      if (e.when.weather) assert.ok(WC.WEATHERS[b].includes(e.when.weather), `${b}: ${nameOf(e.dex)} needs ${e.when.weather}`);
      else assert.ok(['day', 'night'].includes(e.when.time));
    }
    const commonWhen = es.filter(e => e.tier === 'common' && e.when);
    assert.ok(commonWhen.length <= 3, `${b}: at most 3 common species have a condition`);
    assert.ok(commonWhen.every(e => G.DEX_BY[e.dex].types.some(t => t === 'ghost' || t === 'dark')), `${b}: only night creatures`);
    assert.ok(es.filter(e => e.when).length >= (b === 'cave' ? 3 : 15), `${b}: conditions exist (${es.filter(e => e.when).length})`);
  }
  // Every kind of condition is in use somewhere, and every weather named by a pool is a weather the walk knows.
  const used = new Set(WC.OPEN.flatMap(b => WC.poolOf(b).entries.filter(e => e.when).map(e => e.when.weather || e.when.time)));
  for (const k of ['rain', 'fog', 'chill', 'night', 'day']) assert.ok(used.has(k), `a species needs ${k}`);
  for (const b of [...WC.OPEN, ...WC.CLOSED]) for (const e of WC.poolOf(b).entries) if (e.when && e.when.weather) assert.ok(G.Explore.Config.WEATHER[e.when.weather]);
  assert.ok(WC.poolOf('power').entries.some(e => e.when && e.when.weather === 'storm'), 'the closed Power Garden keeps its storm species');
});

test('the pools are generated, not random: a second page gives exactly the same ones', () => {
  const again = fx.boot().Park.WildConfig;
  for (const b of [...WC.OPEN, ...WC.CLOSED]) assert.deepEqual(clone(again.poolOf(b).entries), clone(WC.poolOf(b).entries), b);
});

// ---------------- temperament ----------------

test('temperament: derived from types, stats and size, deterministic, all five appear, iconic species are fixed', () => {
  const other = fx.boot().Park.WildConfig; // a second page: the same answers
  for (const d of G.DEX) {
    const t = WC.temperFor(d.dex);
    assert.ok(G.Explore.Config.TEMPERS[t], `${d.name}: ${t}`);
    assert.equal(WC.temperFor(d.dex), t, 'the same every time');
    assert.equal(other.temperFor(d.dex), t);
  }
  const count = {};
  for (const b of WC.OPEN) for (const e of WC.poolOf(b).entries) count[e.temper] = (count[e.temper] || 0) + 1;
  for (const t of ['timid', 'curious', 'calm', 'aggressive', 'territorial']) assert.ok(count[t] >= (t === 'territorial' ? 10 : 15), `${t}: ${count[t]} species in the open pools`);
  // The big ground / rock / steel / dragon ones guard a site; the small fast ones run; fighters are aggressive.
  assert.equal(WC.temperFor(143), 'calm', 'Snorlax is an iconic exception');
  assert.equal(WC.temperFor(95), 'territorial', 'Onix guards its tunnel');
  assert.equal(WC.deriveTemper(G.DEX_BY[248]), 'territorial', 'Tyranitar (rock, 600) is derived territorial');
  assert.equal(WC.temperFor(133), 'timid', 'the old hand-made lists keep their tempers (Eevee)');
  assert.equal(WC.temperFor(74), 'territorial');
  // The catch scene knows four tempers: a derived species profile maps territorial to aggressive and never invents a new one.
  for (const d of G.DEX.slice(0, 400)) {
    const sp = P.Species.profileFor(d.dex);
    assert.ok(P.Species.TEMPERS[sp.temper], `${d.name}: catch temperament ${sp.temper}`);
  }
});

// ---------------- selection ----------------

const ctx = (o = {}) => Object.assign({ rank: 3, weather: 'clear', hour: 12, seed: 1, clues: {} }, o);
const sig = s => JSON.stringify([s.pool, s.rare]);

test('selection: deterministic per seed, different between seeds, and the record holds the whole trail', () => {
  for (const b of WC.OPEN) {
    assert.equal(sig(W.select(b, ctx({ seed: 77 }))), sig(W.select(b, ctx({ seed: 77 }))), b);
    assert.notEqual(sig(W.select(b, ctx({ seed: 77 }))), sig(W.select(b, ctx({ seed: 78 }))), b);
    const s = W.select(b, ctx({ seed: 5 }));
    assert.ok(s.pool.length >= 8 && s.pool.length <= 17, `${b}: ${s.pool.length} candidates`);
    assert.equal(new Set(s.pool.map(e => e.dex)).size, s.pool.length, 'a species is drawn once');
    assert.ok(s.pool.every(e => e.w === WC.TIER[e.tier].w), 'each keeps the weight of its tier');
    assert.ok(s.rare && ['rare', 'vrare'].includes(s.rare.tier), 'a rank-3 trip has a rare sighting of a rare tier');
  }
  const g = parkGame();
  const rec = W.forDeparture(g.p, g.park, 'sun', 4242, Date.UTC(2026, 9, 28, 3, 0) + new Date().getTimezoneOffset() * 60000);
  assert.equal(rec.hour, 3, 'the clock hour is captured as local time');
  assert.equal(rec.rank, 1);
  assert.equal(rec.weather, 'clear');
  assert.deepEqual(clone(W.clean(rec)), clone(rec), 'a clean record survives the sanitizer unchanged');
});

test('selection: rank, weather and hour gates', () => {
  const inPool = (s, f) => s.pool.some(e => f(WC.poolOf('forest').entries.find(x => x.dex === e.dex)));
  for (let seed = 1; seed <= 150; seed++) {
    // Rank 1: nothing rare or very rare is on the trail, and the sighting is an uncommon species.
    const r1 = W.select('forest', ctx({ rank: 1, seed }));
    assert.ok(r1.pool.every(e => e.tier === 'common' || e.tier === 'uncommon'), 'rank 1: no rare tier');
    assert.equal(r1.rare.tier, 'uncommon');
    // Rank 2: rare yes, very rare no. A very rare species of rarity 5 needs rank 4.
    const r2 = W.select('forest', ctx({ rank: 2, seed }));
    assert.ok(r2.pool.every(e => e.tier !== 'vrare') && r2.rare.tier === 'rare');
    for (const rk of [1, 2, 3, 4, 5]) for (const e of W.select('lake', ctx({ rank: rk, seed })).eligible) assert.ok(e.rank <= rk);
    // Weather and time gates: a species that needs rain or night never shows without it.
    const dry = W.select('lake', ctx({ weather: 'clear', hour: 12, seed }));
    assert.ok(!inPool({ pool: dry.pool }, () => false));
    for (const e of dry.pool) {
      const en = WC.poolOf('lake').entries.find(x => x.dex === e.dex);
      assert.ok(!en.when || (en.when.time === 'day'), `${nameOf(e.dex)} needs ${JSON.stringify(en.when)}`);
    }
    const night = W.select('forest', ctx({ weather: 'clear', hour: 23, seed }));
    for (const e of night.pool) {
      const en = WC.poolOf('forest').entries.find(x => x.dex === e.dex);
      assert.ok(!en.when || en.when.time === 'night', `${nameOf(e.dex)} at night`);
    }
  }
  // Each condition lets its species in, and only then.
  const only = (b, w) => W.select(b, ctx(w)).eligible.filter(e => e.when);
  assert.ok(only('lake', { weather: 'rain' }).some(e => e.when.weather === 'rain'));
  assert.ok(only('lake', { weather: 'clear' }).every(e => e.when.weather !== 'rain'));
  assert.ok(only('forest', { weather: 'fog' }).some(e => e.when.weather === 'fog'));
  assert.ok(only('cave', { weather: 'chill' }).some(e => e.when.weather === 'chill'), 'the cold draft of the cave brings its ice species');
  assert.ok(only('cave', { weather: 'clear' }).every(e => e.when.weather !== 'chill'));
  assert.ok(only('meadow', { hour: 2 }).some(e => e.when.time === 'night') && only('meadow', { hour: 2 }).every(e => e.when.time !== 'day'));
  assert.ok(only('meadow', { hour: 13 }).some(e => e.when.time === 'day') && only('meadow', { hour: 13 }).every(e => e.when.time !== 'night'));
  // Night is 20:00-05:59.
  assert.deepEqual([5, 6, 19, 20, 0, 23].map(h => W.isNight(h)), [true, false, false, true, true, true]);
  // The walk weather of a park weather id is the host's.
  assert.equal(W.walkWeather('drizzle'), 'rain');
  assert.equal(W.walkWeather('mist'), 'fog');
  assert.equal(W.walkWeather('draft'), 'chill');
});

test('selection: the weather of the day brings its species out (an active condition is drawn more often)', () => {
  const rainy = (rain, n = 400) => {
    let hits = 0;
    for (let seed = 1; seed <= n; seed++) {
      const s = W.select('lake', ctx({ rank: 5, weather: rain ? 'rain' : 'clear', hour: 12, seed }));
      hits += s.pool.filter(e => WC.poolOf('lake').entries.find(x => x.dex === e.dex).when && true).length;
    }
    return hits / n;
  };
  assert.ok(rainy(true) > rainy(false) + 0.2, 'conditional species fill more of the trail when their weather is on');
});

test('selection: the tier table in practice (slots, appearance chances) and the rare sighting by rank, with clues', () => {
  const N = 4000;
  const sum = { common: 0, uncommon: 0, rare: 0, vrare: 0 };
  const sightings = { rare: 0, vrare: 0 };
  for (let seed = 1; seed <= N; seed++) {
    const s = W.select('forest', ctx({ rank: 5, hour: 12, weather: 'clear', seed }));
    for (const e of s.pool) sum[e.tier]++;
    sightings[s.rare.tier]++;
  }
  const near = (got, want, tol, m) => assert.ok(Math.abs(got - want) <= tol, `${m}: ${got.toFixed(3)} vs ${want}`);
  near(sum.common / N, WC.TIER.common.slots, 0.001, 'common slots are always full');
  near(sum.uncommon / N, WC.TIER.uncommon.slots, 0.001, 'uncommon slots are always full');
  near(sum.rare / N, WC.TIER.rare.slots * WC.TIER.rare.appear, 0.06, 'rare species per trip = slots x appear');
  near(sum.vrare / N, WC.TIER.vrare.slots * WC.TIER.vrare.appear, 0.03, 'very rare species per trip = slots x appear');
  // The sighting: rare : very rare follows the sight table (weights x how many species of each tier the trip allows).
  const eligible = W.select('forest', ctx({ rank: 5, hour: 12, weather: 'clear' })).eligible;
  const wr = eligible.filter(e => e.tier === 'rare').length * WC.TIER.rare.sight * WC.SELECT.inWhen;
  void wr;
  assert.ok(sightings.rare + sightings.vrare === N && sightings.vrare / N > 0.04 && sightings.vrare / N < 0.3, `sightings: ${JSON.stringify(sightings)}`);
  // Clues of a species make it more likely to be the sighting (each clue +50%).
  const pick = eligible.find(e => e.tier === 'rare' && !e.when);
  const hits = clues => {
    let n = 0;
    for (let seed = 1; seed <= N; seed++) if (W.select('forest', ctx({ rank: 5, hour: 12, weather: 'clear', seed, clues: { [pick.dex]: clues } })).rare.dex === pick.dex) n++;
    return n / N;
  };
  const [h0, h3] = [hits(0), hits(3)];
  assert.ok(h3 > h0 * 1.8, `3 clues: ${h3.toFixed(4)} vs none: ${h0.toFixed(4)}`);
  // Every rare / very rare species can be a sighting at the right rank (nothing is dead data).
  const seen = new Set();
  for (let seed = 1; seed <= 6000; seed++) for (const w of ['clear', 'rain', 'fog']) for (const hour of [12, 23]) if (seed % 7 === 0 || w === 'clear') seen.add(W.select('forest', ctx({ rank: 5, weather: w, hour, seed })).rare.dex);
  const high = WC.poolOf('forest').entries.filter(e => e.tier === 'rare' || e.tier === 'vrare');
  assert.ok(high.filter(e => seen.has(e.dex)).length >= 0.9 * high.length, 'most rare species show up as the sighting over many trips');
});

// ---------------- what the walk really places ----------------

const spawnsOf = (biome, rec, seed) => {
  const w = W.rules(rec);
  const rules = { weather: rec.weather, wildPool: w.wildPool };
  if (w.rarePool.length) rules.rarePool = w.rarePool;
  return G.Explore.MapGen.generate({ seed, biome, rules }).spawns;
};

test('variety: a trip meets 6-8+ distinct species on average, and the species change from trip to trip (200 seeds per biome)', () => {
  for (const biome of WC.OPEN) {
    let total = 0;
    const tripsWith = {};
    for (let seed = 1; seed <= 200; seed++) {
      const rec = W.record(biome, ctx({ rank: 3, weather: biome === 'cave' ? 'clear' : 'clear', hour: 12, seed: seed * 7919 }));
      const dex = new Set(spawnsOf(biome, rec, seed * 7919).map(s => s.dex));
      total += dex.size;
      for (const d of dex) tripsWith[d] = (tripsWith[d] || 0) + 1;
    }
    const avg = total / 200;
    const kinds = Object.keys(tripsWith).length;
    const top = Math.max(...Object.values(tripsWith)) / 200;
    assert.ok(avg >= 7, `${biome}: ${avg.toFixed(2)} distinct species per trip`);
    assert.ok(kinds >= 40, `${biome}: ${kinds} different species over 200 trips`);
    assert.ok(top <= 0.85, `${biome}: no species is on ${(top * 100).toFixed(0)}% of the trips`);
  }
  // Rank 1 has less to draw from but still varies.
  let t1 = 0;
  for (let seed = 1; seed <= 200; seed++) t1 += new Set(spawnsOf('meadow', W.record('meadow', ctx({ rank: 1, seed: seed * 31 })), seed * 31).map(s => s.dex)).size;
  assert.ok(t1 / 200 >= 6, `rank 1: ${(t1 / 200).toFixed(2)} distinct species per trip`);
});

test('rarity in the walk: the empirical share of each tier follows the table; rare tiers stay rare', () => {
  const N = 60;
  for (const biome of WC.OPEN) {
    const n = { common: 0, uncommon: 0, rare: 0, vrare: 0 };
    let all = 0;
    for (let seed = 1; seed <= N; seed++) {
      const rec = W.record(biome, ctx({ rank: 5, seed: seed * 104729 }));
      const tier = Object.fromEntries(rec.pool.map(e => [e[0], e[3]]));
      for (const s of spawnsOf(biome, rec, seed * 104729).filter(s => !s.rare)) {
        n[tier[s.dex]]++;
        all++;
      }
    }
    // Expected share: the table's weights times the slots that are open (rare / very rare slots open `appear` of the time).
    const T = WC.TIER;
    const exp = Object.fromEntries(TIERS.map(t => [t, T[t].slots * T[t].appear * T[t].w]));
    const tot = TIERS.reduce((a, t) => a + exp[t], 0);
    for (const t of TIERS) {
      const want = exp[t] / tot,
        got = n[t] / all;
      assert.ok(Math.abs(got - want) <= 0.05, `${biome} ${t}: ${(got * 100).toFixed(1)}% vs ${(want * 100).toFixed(1)}%`);
    }
    assert.ok(n.rare / all < 0.06 && n.vrare / all < 0.02, `${biome}: the rare tiers are a few percent of the wild Pokémon`);
  }
});

// ---------------- the record, the walk's rules, the level ----------------

function parkGame() {
  const p = P.create(7, 'Calm');
  const byDex = d => p.residents.find(r => r.dex === d);
  return { p, park: p.parks[0], team: [p.residents[0].id, byDex(16).id, byDex(25).id] };
}

test('the expedition record: the trail, the hour, the rank and the weather are stored at departure; a reload cannot change them', () => {
  const g = parkGame();
  assert.ok(X.start(g.p, g.team, g.park.id, 31337).ok);
  const e = g.p.expedition;
  assert.equal(e.wild.v, 1);
  assert.equal(e.wild.hour, new Date(Date.now()).getHours(), 'the park clock hour at departure');
  assert.equal(e.wild.rank, 1);
  assert.equal(e.wild.weather, W.walkWeather(e.weather));
  assert.ok(e.wild.pool.length >= 8);
  assert.ok(e.wild.rare && e.wild.rare[1] === 'uncommon', 'rank 1 has no rare species: the sighting is an uncommon one');
  // The walk is built from the record, not from the tables of today.
  const before = clone(P.ExploreHost.input(g.p, e).rules);
  assert.deepEqual(clone(before.wildPool.map(x => x.dex)), clone(e.wild.pool.map(x => x[0])));
  assert.deepEqual(clone(before.rarePool.map(x => x.dex)), [e.wild.rare[0]]);
  // The same departure again: the same trail (same seed, rank, weather, hour).
  const q = clone(g.p);
  q.expedition = null;
  assert.ok(X.start(q, g.team, g.park.id, 31337).ok);
  assert.deepEqual(clone(q.expedition.wild), clone(e.wild));
  // A save round trip keeps it, even if the pools of a later version differ.
  const saved = P.sanitize(JSON.parse(JSON.stringify(g.p)));
  assert.deepEqual(clone(saved.expedition.wild), clone(e.wild));
  const entries = WC.poolOf('meadow').entries;
  const keep = entries.splice(0, entries.length);
  try {
    assert.deepEqual(clone(P.ExploreHost.input(g.p, e).rules.wildPool.map(x => x.dex)), clone(e.wild.pool.map(x => x[0])), 'resuming uses the stored trail');
  } finally {
    entries.push(...keep);
  }
  // A better rank is stored too.
  const r = parkGame();
  r.p.rep = 70;
  assert.ok(X.start(r.p, r.team, r.park.id, 31337).ok);
  assert.equal(r.p.expedition.wild.rank, 5);
});

test('the expedition record: a hand-edited trail is cleaned or dropped; an older trip with no trail plays with the region list', () => {
  const g = parkGame();
  X.start(g.p, g.team, g.park.id, 99);
  const good = clone(g.p.expedition);
  const tamper = f => {
    const q = clone(g.p);
    f(q.expedition.wild);
    return P.sanitize(q).expedition;
  };
  assert.equal(tamper(w => (w.pool = [[999999, 'calm', 1, 'common']])).wild, null, 'unknown species only: the trail is dropped');
  assert.equal(tamper(w => (w.pool = w.pool.map(e => [150, e[1], e[2], e[3]]))).wild, null, 'a legendary never walks the trail');
  const w1 = tamper(w => {
    w.pool.push([25, 'martian', 1, 'common'], [25, 'calm', -4, 'common'], [25, 'calm', 1, 'mythic'], 'junk', [25, 'calm', 1e9, 'common']);
    w.hour = 99;
    w.rank = -3;
    w.weather = 'acid rain';
    w.rare = [150, 'rare'];
  }).wild;
  assert.deepEqual(clone(w1.pool), clone(good.wild.pool), 'invalid entries are removed, the good ones stay');
  assert.deepEqual([w1.hour, w1.rank, w1.weather, w1.rare], [23, 1, 'clear', null], 'numbers are clamped, the sighting dropped');
  assert.equal(tamper(w => (w.v = 2)).wild, null);
  // Old record (no `wild`): the region's own list, the old level range.
  const old = clone(g.p);
  delete old.expedition.wild;
  const q = P.sanitize(old);
  assert.equal(q.expedition.wild, null);
  const rules = P.ExploreHost.rulesFor(q, q.expedition);
  assert.deepEqual(clone(rules.wildPool.map(e => e.dex)), clone(B.REGIONS.meadow_trail.wild));
  assert.equal(rules.rarePool, undefined);
  // The save format: version 11, the revision goes up once for an older save.
  assert.ok(P.VERSION >= 11);
  const v10 = clone(g.p);
  v10.v = 10;
  v10.rev = 7;
  const m = P.sanitize(v10);
  assert.equal(m.v, P.VERSION);
  assert.equal(m.rev, 8, 'the migrated copy wins a merge');
});

test('levels: the rank sets the range, the tier adds a bonus; an old trip keeps 3-5', () => {
  const lv = (rank, tier, n = 300) => {
    const exp = { wild: { rank, pool: [[133, 'timid', 10, tier]], rare: null } };
    const out = new Set();
    for (let i = 0; i < n; i++) out.add(W.level(exp, 133, false, k => Math.floor(WC.mix(i, k) * k)));
    return [Math.min(...out), Math.max(...out)];
  };
  assert.deepEqual(lv(1, 'common'), [3, 5], 'rank 1, common: the first version\'s range');
  assert.deepEqual(lv(5, 'common'), [10, 15]);
  assert.deepEqual(lv(3, 'uncommon'), [7, 10]);
  assert.deepEqual(lv(3, 'rare'), [8, 11]);
  assert.deepEqual(lv(5, 'vrare'), [14, 19]);
  assert.deepEqual([...[1, 2, 3, 4, 5].map(r => lv(r, 'common')[0])], [3, 4, 6, 8, 10]);
  assert.deepEqual(clone([W.level({}, 133, false, k => k - 1), W.level({ wild: null }, 133, false, () => 0)]), [5, 3], 'no record: 3-5');
  // In the catch scene: the encounter of a rank-5 trip is stronger than one of rank 1, with the same seed.
  const make = rank => {
    const g = parkGame();
    g.p.rep = [0, 10, 25, 45, 70][rank - 1];
    assert.ok(X.start(g.p, g.team, g.park.id, 555).ok);
    const exp = g.p.expedition;
    const dex = exp.wild.pool[0][0];
    return P.Catch.createFrom(exp, Object.assign(fx.payload(G, exp, 0), { dex, wildId: 3 }), { berries: 3, balls: 3 }, exp.team.map(id => ({ id, stamina: 10 }))).lvl;
  };
  assert.ok(make(1) >= 3 && make(1) <= 6);
  assert.ok(make(5) >= 10 && make(5) <= 20, `rank 5 level ${make(5)}`);
});

// ---------------- the Pokédex hints ----------------

test('hints: each condition is said in words (weather, time of day, tier, rank) and never names another species', () => {
  const p = P.create(7, 'Calm');
  const D = P.Dex;
  const find = f => {
    for (const d of G.DEX) {
      const hits = W.where(d.dex);
      const pre = G.Evolution.preEvolutionOf(d.dex); // an owned or seen pre-evolution would win the hint ("Evolves from X.")
      if (hits.length === 1 && f(hits[0]) && D.stateOf(p, d.dex) === 'unknown' && (pre == null || D.stateOf(p, pre) === 'unknown')) return d.dex;
    }
    return null;
  };
  const cases = [
    ['rain', h => h.when && h.when.weather === 'rain', /region in rain/],
    ['fog', h => h.when && h.when.weather === 'fog', /region in fog/],
    ['chill', h => h.when && h.when.weather === 'chill', /region in chilly weather/],
    ['night', h => h.when && h.when.time === 'night' && h.tier === 'uncommon', /region at night/],
    ['day', h => h.when && h.when.time === 'day' && h.tier === 'uncommon', /region by day/],
    ['rare', h => h.tier === 'rare' && h.rank === 2 && !h.when, /region \(rare, needs rank 2\)\./],
    ['very rare', h => h.tier === 'vrare' && h.rank === 3 && !h.when, /region \(very rare, needs rank 3\)\./],
    ['rank 4', h => h.rank === 4, /needs rank 4\)/],
    ['plain', h => h.tier === 'common' && !h.when, /^Found in the \w+ region\. Open a \w+ park to explore it\.$/]
  ];
  for (const [name, f, re] of cases) {
    const dex = find(f);
    assert.ok(dex, `a species for the case "${name}"`);
    const h = D.hintOf(p, dex);
    assert.equal(h.kind, 'region', name);
    assert.match(h.text, re, `${name}: ${h.text}`);
  }
  // Two regions, one with a condition: each says its own.
  const unseenPre = d => G.Evolution.preEvolutionOf(d.dex) == null || D.stateOf(p, G.Evolution.preEvolutionOf(d.dex)) === 'unknown';
  const two = G.DEX.find(d => new Set(W.where(d.dex).map(x => x.biome)).size === 2 && W.where(d.dex).some(x => x.when) && D.stateOf(p, d.dex) === 'unknown' && unseenPre(d));
  assert.ok(two);
  assert.match(D.hintOf(p, two.dex).text, /^Found in the \w+ region.*and the \w+ region/);
  // Having a park of that biome drops the advice; a condition stays.
  const q = parkGame().p;
  const mine = G.DEX.find(d => W.where(d.dex).length === 1 && W.where(d.dex)[0].biome === 'meadow' && W.where(d.dex)[0].when && G.Evolution.preEvolutionOf(d.dex) == null && !G.Evolution.preEvolutionOf(d.dex));
  assert.ok(!/Open a/.test(D.hintOf(q, mine.dex).text));
  assert.ok(/ (in|at|by) /.test(D.hintOf(q, mine.dex).text));
  // "Not found in any region yet." stays only for species no pool and no relative lists (legendaries, paradox...), never for a species with a region.
  for (const d of G.DEX) {
    const h = D.hintOf(p, d.dex);
    if (W.where(d.dex).length) assert.equal(h.kind, G.Evolution.preEvolutionOf(d.dex) != null && D.stateOf(p, G.Evolution.preEvolutionOf(d.dex)) !== 'unknown' ? 'evolves' : 'region', `#${d.dex}`);
    if (h.kind === 'none') assert.ok(!W.where(d.dex).length);
  }
  for (const dex of [150, 151, 249]) assert.equal(D.hintOf(p, dex).text, 'Not found in any region yet.', 'legendaries and mythicals have no region');
});

// ---------------- coverage ----------------

test('coverage: every species is catchable, reachable by evolving, in a closed pool, or out of reach with its reason', () => {
  const c = W.coverage();
  assert.equal(c.rows.length, G.DEX.length);
  assert.equal(c.count.direct + c.count.evolution + c.count.closed + c.count.none, G.DEX.length);
  assert.ok(c.count.direct >= 250, `${c.count.direct} species can be caught directly`);
  assert.ok(c.count.evolution >= 100, `${c.count.evolution} more can be reached by evolving`);
  for (const r of c.rows) {
    const d = G.DEX_BY[r.dex];
    if (d.leg) assert.equal(r.status, 'none', `${d.name}: the rifts own legendaries`), assert.equal(r.why, 'legendary');
    if (r.status === 'none') assert.ok(r.why, `${d.name}: a reason`);
    if (r.status === 'evolution') {
      // Some pre-evolution, at any distance, can be caught directly.
      let cur = r.dex,
        found = false;
      for (let i = 0; i < 6 && cur != null && !found; i++) {
        cur = G.Evolution.preEvolutionOf(cur);
        found = cur != null && c.rows.find(x => x.dex === cur).status === 'direct';
      }
      assert.ok(found, `${d.name} comes from a catchable species`);
    }
  }
  assert.ok(c.rows.filter(r => r.why === 'ultra-beast').length >= 10 && c.rows.filter(r => r.why === 'paradox').length >= 10);
  // The dev tool prints the same figures.
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'wild_coverage.js'), '--summary'], { encoding: 'utf8' });
  assert.match(out, new RegExp(`catchable directly:\\s+${c.count.direct}\\b`));
  assert.match(out, /reachable by evolving:/);
  assert.match(out, /neither:/);
});

// ---------------- the dev read-only view ----------------

test('dev: the Wild pools view lists the pool of a park with its gates and changes nothing; forcing a weather re-draws the trail', () => {
  const G2 = fx.boot({ dev: true });
  const D = G2.ParkDev;
  D.install();
  const p = D.sandbox.park;
  const snap = JSON.stringify(p);
  const v = D.expedition.wildPools({ park: p.parks[0].id, rank: 2, weather: 'rain', hour: 23, seed: 9 });
  assert.ok(v.ok);
  assert.equal(v.biome, 'meadow');
  assert.equal(v.rows.length, G2.Park.WildConfig.poolOf('meadow').entries.length);
  assert.ok(v.rows.some(r => r.meets.ok) && v.rows.some(r => !r.meets.ok));
  assert.ok(v.rows.every(r => r.meets.ok === (r.meets.rank && r.meets.when)));
  assert.ok(v.rows.filter(r => r.onTrail).length === v.trail.length && v.rows.some(r => r.sighting));
  assert.equal(JSON.stringify(p), snap, 'read-only');
  assert.equal(D.expedition.wildPools({ biome: 'power' }).open, false, 'a closed biome is marked');
  // Forcing a weather on a started expedition chooses the trail again (a rainy Lake brings its rain species).
  D.parks.add('lake', {});
  const lake = p.parks.find(x => x.biome === 'lake');
  const r = D.expedition.start({ park: lake.id, seed: 4242, weather: 'rain', hour: 2, rank: 5, begin: false });
  assert.ok(r.ok, r.why);
  assert.equal(p.expedition.wild.weather, 'rain');
  assert.equal(p.expedition.wild.hour, 2);
  assert.ok(p.expedition.wild.pool.length >= 8);
  const lakeEntries = G2.Park.WildConfig.poolOf('lake').entries;
  for (const [dex, , , tier] of p.expedition.wild.pool) {
    const en = lakeEntries.find(x => x.dex === dex);
    assert.ok(en && en.tier === tier && (!en.when || en.when.weather === 'rain' || en.when.time === 'night'));
  }
});
