/* ============ sfx.js — Pokemon Park: the sound effect recipes ============
 * Every effect is a short list of synthesis steps ("ops"), run by a small rig on any Web Audio context: the live one (audio.js) and
 * the OfflineAudioContext of the render check use the very same code. Nothing is a file.
 *
 *   RECIPES[name]   [op, ...]          the steps; times are seconds from the start, volumes are the peak before the bus
 *   ALIAS[name]     a name of the game's own effects (core/audio.js) used as it is where it fits
 *   resolve(name, data)                the recipe key of an event (walk.step + { surface:'grass' } -> walk.step.grass), or null
 *   analyze(ops)                       { end, sources } without any audio: for the duck length and the voice budget
 *   rig(ctx, dest, noise, t0)          the tools the steps call (tone, noise, bell, pluck, pad, fm, arp, mel, crk)
 *   run(ops, k, at)                    plays steps on a rig (or on the dummy rig of analyze)
 *
 * OPS (every frequency is multiplied by the rig's pitch, so a footstep can vary a little):
 *   ['t', wave, f0, f1, dur, vol, at]                  a tone gliding from f0 to f1
 *   ['n', filter, f0, f1, dur, vol, at, q]             filtered noise whose cut-off glides from f0 to f1
 *   ['b', f, vol, at, len]                             a bell (sine and a bright overtone)
 *   ['p', f, vol, at]                                  a plucked note
 *   ['pad', f, dur, vol, at]                           a soft two-voice pad
 *   ['fm', fc, ratio, index, dur, vol, at]             two-operator FM
 *   ['arp', wave, [f...], gap, dur, vol, at]           notes one after another
 *   ['mel', inst, bpm, 'C5:2 E5:2 -:2', vol, at]       a melody in the notation of data/music.js (inst: bell, pluck, tri)
 *   ['crk', n, dur, vol, at]                           n crackles (seeded: always the same)
 *   ['inc', name, at, gain]                            another recipe, started `at` seconds later
 */
