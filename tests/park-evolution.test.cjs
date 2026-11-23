// Headless tests of the Pokémon Park evolution mechanic (js/park/evolution*.js, species-park.js defaults).
//   node --test tests/park-evolution.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

const fx = require('./park-fixtures.cjs');
const G = fx.boot();
const P = G.Park,
  S = P.Species,
  Ev = P.Evolution,
  EC = P.EvoConfig,
  H = P.Habitats,
  B = P.Biomes,
  E = P.Economy,
  X = P.Expedition,
  C = P.Catch;
const clone = o => JSON.parse(JSON.stringify(o));
const at = (y, mo, d, h) => new Date(y, mo, d, h, 0).getTime();
const NOON = at(2026, 5, 10, 12),
  NIGHT = at(2026, 5, 10, 23),
  DUSK = at(2026, 5, 10, 19);

/** A park game in which `dex` lives as a new resident (level/friendship set by the caller). */
function game(starter = 4, fenced = true) {
  const p = P.create(starter, 'Calm');
  // A repaired fence adds space: evolved forms are bigger (capacity has its own test with fenced = false).
  if (fenced) p.parks[0].habitats.meadow.fence = 1;
  return p;
}
function add(p, dex, o = {}) {
  const r = P.addResident(p, dex, Object.assign({ seed: 1, park: p.sel }, o));
  return r;
}
function openPark(p, biome, seed = 99) {
  const need = E.nextPark(p, biome); // the park slot's rank and fee plus the biome's own
  p.rep = Math.max(p.rep, E.RANKS[need.rank - 1][0]);
  p.coins = Math.max(p.coins, need.cost);
  const r = P.unlockPark(p, biome, { seed });
  assert.ok(r.ok, r.why);
  return r.park;
}
const ready = (p, r, now) => Ev.view(p, r, { now }).groups.filter(g => g.ready).map(g => g.to);
const canNow = (p, r, to, now) => ready(p, r, now).includes(to);
/** Same as `ready` without Leafeon: a repaired Meadow (the default test game) is also a level-2 habitat for it. */
const timeReady = (p, r, now) => ready(p, r, now).filter(t => t !== 470);
/** A well-kept Meadow: fence repaired, so its habitat level is 2. */
const repair = pk => (pk.habitats[pk.biome].fence = 1);

// ====================== data layer ======================

test('every species of G.DEX gets a valid park profile, and hand-authored entries override the defaults', () => {
  assert.ok(G.DEX.length > 900);
  const biomes = new Set(B.LIST.map(b => b.id));
  for (const d of G.DEX) {
    assert.ok(S.has(d.dex));
    const sp = S.get(d.dex);
    assert.ok(sp, 'profile of ' + d.dex);
    assert.equal(sp.dex, d.dex);
    assert.ok(sp.habitats.length >= 1 && sp.habitats.every(h => biomes.has(h)), `habitats of ${d.name}: ${sp.habitats}`);
    assert.ok(sp.roles.length >= 1 && sp.roles.every(r => S.ROLES[r]), `roles of ${d.name}`);
    assert.ok(S.SKILLS[sp.skill], `skill of ${d.name}`);
    assert.ok(S.skill(d.dex) && S.skill(d.dex).site, 'skill object');
    assert.equal(S.moves(d.dex).length, 2, 'two moves');
    assert.ok(S.moves(d.dex).every(m => m.name && m.type && m.power > 0), `moves of ${d.name}`);
    assert.ok(Number.isInteger(sp.size) && sp.size >= 1 && sp.size <= 4, `size of ${d.name}`);
    assert.ok(S.TEMPERS[sp.temper]);
    assert.ok(sp.catchBase >= 0.05 && sp.catchBase <= 0.5);
    assert.ok(Object.keys(S.SKILLS[sp.skill].fx).every(k => ['clean', 'berries', 'comfort', 'safety', 'capacity', 'coins', 'rest', 'discount'].includes(k)));
  }
  assert.equal(S.has(99999), false);
  assert.equal(S.get(99999), null);
  // Authored entries win and are untouched.
  assert.equal(S.authored(4), true);
  assert.equal(S.get(4), S.BY[4]);
  assert.equal(S.get(66).size, 2);
  // Derived profiles are deterministic and follow the species: bigger evolved forms, type-based skills.
  assert.deepEqual(clone(S.profileFor(6)), clone(S.profileFor(6)));
  assert.ok(S.get(5).size > S.get(4).size && S.get(6).size >= S.get(5).size, 'evolved forms take more space');
  assert.equal(S.get(5).skill, S.get(4).skill, 'Charmeleon keeps the fire worker skill of Charmander');
  assert.equal(S.get(134).skill, 'water_care', 'Vaporeon is a water species, not an Eevee clone');
  assert.ok(S.get(134).habitats.includes('lake'));
  assert.equal(S.get(197).moves ? S.moves(197)[0].type : '', 'dark');
});

test('every item has a Workshop recipe and every region find and lesson is valid', () => {
  for (const id of Object.keys(G.ITEMS_NEEDED)) {
    assert.ok(EC.ITEM_TIER[id], 'tier of ' + id);
    assert.ok(EC.TIERS[EC.ITEM_TIER[id]], 'tier table of ' + id);
    assert.ok(Ev.recipe(id).rank >= 1);
  }
  for (const id of Object.keys(EC.ITEM_TIER)) assert.ok(G.ITEMS_NEEDED[id], id + ' is not in G.ITEMS_NEEDED');
  for (const [region, list] of Object.entries(EC.REGION_FINDS)) {
    assert.ok(B.REGIONS[region], region);
    for (const [id, w] of list) assert.ok(G.ITEMS_NEEDED[id] && w > 0, id);
  }
  for (const [id, l] of Object.entries(EC.LESSONS)) assert.ok(l.name && l.power > 0 && l.rp > 0 && l.rank >= 1 && G.Types.mult(l.type, ['normal']) > 0, id);
  for (const [bio, id] of Object.entries(EC.HABITAT_ID)) assert.ok(B.has(bio) && G.EVOLUTION_HABITATS.includes(id), bio);
});

