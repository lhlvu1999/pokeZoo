// Tests of the hand-made art of the park (assets/park/): the loader and its reduction (js/park/art.js), the names -> art
// resolvers of the screens (js/park/art-ui.js), the optional art hook of the expedition module (js/explore/config.js,
// render.js), the building plots of the map (js/park/map.js) and the delivered pack itself (manifest, names, sizes).
//   node --test tests/park-art.test.cjs
// The loader runs in a sandbox with a fake Image and a fake canvas side (Art.env), so no browser is needed; the picture
// itself (crisp, no magenta) is checked in a real browser (tools/smoke_park.js and the screenshots of the art pass).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const eq = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);
const tick = () => new Promise(r => setImmediate(r));

// ---------------- a sandbox with the loader, the resolvers and a fake browser ----------------

/**
 * Loads decor-config, art, art-ui and explore/config into a fresh context. `dims` maps a file path to the pixel size of that
 * fake picture; `fail` lists the paths that fail to load; `shapes` maps a file path to the box [x0, y0, x1, y1] its fake picture
 * paints (default: all but an 8 px margin).
 */
function sandbox({ dims = {}, fail = [], fetch, location, shapes = {} } = {}) {
  const made = []; // every Image created: its src
  const ctx = {
    console,
    Math,
    Promise,
    queueMicrotask,
    location: location || { protocol: 'http:' },
    fetch: fetch || (() => Promise.reject(new Error('offline'))),
    Image: class {
      set src(v) {
        this._src = v;
        made.push(v);
        queueMicrotask(() => {
          const d = dims[v];
          if (fail.includes(v) || !d) return this.onerror && this.onerror();
          this.naturalWidth = d[0];
          this.naturalHeight = d[1];
          this.onload && this.onload();
        });
      }
      get src() {
        return this._src;
      }
    },
  };
  ctx.G = {
    Sprites: { PX: 2 },
    // The code-drawn icons: a marker per call, so a test sees which one the screens fell back to.
    Icons: { html: (n, s) => `<code-icon ${n} ${s}>` },
    Park: { Biomes: { get: id => ({ id, icon: 'type:' + id }) } },
  };
  vm.createContext(ctx);
  for (const f of ['js/park/decor-config.js', 'js/park/art-reduce.js', 'js/park/art.js', 'js/park/art-ui.js', 'js/explore/config.js']) vm.runInContext(read(f), ctx, { filename: f });
  const G = ctx.G,
    A = G.Park.Art;
  // The fake picture of a loaded image: one solid box. A reduced canvas (made by fromPixels below) reads back its own pixels.
  const solid = img => {
    const w = img.naturalWidth,
      h = img.naturalHeight,
      [x0, y0, x1, y1] = shapes[img.src] || [8, 8, w - 8, h - 8],
      data = new Uint8ClampedArray(w * h * 4);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([50, 120, 200, 255], (y * w + x) * 4);
    return { data, w, h };
  };
  const urls = []; // toDataURL calls
  A.env.pixels = img => (img.data ? { data: img.data, w: img.w, h: img.h } : solid(img));
  A.env.fromPixels = r => ({ width: r.w, height: r.h, data: r.data, w: r.w, h: r.h, toDataURL: () => (urls.push(1), `data:fake;${r.w}x${r.h}`) });
  return { G, A, ctx, made, urls, UI: G.Park.ArtUI };
}
/** A canvas context that records drawImage / fillRect and accepts every other call. */
function recorder() {
  const calls = [];
  const c = new Proxy(
    { calls },
    {
      get(t, k) {
        if (k in t) return t[k];
        return (...a) => void calls.push([k, ...a]);
      },
      set(t, k, v) {
        t[k] = v;
        return true;
      },
    }
  );
  return c;
}

// ---------------- the reduction (pure) ----------------

/** RGBA buffer of w x h, every pixel transparent; `put(x, y, [r, g, b])` paints one. */
function img(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return { w, h, data, put: (x, y, c) => data.set([c[0], c[1], c[2], 255], (y * w + x) * 4), fill: (x0, y0, x1, y1, c, f) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) f ? f(x, y) : data.set([c[0], c[1], c[2], 255], (y * w + x) * 4); } };
}
const px = (r, x, y) => [...r.data.slice((y * r.w + x) * 4, (y * r.w + x) * 4 + 4)];

test('reduction: a block becomes its MOST COMMON colour (not an average), transparent when mostly empty', () => {
  const S = sandbox(),
    { A } = S;
  const s = img(8, 8);
  const RED = [200, 40, 40],
    DARK = [27, 21, 40];
  // block (0,0): 10 red + 6 dark -> red; block (1,0): 7 of 16 opaque -> transparent; block (0,1): exactly 8 of 16 -> kept; block (1,1): empty
  s.fill(0, 0, 4, 4, RED);
  for (let i = 0; i < 6; i++) s.put(i % 4, 3 - Math.floor(i / 4), DARK); // 6 dark pixels over the red ones' rows: 10 red remain
  s.fill(4, 0, 8, 4, DARK, (x, y) => (x - 4 + (y % 4) * 4 < 7 ? s.put(x, y, DARK) : 0));
  s.fill(0, 4, 4, 8, RED, (x, y) => ((y - 4) * 4 + x < 8 ? s.put(x, y, RED) : 0));
  const r = A.reduceRGBA(s.data, 8, 8, 4);
  assert.equal(r.w, 2);
  assert.equal(r.h, 2);
  eq(px(r, 0, 0), [200, 40, 40, 255], 'the majority colour, not a red-dark blend');
  assert.equal(px(r, 1, 0)[3], 0, 'fewer than half opaque: transparent');
  assert.equal(px(r, 0, 1)[3], 255, 'exactly half opaque: kept');
  assert.equal(px(r, 1, 1)[3], 0);
  assert.ok([...r.data].every((v, i) => i % 4 !== 3 || v === 0 || v === 255), 'never a half-transparent pixel');
});

test('reduction: colours that differ only a little are one colour (5 bits per channel); the result is their mean', () => {
  const S = sandbox();
  const s = img(4, 4);
  s.fill(0, 0, 4, 4, null, (x, y) => s.put(x, y, [100 + ((x + y) % 2), 100, 100]));
  const r = S.A.reduceRGBA(s.data, 4, 4, 4);
  eq(px(r, 0, 0).slice(1, 3), [100, 100]);
  assert.ok(px(r, 0, 0)[0] >= 100 && px(r, 0, 0)[0] <= 101);
});

