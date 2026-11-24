// Tests of the walk's markers (js/explore/markers.js): which marker shows (pure state logic), where a compass marker sits (clamp to the
// screen edge, safe areas, HUD zones, fade), the "rescued" moment, the code-drawn fallbacks and the cost per frame.
// They run on real sessions of the module in a vm with a minimal stub G (no DOM): the canvas is a recorder.
//   node --test tests/explore-markers.test.cjs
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
    ...["config", "rng", "mapgen", "status", "traversal", "supplies", "hazards", "camps", "abilities", "team", "wild", "objectives", "session", "markers"].map((f) => `js/explore/${f}.js`),
  ];
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  return vm.runInContext("G", ctx);
}
const G = boot();
const E = G.Explore,
  C = E.Config,
  MK = E.Markers,
  TS = C.TS,
  M = C.MARKERS;

const TEAM = () => [1, 2, 3].map((id) => ({ id, dex: [4, 16, 25][id - 1], role: ["Battler", "Scout", "Charmer"][id - 1], level: 8, friendship: 0, stamina: 10 }));
const session = (seed = 1234, biome = "meadow") =>
  E.start({ seed, biome, region: "t", team: TEAM(), supplies: { berries: 3, medicine: 1, bait: 1, tools: 1, balls: 2 }, rules: { weather: "clear" }, onEncounter() {}, onFinish() {} });
/** A session whose map has every optional objective (looks through seeds). */
function full() {
  for (let seed = 1; seed < 400; seed++) {
    const s = session(seed);
    if (s.map.injured && s.map.landmark && s.map.spawns.some((x) => x.rare)) return s;
  }
  throw new Error("no map with every objective");
}
/** A canvas that records every call (and accepts any property). */
function rec() {
  const calls = [];
  const target = { calls, imageSmoothingEnabled: false };
  return new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : (...a) => (calls.push([k, ...a]), undefined)),
    set: (t, k, v) => ((t[k] = v), true),
  });
}
const names = (c) => c.calls.map((x) => x[0]);
const setArt = (on) => C.setArt(on ? (g, id) => ({ img: { width: 32, id }, w: 16, h: 16, dx: 0, dy: 0 }) : null);
const SA0 = { top: 0, right: 0, bottom: 0, left: 0 };

test("config: every marker has art id, size and animation data", () => {
  for (const k of Object.keys(M.art)) assert.match(M.art[k], /^(mark-[a-z]+|icon-legend)$/, k); // icon-legend: the guardian of a legend trail (docs/ART_PROMPTS.md section 17)
  assert.deepEqual(Object.values(M.art).sort(), ["icon-legend", "mark-gate", "mark-injured", "mark-landmark", "mark-leader", "mark-objective", "mark-rescued", "mark-sighting"]);
  for (const k of ["leader", "injured", "rescued", "sighting", "objective", "legend", "badge", "edge", "row"]) assert.ok(M.size[k] > 0, k);
  assert.ok(M.compact > 0 && M.compact < 1 && M.rescuedShow > 0);
});

test("which marker shows: rescue, landmark, rare sighting and the objective-list icons follow the state, never the fog alone", () => {
  const s = full();
  assert.equal(MK.rescueMark(s), "injured");
  s.obj.rescue.state = "carrying";
  assert.equal(MK.rescueMark(s), "carried", "carried: no marker on the ground (the leader's gets smaller)");
  s.obj.rescue.state = "done";
  assert.equal(MK.rescueMark(s), "done");
  s.obj.rescue.present = false;
  assert.equal(MK.rescueMark(s), "", "a map without a rescue never shows one");
  assert.equal(MK.landmarkMark(s), true);
  s.obj.landmark.done = true;
  assert.equal(MK.landmarkMark(s), false, "a surveyed landmark has no flag");
  const rare = s.wild.find((w) => w.rare),
    common = s.wild.find((w) => !w.rare);
  assert.equal(MK.wildMark(s, rare), true);
  if (common) assert.equal(MK.wildMark(s, common), false, "only the rare Pokémon is the sighting");
  rare.gone = true;
  assert.equal(MK.wildMark(s, rare), false);
  rare.gone = false;
  s.obj.sighting.done = true;
  assert.equal(MK.wildMark(s, rare), false, "after the sighting the binoculars are gone");
  assert.equal(MK.sightingProgress({ obs: 0 }), 0);
  assert.equal(MK.sightingProgress({ obs: -999 }), 0);
  assert.equal(MK.sightingProgress({ obs: C.WILD.sightingTime / 2 }), 0.5);
  assert.equal(MK.sightingProgress({ obs: 99 }), 1);
  // the rows of the objective list
  const list = E.Objectives.list(full());
  const rows = Object.fromEntries(list.map((o) => [o.id, MK.rowMark(o)]));
  assert.deepEqual(rows, { haul: "objective", sighting: "sighting", landmark: "landmark", rescue: "injured" });
  assert.equal(MK.rowMark({ id: "rescue", done: true }), "rescued", "the heart is the done state of the rescue line");
  assert.equal(MK.rowMark({ id: "other" }), "");
});

