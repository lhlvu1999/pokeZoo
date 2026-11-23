// Headless tests of the INHERITED TRAITS (js/park/traits.js and the hooks in park.js, evolution.js, habitats.js, expedition.js, explore-host.js and
// js/explore): each effect is small, optional and exactly 1 for a Pokémon with no trait (so nothing changes for the wild-caught).
//   node --test tests/park-traits.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const clone = fx.clone;

const G = fx.boot();
const P = G.Park,
  Tr = P.Traits,
  C = P.BreedingConfig,
  H = P.Habitats,
  Ev = P.Evolution,
  E = G.Explore;
const same = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);

function game() {
  const p = P.create(7, 'Calm');
  Object.assign(p, { rep: 100, coins: 9000, berries: 300 });
  p.parks[0].habitats.meadow.fence = 1;
  return p;
}
const withTrait = (p, id, trait) => {
  const r = P.find(p, id);
  r.trait = trait;
  return r;
};

test('the table: six traits, each with a name, a text and an icon id; a resident with no trait (or an invalid one) gets exactly 1', () => {
  assert.deepEqual(clone(C.TRAIT_IDS), ['quick_bond', 'keen_scout', 'swift_recovery', 'green_thumb', 'bright_mind', 'sunny_mood']);
  const none = { trait: '' };
  for (const r of [none, {}, { trait: 'nope' }, undefined, null]) {
    same([Tr.friendMul(r), Tr.xpMul(r), Tr.jobMul(r), Tr.homeRegen(r), Tr.restMul(r), Tr.cdMul(r), Tr.happyAdd(r)], [1, 1, 1, 0, 1, 1, 0]);
    assert.equal(Tr.of(r), null);
  }
  assert.equal(Tr.valid('quick_bond'), true);
  assert.equal(Tr.valid('toString'), false, 'an object property name is not a trait');
  // the numbers are small
  assert.equal(Tr.friendMul({ trait: 'quick_bond' }), 1.25);
  assert.equal(Tr.cdMul({ trait: 'keen_scout' }), 0.9);
  assert.equal(Tr.jobMul({ trait: 'green_thumb' }), 1.2);
  assert.equal(Tr.xpMul({ trait: 'bright_mind' }), 1.15);
  assert.equal(Tr.homeRegen({ trait: 'swift_recovery' }), 0.5);
  assert.equal(Tr.restMul({ trait: 'swift_recovery' }), 1.25);
  assert.equal(Tr.happyAdd({ trait: 'sunny_mood' }), 8);
  // a whole number stays whole, a fraction stays exact
  assert.deepEqual([Tr.bond({ trait: 'quick_bond' }, 3), Tr.bond({ trait: 'quick_bond' }, 2), Tr.bond({ trait: 'quick_bond' }, 1), Tr.bond({ trait: 'quick_bond' }, 0.1)], [4, 3, 1, 0.125]);
  assert.deepEqual([Tr.bond({}, 3), Tr.bond({}, 0.1)], [3, 0.1]);
  // every trait icon id is a code-drawn 12x12 map too
  for (const id of C.TRAIT_IDS) {
    const ic = P.EggArt.icons['trait-' + id];
    assert.equal(ic.rows.length, 12, id);
    assert.ok(ic.rows.every(r => r.length === 12), id);
  }
});

test('quick bond: friendship gains are 25% bigger (berries, expeditions, bond exchanges, the daily bond of a healthy park); others unchanged', () => {
  const p = game();
  const [a, b] = [p.residents[1], p.residents[2]];
  withTrait(p, a.id, 'quick_bond');
  for (const r of [a, b]) r.friend = 20;
  assert.equal(Ev.feed(p, a.id).ok, true);
  assert.equal(Ev.feed(p, b.id).ok, true);
  assert.deepEqual([a.friend, b.friend], [24, 23], 'a berry: +4 instead of +3');
  a.friend = b.friend = 70;
  Ev.feed(p, a.id);
  Ev.feed(p, b.id);
  assert.deepEqual([a.friend, b.friend], [73, 72], '+3 instead of +2');
  a.friend = b.friend = 90;
  Ev.feed(p, a.id);
  Ev.feed(p, b.id);
  assert.deepEqual([a.friend, b.friend], [91, 91], 'a small gain stays small (+1)');
  // the bond exchange: +5 instead of +4
  a.friend = b.friend = 50;
  a.stamina = b.stamina = 10;
  assert.equal(Ev.exchange(p, a.id, b.id).ok, true);
  assert.deepEqual([a.friend, b.friend], [55, 54]);
  // the end of an expedition: +4 instead of +3 for a completed one
  const c = p.residents[3];
  withTrait(p, c.id, 'quick_bond');
  const d = p.residents[4];
  c.friend = d.friend = 20;
  Ev.onExpeditionEnd(p, { team: [c.id, d.id], how: 'complete', node: 3, steps: 100 });
  assert.deepEqual([c.friend, d.friend], [24, 23]);
  // the daily bond of a healthy park: 0.1 a day, 0.125 with the trait
  const q = game();
  const x = q.residents[1],
    y = q.residents[2];
  withTrait(q, x.id, 'quick_bond');
  x.friend = y.friend = 30;
  q.parks[0].habitats.meadow.clean = 100;
  P.tick(q, 10);
  assert.ok(x.friend > y.friend, `${x.friend} > ${y.friend}`);
  assert.ok(Math.abs(x.friend - 30 - (y.friend - 30) * 1.25) < 1e-6);
});

