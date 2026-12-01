// Headless tests of the FAVOURITE PARTNER (design doc 6.2, js/park/partner.js and the hooks in park.js, storage.js, explore-host.js, js/explore): the bond
// tiers, the partner rules, the team bonus accessor with its equivalence proofs (no partner, or a partner at home: every number is exactly what it was),
// the leader order, the bond moments (once per tier, silent on migration, the account switch), the animation rules, the save (version 18) and the merge.
//   node --test tests/park-bond.test.cjs
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const fx = require('./park-fixtures.cjs');
const clone = fx.clone;

const box = {};
const G = fx.boot({ ctx: box });
for (const f of ['js/park/audio-config.js', 'js/park/sfx.js']) vm.runInContext(fs.readFileSync(path.join(fx.root, f), 'utf8'), box.value, { filename: f });
const P = G.Park,
  Pt = P.Partner,
  B = P.BondConfig,
  Tk = P.Talk,
  Host = P.ExploreHost,
  E = G.Explore;
const same = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);

beforeEach(() => {
  Tk.reset();
  Tk.setClock(null);
});

function game() {
  const p = P.create(7, 'Calm');
  Object.assign(p, { rep: 100, coins: 9000, berries: 300 });
  return p;
}
/** A trip with the first three residents (starter first), departed; returns the park and the team ids. */
function trip(p, team) {
  team = team || p.residents.slice(0, 3).map(r => r.id);
  P.setTeam(p, team);
  const r = P.Expedition.start(p, team, 'p1', 21);
  assert.equal(r.ok, true, r.why);
  return team;
}
const setFriend = (p, id, f) => (P.find(p, id).friend = f);

// ---------------------------------------------------------------- the tiers ----------------------------------------------------------------

test('the bond tier table: Acquaintance < 40, Friend 40, Close friend 70, Best friend 100; the tier is read from the friendship', () => {
  same(B.TIERS.map(t => [t.id, t.name, t.at]), [[0, 'Acquaintance', 0], [1, 'Friend', 40], [2, 'Close friend', 70], [3, 'Best friend', 100]]);
  for (const [f, t] of [[0, 0], [39, 0], [39.9, 0], [40, 1], [69.9, 1], [70, 2], [99, 2], [99.9, 2], [100, 3], [150, 3], [-5, 0], ['x', 0], [undefined, 0]]) assert.equal(Pt.tierOf(f), t, 'friendship ' + f);
  same(Pt.nextTier(0), { tier: 1, name: 'Friend', at: 40, left: 40, anyone: B.TIERS[1].anyone, partner: B.TIERS[1].partner });
  assert.equal(Pt.nextTier(69.2).left, 1);
  assert.equal(Pt.nextTier(100), null);
  for (const t of B.TIERS) assert.ok(t.anyone.length > 5 && t.partner.length > 5);
});

// ---------------------------------------------------------------- the partner ----------------------------------------------------------------

test('choosing the partner: one account-wide slot; a resident of a park that is home; changing it is free; it is never chosen for power', () => {
  const p = game();
  assert.equal(p.partner, null, 'a new game has none');
  assert.equal(Pt.get(p), null);
  const [a, b] = p.residents;
  assert.equal(Pt.choose(p, a.id).ok, true);
  assert.equal(p.partner, a.id);
  assert.equal(Pt.get(p).id, a.id);
  assert.equal(Pt.isPartner(p, a.id), true);
  assert.equal(Pt.choose(p, a.id).changed, false, 'choosing the same one again changes nothing');
  const coins = p.coins;
  assert.equal(Pt.choose(p, b.id).changed, true);
  assert.equal(p.partner, b.id);
  assert.equal(p.coins, coins, 'changing the partner is free');
  assert.equal(Pt.clear(p).changed, true);
  assert.equal(p.partner, null);
  assert.equal(Pt.clear(p).changed, false);
  // not a resident, not a stored one
  assert.equal(Pt.choose(p, 99999).ok, false);
  assert.match(Pt.canChoose(p, 99999).why, /lives in a park/);
  const s = P.Storage.store(p, b.id);
  assert.equal(Pt.canChoose(p, b.id).ok, false, 'a stored Pokémon cannot be chosen');
  assert.equal(Pt.choose(p, b.id).ok, false);
  P.Storage.withdraw(p, s.id, 'p1');
  assert.equal(Pt.canChoose(p, b.id).ok, true, 'out of Storage it can');
  // not one that is away
  trip(p, p.residents.slice(0, 3).map(r => r.id));
  assert.equal(Pt.canChoose(p, a.id).ok, false);
  assert.match(Pt.canChoose(p, a.id).why, /expedition/);
  // no stat or species is read: a weak and a strong Pokémon get the very same bonus
  assert.equal(JSON.stringify(Object.keys(B.PARTNER).filter(k => /stat|species|dex|level|lvl/i.test(k))), '[]');
});