test('every achievement id is either obtainable or listed as deferred with a reason: nothing is silently impossible', () => {
  const ids = Object.keys(G.ACHIEVEMENT_DEFS);
  for (const id of Object.keys(EC.DEFERRED)) assert.ok(G.ACHIEVEMENT_DEFS[id], 'deferred id is real: ' + id);
  for (const id of ids) {
    const src = Ev.sourceOf(id);
    assert.ok(src, 'no source for ' + id);
    if (EC.DEFERRED[id]) {
      assert.equal(src.kind, 'deferred');
      assert.ok(EC.DEFERRED[id].length > 20, 'a clear reason for ' + id);
    } else assert.ok(src.text.length > 10 && src.kind !== 'deferred', id);
  }
  // Every non-deferred id can actually be earned through a rule (not just described).
  const p = game(),
    r = add(p, 25),
    q = add(p, 25);
  const earned = new Set();
  const take = ids => ids.forEach(a => earned.add(a));
  p.rp = 999;
  p.rep = 999;
  for (const l of Object.keys(EC.LESSONS)) {
    r.learned = [];
    take(Ev.learn(p, r.id, l).earned);
  }
  r.friend = q.friend = 80;
  take(Object.values(Ev.exchange(p, r.id, q.id).earned).flat());
  for (const l of Object.keys(EC.LESSONS)) for (let i = 0; i < 20; i++) take(Ev.onMove(r, l));
  take(Ev.onSteps(r, 1000));
  take(Ev.onHit(r, 2));
  take(Ev.achievementsOf(p, r));
  // (the twelve ids of milestones.js are earned through their own rules: tests/park-milestones.test.cjs earns every one of them)
  const reachable = ids.filter(id => !EC.DEFERRED[id] && !P.Milestones.IDS.includes(id) && !/^(gender|fate_|stats_|party_with)/.test(id));
  for (const id of P.Milestones.IDS) assert.ok(G.ACHIEVEMENT_DEFS[id] && Ev.sourceOf(id).kind !== 'deferred' && Ev.sourceOf(id).text.length > 30, id);
  assert.deepEqual(Object.keys(EC.DEFERRED), [], 'nothing is deferred any more');
  for (const id of reachable) assert.ok(earned.has(id), 'cannot be earned: ' + id);
  // Party achievements come from an expedition team (see the expedition test).
  assert.ok(ids.filter(id => /^party_with/.test(id)).every(id => Ev.sourceOf(id).kind === 'party'));
  // Traits come with the individual.
  assert.ok(['gender:male', 'gender:female'].some(id => earned.has(id)) && ['fate_a', 'fate_b'].some(id => earned.has(id)));
});

// ====================== the six triggers, end to end ======================

test('LEVEL: Charmander becomes Charmeleon at level 16, and only when the player confirms', () => {
  const p = game(4);
  const r = p.residents[0];
  assert.equal(r.dex, 4);
  assert.equal(canNow(p, r, 5, NOON), false);
  const v = Ev.view(p, r, { now: NOON });
  assert.match(v.hint.text, /level 16/, 'research note names the missing level');
  assert.equal(v.ready, false);
  // Experience: park work, drills and expeditions all feed it (carry-over into the next level).
  const up = P.gainXp(r, 5000);
  assert.ok(up > 0 && r.lvl >= 16);
  assert.equal(canNow(p, r, 5, NOON), true);
  assert.equal(r.dex, 4, 'ready is not evolved: the player has to confirm');
  assert.ok(Ev.readyList(p, NOON).some(x => x.r === r && x.targets.includes(5)));
  // Experience curve and caps.
  const t = P.create(4, 'Calm').residents[0];
  t.lvl = 5;
  t.xp = 0;
  P.gainXp(t, 10);
  assert.equal(t.lvl, 5 + 0, 'a few points do not level yet (needs 18)');
  P.gainXp(t, 8);
  assert.equal(t.lvl, 6);
  t.lvl = 100;
  assert.equal(P.gainXp(t, 999), 0);
  assert.equal(t.xp, 0);
});

test('LEVEL sources: duty ticks, drills and expeditions give experience; drills cost stamina and a berry', () => {
  const p = game(4);
  const r = p.residents[0];
  assert.ok(r.job, 'the starter works');
  const xp0 = r.xp;
  P.tick(p, 3);
  assert.equal(r.xp - xp0, 3 * EC.XP.duty, 'one point per park day on duty');
  const rest = p.residents[1];
  assert.equal(rest.xp, 0 + (rest.job ? 3 : 0));
  const st = r.stamina,
    b = p.berries;
  const d = Ev.drill(p, r.id, 'atk');
  assert.ok(d.ok);
  assert.equal(r.stamina, st - EC.DRILL.stamina);
  assert.equal(p.berries, b - EC.DRILL.berries);
  assert.equal(r.cnt.train_atk, 1);
  r.stamina = 0;
  assert.equal(Ev.drill(p, r.id, 'def').ok, false);
  assert.equal(Ev.drill(p, r.id, 'speed').ok, false);
});

test('FRIENDSHIP: Pichu becomes Pikachu at friendship 85; sharing berries raises it with shrinking steps', () => {
  const p = game(7);
  const r = add(p, 172, { friend: 84.6 });
  assert.equal(canNow(p, r, 25, NOON), false, '84.6 counts as 84');
  r.friend = 85;
  assert.equal(canNow(p, r, 25, NOON), true);
  const q = add(p, 172, { friend: 20 });
  const b = p.berries;
  assert.equal(Ev.feed(p, q.id).gain, 3);
  assert.equal(q.friend, 23);
  assert.equal(p.berries, b - 1);
  q.friend = 70;
  assert.equal(Ev.feed(p, q.id).gain, 2);
  q.friend = 90;
  assert.equal(Ev.feed(p, q.id).gain, 1);
  q.friend = 100;
  assert.equal(Ev.feed(p, q.id).ok, false);
  p.berries = 0;
  q.friend = 10;
  assert.equal(Ev.feed(p, q.id).ok, false);
  // Expeditions raise friendship too.
  const m = P.create(7, 'Calm');
  const crew = [m.residents[0], m.residents.find(x => x.dex === 16), m.residents.find(x => x.dex === 25)];
  const f0 = crew.map(x => x.friend);
  assert.ok(X.start(m, crew.map(x => x.id), 'p1', 5).ok);
  X.finish(m, fx.result(G, m, { outcome: 'retreated', trailComplete: false }));
  crew.forEach((x, i) => assert.equal(x.friend, f0[i] + EC.BOND.expedition.retreat));
});

test('ITEM: Pikachu needs a Thunder Stone for Raichu; the stone is consumed; the Workshop crafts it', () => {
  const p = game(7);
  const r = add(p, 25);
  assert.equal(canNow(p, r, 26, NOON), false);
  const fail = Ev.evolve(p, r.id, 26, { now: NOON });
  assert.equal(fail.ok, false);
  assert.match(fail.why, /Thunder Stone/);
  assert.equal(r.dex, 25, 'a failed attempt changes nothing');
  // Craft: coins, research and rank are checked and paid.
  p.coins = 10;
  p.rp = 0;
  const c0 = Ev.canCraft(p, 'thunder_stone');
  assert.equal(c0.ok, false);
  assert.match(c0.why, /80 coins/);
  p.coins = 200;
  p.rp = 20;
  assert.ok(Ev.craft(p, 'thunder_stone').ok);
  assert.equal(p.coins, 120);
  assert.equal(p.rp, 15);
  assert.equal(Ev.countOf(p, 'thunder_stone'), 1);
  assert.equal(canNow(p, r, 26, NOON), true);
  const done = Ev.evolve(p, r.id, 26, { now: NOON });
  assert.ok(done.ok);
  assert.deepEqual(clone(done.consumed), ['thunder_stone']);
  assert.equal(Ev.countOf(p, 'thunder_stone'), 0);
  assert.equal(p.items.thunder_stone, undefined, 'an empty stack is removed');
  assert.equal(r.dex, 26);
  // Exotic items are gated by reputation rank.
  p.coins = 999;
  p.rp = 999;
  p.rep = 0;
  const ex = Ev.canCraft(p, 'dragon_scale');
  assert.equal(ex.ok, false);
  assert.match(ex.why, /rank 3/);
  p.rep = 30;
  assert.ok(Ev.craft(p, 'dragon_scale').ok);
});

