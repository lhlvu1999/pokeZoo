/* ============ cries.js — Pokemon Park: synthesized species cries ============
 * A cry is never an official recording (those belong to their owners): it is a small recipe DERIVED from the species' own numbers, then
 * played by Web Audio. Pure part: recipe(dex) -> a plain object, deterministic (the same dex always gives the same recipe, and the same
 * sound, because the noise it uses is seeded too). Audio part: render(rig, recipe, opts), run by the live context and by the offline check.
 *
 *   recipe(dex)       { dex, root, stage, types, f0, dur, vol, wave, cut, vib, contour, atk, rel, layers } or null for a number that
 *                     is not a species (a cry for a species the player has not met is the caller's business: see audio.js)
 *   render(k, r, o)   plays a recipe on a rig of sfx.js: o.vol scales it, o.soft makes the quiet, lower "farewell"
 *   sources(r)        how many oscillators and noise sources it uses (the budget of the voices)
 *   files             the optional real recordings the owner may add (assets/park/cries/<dex>.ogg or .mp3, listed first: no 404s)
 *
 * RULES (numbers in audio-config.js CRY):
 *   - the ROOT of the evolution line decides the contour, the vibrato, the waveform tilt and the family's base pitch, so a line is
 *     recognizable; each stage lowers the pitch by STAGE_ST semitones and the size (base stat total) by up to SIZE_ST
 *   - the species' own primary and secondary type add their layers (noise burst, crackle, bubbles, FM buzz, breath, growl, bell...)
 *   - length 0.25-0.8 s grows with size and stage; the dex number adds a small seeded detune and length
 */
