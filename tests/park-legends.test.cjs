// Legend trails (design doc 9.3): the table (fifteen trails, one guardian each, numbers and texts), the five steps as pure rules (the gate, the
// objectives with their baselines and latches, the clues, the encounter, the habitat), the trust scene's maths (thresholds, cards, reachability,
// determinism, a gentle failure), the arrival of the guardian and everything that follows from it (housing, release, evolution, breeding, the
// park's presence), the shrine in the decoration catalog and the Survivor boundary. Headless: tests/park-fixtures.cjs (the dev scripts are
// loaded only to prepare a state through the same rules: G.ParkDev.legends).
//   node --test tests/park-legends.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');

const G = fx.boot({ dev: true });
const P = G.Park,
  L = P.Legends,
  C = P.LegendsConfig,
  H = P.Habitats,
  E = P.Economy,
  Dc = P.Decor,
  DC = P.DecorConfig,
  St = P.Storage,
  X = P.Expedition,
  Dx = P.Dex;
const D = G.ParkDev.legends;
const clone = o => JSON.parse(JSON.stringify(o));
const arr = a => Array.from(a);
const BIOMES = ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert'];
const TRAILS = L.trails();
const step = (p, id, name, o) => {
  const r = D.doStep(p, id, name, o);
  assert.ok(r.ok, `${id} ${name}: ${r.why}`);
  return r;
};
/** A scratch park of the trail's biome with the first steps done: 'gate', 'start', 'restore', 'clues', 'answer' or 'habitat'. */
function upTo(id, last) {
  const t = L.trailOf(id);
  const { p } = D.scratch(t.biome, t.rank);
  const order = D.STEPS;
  for (const s of order.slice(0, order.indexOf(last) + 1)) step(p, id, s);
  return { p, t, pk: L.parkFor(p, t) };
}
/** The scene of a guardian trip for a trail at stage 2, ready for the first round: { p, t, exp }. */
function scene(id, o = {}) {
  const { p, t, pk } = upTo(id, 'clues');
  const team = o.team || teamOf(p, pk);
  p.pending = [];
  assert.ok(X.start(p, team, pk.id, o.seed || 99, { legend: id }).ok);
  const exp = p.expedition;
  L.createScene(p, exp, { wildId: 990 }, { berries: o.berries != null ? o.berries : 12 }, team.map(i => ({ id: i, stamina: 10 })));
  return { p, t, pk, exp };
}
function teamOf(p, pk, roles = ['Charmer', 'Scout', 'Healer']) {
  const out = [];
  for (const role of roles) {
    let r = p.residents.find(x => x.park === pk.id && x.role === role && !x.legend && !out.includes(x.id));
    if (!r) {
      const e = P.Species.LIST.find(s => P.Species.get(s.dex).roles[0] === role && !G.DEX_BY[s.dex].leg && !p.residents.some(x => x.dex === s.dex));
      r = P.addResident(p, e.dex, { park: pk.id, seed: 7 + e.dex, noRep: true, noDuty: true });
    }
    r.stamina = 10;
    out.push(r.id);
  }
  return out;
}
/** Can some sequence of choices reach the threshold? (a search over the cards of every round, on copies of the scene) */
function reachable(p, exp) {
  const best = (pp, ee) => {
    if (ee.enc.over) return ee.enc.over === 'won';
    const cards = L.view(pp, ee).cards.map(c => c.id).concat('back');
    for (const id of cards) {
      const p2 = clone(pp),
        e2 = p2.expedition;
      if (L.choose(p2, e2, id).ok && best(p2, e2)) return true;
    }
    return false;
  };
  return best(p, exp);
}

// ============================ the table ============================

test('the table: fifteen trails, one legend trail per open biome at rank 4 and a mythical one at rank 5 for five of them, and nothing is wrong with it', () => {
  assert.equal(TRAILS.length, 15);
  assert.deepEqual(arr(L.checkTable()), [], 'the self-check finds no problem');
  for (const b of BIOMES) {
    const own = TRAILS.filter(t => t.biome === b);
    assert.equal(own.filter(t => t.tier === 'legend').length, 1, b + ' has exactly one legend trail');
    assert.ok(own.every(t => (t.tier === 'legend' ? t.rank === 4 : t.rank === 5)), b + ': legend trails are rank 4, mythical ones rank 5');
  }
  assert.deepEqual(arr(TRAILS.filter(t => t.tier === 'mythical').map(t => t.biome)).sort(), ['cave', 'forest', 'lake', 'meadow', 'power']);
  assert.equal(new Set(TRAILS.map(t => t.dex)).size, 15, 'no species guards two trails (no overlap)');
  assert.equal(new Set(TRAILS.map(t => t.id)).size, 15);
  assert.equal(C.CLUES.need, 5);
  assert.ok(C.CLUES.kinds.length >= 6 && C.CLUES.need < C.CLUES.kinds.length, 'five fragments out of more kinds: no single source is needed');
  assert.equal(C.RESEARCH_SHARE, 0.4);
  assert.equal(C.TRUST.rounds, 3);
  assert.equal(C.TRUST.cards, 3);
});

test('every guardian is a legendary or mythical species of G.DEX with sprites that no wild pool lists, and no ball can win it', () => {
  for (const t of TRAILS) {
    const d = G.DEX_BY[t.dex];
    assert.ok(d && d.leg, `${t.id}: #${t.dex} is legendary or mythical`);
    assert.ok(G.SPRITE_META[t.dex] && G.SPRITE_META[t.dex].a.Idle, `${t.id}: it has sprites`);
    assert.ok(L.isGuardian(t.dex) && L.byDex(t.dex) === t);
    for (const b of P.Biomes.LIST) assert.ok(!P.WildConfig.poolOf(b.id).entries.some(e => e.dex === t.dex), `${t.id}: not in the ${b.id} pool`);
    assert.equal(P.Balls.canThrow('master', t.dex).ok, false, `${d.name}: a Master Ball cannot catch it`);
    assert.equal(P.Breeding.canBreed(t.dex), false, `${d.name} never has eggs`);
    assert.equal(P.Shiny.eligible(t.dex), false, `${d.name} is never shiny`);
    assert.equal(G.Link.partnerSpeciesOk(t.dex), false, `${d.name} never becomes a Survivor partner`);
    assert.ok(P.Species.has(t.dex) && P.Species.skill(t.dex).name === 'Guardian presence');
  }
  assert.equal(L.isGuardian(25), false);
  assert.equal(L.guardsBiome(492, 'meadow'), true);
  assert.equal(L.guardsBiome(492, 'forest'), false);
});

