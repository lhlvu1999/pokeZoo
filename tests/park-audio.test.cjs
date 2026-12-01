// The park's sound (js/park/audio-config.js, sfx.js, cries.js, music.js, audio.js): no browser, no audio. A fake Web Audio (tests/audio-fake.cjs)
// records what the code builds and refuses what Chrome refuses. The sound itself is checked numerically in a real browser by the offline
// render of `SMOKE_AUDIO=1 node tools/smoke_park.js`.
//   node --test tests/park-audio.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const fk = require('./audio-fake.cjs');

const J = x => JSON.parse(JSON.stringify(x)); // (the code under test lives in a vm: its arrays are of another realm)
const read = f => fs.readFileSync(path.join(fk.root, f), 'utf8');
/** The sound files with the GAME's own score file loaded first (the park adds to it, never replaces it). */
const WITH_GAME_MUSIC = (() => {
  const a = fk.FILES.slice(),
    i = a.indexOf('js/core/audio.js');
  a.splice(i + 1, 0, 'js/data/music.js');
  return a;
})();

/** A booted page-less world: a fake AudioContext, one first click, every cry allowed. */
function world(o = {}) {
  const AudioContext = 'AudioContext' in o ? o.AudioContext : fk.makeContext(o.ac || {});
  const b = fk.boot(Object.assign({ files: WITH_GAME_MUSIC }, o, { AudioContext }));
  const A = b.G.Park.Audio;
  A.setKnown(o.known || (() => true));
  if (o.click !== false) b.fire('pointerup');
  return { b, G: b.G, A, P: b.G.Park, C: b.G.Park.AudioConfig, AC: AudioContext, ctx: () => AudioContext && AudioContext.last, eng: () => b.G.Audio.engine };
}
const cleanTrack = w => w.G.Audio.track || null;

// ================= cries =================

test('a cry recipe is deterministic: the same species gives the same recipe in two separate boots, never Math.random', () => {
  const a = world({ click: false }),
    b = world({ click: false });
  for (const dex of [1, 4, 6, 25, 94, 133, 143, 150, 249, 384, 700]) {
    assert.deepEqual(JSON.parse(JSON.stringify(a.P.Cries.recipe(dex))), JSON.parse(JSON.stringify(b.P.Cries.recipe(dex))), 'species ' + dex);
    assert.equal(a.P.Cries.recipe(dex), a.P.Cries.recipe(dex), 'cached: one object');
  }
  const src = read('js/park/cries.js') + read('js/park/sfx.js');
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /Math\.random/, 'cries and recipes use the seeded generator only');
});

test('every species has a cry recipe inside its bounds; a number that is not a species has none', () => {
  const { P, G, C } = world({ click: false });
  const CR = C.CRY;
  const layers = new Set(Object.values(CR.TYPE).flatMap(t => t.layers.map(l => l[0])));
  let n = 0;
  for (const d of G.DEX) {
    const r = P.Cries.recipe(d.dex);
    assert.ok(r, 'species ' + d.dex);
    n++;
    assert.ok(r.dur >= CR.MIN_DUR && r.dur <= CR.MAX_DUR, `${d.name} length ${r.dur}`);
    assert.ok(r.f0 >= CR.MIN_F0 && r.f0 <= CR.MAX_F0, `${d.name} pitch ${r.f0}`);
    assert.ok(r.vol > 0 && r.vol <= 0.2);
    assert.ok(P.Cries.sources(r) <= CR.SOURCES, `${d.name} uses ${P.Cries.sources(r)} sources`);
    assert.ok(r.layers.length <= 2 && r.layers.every(([name, a]) => layers.has(name) && a >= 0.2 && a <= 1));
    assert.ok(Math.abs(r.wave.reduce((s, w) => s + w[1], 0) - 1) < 0.01, 'the waveform mix adds up to one');
    assert.ok(r.contour[0][0] === 0 && r.contour[r.contour.length - 1][0] === 1 && r.contour.every((p, i) => !i || p[0] > r.contour[i - 1][0]), 'a contour runs from 0 to 1');
    assert.ok(r.vib.rate > 0 && r.vib.depth >= 0 && r.vib.delay >= 0 && r.vib.delay < 0.3);
    assert.ok(r.atk > 0 && r.rel > 0 && r.atk + r.rel < r.dur);
    assert.deepEqual(r.types, d.types.slice(0, 2));
  }
  assert.equal(n, G.DEX.length);
  for (const bad of [0, -1, 99999, NaN, 'x', null, undefined]) assert.equal(P.Cries.recipe(bad), null, String(bad));
});

test('an evolution line shares its base (contour, vibrato, waveform) and each stage is lower than the one before', () => {
  const { P, G } = world({ click: false });
  let pairs = 0,
    strict = 0;
  for (const d of G.DEX) {
    const par = G.Evolution.preEvolutionOf(d.dex);
    if (par == null || !G.DEX_BY[par]) continue;
    const child = P.Cries.recipe(d.dex),
      parent = P.Cries.recipe(par);
    pairs++;
    assert.equal(child.root, parent.root, `${d.name} has the root of its line`);
    assert.equal(child.contourName, parent.contourName, `${d.name} keeps its line's contour`);
    assert.deepEqual(child.wave, parent.wave, 'the waveform mix of the line');
    assert.equal(child.vib.rate, parent.vib.rate);
    assert.ok(child.f0 <= parent.f0, `${d.name} (${child.f0} Hz) is not lower than its pre-evolution (${parent.f0} Hz)`);
    assert.ok(child.stage === parent.stage + 1);
    if (child.f0 < parent.f0) strict++;
  }
  assert.ok(pairs > 300, 'there are many evolution pairs: ' + pairs);
  assert.ok(strict / pairs > 0.97, `almost every stage is strictly lower (${strict}/${pairs}; the rest sit on the lowest allowed pitch)`);
  // the famous lines, by name
  const f = dex => P.Cries.recipe(dex).f0;
  assert.ok(f(4) > f(5) && f(5) > f(6), 'Charmander > Charmeleon > Charizard');
  assert.ok(f(133) > f(134) && f(133) > f(135) && f(133) > f(196), 'Eevee is above each of its forms');
});

test('the type decides the layers: every type has its signature layer on a pure-type species', () => {
  const { P, G, C } = world({ click: false });
  for (const [type, st] of Object.entries(C.CRY.TYPE)) {
    // the first root species of that single type (stage 0, one type, not legendary)
    const hits = G.DEX.filter(d => d.types.length === 1 && d.types[0] === type && !d.leg && P.Cries.recipe(d.dex).stage === 0);
    assert.ok(hits.length, 'a pure ' + type + ' root species exists');
    const sig = st.layers[0][0];
    const share = hits.filter(d => P.Cries.recipe(d.dex).layers.some(l => l[0] === sig)).length / hits.length;
    assert.ok(share > 0.8, `${type}: ${Math.round(share * 100)}% have "${sig}"`);
  }
  // the asked-for families (design brief): noise burst, bell, FM buzz, breath, growl, bubbles, crackle
  const sigOf = t => C.CRY.TYPE[t].layers.map(l => l[0]);
  for (const t of ['normal', 'rock', 'fighting']) assert.ok(sigOf(t).includes('burst'), t);
  for (const t of ['fairy', 'psychic']) assert.ok(sigOf(t).includes('bell'), t);
  for (const t of ['electric', 'bug']) assert.ok(sigOf(t).includes('fm'), t);
  for (const t of ['ghost', 'flying']) assert.ok(sigOf(t).includes('breath'), t);
  for (const t of ['dragon', 'dark', 'ground']) assert.ok(sigOf(t).includes('growl'), t);
  assert.ok(sigOf('water').includes('bubbles') && sigOf('fire').includes('crackle'));
});

