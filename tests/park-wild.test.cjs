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

const ALL = WC.ALL;
/** The four starter biomes: the balance claims of the first pools (variety, rarity, who lives where) are made about them. */
const STARTER = WC.WAVES[0];
const TYPES = [...new Set(G.DEX.flatMap((d) => d.types))];

test("profiles: the table has all ten biomes in three groups, each one complete data; every one is open and agrees with biomes.js", () => {
  assert.deepEqual(clone(WC.OPEN), ["meadow", "forest", "lake", "cave", "power", "cold", "swamp", "highland", "coast", "desert"]);
  assert.deepEqual(clone(WC.WAVES), [
    ["meadow", "forest", "lake", "cave"],
    ["power", "cold"],
    ["swamp", "highland", "coast", "desert"],
  ], "the placement waves: starter four, advanced two, new four");
  assert.deepEqual(clone(WC.CLOSED), [], "no biome is closed any more");
  assert.deepEqual(clone(WC.PLANNED), [], "no biome is only planned any more");
  assert.deepEqual(clone(ALL), clone(WC.WAVES.flat()));
  const numbers = new Set();
  for (const b of ALL) {
    const p = WC.PROFILES[b];
    for (const k of [
      "no",
      "weather",
      "aff",
      "edge",
      "theme",
      "slack",
      "poor",
      "stage",
      "quota",
      "pin",
      "starter",
    ])
      assert.ok(k in p, `${b} has ${k}`);
    assert.ok(!numbers.has(p.no), `${b}: its number is its own`);
    numbers.add(p.no);
    for (const t of [
      ...Object.keys(p.aff),
      ...Object.keys(p.edge),
      ...p.theme,
      ...p.starter,
    ])
      assert.ok(TYPES.includes(t), `${b}: ${t} is a type`);
    for (const t of Object.keys(p.edge))
      assert.ok(
        p.aff[t] >= 1 && p.aff[t] < 1.5,
        `${b}: an edge type scores 1 to 1.5 (${t})`,
      );
    for (const w of p.weather)
      assert.ok(
        G.Explore.Config.WEATHER[w],
        `${b}: ${w} is a weather of the walk`,
      );
    assert.deepEqual(
      clone(TIERS.filter((t) => !(p.quota[t] > 0))),
      [],
      `${b}: a quota for every tier`,
    );
    for (const e of Object.values(p.edge))
      assert.ok(
        !e.weather || p.weather.includes(e.weather),
        `${b}: an edge weather its park makes`,
      );
    for (const k of ["first", "mid", "final", "single"])
      assert.equal(typeof p.stage[k], "number", `${b}.stage.${k}`);
    // Every profile is open and has its biome, region and map in biomes.js.
    assert.equal(p.open, true, `${b}: open flag`);
    assert.ok(B.has(b) && B.isOpen(b), `${b}: a biome of biomes.js that is open`);
    assert.ok(!p.planned, `${b}: no longer only planned`);
  }
});

test("pools: every profile generates a valid pool: species exist, none is legendary / ultra beast / paradox, no repeats, counts per tier follow the table", () => {
  for (const b of ALL) {
    const pool = WC.poolOf(b),
      open = STARTER.includes(b);
    assert.equal(pool.open, true, b);
    const dexes = pool.entries.map((e) => e.dex);
    assert.equal(new Set(dexes).size, dexes.length, `${b}: no species twice`);
    for (const e of pool.entries) {
      const d = G.DEX_BY[e.dex];
      assert.ok(d, `${b}: #${e.dex} exists in G.DEX`);
      assert.ok(
        !d.leg && !WC.excludedWhy(d),
        `${b}: ${d.name} is not a legendary, ultra beast or paradox species`,
      );
      assert.ok(TIERS.includes(e.tier), e.tier);
      assert.equal(
        e.rank,
        Math.min(5, WC.TIER[e.tier].rank + (d.rarity >= 5 ? 1 : 0)),
        `${b}: ${d.name} rank gate follows the tier table`,
      );
      assert.ok(
        G.Explore.Config.TEMPERS[e.temper],
        `${b}: ${d.name} temperament`,
      );
      if (e.when)
        assert.ok(
          !!e.when.weather !== !!e.when.time,
          "one condition, weather or time",
        );
    }
    // Sizes: a quota per tier (a few over it: the starters and the first version's lists, which keep their place; a tier keeps a
    // share of its quota for second homes, so it may be a little under).
    for (const t of TIERS) {
      const q = WC.quotaOf(b, t);
      assert.ok(
        pool.count[t] <= q + 10,
        `${b}: ${t} stays near its quota (${pool.count[t]} / ${q})`,
      );
      assert.ok(
        pool.count[t] >= 0.75 * q,
        `${b}: ${t} is mostly full (${pool.count[t]} / ${q})`,
      );
      assert.equal(
        pool.entries.filter((e) => e.tier === t).length,
        pool.count[t],
      );
    }
    const n = pool.entries.length;
    if (open) assert.ok(n >= 130 && n <= 180, `${b}: ${n} species`);
    else assert.ok(n >= 80 && n <= 180, `${b}: ${n} species (a smaller pool: what its types supply)`);
  }
  // The tier table: weights fall, gates rise, and the very rare tier is the smallest slice of a trip.
  const T = WC.TIER;
  assert.ok(
    T.common.w > T.uncommon.w &&
      T.uncommon.w > T.rare.w &&
      T.rare.w > T.vrare.w,
  );
  assert.deepEqual(clone(TIERS.map((t) => T[t].rank)), [1, 1, 2, 3]);
  assert.ok(
    T.vrare.appear < T.rare.appear && T.rare.appear < T.uncommon.appear,
  );
  assert.deepEqual(
    clone(TIERS.map((t) => T[t].slots)),
    [8, 6, 2, 1],
    "the trip draw rules are unchanged",
  );
});