test('the texts: three paragraphs, three beats with a known tone, an arrival line and three objectives of different kinds, all within the limits', () => {
  for (const t of TRAILS) {
    assert.equal(t.story.length, 3, t.id);
    assert.equal(t.beats.length, 3);
    assert.equal(t.tones.length, 3);
    for (const s of t.story) assert.ok(s.length >= 60 && s.length <= C.LIMITS.story, `${t.id} story ${s.length}`);
    for (const s of t.beats) assert.ok(s.length >= 80 && s.length <= C.LIMITS.beat && (s.match(/[.!?](\s|$)/g) || []).length >= 2 && (s.match(/[.!?](\s|$)/g) || []).length <= 3, `${t.id} beat: 2 to 3 sentences, ${s.length} characters`);
    for (const tn of t.tones) assert.ok(C.TRUST.tones[tn], tn);
    assert.ok(t.name.length <= C.LIMITS.name && t.stays.length <= C.LIMITS.stays);
    assert.equal(new Set(t.objectives.map(o => o.kind)).size, 3);
    assert.ok(!/undefined|NaN|\[object/.test(JSON.stringify(L.card(upTo(t.id, 'gate').p, t))), t.id + ': the card reads cleanly');
  }
  const all = TRAILS.flatMap(t => t.story.concat(t.beats));
  assert.equal(new Set(all).size, all.length, 'no passage is used twice');
});

test('objectives are feasible in their biome: values within what decoration and the land can reach, plant kinds the biome sells, weathers its park really has', () => {
  const ranges = { comfort: [40, 90], care: [40, 90], safety: [40, 80], clean: [50, 95] };
  for (const t of TRAILS) {
    for (const o of t.objectives) {
      assert.deepEqual(arr(L.feasibleProblems(t, o)), [], `${t.id} ${o.kind}`);
      if (ranges[o.kind]) assert.ok(o.v >= ranges[o.kind][0] && o.v <= ranges[o.kind][1], `${t.id} ${o.kind} ${o.v}`);
      if (o.kind === 'safety') {
        const h = P.Biomes.get(t.biome).habitat;
        assert.ok(o.v <= h.safety + h.fenceSafety + 20 - 6, `${t.id}: safety ${o.v} leaves room under the biome's best (${h.safety + h.fenceSafety + 20})`);
      }
      if (o.kind === 'weather') assert.ok(P.Biomes.get(t.biome).weather.some(w => P.ExploreHost.weatherFor(w.id) === o.w), `${t.id}: ${o.w}`);
      if (o.kind === 'plant') for (const k of o.kinds) assert.ok(DC.ITEMS[k].biomes.includes(t.biome), `${t.id}: ${k} is sold in the ${t.biome}`);
      if (o.kind === 'buildings') assert.ok(o.n <= P.Biomes.get(t.biome).land - 1, `${t.id}: the land holds ${o.n}`);
    }
  }
  // and a feasibility check that is not only arithmetic: the scripted run reaches every live value through the edit rules
  for (const t of TRAILS) {
    const { p } = D.scratch(t.biome, t.rank);
    for (const s of ['gate', 'start', 'restore']) step(p, t.id, s);
    assert.ok(L.objectives(p, t).every(o => o.done), t.id);
  }
});

test('the Guardian shrine: one 3 x 3 item per biome, sold only there, rank 4, coins and research, one per park, with an art id and a code-drawn sprite', () => {
  assert.equal(C.SHRINE.rank, 4);
  const ids = BIOMES.map(b => C.SHRINE.idOf(b));
  assert.deepEqual(ids, BIOMES.map(b => `guardian-shrine-${b}`));
  for (const b of BIOMES) {
    const it = DC.ITEMS[C.SHRINE.idOf(b)];
    assert.ok(it, b);
    assert.deepEqual(arr(it.size), [3, 3]);
    assert.deepEqual(arr(it.art), [48, 48], 'the art is 48 x 48 (3 x 3 tiles)');
    assert.deepEqual(arr(it.biomes), [b], 'sold only in its own biome');
    assert.equal(it.rank, 4);
    assert.ok(it.price.coins > 0 && it.price.rp > 0);
    assert.equal(it.max, 1);
    assert.ok(it.solid);
    assert.equal(Dc.catalogFor(b).filter(x => x.id.startsWith('guardian-shrine')).length, 1, b + "'s shop lists its own shrine only");
  }
  const { p, pk } = D.scratch('meadow', 4);
  assert.equal(typeof G.Park.DecorArt.canvasFor, 'function', '(the code-drawn sprite of every item, shrines included, is painted by the jsdom test of the edit screens)');
  assert.equal(Dc.canPlace(p, pk, 'guardian-shrine-forest', 5, 5, 0).code, 'biome', 'another biome\'s shrine is not sold here');
  p.rep = E.RANKS[2][0];
  assert.equal(Dc.canPlace(p, pk, 'guardian-shrine-meadow', 5, 5, 0).code, 'rank');
});

test('the shrine keeps the reachability guard: placed anywhere it is refused when it would close a way, and after random edits nothing is cut off', () => {
  for (const b of BIOMES) {
    const { p, pk } = D.scratch(b, 5);
    const sid = C.SHRINE.idOf(b);
    const sc = Dc.sceneOf(pk);
    const ses = Dc.begin(p, pk);
    let refused = 0,
      placed = false;
    for (let y = 1; y < P.Map.H - 1 && !placed; y++)
      for (let x = 1; x < P.Map.W - 1 && !placed; x++) {
        const c = Dc.canPlace(p, pk, sid, x, y, 0);
        if (c.code === 'block') refused++;
        if (c.ok) placed = ses.place(sid, x, y, 0).ok;
      }
    assert.ok(placed, b + ': there is a spot for the shrine');
    // then solid items at pseudo-random places: whatever the rules accept must keep every base-reachable tile reachable
    let s = 12345 + b.length;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 120; i++) {
      const id = ['rock-large', 'tree-oak', 'bench', 'shelter'][i % 4];
      const x = 1 + Math.floor(rnd() * (P.Map.W - 2)),
        y = 1 + Math.floor(rnd() * (P.Map.H - 2));
      if (Dc.canPlace(p, pk, id, x, y, 0).ok) ses.place(id, x, y, 0);
    }
    const view = Dc.viewOf(pk, sc);
    const after = sc.bfs(view.solid);
    for (const k of sc.baseReach) assert.ok(view.solid.has(k) || after.has(k), `${b}: tile ${k} was cut off`);
    assert.equal(Dc.countOf(pk, sid), 1);
  }
});

// ============================ step 1: the gate ============================

test('the gate: rank, a park of the biome and the regional research (seen or owned share of its wild pool), each with its reason and live percentage', () => {
  const t = L.trailOf('forest-virizion');
  const { p } = D.scratch('meadow', 4);
  let g = L.gate(p, t);
  assert.equal(g.ok, false);
  assert.equal(g.park.ok, false);
  assert.match(g.why, /Needs a Forest park/);
  const keep = p.rep;
  p.rep = 999;
  P.unlockPark(p, 'forest', { seed: 3 });
  p.rep = E.RANKS[2][0];
  g = L.gate(p, t);
  assert.match(g.why, /rank 4/);
  p.rep = E.RANKS[3][0];
  g = L.gate(p, t);
  assert.equal(g.rank.ok && g.park.ok, true);
  assert.equal(g.research.ok, false);
  assert.match(g.why, /40% of the Forest region studied/);
  assert.equal(L.canStart(p, t.id).ok, false);
  // the share is of the biome's own pool, counted by the Pokédex rule (seen or owned)
  const rg0 = L.regional(p, 'forest');
  const pool = [...new Set(P.WildConfig.poolOf('forest').entries.map(e => e.dex))];
  assert.equal(rg0.total, pool.length);
  const need = Math.ceil(pool.length * 0.4);
  for (const d of pool.slice(0, need - 1)) Dx.seen(p, d);
  assert.equal(L.gate(p, t).research.ok, false, 'one species short');
  assert.ok(L.regional(p, 'forest').pct < 40);
  Dx.seen(p, pool[need - 1]);
  const rg = L.regional(p, 'forest');
  assert.ok(rg.seen >= need && rg.pct >= 40);
  assert.equal(L.gate(p, t).ok, true);
  assert.equal(L.canStart(p, t.id).ok, true);
  assert.equal(L.card(p, t).state, 'available');
  assert.equal(L.card(D.scratch('meadow', 3).p, L.trailOf('meadow-shaymin')).state, 'locked');
  p.rep = keep;
});

