// Phase 4 of the feature program: pack leaders in the walk (F-GRP) and the walk's time of day (F-TOD), seen from the park.
//   node --test tests/park-phase4.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const Ex = G.Explore;
const clone = fx.clone;
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
const at = hour => new Date(2026, 11, 2, hour, 0, 0).getTime();

function game(biome = 'meadow') {
  const p = P.create(7, 'Calm');
  let park = p.parks[0];
  let team = [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id];
  if (biome !== 'meadow') {
    p.rep = 200;
    p.coins = 99999;
    const r = P.unlockPark(p, biome, { seed: 5 });
    assert.ok(r.ok, r.why);
    park = r.park;
    team = [74, 41, 50].map(d => P.addResident(p, d, { park: park.id, seed: d }).id);
  }
  return { p, park, team };
}
/** Departs at the given clock hour (the walk's record keeps it) and returns the park's rules for the walk. */
function leave(g, hour, seed = 4242) {
  const real = Date.now;
  Date.now = () => at(hour);
  try {
    const r = P.Expedition.start(g.p, g.team, g.park.id, seed);
    assert.ok(r.ok, r.why);
  } finally {
    Date.now = real;
  }
  return P.ExploreHost.rulesFor(g.p, g.p.expedition);
}

test('the look of a walk by the hour of departure: day 6 to 17, dusk 18 and 19, night 20 to 5; no day or night indoors', () => {
  assert.deepEqual(clone(P.WildConfig.DUSK), { from: 18 });
  const want = { 0: 'night', 5: 'night', 6: 'day', 12: 'day', 17: 'day', 18: 'dusk', 19: 'dusk', 20: 'night', 23: 'night' };
  for (const [h, t] of Object.entries(want)) assert.equal(P.Wild.todOf(+h, 'meadow'), t, h + ':00');
  assert.equal(P.Wild.todOf(23, 'cave'), '', 'the cave is indoors');
  assert.equal(P.WildConfig.indoor('cave'), true);
  assert.equal(P.WildConfig.indoor('meadow'), false);
});

test('the walk gets its time of day from the hour the trip LEFT at, saved with the record (a walk played later looks the same)', () => {
  const g = game();
  assert.equal(leave(g, 21).tod, 'night');
  assert.equal(g.p.expedition.wild.hour, 21);
  const real = Date.now;
  Date.now = () => at(12); // the trip is played at noon: it still looks like night
  try {
    assert.equal(P.ExploreHost.rulesFor(g.p, g.p.expedition).tod, 'night');
    assert.equal(P.ExploreHost.input(g.p, g.p.expedition).rules.tod, 'night');
  } finally {
    Date.now = real;
  }
  const g2 = game();
  assert.equal(leave(g2, 18).tod, 'dusk');
  const g3 = game();
  assert.equal(leave(g3, 11).tod, 'day');
  const cave = game('cave');
  assert.equal(leave(cave, 23).tod, undefined, 'indoors: no night');
});

test('the host asks for pack leaders, and a walk of the cave places Bisharp with their Pawniard', () => {
  const g = game('cave');
  const rules = leave(g, 12, 91);
  assert.equal(rules.groups, true);
  let packs = 0;
  for (let seed = 1; seed <= 40 && !packs; seed++) {
    const h = game('cave');
    leave(h, 12, seed);
    const s = Ex.start(Object.assign(P.ExploreHost.input(h.p, h.p.expedition), { onEncounter() {}, onFinish() {} }));
    for (const w of s.wild.filter(x => x.pack)) {
      packs++;
      assert.equal(s.wild.filter(f => f.follow === w.id).length, 2, 'two followers for ' + G.DEX_BY[w.dex].name);
      assert.equal(G.DEX_BY[w.packDex].name, Ex.Config.GROUPS[w.dex] && G.DEX_BY[Ex.Config.GROUPS[w.dex].follow].name);
    }
    assert.equal(new Set(s.wild.map(w => w.id)).size, s.wild.length, 'unique ids');
  }
  assert.ok(packs > 0, 'some trip of the cave met a pack leader in 40 seeds');
});

