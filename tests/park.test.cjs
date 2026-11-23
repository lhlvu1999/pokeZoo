// Headless tests of the Pokémon Park rules (js/park/*) and its save section in js/core/db.js.
//   node --test tests/park.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

const fx = require('./park-fixtures.cjs');
const G = fx.boot();
const P = G.Park,
  X = P.Expedition,
  C = P.Catch,
  H = P.Habitats;
const clone = o => JSON.parse(JSON.stringify(o));
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);

const E = P.Economy,
  B = P.Biomes;
/** A park game with the standard team (starter, Pidgey the Scout, Pikachu the Charmer) ready to depart from the Meadow. */
function readyPark(starter = 7) {
  const p = P.create(starter, 'Calm');
  return { p, team: [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id] };
}
/** Opens a park in `biome` the way the player would (rank and coins are granted first). */
function openPark(p, biome, seed = 99) {
  const need = E.nextPark(p, biome); // the park slot's rank and fee plus the biome's own
  p.rep = Math.max(p.rep, E.RANKS[need.rank - 1][0]);
  p.coins = Math.max(p.coins, need.cost);
  const r = P.unlockPark(p, biome, { seed });
  assert.ok(r.ok, r.why);
  return r.park;
}
/** A park game with a Cave park whose three residents form a team (all natives: no guest limit involved). */
function caveGame() {
  const p = P.create(7, 'Calm');
  const cave = openPark(p, 'cave');
  const team = [74, 41, 50].map(dex => P.addResident(p, dex, { park: cave.id, seed: dex }).id);
  return { p, cave, team };
}
/** An expedition in the catch scene of a wild Pokémon of its region (seeded; the walk itself is tested in park-explore.test.cjs). */
function toWild(seed, starter, parkId = 'p1', wild = 0) {
  const { p, team } = readyPark(starter);
  return fx.scene(G, p, team, parkId, seed, wild);
}
/** The result of a walk for the expedition of `p` (see park-fixtures.cjs), with parts overridden by `o`. */
const walkResult = (p, o) => fx.result(G, p, o);

test('every park species is complete: Pokédex entry, sprite sheets on disk, skills and moves exist', () => {
  assert.ok(P.Species.LIST.length >= 10);
  for (const s of P.Species.LIST) {
    assert.ok(G.DEX_BY[s.dex], 'dex ' + s.dex);
    for (const a of ['Idle', 'Walk', 'Attack', 'Hurt']) {
      assert.ok(G.SPRITE_META[s.dex].a[a], `${s.dex} ${a}`);
      assert.ok(fs.existsSync(path.join(root, 'assets/pokemon', String(s.dex), a + '.png')), `${s.dex}/${a}.png`);
    }
    assert.ok(P.Species.skill(s.dex), 'skill of ' + s.dex);
    assert.equal(P.Species.moves(s.dex).length, 2);
    assert.ok(s.roles.every(r => P.Species.ROLES[r]));
  }
  assert.ok(P.Species.starters().length >= 3);
});

test('a new game has one damaged Meadow park, 8 residents and its starter already on a park job', () => {
  const p = P.create(7, 'Calm');
  assert.equal(p.residents.length, 8);
  assert.equal(p.v, P.VERSION);
  assert.equal(p.parks.length, 1);
  assert.equal(p.parks[0].biome, 'meadow');
  assert.ok(p.residents.every(r => r.park === 'p1'));
  const h = H.health(p, p.parks[0]);
  assert.ok(h.capacity.used <= h.capacity.max, 'starts within capacity');
  assert.equal(p.parks[0].habitats.meadow.fence, 0);
  assert.equal(p.residents[0].job, 'meadow');
  assert.equal(p.residents[0].skill, 'water_care');
  assert.deepEqual(clone(P.sanitize(clone(p))), clone(p), 'sanitize leaves a valid park untouched');
});

test('habitat health explains itself; the Squirtle job keeps the pond clean; crowding hurts; the fence can be repaired', () => {
  const p = P.create(7, 'Calm'),
    pk = p.parks[0],
    meadow = () => pk.habitats.meadow;
  const h0 = H.health(p, pk);
  assert.ok(h0.reasons.comfort.length >= 3 && h0.reasons.safety.some(r => /Fence damaged/.test(r.text)));
  assert.ok(h0.fx.clean > 0, 'Water Care is active');
  const clean0 = meadow().clean;
  P.tick(p, 1);
  const withWorker = meadow().clean;
  H.setDuty(p, p.residents[0].id, false);
  H.setDuty(p, byDex(p, 183).id, false);
  const base = meadow().clean;
  P.tick(p, 1);
  assert.ok(withWorker - clean0 > meadow().clean - base, 'workers keep the pond cleaner than nobody');
  // Overcrowding lowers comfort and safety.
  const q = clone(p);
  for (let i = 0; i < 4; i++) P.addResident(q, 21, { seed: i + 1 });
  assert.ok(H.health(q, q.parks[0]).capacity.over > 0);
  assert.ok(H.health(q, q.parks[0]).comfort < H.health(p, pk).comfort);
  // Repair: costs coins once, raises capacity and safety.
  p.coins = 10;
  assert.equal(H.repair(p, pk).ok, false);
  p.coins = 100;
  const before = H.health(p, pk);
  assert.ok(H.repair(p, pk).ok);
  assert.ok(H.health(p, pk).safety > before.safety && H.health(p, pk).capacity.max > before.capacity.max);
  assert.equal(H.repair(p, pk).ok, false);
  assert.ok(p.coins < 100);
  // Only three duty slots.
  const ids = p.residents.map(r => r.id);
  const ok = ids.filter(id => H.setDuty(p, id, true).ok);
  assert.equal(H.onDuty(p, pk).length, 3);
  assert.ok(ok.length >= 3);
});

test('catch scene: same seed, same story; a reload in the middle cannot re-roll anything', () => {
  const a = toWild(12345),
    b = toWild(12345);
  a.expedition.at = b.expedition.at = 0; // the only field that depends on the clock
  assert.deepEqual(clone(a.expedition), clone(b.expedition), 'identical until now');
  assert.equal(a.expedition.enc.dex, b.expedition.enc.dex);
  // "Reload" b in the middle of the encounter: the scene is plain data in the save.
  const reloaded = clone(b);
  for (const step of [
    p => C.observe(p, p.expedition),
    p => C.offer(p, p.expedition),
    p => C.calm(p, p.expedition),
    p => C.befriend(p, p.expedition)
  ]) {
    const ra = step(a),
      rb = step(reloaded);
    assert.equal(ra.msg, rb.msg);
    assert.deepEqual(ra.events, rb.events);
    assert.deepEqual(clone(a.expedition.enc), clone(reloaded.expedition.enc));
  }
  // Another seed is another encounter (its own luck) and another wild Pokémon somewhere.
  const seen = new Set();
  for (let s = 1; s <= 40; s++) {
    const { p, team } = readyPark();
    const w = fx.scene(G, p, team, 'p1', s * 977, s).expedition;
    seen.add(w.enc.dex + ':' + w.enc.lvl + ':' + w.enc.seed);
  }
  assert.ok(seen.size > 10);
});

test('the same scene state always gives the same roll, no matter how often the page reloads', () => {
  const p = toWild(777);
  for (let i = 0; i < 3; i++) C.offer(p, p.expedition);
  const snapshot = clone(p);
  const outcomes = new Set();
  for (let i = 0; i < 5; i++) {
    const q = clone(snapshot); // every attempt starts from the same saved state
    const r = C.befriend(q, q.expedition);
    outcomes.add(r.over + ':' + r.msg);
  }
  assert.equal(outcomes.size, 1);
});