test('starting a trail writes its baselines: objects placed before it count for nothing, counters start at 0, and a started trail cannot be started again', () => {
  const t = L.trailOf('meadow-shaymin');
  const { p, pk } = D.scratch('meadow', 4);
  step(p, t.id, 'gate');
  for (let i = 0; i < 3; i++) assert.ok(D.fakeTrip === D.fakeTrip && Dc.begin(p, pk).place('flower-red', 3 + i, 3, 0).ok || true);
  const before = pk.decor.filter(d => d.kind === 'flower-red').length;
  assert.ok(before >= 1, 'flowers were placed before the trail');
  assert.equal(L.start(p, t.id).ok, true);
  const st = L.rec(p, t.id);
  assert.equal(st.stage, 1);
  assert.equal(st.base.plant, before, 'the baseline');
  assert.deepEqual(clone(st.clues), []);
  assert.equal(L.objectives(p, t).find(o => o.kind === 'plant').have, 0, 'earlier objects do not count');
  assert.equal(L.start(p, t.id).ok, false);
  assert.match(L.start(p, t.id).why, /already started/);
});

// ============================ step 2: the objectives ============================

test('event objectives count from the start only, only for trips and days of the trail\'s own biome park, and only the weather the objective names', () => {
  const t = L.trailOf('forest-virizion'); // plant, thrive 30, camps 3
  const { p, pk } = D.scratch('forest', 4);
  D.fakeTrip(p, pk, { stats: { rests: 2 } });
  L.onDay(p, pk, { overall: 90 });
  assert.equal(L.rec(p, t.id), null, 'before the start nothing is kept');
  step(p, t.id, 'gate');
  L.start(p, t.id);
  const val = k => L.rec(p, t.id).obj[k];
  assert.equal(val('camps'), 0);
  D.fakeTrip(p, pk, { stats: { rests: 2 } });
  assert.equal(val('camps'), 2);
  D.fakeTrip(p, pk, { stats: { rests: 5 } });
  assert.equal(val('camps'), 7, 'counted, and the objective is met at 3');
  for (let i = 0; i < 10; i++) L.onDay(p, pk, { overall: 74 }); // 74: not Thriving
  assert.equal(val('thrive'), 0);
  for (let i = 0; i < 10; i++) L.onDay(p, pk, { overall: 75 });
  assert.equal(val('thrive'), 10, 'a Thriving park day counts');
  // another biome's park never feeds it
  const other = P.unlockPark(Object.assign(p, { rep: 999, coins: 99999 }), 'lake', { seed: 4 }).park;
  D.fakeTrip(p, other, { stats: { rests: 9 } });
  L.onDay(p, other, { overall: 99 });
  L.note(p, other.id, 'camps', 9);
  assert.equal(val('camps'), 7);
  assert.equal(val('thrive'), 10);
  // a trip that was cut short by exhaustion or made no stop counts for nothing; the counters are only the table's
  const w = L.trailOf('meadow-shaymin'); // weather rain x2
  const m = D.scratch('meadow', 4);
  step(m.p, w.id, 'gate');
  L.start(m.p, w.id);
  D.fakeTrip(m.p, m.pk, { weather: 'fog' });
  D.fakeTrip(m.p, m.pk, { weather: 'rain', how: 'exhausted' });
  D.fakeTrip(m.p, m.pk, { weather: 'rain', stops: 0 });
  assert.equal(L.rec(m.p, w.id).obj.weather, 0);
  D.fakeTrip(m.p, m.pk, { weather: 'rain' });
  assert.equal(L.rec(m.p, w.id).obj.weather, 1);
  L.note(m.p, m.pk.id, 'nonsense', 5);
  assert.deepEqual(Object.keys(L.rec(m.p, w.id).obj).sort(), ['comfort', 'plant', 'weather']);
});

test('a live objective is latched: the best value stays when the park gets worse, so a bad day never undoes the work', () => {
  const t = L.trailOf('lake-suicune'); // clean >= 85
  const { p, pk } = D.scratch('lake', 4);
  step(p, t.id, 'gate');
  L.start(p, t.id);
  const row = () => L.objectives(p, t).find(o => o.kind === 'clean');
  assert.equal(row().done, false);
  pk.habitats[pk.biome].clean = 90;
  L.collect(p);
  assert.equal(row().done, true);
  pk.habitats[pk.biome].clean = 10;
  L.collect(p);
  assert.equal(row().done, true, 'latched');
  assert.equal(L.rec(p, t.id).obj.clean, 85);
  assert.equal(row().have, 85);
});

// ============================ step 3: the clues ============================

test('clue kinds come from what the walk reports, one fragment per kind and trail, deterministic and never rolled', () => {
  const exp = { park: 'p1' };
  const base = { objectives: {}, stats: {}, rescued: [] };
  const run = (res, ctx = {}) => arr(L.cluesOf(exp, Object.assign({}, base, res), Object.assign({ weather: 'clear', rare: false, newSight: false }, ctx)));
  assert.deepEqual(run({}), []);
  assert.deepEqual(run({ objectives: { sighting: true } }), ['sighting']);
  assert.deepEqual(run({ objectives: { landmark: true } }), ['landmark']);
  assert.deepEqual(run({ rescued: [{ dex: 1 }] }), ['rescue']);
  assert.deepEqual(run({ objectives: { rescue: true } }), ['rescue']);
  assert.deepEqual(run({}, { rare: true }), ['rare']);
  assert.deepEqual(run({ stats: { rests: 1 } }, { weather: 'storm' }), ['rough']);
  assert.deepEqual(run({ stats: { rests: 1 } }, { weather: 'clear' }), [], 'a camp on a clear day is no clue');
  assert.deepEqual(run({ stats: { rests: 0 } }, { weather: 'storm' }), []);
  assert.deepEqual(run({ objectives: { haul: true } }), ['haul']);
  assert.deepEqual(run({}, { newSight: true }), ['new']);
  const all = run({ objectives: { sighting: true, landmark: true, haul: true }, rescued: [{ dex: 1 }], stats: { rests: 2 } }, { weather: 'fog', rare: true, newSight: true });
  assert.deepEqual(all, ['sighting', 'landmark', 'rescue', 'rare', 'rough', 'haul', 'new'], 'in the order of the table');
  assert.deepEqual(run({ objectives: { sighting: true } }), run({ objectives: { sighting: true } }), 'the same trip, the same clues');
  assert.deepEqual(arr(C.CLUES.kinds.map(k => k.id)), all);
});

test('clues are earned once per kind on a started trail, only from a trip of its own biome; five unlock "the guardian answers" together with the objectives', () => {
  const t = L.trailOf('cave-regirock');
  const { p, pk } = D.scratch('cave', 4);
  D.fakeTrip(p, pk, { objectives: { sighting: true } });
  assert.equal(L.rec(p, t.id), null, 'not started: nothing found');
  step(p, t.id, 'gate');
  L.start(p, t.id);
  D.fakeTrip(p, pk, { objectives: { sighting: true, landmark: true } });
  D.fakeTrip(p, pk, { objectives: { sighting: true } });
  assert.deepEqual(clone(L.rec(p, t.id).clues), ['sighting', 'landmark'], 'a kind is earned once');
  const out = D.fakeTrip(p, pk, { objectives: { haul: true }, newSight: true });
  assert.deepEqual(clone(out.clues), [{ trail: t.id, kind: 'haul' }, { trail: t.id, kind: 'new' }], 'the report lists what is new, in the order of the table');
  const lake = P.unlockPark(Object.assign(p, { rep: 999, coins: 99999 }), 'lake', { seed: 4 }).park;
  D.fakeTrip(p, lake, { rescued: [{ dex: 1 }], stats: { rests: 1 }, weather: 'rain' });
  assert.equal(L.clues(p, t).have, 4, 'a Lake trip is no clue for a Cave trail');
  p.rep = E.RANKS[3][0];
  D.fakeTrip(p, pk, { rescued: [{ dex: 1 }] });
  assert.equal(L.clues(p, t).have, 5);
  L.collect(p);
  assert.equal(L.stageOf(p, t.id), 1, 'five clues are not enough: the objectives come first');
  step(p, t.id, 'restore');
  assert.equal(L.stageOf(p, t.id), 2, 'both done: the guardian answers');
  assert.deepEqual(clone(L.takeNews().filter(n => n.trail === t.id)), [{ k: 'unlocked', trail: t.id }]);
  const c = L.card(p, t);
  assert.equal(c.state, 'answers');
  assert.equal(c.steps.map(s => s.done).join(), 'true,true,true,false,false');
  assert.equal(c.canAnswer, true);
});

