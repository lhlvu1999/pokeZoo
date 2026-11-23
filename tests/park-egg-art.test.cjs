// Headless tests of the code-drawn EGGS (js/park/egg-art.js): every type, the crack frames, the mystery egg, the hatch flash, the icons, determinism,
// the delivered-art ids and the markup. Pure pixel work: no canvas, no DOM.
//   node --test tests/park-egg-art.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const clone = fx.clone;

const G = fx.boot();
const EA = G.Park.EggArt;

const px = (pic, x, y) => Array.from(pic.data.slice((y * pic.w + x) * 4, (y * pic.w + x) * 4 + 4));
const solid = (pic, x, y) => px(pic, x, y)[3] > 0;
const count = pic => {
  let n = 0;
  for (let i = 3; i < pic.data.length; i += 4) if (pic.data[i]) n++;
  return n;
};
const hex = (pic, x, y) => '#' + px(pic, x, y).slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
const colours = pic => {
  const set = new Set();
  for (let y = 0; y < pic.h; y++) for (let x = 0; x < pic.w; x++) if (solid(pic, x, y)) set.add(hex(pic, x, y));
  return set;
};
const same = (a, b) => assert.deepEqual(Array.from(a.data), Array.from(b.data));

const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];

test('18 types: each has a palette of four colours, and every game type is one of them', () => {
  assert.deepEqual(clone(EA.TYPES), TYPES);
  for (const t of TYPES) {
    assert.equal(EA.COLORS[t].length, 4, t);
    assert.ok(EA.COLORS[t].every(c => /^#[0-9a-f]{6}$/.test(c)));
  }
  const types = new Set(G.DEX.flatMap(d => d.types));
  for (const t of types) assert.ok(TYPES.includes(t), 'the game has the type ' + t);
  // the base colours are all different (an egg is told apart by its type)
  assert.equal(new Set(TYPES.map(t => EA.COLORS[t][0])).size, 18);
});

test('the egg: 24 x 24, upright, a visible outline, bottom centre on the bottom of the egg, symmetric enough, all four frames valid for every type', () => {
  for (const t of TYPES) {
    for (let frame = 0; frame <= 3; frame++) {
      const pic = EA.egg({ type: t, dex: 25 }, frame);
      assert.deepEqual([pic.w, pic.h, pic.data.length], [24, 24, 24 * 24 * 4], `${t} ${frame}`);
      const n = count(pic);
      assert.ok(n > 180 && n < 330, `${t} frame ${frame}: ${n} pixels`);
      // the egg is inside the cell with a margin: nothing on the border rows or columns
      for (let i = 0; i < 24; i++) for (const [x, y] of [[i, 0], [i, 23], [0, i], [23, i]]) assert.equal(solid(pic, x, y), false, `${t}: border pixel ${x},${y}`);
      // bottom centre: the last solid row is the bottom of the egg and is centred
      let bottom = 0;
      for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (solid(pic, x, y)) bottom = y;
      assert.equal(bottom, 22, 'the egg sits on row 22 (one row of margin)');
      let lo = 99,
        hi = 0;
      for (let x = 0; x < 24; x++) if (solid(pic, x, bottom)) (lo = Math.min(lo, x)), (hi = Math.max(hi, x));
      assert.ok(Math.abs((lo + hi) / 2 - 11.5) <= 1, `${t}: the bottom is centred (${lo}..${hi})`);
      // the first solid row is the narrow top, higher than the middle: an egg stands with its point up
      let top = 99;
      for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (solid(pic, x, y)) top = Math.min(top, y);
      let w1 = 0,
        w2 = 0;
      for (let x = 0; x < 24; x++) (solid(pic, x, top + 1) && w1++, solid(pic, x, 17) && w2++);
      assert.ok(w1 < w2, `${t}: narrower on top (${w1} < ${w2})`);
      // dark outline colour on the edge, the type's base colour inside
      assert.ok(colours(pic).has('#1b1528'), 'outline');
      if (frame === 0) assert.ok(colours(pic).has(EA.COLORS[t][0]), `${t}: the base colour`);
    }
  }
});

test('the egg is deterministic: the same species gives the same pixels; the pattern follows the dex number and the colours follow the primary type', () => {
  for (const dex of [1, 4, 25, 133, 150, 700]) same(EA.egg(dex, 0), EA.egg(dex, 0));
  same(EA.egg({ type: 'fire', dex: 4 }, 0), EA.egg(4, 0)); // Charmander: fire
  assert.equal(EA.spec(4).type, 'fire');
  assert.equal(EA.spec(25).type, 'electric');
  assert.equal(EA.spec(1).type, 'grass', 'the PRIMARY type: Bulbasaur is grass, not poison');
  assert.equal(EA.spec(99999).type, 'normal');
  // six patterns by dex % 6: the same type, different dex numbers: different spots
  const sig = dex => Array.from(EA.egg({ type: 'normal', dex }, 0).data).join(',');
  const set = new Set([0, 1, 2, 3, 4, 5].map(i => sig(600 + i)));
  assert.equal(set.size, 6, 'six distinct patterns');
  assert.ok(sig(601) === sig(607), 'a fixed pattern (band): the same for every dex number of its kind');
  assert.ok(sig(600) !== sig(606), 'a seeded pattern (dots): the positions follow the number');
  // two species of one type share the palette but not always the pattern
  assert.notEqual(sig(7), sig(8));
  // spots are drawn inside the egg, never on the outline
  for (const dex of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const pic = EA.egg({ type: 'normal', dex }, 0);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (hex(pic, x, y) === EA.COLORS.normal[3] && solid(pic, x, y)) assert.ok(solid(pic, x - 1, y) && solid(pic, x + 1, y) && solid(pic, x, y - 1) && solid(pic, x, y + 1), 'a spot is inside');
    assert.ok(colours(pic).has(EA.COLORS.normal[3]), `dex ${dex}: spots are visible`);
  }
});

test('cracks grow frame by frame (1 to 3) and the last one glows; frame 0 has none', () => {
  const dark = pic => {
    let n = 0;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (hex(pic, x, y) === '#3a2a2a') n++;
    return n;
  };
  const counts = [0, 1, 2, 3].map(f => dark(EA.egg({ type: 'water', dex: 7 }, f)));
  assert.equal(counts[0], 0);
  assert.ok(counts[1] > 0 && counts[2] > counts[1] && counts[3] > counts[2], 'longer cracks: ' + counts);
  assert.ok(colours(EA.egg({ type: 'water', dex: 7 }, 3)).has('#fff6b0'), 'the last crack lets light through');
  assert.ok(!colours(EA.egg({ type: 'water', dex: 7 }, 2)).has('#fff6b0'));
  // a frame out of range is bounded, a different frame is a different picture
  same(EA.egg(7, 9), EA.egg(7, 3));
  same(EA.egg(7, -1), EA.egg(7, 0));
  assert.notDeepEqual(Array.from(EA.egg(7, 0).data), Array.from(EA.egg(7, 1).data));
});

test('the mystery egg: neutral cream, a gold "?" and a glint, the same shape; its cracks too', () => {
  const m = EA.mystery(0);
  assert.deepEqual([m.w, m.h], [24, 24]);
  const c = colours(m);
  assert.ok(c.has(EA.MYSTERY[0]) && c.has(EA.MYSTERY[3]) && c.has('#ffffff'), 'cream, gold and the glint');
  // the question mark is in the middle
  let gold = 0;
  for (let y = 9; y < 16; y++) for (let x = 9; x < 14; x++) if (hex(m, x, y) === EA.MYSTERY[3]) gold++;
  assert.ok(gold >= 8, 'the ? is ' + gold + ' pixels');
  same(EA.mystery(0), EA.mystery(0));
  // it differs from every typed egg
  for (const t of TYPES) assert.notDeepEqual(Array.from(EA.egg({ type: t, dex: 1 }, 0).data), Array.from(m.data));
  assert.ok(count(EA.mystery(3)) > 180);
  assert.ok(colours(EA.mystery(3)).has('#fff6b0'));
});

test('the hatch flash: 8 frames of 32 x 32 that grow and fade out, deterministic', () => {
  const sizes = [];
  for (let f = 0; f < 8; f++) {
    const pic = EA.flash(f);
    assert.deepEqual([pic.w, pic.h], [32, 32]);
    sizes.push(count(pic));
    same(pic, EA.flash(f));
  }
  assert.ok(sizes.every(n => n > 20), 'every frame draws something: ' + sizes);
  assert.ok(sizes[3] > sizes[0], 'it grows: ' + sizes);
  const alpha = f => {
    let max = 0;
    const pic = EA.flash(f);
    for (let i = 3; i < pic.data.length; i += 4) max = Math.max(max, pic.data[i]);
    return max;
  };
  assert.ok(alpha(7) < alpha(2), 'the last frame is fading: ' + alpha(7) + ' < ' + alpha(2));
  assert.equal(alpha(0) > 200, true);
  same(EA.flash(99), EA.flash(7));
});

test('markup: an SVG data URL per picture, cached; the <img> carries a label and the size; delivered art ids follow the document', () => {
  const pic = EA.egg(25, 0);
  const svg = EA.svg(pic);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 24 24" shape-rendering="crispEdges">/);
  assert.ok(svg.includes('<rect'));
  assert.ok((svg.match(/<rect/g) || []).length < 24 * 24, 'runs of one colour share a rect');
  const u = EA.url(pic, 'k');
  assert.match(u, /^data:image\/svg\+xml,/);
  assert.equal(EA.url(pic, 'k'), u);
  const h = EA.html(25, 48, { label: 'Pikachu egg' });
  assert.match(h, /<img class="pix pk-egg " src="data:image\/svg\+xml,/);
  assert.match(h, /width="48" height="48" alt="Pikachu egg"/);
  assert.match(EA.html(25, 32, { mystery: true }), /alt=""/);
  assert.match(EA.flashHtml(3, 64), /class="pix pk-flash/);
  // a label cannot break the markup
  assert.doesNotMatch(EA.html(25, 32, { label: '"><script>' }), /<script>/);
  // the ids of the delivered art
  assert.deepEqual(clone(EA.artId(25, 0, false)), ['props', 'egg-electric']);
  assert.deepEqual(clone(EA.artId(25, 0, true)), ['props', 'egg-mystery']);
  assert.deepEqual(clone(EA.artId(25, 2, false)), ['props', 'egg-crack-2']);
  assert.deepEqual(clone(EA.artId({ type: 'fairy', dex: 35 }, 0, false)), ['props', 'egg-fairy']);
});

test('the delivered art overrides the code-drawn egg when the loader has it (props/egg-<type>, 24 x 24)', () => {
  const G2 = fx.boot();
  const P = G2.Park;
  assert.deepEqual(clone(P.Art.size('props', 'egg-fire')), [24, 24]);
  assert.deepEqual(clone(P.Art.size('props', 'egg-mystery')), [24, 24]);
  assert.deepEqual(clone(P.Art.size('fx', 'fx-hatch')), [256, 32]);
  assert.deepEqual(clone(P.Art.size('icons', 'trait-quick_bond')), [16, 16]);
  // without a manifest nothing is delivered: the code-drawn egg is used
  assert.equal(P.Art.any, false);
  assert.match(P.EggArt.html(4, 40), /^<img class="pix pk-egg " src="data:image\/svg\+xml,/);
  // with a delivered picture the art-ui markup wins
  const real = P.ArtUI.html;
  P.ArtUI.html = (g, id, size, label, cls) => (g === 'props' && id === 'egg-fire' ? `<img data-art="${id}" class="${cls}">` : '');
  try {
    assert.match(P.EggArt.html(4, 40), /data-art="egg-fire"/);
    assert.match(P.EggArt.html(7, 40), /data:image\/svg\+xml/, 'a type without delivered art keeps the code-drawn egg');
  } finally {
    P.ArtUI.html = real;
  }
});

test('icons: the egg and the six traits have 12 x 12 code-drawn fallbacks (outline, one palette) registered for the interface', () => {
  const ids = ['icon-egg', ...G.Park.BreedingConfig.TRAIT_IDS.map(t => 'trait-' + t)];
  for (const id of ids) {
    const ic = EA.icons[id];
    assert.ok(ic, id);
    assert.equal(ic.rows.length, 12);
    assert.ok(ic.rows.every(r => r.length === 12 && /^[.k\w]+$/.test(r)), id);
    const chars = new Set(ic.rows.join('').split('').filter(c => c !== '.' && c !== 'k'));
    for (const c of chars) assert.ok(ic.pal[c], `${id}: palette for ${c}`);
    assert.ok(ic.rows.join('').includes('k'), id + ' has an outline');
    assert.ok(ic.rows.join('').replace(/[.k]/g, '').length >= 20, id + ' is not empty');
  }
  assert.equal(new Set(ids.map(id => EA.icons[id].rows.join(''))).size, 7, 'seven different pictures');
});