test('peaceful catches work for timid Pokémon and battle catches for aggressive ones, and both can fail safely', () => {
  const tally = { peaceful: 0, battle: 0, fledPeace: 0, fledBattle: 0 };
  for (let s = 1; s <= 60; s++) {
    // Peaceful: observe, offer berries, calm, then befriend until it ends.
    let p = toWild(s * 31, 7, 'p1', s);
    const e = p.expedition;
    C.observe(p, e);
    C.offer(p, e);
    C.offer(p, e);
    C.calm(p, e);
    for (let i = 0; i < 6 && !e.enc.over; i++) C.befriend(p, e);
    assert.ok(e.enc.trust >= 0 && e.enc.trust <= 100);
    if (e.enc.over === 'caught') {
      tally.peaceful++;
      assert.equal(e.caught.dex, e.enc.dex);
    } else tally.fledPeace++;
    // Battle: attack with the starter, then throw balls.
    p = toWild(s * 31, 7, 'p1', s);
    const f = p.expedition,
      starter = P.find(p, f.team[0]);
    for (let i = 0; i < 6 && !f.enc.over; i++) {
      const crew = C.alive(p, f);
      if (!crew.length) break;
      const r = C.attack(p, f, crew[0].id, i % 2);
      assert.ok(r.ok);
      assert.ok(f.enc.hp >= 1, 'a wild Pokémon is weakened, never knocked out');
    }
    for (let i = 0; i < 4 && !f.enc.over && f.enc.bag.balls > 0; i++) C.throwBall(p, f);
    for (const id of f.team) assert.ok(f.enc.sta[id] >= 0 && P.find(p, id).stamina === 10, 'the scene spends its own stamina copy');
    if (f.enc.over === 'caught') {
      tally.battle++;
      assert.equal(f.caught.method, 'battle');
    } else tally.fledBattle++;
    assert.ok(starter);
  }
  assert.ok(tally.peaceful > 5 && tally.battle > 5, JSON.stringify(tally));
  assert.ok(tally.fledPeace > 0 && tally.fledBattle > 0, 'failure exists and is not fatal: ' + JSON.stringify(tally));
});

test('a timid species prefers the peaceful path and an aggressive one the battle path', () => {
  const rate = (dex, how) => {
    let ok = 0,
      n = 0;
    for (let s = 1; s <= 400; s++) {
      const { p, team } = readyPark();
      fx.scene(G, p, team, 'p1', s * 7919, s);
      const e = p.expedition;
      if (e.enc.dex !== dex) continue;
      n++;
      if (how === 'peaceful') {
        C.observe(p, e);
        C.offer(p, e);
        C.calm(p, e);
        for (let i = 0; i < 4 && !e.enc.over; i++) C.befriend(p, e);
      } else {
        for (let i = 0; i < 4 && !e.enc.over; i++) {
          const c = C.alive(p, e);
          if (c.length) C.attack(p, e, c[0].id, 0);
        }
        while (!e.enc.over && e.enc.bag.balls > 0) C.throwBall(p, e);
      }
      if (e.enc.over === 'caught') ok++;
    }
    return ok / Math.max(1, n);
  };
  assert.ok(rate(133, 'peaceful') > rate(133, 'battle'), 'Eevee (timid)');
  assert.ok(rate(21, 'battle') > rate(21, 'peaceful'), 'Spearow (aggressive)');
});

test('confidence is bounded, labelled and lists its factors', () => {
  const p = toWild(5),
    c = C.confidence(p, p.expedition);
  assert.ok(c.value >= 0.05 && c.value <= 0.95);
  assert.ok(['Low', 'Fair', 'Good', 'Excellent'].includes(c.label));
  assert.ok(c.factors.length >= 3);
  p.expedition.enc.trust = 100;
  p.expedition.enc.hp = 1;
  assert.ok(C.confidence(p, p.expedition).value > c.value);
});

test('returning home: the walk\'s result is paid once, the caught Pokémon becomes a resident with its park skill', () => {
  const { p, team } = readyPark();
  p.parks[0].habitats.meadow.fence = 1; // room for the newcomer
  assert.ok(X.start(p, team, 'p1', 3).ok);
  const coins = p.coins,
    berries = p.berries,
    count = p.residents.length,
    lead = P.find(p, team[0]);
  const res = walkResult(p, {
    resources: { berries: 5, coins: 12, rp: 2 },
    staminaLeft: { [team[0]]: 6.5 },
    caught: [{ dex: 133, lvl: 5, method: 'peaceful' }]
  });
  const r = X.finish(p, res);
  assert.equal(r.caught.length, 1);
  const c = r.caught[0];
  assert.ok(c.skill && P.Species.skill(c.dex) && c.dex === 133 && c.lvl === 5);
  assert.equal(p.residents.length, count + 1);
  assert.equal(p.expedition, null);
  assert.equal(X.finish(p, res), null, 'finishing twice does nothing');
  assert.equal(p.coins, coins + 12);
  assert.equal(p.berries, berries + 5);
  assert.ok(p.caught[133] === 1 && p.stats.expeditions === 1 && p.stats.catches === 1);
  assert.equal(lead.stamina, 6.5, 'the walk decides what is left');
  assert.equal(c.park, 'p1', 'the newcomer moves into the park the expedition left from');
});

test('a tired team cannot depart; a retreat keeps the haul; an exhausted team comes home by itself', () => {
  const { p, team } = readyPark();
  P.find(p, team[1]).stamina = 2;
  assert.equal(X.canStart(p, team, 'p1').ok, false);
  P.find(p, team[1]).stamina = 10;
  assert.ok(X.start(p, team, 'p1').ok);
  const berries = p.berries;
  const r = X.finish(p, walkResult(p, { outcome: 'retreated', trailComplete: false, resources: { berries: 5 } }));
  assert.equal(r.evoHow, 'retreat');
  assert.equal(p.berries, berries + 5);
  // Exhaustion: whatever the walk brings is kept, everyone comes home with what stamina is left (0 at worst).
  const q = readyPark();
  X.start(q.p, q.team, 'p1');
  const out = X.finish(q.p, walkResult(q.p, { outcome: 'exhausted', trailComplete: false, staminaLeft: { [q.team[0]]: 0, [q.team[1]]: 0, [q.team[2]]: 0 } }));
  assert.equal(out.evoHow, 'exhausted');
  assert.ok(q.team.every(id => P.find(q.p, id).stamina === 0));
  assert.equal(q.p.residents.length, 8, 'nobody is lost');
});

test('sanitize repairs a hand-edited park instead of trusting it', () => {
  const p = P.create(1, 'Shy');
  const bad = clone(p);
  bad.coins = -50;
  bad.berries = 'lots';
  bad.balls = 1e12;
  bad.residents[0].stamina = 999;
  bad.residents[0].lvl = -3;
  bad.residents[0].dex = 999999;
  bad.residents[1].job = 'elsewhere';
  bad.team = [bad.residents[1].id, bad.residents[1].id, 424242];
  bad.parks[0].habitats = { meadow: { clean: 500, fence: 'yes' } };
  bad.expedition = { seed: 'x', team: [1, 2, 3] };
  const q = P.sanitize(bad);
  assert.equal(q.coins, 0);
  assert.ok(Number.isFinite(q.berries) && q.berries >= 0);
  assert.ok(P.Balls.total(q) <= P.Balls.BALLS.poke.cap, 'a tampered ball count is capped');
  assert.equal(q.residents.length, 7, 'unknown species dropped');
  assert.ok(q.residents.every(r => r.stamina <= 10 && r.lvl >= 1));
  assert.equal(q.residents[0].job, null);
  assert.equal(q.team.length, 1);
  assert.equal(q.parks[0].habitats.meadow.clean, 100);
  assert.equal(q.expedition, null);
  assert.equal(P.sanitize('nope'), null);
});