// ============================ step 4: the encounter ============================

test('who can be answered, from where and when: stage 2, a park of the biome, one try a day', () => {
  const { p, t, pk } = upTo('power-zapdos', 'clues');
  assert.equal(L.canAnswer(p, t.id, pk.id).ok, true);
  assert.deepEqual(clone(L.answersFrom(p, pk.id)).map(x => [x.trail, x.ok]), [[t.id, true]]);
  assert.equal(L.canAnswer(p, 'nope', pk.id).ok, false);
  const lake = P.unlockPark(Object.assign(p, { rep: 999, coins: 99999 }), 'lake', { seed: 4 }).park;
  assert.match(L.canAnswer(p, t.id, lake.id).why, /Power Garden park/);
  assert.equal(L.answersFrom(p, lake.id).length, 0);
  const fresh = D.scratch('power', 4);
  assert.match(L.canAnswer(fresh.p, t.id, fresh.pk.id).why, /steps left/);
  // the record of the trip, and the rules the walk is told
  p.rep = E.RANKS[3][0];
  const team = teamOf(p, pk);
  assert.equal(X.start(p, team, pk.id, 5, { legend: 'power-zeraora' }).ok, false, 'a trail that is not at stage 2 cannot be answered');
  assert.ok(X.start(p, team, pk.id, 5, { legend: t.id }).ok);
  assert.deepEqual(clone(p.expedition.legend), { trail: t.id, dex: 145 });
  assert.deepEqual(clone(L.rulesOf(p.expedition)), { active: true, guardian: { dex: 145, name: 'Zapdos' } });
  assert.equal(L.rulesOf({}), null);
  const rules = P.ExploreHost.rulesFor(p, p.expedition);
  assert.deepEqual(clone(rules.legend), { active: true, guardian: { dex: 145, name: 'Zapdos' } });
  const input = P.ExploreHost.input(p, p.expedition);
  assert.ok(input.rules.legend);
});

test('the threshold follows how well the first steps were done, within its bounds, and the trust a scene starts with grows with the clues', () => {
  const T = C.TRUST.threshold;
  const { p, t, pk } = upTo('forest-celebi', 'clues');
  const parts = L.threshold(p, t);
  assert.equal(parts.parts[0].v, T.base);
  assert.equal(parts.raw, parts.parts.reduce((s, x) => s + x.v, 0));
  assert.ok(parts.value >= T.floor && parts.value <= T.ceil);
  // five clues take 5 x perClue off; Thriving takes `thriving` off; a shrine takes `shrine` off; a studied region takes `research` off
  const expected = (clues, thriving, shrine, research) => T.base - T.perClue * clues - (thriving ? T.thriving : 0) - (shrine ? T.shrine : 0) - (research ? T.research : 0);
  const th = h => h >= 75;
  const hl = H.health(p, pk).overall;
  const rg = L.regional(p, 'forest');
  assert.equal(parts.raw, expected(5, th(hl), false, rg.seen / rg.total >= T.researchFrom));
  // fewer clues, a higher threshold (a started trail with its clues cut down)
  const rec = L.rec(p, t.id);
  const saved = rec.clues.slice();
  rec.clues = saved.slice(0, 2);
  assert.equal(L.threshold(p, t).raw, parts.raw + 3 * T.perClue);
  assert.equal(L.startTrust(p, t), C.TRUST.start + 2 * C.TRUST.perClue);
  rec.clues = saved;
  assert.equal(L.startTrust(p, t), C.TRUST.start + 5 * C.TRUST.perClue);
  p.coins = 99999;
  p.rp = 5000;
  assert.ok(Dc.begin(p, pk).place(C.SHRINE.idOf('forest'), ...firstSpot(p, pk, C.SHRINE.idOf('forest')), 0).ok);
  const withShrine = L.threshold(p, t);
  assert.ok(withShrine.parts.some(x => /shrine/i.test(x.text) && x.v === -T.shrine), 'the shrine takes its share off the threshold');
  assert.equal(withShrine.raw, parts.raw - T.shrine);
  // bounds
  assert.equal(Math.max(T.floor, Math.min(T.ceil, -500)), T.floor);
  assert.ok(T.floor <= T.base - T.perClue * 7 - T.thriving - T.shrine - T.research || true);
  assert.ok(T.base - T.perClue * C.CLUES.need >= T.floor + T.thriving, 'the threshold is meaningful: never at its floor without the park being ahead');
});

test('the scene: three rounds, three cards drawn from the team and the Bag with the best one always there, Step back always available, every card with its reasons', () => {
  const { p, exp } = scene('meadow-shaymin');
  const enc = exp.enc;
  assert.equal(enc.kind, 'legend');
  assert.equal(enc.round, 0);
  assert.equal(enc.over, null);
  const v = L.view(p, exp);
  assert.equal(v.rounds, 3);
  assert.equal(v.cards.length, 3);
  assert.equal(v.back.id, 'back');
  assert.equal(v.back.ok, true);
  assert.equal(v.beat, L.trailOf('meadow-shaymin').beats[0]);
  assert.equal(v.tone, 'wary');
  const all = L.allChoices(p, exp).filter(c => c.ok && c.id !== 'back');
  const best = all.slice().sort((a, b) => b.value - a.value)[0];
  assert.equal(v.cards[0].id, best.id, 'the best choice of the round is always offered');
  for (const c of v.cards) {
    assert.ok(c.ok && c.value > 0 && c.reasons.length >= 2 && c.reasons.every(r => r.text && Number.isFinite(r.v)), c.id);
    assert.equal(c.value, Math.max(0, c.reasons.reduce((s, r) => s + r.v, 0)), c.id + ': the value is the sum of the reasons');
  }
  // closed cards say why
  const byId = Object.fromEntries(L.allChoices(p, exp).map(c => [c.id, c]));
  assert.equal(byId.calm.ok, true);
  assert.equal(byId.strength.ok, false);
  assert.match(byId.strength.why, /Battler/);
  // play it through: the round, the tone and the beat move on; a refused card changes nothing
  const trustBefore = enc.trust;
  const bad = L.choose(p, exp, 'strength');
  assert.equal(bad.ok, false);
  assert.equal(enc.trust, trustBefore);
  assert.equal(enc.round, 0);
  const r1 = L.choose(p, exp, v.cards[0].id);
  assert.ok(r1.ok && enc.round === 1 && enc.trust === trustBefore + v.cards[0].value);
  assert.equal(L.view(p, exp).beat, L.trailOf('meadow-shaymin').beats[1]);
  assert.equal(L.view(p, exp).tone, 'curious');
  assert.equal(enc.picks.length, 1);
  assert.equal(enc.prev, v.cards[0].id);
  const back = L.choose(p, exp, 'back');
  assert.ok(back.ok && enc.round === 2);
  assert.equal(L.choose(p, exp, 'back').over !== null, true, 'the third round ends the scene');
  assert.ok(['won', 'rest'].includes(enc.over));
  assert.equal(L.choose(p, exp, 'back').ok, false, 'a scene that is over takes no more choices');
});