test('reduction: the chroma key left in holes is transparent, its fringe only next to the key, real pink stays', () => {
  const S = sandbox(),
    { A } = S;
  const KEY = [251, 3, 211],
    FRINGE = [210, 40, 150],
    PINK = [255, 138, 216],
    LEAF = [60, 160, 60];
  assert.ok(A.isKey(...KEY) && A.isKey(252, 5, 200) && A.isKey(245, 7, 191), 'the key colours of the pack');
  assert.ok(!A.isKey(...PINK) && !A.isKey(231, 18, 198) && !A.isKey(...LEAF), 'the pink of the art, the team icon head and green are not key');
  // 16 x 4, blocks of 4: key | fringe next to the key | leaf | fringe far from any key
  const s = img(16, 4);
  s.fill(0, 0, 4, 4, KEY);
  s.fill(4, 0, 8, 4, FRINGE);
  s.fill(8, 0, 12, 4, LEAF);
  s.fill(12, 0, 16, 4, FRINGE);
  const r = A.reduceRGBA(s.data, 16, 4, 4);
  eq([0, 1, 2, 3].map(x => px(r, x, 0)[3]), [0, 0, 255, 255], 'key and the fringe beside it vanish; the same colour far from the key stays');
  // a block half key, half art keeps the art
  const t = img(4, 4);
  t.fill(0, 0, 4, 2, KEY);
  t.fill(0, 2, 4, 4, PINK);
  eq(px(A.reduceRGBA(t.data, 4, 4, 4), 0, 0), [255, 138, 216, 255]);
});

test('reduction: with despeckle a lone pixel is dropped and a group stays; without it nothing is dropped', () => {
  const S = sandbox(),
    { A } = S;
  const s = img(20, 20),
    C = [90, 90, 200];
  s.fill(0, 0, 4, 4, C); // one lone block at (0,0) of the 5 x 5 result
  s.fill(12, 12, 20, 20, C); // a 2 x 2 group at (3,3)
  const on = A.reduceRGBA(s.data, 20, 20, 4, true),
    off = A.reduceRGBA(s.data, 20, 20, 4, false);
  assert.equal(px(on, 0, 0)[3], 0, 'the speck is gone');
  assert.ok([[3, 3], [4, 3], [3, 4], [4, 4]].every(([x, y]) => px(on, x, y)[3] === 255), 'the group stays');
  assert.equal(px(off, 0, 0)[3], 255, 'kept when asked not to despeckle');
});

test('reduction: the size is rounded down to whole blocks; boundsOf finds the visible box', () => {
  const S = sandbox(),
    { A } = S;
  const r = A.reduceRGBA(new Uint8ClampedArray(10 * 9 * 4), 10, 9, 4);
  eq([r.w, r.h], [2, 2]);
  const s = img(10, 8);
  s.fill(2, 3, 7, 6, [1, 2, 3]);
  eq(A.boundsOf(s.data, 10, 8), { x0: 2, y0: 3, x1: 7, y1: 6 });
  assert.equal(A.boundsOf(new Uint8ClampedArray(16), 2, 2), null, 'an empty picture has no box');
});

// ---------------- sizes and anchors ----------------

test('sizes: the cell of every kind of asset, in art pixels, from the pack and the decor catalog', () => {
  const { A } = sandbox();
  const cases = [
    ['icons', 'park', [16, 16]], ['icons', 'role-scout', [16, 16]], ['items', 'ball-great', [24, 24]], ['items', 'fire_stone', [24, 24]], ['biomes', 'cave', [24, 24]],
    ['tiles', 'gap-closed', [16, 16]], ['buildings', 'workshop', [48, 48]], ['buildings', 'workshop-construction', [48, 48]], ['scenes', 'meadow', [256, 96]],
    ['props', 'tree-oak-a', [32, 48]], ['props', 'tree-frost-c', [32, 48]], ['props', 'bush-round-b', [24, 24]], ['props', 'flower-red-a', [16, 16]], ['props', 'reed-c', [16, 24]],
    ['props', 'stalagmite-a', [16, 24]], ['props', 'snowdrift-b', [24, 16]], ['props', 'bench', [24, 24]], ['props', 'pond-small', [32, 32]], ['props', 'fence-post', [16, 16]],
    ['props', 'site-berries-ripe', [24, 24]], ['props', 'site-berries-picked', [24, 24]], ['props', 'site-herbs-ripe', [16, 16]], ['props', 'site-ore-mined', [24, 24]], ['props', 'site-wood-gathered', [24, 24]],
    ['props', 'site-cache-open', [24, 24]], ['fx', 'hidden-glint', [64, 16]], ['props', 'camp-lit', [32, 32]], ['props', 'camp-out', [32, 32]], ['props', 'gate-return-open', [32, 48]], ['props', 'gate-start', [32, 48]],
    ['nowhere', 'x', [16, 16]],
  ];
  for (const [g, id, want] of cases) eq(A.size(g, id), want, `${g}/${id}`);
  const a = A.size('icons', 'park');
  a[0] = 99;
  eq(A.size('icons', 'park'), [16, 16], 'a caller cannot change the table');
});

test('anchors: the VISIBLE pixels are centred on the anchor and their bottom sits on the base point', async () => {
  const f = n => 'assets/park/' + n + '.png';
  // a tree delivered at 8x (256 x 384) whose picture leans left (art px 2..26 of 32) and floats 3 art px above the cell's bottom
  const S = sandbox({
    dims: { [f('props/tree-oak-a')]: [256, 384], [f('icons/park')]: [128, 128], [f('tiles/gap-open')]: [128, 128] },
    shapes: { [f('props/tree-oak-a')]: [16, 24, 208, 360], [f('tiles/gap-open')]: [8, 24, 104, 120] },
  });
  const { A } = S;
  A.setManifest(['props/tree-oak-a.png', 'icons/park.png', 'tiles/gap-open.png']);
  for (const [g, id] of [['props', 'tree-oak-a'], ['icons', 'park'], ['tiles', 'gap-open']]) A.image(g, id);
  await tick();
  // box centre 14 art px (cell centre 16): +2 art px = +4 screen px; bottom margin (48 - 45) = 3 art px = 6 px, +2 settle
  eq(A.offset('props', 'tree-oak-a'), { dx: 4, dy: 8 });
  eq(A.offset('icons', 'park'), { dx: 0, dy: 0 }, 'icons are laid out by the DOM: never shifted');
  eq(A.offset('tiles', 'gap-open'), { dx: 2, dy: 0 }, 'a tile is centred sideways and stays cell-aligned vertically');
  eq(A.offset('props', 'not-loaded'), { dx: 0, dy: 0 }, 'unknown: no shift, no error');
  A.OVERRIDE['props/tree-oak-a'] = [1, -2];
  A.setManifest(['props/tree-oak-a.png']);
  A.image('props', 'tree-oak-a');
  await tick();
  eq(A.offset('props', 'tree-oak-a'), { dx: 5, dy: 6 }, 'a hand-made correction adds to the computed fit');
  delete A.OVERRIDE['props/tree-oak-a'];
});