test('ITEM consumption: two items are only used when the edge asks for them, one of each', () => {
  const p = game(7);
  p.rp = 999;
  p.rep = 999;
  const r = add(p, 79); // Slowpoke -> Slowking: King's Rock + bond exchange (or Galarica Wreath)
  const mate = add(p, 25);
  r.friend = mate.friend = 80;
  p.items = { kings_rock: 2, thunder_stone: 1 };
  assert.equal(canNow(p, r, 199, NOON), false, 'needs the bond exchange too');
  assert.ok(Ev.exchange(p, r.id, mate.id).ok);
  assert.equal(canNow(p, r, 199, NOON), true);
  assert.ok(Ev.evolve(p, r.id, 199, { now: NOON }).ok);
  assert.deepEqual(clone(p.items), { kings_rock: 1, thunder_stone: 1 });
});

test('TIME: Eevee needs friendship AND the right time: Espeon by day, Umbreon at night', () => {
  const p = game(7);
  const r = add(p, 133, { friend: 70 });
  assert.deepEqual(clone(timeReady(p, r, NOON)), [196]);
  assert.deepEqual(clone(timeReady(p, r, NIGHT)), [197]);
  assert.deepEqual(clone(timeReady(p, r, DUSK)), [], 'dusk is neither day nor night');
  r.friend = 60;
  assert.deepEqual(clone(timeReady(p, r, NIGHT)), [], 'friendship is still needed');
  r.friend = 70;
  const g = Ev.view(p, r, { now: NIGHT }).groups.find(x => x.to === 196);
  assert.equal(g.ready, false);
  assert.match(g.edges[0].reasons.join(' '), /during the day/);
  const night = Ev.evolve(p, r.id, 197, { now: NIGHT });
  assert.ok(night.ok);
  assert.equal(r.dex, 197);
});

test('the clock: day / dusk / night from the local hour, and a deterministic full moon', () => {
  assert.ok(['night', 'full_moon'].includes(Ev.timeOf(at(2026, 5, 10, 5))));
  assert.equal(Ev.timeOf(at(2026, 5, 10, 6)), 'day');
  assert.equal(Ev.timeOf(at(2026, 5, 10, 17)), 'day');
  assert.equal(Ev.timeOf(at(2026, 5, 10, 18)), 'dusk');
  assert.equal(Ev.timeOf(at(2026, 5, 10, 19)), 'dusk');
  assert.ok(['night', 'full_moon'].includes(Ev.timeOf(at(2026, 5, 10, 20))));
  const full = EC.MOON.refNewMoon + (300 + 0.5) * EC.MOON.cycleDays * 86400000;
  assert.equal(Ev.isFullMoon(full), true);
  assert.equal(Ev.isFullMoon(full + 10 * 86400000), false);
  assert.equal(Ev.isFullMoon(full + 15 * 86400000), false);
  const d = new Date(full);
  assert.equal(Ev.timeOf(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 0).getTime()), 'full_moon');
  assert.equal(Ev.timeOf(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0).getTime()), 'day');
  // A full-moon night also satisfies a plain 'night' condition (helper rule).
  const p = game(7);
  const r = add(p, 133, { friend: 70 });
  const night = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 0).getTime();
  assert.deepEqual(clone(timeReady(p, r, night)), [197]);
});

test('WEATHER: rain-like park weather satisfies "rain" (Sliggoo needs level 50 and rain)', () => {
  const p = game(7);
  openPark(p, 'forest');
  const pk = p.parks[1];
  const r = add(p, 705, { park: pk.id });
  r.lvl = 50;
  let rainy = 0,
    dry = 0;
  for (let slot = 0; slot < 200 && !(rainy && dry); slot++) {
    const now = slot * B.WEATHER_MS + 1000;
    const id = B.weatherNow(pk.biome, pk.seed, now).id;
    const wet = Ev.weatherOf(pk, now) === 'rain';
    assert.equal(wet, EC.RAIN.includes(id));
    if (wet && !rainy) {
      rainy = now;
      assert.equal(canNow(p, r, 706, now), true);
    }
    if (!wet && !dry) {
      dry = now;
      assert.equal(canNow(p, r, 706, now), false);
    }
  }
  assert.ok(rainy && dry);
});

test('HABITAT MILESTONE: levels follow fence and health; Eevee becomes Leafeon in a level-2 Meadow, Glaceon in a Cold Reserve', () => {
  const p = game(7);
  const pk = p.parks[0];
  const r = add(p, 133, { friend: 20 });
  // Level 1: the damaged Meadow. The reason says what is missing.
  pk.habitats.meadow = { clean: 0, fence: 0 };
  assert.equal(Ev.habitatLevel(pk, 'meadow', { overall: 59 }), 1);
  assert.equal(Ev.habitatLevel(pk, 'meadow', { overall: 60 }), 2, 'a Good park is level 2 even before the fence');
  p.berries = 0;
  assert.equal(Ev.world(p, NOON).parks.p1.habitats[0].level, 1);
  const lv1 = Ev.view(p, r, { now: NOON }).groups.find(g => g.to === 470);
  assert.equal(lv1.ready, false);
  assert.ok(lv1.edges.some(e => /Meadow is level 1; it needs level 2/.test(e.reasons.join(' '))));
  // Repairing the fence is the upgrade: level 2 -> Leafeon is possible without any item.
  repair(pk);
  assert.ok(Ev.world(p, NOON).parks.p1.habitats[0].level >= 2);
  assert.equal(canNow(p, r, 470, NOON), true);
  const used = Ev.evolve(p, r.id, 470, { now: NOON });
  assert.ok(used.ok);
  assert.deepEqual(clone(used.consumed), [], 'the habitat edge uses no item');
  assert.equal(r.dex, 470);
  // Extra zones count as habitats of the park (a Forest grove in a Meadow).
  p.coins = 999;
  assert.ok(H.addZone(p, pk, 'forest').ok);
  const ids = Ev.world(p, NOON).parks.p1.habitats.map(h => h.id);
  assert.deepEqual(clone(ids), ['meadow', 'forest']);
  // Cold Reserve: a real park of the game since step 2 (it asks rank 3 and a fee: openPark pays them).
  const q = game(7);
  const cold = openPark(q, 'cold');
  const e = add(q, 133, { park: cold.id });
  repair(cold);
  assert.equal(Ev.world(q, NOON).parks[cold.id].habitats[0].id, 'cold_reserve');
  assert.equal(canNow(q, e, 471, NOON), true, 'Glaceon through the Cold Reserve habitat');
  repair(q.parks[0]);
  const m = add(q, 133, { park: 'p1' });
  assert.equal(canNow(q, m, 471, NOON), false, 'a Meadow resident has no Cold Reserve');
  assert.match(Ev.view(q, m, { now: NOON }).groups.find(g => g.to === 471).edges[0].reasons[0], /Cold Reserve/);
  q.items.ice_stone = 1;
  assert.equal(canNow(q, m, 471, NOON), true, 'or Glaceon through an Ice Stone');
  const res = Ev.evolve(q, m.id, 471, { now: NOON });
  assert.deepEqual(clone(res.consumed), ['ice_stone']);
});