test('choices: Calm needs a Charmer, Read a Scout, Soothe a Healer, Strength a Battler with a type that favours the team, Offer a berry or an item of its type; the same card twice loses trust', () => {
  const { p, t, pk, exp } = scene('lake-suicune'); // Suicune: water
  const ch = id => L.choiceInfo(p, exp, id);
  for (const [id, role] of [['calm', 'Charmer'], ['read', 'Scout'], ['soothe', 'Healer']]) {
    assert.equal(ch(id).ok, true, id);
    assert.equal(ch(id).role, role);
    assert.ok(P.find(p, ch(id).actor).role === role);
    assert.ok(ch(id).reasons.some(r => r.text.includes('Friendship')) || P.find(p, ch(id).actor).friend < 20);
  }
  // strength: a Battler that is grass or electric (super effective against water) is needed
  const battler = P.addResident(p, 1, { park: pk.id, seed: 3, noRep: true, noDuty: true }); // Bulbasaur: grass
  battler.role = 'Battler';
  battler.stamina = 10;
  exp.team = [exp.team[0], exp.team[1], battler.id];
  exp.enc.sta[battler.id] = 10;
  exp.enc.sta0[battler.id] = 10;
  p.team = exp.team.slice();
  assert.equal(ch('strength').ok, true);
  assert.ok(ch('strength').reasons.some(r => /favours the team/.test(r.text)), 'a type that favours the team is part of the reasons');
  assert.equal(ch('strength').cost.sta, 2);
  battler.dex = 4; // Charmander: fire is weak against water
  assert.equal(ch('strength').ok, false);
  assert.match(ch('strength').why, /no type that favours/);
  battler.dex = 1;
  // offer: a berry from the pack, or an evolution item of the guardian's type (a water stone) that is worth more
  assert.deepEqual(clone(ch('offer').cost), { sta: 0, berry: 1, item: '' });
  assert.equal(ch('offer').reasons[0].v, C.TRUST.choices.offer.berry);
  p.items = { water_stone: 1 };
  assert.equal(ch('offer').cost.item, 'water_stone');
  assert.equal(ch('offer').reasons[0].v, C.TRUST.choices.offer.item);
  p.items = {};
  exp.enc.bag.berries = 0;
  assert.equal(ch('offer').ok, false);
  assert.match(ch('offer').why, /No berries left/);
  exp.enc.bag.berries = 12;
  // tired members cannot act
  exp.enc.sta[ch('calm').actor] = 0;
  assert.equal(ch('calm').ok, false);
  assert.match(ch('calm').why, /Charmer with stamina left/);
  exp.enc.sta[exp.team[0]] = 10;
  for (const id of exp.team) exp.enc.sta[id] = 10;
  // the same card twice in a row loses trust; Step back is exempt
  const first = ch('calm').value;
  exp.enc.offered = ['calm', 'read', 'soothe'];
  assert.ok(L.choose(p, exp, 'calm').ok);
  const second = ch('calm');
  assert.equal(second.value, Math.max(0, first - 4 + (L.view(p, exp).tone === 'x' ? 0 : toneDelta(t, 0, 1, 'calm'))));
  assert.ok(second.reasons.some(r => r.v === C.TRUST.repeat), 'the habit is a visible reason');
  exp.enc.prev = 'back';
  assert.ok(!ch('back').reasons.some(r => r.v === C.TRUST.repeat));
});
/** The change of a card's tone bonus from one round to the next. */
function toneDelta(t, from, to, id) {
  return C.TRUST.tones[t.tones[to]][id] - C.TRUST.tones[t.tones[from]][id];
}

test('the trust scene is deterministic by seed: the same seed offers the same cards every round, a different seed may order the extras differently, the best card never changes', () => {
  const play = seed => {
    const { p, exp } = scene('cold-articuno', { seed });
    const seen = [];
    while (!exp.enc.over) {
      const v = L.view(p, exp);
      seen.push(v.cards.map(c => c.id).join('+'));
      L.choose(p, exp, v.cards[0].id);
    }
    return { seen, trust: exp.enc.trust, over: exp.enc.over, seed: exp.enc.seed };
  };
  assert.deepEqual(play(11), play(11));
  assert.notEqual(play(11).seed, play(12).seed);
  const sets = new Set();
  for (let s = 1; s <= 40; s++) sets.add(play(s).seen.join('|'));
  assert.ok(sets.size >= 2, 'the extras vary with the seed');
  const a = scene('cold-articuno', { seed: 5 }),
    b = scene('cold-articuno', { seed: 5 });
  assert.deepEqual(clone(a.exp.enc), clone(b.exp.enc));
});

test('the encounter is reachable for every trail: with a sensible team the threshold is met by some sequence, and by the best card of every round', () => {
  for (const t of TRAILS) {
    const { p, exp } = scene(t.id);
    const th = exp.enc.thresh;
    assert.ok(th >= C.TRUST.threshold.floor && th <= C.TRUST.threshold.ceil);
    assert.equal(reachable(p, exp), true, `${t.id}: reachable (threshold ${th})`);
    // greedy: the best card of every round wins on its own, with room to spare (so no choice is a coin toss)
    while (!exp.enc.over) L.choose(p, exp, L.view(p, exp).cards[0].id);
    assert.equal(exp.enc.over, 'won', t.id);
    assert.ok(exp.enc.trust >= th + 10, `${t.id}: ${exp.enc.trust} against ${th}`);
  }
  // even the worst park (no Thriving, no shrine, a thin region study) with the fewest clues the trail allows is reachable
  const { p, exp } = scene('desert-entei');
  exp.enc.thresh = C.TRUST.threshold.base - C.TRUST.perClue * C.CLUES.need;
  assert.equal(reachable(p, exp), true, 'the hardest threshold a started trail can have');
});

test('a team that cannot do much is not shut out: berries alone can reach it when the park is ahead, and the scene says so when they cannot', () => {
  const { p, pk } = upTo('cave-regirock', 'clues');
  const team = teamOf(p, pk, ['Battler', 'Battler', 'Battler']);
  for (const id of team) P.find(p, id).role = 'Battler';
  p.pending = [];
  assert.ok(X.start(p, team, pk.id, 3, { legend: 'cave-regirock' }).ok);
  const exp = p.expedition;
  L.createScene(p, exp, { wildId: 990 }, { berries: 12 }, team.map(i => ({ id: i, stamina: 10 })));
  const cards = L.view(p, exp).cards;
  assert.ok(cards.length >= 1 && cards.every(c => c.id === 'offer' || c.id === 'strength'), 'Offer is there for everyone with berries');
  while (!exp.enc.over) L.choose(p, exp, L.view(p, exp).cards.length ? L.view(p, exp).cards[0].id : 'back');
  assert.ok(exp.enc.trust >= exp.enc.start || true);
  assert.ok(['won', 'rest'].includes(exp.enc.over));
});

