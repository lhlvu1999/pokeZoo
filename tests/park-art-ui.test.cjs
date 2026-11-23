// DOM tests of the hand-made art in the park's screens (js/park/art-ui.js and the places of js/ui/park-*.js that use it):
// icons in the bar and the popup headers, biome medals, the catch scene's backdrop, the redraw when a picture arrives late, and
// the code-drawn fallback while nothing is delivered. jsdom has no real canvas or network, so the loader is given a fake Image and
// a fake canvas side (Art.env); how the pictures LOOK is checked in a real browser (screenshots of the art pass).
//   node --test tests/park-art-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, wait, bootClean } = require('./park-dom.cjs');
const fx = require('./park-fixtures.cjs');

/** Gives the page a fake Image and canvas side, lists `files` as delivered and lets them all load. */
async function deliver(t, files) {
  const A = t.G.Park.Art;
  t.w.Image = class {
    set src(v) {
      this._src = v;
      const [, g, id] = v.match(/assets\/park\/([a-z]+)\/(.+)\.png$/);
      const [cw, ch] = A.size(g, id);
      setTimeout(() => {
        this.naturalWidth = cw * 8;
        this.naturalHeight = ch * 8;
        this.onload && this.onload();
      }, 1);
    }
    get src() {
      return this._src;
    }
  };
  A.env.canRead = () => true; // the fake canvas side can read (a real file: page cannot)
  A.env.pixels = img => (img.data ? { data: img.data, w: img.w, h: img.h } : { data: new Uint8ClampedArray(img.naturalWidth * img.naturalHeight * 4).fill(255), w: img.naturalWidth, h: img.naturalHeight });
  A.env.fromPixels = r => ({ width: r.w, height: r.h, data: r.data, w: r.w, h: r.h, toDataURL: () => `data:fake;${r.w}x${r.h}` });
  A.setManifest(files);
  A.preload(['icons', 'biomes', 'items', 'scenes']);
  await wait(300); // the loads, then the debounced redraw of the screens
}

const BAR = ['park', 'residents', 'expedition', 'evolve', 'pokedex', 'bag', 'edit']; // `bag` and `storage` are delivered (icons/bag, icons/storage)
const FILES = [...BAR.map(n => `icons/${n}.png`), 'icons/storage.png', 'icons/res-coin.png', 'icons/res-reputation.png', 'icons/parks.png', 'icons/alert.png', 'icons/help.png', 'biomes/meadow.png', 'items/ball-poke.png', 'items/ball-great.png', 'scenes/meadow.png'];

