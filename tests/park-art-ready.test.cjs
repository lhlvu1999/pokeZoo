// Tests of the prepared art (assets/park/ready/) and of everything that makes the park work when its page is opened by
// double-click (file://): the PNG codec of the tools, the shared reduction (js/park/art-reduce.js) against its previous
// behaviour, the loader's choice of source (ready > raw + runtime reduction > code-drawn), "no pixel is read when a prepared
// picture is used", and the manifests (manifest.js and manifest.json must agree with each other and with the files on disk).
//   node --test tests/park-art-ready.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const eq = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);
const tick = () => new Promise(r => setImmediate(r));
const png = require('../tools/lib/png.js');
const RD = require('../js/park/art-reduce.js');
const GOLDEN = JSON.parse(read('tests/park-art-golden.json'));

// ---------------- the PNG codec of the tools ----------------

/** A PNG file built by hand: `rows` are the unfiltered scanlines (Buffers), `filters` the filter type of each (default 0). */
function rawPng({ w, h, depth, color, rows, filters, plte, trns, interlace = 0 }) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(png.crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = depth;
  ihdr[9] = color;
  ihdr[12] = interlace;
  const bpp = Math.max(1, ((color === 6 ? 4 : color === 2 ? 3 : color === 4 ? 2 : 1) * depth) >> 3);
  // apply the filters to the rows (the encoder side of each type)
  const filtered = rows.map((row, y) => {
    const ft = (filters && filters[y]) || 0,
      out = Buffer.alloc(row.length + 1);
    out[0] = ft;
    for (let x = 0; x < row.length; x++) {
      const a = x >= bpp ? row[x - bpp] : 0,
        b = y ? rows[y - 1][x] : 0,
        c = x >= bpp && y ? rows[y - 1][x - bpp] : 0;
      let pred = 0;
      if (ft === 1) pred = a;
      else if (ft === 2) pred = b;
      else if (ft === 3) pred = (a + b) >> 1;
      else if (ft === 4) {
        const pa = Math.abs(b - c),
          pb = Math.abs(a - c),
          pc = Math.abs(a + b - 2 * c);
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[x + 1] = (row[x] - pred) & 255;
    }
    return out;
  });
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), ...(plte ? [chunk('PLTE', Buffer.from(plte))] : []), ...(trns ? [chunk('tRNS', Buffer.from(trns))] : []), chunk('IDAT', zlib.deflateSync(Buffer.concat(filtered))), chunk('IEND', Buffer.alloc(0))]);
}
const px = (im, x, y) => [...im.data.slice((y * im.w + x) * 4, (y * im.w + x) * 4 + 4)];

test('png codec: encode then decode gives the same pixels, with a palette (256 colours or fewer) or plain RGBA (more)', () => {
  for (const colours of [1, 7, 256, 257, 4000]) {
    const w = 37,
      h = 29,
      data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const c = (i * 2654435761) % colours;
      const transparent = i % 5 === 0;
      data.set([c & 255, (c * 7) & 255, (c >> 3) & 255, transparent ? 0 : i % 11 === 0 ? 128 : 255], i * 4);
      if (transparent) data.set([0, 0, 0, 0], i * 4); // the RGB of a transparent pixel is not kept
    }
    const buf = png.encode({ w, h, data });
    const hd = png.header(buf);
    eq([hd.w, hd.h, hd.depth, hd.interlace], [w, h, 8, 0]);
    assert.equal(hd.color, new Set(Array.from({ length: w * h }, (_, i) => data.slice(i * 4, i * 4 + 4).join())).size <= 256 ? 3 : 6, colours + ' colours: palette or RGBA');
    const back = png.decode(buf);
    eq([back.w, back.h], [w, h]);
    assert.ok(Buffer.from(back.data).equals(Buffer.from(data)), colours + ' colours round trip');
    assert.ok(png.encode({ w, h, data }).equals(buf), 'deterministic: same pixels, same bytes');
  }
});

