// The last twelve evolution achievements (design doc 6.3; js/park/milestones.js, milestones-config.js, and the hooks in evolution.js, catch.js, facilities.js):
// each one is earned through a rule of the park and unlocks the evolution that asks for it. They were listed as "not available yet" until now.
//   node --test tests/park-milestones.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const M = P.Milestones;
const MC = P.MilestonesConfig;
const Ev = P.Evolution;
const EC = P.EvoConfig;
const H = P.Habitats;
const F = P.Facilities;
const C = P.Catch;
const BL = P.Balls;
const NOON = new Date(2026, 10, 23, 12, 0, 0).getTime();
const NIGHT = new Date(2026, 10, 23, 23, 30, 0).getTime();
const clone = o => JSON.parse(JSON.stringify(o));
const eq = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);

/** A rich game in a big Power Garden: room for everyone, every building affordable. */
function game() {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 1e6;
  p.rp = 1e5;
  p.berries = 500;
  const pk = P.makeParkRecord('power', { id: 'p9', seed: 7 });
  pk.size = 7;
  pk.habitats.power = { clean: 100, fence: 1 };
  p.parks = [pk];
  p.sel = 'p9';
  p.residents.forEach(r => (r.park = 'p9'));
  return { p, pk };
}
let seed = 100;
const add = (p, dex, o = {}) => P.addResident(p, dex, Object.assign({ park: p.parks[0].id, seed: seed++, noRep: true, noDuty: true }, o));
const ready = (p, r, to) => {
  const g = Ev.view(p, r, { now: NOON }).groups.find(x => x.to === to);
  return !!(g && g.ready);
};
/** `fn` with a Survivor save that has the given stats (the park reads bestGroupTime and nothing else). */
function withSave(stats, fn) {
  const old = G.DB;
  G.DB = { save: { stats } };
  try {
    return fn();
  } finally {
    G.DB = old;
  }
}

test('the twelve are no longer deferred: each has a source in words and an achievement id, and every achievement of the game has a source', () => {
  eq(Object.keys(EC.DEFERRED), []);
  eq(M.IDS.slice().sort(), ['beauty_showcase', 'coop_session', 'defeat_bisharp_leaders', 'meltan_candies', 'recoil_damage:294', 'shed_shell', 'spin_treat', 'style_move:agile', 'tower_of_darkness', 'tower_of_waters', 'trade_with:shelmet', 'turn_upside_down']);
  for (const id of M.IDS) {
    assert.ok(G.ACHIEVEMENT_DEFS[id], id);
    const s = Ev.sourceOf(id);
    assert.ok(s && s.kind !== 'deferred' && s.text.length > 40, id);
  }
  for (const id of Object.keys(G.ACHIEVEMENT_DEFS)) assert.ok(Ev.sourceOf(id), 'every achievement has a source: ' + id);
});

test('beauty_showcase: on show on the trainer card, in a park with a Welcome Center and a Thriving mood, happy and a friend; each part is needed', () => {
  const { p, pk } = game();
  assert.ok(H.build(p, pk, 'welcome').ok);
  const f = add(p, 349); // Feebas
  f.happy = 90;
  f.friend = 60;
  assert.equal(M.showcased(p, f), false, 'not on show yet');
  assert.ok(P.Trainer.toggleShowcase(p, f.id).ok);
  assert.ok(H.health(p, pk).overall >= MC.SHOWCASE.mood, 'this park is Thriving: ' + H.health(p, pk).overall);
  assert.equal(M.showcased(p, f), true);
  assert.ok(Ev.achievementsOf(p, f).has('beauty_showcase'));
  assert.equal(ready(p, f, 350), true, 'Milotic');
  assert.equal(Object.keys(f.ach).includes('beauty_showcase'), false, 'derived: nothing is stored');
  f.happy = 79;
  assert.equal(M.showcased(p, f), false, 'happy');
  f.happy = 90;
  f.friend = 49;
  assert.equal(M.showcased(p, f), false, 'friend');
  f.friend = 60;
  assert.equal(M.showcased(p, f, { mood: 74 }), false, 'a mood below 75');
  assert.equal(M.showcased(p, f, { mood: 75 }), true);
  pk.buildings = pk.buildings.filter(b => b !== 'welcome');
  assert.equal(M.showcased(p, f), false, 'no Welcome Center, no visitors');
  pk.buildings.push('welcome');
  P.Trainer.toggleShowcase(p, f.id);
  assert.equal(M.showcased(p, f), false, 'taken off the card');
});

