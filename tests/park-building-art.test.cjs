// Tests of the code-drawn buildings (js/park/building-art.js): a sprite for the finished building AND its construction site of every
// building id, in the pixel style of the pack, laid out like the delivered art (48 x 48 cell, door at the bottom centre); and of
// the rule that a plot always shows something (map.js) and that the edit overlay never covers it with the old opaque block.
//   node --test tests/park-building-art.test.cjs
// (the real-browser side, the pixels on a canvas of a page opened by double-click, is tools/smoke_park.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const eq = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);
const fx = require('./park-fixtures.cjs');
const { pack } = require('../tools/park_art_coverage.js');
const { opts, wait, bootClean } = require('./park-dom.cjs');

function sprites() {
  const ctx = { console, Math, G: { Sprites: { PX: 2 } } };
  vm.createContext(ctx);
  vm.runInContext(read('js/park/building-art.js'), ctx, { filename: 'building-art.js' });
  return ctx.G.Park.BuildingArt;
}
const BA = sprites();
const hex = (d, i) => '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
const at = (r, x, y) => hex(r.data, (y * r.w + x) * 4);
const solid = (r, x, y) => x >= 0 && y >= 0 && x < r.w && y < r.h && r.data[(y * r.w + x) * 4 + 3] > 0;
const colours = r => {
  const s = new Set();
  for (let i = 0; i < r.w * r.h; i++) if (r.data[i * 4 + 3]) s.add(hex(r.data, i * 4));
  return s;
};
const box = r => {
  let x0 = r.w,
    y0 = r.h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) if (solid(r, x, y)) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  return { x0, y0, x1, y1 };
};
const PACK_IDS = pack().buildings.map(b => b.id.replace(/-construction$/, '')).filter((id, i, a) => a.indexOf(id) === i);

test('building sprites: one for the finished building and one for the construction site of every building of the pack and of habitats.js', () => {
  eq(BA.SIZE, [48, 48]);
  eq([...BA.IDS].sort(), [...PACK_IDS].sort(), 'the nine buildings of the pack (docs/ART_PROMPTS.md 7.5)');
  const G = fx.boot();
  for (const b of Object.values(G.Park.Habitats.BUILDINGS)) assert.ok(BA.IDS.includes(b.art), `${b.name} (${b.art}) has a sprite`);
  for (const id of [...BA.IDS, 'generic']) {
    const fin = BA.pixels(id, true),
      site = BA.pixels(id, false);
    for (const [name, r] of [['built', fin], ['site', site]]) {
      eq([r.w, r.h], [48, 48], `${id} ${name}`);
      assert.equal(r.data.length, 48 * 48 * 4);
      assert.ok([...r.data].filter((v, i) => i % 4 === 3 && v > 0).length > 300, `${id} ${name} is a real picture`);
      assert.ok([...r.data].every((v, i) => i % 4 !== 3 || v === 0 || v === 255), `${id} ${name}: never a half-transparent pixel`);
    }
    assert.notDeepEqual([...fin.data], [...site.data], `${id}: the site is not the finished building`);
  }
});

test('building sprites: the pixel style of the pack: a dark 1 px outline (#1b1528) all round, a small palette, nothing cut by the cell', () => {
  for (const id of [...BA.IDS, 'generic'])
    for (const built of [true, false]) {
      const r = BA.pixels(id, built),
        name = id + (built ? '' : '-construction'),
        b = box(r);
      assert.ok(b.x0 >= 0 && b.y0 >= 0 && b.x1 <= 47 && b.y1 <= 47, `${name}: inside the cell ${JSON.stringify(b)}`);
      // every pixel that touches the transparent outside (or the cell's edge) is the outline colour
      for (let y = 0; y < r.h; y++)
        for (let x = 0; x < r.w; x++)
          if (solid(r, x, y) && (!solid(r, x + 1, y) || !solid(r, x - 1, y) || !solid(r, x, y + 1) || !solid(r, x, y - 1))) assert.equal(at(r, x, y), '#1b1528', `${name}: outline at ${x},${y}`);
      const n = colours(r).size;
      assert.ok(n >= 6 && n <= 40, `${name}: ${n} colours`);
    }
});