test('png codec: decodes 8-bit gray, gray + alpha, RGB, RGBA, and palette of every depth, with every scanline filter and tRNS', () => {
  // gray, filter types 0..4 on five rows
  const rows = [0, 1, 2, 3, 4].map(y => Buffer.from([10 + y * 30, 200 - y * 20, (y * 77) & 255, 255 - y]));
  const g = png.decode(rawPng({ w: 4, h: 5, depth: 8, color: 0, rows, filters: [0, 1, 2, 3, 4] }));
  rows.forEach((r, y) => r.forEach((v, x) => eq(px(g, x, y), [v, v, v, 255])));
  // gray + alpha
  const ga = png.decode(rawPng({ w: 2, h: 1, depth: 8, color: 4, rows: [Buffer.from([50, 255, 90, 0])] }));
  eq(px(ga, 0, 0), [50, 50, 50, 255]);
  eq(px(ga, 1, 0), [90, 90, 90, 0]);
  // RGB with a transparent colour (tRNS) and RGBA
  const rgb = png.decode(rawPng({ w: 2, h: 2, depth: 8, color: 2, rows: [Buffer.from([1, 2, 3, 9, 9, 9]), Buffer.from([4, 5, 6, 7, 8, 9])], filters: [4, 2], trns: [0, 9, 0, 9, 0, 9] }));
  eq(px(rgb, 0, 0), [1, 2, 3, 255]);
  eq(px(rgb, 1, 0), [9, 9, 9, 0], 'tRNS colour key');
  const rgba = png.decode(rawPng({ w: 1, h: 2, depth: 8, color: 6, rows: [Buffer.from([1, 2, 3, 4]), Buffer.from([200, 100, 50, 25])], filters: [1, 3] }));
  eq([px(rgba, 0, 0), px(rgba, 0, 1)], [[1, 2, 3, 4], [200, 100, 50, 25]]);
  // palette at 8, 4, 2 and 1 bits (pixels packed, high bits first), tRNS alpha for the first entries only
  const plte = [255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9];
  const p8 = png.decode(rawPng({ w: 3, h: 1, depth: 8, color: 3, rows: [Buffer.from([2, 0, 1])], plte, trns: [128, 0] }));
  eq([px(p8, 0, 0), px(p8, 1, 0), px(p8, 2, 0)], [[0, 0, 255, 255], [255, 0, 0, 128], [0, 255, 0, 0]]);
  const p4 = png.decode(rawPng({ w: 3, h: 1, depth: 4, color: 3, rows: [Buffer.from([0x21, 0x30])], plte }));
  eq([px(p4, 0, 0).slice(0, 3), px(p4, 1, 0).slice(0, 3), px(p4, 2, 0).slice(0, 3)], [[0, 0, 255], [0, 255, 0], [9, 9, 9]]);
  const p2 = png.decode(rawPng({ w: 5, h: 1, depth: 2, color: 3, rows: [Buffer.from([0b00011011, 0b11000000])], plte }));
  eq([0, 1, 2, 3, 4].map(x => px(p2, x, 0).slice(0, 3)), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [9, 9, 9], [9, 9, 9]]);
  const p1 = png.decode(rawPng({ w: 3, h: 1, depth: 1, color: 3, rows: [Buffer.from([0b10100000])], plte }));
  eq([0, 1, 2].map(x => px(p1, x, 0).slice(0, 3)), [[0, 255, 0], [255, 0, 0], [0, 255, 0]]);
});

test('png codec: anything it cannot read is refused with a message that names it (16-bit, interlaced, bad file)', () => {
  assert.throws(() => png.decode(rawPng({ w: 1, h: 1, depth: 16, color: 6, rows: [Buffer.alloc(8)] })), /16-bit RGBA/);
  assert.throws(() => png.decode(rawPng({ w: 1, h: 1, depth: 4, color: 0, rows: [Buffer.alloc(1)] })), /4-bit gray/);
  assert.throws(() => png.decode(rawPng({ w: 1, h: 1, depth: 8, color: 6, rows: [Buffer.alloc(4)], interlace: 1 })), /interlaced/);
  assert.throws(() => png.decode(Buffer.from('not a png at all, really not one')), /not a PNG/);
  const good = png.encode({ w: 2, h: 2, data: new Uint8ClampedArray(16).fill(200) });
  const bad = Buffer.from(good);
  bad[bad.length - 20] ^= 0xff;
  assert.throws(() => png.decode(bad), /CRC|inflate|incorrect|invalid/i);
  assert.throws(() => png.decode(good.subarray(0, good.length - 30)), /truncated|CRC|inflate|unexpected/i);
});

test('png codec: every delivered raw file of the pack is a PNG the tools can read (8-bit RGBA, not interlaced)', () => {
  for (const g of ['props', 'icons', 'items', 'buildings', 'tiles', 'scenes', 'biomes']) {
    for (const f of fs.readdirSync(path.join(root, 'assets/park', g))) {
      const h = png.header(fs.readFileSync(path.join(root, 'assets/park', g, f)));
      assert.ok(h.depth === 8 && h.color === 6 && h.interlace === 0, `${g}/${f}: ${JSON.stringify(h)}`);
    }
  }
});

// ---------------- the shared reduction equals the previous behaviour ----------------