test('POWER GARDEN: a Magneton evolves into Magnezone in a level-2 Power Garden with no item, and not in a Meadow', () => {
  const q = game(7);
  const power = openPark(q, 'power');
  assert.equal(EC.HABITAT_ID.power, 'power_garden');
  const mag = add(q, 82, { park: power.id });
  assert.equal(Ev.world(q, NOON).parks[power.id].habitats[0].id, 'power_garden');
  repair(power);
  assert.equal(canNow(q, mag, 462, NOON), true, 'Magnezone through the Power Garden habitat');
  const away = add(q, 82, { park: 'p1' });
  repair(q.parks[0]);
  assert.equal(canNow(q, away, 462, NOON), false, 'a Meadow resident has no Power Garden');
  assert.match(Ev.view(q, away, { now: NOON }).groups.find(g => g.to === 462).edges[0].reasons[0], /Power Garden/);
  const done = Ev.evolve(q, mag.id, 462, { now: NOON });
  assert.ok(done.ok);
  assert.deepEqual(clone(done.consumed), [], 'the habitat edge uses no item');
  assert.equal(mag.dex, 462);
});

test('the four new biomes have no evolution habitat of their own: their zones still count (a Swamp park with a Forest grove)', () => {
  // (the park's health follows the weather of its 10-minute slot of the REAL clock, and in a harsh slot the swamp is not a level-2 habitat: the clock is pinned so the test never depends on the hour it runs)
  const realNow = Date.now;
  Date.now = () => NOON + 2 * 600000; // a slot whose weather suits the swamp (some slots are too harsh for a level-2 habitat)
  try {
    const q = game(7);
    for (const b of ['swamp', 'highland', 'coast', 'desert']) assert.equal(EC.HABITAT_ID[b], undefined, b);
    const swamp = openPark(q, 'swamp');
    q.coins = 999;
    assert.ok(H.addZone(q, swamp, 'forest').ok);
    assert.deepEqual(clone(Ev.world(q, NOON).parks[swamp.id].habitats.map(h => h.id)), ['swamp', 'forest']);
    repair(swamp);
    const e = add(q, 133, { park: swamp.id });
    assert.equal(canNow(q, e, 470, NOON), true, 'Leafeon through the Forest grove of a Swamp park');
  } finally {
    Date.now = realNow;
  }
});

test('branching evolutions list every branch and which are possible now: Eevee, Tyrogue, Wurmple', () => {
  const p = game(7);
  repair(p.parks[0]);
  p.items = { water_stone: 1 };
  const e = add(p, 133, { friend: 70 });
  const v = Ev.view(p, e, { now: NOON });
  assert.deepEqual(clone(v.groups.map(g => g.to)).sort((a, b) => a - b), [134, 135, 136, 196, 197, 470, 471, 700]);
  assert.deepEqual(clone(ready(p, e, NOON)).sort((a, b) => a - b), [134, 196, 470]);
  assert.ok(v.groups.every(g => g.edges.length >= 1 && g.edges.every(x => x.conditions.length >= 1)));
  assert.equal(v.groups.find(g => g.to === 470).edges.length, 3, 'alternatives to the same species stay separate');
  // Pick the alternative explicitly: the Leaf Stone edge is not met, the habitat one is.
  const alts = v.groups.find(g => g.to === 470).edges;
  assert.equal(Ev.evolve(p, e.id, 470, { edge: alts.find(a => a.items.length).index, now: NOON }).ok, false);
  // Tyrogue: Attack vs Defense decides, by the drills it did.
  const branch = (atk, def) => {
    const t = add(p, 236);
    t.lvl = 20;
    t.cnt.train_atk = atk;
    t.cnt.train_def = def;
    return clone(ready(p, t, NOON));
  };
  assert.deepEqual(branch(3, 1), [106]);
  assert.deepEqual(branch(1, 3), [107]);
  assert.deepEqual(branch(2, 2), [237]);
  assert.deepEqual(branch(0, 0), [237], 'no drills is balanced');
  // Wurmple: a hidden fate, decided at creation and stable forever.
  const seen = { a: null, b: null };
  for (let i = 1; i < 60 && !(seen.a && seen.b); i++) {
    const w = add(p, 265, { seed: i });
    w.lvl = 7;
    seen[w.fate] = seen[w.fate] || w;
  }
  assert.ok(seen.a && seen.b, 'both fates occur');
  assert.deepEqual(clone(ready(p, seen.a, NOON)), [266]);
  assert.deepEqual(clone(ready(p, seen.b, NOON)), [268]);
  assert.equal(Ev.view(p, seen.a, { now: NOON }).groups.find(g => g.to === 268).edges[0].reasons.join('|').includes('Fate B'), true);
});

test('TRAITS: gender and fate come from the seed once and never change (not even by evolving or reloading)', () => {
  assert.deepEqual(clone(P.traitsOf(7, 12)), clone(P.traitsOf(7, 12)));
  const seen = new Set();
  for (let i = 1; i < 80; i++) seen.add(P.traitsOf(3, i).gender + P.traitsOf(3, i).fate);
  assert.equal(seen.size, 4, 'all four combinations occur');
  const a = P.create(4, 'Calm'),
    b = P.create(4, 'Calm');
  assert.deepEqual(
    a.residents.map(r => [r.gender, r.fate]),
    b.residents.map(r => [r.gender, r.fate]),
    'the same game start gives the same individuals'
  );
  const r = a.residents[0],
    before = [r.gender, r.fate];
  P.gainXp(r, 9999);
  assert.ok(Ev.evolve(a, r.id, 5, { now: NOON }).ok);
  assert.deepEqual([r.gender, r.fate], before);
  assert.deepEqual(clone(P.sanitize(clone(a)).residents[0].gender), before[0]);
  // Gender decides Kirlia's Dawn Stone branch.
  const p = game(7);
  p.items = { dawn_stone: 1 };
  const k = add(p, 281);
  k.gender = 'female';
  assert.equal(canNow(p, k, 475, NOON), false);
  k.gender = 'male';
  assert.equal(canNow(p, k, 475, NOON), true);
});