test('a pack leader in the catch scene: the scene keeps the pack, the odds lose 4 points per follower and say why, a plain Pokémon has none', () => {
  assert.deepEqual(clone(P.CatchConfig.GROUP), { odds: 0.04 });
  const make = group => {
    const g = game();
    assert.ok(P.Expedition.start(g.p, g.team, g.park.id, 11).ok);
    const exp = g.p.expedition;
    const pl = fx.payload(G, exp, 0);
    if (group) pl.group = group;
    exp.enc = P.Catch.createFrom(exp, pl, { berries: 0, tiers: { poke: 3 } }, exp.team.map(id => ({ id, stamina: 10 })));
    return { g, exp };
  };
  const plain = make(null);
  assert.equal(plain.exp.enc.group, undefined);
  const lead = make({ dex: 624, name: 'Pawniard', n: 2 });
  assert.deepEqual(clone(lead.exp.enc.group), { dex: 624, n: 2 });
  const a = P.Catch.confidence(plain.g.p, plain.exp),
    b = P.Catch.confidence(lead.g.p, lead.exp);
  assert.ok(Math.abs(a.value - b.value - 0.08) < 0.011 || a.value - b.value > 0.05, `odds ${a.value} vs ${b.value}`);
  assert.ok(b.factors.some(f => f.v === -8 && /pack of 2 Pawniard stands behind it/.test(f.text)), JSON.stringify(b.factors));
  assert.ok(!a.factors.some(f => /pack/.test(f.text)));
  const bad = make({ dex: 999999, n: 9 });
  assert.equal(bad.exp.enc.group, undefined, 'a follower that is not a Pokémon is dropped');
  const big = make({ dex: 624, n: 9 });
  assert.equal(big.exp.enc.group.n, 3, 'at most three');
});

test('a pack leader met in a real walk: the payload, the scene, a reload and the resumed walk all keep the pack', () => {
  const TS = Ex.Config.TS;
  for (let seed = 1; seed <= 60; seed++) {
    const g = game('cave');
    leave(g, 12, seed);
    const rec = { enc: [] };
    const s = Ex.start(Object.assign(P.ExploreHost.input(g.p, g.p.expedition), { onEncounter: e => rec.enc.push(e), onFinish() {} }));
    const lead = s.wild.find(w => w.pack);
    if (!lead) continue;
    s.members.forEach((m, i) => {
      m.x = lead.x - TS + i * 4;
      m.y = lead.y;
    });
    s.requestEncounter(lead, false);
    assert.deepEqual(clone(rec.enc[0].group), { dex: lead.packDex, name: G.DEX_BY[lead.packDex].name, n: 2 });
    const exp = g.p.expedition;
    exp.enc = P.Catch.createFrom(exp, rec.enc[0], { berries: s.supplies.berries, balls: s.supplies.balls }, s.members.map(m => ({ id: m.id, stamina: m.stamina })));
    exp.run = s.serialize();
    const q = P.sanitize(clone(g.p));
    assert.deepEqual(clone(q.expedition.enc.group), { dex: lead.packDex, n: 2 }, 'the reload keeps the pack');
    q.expedition.run.rules = P.ExploreHost.rulesFor(q, q.expedition);
    assert.equal(q.expedition.run.wild.filter(w => w.follow).length, 2 * q.expedition.run.wild.filter(w => w.pack).length);
    const again = [];
    Ex.resume(q.expedition.run, { onEncounter: e => again.push(e), onFinish() {} });
    assert.deepEqual(clone(again[0].group), clone(rec.enc[0].group), 're-announced with its pack');
    const raw = clone(g.p);
    raw.expedition.enc.group = { dex: 'x', n: 5 };
    assert.equal(P.sanitize(raw).expedition.enc.group, undefined, 'a made-up pack is dropped');
    return;
  }
  assert.fail('no pack leader in 60 cave seeds');
});

test('Bisharp leaders: the achievement says leaders of a Pawniard pack (the counter is still the park\'s knock outs of Bisharp)', () => {
  assert.match(P.Milestones.SOURCES.defeat_bisharp_leaders.text, /lead a Pawniard pack/);
  const p = P.create(7, 'Calm');
  p.ko = { 625: 3 };
  assert.ok(P.Milestones.derived(p, p.residents[0]).includes('defeat_bisharp_leaders'));
});