/** The loader and the shared reduction in a fresh sandbox (the same files the page loads, in its order). */
function loadArt(extra = {}) {
  const ctx = Object.assign({ console, Math, Promise, queueMicrotask, G: { Sprites: { PX: 2 }, Park: {} }, location: { protocol: 'http:' } }, extra);
  vm.createContext(ctx);
  for (const f of ['js/park/decor-config.js', 'js/park/art-reduce.js', 'js/park/art.js']) vm.runInContext(read(f), ctx, { filename: f });
  return { ctx, A: ctx.G.Park.Art, R: ctx.G.Park.ArtReduce };
}
const norm = data => {
  const b = Buffer.from(data);
  for (let i = 3; i < b.length; i += 4) if (!b[i]) b[i - 3] = b[i - 2] = b[i - 1] = 0; // the RGB of a transparent pixel is not significant
  return b;
};

test('art-reduce: the module loaded by the page and the one required by the tools are the same code, and art.js exposes it unchanged', () => {
  const { A, R } = loadArt();
  for (const k of ['reduceRGBA', 'boundsOf', 'isKey']) {
    assert.equal(typeof R[k], 'function', k);
    assert.equal(A[k].toString(), RD[k].toString(), k + ' is the same function in the page and in node');
  }
  assert.equal(A.reduceRGBA, R.reduceRGBA, 'Art.reduceRGBA is the shared function itself');
  const s = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 16 * 16; i++) s.set([(i * 37) & 255, (i * 11) & 255, (i * 5) & 255, i % 7 ? 255 : 0], i * 4);
  const a = R.reduceRGBA(s, 16, 16, 4, true),
    b = RD.reduceRGBA(s, 16, 16, 4, true);
  assert.ok(Buffer.from(a.data).equals(Buffer.from(b.data)) && a.w === b.w && a.h === b.h, 'identical output');
});

test('art-reduce: the output on real delivered files is exactly what the loader produced before the refactor (golden hashes)', () => {
  const { A } = loadArt();
  const keys = Object.keys(GOLDEN);
  assert.ok(keys.length >= 36);
  for (const k of keys) {
    const [file, res] = k.split('@'),
      [g, id] = file.split('/');
    const im = png.decode(fs.readFileSync(path.join(root, 'assets/park', g, id + '.png')));
    const r = A.reduceRaw(g, id, im.data, im.w, im.h, +res);
    const want = GOLDEN[k];
    eq([r.w, r.h], [want.w, want.h], k + ' size');
    eq(r.bounds, want.b, k + ' visible box');
    assert.equal(crypto.createHash('sha1').update(norm(r.data)).digest('hex'), want.sha, k + ' pixels');
  }
});

test('art-reduce: factorFor and reduceFor (a file already at the final size is used as it is)', () => {
  assert.equal(RD.factorFor(384, 48, 2), 4);
  assert.equal(RD.factorFor(384, 48, 1), 8);
  assert.equal(RD.factorFor(96, 48, 2), 1);
  assert.equal(RD.factorFor(10, 48, 2), 1, 'never below 1');
  const s = new Uint8ClampedArray(4 * 4 * 4);
  s.set([9, 8, 7, 255], (1 * 4 + 2) * 4);
  const r = RD.reduceFor(s, 4, 4, 2, 2); // 4 px for 2 art px at 2 per art px: factor 1
  assert.equal(r.raw, true);
  assert.equal(r.data, s);
  eq(r.bounds, { x0: 2, y0: 1, x1: 3, y1: 2 });
  const q = RD.reduceFor(new Uint8ClampedArray(8 * 8 * 4).fill(255), 8, 8, 2, 2);
  eq([q.raw, q.w, q.h], [false, 4, 4]);
});

// ---------------- the prepared files are what the pipeline makes, and what the manifests say ----------------

test('ready: every prepared file is exactly what tools/prepare_park_art.js makes from its raw file today (nothing stale)', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools/prepare_park_art.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /every prepared file is up to date/);
});