test('building sprites: laid out like the art: a 2 x 2 footprint with the door at the bottom centre, ending on the door row', () => {
  for (const id of [...BA.IDS, 'generic'])
    for (const built of [true, false]) {
      const r = BA.pixels(id, built),
        b = box(r),
        name = id + (built ? '' : '-construction');
      assert.ok(b.y1 >= 44 && b.y1 <= 47, `${name}: the visible bottom is on the door row (cell rows 35..47), not above: ${b.y1}`);
      assert.ok(Math.abs((b.x0 + b.x1) / 2 - 23.5) <= 3, `${name}: centred on the plot (${b.x0}..${b.x1})`);
      // the door / stake / path column: solid from the door down to the bottom, in the middle
      for (let y = 36; y <= 45; y++) assert.ok(solid(r, 23, y) || solid(r, 24, y), `${name}: the entrance reaches row ${y}`);
      // nothing wider than the 3 x 3 tiles of the cell, outline included
      assert.ok(b.x1 - b.x0 + 1 <= 47, name);
    }
  // the door of a finished house is dark wood over the lit left side, at the bottom centre
  for (const id of ['welcome-center', 'care-center', 'nursery', 'workshop', 'conservation-office']) {
    const r = BA.pixels(id, true);
    for (const y of [30, 34, 38]) assert.ok(['#6b4424', '#8a5a30'].includes(at(r, 23, y)) || at(r, 23, y) === '#6b4424', `${id}: door wood at row ${y}: ${at(r, 23, y)}`);
  }
});

test('building sprites: each wears the colours of its delivered art (roof, cross, awning, sand, dome)', () => {
  const has = (id, built, c) => assert.ok(colours(BA.pixels(id, built)).has(c), `${id}${built ? '' : ' site'} should contain ${c}`);
  has('welcome-center', true, '#2c519f'); // blue roof
  has('welcome-center', true, '#ffd23f'); // the flag
  has('berry-garden', true, '#7a4fb0'); // purple shed roof
  has('berry-garden', true, '#ff5f6d'); // berries
  has('care-center', true, '#e0668f'); // pink roof
  has('care-center', true, '#e0403f'); // the red cross
  has('workshop', true, '#a8553a'); // the chimney
  has('research-lab', true, '#2c519f'); // the blue dome
  has('nursery', true, '#ffd86b'); // the yellow cottage
  has('training-yard', true, '#d8c58a'); // the sand
  has('conservation-office', true, '#3a7a4a'); // the green roof
  has('trade-station', true, '#ff5f6d'); // the striped awning
  has('trade-station', true, '#f4f8ff');
  // construction sites hint at the roof they are going to have
  has('welcome-center', false, '#2c519f');
  has('care-center', false, '#e0668f');
  has('conservation-office', false, '#3a7a4a');
  has('berry-garden', false, '#7a4fb0');
  has('nursery', false, '#d9803a');
  // every site has the scaffold wood, the stone slab or earth, and the pile of bricks
  for (const id of BA.IDS) {
    const c = colours(BA.pixels(id, false));
    assert.ok(c.has('#6b4424') && c.has('#c0583c'), `${id} site: wood and bricks`);
  }
});

test('building sprites: light from the top-left: the left of a roof is lighter than its right side', () => {
  const lum = (r, x, y) => {
    const i = (y * r.w + x) * 4;
    return r.data[i] * 0.3 + r.data[i + 1] * 0.59 + r.data[i + 2] * 0.11;
  };
  for (const id of ['welcome-center', 'care-center', 'nursery', 'conservation-office', 'workshop']) {
    const r = BA.pixels(id, true);
    // the roof's eave row (row 20): the first and last pixels inside the outline
    let x0 = 0,
      x1 = 47;
    while (!solid(r, x0, 18)) x0++;
    while (!solid(r, x1, 18)) x1--;
    assert.ok(lum(r, x0 + 1, 18) > lum(r, x1 - 1, 18), `${id}: ${lum(r, x0 + 1, 18)} vs ${lum(r, x1 - 1, 18)}`);
  }
});

test('building sprites: canvas and draw: cached per id and state, anchored like Art.draw, the plain cottage for an unknown id', () => {
  const made = [];
  BA.env.canvas = (w, h) => {
    const c = { width: w, height: h, getContext: () => ({ createImageData: (cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4) }), putImageData() {} }) };
    made.push(c);
    return c;
  };
  const a = BA.canvas('care-center', true);
  assert.equal(BA.canvas('care-center', true), a, 'cached');
  assert.notEqual(BA.canvas('care-center', false), a, 'the site is another picture');
  assert.equal(BA.canvas('no-such-building', true), BA.canvas('generic', true), 'an unknown id is the plain cottage');
  const calls = [];
  const ctx = { drawImage: (...x) => calls.push(x) };
  assert.equal(BA.draw(ctx, 'care-center', true, 100, 200), true);
  eq(calls[0].slice(1), [100 - 48, 200 - 96 + 2, 96, 96], 'bottom centre on the point, 48 x 48 art pixels at PX 2, settled 2 px like the art');
  assert.equal(calls[0][0], a);
});

// ---------------- the plot always draws something; the edit overlay does not cover it ----------------