G.Park = G.Park || {};
G.Park.Sfx = (() => {
  const fin = (v, d) => (Number.isFinite(v) ? v : d);

  /** A small seeded generator (mulberry32): the crackles and the cries never use Math.random. */
  function rng(seed) {
    let a =
      (typeof seed === "string"
        ? [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)
        : seed | 0) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  /** "C#5" -> midi number (null when it is not a note), the same notation as the game's scores. */
  function midiOf(name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    return m
      ? 12 * (+m[3] + 1) +
          NOTE[m[1]] +
          (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0)
      : null;
  }
  const midiFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---------------- the rig ----------------

  /** A seeded white-noise buffer of a context (cached): the cries use it so the same species always has the same breath. */
  const seededNoise = (() => {
    const cache = new WeakMap();
    return (ctx) => {
      if (cache.has(ctx)) return cache.get(ctx);
      const len = ctx.sampleRate | 0,
        buf = ctx.createBuffer(1, len, ctx.sampleRate),
        d = buf.getChannelData(0),
        r = rng(20260101);
      for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
      cache.set(ctx, buf);
      return buf;
    };
  })();

  /**
   * The tools of one play. `out` is its own gain (fade or scale a whole play with it), `end` the time its last sound ends,
   * `sources` the oscillators and noise sources it created (the voice budget counts them).
   */
  function rig(ctx, dest, noiseBuf, t0, pitch = 1) {
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(dest);
    const k = { ctx, out, t0, end: t0, sources: 0, pitch, seed: 1 };
    const rand = rng(1);
    const pf = (f) => fin(f * pitch, 440);
    const stamp = (t, d) => {
      k.end = Math.max(k.end, t + d);
    };
    /** An envelope gain: instant attack, exponential release to silence at the end of `dur`. */
    const env = (t, dur, vol, atk) => {
      const g = ctx.createGain();
      const a = Math.min(atk, dur / 3);
      g.gain.value = 0; // silent until the envelope starts (a GainNode's default is 1: a source that starts a few samples early would click)
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + a);
      g.gain.exponentialRampToValueAtTime(0.0005, t + Math.max(dur, a + 0.01));
      g.connect(out);
      return g;
    };
    const osc = (type, f, t, end, to) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.connect(to);
      o.start(t);
      o.stop(end);
      k.sources++;
      return o;
    };
    k.osc = osc;
    k.env = env;
    k.tone = (type, f0, f1, dur, vol, at = 0) => {
      const t = t0 + at,
        g = env(t, dur, vol, 0.006);
      const o = osc(type, pf(f0), t, t + dur + 0.05, g);
      if (f1 && f1 !== f0)
        o.frequency.exponentialRampToValueAtTime(pf(f1), t + dur);
      stamp(t, dur + 0.05);
    };
    k.noise = (filter, f0, f1, dur, vol, at = 0, q = 1) => {
      const t = t0 + at;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = dur > 0.9;
      const b = ctx.createBiquadFilter();
      b.type = filter;
      b.Q.value = q;
      b.frequency.setValueAtTime(pf(f0), t);
      if (f1 && f1 !== f0)
        b.frequency.exponentialRampToValueAtTime(pf(f1), t + dur);
      const g = env(t, dur, vol, 0.004);
      src.connect(b).connect(g);
      src.start(t, rand() * 0.4);
      src.stop(t + dur + 0.05);
      k.sources++;
      stamp(t, dur + 0.05);
    };
    k.bell = (f, vol, at = 0, len = 0.6) => {
      const t = t0 + at;
      osc("sine", pf(f), t, t + len + 0.05, env(t, len, vol, 0.004));
      // the bright overtone sits on its own short envelope
      osc("sine", pf(f * 4), t, t + 0.15, env(t, 0.1, vol * 0.35, 0.002));
      stamp(t, len + 0.05);
    };
    k.pluck = (f, vol, at = 0) => {
      const t = t0 + at,
        lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.Q.value = 2;
      lp.frequency.setValueAtTime(3200, t);
      lp.frequency.exponentialRampToValueAtTime(
        Math.max(300, pf(f) * 1.8),
        t + 0.22,
      );
      const g = env(t, 0.5, vol, 0.005);
      lp.connect(g);
      osc("sawtooth", pf(f), t, t + 0.6, lp);
      stamp(t, 0.6);
    };
    k.pad = (f, dur, vol, at = 0) => {
      const t = t0 + at,
        lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1100;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + Math.min(0.3, dur / 3));
      g.gain.linearRampToValueAtTime(vol * 0.8, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      lp.connect(g).connect(out);
      osc("sawtooth", pf(f) * 1.004, t, t + dur + 0.05, lp);
      osc("sawtooth", pf(f) * 0.996, t, t + dur + 0.05, lp);
      stamp(t, dur + 0.05);
    };
    k.fm = (fc, ratio, index, dur, vol, at = 0) => {
      const t = t0 + at,
        g = env(t, dur, vol, 0.006);
      const c = osc("sine", pf(fc), t, t + dur + 0.05, g);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(pf(fc) * index, t);
      mg.gain.exponentialRampToValueAtTime(
        Math.max(1, pf(fc) * index * 0.15),
        t + dur,
      );
      osc("sine", pf(fc) * ratio, t, t + dur + 0.05, mg);
      mg.connect(c.frequency);
      stamp(t, dur + 0.05);
    };
    k.arp = (type, freqs, gap, dur, vol, at = 0) =>
      freqs.forEach((f, i) => k.tone(type, f, f, dur, vol, at + i * gap));
    k.mel = (inst, bpm, tokens, vol, at = 0) => {
      const sd = 60 / bpm / 4;
      let s = 0;
      for (const tok of tokens.trim().split(/\s+/)) {
        const [n, len] = tok.split(":"),
          L = +len || 1;
        if (n !== "-") {
          const f = midiFreq(midiOf(n)),
            d = L * sd;
          if (inst === "bell")
            k.bell(f, vol, at + s * sd, Math.min(0.9, 0.35 + d));
          else if (inst === "pluck") k.pluck(f, vol, at + s * sd);
          else k.tone("triangle", f, f, d * 1.1, vol, at + s * sd);
        }
        s += L;
      }
    };
    k.crk = (n, dur, vol, at = 0) => {
      for (let i = 0; i < n; i++) {
        const when = at + rand() * Math.max(0.01, dur - 0.02);
        k.noise(
          "highpass",
          2200 + rand() * 2500,
          0,
          0.006 + rand() * 0.01,
          vol * (0.5 + rand() * 0.5),
          when,
          0.8,
        );
      }
    };
    return k;
  }

  /** Runs ops on a rig `k`. `at0` shifts every start (an included recipe). */
  function run(ops, k, at0 = 0, gain = 1) {
    for (const op of ops) {
      const a = op[0];
      if (a === "t")
        k.tone(op[1], op[2], op[3], op[4], op[5] * gain, at0 + (op[6] || 0));
      else if (a === "n")
        k.noise(
          op[1],
          op[2],
          op[3],
          op[4],
          op[5] * gain,
          at0 + (op[6] || 0),
          op[7] || 1,
        );
      else if (a === "b")
        k.bell(op[1], op[2] * gain, at0 + (op[3] || 0), op[4] || 0.6);
      else if (a === "p") k.pluck(op[1], op[2] * gain, at0 + (op[3] || 0));
      else if (a === "pad")
        k.pad(op[1], op[2], op[3] * gain, at0 + (op[4] || 0));
      else if (a === "fm")
        k.fm(op[1], op[2], op[3], op[4], op[5] * gain, at0 + (op[6] || 0));
      else if (a === "arp")
        k.arp(op[1], op[2], op[3], op[4], op[5] * gain, at0 + (op[6] || 0));
      else if (a === "mel")
        k.mel(op[1], op[2], op[3], op[4] * gain, at0 + (op[5] || 0));
      else if (a === "crk")
        k.crk(op[1], op[2], op[3] * gain, at0 + (op[4] || 0));
      else if (a === "inc")
        run(RECIPES[op[1]], k, at0 + (op[2] || 0), gain * (op[3] || 1));
      else throw new Error("sfx: unknown op " + a);
    }
  }

  /** The dummy rig: counts the length and the sources of ops without any audio (tests, the duck length, the voice budget). */
  function analyze(ops) {
    const k = { end: 0, sources: 0, freqs: [], vols: [] };
    const mark = (at, dur, n, f, v) => {
      k.end = Math.max(k.end, at + dur);
      k.sources += n;
      if (f != null) k.freqs.push(...[].concat(f));
      if (v != null) k.vols.push(v);
    };
    const tools = {
      tone: (w, f0, f1, d, v, at = 0) =>
        mark(at, d + 0.05, 1, [f0, f1 || f0], v),
      noise: (fl, f0, f1, d, v, at = 0) =>
        mark(at, d + 0.05, 1, [f0, f1 || f0], v),
      bell: (f, v, at = 0, len = 0.6) => mark(at, len + 0.05, 2, f, v),
      pluck: (f, v, at = 0) => mark(at, 0.6, 1, f, v),
      pad: (f, d, v, at = 0) => mark(at, d + 0.05, 2, f, v),
      fm: (fc, r, i, d, v, at = 0) => mark(at, d + 0.05, 2, [fc, fc * r], v),
      arp: (w, fs, gap, d, v, at = 0) =>
        fs.forEach((f, i) => mark(at + i * gap, d + 0.05, 1, f, v)),
      mel: (inst, bpm, tokens, v, at = 0) => {
        const sd = 60 / bpm / 4;
        let s = 0;
        for (const tok of tokens.trim().split(/\s+/)) {
          const [n, len] = tok.split(":"),
            L = +len || 1;
          if (n !== "-")
            mark(
              at + s * sd,
              inst === "pluck" ? 0.6 : Math.min(0.9, 0.35 + L * sd) + 0.05,
              inst === "bell" ? 2 : 1,
              midiFreq(midiOf(n)),
              v,
            );
          s += L;
        }
      },
      crk: (n, d, v, at = 0) => {
        for (let i = 0; i < n; i++) mark(at, d, 1, 3000, v);
      },
    };
    run(ops, tools);
    return k;
  }

  // ---------------- the recipes ----------------

  const RECIPES = {
    // ---- interface ----
    "ui.open": [
      ["t", "triangle", 520, 780, 0.09, 0.05],
      ["t", "sine", 1040, 1560, 0.07, 0.02, 0.02],
    ],
    "ui.close": [["t", "triangle", 700, 430, 0.08, 0.045]],
    "ui.tab": [
      ["t", "square", 900, 900, 0.03, 0.03],
      ["t", "square", 1200, 1200, 0.04, 0.025, 0.035],
    ],
    "ui.alert": [
      ["b", 1319, 0.07, 0, 0.5],
      ["b", 1760, 0.06, 0.13, 0.6],
    ],
    "ui.toggle": [
      ["t", "triangle", 660, 880, 0.07, 0.05],
      ["t", "triangle", 880, 1320, 0.09, 0.04, 0.06],
    ],
    // ---- the park ----
    "park.newcomer": [
      ["arp", "sine", [659, 784, 988, 1319], 0.075, 0.35, 0.045],
      ["b", 1976, 0.05, 0.3, 0.7],
    ],
    "park.job": [
      ["t", "triangle", 523, 659, 0.1, 0.06],
      ["p", 784, 0.05, 0.08],
    ],
    "park.build": [
      ["n", "lowpass", 900, 300, 0.07, 0.1],
      ["t", "sine", 160, 70, 0.1, 0.12],
      ["n", "lowpass", 900, 300, 0.07, 0.1, 0.15],
      ["t", "sine", 170, 75, 0.1, 0.12, 0.15],
      ["n", "lowpass", 1200, 400, 0.08, 0.12, 0.3],
      ["t", "sine", 190, 80, 0.12, 0.14, 0.3],
      ["arp", "triangle", [784, 988, 1319], 0.06, 0.2, 0.05, 0.5],
    ],
    "park.repair": [
      ["n", "lowpass", 900, 300, 0.07, 0.09],
      ["t", "sine", 170, 70, 0.1, 0.1],
      ["n", "lowpass", 900, 300, 0.07, 0.09, 0.16],
      ["t", "sine", 180, 75, 0.1, 0.1, 0.16],
      ["b", 1568, 0.04, 0.32, 0.4],
    ],
    "park.upkeep": [
      ["t", "square", 1320, 1320, 0.04, 0.03],
      ["t", "square", 1100, 1100, 0.05, 0.03, 0.07],
      ["t", "square", 880, 880, 0.08, 0.03, 0.14],
    ],
    "park.friend": [
      ["b", 1047, 0.06, 0, 0.6],
      ["b", 1319, 0.06, 0.1, 0.6],
      ["t", "sine", 1568, 2093, 0.2, 0.03, 0.2],
    ],
    "park.welcome": [
      ["arp", "triangle", [523, 659, 784, 1047], 0.14, 0.5, 0.05],
      ["pad", 262, 1.4, 0.03],
      ["pad", 330, 1.4, 0.025],
    ],
    "park.switch": [["n", "bandpass", 300, 1400, 0.28, 0.05, 0, 1.2]],
    "park.expand": [
      ["pad", 196, 1.2, 0.03],
      ["arp", "triangle", [392, 523, 659, 784, 1047], 0.08, 0.3, 0.05, 0.15],
    ],
    "park.research": [
      ["b", 1568, 0.05, 0, 0.5],
      ["b", 2093, 0.05, 0.09, 0.5],
    ],
    // A resident speaks (a speech bubble, the Talk button): a very soft two-note chime; its cry plays quietly after it (audio-config.js EVENT_CRY).
    "park.talk": [
      ["b", 988, 0.035, 0, 0.5],
      ["t", "sine", 740, 880, 0.09, 0.02, 0.07],
    ],
    // A bond moment (the first time a friendship reaches a new tier): a gentle rising arpeggio over a warm pad.
    "park.bond": [
      ["arp", "sine", [523, 659, 784, 1047], 0.13, 0.45, 0.04],
      ["pad", 262, 1.5, 0.025],
      ["pad", 392, 1.5, 0.018],
    ],
    // ---- edit mode ----
    "edit.enter": [
      ["t", "triangle", 440, 660, 0.1, 0.05],
      ["t", "triangle", 660, 990, 0.12, 0.04, 0.07],
    ],
    "edit.exit": [
      ["t", "triangle", 660, 440, 0.1, 0.05],
      ["t", "triangle", 440, 330, 0.12, 0.04, 0.07],
    ],
    "edit.place": [
      ["t", "sine", 190, 75, 0.1, 0.14],
      ["n", "lowpass", 1100, 300, 0.06, 0.1],
      ["t", "square", 1400, 1400, 0.02, 0.03, 0.01],
    ],
    "edit.remove": [
      ["n", "lowpass", 2400, 300, 0.22, 0.1],
      ["t", "sine", 320, 110, 0.18, 0.08],
    ],
    "edit.rotate": [
      ["t", "square", 720, 720, 0.025, 0.035],
      ["t", "square", 940, 940, 0.03, 0.035, 0.04],
    ],
    "edit.invalid": [
      ["t", "square", 190, 150, 0.11, 0.05],
      ["t", "square", 170, 130, 0.13, 0.05, 0.1],
    ],
    "edit.undo": [
      ["t", "triangle", 800, 500, 0.08, 0.04],
      ["t", "triangle", 600, 380, 0.1, 0.035, 0.06],
    ],
    // ---- the walk: footsteps by surface ----
    "walk.step.grass": [["n", "bandpass", 2400, 1800, 0.05, 0.028, 0, 0.8]],
    "walk.step.leaf": [
      ["n", "highpass", 2800, 2800, 0.07, 0.03],
      ["n", "bandpass", 1500, 1500, 0.04, 0.018, 0.025, 1.2],
    ],
    "walk.step.sand": [["n", "lowpass", 1900, 900, 0.08, 0.03]],
    "walk.step.dirt": [["n", "lowpass", 1500, 800, 0.06, 0.03]],
    "walk.step.stone": [
      ["t", "sine", 760, 320, 0.035, 0.04],
      ["n", "highpass", 2000, 2000, 0.03, 0.02],
    ],
    "walk.step.metal": [
      ["t", "triangle", 1250, 950, 0.04, 0.025],
      ["n", "bandpass", 3000, 3000, 0.03, 0.012],
    ],
    "walk.step.snow": [
      ["n", "lowpass", 1100, 700, 0.1, 0.035],
      ["n", "highpass", 3500, 3500, 0.04, 0.01, 0.02],
    ],
    "walk.step.water": [
      ["n", "bandpass", 900, 2000, 0.12, 0.04, 0, 1.4],
      ["t", "sine", 420, 780, 0.08, 0.03, 0.02],
    ],
    "walk.sprint": [["n", "bandpass", 350, 1500, 0.28, 0.04, 0, 0.9]],
    // ---- the walk: the five roles ----
    "walk.ability.battler": [
      ["t", "sine", 150, 50, 0.14, 0.14],
      ["n", "lowpass", 3000, 400, 0.18, 0.1],
      ["t", "sawtooth", 220, 110, 0.1, 0.04],
    ],
    "walk.ability.scout": [
      ["t", "sine", 1500, 1900, 0.12, 0.05],
      ["t", "sine", 1500, 1900, 0.12, 0.03, 0.18],
      ["t", "sine", 1500, 1900, 0.12, 0.015, 0.36],
    ],
    "walk.ability.healer": [
      ["arp", "triangle", [523, 659, 784, 1047], 0.07, 0.22, 0.05],
      ["pad", 392, 0.8, 0.025, 0.05],
    ],
    "walk.ability.gatherer": [
      ["n", "bandpass", 3000, 1800, 0.14, 0.05],
      ["p", 659, 0.05, 0.08],
      ["p", 988, 0.05, 0.16],
    ],
    "walk.ability.charmer": [
      ["b", 784, 0.06, 0, 0.7],
      ["b", 659, 0.06, 0.14, 0.7],
      ["b", 880, 0.06, 0.28, 0.8],
    ],
    // ---- the walk: obstacles by kind ----
    "walk.obstacle.bramble": [
      ["n", "highpass", 3200, 3200, 0.06, 0.08],
      ["n", "highpass", 3200, 3200, 0.06, 0.08, 0.1],
      ["t", "triangle", 420, 210, 0.08, 0.05, 0.02],
    ],
    "walk.obstacle.vines": [
      ["n", "bandpass", 500, 3000, 0.3, 0.08, 0, 1],
      ["t", "sawtooth", 300, 120, 0.2, 0.03],
    ],
    "walk.obstacle.boulder": [
      ["n", "lowpass", 700, 60, 0.55, 0.2],
      ["t", "sine", 90, 35, 0.5, 0.2],
    ],
    "walk.obstacle.block": [
      ["n", "bandpass", 500, 250, 0.25, 0.08, 0, 1.4],
      ["t", "sine", 110, 50, 0.2, 0.16, 0.2],
    ],
    "walk.obstacle.dirtwall": [
      ["n", "lowpass", 1400, 200, 0.35, 0.14],
      ["n", "lowpass", 1100, 200, 0.25, 0.1, 0.15],
      ["t", "sine", 120, 50, 0.2, 0.1],
    ],
    "walk.obstacle.gap": [
      ["t", "sine", 300, 900, 0.3, 0.05],
      ["t", "triangle", 220, 220, 0.05, 0.07, 0.28],
      ["t", "triangle", 330, 330, 0.05, 0.07, 0.36],
    ],
    "walk.obstacle.deepwater": [
      ["n", "bandpass", 600, 1800, 0.25, 0.08],
      ["t", "sine", 380, 900, 0.12, 0.05, 0.05],
      ["t", "sine", 460, 1100, 0.1, 0.04, 0.18],
    ],
    "walk.obstacle.gate": [
      ["t", "square", 110, 110, 0.3, 0.04],
      ["t", "sine", 55, 55, 0.3, 0.1],
      ["t", "square", 440, 330, 0.08, 0.05, 0.3],
      ["t", "sine", 90, 40, 0.2, 0.14, 0.3],
    ],
    // ---- the walk: gathering by site, finds, camp ----
    "walk.gather.berries": [
      ["n", "bandpass", 3000, 1800, 0.1, 0.04],
      ["p", 784, 0.045, 0.05],
      ["p", 1047, 0.045, 0.11],
    ],
    "walk.gather.herbs": [
      ["n", "bandpass", 2600, 1500, 0.12, 0.035],
      ["p", 659, 0.04, 0.06],
    ],
    "walk.gather.ore": [
      ["t", "triangle", 1800, 1800, 0.05, 0.05],
      ["n", "highpass", 3000, 3000, 0.03, 0.06],
      ["t", "triangle", 1500, 1500, 0.05, 0.05, 0.12],
    ],
    "walk.gather.wood": [
      ["t", "sine", 200, 90, 0.08, 0.1],
      ["t", "sine", 230, 100, 0.08, 0.1, 0.14],
      ["n", "lowpass", 1200, 400, 0.05, 0.08, 0.14],
    ],
    "walk.gather.cache": [
      ["t", "square", 500, 800, 0.05, 0.04],
      ["arp", "triangle", [784, 988, 1319], 0.06, 0.2, 0.05, 0.08],
    ],
    "walk.hidden": [["arp", "sine", [1568, 2093, 2637], 0.07, 0.3, 0.04]],
    "walk.rest": [
      ["crk", 10, 1.2, 0.03],
      ["pad", 262, 1.6, 0.03],
      ["pad", 392, 1.6, 0.02, 0.1],
    ],
    "walk.survey": [
      ["pad", 330, 1.3, 0.03],
      ["b", 1319, 0.05, 0.5, 0.8],
    ],
    // ---- the walk: statuses, weather, notices ----
    "walk.status.burn": [
      ["n", "highpass", 2500, 6000, 0.3, 0.07],
      ["crk", 6, 0.3, 0.04],
    ],
    "walk.status.poison": [
      ["t", "sine", 260, 190, 0.25, 0.06],
      ["t", "sine", 200, 250, 0.2, 0.05, 0.2],
    ],
    "walk.status.slow": [["t", "sine", 520, 180, 0.5, 0.06]],
    "walk.status.soaked": [
      ["n", "bandpass", 700, 1700, 0.2, 0.07],
      ["t", "sine", 360, 720, 0.1, 0.05, 0.03],
    ],
    "walk.status.tired": [
      ["n", "lowpass", 900, 300, 0.35, 0.05],
      ["t", "sine", 330, 200, 0.35, 0.04],
    ],
    "walk.lightning": [
      ["n", "highpass", 7000, 900, 0.3, 0.28],
      ["n", "lowpass", 900, 70, 0.9, 0.22, 0.05],
      ["t", "sine", 85, 38, 0.8, 0.22, 0.06],
    ],
    "walk.warn": [["t", "triangle", 360, 270, 0.1, 0.035]],
    "walk.notice": [
      ["t", "sine", 600, 900, 0.1, 0.04],
      ["n", "bandpass", 2200, 2800, 0.1, 0.03, 0.02],
    ],
    "walk.encounter": [
      ["t", "square", 880, 1175, 0.08, 0.05],
      ["b", 1568, 0.05, 0.06, 0.5],
      ["t", "sine", 160, 110, 0.4, 0.06, 0.05],
    ],
    "walk.start": [
      ["n", "lowpass", 1300, 500, 0.3, 0.06],
      ["arp", "triangle", [392, 494, 587], 0.1, 0.25, 0.04, 0.1],
    ],
    "walk.carry": [
      ["t", "triangle", 440, 330, 0.15, 0.04],
      ["p", 392, 0.04, 0.1],
    ],
    "walk.rescue": [["inc", "jingle.rescue"]],
    "walk.finish.returned": [
      ["arp", "triangle", [392, 523, 659, 784], 0.1, 0.4, 0.05],
      ["pad", 262, 1.4, 0.03, 0.05],
      ["pad", 330, 1.4, 0.02, 0.05],
    ],
    "walk.finish.retreated": [
      ["arp", "triangle", [523, 440, 349, 262], 0.14, 0.3, 0.05],
    ],
    "walk.finish.exhausted": [
      ["arp", "triangle", [392, 330, 262, 196], 0.2, 0.45, 0.05],
    ],
    // ---- the catch scene ----
    "catch.start": [
      ["t", "square", 784, 1047, 0.08, 0.045],
      ["b", 1319, 0.05, 0.07, 0.5],
      ["pad", 196, 0.9, 0.025],
    ],
    "catch.ball": [
      ["t", "square", 420, 380, 0.04, 0.05],
      ["t", "square", 420, 380, 0.04, 0.05, 0.22],
      ["t", "square", 420, 380, 0.04, 0.05, 0.44],
    ],
    "catch.caught": [["inc", "jingle.catch"]],
    "catch.foe-flee": [
      ["n", "bandpass", 500, 2500, 0.3, 0.07],
      ["t", "triangle", 600, 300, 0.2, 0.05],
    ],
    "catch.foe-ko": [
      ["t", "sine", 200, 60, 0.35, 0.16],
      ["n", "lowpass", 1500, 150, 0.3, 0.1],
      ["t", "triangle", 330, 165, 0.4, 0.05, 0.15],
    ],
    "catch.ally-attack": [
      ["n", "bandpass", 500, 2800, 0.12, 0.09, 0, 1.3],
      ["t", "triangle", 300, 150, 0.08, 0.05, 0.06],
    ],
    "catch.foe-hurt": [
      ["t", "triangle", 240, 90, 0.08, 0.06],
      ["n", "lowpass", 1500, 300, 0.06, 0.08],
    ],
    "catch.foe-attack": [
      ["n", "bandpass", 700, 2200, 0.12, 0.08, 0, 1.3],
      ["t", "sawtooth", 200, 100, 0.1, 0.04, 0.05],
    ],
    "catch.ally-hurt": [
      ["t", "square", 170, 80, 0.12, 0.05],
      ["n", "lowpass", 900, 300, 0.08, 0.07],
    ],
    "catch.observe": [
      ["t", "sine", 880, 880, 0.1, 0.04],
      ["t", "sine", 1175, 1175, 0.14, 0.03, 0.09],
    ],
    "catch.offer": [
      ["n", "highpass", 2500, 2500, 0.04, 0.07],
      ["n", "highpass", 2500, 2500, 0.04, 0.07, 0.12],
      ["b", 988, 0.04, 0.2, 0.5],
    ],
    "catch.calm": [
      ["b", 659, 0.05, 0, 0.6],
      ["b", 784, 0.05, 0.13, 0.7],
      ["pad", 330, 0.8, 0.02],
    ],
    "catch.befriend": [
      ["b", 880, 0.05, 0, 0.6],
      ["b", 1175, 0.05, 0.12, 0.7],
      ["t", "sine", 1760, 2349, 0.25, 0.02, 0.12],
    ],
    "catch.retreat": [
      ["n", "bandpass", 900, 500, 0.06, 0.04],
      ["n", "bandpass", 900, 500, 0.06, 0.04, 0.12],
      ["n", "bandpass", 900, 500, 0.06, 0.04, 0.24],
    ],
    // ---- evolution ----
    "evo.charge": (() => {
      // A rising shimmer over the glow and flash phases of the scene (2.7 s), then white blips that come faster and faster.
      const ops = [
        ["t", "sine", 260, 2100, 2.6, 0.05],
        ["t", "triangle", 130, 1050, 2.6, 0.03],
        ["n", "bandpass", 500, 5000, 2.6, 0.05, 0, 1.2],
      ];
      for (let i = 0; i < 10; i++) {
        const u = i / 9;
        ops.push([
          "t",
          "sine",
          1100 + i * 70,
          1100 + i * 70,
          0.05,
          0.03,
          1.3 + 1.3 * (1 - Math.pow(1 - u, 2)),
        ]);
      }
      return ops;
    })(),
    "evo.reveal": [
      ["n", "bandpass", 300, 6000, 0.5, 0.12, 0, 0.8],
      ["b", 523, 0.08, 0, 1.2],
      ["b", 659, 0.07, 0.02, 1.2],
      ["b", 784, 0.07, 0.04, 1.2],
      ["b", 1047, 0.07, 0.06, 1.4],
      ["pad", 262, 1.4, 0.04],
      ["inc", "jingle.evolve", 0.15],
    ],
    // ---- eggs and the Nursery (js/ui/park-nursery-ui.js) ----
    "egg.create": [
      ["pad", 330, 1, 0.03],
      ["b", 784, 0.05, 0, 0.6],
      ["b", 1047, 0.05, 0.12, 0.7],
      ["t", "sine", 1568, 2093, 0.2, 0.025, 0.24],
    ],
    "egg.warm": [
      ["n", "lowpass", 500, 1800, 0.3, 0.05, 0, 1],
      ["t", "sine", 392, 587, 0.32, 0.035],
      ["b", 1319, 0.03, 0.22, 0.5],
    ],
    "egg.turn": [
      ["t", "triangle", 240, 170, 0.09, 0.07],
      ["n", "lowpass", 900, 300, 0.12, 0.05, 0.05],
    ],
    "egg.crack": [
      ["crk", 5, 0.16, 0.08],
      ["t", "square", 1100, 320, 0.05, 0.04],
      ["n", "highpass", 3500, 3500, 0.05, 0.03],
    ],
    "egg.hatch": [
      ["n", "bandpass", 300, 6000, 0.45, 0.1, 0, 0.8],
      ["b", 659, 0.07, 0, 1.2],
      ["b", 988, 0.07, 0.05, 1.2],
      ["pad", 330, 1.4, 0.035],
      ["inc", "jingle.hatch", 0.12],
    ],
    // ---- shiny encounters (the notes of the game's own `shiny` chime, shimmering; docs: "Shiny encounters") ----
    "walk.shiny": [
      ["arp", "sine", [2093, 2637, 3136, 2349, 3520, 4186], 0.07, 0.3, 0.03],
      ["b", 3136, 0.02, 0.2, 0.9],
      ["n", "highpass", 6000, 6000, 0.12, 0.01, 0.05],
    ],
    "walk.shinyGone": [["arp", "sine", [3136, 2637, 2093, 1568], 0.09, 0.3, 0.02]],
    "catch.shiny": [["inc", "jingle.shiny"]],
    "shiny.join": [["inc", "jingle.shinyGet"]],
    // ---- the legend trails (js/park/legends.js; design doc 9.3 and 19): calm, low and slow: a trail begins, a guardian answers, trust moves, it stays ----
    "legend.start": [
      ["t", "triangle", 392, 523, 0.12, 0.04],
      ["b", 784, 0.04, 0.09, 0.8],
      ["pad", 196, 1, 0.02],
    ],
    "legend.answers": [
      ["pad", 220, 2.4, 0.03],
      ["pad", 330, 2.4, 0.02, 0.15],
      ["b", 1175, 0.03, 0.3, 1.4],
    ],
    "legend.trust": [
      ["t", "sine", 880, 1175, 0.07, 0.04],
      ["b", 1568, 0.03, 0.05, 0.5],
    ],
    "legend.trustdown": [["t", "sine", 440, 330, 0.09, 0.04]],
    "legend.stays": [["inc", "jingle.legend"]],
    "legend.rest": [
      ["arp", "triangle", [392, 349, 294, 262], 0.18, 0.4, 0.04],
      ["pad", 196, 1.6, 0.025],
    ],
    "jingle.legend": [
      ["mel", "bell", 108, "G4:2 C5:2 E5:2 G5:4 C6:4 E6:8", 0.045],
      ["mel", "pluck", 108, "C4:2 G4:2 C5:2 E5:8", 0.03],
      ["pad", 262, 2.4, 0.025, 0.05],
    ],
    // ---- jingles (the music ducks while they play) ----
    "jingle.shiny": [
      ["mel", "bell", 132, "E6:2 G6:2 B6:2 E7:6", 0.05],
      ["pad", 523, 1.4, 0.02, 0.05],
    ],
    "jingle.shinyGet": [
      ["mel", "bell", 150, "C6:2 E6:2 G6:2 C7:2 E7:6 G7:6", 0.05],
      ["mel", "pluck", 150, "C5:2 E5:2 G5:2 C6:6", 0.04],
      ["arp", "sine", [2093, 2637, 3136, 3520, 4186], 0.06, 0.3, 0.03, 0.4],
    ],
    "jingle.hatch": [
      ["mel", "bell", 138, "E5:2 G5:2 C6:2 E6:6 G6:4", 0.06],
      ["mel", "pluck", 138, "C5:2 E5:2 G5:2 C6:6", 0.04],
      ["pad", 330, 1.8, 0.03, 0.05],
    ],
    "jingle.evolve": [
      ["mel", "bell", 132, "C5:2 E5:2 G5:2 C6:6 E6:4", 0.06],
      ["pad", 262, 1.8, 0.035, 0.05],
      ["pad", 392, 1.8, 0.025, 0.05],
    ],
    "jingle.catch": [
      ["mel", "bell", 150, "G5:2 C6:2 E6:2 G6:6", 0.06],
      ["mel", "pluck", 150, "C5:2 E5:2 G5:2 C6:6", 0.05],
    ],
    // A visitor request was claimed (requests.js): the catch jingle, the same bells, under a name of its own.
    "park.request": [["inc", "jingle.catch"]],
    "jingle.rescue": [
      ["mel", "bell", 120, "G4:2 B4:2 D5:2 G5:4 B5:6", 0.06],
      ["pad", 196, 1.6, 0.03],
    ],
    // ---- Storage and Bag ----
    "store.in": [
      ["t", "triangle", 600, 300, 0.12, 0.05],
      ["t", "square", 200, 200, 0.03, 0.05, 0.1],
    ],
    "store.out": [
      ["t", "square", 200, 200, 0.03, 0.05],
      ["t", "triangle", 300, 640, 0.14, 0.05, 0.05],
    ],
    "store.release": [
      ["b", 784, 0.05, 0, 0.8],
      ["b", 587, 0.05, 0.2, 0.9],
      ["b", 440, 0.05, 0.4, 1],
    ],
    "bag.use": [
      ["arp", "sine", [659, 880, 1175], 0.07, 0.2, 0.045],
      ["n", "highpass", 4000, 4000, 0.1, 0.02, 0.02],
    ],
    "bag.craft": [
      ["t", "triangle", 1800, 1800, 0.05, 0.05],
      ["n", "highpass", 3000, 3000, 0.03, 0.06],
      ["t", "triangle", 1500, 1500, 0.05, 0.05, 0.12],
      ["n", "highpass", 3000, 3000, 0.03, 0.06, 0.12],
      ["b", 1319, 0.05, 0.26, 0.5],
    ],
  };

  /** Events played by the game's own effects (core/audio.js SFX table) where they fit: the park keeps the same click and coin. */
  const ALIAS = {
    "ui.click": "click",
    "ui.confirm": "confirm",
    "ui.error": "error",
    "ui.coin": "coin",
    "ui.buy": "buy",
    "park.levelup": "levelup",
    "catch.throw": "ball",
  };

  /** The recipe key of an event: its own, or "<name>.<field>" for the events listed in AudioConfig.SUBKEY. null = nothing to play. */
  function resolve(name, data) {
    const sub = G.Park.AudioConfig.SUBKEY[name];
    if (sub) {
      const v =
        data && data[sub] != null ? String(data[sub]).toLowerCase() : "";
      const key = name + "." + v;
      return RECIPES[key] || ALIAS[key] ? key : null;
    }
    return RECIPES[name] || ALIAS[name] ? name : null;
  }

  return {
    rng,
    midiOf,
    midiFreq,
    seededNoise,
    rig,
    run,
    analyze,
    RECIPES,
    ALIAS,
    resolve,
  };
})();