test('art in the screens: without delivered art every icon is the code-drawn one and nothing is lost', opts, async () => {
  const t = await bootClean();
  assert.equal(t.qa('.pk-art').length, 0, 'no picture of the pack anywhere');
  assert.equal(t.qa('#park-bar-tabs .pk-btab img').length, BAR.length, 'a code-drawn icon on every launcher');
  assert.ok(t.qa('#park-bar img').every(i => i.classList.contains('pix') && /^data:image\/svg\+xml/.test(i.src)), 'code-drawn icons are the SVG ones');
  t.ui.open('expedition');
  assert.ok(t.q('.pk-dialog h2 img'), 'the popup header keeps its icon');
  assert.ok(!t.q('.pk-dialog h2 img.pk-art'));
  // Without their art the Bag and the Storage wear their own code-drawn pixel icons (the fallback), never the generic star.
  t.ui.closeAll();
  const star = t.G.Icons.url('star');
  for (const n of ['bag', 'storage']) assert.notEqual(t.G.Icons.url(n), star, n + ' has its own code-drawn icon');
  assert.equal(t.q('#park-bar [data-arg="bag"] img').getAttribute('src'), t.G.Icons.url('bag'), 'the Bag launcher wears it');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('art in the screens: delivered icons replace the code-drawn ones everywhere at once, and a late arrival redraws them', opts, async () => {
  const t = await bootClean();
  assert.equal(t.qa('.pk-art').length, 0);
  await deliver(t, FILES);
  // the bar: the seven launchers, the park switcher's medal, the stats (coin and reputation)
  const tabs = t.qa('#park-bar-tabs .pk-btab img');
  assert.equal(tabs.length, BAR.length);
  const withArt = tabs.filter(i => i.classList.contains('pk-art'));
  assert.equal(withArt.length, BAR.length, 'every launcher, the Bag included, shows its picture');
  assert.ok(withArt.every(i => /^data:fake;/.test(i.src)));
  assert.ok(withArt.every(i => i.getAttribute('alt') === '' && i.getAttribute('width') === '20'), 'decorative (the button has its own name) and the asked size');
  assert.ok(t.q('#park-bar [data-arg="bag"] img').classList.contains('pk-art'), 'the Bag launcher wears its delivered satchel, not the code-drawn one');
  assert.equal(t.qa('#park-bar .pk-stats img.pk-art').length, 2, 'coin -> res-coin, crown -> res-reputation (the berry has no art: code-drawn)');
  assert.ok(t.qa('#park-bar .pk-stats img').some(i => !i.classList.contains('pk-art')), 'the berry stays code-drawn');
  assert.ok(t.qa('#park-bar-tabs button').every(b => b.getAttribute('aria-label')), 'icon-only launchers keep their names');
  // a popup: its header icon and the park popup's own parts
  t.ui.open('park');
  assert.ok(t.q('.pk-dialog h2 img.pk-art'), 'header of Park');
  assert.ok(t.q('.pk-chip-park img.pk-art'), 'the medal of each park chip (the park switcher moved into the Park popup)');
  t.ui.closeAll();
  t.ui.open('status');
  assert.equal(t.qa('.pk-res img.pk-art').length, 2, 'coin and ball (-> ball-poke) in the resources popup; berry and research (not listed here) stay code-drawn');
  // with only the coin delivered the others stay code-drawn: pictures are independent
  t.ui.closeAll();
  await deliver(t, ['icons/res-coin.png']);
  assert.equal(t.qa('#park-bar-tabs .pk-btab img.pk-art').length, 0, 'the launchers are code-drawn again');
  assert.equal(t.qa('#park-bar .pk-stats img.pk-art').length, 1);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('art in the screens: Bag and Storage icons are the delivered pictures wherever the park shows them, with the code-drawn ones as fallback', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  const eevee = t.G.Park.addResident(p, 133, { seed: 3, lvl: 40 });
  const stored = t.G.Park.addResident(p, 25, { seed: 4, lvl: 10 });
  t.G.Park.Storage.store(p, stored.id, Date.now());
  p.pending.push({ id: p.nextId++, dex: 41, lvl: 4, seed: 3, from: 'expedition', park: p.sel });
  const art = sel => t.qa(sel + ' img.pk-art').length;
  const code = sel => t.qa(sel + ' img').filter(i => !i.classList.contains('pk-art')).length;
  const places = () => {
    const out = {};
    t.ui.closeAll();
    t.ui.render();
    out.bar = [art('#park-bar [data-arg="bag"]'), code('#park-bar [data-arg="bag"]')];
    t.ui.open('residents');
    out.residents = [art('.pk-dialog [data-arg="storage"]'), code('.pk-dialog [data-arg="storage"]')];
    t.ui.closeAll();
    t.ui.open('home');
    out.waiting = [art('.pk-dialog [data-act="store-pending"]'), code('.pk-dialog [data-act="store-pending"]')];
    t.ui.closeAll();
    t.ui.open('profile', eevee.id);
    out.profile = [art('.pk-dialog [data-act="store"]'), code('.pk-dialog [data-act="store"]')];
    t.ui.closeAll();
    t.ui.open('dexentry', 25);
    out.dex = [art('.pk-dialog .pk-chip'), art('.pk-dialog [data-act="store-open"]')];
    t.ui.closeAll();
    t.ui.open('storage');
    out.storageHead = [art('.pk-dialog h2'), code('.pk-dialog h2')];
    t.ui.closeAll();
    t.ui.open('bag');
    out.bagHead = [art('.pk-dialog h2'), code('.pk-dialog h2')];
    t.ui.closeAll();
    return out;
  };
  // fallback first: the code-drawn icons everywhere (nothing delivered), then the pictures everywhere
  const before = places();
  for (const k of ['bar', 'residents', 'waiting', 'profile', 'storageHead', 'bagHead']) assert.deepEqual(before[k], [0, 1], k + ' is code-drawn without the art');
  await deliver(t, ['icons/bag.png', 'icons/storage.png']);
  const after = places();
  for (const k of ['bar', 'residents', 'waiting', 'profile', 'storageHead', 'bagHead']) assert.deepEqual(after[k], [1, 0], k + ' shows the delivered picture');
  assert.ok(after.dex[0] >= 1 && after.dex[1] >= 1, 'the Pokédex "In storage" chip and its Open in Storage button carry the crate');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('art in the screens: a picture that arrives after the first draw is drawn in by itself (no click needed)', opts, async () => {
  const t = await bootClean();
  const A = t.G.Park.Art;
  await deliver(t, []); // the fake browser, nothing listed yet
  assert.equal(t.qa('#park-bar-tabs img.pk-art').length, 0);
  A.setManifest(['icons/park.png']);
  A.image('icons', 'park'); // something asks for it: it starts loading
  await wait(300);
  assert.equal(t.qa('#park-bar-tabs img.pk-art').length, 1, 'only the Park launcher has its picture');
  assert.equal(t.q('#park-bar-tabs [data-arg="park"] img').classList.contains('pk-art'), true);
  t.close();
});

test('art in the screens: the catch scene gets the backdrop of its biome when it is delivered', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  for (const dex of [25, 133]) t.G.Park.addResident(p, dex, { seed: dex, park: p.sel });
  const team = p.residents.map(r => r.id).slice(0, 3);
  fx.scene(t.G, p, team, p.sel, 4242);
  const box = t.d.createElement('div');
  t.d.body.appendChild(box);
  t.ui.mountCatch(box);
  const scene = box.querySelector('#pk-scene');
  assert.equal(scene.dataset.scene, 'meadow', 'the scene names the park\'s biome');
  assert.ok(scene.classList.contains('fallback') && /^url\("data:image\/svg\+xml/.test(scene.style.backgroundImage), 'the code-drawn backdrop (an SVG) until the picture is there');
  await deliver(t, ['scenes/meadow.png']);
  assert.ok(box.querySelector('#pk-scene').classList.contains('art') && !box.querySelector('#pk-scene').classList.contains('fallback'), 'the backdrop is set without waiting for another action');
  assert.match(box.querySelector('#pk-scene').style.backgroundImage, /data:fake;512x192/);
  t.close();
});

test('art in the screens: balls show their picture in the catch scene and the pack steppers', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.balls = Object.assign({}, p.balls, { great: 3 });
  await deliver(t, FILES);
  t.ui.open('expedition');
  const rows = t.qa('.pk-packrow img');
  assert.ok(rows.some(i => i.classList.contains('pk-art') && /24x24/.test(i.src)), 'ball-poke in the pack stepper');
  assert.ok(rows.some(i => !i.classList.contains('pk-art')), 'the tiers without art keep their code-drawn ball');
  t.close();
});