test('coop_session: a finished Survivor co-op run on the account (the record bestGroupTime); a read, never a write', () => {
  const { p } = game();
  const f = add(p, 963); // Finizen
  f.lvl = 38;
  assert.equal(withSave({ bestGroupTime: 0 }, () => ready(p, f, 964)), false);
  assert.equal(withSave({ runs: 3 }, () => M.coopPlayed()), false);
  const saved = { bestGroupTime: 95 };
  assert.equal(withSave(saved, () => ready(p, f, 964)), true, 'Palafin');
  eq(saved, { bestGroupTime: 95 }, 'the save was only read');
  assert.equal(M.coopPlayed(), false, 'no save at all is no co-op');
  f.lvl = 37;
  assert.equal(withSave(saved, () => ready(p, f, 964)), false, 'the level is still asked');
});

test('defeat_bisharp_leaders: three Bisharp knocked out in expedition battles (the knock-out counter of the park)', () => {
  const { p } = game();
  const b = add(p, 625);
  p.ko = {};
  assert.equal(ready(p, b, 983), false);
  p.ko[625] = 2;
  assert.equal(ready(p, b, 983), false);
  p.ko[625] = 3;
  assert.ok(Ev.achievementsOf(p, b).has('defeat_bisharp_leaders'));
  assert.equal(ready(p, b, 983), true, 'Kingambit');
  p.ko = { 624: 9 };
  assert.equal(ready(p, b, 983), false, 'Pawniards do not count');
  assert.ok(P.Wild.where(625).length > 0, 'Bisharp can be met on expeditions');
});

test('meltan_candies: candy costs berries, forty of them make the hoard, the achievement is stored and Melmetal can be reached', () => {
  const { p } = game();
  const m = add(p, 808);
  const K = MC.CANDY;
  const other = add(p, 25);
  assert.equal(M.canCandy(p, other.id).ok, false, 'only a Meltan has a taste for it');
  assert.match(M.canCandy(p, other.id).why, /no taste/);
  p.berries = 2;
  assert.match(M.canCandy(p, m.id).why, /takes 3 berries/);
  p.berries = 500;
  for (let i = 1; i <= K.need; i++) {
    const r = M.candy(p, m.id);
    assert.equal(r.done, true, 'candy ' + i);
    assert.equal(r.have, i);
    assert.equal(r.earned, i === K.need, 'only the last one earns it');
  }
  assert.equal(p.berries, 500 - K.need * K.berries, 'berries became candy');
  assert.ok(m.ach.meltan_candies);
  assert.match(M.candy(p, m.id).why, /candy hoard is complete/);
  assert.equal(ready(p, m, 809), true, 'Melmetal');
  const w = add(p, 808);
  p.expedition = { team: [w.id] };
  assert.match(M.canCandy(p, w.id).why, /out on an expedition/);
});

test('recoil_damage:294: recoil lessons cost the user stamina and count 25 a point; 294 is twelve points', () => {
  assert.ok(EC.LESSONS.double_edge.recoil === 1 && EC.LESSONS.head_smash.recoil === 2);
  for (const id of ['double_edge', 'head_smash']) {
    const l = EC.LESSONS[id];
    assert.ok(l.power > 0 && l.rp > 0 && l.rank >= 1 && G.Types.mult(l.type, ['normal']) > 0, id);
  }
  const { p } = game();
  const b = add(p, 550); // Basculin
  for (let i = 1; i <= 11; i++) assert.equal(Ev.onRecoil(b, 1).length, 0, 'point ' + i);
  assert.equal(b.cnt.recoil, 11);
  eq(Ev.onRecoil(b, 1), ['recoil_damage:294']);
  assert.ok(Ev.achievementsOf(p, b).has('recoil_damage:294') || b.ach['recoil_damage:294']);
  b.lvl = 40;
  b.gender = 'male';
  assert.equal(ready(p, b, 902), true, 'Basculegion');
});