test('the slot clears gracefully: Storage, a repair of the save, a resident that is gone; an expedition keeps it', () => {
  const p = game();
  const [a, b] = p.residents;
  Pt.choose(p, a.id);
  const s = P.Storage.store(p, a.id);
  assert.equal(p.partner, null, 'sent to Storage: the slot is empty');
  P.Storage.withdraw(p, s.id, 'p1');
  assert.equal(p.partner, null, 'and it is not chosen again by itself');
  Pt.choose(p, b.id);
  trip(p, [p.residents[0].id, b.id, p.residents[2].id]);
  P.commit(p);
  assert.equal(p.partner, b.id, 'on the trail it stays the partner');
  P.Expedition.finish(p, fx.result(G, p, {}));
  assert.equal(p.partner, b.id);
  // released
  const rel = fx.releaseResident(G, p, b.id);
  assert.ok(rel.ok);
  assert.equal(p.partner, null);
  // commit and sanitize repair a stale id
  p.partner = 424242;
  P.commit(p);
  assert.equal(p.partner, null);
  p.partner = p.residents[0].id;
  p.residents.splice(0, 1);
  assert.equal(P.sanitize(clone(p)).partner, null);
});

test('the partner card data: its tier, the next unlock and where it lives', () => {
  const p = game();
  assert.equal(Pt.card(p), null);
  const a = p.residents[0];
  a.friend = 55;
  Pt.choose(p, a.id);
  const c = Pt.card(p);
  assert.equal(c.rec.id, a.id);
  assert.equal(c.tier, 1);
  assert.equal(c.info.name, 'Friend');
  assert.equal(c.next.name, 'Close friend');
  assert.equal(c.next.left, 15);
  assert.equal(c.park, 'p1');
  assert.equal(c.away, false);
  a.friend = 100;
  assert.equal(Pt.card(p).next, null);
});

// ---------------------------------------------------------------- the team bonus ----------------------------------------------------------------

test('Partner.effect: the numbers of each tier, only while the partner is on the team; neutral otherwise (0, or 1 for a multiplier)', () => {
  const p = game();
  const a = p.residents[2];
  Pt.choose(p, a.id); // (chosen at home, as the game requires; then it departs)
  const team = trip(p, [p.residents[0].id, p.residents[1].id, a.id]);
  const val = () => ({ lead: Pt.effect(p, 'lead', { team }), cd: Pt.effect(p, 'cdMul', { team }), rest: Pt.effect(p, 'restMul', { team }), cut: Pt.effect(p, 'energyCut', { team }) });
  same(B.KEYS, { lead: 0, cdMul: 1, restMul: 1, energyCut: 0, parkHappy: 0 });
  a.friend = 39;
  same(val(), { lead: 0, cd: 1, rest: 1, cut: 0 });
  a.friend = 40;
  same(val(), { lead: 1, cd: 1, rest: 1, cut: 0 });
  a.friend = 70;
  same(val(), { lead: 1, cd: 0.95, rest: 1, cut: 0 });
  a.friend = 100;
  same(val(), { lead: 1, cd: 0.95, rest: 1.1, cut: 1 });
  // not on the team: neutral, whatever the tier
  same({ lead: Pt.effect(p, 'lead', { team: [team[0], team[1]] }), cd: Pt.effect(p, 'cdMul', { team: [team[0]] }), rest: Pt.effect(p, 'restMul', {}), cut: Pt.effect(p, 'energyCut') }, { lead: 0, cd: 1, rest: 1, cut: 0 });
  // no partner: neutral
  Pt.clear(p);
  same(val(), { lead: 0, cd: 1, rest: 1, cut: 0 });
  // an unknown key is 0
  assert.equal(Pt.effect(p, 'nonsense', { team }), 0);
  // the park key: the partner must be at home
  p.partner = a.id;
  a.friend = 100;
  assert.equal(Pt.effect(p, 'parkHappy', { park: 'p1' }), 0, 'a partner that is away adds nothing in its park...');
  P.Expedition.finish(p, fx.result(G, p, {}));
  assert.equal(Pt.effect(p, 'parkHappy', { park: 'p1' }), 0.5);
  assert.equal(Pt.effect(p, 'parkHappy', { park: 'p2' }), 0, 'only its own park');
  assert.equal(Pt.effect(p, 'parkHappy', {}), 0);
  a.friend = 39;
  assert.equal(Pt.effect(p, 'parkHappy', { park: 'p1' }), 0, 'tier 1 and up');
});