test('ACHIEVEMENT: bond exchange between two friendly residents (Machoke -> Machamp)', () => {
  const p = game(7);
  const a = add(p, 67, { friend: 50 }),
    b = add(p, 25, { friend: 60 });
  assert.equal(canNow(p, a, 68, NOON), false);
  const why = Ev.view(p, a, { now: NOON }).hint;
  assert.match(why.text, /Bond Exchange/);
  assert.match(Ev.sourceOf('bond_trade').text, /bond exchange/i);
  // Rules: friendly, rested, same park, two different residents.
  a.friend = 30;
  assert.match(Ev.exchangeProblem(p, a, b), /friendship 40/);
  a.friend = 50;
  a.stamina = 0;
  assert.match(Ev.exchangeProblem(p, a, b), /too tired/);
  a.stamina = 10;
  assert.match(Ev.exchangeProblem(p, a, a), /two different/);
  openPark(p, 'forest');
  const far = add(p, 25, { park: 'p2', friend: 80 });
  assert.match(Ev.exchangeProblem(p, a, far), /different parks/);
  const f0 = [a.friend, b.friend],
    s0 = [a.stamina, b.stamina];
  const res = Ev.exchange(p, a.id, b.id);
  assert.ok(res.ok);
  assert.ok(a.ach.bond_trade && b.ach.bond_trade);
  assert.deepEqual([a.stamina, b.stamina], [s0[0] - 2, s0[1] - 2]);
  assert.deepEqual([a.friend, b.friend], [f0[0] + 4, f0[1] + 4]);
  assert.equal(a.hist[0].k, 'bond');
  assert.equal(canNow(p, a, 68, NOON), true);
  assert.ok(Ev.evolve(p, a.id, 68, { now: NOON }).ok);
  assert.equal(a.dex, 68);
  assert.equal(b.dex, 25, 'the partner is unchanged');
  // The partner species could matter (Karrablast needs a Shelmet), but Shelmet is not in the Pokédex: a Bug-type friend stands in (milestones.js).
  assert.equal(Ev.sourceOf('trade_with:shelmet').kind, 'exchange');
  assert.match(Ev.sourceOf('trade_with:shelmet').text, /Bug-type/);
  const k = add(p, 588, { friend: 80 });
  assert.equal(canNow(p, k, 589, NOON), false);
  assert.equal(Ev.view(p, k, { now: NOON }).groups[0].edges[0].conditions[0].deferred, undefined, 'it is no longer deferred');
  const bug = add(p, 10, { friend: 80 }); // a Caterpie
  const x = Ev.exchange(p, k.id, bug.id);
  assert.equal(x.ok, true);
  assert.ok(k.ach['trade_with:shelmet'], 'the Bug-type friend counted as the Shelmet');
  assert.equal(canNow(p, k, 589, NOON), true);
  // another Karrablast is no stand-in
  const k2 = add(p, 588, { friend: 80 }),
    k3 = add(p, 588, { friend: 80, seed: 2 });
  Ev.exchange(p, k2.id, k3.id);
  assert.ok(!k2.ach['trade_with:shelmet'], 'a Karrablast does not stand in for a Shelmet');
});

test('ACHIEVEMENT: lessons, move counters, steps, damage and party composition', () => {
  const p = game(7);
  p.rp = 100;
  p.rep = 30;
  // learn_move (Aipom -> Ambipom needs Double Hit)
  const a = add(p, 190);
  assert.equal(canNow(p, a, 424, NOON), false);
  assert.match(Ev.view(p, a, { now: NOON }).hint.text, /Double Hit/);
  assert.equal(Ev.learn(p, a.id, 'double_hit').ok, true);
  assert.equal(p.rp, 90);
  assert.ok(a.ach['learn_move:double_hit']);
  assert.deepEqual(clone(a.learned), ['double_hit']);
  assert.equal(Ev.learn(p, a.id, 'double_hit').ok, false, 'already known');
  assert.equal(canNow(p, a, 424, NOON), true);
  assert.equal(Ev.movesOf(a).length, 3, 'two species skills plus the lesson');
  // learn_move_type: any Fairy move (Eevee -> Sylveon needs friendship 40 and one).
  const e = add(p, 133, { friend: 45 });
  assert.equal(canNow(p, e, 700, NOON), false);
  Ev.learn(p, e.id, 'disarming_voice');
  assert.ok(e.ach['learn_move_type:fairy']);
  assert.equal(canNow(p, e, 700, NOON), true);
  // Rank and research gate a lesson; the bag of lessons is limited.
  p.rep = 0;
  assert.match(Ev.canLearn(p, e.id, 'ancient_power').why, /rank 2/);
  p.rep = 30;
  p.rp = 1;
  assert.match(Ev.canLearn(p, e.id, 'rollout').why, /research/);
  p.rp = 999;
  for (const l of ['rollout', 'stomp', 'taunt']) Ev.learn(p, e.id, l);
  assert.match(Ev.canLearn(p, e.id, 'mimic').why, /keep 4/);
  // use_move: 20 uses of Rage Fist (Primeape -> Annihilape).
  const m = add(p, 57);
  Ev.learn(p, m.id, 'rage_fist');
  for (let i = 0; i < 19; i++) Ev.onMove(m, 'rage_fist');
  assert.equal(canNow(p, m, 979, NOON), false);
  Ev.onMove(m, 'rage_fist');
  assert.equal(canNow(p, m, 979, NOON), true);
  assert.equal(m.cnt['use:rage_fist'], 20);
  // damage_taken: 49 damage in ONE battle (25 per stamina), the count restarts after each battle.
  const d = add(p, 562);
  assert.deepEqual(clone(Ev.onHit(d, 1)), []);
  assert.deepEqual(clone(Ev.onHit(d, 1)), ['damage_taken:49']);
  const d2 = add(p, 562);
  Ev.onHit(d2, 1);
  Ev.onBattleEnd(p, { team: [d2.id] });
  assert.deepEqual(clone(Ev.onHit(d2, 1)), [], 'a new battle starts from zero');
  // walk_steps: 120 steps per node for the lead; two full expeditions reach 1000.
  const w = add(p, 922);
  Ev.onSteps(w, 600);
  assert.equal(canNow(p, w, 923, NOON), false);
  Ev.onSteps(w, 600);
  assert.equal(canNow(p, w, 923, NOON), true);
});

test('ACHIEVEMENT: an expedition feeds steps, party achievements and experience; a Dark-type teammate unlocks Pancham', () => {
  const p = game(7);
  const pan = add(p, 674);
  pan.lvl = 32;
  const dark = add(p, 215); // Sneasel: dark/ice
  const third = add(p, 25);
  for (const r of [pan, dark, third]) r.stamina = 10;
  assert.equal(canNow(p, pan, 675, NOON), false);
  assert.ok(X.start(p, [pan.id, dark.id, third.id], 'p1', 11).ok);
  const xp0 = pan.xp + pan.lvl * 1000;
  const out = X.finish(p, fx.result(G, p, { stats: { dist: 150, gathers: 3, cleared: 1, rests: 1, encounters: 0 } }));
  assert.equal(pan.cnt.steps, 150 * EC.COUNT.stepsPerTile, 'the lead walks every tile (4 steps each)');
  assert.equal(dark.cnt.steps, undefined, 'only the lead walks');
  assert.ok(pan.ach['party_with_type:dark']);
  assert.ok(out.earned.some(e => e.id === pan.id && e.ach.includes('party_with_type:dark')));
  assert.ok(pan.lvl * 1000 + pan.xp > xp0, 'the team earned experience');
  assert.equal(canNow(p, pan, 675, NOON), true);
  // Species party: Mantyke needs a Remoraid on the team.
  const q = game(7);
  const man = add(q, 458),
    rem = add(q, 223),
    t3 = add(q, 25);
  [man, rem, t3].forEach(r => (r.stamina = 10));
  X.start(q, [man.id, rem.id, t3.id], 'p1', 12);
  Ev.onExpeditionEnd(q, { team: q.expedition.team, how: 'retreat', node: 2 });
  assert.ok(man.ach['party_with:remoraid']);
  assert.equal(canNow(q, man, 226, NOON), true);
});

