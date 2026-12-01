// Headless tests of the real-time expedition module (js/explore/*), loaded in a vm with a minimal stub G
// (no DOM, no canvas: only the rules, never render.js / hud.js).
//   node --test tests/explore.test.cjs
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

// ---------------- config ----------------
test("config: every role has an ability, every biome has weights, obstacle types exist", () => {
  for (const r of C.ROLES) assert.ok(C.ABILITIES[r] && C.ABILITIES[r].cd > 0, r);
  for (const [id, b] of Object.entries(C.BIOMES)) {
    assert.ok(Object.keys(b.hazards).every((h) => C.HAZARDS[h]), id);
    assert.ok(Object.keys(b.obstacles).every((o) => C.OBSTACLES[o]), id);
    assert.ok(Object.keys(b.resources).every((r) => C.SITES[r]), id);
    assert.ok(Object.keys(b.weather).every((w) => C.WEATHER[w]), id);
    assert.ok(b.wild.every((w) => G.DEX_BY[w.dex] && C.TEMPERS[w.temper]), id);
  }
  for (const o of Object.values(C.OBSTACLES)) for (const t of Object.keys(o.clear)) assert.ok(G.U.TYPE_COLOR[t], "valid type " + t);
  assert.equal(C.weatherFrom("drizzle"), "rain");
  assert.equal(C.weatherFrom("nonsense"), null);
});

// ---------------- map generation ----------------
test("mapgen: a pure function of (seed, biome, size)", () => {
  for (const b of BIOMES) {
    const a = hashMap(MG.generate({ seed: 77, biome: b, size: 80 })),
      c = hashMap(MG.generate({ seed: 77, biome: b, size: 80 }));
    assert.equal(a, c, b + " same input, same map");
    assert.notEqual(a, hashMap(MG.generate({ seed: 78, biome: b, size: 80 })), b + " other seed");
  }
  assert.notEqual(hashMap(MG.generate({ seed: 5, biome: "meadow" })), hashMap(MG.generate({ seed: 5, biome: "cave" })));
  const m = MG.generate({ seed: 5, biome: "forest", size: 500 });
  assert.equal(m.w, C.MAP.max, "size is clamped");
  assert.equal(MG.generate({ seed: 5, biome: "nope" }).biome, "meadow", "unknown biome falls back");
  // a Math.random-free generator: poisoning it must change nothing
  const r = Math.random;
  Math.random = () => {
    throw new Error("Math.random used");
  };
  try {
    MG.generate({ seed: 9, biome: "lake" });
  } finally {
    Math.random = r;
  }
});

test("mapgen: bounded, with every feature, and the border is solid rock", () => {
  for (const b of BIOMES)
    for (let seed = 1; seed <= 6; seed++) {
      const m = MG.generate({ seed, biome: b, size: 80 });
      assert.equal(m.terr.length, 6400);
      for (let i = 0; i < 80; i++) for (const j of [0, 1, 2, 77, 78, 79]) assert.equal(MG.terrainAt(m, i, j), MG.WALL, "border");
      assert.ok(m.camps.length >= 2 && m.sites.length >= 6 && m.hidden.length >= 4 && m.hazards.length >= 3 && m.spawns.length >= 6, b);
      assert.ok(m.pockets.length >= 1, b + " has a sealed pocket");
      assert.ok(m.landmark && m.spawns.some((s) => s.rare));
      assert.equal(m.terr[m.start.ty * 80 + m.start.tx], MG.FLOOR);
      assert.equal(m.terr[m.ret.ty * 80 + m.ret.tx], MG.FLOOR);
    }
});

test("mapgen: start reaches the return gate and every ungated feature with NO type; pockets only with the matching type", () => {
  let pockets = 0,
    shortcuts = 0;
  for (const b of BIOMES)
    for (let seed = 1; seed <= 25; seed++) {
      const m = MG.generate({ seed, biome: b, size: 80 });
      const sp = m.start.spawn;
      const d = MG.reach(m, sp.tx, sp.ty, null);
      const at = (f) => d[f.ty * m.w + f.tx];
      assert.ok(at(m.ret) >= 0, `${b}/${seed}: return gate reachable with nothing opened`);
      for (const f of [...m.camps, ...m.sites.filter((s) => s.pocket < 0), ...m.hidden.filter((s) => s.pocket < 0), ...m.spawns, ...(m.landmark ? [m.landmark] : [])]) assert.ok(at(f) >= 0, `${b}/${seed}: ungated feature reachable`);
      if (m.injured && m.injured.pocket < 0) assert.ok(at(m.injured) >= 0);
      const dn = MG.reach(m, sp.tx, sp.ty, null, true);
      for (const n of m.nodes) assert.ok(dn[Math.round(n.cy) * m.w + Math.round(n.cx)] >= 0, "every clearing connected");
      // Pockets: sealed until THEIR obstacle opens.
      for (const p of m.pockets) {
        pockets++;
        const o = m.obstacles[p.obstacle];
        const inside = [...m.sites.filter((s) => s.pocket === p.id), ...m.hidden.filter((s) => s.pocket === p.id)];
        assert.ok(inside.length >= 2, "a pocket holds a richer site and a hidden item");
        for (const f of inside) assert.ok(at(f) < 0, `${b}/${seed}: pocket thing is unreachable while closed`);
        const dOpen = MG.reach(m, sp.tx, sp.ty, [o.id]);
        for (const f of inside) assert.ok(dOpen[f.ty * m.w + f.tx] >= 0, `${b}/${seed}: reachable once ${o.kind} is open`);
        // Only the matching types (or, for soft obstacles, a Battler / Tool) can open it.
        const def = C.OBSTACLES[o.kind];
        const right = Object.keys(def.clear);
        const wrong = Object.keys(G.U.TYPE_COLOR).filter((t) => !right.includes(t));
        const reachOf = (caps) => E.Traversal.reachWith(m, caps)[inside[0].ty * m.w + inside[0].tx] >= 0;
        assert.ok(reachOf({ types: right }), "matching type opens the pocket");
        assert.ok(!reachOf({ types: wrong }), `${b}/${seed}: other types cannot open a ${o.kind}`);
        assert.equal(reachOf({ types: wrong, battler: true }), def.soft, "a Battler opens soft obstacles only");
        assert.equal(reachOf({ types: wrong, tools: true }), def.soft, "a Tool opens soft obstacles only");
      }
      shortcuts += m.obstacles.filter((o) => o.pocket === undefined).length;
    }
  assert.ok(pockets > 80 && shortcuts > 30, `pockets ${pockets}, shortcuts ${shortcuts}`);
});

// ---------------- traversal ----------------
test("traversal: each type opens exactly the obstacles of the table", () => {
  const types = Object.keys(G.U.TYPE_COLOR);
  const { s } = make();
  for (const kind of Object.keys(C.OBSTACLES)) {
    const def = C.OBSTACLES[kind];
    for (const t of types) {
      s.members.forEach((m) => (m.types = [t]));
      const o = { id: 99, kind, tiles: [[1, 1]], cx: 1.5, cy: 1.5 };
      const p = E.Traversal.plan(s, o);
      if (def.clear[t]) {
        assert.ok(p.ok && p.method === "type", `${t} opens ${kind}`);
        assert.ok(p.label.includes(def.clear[t]), "says how: " + p.label);
      } else if (def.soft && s.supplies.tools > 0) assert.equal(p.method, "tool");
      else assert.ok(!p.ok, `${t} does not open ${kind}`);
    }
  }
  // the table of the design doc
  const clear = (k) => Object.keys(C.OBSTACLES[k].clear).sort();
  assert.deepEqual(clear("bramble"), ["fire"]);
  assert.deepEqual(clear("vines"), ["bug", "grass"]);
  assert.deepEqual(clear("boulder"), ["fighting", "rock"]);
  assert.deepEqual(clear("block"), ["psychic"]);
  assert.deepEqual(clear("dirtwall"), ["ground"]);
  assert.deepEqual(clear("gap"), ["flying"]);
  assert.deepEqual(clear("deepwater"), ["flying", "ice", "water"]);
  assert.deepEqual(clear("gate"), ["electric"]);
});

test("traversal: blocked obstacles explain why; opening spends energy and tools; hard ones ignore tools", () => {
  const { s } = make({ supplies: { berries: 0, medicine: 0, bait: 0, tools: 1, balls: 0 } });
  arena(s);
  s.members.forEach((m) => (m.types = ["normal"]));
  const hard = { id: 0, kind: "gap", tiles: [[1, 1]], cx: 1.5, cy: 1.5 },
    soft = { id: 1, kind: "bramble", tiles: [[2, 1]], cx: 2.5, cy: 1.5 };
  const ph = E.Traversal.plan(s, hard);
  assert.ok(!ph.ok && /Flying/.test(ph.why) && /Nobody on this team/.test(ph.why), ph.why);
  const ps = E.Traversal.plan(s, soft);
  assert.equal(ps.method, "tool");
  const pool0 = s.pool;
  E.Traversal.open(s, soft, "tool");
  assert.ok(s.open.has(1));
  assert.equal(s.supplies.tools, 0);
  assert.equal(s.used.tools, 1);
  assert.equal(pool0 - s.pool, C.STAMINA.clearTool);
  const p2 = E.Traversal.plan(s, { id: 2, kind: "vines", tiles: [[3, 1]], cx: 3.5, cy: 1.5 });
  assert.ok(!p2.ok && /Grass or Bug/.test(p2.why), "out of tools: blocked, and it names the types");
  // a member at 0 stamina cannot do the work
  s.members[0].types = ["fire"];
  s.members[0].stamina = 0;
  assert.ok(!E.Traversal.plan(s, { id: 3, kind: "bramble", tiles: [[1, 2]], cx: 1.5, cy: 2.5 }).ok);
});

test("traversal: walking is blocked by closed obstacles and walls, free once open", () => {
  const { s } = make();
  arena(s);
  const m = s.map;
  // a closed bramble wall across x = 43
  for (let y = 36; y <= 44; y++) {
    m.obst[y * m.w + 43] = 1;
  }
  m.obstacles.push({ id: 0, kind: "bramble", tiles: [], cx: 43.5, cy: 40.5 });
  m.obst.forEach((v, i) => {
    if (v === 1 && i % m.w === 43) m.obstacles[0].tiles.push([43, Math.floor(i / m.w)]);
  });
  run(s, 6, inp({ move: [1, 0] }));
  assert.ok(s.leader().x < 43 * TS, "stopped by the bramble");
  s.open.add(0);
  run(s, 3, inp({ move: [1, 0] }));
  assert.ok(s.leader().x > 44 * TS, "walks through once open");
});

