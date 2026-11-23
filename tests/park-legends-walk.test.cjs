// The walk's side of the legend trails (design doc 9.3 and 5.6.13): the optional `rules.legend` hook of js/explore/. Without it the walk is
// byte for byte what it was (the same map, the same rolls, the same result); with it ONE calm guardian waits near the landmark with a marker,
// never leaves, touching it announces an encounter of kind 'legend', and the result says it was met. Headless, a vm with a minimal G.
//   node --test tests/park-legends-walk.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function boot() {
  const ctx = { console, Math, Date, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = ['js/core/util.js', 'js/data/pokedex.js', 'js/park/species-park.js', ...['config', 'rng', 'mapgen', 'status', 'traversal', 'supplies', 'hazards', 'camps', 'abilities', 'team', 'wild', 'objectives', 'session', 'markers'].map(f => `js/explore/${f}.js`)];
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  return vm.runInContext('G', ctx);
}
const G = boot();
const E = G.Explore,
  C = E.Config,
  MG = E.MapGen,
  TS = C.TS;
const J = x => JSON.parse(JSON.stringify(x));
const mk = (id, dex, role) => ({ id, dex, role, level: 8, friendship: 0, stamina: 10 });
const TEAM = () => [mk(1, 4, 'Battler'), mk(2, 16, 'Scout'), mk(3, 25, 'Charmer')];
const SUP = () => ({ berries: 5, medicine: 2, bait: 2, tools: 2, balls: 4 });
const DT = 1 / 30;
const idle = () => E.Team.idle();
function make(rules, o = {}) {
  const rec = { enc: [], fin: [] };
  const s = E.start({
    seed: o.seed || 1234,
    biome: o.biome || 'meadow',
    region: 'test',
    team: TEAM(),
    supplies: SUP(),
    rules,
    onEncounter: e => {
      rec.enc.push(e);
      if (o.auto) s.resolveEncounter({ outcome: o.auto });
    },
    onFinish: r => rec.fin.push(r)
  });
  return { s, rec };
}
const GUARD = (dex = 492, extra = {}) => ({ active: true, guardian: Object.assign({ dex, name: G.DEX_BY[dex].name }, extra) });
const run = (s, sec, input) => {
  for (let i = 0, n = Math.round(sec / DT); i < n; i++) s.update(DT, input || idle());
};
const put = (s, x, y) => {
  s.members.forEach((m, i) => {
    m.x = x + (i - 1) * 6;
    m.y = y + i * 3;
  });
  s.trail = [{ x: s.leader().x, y: s.leader().y }];
};
const hashMap = m => JSON.stringify([m.terr.join(''), m.obst.join(''), m.haz.join(''), m.sites, m.hidden, m.camps, m.spawns, m.obstacles, m.hazards, m.start, m.ret, m.landmark, m.injured, m.props.length]);
const guardian = s => s.wild.find(w => w.legend);

test('without the rule nothing changes: the same map, the same wild Pokémon, the same run and the same result, whatever "absent" looks like', () => {
  const variants = [{ weather: 'clear' }, { weather: 'clear', legend: undefined }, { weather: 'clear', legend: null }, { weather: 'clear', legend: { active: false, guardian: { dex: 492 } } }, { weather: 'clear', legend: {} }];
  const runs = variants.map(v => {
    const { s, rec } = make(v, { auto: 'left' });
    for (let i = 0; i < 900; i++) s.update(DT, E.Team.idle());
    s.retreat();
    return { map: hashMap(s.map), wild: J(s.wild).length, ser: JSON.stringify(Object.assign(J(s.serialize()), { rules: 0 })), res: JSON.stringify(rec.fin[0]), enc: rec.enc.length };
  });
  for (const r of runs.slice(1)) assert.deepEqual(r, runs[0]);
  assert.ok(!('legend' in JSON.parse(runs[0].res)), 'the result of an ordinary trip has no legend part');
  assert.ok(!JSON.stringify(runs[0].ser).includes('legendMet'));
  assert.equal(runs[0].wild, make({ weather: 'clear' }).s.map.spawns.length, 'one wild Pokémon per spawn of the map');
  // determinism: two runs of the same seed are identical, with and without the guardian
  for (const rules of [{ weather: 'clear' }, { weather: 'clear', legend: GUARD() }]) {
    const a = make(rules).s,
      b = make(rules).s;
    run(a, 20);
    run(b, 20);
    assert.deepEqual(J(a.serialize()), J(b.serialize()));
  }
});

