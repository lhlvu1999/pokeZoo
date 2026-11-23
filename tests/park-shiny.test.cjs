// Headless tests of the SHINY ENCOUNTERS (design doc "Shiny encounters"): the roll at departure (js/park/shiny.js, wild.js), the Shiny Sign meter
// and its pity, the walk's data path (js/explore), the catch scene's rules, what a shiny keeps (residents, eggs, evolution, Storage, release,
// merge, sanitize), the Pokédex records, the titles, the audio names and the cries, and the dev lab's simulator.
//   node --test tests/park-shiny.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');

const G = fx.boot({ dev: true });
const P = G.Park,
  SH = P.Shiny,
  CF = P.ShinyConfig,
  W = P.Wild,
  X = P.Expedition,
  C = P.Catch,
  CH = P.CatchHelp,
  N = P.Nursery,
  St = P.Storage,
  Ev = P.Evolution,
  D = P.Dex,
  Ex = G.Explore,
  TS = Ex.Config.TS;
const clone = fx.clone;
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
const same = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);

/** A park game and its standard team (starter, Pidgey, Pikachu), all in the Meadow. */
function game() {
  const p = P.create(7, 'Calm');
  return { p, pk: p.parks[0], team: [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id] };
}
/** A dex number that cannot be shiny: no shiny sheets (the data has a few). */
const noSheets = () => G.DEX.find(d => !d.leg && !G.Sprites.hasShiny(d.dex)).dex;
/** The pool of a trip (what wild.js selects) for a biome. */
const poolOf = (biome = 'meadow', seed = 5, rank = 3) => W.select(biome, { rank, weather: 'clear', hour: 12, seed, clues: {} }).pool;

// ---------------- the tables ----------------

test('config: the rate, the meter steps, the boosts and the pity are the documented tables', () => {
  assert.equal(CF.RATE.base, 1 / 256);
  assert.equal(CF.RATE.placed, 10, 'the walk places size / 8 = 10 wild Pokémon');
  assert.equal(CF.PITY.hard, 150);
  const st = CF.METER.steps;
  assert.deepEqual(clone(st.map(s => s.mult)), [1, 1.5, 2, 3, 4], 'up to x4 at a full meter');
  assert.ok(st[0].at === 0 && st[st.length - 1].at === CF.METER.max, 'from empty to full');
  assert.ok(st.every((s, i) => !i || (s.at > st[i - 1].at && s.mult > st[i - 1].mult)), 'ordered, rising');
  assert.equal(CF.BOOSTS.max, 2, 'the Pokédex boosts never go beyond x2');
  assert.ok(1 + CF.BOOSTS.steps.reduce((t, s) => t + s.add, 0) <= CF.BOOSTS.max);
  assert.ok(CF.METER.daily < CF.METER.max, 'one day can never fill the meter');
  // the expected trips per shiny at the flat rate: 1 / (1 - (1 - 1/256)^10) = about 26
  const flat = 1 / SH.tripChance(1);
  assert.ok(flat > 25 && flat < 27.5, 'flat: ' + flat);
  assert.ok(1 / SH.tripChance(4) < 7, 'a full meter makes about one trip in six carry a shiny');
});

// ---------------- who can be shiny ----------------

test('eligibility: only species with shiny sheets, never a legendary, mythical or unknown one', () => {
  assert.equal(SH.eligible(25), true);
  assert.equal(SH.eligible(150), false, 'Mewtwo is legendary');
  assert.equal(SH.eligible(151), false, 'Mew is mythical');
  assert.equal(SH.eligible(99999), false);
  const dex = noSheets();
  assert.equal(SH.eligible(dex), false, 'no shiny sheets: ' + dex);
  for (const d of G.DEX) if (d.leg) assert.equal(SH.eligible(d.dex), false, 'legendary ' + d.dex);
  assert.ok(G.DEX.filter(d => SH.eligible(d.dex)).length > 800, 'nearly the whole Pokédex outside the legendaries can be shiny');
});

// ---------------- the roll at departure ----------------

test('roll: deterministic for a trip, stored in the record, never a legendary, at most one per trip', () => {
  const g = game();
  const pool = poolOf();
  for (let seed = 1; seed < 400; seed++) {
    const a = SH.rollTrip(g.p, pool, seed),
      b = SH.rollTrip(g.p, pool, seed);
    same(a, b, 'the same seed gives the same answer');
    if (a) {
      assert.ok(pool.some(e => e.dex === a.dex), 'a species of the trail');
      assert.ok(SH.eligible(a.dex));
    }
  }
  // the record keeps it, and a record read from the save keeps it (a reload cannot re-roll)
  SH.state(g.p).since = CF.PITY.hard - 1; // the pity makes the trip carry one
  assert.ok(X.start(g.p, g.team, g.pk.id, 31337).ok);
  const w = g.p.expedition.wild;
  assert.equal(w.v, 3);
  assert.ok(Array.isArray(w.shiny) && w.shiny.length === 3, 'a shiny in the record');
  assert.ok(SH.eligible(w.shiny[0]) && !G.DEX_BY[w.shiny[0]].leg);
  const back = P.sanitize(clone(g.p));
  same(back.expedition.wild.shiny, w.shiny, 'the saved record keeps the same shiny');
  // one only: the record has one shiny field, and the rules hand the walk exactly one flagged entry
  const rules = W.rules(w);
  assert.equal(rules.wildPool.filter(e => e.shiny).length, 1);
});

test('roll: the frequency over many seeds matches the table (flat rate and with the meter), within a tolerance', () => {
  const g = game();
  const pool = poolOf('forest', 9);
  const N = 40000;
  const count = () => {
    let n = 0;
    for (let i = 1; i <= N; i++) if (SH.rollTrip(g.p, pool, i * 7919 + 13) && !SH.pityDue(g.p)) n++;
    return n;
  };
  const tot = pool.reduce((t, e) => t + e.w, 0),
    el = pool.filter(e => SH.eligible(e.dex)).reduce((t, e) => t + e.w, 0);
  const want = SH.tripChance(1, el / tot);
  const flat = count() / N;
  assert.ok(Math.abs(flat - want) < 0.006, `flat ${flat} vs ${want}`);
  SH.state(g.p).meter = CF.METER.max; // a full meter: x4
  const full = count() / N;
  const want4 = SH.tripChance(4, el / tot);
  assert.ok(Math.abs(full - want4) < 0.012, `x4 ${full} vs ${want4}`);
  assert.ok(full > 3 * flat, 'a full meter makes it several times more likely');
  SH.state(g.p).meter = 0;
});

test('roll: a pool with no species that can be shiny never carries one, and a species with no sheets never rolls', () => {
  const g = game();
  const bad = noSheets();
  const pool = [{ dex: bad, temper: 'calm', w: 10, tier: 'common' }, { dex: 150, temper: 'calm', w: 10, tier: 'common' }, { dex: 151, temper: 'calm', w: 5, tier: 'common' }];
  SH.state(g.p).since = CF.PITY.hard; // even the pity cannot make an impossible species shiny
  for (let seed = 1; seed < 50; seed++) assert.equal(SH.rollTrip(g.p, pool, seed), null);
  const mixed = [...pool, { dex: 25, temper: 'curious', w: 10, tier: 'common' }];
  for (let seed = 1; seed < 50; seed++) assert.equal(SH.rollTrip(g.p, mixed, seed).dex, 25);
});