test('a DEFERRED achievement (the plumbing stays for any future one) shows as "not available yet" in the view and never counts as met', () => {
  const p = game(7);
  p.items = { prism_scale: 1 };
  const f = add(p, 349); // Feebas: showcase OR Prism Scale + bond exchange
  EC.DEFERRED.beauty_showcase = 'Needs a visitor showcase event, which the park does not have yet.'; // a pretend deferral
  try {
  const g = Ev.view(p, f, { now: NOON }).groups[0];
  const showcase = g.edges[0].conditions[0];
  assert.equal(showcase.v, 'beauty_showcase');
  assert.ok(showcase.deferred && showcase.deferred.length > 20);
  assert.equal(showcase.met, false);
  assert.equal(g.ready, false);
  // The research note prefers a way that is possible today (the Prism Scale route).
  assert.match(Ev.view(p, f, { now: NOON }).hint.text, /Bond Exchange/);
  assert.doesNotMatch(Ev.view(p, f, { now: NOON }).hint.text, /not available yet/);
  } finally {
    delete EC.DEFERRED.beauty_showcase;
  }
  // ...and says so honestly when the only way is deferred (Gimmighoul-style: tower events).
  const k = add(p, 891);
  const hint = Ev.view(p, k, { now: NOON }).hint;
  assert.ok(hint && hint.how.length > 20);
});

// ====================== confirm / delay semantics ======================

test('delaying changes nothing: viewing, listing and "not now" never touch the save; confirming keeps identity and history', () => {
  const p = game(4);
  const r = p.residents[0];
  r.nick = 'Blaze';
  r.friend = 77;
  r.lvl = 16;
  r.stamina = 6.5;
  r.hist = [{ at: 5, k: 'bond', from: 4, to: 25, lvl: 9, park: 'p1' }];
  const before = JSON.stringify(p);
  for (let i = 0; i < 5; i++) {
    Ev.view(p, r, { now: NOON });
    Ev.readyList(p, NOON);
    Ev.world(p, NOON);
  }
  assert.equal(JSON.stringify(p), before, 'looking is free: not one field changed');
  assert.equal(canNow(p, r, 5, NOON), true);
  // Waiting any amount of time is fine: it stays possible.
  P.tick(p, 3);
  assert.equal(canNow(p, r, 5, NOON), true);
  const id = r.id,
    job = r.job,
    lvl = r.lvl,
    friend = r.friend,
    stamina = r.stamina,
    park = r.park;
  const rp0 = p.rp,
    rep0 = p.rep;
  const res = Ev.evolve(p, id, 5, { now: NOON });
  assert.ok(res.ok && res.first);
  assert.equal(r.id, id);
  assert.equal(r.dex, 5);
  assert.equal(r.nick, 'Blaze');
  assert.equal(r.friend, friend);
  assert.equal(r.lvl, lvl);
  assert.equal(r.stamina, stamina);
  assert.equal(r.job, job);
  assert.equal(r.park, park);
  assert.equal(r.skill, 'ember_warmth');
  assert.ok(S.get(5).roles.includes(r.role));
  assert.equal(r.hist.length, 2, 'earlier history stays, the evolution is added');
  assert.deepEqual(clone(r.hist[0]), { at: 5, k: 'bond', from: 4, to: 25, lvl: 9, park: 'p1' });
  assert.deepEqual(clone([r.hist[1].k, r.hist[1].from, r.hist[1].to]), ['evolve', 4, 5]);
  assert.ok(p.seen[5] && p.caught[5], 'the Pokédex learns the new species');
  assert.equal(p.stats.evolutions, 1);
  assert.deepEqual(clone(res.reward), { rp: EC.REWARD.rp, rep: EC.REWARD.rep });
  assert.equal(p.rp, rp0 + EC.REWARD.rp);
  assert.equal(p.rep, rep0 + EC.REWARD.rep);
  assert.equal(p.evos[5], 1);
  // The first evolution into a species pays once; the next one is free of reward but works.
  const s2 = add(p, 4);
  s2.lvl = 16;
  const again = Ev.evolve(p, s2.id, 5, { now: NOON });
  assert.ok(again.ok);
  assert.equal(again.first, false);
  assert.deepEqual(clone(again.reward), { rp: 0, rep: 0 });
  // Nothing more to evolve into right now, and a wrong target is refused politely.
  assert.equal(Ev.evolve(p, id, 5, { now: NOON }).ok, false);
  assert.match(Ev.evolve(p, id, 25, { now: NOON }).why, /cannot evolve into/);
  assert.equal(Ev.evolve(p, 999999, 5).ok, false);
  // The record is still a valid save.
  const clean = P.sanitize(clone(p));
  assert.deepEqual(clone(P.sanitize(clone(clean))), clone(clean));
});

test('a resident out on an expedition does not evolve until it is back; its expedition is unaffected', () => {
  const p = game(7);
  const r = p.residents[0];
  const crew = [r, p.residents.find(x => x.dex === 16), p.residents.find(x => x.dex === 25)];
  P.gainXp(r, 9999);
  assert.ok(X.start(p, crew.map(x => x.id), 'p1', 3).ok);
  const res = Ev.evolve(p, r.id, 8, { now: NOON });
  assert.equal(res.ok, false);
  assert.match(res.why, /expedition/);
  X.finish(p, fx.result(G, p, { outcome: 'retreated', trailComplete: false }));
  assert.ok(Ev.evolve(p, r.id, 8, { now: NOON }).ok);
});