test('ready: the prepared pictures keep the pack\'s shape (2 px per art pixel, 1 px for the 1x set) and the colours of a small palette', () => {
  const { A } = loadArt();
  const man = JSON.parse(read('assets/park/manifest.json'));
  let n = 0;
  for (const [key, byRes] of Object.entries(man.ready)) {
    const [g, id] = key.split('/'),
      [cw, ch] = A.size(g, id);
    for (const [res, a] of Object.entries(byRes)) {
      eq([a[0], a[1]], [cw * res, ch * res], `${key}@${res}x`);
      const f = path.join(root, 'assets/park', 'ready', res === '1' ? '1x' : '', g, id + '.png');
      eq(png.header(fs.readFileSync(f)).w, a[0]);
      n++;
    }
  }
  assert.ok(n >= 2 * 240, 'both sets are there: ' + n);
  // a prepared picture has no half-transparent pixel and no chroma key left
  for (const key of ['buildings/welcome-center-construction', 'props/bench', 'props/gate-start', 'icons/lock']) {
    const [g, id] = key.split('/'),
      im = png.decode(fs.readFileSync(path.join(root, 'assets/park/ready', g, id + '.png')));
    for (let i = 0; i < im.w * im.h; i++) {
      const a = im.data[i * 4 + 3];
      assert.ok(a === 0 || a === 255, key + ': never half transparent');
      if (a) assert.ok(!RD.isKey(im.data[i * 4], im.data[i * 4 + 1], im.data[i * 4 + 2]), key + ': no chroma key');
    }
  }
});

test('manifest: manifest.js and manifest.json carry the same data, and they agree with the files on disk', () => {
  const json = JSON.parse(read('assets/park/manifest.json'));
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(read('assets/park/manifest.js'), ctx);
  eq(ctx.window.PS_PARK_ART, json, 'the script sets window.PS_PARK_ART to the same object as the json');
  assert.equal(json.v, 1);
  assert.match(json.ver, /^[0-9a-f]{10}$/);
  assert.match(read('assets/park/manifest.js'), /^\/\* GENERATED/, 'a plain classic script (no module syntax)');
  assert.doesNotMatch(read('assets/park/manifest.js'), /\b(import|export)\b/);
  // every listed raw file exists; every prepared entry belongs to a listed file and its files exist
  for (const f of json.files) assert.ok(fs.existsSync(path.join(root, 'assets/park', f)), f);
  for (const [key, byRes] of Object.entries(json.ready)) {
    assert.ok(json.files.includes(key + '.png'), key + ' is listed');
    for (const res of Object.keys(byRes)) assert.ok(fs.existsSync(path.join(root, 'assets/park/ready', res === '1' ? '1x' : '', key + '.png')), `${key}@${res}`);
    assert.ok(byRes[2], key + ' has the 2x picture');
  }
  eq(Object.keys(json.ready).sort(), json.files.map(f => f.replace(/\.png$/, '')).sort(), 'every raw file has a prepared copy');
  // and the tool agrees that nothing is stale
  const r = spawnSync(process.execPath, [path.join(root, 'tools/make_park_manifest.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // the visible box in the manifest is the real box of the prepared picture
  for (const key of ['props/tree-oak-a', 'buildings/care-center', 'icons/park', 'scenes/cave']) {
    const [g, id] = key.split('/'),
      im = png.decode(fs.readFileSync(path.join(root, 'assets/park/ready', g, id + '.png'))),
      b = RD.boundsOf(im.data, im.w, im.h);
    eq(json.ready[key][2], [im.w, im.h, b.x0, b.y0, b.x1, b.y1], key);
  }
});

test('manifest: recorded cries (assets/park/cries/<dex>.ogg or .mp3) are listed by species, change the fingerprint, and a folder without them has no such key', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'park-cries-'));
  try {
    const make = require('../tools/make_park_manifest.js');
    const none = make.build(tmp, false);
    assert.equal(none.payload.cries, undefined, 'no recordings: no key (the manifests of today stay as they are)');
    fs.mkdirSync(path.join(tmp, 'cries'));
    fs.writeFileSync(path.join(tmp, 'cries/25.ogg'), 'a');
    fs.writeFileSync(path.join(tmp, 'cries/4.mp3'), 'b');
    fs.writeFileSync(path.join(tmp, 'cries/4.ogg'), 'c');
    fs.writeFileSync(path.join(tmp, 'cries/pikachu.ogg'), 'd');
    fs.writeFileSync(path.join(tmp, 'cries/0.ogg'), 'e');
    fs.writeFileSync(path.join(tmp, 'cries/7.wav'), 'f');
    const r = make.build(tmp, true);
    eq(r.payload.cries, { 4: 'ogg', 25: 'ogg' }, 'real species only; the .ogg wins over the .mp3 of one species');
    eq(r.ignored.sort(), ['cries/0.ogg', 'cries/7.wav', 'cries/pikachu.ogg']);
    const j = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
    eq(j.cries, { 4: 'ogg', 25: 'ogg' });
    assert.notEqual(j.ver, '', 'the recordings alone give the page a fingerprint');
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(tmp, 'manifest.js'), 'utf8'), ctx);
    eq(ctx.window.PS_PARK_ART, j, 'the plain script says the same');
    fs.writeFileSync(path.join(tmp, 'cries/25.ogg'), 'changed');
    assert.notEqual(make.build(tmp, false).payload.ver, j.ver, 'a new recording changes the fingerprint');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('manifest: the generator writes both files from a folder of prepared files, and --check says when they are stale', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'park-manifest-'));
  try {
    const make = require('../tools/make_park_manifest.js');
    const solid = (w, h, box) => {
      const d = new Uint8ClampedArray(w * h * 4);
      for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) d.set([10, 20, 30, 255], (y * w + x) * 4);
      return png.encode({ w, h, data: d });
    };
    for (const d of ['icons', 'ready/icons', 'ready/1x/icons', 'props']) fs.mkdirSync(path.join(tmp, d), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'icons/a.png'), solid(128, 128, [0, 0, 1, 1]));
    fs.writeFileSync(path.join(tmp, 'icons/b.png'), solid(128, 128, [0, 0, 1, 1]));
    fs.writeFileSync(path.join(tmp, 'props/notes.txt'), 'x');
    fs.writeFileSync(path.join(tmp, 'ready/icons/a.png'), solid(32, 32, [2, 4, 30, 28]));
    fs.writeFileSync(path.join(tmp, 'ready/1x/icons/a.png'), solid(16, 16, [1, 2, 15, 14]));
    fs.writeFileSync(path.join(tmp, 'ready/icons/gone.png'), solid(32, 32, [0, 0, 1, 1])); // no raw file any more
    const r = make.build(tmp, false);
    assert.deepEqual(r.stale.sort(), ['manifest.js', 'manifest.json'], 'nothing written yet: both are missing');
    eq(r.payload.files, ['icons/a.png', 'icons/b.png']);
    eq(r.payload.ready, { 'icons/a': { 1: [16, 16, 1, 2, 15, 14], 2: [32, 32, 2, 4, 30, 28] } }, 'only listed files, with size and visible box');
    eq(r.orphans, ['ready/icons/gone.png']);
    make.build(tmp, true);
    assert.ok(fs.existsSync(path.join(tmp, 'manifest.js')) && fs.existsSync(path.join(tmp, 'manifest.json')));
    assert.deepEqual(make.build(tmp, false).stale, [], 'up to date after writing');
    const j = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(tmp, 'manifest.js'), 'utf8'), ctx);
    eq(ctx.window.PS_PARK_ART, j);
    fs.writeFileSync(path.join(tmp, 'ready/icons/a.png'), solid(32, 32, [3, 4, 30, 28]));
    assert.deepEqual(make.build(tmp, false).stale.sort(), ['manifest.js', 'manifest.json'], 'a changed prepared file makes both stale (and changes ver)');
    assert.notEqual(make.build(tmp, false).payload.ver, j.ver);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------- the loader: ready > raw + reduction > code-drawn; no pixel read for a prepared picture ----------------