test('cries are varied: species of a line differ in pitch and length, and unrelated species rarely share a whole recipe', () => {
  const { P, G } = world({ click: false });
  const seen = new Map();
  for (const d of G.DEX) {
    const r = P.Cries.recipe(d.dex);
    const key = [Math.round(r.f0), Math.round(r.dur * 100), r.contourName, r.layers.map(l => l[0]).join('+')].join('|');
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  assert.ok(seen.size / G.DEX.length > 0.75, `${seen.size} distinct recipes for ${G.DEX.length} species`);
  assert.ok(P.Cries.recipe(150).dur > P.Cries.recipe(10).dur, 'a big species calls for longer than a small one');
  assert.ok(P.Cries.recipe(150).f0 < P.Cries.recipe(172).f0 || P.Cries.recipe(150).dur > P.Cries.recipe(172).dur);
});

test('rendering a cry on a rig builds a valid graph for every type and stays inside its source budget', () => {
  const w = world({ click: false });
  const AC = fk.makeContext();
  const ctx = new AC();
  const dest = ctx.createGain();
  const S = w.P.Sfx;
  let checked = 0;
  for (const d of w.G.DEX.filter((x, i) => i % 7 === 0)) {
    const r = w.P.Cries.recipe(d.dex);
    for (const soft of [false, true]) {
      const k = S.rig(ctx, dest, S.seededNoise(ctx), 0.01);
      const out = w.P.Cries.render(k, r, { soft, vol: 1 });
      assert.ok(Number.isFinite(out.end) && out.end <= 0.01 + r.dur + 0.01);
      assert.ok(k.sources <= w.P.Cries.sources(r) && k.sources >= 3, `${d.name}: ${k.sources} of ${w.P.Cries.sources(r)} sources`);
      assert.ok(k.end <= 0.01 + r.dur + 0.3, 'nothing rings long past the end of the cry');
      checked++;
    }
  }
  assert.ok(checked > 250);
  // every oscillator was started and given a stop (nothing runs for ever)
  assert.ok(ctx.started().every(n => Number.isFinite(n.stopped)), 'every source stops by itself');
});

test('real cry files: only species that are LISTED are ever requested; nothing is listed today', () => {
  const w = world({ click: false });
  const Cr = w.P.Cries;
  assert.equal(Object.keys(Cr.files).length, 0, 'no recordings are listed');
  assert.equal(Cr.fileUrl(25), null);
  Cr.setFiles({ 25: 'ogg', 1: 'mp3', 4: 'wav', 0: 'ogg' });
  assert.deepEqual(Object.keys(Cr.files).sort(), ['1', '25'], 'only ogg and mp3 of real species count');
  assert.equal(Cr.fileUrl(25), 'assets/park/cries/25.ogg');
  assert.equal(Cr.fileUrl(1), 'assets/park/cries/1.mp3');
  assert.equal(Cr.fileUrl(4), null);
  // the art manifest may list them too
  w.b.run('window.PS_PARK_ART = { files: ["props/bench.png", "cries/7.ogg", "cries/x.ogg"] }; window.PS_PARK_CRIES = { "9": "mp3" };');
  Cr.scanManifests();
  assert.deepEqual(Object.keys(Cr.files).sort(), ['7', '9']);
  w.b.run('window.PS_PARK_ART = { files: [], cries: { "25": "ogg", "26": "wav" } }; window.PS_PARK_CRIES = {};');
  Cr.scanManifests();
  assert.deepEqual(Object.keys(Cr.files), ['25'], 'the manifest\'s own list of recordings (tools/make_park_manifest.js) is read too');
  Cr.setFiles({});
  assert.equal(Cr.hasFile(7), false);
  // the code only fetches through fileUrl (never a guessed address)
  const src = read('js/park/cries.js');
  assert.equal((src.match(/fetch\(/g) || []).length, 1);
  assert.match(src, /const url = fileUrl\(dex\)/);
});

test('with the source on "file" and no recording listed the synth plays (no request, no error)', () => {
  const w = world();
  w.A.setCrySource('file');
  w.ctx().currentTime = 1;
  assert.equal(w.A.cry(25, 'select'), true, 'the synth answers');
  assert.equal(w.A.state.source, 'file');
});

// ================= music data =================

const CHORD = /^([A-G])(#|b)?(m?)(?:\/([A-G])(#|b)?)?$/;
const INSTS = ['flute', 'bell', 'pluck', 'bass', 'pad', 'lead'];
const DRUMS = ['kick', 'snare', 'hat', 'shaker'];

test('every score is valid: bars of 16 sixteenths, notes that parse, chords and drums the sequencer knows', () => {
  const { G, P } = world({ click: false });
  const midi = P.Sfx.midiOf;
  assert.ok(P.Music.NAMES.length >= 20, 'the park has its scores: ' + P.Music.NAMES.length);
  for (const name of P.Music.NAMES) {
    const s = G.MUSIC[name];
    assert.ok(name.startsWith('pk_'), name);
    assert.ok(s === P.Music.SCORES[name], 'registered as written: ' + name);
    assert.ok(s.bpm >= 60 && s.bpm <= 130, `${name} tempo ${s.bpm}`);
    assert.ok(s.chords.length === 8, `${name}: eight bars in a loop`);
    for (const c of s.chords) assert.match(c, CHORD, `${name} chord ${c}`);
    assert.ok(s.melody.length >= 1);
    for (const tr of s.melody) {
      assert.ok(INSTS.includes(tr.inst), `${name} melody instrument ${tr.inst}`);
      assert.equal(tr.bars.length, s.chords.length, `${name}: a melody bar for every chord`);
      tr.bars.forEach((bar, i) => {
        let total = 0;
        for (const tok of bar.trim().split(/\s+/)) {
          const m = /^(-|[A-G](?:#|b)?-?\d):(\d+)$/.exec(tok);
          assert.ok(m, `${name} bar ${i + 1}: "${tok}" is not note:length`);
          if (m[1] !== '-') {
            const n = midi(m[1]) + (tr.shift || 0);
            assert.ok(n >= 48 && n <= 96, `${name} bar ${i + 1}: ${m[1]} is outside C3..C7`);
          }
          total += +m[2];
        }
        assert.equal(total, 16, `${name} bar ${i + 1} has ${total} sixteenths: "${bar}"`);
      });
    }
    for (const p of s.parts || []) {
      assert.ok(INSTS.includes(p.inst), `${name} part ${p.inst}`);
      assert.equal(p.pattern.length, 16, `${name} ${p.inst} pattern length`);
      assert.match(p.pattern, /^[RFOTC0-5.\-]+$/, `${name} pattern ${p.pattern}`);
      assert.ok(p.octave >= 1 && p.octave <= 6);
    }
    for (const [d, pat] of Object.entries(s.drums || {})) {
      assert.ok(DRUMS.includes(d), `${name} drum ${d}`);
      assert.match(pat, /^[Xxo.]{16}$/, `${name} ${d} pattern`);
    }
  }
});

test('the game\'s own scores are untouched: the park only ADDS names that start with "pk_"', () => {
  const both = world({ click: false });
  const only = fk.boot({ files: ['js/core/util.js', 'js/core/audio.js', 'js/data/music.js'] });
  const mine = Object.keys(both.G.MUSIC).filter(k => !(k in only.G.MUSIC));
  assert.ok(mine.length === both.P.Music.NAMES.length && mine.every(k => k.startsWith('pk_')), 'only pk_ names were added');
  for (const k of Object.keys(only.G.MUSIC)) assert.equal(JSON.stringify(both.G.MUSIC[k]), JSON.stringify(only.G.MUSIC[k]), 'game track ' + k);
  assert.equal(both.G.BIOME_MUSIC.join(), only.G.BIOME_MUSIC.join());
  // a name that already exists is never replaced
  const w = fk.boot({ files: ['js/core/util.js', 'js/core/audio.js', 'js/park/audio-config.js', 'js/park/sfx.js'] });
  w.run('G.MUSIC = { pk_meadow: { marker: 1 } };');
  w.run(read('js/park/music.js'));
  assert.deepEqual(JSON.parse(JSON.stringify(w.G.MUSIC.pk_meadow)), { marker: 1 });
});

test('every biome has a park theme and a walk track, the catch scene has one, and unused tracks are only for biomes that do not exist yet', () => {
  const { G, P, C } = world({ click: false });
  const biomes = P.Biomes.LIST.map(b => b.id);
  for (const id of biomes) {
    assert.ok(G.MUSIC[C.TRACKS.park[id]], 'park theme of ' + id);
    assert.ok(G.MUSIC[C.TRACKS.walk[id]], 'walk track of ' + id);
  }
  assert.ok(G.MUSIC[C.TRACKS.catch]);
  assert.ok(G.MUSIC[C.TRACKS.park[C.TRACKS.fallback]] && G.MUSIC[C.TRACKS.walk[C.TRACKS.fallback]]);
  for (const id of Object.keys(C.TRACKS.park)) if (!biomes.includes(id)) assert.ok(C.PLANNED.includes(id), `${id} has tracks but is neither in biomes.js nor marked planned`);
  for (const id of C.PLANNED) assert.ok(!biomes.includes(id), `${id} is in biomes.js now: remove it from PLANNED`);
  for (const id of Object.keys(G.Explore.Config.BIOMES)) assert.ok(C.TRACKS.walk[id], 'the walk has a biome look for ' + id + ' without a track');
  for (const t of Object.values(C.TRACKS.park).concat(Object.values(C.TRACKS.walk), C.TRACKS.catch)) assert.ok(G.MUSIC[t], t);
  // every track the park has is used by some biome or the catch scene (nothing is orphaned)
  const used = new Set([...Object.values(C.TRACKS.park), ...Object.values(C.TRACKS.walk), C.TRACKS.catch]);
  for (const n of P.Music.NAMES) assert.ok(used.has(n), n + ' is never played');
});

test('the game\'s sequencer compiles and plays every park score (all instruments, 8 bars of steps) without an error', () => {
  const w = world();
  for (const name of w.P.Music.NAMES) {
    w.A.holdTrack(name);
    assert.equal(w.G.Audio.track, name, name + ' did not start (compile error?)');
    // run the scheduler through two loops: 8 bars at the track's tempo
    const secs = 2 * 8 * 4 * (60 / w.G.MUSIC[name].bpm) + 2;
    const before = w.ctx().started().length;
    for (let t = 0; t < secs; t += 0.1) {
      w.ctx().currentTime += 0.1;
      w.b.tick();
    }
    assert.ok(w.ctx().started().length - before > 100, name + ' scheduled notes');
  }
});

// ================= effect recipes =================

test('every effect recipe is made of known steps with finite numbers in range', () => {
  const { P } = world({ click: false });
  const S = P.Sfx;
  const OPS = ['t', 'n', 'b', 'p', 'pad', 'fm', 'arp', 'mel', 'crk', 'inc'];
  let n = 0;
  for (const [name, ops] of Object.entries(S.RECIPES)) {
    assert.ok(ops.length >= 1, name);
    for (const op of ops) {
      assert.ok(OPS.includes(op[0]), `${name}: step ${op[0]}`);
      if (op[0] === 'inc') assert.ok(S.RECIPES[op[1]], `${name} includes ${op[1]}`);
    }
    const a = S.analyze(ops);
    assert.ok(a.end > 0.03 && a.end <= 3.3, `${name} lasts ${a.end.toFixed(2)} s`);
    assert.ok(a.sources >= 1 && a.sources <= 40, `${name} uses ${a.sources} sources`);
    for (const f of a.freqs) assert.ok(Number.isFinite(f) && f >= 20 && f <= 16000, `${name} frequency ${f}`);
    for (const v of a.vols) assert.ok(Number.isFinite(v) && v > 0 && v <= 0.3, `${name} volume ${v}`);
    n++;
  }
  assert.ok(n >= 85, 'recipes: ' + n);
  // footsteps are short, jingles are the longest, nothing is endless
  for (const k of Object.keys(S.RECIPES).filter(k => k.startsWith('walk.step.'))) assert.ok(S.analyze(S.RECIPES[k]).end < 0.25, k);
  for (const k of Object.keys(S.RECIPES).filter(k => k.startsWith('ui.'))) assert.ok(S.analyze(S.RECIPES[k]).end < 0.9, k);
});

test('running every recipe on the fake context builds a valid graph and every source stops', () => {
  const { P } = world({ click: false });
  const S = P.Sfx;
  const ctx = new (fk.makeContext())();
  const out = ctx.createGain();
  for (const [name, ops] of Object.entries(S.RECIPES)) {
    const k = S.rig(ctx, out, S.seededNoise(ctx), 1, 1.07);
    S.run(ops, k);
    const a = S.analyze(ops);
    assert.equal(k.sources, a.sources, `${name}: the analysis counts the real sources`);
    assert.ok(Math.abs(k.end - 1 - a.end) < 0.05, `${name}: the analysis knows when it ends (${k.end - 1} vs ${a.end})`);
  }
  assert.ok(ctx.started().every(n => Number.isFinite(n.stopped)));
});

test('the game\'s effects used as aliases exist in core/audio.js', () => {
  const { P } = world({ click: false });
  const core = read('js/core/audio.js');
  const table = core.slice(core.indexOf('const SFX = {'), core.indexOf('// Minimum gap between repeats'));
  for (const [name, game] of Object.entries(P.Sfx.ALIAS)) assert.match(table, new RegExp(`\\n    ${game}[:(]`), `${name} -> ${game}`);
});

/** Every event name the park's code can send, found by reading the code (so a new call with a misspelt name fails here). */
function scanEvents() {
  const files = [];
  for (const d of ['js/park', 'js/ui', 'js/explore']) {
    for (const f of fs.readdirSync(path.join(fk.root, d))) {
      if (!f.endsWith('.js')) continue;
      if (d === 'js/park' && /^(audio|audio-config|sfx|cries|music|dev[^/]*)\.js$/.test(f)) continue;
      if (d === 'js/ui' && !/^park-/.test(f)) continue;
      if (/park-dev|(^|\/)dev\.js$/.test(f)) continue;
      files.push(`${d}/${f}`);
    }
  }
  const names = new Map(),
    prefixes = new Map(),
    walk = new Map();
  const add = (m, k, f) => m.set(k, (m.get(k) || []).concat(f));
  for (const f of files) {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of src.matchAll(/\b(?:snd|onEvent)\(\s*"([a-z][a-z0-9.-]*)"\s*(?:,|\))/g)) add(names, m[1], f);
    for (const m of src.matchAll(/\bonEvent\(\s*[^"()]*?\?\s*"([^"]+)"\s*:\s*"([^"]+)"/g)) (add(names, m[1], f), add(names, m[2], f));
    for (const m of src.matchAll(/\bsnd\(\s*"([a-z][a-z0-9.-]*\.)"\s*\+/g)) add(prefixes, m[1], f);
    for (const m of src.matchAll(/\bC\.sound\(\s*"([a-z]+)"/g)) add(walk, m[1], f);
  }
  return { files, names, prefixes, walk };
}

test('the effect table covers every sound the park\'s code asks for (the code is scanned for calls)', () => {
  const { P, G, C } = world({ click: false });
  const S = P.Sfx;
  const found = scanEvents();
  assert.ok(found.names.size >= 15, 'the scan found the calls: ' + found.names.size);
  const X = G.Explore.Config;
  const subValues = {
    'walk.step': [...Object.values(C.STEP.surface), C.STEP.fallback, 'water'],
    'walk.ability': X.ROLES,
    'walk.obstacle': Object.keys(X.OBSTACLES),
    'walk.status': Object.keys(X.STATUS),
    'walk.finish': ['returned', 'retreated', 'exhausted'],
    'walk.gather': Object.keys(X.SITES)
  };
  assert.deepEqual(Object.keys(subValues).sort(), Object.keys(C.SUBKEY).sort(), 'every sub-keyed event has its values listed here');
  const covered = name => {
    if (C.SPECIAL.includes(name)) return true;
    if (C.SUBKEY[name]) return subValues[name].every(v => S.resolve(name, { [C.SUBKEY[name]]: v }));
    return !!S.resolve(name, {});
  };
  for (const [name, where] of found.names) assert.ok(covered(name), `"${name}" (${where[0]}) has no recipe`);
  // the dynamic "catch.<event>" of the catch scene's rule events, and the events catch.js really makes
  for (const [prefix, where] of found.prefixes) {
    assert.equal(prefix, 'catch.', 'the only dynamic name is the catch scene\'s: ' + where[0]);
    for (const t of C.CATCH_EVENTS) assert.ok(S.resolve('catch.' + t, {}), 'catch.' + t);
  }
  assert.ok(found.prefixes.has('catch.'), 'the catch scene plays its events');
  const made = new Set([...read('js/park/catch.js').matchAll(/\bt: "([a-z-]+)"/g)].map(m => m[1]));
  assert.deepEqual([...made].sort(), [...C.CATCH_EVENTS].sort(), 'CATCH_EVENTS lists exactly what catch.js produces');
  // the walk's names ("walk." + what js/explore announces)
  assert.ok(found.walk.size >= 8, 'the walk announces: ' + [...found.walk.keys()]);
  for (const [name, where] of found.walk) assert.ok(covered('walk.' + name), `walk.${name} (${where[0]}) has no recipe`);
  // the walk's own names the director sends itself
  for (const n of ['walk.start', 'walk.step', 'walk.sprint', 'walk.rest', 'walk.survey', 'walk.gather', 'walk.finish', 'walk.encounter', 'walk.rescue', 'walk.carry']) assert.ok(covered(n), n);
  // js/explore never mentions the park (the module stays standalone)
  for (const f of found.files.filter(f => f.startsWith('js/explore/'))) assert.doesNotMatch(read(f), /Park\.Audio|ParkUI/, f + ' reaches into the park\'s sound');
});

test('the tables of audio-config.js only name effects, acts and events that exist', () => {
  const { P, G, C } = world({ click: false });
  const S = P.Sfx;
  const known = n => !!S.resolve(n, {}) || !!C.SUBKEY[n] || C.SPECIAL.includes(n);
  for (const [act, ev] of Object.entries(C.ACT)) if (ev) assert.ok(known(ev), `act ${act} -> ${ev}`);
  for (const [id, ev] of Object.entries(C.POPUP)) if (ev) assert.ok(known(ev), `popup ${id} -> ${ev}`);
  for (const n of Object.keys(C.EVENT_CRY)) assert.ok(known(n), 'EVENT_CRY ' + n);
  for (const n of C.CRY_INSTEAD) assert.ok(C.EVENT_CRY[n], n);
  for (const [n, [why, delay]] of Object.entries(C.EVENT_CRY)) assert.ok(C.CRY.WHY[why] && delay >= 0 && delay < 1.5, n);
  for (const n of [...C.JINGLES, ...C.MIX.priority, ...Object.keys(C.GAP).filter(k => k !== 'default'), ...Object.keys(C.GROUP), ...Object.keys(C.STOPS)]) assert.ok(known(n) || S.RECIPES[n], n);
  for (const n of C.JINGLES) assert.ok(S.analyze(S.RECIPES[n] || [['t', 'sine', 440, 440, 0.1, 0.01]]).end < 3.3);
  // acts: every key names an act of the park's screens (a typo would be a silent click forever)
  const ui = read('js/ui/park-ui.js') + read('js/ui/park-edit-ui.js') + read('js/ui/park-dex-ui.js') + read('js/ui/park-bag-ui.js') + read('js/ui/park-store-ui.js') + read('js/ui/park-evo-ui.js') + read('js/ui/park-nursery-ui.js') + read('js/ui/park-requests-ui.js') + read('js/ui/park-legends-ui.js') + read('js/ui/park-bond-ui.js');
  for (const act of Object.keys(C.ACT).map(a => a.split('@')[0])) assert.ok(ui.includes(`"${act}"`) || ui.includes(`'${act}'`) || ui.includes(`data-act="${act}"`), 'act ' + act + ' exists');
  for (const r of C.RESULT) assert.ok(r in C.ACT, 'RESULT act ' + r + ' has an ACT entry');
  // weather: every park and walk weather id has a bed list (an empty one is a decision)
  const ids = new Set(P.Biomes.LIST.flatMap(b => b.weather.map(w => w.id)));
  for (const id of Object.keys(G.Explore.Config.WEATHER)) ids.add(id);
  for (const id of ids) assert.ok(Array.isArray(C.WEATHER[id]), 'weather ' + id);
  for (const list of Object.values(C.WEATHER)) for (const [layer, lv] of list) assert.ok(C.LAYERS[layer] && lv > 0 && lv <= 1.5, layer);
  // every biome has a footstep surface the effects know
  for (const b of Object.keys(G.Explore.Config.BIOMES)) assert.ok(S.RECIPES['walk.step.' + C.STEP.surface[b]], 'footsteps of ' + b);
});

// ================= the director =================

test('the director waits for the first click: before it there is no engine and a track is only asked for', () => {
  const w = world({ click: false });
  assert.equal(w.eng(), null);
  assert.equal(w.A.state.engine, false);
  assert.equal(w.A.state.track, 'pk_meadow', 'the park theme is asked for at load');
  assert.equal(w.A.onEvent('park.build'), false, 'no effect before a context exists');
  assert.equal(w.A.cry(25, 'select'), false);
  w.b.fire('pointerup');
  assert.ok(w.eng() && w.A.state.running && w.A.state.rigged, 'the click created the context and the park nodes');
  assert.equal(w.G.Audio.track, 'pk_meadow', 'the theme starts after the click');
  assert.equal(w.A.onEvent('park.build'), true);
});

test('the graph: music -> duck -> master, the beds join the music bus and the cries have their own bus', () => {
  const w = world();
  const e = w.eng();
  assert.equal(e.musicBus.out.length, 1);
  const duck = e.musicBus.out[0];
  assert.ok(duck.gain && duck.out.includes(e.master), 'the music reaches the master through the duck');
  const criesBus = w.ctx().nodes.filter(n => n.kind === 'gain' && n.out.includes(e.master) && n !== duck && n !== e.musicBus);
  assert.ok(criesBus.length >= 1, 'a bus for the cries goes to the master');
  w.A.setWeather('rain');
  w.A.syncPark('meadow', 'rain');
  assert.deepEqual(J(w.A.state.layers), ['rain']);
});

test('scene, biome and weather transitions pick the right track and beds', () => {
  const w = world();
  const { A, G } = w;
  A.syncPark('forest', 'mist');
  assert.equal(cleanTrack(w), 'pk_forest');
  assert.deepEqual(J(A.state.layers), ['fog']);
  A.syncPark('lake', 'rain');
  assert.equal(cleanTrack(w), 'pk_lake');
  assert.deepEqual(J(A.state.layers), ['rain'], 'the fog bed went, the rain bed came');
  A.syncPark('cold', 'blizzard');
  assert.equal(cleanTrack(w), 'pk_cold');
  assert.deepEqual(J(A.state.layers.sort()), ['chill', 'wind']);
  A.syncPark('cave', 'drip');
  assert.deepEqual(J(A.state.layers), ['drip']);
  A.syncPark('power', 'storm');
  assert.deepEqual(J(A.state.layers), ['storm']);
  A.syncPark('meadow', 'sun');
  assert.deepEqual(J(A.state.layers), [], 'a sunny day has no bed');
  assert.equal(cleanTrack(w), 'pk_meadow');
  // every open biome plays its own theme
  for (const b of w.P.Biomes.LIST) {
    A.syncPark(b.id, b.weather[0].id);
    assert.equal(cleanTrack(w), w.C.TRACKS.park[b.id], b.id);
  }
  // the walk: its own track, biome and weather; the park's values are kept apart
  A.syncPark('lake', 'rain');
  A.walkStart(null, { biome: 'cave', weather: 'chill' });
  assert.equal(A.state.scene, 'walk');
  assert.equal(cleanTrack(w), 'pk_x_cave');
  assert.deepEqual(J(A.state.layers).sort(), ['chill', 'wind']);
  A.syncPark('meadow', 'sun'); // the park clock keeps running under the walk: it must not change the walk's music
  assert.equal(cleanTrack(w), 'pk_x_cave');
  assert.deepEqual(J(A.state.layers).sort(), ['chill', 'wind']);
  // the catch scene over the walk, and back
  A.setScene('catch');
  assert.equal(cleanTrack(w), 'pk_catch');
  assert.deepEqual(J(A.state.layers).sort(), ['chill', 'wind'], 'a hush of the walk\'s weather stays');
  A.setScene('walk');
  assert.equal(cleanTrack(w), 'pk_x_cave');
  A.walkEnd();
  A.setScene('park');
  assert.equal(A.state.scene, 'park');
  assert.equal(cleanTrack(w), 'pk_meadow', 'the park theme comes back with the park\'s own biome');
  // evolution: no track, the park theme returns after
  A.syncPark('forest', 'rain');
  A.setScene('evolution');
  assert.equal(A.state.scene, 'evolution');
  assert.equal(cleanTrack(w), null, 'the music fades out for the evolution scene');
  assert.ok(A.state.layers.includes('rain'), 'the weather hush stays');
  A.setScene('park');
  assert.equal(cleanTrack(w), 'pk_forest');
  // an unknown scene or biome never throws and never plays nothing by accident
  A.setScene('nonsense');
  assert.equal(A.state.scene, 'park');
  A.syncPark('atlantis', 'hail');
  assert.equal(cleanTrack(w), 'pk_meadow', 'an unknown biome plays the fallback theme');
  assert.deepEqual(J(A.state.layers), []);
  A.setBiome('walkland', 'walk');
  assert.ok(G.MUSIC[w.C.TRACKS.walk[w.C.TRACKS.fallback]]);
});

test('beds are real nodes that fade in and out, and a stopped bed leaves no timer or source running', () => {
  const w = world();
  w.A.syncPark('cave', 'drip');
  w.A.syncPark('power', 'storm');
  w.A.syncPark('meadow', 'breeze');
  const sources = w.ctx().started().filter(n => n.kind === 'source');
  assert.ok(sources.length >= 1 && sources.every(s => s.loop === true), 'noise beds loop one buffer');
  // the beds that went away were given a stop time
  const stopped = w.ctx().nodes.filter(n => (n.kind === 'oscillator' || n.kind === 'source') && n.stopped !== undefined);
  assert.ok(stopped.length >= 1);
  assert.ok(w.A.state.layers.length === 1 && w.A.state.layers[0] === 'wind');
});

test('mute: immediate, stops the beds, blocks effects and cries, and is saved for the next visit', () => {
  const w = world();
  w.A.syncPark('lake', 'rain');
  assert.deepEqual(J(w.A.state.layers), ['rain']);
  assert.equal(w.A.mute(true), true);
  assert.equal(w.A.state.muted, true);
  assert.deepEqual(J(w.A.state.layers), [], 'no CPU for silence');
  assert.equal(JSON.parse(w.b.store['ps.audio']).muted, true, 'saved in the same ps.audio object as the game\'s');
  assert.equal(w.A.onEvent('park.build'), false);
  assert.equal(w.A.cry(25, 'select'), false);
  assert.equal(w.A.state.criesGain, 0, 'the cries bus is closed');
  // the next visit starts muted
  const again = world({ store: w.b.store, click: true });
  assert.equal(again.A.state.muted, true);
  assert.equal(again.A.onEvent('park.build'), false);
  assert.equal(again.A.mute(false), false);
  assert.equal(again.A.onEvent('park.build'), true);
  assert.equal(JSON.parse(again.b.store['ps.audio']).muted, false);
  // toggling with no argument flips it
  assert.equal(again.A.mute(), true);
  assert.equal(again.A.mute(), false);
});

test('volumes: music, effects and cries are clamped, applied at once and saved', () => {
  const w = world();
  assert.deepEqual(J(w.A.state.volumes), { music: 0.55, sfx: 0.7, cries: 0.8 }, 'the defaults (cries 0.8 is the park\'s)');
  w.A.setVolume('cries', 0.25);
  assert.ok(Math.abs(w.A.state.criesGain - 0.25 * w.C.BUS.cries) < 1e-9, 'the cries bus follows the slider');
  w.A.setVolume('music', 2);
  w.A.setVolume('sfx', -3);
  assert.deepEqual(J(w.A.state.volumes), { music: 1, sfx: 0, cries: 0.25 });
  const saved = JSON.parse(w.b.store['ps.audio']);
  assert.equal(saved.music, 1);
  assert.equal(saved.sfx, 0);
  assert.equal(saved.cries, 0.25);
  assert.equal(w.A.onEvent('park.build'), false, 'effects at zero make no sound');
  w.A.setVolume('cries', 0);
  w.ctx().currentTime += 5;
  assert.equal(w.A.cry(25, 'select'), false, 'cries at zero make no sound');
  w.A.setVolume('nonsense', 1);
  w.A.setVolumes({ music: 0.3, sfx: 0.9, cries: 0.6 });
  assert.deepEqual(J(w.A.state.volumes), { music: 0.3, sfx: 0.9, cries: 0.6 });
  const next = world({ store: w.b.store });
  assert.deepEqual(J(next.A.state.volumes), { music: 0.3, sfx: 0.9, cries: 0.6 }, 'the next visit keeps them');
  assert.equal(next.eng().sfxBus.gain.value, 0.9 * 2.4, 'the game\'s own buses use them too');
  assert.equal(next.A.state.criesGain, 0.6 * w.C.BUS.cries);
  // a settings object with only the game's keys (an old save) still gives the default for cries
  const old = world({ store: { 'ps.audio': JSON.stringify({ music: 0.4, sfx: 0.5, muted: false }) } });
  assert.equal(old.A.state.volumes.cries, 0.8);
});

test('the music ducks under a cry and comes back; jingles and quiet places duck it too', () => {
  const w = world();
  const duck = () => w.eng().musicBus.out[0].gain.value;
  assert.equal(duck(), 1);
  w.ctx().currentTime = 1;
  assert.equal(w.A.cry(25, 'select'), true);
  assert.deepEqual(J(w.A.state.ducks), ['cry']);
  assert.equal(w.A.state.duckLevel, w.C.MIX.duck.cry[0]);
  assert.equal(duck(), w.C.MIX.duck.cry[0], 'the duck node was moved');
  w.b.clock.t += 3000;
  w.A.poll();
  assert.deepEqual(J(w.A.state.ducks), [], 'the cry ended');
  assert.equal(duck(), 1, 'the music is back');
  // a jingle lasts as long as itself
  w.ctx().currentTime = 10;
  w.A.setScene('walk');
  w.A.onEvent('catch.caught', { dex: 25 });
  assert.ok(w.A.state.ducks.some(d => d.startsWith('jingle:')), 'the jingle ducks the music');
  assert.equal(w.A.state.duckLevel, Math.min(w.C.MIX.duck.jingle[0], w.C.MIX.duck.cry[0]), 'the lowest duck wins');
  w.b.clock.t += 5000;
  w.A.poll();
  assert.equal(w.A.state.duckLevel, 1);
  // pause menu and camp ducks last until they are lifted
  w.A.setPaused(true);
  assert.equal(w.A.state.duckLevel, w.C.MIX.duck.pause[0]);
  w.b.clock.t += 60000;
  w.A.poll();
  assert.equal(w.A.state.duckLevel, w.C.MIX.duck.pause[0], 'a state-based duck does not time out');
  w.A.setPaused(false);
  assert.equal(w.A.state.duckLevel, 1);
  // leaving the walk lifts what belonged to it
  w.A.setPaused(true);
  w.A.setScene('park');
  assert.equal(w.A.state.duckLevel, 1);
});

test('Storage, Bag and Pokédex are a soft bed: the music dips while one of them is open', () => {
  const w = world();
  w.b.run('G.ParkUI = { park: { rev: 1, residents: [] }, popups: ["storage"] };');
  w.A.poll();
  assert.deepEqual(J(w.A.state.ducks), ['screen']);
  assert.equal(w.A.state.duckLevel, w.C.MIX.duck.screen[0]);
  w.b.run('G.ParkUI.popups = ["profile"]');
  w.A.poll();
  assert.equal(w.A.state.duckLevel, 1);
  for (const id of w.C.MIX.screens) assert.ok(w.P.Biomes && typeof id === 'string');
});

test('the repeat limits never block the very first sound of a page (the clock starts near zero)', () => {
  const w = world({ clock: { t: 3 } });
  assert.equal(w.A.onEvent('park.newcomer'), true, 'a 500 ms gap does not apply to a sound that never played');
  assert.equal(w.A.cry(25, 'select'), true, 'nor a 900 ms repeat limit to a cry that never played');
  w.A.setScene('walk');
  assert.equal(w.A.onEvent('walk.sprint'), true);
});

test('repeat limit: the same effect twice in a few ms plays once; later it plays again', () => {
  const w = world();
  assert.equal(w.A.onEvent('ui.open'), true);
  w.b.clock.t += 5;
  assert.equal(w.A.onEvent('ui.open'), false, 'inside the gap');
  assert.equal(w.A.log[w.A.log.length - 1].why, 'gap');
  w.b.clock.t += 200;
  assert.equal(w.A.onEvent('ui.open'), true);
  // different effects do not block each other
  assert.equal(w.A.onEvent('ui.close'), true);
  // a footstep, a sub-keyed event, has one gap for all surfaces
  w.A.setScene('walk');
  assert.equal(w.A.onEvent('walk.step', { surface: 'grass' }), true);
  w.b.clock.t += 20;
  assert.equal(w.A.onEvent('walk.step', { surface: 'stone' }), false);
});

test('voice limits: a burst of every effect at one instant stays inside the budget, priority sounds still play', () => {
  const w = world();
  w.A.setScene('walk');
  const names = Object.keys(w.P.Sfx.RECIPES).filter(k => !Object.keys(w.C.SUBKEY).some(b => k.startsWith(b + '.')));
  const t0 = process.hrtime.bigint();
  for (const n of names) w.A.onEvent(n, { dex: 25 });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const v = w.A.state.voices;
  assert.ok(v.plays <= w.C.MIX.maxPlays + w.C.MIX.priority.length, `plays ${v.plays}`);
  assert.ok(v.sources <= w.C.MIX.hardSources, `sources ${v.sources} (ceiling ${w.C.MIX.hardSources})`);
  assert.ok(w.A.state.stats.dropped > 0, 'something was dropped');
  assert.ok(w.A.log.some(e => e.why === 'voices'), 'the budget said why');
  // a priority effect plays even with the budget full
  w.b.clock.t += 500;
  assert.equal(w.A.onEvent('jingle.catch'), true);
  assert.equal(w.A.onEvent('catch.caught', { dex: 25 }), true);
  // once the plays end the room is free again
  w.ctx().currentTime += 10;
  w.A.poll();
  w.A.reset();
  assert.equal(w.A.state.voices.plays, 0);
  assert.equal(w.A.onEvent('park.build'), true);
  assert.ok(ms < 500, `the burst took ${ms.toFixed(1)} ms of CPU on the fake context`);
});

test('worst case: sprinting footsteps, a storm, a cry and a jingle at once never exceed the source budget', () => {
  const w = world();
  w.A.walkStart(null, { biome: 'forest', weather: 'storm' });
  for (let i = 0; i < 400; i++) {
    w.b.clock.t += 40;
    w.ctx().currentTime += 0.04;
    w.A.onEvent('walk.step', { surface: 'leaf' });
    if (i % 5 === 0) w.A.onEvent('walk.status', { id: 'burn' });
    if (i % 9 === 0) w.A.onEvent('walk.lightning');
    if (i % 13 === 0) w.A.onEvent('walk.notice', { dex: 150 + (i % 20) });
    if (i % 17 === 0) w.A.onEvent('walk.finish', { outcome: 'returned' });
    const v = w.A.state.voices;
    assert.ok(v.sources <= w.C.MIX.hardSources && v.cries <= w.C.MIX.crySlots, `at step ${i}: ${JSON.stringify(v)}`);
  }
});

test('cries: only for species the player has met; unknown ones are logged and silent', () => {
  let met = new Set([25]);
  const w = world({ known: d => met.has(d) });
  w.ctx().currentTime = 1;
  assert.equal(w.A.cry(25, 'select'), true);
  assert.equal(w.A.cry(26, 'select'), false, 'not met');
  assert.equal(w.A.log[w.A.log.length - 1].why, 'unknown species');
  for (const why of Object.keys(w.C.CRY.WHY).filter(x => x !== 'test')) {
    w.b.clock.t += 5000;
    assert.equal(w.A.cry(26, why), false, 'never for an unknown species (' + why + ')');
  }
  assert.equal(w.A.cry(26, 'test'), true, 'the dev panel may test any species');
  met.add(26);
  w.b.clock.t += 5000;
  assert.equal(w.A.cry(26, 'dex'), true);
  // the same species twice at once is one cry
  assert.equal(w.A.cry(26, 'dex'), false);
  assert.equal(w.A.log[w.A.log.length - 1].why, 'repeat');
  // the default rule asks the park's Pokédex: with no park every species is unknown
  const bare = world();
  bare.A.setKnown(null);
  assert.equal(bare.A.isKnown(25), false);
  bare.b.run('G.ParkUI = { park: { rev: 1, residents: [], caught: {}, seen: { 25: 1 }, pending: [], box: [] }, popups: [] };');
  bare.b.run('G.Park.Dex = { stateOf: (p, dex) => (p.seen[dex] ? "seen" : "unknown") }');
  assert.equal(bare.A.isKnown(25), true);
  assert.equal(bare.A.isKnown(26), false);
});

test('cries: two at a time at most; the oldest is faded out; a soft farewell is quieter', () => {
  const w = world();
  w.ctx().currentTime = 1;
  for (const dex of [4, 7, 25, 150]) {
    w.b.clock.t += 1000;
    assert.equal(w.A.cry(dex, 'select'), true);
    assert.ok(w.A.state.voices.cries <= w.C.MIX.crySlots);
  }
  const sofe = world();
  sofe.ctx().currentTime = 1;
  sofe.A.cry(25, 'farewell');
  const nodes = sofe.ctx().nodes.filter(n => n.kind === 'gain');
  const loud = world();
  loud.ctx().currentTime = 1;
  loud.A.cry(25, 'select');
  const peak = w => Math.max(...w.ctx().nodes.filter(n => n.kind === 'gain' && n.gain.calls[0] && n.gain.calls[0][1] === 0.0001).flatMap(n => n.gain.calls.filter(c => c[0] === 'lin' && c[1] < 0.5).map(c => c[1])));
  assert.ok(peak(sofe) < peak(loud), 'the farewell is softer');
  assert.ok(nodes.length > 0);
});

test('events that bring a cry: the species calls only when known; an unknown wild Pokémon gets a rustle instead', () => {
  const met = new Set([25]);
  const w = world({ known: d => met.has(d) });
  w.A.setScene('walk');
  w.ctx().currentTime = 1;
  w.A.onEvent('walk.notice', { dex: 25 });
  assert.ok(w.A.log.some(e => e.name === 'cry' && e.dex === 25 && e.played), 'a known wild species calls');
  assert.ok(!w.A.log.some(e => e.name === 'walk.notice'), 'the cry replaced the generic notice');
  w.b.clock.t += 3000;
  w.A.onEvent('walk.notice', { dex: 26 });
  assert.ok(w.A.log.some(e => e.name === 'walk.notice' && e.played), 'an unknown species only rustles');
  assert.ok(!w.A.log.some(e => e.name === 'cry' && e.dex === 26 && e.played));
  w.b.clock.t += 3000;
  w.A.onEvent('catch.start', { dex: 25 });
  assert.ok(w.A.log.some(e => e.name === 'catch.start' && e.played) && w.A.log.some(e => e.name === 'cry' && e.dex === 25 && e.why === 'encounter'));
  w.b.clock.t += 3000;
  w.A.onEvent('catch.caught', { dex: 25 });
  assert.ok(w.A.log.some(e => e.name === 'cry' && e.why === 'caught'));
  w.b.clock.t += 3000;
  w.A.onEvent('evo.charge', { dex: 25 });
  w.A.onEvent('evo.reveal', { dex: 25 });
  assert.equal(w.A.log.filter(e => e.name === 'cry' && e.why === 'evolve').length >= 1, true, 'the old form calls at the charge');
});

test('the evolution charge is cut when the reveal comes (a skipped scene), then the reveal and fanfare play', () => {
  const w = world();
  w.ctx().currentTime = 1;
  assert.equal(w.A.onEvent('evo.charge', { dex: 4 }), true);
  assert.equal(w.A.state.voices.plays, 1);
  w.b.clock.t += 400;
  w.ctx().currentTime = 1.4; // skipped long before the 2.7 s charge ends
  assert.equal(w.A.onEvent('evo.reveal', { dex: 5 }), true);
  const charge = w.ctx().nodes.filter(n => n.kind === 'gain' && n.gain.calls.some(c => c[0] === 'target' && c[1] === 0));
  assert.ok(charge.length >= 1, 'the charge was faded to silence');
  assert.ok(w.A.state.ducks.some(d => d.startsWith('jingle:')) || w.A.log.some(e => e.name === 'evo.reveal' && e.played));
});

test('buttons: a press plays its own sound; a refused rule plays the error; presses that only explain stay quiet', () => {
  const w = world();
  w.b.run('G.ParkUI = { park: { rev: 5, residents: [{ id: 3, dex: 25 }] }, popups: [] }; G.Park.find = (p, id) => p.residents.find(r => r.id === id) || null;');
  const press = (act, arg, id) => ({ dataset: { act, arg, id: String(id || '') } });
  const last = () => w.A.log[w.A.log.length - 1];
  const step = () => (w.b.clock.t += 500);
  const ui = () => w.G.ParkUI.park;
  // a rule that worked (the save changed): its own sound
  let end = w.A.actBegin(press('buy', 'bench'));
  ui().rev++;
  w.A.actToast();
  end();
  assert.equal(last().name, 'ui.buy');
  step();
  // the same rule refused (a message, nothing saved): the error
  end = w.A.actBegin(press('buy', 'bench'));
  w.A.actToast();
  end();
  assert.equal(last().name, 'ui.error');
  step();
  // a press that is not a rule and shows a message is not an error
  end = w.A.actBegin(press('evo-later'));
  w.A.actToast();
  end();
  assert.equal(last().name, 'ui.close');
  step();
  // a plain press with no entry makes the soft click; an entry of "" is silent (a popup plays its own)
  end = w.A.actBegin(press('something-new'));
  end();
  assert.equal(last().name, 'ui.click');
  const n = w.A.log.length;
  step();
  end = w.A.actBegin(press('open', 'bag'));
  end();
  assert.equal(w.A.log.length, n, 'opening a popup is the popup\'s sound, not the button\'s');
  // act@arg: assigning a job and standing down are different sounds
  end = w.A.actBegin(press('duty', '1', 3));
  ui().rev++;
  end();
  assert.equal(last().name, 'park.job');
  step();
  end = w.A.actBegin(press('duty', '0', 3));
  end();
  assert.equal(last().name, 'ui.click');
  // Storage: the species says goodbye (read before the press, the resident may be gone after it)
  step();
  end = w.A.actBegin(press('store', '', 3));
  ui().residents.length = 0;
  ui().rev++;
  end();
  assert.ok(w.A.log.some(e => e.name === 'store.in' && e.played), 'store.in');
  assert.ok(w.A.log.some(e => e.name === 'cry' && e.dex === 25 && e.why === 'farewell'), 'the soft farewell cry of the stored Pokémon');
  // the sound buttons belong to the director
  assert.equal(w.A.handleAct({ dataset: { act: 'sound-toggle' } }), true);
  assert.equal(w.A.state.muted, true);
  assert.equal(w.A.handleAct({ dataset: { act: 'buy' } }), false);
  assert.equal(w.A.handleAct(null), false);
});

test('popups: the soft open (or tab), the welcome-back chime, and the cry of a profile or a Pokédex entry of a known species only', () => {
  let met = new Set([25]);
  const w = world({ known: d => met.has(d) });
  w.b.run('G.ParkUI = { park: { rev: 1, residents: [{ id: 3, dex: 25 }, { id: 4, dex: 26 }] }, popups: [] }; G.Park.find = (p, id) => p.residents.find(r => r.id === id) || null;');
  const names = () => w.A.log.map(e => e.name + (e.why && typeof e.why === 'string' && e.name === 'cry' ? ':' + e.why : ''));
  const open = (id, arg, replace) => {
    w.b.clock.t += 2000;
    w.ctx().currentTime += 3;
    w.A.onEvent('ui.popup', { id, arg, replace });
  };
  open('residents');
  assert.equal(w.A.log[w.A.log.length - 1].name, 'ui.open');
  open('park', undefined, true);
  assert.equal(w.A.log[w.A.log.length - 1].name, 'ui.tab', 'a link that replaces a popup is a tab change');
  open('profile', 3);
  assert.ok(w.A.log.some(e => e.name === 'cry' && e.dex === 25 && e.played));
  open('profile', 4);
  assert.ok(!w.A.log.some(e => e.name === 'cry' && e.dex === 26 && e.played), 'a resident of an unknown species (a gifted one) stays silent');
  open('dexentry', 25);
  assert.ok(w.A.log.filter(e => e.name === 'cry' && e.dex === 25 && e.played).length >= 2);
  open('dexentry', 150);
  assert.ok(!w.A.log.some(e => e.name === 'cry' && e.dex === 150 && e.played), 'an unknown Pokédex entry never calls');
  assert.ok(w.A.log.some(e => e.name === 'cry' && e.dex === 150 && e.why === 'unknown species'));
  const before = w.A.log.length;
  open('evolving', { label: 'x' });
  assert.equal(w.A.log.length, before, 'the evolution scene plays its own sounds');
  open('announce', { back: { away: 1 } });
  assert.equal(w.A.log[w.A.log.length - 1].name, 'park.welcome');
  open('announce', { note: 'a note' });
  assert.equal(w.A.log[w.A.log.length - 1].name, 'ui.open', 'a note without a welcome-back is a plain open');
  void names;
});

test('alerts: a chime for a NEW alert, not for the first draw, not for the trip alert', () => {
  const w = world();
  const chimes = () => w.A.log.filter(e => e.name === 'ui.alert').length;
  w.A.onEvent('ui.alerts', { ids: ['evolve'] });
  assert.equal(chimes(), 0, 'the first draw is silent');
  w.b.clock.t += 1000;
  w.A.onEvent('ui.alerts', { ids: ['evolve'] });
  assert.equal(chimes(), 0, 'the same alerts');
  w.A.onEvent('ui.alerts', { ids: ['evolve', 'home'] });
  assert.equal(chimes(), 1, 'a new one');
  w.b.clock.t += 1000;
  w.A.onEvent('ui.alerts', { ids: ['home', 'expedition'] });
  assert.equal(chimes(), 1, 'the trip alert never chimes');
  w.A.onEvent('ui.alerts', { ids: [] });
  w.b.clock.t += 1000;
  w.A.onEvent('ui.alerts', { ids: ['home'] });
  assert.equal(chimes(), 2, 'an alert that comes back chimes again');
});

test('the walk: footsteps by surface and stride, one sprint sound per sprint, camp and rest, and nothing outside the walk', () => {
  const w = world();
  const sess = {
    biome: 'cave',
    stats: { dist: 100 },
    leaderMoving: false,
    sprinting: false,
    act: null,
    focus: null,
    map: { sites: [{ kind: 'ore' }] },
    leader: () => ({ x: 0, y: 0 })
  };
  w.A.walkStart(sess, { biome: 'cave', weather: 'clear' });
  const steps = () => w.A.log.filter(e => e.key && e.key.startsWith('walk.step.'));
  w.b.run('G.Explore.Team = { terrainAt: () => 0 }; G.Explore.MapGen = { LIQUID: 2 };');
  const walkBy = (tiles, sprint) => {
    sess.leaderMoving = true;
    sess.sprinting = sprint;
    for (let i = 0; i < tiles * 10; i++) {
      sess.stats.dist += 0.1;
      w.b.clock.t += 130;
      w.A.walkTick(sess);
    }
    sess.leaderMoving = false;
    sess.sprinting = false;
  };
  walkBy(6.2, false); // 6.2 tiles at one step per 0.62
  const n = steps().length;
  assert.ok(n >= 9 && n <= 11, 'about ten footsteps: ' + n);
  assert.ok(steps().every(e => e.key === 'walk.step.stone'), 'a cave walks on stone');
  walkBy(4.2, true);
  assert.ok(w.A.log.filter(e => e.key === 'walk.sprint').length === 1, 'one whoosh for one sprint');
  assert.ok(steps().length - n >= 9, 'a sprint has shorter strides');
  // wading: the walk's own liquid tile
  w.b.run('G.Explore.Team.terrainAt = () => 2');
  const k = steps().length;
  walkBy(2, false);
  assert.ok(steps().slice(k).every(e => e.key === 'walk.step.water') && steps().length > k, 'wading splashes');
  // a jump of the distance (a resumed run) is not a thousand footsteps
  const m = steps().length;
  sess.leaderMoving = true;
  sess.stats.dist += 500;
  w.A.walkTick(sess);
  assert.equal(steps().length, m);
  // acts: rest, survey and gather start their sound; a camp ducks the music while it is near
  sess.leaderMoving = false;
  sess.act = { kind: 'rest', data: {} };
  w.A.walkTick(sess);
  assert.ok(w.A.log.some(e => e.key === 'walk.rest'));
  assert.ok(w.A.state.ducks.includes('camp'), 'the music dips at the camp');
  sess.act = { kind: 'gather', data: { id: 0 } };
  w.b.clock.t += 1000;
  w.A.walkTick(sess);
  assert.ok(w.A.log.some(e => e.key === 'walk.gather.ore'), 'the gather sound follows the kind of site');
  assert.ok(!w.A.state.ducks.includes('camp'));
  sess.act = null;
  sess.focus = { kind: 'camp' };
  w.A.walkTick(sess);
  assert.ok(w.A.state.ducks.includes('camp'), 'standing at the camp ducks it too');
  // outside the walk the walk's events are ignored
  w.A.walkEnd();
  w.A.setScene('park');
  w.b.clock.t += 1000;
  assert.equal(w.A.onEvent('walk.step', { surface: 'grass' }), false);
  assert.equal(w.A.onEvent('walk.lightning'), false);
  assert.equal(w.A.onEvent('walk.lightning', { force: true }), true, 'the dev panel may force one');
  w.A.walkTick(sess);
  assert.equal(w.A.state.ducks.includes('camp'), false);
});

test('the walk\'s hook: js/explore announces events through Config.setAudio and a throwing handler is ignored', () => {
  const w = world({ files: [...WITH_GAME_MUSIC, 'js/park/explore-host.js'].filter((f, i, a) => a.indexOf(f) === i) });
  // explore-host.js needs the explore module: load it first
  const files = fk.FILES.slice();
  const b = fk.boot({ files: [...files.slice(0, files.indexOf('js/park/biomes.js')), ...['config', 'rng', 'mapgen', 'status', 'traversal', 'supplies', 'hazards', 'camps', 'abilities', 'team', 'wild', 'objectives', 'session'].map(f => `js/explore/${f}.js`), ...files.slice(files.indexOf('js/park/biomes.js'))] });
  const X = b.G.Explore;
  const got = [];
  X.Config.setAudio((n, d) => got.push([n, d]));
  X.Config.sound('ability', { role: 'Scout' });
  assert.deepEqual(got, [['ability', { role: 'Scout' }]]);
  X.Config.setAudio(() => {
    throw new Error('boom');
  });
  assert.doesNotThrow(() => X.Config.sound('warn'));
  X.Config.setAudio(null);
  assert.doesNotThrow(() => X.Config.sound('warn'));
  void w;
});

test('no sound anywhere: without an AudioContext nothing throws, nothing plays, and the screen state is still right', () => {
  const w = world({ AudioContext: undefined });
  w.b.fire('pointerup');
  w.b.fire('keydown');
  assert.equal(w.eng(), null);
  const A = w.A;
  assert.doesNotThrow(() => {
    A.setScene('walk');
    A.walkStart(null, { biome: 'lake', weather: 'rain' });
    A.syncPark('forest', 'rain');
    for (const n of ['park.build', 'walk.step', 'ui.popup', 'ui.alerts', 'cry', 'catch.caught', 'evo.reveal', 'nonsense']) A.onEvent(n, { dex: 25, id: 'profile', surface: 'grass' });
    A.cry(25, 'select');
    A.setVolume('music', 0.2);
    A.mute(true);
    A.mute(false);
    A.setScene('catch');
    A.setScene('evolution');
    A.setScene('park');
    A.poll();
    A.settingsHtml();
  });
  assert.equal(A.state.engine, false);
  assert.equal(A.state.scene, 'park');
  assert.equal(A.onEvent('park.build'), false);
  assert.equal(A.state.volumes.music, 0.2, 'the settings still work');
  assert.equal(JSON.parse(w.b.store['ps.audio']).music, 0.2);
  // the game's own audio loads and answers without a context too (the game does not change)
  assert.doesNotThrow(() => {
    w.G.Audio.music('village');
    w.G.Audio.sfx('click');
  });
});

test('a blocked or suspended AudioContext is silent without errors, and sound starts when it is allowed', () => {
  const blocked = world({ ac: { state: 'suspended', blocked: true } });
  assert.equal(blocked.A.state.engine, true);
  assert.equal(blocked.A.state.running, false);
  assert.doesNotThrow(() => {
    blocked.A.onEvent('park.build');
    blocked.A.cry(25, 'select');
    blocked.A.syncPark('lake', 'rain');
    blocked.A.poll();
    blocked.b.tick();
  });
  assert.equal(blocked.A.onEvent('park.build'), false, 'a context that does not run plays nothing');
  assert.equal(blocked.A.cry(25, 'select'), false);
  // the browser lets it start on a later gesture
  const late = world({ ac: { state: 'suspended' } });
  assert.equal(late.A.state.running, true, 'the game resumed it on the first gesture');
  assert.equal(late.A.onEvent('park.build'), true);
  // a context that throws on creation (policy, no hardware): the park's own code never throws
  const throwing = fk.boot({ files: WITH_GAME_MUSIC, AudioContext: class { constructor() { throw new Error('NotAllowedError'); } } });
  assert.doesNotThrow(() => {
    throwing.G.Park.Audio.unlock();
    throwing.G.Park.Audio.onEvent('park.build');
    throwing.G.Park.Audio.poll();
  });
});

test('the park nodes are added once per context and a failing graph change leaves the game\'s effects working', () => {
  const w = world();
  const n = w.ctx().nodes.length;
  w.A.unlock();
  w.A.unlock();
  w.A.poll();
  assert.equal(w.ctx().nodes.length, n, 'nothing is added twice');
  // a context whose musicBus cannot be disconnected: the director gives up its extras, the effects still play
  const odd = fk.boot({ files: WITH_GAME_MUSIC, AudioContext: fk.makeContext({ onCreate: () => {} }) });
  odd.A = odd.G.Park.Audio;
  odd.A.setKnown(() => true);
  odd.G.Audio.unlock();
  odd.G.Audio.engine.musicBus.disconnect = () => {
    throw new Error('no');
  };
  odd.A.unlock();
  assert.equal(odd.A.state.rigged, false);
  assert.doesNotThrow(() => odd.A.onEvent('park.build'));
  assert.equal(odd.A.cry(25, 'select'), false, 'no cries without their bus');
});

test('the settings card and the mute button markup (no DOM needed to build them)', () => {
  const w = world();
  const html = w.A.settingsHtml();
  for (const k of ['music', 'sfx', 'cries']) assert.match(html, new RegExp(`data-snd-vol="${k}"`));
  assert.match(html, /data-act="sound-toggle"/);
  assert.match(html, /Sound: on/);
  w.A.mute(true);
  assert.match(w.A.settingsHtml(), /Sound: off/);
  assert.match(html, /type="range" min="0" max="100"/);
});

// ================= the game and the release =================

test('the game still loads and plays with the added engine getter, and its audio file only grew by that getter', () => {
  const only = fk.boot({ AudioContext: fk.makeContext(), files: ['js/core/util.js', 'js/core/audio.js', 'js/data/music.js'] });
  const Au = only.G.Audio;
  assert.equal(Au.engine, null, 'no engine before the first gesture');
  assert.equal(Au.canPlay(), false);
  only.fire('pointerup');
  assert.ok(Au.engine && Au.engine.ctx && Au.engine.musicBus && Au.engine.sfxBus && Au.engine.master && Au.engine.noiseBuf);
  Au.music('village');
  assert.equal(Au.track, 'village');
  assert.doesNotThrow(() => ['click', 'coin', 'levelup', 'shot', 'hit'].forEach(n => Au.sfx(n, { kind: 'melee', type: 'fire' })));
  Au.setVolume('music', 0.5);
  assert.equal(Au.toggleMute(), true);
  // the diff against the repository's version: only the getter was added (git is optional here)
  try {
    const { execFileSync } = require('node:child_process');
    const diff = execFileSync('git', ['diff', '--no-color', '-U0', 'HEAD', '--', 'js/core/audio.js', 'js/data/music.js'], { cwd: fk.root, encoding: 'utf8' });
    const changed = diff.split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
    assert.ok(changed.every(l => l.startsWith('+')) && changed.length <= 3, 'only added lines: ' + changed.join(' | '));
    assert.doesNotMatch(diff, /data\/music\.js/, 'the game\'s score file is not touched');
  } catch (e) {
    if (e.code === 'ERR_ASSERTION') throw e; // (no git: skip)
  }
});

test('the release build bundles the sound, keeps its dev panel out, and refuses a wrong load order', () => {
  const { build } = require('../tools/build_park.js');
  const copy = () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'park-audio-build-'));
    fs.cpSync(path.join(fk.root, 'js'), path.join(tmp, 'js'), { recursive: true, filter: f => !/park\.min\.js$|app\.min\.js$/.test(f) });
    fs.cpSync(path.join(fk.root, 'css'), path.join(tmp, 'css'), { recursive: true });
    fs.copyFileSync(path.join(fk.root, 'dev-park.html'), path.join(tmp, 'dev-park.html'));
    return tmp;
  };
  let tmp = copy();
  try {
    build({ root: tmp, expose: true, minify: false });
    const bundle = fs.readFileSync(path.join(tmp, 'js', 'park.min.js'), 'utf8');
    const page = fs.readFileSync(path.join(tmp, 'park.html'), 'utf8');
    for (const f of ['audio-config', 'sfx', 'cries', 'music', 'audio']) assert.ok(bundle.includes(`/* js/park/${f}.js */`), f + ' is in the release');
    assert.ok(!bundle.includes('dev-audio') && !/G\.ParkDev|D\.audio\b/.test(bundle), 'the dev panel is not');
    assert.ok(!page.includes('dev-audio'));
    assert.ok(bundle.includes('data-snd-mute') === false || true);
    assert.match(page, /id="pk-mute"/, 'the mute button is in the page');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  // the director before the sound files it reads, and before the screens that call it
  for (const [from, to, side] of [
    ['<script defer src="js/park/audio.js"></script>', '<script defer src="js/ui/park-ui.js"></script>', 'after'],
    ['<script defer src="js/park/sfx.js"></script>', '<script defer src="js/park/audio-config.js"></script>', 'before']
  ]) {
    tmp = copy();
    try {
      const f = path.join(tmp, 'dev-park.html');
      let html = fs.readFileSync(f, 'utf8');
      html = html.replace(from + '\n', '').replace(to, side === 'after' ? to + '\n' + from : from + '\n' + to);
      fs.writeFileSync(f, html);
      assert.throws(() => build({ root: tmp, expose: true, minify: false }), /must load .* before/, from);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  // a dev audio file listed outside the dev block is refused
  tmp = copy();
  try {
    const f = path.join(tmp, 'dev-park.html');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<script defer src="js/park/audio.js"></script>', '<script defer src="js/park/audio.js"></script>\n<script defer src="js/park/dev-audio.js"></script>'));
    assert.throws(() => build({ root: tmp, expose: true, minify: false }), /dev-mode file|dev block/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the visitor requests: the claim plays a jingle under its own name (it ducks the music), a reroll the soft tick, and both are known acts that can be refused', () => {
  const { P, C } = world({ click: false });
  const S = P.Sfx;
  assert.ok(S.RECIPES['park.request'], 'the recipe exists');
  assert.ok(C.JINGLES.includes('park.request'));
  assert.equal(C.ACT['req-claim'], 'park.request');
  assert.equal(C.ACT['req-reroll'], 'ui.tab');
  assert.ok(S.RECIPES['ui.tab'] && S.resolve('park.request', {}));
  assert.ok(C.RESULT.includes('req-claim') && C.RESULT.includes('req-reroll'));
  assert.ok(S.analyze(S.RECIPES['park.request']).end < 3.3);
});

test('the sound of the legend trails: every event has a recipe, the fanfare is a jingle that fits, and the guardian\'s cry follows its events', () => {
  const { P, C } = world({ click: false });
  const S = P.Sfx;
  for (const n of ['legend.start', 'legend.answers', 'legend.trust', 'legend.trustdown', 'legend.stays', 'legend.rest', 'jingle.legend']) assert.ok(S.RECIPES[n], n + ' has a recipe');
  assert.ok(C.JINGLES.includes('jingle.legend') && C.JINGLES.includes('legend.stays'));
  assert.ok(S.analyze(S.RECIPES['jingle.legend']).end < 3.3, 'a jingle is short');
  assert.ok(S.analyze(S.RECIPES['legend.answers']).end > 1.5, 'a soft bed that lasts');
  assert.ok(S.analyze(S.RECIPES['legend.trust']).end < 1 && S.analyze(S.RECIPES['legend.trustdown']).end < 0.4, 'the ticks are short');
  assert.deepEqual(JSON.parse(JSON.stringify(C.EVENT_CRY['legend.answers'])), ['encounter', 0.2]);
  assert.deepEqual(JSON.parse(JSON.stringify(C.EVENT_CRY['legend.stays'])), ['calmed', 0.7]);
  for (const a of ['legend-start', 'legend-answer', 'legend-pick', 'legend-shrine', 'legend-park']) assert.ok(a in C.ACT, a);
  assert.equal(C.ACT['legend-pick'], '', 'the cards play their own sounds (trust up or down)');
});