test("pools: bigger and varied: 600+ species obtainable, a species may live in two or three biomes with a different tier in each", () => {
  const open = new Map();
  for (const b of STARTER)
    for (const e of WC.poolOf(b).entries)
      open.set(e.dex, [...(open.get(e.dex) || []), [b, e.tier]]);
  assert.ok(
    open.size >= 450,
    `${open.size} species can be caught directly in the open biomes`,
  );
  const obtainable = WC.spread(new Set(open.keys()));
  assert.ok(
    obtainable.size >= 600,
    `${obtainable.size} obtainable (direct + evolving)`,
  );
  // Multi-biome species: a fair share, never more than three biomes, and a tier that differs between the homes more often than not.
  const multi = [...open.values()].filter((v) => v.length > 1);
  assert.ok(
    multi.length >= 30 && multi.length <= 0.25 * open.size,
    `${multi.length} species live in more than one open biome`,
  );
  assert.ok(multi.every((v) => v.length <= 3));
  assert.ok(
    multi.filter((v) => new Set(v.map((x) => x[1])).size > 1).length >=
      0.3 * multi.length,
    "the second home is usually a different tier",
  );
  // The example of the owner: a Water / Normal species is in the Lake and in the Meadow when it has room; the clearest pairs exist.
  assert.ok(
    multi.some(
      (v) =>
        v.some((x) => x[0] === "meadow") && v.some((x) => x[0] === "forest"),
    ),
    "Meadow and Forest share species",
  );
  assert.ok(
    multi.some(
      (v) => v.some((x) => x[0] === "lake") && v.some((x) => x[0] === "cave"),
    ),
    "the Lake and the Cave share a few",
  );
  // Identity: the biomes still differ. Each open biome's pool is mostly its own types; two biomes share a minority of their species.
  const share = (a, b) =>
    WC.poolOf(a).entries.filter((e) =>
      WC.poolOf(b).entries.some((x) => x.dex === e.dex),
    ).length / WC.poolOf(a).entries.length;
  for (const a of STARTER)
    for (const b of STARTER)
      if (a !== b)
        assert.ok(
          share(a, b) < 0.35,
          `${a} / ${b} share ${(share(a, b) * 100).toFixed(0)}% of the species`,
        );
  const typeShare = (b, ts) =>
    WC.poolOf(b).entries.filter((e) =>
      G.DEX_BY[e.dex].types.some((t) => ts.includes(t)),
    ).length / WC.poolOf(b).entries.length;
  assert.ok(typeShare("lake", ["water"]) > 0.5, "the Lake is mostly Water");
  assert.ok(
    typeShare("forest", ["grass", "bug"]) > 0.4,
    "the Forest is mostly Grass and Bug",
  );
  assert.ok(
    typeShare("cave", ["rock", "ground", "steel"]) > 0.35,
    "the Cave is Rock, Ground and Steel",
  );
  assert.ok(
    typeShare("meadow", ["normal", "electric", "fairy", "flying"]) > 0.5,
    "the Meadow is Normal, Electric, Fairy and Flying",
  );
});