test('the park lives in its own section of the PokéSurvivor save: default null, sanitized on load, higher revision wins on merge', () => {
  G.DB.playAsGuest();
  const save = G.DB.save;
  assert.equal(save.park, null, 'the main game never creates it');
  const p = P.create(4, 'Calm');
  p.rev = 3;
  const older = clone(save),
    newer = clone(save);
  older.updated = 1000;
  newer.updated = 2000;
  older.park = clone(p);
  older.park.rev = 9;
  older.park.coins = 321;
  newer.park = clone(p);
  newer.park.rev = 4;
  assert.equal(G.DB.merge(older, newer).park.coins, 321, 'the park with the higher rev wins, even from the older save');
  newer.park = null;
  assert.equal(G.DB.merge(older, newer).park.rev, 9);
  // A tampered save section is cleaned when G.DB sanitizes (through merge -> migrate on load).
  const tampered = clone(save);
  tampered.park = { started: true, coins: -9, residents: 'x' };
  const merged = G.DB.merge(tampered, null);
  assert.ok(merged);
  G.DB.save.park = clone(p);
  G.DB.save.park.coins = 77;
  assert.equal(P.load().coins, 77 + 0 * 1, 'load() sanitizes and catches up');
});

// ====================== multiple parks ======================

/** The Meadow game as version 1 of the save wrote it: one park, no `parks`, residents without a park. */
function v1Save() {
  const p = P.create(7, 'Calm');
  const old = clone(p);
  old.v = 1;
  old.rev = 5;
  old.balls = 7; // before the tiers the stock was one number
  old.habitats = { meadow: { clean: 55, fence: 1 } };
  delete old.parks;
  delete old.pending;
  delete old.sel;
  delete old.nextParkId;
  for (const r of old.residents) delete r.park;
  return old;
}

test('biome data is complete: all ten biomes are open, with regions and species lined up', () => {
  const open = B.open().map(b => b.id);
  for (const id of ['meadow', 'forest', 'lake', 'cave']) assert.ok(open.includes(id), id + ' is open');
  for (const id of ['power', 'cold', 'swamp', 'highland', 'coast', 'desert']) assert.ok(B.has(id) && B.isOpen(id), id + ' is open');
  assert.equal(open.length, 10, 'ten open biomes');
  assert.ok(open.length >= E.MAX_PARKS, 'enough open biomes to fill every park slot');
  for (const b of B.LIST) {
    assert.ok(b.habitat.capacity > 0 && b.habitat.dutySlots > 0 && b.land >= 2 && b.guests >= 0, b.id);
    assert.ok(b.upkeep.coins >= 0 && b.upkeep.berries >= 0, b.id);
    assert.ok(b.weather.length >= 3 && b.weather.every(w => w.w > 0), b.id + ' weather');
    assert.ok(
      b.zones.every(z => B.has(z) && z !== b.id),
      b.id + ' zones'
    );
    assert.ok(B.REGIONS[b.region], b.id + ' region');
    assert.ok(Number.isFinite(b.map.water.rx) && b.map.trees >= 0, b.id + ' map');
    assert.ok(typeof b.map.tiles === 'number' || G.Tiles.ARENA_TYPES.includes(b.map.tiles) || /^park:/.test(b.map.tiles) && G.Tiles.PARK[b.map.tiles.slice(5)] != null, b.id + ' palette');
  }
  for (const [id, reg] of Object.entries(B.REGIONS)) {
    // The region's wild pool is what the walk spawns: real species with a temperament the walk knows.
    assert.ok(reg.pool.length >= 4 && reg.wild.length >= 4, id);
    assert.deepEqual([...new Set(reg.pool.map(e => e.dex))], clone(reg.wild), id + ' wild list follows the pool');
    for (const e of reg.pool) {
      assert.ok(G.DEX_BY[e.dex] && P.Species.get(e.dex), `${id}: ${e.dex} is a species`);
      assert.ok(G.Explore.Config.TEMPERS[e.temper] && e.w > 0, `${id}: ${e.dex} temper and weight`);
    }
  }
  // Every open biome has a walk of its own look, and every park weather id maps to a walk weather.
  for (const b of open) {
    assert.ok(G.Explore.Config.BIOMES[b], b + ' has a walk biome');
    for (const w of B.get(b).weather) assert.ok(G.Explore.Config.WEATHER[P.ExploreHost.weatherFor(w.id)], `${b}/${w.id} maps to a walk weather`);
  }
  // Every habitat a species names exists, and every open biome has natives that can live there.
  for (const sp of P.Species.LIST) for (const h of sp.habitats) assert.ok(B.has(h), `${sp.dex} habitat ${h}`);
  // (the hand-authored roster plus the default profiles of every species: the Cold Reserve's natives are Ice-types with a derived profile)
  for (const id of open)
    assert.ok(
      G.DEX.some(d => P.Species.get(d.dex).habitats.includes(id)),
      id + ' has natives'
    );
  // Weather is a pure pick from (seed, time slot): the same after a reload, different across slots/seeds.
  const t0 = 1_800_000_000_000;
  assert.equal(B.weatherNow('lake', 5, t0).id, B.weatherNow('lake', 5, t0 + 1000).id);
  const kinds = new Set();
  for (let s = 1; s < 60; s++) kinds.add(B.weatherNow('lake', s, t0).id + B.weatherNow('lake', 5, t0 + s * B.WEATHER_MS).id);
  assert.ok(kinds.size > 3);
});

test('maps: bounded, deterministic, distinct per biome, and every site is reachable from the gate', () => {
  const M = P.Map;
  const layout = sc => {
    const rows = [];
    for (let ty = 0; ty < M.H; ty++) {
      let r = '';
      for (let tx = 0; tx < M.W; tx++) r += sc.terrain(tx, ty)[0];
      rows.push(r);
    }
    return rows.join('\n') + JSON.stringify(sc.props.map(o => [o.type, o.tx, o.ty]));
  };
  const seen = {};
  for (const b of B.LIST) {
    for (let seed = 1; seed <= 40; seed++) {
      const sc = M.build(b.id, seed * 7919);
      assert.equal(layout(sc), layout(M.build(b.id, seed * 7919)), `${b.id} #${seed} is deterministic`);
      // Walls all around, the gate open.
      for (let tx = 0; tx < M.W; tx++) assert.equal(sc.terrain(tx, 0), 'wall');
      for (let ty = 0; ty < M.H; ty++) assert.ok(sc.terrain(0, ty) === 'wall' && sc.terrain(M.W - 1, ty) === 'wall');
      assert.equal(sc.terrain(11, M.H - 1), 'floor', 'the gate is open');
      assert.ok(sc.reach.has('11,' + (M.H - 2)));
      // Every site list is non-empty and every site stands on a tile the gate can reach.
      for (const [kind, list] of Object.entries(sc.sites)) {
        assert.ok(list.length > 0, `${b.id} #${seed}: ${kind} sites`);
        for (const site of list) {
          if (kind === 'gate') continue;
          assert.ok(sc.walkable(site.x, site.y), `${b.id} #${seed}: ${kind} site is walkable`);
          assert.ok(
            sc.reach.has(Math.floor(site.x / M.TS) + ',' + Math.floor(site.y / M.TS)),
            `${b.id} #${seed}: ${kind} site is reachable`
          );
        }
      }
    }
    seen[b.id] = layout(M.build(b.id, 7));
  }
  assert.equal(new Set(Object.values(seen)).size, B.LIST.length, 'the same seed gives a different map in every biome');
  assert.notEqual(layout(M.build('forest', 1)), layout(M.build('forest', 2)), 'the seed changes the map');
  // Only the active map exists: use() swaps it.
  assert.equal(M.use('cave', 3).biome, 'cave');
  assert.equal(M.use('lake', 3).biome, 'lake');
  assert.equal(M.active.biome, 'lake');
  M.dispose();
  assert.equal(M.active, null);
});