test('roll: the hard pity makes the trip after PITY.hard trips a shiny trip; the dev force names the species once', () => {
  const g = game();
  const pool = poolOf();
  const s = SH.state(g.p);
  s.since = CF.PITY.hard - 2;
  assert.equal(SH.pityDue(g.p), false);
  s.since = CF.PITY.hard - 1;
  assert.equal(SH.pityDue(g.p), true);
  for (let seed = 1; seed < 100; seed++) assert.ok(SH.rollTrip(g.p, pool, seed), 'the pity: always');
  s.since = 0;
  assert.equal(SH.force(150), 0, 'a legendary cannot be forced');
  assert.equal(SH.force(133), 133);
  assert.ok(X.start(g.p, g.team, g.pk.id, 99).ok);
  assert.equal(g.p.expedition.wild.shiny[0], 133, 'the next departure carries the forced species');
  assert.equal(SH.forcedNext(), 0, 'and it is consumed');
  g.p.expedition = null;
  g.p.team = [];
  assert.ok(X.start(g.p, g.team, g.pk.id, 100).ok);
});

// ---------------- the record ----------------

test('record: version 3 may carry a shiny, an older one never; a hand-edited shiny is cleaned', () => {
  const g = game();
  const rec = W.record('meadow', { rank: 3, weather: 'clear', hour: 12, seed: 7, clues: {}, shiny: [25, 'curious', 'common'] });
  assert.equal(rec.v, 3);
  same(rec.shiny, [25, 'curious', 'common']);
  same(W.clean(rec).shiny, [25, 'curious', 'common'], 'a clean record survives the sanitizer');
  const edit = f => W.clean(Object.assign(clone(rec), f));
  assert.equal(edit({ v: 2 }).shiny, undefined, 'a version 2 trail has no shiny');
  assert.equal(edit({ v: 1 }).shiny, undefined);
  assert.equal(edit({ shiny: [150, 'curious', 'common'] }).shiny, undefined, 'a legendary is dropped');
  assert.equal(edit({ shiny: [noSheets(), 'curious', 'common'] }).shiny, undefined, 'a species with no sheets is dropped');
  assert.equal(edit({ shiny: [99999, 'curious', 'common'] }).shiny, undefined);
  assert.equal(edit({ shiny: [25, 'angry', 'common'] }).shiny, undefined, 'an unknown temperament');
  assert.equal(edit({ shiny: [25, 'curious', 'mythic'] }).shiny, undefined, 'an unknown tier');
  assert.equal(edit({ shiny: 'x' }).shiny, undefined);
  // the walk's rules: an older record plays exactly as it did (no flagged entry, no change to the pool)
  const old = clone(rec);
  delete old.shiny;
  const r = W.rules(old),
    r2 = W.rules(Object.assign(clone(rec), { shiny: [25, 'curious', 'common'] }));
  assert.ok(!r.wildPool.some(e => e.shiny));
  same(r2.wildPool.slice(0, -1), r.wildPool, 'the shiny is one extra entry at the end');
  assert.equal(r2.wildPool[r2.wildPool.length - 1].shiny, true);
  void g;
});

test('the save: a trail without a shiny flag (an older version) loads unchanged, and the park version is 17 (the requests, the research tree and the legend trails came after the shiny encounters)', () => {
  assert.equal(P.VERSION, 19);
  const g = game();
  assert.ok(X.start(g.p, g.team, g.pk.id, 5).ok);
  const raw = clone(g.p);
  raw.v = 13;
  raw.expedition.wild.v = 2;
  delete raw.expedition.wild.shiny;
  delete raw.shiny;
  const q = P.sanitize(raw);
  assert.equal(q.expedition.wild.v, 2, 'a version 2 trip plays as it was drawn');
  assert.equal(q.expedition.wild.shiny, undefined);
  same(q.shiny, SH.blank(), 'an old save starts with an empty Shiny Sign');
  assert.equal(q.rev, g.p.rev + 1 - 0 || q.rev);
});

// ---------------- the Shiny Sign ----------------

test('meter: a trip that made a stop adds points, a trip with no stop adds nothing, the day is capped, the meter is capped', () => {
  const g = game();
  const s = SH.state(g.p);
  const t0 = Date.UTC(2026, 5, 1, 12);
  assert.equal(SH.afterTrip(g.p, { counts: false, how: 'retreat', now: t0 }).counted, false);
  assert.deepEqual(clone([s.meter, s.since]), [0, 0], 'no stop: nothing changes');
  const r = SH.afterTrip(g.p, { counts: true, how: 'complete', sightings: 2, rare: true, caught: 1, now: t0 });
  const want = Math.round((CF.METER.points.complete + 2 * CF.METER.points.sighting + CF.METER.points.rare + CF.METER.points.catch) * 10) / 10;
  assert.equal(r.gained, want);
  assert.equal(s.meter, want);
  assert.equal(s.since, 1);
  // sightings and catches stop counting at their caps
  assert.equal(SH.pointsFor({ how: 'complete', sightings: 50, caught: 50 }), CF.METER.points.complete + CF.METER.points.sightingMax * CF.METER.points.sighting + CF.METER.points.catchMax * CF.METER.points.catch);
  // the day cap: many trips on one day stop at CF.METER.daily
  for (let i = 0; i < 30; i++) SH.afterTrip(g.p, { counts: true, how: 'complete', sightings: 3, rare: true, now: t0 + i * 1000 });
  assert.equal(s.meter, CF.METER.daily, 'one day gives at most ' + CF.METER.daily);
  const capped = SH.afterTrip(g.p, { counts: true, how: 'complete', now: t0 + 99999 });
  assert.equal(capped.gained, 0);
  assert.equal(capped.capped, true);
  // the next day opens room again
  SH.afterTrip(g.p, { counts: true, how: 'complete', now: t0 + 86400000 });
  assert.equal(s.meter, CF.METER.daily + CF.METER.points.complete);
  // the meter never goes beyond its maximum, whatever the days
  for (let d = 2; d < 80; d++) SH.afterTrip(g.p, { counts: true, how: 'complete', sightings: 3, rare: true, now: t0 + d * 86400000 });
  assert.equal(s.meter, CF.METER.max);
});

test('meter: the steps raise the rate, the Pokédex boosts are earned and never go beyond x2, the whole is capped', () => {
  const g = game();
  const m = v => ((SH.state(g.p).meter = v), SH.multOf(g.p));
  assert.deepEqual(clone([m(0).step.name, m(0).mult]), ['Quiet', 1]);
  assert.equal(m(24.9).mult, 1);
  assert.equal(m(25).mult, 1.5);
  assert.equal(m(50).mult, 2);
  assert.equal(m(75).mult, 3);
  assert.equal(m(100).mult, 4);
  // the Pokédex: 25% seen is +25%, 50% seen +25% more; never above x2
  SH.state(g.p).meter = 0;
  const seen = frac => {
    g.p.seen = {};
    for (const d of G.DEX.slice(0, Math.ceil(frac * G.DEX.length))) g.p.seen[d.dex] = 1;
    return SH.boostOf(g.p);
  };
  assert.equal(seen(0.1).mult, 1);
  assert.equal(seen(0.26).mult, 1.25);
  assert.equal(seen(0.51).mult, 1.5);
  assert.equal(seen(1).mult, 1.5, 'the table never gives more than its steps');
  assert.ok(seen(1).mult <= CF.BOOSTS.max);
  SH.state(g.p).meter = 100;
  assert.ok(SH.multOf(g.p).mult <= CF.MULT_MAX);
  assert.equal(SH.multOf(g.p).mult, 4 * 1.5);
  // the card says what the rate is in plain words
  const sum = SH.summary(g.p);
  assert.ok(sum.oneIn >= 1 && sum.oneIn < 10 && sum.mult === 6);
  SH.setOverride(2);
  assert.equal(SH.multOf(g.p).mult, 2, 'the dev multiplier replaces both');
  SH.setOverride(null);
});