test("compass targets: the return gate is always known, the landmark only once seen and not yet surveyed, nothing during an encounter", () => {
  const s = full(),
    mp = s.map,
    out = [];
  s.seen.fill(0);
  let n = MK.compassTargets(s, out);
  assert.equal(n, 1, "the gate alone while the landmark ground is unseen");
  assert.equal(out[0].id, "gate");
  assert.deepEqual([out[0].x, out[0].y], [(mp.ret.tx + 0.5) * TS, (mp.ret.ty + 0.5) * TS]);
  assert.equal(out[0].ready, false, "the haul is not complete");
  s.seen[mp.landmark.ty * mp.w + mp.landmark.tx] = 1;
  n = MK.compassTargets(s, out);
  assert.deepEqual(out.slice(0, n).map((o) => o.id), ["gate", "landmark"]);
  const slot = out[1];
  MK.compassTargets(s, out);
  assert.equal(out[1], slot, "the same slot objects are reused: nothing allocated per frame");
  s.obj.landmark.done = true;
  assert.equal(MK.compassTargets(s, out), 1, "a surveyed landmark is not pointed at any more");
  s.res.berries = 6;
  MK.compassTargets(s, out);
  assert.equal(out[0].ready, true, "a complete haul makes the gate marker the strong one");
  s.res.berries = 0;
  s.obj.rescue.state = "carrying";
  MK.compassTargets(s, out);
  assert.equal(out[0].ready, true, "carrying an injured Pokémon: the gate is the objective too");
  s.mode = "encounter";
  assert.equal(MK.compassTargets(s, out), 0);
});

test("the rescued moment: a state change shows it for a few seconds; a resumed walk never replays it", () => {
  const mk = () => MK.stateOf({});
  // loaded already rescued: the first call only learns the state
  let s = full(),
    m = mk();
  s.obj.rescue.state = "done";
  assert.equal(MK.rescueEvent(m, s, 10), null);
  assert.equal(MK.rescueEvent(m, s, 11), null);
  // healed on the spot
  s = full();
  m = mk();
  assert.equal(MK.rescueEvent(m, s, 5), null, "nothing while it waits");
  s.obj.rescue.state = "done";
  const ev = MK.rescueEvent(m, s, 6);
  assert.ok(ev && ev.heal && !ev.follow && ev.age === 0);
  assert.deepEqual([ev.x, ev.y], [(s.map.injured.tx + 0.5) * TS, (s.map.injured.ty + 1) * TS - 4], "over the spot where it lay");
  assert.equal(ev.dex, s.map.injured.dex);
  assert.ok(Math.abs(MK.rescueEvent(m, s, 7).age - 1) < 1e-9);
  assert.equal(MK.rescueEvent(m, s, 6 + M.rescuedShow + 0.1), null, "over after the show time");
  // handed over at a gate: it follows the leader
  s = full();
  m = mk();
  s.obj.rescue.state = "carrying";
  MK.rescueEvent(m, s, 1);
  s.obj.rescue.state = "done";
  const ev2 = MK.rescueEvent(m, s, 2);
  assert.ok(ev2 && ev2.follow && !ev2.heal);
});

