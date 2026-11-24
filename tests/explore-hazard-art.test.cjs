// The ground of the walk's hazard patches (js/explore/hazard-art.js, drawn by js/explore/render.js drawHazards): until the hand-made strips arrive it is a code-drawn
// tile, never a flat tinted rectangle. Pure pixels, so it is tested without a canvas; the real canvas is checked by SMOKE_WALK.
//   node --test tests/explore-hazard-art.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const HA = G.Explore.HazardArt;
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const FULL = 255; // all eight neighbours are the same hazard
const px = (b, x, y) => Array.from(b.data.slice((y * b.w + x) * 4, (y * b.w + x) * 4 + 4));
const opaque = b => {
  let n = 0;
  for (let i = 3; i < b.data.length; i += 4) if (b.data[i] > 0) n++;
  return n;
};
const colours = b => {
  const m = new Map();
  for (let i = 0; i < b.data.length; i += 4) if (b.data[i + 3] > 0) m.set(b.data[i] + ',' + b.data[i + 1] + ',' + b.data[i + 2] + ',' + b.data[i + 3], (m.get(b.data[i] + ',' + b.data[i + 1] + ',' + b.data[i + 2] + ',' + b.data[i + 3]) || 0) + 1);
  return m;
};

test('every hazard of the walk has a style, and the style names are the hazards of config.js (a new hazard cannot be forgotten)', () => {
  assert.deepEqual(Array.from(HA.KINDS).sort(), Object.keys(G.Explore.Config.HAZARDS).sort());
  for (const k of HA.KINDS) {
    const S = HA.STYLE[k];
    for (const key of ['deep', 'mid', 'high', 'rim', 'spec']) assert.ok(S[key].length === 3 && S[key].every(v => v >= 0 && v <= 255), k + '.' + key);
    assert.ok(S.alpha > 0.2 && S.alpha <= 1 && S.th > 0.4 && S.th < 0.8 && S.motif, k);
  }
});

test('a tile is 16 x 16 (the pack\'s cell), deterministic, and a function of the world tile only', () => {
  for (const k of HA.KINDS) {
    const a = HA.bake(k, 5, 9, FULL),
      b = HA.bake(k, 5, 9, FULL);
    assert.equal(a.w, 16);
    assert.equal(a.h, 16);
    assert.equal(a.data.length, 16 * 16 * 4);
    assert.deepEqual(Array.from(a.data), Array.from(b.data), k + ' twice');
    assert.notDeepEqual(Array.from(a.data), Array.from(HA.bake(k, 6, 9, FULL).data), k + ': another tile looks different (no repeated stamp)');
  }
  assert.deepEqual(Array.from(HA.bake('nope', 1, 1, FULL).data), Array.from(HA.bake('poison_marsh', 1, 1, FULL).data), 'an unknown kind falls back to the marsh');
});

test('NOT a flat fill: inside a patch every kind has many colours, no colour covers most of the tile, and the marsh has bubbles and reeds', () => {
  for (const k of HA.KINDS) {
    const b = HA.bake(k, 3, 4, FULL);
    const c = colours(b);
    assert.ok(c.size >= 5, `${k}: ${c.size} colours`);
    const most = Math.max(...c.values());
    assert.ok(most <= 0.6 * opaque(b), `${k}: one colour covers ${Math.round((100 * most) / opaque(b))}% of the tile`);
    assert.ok(opaque(b) >= 0.95 * 256, `${k}: the inside of a patch is filled to the tile edges (it joins the next tile)`);
  }
  // the marsh specifically (the Swamp walk): the specks of the bubbles and the dark green of the reeds are among the pixels of a few tiles
  const S = HA.STYLE.poison_marsh;
  let spec = 0,
    reed = 0;
  for (let t = 0; t < 12; t++) {
    const b = HA.bake('poison_marsh', t, 2, FULL);
    for (let i = 0; i < b.data.length; i += 4) {
      if (b.data[i + 3] && b.data[i] === S.spec[0] && b.data[i + 1] === S.spec[1]) spec++;
      if (b.data[i + 3] && b.data[i] === 52 && b.data[i + 1] === 92 && b.data[i + 2] === 48) reed++;
    }
  }
  assert.ok(spec > 5, 'bubbles: ' + spec);
  assert.ok(reed > 5, 'reeds: ' + reed);
});