test('with the rule the map is exactly the same and ONE guardian is added: calm, never observed, near the landmark but not on it, on a free floor tile', () => {
  const plain = make({ weather: 'clear' }).s;
  for (const biome of Object.keys(C.BIOMES)) {
    const a = make({ weather: 'clear' }, { biome, seed: 77 }).s,
      b = make({ weather: 'clear', legend: GUARD(645) }, { biome, seed: 77 }).s;
    assert.equal(hashMap(a.map), hashMap(b.map), biome + ': the map is untouched');
    assert.equal(b.wild.length, a.wild.length + 1);
    assert.deepEqual(J(b.wild.slice(0, a.wild.length)), J(a.wild), biome + ': every other wild Pokémon is what it was');
    const g = guardian(b);
    assert.ok(g && g.dex === 645 && g.temper === 'calm' && g.legend === true && g.id === E.Wild.LEGEND_ID && !g.rare && !g.gone);
    assert.equal(g.roam, 0);
    assert.equal(g.obs, -999, 'it is never a sighting');
    const tx = Math.floor(g.x / TS),
      ty = Math.floor(g.y / TS),
      i = ty * b.map.w + tx;
    assert.equal(b.map.terr[i], MG.FLOOR);
    assert.ok(!b.map.solid[i] && !b.map.obst[i] && !b.map.haz[i], 'a free tile');
    const lm = b.map.landmark || b.map.ret;
    const d = Math.hypot(tx - lm.tx, ty - lm.ty);
    assert.ok(d >= 2 && d <= 6.01, `${biome}: ${d.toFixed(1)} tiles from the landmark`);
    const again = make({ weather: 'clear', legend: GUARD(645) }, { biome, seed: 77 }).s;
    assert.deepEqual([guardian(again).x, guardian(again).y], [g.x, g.y], 'deterministic');
  }
  void plain;
  // a spot of the host's own is used when it is a free floor tile, else the landmark's neighbourhood
  const base = make({ weather: 'clear', legend: GUARD(645) }, { seed: 5 }).s;
  const g0 = guardian(base);
  const free = (() => {
    for (let y = 3; y < base.map.h - 3; y++) for (let x = 3; x < base.map.w - 3; x++) if (base.map.terr[y * base.map.w + x] === MG.FLOOR && !base.map.solid[y * base.map.w + x] && !base.map.obst[y * base.map.w + x] && !base.map.haz[y * base.map.w + x] && Math.hypot(x - g0.x / TS, y - g0.y / TS) > 10) return { tx: x, ty: y };
  })();
  const own = guardian(make({ weather: 'clear', legend: GUARD(645, { spot: free }) }, { seed: 5 }).s);
  assert.deepEqual([Math.floor(own.x / TS), Math.floor(own.y / TS)], [free.tx, free.ty]);
  const wall = guardian(make({ weather: 'clear', legend: GUARD(645, { spot: { tx: 0, ty: 0 } }) }, { seed: 5 }).s);
  assert.deepEqual([wall.x, wall.y], [g0.x, g0.y], 'a spot in the wall is ignored');
  // a rule with an unknown species places nothing
  assert.equal(guardian(make({ weather: 'clear', legend: { active: true, guardian: { dex: 99999 } } }).s), undefined);
});

test('the guardian never leaves: it does not flee, chase or follow bait while the team sprints around it, and it faces the team when it is near', () => {
  const { s } = make({ weather: 'clear', legend: GUARD() }, { seed: 9 });
  const g = guardian(s);
  const home = [g.hx, g.hy];
  s.baits.push({ id: 1, x: g.x + 30, y: g.y, until: 1e9 });
  put(s, g.x - 6 * TS, g.y);
  s.sprintOn = true;
  s.sprinting = true;
  for (let i = 0; i < 300; i++) {
    // keep the team near without touching: it paces back and forth at six tiles
    put(s, g.x - 6 * TS, g.y + (i % 40) * 2);
    E.Wild.step(s, g, DT);
  }
  assert.deepEqual([g.x, g.y], home);
  assert.equal(g.gone, false);
  assert.equal(g.state, 'wander');
  const near = E.Wild.nearest(s, g).m;
  const want = Math.atan2(near.y - g.y, near.x - g.x);
  assert.ok(Math.abs(Math.atan2(Math.sin(g.face - want), Math.cos(g.face - want))) < 0.01, 'it faces the team');
});

