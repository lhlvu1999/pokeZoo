// The sound of the shiny encounters (js/park/sfx.js, audio-config.js, cries.js): every new event name has a recipe, the jingles duck the music,
// and the shiny CRY (the species' own cry with one shimmering layer) is deterministic and bounded. No browser, no audio: tests/audio-fake.cjs.
//   node --test tests/park-shiny-audio.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fk = require('./audio-fake.cjs');

const J = x => JSON.parse(JSON.stringify(x));
const read = f => fs.readFileSync(path.join(fk.root, f), 'utf8');
const files = (() => {
  const a = fk.FILES.slice(),
    i = a.indexOf('js/core/audio.js');
  a.splice(i + 1, 0, 'js/data/music.js');
  return a;
})();
const world = (o = {}) => {
  const AudioContext = fk.makeContext(o.ac || {});
  const b = fk.boot({ files, AudioContext });
  b.G.Park.Audio.setKnown(() => true);
  b.fire('pointerup');
  return { b, G: b.G, A: b.G.Park.Audio, P: b.G.Park, C: b.G.Park.AudioConfig, AC: AudioContext, ctx: () => AudioContext.last };
};

test('every new shiny event has a recipe, a short one, and the jingles duck the music', () => {
  const { P, C } = world();
  for (const n of ['walk.shiny', 'walk.shinyGone', 'catch.shiny', 'shiny.join', 'jingle.shiny', 'jingle.shinyGet']) {
    assert.ok(P.Sfx.RECIPES[n], 'a recipe for ' + n);
    assert.equal(P.Sfx.resolve(n, {}), n);
    assert.ok(P.Sfx.analyze(P.Sfx.RECIPES[n]).end < 4, n + ' is short');
  }
  assert.ok(C.JINGLES.includes('jingle.shiny') && C.JINGLES.includes('jingle.shinyGet'));
  assert.ok(C.MIX.priority.includes('shiny.join') && C.MIX.priority.includes('jingle.shinyGet'));
  // the code that asks for them (the whole-code scan of park-audio.test.cjs covers the rest)
  const code = ['js/park/explore-host.js', 'js/ui/park-ui.js', 'js/ui/park-nursery-ui.js', 'js/explore/wild.js'].map(read).join('\n');
  for (const n of ['catch.shiny', 'shiny.join', 'shinyGone']) assert.ok(code.includes(n), n);
  // the walk announces them through the module's optional audio hook, the director plays them with the "walk." prefix
  assert.match(read('js/explore/wild.js'), /C\.sound\("shiny", \{ dex: w\.dex \}\)/);
});

test('the walk\'s shiny chime plays through the director while the walk is on screen, and the catch sting and the join jingle play anywhere', () => {
  const { A, ctx } = world();
  A.setScene('walk');
  assert.equal(A.onEvent('walk.shiny', { dex: 25 }), true);
  assert.equal(A.onEvent('walk.shinyGone', { dex: 25 }), true);
  A.setScene('park');
  assert.equal(A.onEvent('walk.shiny', { dex: 25 }), false, 'a walk sound is silent outside the walk');
  assert.equal(A.onEvent('shiny.join', { dex: 25 }), true);
  assert.ok(ctx(), 'a context was made by the plays');
});

test('the shiny cry: the same cry with one shimmering layer, deterministic (two boots, no Math.random), bounded in length, pitch, volume and voices', () => {
  const a = world(),
    b = world();
  const CR = a.C.CRY;
  const src = read('js/park/cries.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(src, /Math\.random/);
  for (const dex of [1, 4, 25, 94, 133, 143, 249, 384, 700, 800, 906]) {
    const base = a.P.Cries.recipe(dex),
      sh = a.P.Cries.recipe(dex, true);
    assert.equal(sh.shiny, true, 'species ' + dex);
    assert.deepEqual(J(sh), J(b.P.Cries.recipe(dex, true)), 'deterministic across boots: ' + dex);
    assert.equal(a.P.Cries.recipe(dex, true), a.P.Cries.recipe(dex, true), 'cached: one object');
    assert.deepEqual(J(sh.layers.slice(0, -1)), J(base.layers), 'its own layers are kept');
    assert.deepEqual(J(sh.layers[sh.layers.length - 1]), ['shimmer', 1]);
    for (const k of ['f0', 'dur', 'vol', 'wave', 'cut', 'vib', 'contour', 'atk', 'rel']) assert.deepEqual(J(sh[k]), J(base[k]), k + ' is the species\' own');
    assert.ok(sh.dur >= CR.MIN_DUR && sh.dur <= CR.MAX_DUR && sh.f0 >= CR.MIN_F0 && sh.f0 <= CR.MAX_F0 && sh.vol <= 0.2);
    assert.ok(a.P.Cries.sources(sh) <= CR.SOURCES + 3, 'the shimmer adds three voices at most: ' + a.P.Cries.sources(sh));
    assert.ok(a.P.Cries.sources(sh) > a.P.Cries.sources(base));
  }
  assert.equal(a.P.Cries.recipe(99999, true), null, 'not a species: nothing');
});

test('the shiny cry renders on the rig without errors: the shimmer adds oscillators, every value is finite and the volume stays under the same target', () => {
  const w = world();
  const dex = 25;
  const run = shiny => {
    const AC = fk.makeContext({});
    const ctx = new AC();
    const dest = ctx.createGain();
    const k = w.P.Sfx.rig(ctx, dest, w.P.Sfx.seededNoise(ctx), 0);
    const r = w.P.Cries.recipe(dex, shiny);
    const end = w.P.Cries.render(k, r, { vol: 1 });
    return { k, r, end };
  };
  const a = run(false),
    b = run(true);
  assert.ok(Number.isFinite(b.end.end) && b.end.end <= w.C.CRY.MAX_DUR + 0.05);
  assert.ok(b.k.sources > a.k.sources, 'the shimmer made more sources');
  assert.equal(b.r.vol, a.r.vol, 'no louder than the normal cry');
});