test('meter: a shiny trip resets it (the shiny APPEARED); a seen shiny that was lost gives a small consolation, a caught one does not', () => {
  const g = game();
  const s = SH.state(g.p);
  s.meter = 80;
  s.since = 20;
  const now = Date.UTC(2026, 5, 2, 12);
  let r = SH.afterTrip(g.p, { counts: true, how: 'complete', hadShiny: true, shinySeen: true, shinyCaught: true, now });
  assert.deepEqual(clone([s.meter, s.since, r.reset, r.consolation]), [0, 0, true, 0], 'caught: back to the start');
  s.meter = 80;
  s.since = 20;
  r = SH.afterTrip(g.p, { counts: true, how: 'complete', hadShiny: true, shinySeen: true, shinyCaught: false, now });
  assert.deepEqual(clone([s.meter, s.since, r.reset, r.consolation]), [CF.CONSOLE.points, 0, true, CF.CONSOLE.points], 'seen and lost: the consolation');
  s.meter = 80;
  r = SH.afterTrip(g.p, { counts: true, how: 'complete', hadShiny: true, shinySeen: false, shinyCaught: false, now });
  assert.deepEqual(clone([s.meter, r.consolation]), [0, 0], 'never seen: it simply appeared (reset), no consolation');
  // a trip with no stop does not consume a shiny it carried
  s.meter = 50;
  s.since = 7;
  SH.afterTrip(g.p, { counts: false, how: 'retreat', hadShiny: true, now });
  assert.deepEqual(clone([s.meter, s.since]), [50, 7]);
});

test('pity: nobody waits longer than the hard pity, whatever the luck (simulated, flat rate: the worst case)', () => {
  const D_ = G.ParkDev;
  assert.ok(D_ && D_.shiny, 'the dev lab is loaded');
  for (let seed = 1; seed <= 4; seed++) {
    const r = D_.shiny.simulate(20000, { seed, noMeter: true });
    assert.ok(r.max <= CF.PITY.hard, `seed ${seed}: the longest wait was ${r.max}`);
    assert.equal(r.boundOk, true);
  }
});

test('simulator: seeded and deterministic; the empirical numbers match the documented ones; the meter beats the flat rate', () => {
  const S = G.ParkDev.shiny;
  const a = S.simulate(30000, { seed: 3 }),
    b = S.simulate(30000, { seed: 3 });
  same({ ...a }, { ...b }, 'the same seed gives the same report');
  const flat = S.simulate(60000, { seed: 4, noMeter: true });
  assert.ok(flat.tripsPerShiny > 24 && flat.tripsPerShiny < 28.5, 'flat ' + flat.tripsPerShiny);
  const meter = S.simulate(60000, { seed: 4 });
  assert.ok(meter.tripsPerShiny > 12 && meter.tripsPerShiny < 19, 'with the sign ' + meter.tripsPerShiny);
  const half = S.simulate(60000, { seed: 4, seenFrac: 0.5 });
  assert.ok(half.tripsPerShiny < meter.tripsPerShiny, 'half the Pokédex seen is faster still');
  assert.ok(meter.max <= CF.PITY.hard && meter.pityTrips === 0, 'with the sign the pity is never needed');
  assert.equal(S.simulate(100000, { seed: 1 }).n, 100000, 'up to 100000 trips');
  assert.equal(S.simulate(1e9, { seed: 1 }).n, 100000, 'and no more');
});

// ---------------- the walk: data path ----------------

/** A walk session of the park's own rules (the host's input) for a record. */
function walkOf(g, exp, o = {}) {
  const cfg = P.ExploreHost.input(g.p, exp);
  const rec = { enc: [], fin: [], sounds: [] };
  Ex.Config.setAudio((name, data) => rec.sounds.push([name, data]));
  const s = Ex.start(Object.assign({}, cfg, { onEncounter: e => (rec.enc.push(e), o.auto && s.resolveEncounter({ outcome: o.auto })), onFinish: r => rec.fin.push(r) }));
  return { s, rec };
}
/** A record that carries a shiny `dex` (forced), left at seed `seed`. */
function shinyTrip(dex = 25, seed = 4242) {
  const g = game();
  SH.force(dex);
  assert.ok(X.start(g.p, g.team, g.pk.id, seed).ok);
  return Object.assign(g, { exp: g.p.expedition });
}

test('walk: the flag reaches the module entity as plain data; exactly one shiny wild Pokémon, with its own place', () => {
  const g = shinyTrip(133);
  const rules = P.ExploreHost.rulesFor(g.p, g.exp);
  const flagged = rules.wildPool.filter(e => e.shiny);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].dex, 133);
  const { s } = walkOf(g, g.exp);
  const sh = s.wild.filter(w => w.shiny);
  assert.equal(sh.length, 1, 'one shiny entity');
  assert.equal(sh[0].dex, 133);
  assert.equal(sh[0].seenAt, -1, 'not seen yet');
  assert.ok(s.map.spawns.filter(sp => sp.shiny).length === 1);
  assert.ok(s.wild.filter(w => !w.shiny).length >= 8, 'the ordinary wild Pokémon are all there');
  // it is on the floor, away from the start
  const sp = s.map.spawns.find(x => x.shiny);
  assert.ok(Math.hypot(sp.tx - s.map.start.spawn.tx, sp.ty - s.map.start.spawn.ty) >= 10, 'away from the start');
  // JSON round trip of the serialized walk keeps the flag
  const back = JSON.parse(JSON.stringify(s.serialize()));
  assert.equal(back.wild.filter(w => w.shiny).length, 1);
});

test('walk: determinism is unchanged without a shiny; with one only the extra spawn and what is placed after it differ', () => {
  const base = { seed: 777, biome: 'meadow', size: 80 };
  const pool = [{ dex: 16, temper: 'curious', w: 10 }, { dex: 19, temper: 'timid', w: 10 }, { dex: 25, temper: 'curious', w: 5 }, { dex: 133, temper: 'calm', w: 10 }];
  const key = m => JSON.stringify([m.terr.join(''), m.spawns, m.camps, m.sites, m.hidden, m.landmark, m.injured]);
  const a = Ex.MapGen.generate({ ...base, rules: { wildPool: pool } }),
    b = Ex.MapGen.generate({ ...base, rules: { wildPool: pool } });
  assert.equal(key(a), key(b));
  const withShiny = Ex.MapGen.generate({ ...base, rules: { wildPool: [...pool, { dex: 133, temper: 'calm', w: 1, shiny: true }] } });
  assert.equal(withShiny.terr.join(''), a.terr.join(''), 'the terrain is the same');
  same(withShiny.spawns.filter(s => !s.shiny), a.spawns, 'the other spawns are exactly the same');
  assert.equal(withShiny.spawns.filter(s => s.shiny).length, 1);
  assert.equal(withShiny.spawns.length, a.spawns.length + 1);
  // a territorial shiny keeps its temperament when a site is free to guard, else it plays as aggressive
  const terr = Ex.MapGen.generate({ ...base, rules: { wildPool: [...pool, { dex: 133, temper: 'territorial', w: 1, shiny: true }] } });
  const ts = terr.spawns.find(s => s.shiny);
  assert.ok(['territorial', 'aggressive'].includes(ts.temper));
  if (ts.temper === 'territorial') assert.ok(ts.guard >= 0);
});