test('CAPACITY: a bigger evolved form needs room; the reason and the parks with room are shown; caring is never blocked', () => {
  const p = game(4, false);
  const r = p.residents[0];
  P.gainXp(r, 9999);
  assert.equal(S.get(5).size, 2);
  const pk = p.parks[0];
  const cap = () => H.health(p, pk).capacity;
  // 9/10 used: one more unit fits.
  assert.equal(cap().used, 9);
  assert.equal(Ev.capacity(p, r, 5).ok, true);
  // Fill the Meadow to the brim: now the evolved form does not fit.
  add(p, 16);
  assert.equal(cap().used, cap().max);
  const c = Ev.capacity(p, r, 5);
  assert.equal(c.ok, false);
  assert.match(c.why, /no room for a Charmeleon/);
  assert.match(c.why, /10\/10/);
  const v = Ev.view(p, r, { now: NOON });
  assert.equal(v.ready, true, 'the conditions are met');
  assert.equal(v.canConfirm, false, 'but it cannot be confirmed yet');
  const blocked = Ev.evolve(p, r.id, 5, { now: NOON });
  assert.equal(blocked.ok, false);
  assert.match(blocked.why, /room/);
  assert.equal(r.dex, 4, 'nothing happened');
  // Caring for it is not blocked: berries, drills, job all work.
  assert.ok(Ev.feed(p, r.id).ok);
  assert.ok(Ev.drill(p, r.id, 'def').ok);
  assert.ok(H.setDuty(p, r.id, true).ok);
  // Ways out: another park with room, repairing the fence, or an evolved form that is not bigger.
  openPark(p, 'forest');
  const rooms = Ev.capacity(p, r, 5).rooms.map(x => x.id);
  assert.deepEqual(clone(rooms), ['p2'], 'the Forest park has room for it');
  p.coins = 100;
  assert.ok(H.repair(p, pk).ok);
  assert.equal(Ev.capacity(p, r, 5).ok, true, 'a repaired fence adds space');
  assert.ok(Ev.evolve(p, r.id, 5, { now: NOON }).ok);
  assert.ok(cap().used <= cap().max);
  // A form that is not bigger always fits, even in a crowded park.
  const q = game(4, false);
  add(q, 16);
  add(q, 16);
  const same = add(q, 10);
  same.lvl = 7;
  assert.equal(S.get(10).size, S.get(11).size);
  assert.equal(Ev.capacity(q, same, 11).ok, true);
});

test('MULTI-PARK: a resident evolves in its own park and biome; the other parks and its job location are untouched', () => {
  const p = game(4, false);
  const cave = openPark(p, 'cave');
  const r = p.residents[0];
  P.gainXp(r, 9999);
  r.stamina = 10;
  p.coins = 100;
  assert.ok(P.moveResident(p, r.id, cave.id).ok);
  assert.equal(r.park, cave.id);
  const w = Ev.world(p, NOON);
  assert.equal(w.parks[cave.id].habitats[0].id, 'cave');
  assert.equal(w.parks.p1.habitats[0].id, 'meadow');
  const others = JSON.stringify(p.residents.filter(x => x !== r));
  const meadowHealth = JSON.stringify(H.health(p, p.parks[0]).capacity);
  assert.ok(H.setDuty(p, r.id, true).ok);
  assert.equal(r.job, 'cave');
  assert.ok(Ev.evolve(p, r.id, 5, { now: NOON }).ok);
  assert.equal(r.park, cave.id);
  assert.equal(r.job, 'cave', 'still on duty in the cave');
  assert.equal(JSON.stringify(p.residents.filter(x => x !== r)), others);
  assert.equal(JSON.stringify(H.health(p, p.parks[0]).capacity), meadowHealth, 'the Meadow is unchanged');
  assert.equal(H.health(p, cave).capacity.used, H.sizeOf(r) + 0 * 1, 'the cave counts the new size');
  // Habitat conditions read the park the resident LIVES in.
  const e = add(p, 133, { park: cave.id });
  repair(p.parks[0]);
  assert.equal(canNow(p, e, 470, NOON), false, 'Leafeon needs a forest/meadow habitat: the cave is not');
  const m = add(p, 133, { park: 'p1' });
  assert.equal(canNow(p, m, 470, NOON), true, 'the same species living in the repaired Meadow can');
  // Weather is per park.
  for (const pk of p.parks) assert.equal(Ev.weatherOf(pk, NOON), EC.RAIN.includes(B.weatherNow(pk.biome, pk.seed, NOON).id) ? 'rain' : B.weatherNow(pk.biome, pk.seed, NOON).id);
});

// ====================== expedition finds ======================

test('expedition resource sites turn up evolution items: seeded per site, capped per trip, paid into the stock at the end', () => {
  const sites = n => Array.from({ length: n }, (_, i) => ({ id: i, kind: ['berries', 'herbs', 'ore', 'wood', 'cache'][i % 5] }));
  const trip = (seed, gathered) => {
    const p = game(7);
    const crew = [p.residents[0], p.residents.find(x => x.dex === 16), p.residents.find(x => x.dex === 25)];
    assert.ok(X.start(p, crew.map(x => x.id), 'p1', seed).ok);
    const out = X.finish(p, fx.result(G, p, { gathered }));
    return { p, out };
  };
  let found = null;
  for (let seed = 1; seed < 400 && !found; seed++) {
    const t = trip(seed, sites(3));
    if (Object.keys(t.out.items).length) found = { t, seed };
  }
  assert.ok(found, 'some seed finds something');
  const { t, seed } = found;
  const items = clone(t.out.items);
  const id = Object.keys(items)[0];
  assert.ok(G.ITEMS_NEEDED[id]);
  assert.ok(EC.REGION_FINDS.meadow_trail.some(([i]) => i === id) || Object.keys(EC.ITEM_TIER).includes(id));
  assert.equal(Ev.countOf(t.p, id), items[id], 'paid into the stock');
  assert.deepEqual(clone(trip(seed, sites(3)).out.items), items, 'the same seed and sites, the same find');
  // Few sites find nothing more than many do, and a trip never brings more than the cap.
  let most = 0,
    total = 0;
  for (let s2 = 1; s2 < 120; s2++) {
    const n = Object.values(trip(s2, sites(40)).out.items).reduce((a, b) => a + b, 0);
    most = Math.max(most, n);
    total += n;
  }
  assert.equal(most, EC.FIND.maxPerRun);
  assert.ok(total > 60, 'finds are common with many sites');
  assert.equal(Object.keys(trip(seed, []).out.items).length, 0, 'no gathered site, no find');
  // A berry bush is a quick pick (18%), the others a thorough one (40%): about right over many sites.
  let quick = 0,
    thorough = 0;
  for (let s2 = 1; s2 <= 300; s2++) {
    const p = game(7);
    const crew = [p.residents[0], p.residents.find(x => x.dex === 4 || x.dex === 7) || p.residents[1], p.residents.find(x => x.dex === 25)];
    const exp = { seed: s2, node: 1, team: crew.map(x => x.id), region: 'meadow_trail', loot: { items: {} } };
    if (Ev.findItem(p, exp, false)) quick++;
    exp.loot.items = {};
    if (Ev.findItem(p, exp, true)) thorough++;
  }
  assert.ok(quick > 30 && quick < 80, 'quick ' + quick + '/300');
  assert.ok(thorough > 95 && thorough < 150, 'thorough ' + thorough + '/300');
  // Tampered loot items are cleaned.
  const u = game(7);
  const crew = [u.residents[0], u.residents.find(x => x.dex === 16), u.residents.find(x => x.dex === 25)];
  X.start(u, crew.map(x => x.id), 'p1', 5);
  const bad = clone(u);
  bad.expedition.loot.items = { fire_stone: 3, bogus: 9, thunder_stone: -2, moon_stone: 1e9 };
  assert.deepEqual(clone(P.sanitize(bad).expedition.loot.items), { fire_stone: 3, moon_stone: 9 });
});

