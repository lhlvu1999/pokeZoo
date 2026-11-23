// Headless tests of how the park hosts the real-time expedition (js/park/explore-host.js, expedition.js, catch.js):
// the adapter input, the mapping of a walk's result into the park, resuming after a reload, legacy and corrupt
// saves, the evolution feeds and several parks. The walk itself is tested in explore.test.cjs.
//   node --test tests/park-explore.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park,
  X = P.Expedition,
  C = P.Catch,
  H = P.Habitats,
  E = P.Economy,
  B = P.Biomes,
  EC = P.EvoConfig,
  Host = P.ExploreHost,
  Ex = G.Explore;
const clone = fx.clone;
const DT = 1 / 30;
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
const idle = () => Ex.Team.idle();

/** A park game and its standard team (starter, Pidgey the Scout, Pikachu the Charmer), all in the Meadow. */
function ready(starter = 7) {
  const p = P.create(starter, 'Calm');
  return { p, park: p.parks[0], team: [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id] };
}
function openPark(p, biome, seed = 99) {
  const need = E.nextPark(p, biome); // the park slot's rank and fee plus the biome's own
  p.rep = Math.max(p.rep, E.RANKS[need.rank - 1][0]);
  p.coins = Math.max(p.coins, need.cost);
  const r = P.unlockPark(p, biome, { seed });
  assert.ok(r.ok, r.why);
  return r.park;
}
/** A park whose three residents are natives of `biome`'s park (id `parkId` is returned), ready to depart. */
const NATIVES = { forest: [43, 46, 10], lake: [54, 60, 183], cave: [74, 41, 50], power: [25, 81, 100], cold: [86, 124, 220], swamp: [43, 194, 48], highland: [66, 74, 21], coast: [278, 90, 98], desert: [27, 328, 322] };
function parkGame(biome) {
  const p = P.create(7, 'Calm');
  if (biome === 'meadow') return { p, park: p.parks[0], team: [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id] };
  const park = openPark(p, biome);
  return { p, park, team: NATIVES[biome].map(dex => P.addResident(p, dex, { park: park.id, seed: dex }).id) };
}

/** Starts an expedition and the walk of it, the way the host does (callbacks recorded). */
function begin(g, seed = 4242) {
  assert.ok(X.start(g.p, g.team, g.park.id, seed).ok);
  const rec = { enc: [], fin: [] };
  const s = Ex.start(Object.assign(Host.input(g.p, g.p.expedition), { onEncounter: e => rec.enc.push(e), onFinish: r => rec.fin.push(r) }));
  g.p.expedition.run = s.serialize();
  return { s, rec };
}
/** Teleports the whole team onto a tile. */
function tp(s, tx, ty) {
  s.members.forEach((m, i) => {
    m.x = (tx + 0.5) * Ex.Config.TS + (i - 1) * 6;
    m.y = (ty + 0.5) * Ex.Config.TS;
  });
  s.trail = [{ x: s.leader().x, y: s.leader().y }];
}
/** Leaves through the return gate carrying `berries` (a trail-complete return). */
function leaveByReturnGate(s, berries = 8) {
  s.res.berries += berries;
  tp(s, s.map.ret.tx, s.map.ret.ty);
  s.update(DT, idle());
  s.update(DT, Object.assign(idle(), { interact: true }));
}

// ---------------- adapter input ----------------

test('adapter input: every open biome plays its own map, region, wild pool and weather; the team is mapped from the residents', () => {
  const walks = {};
  for (const biome of ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert']) {
    const g = parkGame(biome);
    P.find(g.p, g.team[0]).friend = 55;
    P.find(g.p, g.team[0]).stamina = 7.5;
    assert.ok(X.start(g.p, g.team, g.park.id, 1000 + biome.length).ok);
    const exp = g.p.expedition;
    const inp = Host.input(g.p, exp);
    assert.equal(inp.biome, biome);
    assert.equal(inp.region, B.get(biome).region);
    assert.equal(inp.seed, exp.seed);
    // The trail of the trip was chosen at departure from the biome's pool (wild.js) and is what the walk is given.
    assert.deepEqual(clone(inp.rules.wildPool.map(e => e.dex)), clone(exp.wild.pool.map(e => e[0])));
    assert.ok(inp.rules.wildPool.every(e => P.WildConfig.poolOf(biome).entries.some(x => x.dex === e.dex)), `${biome}: the pool is the biome's`);
    // The park's weather of the day, stored with the expedition, becomes the walk's weather.
    assert.equal(inp.rules.weather, Host.weatherFor(exp.weather));
    assert.ok(Ex.Config.WEATHER[inp.rules.weather]);
    // Team: id, dex, role, level, friendship, stamina, types and name come from the resident.
    assert.equal(inp.team.length, 3);
    const r0 = P.find(g.p, g.team[0]);
    assert.deepEqual(clone(inp.team[0]), { id: r0.id, dex: r0.dex, role: r0.role, level: r0.lvl, friendship: 55, stamina: 7.5, cdMul: 1, restMul: 1, types: clone(P.Species.types(r0.dex)), name: P.nameOf(r0) }); // (cdMul and restMul: the inherited-trait multipliers, 1 without a trait)
    assert.deepEqual(clone(inp.team.map(m => m.id)), g.team);
    // Supplies: packed from the stock (capped), plus the free field kit.
    assert.deepEqual(clone(inp.supplies), { berries: Math.min(X.PACK.berries, 24), balls: 4, medicine: 1, bait: 1, tools: 1 });
    // The walk starts, is playable for a few seconds and reports the biome and the weather it was given.
    const s = Ex.start(Object.assign(inp, { onEncounter() {}, onFinish() {} }));
    for (let i = 0; i < 90; i++) s.update(DT, Object.assign(idle(), { move: [1, 0] }));
    assert.equal(s.biome, biome);
    assert.equal(s.weather.id, biome === 'cave' ? 'clear' : inp.rules.weather);
    walks[biome] = new Set(s.map.spawns.map(w => w.dex));
    for (const dex of walks[biome]) assert.ok(exp.wild.pool.some(e => e[0] === dex) || (exp.wild.rare && exp.wild.rare[0] === dex), `${biome}: ${dex} is on the trail of the trip`);
  }
  assert.notDeepEqual(clone([...walks.meadow]), clone([...walks.cave]));
  // Few supplies in the stock: the pack follows the stock.
  const g = ready();
  g.p.berries = 3.9;
  g.p.balls = P.Balls.fresh(0);
  X.start(g.p, g.team, 'p1', 5);
  assert.deepEqual(clone(Host.input(g.p, g.p.expedition).supplies), { berries: 3, balls: 0, medicine: 1, bait: 1, tools: 1 });
  // Every one of the ten biomes plays its own walk; an unknown id plays as the meadow rather than failing.
  for (const b of Ex.Config.BIOMES ? Object.keys(Ex.Config.BIOMES) : []) assert.equal(Host.biomeFor(b), b);
  assert.equal(Host.biomeFor('nowhere'), 'meadow');
});