test("edge(): a target on screen is hidden, one off screen is clamped to the edge, points at it and fades in over C.MARKERS.edge.fade px", () => {
  const o = { a: 0, x: 0, y: 0, ang: 0, below: false },
    W = 1440,
    H = 900,
    half = 15;
  MK.edge(o, 700, 400, W, H, SA0, half, [], 0);
  assert.equal(o.a, 0, "inside the screen: no marker");
  MK.edge(o, W + 5, H / 2, W, H, SA0, half, [], 0);
  assert.ok(o.a > 0 && o.a < 0.2, "just past the edge: it begins to appear");
  assert.ok(o.x <= W - half - M.edge.pad && o.x > W - 80, "inside the screen, against its right edge: " + o.x);
  MK.edge(o, W + 500, H / 2, W, H, SA0, half, [], 0);
  assert.equal(o.a, 1);
  assert.ok(Math.abs(o.ang) < 1e-9, "points right");
  assert.ok(Math.abs(o.y - H / 2) < 1e-6);
  // up and to the left: on the corner, the chevron points diagonally to the target
  MK.edge(o, -2000, -1500, W, H, SA0, half, [], 0);
  assert.ok(o.x >= half && o.y >= half && o.x < 200 && o.y < 200, "against the top-left corner: " + o.x + "," + o.y);
  assert.ok(o.ang < -Math.PI / 2 && o.ang > -Math.PI, "pointing up-left");
  assert.equal(o.below, true, "in the top half the distance label goes under the icon");
  MK.edge(o, W / 2, H + 900, W, H, SA0, half, [], 0);
  assert.equal(o.below, false, "at the bottom the label goes above it");
  // a marker is never outside the screen, whatever the target (sweep)
  for (let a = 0; a < 6.28; a += 0.07)
    for (const d of [900, 1500, 5000]) {
      MK.edge(o, W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d, W, H, SA0, half, [], 0);
      assert.ok(o.x >= half && o.x <= W - half && o.y >= half && o.y <= H - half, `inside the screen at angle ${a.toFixed(2)}`);
    }
});

test("edge(): safe areas keep it off the notch and the home bar; HUD zones push it along the edge to free ground", () => {
  const o = { a: 0, x: 0, y: 0, ang: 0, below: false },
    W = 390,
    H = 844,
    half = 12;
  const sa = { top: 47, right: 0, bottom: 34, left: 0 };
  MK.edge(o, W / 2, -3000, W, H, sa, half, [], 0);
  assert.ok(o.y >= sa.top + half, "under the notch: " + o.y);
  MK.edge(o, W / 2, H + 3000, W, H, sa, half, [], 0);
  assert.ok(o.y <= H - sa.bottom - half, "over the home bar: " + o.y);
  // the fade starts at the SAFE area, not at the physical screen edge
  MK.edge(o, W / 2, sa.top - 20, W, H, sa, half, [], 0);
  assert.ok(o.a > 0, "past the safe area it already appears");
  // zones: the team cards at the top-left, the minimap at the top-right
  const zones = [10, 10, 150, 140, 296, 10, 90, 90];
  MK.edge(o, 60, -3000, W, H, SA0, half, zones.slice(0, 4), 4);
  const hits = (x, y, z) => {
    const [bx, by, bw, bh] = [x - half - 4, o.below ? y - half - 4 : y - half - 18, half * 2 + 8, half * 2 + 22];
    for (let i = 0; i < z.length; i += 4) if (bx < z[i] + z[i + 2] && bx + bw > z[i] && by < z[i + 1] + z[i + 3] && by + bh > z[i + 1]) return true;
    return false;
  };
  assert.equal(hits(o.x, o.y, zones.slice(0, 4)), false, "it slid clear of the team cards");
  assert.ok(o.x > 150 || o.y > 140, "...along the edge, not onto them");
  MK.edge(o, 330, -3000, W, H, SA0, half, zones, 8);
  assert.equal(hits(o.x, o.y, zones), false, "and clear of both zones");
  // a target far from every zone is not moved
  MK.edge(o, W / 2, -3000, W, H, SA0, half, zones, 8);
  assert.ok(Math.abs(o.x - W / 2) < 1, "free ground: stays on the ray");
  // the angle always points from the icon (after sliding) to the target
  MK.edge(o, 60, -3000, W, H, SA0, half, zones, 8);
  const tx = 60,
    ty = -3000;
  assert.ok(Math.abs(o.ang - Math.atan2(ty - o.y, tx - o.x)) < 1e-9);
});