test('anchors: drawAnchored puts the bottom centre on the point, at the pack size x PX, plus the offset', () => {
  const { A } = sandbox();
  const c = recorder(),
    im = { id: 'img' };
  A.drawAnchored(c, im, 100, 200, 32, 48);
  eq(c.calls[0].slice(1), [im, 68, 104, 64, 96], 'x - w*PX/2, y - h*PX');
  A.drawAnchored(c, im, 100, 200, 32, 48, { dx: 6, dy: 8 });
  eq(c.calls[1].slice(1), [im, 74, 112, 64, 96]);
});

// ---------------- the loader: lazy, quiet, cached ----------------

test('loader: nothing is requested for a file that is not listed, and a missing or empty manifest is no error', async () => {
  const S = sandbox({ dims: { 'assets/park/icons/park.png': [128, 128] } });
  const { A } = S;
  assert.equal(A.any, false);
  assert.equal(A.image('icons', 'park'), null);
  A.setManifest(['icons/other.png']);
  assert.equal(A.image('icons', 'park'), null, 'delivered files are only those of the manifest');
  eq(S.made, [], 'no Image was ever created for an unlisted file');
  for (const bad of [undefined, null, 5, {}, [], ['../x.png', 'icons/x.txt', 'zzz/x.png', 3]]) {
    A.setManifest(bad);
    assert.equal(A.any, false, JSON.stringify(bad));
    assert.equal(A.image('icons', 'park'), null);
  }
  eq(S.made, []);
  // the manifest request: offline, a 404, a bad body and a file: page all end as "no art", silently
  for (const [name, opts] of [
    ['offline', {}],
    ['404', { fetch: async () => ({ ok: false }) }],
    ['bad json', { fetch: async () => ({ ok: true, json: async () => { throw new Error('x'); } }) }],
    ['empty list', { fetch: async () => ({ ok: true, json: async () => ({ v: 1, files: [] }) }) }],
  ]) {
    const T = sandbox(opts);
    assert.equal(await T.A.ready, 0, name);
    assert.equal(T.A.any, false, name);
    assert.equal(T.A.image('icons', 'park'), null, name);
  }
  let asked = 0;
  const F = sandbox({ location: { protocol: 'file:' }, fetch: async () => (asked++, { ok: true, json: async () => ({ files: ['icons/park.png'] }) }) });
  assert.equal(await F.A.ready, 0);
  assert.equal(asked, 0, 'a file: page does not even try (the browser would log the refusal)');
  const ok = sandbox({ fetch: async () => ({ ok: true, json: async () => ({ v: 1, files: ['icons/park.png', 'junk'] }) }) });
  assert.equal(await ok.A.ready, 1);
  assert.equal(ok.A.has('icons', 'park'), true);
});

test('loader: loads on the first ask, returns null meanwhile, reduces once per resolution and caches', async () => {
  const S = sandbox({ dims: { 'assets/park/icons/park.png': [128, 128], 'assets/park/scenes/meadow.png': [1024, 384] } });
  const { A } = S;
  A.setManifest(['icons/park.png', 'scenes/meadow.png']);
  const seen = [];
  A.onLoad((g, id) => seen.push(g + '/' + id));
  assert.equal(A.image('icons', 'park'), null, 'still loading');
  assert.equal(A.image('icons', 'park'), null);
  eq(S.made, ['assets/park/icons/park.png'], 'one request however many asks');
  await tick();
  eq(seen, ['icons/park']);
  const a = A.image('icons', 'park');
  eq([a.width, a.height], [32, 32], '128 px of a 16 px icon: 2 pixels per art pixel');
  assert.equal(A.image('icons', 'park'), a, 'cached: the same canvas');
  const small = A.image('icons', 'park', 1);
  eq([small.width, small.height], [16, 16], 'res 1: one pixel per art pixel (small DOM icons)');
  A.image('scenes', 'meadow');
  await tick();
  const sc = A.image('scenes', 'meadow');
  eq([sc.width, sc.height], [512, 192], 'a 1024 x 384 backdrop of 256 x 96 art pixels');
  assert.equal(A.url('icons', 'park', 2), 'data:fake;32x32');
  assert.equal(A.url('icons', 'park', 2), 'data:fake;32x32');
  assert.equal(S.urls.length, 1, 'the data URL is made once');
  assert.equal(A.url('icons', 'park', 1), 'data:fake;16x16');
  eq(A.stats(), { listed: 2, loaded: 2, failed: 0 });
  // a file delivered at the final size needs no reduction: it is the image itself
  const T = sandbox({ dims: { 'assets/park/icons/park.png': [16, 16] } });
  T.A.setManifest(['icons/park.png']);
  T.A.image('icons', 'park');
  await tick();
  assert.equal(T.A.image('icons', 'park').naturalWidth, 16);
  assert.equal(T.A.url('icons', 'park') === null, false);
});

test('loader: a file that fails to load is quiet: no art for it, counted, never thrown', async () => {
  const S = sandbox({ dims: { 'assets/park/icons/lock.png': [128, 128] }, fail: [] });
  const { A } = S;
  A.setManifest(['icons/lock.png', 'icons/help.png']); // help has no dims: its load fails
  A.image('icons', 'lock');
  A.image('icons', 'help');
  await tick();
  assert.ok(A.image('icons', 'lock'));
  assert.equal(A.image('icons', 'help'), null);
  assert.equal(A.url('icons', 'help'), null);
  eq(A.stats(), { listed: 2, loaded: 1, failed: 1 });
  A.env.pixels = () => {
    throw new Error('tainted canvas');
  };
  A.setManifest(['icons/lock.png']);
  A.image('icons', 'lock');
  await tick();
  assert.ok(A.image('icons', 'lock'), 'a browser that refuses to read pixels still shows the raw picture');
});