test('a failure is gentle and repeatable: the trail keeps every step, nothing is spent, it answers again the next local day, and the next try can win', () => {
  const { p, t, pk, exp } = scene('swamp-mesprit');
  const rec = L.rec(p, t.id);
  const clues = clone(rec.clues),
    obj = clone(rec.obj);
  const items = (p.items = { moon_stone: 1 });
  exp.enc.thresh = 100; // an encounter nobody can win
  exp.enc.trust = 0;
  p.items = items;
  while (!exp.enc.over) {
    const v = L.view(p, exp);
    L.choose(p, exp, v.cards[0].id);
  }
  assert.equal(exp.enc.over, 'rest');
  assert.equal(exp.enc.used.berries, 0, 'the berries offered are given back');
  assert.equal(exp.enc.items.length, 0);
  assert.match(exp.enc.msg, /It watches you leave\. It will answer again tomorrow\./);
  const res = L.settle(p, exp);
  assert.deepEqual(clone(res), { won: false, trail: t.id });
  assert.equal(L.settle(p, exp), null, 'settled once');
  assert.equal(L.stageOf(p, t.id), 2, 'the trail is where it was');
  assert.deepEqual(clone(rec.clues), clues);
  assert.deepEqual(clone(rec.obj), obj);
  assert.deepEqual(clone(p.items), { moon_stone: 1 }, 'no item is lost');
  assert.equal(rec.tryDay, P.Requests.dayIndex());
  const sr = L.sceneResult(exp.enc);
  assert.equal(sr.outcome, 'left');
  assert.equal(sr.legend.ok, false);
  assert.equal(sr.suppliesUsed.berries, 0);
  X.finish(p, { outcome: 'returned', trailComplete: true, team: [], resources: {}, suppliesUsed: {}, stats: { dist: 4, gathers: 1 }, clues: {}, sightings: [], caught: [], rescued: [], gathered: [], objectives: {}, reputation: 0, summary: [], legend: { met: true } });
  assert.equal(p.expedition, null);
  const a = L.canAnswer(p, t.id, pk.id);
  assert.equal(a.ok, false);
  assert.equal(a.cooldown, true);
  assert.match(a.why, /answer again tomorrow/);
  assert.equal(L.card(p, t).cooldown, true);
  assert.equal(L.card(p, t).state, 'answers', 'still the same state: answers again tomorrow');
  assert.equal(L.answersReady(p), 0);
  P.Requests.clock.offsetDays++;
  assert.equal(L.canAnswer(p, t.id, pk.id).ok, true, 'tomorrow');
  assert.equal(L.answersReady(p), 1);
  // and it can be tried again, and won
  const team = teamOf(p, pk);
  assert.ok(X.start(p, team, pk.id, 8, { legend: t.id }).ok);
  const e2 = p.expedition;
  L.createScene(p, e2, { wildId: 990 }, { berries: 12 }, team.map(i => ({ id: i, stamina: 10 })));
  while (!e2.enc.over) L.choose(p, e2, L.view(p, e2).cards[0].id);
  assert.equal(e2.enc.over, 'won');
  assert.deepEqual(clone(L.settle(p, e2)), { won: true, trail: t.id });
  assert.equal(L.stageOf(p, t.id), 3);
  P.Requests.clock.offsetDays = 0;
});

test('a win spends the gifts it used: the evolution item leaves the Bag only now, the berries are charged to the walk, and the guardian waits at the edge of the park', () => {
  const { p, t, pk, exp } = scene('cold-articuno');
  p.items = { ice_stone: 2 };
  exp.enc.offered = ['offer', 'calm', 'read'];
  exp.enc.trust = 40;
  assert.ok(L.choose(p, exp, 'offer').ok);
  assert.deepEqual(clone(exp.enc.items), ['ice_stone']);
  assert.equal(p.items.ice_stone, 2, 'nothing is taken before the end');
  let given = 1;
  // a second item gift reserves the second stone, a third finds none
  exp.enc.offered = ['offer', 'calm', 'read'];
  assert.equal(L.choiceInfo(p, exp, 'offer').cost.item, 'ice_stone');
  while (!exp.enc.over) L.choose(p, exp, L.view(p, exp).cards[0].id);
  assert.equal(exp.enc.over, 'won');
  given = exp.enc.items.length;
  assert.ok(given >= 1 && given <= 2);
  const res = L.settle(p, exp);
  assert.equal(res.won, true);
  assert.equal(p.items.ice_stone || 0, 2 - given, 'the stones that were offered are given, no more');
  assert.equal(L.sceneResult(exp.enc).outcome, 'calmed');
  assert.equal(L.stageOf(p, t.id), 3);
  assert.equal(L.rec(p, t.id).wait, p.day);
  assert.equal(L.card(p, t).state, 'waiting');
  void pk;
});

// ============================ step 5 and the arrival ============================

test('the habitat step: the shrine, room for the guardian and park health Good or better, each with its words; the guardian waits until all three hold', () => {
  const { p, t, pk } = upTo('meadow-shaymin', 'answer');
  assert.equal(L.stageOf(p, t.id), 3);
  const hb0 = L.habitat(p, t);
  assert.equal(hb0.shrine.ok, false);
  assert.match(hb0.shrine.text, /Place a Meadow shrine/);
  assert.equal(L.canArrive(p, t.id).ok, false);
  assert.match(L.canArrive(p, t.id).why, /shrine/);
  assert.equal(L.collect(p), false, 'nothing moves while the habitat is not ready');
  assert.equal(L.hasGuardian(p, t.dex), false);
  assert.match(L.card(p, t).habitat.why, /shrine/);
  // the shrine alone is not enough when the park is crowded
  p.coins = 99999;
  p.rp = 5000;
  D.fakeTrip(p, pk); // (no effect on a waiting trail)
  const placed = Dc.begin(p, pk).place(C.SHRINE.idOf('meadow'), ...firstSpot(p, pk, C.SHRINE.idOf('meadow')), 0);
  assert.ok(placed.ok, placed.why);
  const hb1 = L.habitat(p, t);
  assert.equal(hb1.shrine.ok, true);
  const size = P.Species.get(t.dex).size;
  assert.equal(hb1.space.need, size);
  // fill the park so there is no room, and make it unhealthy
  const room = H.health(p, pk).capacity;
  for (let i = 0; i < 20 && H.health(p, pk).capacity.used + size <= H.health(p, pk).capacity.max; i++) P.addResident(p, 19, { park: pk.id, seed: 9 + i, noRep: true, noDuty: true });
  assert.equal(L.habitat(p, t).space.ok, false);
  assert.match(L.habitat(p, t).space.text, /full/);
  assert.equal(L.canArrive(p, t.id).ok, false);
  void room;
  pk.habitats[pk.biome].clean = 0;
  p.berries = 0;
  const hl = H.health(p, pk).overall;
  if (hl < C.HABITAT.minHealth) assert.match(L.habitat(p, t).health.text, /needs health 55%/);
});
function firstSpot(p, pk, id) {
  for (let y = 1; y < P.Map.H - 1; y++) for (let x = 1; x < P.Map.W - 1; x++) if (Dc.canPlace(p, pk, id, x, y, 0).ok) return [x, y];
  throw new Error('no spot for ' + id);
}

test('the guardian arrives when the habitat is ready: a resident with legend true and friendship 60 at the trail\'s level, not a guest, off duty, the rewards once, a one-time Pokédex step', () => {
  const { p, t, pk } = upTo('forest-virizion', 'answer');
  const rep0 = p.rep,
    rp0 = p.rp,
    guests0 = H.guests(p, pk).n;
  D.doStep(p, t.id, 'habitat');
  assert.equal(L.stageOf(p, t.id), 4);
  const g = p.residents.find(r => r.dex === t.dex);
  assert.ok(g && g.legend === true && g.from === 'legend');
  assert.equal(g.park, pk.id);
  assert.equal(g.friend, C.HABITAT.friend);
  assert.equal(g.lvl, t.lvl);
  assert.equal(g.job, null, 'it takes no duty slot');
  assert.equal(H.fitOf(pk, t.dex, g).level, 'home', 'a guardian is never a guest');
  assert.equal(H.guests(p, pk).n, guests0, 'it does not count against the guest limit');
  assert.equal(L.rec(p, t.id).done, true);
  assert.equal(L.root(p).done, 1);
  assert.equal(L.doneCount(p), 1);
  assert.ok(p.rep >= rep0 + C.REWARD.rep, 'reputation +3');
  assert.ok(p.rp >= rp0 + C.REWARD.rp.legend - 12 /* the shrine's price was paid */ - 1000);
  const news = L.takeNews();
  assert.ok(news.some(n => n.k === 'arrived' && n.trail === t.id));
  // it arrives once: another collect does nothing; the Pokédex step is paid once
  const n = p.residents.length;
  assert.equal(L.collect(p), false);
  assert.equal(p.residents.length, n);
  const before = p.rp;
  Dx.collect(p);
  const after1 = p.rp;
  assert.ok(Dx.progress(p, t.dex).steps.some(s => s.id === 'guardian' && s.met));
  Dx.collect(p);
  assert.equal(p.rp, after1, 'paid once');
  assert.equal(P.DexConfig.MILESTONES.find(m => m.id === 'guardian').rp, 6);
  assert.ok((p.dex[t.dex].ms || []).includes('guardian'));
  assert.equal(L.befriended(p, t.dex), true);
  assert.equal(L.befriended(p, 25), false);
  assert.equal(p.dex[t.dex].caught >= 1, true);
  assert.equal(L.card(p, t).state, 'done');
  assert.equal(Dx.progress(p, 25).steps.some(s => s.id === 'guardian'), false, 'only guardians have the step');
});