test('map: a plot draws its building or construction site with no manifest, with failed art and while the art loads', () => {
  const G = fx.boot();
  const P = G.Park;
  P.BuildingArt.env.canvas = BA.env.canvas;
  assert.equal(P.Art.any, false);
  for (const [biome, seed] of [['meadow', 7], ['forest', 3], ['lake', 11], ['cave', 5], ['power', 2], ['cold', 9]]) {
    const sc = P.Map.build(biome, seed);
    const found = sc.plots.filter(Boolean).length; // five at least (three buildings, the Nursery and the Research Lab); the last four (Training Yard, Workshop, Conservation Office, Trade Station) where the open ground has room at step 0
    assert.ok(found >= 5 && found <= 9, `${biome}: ${found} plots`);
    sc.plots.forEach((pl, i) => {
      if (!pl) return;
      for (const built of [true, false]) {
        const calls = [];
        assert.equal(sc.drawPlot({ drawImage: (...a) => calls.push(a) }, i, built), true, `${biome} plot ${i} ${built}`);
        assert.equal(calls.length, 1);
      }
    });
    // what draw() adds for a park with no building built: a construction site for every plot there is
    const calls = [];
    sc.plotDraws.forEach(d => d.draw({ drawImage: (...a) => calls.push(a) }));
    assert.equal(calls.length, found);
  }
  // the page's frame (a drawable per plot) is pushed whenever the park hands its buildings over, art or not
  assert.match(read('js/park/map.js'), /if \(state && state\.buildings\) \{/);
  assert.doesNotMatch(read('js/park/map.js'), /state\.buildings && G\.Park\.Art\.any/);
});

/** A canvas context that records what the edit overlay fills and writes (with the fill style at the time). */
function recording() {
  const log = { fills: [], texts: [], strokes: [] };
  const state = { fillStyle: '', strokeStyle: '' };
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillRect') return (...a) => log.fills.push({ style: t.fillStyle, rect: a });
      if (k === 'fillText') return (...a) => log.texts.push({ text: a[0], x: a[1], y: a[2] });
      if (k === 'strokeRect') return (...a) => log.strokes.push({ style: t.strokeStyle, rect: a });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });
  return { ctx, log };
}

test('edit overlay: the opaque blue block is gone: the plot only gets a tint and an outline whether or not art is delivered, label under the plot', opts, async () => {
  assert.doesNotMatch(read('js/ui/park-edit-ui.js'), /rgba\(44,81,159,\.72\)/, 'the opaque block is not in the code any more');
  assert.doesNotMatch(read('js/ui/park-edit-ui.js'), /const drawn\b/, 'and neither is the branch that tested for art');
  const t = await bootClean();
  try {
    const p = t.park();
    p.coins = 9999;
    p.rep = 100; // the Nursery asks for rank 2
    const pk = t.G.Park.currentPark(p),
      H = t.G.Park.Habitats;
    t.G.Park.BuildingArt.env.canvas = BA.env.canvas;
    pk.size = 7; // land for all four buildings (the Meadow has room for three beside its habitat)
    // the buildings built through the game's own rules; the others stay free plots
    for (const id of Object.keys(H.BUILDINGS).slice(0, 5)) if (!pk.buildings.includes(id)) assert.equal(H.build(p, pk, id).ok, true, id); // the Meadow holds its habitat and five buildings at size 7 (the Welcome Center is already there)
    t.click('#park-bar [data-act="edit-toggle"]');
    await wait(40);
    assert.equal(t.ui.edit.active, true);
    const sc = t.G.Park.Map.active,
      TS = t.G.Park.Map.TS,
      ids = Object.keys(H.BUILDINGS);
    for (const art of ['no art', 'art loaded']) {
      if (art === 'art loaded') t.G.Park.Art.image = () => ({ fake: true });
      for (const built of [true, false]) {
        pk.buildings = built ? ids.slice() : [];
        const { ctx, log } = recording();
        t.ui.edit.overlay(ctx, 0);
        assert.ok(!log.fills.some(f => /\.72\)/.test(f.style)), `${art}, ${built ? 'built' : 'free'}: no opaque block`);
        sc.plots.forEach((pl, i) => {
          const label = log.texts.filter(x => x.text === H.BUILDINGS[ids[i]].name);
          assert.equal(label.length, 1, `${art}: the name of plot ${i} is written once`);
          assert.ok(label[0].y > (pl.ty + pl.h) * TS, `${art}: the label sits under the plot (on the door row), not over the building`);
          assert.ok(log.texts.some(x => x.text === (built ? 'built · fixed' : 'free plot') && x.y > (pl.ty + pl.h) * TS));
          const tint = log.fills.find(f => f.rect[0] === pl.tx * TS && f.rect[1] === pl.ty * TS && f.rect[2] === pl.w * TS);
          if (built) assert.equal(tint.style, 'rgba(44,81,159,.18)', 'a light tint, never an opaque cover');
          else assert.ok(!tint, 'a free plot has no fill at all');
        });
      }
    }
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});