test('loader: preload asks only for the listed files of the groups given; draw and forExplore', async () => {
  const dims = {};
  for (const f of ['icons/park', 'icons/team', 'items/ball-poke', 'tiles/gap-open']) dims[`assets/park/${f}.png`] = [128, 128];
  const S = sandbox({ dims });
  const { A } = S;
  A.setManifest(['icons/park.png', 'icons/team.png', 'items/ball-poke.png', 'tiles/gap-open.png']);
  A.preload(['icons']);
  eq(S.made.sort(), ['assets/park/icons/park.png', 'assets/park/icons/team.png']);
  await tick();
  const c = recorder();
  assert.equal(A.draw(c, 'tiles', 'gap-open', 10, 20), false, 'not loaded yet: nothing drawn, the caller draws its own');
  assert.equal(c.calls.length, 0);
  assert.equal(A.forExplore('tiles', 'gap-open'), null);
  A.image('tiles', 'gap-open');
  await tick();
  assert.equal(A.draw(c, 'tiles', 'gap-open', 100, 200), true);
  assert.equal(c.calls[0][0], 'drawImage');
  const f = A.forExplore('tiles', 'gap-open');
  eq({ w: f.w, h: f.h }, { w: 16, h: 16 });
  assert.equal(A.forExplore('tiles', 'gap-open'), f, 'the descriptor is cached (the walk asks every frame)');
  assert.notEqual(A.forExplore('tiles', 'gap-open', 1), f, 'one per resolution');
});

// ---------------- names -> art (the screens) ----------------

test('names: the pack ids of the game ids', () => {
  const { UI } = sandbox();
  assert.equal(UI.role('Battler'), 'role-battler');
  assert.equal(UI.pers('Energetic'), 'pers-energetic');
  assert.equal(UI.temper('timid'), 'temper-timid');
  assert.equal(UI.temper('calm'), 'pers-calm', 'temper-calm reuses pers-calm (docs 6.4)');
  assert.equal(UI.status('burn'), 'st-burn');
  assert.equal(UI.ability('power'), 'ab-power');
  assert.equal(UI.ability('nope'), '');
  assert.equal(UI.res('coins'), 'res-coin');
  assert.equal(UI.res('tools'), 'res-tool');
  assert.equal(UI.res('berries'), '', 'berries have no icon in the pack');
  for (const [id, want] of Object.entries({ sun: 'clear', sunbeams: 'clear', drizzle: 'rain', rain: 'rain', drip: 'rain', mist: 'fog', fog: 'fog', draft: 'chill', snow: 'chill', blizzard: 'chill', static: 'storm', storm: 'storm', heat: 'heat', chill: 'chill', clear: 'clear', unknown: 'clear' }))
    assert.equal(UI.weather(id), 'w-' + want, id);
  for (const [id, cat] of Object.entries({ bond_trade: 'trade', 'trade_with:shelmet': 'trade', 'learn_move:mimic': 'move', 'use_move:rage_fist:20': 'move', 'damage_taken:49': 'move', 'party_with:remoraid': 'party', coop_session: 'party', tower_of_waters: 'story', 'walk_steps:1000': 'story', fate_a: 'story' }))
    assert.equal(UI.achCat(id), 'ach-' + cat, id);
});

test('icons: without art the code-drawn icon is used (the old names untouched); a pack-only name gives nothing', () => {
  const { UI } = sandbox();
  assert.equal(UI.ico('sprout', 16), '<code-icon sprout 16>', 'an ordinary code-drawn name goes straight to G.Icons');
  assert.equal(UI.ico('type:grass', 14), '<code-icon type:grass 14>');
  assert.equal(UI.ico('coin', 18), '<code-icon coin 18>', 'a name with a delivered twin falls back to itself');
  assert.equal(UI.ico('ball2', 20), '<code-icon ball2 20>');
  assert.equal(UI.ico('residents', 22), '<code-icon heart 22>', 'a park name falls back to the old glyph');
  assert.equal(UI.ico('alert', 16, '', 'coin'), '<code-icon coin 16>', 'and the caller can name the stand-in');
  assert.equal(UI.ico('lock', 14), '<code-icon star 14>', 'the old behaviour for a name the code-drawn set never had');
  assert.equal(UI.ico('res-herbs', 16), '', 'no art, no twin: nothing (never a wrong glyph)');
  assert.equal(UI.ico('role-scout', 14), '');
  assert.equal(UI.ico('res-friendship', 16, '', 'heart'), '<code-icon heart 16>');
  assert.equal(UI.only('help', 14), '', 'a picture that never existed before shows only as art');
  assert.equal(UI.item('great', 24), '<code-icon ball2 24>');
  assert.equal(UI.item('fire_stone', 24), '<code-icon star 24>');
  assert.equal(UI.emblem('cave', 24), '<code-icon type:cave 24>');
  assert.equal(UI.emblem({ id: 'meadow', icon: 'type:normal' }, 16), '<code-icon type:normal 16>');
  assert.equal(UI.sceneUrl('meadow'), null);
});