test('battle integration: lessons are battle skills, their use is counted, and hits count as damage', () => {
  const { p } = (() => {
    const p = toBattle(7);
    return { p };
  })();
  const exp = p.expedition;
  const lead = P.find(p, exp.team[0]);
  p.rp = 99;
  p.rep = 30;
  Ev.learn(p, lead.id, 'rage_fist');
  const idx = Ev.movesOf(lead).findIndex(m => m.id === 'rage_fist');
  assert.equal(idx, 2);
  const res = C.attack(p, exp, lead.id, idx);
  assert.ok(res.ok);
  assert.equal(lead.cnt['use:rage_fist'], 1);
  assert.match(res.msg, /Rage Fist/);
  assert.equal(C.attack(p, exp, lead.id, 9).ok, false, 'an unknown skill index is refused');
  // The battle ends: the per-battle damage counter is cleared.
  lead.cnt.battle = 3;
  C.retreat(p, exp);
  assert.equal(lead.cnt.battle, undefined);
});
function toBattle(starter) {
  const p = P.create(starter, 'Calm');
  const team = [p.residents[0].id, p.residents.find(r => r.dex === 16).id, p.residents.find(r => r.dex === 25).id];
  return fx.scene(G, p, team, 'p1', 77);
}

// ====================== saves ======================

test('migration: a version-2 save loads unchanged, gains the evolution fields once and keeps winning merges', () => {
  const p = game(4);
  p.rev = 7;
  const old = clone(p);
  old.v = 2;
  for (const r of old.residents) for (const k of ['xp', 'gender', 'fate', 'ach', 'cnt', 'learned', 'hist']) delete r[k];
  for (const k of ['items', 'ach', 'evos']) delete old[k];
  delete old.stats.evolutions;
  const q = P.sanitize(clone(old));
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 8, 'revision +1 once');
  assert.deepEqual(
    q.residents.map(r => [r.id, r.dex, r.nick, r.lvl, r.friend, r.stamina, r.job, r.park]),
    old.residents.map(r => [r.id, r.dex, r.nick, r.lvl, r.friend, r.stamina, r.job, r.park]),
    'every existing field is untouched'
  );
  for (const k of ['coins', 'rp', 'rep', 'berries']) assert.equal(q[k], old[k]);
  assert.deepEqual(clone(q.balls), clone(P.Balls.clean(old.balls)), 'the balls are the same, now per tier');
  assert.ok(q.residents.every(r => ['male', 'female'].includes(r.gender) && ['a', 'b'].includes(r.fate) && r.xp === 0 && r.hist.length === 0));
  assert.deepEqual(clone(q.items), {});
  assert.equal(q.stats.evolutions, 0);
  const again = P.sanitize(clone(q));
  assert.deepEqual(clone(again), clone(q), 'migrating twice changes nothing more (stable traits, same revision)');
  // A stale version-2 copy of the same save loses against the upgraded one.
  G.DB.playAsGuest();
  const a = clone(G.DB.save),
    b = clone(G.DB.save);
  a.updated = 1000;
  b.updated = 2000;
  a.park = clone(old);
  b.park = clone(q);
  assert.equal(G.DB.merge(a, b).park.rev, 8);
  // And through G.DB's load path.
  G.DB.save.park = clone(old);
  const loaded = P.load();
  assert.equal(loaded.v, P.VERSION);
  assert.equal(loaded.residents.length, old.residents.length);
});

test('sanitize repairs tampered evolution fields instead of trusting them', () => {
  const p = game(4);
  const bad = clone(p);
  bad.items = { fire_stone: 3, bogus: 2, thunder_stone: -1, moon_stone: 1e9, leaf_stone: 'many' };
  bad.ach = { bond_trade: 1, nonsense: 1 };
  bad.evos = { 5: 1, 99999: 1 };
  bad.stats.evolutions = -4;
  const r = bad.residents[0];
  r.xp = 1e12;
  r.gender = 'robot';
  r.fate = 'z';
  r.ach = { bond_trade: 1, 'learn_move:mimic': 'yes', fake: 1, '__proto__': 1 };
  r.cnt = { steps: 5, 'bad key!': 3, 'use:rage_fist': -4, big: 1e12, ['x'.repeat(40)]: 2 };
  r.learned = ['rollout', 'rollout', 'nope', 'stomp', 'mimic', 'taunt', 'twin_beam'];
  r.hist = [
    { k: 'evolve', from: 4, to: 5, at: 1, lvl: 9, park: 'p1' },
    { k: 'evil', from: 4 },
    'x',
    { k: 'lesson', m: 'zzz', from: 99999, to: 4, at: -5, lvl: 1000, park: '<script>' }
  ];
  bad.residents[1].xp = -50;
  bad.residents[1].lvl = 100;
  bad.residents[1].xp = 77;
  const q = P.sanitize(bad);
  assert.deepEqual(clone(q.items), { fire_stone: 3, moon_stone: 99 });
  assert.deepEqual(clone(q.ach), { bond_trade: 1 });
  assert.deepEqual(clone(q.evos), { 5: 1 });
  assert.equal(q.stats.evolutions, 0);
  const x = q.residents[0];
  assert.equal(x.xp, EC.xpToNext(x.lvl) - 1, 'experience never reaches the next level by itself');
  assert.ok(['male', 'female'].includes(x.gender) && ['a', 'b'].includes(x.fate));
  assert.deepEqual(clone(x.ach), { bond_trade: 1, 'learn_move:mimic': 1 });
  assert.deepEqual(clone(x.cnt), { steps: 5, big: 1e6 });
  assert.deepEqual(clone(x.learned), ['rollout', 'stomp', 'mimic', 'taunt']);
  assert.equal(x.hist.length, 2);
  assert.deepEqual(clone(x.hist[0]), { at: 1, k: 'evolve', from: 4, to: 5, lvl: 9, park: 'p1' });
  assert.deepEqual(clone(x.hist[1]), { at: 0, k: 'lesson', from: 0, to: 4, lvl: 100 });
  assert.equal(q.residents[1].xp, 0, 'a level-100 resident carries no experience');
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'sanitize is stable');
  // A tampered level alone cannot create an evolution: it only changes what the rules read, and the rules
  // still need the player to confirm.
  const t = game(4);
  t.residents[0].lvl = 100;
  assert.equal(t.residents[0].dex, 4);
});

test('evolution fields survive the round trip through the PokéSurvivor save', () => {
  const p = game(4);
  const r = p.residents[0];
  P.gainXp(r, 9999);
  Ev.evolve(p, r.id, 5, { now: NOON });
  p.items = { fire_stone: 2 };
  G.DB.playAsGuest();
  G.DB.save.park = clone(p);
  const q = P.load();
  assert.equal(q.residents[0].dex, 5);
  assert.equal(q.residents[0].hist.length, 1);
  assert.deepEqual(clone(q.items), { fire_stone: 2 });
  assert.deepEqual(clone(q.evos), { 5: 1 });
});