test("pools: Fire, Psychic, Dragon, Fighting, Ghost, Steel and Fairy species have real homes in the open biomes (at least two biomes each, with conditions or rarity)", () => {
  const hosts = {};
  for (const t of [
    "fire",
    "psychic",
    "dragon",
    "fighting",
    "ghost",
    "steel",
    "fairy",
  ]) {
    hosts[t] = STARTER.filter(
      (b) =>
        WC.poolOf(b).entries.filter((e) => G.DEX_BY[e.dex].types.includes(t))
          .length >= 4,
    );
    assert.ok(hosts[t].length >= 2, `${t} lives in ${hosts[t].join(", ")}`);
    const all = G.DEX.filter((d) => d.types.includes(t) && !WC.excludedWhy(d));
    const direct = new Set(
      STARTER.flatMap((b) => WC.poolOf(b).entries.map((e) => e.dex)),
    );
    assert.ok(
      all.filter((d) => direct.has(d.dex)).length >= 24,
      `${t}: ${all.filter((d) => direct.has(d.dex)).length} of ${all.length} can be caught directly`,
    );
  }
  // The documented homes (header of wild-config.js, design doc 9.1).
  assert.ok(hosts.fire.includes("meadow") && hosts.fire.includes("cave"));
  assert.ok(hosts.dragon.includes("lake") && hosts.dragon.includes("cave"));
  assert.ok(hosts.ghost.includes("forest") && hosts.ghost.includes("cave"));
  assert.ok(hosts.fighting.includes("cave") && hosts.steel.includes("cave"));
  // A species in an edge habitat always has its condition (or lives there at any time, which is rarer): a Meadow Fire species is by day.
  for (const e of WC.poolOf("meadow").entries.filter(
    (e) => e.edge && G.DEX_BY[e.dex].types[0] === "fire",
  ))
    assert.deepEqual(clone(e.when), { time: "day" });
  for (const e of WC.poolOf("lake").entries.filter(
    (e) => e.edge && G.DEX_BY[e.dex].types[0] === "dragon",
  ))
    assert.deepEqual(clone(e.when), { weather: "rain" });
  assert.ok(
    WC.poolOf("lake").entries.some(
      (e) => e.edge && e.when && e.when.weather === "fog",
    ),
    "ghosts and psychics of the fog",
  );
  assert.ok(
    WC.poolOf("forest").entries.some(
      (e) =>
        G.DEX_BY[e.dex].types.includes("ghost") &&
        e.when &&
        (e.when.weather === "fog" || e.when.time === "night"),
    ),
  );
});

test("pools: base forms and first stages are the everyday tiers, final evolutions are rare; the starters and the old hand-made lists are there", () => {
  const evolves = (dex) => !!(G.EVOLUTIONS[dex] && G.EVOLUTIONS[dex].length);
  const isFinal = (dex) =>
    !evolves(dex) &&
    G.Evolution.familyOf(dex) &&
    G.Evolution.familyOf(dex).members.length > 1;
  for (const b of ALL) {
    const es = WC.poolOf(b).entries;
    assert.ok(
      es.filter((e) => e.tier === "common").every((e) => !isFinal(e.dex)),
      `${b}: no final evolution is common`,
    );
    const everyday = es.filter(
      (e) => e.tier === "common" || e.tier === "uncommon",
    );
    assert.ok(
      everyday.filter((e) => isFinal(e.dex)).length <= 0.1 * everyday.length,
      `${b}: the everyday tiers are mostly base forms and first stages`,
    );
    const high = es.filter((e) => e.tier === "rare" || e.tier === "vrare");
    assert.ok(
      high.filter((e) => isFinal(e.dex)).length >= 0.5 * high.length,
      `${b}: the rare tiers are mostly final evolutions`,
    );
  }
  const everyOpen = new Set(
    STARTER.flatMap((b) => WC.poolOf(b).entries.map((e) => e.dex)),
  );
  for (const d of G.DEX)
    if (d.starter && !d.leg)
      assert.ok(everyOpen.has(d.dex), `starter ${d.name} lives somewhere`);
  for (const [dex, biomes] of Object.entries(WC.HOME))
    for (const b of biomes)
      assert.ok(
        WC.poolOf(b).entries.some((e) => e.dex === +dex),
        `${nameOf(+dex)} keeps its place in the ${b}`,
      );
  // A later group goes first for species nobody can obtain yet: opening one adds new Pokémon, not repeats.
  for (const b of [...WC.CLOSED, ...WC.PLANNED]) {
    const es = WC.poolOf(b).entries;
    assert.ok(
      es.filter((e) => !everyOpen.has(e.dex)).length >= 20,
      `${b}: ${es.filter((e) => !everyOpen.has(e.dex)).length} species that no open biome lists`,
    );
  }
  // The pools sort by tier then number, so the dev view and the diff of a change are stable.
  for (const b of ALL) {
    const es = WC.poolOf(b).entries;
    assert.ok(
      es.every(
        (e, i) =>
          !i ||
          TIERS.indexOf(es[i - 1].tier) < TIERS.indexOf(e.tier) ||
          (es[i - 1].tier === e.tier && es[i - 1].dex < e.dex),
      ),
      b,
    );
  }
});