test('recoil in a real battle: Double-Edge costs its user a stamina point per use, never the last one, and the counter moves; Head Smash costs two', () => {
  const g = fx.scene ? (() => {
    const p = P.create(7, 'Calm');
    const team = [p.residents[0].id, p.residents.find(r => r.dex === 16).id, p.residents.find(r => r.dex === 25).id];
    for (const id of team) P.find(p, id).role = 'Battler';
    fx.scene(G, p, team, 'p1', 11, 0, { bag: { berries: 4, tiers: Object.assign(BL.fresh(0), { poke: 3 }) } });
    return { p, team, exp: p.expedition };
  })() : null;
  assert.ok(g, 'the scene helper exists');
  const { p, exp } = g;
  const actor = P.find(p, g.team[0]);
  actor.learned = ['double_edge', 'head_smash'];
  actor.lvl = 20;
  const moves = Ev.movesOf(actor);
  const idx = id => moves.findIndex(m => m.id === id);
  assert.ok(idx('double_edge') >= 2 && idx('head_smash') >= 2, 'lessons come after its two species skills');
  exp.enc.hp = exp.enc.maxHp = 5000;
  exp.enc.patience = 999;
  exp.enc.sta = Object.assign({}, exp.enc.sta);
  const sta = () => exp.enc.sta[actor.id];
  exp.enc.sta[actor.id] = 8;
  const before = sta();
  const r = C.attack(p, exp, actor.id, idx('double_edge'));
  assert.equal(r.ok, true);
  assert.equal(actor.cnt.recoil, 1, 'one point of recoil counted');
  assert.ok(sta() <= before - 1, 'stamina paid');
  exp.enc.sta[actor.id] = 8;
  C.attack(p, exp, actor.id, idx('head_smash'));
  assert.equal(actor.cnt.recoil, 3, 'two more points');
  // never the last point: at 1 stamina the move pays nothing
  exp.enc.sta[actor.id] = 1;
  const c0 = actor.cnt.recoil;
  C.attack(p, exp, actor.id, idx('double_edge'));
  assert.equal(actor.cnt.recoil, c0, 'a Pokémon at its last point does not pay recoil');
  assert.ok(sta() >= 0);
  // a move with no recoil counts nothing
  const plain = idx('mimic') >= 0 ? idx('mimic') : 0;
  exp.enc.sta[actor.id] = 8;
  const c1 = actor.cnt.recoil;
  C.attack(p, exp, actor.id, plain);
  assert.equal(actor.cnt.recoil, c1);
});

test('shed_shell: a Nincada with room in its park can evolve into Shedinja, and when it evolves into Ninjask the shell stays as a Shedinja resident', () => {
  const { p, pk } = game();
  const n = add(p, 290);
  n.lvl = 20;
  assert.equal(M.shellRoom(p, n), true);
  assert.ok(Ev.achievementsOf(p, n).has('shed_shell'));
  assert.equal(ready(p, n, 292), true, 'Shedinja');
  assert.equal(ready(p, n, 291), true, 'Ninjask at 20');
  const before = p.residents.length;
  const r = Ev.evolve(p, n.id, 291, { now: NOON });
  assert.equal(r.ok, true);
  assert.equal(n.dex, 291);
  assert.equal(p.residents.length, before + 1, 'a second resident');
  const shell = P.find(p, r.shell);
  assert.equal(shell.dex, 292);
  assert.equal(shell.park, pk.id);
  assert.equal(shell.from, 'evolution');
  assert.ok(p.caught[292], 'the species is owned');
  // no room: no shell and no Shedinja edge
  const full = game();
  const m = add(full.p, 290);
  m.lvl = 20;
  while (P.canHouse(full.p, 292, full.pk.id, { skipGuests: true }).ok) add(full.p, 133, { lvl: 5 });
  assert.equal(M.shellRoom(full.p, m), false);
  assert.equal(ready(full.p, m, 292), false, 'no room, no Shedinja');
  // one unit of space left: a Ninjask (one unit bigger) fits, and then there is no room for the shell
  const filler = full.p.residents.filter(r => r.dex === 133).pop();
  full.p.residents.splice(full.p.residents.indexOf(filler), 1);
  assert.equal(M.shellRoom(full.p, m), true, 'room for exactly one Shedinja');
  const r2 = Ev.evolve(full.p, m.id, 291, { now: NOON });
  assert.equal(r2.ok, true, r2.why);
  assert.equal(r2.shell, undefined, 'the Ninjask took the last unit: the shell has no room');
  assert.equal(full.p.residents.filter(r => r.dex === 292).length, 0);
  // only a Nincada leaves a shell, and never when it becomes the Shedinja itself
  const x = add(p, 25);
  assert.equal(M.spawnShell(p, x, 25, 26), null);
  assert.equal(M.spawnShell(p, x, 290, 292), null);
});