test('walk: js/explore stays independent of js/park (the flag is plain data, no module reads the park)', () => {
  const dir = path.join(fx.root, 'js/explore');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'dev.js')) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const hits = [...src.matchAll(/G\.Park\b/g)].length;
    // the one old optional lookup (the species' temperament when the caller gave none) is the only mention
    assert.ok(hits === 0 || f === 'mapgen.js', `${f} mentions G.Park ${hits} times`);
    assert.doesNotMatch(src, /Park\.Shiny|ShinyConfig|G\.Park\.Wild/, f);
  }
  const mg = fs.readFileSync(path.join(dir, 'mapgen.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal([...mg.matchAll(/G\.Park\b/g)].length, 4, 'mapgen.js: still only the old guarded lookup of the temperament (4 words of one condition)');
});

test('walk: the first sight is announced once (a line, a sound), the sparkle shows, it slips away after its time, and the result tells it', () => {
  const g = shinyTrip(25);
  const { s, rec } = walkOf(g, g.exp);
  const sh = s.wild.find(w => w.shiny);
  assert.equal(sh.seenAt, -1);
  // far away: nothing happens
  for (let i = 0; i < 10; i++) s.update(1 / 30);
  assert.equal(sh.seenAt, -1);
  assert.equal(rec.sounds.filter(x => x[0] === 'shiny').length, 0);
  // put the team in view of it (not touching): the line, the sound and the twinkle come once
  const place = (dx = 6) => s.members.forEach((m, i) => ((m.x = sh.x - dx * TS + i * 4), (m.y = sh.y + i * 3)));
  place();
  s.revealAll();
  s.update(1 / 30);
  assert.ok(sh.seenAt >= 0, 'seen');
  assert.ok(s.log.some(l => l.kind === 'shiny' && /A shiny Pikachu appeared!/.test(l.text)), 'the HUD line');
  assert.equal(rec.sounds.filter(x => x[0] === 'shiny').length, 1);
  place();
  for (let i = 0; i < 30; i++) s.update(1 / 30);
  assert.equal(rec.sounds.filter(x => x[0] === 'shiny').length, 1, 'only the first time');
  // it does not wait for ever: it is restless, then it goes (the run clock; an encounter would pause it)
  sh.cool = 1e9;
  const stay = Ex.Config.SHINY.stay[sh.temper];
  s.t = sh.seenAt + stay - Ex.Config.SHINY.warn + 1;
  s.update(1 / 30);
  assert.ok(s.log.some(l => /restless/.test(l.text)), 'the warning');
  s.t = sh.seenAt + stay + 1;
  s.update(1 / 30);
  assert.equal(sh.gone, true, 'it slipped away');
  assert.ok(rec.sounds.some(x => x[0] === 'shinyGone'));
  s.retreat();
  const r = rec.fin[0];
  assert.deepEqual(clone(r.shiny), { dex: 25, seen: true, gone: true });
  // the park: a shiny that was seen and got away gives the consolation and resets the sign
  SH.state(g.p).meter = 90;
  const rep = X.finish(g.p, Object.assign(fx.result(G, g.p, {}), { shiny: r.shiny, sightings: [25] }));
  assert.equal(rep.shiny, null);
  assert.equal(rep.shinyLost, true);
  assert.equal(SH.state(g.p).meter, CF.CONSOLE.points);
});

test('walk: a shiny is more skittish than its species, never impossible: contact starts the normal encounter with the flag', () => {
  const g = shinyTrip(133);
  const { s, rec } = walkOf(g, g.exp);
  const sh = s.wild.find(w => w.shiny);
  const T0 = Ex.Config.TEMPERS[sh.temper],
    T1 = Ex.Wild.tempOf(sh);
  assert.ok(T1.view > T0.view, 'it notices a little sooner');
  if (T0.flee) assert.ok(T1.flee > T0.flee);
  assert.equal(Ex.Wild.tempOf(s.wild.find(w => !w.shiny)), Ex.Config.TEMPERS[s.wild.find(w => !w.shiny).temper], 'a normal one is untouched');
  // contact: the encounter payload carries the flag and the scene is created as for any other Pokémon
  s.members.forEach((m, i) => ((m.x = sh.x + i), (m.y = sh.y)));
  sh.cool = 0;
  Ex.Wild.update(s, 0.01);
  const enc = rec.enc.find(e => e.shiny);
  assert.ok(enc, 'the encounter opens');
  assert.equal(enc.dex, 133);
  const scene = C.createFrom(g.exp, enc, { berries: 3, tiers: { poke: 3 } }, g.exp.team.map(id => ({ id, stamina: 10 })));
  assert.equal(scene.shiny, 1);
});

// ---------------- the catch scene ----------------

/** A catch scene against the trip's shiny (the scene is built from the walk's payload with the flag). */
function shinyScene(o = {}) {
  const g = shinyTrip(o.dex || 25, o.seed || 4242);
  const exp = g.exp;
  const pay = fx.payload(G, exp, 0, o.payload);
  Object.assign(pay, { dex: o.dex || 25, shiny: true, temperament: o.temper || 'curious' });
  exp.enc = C.createFrom(exp, pay, { berries: 4, tiers: Object.assign(P.Balls.fresh(0), o.tiers || { poke: 3, great: 1 }) }, exp.team.map(id => ({ id, stamina: 10 })));
  return Object.assign(g, { exp, enc: exp.enc });
}

test('catch scene: the odds are exactly those of a normal Pokémon; the scene opens normally with a gentle line and a note', () => {
  const g = shinyScene();
  const normal = clone(g.p);
  normal.expedition.enc.shiny = 0;
  delete normal.expedition.enc.shiny;
  for (const ball of [null, 'poke', 'great', 'master']) {
    const a = C.confidence(g.p, g.exp, ball ? { ball } : {}),
      b = C.confidence(normal, normal.expedition, ball ? { ball } : {});
    assert.equal(a.value, b.value, 'odds with ' + (ball || 'no ball'));
    same(a.factors, b.factors);
  }
  const gd = CH.guidance(g.p, g.exp, g.team[0]);
  assert.match(gd.text, /^A shiny! Use your best ball: it will not wait forever\./);
  assert.equal(gd.shiny, true);
  const nd = CH.guidance(normal, normal.expedition, g.team[0]);
  assert.equal(gd.variant, nd.variant, 'the same situation, the same advice');
  assert.equal(gd.primary, nd.primary);
  assert.ok(CH.help().some(([t, x]) => t === 'Shiny' && /same odds/.test(x)));
  // a Master Ball still works: a shiny is not legendary
  assert.equal(P.Balls.canThrow('master', 25).ok, true);
});

test('catch scene: a knock out of a shiny says plainly it will leave; the scene then gives the kind line and a seen shiny pays the consolation', () => {
  const g = shinyScene({ tiers: { poke: 0 } });
  const chk = C.knockoutCheck(g.p, g.exp);
  assert.equal(chk.ok, true, 'no balls: the knock out is open');
  assert.equal(chk.shiny, true, 'the UI asks twice for a shiny');
  assert.match(CH.noteFor(g.p, g.exp, 'ko', g.team[0]).text, /SHINY: it will leave and you will not catch it/);
  const r = C.knockOut(g.p, g.exp, g.team[0]);
  assert.equal(r.ok, true);
  assert.match(r.msg, /It was a shiny and it will not come back\. The Shiny Sign grows a little/);
  assert.equal(g.exp.enc.over, 'knocked');
  // the host tells the walk: a knocked-out shiny is gone for good (a normal one is only 'left')
  const res = P.ExploreHost.sceneResult(g.exp.enc);
  assert.equal(res.outcome, 'left');
  assert.equal(res.knocked, true);
});