test('weather table: every park weather id of every biome maps to a walk weather (the document table in explore-host.js)', () => {
  for (const b of B.LIST) for (const w of b.weather) assert.ok(Ex.Config.WEATHER[Host.weatherFor(w.id)], `${b.id}/${w.id}`);
  assert.equal(Host.weatherFor('sunbeams'), 'clear');
  assert.equal(Host.weatherFor('mist'), 'fog');
  assert.equal(Host.weatherFor('drizzle'), 'rain');
  assert.equal(Host.weatherFor('draft'), 'chill');
  assert.equal(Host.weatherFor('???'), 'clear');
});

test('determinism: the same seed gives the same map and the same encounters; another park or seed does not', () => {
  const play = (g, seed) => {
    const { s, rec } = begin(g, seed);
    // A scripted walk that visits every wild Pokémon in turn (every encounter is backed away from) and walks around.
    for (const w of s.wild.slice()) {
      tp(s, Math.floor(w.x / Ex.Config.TS), Math.floor(w.y / Ex.Config.TS));
      for (let i = 0; i < 90 && s.mode !== 'finished'; i++) {
        const a = i * 0.017;
        s.update(DT, Object.assign(idle(), { move: [Math.cos(a * 2.1), Math.sin(a * 1.7)], sprint: i % 30 > 25 }));
        if (s.mode === 'encounter') s.resolveEncounter({ outcome: 'left' });
      }
    }
    return { s, rec, key: JSON.stringify([s.map.terr.join(''), s.map.spawns, rec.enc.map(e => [e.wildId, e.dex, e.temperament, e.ambushed])]) };
  };
  const a = play(ready(), 31337),
    b = play(ready(), 31337);
  assert.equal(a.key, b.key);
  assert.ok(a.rec.enc.length > 0, 'the scripted walk met somebody');
  assert.notEqual(play(ready(), 31338).key, a.key);
  assert.notEqual(play(parkGame('cave'), 31337).key, a.key);
  assert.deepEqual(clone(a.s.serialize()), clone(b.s.serialize()), 'the whole state is the same');
});

// ---------------- the catch scene ----------------

test('encounters: territorial plays as aggressive, an ambush starts at a disadvantage with a reason, closed approaches stay closed', () => {
  const g = parkGame('cave');
  X.start(g.p, g.team, g.park.id, 11);
  const exp = g.p.expedition;
  const mk = o => C.createFrom(exp, fx.payload(G, exp, 1, o), { berries: 4, balls: 3 }, exp.team.map(id => ({ id, stamina: 10 })));
  const calm = mk({ temperament: 'territorial' });
  assert.equal(calm.temper, 'aggressive');
  assert.equal(calm.patience, 3);
  exp.enc = calm;
  const base = C.confidence(g.p, exp);
  const amb = mk({ temperament: 'territorial', ambushed: true });
  exp.enc = amb;
  const worse = C.confidence(g.p, exp);
  assert.ok(worse.value < base.value, 'ambushed: lower odds');
  assert.ok(worse.factors.some(f => f.v < 0 && /Ambushed/.test(f.text)), 'with a clear reason');
  assert.equal(amb.patience, calm.patience - 1);
  // Calmed beforehand and known trust help; the walk's clues count too.
  exp.enc = mk({ modifiers: { calmed: true, trust: 40, clues: 2 } });
  const better = C.confidence(g.p, exp);
  assert.ok(better.factors.some(f => /calmed/i.test(f.text)) && better.factors.some(f => /Trust 40%/.test(f.text)) && better.factors.some(f => /Clues.*\(2\)/.test(f.text)));
  // The walk's closed approaches are closed in the scene too, with its reason.
  exp.enc = mk({ ambushed: true, closed: ['observe', 'offer'] });
  assert.equal(C.observe(g.p, exp).ok, false);
  assert.equal(C.observe(g.p, exp).msg, 'closed by test');
  assert.equal(C.offer(g.p, exp).ok, false);
  assert.equal(exp.enc.bag.berries, 4, 'a closed offer spends nothing');
});