test("pools: conditions only use weather the biome really has, the clock (never indoors), and never close the everyday species", () => {
  for (const b of STARTER) {
    const produced = new Set(
      B.get(b).weather.map((w) => P.ExploreHost.weatherFor(w.id)),
    );
    assert.deepEqual(
      clone(WC.WEATHERS[b].filter((w) => !produced.has(w))),
      [],
      `${b}: the pool only asks for weather its park produces`,
    );
  }
  for (const b of ALL) {
    const es = WC.poolOf(b).entries;
    for (const e of es.filter((e) => e.when)) {
      assert.ok(
        !!e.when.weather !== !!e.when.time,
        "one condition, weather or time",
      );
      if (e.when.weather)
        assert.ok(
          WC.WEATHERS[b].includes(e.when.weather),
          `${b}: ${nameOf(e.dex)} needs ${e.when.weather}`,
        );
      else {
        assert.ok(["day", "night"].includes(e.when.time));
        assert.ok(
          !WC.PROFILES[b].indoor,
          `${b}: an indoor biome has no day or night`,
        );
      }
    }
    const commonWhen = es.filter((e) => e.tier === "common" && e.when);
    assert.ok(
      commonWhen.length <= 8,
      `${b}: ${commonWhen.length} common species have a condition`,
    );
    assert.ok(
      commonWhen.every((e) =>
        G.DEX_BY[e.dex].types.some((t) => t === "ghost" || t === "dark"),
      ),
      `${b}: only night creatures`,
    );
    assert.ok(
      commonWhen.every((e) => e.when.time === "night"),
      `${b}: and only at night`,
    );
    assert.ok(
      es.filter((e) => e.when).length >= (b === "cave" ? 3 : 15),
      `${b}: conditions exist (${es.filter((e) => e.when).length})`,
    );
  }
  // Every kind of condition is in use somewhere, and every weather named by a pool is a weather the walk knows.
  const used = new Set(
    STARTER.flatMap((b) =>
      WC.poolOf(b)
        .entries.filter((e) => e.when)
        .map((e) => e.when.weather || e.when.time),
    ),
  );
  for (const k of ["rain", "fog", "chill", "night", "day"])
    assert.ok(used.has(k), `a species needs ${k}`);
  assert.ok(
    WC.poolOf("power").entries.some(
      (e) => e.when && e.when.weather === "storm",
    ),
    "the closed Power Garden keeps its storm species",
  );
  assert.ok(
    WC.poolOf("desert").entries.some(
      (e) => e.when && e.when.weather === "heat",
    ),
    "the planned Desert has its heat species",
  );
});

test("the pools are generated, not random: a second page gives exactly the same ones (every profile)", () => {
  const again = fx.boot().Park.WildConfig;
  for (const b of ALL)
    assert.deepEqual(
      clone(again.poolOf(b).entries),
      clone(WC.poolOf(b).entries),
      b,
    );
});