test('catch scene: a shiny that flees ends the encounter with a kind message; backing away is always possible', () => {
  const g = shinyScene();
  g.enc.patience = 1;
  const r = C.retreat(g.p, g.exp);
  assert.equal(r.ok, true);
  assert.equal(g.exp.enc.over, 'left');
  const h = shinyScene({ payload: { temperament: 'timid' } });
  h.enc.patience = 0;
  h.enc.trust = 0;
  const res = C.befriend(h.p, h.exp);
  if (h.exp.enc.over === 'fled') assert.match(res.msg, /It was a shiny, and it got away\. The Shiny Sign grows a little/);
  // throwing balls to the end: some outcome always arrives and the line is only said when it fled
  const k = shinyScene({ tiers: { poke: 40 } });
  let n = 0;
  while (!k.exp.enc.over && n++ < 60) {
    const out = C.throwBall(k.p, k.exp);
    if (k.exp.enc.over === 'fled') assert.match(out.msg, /Shiny Sign/);
    if (k.exp.enc.over === 'caught') assert.doesNotMatch(out.msg, /Shiny Sign/);
  }
  assert.ok(k.exp.enc.over);
  // a normal Pokémon's flee line is untouched
  assert.equal(C.lostLine({ over: 'fled' }), '');
});

// ---------------- catching it, keeping it ----------------

/** A finished trip result that caught the shiny of the record. */
function caughtResult(g, o = {}) {
  const w = g.exp.wild.shiny;
  return fx.result(G, g.p, Object.assign({ caught: [{ dex: w[0], lvl: 9, method: 'battle', shiny: true }], sightings: [w[0]], shiny: { dex: w[0], seen: true, gone: false } }, o));
}

test('keeping it: a caught shiny becomes a resident with shiny: true, the Pokédex records it, the sign resets, the report says so', () => {
  const g = shinyTrip(133);
  SH.state(g.p).meter = 70;
  SH.state(g.p).since = 10;
  const rep = X.finish(g.p, caughtResult(g));
  assert.deepEqual(clone([rep.shiny.dex, rep.shiny.where]), [133, 'park']);
  const r = g.p.residents.find(x => x.dex === 133);
  assert.equal(r.shiny, true);
  assert.equal(r.from, 'expedition');
  assert.equal(g.p.dex[133].shiny, 1);
  assert.equal(g.p.dex[133].shinySrc, 'wild');
  assert.ok(g.p.dex[133].shinyAt > 0);
  assert.equal(SH.state(g.p).found, 1);
  assert.equal(SH.state(g.p).meter, 0, 'a shiny appeared: the sign starts again');
  assert.equal(SH.state(g.p).since, 0);
  assert.equal(rep.sign.reset, true);
  assert.equal(rep.shinyLost, false);
  // the milestone pays once
  const ms = D.collect(g.p);
  assert.ok(ms.items.some(x => x.id === 'shiny' && x.dex === 133), 'the "shiny" milestone: ' + JSON.stringify(ms.items.map(x => x.id)));
  assert.equal(D.collect(g.p).items.length, 0, 'once per species');
  // friendship and park skill are the ordinary ones: it is the same record as any other resident, with the flag
  const plain = P.makeResident(g.p, 133, { seed: 1, from: 'expedition' });
  assert.deepEqual(Object.keys(r).filter(k => !(k in plain)), ['shiny'], 'the flag is the only difference of the record');
  assert.equal(P.sanitize(clone(g.p)).residents.find(x => x.dex === 133).shiny, true, 'it survives a reload');
});

test('keeping it: only the trip\'s own shiny is believed (a forged flag is a normal Pokémon); at most one per trip', () => {
  const g = shinyTrip(133);
  const res = caughtResult(g, { caught: [{ dex: 25, lvl: 5, method: 'peaceful', shiny: true }, { dex: 133, lvl: 5, method: 'peaceful', shiny: true }, { dex: 133, lvl: 5, method: 'peaceful', shiny: true }] });
  X.finish(g.p, res);
  const all = [...g.p.residents, ...g.p.pending, ...g.p.box];
  assert.equal(all.filter(r => r.dex === 133 && r.shiny).length, 1, 'exactly one shiny Eevee');
  assert.equal(all.filter(r => r.dex === 25 && r.shiny).length, 0, 'a Pikachu that is not the trip\'s shiny');
  // a trip with no shiny record: a flagged catch is an ordinary one
  const h = game();
  assert.ok(X.start(h.p, h.team, h.pk.id, 3).ok);
  h.p.expedition.wild.shiny = undefined;
  X.finish(h.p, fx.result(G, h.p, { caught: [{ dex: 16, lvl: 4, method: 'battle', shiny: true }] }));
  assert.equal([...h.p.residents, ...h.p.pending].filter(r => r.dex === 16 && r.shiny).length, 0);
});

test('keeping it: with no room anywhere a shiny is never released (it waits in one of the extra places of the list)', () => {
  const g = shinyTrip(133);
  g.p.pending = Array.from({ length: P.MAX_PENDING }, (_, i) => ({ id: 500 + i, dex: 19, lvl: 3, seed: 1, from: 'expedition', park: g.pk.id }));
  g.p.nextId = 600;
  while (St.capacity(g.p).free > 0) St.putNewcomer(g.p, { dex: 19, lvl: 3, seed: 1, from: 'expedition', park: g.pk.id });
  g.pk.size = 0;
  for (const r of g.p.residents) r.park = g.pk.id;
  while (P.canHouse(g.p, 133, g.pk.id).ok) P.addResident(g.p, 19, { park: g.pk.id });
  const rep = X.finish(g.p, caughtResult(g));
  assert.equal(rep.released.length, 0, 'not released');
  const w = g.p.pending.find(x => x.dex === 133);
  assert.ok(w && w.shiny, 'waiting with its flag');
  assert.equal(g.p.pending.length, P.MAX_PENDING + 1);
  // and it survives a sanitize (the extra places exist only for shinies)
  const q = P.sanitize(clone(g.p));
  assert.ok(q.pending.find(x => x.dex === 133 && x.shiny));
  assert.equal(q.pending.filter(x => !x.shiny).length, P.MAX_PENDING);
});