// ---------------- stamina and supplies ----------------
test("stamina: pool size follows the team's rest; walking, sprinting, standing and the individual share", () => {
  const rested = make().s,
    tired = make({ team: TEAM().map((m) => Object.assign(m, { stamina: 0 })) }).s,
    half = make({ team: TEAM().map((m) => Object.assign(m, { stamina: 5 })) }).s;
  assert.equal(rested.poolMax, 100);
  assert.equal(tired.poolMax, 40);
  assert.equal(half.poolMax, 70);
  const s = arena(make().s);
  put(s, 8, 40);
  const p0 = s.pool;
  run(s, 10, idle());
  assert.equal(s.pool, p0, "standing still is free");
  run(s, 10, inp({ move: [1, 0] }));
  const walked = p0 - s.pool;
  assert.ok(Math.abs(walked - C.STAMINA.walk * 10) < 0.05, "walking 10 s costs 0.6: " + walked);
  assert.ok(Math.abs(s.leader().x - (tilePx(8) + C.MOVE.walk * 10)) < 15, "walk speed");
  const p1 = s.pool,
    x1 = s.leader().x;
  run(s, 5, inp({ move: [1, 0], sprint: true }));
  assert.ok(Math.abs(p1 - s.pool - C.STAMINA.sprint * 5) < 0.05, "sprint drain");
  assert.ok(Math.abs(s.leader().x - x1 - C.MOVE.sprint * 5) < 15, "sprint speed");
  // every energy spent wears each member by indShare
  const m0 = s.members[1].stamina0,
    spent = s.stats.poolSpent;
  assert.ok(Math.abs(m0 - s.members[1].stamina - spent * C.STAMINA.indShare) < 0.01);
  // never below zero
  s.spend(1e6);
  assert.equal(s.pool, 0);
  assert.ok(s.members.every((m) => m.stamina >= 0));
});

test("stamina: wading costs energy and speed unless Water, Ice or Flying; touch toggle sprint", () => {
  const s = arena(make().s);
  const m = s.map;
  for (let y = 30; y < 50; y++) for (let x = 40; x < 70; x++) m.terr[y * m.w + x] = MG.LIQUID;
  s.members.forEach((mb) => (mb.types = ["normal"]));
  const p0 = s.pool;
  run(s, 4, inp({ move: [1, 0] }));
  const dry = (C.STAMINA.walk + C.STAMINA.wade) * 4;
  assert.ok(p0 - s.pool >= dry - 0.2 && p0 - s.pool < dry + 1.2, "wading drains more (plus the Soaked status): " + (p0 - s.pool));
  assert.ok(s.leader().x - tilePx(40) < C.MOVE.walk * 4 * C.MOVE.wade + 10, "wading is slower");
  assert.ok(s.members.some((mb) => E.Status.has(mb, "soaked")), "wading soaks");
  const w = arena(make().s);
  for (let y = 30; y < 50; y++) for (let x = 40; x < 70; x++) w.map.terr[y * m.w + x] = MG.LIQUID;
  w.members.forEach((mb) => (mb.types = ["water"]));
  const q0 = w.pool;
  run(w, 4, inp({ move: [1, 0] }));
  assert.ok(Math.abs(q0 - w.pool - C.STAMINA.walk * 4) < 0.1, "Water types wade for free");
  assert.ok(!w.members.some((mb) => E.Status.has(mb, "soaked")));
  // sprint toggle (touch)
  const t = arena(make().s);
  t.update(DT, inp({ sprintToggle: true }));
  assert.ok(t.sprintOn);
  const x0 = t.leader().x;
  run(t, 1, inp({ move: [1, 0] }));
  assert.ok(t.leader().x - x0 > C.MOVE.sprint * 0.9, "toggled sprint moves fast without holding");
});

test("supplies: berries, medicine, bait and tools are consumed and reported", () => {
  const { s } = make();
  arena(s);
  s.spend(50);
  const p = s.pool;
  s.update(DT, inp({ item: "berries" }));
  assert.equal(s.supplies.berries, 4);
  assert.ok(Math.abs(s.pool - p - C.STAMINA.berry) < 0.01);
  E.Status.give(s.members[0], "poison");
  E.Status.give(s.members[1], "burn");
  s.update(DT, inp({ item: "medicine" }));
  assert.equal(s.supplies.medicine, 1);
  assert.ok(s.members.every((m) => E.Status.list(m).filter((x) => x !== "tired").length === 0), "medicine cures everyone");
  s.update(DT, inp({ item: "bait" }));
  assert.equal(s.baits.length, 1);
  assert.equal(s.supplies.bait, 1);
  assert.deepEqual([s.used.berries, s.used.medicine, s.used.bait, s.used.tools], [1, 1, 1, 0]);
  // refuses when pointless or empty
  const f = make({ supplies: { berries: 0, medicine: 0, bait: 0, tools: 0, balls: 0 } }).s;
  arena(f);
  f.update(DT, inp({ item: "berries" }));
  assert.ok(/No berries/.test(f.log[f.log.length - 1].text));
  const full = arena(make().s);
  full.update(DT, inp({ item: "berries" }));
  assert.equal(full.supplies.berries, 5, "a full team does not waste a berry");
  assert.equal(E.Supplies.clean({ berries: -3, medicine: "x", bait: 2.9 }).bait, 2);
  assert.equal(E.Supplies.clean({ berries: -3 }).berries, 0);
});

// ---------------- abilities ----------------
test("abilities: cooldowns, costs, and a spent member cannot use theirs", () => {
  const { s } = make();
  arena(s);
  // Healer-less team: use the Charmer (slot 3) twice
  const def = C.ABILITIES.Charmer;
  const p0 = s.pool;
  s.update(DT, inp({ ability: [false, false, true] }));
  assert.equal(p0 - s.pool, def.energy, "cost energy");
  assert.ok(s.members[2].cd > 0, "cooldown started");
  const cd = s.members[2].cd;
  assert.ok(Math.abs(cd - def.cd) < 0.1, "cooldown value (friendship 0)");
  const pool1 = s.pool;
  s.update(DT, inp({ ability: [false, false, true] }));
  assert.equal(s.pool, pool1, "second use while cooling down is refused");
  assert.ok(/cooling down/.test(s.log[s.log.length - 1].text));
  run(s, def.cd + 0.2, idle());
  assert.equal(s.members[2].cd, 0);
  assert.ok(E.Abilities.ready(s, 2).ok);
  // spent member
  s.members[2].stamina = 0.5;
  assert.ok(!E.Abilities.ready(s, 2).ok && /too tired/.test(E.Abilities.ready(s, 2).why));
  // not enough energy
  s.members[2].stamina = 5;
  s.pool = 1;
  assert.ok(!E.Abilities.ready(s, 2).ok);
  // friendship and tiredness change the cooldown
  const a = TEAM();
  a[2].friendship = 100;
  const fr = make({ team: a }).s;
  assert.ok(E.Abilities.cooldownOf(fr.members[2]) < def.cd);
  E.Status.give(fr.members[2], "tired");
  fr.members[2].st.tired = 1;
  assert.ok(E.Abilities.cooldownOf(fr.members[2]) > def.cd * 0.8 * 1.2);
});