test('spin_treat: a Milcery spun at a Care Center while the player holds a sweet; the sweet is not used up; Alcremie can be reached', () => {
  const { p, pk } = game();
  const m = add(p, 868);
  const pika = add(p, 25);
  p.items = {};
  assert.match(M.canSpin(p, m.id).why, /no Care Center/);
  assert.ok(H.build(p, pk, 'care_center').ok);
  assert.match(M.canSpin(p, m.id).why, /needs a sweet/);
  p.items.sweet = 1;
  m.stamina = 0;
  assert.match(M.canSpin(p, m.id).why, /too tired to spin/);
  m.stamina = 10;
  assert.match(M.canSpin(p, pika.id).why, /does not twirl/);
  const r = M.spin(p, m.id);
  assert.equal(r.ok, true);
  assert.equal(r.earned, true);
  assert.equal(m.stamina, 9);
  assert.equal(p.items.sweet, 1, 'the sweet is what evolves it: it stays');
  assert.ok(m.ach.spin_treat);
  assert.match(M.canSpin(p, m.id).why, /already knows its swirl/);
  assert.equal(ready(p, m, 869), true, 'Alcremie (a sweet and the swirl)');
  p.items = {};
  assert.equal(ready(p, m, 869), false, 'without the sweet it cannot');
});

test('trade_with:shelmet: a bond exchange with a Bug-type friend counts (Shelmet is not in the Pokédex); a Karrablast or a non-Bug does not', () => {
  const { p } = game();
  const k = add(p, 588, { friend: 80 });
  const not = add(p, 25, { friend: 80 });
  Ev.exchange(p, k.id, not.id);
  assert.ok(!k.ach['trade_with:shelmet'], 'a Pikachu is no stand-in');
  const bug = add(p, 10, { friend: 80 });
  k.stamina = bug.stamina = 10;
  assert.equal(Ev.exchange(p, k.id, bug.id).ok, true);
  assert.ok(k.ach['trade_with:shelmet']);
  assert.equal(ready(p, k, 589), true, 'Escavalier');
  assert.equal(G.DEX_BY[616], undefined, 'there really is no Shelmet to trade with');
  const k2 = add(p, 588, { friend: 80 }),
    k3 = add(p, 588, { friend: 80 });
  Ev.exchange(p, k2.id, k3.id);
  assert.ok(!k2.ach['trade_with:shelmet'], 'a Karrablast is not its own partner');
});

test('style_move:agile: agile-style lessons (Double Hit, Mimic, Taunt) count together; twenty uses; Wyrdeer asks Psyshield Bash as well', () => {
  const agile = Object.keys(EC.LESSONS).filter(k => EC.LESSONS[k].style === 'agile').sort();
  eq(agile, ['double_hit', 'mimic', 'taunt']);
  const { p } = game();
  const s = add(p, 234); // Stantler
  const got = [];
  for (let i = 0; i < 19; i++) got.push(...Ev.onMove(s, ['double_hit', 'mimic', 'taunt'][i % 3]));
  assert.ok(!got.includes('style_move:agile'), '19 uses are not enough');
  assert.equal(s.cnt['style:agile'], 19);
  assert.ok(Ev.onMove(s, 'taunt').includes('style_move:agile'), 'the 20th');
  assert.equal(EC.COUNT.styleUses, 20);
  assert.equal(ready(p, s, 899), false, 'Psyshield Bash is asked too');
  for (let i = 0; i < 20; i++) Ev.onMove(s, 'psyshield_bash');
  assert.equal(ready(p, s, 899), true, 'Wyrdeer');
  const t = add(p, 25);
  for (let i = 0; i < 30; i++) Ev.onMove(t, 'stomp');
  assert.equal(t.cnt['style:agile'], undefined, 'a move with no style counts nothing');
});