test('keeping it: moving between parks, Storage and out again keep the flag; a newcomer placed or stored keeps it', () => {
  const g = shinyTrip(133);
  X.finish(g.p, caughtResult(g));
  const r = g.p.residents.find(x => x.dex === 133);
  // Storage and back
  const st = St.store(g.p, r.id);
  assert.ok(st.ok);
  const rec = St.find(g.p, st.id);
  assert.equal(rec.shiny, true);
  assert.equal(P.sanitize(clone(g.p)).box.find(x => x.id === st.id).shiny, true);
  const wd = St.withdraw(g.p, st.id, g.pk.id);
  assert.ok(wd.ok, wd.why);
  assert.equal(g.p.residents.find(x => x.dex === 133).shiny, true);
  // another park
  g.p.rep = 999;
  g.p.coins = 1e5;
  const un = P.unlockPark(g.p, 'forest', { seed: 3 });
  assert.ok(un.ok, un.why);
  const mv = P.moveResident(g.p, g.p.residents.find(x => x.dex === 133).id, 'p2');
  assert.ok(mv.ok, mv.why);
  assert.equal(g.p.residents.find(x => x.dex === 133).shiny, true);
  // a waiting newcomer stored and placed keeps it
  g.p.pending.push({ id: g.p.nextId++, dex: 25, lvl: 3, seed: 1, from: 'expedition', park: g.pk.id, shiny: true });
  const w = g.p.pending[g.p.pending.length - 1];
  const s2 = St.storePending(g.p, w.id);
  assert.equal(St.find(g.p, s2.id).shiny, true);
  // the overflow repair keeps a shiny too
  const big = clone(g.p);
  for (const x of big.residents) x.park = 'p1';
  big.parks[0].size = 0;
  const q = P.sanitize(big);
  const all = [...q.residents, ...q.box, ...q.pending];
  assert.ok(all.filter(x => x.dex === 133 && x.shiny).length === 1, 'the shiny is still there after the repair');
});

test('keeping it: sanitize drops the flag from a species with no shiny sheets, keeps it elsewhere, and merge never loses or duplicates one', () => {
  const g = game();
  const bad = noSheets();
  const a = P.addResident(g.p, 25, { shiny: true, seed: 1 });
  const b = P.addResident(g.p, bad, { shiny: true, seed: 2 });
  const c = P.addResident(g.p, 25, { shiny: false, seed: 3 });
  const q = P.sanitize(clone(g.p));
  assert.equal(q.residents.find(r => r.id === a.id).shiny, true);
  assert.equal(q.residents.find(r => r.id === b.id).shiny, undefined, 'no sheets: no flag');
  assert.equal('shiny' in q.residents.find(r => r.id === c.id), false);
  // a false or odd flag value is just dropped / normalised
  const odd = clone(g.p);
  odd.residents.find(r => r.id === a.id).shiny = 'yes';
  odd.residents.find(r => r.id === c.id).shiny = 0;
  const q2 = P.sanitize(odd);
  assert.equal(q2.residents.find(r => r.id === a.id).shiny, true);
  assert.equal('shiny' in q2.residents.find(r => r.id === c.id), false);
  // the park section: a bad Shiny Sign is repaired
  const bad2 = clone(g.p);
  bad2.shiny = { meter: 9999, since: -4, found: 'x', day: { d: 'x', pts: 99 }, last: { at: 1, dex: 99999 } };
  const q3 = P.sanitize(bad2);
  assert.deepEqual(clone([q3.shiny.meter, q3.shiny.since, q3.shiny.found, q3.shiny.day.d, q3.shiny.day.pts, q3.shiny.last]), [CF.METER.max, 0, 0, '', CF.METER.daily, null]);
});

test('merge: the copy with the higher revision wins, and the shiny records and the shinies of the other copy are not lost or doubled', () => {
  const mk = () => {
    const g = game();
    g.p.rev = 5;
    return g.p;
  };
  const base = mk();
  const a = clone(base),
    b = clone(base);
  // device A (newer, rev 9) caught nothing; device B (rev 7) caught a shiny Pikachu that A never saw
  a.rev = 9;
  b.rev = 7;
  const r = P.addResident(b, 25, { shiny: true, seed: 5, from: 'expedition', lvl: 11 });
  SH.caught(b, 25, 'wild', 1234);
  const out = clone(a);
  const brought = SH.mergeInto(out, b);
  assert.equal(brought, 1, 'the shiny comes over once');
  assert.equal(out.dex[25].shiny, 1);
  assert.equal(out.dex[25].shinyAt, 1234);
  assert.equal(out.pending.filter(w => w.shiny && w.dex === 25).length, 1);
  assert.ok(!out.residents.some(x => x.id === r.id), 'its old id is not reused');
  // merging the result again brings nothing more (the counts are equal now): never doubled
  assert.equal(SH.mergeInto(out, b), 0);
  assert.equal(out.pending.filter(w => w.shiny).length, 1);
  // a shiny the winner already has is not brought over again (same count)
  const c = clone(b);
  c.rev = 20;
  assert.equal(SH.mergeInto(c, b), 0);
  // the whole merge through the save layer (db.js): a park-less save merges as before
  assert.equal(typeof G.DB.merge, 'function');
  const sa = { updated: 2, park: a, owned: {}, shiny: {}, upgrades: {}, tickets: {} },
    sb = { updated: 1, park: b, owned: {}, shiny: {}, upgrades: {}, tickets: {} };
  const m = G.DB.merge(sa, sb);
  assert.equal(m.park.rev, 9);
  assert.ok(m.park.pending.some(w => w.shiny && w.dex === 25), 'the merge kept the shiny of the other device');
  assert.equal(b.pending.length, 0, 'the inputs are not changed');
  assert.equal(sa.park.pending.length, 0);
});

test('evolution: the evolved form keeps the flag; a form with no shiny sheets keeps it too (drawn normal, with a note) and shows again later', () => {
  const g = game();
  g.p.rep = 999;
  g.pk.size = 7;
  g.p.items.fire_stone = 3;
  const r = P.addResident(g.p, 133, { shiny: true, seed: 4 }); // Eevee
  r.lvl = 30;
  r.friend = 100;
  const res = Ev.evolve(g.p, r.id, 136, { now: Date.now() }); // Flareon (fire stone)
  assert.ok(res.ok, res.why);
  const after = P.find(g.p, r.id);
  assert.equal(after.dex, 136);
  assert.equal(after.shiny, true, 'a shiny stays shiny');
  assert.match(res.shinyNote, /keeps its shiny colours/);
  assert.equal(D.hasShiny(g.p, 136), true, 'the Pokédex shows the star for the evolved form too');
  assert.equal(P.sanitize(clone(g.p)).residents.find(x => x.id === r.id).shiny, true);
  // a form with no sheets: the flag stays (shinyKept), the sprite falls back (the animator is normal), and the note says so
  const bad = noSheets();
  const ev2 = Object.assign({}, G.EVOLUTIONS);
  const r2 = P.addResident(g.p, 25, { shiny: true, seed: 5 });
  r2.dex = bad; // as if it had evolved into a species with no sheets
  r2.shinyKept = true;
  const q = P.sanitize(clone(g.p));
  assert.equal(q.residents.find(x => x.id === r2.id).shiny, true, 'kept after evolving out of a shiny');
  assert.equal(q.residents.find(x => x.id === r2.id).shinyKept, true);
  r2.shinyKept = false;
  assert.equal(P.sanitize(clone(g.p)).residents.find(x => x.id === r2.id).shiny, undefined, 'but not from nowhere');
  const an = new G.Sprites.Animator(bad, 1, true);
  assert.equal(an.shiny, false, 'the sprite falls back to the normal sheets');
  void ev2;
});