test('migration: an old single-Meadow save becomes parks[0] and loses nothing', () => {
  const old = v1Save();
  old.expedition = null;
  const before = clone(old);
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.parks.length, 1);
  const pk = q.parks[0];
  assert.equal(pk.biome, 'meadow');
  assert.equal(pk.id, 'p1');
  assert.deepEqual(clone(pk.habitats), { meadow: { clean: 55, fence: 1 } }, 'habitat state kept');
  assert.ok(pk.seed > 0 && pk.name === 'Meadow Park' && pk.buildings.length === 0 && pk.upkeep.short === 0);
  assert.equal(q.habitats, undefined, 'the single-park field is gone');
  assert.equal(q.residents.length, before.residents.length, 'every resident survives');
  assert.ok(q.residents.every(r => r.park === 'p1'));
  assert.deepEqual(
    q.residents.map(r => [r.id, r.dex, r.job, r.lvl]),
    before.residents.map(r => [r.id, r.dex, r.job, r.lvl]),
    'ids, species, jobs and levels are untouched'
  );
  for (const k of ['coins', 'rp', 'rep', 'berries']) assert.equal(q[k], before[k], k);
  assert.deepEqual(clone(q.balls), clone(P.Balls.fresh(before.balls)), 'the old ball count became Poké Balls');
  assert.deepEqual(clone(q.seen), before.seen);
  assert.equal(q.rev, before.rev + 1, 'the revision goes up so the migrated copy wins a merge');
  assert.deepEqual(clone(q.pending), []);
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'migrating twice changes nothing more');
  // An expedition of the five-node version in progress is wrapped up as a safe return (see the legacy test).
  const mid = v1Save();
  const team = [mid.residents[0].id, mid.residents[1].id, mid.residents[2].id];
  mid.expedition = { seed: 4242, team, node: 1, loot: { berries: 3, coins: 0, rp: 0 }, log: ['x'], done: false, how: '', at: 1 };
  const berries = mid.berries;
  const m = P.sanitize(mid);
  assert.equal(m.expedition, null);
  assert.equal(m.berries, berries + 3, 'what it had gathered comes home');
  assert.equal(m.residents.length, before.residents.length);
  assert.match(X.notice(), /older version/);
  X.clearNotice();
  // Through the PokéSurvivor save section (what G.DB hands to G.Park on load): the same result.
  G.DB.playAsGuest();
  G.DB.save.park = v1Save();
  const loaded = P.load();
  assert.equal(loaded.parks.length, 1);
  assert.equal(loaded.residents.length, before.residents.length);
  assert.equal(G.DB.save.park.v, P.VERSION, 'the save section itself is upgraded');
});