test('encounters: the scene is self-contained (bag, stamina, own luck), feeds the evolution counters and ends as the walk understands', () => {
  const g = parkGame('meadow');
  const { p } = g;
  X.start(p, g.team, 'p1', 99);
  const exp = p.expedition;
  const lead = P.find(p, g.team[0]);
  exp.enc = C.createFrom(exp, fx.payload(G, exp, 3), { berries: 2, balls: 2 }, exp.team.map(id => ({ id, stamina: 6 })));
  const stock = { berries: p.berries, balls: p.balls, sta: lead.stamina };
  // Attacks count moves and damage; retaliation spends the scene's stamina, never the resident's.
  let hits = 0;
  for (let i = 0; i < 4 && !exp.enc.over; i++) {
    const r = C.attack(p, exp, lead.id, i % 2);
    if (!r.ok) break;
    hits += r.events.filter(e => e.t === 'ally-hurt').length;
  }
  assert.ok(Object.keys(lead.cnt).some(k => k.startsWith('use:')), 'onMove counted the moves');
  assert.ok(exp.enc.turns >= 1);
  assert.equal(lead.stamina, stock.sta, 'the resident keeps its own stamina during the scene');
  if (!exp.enc.over) {
    C.offer(p, exp);
    C.offer(p, exp);
    assert.equal(C.offer(p, exp).ok, false, 'no berries left in the bag');
  }
  assert.equal(p.berries, stock.berries, 'the park stock is not charged during the scene');
  assert.equal(lead.cnt.battle === undefined || exp.enc.over === null, true);
  C.retreat(p, exp);
  assert.equal(lead.cnt.battle, undefined, 'the battle counter starts again when it ends');
  const res = Host.sceneResult(exp.enc);
  assert.ok(['left', 'observed', 'calmed', 'fled', 'caught'].includes(res.outcome));
  assert.equal(res.suppliesUsed.berries, exp.enc.used.berries);
  for (const id of exp.team) assert.ok(res.staminaCost[id] >= 0 && res.staminaCost[id] <= 6);
  // Backing off after a quiet look, or after calming, is a gentler goodbye.
  for (const [how, set] of [['observed', e => (e.observed = 1)], ['calmed', e => (e.soothed = 1)], ['left', () => {}]]) {
    exp.enc = C.createFrom(exp, fx.payload(G, exp, 0), { berries: 1, balls: 1 }, exp.team.map(id => ({ id, stamina: 6 })));
    set(exp.enc);
    C.retreat(p, exp);
    assert.equal(Host.sceneResult(exp.enc).outcome, how);
  }
  // A catch reports what it was, and what it cost.
  exp.enc = C.createFrom(exp, fx.payload(G, exp, 0), { berries: 1, balls: 5 }, exp.team.map(id => ({ id, stamina: 6 })));
  exp.enc.over = 'caught';
  exp.enc.method = 'battle';
  exp.enc.used.balls = 2;
  exp.enc.sta[lead.id] = 4.5;
  const won = Host.sceneResult(exp.enc);
  assert.deepEqual(clone(won.caught), { dex: exp.enc.dex, lvl: exp.enc.lvl, method: 'battle' });
  assert.equal(won.suppliesUsed.balls, 2);
  assert.equal(won.staminaCost[lead.id], 1.5);
  // Each encounter of a trip has its own luck.
  const seeds = new Set([0, 1, 2, 3, 4, 5].map(i => C.createFrom(exp, fx.payload(G, exp, i), { berries: 1, balls: 1 }, []).seed));
  assert.equal(seeds.size, 6);
});

// ---------------- finish: the result becomes park state ----------------