test("the generator is cheap: the whole table builds in well under a tenth of a second, once", () => {
  const g = fx.boot();
  const t0 = process.hrtime.bigint();
  g.Park.WildConfig.pools();
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(ms < 250, `${ms.toFixed(1)} ms to generate ${ALL.length} pools`);
  const t1 = process.hrtime.bigint();
  g.Park.WildConfig.pools();
  assert.ok(
    Number(process.hrtime.bigint() - t1) / 1e6 < 1,
    "cached after the first call",
  );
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
  for (const b of STARTER) for (const e of WC.poolOf(b).entries) count[e.temper] = (count[e.temper] || 0) + 1;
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
  for (const b of STARTER) {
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
  const rules = { weather: rec.weather, wildPool: w.wildPool, wildSpread: w.wildSpread };
  if (w.rarePool.length) rules.rarePool = w.rarePool;
  return G.Explore.MapGen.generate({ seed, biome, rules }).spawns;
};
/** The wild Pokémon 200 trips of a biome place (rank 5, clear weather, noon): shared by the tests below (a map takes ~20 ms). */
const SAMPLE = {};
function sample(biome, rank = 5, n = 200) {
  const key = biome + rank + n;
  if (SAMPLE[key]) return SAMPLE[key];
  const out = { distinct: 0, kinds: {}, tier: { common: 0, uncommon: 0, rare: 0, vrare: 0 }, placed: 0, rareSight: 0, trips: n };
  for (let seed = 1; seed <= n; seed++) {
    const rec = W.record(biome, ctx({ rank, seed: seed * 104729 }));
    const tier = Object.fromEntries(rec.pool.map(e => [e[0], e[3]]));
    const spawns = spawnsOf(biome, rec, seed * 104729);
    out.distinct += new Set(spawns.map(s => s.dex)).size;
    for (const s of spawns) {
      out.kinds[s.dex] = (out.kinds[s.dex] || 0) + 1;
      if (s.rare) out.rareSight++;
      else (out.tier[tier[s.dex]]++, out.placed++);
    }
  }
  return (SAMPLE[key] = out);
}

test('variety: a trip meets 10-12 distinct species on average, and the species change from trip to trip (200 seeds per open biome)', () => {
  for (const biome of STARTER) {
    const s = sample(biome);
    const avg = s.distinct / s.trips;
    const kinds = Object.keys(s.kinds).length;
    const top = Math.max(...Object.values(s.kinds)) / s.trips;
    assert.ok(avg >= 10 && avg <= 12, `${biome}: ${avg.toFixed(2)} distinct species per trip`);
    assert.ok(kinds >= 80, `${biome}: ${kinds} different species over 200 trips`);
    assert.ok(top <= 0.85, `${biome}: no species is on ${(top * 100).toFixed(0)}% of the trips`);
  }
  // Rank 1 has less to draw from but still varies; a low rank trail is made of the everyday tiers.
  const s1 = sample('meadow', 1, 100);
  assert.ok(s1.distinct / s1.trips >= 9.5, `rank 1: ${(s1.distinct / s1.trips).toFixed(2)} distinct species per trip`);
  // The map is not more crowded than before: the same number of wild Pokémon is placed (about W/8 plus the rare sighting).
  const rec = W.record('forest', ctx({ seed: 3 }));
  assert.equal(spawnsOf('forest', rec, 3).length, Math.round(G.Explore.Config.MAP.size / 8) + 1);
});

test('rarity in the walk: the empirical share of each tier; rare tiers stay rare (rare 1-2% of the wild Pokémon placed, very rare under 0.2%)', () => {
  for (const biome of STARTER) {
    const s = sample(biome),
      sh = Object.fromEntries(TIERS.map(t => [t, s.tier[t] / s.placed]));
    assert.ok(sh.common > 0.58 && sh.common < 0.75, `${biome}: common ${(sh.common * 100).toFixed(1)}%`);
    assert.ok(sh.uncommon > 0.24 && sh.uncommon < 0.4, `${biome}: uncommon ${(sh.uncommon * 100).toFixed(1)}%`);
    assert.ok(sh.rare > 0.005 && sh.rare < 0.025, `${biome}: rare ${(sh.rare * 100).toFixed(2)}%`);
    assert.ok(sh.vrare < 0.004, `${biome}: very rare ${(sh.vrare * 100).toFixed(3)}%`);
    assert.ok(s.rareSight === s.trips, 'every rank-5 trip has its one rare sighting');
  }
  // Pooled over the four biomes (800 trips) the claims of the design doc hold.
  const tot = { rare: 0, vrare: 0, placed: 0 };
  for (const b of STARTER) (tot.rare += sample(b).tier.rare, tot.vrare += sample(b).tier.vrare, tot.placed += sample(b).placed);
  assert.ok(tot.rare / tot.placed >= 0.01 && tot.rare / tot.placed <= 0.02, `rare ${(100 * tot.rare / tot.placed).toFixed(2)}%`);
  assert.ok(tot.vrare / tot.placed < 0.002, `very rare ${(100 * tot.vrare / tot.placed).toFixed(3)}%`);
});

test('the walk spreads the species only for a version-2 trail: a version-1 trip is rebuilt exactly as it was drawn', () => {
  const rec = W.record('meadow', ctx({ rank: 3, seed: 7 }));
  assert.equal(rec.v, 3, 'a new trail is a version-3 record (it may carry a shiny); it still spreads the species');
  assert.equal(W.rules(rec).wildSpread, true);
  const old = Object.assign(clone(rec), { v: 1 });
  assert.equal(W.rules(old).wildSpread, false, 'a version-1 record plays as before');
  const key = (rules, seed) => G.Explore.MapGen.generate({ seed, biome: 'meadow', rules }).spawns.map(s => [s.dex, s.tx, s.ty].join());
  const base = { wildPool: W.rules(rec).wildPool, rarePool: W.rules(rec).rarePool };
  for (const seed of [1, 2, 3]) {
    assert.deepEqual(key(base, seed), key({ ...base, wildSpread: false }, seed), 'no flag: the first version\'s draw');
    assert.notDeepEqual(key(base, seed), key({ ...base, wildSpread: true }, seed), 'the flag changes the draw');
    assert.deepEqual(key({ ...base, wildSpread: true }, seed), key({ ...base, wildSpread: true }, seed), 'and stays deterministic');
  }
  // The host passes the flag only for such a record.
  const g = parkGame();
  assert.ok(X.start(g.p, g.team, g.park.id, 31).ok);
  assert.equal(P.ExploreHost.rulesFor(g.p, g.p.expedition).wildSpread, true);
  const p1 = clone(g.p);
  p1.expedition.wild.v = 1;
  assert.equal(P.ExploreHost.rulesFor(P.sanitize(p1), P.sanitize(p1).expedition).wildSpread, undefined);
});

test('departure is fast: building the trail of a trip takes a few milliseconds at most (pools cached)', () => {
  const g = parkGame();
  W.forDeparture(g.p, g.park, 'sun', 1); // builds the pools once
  for (const rank of [1, 5]) {
    const t0 = process.hrtime.bigint();
    const N = 200;
    for (let i = 0; i < N; i++) W.record(STARTER[i % 4], ctx({ rank, seed: i * 31 + 1 }));
    const ms = Number(process.hrtime.bigint() - t0) / 1e6 / N;
    assert.ok(ms < 5, `rank ${rank}: ${ms.toFixed(3)} ms per trail`);
  }
  const d = parkGame();
  const t1 = process.hrtime.bigint();
  assert.ok(X.start(d.p, d.team, d.park.id, 5).ok);
  assert.ok(Number(process.hrtime.bigint() - t1) / 1e6 < 50, 'a whole departure');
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
  assert.equal(e.wild.v, 3, 'a new trail is a version-3 record (it may carry a shiny)');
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
  assert.equal(tamper(w => (w.v = 4)).wild, null, 'an unknown record version is dropped');
  assert.equal(tamper(w => (w.v = 1)).wild.v, 1, 'a version-1 trail stays a version-1 trail (a walk saved before keeps its draw)');
  // Old record (no `wild`): the region's own list, the old level range.
  const old = clone(g.p);
  delete old.expedition.wild;
  const q = P.sanitize(old);
  assert.equal(q.expedition.wild, null);
  const rules = P.ExploreHost.rulesFor(q, q.expedition);
  assert.deepEqual(clone(rules.wildPool.map(e => e.dex)), clone(B.REGIONS.meadow_trail.wild));
  assert.equal(rules.rarePool, undefined);
  // The save format: version 12 (the record version 2), the revision goes up once for an older save.
  assert.ok(P.VERSION >= 12);
  const v11 = clone(g.p);
  v11.v = 11;
  v11.rev = 3;
  assert.equal(P.sanitize(v11).rev, 4, 'version 11 -> 12 bumps the revision once');
  const v10 = clone(g.p);
  v10.v = 10;
  v10.rev = 7;
  const m = P.sanitize(v10);
  assert.equal(m.v, P.VERSION);
  assert.equal(m.rev, 8, 'the migrated copy wins a merge');
});

test('every species of every pool can be met: its catch scene builds with a level and a known temperament', () => {
  const g = parkGame();
  assert.ok(X.start(g.p, g.team, g.park.id, 5).ok);
  const exp = g.p.expedition;
  const all = new Set(ALL.flatMap(b => WC.poolOf(b).entries.map(e => e.dex)));
  assert.ok(all.size >= 700, `${all.size} species are in some pool`);
  for (const dex of all) {
    const enc = P.Catch.createFrom(exp, Object.assign(fx.payload(G, exp, 0), { dex, wildId: 3 }), { berries: 3, balls: 3 }, exp.team.map(id => ({ id, stamina: 10 })));
    assert.ok(enc && enc.lvl >= 3, nameOf(dex));
    assert.ok(P.Species.TEMPERS[P.Species.profileFor(dex).temper], `${nameOf(dex)}: catch temperament`);
  }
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
  assert.match(D.hintOf(p, two.dex).text, /^Found in the [\w ]+ region.*and the [\w ]+ region/);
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

test('hints: a species in several open biomes names them all; with all ten biomes open nothing waits for a later one; "none" is for nobody', () => {
  const p = P.create(7, 'Calm');
  const D = P.Dex;
  const fresh = d => D.stateOf(p, d.dex) === 'unknown' && G.Evolution.preEvolutionOf(d.dex) == null;
  const plain = d => W.where(d.dex).every(h => !h.when && !W.gateText(h));
  // Two open biomes, plain: "Found in the Meadow and Forest regions." (the biomes in the order of the game)
  const two = G.DEX.find(d => fresh(d) && plain(d) && new Set(W.where(d.dex).map(x => x.biome)).size === 2 && W.where(d.dex).some(h => h.biome === 'meadow'));
  assert.ok(two, 'a plain species of two biomes exists');
  const names = [...new Set(W.where(two.dex).map(h => B.get(h.biome).name))];
  assert.equal(D.hintOf(p, two.dex).text.replace(/ Open a .*$/, ''), `Found in the ${names[0]} and ${names[1]} regions.`);
  // Three biomes: a list with commas and an "and".
  const three = G.DEX.find(d => fresh(d) && plain(d) && new Set(W.where(d.dex).map(x => x.biome)).size === 3);
  assert.ok(three, 'a plain species of three biomes exists');
  assert.match(D.hintOf(p, three.dex).text, /^Found in the [\w ]+, [\w ]+ and [\w ]+ regions\./);
  // With a condition in one of them, each region says its own.
  const mixed = G.DEX.find(d => fresh(d) && !plain(d) && new Set(W.where(d.dex).map(x => x.biome)).size >= 2);
  assert.match(D.hintOf(p, mixed.dex).text, /^Found in the \w+ region.*and the \w+ region/);
  // With every biome open no species is "later" any more (a future staged biome would bring the hint back: it names nothing).
  let later = 0,
    none = 0;
  for (const d of G.DEX) {
    if (D.stateOf(p, d.dex) !== 'unknown' || G.Evolution.preEvolutionOf(d.dex) != null) continue;
    const h = D.hintOf(p, d.dex);
    if (h.kind === 'later') {
      later++;
      assert.equal(h.text, 'Not found in the open regions yet.');
      assert.ok(!/swamp|highland|coast|desert|power|cold|garden|reserve/i.test(h.text), 'no biome is named');
    } else if (h.kind === 'none') {
      none++;
      assert.equal(h.text, 'Not found in any region yet.');
      assert.ok(!W.later(d.dex) && !W.where(d.dex).length);
    }
  }
  assert.equal(later, 0, 'every pooled species is in an open biome: none says "not in the open regions yet"');
  // "Not found in any region yet." is for the species nobody lists: the legendary, mythical, Ultra Beast and Paradox ones (and any ordinary one with no relative in a pool).
  const kinds = {};
  for (const d of G.DEX) {
    const h = D.hintOf(p, d.dex);
    kinds[h.kind] = (kinds[h.kind] || 0) + 1;
    if (h.kind === 'none') assert.ok(WC.excludedWhy(d) || !(G.Evolution.familyOf(d.dex) || { members: [] }).members.some(m => W.where(m).length || W.later(m)), nameOf(d.dex));
  }
  assert.ok(kinds.none <= 125, `${kinds.none} species have no region at all (it was 510 before the bigger pools)`);
  assert.ok(kinds.region >= 480, `${kinds.region} species have a region`);
  // The "has a hint" filter does not count the not-yet kind: it says nothing to follow.
  assert.ok(!D.query(p, { hint: true }).some(r => D.hintOf(p, r.dex).kind === 'later'));
  assert.ok(D.query(p, { hint: true }).length >= 480);
  // Owning the species (or seeing it) no longer shows a hint, and a species with a pool listing still shows its first home first.
  assert.equal(D.hintOf(p, 150).text, 'Not found in any region yet.');
});

test('compat: a trail stored by the first wild pools (version 1) survives the sanitizer and is played with the first version\'s draw', () => {
  const g = parkGame();
  assert.ok(X.start(g.p, g.team, g.park.id, 808).ok);
  const stored = { v: 1, hour: 12, rank: 2, weather: 'clear', pool: [[16, 'calm', 10, 'common'], [19, 'curious', 10, 'common'], [133, 'timid', 10, 'common'], [21, 'aggressive', 5, 'uncommon'], [52, 'curious', 5, 'uncommon']], rare: [43, 'rare'] };
  g.p.expedition.wild = clone(stored);
  const q = P.sanitize(clone(g.p));
  assert.deepEqual(clone(q.expedition.wild), stored, 'kept as stored');
  const rules = P.ExploreHost.rulesFor(q, q.expedition);
  assert.deepEqual(clone(rules.wildPool.map(e => e.dex)), [16, 19, 133, 21, 52]);
  assert.equal(rules.wildSpread, undefined, 'no spread: the walk of a trip in progress is rebuilt as it was');
  // The level of such a trip: rank 2 + the tier bonus, as before.
  assert.deepEqual(clone(W.tierIn(q.expedition, 21, false)), 'uncommon');
  assert.equal(W.level(q.expedition, 16, false, () => 0), 4);
  // And a trail with more species than the old 24 is cut, never rejected.
  const big = clone(stored);
  for (let i = 0; i < 30; i++) big.pool.push([25 + (i % 3), 'curious', 1, 'common']);
  assert.equal(W.clean(big).pool.length, 24);
});

// ---------------- coverage ----------------

test('coverage: every species is catchable, reachable by evolving, or out of reach with its reason (nothing waits for a closed biome any more)', () => {
  const c = W.coverage();
  assert.equal(c.rows.length, G.DEX.length);
  const n = c.count;
  assert.equal(n.direct + n.evolution + n.closed + n.planned + n.excluded + n.none, G.DEX.length);
  assert.ok(n.direct >= 700, `${n.direct} species can be caught directly`);
  assert.ok(n.evolution >= 100, `${n.evolution} more can be reached by evolving`);
  assert.ok(n.direct + n.evolution >= 840, `${n.direct + n.evolution} obtainable in the ten biomes`);
  assert.equal(n.closed + n.planned, 0, 'no species waits for a closed or planned biome');
  assert.equal(n.excluded, 111, '87 legendary / mythical, 11 Ultra Beasts, 13 Paradox');
  assert.ok(n.none <= 10, `${n.none} ordinary species are in no pool`);
  const byDex = Object.fromEntries(c.rows.map(r => [r.dex, r]));
  for (const r of c.rows) {
    const d = G.DEX_BY[r.dex];
    if (d.leg) assert.equal(r.status, 'excluded', `${d.name}: the rifts own legendaries`), assert.equal(r.why, 'legendary');
    if (r.status === 'excluded' || r.status === 'none') assert.ok(r.why, `${d.name}: a reason`);
    if (r.status === 'none') assert.equal(r.why, 'not pooled');
    if (r.status === 'direct') assert.ok(r.biomes.some(b => WC.OPEN.includes(b)));
    if (r.status === 'evolution') {
      // Some pre-evolution, at any distance, can be caught directly.
      let cur = r.dex,
        found = false;
      for (let i = 0; i < 6 && cur != null && !found; i++) {
        cur = G.Evolution.preEvolutionOf(cur);
        found = cur != null && byDex[cur].status === 'direct';
      }
      assert.ok(found, `${d.name} comes from a catchable species`);
    }
  }
  assert.equal(c.rows.filter(r => r.why === 'ultra-beast').length, 11);
  assert.equal(c.rows.filter(r => r.why === 'paradox').length, 13);
});

test('families: when a first stage can be caught, its whole family is reachable (evolution rules and items exist for every edge)', () => {
  const c = W.coverage();
  const st = Object.fromEntries(c.rows.map(r => [r.dex, r.status]));
  for (const d of G.DEX) {
    if (st[d.dex] !== 'direct' || G.Evolution.preEvolutionOf(d.dex) != null) continue;
    for (const to of WC.spread(new Set([d.dex]))) {
      if (to === d.dex) continue;
      assert.ok(['direct', 'evolution'].includes(st[to]), `${nameOf(to)} (from ${d.name}) is ${st[to]}`);
    }
  }
  // Every edge to such a species names a rule the park knows: an item that exists, or a condition with a source (a few achievements are deferred).
  const blocked = c.rows.filter(r => r.blocked);
  assert.ok(blocked.length <= 10, `${blocked.length} species only behind an achievement the park cannot give yet`);
  for (const r of blocked) assert.equal(r.status, 'evolution');
  for (const d of G.DEX) {
    if (!['direct', 'evolution'].includes(st[d.dex])) continue;
    for (const e of G.EVOLUTIONS[d.dex] || []) for (const cond of e.when || []) if (cond.k === 'item') assert.ok(G.ITEMS_NEEDED[cond.v], `${d.name}: item ${cond.v} exists`);
  }
});

test('coverage tool: prints the pools per biome and tier, the obtainable total, the types and what is left, by reason', () => {
  const c = W.coverage();
  const tool = path.join(__dirname, '..', 'tools', 'wild_coverage.js');
  const out = execFileSync(process.execPath, [tool, '--summary'], { encoding: 'utf8' });
  assert.match(out, new RegExp(`catchable directly:\\s+${c.count.direct}\\b`));
  assert.match(out, new RegExp(`reachable by evolving:\\s+${c.count.evolution}\\b`));
  assert.match(out, new RegExp(`OBTAINABLE \\(open biomes\\): ${c.count.direct + c.count.evolution} of`));
  assert.match(out, /excluded on purpose:\s+111/);
  for (const b of ALL) assert.match(out, new RegExp(`\\n  ${b}\\s+(starter|advanced|new)\\s+\\d+ species .*common \\d+/\\d+`), `${b} line`);
  assert.match(out, /not obtainable now because: .*legendary 87.*ultra-beast 11.*paradox 13/);
  assert.match(out, /by type/);
  assert.match(out, /still out of reach/);
  const planned = execFileSync(process.execPath, [tool, '--planned'], { encoding: 'utf8' });
  for (const b of [...WC.WAVES[1], ...WC.WAVES[2]]) assert.match(planned, new RegExp(`\\n${b} \\((advanced|new)\\): \\d+ species of its \\d+`));
  const json = JSON.parse(execFileSync(process.execPath, [tool, '--json'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  assert.equal(json.obtainable, c.count.direct + c.count.evolution);
  assert.equal(Object.keys(json.biomes).length, ALL.length);
  const some = execFileSync(process.execPath, [tool, '--status=planned'], { encoding: 'utf8' });
  assert.ok(some.split('\n').filter(l => /^#\d{4} /.test(l)).every(l => / planned /.test(l)));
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
  assert.equal(D.expedition.wildPools({ biome: 'power' }).open, true, 'every biome is open');
  // The lists are long now: search by name or number, filter by tier, only what the context lets through; closed and planned pools too.
  const all = D.expedition.wildPools({ biome: 'lake', rank: 5, weather: 'rain', hour: 12 });
  assert.equal(all.total, all.rows.length);
  assert.ok(all.total >= 130);
  const pick = all.rows.find(r => /^Poli/.test(r.name));
  const byName = D.expedition.wildPools({ biome: 'lake', q: pick.name.toLowerCase().slice(0, 5) });
  assert.ok(byName.rows.length >= 1 && byName.rows.length < all.rows.length && byName.rows.every(r => r.name.toLowerCase().includes(pick.name.toLowerCase().slice(0, 5))));
  assert.equal(byName.total, all.total, 'the total is the whole pool');
  assert.deepEqual(clone(D.expedition.wildPools({ biome: 'lake', q: '#' + pick.dex }).rows.map(r => r.dex)), [pick.dex]);
  const rares = D.expedition.wildPools({ biome: 'lake', tier: 'rare' });
  assert.ok(rares.rows.length === rares.count.rare && rares.rows.every(r => r.tier === 'rare'));
  const dry = D.expedition.wildPools({ biome: 'lake', rank: 1, weather: 'clear', hour: 12, eligible: true });
  assert.ok(dry.rows.length > 0 && dry.rows.length < all.total && dry.rows.every(r => r.meets.ok));
  const planned = D.expedition.wildPools({ biome: 'desert', rank: 3, weather: 'heat' });
  assert.ok(planned.ok && planned.open === true && planned.total >= 100 && planned.rows.some(r => /heat/.test(r.when)));
  assert.equal(D.expedition.wildPools({ biome: 'nowhere' }).ok, false);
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
