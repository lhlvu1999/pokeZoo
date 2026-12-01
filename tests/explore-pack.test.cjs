// Pack leaders (feature program F-GRP: explore/config.js GROUPS, wild.js create / followStep / resolve) and the walk's time of day (F-TOD: rules.tod).
// Same headless setup as explore.test.cjs.
//   node --test tests/explore-pack.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

function boot() {
  const ctx = { console, Math, Date, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = [
    "js/core/util.js",
    "js/data/pokedex.js",
    "js/park/species-park.js",
    ...["config", "rng", "mapgen", "status", "traversal", "supplies", "hazards", "camps", "abilities", "team", "wild", "objectives", "session"].map((f) => `js/explore/${f}.js`),
  ];
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  return vm.runInContext("G", ctx);
}
const G = boot();
const E = G.Explore,
  C = E.Config,
  MG = E.MapGen,
  TS = C.TS;
const BIOMES = Object.keys(C.BIOMES);

// ---------------- helpers ----------------
const mk = (id, dex, role, o = {}) => Object.assign({ id, dex, role, level: 8, friendship: 0, stamina: 10 }, o);
// Charmander (fire) Battler, Pidgey (normal/flying) Scout, Pikachu (electric) Charmer.
const TEAM = () => [mk(1, 4, "Battler"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")];
const SUP = () => ({ berries: 5, medicine: 2, bait: 2, tools: 2, balls: 4 });
const idle = () => E.Team.idle();
const inp = (o) => Object.assign(idle(), o);

/** A session with recorders. autoResolve: resolves every encounter at once with that outcome. */
function make(o = {}) {
  const rec = { enc: [], fin: [] };
  const s = E.start({
    seed: o.seed || 1234,
    biome: o.biome || "meadow",
    region: "test",
    team: o.team || TEAM(),
    supplies: o.supplies || SUP(),
    rules: o.rules || { weather: "clear" },
    onEncounter: (e) => {
      rec.enc.push(e);
      if (o.autoResolve) s.resolveEncounter({ outcome: o.autoResolve });
    },
    onFinish: (r) => rec.fin.push(r),
  });
  return { s, rec };
}
/** Turns the map into an empty open field (only for rule tests) and parks the team in the middle. */
function arena(s, opts = {}) {
  const m = s.map;
  m.terr.fill(MG.FLOOR);
  m.obst.fill(0);
  m.solid.fill(0);
  m.haz.fill(0);
  m.hazards.length = 0;
  m.props.length = 0;
  m.obstacles.length = 0;
  if (!opts.keepStuff) {
    m.sites.length = 0;
    m.hidden.length = 0;
    m.camps.length = 0;
    s.campUses = [];
    s.wild = [];
    m.spawns.length = 0;
    m.landmark = null;
    m.injured = null;
    s.obj = E.Objectives.create(m);
  }
  s.weather.id = "clear";
  put(s, 40, 40);
  return s;
}
function put(s, tx, ty) {
  s.members.forEach((mb, i) => {
    mb.x = (tx + 0.5) * TS + (i - 1) * 6;
    mb.y = (ty + 0.5) * TS + i * 3;
  });
  s.trail = [{ x: s.leader().x, y: s.leader().y }];
}
const J = (x) => JSON.parse(JSON.stringify(x)); // plain copy (the vm has its own Array/Object)
const DT = 1 / 30;
function run(s, sec, input) {
  const n = Math.round(sec / DT);
  for (let i = 0; i < n; i++) s.update(DT, typeof input === "function" ? input(i) : input || idle());
}
const addWild = (s, o) => {
  const w = E.Wild.create({ seed: 1, spawns: [Object.assign({ id: s.wild.length, dex: 133, temper: "timid", tx: 46, ty: 40, roam: 0, rare: false, guard: -1 }, o)] })[0];
  w.st = 1e9;
  w.tx = w.hx; // frozen in place until it reacts
  w.ty = w.hy;
  w.face = o.face != null ? o.face : Math.PI; // facing west: toward a team standing to its west
  s.wild.push(w);
  return w;
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / TS;
const tilePx = (t) => (t + 0.5) * TS;
const hashMap = (m) => JSON.stringify([m.terr.join(""), m.obst.join(""), m.haz.join(""), m.sites, m.hidden, m.camps, m.spawns, m.obstacles, m.hazards, m.pockets.map((p) => [p.cx, p.cy, p.obstacle]), m.start, m.ret, m.landmark, m.injured, m.props.length]);


const leaderAt = (s, o = {}) => {
  const w = E.Wild.create({ seed: 1, spawns: [Object.assign({ id: 3, dex: 625, temper: "aggressive", tx: 46, ty: 40, roam: 0, rare: false, guard: -1 }, o)] }, { groups: true });
  for (const x of w) {
    x.st = 1e9;
    x.tx = x.hx;
    x.ty = x.hy;
    s.wild.push(x);
  }
  return w;
};
const leaders = () => Object.keys(C.GROUPS).map(Number);

test("pack config: four leader species, each with two followers, all real Pokémon", () => {
  assert.deepEqual(J(Object.fromEntries(Object.entries(C.GROUPS).map(([k, v]) => [k, [v.follow, v.n]]))), { 22: [21, 2], 57: [56, 2], 229: [228, 2], 625: [624, 2] });
  for (const d of leaders()) {
    assert.ok(G.DEX_BY[d] && G.DEX_BY[C.GROUPS[d].follow], "dex " + d);
    assert.notEqual(d, C.GROUPS[d].follow);
  }
  assert.deepEqual(J(C.PACK), { gap: 1.1, side: 0.9, near: 0.35 });
});

test("a leader gets its followers only when the host asks (rules.groups); nothing else changes without it", () => {
  const spawn = { id: 3, dex: 625, temper: "aggressive", tx: 46, ty: 40, roam: 0, rare: false, guard: -1 };
  const plain = E.Wild.create({ seed: 1, spawns: [spawn] }, {});
  assert.equal(plain.length, 1);
  assert.equal(plain[0].pack, undefined);
  const withPack = E.Wild.create({ seed: 1, spawns: [spawn] }, { groups: true });
  assert.equal(withPack.length, 3);
  const [lead, a, b] = withPack;
  assert.equal(lead.pack, 2);
  assert.equal(lead.packDex, 624);
  for (const f of [a, b]) {
    assert.equal(f.follow, 3);
    assert.equal(f.dex, 624);
    assert.ok(f.id >= 100 && f.id < E.Wild.LEGEND_ID, "ids above the spawns and below the guardian");
    assert.equal(f.obs, -999, "never a sighting of its own");
  }
  assert.notEqual(a.id, b.id);
  assert.deepEqual(J(E.Wild.create({ seed: 1, spawns: [spawn] }, { groups: true })), J(withPack), "deterministic");
  const other = E.Wild.create({ seed: 1, spawns: [Object.assign({}, spawn, { dex: 25 })] }, { groups: true });
  assert.equal(other.length, 1, "a species that leads nothing has no pack");
});

test("followers walk in formation behind the leader and are never met on their own", () => {
  const { s, rec } = make();
  arena(s);
  const [lead, a, b] = leaderAt(s, { tx: 60, ty: 40 });
  lead.face = 0; // facing east
  lead.moving = true;
  lead.x += 6 * TS;
  lead.hx = lead.x;
  lead.hy = lead.y;
  put(s, 40, 40);
  run(s, 8);
  for (const f of [a, b]) {
    const slot = { x: lead.x - Math.cos(lead.face) * C.PACK.gap * TS - Math.sin(lead.face) * f.slot * TS, y: lead.y - Math.sin(lead.face) * C.PACK.gap * TS + Math.cos(lead.face) * f.slot * TS };
    assert.ok(Math.hypot(f.x - slot.x, f.y - slot.y) <= C.PACK.near * TS * 1.5 + 2, "in its place");
    assert.ok(Math.hypot(f.x - lead.x, f.y - lead.y) < 3 * TS, "close to the leader");
  }
  assert.ok(a.y !== b.y || a.x !== b.x, "side by side, not stacked");
  // put the team next to a follower, leader far away: nothing starts
  const t = rec.enc.length;
  put(s, Math.floor(a.x / TS), Math.floor(a.y / TS));
  run(s, 1);
  assert.equal(rec.enc.length >= t && rec.enc.filter((e) => e.group === undefined && e.dex === 624).length, 0, "no encounter with a follower");
  assert.ok(!E.Wild.active(s).some((w) => w.follow));
});

test("meeting the leader: the encounter says what it leads; catching it scatters the pack and notes the followers as sightings", () => {
  const { s, rec } = make();
  arena(s);
  const [lead, a, b] = leaderAt(s);
  lead.state = "wander";
  put(s, 44, 40);
  run(s, 3);
  assert.equal(rec.enc.length, 1, "one encounter");
  const e = rec.enc[0];
  assert.equal(e.dex, 625);
  assert.deepEqual(J(e.group), { dex: 624, name: G.DEX_BY[624].name, n: 2 });
  s.resolveEncounter({ outcome: "caught", caught: { dex: 625, lvl: 5, method: "battle" } });
  assert.ok(lead.gone && a.gone && b.gone, "the pack scatters");
  assert.ok(s.sightings.includes(624), "the Pawniard were seen with it");
  assert.ok(s.log.some((l) => /pack scatter/.test(l.text || l.msg || JSON.stringify(l))));
});

test("backing away leaves the pack with its leader; a plain wild Pokémon has no group in its payload", () => {
  const { s, rec } = make();
  arena(s);
  const [lead, a, b] = leaderAt(s);
  put(s, 44, 40);
  run(s, 3);
  s.resolveEncounter({ outcome: "left" });
  assert.ok(!lead.gone && !a.gone && !b.gone);
  const { s: s2, rec: rec2 } = make();
  arena(s2);
  addWild(s2, { dex: 19, temper: "calm", tx: 44, ty: 40 });
  put(s2, 43, 40);
  run(s2, 2);
  assert.ok(rec2.enc.length >= 1);
  assert.equal(rec2.enc[0].group, undefined);
});

test("a saved walk with a pack resumes with the same pack and plays on identically", () => {
  const { s } = make();
  arena(s);
  leaderAt(s);
  run(s, 2);
  const d = J(s.serialize());
  const a = E.resume(J(d), { onEncounter() {}, onFinish() {} });
  const b = E.resume(J(d), { onEncounter() {}, onFinish() {} });
  assert.equal(a.wild.filter((w) => w.follow).length, 2);
  run(a, 4);
  run(b, 4);
  assert.deepEqual(J(a.wild), J(b.wild));
});

test("time of day: rules.tod names the walk's hour (dusk, night); nothing without it; the start message says it", () => {
  assert.deepEqual(Object.keys(C.TOD), ["day", "dusk", "night"]);
  for (const k of ["dusk", "night"]) assert.ok(C.TOD[k].tint && C.TOD[k].edge, k);
  const plain = make().s;
  assert.equal(plain.todName(), "");
  assert.ok(!/Night|Dusk/.test(plain.log.map((l) => l.text || l.msg || "").join(" ")));
  const night = make({ rules: { weather: "clear", tod: "night" } }).s;
  assert.equal(night.todName(), "Night");
  assert.ok(night.log.some((l) => /Night\./.test(l.text || l.msg || "")));
  assert.equal(make({ rules: { weather: "clear", tod: "day" } }).s.todName(), "Day");
  assert.equal(make({ rules: { weather: "clear", tod: "bogus" } }).s.todName(), "");
  const same = (x) => J({ map: hashMap(x.map), wild: x.wild });
  assert.deepEqual(same(night), same(plain), "the time of day changes the look only: same map, same Pokémon");
});