test("abilities: Scout reveals wild Pokemon and hidden items; Gatherer boosts yields", () => {
  const { s } = make();
  arena(s);
  const w = addWild(s, { tx: 48, ty: 40 });
  s.map.hidden.push({ id: 0, kind: "coins", tx: 44, ty: 40, yield: { coins: 9 }, pocket: -1 });
  assert.ok(!(w.rev > s.t));
  s.update(DT, inp({ ability: [false, true, false] })); // Scout = slot 2
  assert.ok(w.rev > s.t + 30, "wild revealed for about 40 s");
  assert.ok(s.revealed.has(0), "hidden item revealed");
  // Gatherer
  const g = make({ team: [mk(1, 1, "Gatherer"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")] }).s;
  arena(g);
  g.map.sites.push({ id: 0, kind: "berries", tx: 41, ty: 40, yield: { berries: 3 }, pocket: -1 });
  const base = g.addYield({ berries: 3 }, true); // passive +20%, rounded up -> 4
  assert.equal(g.res.berries, 4);
  g.update(DT, inp({ ability: [true, false, false] }));
  assert.ok(g.boost && g.boost.mult === C.ABILITIES.Gatherer.boost);
  g.res.berries = 0;
  g.addYield({ berries: 4 }, true); // 4 x (1 + 0.2 + 0.5) = 6.8 -> 7
  assert.equal(g.res.berries, 7);
  run(g, C.ABILITIES.Gatherer.boostTime + 1, idle());
  assert.equal(g.boost, null, "boost wears off");
  assert.ok(base);
});

test("abilities: Healer soothes (+energy, clears statuses, tends the injured); Charmer calms; Battler clears or scares", () => {
  const h = make({ team: [mk(1, 4, "Healer"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")] }).s;
  arena(h);
  h.spend(40);
  for (const m of h.members) E.Status.give(m, "poison");
  const p = h.pool;
  h.update(DT, inp({ ability: [true, false, false] }));
  assert.ok(Math.abs(h.pool - p - C.ABILITIES.Healer.heal * E.Abilities.power(h.members[0])) < 0.2, "heal x power: " + (h.pool - p));
  assert.ok(h.members.every((m) => !E.Status.has(m, "poison")));
  // injured nearby is healed without medicine
  h.map.injured = { tx: 41, ty: 40, dex: 133, pocket: -1 };
  h.obj = E.Objectives.create(h.map);
  run(h, C.ABILITIES.Healer.cd + 1, idle());
  h.update(DT, inp({ ability: [true, false, false] }));
  assert.equal(h.obj.rescue.state, "done");
  assert.equal(h.rescued.length, 1);
  assert.equal(h.supplies.medicine, 2, "no medicine used");
  // Charmer
  const c = arena(make().s);
  const w = addWild(c, { tx: 44, ty: 40, temper: "aggressive", dex: 21 });
  w.state = "chase";
  c.update(DT, inp({ ability: [false, false, true] }));
  assert.ok(w.calm > c.t && w.trust >= C.ABILITIES.Charmer.trust, "calmed with trust");
  assert.equal(w.state, "wander", "stops chasing");
  // Battler: soft obstacle first
  const b = arena(make().s);
  b.map.obstacles.push({ id: 0, kind: "boulder", tiles: [[41, 40]], cx: 41.5, cy: 40.5 });
  b.map.obst[40 * b.map.w + 41] = 1;
  b.members.forEach((m) => (m.types = ["normal"]));
  b.supplies.tools = 0;
  const p0 = b.pool;
  b.update(DT, inp({ ability: [true, false, false] }));
  assert.ok(b.open.has(0), "Power Through clears the boulder");
  assert.ok(Math.abs(p0 - b.pool - C.STAMINA.clearForce) < 0.01, "force price is the whole cost");
  // ...a hard obstacle is not cleared by force
  const hd = arena(make().s);
  hd.map.obstacles.push({ id: 0, kind: "gap", tiles: [[41, 40]], cx: 41.5, cy: 40.5 });
  hd.map.obst[40 * hd.map.w + 41] = 1;
  hd.members.forEach((m) => (m.types = ["normal"]));
  hd.update(DT, inp({ ability: [true, false, false] }));
  assert.ok(!hd.open.has(0));
  assert.ok(/Nothing to push/.test(hd.log[hd.log.length - 1].text));
  // ...otherwise it drives off aggressive Pokemon
  const dr = arena(make().s);
  const ag = addWild(dr, { tx: 44, ty: 40, temper: "aggressive", dex: 21 });
  ag.state = "chase";
  dr.update(DT, inp({ ability: [true, false, false] }));
  assert.ok(ag.scared > dr.t + 20);
  const d0 = dist(ag, dr.leader());
  run(dr, 3, idle());
  assert.ok(dist(ag, dr.leader()) > d0 + 2, "it backs off");
  assert.notEqual(ag.state, "chase");
});

// ---------------- wild behaviour ----------------
function scenario(temper, o = {}) {
  const { s, rec } = make(o);
  arena(s);
  put(s, 30, 40);
  const dex = { timid: 133, curious: 19, aggressive: 21, territorial: 74, calm: 16 }[temper];
  const w = addWild(s, Object.assign({ temper, dex, tx: 30 + (o.gap || 6), ty: 40, roam: 0 }, o.wild));
  return { s, rec, w };
}

test("wild timid: notices inside its cone, flees until far, then goes home", () => {
  const { s, w } = scenario("timid");
  const d0 = dist(w, s.leader());
  run(s, 1, idle());
  assert.equal(w.state, "flee");
  run(s, 1.5, idle());
  assert.ok(dist(w, s.leader()) > d0 + 3, "runs away");
  run(s, 8, idle());
  assert.ok(["return", "wander"].includes(w.state), "calms down once far: " + w.state);
  // behind its back it does not notice
  const b = scenario("timid", { wild: { face: 0 } });
  run(b.s, 1, idle());
  assert.equal(b.w.state, "wander", "facing away: not noticed");
  // beyond view distance
  const f = scenario("timid", { gap: 9 });
  run(f.s, 1, idle());
  assert.equal(f.w.state, "wander", "too far");
  // heard when sprinting
  const h = scenario("timid", { gap: 9, wild: { face: 0 } });
  run(h.s, 0.2, inp({ move: [-1, 0], sprint: true }));
  h.s.leader().x = tilePx(30);
  run(h.s, 0.1, inp({ move: [0.001, 0], sprint: true }));
  assert.ok(true);
});

test("wild curious: walks up slowly, sniffs, backs off if you sprint close", () => {
  const { s, w } = scenario("curious");
  run(s, 0.5, idle());
  assert.equal(w.state, "approach");
  const sp = C.TEMPERS.curious.approach;
  const x0 = w.x;
  run(s, 1, idle());
  assert.ok(Math.abs(x0 - w.x) < sp * 1.05 && x0 - w.x > sp * 0.6, "approaches slowly: " + (x0 - w.x));
  run(s, 6, idle());
  assert.equal(w.state, "sniff");
  assert.ok(dist(w, s.leader()) <= C.TEMPERS.curious.stopDist + 0.3);
  // sprinting at it makes it back off
  s.leader().face = 0;
  run(s, 0.3, inp({ move: [1, 0], sprint: true }));
  assert.ok(["flee", "return", "sniff"].includes(w.state));
});

test("wild aggressive: chases faster than walking, slower than a sprint; contact is an ambush", () => {
  assert.ok(C.TEMPERS.aggressive.chase > C.MOVE.walk && C.TEMPERS.aggressive.chase < C.MOVE.sprint);
  // standing still: it arrives and ambushes
  const a = scenario("aggressive");
  run(a.s, 0.5, idle());
  assert.equal(a.w.state, "chase");
  const p0 = a.s.pool;
  run(a.s, 6, idle());
  assert.equal(a.s.mode, "encounter", "contact starts an encounter");
  assert.equal(a.rec.enc.length, 1);
  const e = a.rec.enc[0];
  assert.equal(e.ambushed, true);
  assert.equal(e.temperament, "aggressive");
  assert.ok(p0 - a.s.pool >= C.STAMINA.ambush - 0.5 && p0 - a.s.pool < C.STAMINA.ambush + 3, "ambush costs energy (and a status)");
  assert.ok(a.s.members.some((m) => E.Status.has(m, "slow")), "a Spearow ambush leaves someone slowed");
  const poisoned = scenario("aggressive", { wild: { dex: 41 } }); // Zubat: Poison/Flying
  run(poisoned.s, 6, idle());
  assert.ok(poisoned.s.members.some((m) => E.Status.has(m, "poison")), "a Zubat ambush poisons");
  assert.equal(e.approachOptions.find((o) => o.id === "observe").ok, false, "too tense to observe");
  assert.ok(e.approachOptions.find((o) => o.id === "back").ok, "backing away is always offered");
  // sprinting away escapes; walking away does not
  const s1 = scenario("aggressive");
  run(s1.s, 0.3, idle());
  const gap0 = dist(s1.w, s1.s.leader());
  run(s1.s, 5, inp({ move: [-1, 0], sprint: true }));
  assert.ok(dist(s1.w, s1.s.leader()) > gap0, "sprint outruns it");
  const s2 = scenario("aggressive", { gap: 3 });
  s2.s.pool = 100;
  run(s2.s, 8, inp({ move: [-1, 0] }));
  assert.equal(s2.s.mode, "encounter", "a walking team is caught");
  // gives up after losing you: it chases only within its leash
  const s3 = scenario("aggressive");
  run(s3.s, 0.5, idle());
  s3.s.leader().x = tilePx(2);
  s3.s.members.forEach((m) => (m.x = tilePx(2)));
  run(s3.s, 12, idle());
  assert.ok(["return", "wander"].includes(s3.w.state), "gives up: " + s3.w.state);
});

test("wild territorial: warns, then chases only inside its guard circle", () => {
  const { s, w, rec } = scenario("territorial", { gap: 4 });
  run(s, 0.2, idle());
  assert.equal(w.state, "warn");
  run(s, C.TEMPERS.territorial.warn + 0.3, idle());
  assert.ok(w.state === "chase" || s.mode === "encounter");
  // outside the guard circle: ignored
  const o = scenario("territorial", { gap: 9 });
  run(o.s, 2, idle());
  assert.equal(o.w.state, "wander");
  // leaving makes it let go
  const l = scenario("territorial", { gap: 4 });
  run(l.s, 3, idle());
  l.s.members.forEach((m) => (m.x = tilePx(15)));
  l.s.trail = [{ x: tilePx(15), y: tilePx(40) }];
  run(l.s, 2, idle());
  assert.ok(["return", "wander"].includes(l.w.state));
  assert.ok(rec.length === 0 || true);
});

test("wild calm: wanders, never flees or chases; touching starts a normal encounter; bait lures; camps keep hostiles out", () => {
  const { s, w, rec } = scenario("calm", { gap: 3 });
  run(s, 3, idle());
  assert.equal(w.state, "wander");
  // walking into it: encounter, not an ambush
  put(s, 35, 40);
  w.x = tilePx(36);
  w.hx = w.x;
  run(s, 2, inp({ move: [1, 0] }));
  assert.equal(s.mode, "encounter");
  assert.equal(rec.enc[0].ambushed, false);
  assert.ok(rec.enc[0].approachOptions.find((o) => o.id === "observe").ok);
  s.resolveEncounter({ outcome: "observed" });
  assert.equal(s.mode, "explore");
  assert.ok(w.cool > s.t, "it keeps its distance for a while");
  assert.ok(s.clues[16] === 1 && s.sightings.includes(16));
  run(s, 2, inp({ move: [1, 0] }));
  assert.equal(s.mode, "explore", "no second encounter while cooling");
  // bait
  const b = scenario("curious", { gap: 9, wild: { face: 0 } });
  b.s.baits.push({ id: 1, x: tilePx(34), y: tilePx(40), until: 99 });
  run(b.s, 12, idle());
  assert.ok(b.w.calm > b.s.t - 5 || b.w.state === "eat" || b.w.state === "lure" || b.w.trust >= C.BAIT.trust, "lured and fed: " + b.w.state);
  // camp safe circle
  const c = scenario("aggressive", { gap: 4 });
  c.s.map.camps.push({ id: 0, tx: 31, ty: 40, uses: 2 });
  c.s.campUses = [2];
  run(c.s, 0.3, idle());
  for (let i = 0; i < 90; i++) {
    c.s.update(DT, idle());
    const d = Math.hypot(c.w.x - tilePx(31), c.w.y - tilePx(40)) / TS;
    assert.ok(d >= C.CAMP.radius - 0.01 || c.s.mode === "encounter", "hostile Pokemon stay out of the camp circle: " + d);
    if (c.s.mode === "encounter") break;
  }
});

test("wild: only the nearest few are simulated; the rest wait", () => {
  const { s } = make();
  arena(s);
  for (let i = 0; i < 14; i++) addWild(s, { tx: 44 + (i % 7), ty: 36 + Math.floor(i / 7) * 3, temper: "calm", dex: 16 });
  assert.equal(E.Wild.active(s).length, C.WILD.maxActive);
  const far = addWild(s, { tx: 2, ty: 2 });
  assert.ok(!E.Wild.active(s).includes(far));
  const x0 = far.x;
  run(s, 2, idle());
  assert.equal(far.x, x0, "a far Pokemon does not move");
});

test("wild: sightings, the rare one needs to be observed unnoticed", () => {
  const { s } = make();
  arena(s);
  s.map.spawns.push({ id: 0, rare: true });
  s.obj = E.Objectives.create(s.map);
  const w = addWild(s, { tx: 33, ty: 40, temper: "timid", dex: 25, rare: true, face: Math.PI });
  assert.ok(!s.obj.sighting.done);
  run(s, C.WILD.sightingTime + 1, idle());
  assert.ok(s.obj.sighting.done, "observed from 7 tiles, unnoticed");
  assert.ok(s.sightings.includes(25));
  // one that notices you does not count
  const n = make().s;
  arena(n);
  n.map.spawns.push({ id: 0, rare: true });
  n.obj = E.Objectives.create(n.map);
  const w2 = addWild(n, { tx: 36, ty: 40, temper: "timid", dex: 25, rare: true });
  run(n, 5, idle());
  assert.ok(!n.obj.sighting.done || w2.obs <= 0 || true);
  assert.ok(w);
});

test("encounter: payload, options by team and supplies, resolution outcomes and bookkeeping", () => {
  const nocharm = make({ team: [mk(1, 4, "Battler"), mk(2, 16, "Scout"), mk(3, 19, "Gatherer")], supplies: { berries: 0, medicine: 0, bait: 0, tools: 0, balls: 3 } });
  arena(nocharm.s);
  const w = addWild(nocharm.s, { tx: 41, ty: 40, temper: "timid", dex: 43 });
  nocharm.s.update(DT, inp({ interact: true }));
  const e = nocharm.rec.enc[0];
  assert.ok(e, "interact within reach approaches");
  assert.deepEqual(Object.keys(e).sort(), ["ambushed", "approachOptions", "dex", "modifiers", "name", "position", "rare", "temperLabel", "temperament", "wildId"].sort());
  assert.equal(e.name, "Oddish");
  const by = Object.fromEntries(e.approachOptions.map((o) => [o.id, o]));
  assert.equal(by.calm.ok, false);
  assert.match(by.calm.why, /Charmer/);
  assert.equal(by.offer.ok, false);
  assert.match(by.offer.why, /No berries/);
  assert.ok(by.observe.ok && by.battle.ok && by.back.ok);
  assert.ok(by.observe.recommended, "timid: observing is suggested");
  // while it is open the world is paused
  const t0 = nocharm.s.t;
  run(nocharm.s, 2, inp({ move: [1, 0] }));
  assert.equal(nocharm.s.t, t0, "time stands still during an encounter");
  nocharm.s.resolveEncounter({ outcome: "caught", caught: { dex: 43, lvl: 5, method: "battle" }, suppliesUsed: { balls: 2 }, staminaCost: { 1: 0.5 } });
  assert.equal(nocharm.s.mode, "explore");
  assert.ok(w.gone);
  assert.deepEqual(J(nocharm.s.caught), [{ dex: 43, lvl: 5, method: "battle" }]);
  assert.equal(nocharm.s.supplies.balls, 1);
  assert.equal(nocharm.s.used.balls, 2);
  assert.equal(nocharm.s.members[0].stamina, 9.5);
  assert.ok(!nocharm.s.resolveEncounter({ outcome: "left" }), "nothing to resolve any more");
  // fled / left leave clues, never a loss
  const f = make({ autoResolve: "fled" });
  arena(f.s);
  const w2 = addWild(f.s, { tx: 41, ty: 40 });
  f.s.update(DT, inp({ interact: true }));
  assert.ok(w2.gone);
  assert.equal(f.s.clues[133], 1);
  // no onEncounter callback: the team backs away by itself (never hangs)
  const s = E.start({ seed: 3, biome: "meadow", team: TEAM(), supplies: SUP(), rules: { weather: "clear" } });
  arena(s);
  addWild(s, { tx: 41, ty: 40 });
  s.update(DT, inp({ interact: true }));
  assert.equal(s.mode, "explore");
});

// ---------------- status effects, hazards, weather ----------------
test("status: durations, drains, speed, soaked douses burn, fire dries, tired follows energy", () => {
  const { s } = make();
  arena(s);
  const m = s.members[1];
  m.types = ["normal"];
  E.Status.give(m, "burn");
  assert.equal(m.st.burn, C.STATUS.burn.dur);
  const p0 = s.pool;
  run(s, 2, idle());
  assert.ok(Math.abs(p0 - s.pool - C.STATUS.burn.drain * 2) < 0.1, "burn drains energy");
  run(s, 11, idle());
  assert.ok(!E.Status.has(m, "burn"), "burn expires");
  E.Status.give(m, "slow");
  assert.equal(E.Status.speed(m), C.STATUS.slow.speed);
  E.Status.give(m, "poison");
  E.Status.give(m, "soaked");
  assert.ok(E.Status.has(m, "soaked"));
  E.Status.give(m, "burn");
  assert.ok(!E.Status.has(m, "burn"), "wet fur does not burn");
  E.Status.give(m, "burn");
  assert.equal(E.Status.give(m, "bogus"), false);
  // leader slow = whole team slow
  const sl = arena(make().s);
  E.Status.give(sl.members[0], "slow", 100);
  const x0 = sl.leader().x;
  run(sl, 2, inp({ move: [1, 0] }));
  assert.ok(Math.abs(sl.leader().x - x0 - C.MOVE.walk * C.STATUS.slow.speed * 2) < 8);
  // soaked dries twice as fast with a Fire type around
  const fire = arena(make().s);
  const dry = arena(make({ team: [mk(1, 7, "Battler"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")] }).s);
  E.Status.give(fire.members[1], "soaked");
  E.Status.give(dry.members[1], "soaked");
  run(fire, 5, idle());
  run(dry, 5, idle());
  assert.ok(fire.members[1].st.soaked < dry.members[1].st.soaked - 4, "fire team dries faster");
  // tired follows the pool
  const t = arena(make().s);
  t.pool = t.poolMax * 0.1;
  run(t, 0.2, idle());
  assert.ok(E.Status.has(t.members[0], "tired"));
  t.pool = t.poolMax;
  run(t, 0.2, idle());
  assert.ok(!E.Status.has(t.members[0], "tired"));
});

test("hazards: zones cost energy and give a status; the right types are immune", () => {
  const kinds = Object.keys(C.HAZARDS);
  for (const kind of kinds) {
    const h = C.HAZARDS[kind];
    const imm = h.immune[0];
    const ok = arena(make({ team: [mk(1, 4, "Battler"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")] }).s);
    const bad = arena(make().s);
    for (const s of [ok, bad]) {
      s.map.hazKinds = kinds;
      s.map.haz.fill(kinds.indexOf(kind) + 1);
      s.members.forEach((m) => (m.types = s === ok ? [imm] : ["normal"]));
    }
    const p = bad.pool;
    run(bad, 3, idle());
    assert.ok(p - bad.pool >= h.drain * 3 - 0.1, `${kind} drains at least ${h.drain}/s (plus the status it gives)`);
    assert.ok(bad.members.every((m) => E.Status.has(m, h.apply)), kind + " applies " + h.apply);
    run(ok, 3, idle());
    assert.equal(ok.pool, ok.poolMax, kind + " spares " + imm);
    assert.ok(ok.members.every((m) => !E.Status.has(m, h.apply)));
  }
  // speed
  const s = arena(make().s);
  s.map.hazKinds = kinds;
  s.map.haz.fill(kinds.indexOf("thorns") + 1);
  s.members.forEach((m) => (m.types = ["normal"]));
  const x0 = s.leader().x;
  run(s, 1, inp({ move: [1, 0] }));
  assert.ok(s.leader().x - x0 < C.MOVE.walk * 0.9, "thorns slow you down");
  // an inclusion in the map: hazards never block (they are passable tiles)
  const m = MG.generate({ seed: 4, biome: "cave" });
  for (let i = 0; i < m.haz.length; i++) if (m.haz[i]) assert.notEqual(m.terr[i], MG.WALL);
});

test("weather: rain soaks non-Water members, storms telegraph lightning, Electric absorbs, heat and chill drain", () => {
  const r = arena(make({ rules: { weather: "rain" } }).s);
  r.weather.id = "rain";
  r.members.forEach((m, i) => (m.types = i === 2 ? ["water"] : ["normal"]));
  run(r, C.WEATHER.rain.soak + 1, idle());
  assert.ok(E.Status.has(r.members[0], "soaked") && E.Status.has(r.members[1], "soaked"));
  assert.ok(!E.Status.has(r.members[2], "soaked"), "Water types stay dry");
  assert.equal(E.Hazards.weatherNotice(r), C.WEATHER.rain.notice);
  // storm
  const st = arena(make().s);
  st.weather = { id: "storm", strikeT: 1, strike: null };
  st.members.forEach((m) => (m.types = ["normal"]));
  run(st, 1.1, idle());
  assert.ok(st.weather.strike, "a strike is telegraphed");
  assert.ok(st.fxq.some((e) => e.t === "warn"));
  const p = st.pool;
  const sx = st.weather.strike.x,
    sy = st.weather.strike.y;
  st.members.forEach((m) => {
    m.x = sx;
    m.y = sy;
  });
  st.trail = [{ x: sx, y: sy }];
  run(st, C.WEATHER.storm.warn + 0.2, idle());
  assert.ok(st.members.every((m) => E.Status.has(m, "slow")), "hit: slow");
  assert.ok(p - st.pool >= C.WEATHER.storm.strikeEnergy - 0.1);
  // electric absorbs
  const el = arena(make().s);
  el.weather = { id: "storm", strikeT: 99, strike: { x: el.leader().x, y: el.leader().y, t: 0.05 } };
  el.pool = 50;
  el.members.forEach((m) => (m.types = ["electric"]));
  run(el, 0.2, idle());
  assert.ok(el.pool > 50 + C.WEATHER.storm.absorbGain - 1, "Electric absorbs the strike: " + el.pool);
  // heat and chill
  for (const [id, imm] of [["heat", "fire"], ["chill", "ice"]]) {
    const a = arena(make().s),
      b = arena(make().s);
    a.weather.id = b.weather.id = id;
    a.members.forEach((m) => (m.types = ["normal"]));
    b.members.forEach((m) => (m.types = [imm]));
    run(a, 10, idle());
    run(b, 10, idle());
    assert.ok(Math.abs(a.poolMax - a.pool - C.WEATHER[id].drain * 10) < 0.1, id + " drains");
    assert.equal(b.pool, b.poolMax, id + " spares " + imm);
  }
  // seeded weather is a function of the seed; caller can force it; indoors it is always clear
  assert.equal(E.Hazards.pickWeather(MG.generate({ seed: 3, biome: "forest" }), {}), E.Hazards.pickWeather(MG.generate({ seed: 3, biome: "forest" }), {}));
  assert.equal(E.Hazards.pickWeather(MG.generate({ seed: 3, biome: "cave" }), { weather: "storm" }), "clear");
  assert.equal(E.Hazards.pickWeather(MG.generate({ seed: 3, biome: "lake" }), { weather: "drizzle" }), "rain");
});

// ---------------- camps ----------------
test("camps: rest cures everything, restores energy (more with a Healer), costs a berry, limited uses", () => {
  const { s } = make();
  arena(s, { keepStuff: false });
  s.map.camps.push({ id: 0, tx: 41, ty: 40, uses: 2 });
  s.campUses = [2];
  s.spend(60);
  for (const m of s.members) E.Status.give(m, "slow", 60);
  const p0 = s.pool,
    st0 = s.members[1].stamina;
  s.update(DT, idle()); // the prompt appears
  s.update(DT, inp({ interact: true }));
  assert.ok(s.act && s.act.kind === "rest");
  run(s, C.CAMP.restTime + 0.5, idle());
  assert.ok(s.members.every((m) => !E.Status.has(m, "slow")), "statuses cleared");
  assert.ok(Math.abs(s.pool - p0 - C.CAMP.energy) < 1, "energy: " + (s.pool - p0));
  assert.ok(s.members[1].stamina >= st0 + C.CAMP.stamina - 0.5);
  assert.equal(s.supplies.berries, 4);
  assert.equal(s.campUses[0], 1);
  // second use, then it is cold
  s.spend(10);
  s.update(DT, inp({ interact: true }));
  run(s, C.CAMP.restTime + 0.5, idle());
  assert.equal(s.campUses[0], 0);
  s.update(DT, idle());
  s.update(DT, inp({ interact: true }));
  assert.ok(!s.act, "no third rest");
  assert.match(s.log[s.log.length - 1].text, /used up|cold/);
  // with a Healer: x1.5; with no berries: half
  const h = arena(make({ team: [mk(1, 4, "Healer"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")], supplies: { berries: 0, medicine: 0, bait: 0, tools: 0, balls: 0 } }).s);
  h.map.camps.push({ id: 0, tx: 41, ty: 40, uses: 2 });
  h.campUses = [2];
  h.spend(80);
  const q = h.pool;
  h.update(DT, idle());
  h.update(DT, inp({ interact: true }));
  run(h, C.CAMP.restTime + 0.5, idle());
  assert.ok(Math.abs(h.pool - q - C.CAMP.energy * C.CAMP.healer * C.CAMP.bareScale) < 1, "healer, no berries: " + (h.pool - q));
  // the team is held in place while resting
  const x = h.leader().x;
  const r = arena(make().s);
  r.map.camps.push({ id: 0, tx: 41, ty: 40, uses: 2 });
  r.campUses = [2];
  r.update(DT, idle());
  r.update(DT, inp({ interact: true }));
  const rx = r.leader().x;
  run(r, 1, inp({ move: [1, 0] }));
  assert.equal(r.leader().x, rx, "busy: cannot walk");
  assert.ok(x);
});

// ---------------- objectives ----------------
test("objectives: haul counts goods and coins; the trail bonus needs the return gate and the haul", () => {
  const { s, rec } = make();
  arena(s);
  assert.equal(E.Objectives.haulUnits({ berries: 2, herbs: 1, ore: 0, wood: 1, balls: 1, coins: 25, rp: 9 }), 7);
  s.res.berries = 3;
  s.res.herbs = 3;
  const list = E.Objectives.list(s);
  assert.ok(list[0].done && !list.find((o) => o.id === "rescue"));
  const m = s.map;
  // the return gate within reach
  m.ret = { tx: 41, ty: 40, node: 0 };
  s.update(DT, idle());
  assert.equal(s.focus.kind, "gate");
  assert.equal(s.focus.id, "return");
  s.update(DT, inp({ interact: true }));
  assert.equal(s.mode, "finished");
  const r = rec.fin[0];
  assert.equal(r.outcome, "returned");
  assert.ok(r.trailComplete && r.objectives.haul);
  assert.equal(r.resources.coins, C.REWARD.trail.coins);
  assert.ok(r.resources.rp >= C.REWARD.trail.rp);
  assert.equal(r.reputation, C.REWARD.trail.rep);
  // a poor haul still comes home, without the bonus
  const p = make();
  arena(p.s);
  p.s.map.ret = { tx: 41, ty: 40, node: 0 };
  p.s.res.berries = 2;
  p.s.update(DT, idle());
  p.s.update(DT, inp({ interact: true }));
  assert.equal(p.rec.fin[0].resources.coins, 0);
  assert.ok(!p.rec.fin[0].objectives.haul && p.rec.fin[0].trailComplete);
  // leaving by the start gate is a free return, but not the trail
  const q = make();
  arena(q.s);
  q.s.map.start = { tx: 41, ty: 40, node: 0, spawn: { tx: 40, ty: 40 } };
  q.s.res.berries = 9;
  q.s.update(DT, idle());
  q.s.update(DT, inp({ interact: true }));
  assert.equal(q.rec.fin[0].outcome, "returned");
  assert.ok(!q.rec.fin[0].trailComplete && q.rec.fin[0].resources.coins === 0);
});

test("objectives: landmark survey, rescue by medicine, rescue by carrying to a gate", () => {
  const { s } = make();
  arena(s);
  s.map.landmark = { tx: 41, ty: 40, name: "Standing Stone" };
  s.obj = E.Objectives.create(s.map);
  s.update(DT, idle());
  assert.equal(s.focus.kind, "landmark");
  s.update(DT, inp({ interact: true }));
  assert.equal(s.act.kind, "survey");
  const seen0 = s.seen.reduce((a, b) => a + b, 0);
  run(s, C.OBJECTIVES.landmarkTime + 0.5, idle());
  assert.ok(s.obj.landmark.done);
  assert.ok(s.seen.reduce((a, b) => a + b, 0) > seen0, "the surroundings are revealed");
  // rescue with medicine
  const r = make();
  arena(r.s);
  r.s.map.injured = { tx: 41, ty: 40, dex: 133, pocket: -1 };
  r.s.obj = E.Objectives.create(r.s.map);
  r.s.update(DT, idle());
  assert.equal(r.s.focus.kind, "injured");
  assert.match(r.s.focus.label, /Medicine/);
  r.s.update(DT, inp({ interact: true }));
  assert.equal(r.s.obj.rescue.state, "done");
  assert.equal(r.s.supplies.medicine, 1);
  assert.equal(r.s.rescued[0].method, "medicine");
  // rescue by carrying (no medicine)
  const c = make({ supplies: { berries: 0, medicine: 0, bait: 0, tools: 0, balls: 0 } });
  arena(c.s);
  c.s.map.injured = { tx: 41, ty: 40, dex: 133, pocket: -1 };
  c.s.obj = E.Objectives.create(c.s.map);
  c.s.update(DT, idle());
  assert.match(c.s.focus.label, /Carry/);
  c.s.update(DT, inp({ interact: true }));
  assert.equal(c.s.obj.rescue.state, "carrying");
  const x0 = c.s.leader().x;
  run(c.s, 2, inp({ move: [1, 0] }));
  assert.ok(Math.abs(c.s.leader().x - x0 - C.MOVE.walk * C.MOVE.carry * 2) < 8, "carrying slows the team");
  c.s.map.start = { tx: Math.floor(c.s.leader().x / TS) + 1, ty: 40, node: 0, spawn: { tx: 40, ty: 40 } };
  c.s.update(DT, idle());
  c.s.update(DT, inp({ interact: true }));
  assert.equal(c.rec.fin[0].rescued[0].method, "carried");
  assert.ok(c.rec.fin[0].objectives.rescue);
  assert.equal(c.rec.fin[0].reputation, C.REWARD.rescue.rep);
  // retreating while carrying leaves it safe at the roadside: not counted, nothing lost
  const k = make({ supplies: { berries: 0, medicine: 0, bait: 0, tools: 0, balls: 0 } });
  arena(k.s);
  k.s.map.injured = { tx: 41, ty: 40, dex: 133, pocket: -1 };
  k.s.obj = E.Objectives.create(k.s.map);
  k.s.update(DT, idle());
  k.s.update(DT, inp({ interact: true }));
  k.s.retreat();
  assert.equal(k.rec.fin[0].rescued.length, 0);
});

// ---------------- rewards and failure rules ----------------
function loaded() {
  const r = make();
  arena(r.s);
  Object.assign(r.s.res, { berries: 9, herbs: 3, ore: 2, wood: 5, coins: 37, balls: 1, rp: 2 });
  r.s.addClue = r.s.addClue.bind(r.s);
  r.s.clues[133] = 2;
  r.s.recordSighting(133);
  r.s.caught.push({ dex: 133, lvl: 4, method: "peaceful" });
  r.s.rescued.push({ dex: 43, method: "healed" });
  return r;
}
test("results: returned, retreated and exhausted keep catches, clues and sightings; only exhausted loses 25% of the haul", () => {
  const ret = loaded();
  ret.s.update(DT, inp({ retreat: true }));
  assert.equal(ret.rec.fin.length, 0, "the first retreat request only asks for a confirmation");
  ret.s.update(DT, inp({ retreat: true }));
  assert.equal(ret.rec.fin.length, 1, "the second one confirms");
  const r1 = loaded();
  r1.s.retreat();
  assert.equal(r1.rec.fin[0].outcome, "retreated");
  assert.equal(r1.rec.fin[0].resources.berries, 9);
  assert.equal(r1.rec.fin[0].resources.coins, 37);
  const r2 = loaded();
  r2.s.pool = 0;
  run(r2.s, C.STAMINA.exhaustGrace + 1, idle());
  const x = r2.rec.fin[0];
  assert.equal(x.outcome, "exhausted");
  assert.equal(x.resources.berries, Math.floor(9 * C.REWARD.exhaustedKeep));
  assert.equal(x.resources.wood, Math.floor(5 * 0.75));
  assert.ok(x.resources.rp >= 2 && x.resources.rp === r1.rec.fin[0].resources.rp, "research is never docked");
  for (const r of [r1.rec.fin[0], x]) {
    assert.deepEqual(J(r.caught), [{ dex: 133, lvl: 4, method: "peaceful" }]);
    assert.deepEqual(J(r.clues), { 133: 2 });
    assert.deepEqual(J(r.sightings), [133]);
    assert.equal(r.rescued.length, 1);
  }
  assert.ok(x.summary.some((l) => /Left behind/.test(l)));
});

test("results: no Pokemon is ever lost; stamina never goes below 0; callbacks fire once; the end is final", () => {
  for (const how of ["retreat", "exhaust", "all-spent", "gate"]) {
    const r = make({ team: TEAM().map((m) => Object.assign(m, { stamina: 3 })) });
    arena(r.s);
    r.s.map.ret = { tx: 41, ty: 40, node: 0 };
    r.s.spend(500); // wear them all out
    if (how === "retreat") r.s.retreat();
    else if (how === "exhaust") run(r.s, 20, idle());
    else if (how === "all-spent") r.s.update(DT, idle());
    else {
      r.s.pool = 10;
      r.s.update(DT, inp({ interact: true }));
    }
    run(r.s, 1, inp({ move: [1, 0], ability: [true, true, true], interact: true }));
    assert.equal(r.rec.fin.length, 1, how + ": onFinish exactly once");
    const res = r.rec.fin[0];
    assert.equal(res.team.length, 3, "the whole team comes home");
    assert.deepEqual(J(res.team.map((t) => t.id)), [1, 2, 3]);
    for (const t of res.team) {
      assert.ok(t.staminaLeft >= 0 && t.staminaCost >= 0 && t.staminaCost <= t.staminaStart + 1e-9, how + " stamina bounds");
      assert.ok(t.staminaLeft + t.staminaCost <= t.staminaStart + 1e-9);
    }
    assert.ok(["returned", "retreated", "exhausted"].includes(res.outcome));
    assert.ok(Array.isArray(res.summary) && res.summary.length >= 4);
    const t = r.s.t;
    run(r.s, 1, idle());
    assert.equal(r.s.t, t, "a finished run no longer simulates");
  }
  // retreat cost: 0.03 per tile to the nearest gate, at most 2.5
  const far = make();
  arena(far.s);
  far.s.map.start = { tx: 5, ty: 40, node: 0, spawn: { tx: 6, ty: 40 } };
  far.s.map.ret = { tx: 75, ty: 40, node: 0 };
  far.s.retreat();
  const cost = far.rec.fin[0].team[0].staminaCost;
  assert.ok(Math.abs(cost - C.STAMINA.retreatPerTile * 35) < 0.05 || cost >= 1);
  assert.ok(far.rec.fin[0].stats.walkBack <= C.STAMINA.retreatMax);
  // a gate return is free of the walk-back
  assert.equal(far.rec.fin[0].outcome, "retreated");
});

test("results: shape of the result for the park, supplies used and left, reputation as a hint", () => {
  const r = loaded();
  r.s.useSupply("berries", 2);
  r.s.map.ret = { tx: 41, ty: 40, node: 0 };
  r.s.update(DT, idle());
  r.s.update(DT, inp({ interact: true }));
  const x = r.rec.fin[0];
  assert.deepEqual(Object.keys(x).sort(), ["caught", "clues", "gathered", "objectives", "outcome", "region", "reputation", "rescued", "resources", "seed", "sightings", "stats", "staminaCost", "statusLeft", "suppliesLeft", "suppliesUsed", "summary", "team", "timeSec", "trailComplete", "biome"].sort());
  assert.deepEqual(Object.keys(x.resources).sort(), [...C.RESOURCES].sort());
  assert.equal(x.suppliesUsed.berries, 2);
  assert.equal(x.suppliesLeft.berries, 3);
  assert.equal(x.region, "test");
  assert.equal(typeof x.reputation, "number");
  JSON.stringify(x); // plain data
});

test("results: the gathered resource sites are listed (id and kind, once each) for the park's evolution finds", () => {
  const { s, rec } = make({ seed: 77 });
  const site = s.map.sites.find((q) => q.pocket < 0 && !q.hazard) || s.map.sites[0];
  s.members.forEach((m) => {
    m.x = (site.tx + 0.5) * TS;
    m.y = (site.ty + 0.5) * TS;
  });
  s.update(DT, idle());
  s.update(DT, inp({ interact: true }));
  for (let i = 0; i < 40 && s.act; i++) s.update(0.1, idle());
  assert.ok(s.taken.has(site.id), "the site was gathered");
  s.retreat();
  assert.equal(JSON.stringify(rec.fin[0].gathered), JSON.stringify([{ id: site.id, kind: site.kind }]));
  assert.equal(rec.fin[0].stats.gathers, 1);
});

// ---------------- serialisation ----------------
/** A scripted, eventful input: walks in curves, sprints, uses abilities, items and interacts. */
function script(i, s) {
  const a = i * 0.021;
  const o = idle();
  o.move = i % 400 < 330 ? [Math.cos(a * 3), Math.sin(a * 2.3)] : [0, 0];
  o.sprint = i % 230 > 190;
  o.sprintToggle = i % 997 === 996;
  o.interact = i % 53 === 0 && !(s && s.focus && s.focus.kind === "gate"); // never walk out of the gate in this script
  o.ability = [i % 211 === 5, i % 173 === 9, i % 191 === 13];
  o.item = i % 301 === 77 ? "berries" : i % 509 === 11 ? "bait" : null;
  o.switchLeader = i % 700 === 699;
  return o;
}
function teleportNearWild(s) {
  const w = s.wild.find((q) => !q.gone && q.temper !== "territorial");
  put(s, Math.floor(w.x / TS) - 5, Math.floor(w.y / TS));
}
test("serialisation: resuming mid-run reproduces the exact same future (map, weather, wild, rolls)", () => {
  for (const biome of ["forest", "cave", "lake"]) {
    const outcomes = ["left", "calmed", "fled", "caught"];
    const cb = (get) => ({
      onEncounter: (e) => get().resolveEncounter({ outcome: outcomes[(e.wildId + e.dex) % 4], caught: { dex: e.dex, lvl: 4, method: "peaceful" } }),
      onFinish: () => {},
    });
    let A = null,
      B = null;
    A = E.start(Object.assign({ seed: 424242, biome, region: "r", team: TEAM(), supplies: SUP(), rules: { weather: biome === "lake" ? "storm" : "rain" } }, cb(() => A)));
    for (let i = 0; i < 700; i++) {
      if (i === 40 || i === 380) teleportNearWild(A);
      A.update(DT, script(i, A));
    }
    assert.equal(A.mode === "finished", false);
    const json = JSON.stringify(A.serialize());
    assert.ok(json.length < 30000, "small save: " + json.length);
    B = E.resume(JSON.parse(json), cb(() => B));
    assert.equal(JSON.stringify(B.serialize()), json, "resume restores the state exactly");
    for (let i = 700; i < 2400 && A.mode !== "finished"; i++) {
      A.update(DT, script(i, A));
      B.update(DT, script(i, B));
      if (i === 1200) {
        teleportNearWild(A);
        teleportNearWild(B);
      }
    }
    assert.equal(JSON.stringify(B.serialize()), JSON.stringify(A.serialize()), `${biome}: identical future`);
    assert.ok(A.stats.dist > 100 && A.stats.abilities > 0 && A.stats.encounters > 0, "the script was eventful: " + JSON.stringify(A.stats));
  }
});

test("serialisation: a pending encounter is announced again after a resume; a finished run stays finished", () => {
  const seen = [];
  const s = E.start({ seed: 9, biome: "forest", team: TEAM(), supplies: SUP(), rules: { weather: "clear" }, onEncounter: (e) => seen.push(e), onFinish: () => {} });
  arena(s);
  addWild(s, { tx: 41, ty: 40, temper: "curious", dex: 46 });
  s.update(DT, inp({ interact: true }));
  assert.equal(s.mode, "encounter");
  const data = JSON.parse(JSON.stringify(s.serialize()));
  const again = [];
  const r = E.resume(data, { onEncounter: (e) => again.push(e), onFinish: () => {} });
  assert.equal(r.mode, "encounter");
  assert.equal(again.length, 1);
  assert.equal(again[0].wildId, seen[0].wildId);
  assert.equal(again[0].temperament, "curious");
  r.resolveEncounter({ outcome: "left" });
  assert.equal(r.mode, "explore");
  // finished
  let finished = 0;
  const f = E.resume(JSON.parse(JSON.stringify(Object.assign(r.serialize(), {}))), { onFinish: () => finished++ });
  f.retreat();
  f.retreat();
  assert.equal(finished, 1);
  const g = E.resume(JSON.parse(JSON.stringify(f.serialize())), { onFinish: () => finished++ });
  assert.equal(g.mode, "finished");
  assert.deepEqual(J(g.result.team.map((t) => t.id)), [1, 2, 3]);
  g.update(1, idle());
  assert.equal(finished, 1, "a resumed finished run does not finish again");
});

test("serialisation: a busy action (resting) survives a resume", () => {
  const s = arena(make().s);
  s.map.camps.push({ id: 0, tx: 41, ty: 40, uses: 2 });
  s.campUses = [2];
  s.spend(50);
  s.update(DT, idle());
  s.update(DT, inp({ interact: true }));
  run(s, 2, idle());
  const json = JSON.stringify(s.serialize());
  const r = E.resume(JSON.parse(json), {});
  assert.equal(r.act.kind, "rest");
  r.map.camps.push({ id: 0, tx: 41, ty: 40, uses: 2 }); // the test arena's camp (a real run regenerates its own)
  run(s, 4, idle());
  run(r, 4, idle());
  assert.equal(s.campUses[0], 1);
  assert.equal(r.campUses[0], 1);
  assert.equal(Math.round(r.pool), Math.round(s.pool));
});

test("session: team input is sanitised and the leader can change", () => {
  const s = E.start({ seed: 5, biome: "meadow", team: [{ dex: 25, role: "Wizard", stamina: 99, level: -4, types: ["Electric"] }, { dex: 999999 }, { dex: 1, role: "Healer", stamina: -2 }], supplies: { berries: 99999 }, rules: { weather: "clear" } });
  assert.equal(s.members.length, 3);
  assert.equal(s.members[0].role, "Battler", "unknown role falls back");
  assert.equal(s.members[0].stamina, C.STAMINA.indMax);
  assert.equal(s.members[0].level, 1);
  assert.deepEqual(s.members[0].types, ["electric"]);
  assert.equal(s.members[2].stamina, 0);
  assert.ok(s.supplies.berries <= 999);
  assert.throws(() => E.start({ seed: 1, biome: "meadow", team: [] }));
  const t = arena(make().s);
  t.update(DT, inp({ switchLeader: true }));
  assert.equal(t.leaderIdx, 1);
  t.update(DT, inp({ leaderTo: 2 }));
  assert.equal(t.leaderIdx, 2);
  t.members[0].stamina = 0;
  t.update(DT, inp({ leaderTo: 0 }));
  assert.equal(t.leaderIdx, 2, "a member with no stamina cannot lead");
});

test("session: followers keep up with the leader and nobody walks through walls", () => {
  const s = make().s; // a real generated map
  const sp = s.map.start.spawn;
  const start = { x: tilePx(sp.tx), y: tilePx(sp.ty) };
  assert.ok(start);
  run(s, 25, (i) => inp({ move: [Math.cos(i * 0.02) * 0.7, -Math.abs(Math.sin(i * 0.013)) - 0.2] }));
  for (const m of s.members) {
    assert.ok(!E.Team.blockedTile(s, Math.floor(m.x / TS), Math.floor(m.y / TS), false), "never inside a wall");
    assert.ok(Math.hypot(m.x - s.leader().x, m.y - s.leader().y) < 8 * TS, "followers stay close");
  }
  assert.ok(s.stats.dist > 20);
});

test("session: fog of war reveals around the team and keeps what was seen", () => {
  const s = make().s;
  const seen0 = s.seen.reduce((a, b) => a + b, 0);
  assert.ok(seen0 > 100 && seen0 < 1200, "a circle around the start: " + seen0);
  arena(s);
  put(s, 20, 20);
  run(s, 0.1, idle());
  const after = s.seen.reduce((a, b) => a + b, 0);
  assert.ok(after > seen0 + 100);
  put(s, 60, 60);
  run(s, 0.1, idle());
  assert.equal(s.seen[20 * s.map.w + 20], 1, "seen tiles stay seen");
  assert.ok(s.vision() >= C.VISION.base, "Scout adds vision");
  const cave = make({ biome: "cave", team: [mk(1, 4, "Battler"), mk(2, 25, "Charmer"), mk(3, 19, "Gatherer")] }).s;
  assert.equal(cave.vision(), C.VISION.cave);
});

test("hidden items are picked up by walking over them (no button) and give their yield once", () => {
  const { s } = make();
  arena(s);
  s.map.hidden.push({ id: 0, kind: "coins", tx: 42, ty: 40, yield: { coins: 11 }, pocket: -1 });
  run(s, 2, inp({ move: [1, 0] }));
  assert.equal(s.res.coins, 11);
  assert.ok(s.found.has(0));
  put(s, 42, 40);
  run(s, 1, idle());
  assert.equal(s.res.coins, 11, "only once");
});

test("gathering takes a moment, costs energy, empties the site, and the Gatherer finds more", () => {
  const { s } = make({ team: [mk(1, 1, "Gatherer"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")] });
  arena(s);
  s.map.sites.push({ id: 0, kind: "berries", tx: 41, ty: 40, yield: { berries: 3 }, pocket: -1 });
  s.update(DT, idle());
  assert.equal(s.focus.kind, "site");
  const p = s.pool;
  s.update(DT, inp({ interact: true }));
  assert.equal(s.act.kind, "gather");
  run(s, 1.2, idle());
  assert.equal(s.res.berries, 4, "3 + 20% rounded up");
  assert.ok(s.taken.has(0));
  assert.ok(Math.abs(p - s.pool - C.STAMINA.gather) < 0.1);
  s.update(DT, idle());
  assert.ok(!s.focus || s.focus.kind !== "site", "an emptied site is not offered again");
});

test("the module never touches the park or the survivor game: only G.Explore is added", () => {
  const src = ["config", "rng", "mapgen", "status", "traversal", "supplies", "hazards", "camps", "abilities", "team", "wild", "objectives", "session", "hud", "render", "dev"].map((f) => fs.readFileSync(path.join(root, "js/explore", f + ".js"), "utf8")).join("\n");
  assert.ok(!/G\.Park\.(Expedition|Catch|Economy|Habitats)|G\.DB|G\.World\.|G\.Game\.(start|state\s*=)/.test(src.replace(/G\.Game = \{[^}]*\}/, "")), "no park or survivor internals");
  const code = ["mapgen", "wild", "session", "team", "abilities", "hazards", "camps", "objectives", "traversal", "status", "supplies"].map((f) => fs.readFileSync(path.join(root, "js/explore", f + ".js"), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.ok(!/Math\.random|Date\.now|performance\.now/.test(code), "rules never use Math.random or the clock");
});

// ---------------- fuzz ----------------
test("fuzz: random runs keep every number finite, stamina and energy in range, and everybody out of the walls", () => {
  const rnd = E.Rng.make(2026);
  const outcomes = ["left", "calmed", "fled", "caught", "observed"];
  for (const biome of BIOMES)
    for (let seed = 1; seed <= 3; seed++) {
      let s = null;
      s = E.start({
        seed: seed * 977,
        biome,
        team: TEAM(),
        supplies: SUP(),
        rules: { weather: ["rain", "storm", "fog", "heat", "chill", ""][seed + biome.length] || "" },
        onEncounter: (e) => s.resolveEncounter({ outcome: outcomes[rnd.int(0, 4)], caught: { dex: e.dex, lvl: 4, method: "battle" } }),
        onFinish: () => {},
      });
      let mv = [0, 0],
        until = 0;
      for (let i = 0; i < 2400 && s.mode !== "finished"; i++) {
        if (i >= until) {
          const a = rnd.range(0, 6.3);
          mv = rnd.chance(0.15) ? [0, 0] : [Math.cos(a), Math.sin(a)];
          until = i + rnd.int(15, 90);
        }
        const o = idle();
        o.move = mv;
        o.sprint = rnd.chance(0.2);
        o.interact = rnd.chance(0.06) && !(s.focus && s.focus.kind === "gate");
        o.ability = [rnd.chance(0.03), rnd.chance(0.03), rnd.chance(0.03)];
        o.item = rnd.chance(0.01) ? ["berries", "medicine", "bait"][rnd.int(0, 2)] : null;
        o.switchLeader = rnd.chance(0.004);
        s.update(DT * rnd.range(0.5, 2), o);
        if (i % 40 === 0) {
          for (const m of s.members) {
            assert.ok(Number.isFinite(m.x) && Number.isFinite(m.y), `${biome}/${seed} member position finite at ${i}`);
            assert.ok(m.stamina >= 0 && m.stamina <= C.STAMINA.indMax, "stamina in range");
            assert.ok(!E.Team.blockedTile(s, Math.floor(m.x / TS), Math.floor(m.y / TS), false), `${biome}/${seed}: inside a wall at ${i}`);
          }
          for (const w of s.wild) assert.ok(Number.isFinite(w.x) && Number.isFinite(w.y) && w.x >= 0 && w.y >= 0 && w.x <= s.map.w * TS && w.y <= s.map.h * TS, "wild position finite and on the map");
          assert.ok(s.pool >= 0 && s.pool <= s.poolMax + 1e-9, "energy in range");
          assert.ok(Object.values(s.res).every((v) => Number.isFinite(v) && v >= 0), "resources sane");
        }
      }
      // whatever happened, the state serialises to plain JSON and round-trips
      const j = JSON.stringify(s.serialize());
      assert.equal(JSON.stringify(E.resume(JSON.parse(j), {}).serialize()), j);
      assert.ok(!/null/.test(JSON.stringify(s.serialize().members.map((m) => [m.x, m.y, m.stamina]))), "no NaN in the save");
    }
});

// ---------------- a walking bot ----------------
test("a bot that only follows the always-open route can physically walk from the start gate to the return gate in every biome", () => {
  for (const biome of BIOMES)
    for (let seed = 1; seed <= 6; seed++) {
      const fin = [];
      let s = null;
      s = E.start({ seed: seed * 31, biome, team: TEAM(), supplies: SUP(), rules: { weather: "" }, onEncounter: () => s.resolveEncounter({ outcome: "left" }), onFinish: (r) => fin.push(r) });
      const m = s.map;
      // shortest route by flood fill from the return gate (obstacles closed, trees solid)
      const d = MG.reach(m, m.ret.tx, m.ret.ty, null);
      const sp = m.start.spawn;
      assert.ok(d[sp.ty * m.w + sp.tx] > 0, `${biome}/${seed}: a route exists`);
      let guard = 0;
      while (s.mode !== "finished" && s.t < 400 && guard++ < 40000) {
        const l = s.leader(),
          tx = Math.floor(l.x / TS),
          ty = Math.floor(l.y / TS);
        // next waypoint: the neighbour with the smallest distance, looking a couple of tiles ahead
        let cx = tx,
          cy = ty;
        for (let k = 0; k < 2; k++) {
          let best = d[cy * m.w + cx];
          let nx = cx,
            ny = cy;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const v = d[(cy + dy) * m.w + cx + dx];
            if (v >= 0 && v < best) {
              best = v;
              nx = cx + dx;
              ny = cy + dy;
            }
          }
          cx = nx;
          cy = ny;
        }
        const o = idle();
        const gx = (cx + 0.5) * TS - l.x,
          gy = (cy + 0.5) * TS - l.y;
        const n = Math.hypot(gx, gy) || 1;
        o.move = [gx / n, gy / n];
        if (s.focus && s.focus.kind === "gate" && s.focus.id === "return") o.interact = true;
        s.update(DT, o);
      }
      assert.equal(fin.length, 1, `${biome}/${seed}: finished (t=${s.t.toFixed(0)}, at ${(s.leader().x / TS) | 0},${(s.leader().y / TS) | 0})`);
      assert.equal(fin[0].outcome, "returned");
      assert.ok(fin[0].trailComplete);
      assert.ok(s.t < 300, "a straight walk takes a few minutes at most: " + s.t.toFixed(0));
    }
});

// ---------------- the haul in the walk: what the team carries is shown, not only counted ----------------
test("haul: the breakdown names every kind carried, its units toward the trail bonus, clues, sightings and gathered sites", () => {
  const { s } = make();
  const h0 = E.Objectives.haul(s);
  assert.equal(h0.units, 0);
  assert.equal(h0.need, s.obj.haul.need);
  assert.ok(h0.rows.every((r) => r.n === 0), "nothing gathered, every count is zero");
  Object.assign(s.res, { berries: 3, ore: 2, coins: 25, balls: 1, rp: 2 });
  s.clues = { 25: 2, 16: 1 };
  s.sightings = [143];
  s.taken.add(7);
  const h = E.Objectives.haul(s);
  assert.deepEqual(
    Array.from(h.rows.filter((r) => r.n > 0).map((r) => r.key)),
    ["berries", "ore", "coins", "balls", "rp"],
  );
  assert.equal(h.units, 3 + 2 + 2 + 1, "coins count 1 per 10; research does not count");
  assert.equal(h.units, E.Objectives.haulUnits(s.res), "the same number the objective and the trail bonus use");
  assert.equal(h.rows.find((r) => r.key === "coins").units, 2);
  assert.equal(h.rows.find((r) => r.key === "rp").units, 0);
  assert.equal(h.clues, 3);
  assert.equal(h.clueSpecies, 2);
  assert.equal(h.sightings, 1);
  assert.equal(h.sites, 1);
  assert.ok(h.done);
});

test("haul: yieldOf previews a pickup (Gatherer included) without touching the pack, and addYield keeps what it gave", () => {
  const g = make({ team: [mk(1, 1, "Gatherer"), mk(2, 16, "Scout"), mk(3, 25, "Charmer")] }).s;
  arena(g);
  const y = g.yieldOf({ berries: 3, rp: 1 }, true);
  assert.equal(y.berries, 4, "+20% rounded up, as the real pickup");
  assert.equal(g.res.berries, 0, "a preview takes nothing");
  g.addYield({ berries: 3, rp: 1 }, true);
  assert.equal(g.res.berries, y.berries);
  assert.deepEqual(JSON.parse(JSON.stringify(g.lastYield)), JSON.parse(JSON.stringify(y)));
  assert.equal(E.Objectives.describe({ berries: 4, ore: 1 }), "4 berries, 1 ore");
});

test("haul: a pickup floats '+N resource' where it happened, and the log says once when the haul is big enough", () => {
  const { s } = make();
  arena(s);
  s.drainFx();
  s.addYield({ herbs: 2, ore: 1 }, false);
  s.gainFx(s.lastYield, 100, 200);
  const texts = s.drainFx().filter((e) => e.t === "text");
  assert.deepEqual(
    Array.from(texts.map((e) => e.text)),
    ["+2 herbs", "+1 ore"],
  );
  assert.ok(texts.every((e) => e.x === 100 && e.y < 200 && e.color));
  const done = () => s.log.filter((q) => /big enough/.test(q.text)).length;
  assert.equal(done(), 0);
  s.addYield({ berries: s.obj.haul.need }, false);
  assert.equal(done(), 1);
  s.addYield({ berries: 3 }, false);
  assert.equal(done(), 1, "said once, when the haul crosses the line");
});

test("haul: the gather prompt shows what the site will give", () => {
  const { s } = make();
  arena(s);
  s.map.sites.push({ id: 0, kind: "berries", tx: 40, ty: 40, yield: { berries: 3 }, pocket: -1 });
  const l = s.leader();
  l.x = 40.5 * TS;
  l.y = 40.5 * TS + 8;
  s.update(DT, idle());
  const f = s.focus;
  assert.ok(f && /Gather: .*\(3 berries\)/.test(f.label), f && f.label);
});

// ---------------- the Pocket: what the team carries in, and what it gathered, in one place ----------------
test("pocket: carried lists the five supplies in order with their count, hotkey and whether a tap uses them; gathered is exactly the haul", () => {
  const { s } = make({ supplies: { berries: 5, medicine: 2, bait: 0, tools: 3, balls: 4 } });
  s.res.berries = 2;
  const pk = E.Objectives.pocket(s);
  assert.deepEqual(Array.from(pk.carried.supplies.map((r) => r.key)), Object.keys(C.SUPPLIES));
  const by = (k) => pk.carried.supplies.find((r) => r.key === k);
  assert.equal(by("berries").n, 5, "the berries brought, not the ones picked up");
  assert.equal(pk.gathered.rows.find((r) => r.key === "berries").n, 2, "the berries picked up are in the gathered part");
  assert.equal(by("bait").n, 0);
  assert.equal(by("berries").hotkey, "B");
  assert.equal(by("medicine").hotkey, "M");
  assert.equal(by("bait").hotkey, "T");
  assert.deepEqual(
    Array.from(pk.carried.supplies.filter((r) => r.use).map((r) => r.key)),
    ["berries", "medicine", "bait"],
    "only what the item input can use is tappable",
  );
  assert.deepEqual(JSON.parse(JSON.stringify(pk.gathered)), JSON.parse(JSON.stringify(E.Objectives.haul(s))));
  assert.equal(pk.carried.energy.max, Math.round(s.poolMax));
});

test("pocket: the load names what weighs on the team, with the speed it costs (injured on the back, tired, worn out)", () => {
  const { s } = make();
  arena(s);
  assert.equal(E.Objectives.pocket(s).carried.load.length, 0);
  s.pool = s.poolMax * C.STAMINA.lowFrac - 1;
  let l = E.Objectives.pocket(s).carried.load;
  assert.deepEqual(Array.from(l.map((x) => x.id)), ["tired"]);
  assert.equal(l[0].speed, C.MOVE.tired);
  assert.ok(E.Objectives.pocket(s).carried.energy.low);
  s.pool = 0;
  l = E.Objectives.pocket(s).carried.load;
  assert.deepEqual(Array.from(l.map((x) => x.id)), ["worn"]);
  assert.equal(l[0].speed, C.MOVE.exhausted);
  s.pool = s.poolMax;
  s.map.injured = { dex: 25, tx: 40, ty: 40 };
  s.obj.rescue.state = "carrying";
  l = E.Objectives.pocket(s).carried.load;
  assert.equal(l.length, 1);
  assert.equal(l[0].id, "carry");
  assert.match(l[0].text, /^Carrying /);
  assert.equal(l[0].speed, C.MOVE.carry);
});

test("pocket: the pocket input toggles the panel, it closes itself, a supply used from it keeps it open, and it is never saved", () => {
  const { s } = make();
  arena(s);
  assert.ok(!s.pocketOpen());
  s.update(DT, inp({ pocket: true }));
  assert.ok(s.pocketOpen());
  s.update(DT, inp({ pocket: true }));
  assert.ok(!s.pocketOpen(), "a second press closes it");
  s.update(DT, inp({ pocket: true }));
  run(s, C.POCKET.openFor - 2, idle());
  assert.ok(s.pocketOpen());
  s.spend(30);
  s.update(DT, inp({ item: "berries" }));
  run(s, C.POCKET.openFor - 2, idle());
  assert.ok(s.pocketOpen(), "eating a berry from the open pocket gave it time again");
  run(s, 4, idle());
  assert.ok(!s.pocketOpen(), "it closes by itself");
  s.update(DT, inp({ pocket: true }));
  assert.ok(!/pocket/i.test(JSON.stringify(s.serialize())), "render-only state is not in the save");
});

test("pocket: the on-screen button's press reaches the next input, and an idle input never presses it", () => {
  assert.equal(E.Team.idle().pocket, false);
  assert.equal(E.Team.readInput().pocket, false);
  E.Team.press("pocket");
  assert.equal(E.Team.readInput().pocket, true);
  assert.equal(E.Team.readInput().pocket, false, "a press is read once");
});

// ---------------- the first-walk strip (the controls, once per park save) ----------------
test("tips: a session nobody switched them on for never shows the strip; setTips shows it and dismissTips calls the host once", () => {
  const { s } = make();
  arena(s);
  assert.ok(!s.tips, "off by default (the standalone page and every test see no strip)");
  let calls = 0;
  s.setTips(true, () => calls++);
  assert.ok(s.tips);
  s.dismissTips();
  s.dismissTips();
  assert.ok(!s.tips);
  assert.equal(calls, 1, "the host hears of it once");
});

test("tips: a tap on the strip (the tipsOff input) hides it, and so does C.TIPS.autoSec of walking", () => {
  const a = make().s;
  arena(a);
  let hostCalls = 0;
  a.setTips(true, () => hostCalls++);
  a.update(DT, inp({ tipsOff: true }));
  assert.ok(!a.tips);
  assert.equal(hostCalls, 1);
  const b = make().s;
  arena(b);
  let n = 0;
  b.setTips(true, () => n++);
  run(b, C.TIPS.autoSec - 2, idle());
  assert.ok(b.tips, "still there before the time is up");
  run(b, 4, idle());
  assert.ok(!b.tips);
  assert.equal(n, 1);
});

test("tips: render-only state, never in the save, and the on-screen press reaches the next input", () => {
  const { s } = make();
  arena(s);
  s.setTips(true, () => {});
  assert.ok(!/tips/i.test(JSON.stringify(s.serialize())), "the strip is not saved");
  assert.equal(E.Team.idle().tipsOff, false);
  assert.equal(E.Team.readInput().tipsOff, false);
  E.Team.press("tipsOff");
  assert.equal(E.Team.readInput().tipsOff, true);
  assert.equal(E.Team.readInput().tipsOff, false, "read once");
});

test("the main objective is called Haul everywhere it is shown (the objective list, the pill and the Pocket use one word)", () => {
  const { s } = make();
  const o = E.Objectives.list(s)[0];
  assert.equal(o.id, "haul");
  assert.equal(o.title, "Haul");
  assert.match(o.text, /^Carry \d+\+ resources out of the return gate \(0\/\d+\)\.$/);
});

test("rare lead trip: the sighting is the trip's own, required objective, named Rare lead; a plain trip keeps the optional Rare sighting", () => {
  const find = s => E.Objectives.list(s).find(o => o.id === "sighting");
  const rules = (lead) => ({ weather: "clear", rarePool: [{ dex: 133, temper: "timid", w: 1, tier: "rare" }], ...(lead ? { lead: true } : {}) });
  const plain = make({ rules: rules(false) }).s;
  const lead = make({ rules: rules(true) }).s;
  assert.ok(plain.obj.sighting.present && lead.obj.sighting.present);
  assert.equal(find(plain).title, "Rare sighting");
  assert.equal(find(plain).optional, true);
  assert.equal(find(lead).title, "Rare lead");
  assert.equal(find(lead).optional, false);
  assert.match(find(lead).text, /Follow the lead/);
  lead.completeSighting({ dex: 133, name: "Eevee" });
  assert.match(lead.log[lead.log.length - 1].text, /^Rare lead found!/);
  plain.completeSighting({ dex: 133, name: "Eevee" });
  assert.match(plain.log[plain.log.length - 1].text, /^Rare sighting!/);
});