test('the bonuses are bounded and small: a cooldown is never below 0.6x (with a trait and research it only ever helps a little), a rest at most x2, a cost never below 0', () => {
  const C = B.PARTNER;
  assert.ok(C.cd >= 0.9 && C.cd < 1 && C.rest > 1 && C.rest <= 1.25 && C.energyCut >= 0 && C.energyCut <= 1 && C.parkHappy > 0 && C.parkHappy <= 1);
  assert.equal(C.cdFloor, 0.6);
  // the plain trait number comes back untouched when the partner adds nothing
  assert.equal(Pt.combineCd(0.9, 1), 0.9);
  assert.equal(Pt.combineCd(1, 1), 1);
  assert.equal(Pt.combineRest(1.25, 1), 1.25);
  assert.equal(Pt.combineRest(1, 1), 1);
  // multiplicative with keen_scout (0.9 x 0.95)
  assert.ok(Math.abs(Pt.combineCd(0.9, 0.95) - 0.855) < 1e-12);
  assert.ok(Math.abs(Pt.combineCd(1, 0.95) - 0.95) < 1e-12);
  // the product is capped at 0.6 (a trait and a research bonus of the future cannot push it under), and never worse than the trait alone
  assert.equal(Pt.combineCd(0.62, 0.95), 0.6);
  assert.equal(Pt.combineCd(0.5, 0.95), 0.5);
  for (let t = 0.5; t <= 1.0001; t += 0.01) for (const m of [0.5, 0.8, 0.95, 1]) {
    const v = Pt.combineCd(t, m);
    assert.ok(v <= t + 1e-12, `never worse than the trait alone: ${t} ${m}`);
    assert.ok(v >= Math.min(t, 0.6) - 1e-12, `never under 0.6: ${t} ${m} -> ${v}`);
  }
  assert.equal(Pt.combineRest(1.25, 1.1), 1.25 * 1.1);
  assert.equal(Pt.combineRest(1.9, 1.1), 2, 'the camp multiplier is clamped to x2');
});

test('EQUIVALENCE: with no partner, or with the partner at home, the walk\'s input is exactly what it was (every number, every key, the order)', () => {
  const p = game();
  const team = trip(p);
  const mate = P.find(p, team[2]);
  mate.friend = 10;
  const base = clone(Host.input(p, p.expedition));
  assert.ok(base.team.every(m => !('lead' in m) && !('energyCut' in m) && m.cdMul === 1 && m.restMul === 1));
  // a partner that stays home at its best tier: nothing changes
  const home = p.residents[5];
  assert.ok(!team.includes(home.id));
  home.friend = 100;
  Pt.choose(p, home.id);
  same(Host.input(p, p.expedition), base, 'the partner is not on the team');
  // a partner at tier 0 on the team: nothing changes either
  p.partner = mate.id;
  same(Host.input(p, p.expedition), base, 'tier 0');
  Pt.clear(p);
  same(Host.input(p, p.expedition), base, 'no partner');
  // the same with a trait on someone: the trait's numbers are untouched
  P.find(p, team[0]).trait = 'keen_scout';
  P.find(p, team[1]).trait = 'swift_recovery';
  const traits = clone(Host.input(p, p.expedition));
  same(traits.team.map(m => [m.cdMul, m.restMul]), [[0.9, 1], [1, 1.25], [1, 1]]);
  Pt.choose(p, home.id);
  same(Host.input(p, p.expedition), traits, 'with traits too');
});

test('the partner on the team: the leader by default (first of the list, `lead: true`), then 5% cooldowns, camp rests +10% and one energy off its own ability', () => {
  const p = game();
  const team = trip(p);
  const mate = P.find(p, team[2]);
  mate.friend = 20;
  const base = clone(Host.input(p, p.expedition));
  p.partner = mate.id; // (chosen at home before it departed)
  const at = f => {
    mate.friend = f;
    return clone(Host.input(p, p.expedition));
  };
  const t1 = at(40);
  same(t1.team.map(m => m.id), [team[2], team[0], team[1]], 'the partner leads; the others keep their order');
  assert.equal(t1.team[0].lead, true);
  assert.ok(t1.team.slice(1).every(m => !('lead' in m)));
  same(t1.team.slice(1), base.team.filter(m => m.id !== mate.id), 'the other members are untouched at tier 1');
  const strip = m => {
    const { lead, energyCut, cdMul, restMul, friendship, ...rest } = m;
    return rest;
  };
  same(strip(t1.team[0]), strip(base.team.find(m => m.id === mate.id)));
  // tier 2: every member's cooldown x0.95
  const t2 = at(70);
  assert.ok(t2.team.every(m => m.cdMul === 0.95 && m.restMul === 1));
  assert.ok(!('energyCut' in t2.team[0]));
  // tier 3: every member rests +10%, the partner's own ability costs 1 less
  const t3 = at(100);
  assert.ok(t3.team.every(m => m.cdMul === 0.95 && m.restMul === 1.1));
  assert.equal(t3.team[0].energyCut, 1);
  assert.ok(t3.team.slice(1).every(m => !('energyCut' in m)));
  // a partner already first changes nothing in the order
  p.expedition.team = [mate.id, team[0], team[1]];
  same(Host.input(p, p.expedition).team.map(m => m.id), [mate.id, team[0], team[1]]);
  // the ordering rule is a pure function of the save
  same(Pt.leadOrder(p, [team[0], mate.id, team[1]]), [mate.id, team[0], team[1]]);
  same(Pt.leadOrder(p, [team[0], team[1]]), [team[0], team[1]], 'not on the team: as it was');
  Pt.clear(p);
  same(Pt.leadOrder(p, [team[0], mate.id, team[1]]), [team[0], mate.id, team[1]]);
});