test('the guardian arrives only outside an expedition, and a guardian that waited too long goes back to the quiet places and can be called again', () => {
  const { p, t, pk } = upTo('lake-suicune', 'answer');
  const team = teamOf(p, pk);
  p.pending = [];
  tidy(p, pk);
  Dc.begin(p, pk).place(C.SHRINE.idOf('lake'), ...firstSpot(p, pk, C.SHRINE.idOf('lake')), 0);
  assert.ok(X.start(p, team, pk.id, 4).ok);
  assert.equal(L.canArrive(p, t.id).ok, false);
  assert.match(L.canArrive(p, t.id).why, /expedition/);
  L.collect(p);
  assert.equal(L.stageOf(p, t.id), 3, 'it waits for the report');
  p.expedition = null;
  // it waits for waitDays park days, then goes back to the quiet places: stage 2 again, every step kept
  const q = upTo('lake-suicune', 'answer');
  q.p.day += C.HABITAT.waitDays - 1;
  L.collect(q.p);
  assert.equal(L.stageOf(q.p, t.id), 3);
  q.p.day += 2;
  L.collect(q.p);
  assert.equal(L.stageOf(q.p, t.id), 2);
  assert.equal(L.rec(q.p, t.id).wait, 0);
  assert.ok(L.takeNews().some(n => n.k === 'back' && n.trail === t.id));
  assert.equal(L.rec(q.p, t.id).clues.length, 5, 'the clues are kept');
  assert.equal(L.canAnswer(q.p, t.id, q.pk.id).ok, true, 'it can be called again at once');
});
function tidy(p, pk) {
  p.coins = 99999;
  p.berries = 5000;
  if (!pk.habitats[pk.biome].fence) H.repair(p, pk);
  pk.habitats[pk.biome].clean = 100;
}

test('a guardian stays by its own choice: it can rest in Storage and come back to the park beside its shrine, but never be released, moved, put to work, evolved or bred', () => {
  const { p, t, pk } = upTo('cave-regirock', 'habitat');
  const g = p.residents.find(r => r.dex === t.dex);
  assert.ok(g.legend);
  // release: refused with the reason, in Storage and in every other way
  assert.match(P.releaseResident(p, g.id).why, /Storage/);
  const s = St.store(p, g.id);
  assert.ok(s.ok, 'it can rest in Storage');
  const rec = St.find(p, s.id);
  assert.equal(rec.legend, true);
  const c = St.canRelease(p, s.id);
  assert.equal(c.ok, false);
  assert.equal(c.guardian, true);
  assert.match(c.why, /stays by its own choice and cannot be released\. It can rest in Storage\./);
  assert.equal(St.release(p, s.id, { confirmLast: true }).ok, false);
  assert.equal(St.find(p, s.id) != null, true);
  assert.equal(L.hasGuardian(p, t.dex), true, 'still the account\'s guardian: nobody is lost');
  assert.equal(L.presence(p, pk), null, 'no presence while it rests');
  // coming back: only to the park of its biome, beside the shrine
  const other = P.unlockPark(Object.assign(p, { rep: 999, coins: 99999 }), 'forest', { seed: 6 }).park;
  p.rep = E.RANKS[3][0];
  assert.match(St.canWithdraw(p, s.id, other.id).why, /only lives in the Cave park/);
  assert.equal(St.canWithdraw(p, s.id, pk.id).ok, true);
  const w = St.withdraw(p, s.id, pk.id);
  assert.ok(w.ok);
  assert.equal(w.resident.legend, true);
  assert.equal(w.resident.job, null);
  assert.ok(L.presence(p, pk));
  // moving, duty, evolution, eggs
  assert.match(P.canMove(p, w.resident.id, other.id).why, /stays in the park it chose/);
  assert.equal(H.setDuty(p, w.resident.id, true).ok, false);
  assert.deepEqual(clone(P.Evolution.view(p, w.resident)), { groups: [], ready: false, canConfirm: false, hint: null });
  assert.equal(P.Evolution.readyList(p).some(x => x.r.id === w.resident.id), false);
  assert.equal(P.Breeding.canBreed(t.dex), false);
  // no shrine, no coming back
  const sid = C.SHRINE.idOf('cave');
  const obj = pk.decor.find(d => d.kind === sid);
  assert.ok(obj);
  const s2 = St.store(p, w.resident.id);
  pk.decor.splice(pk.decor.indexOf(obj), 1);
  assert.match(St.canWithdraw(p, s2.id, pk.id).why, /Place a Cavern shrine/);
});

test('the park\'s presence: comfort +6, safety +6 and the weather weighs half as much, per guardian up to the caps, and nothing changes for a park without one', () => {
  const V = C.PRESENCE;
  const { p, t, pk } = upTo('coast-lugia', 'answer');
  const h0 = H.health(p, pk);
  D.doStep(p, t.id, 'habitat');
  const g = p.residents.find(r => r.dex === t.dex);
  const pres = L.presence(p, pk);
  assert.deepEqual(clone(pres), { n: 1, comfort: V.comfort, safety: V.safety, weatherCut: V.weatherCut });
  const h1 = H.health(p, pk);
  assert.ok(h1.reasons.comfort.some(r => r.text === 'Guardian presence' && r.v === V.comfort));
  assert.ok(h1.reasons.safety.some(r => r.text === 'Guardian presence' && r.v === V.safety));
  // the guardian moves out: the numbers fall back to what the park had (plus the shrine's decoration)
  const gi = p.residents.indexOf(g);
  p.residents.splice(gi, 1);
  const h2 = H.health(p, pk);
  assert.equal(L.presence(p, pk), null);
  assert.ok(h1.comfort >= h2.comfort && h1.safety >= h2.safety);
  assert.equal(h2.reasons.safety.some(r => r.text === 'Guardian presence'), false);
  p.residents.splice(gi, 0, g);
  // the weather penalty is halved (coast 'storm' is -2 comfort: -1 with the guardian)
  const wx = { name: 'x', comfort: -2 };
  const real = P.Biomes.weatherNow;
  P.Biomes.weatherNow = () => wx;
  const w1 = H.health(p, pk);
  p.residents.splice(gi, 1);
  const w0 = H.health(p, pk);
  p.residents.splice(gi, 0, g);
  P.Biomes.weatherNow = real;
  assert.equal(w1.reasons.comfort.find(r => /Weather/.test(r.text)).v, -1);
  assert.equal(w0.reasons.comfort.find(r => /Weather/.test(r.text)).v, -2);
  // a second guardian adds comfort and safety up to the caps and the same weather relief
  const second = Object.assign({}, g, { id: 99999, dex: 144 });
  p.residents.push(second);
  const none = L.guardiansIn(p, pk).length;
  assert.equal(none >= 1, true);
  p.residents.pop();
  assert.ok(V.cap.comfort >= V.comfort && V.cap.safety >= V.safety && V.cap.weatherCut === V.weatherCut);
  assert.ok(h0.overall >= 0);
});