test("fallback: with no art source every marker draws a code-drawn shape; with art it draws the picture; neither throws or logs", () => {
  for (const key of Object.keys(M.art)) {
    setArt(false);
    const c = rec();
    assert.equal(MK.icon(c, key, 50, 50, 30, false), false, key + " has no picture");
    assert.ok(c.calls.length >= 2 && !names(c).includes("drawImage"), key + " is drawn in code");
    setArt(true);
    const d = rec();
    assert.equal(MK.icon(d, key, 50, 50, 30, false), true);
    assert.deepEqual(names(d), ["drawImage"]);
    const [, img, x, y, w, h] = d.calls[0];
    assert.deepEqual([img.id, x, y, w, h], [M.art[key], 35, 35, 30, 30], key + " is centred on its point at the asked size");
  }
  setArt(true);
  const f = rec();
  MK.icon(f, "gate", 100, 40, 30, true);
  assert.ok(names(f).includes("scale") && f.calls.find((x) => x[0] === "scale")[1] === -1, "flip mirrors it (the gate's arrow)");
  assert.equal(names(f).filter((n) => n === "save").length, names(f).filter((n) => n === "restore").length);
  C.setArt(() => {
    throw new Error("boom");
  });
  assert.equal(MK.icon(rec(), "sighting", 1, 1, 20), false, "a source that fails counts as none");
  // smoothing: smaller than the picture is smooth, bigger is crisp, and the previous setting is restored
  setArt(true);
  const g = rec();
  g.imageSmoothingEnabled = false;
  MK.icon(g, "objective", 0, 0, 20);
  assert.equal(g.imageSmoothingEnabled, false, "the previous setting is restored");
  setArt(false);
});

test("leader marker: art or the old triangle, smaller while carrying; the label markers and the objective-list icon fall back too", () => {
  setArt(true);
  let c = rec();
  MK.drawLeader(c, 100, 200, false);
  const big = c.calls.find((x) => x[0] === "drawImage");
  MK.drawLeader((c = rec()), 100, 200, true);
  const small = c.calls.find((x) => x[0] === "drawImage");
  assert.ok(small[4] < big[4] && Math.abs(small[4] / big[4] - M.carryScale) < 0.05, "smaller while the team carries the injured Pokémon");
  assert.ok(Number.isFinite(big[2]) && Number.isFinite(big[3]), "a real position");
  assert.ok(Math.abs(big[3] + big[5] * 0.91 - 200) <= 1, "the picture's tip sits at the asked point");
  setArt(false);
  MK.drawLeader((c = rec()), 100, 200, false);
  assert.ok(names(c).includes("fill") && !names(c).includes("drawImage"), "the triangle it always had");
  // label markers: every kind draws, with and without art; the ring and the flag only when asked
  for (const art of [true, false]) {
    setArt(art);
    for (const mark of ["injured", "sighting", "objective", "rescued"]) {
      c = rec();
      MK.drawLabelMark(c, mark, 300, 200, 1, 3.3, 0, false);
      assert.ok(c.calls.length > 0, mark);
    }
    c = rec();
    MK.drawLabelMark(c, "sighting", 300, 200, 1, 0, 0.5, true);
    assert.ok(names(c).filter((n) => n === "arc").length >= (art ? 2 : 3), "a progress ring (background + progress)");
    c = rec();
    MK.drawLabelMark(c, "injured", 300, 200, 1, 0, 0, false);
    assert.ok(!names(c).includes("arc") || !art, "no ring without progress");
  }
  // phone factor
  setArt(true);
  const size = (k) => {
    const c = rec();
    MK.drawLabelMark(c, "sighting", 300, 200, k, 0, 0, false); // no pulse: the drawn size is the plain one
    return c.calls.find((x) => x[0] === "drawImage")[4];
  };
  assert.ok(Math.abs(size(M.compact) / size(1) - M.compact) < 0.05, "the phone factor scales it");
  // objective list
  const row = { id: "rescue", done: true };
  setArt(false);
  assert.equal(MK.rowIcon(rec(), row, 0, 0, 16), false, "no art: the caller keeps its text glyph");
  setArt(true);
  c = rec();
  assert.equal(MK.rowIcon(c, row, 5, 6, 16), true);
  assert.equal(c.calls[0][1].id, "mark-rescued", "the heart for a rescue that is done");
  assert.equal(MK.rowIcon(rec(), { id: "nothing" }, 0, 0, 16), false);
  setArt(false);
});