test('with a keen scout partner at tier 2 the cooldown is x0.9 x0.95 = 0.855; the walk reads the numbers and a resumed walk keeps them', () => {
  const p = game();
  const team = trip(p);
  const mate = P.find(p, team[2]);
  mate.trait = 'keen_scout';
  mate.friend = 70;
  p.partner = mate.id;
  const inp = Host.input(p, p.expedition);
  const m = inp.team.find(x => x.id === mate.id);
  assert.ok(Math.abs(m.cdMul - 0.855) < 1e-12);
  const mk = team => E.start({ seed: 5, biome: 'meadow', region: 'test', team, supplies: { berries: 5 }, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
  const s = mk(inp.team);
  assert.equal(s.leader().id, mate.id, 'the partner is the leader at the start');
  assert.equal(s.leaderIdx, 0);
  const plain = mk(inp.team.map(({ cdMul, restMul, lead, energyCut, ...r }) => r));
  const cd = x => E.Abilities.cooldownOf(x.members.find(q => q.id === mate.id));
  assert.ok(Math.abs(cd(s) / cd(plain) - 0.855) < 1e-9);
  // a saved and resumed walk keeps the optional numbers (they are written only when they are not the plain 1 / 1 / 0)
  const data = s.serialize();
  assert.ok(data.members.every(q => q.cdMul === 0.95 || q.cdMul === 0.855));
  const back = E.resume(JSON.parse(JSON.stringify(data)), { onEncounter() {}, onFinish() {} });
  same(back.members.map(q => [q.cdMul, q.restMul, q.energyCut]), s.members.map(q => [q.cdMul, q.restMul, q.energyCut]));
  assert.equal(back.leader().id, mate.id);
  // and a walk with none of them serialises exactly as it did before
  const sp = plain.serialize();
  assert.ok(sp.members.every(q => !('cdMul' in q) && !('restMul' in q) && !('energyCut' in q)));
});

test('the walk: a best-friend partner\'s own ability costs 1 energy less (never below 0), and a camp rests every member 10% better', () => {
  const mk = (extra, n = 2) => E.start({ seed: 5, biome: 'meadow', region: 'test', team: [Object.assign({ id: 1, dex: 16, role: 'Scout', level: 5, friendship: 0, stamina: 6 }, extra), { id: 2, dex: 19, role: 'Healer', level: 5, friendship: 0, stamina: 6 }, { id: 3, dex: 25, role: 'Battler', level: 5, friendship: 0, stamina: 6 }].slice(0, n), supplies: { berries: 3 }, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
  const cost = (extra, i = 0) => {
    const s = mk(extra, 3);
    const before = s.pool;
    const r = E.Abilities.use(s, i);
    assert.ok(r.ok, r.why);
    return before - s.pool;
  };
  assert.equal(cost({}), E.Config.ABILITIES.Scout.energy);
  assert.equal(cost({ energyCut: 1 }), E.Config.ABILITIES.Scout.energy - 1);
  assert.equal(cost({ energyCut: 2 }), E.Config.ABILITIES.Scout.energy - 2, 'bounded by the table');
  assert.equal(cost({ energyCut: 99 }), E.Config.ABILITIES.Scout.energy - 2);
  // an ability that costs nothing still costs nothing (Healer: 0)
  const s = mk({}, 3);
  s.members[1].energyCut = 1;
  const pool = s.pool;
  assert.ok(E.Abilities.use(s, 1).ok);
  assert.equal(pool - s.pool, 0);
  // the ready check uses the reduced cost too
  const low = mk({ energyCut: 1 }, 3);
  low.pool = E.Config.ABILITIES.Scout.energy - 1;
  assert.equal(E.Abilities.ready(low, 0).ok, true);
  const high = mk({}, 3);
  high.pool = E.Config.ABILITIES.Scout.energy - 1;
  assert.equal(E.Abilities.ready(high, 0).ok, false);
  // camps
  const camp = restMul => {
    const q = mk({ restMul }, 2);
    q.members.forEach(m => (m.stamina = 3));
    q.members[1].restMul = restMul || 1;
    const c = { id: 0, tx: 10, ty: 10, uses: 2 };
    q.map.camps.push(c);
    q.campUses = [2];
    E.Camps.applyRest(q, c);
    return q.members.map(m => m.stamina - 3);
  };
  const [a, b] = camp(1.1),
    [c, d] = camp(undefined);
  assert.ok(Math.abs(a / c - 1.1) < 1e-9 && Math.abs(b / d - 1.1) < 1e-9, `${a / c}`);
});

test('DETERMINISM: a walk started from the input with no partner (or one at home) plays exactly like the walk of the same team with no optional numbers', () => {
  const p = game();
  const team = trip(p);
  const home = p.residents[6];
  home.friend = 100;
  Pt.choose(p, home.id);
  const withHome = Host.input(p, p.expedition);
  const bare = Object.assign({}, withHome, { team: withHome.team.map(({ cdMul, restMul, ...r }) => r) });
  const play = inp => {
    const s = E.start(Object.assign({}, inp, { onEncounter() {}, onFinish() {} }));
    for (let i = 0; i < 400; i++) s.update(1 / 20, Object.assign(E.Team.idle(), i % 40 < 30 ? { dx: 1, dy: i % 80 < 40 ? 0.3 : -0.3 } : {}));
    return JSON.stringify(s.serialize());
  };
  assert.equal(play(withHome), play(bare));
});

test('the partner\'s company: its park settles a little happier (+0.5, only at tier 1+, only in its own park); without a partner every number is the same', () => {
  const mk = () => {
    const p = game();
    p.parks.push(P.makeParkRecord('forest', { id: 'p2', seed: 4 }));
    for (const r of p.residents) Object.assign(r, { happy: 40 });
    const o = P.addResident(p, 16, { seed: 3, park: 'p2', noDuty: true });
    for (const r of p.residents) r.happy = Math.round(P.Habitats.health(p, P.parkOf(p, r.park)).overall) - 1; // a hair under where the park settles it
    return p;
  };
  const run = (p, n = 3) => {
    P.tick(p, n);
    return p.residents.map(r => [r.id, r.happy, Math.round(r.friend * 1000) / 1000, r.stamina]);
  };
  const base = run(mk());
  // a partner at tier 0 changes nothing
  const q0 = mk();
  P.find(q0, 1).friend = 10;
  Pt.choose(q0, 1);
  const r0 = run(q0);
  same(r0.map(x => [x[0], x[1], x[3]]), base.map(x => [x[0], x[1], x[3]]));
  // a partner at tier 1 raises its own park, not the other
  const q1 = mk();
  Pt.choose(q1, 1);
  const r1 = run(q1);
  const forest = base.find(x => x[0] === q1.residents[q1.residents.length - 1].id);
  const forest1 = r1.find(x => x[0] === forest[0]);
  assert.equal(forest1[1], forest[1], 'the other park is not touched');
  let higher = 0;
  for (const [id, h] of r1) {
    const was = base.find(x => x[0] === id)[1];
    assert.ok(h >= was && h <= was + 2, `bounded: ${was} -> ${h}`);
    if (h > was) higher++;
  }
  assert.ok(higher >= 1, 'somebody settled higher');
  // a partner that is away adds nothing
  const q2 = mk();
  Pt.choose(q2, 1);
  P.setTeam(q2, [1, 2, 3]);
  P.Expedition.start(q2, [1, 2, 3], 'p1', 5);
  const away = run(q2).filter(x => ![1, 2, 3].includes(x[0]));
  const awayBase = (() => {
    const q = mk();
    P.setTeam(q, [1, 2, 3]);
    P.Expedition.start(q, [1, 2, 3], 'p1', 5);
    return run(q).filter(x => ![1, 2, 3].includes(x[0]));
  })();
  same(away.map(x => x[1]), awayBase.map(x => x[1]));
});

// ---------------------------------------------------------------- the moments ----------------------------------------------------------------

test('bond moments: the first time a friendship reaches a tier writes a history line, a memory and queues ONE moment; it never repeats', () => {
  const p = game();
  const r = p.residents[1];
  r.friend = 39;
  assert.deepEqual(clone(Pt.collect(p)), []);
  assert.equal(Tk.momentsWaiting(), 0);
  r.friend = 45;
  const c1 = Pt.collect(p);
  same(c1, [{ id: r.id, tier: 1, crossed: [1] }]);
  assert.equal(Pt.seenOf(r), 1);
  same(r.memories, [{ tier: 1, day: p.day }]);
  assert.equal(r.hist.filter(h => h.k === 'tier').length, 1);
  assert.equal(r.hist[r.hist.length - 1].t, 1);
  assert.equal(Tk.momentsWaiting(), 1);
  assert.deepEqual(clone(Pt.collect(p)), [], 'once');
  P.commit(p);
  P.commit(p);
  assert.equal(r.hist.filter(h => h.k === 'tier').length, 1, 'commit does not repeat it');
  r.friend = 72;
  same(Pt.collect(p).map(x => x.tier), [2]);
  r.friend = 100;
  same(Pt.collect(p).map(x => x.tier), [3]);
  assert.equal(Pt.seenOf(r), 7);
  same(r.memories.map(m => m.tier), [1, 2, 3]);
  assert.equal(r.hist.filter(h => h.k === 'tier').length, 3);
  assert.equal(Tk.momentsWaiting(), 3, 'one for each tier, played one at a time');
  const m = Tk.nextMoment(p);
  assert.equal(m.tier, 1, 'in the order they came');
  assert.equal(m.script.title, 'A moment with ' + P.nameOf(r));
  assert.equal(Tk.nextMoment(p).tier, 2);
  assert.equal(Tk.nextMoment(p).tier, 3);
  assert.equal(Tk.nextMoment(p), null);
});

test('a big jump in friendship writes every tier it crossed but plays only the highest moment; a resident that left is skipped', () => {
  const p = game();
  const [a, b] = [p.residents[1], p.residents[2]];
  a.friend = 100;
  b.friend = 75;
  const got = Pt.collect(p);
  same(got.map(x => [x.id, x.tier, x.crossed]), [[a.id, 3, [1, 2, 3]], [b.id, 2, [1, 2]]]);
  assert.equal(Tk.momentsWaiting(), 2);
  assert.equal(a.hist.filter(h => h.k === 'tier').length, 3);
  assert.equal(a.memories.length, 3);
  const s = P.Storage.store(p, a.id);
  assert.ok(s.ok);
  const m = Tk.nextMoment(p);
  assert.equal(m.rid, b.id, 'the stored one is passed over');
  assert.equal(Tk.nextMoment(p), null);
});

test('the account switch: with Dialogue moments off the tiers are still written down (memories, history) but nothing is queued', () => {
  const p = game();
  assert.equal(Pt.momentsOn(p), true);
  assert.equal(p.settings.moments, true);
  Pt.setMoments(p, false);
  assert.equal(Pt.momentsOn(p), false);
  const r = p.residents[1];
  r.friend = 80;
  assert.equal(Pt.collect(p).length, 1);
  assert.equal(Tk.momentsWaiting(), 0, 'no moment');
  assert.equal(r.memories.length, 2);
  assert.equal(r.hist.filter(h => h.k === 'tier').length, 2);
  Pt.setMoments(p, true);
  assert.equal(Pt.momentsOn(p), true);
  // it survives the save
  Pt.setMoments(p, false);
  assert.equal(P.sanitize(clone(p)).settings.moments, false);
  // and a save with no setting at all means on
  const old = clone(p);
  delete old.settings;
  assert.equal(P.sanitize(old).settings.moments, true);
});

test('a new game and an older save: tiers already reached are marked seen SILENTLY (no history line, no memory, no burst of moments)', () => {
  const p = game();
  const starter = p.residents.find(r => r.from === 'starter');
  assert.equal(starter.friend, 40);
  assert.equal(Pt.seenOf(starter), 1, 'the starter\'s first friendship is no news');
  assert.ok(p.residents.every(r => !r.memories && !r.hist.some(h => h.k === 'tier')));
  P.commit(p);
  assert.equal(Tk.momentsWaiting(), 0);
  // an older save (version 17) with residents at every tier
  const old = clone(p);
  old.v = 17;
  delete old.partner;
  delete old.settings;
  old.residents.forEach((r, i) => {
    delete r.bond;
    r.friend = [10, 45, 75, 100, 100, 55, 20, 99][i % 8];
  });
  const rev = old.rev;
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, rev + 1, 'the upgraded copy wins a merge');
  assert.equal(q.partner, null);
  assert.equal(q.settings.moments, true);
  same(q.residents.map(r => Pt.seenOf(r)), q.residents.map(r => (1 << Pt.tierOf(r.friend)) - 1));
  assert.ok(q.residents.every(r => !r.memories && !r.hist.some(h => h.k === 'tier')));
  P.commit(q);
  assert.equal(Tk.momentsWaiting(), 0, 'nothing replays');
  assert.ok(q.residents.every(r => !r.hist.some(h => h.k === 'tier')));
  // the next tier of one of them is still a moment
  const r = q.residents.find(x => x.friend === 45);
  r.friend = 70;
  assert.equal(Pt.collect(q).length, 1);
  assert.equal(Tk.momentsWaiting(), 1);
  // the box too
  const stored = P.Storage.store(q, q.residents[3].id);
  const q2 = P.sanitize(Object.assign(clone(q), { v: 17 }));
  assert.ok(q2.box.every(x => Pt.seenOf(x) === (1 << Pt.tierOf(x.friend)) - 1));
  assert.ok(stored.ok);
});

// ---------------------------------------------------------------- animation rules ----------------------------------------------------------------

test('animation rules: facing from tier 1, a joy flourish from tier 2 when happy (capped, never while editing), following only for a best-friend partner', () => {
  const A = Pt.anim;
  assert.equal(A.face(0, 0), false);
  assert.equal(A.face(1, 0.1), true);
  assert.equal(A.face(1, 0.9), false, 'only sometimes');
  assert.equal(A.joyReady(1, 100), false, 'tier 2 and up');
  assert.equal(A.joyReady(2, 79), false, 'happy enough');
  assert.equal(A.joyReady(2, 80), true);
  assert.equal(A.joyReady(3, 10, { force: true }), true, 'good news needs no mood');
  assert.equal(A.joyReady(2, 100, { edit: true }), false, 'never in the edit mode');
  assert.equal(A.joyReady(2, 100, { active: B.ANIM.maxJoy }), false, 'at most ' + B.ANIM.maxJoy + ' at once');
  assert.equal(A.joyReady(2, 100, { active: B.ANIM.maxJoy - 1 }), true);
  const p = game();
  const a = p.residents[0];
  Pt.choose(p, a.id);
  a.friend = 99;
  assert.equal(A.follows(p, a.id), false);
  a.friend = 100;
  assert.equal(A.follows(p, a.id), true);
  assert.equal(A.follows(p, p.residents[1].id), false, 'only the partner');
  Pt.clear(p);
  assert.equal(A.follows(p, a.id), false);
});

test('animation sheets: the joy flourish uses the first of Charge, Attack, Shoot the species owns, else only a hop; Sprites.animName falls back', () => {
  const A = Pt.anim;
  assert.equal(A.joyAnim(n => n === 'Charge' || n === 'Attack'), 'Charge');
  assert.equal(A.joyAnim(n => n === 'Attack' || n === 'Shoot'), 'Attack');
  assert.equal(A.joyAnim(n => n === 'Shoot'), 'Shoot');
  assert.equal(A.joyAnim(n => n === 'Idle' || n === 'Walk'), null);
  assert.equal(A.joyAnim(() => false), null);
  let withAnim = 0,
    without = 0;
  for (const d of G.DEX.slice(0, 400)) {
    const has = n => G.Sprites.animName(d.dex, n, false) === n;
    const a = A.joyAnim(has);
    if (a) {
      withAnim++;
      assert.ok(['Charge', 'Attack', 'Shoot'].includes(a));
    } else without++;
    assert.ok(G.Sprites.animName(d.dex, 'Charge', false) !== undefined);
  }
  assert.ok(withAnim > 20, 'most species have one of them: ' + withAnim);
  assert.equal(G.Sprites.animName(0, 'Charge'), null, 'a species with no sheets: nothing to play');
});

// ---------------------------------------------------------------- the save ----------------------------------------------------------------

test('save version 18: sanitize repairs the partner, the settings and every resident\'s bond fields (unknown ids, impossible tiers, huge lists)', () => {
  const p = game();
  const r = p.residents[1];
  Object.assign(r, {
    bond: { seen: 99 },
    mem: ['ok1', 5, 'BAD ID', 'x'.repeat(20), 'a', 'b', 'c', 'd', 'e', 'f', 'g'],
    memories: [{ tier: 2, day: 'x' }, { tier: 2, day: 9 }, { tier: 9, day: 1 }, { tier: 1 }, null, { tier: 3, day: -4 }, { tier: 3, day: 4 }, 'junk'],
  });
  p.partner = 'nonsense';
  p.settings = 'nope';
  const q = P.sanitize(clone(p));
  assert.equal(q.partner, null);
  same(q.settings, { moments: true });
  const c = q.residents.find(x => x.id === r.id);
  assert.equal(c.bond.seen, 7, 'seen is a mask of three bits, and the memories add theirs');
  assert.ok(c.mem.length <= B.TALK.memory && c.mem.every(x => /^[a-z0-9]{1,8}$/.test(x)));
  same(c.mem, ['ok1', 'a', 'b', 'c', 'd', 'e', 'f', 'g'].slice(-6).filter(x => /^[a-z0-9]{1,8}$/.test(x)));
  same(c.memories.map(m => m.tier), [1, 2, 3], 'unique tiers 1..3, no duplicates');
  assert.ok(c.memories.every(m => Number.isInteger(m.day) && m.day >= 0));
  assert.ok(c.memories.length <= B.MOMENT.keep);
  // a bit alone is kept; nothing at all leaves no field
  r.bond = { seen: 2 };
  delete r.memories;
  delete r.mem;
  const q2 = P.sanitize(clone(p)).residents.find(x => x.id === r.id);
  assert.equal(q2.bond.seen, 2);
  assert.ok(!('memories' in q2) && !('mem' in q2));
  const clean = P.sanitize(clone(game()));
  assert.ok(clean.residents.every(x => !('mem' in x) && !('memories' in x)));
  // the partner and a valid id survive
  const ok = clone(p);
  ok.partner = r.id;
  assert.equal(P.sanitize(ok).partner, r.id);
  ok.partner = String(r.id);
  assert.equal(P.sanitize(ok).partner, r.id);
  // a partner that lives in Storage is no partner
  const sto = game();
  const s = P.Storage.store(sto, sto.residents[2].id);
  sto.partner = s.id;
  assert.equal(P.sanitize(clone(sto)).partner, null);
  // the history entry of a tier
  const h = game();
  h.residents[0].hist.push({ at: 1, k: 'tier', from: 0, to: 0, lvl: 5, park: 'p1', t: 9 }, { at: 1, k: 'tier', from: 0, to: 0, lvl: 5, park: 'p1', t: 2 });
  const hs = P.sanitize(h).residents[0].hist.filter(x => x.k === 'tier');
  same(hs.map(x => x.t), [3, 2], 'a tier is 1..3');
});

test('a save round trip keeps everything and a second sanitize changes nothing', () => {
  const p = game();
  const a = p.residents[1];
  a.friend = 100;
  Pt.collect(p);
  Pt.choose(p, a.id);
  Pt.setMoments(p, false);
  Tk.say(p, 'tap', a.id);
  const q = P.sanitize(JSON.parse(JSON.stringify(p)));
  same(q.residents.find(x => x.id === a.id), p.residents.find(x => x.id === a.id));
  assert.equal(q.partner, a.id);
  assert.equal(q.settings.moments, false);
  same(P.sanitize(clone(q)), q);
});

test('the merge keeps the winner\'s partner and settings, unions the seen tiers and the memories of a Pokémon both copies know, and never duplicates', () => {
  const a = game(),
    b = clone(a);
  const [ra, rb] = [a.residents[1], b.residents[1]];
  ra.friend = rb.friend = 100;
  Object.assign(ra, { bond: { seen: 3 }, memories: [{ tier: 1, day: 4 }, { tier: 2, day: 8 }] });
  Object.assign(rb, { bond: { seen: 5 }, memories: [{ tier: 1, day: 6 }, { tier: 3, day: 9 }] });
  a.partner = ra.id;
  b.partner = b.residents[2].id;
  a.settings = { moments: false };
  b.settings = { moments: true };
  a.rev = 10;
  b.rev = 5;
  const mk = (p, t) => ({ v: 3, name: 't', coins: 0, owned: {}, shiny: {}, partner: 7, tickets: { t1: 0, t10: 0 }, stats: { runs: 0, riftWins: 0 }, upgrades: {}, updated: t, park: clone(p), link: null });
  const m1 = G.DB.merge(mk(a, 2), mk(b, 1));
  assert.equal(m1.park.rev, 10);
  assert.equal(m1.park.partner, ra.id, 'the winner\'s partner');
  assert.equal(m1.park.settings.moments, false, 'the winner\'s switch');
  const w = m1.park.residents.find(x => x.id === ra.id);
  assert.equal(w.bond.seen, 7, 'seen tiers are unioned');
  same(w.memories.map(m => [m.tier, m.day]), [[1, 4], [2, 8], [3, 9]], 'the winner\'s day wins; no duplicate tiers');
  // the other way round
  const m2 = G.DB.merge(mk(b, 2), mk(a, 1));
  assert.equal(m2.park.rev, 10);
  assert.equal(m2.park.partner, ra.id);
  // merging twice changes nothing; a copy with no bond fields is fine
  const m3 = G.DB.merge(mk(m1.park, 3), mk(b, 1));
  same(m3.park.residents.find(x => x.id === ra.id).memories, w.memories);
  assert.equal(Pt.mergeInto(null, {}), 0);
  assert.equal(Pt.mergeInto({}, null), 0);
  const odd = clone(a);
  odd.residents.forEach(r => (delete r.bond, delete r.memories));
  assert.doesNotThrow(() => Pt.mergeInto(odd, clone(b)));
  // a different Pokémon with the same id (another arrival time) is not merged
  const c = clone(b);
  c.residents[1].at += 5;
  const before = clone(a.residents[1]);
  Pt.mergeInto(a, c);
  same(a.residents[1], before);
});

// ---------------------------------------------------------------- sound ----------------------------------------------------------------

test('the sounds of the feature exist: park.talk and park.bond have recipes, a cry for a known species, and every act of the new screens has a sound entry', () => {
  const S = P.Sfx,
    C = P.AudioConfig;
  for (const n of ['park.talk', 'park.bond']) {
    assert.ok(S.RECIPES[n] && S.resolve(n, {}), n);
    const a = S.analyze(S.RECIPES[n]);
    assert.ok(a.end > 0.03 && a.end <= 3.3 && a.sources >= 1 && a.sources <= 40, `${n} lasts ${a.end}`);
    for (const v of a.vols) assert.ok(v > 0 && v <= 0.3);
    for (const f of a.freqs) assert.ok(f >= 20 && f <= 16000);
    assert.ok(C.EVENT_CRY[n] && C.CRY.WHY[C.EVENT_CRY[n][0]], n + ' has a cry');
  }
  assert.ok(C.GAP['park.talk'] >= 1000, 'a line is not a spam of chimes');
  assert.equal(C.CRY.WHY.talk[1], false, 'the soft cry never ducks the music');
  assert.equal(C.CRY.WHY.talk[2], true, 'and it is soft');
  const src = fs.readFileSync(path.join(fx.root, 'js/ui/park-bond-ui.js'), 'utf8');
  const acts = [...src.matchAll(/ACTS = \[([^\]]+)\]/g)][0][1].match(/"([^"]+)"/g).map(s => s.replace(/"/g, ''));
  assert.ok(acts.length >= 6);
  for (const a of acts) assert.ok(a in C.ACT, 'act ' + a + ' has a sound entry');
  for (const ev of [...src.matchAll(/onEvent\("([a-z.]+)"/g)].map(m => m[1])) assert.ok(S.resolve(ev, {}), ev + ' exists');
});