G.Park = G.Park || {};
G.Park.Cries = (() => {
  const CFG = () => G.Park.AudioConfig.CRY;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const semis = (s) => Math.pow(2, s / 12);

  // ---------------- the family ----------------

  /** The first form of the evolution line (a species that does not evolve from anything is its own root). */
  function rootOf(dex) {
    let d = dex;
    for (let n = 0; n < 8 && G.Evolution; n++) {
      const p = G.Evolution.preEvolutionOf(d);
      if (p == null || !G.DEX_BY[p]) break;
      d = p;
    }
    return d;
  }
  /** How many evolutions it is away from the root (0, 1, 2). */
  function stageOf(dex) {
    let d = dex,
      n = 0;
    for (; n < 8 && G.Evolution; n++) {
      const p = G.Evolution.preEvolutionOf(d);
      if (p == null || !G.DEX_BY[p]) break;
      d = p;
    }
    return n;
  }

  const style = (type) => CFG().TYPE[type] || CFG().TYPE[CFG().FALLBACK_TYPE];
  const pick = (rand, list) =>
    list[Math.floor(rand() * list.length) % list.length];

  const cache = {};
  /**
   * The recipe of a species (cached: it never changes). `shiny` gives the shiny variant: the same cry with a slightly higher shimmering
   * partial added as one more layer (deterministic: it only adds fixed partials and a seeded-free wobble, and the volume stays the same).
   */
  function recipe(dex, shiny = false) {
    if (shiny) {
      const k = dex + "s";
      if (cache[k]) return cache[k];
      const base = recipe(dex);
      return base ? (cache[k] = Object.freeze({ ...base, shiny: true, layers: [...base.layers, ["shimmer", 1]] })) : null;
    }
    if (cache[dex]) return cache[dex];
    const d = G.DEX_BY && G.DEX_BY[dex];
    if (!d) return null;
    const C = CFG(),
      R = G.Park.Sfx.rng;
    const root = rootOf(dex),
      stage = stageOf(dex),
      rd = G.DEX_BY[root] || d;
    const rootStyle = style(rd.types[0]),
      own1 = style(d.types[0]),
      own2 = d.types[1] ? style(d.types[1]) : null;
    const fam = R("family:" + root),
      own = R("species:" + dex);

    // the family's character
    const contourName = pick(fam, rootStyle.contours);
    const hzJit = (fam() * 2 - 1) * 2; // semitones
    const vibRate = rootStyle.vib[0] * (0.85 + fam() * 0.3);
    const vibDepth = rootStyle.vib[1] * (0.8 + fam() * 0.4);
    const tilt = 0.7 + fam() * 0.6; // how loud the second oscillator is
    const layerJit = 0.8 + fam() * 0.4;
    const durBase = 0.26 + fam() * 0.1;
    const waveSum = rootStyle.wave.reduce(
      (s, w, i) => s + w[1] * (i ? tilt : 1),
      0,
    );
    const wave = rootStyle.wave.map((w, i) => [
      w[0],
      (w[1] * (i ? tilt : 1)) / waveSum,
    ]);

    // size and stage
    const sizeN = clamp(
      ((d.bst || 300) - C.SIZE_MIN_BST) / (C.SIZE_MAX_BST - C.SIZE_MIN_BST),
      0,
      1,
    );
    const drop =
      C.SIZE_ST * (sizeN - C.SIZE_REF) + C.STAGE_ST * stage + (d.leg ? 2 : 0);
    const ownJit = (own() * 2 - 1) * 0.8; // semitones
    // The pitch belongs to the LINE (its root's type), whatever types a later form takes: those change the timbre, not the pitch. A form
    // is always at least a semitone below the one it evolves from (unless both sit on the lowest allowed pitch).
    let f0 = clamp(
      rootStyle.hz * semis(hzJit - drop + ownJit),
      C.MIN_F0,
      C.MAX_F0,
    );
    const par = G.Evolution ? G.Evolution.preEvolutionOf(dex) : null;
    const pr = par != null && G.DEX_BY[par] ? recipe(par) : null;
    if (pr) f0 = Math.max(C.MIN_F0, Math.min(f0, pr.f0 * semis(-1)));
    const dur = clamp(
      durBase +
        0.32 * sizeN +
        0.05 * stage +
        own1.dur +
        (d.leg ? 0.06 : 0) +
        (own() * 0.04 - 0.02),
      C.MIN_DUR,
      C.MAX_DUR,
    );

    // layers: the line's own type, the species' primary type, then its secondary; the strongest two are kept (the voice budget)
    const amount = {};
    const add = (st, k) =>
      st.layers.forEach(
        ([n, a]) => (amount[n] = Math.max(amount[n] || 0, a * k * layerJit)),
      );
    add(rootStyle, 1);
    add(own1, 0.9);
    if (own2) add(own2, 0.6);
    const layers = Object.entries(amount)
      .map(([n, a]) => [n, Math.round(Math.min(1, a) * 100) / 100])
      .filter(([, a]) => a >= 0.2)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, 2);

    const burstly = layers.some(([n]) => n === "burst");
    return (cache[dex] = {
      dex,
      root,
      stage,
      types: d.types.slice(0, 2),
      contourName,
      f0: Math.round(f0 * 10) / 10,
      dur: Math.round(dur * 1000) / 1000,
      vol: C.VOL,
      wave: wave.map((w) => [w[0], Math.round(w[1] * 1000) / 1000]),
      cut: own1.cut,
      vib: {
        rate: Math.round(vibRate * 10) / 10,
        depth: Math.round(vibDepth * 100) / 100,
        delay: 0.08 + fam() * 0.07,
      },
      contour: C.CONTOURS[contourName],
      atk: burstly ? 0.008 : 0.02 + fam() * 0.02,
      rel: 0.08 + dur * 0.12,
      layers,
    });
  }

  // ---------------- the sound ----------------

  const LAYER_SOURCES = {
    burst: 1,
    crackle: 6,
    bubbles: 3,
    fm: 2,
    breath: 1,
    growl: 3,
    bell: 3,
    ring: 4,
    crystal: 3,
    wobble: 1,
    shimmer: 3,
  };
  /** Oscillators and noise sources of a cry: the two waves, the vibrato and its layers. */
  const sources = (r) =>
    r.wave.length +
    1 +
    r.layers.reduce((s, [n]) => s + (LAYER_SOURCES[n] || 0), 0);

  /** Frequency of a point of the contour. */
  const hz = (r, st, soft) =>
    clamp(r.f0 * semis(st) * (soft ? 0.94 : 1), 40, 4000);

  /**
   * Plays a recipe on rig `k` (sfx.js). The main voice goes oscillators -> lowpass -> amplitude; every layer has its own envelope.
   * `o.vol` scales the whole cry, `o.soft` is the quiet, slightly lower and duller farewell.
   */
  function render(k, r, o = {}) {
    const ctx = k.ctx,
      t0 = k.t0,
      T = r.dur;
    const soft = !!o.soft,
      vol = r.vol * (o.vol == null ? 1 : o.vol) * (soft ? CFG().SOFT : 1);
    const rand = G.Park.Sfx.rng("render:" + r.dex);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(vol, t0 + r.atk);
    amp.gain.setValueAtTime(vol, t0 + Math.max(r.atk, T - r.rel));
    amp.gain.linearRampToValueAtTime(0.0002, t0 + T);
    amp.connect(k.out);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 0.7;
    lp.frequency.value = clamp(r.f0 * r.cut * (soft ? 0.6 : 1), 700, 9000);
    lp.connect(amp);

    // the pitch contour, shared by both oscillators (and by the vibrato's reach)
    const oscs = r.wave.map(([type, gain], i) => {
      const g = ctx.createGain();
      g.gain.value = gain;
      g.connect(lp);
      const os = k.osc(
        type,
        hz(r, r.contour[0][1], soft) * (i ? 1.004 : 1),
        t0,
        t0 + T + 0.05,
        g,
      );
      for (const [u, st] of r.contour.slice(1))
        os.frequency.exponentialRampToValueAtTime(
          hz(r, st, soft) * (i ? 1.004 : 1),
          t0 + u * T,
        );
      return os;
    });
    // vibrato: fades in after a short delay
    const lfo = ctx.createOscillator(),
      lg = ctx.createGain();
    lfo.frequency.value = r.vib.rate;
    lg.gain.setValueAtTime(0, t0);
    lg.gain.setValueAtTime(0, t0 + r.vib.delay);
    lg.gain.linearRampToValueAtTime(
      r.f0 * (semis(r.vib.depth) - 1),
      t0 + r.vib.delay + 0.08,
    );
    lfo.connect(lg);
    for (const os of oscs) lg.connect(os.frequency);
    lfo.start(t0);
    lfo.stop(t0 + T + 0.05);
    k.sources++;

    // layers
    const f = r.f0;
    for (const [name, a] of r.layers) {
      if (name === "burst") {
        const fc = clamp(f * 2.5, 700, 3200);
        k.noise(
          "bandpass",
          fc,
          fc * 0.5,
          0.07 + 0.04 * a,
          vol * 0.9 * a,
          0,
          1.2,
        );
      } else if (name === "crackle") {
        k.crk(3 + Math.round(a * 3), T * 0.8, vol * 0.5 * a, 0.02);
      } else if (name === "bubbles") {
        for (let i = 0; i < 3; i++) {
          const fb = f * 1.5 * (1 + i * 0.2);
          k.tone(
            "sine",
            fb,
            fb * 1.6,
            0.07,
            vol * 0.6 * a,
            (T * (i + 0.5) * 0.9) / 3,
          );
        }
      } else if (name === "fm") {
        const ratio = [1.5, 2, 1.41, 3][Math.floor(rand() * 4)];
        k.fm(f, ratio, 0.8 + 0.8 * a, T, vol * 0.5 * a, 0);
      } else if (name === "breath") {
        k.noise("bandpass", f * 3, f * 2, T, vol * 0.5 * a, 0, 1.5);
      } else if (name === "growl") {
        // a sub-octave saw whose loudness is chopped at about 30 Hz
        const g = k.env(t0, T, vol * 0.8 * a, 0.02),
          am = ctx.createGain(),
          gl = ctx.createBiquadFilter(),
          ld = ctx.createGain(),
          l2 = ctx.createOscillator();
        gl.type = "lowpass";
        gl.frequency.value = 500;
        am.gain.value = 0.55;
        ld.gain.value = 0.45;
        l2.frequency.value = 26 + rand() * 12;
        l2.connect(ld).connect(am.gain);
        gl.connect(am).connect(g);
        k.osc("sawtooth", f / 2, t0, t0 + T + 0.05, gl);
        l2.start(t0);
        l2.stop(t0 + T + 0.05);
        k.sources++;
      } else if (name === "bell") {
        [1, 2.76, 5.4].forEach((m, i) =>
          k.tone(
            "sine",
            f * m,
            f * m,
            T + 0.1,
            vol * 0.45 * a * [1, 0.5, 0.25][i],
            0,
          ),
        );
      } else if (name === "ring") {
        [1, 1.504, 2.51].forEach((m, i) =>
          k.tone(
            "sine",
            f * m,
            f * m,
            0.25,
            vol * 0.4 * a * [1, 0.6, 0.35][i],
            0,
          ),
        );
        k.noise("highpass", 4000, 4000, 0.03, vol * 0.5 * a, 0, 0.8);
      } else if (name === "crystal") {
        [2, 3, 4.2].forEach((m, i) =>
          k.tone(
            "sine",
            Math.min(6000, f * m),
            Math.min(6000, f * m),
            0.18 + i * 0.05,
            vol * 0.35 * a,
            i * 0.03,
          ),
        );
      } else if (name === "shimmer") {
        // the shiny's cry: two thin partials a little above the voice (a fifth and an octave and a bit) that sparkle with a quick wobble
        [2.01, 3.02].forEach((m, i) => {
          const fm = Math.min(6000, f * m);
          k.tone("sine", fm, fm * 1.012, T * 0.85, vol * 0.3 * a * [1, 0.55][i], 0.03 + i * 0.04);
        });
        k.tone("triangle", Math.min(6000, f * 4.04), Math.min(6000, f * 4.04), 0.16, vol * 0.18 * a, T * 0.35);
      } else if (name === "wobble") {
        const w = ctx.createOscillator(),
          wg = ctx.createGain();
        w.frequency.value = 4.8;
        wg.gain.value = f * (semis(1.6 * a) - 1);
        w.connect(wg);
        for (const os of oscs) wg.connect(os.frequency);
        w.start(t0);
        w.stop(t0 + T + 0.05);
        k.sources++;
      }
    }
    k.end = Math.max(k.end, t0 + T + 0.05);
    return { end: t0 + T };
  }

  // ---------------- optional real recordings ----------------

  /**
   * assets/park/cries/<dex>.ogg or .mp3, only for species LISTED here (so a missing file is never requested and never a 404):
   *   window.PS_PARK_CRIES = { "25": "ogg", "1": "mp3" }  (a plain script the owner adds next to the art manifest), or
   *   cries/<dex>.<ext> entries in the art manifest's `files`, or Cries.setFiles({...}). No file exists today.
   */
  const files = {};
  function setFiles(list) {
    for (const k of Object.keys(files)) delete files[k];
    for (const [dex, ext] of Object.entries(list || {}))
      if (+dex > 0 && CFG().FILE_EXT.includes(ext)) files[+dex] = ext;
  }
  function scanManifests() {
    const w = typeof window !== "undefined" ? window : {};
    const found = Object.assign({}, w.PS_PARK_CRIES || {}, (w.PS_PARK_ART && w.PS_PARK_ART.cries) || {}); // (the art manifest lists the recordings that exist)
    for (const f of (w.PS_PARK_ART && w.PS_PARK_ART.files) || []) {
      const m = /^cries\/(\d+)\.(ogg|mp3)$/.exec(f);
      if (m) found[m[1]] = m[2];
    }
    setFiles(found);
  }
  const fileUrl = (dex) =>
    files[dex] ? `${CFG().FILE_DIR}${dex}.${files[dex]}` : null;

  const buffers = {}; // dex -> AudioBuffer, or false when it failed once (never asked again)
  /** Starts loading the recording of a listed species; resolves with the AudioBuffer or null (then the synth plays). */
  function loadFile(ctx, dex) {
    const url = fileUrl(dex);
    if (!url || buffers[dex] === false || typeof fetch !== "function")
      return Promise.resolve(null);
    if (buffers[dex]) return Promise.resolve(buffers[dex]);
    buffers[dex] = false; // set while loading: a second request does not start another fetch
    return fetch(url)
      .then((res) =>
        res.ok
          ? res.arrayBuffer()
          : Promise.reject(new Error("HTTP " + res.status)),
      )
      .then((ab) => ctx.decodeAudioData(ab))
      .then((buf) => (buffers[dex] = buf))
      .catch(() => null);
  }
  const cached = (dex) => buffers[dex] || null;

  scanManifests();

  return {
    rootOf,
    stageOf,
    recipe,
    render,
    sources,
    setFiles,
    scanManifests,
    fileUrl,
    loadFile,
    cached,
    files,
    hasFile: (dex) => !!files[dex],
  };
})();
