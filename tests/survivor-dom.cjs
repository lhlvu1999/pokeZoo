// A jsdom harness for the SURVIVOR page (dev.html), the counterpart of park-dom.cjs: boots the real page with stub canvases, a guest or a
// local account, and gives the test the page's G. jsdom is resolved like in park-dom.cjs (the DOM tests are skipped when it is missing).
const assert = require('node:assert/strict');
const path = require('node:path');
const pd = require('./park-dom.cjs');
const { jsdom, wait, ctxStub, root } = pd;
const opts = pd.opts;
const windows = [];
require('node:test').after(() => windows.forEach(w => w.close()));

/**
 * Boots dev.html. `o.seed` replaces Math.random in the page with a seeded generator (so two runs can be compared), `o.store` pre-fills
 * localStorage, `o.url` is the page address (default http://127.0.0.1/dev.html, which keeps the page in local mode).
 * → { w, G, errors, close }
 */
async function boot(o = {}) {
  const errors = [];
  const vc = new jsdom.VirtualConsole();
  vc.on('jsdomError', e => errors.push('jsdomError: ' + ((e.detail && e.detail.stack) || e.message)));
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));
  const dom = await jsdom.JSDOM.fromFile(path.join(root, 'dev.html'), {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    url: o.url || 'file://' + path.join(root, 'dev.html'),
    beforeParse(w) {
      w.HTMLCanvasElement.prototype.getContext = function () {
        if (!this.__c) {
          this.__c = ctxStub();
          this.__c.canvas = this;
        }
        return this.__c;
      };
      w.CanvasRenderingContext2D = class {
        fillText() {}
        strokeText() {}
        measureText() {
          return { width: 1 };
        }
      };
      for (const k of ['clientWidth', 'clientHeight']) Object.defineProperty(w.HTMLElement.prototype, k, { get: () => (k === 'clientWidth' ? 900 : 700) });
      w.ResizeObserver = class {
        observe() {}
        disconnect() {}
      };
      w.IntersectionObserver = class {
        observe() {}
        unobserve() {}
      };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      // A manual clock and manual frames (o.manual): the page's requestAnimationFrame only queues the callback, drive() runs the frames.
      if (o.manual) {
        const clock = (w.__clock = { now: 1000 });
        w.performance.now = () => clock.now;
        w.__frames = [];
        w.requestAnimationFrame = cb => (w.__frames.push(cb), w.__frames.length);
      }
      if (o.seed != null) {
        let a = o.seed >>> 0;
        w.Math.random = () => {
          a = (a + 0x6d2b79f5) >>> 0;
          let t = a;
          t = Math.imul(t ^ (t >>> 15), t | 1);
          t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }
      // The page is a file:// page, whose localStorage jsdom refuses: an in-memory one (pre-filled with o.store) stands in for it.
      const mem = Object.assign({}, o.store);
      Object.defineProperty(w, 'localStorage', {
        value: {
          getItem: k => (k in mem ? mem[k] : null),
          setItem: (k, v) => void (mem[k] = String(v)),
          removeItem: k => void delete mem[k],
          key: i => Object.keys(mem)[i] || null,
          get length() {
            return Object.keys(mem).length;
          },
        },
        configurable: true,
      });
      w.__store = mem;
    },
  });
  const w = dom.window;
  windows.push(w);
  for (let i = 0; i < 200 && !(w.G && w.G.Game && w.G.Link && w.G.DB); i++) await wait(50);
  assert.ok(w.G && w.G.Game && w.G.Link, 'the Survivor page loaded');
  await wait(300);
  return { w, d: w.document, G: w.G, errors, close: () => w.close() };
}

/**
 * Runs `seconds` of the game with manual frames (boot with { manual: true }): each frame is 1/30 s of the manual clock; `each(frame)`
 * runs before it (a test keeps the player alive or answers a card). Level-up cards and the other pauses are answered with the first choice.
 * → the number of frames run
 */
function drive(t, seconds, each = () => {}) {
  const w = t.w,
    G = t.G;
  let n = 0;
  const frames = Math.round(seconds * 30);
  for (let i = 0; i < frames; i++) {
    const pl = G.Game.player;
    if (pl && !pl.dead) pl.hp = pl.maxHp; // a test run: the player does not die while the clock runs
    each(i);
    const st = G.Game.state;
    if (st === 'levelup') {
      w.__clock.now += 1000; // past the guard that ignores the first moment of the cards
      G.RunUI.pick(0);
    } else if (st === 'choice') {
      w.__clock.now += 1000;
      if (G.UI.isOpen('scr-bond')) G.RunUI.pickBond(0);
      else if (w.document.querySelector('#item-cards .card')) w.document.querySelector('#item-cards .card').click();
    } else if (st === 'over' || st === 'ui') break;
    w.__clock.now += 1000 / 30;
    const cbs = w.__frames.splice(0);
    for (const cb of cbs) cb(w.__clock.now);
    n++;
  }
  return n;
}

module.exports = { boot, drive, opts, wait };