test("reduced motion (the calm setting) makes the markers still", () => {
  const was = G.Settings;
  G.Settings = { get: (k) => k === "calm" };
  try {
    assert.equal(MK.wob("leader", 1.234), 0);
  } finally {
    G.Settings = was;
  }
  const v = MK.wob("leader", 1.234);
  assert.ok(Number.isFinite(v) && v !== 0 && Math.abs(v) <= M.bob.leader[0], "a finite bob within its amplitude: " + v);
  for (const k of Object.keys(M.bob)) assert.ok(Number.isFinite(MK.wob(k, 2.5, 0.3)), k);
});

/** A fake camera and a session standing at a given world point, for drawEdge. */
function stage(s, cx, cy, w = 1440, h = 900, scale = 1.875) {
  const l = s.leader();
  s.members.forEach((m) => ((m.x = cx), (m.y = cy)));
  G.Camera = { scale, left: () => cx - w / 2 / scale, top: () => cy - h / 2 / scale };
  return l;
}

test("compass markers: off-screen gate and landmark draw with a chevron and the distance in tiles; on screen they draw nothing", () => {
  setArt(true);
  const s = full(),
    mp = s.map,
    rs = {};
  s.seen[mp.landmark.ty * mp.w + mp.landmark.tx] = 1;
  // team right at the gate: it is on screen, nothing is drawn
  stage(s, (mp.ret.tx + 0.5) * TS, (mp.ret.ty + 0.5) * TS);
  let c = rec();
  MK.drawEdge(c, s, rs, 1440, 900, SA0, 1);
  assert.ok(!c.calls.some((x) => x[0] === "drawImage" && x[1].id === "mark-gate"), "the gate is on screen: no compass marker");
  // team far from the gate: the marker, its distance and a chevron
  stage(s, (mp.ret.tx + 0.5) * TS + 40 * TS, (mp.ret.ty + 0.5) * TS + 3 * TS);
  c = rec();
  MK.drawEdge(c, s, rs, 1440, 900, SA0, 1);
  const gate = c.calls.find((x) => x[0] === "drawImage" && x[1].id === "mark-gate");
  assert.ok(gate, "the gate marker is drawn");
  const label = c.calls.find((x) => x[0] === "fillText");
  assert.match(label[1], /^\d+ tiles$/);
  assert.ok(Math.abs(+label[1].split(" ")[0] - Math.round(Math.hypot(40 * TS, 3 * TS) / TS)) <= 1, "the distance in tiles: " + label[1]);
  assert.ok(c.calls.some((x) => x[0] === "stroke") && c.calls.some((x) => x[0] === "closePath"), "a chevron");
  assert.ok(c.calls.find((x) => x[0] === "scale" && x[1] === -1), "the gate is on the left: its arrow is mirrored to point left");
  // the font is the HUD's readable sans font
  assert.match(c.font, /11px/);
  // without art the same markers are code-drawn; nothing throws
  setArt(false);
  c = rec();
  MK.drawEdge(c, s, rs, 1440, 900, SA0, 1);
  assert.ok(!names(c).includes("drawImage") && names(c).includes("fillText"), "code-drawn compass with its distance");
  // the landmark does not show while its ground is unseen
  s.seen.fill(0);
  setArt(true);
  stage(s, (mp.ret.tx + 0.5) * TS + 40 * TS, (mp.ret.ty + 0.5) * TS);
  c = rec();
  MK.drawEdge(c, s, rs, 1440, 900, SA0, 1);
  assert.ok(!c.calls.some((x) => x[0] === "drawImage" && x[1].id === "mark-landmark"), "undiscovered: no marker");
  // an encounter hides them
  s.mode = "encounter";
  c = rec();
  MK.drawEdge(c, s, rs, 1440, 900, SA0, 1);
  assert.equal(c.calls.length, 0);
  setArt(false);
});