test('bright mind: experience gains are 15% bigger (rounded); no trait is exactly the plain number', () => {
  const p = game();
  const a = withTrait(p, p.residents[1].id, 'bright_mind'),
    b = p.residents[2];
  a.lvl = b.lvl = 5;
  a.xp = b.xp = 0;
  P.gainXp(a, 8);
  P.gainXp(b, 8);
  assert.equal(a.xp, 9);
  assert.equal(b.xp, 8);
  P.gainXp(a, 12);
  P.gainXp(b, 12);
  assert.ok(a.xp + (a.lvl - 5) * 18 > b.xp + (b.lvl - 5) * 18);
  // the plain path is untouched: a fraction floors like before
  assert.equal(P.gainXp({ lvl: 5, xp: 0 }, 1.9), 0);
});

test('swift recovery: +0.5 stamina a park day at home; sunny mood: happiness settles 8 points higher (never above 100)', () => {
  const p = game();
  const a = withTrait(p, p.residents[1].id, 'swift_recovery'),
    b = p.residents[2];
  const s = withTrait(p, p.residents[3].id, 'sunny_mood');
  const t = p.residents[4];
  for (const r of [a, b]) r.stamina = 2;
  for (const r of [s, t]) r.happy = 10;
  P.tick(p, 3);
  assert.ok(Math.abs(a.stamina - b.stamina - 1.5) < 0.11, `${a.stamina} vs ${b.stamina}`);
  P.tick(p, 12);
  assert.ok(s.happy >= t.happy, 'a sunny one is at least as happy');
  assert.ok(s.happy <= 100);
  // never above 100
  s.happy = 100;
  p.parks[0].habitats.meadow.clean = 100;
  P.tick(p, 5);
  assert.ok(s.happy <= 100);
  // a Pokémon on an expedition does not rest at home: the trait does not change that
  p.expedition = { team: [a.id] };
  const before = a.stamina;
  a.stamina = 2;
  P.tick(p, 2);
  assert.equal(a.stamina, 2);
  assert.ok(before >= 0);
});

test('green thumb: its park job gives 20% more of every number of its skill', () => {
  const p = game();
  const pk = p.parks[0];
  const r = p.residents.find(x => x.job);
  assert.ok(r, 'the starter works');
  const before = H.effects(p, pk).fx;
  const sk = P.Species.skill(r.dex);
  r.trait = 'green_thumb';
  const after = H.effects(p, pk).fx;
  let moved = 0;
  for (const k of Object.keys(sk.fx)) {
    assert.ok(Math.abs(after[k] - before[k] - sk.fx[k] * 0.2) < 1e-9, `${k}: ${before[k]} -> ${after[k]}`);
    moved++;
  }
  assert.ok(moved >= 1);
  // a resident that is NOT on duty adds nothing, trait or not
  r.job = null;
  const idle = H.effects(p, pk).fx;
  r.trait = '';
  same(H.effects(p, pk).fx, idle);
});

