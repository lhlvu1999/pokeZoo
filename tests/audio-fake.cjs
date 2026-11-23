// A fake Web Audio for the park's sound tests (no browser, no audio): it records the graph the code builds and refuses what Chrome refuses
// (a non-finite value, an exponential ramp to zero, a start after a stop), so a recipe that would throw in a browser throws here.
// Also boots the files of the sound in a vm: the game's core/audio.js, the species and biome data, and the park's audio files.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

class FakeParam {
  constructor(v = 0) {
    this.value = v;
    this.calls = [];
  }
  _chk(...vals) {
    for (const v of vals) if (!Number.isFinite(v)) throw new TypeError('a non-finite audio value: ' + v);
  }
  setValueAtTime(v, t) {
    this._chk(v, t);
    this.value = v;
    this.calls.push(['set', v, t]);
    return this;
  }
  linearRampToValueAtTime(v, t) {
    this._chk(v, t);
    this.calls.push(['lin', v, t]);
    return this;
  }
  exponentialRampToValueAtTime(v, t) {
    this._chk(v, t);
    if (!(v > 0)) throw new RangeError('exponentialRampToValueAtTime needs a positive value, got ' + v);
    this.calls.push(['exp', v, t]);
    return this;
  }
  setTargetAtTime(v, t, tau) {
    this._chk(v, t, tau);
    this.value = v;
    this.calls.push(['target', v, t, tau]);
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
  connect(n) {
    return n;
  }
}

class FakeNode {
  constructor(ctx, kind) {
    this.ctx = ctx;
    this.kind = kind;
    this.out = [];
    ctx.nodes.push(this);
  }
  connect(n) {
    this.out.push(n);
    return n;
  }
  disconnect() {
    this.out.length = 0;
  }
}

/** A context. `opts.state` is the starting state ('running', 'suspended' stays that way until resume() is called when `opts.blocked` is false). */
function makeContext(opts = {}) {
  return class FakeAudioContext {
    constructor() {
      this.nodes = [];
      this.sampleRate = 44100;
      this.currentTime = 0;
      this.state = opts.state || 'running';
      this.destination = new FakeNode(this, 'destination');
      FakeAudioContext.last = this;
      if (opts.onCreate) opts.onCreate(this);
    }
    resume() {
      if (!opts.blocked) this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    }
    count(kind) {
      return this.nodes.filter(n => n.kind === kind).length;
    }
    createGain() {
      const n = new FakeNode(this, 'gain');
      n.gain = new FakeParam(1);
      return n;
    }
    createOscillator() {
      const n = new FakeNode(this, 'oscillator');
      n.type = 'sine';
      n.frequency = new FakeParam(440);
      n.detune = new FakeParam(0);
      n.start = t => {
        FakeAudioContext._chkT(t);
        n.started = t === undefined ? 0 : t;
      };
      n.stop = t => {
        FakeAudioContext._chkT(t);
        if (n.started === undefined) throw new Error('stop before start');
        n.stopped = t;
      };
      return n;
    }
    createBufferSource() {
      const n = new FakeNode(this, 'source');
      n.buffer = null;
      n.loop = false;
      n.playbackRate = new FakeParam(1);
      n.start = (t, off) => {
        FakeAudioContext._chkT(t);
        if (off !== undefined) FakeAudioContext._chkT(off);
        n.started = t === undefined ? 0 : t;
      };
      n.stop = t => {
        FakeAudioContext._chkT(t);
        n.stopped = t;
      };
      return n;
    }
    createBiquadFilter() {
      const n = new FakeNode(this, 'filter');
      n.type = 'lowpass';
      n.frequency = new FakeParam(350);
      n.Q = new FakeParam(1);
      return n;
    }
    createDynamicsCompressor() {
      const n = new FakeNode(this, 'compressor');
      n.threshold = new FakeParam(-24);
      n.ratio = new FakeParam(12);
      return n;
    }
    createConvolver() {
      return new FakeNode(this, 'convolver');
    }
    createBuffer(ch, len, rate) {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: i => data[i] };
    }
    decodeAudioData() {
      return Promise.reject(new Error('no decoder in the fake'));
    }
    /** Oscillators and buffer sources that were started and not yet stopped before `t` (what would be sounding). */
    sounding(t = this.currentTime) {
      return this.nodes.filter(n => (n.kind === 'oscillator' || n.kind === 'source') && n.started !== undefined && n.started <= t && (n.stopped === undefined || n.stopped > t));
    }
    started() {
      return this.nodes.filter(n => (n.kind === 'oscillator' || n.kind === 'source') && n.started !== undefined);
    }
    static _chkT(t) {
      if (t !== undefined && !Number.isFinite(t)) throw new TypeError('a non-finite time: ' + t);
    }
  };
}

const FILES = [
  'js/core/util.js',
  'js/data/pokedex.js',
  'js/data/evolutions.js',
  'js/data/evolution-rules.js',
  'js/core/audio.js',
  'js/park/evolution-config.js',
  'js/park/species-park.js',
  'js/explore/config.js',
  'js/park/biomes.js',
  'js/park/audio-config.js',
  'js/park/sfx.js',
  'js/park/cries.js',
  'js/park/music.js',
  'js/park/audio.js'
];

/**
 * Boots the sound files in a vm. `o.AudioContext` is the context class (default: none, like a browser without Web Audio);
 * `o.store` the localStorage object; `o.files` replaces the file list. Returns { G, ctx (the vm context), fire(type) (a window event),
 * listeners, store }. Timers are the real ones; the director's own interval is unref'd, so nothing keeps node alive.
 */
function boot(o = {}) {
  const store = o.store || {};
  const listeners = {};
  const clock = o.clock || { t: 1000 }; // performance.now(): a test moves it to pass time (gaps, ducks) without waiting
  const intervals = []; // the callbacks of setInterval: a test calls them by hand (the game's sequencer, the director's timer)
  const ctx = {
    console,
    Math,
    Date,
    JSON,
    Promise,
    // real timers, unref'd: the game's own 25 ms scheduler and the beds' timers must not keep a test process alive
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, ms);
      if (t.unref) t.unref();
      return t;
    },
    clearTimeout,
    setInterval: (fn, ms) => {
      intervals.push(fn);
      const t = setInterval(fn, ms);
      if (t.unref) t.unref();
      return t;
    },
    clearInterval,
    performance: { now: () => clock.t },
    navigator: { language: 'en-US' },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => {
        store[k] = String(v);
      },
      removeItem: k => {
        delete store[k];
      }
    },
    addEventListener: (type, fn) => (listeners[type] = listeners[type] || []).push(fn)
  };
  if (o.AudioContext) ctx.AudioContext = o.AudioContext;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of o.files || FILES) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  const G = vm.runInContext('G', ctx);
  return {
    G,
    ctx,
    store,
    listeners,
    clock,
    intervals,
    /** Calls every interval callback once (the sequencer schedules what is due, the director's timer runs). */
    tick() {
      for (const fn of intervals) fn();
    },
    /** Fires a window event (the first click of the player): every listener of that type runs. */
    fire(type) {
      for (const fn of listeners[type] || []) fn({ type });
    },
    run: code => vm.runInContext(code, ctx)
  };
}

module.exports = { FakeParam, FakeNode, makeContext, boot, FILES, root };