test('tower_of_darkness and tower_of_waters: three expeditions finished from a Cave (or Lake) park with it on the team; a retreat or another region counts nothing', () => {
  const T = MC.TOWER;
  const { p } = game();
  const k = add(p, 891);
  const mate = add(p, 25);
  for (let i = 0; i < 2; i++) eq(M.onTrip([k, mate], 'complete', T.dark.region), []);
  eq(M.towers(k).map(t => t.have), [2, 0]);
  eq(M.onTrip([k, mate], 'retreat', T.dark.region), [], 'a retreat counts nothing');
  eq(M.onTrip([k, mate], 'complete', 'meadow_trail'), [], 'nor does another region');
  const third = M.onTrip([k, mate], 'complete', T.dark.region);
  eq(third.map(x => x.ach).sort(), ['tower_of_darkness', 'tower_of_darkness'], 'the team earns it together');
  assert.ok(k.ach.tower_of_darkness && !k.ach.tower_of_waters);
  assert.equal(ready(p, k, 892), true, 'Urshifu');
  const k2 = add(p, 891);
  assert.equal(ready(p, k2, 892), false);
  for (let i = 0; i < 3; i++) M.onTrip([k2], 'complete', T.waters.region);
  assert.ok(k2.ach.tower_of_waters);
  assert.equal(ready(p, k2, 892), true);
  // through the real end of an expedition: the report carries it
  const k3 = add(p, 891);
  let rep;
  for (let i = 0; i < 3; i++) rep = Ev.onExpeditionEnd(p, { team: [k3.id], how: 'complete', node: 2, steps: 0, region: T.dark.region });
  assert.ok(rep.some(x => x.id === k3.id && x.ach.includes('tower_of_darkness')));
  eq(M.towers(k3).map(t => t.biome), ['cave', 'lake']);
  assert.equal(P.Biomes.get('cave').region, T.dark.region, 'the Cave park walks the echo tunnels');
  assert.equal(P.Biomes.get('lake').region, T.waters.region, 'the Lake park walks the lakeside run');
});

test('turn_upside_down: an Inkay practising at a Training Yard at night; by day or another species it does nothing; Malamar needs level 30 too', () => {
  const { p, pk } = game();
  assert.ok(H.build(p, pk, 'training_yard').ok);
  const day = add(p, 686);
  day.stamina = 10;
  const r1 = F.practice(p, day.id, NOON);
  assert.equal(r1.done, true);
  assert.equal(r1.upside, false);
  assert.ok(!day.ach.turn_upside_down);
  const ink = add(p, 686);
  ink.stamina = 10;
  ink.lvl = 30;
  const r2 = F.practice(p, ink.id, NIGHT);
  assert.equal(r2.upside, true);
  assert.ok(ink.ach.turn_upside_down);
  assert.equal(ready(p, ink, 687), true, 'Malamar');
  const other = add(p, 25);
  other.stamina = 10;
  assert.equal(F.practice(p, other.id, NIGHT).upside, false);
  assert.ok(!other.ach.turn_upside_down);
  for (const [h, night] of [[20, false], [21, true], [23, true], [0, true], [4, true], [5, false], [12, false]]) assert.equal(M.isNight(new Date(2026, 10, 23, h, 0).getTime()), night, 'hour ' + h);
});

test('equivalence: a resident none of this is about has exactly the achievements it had; the save version did not move for derived achievements', () => {
  const { p } = game();
  const x = add(p, 25);
  const mine = [...Ev.achievementsOf(p, x)].filter(a => M.IDS.includes(a));
  eq(mine, [], 'nothing of the twelve for a Pikachu in a plain park');
  assert.equal(P.VERSION, 21);
  assert.equal(M.derived(p, x).length, 0);
});