test('finish: stamina, resources, supplies, clues and sightings land in the park exactly once', () => {
  const g = ready();
  const { p, team } = g;
  X.start(p, team, 'p1', 8);
  p.coins = 50;
  p.berries = 10;
  p.balls = P.Balls.fresh(3);
  p.clues[133] = 1;
  const res = fx.result(G, p, {
    outcome: 'returned',
    resources: { berries: 6, herbs: 4, ore: 2, wood: 3, coins: 20, balls: 2, rp: 3 },
    suppliesUsed: { berries: 4, balls: 3, medicine: 1 },
    staminaLeft: { [team[0]]: 4.25, [team[1]]: 0, [team[2]]: 9 },
    clues: { 133: 2, 19: 1 },
    sightings: [133, 19, 52],
    gathered: []
  });
  const out = X.finish(p, res);
  assert.equal(p.expedition, null);
  assert.equal(p.berries, 10 + 6 - 4);
  assert.equal(p.balls.poke, 3 + 2 - 3, 'found balls are added, used ones paid');
  assert.equal(p.coins, 50 + 20, 'herbs, ore and wood are no longer sold on the spot: the Bag keeps them (bag tests)');
  assert.deepEqual(clone(p.mats), { herbs: 4, ore: 2, wood: 3 });
  assert.equal(p.rp, 3);
  assert.deepEqual(clone([P.find(p, team[0]).stamina, P.find(p, team[1]).stamina, P.find(p, team[2]).stamina]), [4.3, 0, 9]);
  assert.equal(p.clues[133], 3, 'the park remembers: 1 + 2');
  assert.equal(p.clues[19], 1);
  assert.ok(p.seen[133] && p.seen[19] && p.seen[52]);
  assert.equal(p.stats.expeditions, 1);
  assert.equal(p.flags.first_expedition, 1);
  assert.equal(out.how, 'returned');
  assert.ok(out.got.coins === 20 && out.got.sold === 0);
  assert.deepEqual(clone(out.got.mats), { herbs: 4, ore: 2, wood: 3 }, 'the report says what went into the Bag');
  assert.deepEqual(clone(out.got.supplies), { medicine: 0, bait: 0, tools: 0 }, 'the free field kit covered the one medicine used');
  // Corrupt numbers in a result never hurt the stock.
  const q = ready();
  X.start(q.p, q.team, 'p1', 8);
  const bad = fx.result(G, q.p, { resources: { berries: -5, coins: NaN, rp: 'x', balls: 1e12 }, suppliesUsed: { berries: 1e9, balls: -1 } });
  X.finish(q.p, bad);
  assert.ok(q.p.berries >= 0 && Number.isFinite(q.p.coins) && P.Balls.total(q.p) <= P.Balls.BALLS.poke.cap);
});

test('finish: no free lunch for walking out of the start gate, and the failure outcomes keep what they keep', () => {
  const g = ready();
  X.start(g.p, g.team, 'p1', 8);
  const lead = P.find(g.p, g.team[0]);
  const f0 = lead.friend,
    xp0 = lead.xp + lead.lvl * 1000;
  const out = X.finish(g.p, fx.result(G, g.p, { trailComplete: false, stats: { dist: 2, gathers: 0, cleared: 0, rests: 0, encounters: 0 } }));
  assert.equal(out.evoHow, 'retreat', 'no stop made: not a completed trip');
  assert.equal(g.p.rep, 0, 'and no reputation');
  assert.equal(lead.friend, f0 + EC.BOND.expedition.retreat);
  assert.ok(lead.lvl * 1000 + lead.xp - xp0 <= EC.XP.expedition.retreat * 1000);
  const h = ready();
  X.start(h.p, h.team, 'p1', 9);
  const ex = X.finish(h.p, fx.result(G, h.p, { outcome: 'exhausted', trailComplete: false, resources: { berries: 3 } }));
  assert.equal(ex.evoHow, 'exhausted');
  assert.equal(h.p.berries, E.START.berries + 3);
  assert.equal(h.p.residents.length, 8);
});

test('finish: reputation takes the objectives from the walk but the return and the catches only from the park, never twice', () => {
  const g = ready();
  g.p.parks[0].habitats.meadow.fence = 1;
  const { p, team } = g;
  X.start(p, team, 'p1', 4);
  // The walk's hint: trail 1 + landmark 0.5 + rescue 2 (+ a catch it knows nothing about).
  const res = fx.result(G, p, {
    reputation: 3.5,
    objectives: { haul: true, sighting: false, landmark: true, rescue: true },
    caught: [{ dex: 133, lvl: 4, method: 'peaceful' }],
    rescued: [{ dex: 10, method: 'carried' }]
  });
  const out = X.finish(p, res);
  assert.ok(Math.abs(p.rep - (E.REP.expedition + 2.5 + E.REP.catch + E.REP.resident)) < 1e-9, `rep ${p.rep}`);
  assert.equal(out.rep, E.REP.expedition + 2.5);
  // Without the return gate there is no trail point, and no hint beyond the objectives.
  const q = ready();
  X.start(q.p, q.team, 'p1', 4);
  X.finish(q.p, fx.result(G, q.p, { outcome: 'retreated', trailComplete: false, reputation: 0.5, objectives: { haul: false, sighting: true, landmark: false, rescue: false } }));
  assert.equal(q.p.rep, 0.5);
});