test('touching the guardian announces an encounter of kind legend (no approaches), resolving it sets legendMet and the result says so; it is never caught and never comes back', () => {
  const { s, rec } = make({ weather: 'clear', legend: GUARD(492) }, { seed: 31 });
  const g = guardian(s);
  put(s, g.x - 3 * TS, g.y);
  s.update(DT, idle());
  assert.equal(rec.enc.length, 0, 'three tiles away: no contact yet');
  put(s, g.x - 0.4 * TS, g.y);
  s.update(DT, idle());
  assert.equal(rec.enc.length, 1);
  const e = rec.enc[0];
  assert.equal(e.legend, true);
  assert.equal(e.kind, 'legend');
  assert.equal(e.dex, 492);
  assert.equal(e.wildId, E.Wild.LEGEND_ID);
  assert.deepEqual(J(e.approachOptions), []);
  assert.equal(s.mode, 'encounter');
  // a reload during the scene announces it again
  const again = E.resume(J(s.serialize()), { onEncounter: x => rec.enc.push(x), onFinish: () => {} });
  assert.equal(rec.enc.length, 2);
  assert.equal(rec.enc[1].legend, true);
  assert.equal(again.mode, 'encounter');
  s.resolveEncounter({ outcome: 'calmed', suppliesUsed: { berries: 2 }, staminaCost: { 1: 1 }, legend: { ok: true } });
  assert.equal(s.mode, 'explore');
  assert.equal(s.legendMet, true);
  assert.equal(g.gone, false, 'it is not caught and does not leave');
  assert.equal(s.caught.length, 0);
  assert.ok(g.cool > s.t + 1e6, 'it keeps its distance for the rest of the trip');
  assert.equal(s.supplies.berries, 3, 'the berries it was given are spent');
  assert.equal(s.leader().stamina, 9, 'the stamina of the scene goes back to the walk');
  assert.equal(s.sightings.includes(492), true);
  run(s, 3);
  assert.equal(rec.enc.length, 2, 'it does not ask again');
  s.retreat();
  assert.deepEqual(J(rec.fin[0].legend), { met: true });
  // a team that backs away: also met, the guardian still there
  const b = make({ weather: 'clear', legend: GUARD(492) }, { seed: 31 });
  const gb = guardian(b.s);
  put(b.s, gb.x - 0.4 * TS, gb.y);
  b.s.update(DT, idle());
  b.s.resolveEncounter({ outcome: 'left', legend: { ok: false } });
  assert.equal(b.s.legendMet, true);
  assert.ok(b.s.log.some(l => /watches you leave/.test(l.text)));
  b.s.retreat();
  assert.deepEqual(J(b.rec.fin[0].legend), { met: true });
  // a trip that never met it reports legend: { met: false }
  const c = make({ weather: 'clear', legend: GUARD(492) }, { seed: 31 });
  c.s.retreat();
  assert.deepEqual(J(c.rec.fin[0].legend), { met: false });
});

test('the run saves and resumes with the guardian and legendMet, and the interact prompt names it', () => {
  const { s } = make({ weather: 'clear', legend: GUARD(644) }, { seed: 12 });
  const g = guardian(s);
  put(s, g.x - 1.5 * TS, g.y);
  s.computeFocus();
  assert.match(s.focus.label, /Meet the guardian Zekrom/);
  const data = J(s.serialize());
  assert.ok(data.wild.some(w => w.legend));
  assert.ok(!('legendMet' in data));
  s.legendMet = true;
  const data2 = J(s.serialize());
  assert.equal(data2.legendMet, true);
  const r = E.resume(data2, { onEncounter() {}, onFinish() {} });
  assert.equal(r.legendMet, true);
  assert.ok(guardian(r));
  assert.deepEqual(J(r.serialize()), J(data2));
});

test('markers: the guardian is on the compass until the team meets it, with the crown as its label mark and code-drawn fallback', () => {
  const MK = E.Markers;
  const { s } = make({ weather: 'clear', legend: GUARD(644) }, { seed: 12 });
  assert.equal(MK.legendMark(s), true);
  const out = [];
  const n = MK.compassTargets(s, out);
  assert.ok(out.slice(0, n).some(t => t.id === 'legend'), 'on the compass');
  const g = guardian(s);
  const t = out.find(x => x.id === 'legend');
  assert.ok(Math.abs(t.x - g.x) < 1 && Math.abs(t.y - g.y) < 1);
  s.legendMet = true;
  assert.equal(MK.legendMark(s), false);
  const out2 = [];
  const m2 = MK.compassTargets(s, out2);
  assert.ok(!out2.slice(0, m2).some(x => x.id === 'legend'), 'gone from the compass once it was met');
  assert.equal(C.MARKERS.art.legend, 'icon-legend');
  assert.ok(C.MARKERS.size.legend > 0 && C.MARKERS.bob.legend && C.MARKERS.pulse.legend);
  const calls = [];
  const ctx = new Proxy({ calls }, { get: (t2, k) => (k in t2 ? t2[k] : (...a) => (calls.push([k, ...a]), undefined)), set: (t2, k, v) => ((t2[k] = v), true) });
  C.setArt(null);
  assert.equal(MK.icon(ctx, 'legend', 20, 20, 30, false), false);
  assert.ok(calls.length >= 5 && !calls.some(c => c[0] === 'drawImage'), 'drawn in code');
  // without the rule there is no legend mark at all
  const plain = make({ weather: 'clear' }).s;
  assert.equal(MK.legendMark(plain), false);
  const o3 = [];
  const n3 = MK.compassTargets(plain, o3);
  assert.ok(!o3.slice(0, n3).some(x => x.id === 'legend'));
});