test('icons: delivered art becomes an <img> at the asked size with the right alt, the 1:1 or 2x reduction by size', async () => {
  const dims = {};
  for (const [g, id, w, h] of [['icons', 'res-coin', 16, 16], ['icons', 'residents', 16, 16], ['icons', 'role-scout', 16, 16], ['items', 'ball-great', 24, 24], ['items', 'fire_stone', 24, 24], ['biomes', 'cave', 24, 24], ['scenes', 'cave', 256, 96], ['buildings', 'care-center', 48, 48]])
    dims[`assets/park/${g}/${id}.png`] = [w * 8, h * 8];
  const S = sandbox({ dims });
  const { A, UI } = S;
  A.setManifest(Object.keys(dims).map(f => f.replace('assets/park/', '')));
  Object.keys(dims).forEach(f => {
    const [g, n] = f.replace('assets/park/', '').replace('.png', '').split('/');
    A.image(g, n);
  });
  await tick();
  assert.match(UI.ico('coin', 16), /^<img class="pix pk-art " src="data:fake;16x16" width="16" height="16" alt="" draggable="false">$/, 'coin -> res-coin');
  assert.match(UI.ico('res-coin', 16), /src="data:fake;16x16"/);
  assert.match(UI.ico('residents', 32), /src="data:fake;32x32" width="32" height="32"/, 'a big icon uses the 2x reduction');
  assert.match(UI.ico('residents', 24), /src="data:fake;16x16" width="24"/, 'up to 1.5x the cell: the 1:1 one');
  assert.match(UI.ico('role-scout', 14, 'Scout <b>'), /alt="Scout &lt;b&gt;"/, 'the label is the alt text, escaped');
  assert.match(UI.item('great', 24), /src="data:fake;24x24"/);
  assert.match(UI.item('fire_stone', 48), /src="data:fake;48x48"/);
  assert.match(UI.emblem('cave', 24), /src="data:fake;24x24"/);
  assert.match(UI.emblem('cave', 24), /^<img/, 'art wins over the type glyph');
  assert.equal(UI.emblem('forest', 24), '<code-icon type:forest 24>', 'a biome without a medal keeps its glyph');
  assert.equal(UI.sceneUrl('cave'), 'data:fake;512x192');
  assert.equal(UI.sceneUrl('forest'), null);
  assert.match(UI.html('scenes', 'cave', 96), /width="256" height="96"/, 'a wide picture keeps its shape');
  assert.match(UI.html('buildings', 'care-center', 44, 'Care Center'), /height="44" alt="Care Center"/);
  assert.equal(UI.html('icons', 'nope', 16), '', 'an asset that is not there: empty');
  assert.equal(UI.only('role-scout', 16).startsWith('<img'), true);
  assert.equal(UI.resFor(16, 16), 1);
  assert.equal(UI.resFor(24, 16), 1);
  assert.equal(UI.resFor(25, 16), 2);
  assert.equal(UI.resFor(72, 48), 1);
});

const NINE = ['bag', 'storage', 'mark-injured', 'mark-rescued', 'mark-sighting', 'mark-objective', 'mark-gate', 'mark-landmark', 'mark-leader'];

test('the nine icons delivered later (bag, storage, mark-*): the coverage tool counts them as delivered, with both prepared copies, and the manifests list them', () => {
  const r = report();
  const inPack = NINE.filter(n => r.missing.includes('icons/' + n) || r.extra.includes('icons/' + n));
  eq(inPack, [], 'none of them is missing or unknown to the pack');
  eq([r.noReady, r.readyWrongSize, r.readyOrphan], [[], [], []]);
  const d = delivered().icons;
  for (const n of NINE) {
    assert.ok(d[n], n + ' is on disk');
    assert.ok(have('icons', n), n + ' is in manifest.json');
    assert.ok(manifest.ready['icons/' + n] && manifest.ready['icons/' + n]['1'] && manifest.ready['icons/' + n]['2'], n + ' has its 1x and 2x prepared files');
    assert.ok(fs.existsSync(path.join(root, 'assets/park/ready/icons/' + n + '.png')) && fs.existsSync(path.join(root, 'assets/park/ready/1x/icons/' + n + '.png')), n + ' prepared files exist');
  }
  const js = fs.readFileSync(path.join(root, 'assets/park/manifest.js'), 'utf8');
  for (const n of NINE) assert.ok(js.includes('"icons/' + n + '.png"'), n + ' is in manifest.js');
});

test('the nine icons: bag and storage resolve through the screens\' resolver (art wins, the code-drawn icon is the fallback); the markers come out through the walk hook as 16 x 16 cells at both resolutions', async () => {
  const dims = {};
  for (const n of NINE) dims[`assets/park/icons/${n}.png`] = [128, 128];
  const S = sandbox({ dims });
  const { A, UI, G } = S;
  assert.equal(UI.ico('bag', 14), '<code-icon bag 14>', 'no art: the code-drawn satchel');
  assert.equal(UI.ico('storage', 14), '<code-icon storage 14>');
  eq(UI.refOf('bag'), ['icons', 'bag', 'bag']);
  eq(UI.refOf('storage'), ['icons', 'storage', 'storage']);
  A.setManifest(NINE.map(n => `icons/${n}.png`));
  NINE.forEach(n => A.image('icons', n));
  await tick();
  assert.match(UI.ico('bag', 20, 'Bag'), /^<img class="pix pk-art " src="data:fake;16x16" width="20" height="20" alt="Bag"/, 'art wins');
  assert.match(UI.ico('storage', 32), /src="data:fake;32x32" width="32"/, 'a big one uses the 2x picture');
  assert.match(UI.ico('storage', 14), /^<img/);
  // the walk's art source: one cached descriptor per marker and resolution, the cell is 16 x 16 art pixels
  for (const n of NINE.filter(n => n.startsWith('mark-'))) {
    const a = A.forExplore('icons', n),
      b = A.forExplore('icons', n, 1);
    eq([a.w, a.h, b.w, b.h], [16, 16, 16, 16], n);
    assert.notEqual(a, b, n + ': one descriptor per resolution');
    assert.equal(A.forExplore('icons', n), a, n + ': cached (the walk asks every frame)');
    eq([a.dx, a.dy], [0, 0], n + ': icons are laid out by the caller (no fit offset)');
  }
  // the module reads them through its own hook, never through js/park
  G.Explore.Config.setArt(A.forExplore);
  assert.ok(G.Explore.Config.art('icons', 'mark-leader', 2).img, 'the hook hands the picture over');
  assert.equal(G.Explore.Config.art('icons', 'mark-nothing'), null);
  A.setManifest([]);
  assert.equal(G.Explore.Config.art('icons', 'mark-leader', 2), null, 'an empty manifest: nothing, the markers keep their code-drawn shapes');
});

// ---------------- the game's own ids all have art, or a documented reason ----------------

const { report, delivered } = require('../tools/park_art_coverage.js');
const manifest = JSON.parse(read('assets/park/manifest.json'));
const listedSet = new Set(manifest.files);
const have = (g, id) => listedSet.has(`${g}/${id}.png`);
const fx = require('./park-fixtures.cjs');

test('the pack: the manifest lists exactly the files on disk, with plain names', () => {
  const disk = [];
  for (const [g, files] of Object.entries(delivered())) for (const id of Object.keys(files)) disk.push(`${g}/${id}.png`);
  eq([...manifest.files].sort(), disk.sort());
  assert.ok(manifest.files.every(f => /^[a-z]+\/[A-Za-z0-9_-]+\.png$/.test(f)));
  assert.equal(manifest.v, 1);
});