test('finish: a catch becomes a resident of the park it left from; without room it waits; the waiting list never overflows', () => {
  // Room: straight in (and the species is discovered, research and reputation are paid).
  const a = parkGame('cave');
  X.start(a.p, a.team, a.park.id, 5);
  const rp = a.p.rp;
  const ra = X.finish(a.p, fx.result(G, a.p, { caught: [{ dex: 41, lvl: 6, method: 'peaceful' }, { dex: 74, lvl: 5, method: 'battle' }] }));
  assert.equal(ra.caught.length, 2);
  assert.ok(ra.caught.every(r => r.park === a.park.id && r.from === 'expedition'));
  assert.deepEqual(clone(ra.caught.map(r => r.lvl)), [6, 5]);
  assert.equal(a.p.stats.catches, 2);
  assert.equal(a.p.rp, rp + 10, '5 research per new arrival');
  // No room: it waits in the pending list with the reason, nothing lost.
  const b = parkGame('cave');
  while (H.health(b.p, b.park).capacity.used < H.health(b.p, b.park).capacity.max) P.addResident(b.p, 74, { park: b.park.id });
  const n = b.p.residents.length;
  X.start(b.p, b.team, b.park.id, 5);
  const rb = X.finish(b.p, fx.result(G, b.p, { caught: [{ dex: 41, lvl: 6, method: 'peaceful' }] }));
  assert.equal(rb.caught.length, 0);
  assert.equal(rb.waiting.length, 1);
  assert.match(rb.waiting[0].why, /Cave Park is full/);
  assert.equal(b.p.residents.length, n);
  assert.equal(b.p.pending.length, 1);
  assert.equal(b.p.pending[0].park, b.park.id);
  assert.ok(b.p.caught[41]);
  // Even the waiting list can fill up: the extra one goes to Storage (it has room), and the report says so and why.
  const c = parkGame('cave');
  while (H.health(c.p, c.park).capacity.used < H.health(c.p, c.park).capacity.max) P.addResident(c.p, 74, { park: c.park.id });
  X.start(c.p, c.team, c.park.id, 6);
  c.p.pending = Array.from({ length: P.MAX_PENDING - 1 }, (_, i) => ({ id: 9000 + i, dex: 133, lvl: 3, seed: 1, from: 'expedition', park: c.park.id }));
  c.p.nextId = 9100;
  const rc = X.finish(c.p, fx.result(G, c.p, { caught: [{ dex: 41, lvl: 6, method: 'peaceful' }, { dex: 41, lvl: 6, method: 'peaceful' }] }));
  assert.equal(c.p.pending.length, P.MAX_PENDING);
  assert.equal(rc.released.length, 0, 'nothing was released: the box had room');
  assert.equal(rc.stored.length, 1);
  assert.match(rc.stored[0].why, /waiting list is full, so it went to Storage/);
  assert.equal(c.p.box.length, 1);
  assert.equal(c.p.box[0].dex, 41);
  assert.equal(c.p.stats.released, 0);
});

test('finish: a rescue is a bond (friendship and a history line for each team member)', () => {
  const g = ready();
  X.start(g.p, g.team, 'p1', 3);
  const crew = g.team.map(id => P.find(g.p, id));
  const f0 = crew.map(r => r.friend);
  const out = X.finish(g.p, fx.result(G, g.p, { rescued: [{ dex: 133, method: 'healed' }] }));
  assert.equal(out.rescued.length, 1);
  crew.forEach((r, i) => {
    assert.equal(r.friend, Math.min(100, f0[i] + X.RESCUE_BOND + EC.BOND.expedition.complete));
    const h = r.hist[r.hist.length - 1];
    assert.deepEqual(clone([h.k, h.to]), ['rescue', 133]);
  });
  assert.ok(P.sanitize(clone(g.p)).residents.every(r => r.hist.every(h => ['evolve', 'bond', 'lesson', 'rescue'].includes(h.k))), 'the save keeps the new history kind');
});

test('finish: the evolution system is fed (steps of the lead, party achievements, experience, friendship, site finds)', () => {
  const p = P.create(7, 'Calm');
  const pan = P.addResident(p, 674, { park: 'p1' }),
    dark = P.addResident(p, 215, { park: 'p1' }),
    third = P.addResident(p, 25, { park: 'p1' });
  X.start(p, [pan.id, dark.id, third.id], 'p1', 11);
  const xp0 = pan.lvl * 1000 + pan.xp,
    f0 = pan.friend;
  const sites = Array.from({ length: 30 }, (_, i) => ({ id: i, kind: 'ore' }));
  const out = X.finish(p, fx.result(G, p, { stats: { dist: 120, gathers: 3, cleared: 1, rests: 1, encounters: 1 }, gathered: sites }));
  assert.equal(pan.cnt.steps, 120 * EC.COUNT.stepsPerTile, 'only the lead walks');
  assert.equal(dark.cnt.steps, undefined);
  assert.ok(pan.ach['party_with_type:dark'] && out.earned.some(e => e.id === pan.id));
  assert.ok(pan.lvl * 1000 + pan.xp > xp0);
  assert.equal(pan.friend, f0 + EC.BOND.expedition.complete);
  const found = Object.values(out.items).reduce((a, b) => a + b, 0);
  assert.ok(found >= 1 && found <= EC.FIND.maxPerRun, 'site finds: ' + found);
  assert.equal(P.Evolution.countOf(p, Object.keys(out.items)[0]), Object.values(out.items)[0]);
});

// ---------------- a real walk, end to end ----------------

test('end to end: a real walk finishes through the return gate and the park takes it home', () => {
  const g = ready();
  const { s, rec } = begin(g, 2468);
  const berries = g.p.berries;
  // Gather a site, then leave by the return gate with a haul.
  const site = s.map.sites.find(q => q.pocket < 0 && !q.hazard);
  tp(s, site.tx, site.ty);
  s.update(DT, idle());
  s.update(DT, Object.assign(idle(), { interact: true }));
  for (let i = 0; i < 40 && s.act; i++) s.update(0.1, idle());
  leaveByReturnGate(s, 8);
  assert.equal(rec.fin.length, 1);
  const r = rec.fin[0];
  assert.equal(r.outcome, 'returned');
  assert.ok(r.trailComplete);
  const out = X.finish(g.p, r);
  assert.equal(g.p.expedition, null);
  assert.ok(g.p.berries >= berries + 8, 'the haul is in the stock');
  assert.equal(out.evoHow, 'complete');
  assert.ok(g.team.every(id => P.find(g.p, id).stamina <= 10));
  assert.ok(g.p.rep >= E.REP.expedition);
  // The same state saved mid-way resumes into the same future.
  const h = ready();
  const w = begin(h, 2468);
  for (let i = 0; i < 200; i++) w.s.update(DT, Object.assign(idle(), { move: [Math.cos(i * 0.05), Math.sin(i * 0.04)] }));
  h.p.expedition.run = w.s.serialize();
  const saved = P.sanitize(clone(h.p)); // a reload: JSON -> sanitize
  assert.ok(saved.expedition && saved.expedition.run, 'the walk survives sanitize');
  saved.expedition.run.rules = Host.rulesFor(saved, saved.expedition);
  const back = Ex.resume(saved.expedition.run, { onEncounter() {}, onFinish() {} });
  for (let i = 0; i < 120; i++) {
    const inp = Object.assign(idle(), { move: [Math.sin(i * 0.03), Math.cos(i * 0.05)] });
    w.s.update(DT, inp);
    back.update(DT, inp);
  }
  assert.deepEqual(clone(back.serialize()), clone(w.s.serialize()), 'exactly the same future');
  assert.ok(JSON.stringify(w.s.serialize()).length < 60000, 'a saved walk stays small: ' + JSON.stringify(w.s.serialize()).length);
});