/**
 * The loader in a sandbox with a fake Image. `dims` maps a file URL to the pixel size of that fake picture (a URL that is not
 * there fails to load); `shapes` maps a URL to the box [x0, y0, x1, y1] its fake picture paints. `reads` counts pixel reads.
 */
function sandbox({ dims = {}, shapes = {}, location = { protocol: 'http:' }, fetch, ps } = {}) {
  const made = [],
    ctx = {
      console,
      Math,
      Promise,
      queueMicrotask,
      location,
      fetch: fetch || (() => Promise.reject(new Error('offline'))),
      Image: class {
        set src(v) {
          this._src = v;
          made.push(v);
          queueMicrotask(() => {
            const d = dims[v.split('?')[0]];
            if (!d) return this.onerror && this.onerror();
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
  if (ps) ctx.PS_PARK_ART = ps;
  ctx.G = { Sprites: { PX: 2 }, Icons: { html: (n, s) => `<code-icon ${n} ${s}>` }, Park: { Biomes: { get: id => ({ id, icon: 'type:' + id }) } } };
  vm.createContext(ctx);
  for (const f of ['js/park/decor-config.js', 'js/park/art-reduce.js', 'js/park/art.js', 'js/park/art-ui.js']) vm.runInContext(read(f), ctx, { filename: f });
  const A = ctx.G.Park.Art,
    reads = { n: 0 };
  A.env.pixels = img => {
    reads.n++;
    if (img.data) return { data: img.data, w: img.w, h: img.h }; // a reduced canvas of fromPixels below
    const w = img.naturalWidth,
      h = img.naturalHeight,
      [x0, y0, x1, y1] = shapes[img.src.split('?')[0]] || [8, 8, w - 8, h - 8],
      data = new Uint8ClampedArray(w * h * 4);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([50, 120, 200, 255], (y * w + x) * 4);
    return { data, w, h };
  };
  A.env.fromPixels = r => ({ width: r.w, height: r.h, data: r.data, w: r.w, h: r.h, toDataURL: () => `data:fake;${r.w}x${r.h}` });
  return { A, ctx, made, reads, UI: ctx.G.Park.ArtUI };
}
const RAW = 'assets/park/icons/park.png',
  R2 = 'assets/park/ready/icons/park.png',
  R1 = 'assets/park/ready/1x/icons/park.png';
const READY = { 'icons/park': { 1: [16, 16, 1, 1, 15, 15], 2: [32, 32, 2, 2, 30, 30] } };

test('loader: a prepared picture is used as it is: nothing is read from it, the raw file is never even requested', async () => {
  const S = sandbox({ dims: { [R2]: [32, 32], [R1]: [16, 16], [RAW]: [128, 128] } });
  const { A } = S;
  A.setManifest(['icons/park.png'], READY);
  assert.equal(A.any, true);
  assert.equal(A.source('icons', 'park'), 'ready');
  assert.equal(A.image('icons', 'park'), null, 'loading');
  await tick();
  const img = A.image('icons', 'park');
  assert.equal(img.src, R2, 'the prepared 2x file itself (an <img>), not a canvas made from pixels');
  assert.equal(A.image('icons', 'park'), img, 'cached');
  assert.equal(A.image('icons', 'park', 1), null);
  await tick();
  assert.equal(A.image('icons', 'park', 1).src, R1, 'the 1x file for the small icons');
  eq(S.made, [R2, R1], 'only prepared files were requested');
  assert.equal(S.reads.n, 0, 'no getImageData: a page opened from file: can show it');
  assert.equal(A.url('icons', 'park'), R2, 'the DOM gets the file, not a data URL (a tainted canvas could not make one)');
  assert.match(S.UI.ico('res-coin', 16) + S.UI.html('icons', 'park', 16), /<img class="pix pk-art " src="assets\/park\/ready\/1x\/icons\/park.png" width="16" height="16"/);
  assert.equal(A.draw({ drawImage() {} }, 'icons', 'park', 10, 10), true);
  assert.equal(S.reads.n, 0);
  eq(A.stats(), { listed: 1, loaded: 1, failed: 0 });
});

test('loader: the fit offset of a prepared picture comes from the manifest (no pixel read) and equals the one computed from the raw file', async () => {
  const f = n => 'assets/park/' + n + '.png';
  // a tree delivered at 8x (256 x 384) that leans left and floats above the bottom of its cell: the same shape as art.test.cjs
  const dims = { [f('props/tree-oak-a')]: [256, 384], [f('ready/props/tree-oak-a')]: [64, 96], [f('ready/1x/props/tree-oak-a')]: [32, 48] };
  const shapes = { [f('props/tree-oak-a')]: [16, 24, 208, 360] };
  const raw = sandbox({ dims, shapes });
  raw.A.setManifest(['props/tree-oak-a.png']);
  raw.A.image('props', 'tree-oak-a');
  await tick();
  const want = raw.A.offset('props', 'tree-oak-a');
  eq(want, { dx: 4, dy: 8 });
  // the box of the 2x reduction of that shape: x 4..52, y 6..90 of 64 x 96
  const rd = sandbox({ dims, shapes });
  rd.A.setManifest(['props/tree-oak-a.png'], { 'props/tree-oak-a': { 1: [32, 48, 2, 3, 26, 45], 2: [64, 96, 4, 6, 52, 90] } });
  rd.A.image('props', 'tree-oak-a');
  await tick();
  eq(rd.A.offset('props', 'tree-oak-a'), want);
  assert.equal(rd.reads.n, 0, 'the box came from the manifest');
  // and the descriptor the expedition walk takes
  const ex = rd.A.forExplore('props', 'tree-oak-a');
  eq({ w: ex.w, h: ex.h, dx: ex.dx, dy: ex.dy }, { w: 32, h: 48, dx: 4, dy: 8 });
  assert.equal(rd.reads.n, 0);
});

test('loader: the source is chosen per asset: ready, else the raw file reduced here, else nothing (code-drawn)', async () => {
  // 1. ready listed and loadable: ready
  // 2. ready listed but the file fails: the raw file, reduced at runtime (http)
  const failing = sandbox({ dims: { [RAW]: [128, 128] } });
  failing.A.setManifest(['icons/park.png'], READY);
  failing.A.image('icons', 'park');
  await tick();
  assert.equal(failing.A.image('icons', 'park'), null, 'the prepared file failed: not yet');
  await tick();
  assert.equal(failing.A.source('icons', 'park'), 'raw', 'a failed prepared file falls through to the raw one');
  const c = failing.A.image('icons', 'park');
  eq([c.width, c.height], [32, 32], 'reduced at runtime to 2 px per art pixel');
  assert.equal(failing.reads.n, 1, 'this is the only path that reads pixels');
  eq(failing.made, [R2, RAW]);
  // 3. no prepared entry for it: raw + reduction straight away; nothing asked for a prepared file
  const rawOnly = sandbox({ dims: { [RAW]: [128, 128] } });
  rawOnly.A.setManifest(['icons/park.png']);
  assert.equal(rawOnly.A.source('icons', 'park'), 'raw');
  rawOnly.A.image('icons', 'park');
  await tick();
  eq([rawOnly.A.image('icons', 'park').width, rawOnly.A.image('icons', 'park', 1).width], [32, 16]);
  eq(rawOnly.made, [RAW]);
  // 4. nothing delivered: null for everything, nothing requested
  const none = sandbox();
  assert.equal(none.A.source('icons', 'park'), null);
  assert.equal(none.A.image('icons', 'park'), null);
  eq(none.made, []);
  assert.equal(none.A.any, false);
  // 5. a prepared picture of the other resolution serves a missing one (scenes only have the 2x file)
  const sc = sandbox({ dims: { 'assets/park/ready/scenes/cave.png': [512, 192] } });
  sc.A.setManifest(['scenes/cave.png'], { 'scenes/cave': { 2: [512, 192] } });
  sc.A.image('scenes', 'cave', 1);
  await tick();
  assert.equal(sc.A.image('scenes', 'cave', 1).src, 'assets/park/ready/scenes/cave.png');
  assert.equal(sc.UI.sceneUrl('cave'), 'assets/park/ready/scenes/cave.png');
});

test('file: pages: the manifest comes from the script, no request is made for the json or the raw files, and no pixel is read', async () => {
  const file = { protocol: 'file:' };
  let fetched = 0;
  const S = sandbox({
    location: file,
    ps: { v: 1, ver: 'abc123', files: ['icons/park.png', 'icons/lock.png'], ready: { 'icons/park': READY['icons/park'] } },
    fetch: async () => (fetched++, { ok: true, json: async () => ({ files: ['icons/other.png'] }) }),
    dims: { [R2]: [32, 32], [RAW]: [128, 128], 'assets/park/icons/lock.png': [128, 128] },
  });
  const { A } = S;
  assert.equal(await A.ready, 2, 'the global of manifest.js was applied');
  assert.equal(A.any, true, '... before anything asks (it is synchronous)');
  assert.equal(fetched, 0, 'the json is not fetched when the script is there');
  A.image('icons', 'park');
  A.image('icons', 'lock');
  await tick();
  assert.equal(A.image('icons', 'park').src, R2, 'no ?v= on a file: URL');
  assert.equal(A.image('icons', 'lock'), null, 'no prepared copy and pixels cannot be read here: the caller draws its code-drawn sprite');
  assert.equal(A.source('icons', 'lock'), null);
  eq(S.made, [R2], 'the raw file is not even requested');
  assert.equal(S.reads.n, 0);
  // with no script either, a file: page has no art and no request
  const bare = sandbox({ location: file, fetch: async () => (fetched++, { ok: true }) });
  assert.equal(await bare.A.ready, 0);
  assert.equal(fetched, 0);
  assert.equal(bare.A.any, false);
});

test('http pages: no script means the json is fetched (ready entries included); the prepared files carry the version as a cache-buster', async () => {
  const man = { v: 1, ver: 'deadbeef01', files: ['icons/park.png'], ready: READY };
  const S = sandbox({ fetch: async () => ({ ok: true, json: async () => man }), dims: { [R2]: [32, 32] } });
  assert.equal(await S.A.ready, 1);
  assert.equal(S.A.source('icons', 'park'), 'ready');
  S.A.image('icons', 'park');
  eq(S.made, [R2 + '?v=deadbeef01']);
  // a bad "ready" table is ignored entry by entry, never thrown
  for (const bad of [null, 5, [], { 'zzz/x': { 2: [1, 1] } }, { 'icons/park': { 2: ['a', 1] } }, { 'icons/park': { 3: [32, 32] } }, { '../x': { 2: [1, 1] } }]) {
    const T = sandbox();
    T.A.setManifest(['icons/park.png'], bad);
    assert.equal(T.A.source('icons', 'park'), 'raw', JSON.stringify(bad));
  }
});

// ---------------- the release build (on a temporary copy: nothing real is built or published) ----------------

test('release: tools/build_park.js on a copy keeps the manifest.js tag (versioned), bundles the art code, and refuses stale manifests', () => {
  const os = require('node:os');
  const { build } = require('../tools/build_park.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'park-art-build-'));
  const quiet = fn => {
    const log = console.log;
    console.log = () => {};
    try {
      return fn();
    } finally {
      console.log = log;
    }
  };
  try {
    fs.cpSync(path.join(root, 'js'), path.join(tmp, 'js'), { recursive: true, filter: f => !/park\.min\.js$|app\.min\.js$/.test(f) });
    fs.cpSync(path.join(root, 'css'), path.join(tmp, 'css'), { recursive: true });
    fs.cpSync(path.join(root, 'assets', 'park'), path.join(tmp, 'assets', 'park'), { recursive: true });
    fs.copyFileSync(path.join(root, 'dev-park.html'), path.join(tmp, 'dev-park.html'));
    quiet(() => build({ root: tmp, expose: true, minify: false }));
    const page = fs.readFileSync(path.join(tmp, 'park.html'), 'utf8');
    assert.match(page, /<script src="assets\/park\/manifest\.js\?v=[0-9a-f]{10}"><\/script>/, 'the manifest script stays in the page, outside the bundle, with a version');
    assert.ok(page.indexOf('assets/park/manifest.js') < page.indexOf('js/park.min.js'), 'and before the bundle');
    const bundle = fs.readFileSync(path.join(tmp, 'js', 'park.min.js'), 'utf8');
    for (const f of ['js/park/art-reduce.js', 'js/park/art.js', 'js/park/building-art.js']) assert.match(bundle, new RegExp('/\\* ' + f.replace(/[./]/g, '\\$&') + ' \\*/'), f + ' is in the bundle');
    assert.doesNotMatch(page, /G\.ParkDev|park-dev/);
    // a stale or missing manifest stops the build (the page would show the wrong art)
    fs.appendFileSync(path.join(tmp, 'assets', 'park', 'manifest.js'), '\n/* edited by hand */\n');
    assert.throws(() => quiet(() => build({ root: tmp, expose: true, minify: false })), /out of date.*prepare_park_art/);
    fs.rmSync(path.join(tmp, 'assets', 'park', 'manifest.js'));
    assert.throws(() => quiet(() => build({ root: tmp, expose: true, minify: false })), /manifest\.js/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the pages that load the manifest carry its fingerprint, so a browser that cached an older manifest.js asks for the new one (dev-park.html, dev-explore.html; the release page gets it from the build)', () => {
  const make = require('../tools/make_park_manifest.js');
  const manifest = read('assets/park/manifest.js');
  const want = `<script src="assets/park/manifest.js?v=${make.fingerprint(manifest)}"></script>`;
  assert.deepEqual(make.PAGES, ['dev-park.html', 'dev-explore.html']);
  for (const page of make.PAGES) assert.ok(read(page).includes(want), `${page} has ${want}`);
  assert.equal(make.fingerprint(manifest).length, 10);
  assert.notEqual(make.fingerprint(manifest), make.fingerprint(manifest + '\n'), 'any change of the manifest changes the tag');
  // tagPages: old plain tag -> versioned, a stale version -> the new one, a current one is left alone, a page without the tag is not touched
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ps-tag-'));
  try {
    const put = (name, html) => fs.writeFileSync(path.join(tmp, name), html);
    put('dev-park.html', '<head><script src="assets/park/manifest.js"></script></head>');
    put('dev-explore.html', '<head><script src="assets/park/manifest.js?v=0000000000"></script></head>');
    assert.deepEqual(make.tagPages(tmp, manifest, false).sort(), ['dev-explore.html', 'dev-park.html'], 'check only: both are stale and nothing is written');
    assert.match(fs.readFileSync(path.join(tmp, 'dev-park.html'), 'utf8'), /manifest\.js"><\/script>/);
    assert.deepEqual(make.tagPages(tmp, manifest).sort(), ['dev-explore.html', 'dev-park.html']);
    for (const page of make.PAGES) assert.ok(fs.readFileSync(path.join(tmp, page), 'utf8').includes(want), page);
    assert.deepEqual(make.tagPages(tmp, manifest), [], 'idempotent');
    put('dev-park.html', '<head>no manifest here</head>');
    assert.deepEqual(make.tagPages(tmp, manifest), [], 'a page without the tag is left as it is');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