test('unlock rules: rank AND coins, the n-th park needs a rank, a maximum of ten, no repeated biomes, and a biome may ask for more', () => {
  assert.equal(E.MAX_PARKS, 10);
  assert.equal(E.PARK_UNLOCKS.length, E.MAX_PARKS);
  assert.deepEqual(clone(E.PARK_UNLOCKS.map(u => u.rank)), [1, 2, 3, 4, 4, 4, 5, 5, 5, 5]);
  assert.deepEqual(clone(E.PARK_UNLOCKS.slice(0, 4).map(u => u.cost)), [0, 200, 500, 1000], 'the first four rows are the original table');
  assert.ok(E.PARK_UNLOCKS.every((u, i, a) => !i || (u.rank >= a[i - 1].rank && u.cost > a[i - 1].cost)), 'a later park never asks less');
  const p = P.create(7, 'Calm');
  assert.equal(E.rankOf(0), 'Small Sanctuary');
  assert.equal(E.rankOf(10), 'Community Park');
  assert.equal(E.rankInfo(0).next.name, 'Community Park');
  assert.equal(E.rankInfo(5).pct, 50);
  // Park 2: rank 2 and 200 coins. Each shortfall is explained.
  let r = P.canUnlock(p, 'forest');
  assert.equal(r.ok, false);
  assert.match(r.why, /rank 2/i);
  assert.match(r.why, /200 coins/);
  p.coins = 5000;
  r = P.canUnlock(p, 'forest');
  assert.ok(!r.ok && /rank 2/i.test(r.why) && !/coins/.test(r.why), 'rank missing, coins fine');
  p.rep = 10;
  p.coins = 199;
  r = P.canUnlock(p, 'forest');
  assert.ok(!r.ok && /200 coins/.test(r.why) && !/rank/i.test(r.why), 'coins missing, rank fine');
  p.coins = 200;
  // Biome rules.
  assert.match(P.canUnlock(p, 'meadow').why, /already run a Meadow/);
  assert.match(P.canUnlock(p, 'volcano').why, /Unknown biome/);
  const second = P.unlockPark(p, 'forest', { seed: 11, name: 'Mossy Glen' });
  assert.ok(second.ok);
  assert.equal(p.coins, 0, 'the fee is paid');
  assert.equal(p.parks.length, 2);
  assert.deepEqual([second.park.id, second.park.biome, second.park.name, second.park.seed], ['p2', 'forest', 'Mossy Glen', 11]);
  assert.ok(second.park.unlocked > 0 && Object.keys(second.park.habitats).join() === 'forest');
  // Park 3 needs rank 3 and 500; park 4 rank 4 and 1000.
  p.coins = 500;
  p.rep = 24.9;
  assert.match(P.canUnlock(p, 'lake').why, /rank 3/i);
  p.rep = 25;
  assert.ok(P.unlockPark(p, 'lake').ok);
  p.coins = 5000;
  p.rep = 44;
  assert.match(P.canUnlock(p, 'cave').why, /rank 4 \(National Research Park\)/);
  p.rep = 45;
  p.coins = 999;
  assert.match(P.canUnlock(p, 'cave').why, /1000 coins/);
  p.coins = 1000;
  assert.ok(P.unlockPark(p, 'cave').ok);
  assert.equal(p.parks.length, 4);
  assert.deepEqual(clone(p.parks.map(x => x.id)), ['p1', 'p2', 'p3', 'p4']);
  // The fifth park: the slot asks rank 4 and 1500; the Power Garden adds its own fee (150) on top, the Highland rank 4 and 250.
  p.rep = 45;
  p.coins = 1500;
  assert.match(P.canUnlock(p, 'power').why, /1650 coins/);
  assert.equal(E.nextPark(p, 'power').cost, 1650);
  assert.equal(E.nextPark(p).cost, 1500, 'with no biome the slot alone');
  p.coins = 1650;
  assert.ok(P.unlockPark(p, 'power').ok);
  assert.equal(p.coins, 0);
  // Up to ten parks (one per biome): the rest of the table, rank and coins of the slot plus the biome's own.
  p.rep = 999;
  p.coins = 999999;
  for (const b of ['cold', 'swamp', 'highland', 'coast', 'desert']) assert.ok(P.unlockPark(p, b).ok, b);
  assert.equal(p.parks.length, 10);
  assert.deepEqual(clone(p.parks.map(x => x.biome)), ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert']);
  // The maximum: nothing more, whatever the rank and the purse.
  assert.match(P.canUnlock(p, 'meadow').why, /maximum of 10 parks/);
  assert.equal(E.nextPark(p).max, true);
  assert.equal(P.unlockPark(p, 'meadow').ok, false);
  assert.equal(p.parks.length, 10);
});

test('reputation is earned from new residents, catches, expedition returns and thriving parks', () => {
  const p = P.create(7, 'Calm');
  assert.equal(p.rep, 0);
  P.addResident(p, 19, { seed: 1 });
  assert.equal(p.rep, E.REP.resident);
  // A trail completed with a catch pays the catch, the return and the new resident.
  p.parks[0].habitats.meadow.fence = 1; // room for the newcomer
  const { team } = readyPark();
  assert.ok(X.start(p, team, 'p1').ok);
  const rep = p.rep;
  assert.equal(X.finish(p, walkResult(p, { caught: [{ dex: 21, lvl: 4, method: 'battle' }] })).caught.length, 1);
  assert.ok(Math.abs(p.rep - (rep + E.REP.expedition + E.REP.catch + E.REP.resident)) < 1e-9);
  // A retreat earns nothing for the return itself.
  const q = P.create(7, 'Calm');
  X.start(q, readyPark().team, 'p1');
  X.finish(q, walkResult(q, { outcome: 'retreated', trailComplete: false }));
  assert.equal(q.rep, 0);
  // Thriving parks add a little each park day; struggling ones add nothing.
  const t = P.create(7, 'Calm');
  t.parks[0].habitats.meadow = { clean: 100, fence: 1 };
  t.berries = 999;
  assert.ok(H.health(t, t.parks[0]).overall >= 75, 'a cared-for meadow thrives');
  P.tick(t, 10);
  assert.ok(t.rep > 0.2 && t.rep < 0.5, 'about 0.03 a day: ' + t.rep);
  const w = P.create(7, 'Calm');
  w.berries = 0;
  P.tick(w, 5);
  assert.equal(w.rep, 0);
});

test('limits: resident capacity, building and habitat slots, and species rules per park', () => {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 99999;
  const lake = openPark(p, 'lake'),
    cave = openPark(p, 'cave');
  // (a) Resident capacity (size units): the Lake holds 8; Machop-sized residents take 2 each.
  let used = 0;
  for (const dex of [183, 7, 60, 54]) {
    assert.ok(P.canHouse(p, dex, lake.id).ok, 'room for ' + dex);
    P.addResident(p, dex, { park: lake.id });
    used += P.Species.get(dex).size;
  }
  assert.equal(H.health(p, lake).capacity.used, used);
  while (H.health(p, lake).capacity.used < H.health(p, lake).capacity.max) P.addResident(p, 183, { park: lake.id });
  const full = P.canHouse(p, 183, lake.id);
  assert.equal(full.ok, false);
  assert.match(full.why, /is full \(8\/8 space used/);
  assert.ok(H.repair(p, lake).ok, 'repairing the fence adds capacity');
  assert.equal(H.health(p, lake).capacity.max, 12);
  assert.ok(P.canHouse(p, 183, lake.id).ok);
  // (b) Land slots: the Meadow has 4: the habitat, the inherited Welcome Center (design 10.2), one zone and one more building fill it.
  const meadow = p.parks[0];
  assert.deepEqual(clone(H.land(meadow)), { used: 2, total: 4 });
  assert.match(H.canAddZone(p, meadow, 'cave').why, /cannot host a Cave zone/, 'allowed habitat types come from the biome');
  assert.ok(H.addZone(p, meadow, 'forest').ok);
  assert.match(H.addZone(p, meadow, 'forest').why, /already has a Forest zone/);
  assert.ok(meadow.buildings.includes('welcome'), 'a new game inherits the Welcome Center');
  assert.match(H.build(p, meadow, 'welcome').why, /already built/);
  assert.ok(H.build(p, meadow, 'berry_garden').ok);
  assert.deepEqual(clone(H.land(meadow)), { used: 4, total: 4 });
  const noLand = H.build(p, meadow, 'care_center');
  assert.ok(!noLand.ok && /no free land \(4\/4 slots used\)/.test(noLand.why));
  assert.match(H.addZone(p, meadow, 'lake').why, /no free land/);
  p.coins = 0;
  assert.match(H.build(p, cave, 'welcome').why, /You need 80 coins/);
  // Zones add space and make their species feel at home; buildings add effects.
  assert.ok(H.health(p, meadow).capacity.max >= 10 + 3);
  assert.ok(H.fitOf(meadow, 43).level === 'home' || H.fitOf(meadow, 43).level === 'fine');
  // (c) Species rules: the Cave welcomes at most 2 guests that prefer other habitats.
  const cavePk = cave;
  assert.equal(H.fitOf(cavePk, 74).level, 'home', 'Geodude is a cave native');
  assert.equal(H.fitOf(cavePk, 41).level, 'home');
  assert.equal(H.fitOf(cavePk, 25).level, 'away', 'Pikachu prefers meadows');
  assert.match(H.fitOf(cavePk, 25).text, /prefers the Meadow.*out of place/);
  assert.equal(H.fitOf(cavePk, 19).level, 'away');
  assert.equal(H.fitOf(cavePk, 95 in P.Species.BY ? 95 : 74).level, 'home');
  P.addResident(p, 25, { park: cave.id });
  P.addResident(p, 19, { park: cave.id });
  const g = H.guests(p, cavePk);
  assert.deepEqual([g.n, g.max], [2, 2]);
  const no = P.canHouse(p, 52, cave.id);
  assert.ok(!no.ok && /already hosts 2 guests/.test(no.why) && /limit 2/.test(no.why));
  assert.ok(P.canHouse(p, 74, cave.id).ok, 'natives are always welcome (space permitting)');
  // A mismatch never blocks CARING for a Pokémon the player already owns: it works, rests and gets a penalty.
  const pika = P.residentsIn(p, cave.id).find(r => r.dex === 25);
  assert.ok(pika && H.setDuty(p, pika.id, true).ok && pika.job === 'cave');
  const hl = H.health(p, cavePk);
  assert.equal(hl.fit.away, 2);
  assert.ok(hl.reasons.comfort.some(r => /2 out of place/.test(r.text)));
  const comfortAway = H.health(p, cavePk).comfort;
  const nativesOnly = clone(p);
  nativesOnly.residents = nativesOnly.residents.filter(r => r.park !== cave.id || r.dex === 74);
  const caveOnly = nativesOnly.parks.find(x => x.id === cave.id);
  assert.ok(H.health(nativesOnly, caveOnly).comfort > comfortAway, 'natives only: more comfortable than with guests');
  P.tick(p, 3);
  assert.ok(
    P.residentsIn(p, cave.id).every(r => r.stamina >= 0 && r.happy >= 0),
    'guests are cared for like anyone else'
  );
});

test('upkeep: daily coins and berries per park; unpaid upkeep only softens bonuses and never harms anyone', () => {
  const p = P.create(7, 'Calm');
  const meadow = p.parks[0];
  assert.deepEqual(clone(H.upkeepOf(meadow)), { coins: 2, berries: 0 }, 'the Meadow\'s own 1 coin and the inherited Welcome Center\'s 1');
  const cave = openPark(p, 'cave');
  assert.deepEqual(clone(H.upkeepOf(cave)), { coins: 3, berries: 0.75 });
  H.build(Object.assign(p, { coins: 999 }), cave, 'welcome');
  assert.equal(H.upkeepOf(cave).coins, 4, 'buildings add to the upkeep');
  assert.ok(B.get('forest').upkeep.coins > B.get('meadow').upkeep.coins, 'bigger biomes cost more');
  // A healthy Meadow pays its way: income is higher than the upkeep.
  const q = P.create(7, 'Calm');
  q.coins = 100;
  const c0 = q.coins;
  const sum = P.tick(q, 1);
  assert.equal(sum.upkeepCoins, 2);
  assert.ok(q.coins > c0, 'net positive');
  // An empty park earns nothing, so with no coins it cannot pay: it is "overdue" and nothing else happens.
  const r = P.create(7, 'Calm');
  const empty = openPark(r, 'cave');
  r.coins = 0;
  r.berries = 0;
  const comfort0 = H.health(r, empty).comfort;
  assert.equal(H.advance(r, empty).paid, false);
  assert.equal(empty.upkeep.short, 1);
  assert.equal(H.upkeepState(empty).label, 'Overdue');
  H.advance(r, empty);
  H.advance(r, empty);
  assert.equal(empty.upkeep.short, 3);
  const glum = H.health(r, empty);
  assert.ok(glum.reasons.comfort.some(x => /Upkeep overdue/.test(x.text) && x.v === -9));
  assert.ok(glum.comfort < comfort0);
  empty.upkeep.short = 0;
  assert.equal(H.health(r, empty).comfort - glum.comfort, 9, 'overdue lowers comfort by 3 per day overdue');
  empty.upkeep.short = 3;
  r.coins = 50;
  const paid = H.advance(r, empty);
  assert.ok(paid.paid);
  assert.equal(empty.upkeep.short, 0, 'paying clears it at once');
  assert.equal(r.coins, 47);
  assert.deepEqual(clone(paid.upkeep), { coins: 3, berries: 0.75 });
  // The shared economy: another park's income pays this park's upkeep.
  const shared = P.create(7, 'Calm');
  shared.parks[0].habitats.meadow = { clean: 100, fence: 1 }; // a healthy Meadow whatever the weather of the hour is
  shared.coins = 0;
  const cave2 = openPark(shared, 'cave');
  shared.coins = 0;
  P.tick(shared, 1);
  assert.equal(cave2.upkeep.short, 0, 'the Meadow earned enough to cover it');
  // Weeks of neglect: capped, and not one Pokémon lost or hurt.
  const n = P.create(7, 'Calm');
  openPark(n, 'cave');
  const people = n.residents.length;
  for (let i = 0; i < 500; i++) {
    n.coins = 0;
    n.berries = 0;
    P.tick(n, 1);
  }
  assert.ok(n.parks[1].upkeep.short <= 10);
  assert.equal(n.residents.length, people);
  assert.ok(n.residents.every(x => x.stamina >= 0 && x.happy >= 0 && x.lvl >= 1 && x.dex));
  // Offline catch-up pauses instead of punishing: an unpayable day changes nothing at all.
  const o = P.create(7, 'Calm');
  const lonely = openPark(o, 'cave');
  o.coins = 0;
  const snap = clone(lonely);
  const res = H.advance(o, lonely, { offline: true });
  assert.ok(res.paused && !res.paid);
  assert.deepEqual(clone(lonely), snap, 'no penalty, no drift while paused');
  assert.equal(o.coins, 0);
  o.residents = [];
  assert.equal(P.tick(o, 3, { offline: true }).pausedParks, 2, 'with no income at all every park just pauses');
  assert.equal(o.parks[0].upkeep.short + o.parks[1].upkeep.short, 0);
});

test('offline catch-up is capped: a long absence applies a few park days at most and tells the player', () => {
  const p = P.create(7, 'Calm');
  const now = 1_900_000_000_000;
  p.tickAt = now - 10 * 3600 * 1000; // away 10 hours
  const people = p.residents.length;
  const coins = p.coins;
  const back = P.catchUp(p, now);
  assert.equal(back.days, 1200);
  assert.equal(back.applied, P.MAX_CATCHUP);
  assert.equal(back.paused, 1200 - P.MAX_CATCHUP, 'the rest is paused, not simulated');
  assert.equal(p.tickAt, now);
  assert.ok(p.coins - coins <= P.MAX_CATCHUP * 12, 'income is capped too: ' + (p.coins - coins));
  assert.equal(p.residents.length, people);
  assert.equal(back.upkeepCoins, P.MAX_CATCHUP * 2);
  assert.equal(P.catchUp(p, now + 5000), null, 'nothing to report after a few seconds');
  // Resting is free: tired residents recover while the player is away.
  const q = P.create(7, 'Calm');
  q.residents[3].stamina = 1;
  q.tickAt = now - 3600 * 1000;
  P.catchUp(q, now);
  assert.ok(q.residents[3].stamina > 5);
  // load() does the same and keeps the summary for the welcome-back message.
  G.DB.playAsGuest();
  const l = P.create(7, 'Calm');
  l.tickAt = Date.now() - 3 * 3600 * 1000;
  G.DB.save.park = clone(l);
  const loaded = P.load();
  assert.ok(loaded.tickAt >= Date.now() - 5000);
  const sum = P.returnSummary();
  assert.ok(sum && sum.applied === P.MAX_CATCHUP && sum.away >= 3 * 3600 * 1000 - 5000);
  P.clearReturn();
  assert.equal(P.returnSummary(), null);
});

test('moving residents between parks: space, species rules, cost and every error message', () => {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 99999;
  const lake = openPark(p, 'lake'),
    cave = openPark(p, 'cave');
  const squirtle = p.residents[0],
    pika = byDex(p, 25);
  // Errors first.
  assert.match(P.canMove(p, 424242, lake.id).why, /Unknown Pokémon/);
  assert.match(P.canMove(p, squirtle.id, 'p9').why, /does not exist/);
  assert.match(P.canMove(p, squirtle.id, 'p1').why, /already lives in Meadow Park/);
  // A successful move: costs stamina, stops the job, leaves the team, keeps everything else.
  H.setDuty(p, squirtle.id, true);
  P.setTeam(p, [squirtle.id, pika.id]);
  const coins = p.coins,
    n = p.residents.length;
  const c = P.canMove(p, squirtle.id, lake.id);
  assert.ok(c.ok && c.cost.stamina === P.MOVE_STAMINA);
  assert.equal(c.fit.level, 'home');
  const stamina = squirtle.stamina;
  const res = P.moveResident(p, squirtle.id, lake.id);
  assert.ok(res.ok);
  assert.equal(squirtle.park, lake.id);
  assert.equal(squirtle.job, null);
  assert.equal(squirtle.stamina, stamina - P.MOVE_STAMINA);
  assert.deepEqual(clone(p.team), [pika.id]);
  assert.equal(p.residents.length, n, 'nobody is lost');
  assert.equal(p.coins, coins, 'a rested resident walks for free');
  assert.equal(P.residentsIn(p, 'p1').length, n - 1);
  // Too tired: carried for coins; no coins and no stamina: refused with the reason.
  squirtle.stamina = 1;
  assert.deepEqual(clone(P.canMove(p, squirtle.id, 'p1').cost), { coins: P.MOVE_COINS });
  P.moveResident(p, squirtle.id, 'p1');
  assert.equal(p.coins, coins - P.MOVE_COINS);
  squirtle.stamina = 1;
  p.coins = 3;
  const tired = P.canMove(p, squirtle.id, lake.id);
  assert.ok(!tired.ok && /too tired to travel \(needs 2 stamina, or 8 coins/.test(tired.why));
  assert.equal(squirtle.park, 'p1', 'a refused move changes nothing');
  p.coins = 999;
  squirtle.stamina = 10;
  // Out on an expedition: cannot move.
  assert.ok(X.start(p, [squirtle.id, byDex(p, 16).id, pika.id], 'p1').ok);
  assert.match(P.canMove(p, squirtle.id, lake.id).why, /is out on an expedition/);
  p.expedition = null;
  // Destination space: fill the cave with natives, then the next move is refused.
  while (H.health(p, cave).capacity.used < H.health(p, cave).capacity.max) P.addResident(p, 74, { park: cave.id });
  const fullCave = P.canMove(p, byDex(p, 50).id, cave.id);
  assert.ok(!fullCave.ok && /Cave Park is full/.test(fullCave.why));
  // Destination species rules: a third guest is refused with the explanation.
  const lakePika = P.addResident(p, 25, { park: lake.id });
  P.addResident(p, 19, { park: lake.id });
  const guest = P.canMove(p, byDex(p, 52).id, lake.id);
  assert.ok(!guest.ok && /already hosts 2 guests that do not belong in the Lake \(limit 2\)/.test(guest.why));
  // A resident that already counts as a guest can move on to a park where it is at home.
  const back = P.canMove(p, lakePika.id, 'p1');
  assert.ok(back.ok, back.why);
  assert.equal(back.fit.level, 'home');
});

test('sanitize repairs tampered multi-park saves: biomes, duplicates, caps, over-capacity, names, nobody deleted', () => {
  const base = P.create(7, 'Calm');
  base.rep = 999;
  base.coins = 99999;
  for (const b of ['forest', 'lake', 'cave']) openPark(base, b);
  const bad = clone(base);
  // Unknown and repeated biomes, a closed biome, duplicate ids, junk values, too many parks.
  bad.parks[1].biome = 'volcano';
  bad.parks[2].biome = 'cave';
  bad.parks[3].biome = 'power';
  bad.parks[2].id = bad.parks[0].id;
  bad.parks[1].name = '<img src=x onerror=alert(1)>  Hello\u0000 world and a very long name indeed';
  bad.parks[3].name = '   ';
  bad.parks[0].habitats.meadow = { clean: -50, fence: 7 };
  bad.parks[0].upkeep = { short: 999 };
  bad.parks[0].buildings = ['welcome', 'welcome', 'rocket_silo', 'care_center', 'berry_garden', 'welcome'];
  bad.parks[0].habitats.forest = { zone: 1 };
  bad.parks[0].habitats.cave = { zone: 1 };
  bad.parks[0].seed = -4;
  for (let i = 0; i < 5; i++) bad.parks.push({ id: 'p7', biome: 'meadow', name: 'extra' + i });
  const q = P.sanitize(bad);
  assert.ok(q.parks.length <= E.MAX_PARKS, 'too many parks are cut to the maximum');
  assert.equal(new Set(q.parks.map(x => x.id)).size, q.parks.length, 'ids are unique');
  assert.equal(new Set(q.parks.map(x => x.biome)).size, q.parks.length, 'one park per biome');
  assert.ok(
    q.parks.every(x => B.isOpen(x.biome) && /^p\d+$/.test(x.id)),
    'only open, known biomes'
  );
  assert.ok(q.parks.every(x => x.seed > 0 && x.name.length > 0 && x.name.length <= P.NAME_MAX));
  assert.ok(
    q.parks.every(x => !/[<>\u0000]/.test(x.name)),
    'names carry no markup: ' + q.parks.map(x => x.name)
  );
  assert.ok(q.parks[1].name.startsWith('img srcx onerroralert1') || q.parks[1].name.length > 0);
  const p0 = q.parks[0];
  assert.deepEqual(clone(p0.habitats.meadow), { clean: 0, fence: 1 });
  assert.equal(p0.upkeep.short, 10);
  const freeLand = P.LandPolicy.things(B.get('meadow').land) - Object.keys(p0.habitats).filter(k => k !== 'meadow').length;
  assert.deepEqual(clone(p0.buildings), ['welcome', 'care_center'].slice(0, freeLand));
  assert.ok(H.land(p0).used <= H.land(p0).total, 'land is never over-used');
  assert.ok(!('cave' in p0.habitats), 'a zone the biome does not allow is dropped');
  assert.ok(q.sel && P.parkOf(q, q.sel));
  assert.ok(q.nextParkId > Math.max(...q.parks.map(x => +x.id.slice(1))));
  // Residents pointing at a missing park go to the first one; a job is only valid in the resident's own park.
  const t = clone(base);
  t.residents[0].park = 'p99';
  t.residents[1].park = 'p2';
  t.residents[1].job = 'meadow';
  const tq = P.sanitize(t);
  assert.equal(tq.residents[0].park, 'p1');
  assert.equal(tq.residents[1].job, null);
  // Over-capacity: 40 Pokémon crammed into one park. The newest move on or wait; none is deleted.
  const crowd = clone(base);
  crowd.residents = [];
  for (let i = 0; i < 40; i++) {
    const r = P.makeResident(crowd, [19, 16, 52, 183][i % 4], { park: 'p1' });
    r.at = 1000 + i;
    crowd.residents.push(r);
  }
  const total = crowd.residents.length;
  const cq = P.sanitize(crowd);
  assert.equal(cq.residents.length + cq.pending.length, total, 'every Pokémon is accounted for');
  for (const pk of cq.parks) {
    const c = H.health(cq, pk).capacity;
    assert.ok(c.used <= c.max + 8, `${pk.id} within the tolerance (${c.used}/${c.max})`);
  }
  assert.ok(cq.pending.length <= P.MAX_PENDING);
  assert.ok(
    cq.residents.some(r => r.park !== 'p1'),
    'the overflow moved to other parks'
  );
  // Waiting newcomers are cleaned, capped and never lost by sanitize itself.
  const w = clone(base);
  w.pending = [{ id: 5, dex: 74, lvl: 999, seed: 'x', from: 'moon', park: 'zzz' }, { dex: 999999 }, null];
  for (let i = 0; i < 20; i++) w.pending.push({ dex: 133, lvl: 3 });
  const wq = P.sanitize(w);
  assert.equal(wq.pending.length, P.MAX_PENDING);
  assert.deepEqual([wq.pending[0].lvl, wq.pending[0].from, wq.pending[0].park], [100, 'expedition', 'p1']);
  assert.equal(
    new Set([...wq.pending.map(x => x.id), ...wq.residents.map(x => x.id)]).size,
    wq.pending.length + wq.residents.length,
    'ids stay unique'
  );
  // No parks at all: a Meadow park is restored.
  const none = P.sanitize({ started: true, parks: [], residents: [] });
  assert.equal(none.parks.length, 1);
  assert.equal(none.parks[0].biome, 'meadow');
  // Sanitizing is idempotent.
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q));
  assert.deepEqual(clone(P.sanitize(clone(cq))), clone(cq));
  // Park names are editable but always sanitized.
  const named = P.create(7, 'Calm');
  assert.equal(P.renamePark(named, 'p1', '  Sunny   Fields ').name, 'Sunny Fields');
  assert.equal(P.renamePark(named, 'p1', '<b>Bold</b>').name, 'Bold');
  assert.equal(P.renamePark(named, 'p1', '☃☃☃').name, 'Meadow Park', 'nothing usable falls back to the default');
  assert.equal(P.renamePark(named, 'p1', 'x'.repeat(99)).name.length, P.NAME_MAX);
  assert.equal(P.renamePark(named, 'p9', 'Hi').ok, false);
});

test('the rev merge rule keeps working with several parks', () => {
  G.DB.playAsGuest();
  const save = G.DB.save;
  const a = P.create(4, 'Calm'),
    b = clone(a);
  openPark(b, 'forest');
  a.rev = 3;
  b.rev = 8;
  const older = clone(save),
    newer = clone(save);
  older.updated = 1000;
  newer.updated = 2000;
  older.park = clone(b); // older save, higher revision, two parks
  newer.park = clone(a);
  const merged = G.DB.merge(older, newer);
  assert.equal(merged.park.rev, 8);
  assert.equal(merged.park.parks.length, 2);
  // A migrated old save outranks the old copy it came from (rev + 1), so devices converge on version 2.
  const v1 = v1Save();
  const migrated = P.sanitize(clone(v1));
  assert.ok(migrated.rev > v1.rev);
});

test('expeditions leave from one park, travel its region and are seeded per park', () => {
  const g = caveGame();
  const { p, cave, team } = g;
  // The team must live in the park it leaves from; the message says where everyone is.
  const mixed = X.canStart(p, [team[0], team[1], p.residents[0].id], cave.id);
  assert.ok(!mixed.ok && /lives in Meadow Park.*move it to Cave Park first/.test(mixed.why));
  assert.match(X.canStart(p, team, 'p1').why, /lives in Cave Park/);
  assert.match(X.canStart(p, team, 'p42').why, /Choose the park/);
  assert.ok(X.canStart(p, team, cave.id).ok);
  // Departing records the park, the region of its biome and the weather of the day.
  const run = (seed, game = g) => {
    const q = clone(game.p);
    assert.ok(X.start(q, game.team, game.cave.id, seed).ok);
    return q;
  };
  const a = run(31337),
    b = run(31337);
  a.expedition.at = b.expedition.at = 0;
  assert.deepEqual(clone(a.expedition), clone(b.expedition), 'same seed, same park: the same expedition');
  assert.equal(a.expedition.park, cave.id);
  assert.equal(a.expedition.region, 'echo_tunnels');
  assert.ok(B.weatherById('cave', a.expedition.weather));
  // The walk gets the cave's own biome, wild pool and weather, never the meadow's.
  const inp = P.ExploreHost.input(a, a.expedition);
  assert.equal(inp.biome, 'cave');
  assert.equal(inp.region, 'echo_tunnels');
  const cavePool = new Set(P.WildConfig.poolOf('cave').entries.map(e => e.dex));
  assert.ok(inp.rules.wildPool.length >= 3 && inp.rules.wildPool.every(e => cavePool.has(e.dex)), 'the cave trail only holds species of the cave pool');
  const m = readyPark();
  X.start(m.p, m.team, 'p1', 31337);
  assert.equal(m.p.expedition.region, 'meadow_trail');
  assert.equal(P.ExploreHost.input(m.p, m.p.expedition).biome, 'meadow');
  // The scenes meet only what lives in the region.
  const wild = new Set();
  for (let s = 0; s < 40; s++) wild.add(fx.scene(G, clone(g.p), g.team, cave.id, s + 1, s).expedition.enc.dex);
  assert.deepEqual([...wild].sort((x, y) => x - y), [...B.REGIONS.echo_tunnels.wild].sort((x, y) => x - y));
  // Region and weather follow from the park, not from what a hand-edited save claims.
  const forged = clone(a);
  forged.expedition.region = 'meadow_trail';
  forged.expedition.weather = 'sun';
  forged.expedition.park = 'p77';
  const fq = P.sanitize(forged);
  assert.equal(fq.expedition.park, 'p1');
  assert.equal(fq.expedition.region, 'meadow_trail');
  assert.ok(B.weatherById('meadow', fq.expedition.weather));
  forged.expedition.park = cave.id;
  assert.equal(P.sanitize(clone(forged)).expedition.region, 'echo_tunnels');
});

test('the weather of the day is fixed at departure and nudges the catch odds with a visible reason', () => {
  const g = caveGame();
  const q = fx.scene(G, clone(g.p), g.team, g.cave.id, 9);
  q.expedition.weather = 'still';
  const base = C.confidence(q, q.expedition);
  assert.ok(!base.factors.some(f => /Weather/.test(f.text)), 'still air has no effect');
  q.expedition.weather = 'drip';
  const wet = C.confidence(q, q.expedition);
  const f = wet.factors.find(x => /Weather at Cave Park: dripping/.test(x.text));
  assert.ok(f && f.v === 2);
  assert.ok(wet.value > base.value);
  // The weather also moves comfort, with its name in the reasons.
  const pk = g.cave;
  const withWx = H.health(g.p, pk);
  assert.ok(withWx.reasons.comfort.some(r => r.text === `Weather: ${withWx.weather.name}` || withWx.weather.comfort === 0));
  assert.ok(H.health(g.p, pk).weather.id);
});

test('a Pokémon won on an expedition moves into its park, or waits for a home: it is never lost', () => {
  const home = (starterPark, fillCave) => {
    const g = caveGame();
    if (fillCave)
      while (H.health(g.p, g.cave).capacity.used < H.health(g.p, g.cave).capacity.max) P.addResident(g.p, 74, { park: g.cave.id });
    X.start(g.p, g.team, g.cave.id, 5);
    g.won = dex => walkResult(g.p, { caught: [{ dex, lvl: 6, method: 'peaceful' }] });
    return g;
  };
  // Room and rules allow it: straight into the park the expedition left from.
  const a = home(false, false);
  const ra = X.finish(a.p, a.won(41));
  assert.ok(ra.caught[0] && ra.caught[0].park === a.cave.id && !ra.waiting.length);
  assert.equal(a.p.pending.length, 0);
  // Full park: the newcomer waits; the player is told why, and nothing is lost.
  const b = home(false, true);
  const count = b.p.residents.length;
  const rb = X.finish(b.p, b.won(41));
  assert.ok(!rb.caught.length && rb.waiting.length === 1 && /Cave Park is full/.test(rb.waiting[0].why));
  assert.equal(b.p.residents.length, count);
  assert.equal(b.p.pending.length, 1);
  assert.equal(b.p.pending[0].dex, 41);
  assert.equal(b.p.caught[41], 1, 'the species is still discovered');
  // The save keeps the waiting Pokémon through a reload, and no new expedition leaves until it has a home.
  const reloaded = P.sanitize(clone(b.p));
  assert.equal(reloaded.pending.length, 1);
  assert.match(X.canStart(reloaded, b.team, b.cave.id).why, /Zubat is waiting for a home/);
  // Choosing a park that cannot take it is refused with the reason; a good one welcomes it.
  const w = b.p.pending[0];
  const full = P.placePending(b.p, w.id, b.cave.id);
  assert.ok(!full.ok && /is full/.test(full.why));
  assert.equal(b.p.pending.length, 1, 'a refused placement keeps it waiting');
  // The Meadow has room and Zubat is at ease there (flying types like meadows), so it is welcome.
  assert.equal(P.canHouse(reloaded, 41, 'p1').fit.level, 'fine');
  const placed = P.placePending(reloaded, reloaded.pending[0].id, 'p1');
  assert.ok(placed.ok, placed.why);
  assert.equal(placed.resident.park, 'p1');
  assert.equal(reloaded.pending.length, 0);
  assert.ok(P.placePending(b.p, w.id, 'p1').ok);
  assert.equal(b.p.pending.length, 0);
  // A park that takes a guest says so: the placement works with a warning.
  const d = home(false, false);
  const rd = X.finish(d.p, d.won(25));
  assert.ok(rd.caught[0] && rd.caught[0].park === d.cave.id, 'Pikachu is a guest in the Cave but the Cave has guest room');
  assert.match(P.canHouse(d.p, 25, d.cave.id).warn, /out of place/);
  // Or Storage, and release from there: back to the wild, for a little research.
  const c = home(false, true);
  X.finish(c.p, c.won(41));
  const rp = c.p.rp;
  // In Storage a newcomer is a full record at friendship 30 (as when a park welcomes it), so that step of the reward counts.
  const zubat = P.releaseReward(c.p, { dex: 41, lvl: c.p.pending[0].lvl, friend: 30 });
  assert.ok(fx.releasePending(G, c.p, c.p.pending[0].id).ok);
  assert.equal(c.p.pending.length, 0);
  assert.equal(c.p.rp, rp + zubat.rp, 'the same reward function as a resident release (tests/park-release.test.cjs)');
  assert.ok(zubat.rp >= 2, 'the first prototype paid a flat +2: that stays the floor');
  assert.equal(fx.releasePending(G, c.p, 123).ok, false);
  // The release paths of the park refuse: a Pokémon is released from Storage only (storage tests).
  const ref = home(false, true);
  X.finish(ref.p, ref.won(41));
  assert.equal(P.releasePending(ref.p, ref.p.pending[0].id).ok, false, 'a newcomer goes to Storage first');
  assert.equal(ref.p.pending.length, 1, 'and stays where it was');
});

test('species fit: native, at ease, out of place, with reasons; Park summary lists limits and upkeep', () => {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 99999;
  const lake = openPark(p, 'lake'),
    cave = openPark(p, 'cave');
  assert.equal(H.fitOf(lake, 7).level, 'home', 'Squirtle');
  assert.equal(H.fitOf(lake, 16).level, 'fine', 'Pidgey: flying types like the lake');
  assert.equal(H.fitOf(cave, 66).level, 'home', 'Machop');
  assert.match(H.fitOf(cave, 25).text, /out of place/);
  assert.match(H.fitOf(lake, 16).text, /at ease/);
  const s = P.summary(p, lake);
  assert.deepEqual([s.used, s.max, s.land.used, s.land.total, s.biome.id], [0, 8, 1, 4, 'lake']);
  assert.equal(s.upkeep.cost.coins, 2);
  assert.ok(['Paid', 'Free', 'Overdue'].includes(s.upkeep.label));
});