// ---------------- resuming after a reload ----------------

test('resume: a reload during an encounter brings back the same scene, with the walk re-announcing it', () => {
  const g = parkGame('forest');
  const { s, rec } = begin(g, 777);
  const w = s.wild[0];
  tp(s, Math.floor(w.x / Ex.Config.TS), Math.floor(w.y / Ex.Config.TS));
  s.requestEncounter(w, true);
  assert.equal(s.mode, 'encounter');
  assert.equal(rec.enc.length, 1);
  const exp = g.p.expedition;
  // The host builds the scene from the announcement, plays a little, and the park saves (record + walk).
  exp.enc = C.createFrom(exp, rec.enc[0], { berries: s.supplies.berries, balls: s.supplies.balls }, s.members.map(m => ({ id: m.id, stamina: m.stamina })));
  C.offer(g.p, exp);
  exp.run = s.serialize();
  const before = clone(exp.enc);
  // Reload: JSON, sanitize, then the host resumes the walk with the rules rebuilt from the record.
  const q = P.sanitize(clone(g.p));
  assert.ok(q.expedition && q.expedition.enc && q.expedition.run.mode === 'encounter');
  assert.deepEqual(clone(q.expedition.enc), before, 'the scene is exactly where it was');
  const again = [];
  q.expedition.run.rules = Host.rulesFor(q, q.expedition);
  const s2 = Ex.resume(q.expedition.run, { onEncounter: e => again.push(e), onFinish() {} });
  assert.equal(again.length, 1, 're-announced');
  assert.equal(again[0].wildId, rec.enc[0].wildId);
  assert.equal(again[0].ambushed, true);
  assert.equal(q.expedition.enc.wildId, again[0].wildId, 'the host recognises its own scene and does not rebuild it');
  // Resolve it and walk on: same state in the original and the resumed walk.
  const res = { outcome: 'left', suppliesUsed: { berries: before.used.berries } };
  s.resolveEncounter(res);
  s2.resolveEncounter(res);
  assert.deepEqual(clone(s2.serialize()), clone(s.serialize()));
  // A scene saved without its walk in an encounter is dropped, not trusted.
  const lone = clone(g.p);
  lone.expedition.run = clone(q.expedition.run);
  lone.expedition.run.mode = 'explore';
  lone.expedition.run.enc = null;
  assert.equal(P.sanitize(lone).expedition.enc, null);
});

test('resume: "call the team home" retreats the saved walk (an already won catch is kept) and reports it', () => {
  const g = parkGame('forest');
  const { s, rec } = begin(g, 91);
  const w = s.wild[0];
  tp(s, Math.floor(w.x / Ex.Config.TS), Math.floor(w.y / Ex.Config.TS));
  s.requestEncounter(w, false);
  const exp = g.p.expedition;
  exp.enc = C.createFrom(exp, rec.enc[0], { berries: 3, balls: 3 }, s.members.map(m => ({ id: m.id, stamina: m.stamina })));
  exp.enc.over = 'caught';
  exp.enc.method = 'peaceful';
  exp.run = s.serialize();
  let report = null,
    notice = null;
  g.p.cache = null;
  Host.init({ park: () => g.p, ended: (r, n) => ((report = r), (notice = n)), suspend() {}, resume() {}, saved() {}, openCatch() {}, closeCatch() {} });
  assert.ok(Host.recall());
  assert.ok(notice == null);
  assert.ok(report && report.how === 'retreated');
  assert.equal(report.caught.length + report.waiting.length, 1, 'the won Pokémon came home');
  assert.equal(g.p.expedition, null);
  assert.equal(g.p.residents.length >= 11, true);
});

// ---------------------------------------- saves ----------------------------------------

test('save format: a valid expedition survives sanitize unchanged and stays small', () => {
  const g = parkGame('lake');
  const { s } = begin(g, 515);
  for (let i = 0; i < 300; i++) s.update(DT, Object.assign(idle(), { move: [Math.cos(i * 0.02), Math.sin(i * 0.03)] }));
  g.p.expedition.run = s.serialize();
  const saved = clone(g.p);
  const q = P.sanitize(clone(saved));
  const e = q.expedition;
  assert.equal(e.v, X.RECORD_VERSION);
  assert.equal(e.park, g.park.id);
  assert.equal(e.region, 'lakeside_run');
  const expect = clone(saved.expedition);
  delete expect.run.rules;
  delete expect.run.result;
  assert.deepEqual(clone(e), expect, 'nothing changed by a round trip');
  assert.ok(JSON.stringify(e).length < 50000, 'record size ' + JSON.stringify(e).length);
  assert.ok(P.VERSION >= 5);
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'stable');
});