test('the pack: no stray files, no wrong sizes; the only missing id is the animated fx/hidden-glint (fx group not delivered yet)', () => {
  const r = report();
  eq(r.extra, [], 'every delivered file is in the pack');
  eq(r.wrongSize, [], 'every file is a whole multiple of its cell');
  eq([r.noReady, r.readyWrongSize, r.readyOrphan], [[], [], []], 'every delivered file has its prepared 2x and 1x copies of the right size (node tools/prepare_park_art.js)');
  eq(r.missing, ['fx/hidden-glint'], 'update this list when the owner delivers more (and docs/ART_PROMPTS.md section 11)');
  assert.equal(r.expected - r.missing.length, r.delivered);
});

test('every game id the screens draw resolves to a delivered picture (or is listed here as missing)', () => {
  const G = fx.boot();
  const { UI } = G.Park.ArtUI ? { UI: G.Park.ArtUI } : {};
  const P = G.Park,
    C = G.Explore.Config;
  const ids = new Set(),
    want = (name, g = 'icons') => ids.add(`${g}/${name}`);
  for (const r of Object.keys(P.Species.ROLES)) want(UI.role(r));
  for (const r of C.ROLES) want(UI.role(r));
  for (const s of Object.keys(C.STATUS)) want(UI.status(s));
  for (const a of Object.values(C.ABILITIES)) want(UI.ability(a.id));
  for (const w of Object.keys(C.WEATHER)) want(UI.weather(w));
  for (const b of P.Biomes.LIST) for (const w of b.weather) want(UI.weather(w.id));
  for (const t of Object.keys(P.Species.TEMPERS)) want(UI.temper(t));
  for (const t of Object.keys(C.TEMPERS)) want(UI.temper(t));
  for (const n of P.Species.PERSONALITIES) want(UI.pers(n));
  for (const k of Object.keys(C.SUPPLIES)) if (UI.res(k)) want(UI.res(k));
  for (const k of C.RESOURCES) if (UI.res(k)) want(UI.res(k));
  for (const id of Object.keys(G.ACHIEVEMENT_DEFS)) want(UI.achCat(id));
  for (const id of Object.keys(P.EvoConfig.ITEM_TIER)) want(id, 'items');
  for (const t of P.Balls.TIERS) want('ball-' + t, 'items');
  for (const b of P.Biomes.LIST) {
    want(b.id, 'biomes');
    want(b.id, 'scenes');
  }
  for (const b of Object.values(P.Habitats.BUILDINGS)) {
    want(b.art, 'buildings');
    want(b.art + '-construction', 'buildings');
  }
  for (const nav of ['park', 'residents', 'team', 'expedition', 'evolve', 'pokedex', 'edit', 'parks', 'achievements', 'account', 'workshop', 'help', 'alert', 'check', 'lock']) want(nav);
  const missing = [...ids].filter(k => !listedSet.has(k + '.png'));
  // Step 2: the emblems and the backdrops of the four new biomes are code-drawn until delivered (docs/ART_PROMPTS.md section 13).
  eq(missing, ['swamp', 'highland', 'coast', 'desert'].flatMap(b => [`biomes/${b}`, `scenes/${b}`]), 'ids the screens ask for that the pack does not have (they fall back to the code-drawn icon): only the four new biomes');
  assert.ok(ids.size > 100, "the check covers the whole set: " + ids.size);
  // the obstacle and the site names of the walk
  for (const k of Object.keys(C.OBSTACLES)) assert.ok(have('tiles', k + '-closed') && have('tiles', k + '-open'), 'obstacle ' + k);
  for (const k of Object.keys(C.SITES)) {
    const states = { berries: ['ripe', 'picked'], herbs: ['ripe', 'picked'], ore: ['full', 'mined'], wood: ['full', 'gathered'], cache: ['closed', 'open'] }[k];
    for (const s of states) assert.ok(have('props', `site-${k}-${s}`), `site ${k} ${s}`);
  }
});

test('props: every catalog item of the edit mode has delivered art, at the size the catalog says (grass-tuft and the items of step 2 are the ones without)', () => {
  const G = fx.boot();
  const DC = G.Park.DecorConfig,
    files = delivered().props;
  const noArt = [];
  for (const id of DC.ORDER) {
    const it = DC.ITEMS[id];
    const names = it.variants.length ? it.variants.map(v => `${id}-${v}`) : [id];
    for (const n of names) {
      if (!files[n]) {
        noArt.push(n);
        continue;
      }
      const [w, h] = files[n],
        k = w / it.art[0];
      assert.ok(Number.isInteger(k) && h === it.art[1] * k, `${n}: ${w}x${h} vs ${it.art}`);
      eq(G.Park.Art.size('props', n), it.art);
    }
  }
  // The 28 items of step 2 (one biome each, docs/ART_PROMPTS.md 13.5) are code-drawn until the owner delivers them; so is the seeded tall grass.
  const STEP2 = ['tesla-coil', 'pylon', 'ice-pillar', 'igloo', 'tree-mangrove', 'mangrove-root', 'reed-cattail', 'bush-fern', 'lamp-bog', 'mud-wallow', 'rock-pillar', 'rock-cairn', 'flower-alpine', 'climbing-wall', 'wind-banner', 'hot-spring', 'tree-palm', 'driftwood', 'shells', 'beach-umbrella', 'tide-pool', 'beacon', 'tree-cactus', 'bush-cactus', 'rock-sandstone', 'bones', 'tumbleweed', 'shade-awning'];
  // The ten Guardian shrines of the legend trails (docs/ART_PROMPTS.md section 17, props/guardian-shrine-<biome>, 48 x 48) are code-drawn too until delivered.
  const want = ['grass-tuft', ...DC.SHRINE.biomes.map(b => DC.SHRINE.idOf(b))];
  for (const id of STEP2) {
    const it = DC.ITEMS[id];
    assert.ok(it, id + ' is in the catalog');
    want.push(...(it.variants.length ? it.variants.map(v => `${id}-${v}`) : [id]));
  }
  eq([...noArt].sort(), want.sort(), 'only the seeded tall grass, the items of step 2 and the shrines of step 3 are code-drawn');
});