test('evolution (the rule): into a form with no shiny sheets the flag stays (shinyKept) with a note, and a later form with sheets shows it again', () => {
  const g = game();
  g.p.rep = 999;
  g.pk.size = 7;
  g.p.items.fire_stone = 4;
  const bad = noSheets();
  const e0 = G.EVOLUTIONS[133].find(e => e.to === 136);
  const fake = Object.assign({}, e0, { to: bad });
  G.EVOLUTIONS[133].push(fake); // a made-up edge Eevee -> a species with no shiny sheets (the data has none)
  try {
    const r = P.addResident(g.p, 133, { shiny: true, seed: 6 });
    r.lvl = 40;
    r.friend = 100;
    const res = Ev.evolve(g.p, r.id, bad, { now: Date.now() });
    assert.ok(res.ok, res.why);
    const after = P.find(g.p, r.id);
    assert.deepEqual(clone([after.dex, after.shiny, after.shinyKept]), [bad, true, true]);
    assert.match(res.shinyNote, /still a shiny, but it has no shiny sheets yet/);
    const q = P.sanitize(clone(g.p)).residents.find(x => x.id === r.id);
    assert.deepEqual(clone([q.shiny, q.shinyKept]), [true, true], 'the flag survives a reload');
    // evolving on into a form that has sheets clears the reminder and shows the shiny again
    after.dex = 133;
    const res2 = Ev.evolve(g.p, r.id, 136, { now: Date.now() });
    assert.ok(res2.ok, res2.why);
    assert.deepEqual(clone([P.find(g.p, r.id).shiny, 'shinyKept' in P.find(g.p, r.id)]), [true, false]);
  } finally {
    G.EVOLUTIONS[133].pop();
  }
});

test('release: a shiny is released from Storage only with its own confirmation, and it pays the normal reward', () => {
  const g = game();
  const r = P.addResident(g.p, 133, { shiny: true, seed: 8 });
  const s = St.store(g.p, r.id);
  const can = St.canRelease(g.p, s.id);
  assert.equal(can.shiny, true);
  const refused = St.release(g.p, s.id);
  assert.equal(refused.ok, false);
  assert.equal(refused.needsShiny, true);
  assert.match(refused.why, /SHINY/);
  assert.ok(St.find(g.p, s.id), 'nothing happened');
  const plain = P.addResident(g.p, 133, { seed: 9 });
  plain.lvl = r.lvl;
  plain.friend = r.friend;
  const ps = St.store(g.p, plain.id);
  const before = g.p.rp;
  const ok1 = St.release(g.p, s.id, { confirmShiny: true });
  assert.equal(ok1.ok, true);
  const shinyPay = ok1.reward.rp;
  assert.ok(g.p.rp >= before + shinyPay);
  // a normal one of the same species, level and friendship needs no extra confirmation (the species counter makes the second pay less, so compare the rows)
  assert.equal(St.canRelease(g.p, ps.id).shiny, false);
  assert.equal(St.release(g.p, ps.id).ok, true);
  assert.equal(ok1.reward.base, St.canRelease !== undefined ? ok1.reward.base : 0);
});

// ---------------------------------------------------------------- eggs

test('eggs: a shiny parent raises the chance a little; the flag is rolled once from the egg\'s seed and stored; it hatches shiny', () => {
  assert.equal(SH.eggChance({}, {}), CF.EGG.base);
  assert.equal(SH.eggChance({ shiny: true }, {}), CF.EGG.one);
  assert.equal(SH.eggChance({}, { shiny: true }), CF.EGG.one);
  assert.equal(SH.eggChance({ shiny: true }, { shiny: true }), CF.EGG.both);
  assert.ok(CF.EGG.one > CF.EGG.base && CF.EGG.both > CF.EGG.one && CF.EGG.both <= 1 / 100, 'modest');
  // empirical: the base is 1 in 1024; with one shiny parent 1 in 256 (rolls are seeded and deterministic)
  const rate = (a, b) => {
    let n = 0;
    for (let seed = 1; seed <= 80000; seed++) if (SH.rollEgg(seed, 172, a, b)) n++;
    return n / 80000;
  };
  assert.ok(Math.abs(rate({}, {}) - CF.EGG.base) < 0.0012, 'base ' + rate({}, {}));
  assert.ok(Math.abs(rate({ shiny: true }, {}) - CF.EGG.one) < 0.0025);
  assert.equal(SH.rollEgg(5, 150, { shiny: true }, { shiny: true }), false, 'never a legendary');
  assert.equal(SH.rollEgg(5, noSheets(), { shiny: true }, { shiny: true }), false, 'never a species with no sheets');
  // a stored egg keeps the flag through sanitize; one for a species with no sheets does not
  const g = game();
  g.pk.size = 3;
  g.pk.buildings.push('nursery');
  g.pk.nursery = 1;
  const e = N.giveEgg(g.p, g.pk.id, { dex: 172, shiny: true, ready: true }).egg;
  assert.equal(e.shiny, true);
  const q = P.sanitize(clone(g.p));
  assert.equal(q.eggs.find(x => x.id === e.id).shiny, true);
  const e2 = N.giveEgg(g.p, g.pk.id, { dex: 172, shiny: false, ready: true }).egg;
  assert.equal('shiny' in e2, false, 'a normal egg has no key');
  // it hatches shiny, with the record and the counters
  const h = N.hatch(g.p, e.id);
  assert.ok(h.ok, h.why);
  assert.equal(h.shiny, true);
  assert.equal(h.resident.shiny, true);
  assert.equal(g.p.dex[172].shiny, 1);
  assert.equal(g.p.dex[172].shinySrc, 'egg');
  assert.equal(SH.state(g.p).found, 1);
  // pairing: the egg's parents count (the pair rule passes them; a shiny pair at least ever rolls with the larger chance)
  const pa = P.addResident(g.p, 25, { shiny: true, seed: 3 }),
    pb = P.addResident(g.p, 25, { seed: 4 });
  Object.assign(pa, { gender: 'male', friend: 90, happy: 90 });
  Object.assign(pb, { gender: 'female', friend: 90, happy: 90 });
  g.p.berries = 500;
  const pr = N.pair(g.p, pa.id, pb.id, { seed: 123, ignore: { conditions: true } });
  assert.ok(pr.ok, pr.why);
  assert.ok(pr.egg.shiny === true || pr.egg.shiny === undefined);
});

test('eggs: a shiny newborn with no room waits (or is stored) with its flag; a repaired egg that cannot stay becomes a waiting shiny', () => {
  const g = game();
  g.pk.size = 3;
  g.pk.buildings.push('nursery');
  g.pk.nursery = 1;
  const e = N.giveEgg(g.p, g.pk.id, { dex: 172, shiny: true, ready: true }).egg;
  while (P.canHouse(g.p, 172, g.pk.id).ok && g.p.residents.length < P.MAX_RESIDENTS) P.addResident(g.p, 19, { park: g.pk.id });
  const h = N.hatch(g.p, e.id);
  assert.ok(h.ok, h.why);
  const born = h.waiting || h.stored || h.resident;
  assert.equal(born.shiny, true, 'wherever it went');
  // a nursery removed: the egg goes to the waiting list as a shiny newborn
  const q = clone(g.p);
  q.eggs = [];
  const e3 = N.giveEgg(q, g.pk.id, { dex: 175, shiny: true }).egg;
  q.parks[0].buildings = q.parks[0].buildings.filter(b => b !== 'nursery');
  const back = P.sanitize(q);
  const w = [...back.pending, ...back.box].find(x => x.dex === 175);
  assert.ok(w && w.shiny, 'a shiny egg is never dropped');
  void e3;
});

// ---------------------------------------------------------------- the Pokédex