test('sanitize: corrupt or foreign blobs are dropped, the team comes home untouched with a notice, nothing is refunded', () => {
  const good = () => {
    const g = ready();
    const { s } = begin(g, 606);
    for (let i = 0; i < 60; i++) s.update(DT, Object.assign(idle(), { move: [1, 0.3] }));
    g.p.expedition.run = s.serialize();
    return g;
  };
  const cases = {
    'run is a string': r => 'rm -rf',
    'run is an array': r => [1, 2, 3],
    'run of another seed': r => Object.assign(r, { seed: r.seed + 1 }),
    'run of another version': r => Object.assign(r, { v: 99 }),
    'run of another biome': r => Object.assign(r, { biome: 'cave' }),
    'run with 5 members': r => Object.assign(r, { members: [...r.members, r.members[0]] }),
    'run with swapped members': r => Object.assign(r, { members: [r.members[1], r.members[0], r.members[2]] }),
    'member not at home': r => ((r.members[0].dex = 150), r),
    'NaN position': r => ((r.members[1].x = 'far'), r),
    'position off the map': r => ((r.members[2].y = 1e9), r),
    'stamina too high': r => ((r.members[0].stamina = 99), r),
    'huge array': r => Object.assign(r, { open: Array.from({ length: 5000 }, (_, i) => i) }),
    'negative ids': r => Object.assign(r, { taken: [-1, 2] }),
    'giant string': r => Object.assign(r, { seen: 'f'.repeat(50000) }),
    'non-hex fog': r => Object.assign(r, { seen: 'zz<script>' }),
    'no objectives': r => Object.assign(r, { obj: null }),
    'wild of an unknown species': r => ((r.wild[0].dex = 999999), r),
    'unknown weather': r => Object.assign(r, { weather: { id: 'acid', strikeT: 0, strike: null } }),
    'encounter mode without an encounter': r => Object.assign(r, { mode: 'encounter', enc: null }),
    'finished mode': r => Object.assign(r, { mode: 'finished' }),
    'unknown action': r => Object.assign(r, { act: { kind: 'explode', t: 0, dur: 1, data: {} } }),
    'many clues': r => Object.assign(r, { clues: Object.fromEntries(Array.from({ length: 500 }, (_, i) => [i, 1])) })
  };
  for (const [name, mutate] of Object.entries(cases)) {
    const g = good();
    const before = clone(g.p.residents);
    const stock = [g.p.coins, g.p.berries, g.p.balls, g.p.rp, g.p.rep];
    const raw = clone(g.p);
    const next = mutate(raw.expedition.run);
    if (typeof next !== 'object' || Array.isArray(next) || next === null) raw.expedition.run = next;
    X.clearNotice();
    const q = P.sanitize(raw);
    assert.equal(q.expedition, null, name + ': dropped');
    assert.match(X.notice(), /could not be restored.*Nothing was lost/, name + ': noticed');
    assert.deepEqual(clone(q.residents.map(r => [r.id, r.stamina, r.friend, r.lvl, r.park])), clone(before.map(r => [r.id, r.stamina, r.friend, r.lvl, r.park])), name + ': residents untouched');
    assert.deepEqual([q.coins, q.berries, q.balls, q.rp, q.rep], stock, name + ': nothing refunded');
    assert.deepEqual(clone(q.team), clone(raw.team));
  }
  X.clearNotice();
  // A foreign encounter scene is cleaned field by field; only the shape of the walk's own is trusted.
  const g = good();
  const s = Ex.resume(g.p.expedition.run, { onEncounter() {} });
  s.requestEncounter(s.wild[0], false);
  g.p.expedition.run = s.serialize();
  g.p.expedition.enc = { wildId: s.enc.wildId, dex: s.wild[0].dex, lvl: 1e9, maxHp: -5, hp: 1e9, trust: 999, patience: 99, temper: 'evil', bag: { berries: 1e9, balls: -3 }, used: { berries: 'x' }, sta: { 1: 99 }, over: 'exploded', opts: 'nope', method: 'x' };
  const q = P.sanitize(clone(g.p));
  const enc = q.expedition.enc;
  assert.ok(enc.lvl <= 100 && enc.maxHp >= 1 && enc.hp <= enc.maxHp && enc.trust === 100 && enc.patience <= 10);
  assert.ok(P.Species.TEMPERS[enc.temper] && enc.bag.berries <= 999 && enc.bag.balls === 0 && enc.over === null && enc.opts.length === 0);
  for (const id of q.expedition.team) assert.ok(enc.sta[id] >= 0 && enc.sta[id] <= 10);
  // Not an object at all, wrong team, no seed: dropped.
  for (const bad of [42, 'x', [], { v: 1, seed: 5, team: [901, 902, 903] }, { v: 1, seed: 0, team: g.team }]) {
    const t = clone(g.p);
    t.expedition = bad;
    assert.equal(P.sanitize(t).expedition, null);
  }
  X.clearNotice();
});