// ---------------- the building plots of the map ----------------

test('buildings: each plot draws the finished building or its construction site, anchored on the door row', () => {
  const G = fx.boot();
  const P = G.Park,
    M = P.Map,
    H = P.Habitats,
    TS = M.TS;
  const calls = [];
  const realDraw = P.Art.draw;
  P.Art.draw = (ctx, g, id, x, y) => (calls.push([g, id, x, y]), true);
  try {
    for (const [biome, seed] of [['meadow', 7], ['forest', 3], ['lake', 11], ['cave', 5]]) {
      const sc = M.build(biome, seed),
        ids = Object.keys(H.BUILDINGS);
      assert.equal(sc.plots.length, ids.length, 'one plot per building (nine: the last four are the Training Yard, Workshop, Conservation Office and Trade Station)');
      sc.plots.forEach((pl, i) => {
        if (!pl) return assert.ok(i >= 5, `${biome}: plot ${i} found (only the last four may be missing at step 0: a crowded biome finds them in a strip)`);
        const art = H.BUILDINGS[ids[i]].art;
        calls.length = 0;
        assert.equal(sc.drawPlot(null, i, true), true);
        eq(calls[0], ['buildings', art, (pl.tx + 1) * TS, (pl.ty + 3) * TS - 6], 'centred on the 2x2 footprint, the door steps end on the door row');
        sc.drawPlot(null, i, false);
        assert.equal(calls[1][1], art + '-construction', 'an unbuilt plot shows its construction site');
        // the footprint (2x2) and the door row below it are reserved for the building
        for (const [x, y] of [[pl.tx, pl.ty], [pl.tx + 1, pl.ty], [pl.tx, pl.ty + 1], [pl.tx + 1, pl.ty + 1], [pl.tx, pl.ty + 2], [pl.tx + 1, pl.ty + 2]]) assert.equal(sc.reserved(x, y), 'plot', `${biome} plot ${i} tile ${x},${y}`);
      });
    }
    assert.equal(M.build('meadow', 7).drawPlot(null, 99, true), false, 'no such plot: nothing drawn');
  } finally {
    P.Art.draw = realDraw;
  }
});

test('buildings: without the art every plot still draws its code-drawn building or site, and decor cannot be placed on a plot or its door row', () => {
  const G = fx.boot();
  const P = G.Park,
    D = P.Decor;
  // jsdom-free: a canvas that only remembers what it was given
  P.BuildingArt.env.canvas = (w, h) => ({ width: w, height: h, getContext: () => ({ createImageData: (cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4) }), putImageData() {} }) });
  assert.equal(P.Art.any, false, 'an empty manifest: no art at all');
  const p = P.create(7, 'Calm');
  p.coins = 9000;
  p.rp = 200;
  p.berries = 400;
  p.rep = 100;
  const pk = p.parks[0],
    sc = D.sceneOf(pk);
  assert.equal(sc.plots.length, Object.keys(P.Habitats.BUILDINGS).length);
  assert.ok(sc.plots.every(Boolean), 'every plot of this meadow is found');
  sc.plots.forEach((pl, i) => {
    for (const built of [true, false]) {
      const rec = recorder();
      assert.equal(sc.drawPlot(rec, i, built), true, 'the code-drawn sprite when there is no art');
      const di = rec.calls.filter(c => c[0] === 'drawImage');
      assert.equal(di.length, 1, 'exactly one picture');
      eq(di[0].slice(2), [Math.round((pl.tx + 1) * P.Map.TS - 48), Math.round((pl.ty + 3) * P.Map.TS - 6 - 96 + 2), 96, 96], 'the 48 x 48 art cell centred on the plot, its bottom on the door row');
    }
    for (const [x, y] of [[pl.tx, pl.ty], [pl.tx + 1, pl.ty + 1], [pl.tx, pl.ty + 2], [pl.tx + 1, pl.ty + 2]]) {
      const c = D.canPlace(p, pk, 'bench', x, y, 0);
      assert.equal(c.ok, false, `bench at ${x},${y}`);
    }
  });
  // what the map adds to every frame when it is given the buildings of the park: one drawable per plot, whatever the art
  assert.equal(sc.plotDraws.length, 9);
  const rec = recorder();
  sc.plotDraws.forEach(d => d.draw(rec));
  assert.equal(rec.calls.filter(c => c[0] === 'drawImage').length, 9);
});

test('buildings: the delivered art wins when it draws; the code-drawn sprite is the fallback only while it does not (loading, failed, missing)', () => {
  const G = fx.boot();
  const P = G.Park;
  P.BuildingArt.env.canvas = (w, h) => ({ width: w, height: h, getContext: () => ({ createImageData: (cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4) }), putImageData() {} }) });
  const sc = P.Map.build('meadow', 7),
    realDraw = P.Art.draw,
    real = P.BuildingArt.draw;
  const used = [];
  P.BuildingArt.draw = (...a) => (used.push(a[1] + (a[2] ? '' : '-construction')), real(...a));
  try {
    P.Art.draw = () => true;
    sc.drawPlot(recorder(), 0, true);
    eq(used, [], 'art drew: no fallback');
    P.Art.draw = () => false;
    assert.equal(sc.drawPlot(recorder(), 0, true), true);
    assert.equal(sc.drawPlot(recorder(), 0, false), true);
    eq(used, ['welcome-center', 'welcome-center-construction'], 'art did not draw: the code-drawn building and its site');
    // a building whose art id nobody drew (a new one in habitats.js) still gets the plain cottage
    const w = P.Habitats.BUILDINGS.welcome,
      art = w.art;
    w.art = 'brand-new-building';
    try {
      assert.equal(sc.drawPlot(recorder(), 0, true), true);
      assert.equal(used.at(-1), 'brand-new-building');
      eq(Array.from(P.BuildingArt.pixels('brand-new-building', true).data), Array.from(P.BuildingArt.pixels('generic', true).data), 'drawn as the plain cottage');
    } finally {
      w.art = art;
    }
  } finally {
    P.Art.draw = realDraw;
    P.BuildingArt.draw = real;
  }
});