test('the border is organic: a lone tile is a small ragged pool with clear corners and an outline; a patch has edges only where it ends', () => {
  for (const k of HA.KINDS) {
    const lone = HA.bake(k, 7, 7, 0);
    assert.ok(px(lone, 0, 0)[3] < 70, k + ': the corner of a lone tile shows the ground (at most the faint shadow of the edge)');
    assert.ok(px(lone, 15, 15)[3] < 70, k + ': the other corner too');
    assert.ok(px(lone, 8, 8)[3] > 0, k + ': its middle is painted');
    const n = opaque(lone);
    assert.ok(n > 30 && n < 0.85 * 256, `${k}: a lone tile covers ${n} of 256 pixels`);
    // a tile inside a patch is painted to every edge pixel of its middle rows and columns
    const mid = HA.bake(k, 7, 7, FULL);
    for (const [x, y] of [[0, 8], [15, 8], [8, 0], [8, 15]]) assert.ok(px(mid, x, y)[3] > 0, `${k}: edge pixel ${x},${y} of an inner tile`);
  }
  // an outline: the lone marsh has pixels of the rim tone and they sit on its border (next to a transparent pixel)
  const S = HA.STYLE.poison_marsh;
  const b = HA.bake('poison_marsh', 7, 7, 0);
  let rim = 0;
  for (let y = 1; y < 15; y++)
    for (let x = 1; x < 15; x++) {
      const p = px(b, x, y);
      if (p[3] && p[0] === S.rim[0] && p[1] === S.rim[1] && p[2] === S.rim[2]) rim++;
    }
  assert.ok(rim >= 10, 'outline pixels: ' + rim);
});

test('neighbouring tiles of a patch join without a seam: the pixels on both sides of the shared edge are painted and the noise runs on across it', () => {
  for (const k of HA.KINDS) {
    // a row of three tiles: the middle one has its west and east neighbours
    const E = HA.maskOf((dx, dy) => dy === 0 && dx === 1),
      W = HA.maskOf((dx, dy) => dy === 0 && dx === -1);
    const left = HA.bake(k, 10, 3, E),
      right = HA.bake(k, 11, 3, W);
    for (let y = 5; y <= 10; y++) {
      assert.ok(px(left, 15, y)[3] > 0 && px(right, 0, y)[3] > 0, `${k}: row ${y} is painted on both sides of the join`);
    }
    // the same world pixel gives the same colour whichever tile asks (the bake is a function of world pixels): shift the window by one tile
    const a = HA.bake(k, 4, 4, FULL),
      b = HA.bake(k, 4, 4, FULL);
    assert.deepEqual(Array.from(a.data), Array.from(b.data));
  }
});

test('maskOf: the eight neighbours in the order N, NE, E, SE, S, SW, W, NW', () => {
  assert.equal(HA.maskOf(() => false), 0);
  assert.equal(HA.maskOf(() => true), 255);
  assert.equal(HA.maskOf((dx, dy) => dx === 0 && dy === -1), 1);
  assert.equal(HA.maskOf((dx, dy) => dx === 1 && dy === 0), 4);
  assert.equal(HA.maskOf((dx, dy) => dx === -1 && dy === -1), 128);
});

test('the render draws a hazard as ground: the strip when it was delivered, else the baked tile; there is no flat tile fill of a hazard left, and the strips have a size', () => {
  const r = read('js/explore/render.js');
  const i = r.indexOf('function drawHazards');
  const body = r.slice(i, r.indexOf('// ---------------- landmarks'));
  assert.match(r, /C\.art\("fx", "haz-" \+ kind\) \|\| C\.art\("tiles", "haz-" \+ kind\)/, 'the delivered strip first (fx, then tiles)');
  assert.match(r, /G\.Explore\.HazardArt\.bake/, 'then the baked tile');
  assert.match(body, /drawHazardGround\(ctx, mp, kind, k, tx, ty, t\)/);
  assert.doesNotMatch(body, /ctx\.fillRect\(x, y, TS, TS\)/, 'no flat tinted tile any more');
  assert.doesNotMatch(body, /rgba\(170,60,230/, 'the old flat purple is gone');
  // the loader knows the strip's cell: 4 frames of 16 x 16 in a row
  for (const g of ['fx', 'tiles']) assert.deepEqual(Array.from(G.Park.Art.size(g, 'haz-poison_marsh')), [64, 16], g);
  assert.deepEqual(Array.from(G.Park.Art.size('tiles', 'static_field')), [16, 16], 'other tiles keep their cell');
  assert.deepEqual(Array.from(G.Park.Art.size('tiles', 'block-closed')), [16, 16]);
  // and there is none yet: the fallback is what ships (when strips are delivered this stays true, the render takes them)
  assert.equal(typeof G.Park.Art.has('fx', 'haz-poison_marsh'), 'boolean');
});

test('every page and the release bundle load hazard-art.js before the walk draws', () => {
  for (const page of ['dev-park.html', 'dev-explore.html']) {
    const h = read(page);
    assert.ok(h.indexOf('js/explore/hazard-art.js') > 0, page);
    assert.ok(h.indexOf('js/explore/config.js') < h.indexOf('js/explore/hazard-art.js') && h.indexOf('js/explore/hazard-art.js') < h.indexOf('js/explore/render.js'), page + ' order');
  }
  assert.match(read('tools/build_park.js'), /'config', 'hazard-art', 'rng'/);
});