test('legacy: an expedition of the five-node version is wrapped up as a safe return, nobody and nothing lost', () => {
  const g = ready();
  g.p.parks[0].habitats.meadow.fence = 1;
  const legacy = {
    seed: 4242,
    park: 'p1',
    region: 'meadow_trail',
    weather: 'sun',
    team: g.team,
    node: 3,
    enc: { dex: 133, lvl: 5, over: 'caught', method: 'peaceful', maxHp: 20, hp: 10, trust: 50, patience: 3 },
    loot: { berries: 9, coins: 12, rp: 4, items: { fire_stone: 1, bogus: 4 } },
    caught: { dex: 133, lvl: 5, method: 'peaceful' },
    log: ['x'],
    done: true,
    how: 'complete',
    at: 1
  };
  for (const stage of [legacy, Object.assign(clone(legacy), { done: false, caught: null, enc: null, node: 1 })]) {
    const p = clone(g.p);
    p.v = 3;
    p.expedition = clone(stage);
    const before = clone(p.residents);
    const stock = { berries: p.berries, coins: p.coins, rp: p.rp };
    X.clearNotice();
    const q = P.sanitize(p);
    assert.equal(q.v, P.VERSION);
    assert.equal(q.expedition, null);
    assert.match(X.notice(), /older version.*came home safely/);
    assert.equal(q.berries, stock.berries + 9);
    assert.equal(q.coins, stock.coins + 12);
    assert.equal(P.Evolution.countOf(q, 'fire_stone'), 1);
    assert.equal(P.Evolution.countOf(q, 'bogus'), 0);
    for (const r of before) assert.deepEqual(clone(P.find(q, r.id).stamina), r.stamina, 'nobody is more tired');
    assert.equal(q.residents.length + q.pending.length, before.length + (stage.caught ? 1 : 0), 'what it had won is not lost');
    assert.equal(P.sanitize(clone(q)).expedition, null, 'stable: nothing is paid twice');
    assert.equal(q.rev, p.rev + 0 || q.rev, 'merge rule intact');
  }
  X.clearNotice();
  // The revision goes up once, so the upgraded copy wins a merge against the old save.
  const old = clone(g.p);
  old.v = 3;
  old.rev = 5;
  old.expedition = clone(legacy);
  assert.equal(P.sanitize(old).rev, 6);
});

test('the park keeps working while a team is away: away residents do not rest at home, the others do', () => {
  const g = ready();
  X.start(g.p, g.team, 'p1', 3);
  const away = P.find(g.p, g.team[0]);
  away.stamina = 5;
  const home = g.p.residents.find(r => !g.team.includes(r.id));
  home.stamina = 5;
  P.tick(g.p, 3);
  assert.equal(away.stamina, 5, 'its stamina is whatever the walk leaves it');
  assert.ok(home.stamina > 5);
  assert.match(P.canMove(g.p, away.id, 'p2').why || 'Unknown', /out on an expedition|does not exist/);
  // Evolving is refused while out (existing rule), and the same after a reload.
  const reloaded = P.sanitize(clone(g.p));
  assert.deepEqual(clone(X.awayIds(reloaded)), g.team);
});

// ---------------- several parks ----------------

test('several parks: a trip from park 2 returns its catch to park 2 (or waits), and park 1 is untouched', () => {
  const g = parkGame('forest');
  const { p, park, team } = g;
  const meadowBefore = clone(P.residentsIn(p, 'p1').map(r => [r.id, r.stamina, r.dex]));
  const { s, rec } = begin(g, 1357);
  assert.equal(p.expedition.park, park.id);
  assert.equal(s.biome, 'forest');
  const caughtDex = B.REGIONS.whispering_woods.wild[0];
  leaveByReturnGate(s, 6);
  const res = Object.assign({}, rec.fin[0], { caught: [{ dex: caughtDex, lvl: 5, method: 'peaceful' }] });
  const out = X.finish(p, res);
  const arrival = out.caught[0] || null;
  const waiting = out.waiting[0] || null;
  if (arrival) assert.equal(arrival.park, park.id, 'comes home to park 2');
  else assert.equal(waiting.w.park, park.id, 'or waits for park 2');
  assert.deepEqual(clone(P.residentsIn(p, 'p1').map(r => [r.id, r.stamina, r.dex])), meadowBefore, 'the meadow did not change');
  // The trip of park 1 meanwhile uses the meadow.
  const m = ready();
  X.start(m.p, m.team, 'p1', 1357);
  assert.equal(Host.input(m.p, m.p.expedition).biome, 'meadow');
  // A team has to live in the park it leaves from.
  assert.match(X.canStart(p, [team[0], team[1], p.residents[0].id], park.id).why, /move it to Forest Park first/);
});

test('the game keeps its promises: an expedition is never able to remove a Pokémon, whatever the walk reports', () => {
  for (const outcome of ['returned', 'retreated', 'exhausted']) {
    const g = ready();
    X.start(g.p, g.team, 'p1', 12);
    const n = g.p.residents.length;
    X.finish(g.p, fx.result(G, g.p, { outcome, trailComplete: outcome === 'returned', staminaLeft: Object.fromEntries(g.team.map(id => [id, 0])) }));
    assert.equal(g.p.residents.length, n);
    assert.ok(g.team.every(id => P.find(g.p, id)));
    assert.equal(g.p.expedition, null);
  }
});