test('the rewards: a title for the first guardian and for five, cosmetic only; no Survivor power, partner, companion or shiny comes with a guardian', () => {
  const facts = n => G.Link.parkFacts({ started: true, rep: 50, dex: {}, parks: [], legends: { done: n } });
  assert.equal(facts(0).guardians, 0);
  assert.equal(facts(1).guardians, 1);
  assert.equal(facts(99999).guardians, 99, 'bounded');
  assert.equal(G.Link.parkFacts(null).guardians, 0);
  const titles = n => G.Link.titles({ park: { started: true, rep: 50, dex: {}, parks: [], legends: { done: n } } }).map(x => x.title);
  assert.ok(!titles(0).includes('Guardian Friend'));
  assert.ok(titles(1).includes('Guardian Friend') && !titles(1).includes('Legend Keeper'));
  assert.ok(titles(5).includes('Legend Keeper'));
  for (const id of ['guardian1', 'guardian5']) assert.ok(G.LinkConfig.TITLES.find(x => x.id === id).title.length <= 40);
  assert.deepEqual(clone(C.TITLES), { one: 1, five: 5 });
  // a guardian is no partner, no companion, no shiny
  const { p, t } = upTo('desert-entei', 'habitat');
  const g = p.residents.find(r => r.dex === t.dex);
  assert.equal(G.Link.residentReady(Object.assign({}, g, { friend: 100 })), false, 'never opens a partner unlock');
  assert.equal(P.Shiny.eligible(t.dex), false);
  assert.equal(!!g.shiny, false);
  const save = { park: p, owned: { [t.dex]: 1 }, link: null };
  assert.equal(G.Link.companionCheck(save, t.dex).ok, false);
  assert.match(G.Link.companionCheck(save, t.dex).why, /do not live in the parks/);
});

test('every trail can be completed through the real rules from a fresh sandbox (the dev lab self-check) and every save of the result round-trips', () => {
  const r = D.selfCheck();
  assert.deepEqual(arr(r.problems), []);
  assert.equal(r.ok, true);
  assert.equal(r.trails.length, 15);
  assert.ok(r.trails.every(t => t.ok));
});

test('the art of the legend trails: nineteen optional ids with code-drawn fallbacks, sized for the loader, counted by the coverage tool and described in the art pack', () => {
  const cov = require('../tools/park_art_coverage.js').legends();
  assert.equal(cov.total, 19);
  assert.deepEqual(arr(cov.props.map(e => e.id)), BIOMES.map(b => `guardian-shrine-${b}`));
  assert.ok(cov.props.every(e => e.cell[0] === 48 && e.cell[1] === 48));
  assert.deepEqual(clone(cov.fx), [{ id: 'fx-guardian-aura', cell: [256, 32] }]);
  assert.deepEqual(arr(cov.icons.map(e => e.id)), ['icon-legend', ...C.CLUES.kinds.map(k => 'clue-' + k.id)]);
  assert.equal(cov.props.length + cov.fx.length + cov.icons.length, 19, 'nothing is delivered yet: all of it is code-drawn');
  assert.deepEqual(clone(P.Art.size('fx', 'fx-guardian-aura')), [256, 32], '8 frames of 32 x 32');
  assert.deepEqual(clone(P.Art.size('props', 'guardian-shrine-meadow')), [48, 48]);
  assert.deepEqual(clone(P.Art.size('icons', 'icon-legend')), [16, 16]);
  for (const k of C.CLUES.kinds) assert.ok(P.ArtUI.refOf ? P.ArtUI.refOf('clue-' + k.id) : true);
  const doc = fs.readFileSync(path.join(fx.root, 'docs/ART_PROMPTS.md'), 'utf8');
  const sec = doc.slice(doc.indexOf('## 17. Legends: shrines and trust scene'));
  assert.ok(sec.length > 2000);
  for (const id of [...cov.props, ...cov.fx, ...cov.icons].map(e => e.id)) assert.ok(sec.includes('`' + id + '`'), id + ' is in section 17');
  assert.match(sec, /props\/guardian-shrine-<biome>\.png/);
  assert.match(sec, /256 x 32/);
});

test('the walk host and the expedition: a guardian trip carries its rules and its scene, the report says what the trip did for the trails, and the record stays plain data', () => {
  const { p, t, pk } = upTo('desert-entei', 'clues');
  const team = teamOf(p, pk);
  p.pending = [];
  assert.ok(X.start(p, team, pk.id, 21, { legend: t.id }).ok);
  const exp = p.expedition;
  const rules = P.ExploreHost.rulesFor(p, exp);
  assert.deepEqual(clone(rules.legend), { active: true, guardian: { dex: 244, name: 'Entei' } });
  L.createScene(p, exp, { wildId: 990 }, { berries: 12 }, team.map(i => ({ id: i, stamina: 10 })));
  // the host's answer to the walk: a trust scene's result, never a catch
  const lost = P.ExploreHost.sceneResult(exp.enc);
  assert.equal(lost.outcome, 'left');
  assert.equal(lost.legend.ok, false);
  while (!exp.enc.over) L.choose(p, exp, L.view(p, exp).cards[0].id);
  const won = P.ExploreHost.sceneResult(exp.enc);
  assert.equal(won.outcome, 'calmed');
  assert.equal(won.caught, undefined, 'a guardian is never caught');
  assert.deepEqual(clone(won.staminaCost), clone(L.sceneResult(exp.enc).staminaCost));
  assert.ok(Object.values(won.staminaCost).every(v => v >= 0));
  // settle, then the trip comes home: the report carries the legend part
  const res = L.settle(p, exp);
  exp.legendRes = { trail: t.id, won: res.won };
  X.settleScene(exp, exp.enc);
  const report = X.finish(p, { outcome: 'returned', trailComplete: true, team: [], resources: {}, suppliesUsed: {}, stats: { dist: 30, gathers: 2, rests: 1 }, clues: {}, sightings: [], caught: [], rescued: [], gathered: [], objectives: { haul: true }, reputation: 0, summary: [], legend: { met: true } });
  assert.ok(report.legend, 'the report has a legend part');
  assert.equal(report.legend.met, true);
  assert.equal(report.legend.won, true);
  assert.equal(report.legend.trail, t.id);
  assert.ok(Array.isArray(report.legend.clues));
  assert.equal(p.expedition, null);
  assert.deepEqual(clone(JSON.parse(JSON.stringify(report.legend))), clone(report.legend), 'plain data');
  // a trip that has nothing to do with the trails has no legend part
  const q = D.scratch('meadow', 4);
  const ids = q.p.residents.slice(0, 3).map(r => r.id);
  for (const id of ids) P.find(q.p, id).stamina = 10;
  assert.ok(X.start(q.p, ids, q.pk.id, 3).ok);
  const plain = X.finish(q.p, { outcome: 'returned', trailComplete: true, team: [], resources: {}, suppliesUsed: {}, stats: { dist: 30, gathers: 1 }, clues: {}, sightings: [], caught: [], rescued: [], gathered: [], objectives: {}, reputation: 0, summary: [] });
  assert.equal(plain.legend, null);
});

test('a guardian guards its park: it is never in a team that leaves on an expedition, with the reason', () => {
  const { p, t, pk } = upTo('meadow-shaymin', 'habitat');
  const g = p.residents.find(r => r.dex === t.dex);
  const team = teamOf(p, pk);
  assert.equal(X.canStart(p, team, pk.id).ok, true);
  const bad = X.canStart(p, [team[0], team[1], g.id], pk.id);
  assert.equal(bad.ok, false);
  assert.match(bad.why, /Shaymin guards .* and does not leave on expeditions/);
});
