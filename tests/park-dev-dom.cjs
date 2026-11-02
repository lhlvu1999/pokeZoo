// The jsdom harness of the DEV MODE tests: dev-park.html opened WITH `?dev` (the sandbox opens by itself: no sign-in, no starter screen).
// Same stubs as park-dom.cjs (canvas, observers); `localStorage` is a plain in-memory object the test can read, and `real` can hold a
// "real" save to copy from. Like park-dom.cjs it is skipped when jsdom is not installed.
const { after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { jsdom, opts, wait, ctxStub, root } = require('./park-dom.cjs');

const windows = [];
after(() => windows.forEach(w => w.close()));

/** A localStorage that remembers every write: { store, writes: [key], api }. */
function memoryStorage(seed = {}) {
  const store = Object.assign({}, seed),
    writes = [];
  return {
    store,
    writes,
    api: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => {
        writes.push(k);
        store[k] = String(v);
      },
      removeItem: k => {
        writes.push(k);
        delete store[k];
      },
      key: i => Object.keys(store)[i] || null,
      get length() {
        return Object.keys(store).length;
      }
    }
  };
}

/** Boots the dev page. `o.search` (default '?dev'), `o.storage` = memoryStorage(...) to share one between boots. */
async function bootDev(o = {}) {
  const errors = [];
  const ls = o.storage || memoryStorage();
  const vc = new jsdom.VirtualConsole();
  vc.on('jsdomError', e => errors.push('jsdomError: ' + ((e.detail && e.detail.stack) || e.message)));
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));
  const dom = await jsdom.JSDOM.fromFile(path.join(root, 'dev-park.html'), {
    url: 'file://' + path.join(root, 'dev-park.html') + (o.search != null ? o.search : '?dev'),
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      Object.defineProperty(w, 'localStorage', { value: ls.api, configurable: true });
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
      w.Blob = w.Blob || class {};
      if (o.beforeParse) o.beforeParse(w);
    }
  });
  const w = dom.window,
    d = w.document;
  windows.push(w);
  for (let i = 0; i < 120 && !(w.G && w.G.ParkUI && w.G.ParkUI.park); i++) await wait(50);
  const t = {
    w,
    d,
    G: w.G,
    ui: w.G && w.G.ParkUI,
    dev: w.G && w.G.ParkDev,
    errors,
    ls,
    q: s => d.querySelector(s),
    qa: s => [...d.querySelectorAll(s)],
    click: el => (typeof el === 'string' ? d.querySelector(el) : el).click(),
    /** Clicks the DEV button of an action: [data-dv="name"] with an optional data-arg. */
    act: (name, arg) => {
      const el = d.querySelector(`[data-dv="${name}"]${arg != null ? `[data-arg="${arg}"]` : ''}`);
      assert.ok(el, `no DEV button ${name} ${arg == null ? '' : arg}`);
      el.click();
      return el;
    },
    /** Types into a DEV field. */
    type: (field, value) => {
      const el = d.querySelector(`[data-f="${field}"]`);
      assert.ok(el, 'no DEV field ' + field);
      if (el.type === 'checkbox') el.checked = !!value;
      else el.value = value;
      el.dispatchEvent(new w.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      return el;
    },
    tab: id => t.act('tab', id),
    key: (key, o2 = {}, target = d.activeElement || d.body) => {
      const e = new w.KeyboardEvent('keydown', Object.assign({ key, bubbles: true, cancelable: true }, o2));
      target.dispatchEvent(e);
      return e;
    },
    park: () => w.G.ParkDev.sandbox.park,
    close: () => w.close()
  };
  return t;
}

module.exports = { jsdom, opts, wait, bootDev, memoryStorage, root };
