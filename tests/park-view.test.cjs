// Headless tests of the CAMERA of the park scene (js/park/view.js): crisp zoom levels, fit, clamping to the map, anchored zoom,
// pointer <-> world <-> tile round trips at several zooms and pans, and the numbers copied into the shared G.Camera.
//   node --test tests/park-view.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const V = G.Park.View,
  M = G.Park.Map;
const TS = M.TS;
const near = (a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b}`);

/** A view on a screen, looking at the map of an expansion step (its world rectangle). */
function viewOf(step, w = 1440, h = 830, dpr = 1) {
  const sc = M.build('meadow', 7, step);
  const v = V.create();
  v.resize(w, h, dpr);
  v.setMap(sc.world);
  return { v, sc };
}
/** The shared camera as the game's G.Camera has it (left() and top() are what pickers read). */
const cam = () => ({
  x: 0,
  y: 0,
  scale: 1,
  w: 0,
  h: 0,
  dpr: 1,
  left() {
    return this.x - this.w / 2;
  },
  top() {
    return this.y - this.h / 2;
  },
});

test('zoom levels: whole and half steps only, increasing, each one a crisp multiple of the art pixel', () => {
  assert.ok(V.LEVELS.length >= 6);
  for (let i = 0; i < V.LEVELS.length; i++) {
    assert.equal((V.LEVELS[i] * 2) % 1, 0, `${V.LEVELS[i]} is a whole or half step`);
    if (i) assert.ok(V.LEVELS[i] > V.LEVELS[i - 1]);
  }
  assert.ok(V.LEVELS.includes(1) && V.LEVELS.includes(2) && V.LEVELS.includes(3));
  // a level is device pixels per art pixel: on a screen of any pixel ratio the scale is exactly level / (2 * dpr)
  for (const dpr of [1, 1.5, 2]) {
    const { v } = viewOf(0, 1440, 830, dpr);
    for (const L of V.LEVELS) {
      v.setLevel(L);
      near(v.scale * dpr * G.Sprites.PX, L, 1e-9, `dpr ${dpr}`);
    }
  }
});

test('fit: the largest level at which the whole map is on screen, centred; a view nobody moved refits on resize and on a bigger map', () => {
  let { v, sc } = viewOf(0, 1440, 830);
  assert.equal(v.level, 3, 'the starting park fills the screen as before');
  assert.equal(v.fitted, true);
  eq(v.center, { x: sc.world.w / 2, y: sc.world.y + sc.world.h / 2 });
  ({ v, sc } = viewOf(0, 390, 844, 2));
  assert.equal(v.level, 2, 'a phone');
  ({ v, sc } = viewOf(7, 1440, 830));
  assert.equal(v.level, 1.5, 'the largest park, whole, on a laptop');
  ({ v, sc } = viewOf(7, 390, 844, 2));
  assert.equal(v.level, 1, 'and on a phone');
  // the map grows (an expansion bought while fitted): the view fits the new map
  ({ v, sc } = viewOf(0, 1440, 830));
  v.setMap(M.build('meadow', 7, 7).world);
  assert.equal(v.level, 1.5);
  v.resize(2000, 1200, 1);
  assert.equal(v.level, 2.5, 'a bigger window: a bigger level');
  // a moved view keeps what the player chose
  v.zoom(1);
  const l = v.level;
  v.resize(1000, 700, 1);
  assert.equal(v.fitted, false);
  assert.equal(v.level, l);
  v.fit();
  assert.equal(v.fitted, true);
});
const eq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));

test('clamp: the view never leaves the map; a map smaller than the screen is centred on that axis', () => {
  const { v, sc } = viewOf(7, 1440, 830);
  v.zoom(1);
  v.zoom(1);
  v.zoom(1); // level 3: the map is bigger than the screen
  const m = V.MARGIN;
  for (const [dx, dy] of [[1e6, 1e6], [-1e6, -1e6], [1e6, -1e6], [-1e6, 1e6]]) {
    v.pan(dx, dy);
    const r = v.visible();
    assert.ok(r.x0 >= sc.world.x - m - 1e-6 && r.x1 <= sc.world.x + sc.world.w + m + 1e-6, 'x inside the map');
    assert.ok(r.y0 >= sc.world.y - m - 1e-6 && r.y1 <= sc.world.y + sc.world.h + m + 1e-6, 'y inside the map');
  }
  // a small map on a big screen: no free panning
  const small = viewOf(0, 1440, 830);
  small.v.zoom(-1);
  small.v.zoom(-1);
  const c0 = small.v.center;
  small.v.pan(300, -200);
  eq(small.v.center, c0);
  // panning follows the finger: dragging right shows what is on the left
  const big = viewOf(7, 1440, 830);
  big.v.setLevel(3);
  big.v.centerOn(700, 100);
  const before = big.v.center.x;
  big.v.pan(50, 0);
  assert.ok(big.v.center.x < before);
  near(before - big.v.center.x, 50 / big.v.scale, 1e-6);
});

test('zoom: one level at a time, anchored on the pointer, never past the ends', () => {
  const { v } = viewOf(7, 1440, 830);
  v.setLevel(2);
  v.centerOn(700, 400);
  for (const [sx, sy] of [[720, 415], [100, 100], [1300, 700]]) {
    const at = v.worldAt(sx, sy);
    const lvl = v.level;
    v.zoom(1, sx, sy);
    assert.ok(v.level > lvl);
    const now = v.worldAt(sx, sy);
    near(now.x, at.x, 0.01, 'the point under the pointer stays');
    near(now.y, at.y, 0.01);
    v.zoom(-1, sx, sy);
  }
  v.setLevel(V.LEVELS[V.LEVELS.length - 1]);
  v.zoom(1);
  assert.equal(v.level, V.LEVELS[V.LEVELS.length - 1]);
  v.setLevel(V.LEVELS[0]);
  v.zoom(-1);
  assert.equal(v.level, V.LEVELS[0]);
  v.setLevel(2.4);
  assert.ok(V.LEVELS.includes(v.level), 'a level that is not in the table snaps to one');
});

test('pointer, world and tile: one transform that round-trips at several zooms, pans and pixel ratios', () => {
  for (const dpr of [1, 2]) {
    const { v, sc } = viewOf(7, 1200, 800, dpr);
    for (const L of [1, 1.5, 2, 3, 4, 6])
      for (const [px, py] of [[0, 0], [600, 400], [5000, -300], [-2000, 2000]]) {
        v.setLevel(L);
        v.pan(px, py);
        for (const [sx, sy] of [[0, 0], [600, 400], [1199, 799], [123.5, 456.25]]) {
          const w = v.worldAt(sx, sy),
            s = v.screenAt(w.x, w.y);
          near(s.x, sx, 1e-6, `level ${L}`);
          near(s.y, sy, 1e-6);
          const t = v.tileAt(sx, sy, TS);
          eq(t, { x: Math.floor(w.x / TS), y: Math.floor(w.y / TS) });
          // the middle of that tile lands on the same tile again
          const mid = v.screenAt((t.x + 0.5) * TS, (t.y + 0.5) * TS);
          eq(v.tileAt(mid.x, mid.y, TS), t);
        }
        // a tile of the new land (north strip, negative y) is a negative tile
        const c = v.screenAt(10 * TS + 5, -3 * TS + 5);
        eq(v.tileAt(c.x, c.y, TS), { x: 10, y: -3 });
      }
    assert.ok(sc.world.y < 0);
  }
});

test('the shared camera gets the same numbers: whatever reads G.Camera agrees with the view', () => {
  const { v } = viewOf(7, 1440, 830, 2);
  v.setLevel(3);
  v.pan(-120, 80);
  const c = v.sync(cam());
  near(c.scale, v.scale);
  near(c.dpr, 2);
  near(c.w * c.scale, 1440, 1e-6);
  near(c.h * c.scale, 830, 1e-6);
  for (const [sx, sy] of [[0, 0], [700, 300], [1439, 829]]) {
    const w = v.worldAt(sx, sy);
    near(c.left() + sx / c.scale, w.x, 1e-6);
    near(c.top() + sy / c.scale, w.y, 1e-6);
  }
});

test('frame: shows a world rectangle at the largest level that fits it (the preview of the new land); reveal moves the least', () => {
  const { v, sc } = viewOf(3, 1440, 830);
  const strip = { x: 28 * TS, y: sc.world.y, w: 5 * TS, h: sc.world.h };
  v.frame(strip, 80);
  assert.ok(v.level <= V.KEYS.frameCap);
  const r = v.visible();
  assert.ok(r.x0 <= strip.x && r.x1 >= strip.x + strip.w, 'the strip is on screen');
  assert.equal(v.fitted, false);
  // reveal: a point already on screen changes nothing, one off screen scrolls just enough
  v.setLevel(3);
  v.centerOn(300, 100);
  const c0 = v.center;
  v.reveal(c0.x, c0.y);
  eq(v.center, c0);
  v.reveal(c0.x + 5000, c0.y);
  const r2 = v.visible();
  assert.ok(r2.x1 >= Math.min(c0.x + 5000, sc.world.w + V.MARGIN) - 48 - 1);
});

test('the state of a view is kept and restored (a park keeps its camera; a walk lends the shared one and gives it back)', () => {
  const { v } = viewOf(7, 1440, 830);
  v.setLevel(3);
  v.pan(-500, -300);
  const st = JSON.parse(JSON.stringify(v.state()));
  const other = V.create();
  other.resize(1440, 830, 1);
  other.setMap(M.build('meadow', 7, 7).world);
  other.restore(st);
  eq(other.state(), st);
  assert.equal(other.level, 3);
  // a fitted state restores as fitted (and follows the screen)
  const f = viewOf(2, 1440, 830).v.state();
  assert.equal(f.fitted, true);
  const third = V.create();
  third.resize(700, 500, 1);
  third.setMap(M.build('meadow', 7, 2).world);
  third.restore(f);
  assert.equal(third.fitted, true);
  assert.equal(third.level, V.LEVELS.filter(L => (29 * TS * L) / 2 <= 700 && (20 * TS * L) / 2 <= 500).pop());
  // garbage is ignored
  third.restore(null);
  third.restore({ cx: 'x', level: 99, fitted: false });
  assert.ok(V.LEVELS.includes(third.level));
});

test('the keys table: speeds and thresholds are data', () => {
  assert.ok(V.KEYS.panSpeed > 100 && V.KEYS.wheelStep > 0 && V.KEYS.pinchStep > 1 && V.KEYS.dragStart >= 3);
});