test('walk hook: no source means code-drawn; a source that returns nothing or throws is the same; a source is used as given', () => {
  const G = fx.boot();
  const C = G.Explore.Config;
  assert.equal(C.art('tiles', 'gap-open'), null, 'no source');
  C.setArt(() => null);
  assert.equal(C.art('tiles', 'gap-open'), null);
  C.setArt(() => {
    throw new Error('boom');
  });
  assert.equal(C.art('tiles', 'gap-open'), null, 'a source that fails counts as none');
  C.setArt('not a function');
  assert.equal(C.art('x', 'y'), null);
  const seen = [];
  C.setArt((g, id, res) => (seen.push([g, id, res]), { img: 'I', w: 16, h: 16, dx: 0, dy: 0 }));
  assert.equal(C.art('tiles', 'gap-open', 1).img, 'I');
  eq(seen, [['tiles', 'gap-open', 1]]);
  C.setArt(null);
  assert.equal(C.art('tiles', 'gap-open'), null);
});

/** The explore renderer in the fixtures' G (it only needs the document inside the functions this test does not call). */
function renderer(G) {
  new Function('G', read('js/explore/render.js'))(G);
  return G.Explore.Render;
}

test('walk: the scenery props follow the biome (pines in the forest, stalagmites for cave rocks), with a variant per tile and nothing for grass', () => {
  const G = fx.boot();
  const R = renderer(G);
  const tree = { type: 'tree', tx: 3, ty: 4 },
    rock = { type: 'rock', tx: 3, ty: 4 };
  const T = G.Tiles.BIOMES;
  const oakIdx = T.findIndex(b => b.prop === 'tree'),
    crystalIdx = T.findIndex(b => b.prop === 'crystal');
  assert.match(R.sceneryId(tree, oakIdx, 'meadow'), /^tree-oak-[abc]$/);
  assert.match(R.sceneryId(tree, oakIdx, 'forest'), /^tree-pine-[abc]$/);
  assert.match(R.sceneryId(tree, crystalIdx, 'cave'), /^rock-crystal-[abc]$/, 'the cave keeps its crystals');
  assert.match(R.sceneryId(rock, oakIdx, 'meadow'), /^rock-large-[abc]$/);
  assert.match(R.sceneryId(rock, crystalIdx, 'cave'), /^stalagmite-[abc]$/);
  assert.equal(R.sceneryId({ type: 'grass', tx: 1, ty: 1 }, oakIdx, 'forest'), null, 'grass has no art in the pack');
  assert.equal(R.sceneryId(tree, oakIdx, 'forest'), R.sceneryId(tree, oakIdx, 'forest'), 'the same tile always gets the same variant');
});

test('walk: obstacles, sites, camps and gates ask for the right art, per state, and fall back to code-drawing without it', () => {
  const G = fx.boot();
  const R = renderer(G),
    C = G.Explore.Config;
  const asked = [];
  let withArt = true;
  const art = { img: { id: 'img' }, w: 16, h: 16, dx: 2, dy: 0 };
  C.setArt((g, id) => (asked.push(g + '/' + id), withArt ? Object.assign({}, art, g === 'props' ? { w: 24, h: 24 } : {}) : null));
  const ctx = recorder();
  const TS = C.TS;
  // an obstacle tile: closed/open art, centred on the tile, bottom of the 16x16 cell on the tile's bottom edge
  asked.length = 0;
  R.drawObstacleTile(ctx, 'bramble', 3, 4, 0, false, 0);
  eq(asked, ['tiles/bramble-closed']);
  const di = ctx.calls.find(c => c[0] === 'drawImage');
  eq(di.slice(1), [art.img, Math.round(3 * TS + TS / 2 - 16 + 2), 4 * TS + TS - 32, 32, 32]);
  asked.length = 0;
  R.drawObstacleTile(ctx, 'boulder', 3, 4, 0, true, 0);
  eq(asked, ['tiles/boulder-open']);
  // a chasm and deep water keep their flat fill under the closed art (the art has a margin: no seams)
  ctx.calls.length = 0;
  R.drawObstacleTile(ctx, 'gap', 1, 1, 0, false, 0);
  assert.ok(ctx.calls.some(c => c[0] === 'fillRect' && c[3] === TS && c[4] === TS), 'the whole-tile fill goes first');
  assert.equal(ctx.calls.at(-1)[0], 'drawImage');
  // sites: the picture follows the state
  for (const [kind, ripe, done] of [['berries', 'ripe', 'picked'], ['herbs', 'ripe', 'picked'], ['ore', 'full', 'mined'], ['wood', 'full', 'gathered'], ['cache', 'closed', 'open']]) {
    for (const [taken, state] of [[false, ripe], [true, done]]) {
      asked.length = 0;
      R.drawSite(ctx, { kind, tx: 2, ty: 2, id: 1 }, taken, 0, 0);
      eq(asked, [`props/site-${kind}-${state}`]);
    }
  }
  // camps and gates
  asked.length = 0;
  R.drawCamp(ctx, { tx: 1, ty: 1, id: 1 }, 2, 0);
  R.drawCamp(ctx, { tx: 1, ty: 1, id: 1 }, 0, 0);
  R.drawGate(ctx, { tx: 1, ty: 1 }, 'return', 0);
  R.drawGate(ctx, { tx: 1, ty: 1 }, 'start', 0);
  eq(asked, ['props/camp-lit', 'props/camp-out', 'props/gate-return-open', 'props/gate-start']);
  // without art every one of them still draws itself in code (no throw, no picture)
  withArt = false;
  const plain = recorder();
  R.drawObstacleTile(plain, 'vines', 1, 1, 0, false, 0);
  R.drawObstacleTile(plain, 'gate', 1, 1, 0, true, 0);
  R.drawSite(plain, { kind: 'berries', tx: 1, ty: 1, id: 1 }, false, 0, 0);
  R.drawSite(plain, { kind: 'wood', tx: 1, ty: 1, id: 1 }, true, 0, 0);
  R.drawCamp(plain, { tx: 1, ty: 1, id: 1 }, 1, 0);
  R.drawGate(plain, { tx: 1, ty: 1 }, 'start', 0);
  assert.ok(plain.calls.length > 20, 'drawn in code');
  const noSrc = fx.boot();
  const R2 = renderer(noSrc),
    plain2 = recorder();
  R2.drawObstacleTile(plain2, 'bramble', 1, 1, 0, false, 0);
  R2.drawGate(plain2, { tx: 1, ty: 1 }, 'return', 0);
  assert.ok(!plain2.calls.some(c => c[0] === 'drawImage'), 'a page without a source never draws a picture');
});
