// The jsdom harness shared by the DOM tests of the park page (park-ui, park-release, park-dex-ui tests).
// It loads dev-park.html in jsdom, which is NOT a dependency of this repository: it is resolved from
// node_modules, or from JSDOM_PATH (a folder that contains `jsdom`), or from /tmp/parkdom/node_modules, and the
// DOM tests are skipped (with the reason) when it is not installed. Layout and looks are checked in a real browser
// (tools/smoke_park.js). Requiring this file registers the closing of every page it booted.
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

function findJsdom() {
  const tries = ['jsdom', ...[process.env.JSDOM_PATH, '/tmp/parkdom/node_modules'].filter(Boolean).map(d => path.join(d, d.endsWith('jsdom') ? '' : 'jsdom'))];
  for (const t of tries) {
    try {
      return require(t);
    } catch (e) {
      /* try the next place */
    }
  }
  return null;
}
const jsdom = findJsdom();
const opts = { skip: jsdom ? false : 'jsdom is not installed (set JSDOM_PATH or run `npm i jsdom` in a scratch folder)' };

const wait = ms => new Promise(r => setTimeout(r, ms));
const windows = []; // every page booted by a test: closed at the end so no timer keeps the process alive
after(() => windows.forEach(w => w.close()));

/** A canvas context that accepts every call (the page draws sprites and a map; nothing is rendered here). */
const ctxStub = () =>
  new Proxy(
    { canvas: null },
    {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'createRadialGradient' || k === 'createLinearGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
        return () => {};
      },
      set(t, k, v) {
        t[k] = v;
        return true;
      }
    }
  );

/** Boots dev-park.html as a guest with the Squirtle starter. → { w, d, G, ui, q, click, key, errors, close } */
async function boot(o = {}) {
  const errors = [];
  const vc = new jsdom.VirtualConsole();
  vc.on('jsdomError', e => errors.push('jsdomError: ' + ((e.detail && e.detail.stack) || e.message)));
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));
  const dom = await jsdom.JSDOM.fromFile(path.join(root, 'dev-park.html'), {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      if (o.lang) Object.defineProperty(w.navigator, 'languages', { get: () => [o.lang] }); // the player's language (js/core/locales.js reads it)
      if (!o.noCrypto) {
        // jsdom has no WebCrypto: the page signs and verifies trainer codes with the platform's own (signing.js)
        Object.defineProperty(w, 'crypto', { value: require('node:crypto').webcrypto, configurable: true });
        if (!w.TextEncoder) w.TextEncoder = TextEncoder;
      }
      w.HTMLCanvasElement.prototype.getContext = function () {
        if (!this.__c) {
          this.__c = ctxStub();
          this.__c.canvas = this;
        }
        return this.__c;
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
    }
  });
  const w = dom.window,
    d = w.document;
  windows.push(w);
  for (let i = 0; i < 100 && !(w.G && w.G.ParkUI && !d.getElementById('scr-park-login').classList.contains('hidden')); i++) await wait(50);
  assert.ok(w.G && w.G.ParkUI, 'the park UI loaded');
  d.getElementById('park-guest').click();
  await wait(100);
  d.querySelector('[data-start="7"]').click();
  await wait(150);
  const t = {
    w,
    d,
    G: w.G,
    ui: w.G.ParkUI,
    errors,
    q: s => d.querySelector(s),
    qa: s => [...d.querySelectorAll(s)],
    click: el => (typeof el === 'string' ? d.querySelector(el) : el).click(),
    key: (key, o = {}, target = d.activeElement || d.body) => {
      const e = new w.KeyboardEvent('keydown', Object.assign({ key, bubbles: true, cancelable: true }, o));
      target.dispatchEvent(e);
      return e;
    },
    park: () => w.G.ParkUI.park,
    close: () => w.close()
  };
  return t;
}

const ids = (t) => Array.from(t.ui.popups); // an array of this realm (the page's has another prototype)
/** The live popup's dialog (the last one that is not kept underneath). */
const live = (t) => t.q(".pk-pop:not(.under) .pk-dialog");
const backdrop = (t) => t.q(".pk-pop:not(.under)");
const alerts = (t) =>
  t.qa("#park-bar [data-alert]").map((a) => a.dataset.alert);
/** A game with no popup open (a new game opens the partner's profile). */
async function bootClean(o = {}) {
  const t = await boot(o);
  t.ui.closeAll();
  return t;
}
const press = (t, el) =>
  (typeof el === "string" ? t.q(el) : el).dispatchEvent(
    new t.w.Event("pointerdown", { bubbles: true }),
  );


module.exports = { jsdom, opts, wait, boot, bootClean, ids, live, backdrop, alerts, press, ctxStub, root };