test('keen scout and swift recovery reach the walk through plain numbers on the team members (the host passes them; the walk never imports the park)', () => {
  const p = game();
  const Host = P.ExploreHost;
  const team = p.residents.slice(0, 3);
  P.setTeam(p, team.map(r => r.id));
  withTrait(p, team[0].id, 'keen_scout');
  withTrait(p, team[1].id, 'swift_recovery');
  assert.equal(P.Expedition.start(p, p.team, 'p1', 7).ok, true);
  const inp = Host.input(p, p.expedition);
  same(inp.team.map(m => [m.cdMul, m.restMul]), [[0.9, 1], [1, 1.25], [1, 1]]);
  // the walk reads them: a session built from that input
  const s = E.start({ seed: 5, biome: 'meadow', region: 'test', team: inp.team, supplies: { berries: 5 }, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
  const [m0, m1] = s.members;
  assert.equal(m0.cdMul, 0.9);
  assert.equal(m1.restMul, 1.25);
  const plain = E.start({ seed: 5, biome: 'meadow', region: 'test', team: team.map((r, i) => ({ id: r.id, dex: r.dex, role: r.role, level: r.lvl, friendship: r.friend, stamina: r.stamina })), supplies: { berries: 5 }, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
  assert.equal(plain.members[0].cdMul, 1, 'absent: 1');
  assert.equal(plain.members[0].restMul, 1);
  // the cooldown is 10% shorter for the keen scout and exactly as before without the number
  const one = E.start({ seed: 5, biome: 'meadow', region: 'test', team: [{ id: 1, dex: 16, role: 'Scout', level: 5, friendship: 0, stamina: 10, cdMul: 0.9 }], supplies: {}, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
  const two = E.start({ seed: 5, biome: 'meadow', region: 'test', team: [{ id: 1, dex: 16, role: 'Scout', level: 5, friendship: 0, stamina: 10 }], supplies: {}, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
  const cd1 = E.Abilities.cooldownOf(one.members[0]),
    cd2 = E.Abilities.cooldownOf(two.members[0]);
  assert.ok(Math.abs(cd1 / cd2 - 0.9) < 1e-9, `${cd1} / ${cd2}`);
  assert.equal(cd2, E.Config.ABILITIES.Scout.cd, 'with no number the cooldown is the table\'s own (determinism of a walk without traits)');
  // out-of-range numbers are bounded
  const wild = E.start({ seed: 5, biome: 'meadow', region: 'test', team: [{ id: 1, dex: 16, role: 'Scout', level: 5, friendship: 0, stamina: 10, cdMul: 0, restMul: 99 }], supplies: {}, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
  assert.equal(wild.members[0].cdMul, 0.5);
  assert.equal(wild.members[0].restMul, 2);
});

test('a camp rests a swift-recovery Pokémon better (+25% stamina); everyone else exactly as before', () => {
  const mk = restMul => {
    const s = E.start({ seed: 5, biome: 'meadow', region: 'test', team: [{ id: 1, dex: 16, role: 'Scout', level: 5, friendship: 0, stamina: 3, restMul }, { id: 2, dex: 19, role: 'Battler', level: 5, friendship: 0, stamina: 3 }], supplies: { berries: 3 }, rules: { weather: 'clear' }, onEncounter() {}, onFinish() {} });
    const c = { id: 0, tx: 10, ty: 10, uses: 2 };
    s.map.camps.push(c);
    s.campUses = [2];
    E.Camps.applyRest(s, c);
    return s.members.map(m => m.stamina);
  };
  const [a, b] = mk(1.25),
    [c, d] = mk(undefined);
  assert.ok(a > c, `${a} > ${c}`);
  assert.equal(b, d, 'the other member rests exactly as before');
  assert.ok(Math.abs(a - 3 - (c - 3) * 1.25) < 1e-9, `${a - 3} vs ${(c - 3) * 1.25} (the gain, before any cap)`);
});

test('inheritance through a hatch: the trait is stored on the newborn and survives save and reload; a wild-caught Pokémon has none', () => {
  const p = game();
  p.parks[0].size = 3;
  H.build(p, p.parks[0], 'nursery');
  for (const r of p.residents) Object.assign(r, { friend: 80, happy: 90 });
  const e = P.Nursery.giveEgg(p, 'p1', { dex: 25, trait: 'green_thumb', ready: true }).egg;
  const r = P.Nursery.hatch(p, e.id);
  assert.equal(r.resident.trait, 'green_thumb');
  const q = P.sanitize(clone(p));
  assert.equal(q.residents.find(x => x.id === r.resident.id).trait, 'green_thumb');
  // the roster that was there has none, and a catch from an expedition has none
  assert.ok(p.residents.filter(x => x.from !== 'hatched').every(x => x.trait === ''));
  const w = P.addResident(p, 16, { seed: 3, park: 'p1' });
  assert.equal(w.trait, '');
  // Storage keeps it (the record is copied whole)
  const s = P.Storage.store(p, r.resident.id);
  assert.equal(P.Storage.find(p, s.id).trait, 'green_thumb');
});