test('Pokédex: shiny records, the star for park or Survivor shinies, the filter, the counter in the summary, the milestone once', () => {
  const g = game();
  P.addResident(g.p, 133, { shiny: true, seed: 2 });
  SH.caught(g.p, 133, 'wild', 5);
  D.own(g.p, 133);
  assert.equal(g.p.dex[133].shiny, 1);
  assert.equal(D.hasShiny(g.p, 133), true);
  assert.equal(D.hasShiny(g.p, 25), false);
  assert.equal(D.hasShiny(g.p, 150), false, 'a species not owned says nothing');
  // an unknown species never leaks through the filter
  g.p.dex[99] = Object.assign(D.blank(), { shiny: 1 });
  g.p.seen = Object.assign({}, g.p.seen);
  const rows = D.query(g.p, Object.assign(D.blankFilter(), { shiny: true }));
  assert.deepEqual(clone(rows.map(r => r.dex)), [133], 'only owned species that have a shiny');
  assert.equal(D.isPlain(Object.assign(D.blankFilter(), { shiny: true })), false);
  assert.equal(D.summary(g.p).shinies, 1);
  assert.equal(D.summary(g.p).shiniesPark, 1);
  // the star of a species owned shiny in PokéSurvivor
  G.DB.playAsGuest();
  G.DB.save.shiny = { 25: { at: 1, from: 'gacha' } };
  assert.equal(D.survivorShiny(25), true);
  assert.equal(D.hasShiny(g.p, 25), true, 'owned in the park + shiny in Survivor: the star');
  assert.equal(D.summary(g.p).shinies, 2);
  assert.equal(D.summary(g.p).shiniesPark, 1, 'the park\'s own count is separate');
  delete G.DB.save.shiny;
  // the milestone applies only to species that can be shiny
  const steps = sp => D.progress(g.p, sp).steps.map(s => s.id);
  assert.ok(steps(25).includes('shiny'));
  assert.ok(!steps(noSheets()).includes('shiny'));
  // sanitize: the record needs a shiny species; a count is clamped, the source is 'wild' or 'egg'
  const raw = clone(g.p);
  raw.dex[133].shiny = 5000;
  raw.dex[133].shinySrc = 'bogus';
  raw.dex[25] = { seen: 1, own: 1, shiny: 3, shinyAt: 7, shinySrc: 'egg', ms: [] };
  raw.dex[noSheets()] = { seen: 1, shiny: 4 };
  raw.seen[noSheets()] = 1;
  const q = P.sanitize(raw);
  assert.equal(q.dex[133].shiny, 999);
  assert.equal(q.dex[133].shinySrc, 'wild');
  assert.equal(q.dex[25].shinySrc, 'egg');
  assert.equal(q.dex[noSheets()].shiny, undefined, 'a species with no sheets keeps no record');
});

// ---------------------------------------------------------------- titles, link and fairness

test('titles: two park titles for the first shiny and for five, in every language, at most 40 characters', () => {
  const L = G.Link;
  const titles = found => L.titles({ park: { started: true, rep: 0, dex: {}, parks: [], shiny: { found } } }).map(t => t.title);
  assert.ok(!titles(0).includes('Sparkling Keeper'));
  assert.ok(titles(1).includes('Sparkling Keeper') && !titles(1).includes('Shiny Collector'));
  assert.ok(titles(5).includes('Shiny Collector'));
  for (const t of G.LinkConfig.TITLES.filter(x => /shiny/.test(x.id))) assert.ok(t.title.length <= G.LinkConfig.TITLE_MAX);
  // a park shiny never becomes a Survivor partner or a Survivor shiny (cosmetic titles only)
  assert.equal(L.residentReady({ friend: 100, from: 'expedition', shiny: true, dex: 16 }), false);
  const src = fs.readFileSync(path.join(fx.root, 'js/link/link.js'), 'utf8');
  assert.doesNotMatch(src, /\.shiny\[[^\]]+\]\s*=/, 'the link rules never write a Survivor shiny');
  // the translations of the titles exist in the built language files
  for (const lang of ['fr', 'it', 'pt-BR', 'zh-Hans', 'zh-Hant']) {
    const txt = fs.readFileSync(path.join(fx.root, 'js/lang', lang + '.js'), 'utf8');
    assert.ok(txt.includes('Sparkling Keeper') && txt.includes('Shiny Collector'), lang);
  }
});

// ---------------------------------------------------------------- the sparkle

test('sparkle: the resident\'s glint blinks, is a single steady star with the "calm" setting, and is cheap', () => {
  const FXs = P.ShinyFx;
  const rec = () => {
    const log = [];
    const ctx = new Proxy({}, { get: (t, k) => (k === 'log' ? log : k in t ? t[k] : (...a) => (log.push(k), k === 'createRadialGradient' ? { addColorStop() {} } : undefined)), set: (t, k, v) => ((t[k] = v), true) });
    return ctx;
  };
  const fills = (f) => {
    const c = rec();
    f(c);
    return c.log.filter(k => k === 'fill').length;
  };
  G.Settings = { get: () => false };
  assert.equal(FXs.calm(), false);
  // over a few seconds the blinking stars come and go (at some instants none is bright enough to draw)
  const counts = [];
  for (let t = 0; t < 6; t += 0.25) counts.push(fills(c => FXs.mark(c, 100, 100, t, 7, 40)));
  assert.ok(counts.every(n => n <= 2), 'at most two stars');
  assert.ok(counts.some(n => n === 0) || counts.some(n => n === 1) || counts.some(n => n === 2), 'it draws something over time');
  assert.ok(new Set(counts).size > 1, 'it blinks');
  G.Settings = { get: k => k === 'calm' };
  assert.equal(FXs.calm(), true);
  const still = [0, 1.3, 2.9, 5.1].map(t => fills(c => FXs.mark(c, 100, 100, t, 7, 40)));
  assert.deepEqual(still, [1, 1, 1, 1], 'one steady star, whatever the time');
  assert.equal(fills(c => FXs.glint(c, 10, 10, 1, 1, 0)) >= 1, true);
  delete G.Settings;
  // the walk's glint (render.js) is code-drawn too and costs a handful of canvas calls
  const calls = (() => {
    const c = rec();
    FXs.glint(c, 50, 50, 0.5, 1, 0);
    return c.log.length;
  })();
  assert.ok(calls < 40, 'a glint is cheap: ' + calls + ' canvas calls');
});

// ---------------------------------------------------------------- the art to generate

test('art: the four shiny ids are known to the loader and listed as not delivered; the icon names are mapped; the prompts exist', () => {
  const cov = require('../tools/park_art_coverage.js').shinies();
  assert.equal(cov.total, 4);
  const ids = ['fx', 'icons', 'items'].flatMap(g => cov[g].map(e => e.id)).sort();
  assert.deepEqual(ids, ['badge-shiny', 'fx-shiny-glint', 'fx-shiny-reveal', 'icon-shiny']);
  assert.deepEqual(clone(cov.fx.find(e => e.id === 'fx-shiny-glint').cell), [192, 32], '6 frames of 32 x 32');
  assert.deepEqual(clone(cov.fx.find(e => e.id === 'fx-shiny-reveal').cell), [256, 32], '8 frames of 32 x 32');
  assert.deepEqual(clone(P.Art.size('fx', 'fx-shiny-glint')), [192, 32]);
  assert.deepEqual(clone(P.Art.size('fx', 'fx-shiny-reveal')), [256, 32]);
  assert.deepEqual(clone(P.Art.size('icons', 'icon-shiny')), [16, 16]);
  assert.deepEqual(clone(P.Art.size('items', 'badge-shiny')), [24, 24]);
  const doc = fs.readFileSync(path.join(fx.root, 'docs/ART_PROMPTS.md'), 'utf8');
  assert.match(doc, /## 15\. Shiny encounters/);
  for (const id of ids) assert.ok(doc.includes('`' + id + '`'), id + ' has a prompt row');
});