test("compass markers avoid the HUD's rectangles and phone safe areas", () => {
  setArt(true);
  const s = full(),
    mp = s.map,
    rs = { zones: [10, 10, 236, 190, 1300, 10, 134, 134] };
  for (const [dx, dy] of [[0, -60], [-60, 0], [60, 0], [0, 60], [-60, -60], [60, -60], [-45, -50]]) {
    stage(s, (mp.ret.tx + 0.5) * TS - dx * TS, (mp.ret.ty + 0.5) * TS - dy * TS);
    const c = rec();
    MK.drawEdge(c, s, rs, 1440, 900, { top: 20, right: 10, bottom: 30, left: 10 }, 2);
    const im = c.calls.find((x) => x[0] === "drawImage" && x[1].id === "mark-gate");
    assert.ok(im, `drawn for ${dx},${dy}`);
    const tr = c.calls.filter((q) => q[0] === "translate"); // the icon is drawn around its own centre (nested when mirrored)
    const [x, y, w, h] = [im[2] + tr.reduce((a, q) => a + q[1], 0), im[3] + tr.reduce((a, q) => a + q[2], 0), im[4], im[5]];
    assert.ok(x >= 10 && y >= 20 && x + w <= 1430 && y + h <= 870, `inside the safe area ${[x, y, w, h]} for ${dx},${dy}`);
    for (let i = 0; i < rs.zones.length; i += 4) {
      const zx = rs.zones[i], zy = rs.zones[i + 1], zw = rs.zones[i + 2], zh = rs.zones[i + 3];
      assert.ok(!(x < zx + zw && x + w > zx && y < zy + zh && y + h > zy), `clear of the HUD zone ${i / 4} for ${dx},${dy}`);
    }
  }
  setArt(false);
});

test("cost: drawing the markers allocates nothing that grows (scratch objects and the flat zone list are reused)", () => {
  setArt(true);
  const s = full(),
    mp = s.map,
    rs = { zones: [10, 10, 236, 190, 1300, 10, 134, 134] };
  s.seen[mp.landmark.ty * mp.w + mp.landmark.tx] = 1;
  stage(s, (mp.ret.tx + 0.5) * TS + 40 * TS, (mp.ret.ty + 0.5) * TS + 30 * TS);
  MK.drawEdge(rec(), s, rs, 1440, 900, SA0, 1);
  const mk = MK.stateOf(rs),
    tg = mk.tg.slice(),
    z = mk.z,
    len = z.length,
    pos = mk.pos;
  for (let i = 0; i < 3000; i++) MK.drawEdge(rec(), s, rs, 1440, 900, SA0, i / 60);
  assert.equal(mk.z, z, "the zone scratch is the same array");
  assert.equal(z.length, len, "and it did not grow");
  assert.equal(mk.pos, pos);
  assert.deepEqual(mk.tg.map((x, i) => x === tg[i]), tg.map(() => true), "the target slots are the same objects");
  assert.equal(mk.tg.length, tg.length);
  // a frame draws a handful of pictures at most
  const c = rec();
  MK.drawEdge(c, s, rs, 1440, 900, SA0, 2);
  assert.ok(c.calls.filter((x) => x[0] === "drawImage").length <= 2);
  setArt(false);
});

test("prime(): asks the art source for every marker picture once (so nothing pops in), and is harmless without one", () => {
  const asked = [];
  C.setArt((g, id, res) => (asked.push(g + "/" + id), null));
  MK.prime();
  for (const id of Object.values(M.art)) assert.ok(asked.includes("icons/" + id), id);
  setArt(false);
  assert.doesNotThrow(() => MK.prime());
});

test("pages and the bundle load markers.js after the module's rules and before the HUD; dev-explore.html also gets the art loader and the list of the art", () => {
  for (const page of ["dev-park.html", "dev-explore.html"]) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    const at = (f) => html.indexOf(`src="js/explore/${f}.js"`);
    assert.ok(at("markers") > at("session") && at("markers") < at("hud") && at("hud") < at("render"), page);
  }
  const ex = fs.readFileSync(path.join(root, "dev-explore.html"), "utf8");
  const i = (s) => ex.indexOf(s);
  assert.ok(i('src="assets/park/manifest.js') > 0 && i('src="assets/park/manifest.js') < i("js/core/util.js"), "the manifest is a plain script before everything");
  assert.match(ex, /src="assets\/park\/manifest\.js\?v=[0-9a-f]{10}"/, "versioned: a browser that cached an older manifest asks for the new one");
  assert.ok(i("js/park/art-reduce.js") > 0 && i("js/park/art-reduce.js") < i("js/park/art.js"), "art-reduce.js before art.js (art.js needs it)");
  assert.match(fs.readFileSync(path.join(root, "tools/build_park.js"), "utf8"), /'session', 'markers', 'hud', 'render'/);
});

test("js/explore does not depend on js/park: the markers only use the module's own hook", () => {
  for (const f of ["markers", "hud", "render"]) {
    const src = fs.readFileSync(path.join(root, "js/explore", f + ".js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    assert.ok(!/G\.Park\b/.test(src), f + ".js reads G.Park");
  }
});
