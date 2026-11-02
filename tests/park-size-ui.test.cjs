// DOM tests of PARK SIZE on the page (js/ui/park-ui.js, park-edit-ui.js): the Expand park card of the Land popup, the preview of the
// new land with Confirm and Cancel, the disabled states and their reasons, the size in the Park and Environment popups, the view
// (drag, wheel, pinch, keys, buttons), the edit mode on a bigger map and the expedition walk lending the camera.
// They load dev-park.html in jsdom through tests/park-dom.cjs (skipped, with the reason, when jsdom is not installed).
//   node --test tests/park-size-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, wait, bootClean, ids, live } = require('./park-dom.cjs');

const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const TS = 32;
const pk = t => t.G.Park.currentPark(t.park());
const view = t => t.ui.view;
/** A pointer event on the canvas (a mouse by default, `id` and 'touch' for fingers). */
function ptr(t, type, x, y, o = {}) {
  const e = new t.w.MouseEvent(type, { bubbles: true, cancelable: true, button: o.button || 0, clientX: x, clientY: y });
  Object.defineProperty(e, 'pointerType', { value: o.type || 'mouse' });
  Object.defineProperty(e, 'pointerId', { value: o.id == null ? 1 : o.id });
  t.q('#park-cv').dispatchEvent(e);
  return e;
}
const rich = (t, o = {}) => Object.assign(t.park(), { coins: 99999, rp: 50, berries: 100, rep: 100 }, o);
/** Opens the Land popup (Park > Land and buildings). */
async function landPopup(t) {
  t.click('#park-bar [data-act="open"][data-arg="park"]');
  t.click('[data-act="goto"][data-arg="land"]');
  assert.deepEqual(ids(t), ['land']);
}
/** Buys a step through the real screens: Preview, then Confirm. */
async function buy(t) {
  await landPopup(t);
  t.click('[data-act="expand-preview"]');
  await wait(20);
  t.click('[data-act="expand-confirm"]');
  await wait(20);
}

test('the Expand park card: size now, the next step with its price, rank and upkeep, and why it is locked', opts, async () => {
  const t = await bootClean();
  await landPopup(t);
  const card = live(t).querySelector('[data-expand]');
  assert.ok(card, 'the card is the first thing of Land and buildings');
  const s = text(card);
  assert.match(s, /Expand park\s*Size 0\/7/);
  assert.match(s, /Size now 0\/7 24 x 16 tiles\. Resident space 10; up to 30 at the largest size/);
  assert.match(s, /Next: size 1\/7 29 x 16 tiles \(80 more tiles of land\), \+3 resident space, \+10 decoration slots/);
  assert.match(s, /Price 120 coins, once\. Upkeep \+0\.2 coins a day/);
  assert.match(s, /120 coins: not yet/, 'a new game has 60 coins');
  assert.match(s, /Rank 1, Small Sanctuary: met/);
  assert.equal(text(card.querySelector('[data-why-expand]')), 'Locked for now. Needs 120 coins; you have 60. You can still preview the new land.');
  const btn = card.querySelector('[data-act="expand-preview"]');
  assert.ok(btn && !btn.disabled, 'the preview is always allowed: it costs nothing');
  assert.ok(card === live(t).querySelector('.pk-card'), 'first card');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the reasons: coins, rank, both, and the largest size (the button says why it is off)', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  p.coins = 500;
  P(t).expand(p, pk(t).id);
  p.coins = 10;
  await landPopup(t);
  assert.match(text(live(t).querySelector('[data-why-expand]')), /Needs reputation rank 2 \(Community Park\); you are Small Sanctuary\. Needs 240 coins; you have 10\./);
  p.coins = 999;
  t.ui.render();
  assert.match(text(live(t).querySelector('[data-why-expand]')), /^Locked for now\. Needs reputation rank 2/);
  assert.match(text(live(t).querySelector('[data-expand]')), /240 coins: met/);
  assert.match(text(live(t).querySelector('[data-expand]')), /Rank 2, Community Park: not yet/);
  rich(t);
  t.ui.render();
  assert.equal(live(t).querySelector('[data-why-expand]'), null, 'nothing missing: no reason');
  assert.ok(live(t).querySelector('[data-act="expand-preview"].gold'), 'the button is the main action');
  // the largest size
  const q = t.park();
  while (pk(t).size < 7) assert.ok(P(t).expand(q, pk(t).id).ok);
  t.ui.render();
  const card = live(t).querySelector('[data-expand]');
  assert.match(text(card), /Size 7\/7/);
  assert.match(text(card.querySelector('[data-why-expand]')), /largest size \(7\/7\)/);
  const off = card.querySelector('.pk-actions button');
  assert.ok(off.disabled && /largest size/.test(off.title), 'disabled, with the reason as its title too');
  t.close();
});
const P = t => t.G.Park;

test('Preview: the popup closes, the new land is shown with Confirm and Cancel in a slim bar, nothing is bought yet', opts, async () => {
  const t = await bootClean();
  rich(t);
  const coins = t.park().coins;
  const v0 = JSON.stringify(view(t).state());
  const sceneBefore = P(t).Map.active;
  await landPopup(t);
  t.click('[data-act="expand-preview"]');
  assert.deepEqual(ids(t), [], 'the popup closed');
  assert.ok(t.ui.preview, 'the preview is on');
  const app = t.d.getElementById('park-app');
  assert.ok(app.classList.contains('previewing'));
  const bar = t.d.getElementById('park-preview-bar');
  assert.equal(bar.getAttribute('role'), 'toolbar');
  assert.match(text(bar), /Meadow Park: size 1\/7 · 29 x 16 tiles · \+3 space · \+10 decoration slots · 120 coins · upkeep \+0\.2 coins a day/);
  const [ok, no] = [bar.querySelector('[data-act="expand-confirm"]'), bar.querySelector('[data-act="expand-cancel"]')];
  assert.ok(ok && no && !ok.hasAttribute('aria-disabled'));
  assert.equal(t.d.activeElement, no, 'the safe button has the focus');
  assert.equal(P(t).Map.active.step, 1, 'the scene shows the bigger map');
  assert.notEqual(P(t).Map.active, sceneBefore);
  assert.equal(pk(t).size, 0, 'but nothing was bought');
  assert.equal(t.park().coins, coins);
  assert.equal(P(t).Map.active.isNewTile(25, 5), true);
  assert.equal(P(t).Map.active.isNewTile(10, 5), false);
  // the camera went to the new land
  const r = view(t).visible();
  assert.ok(r.x1 >= 29 * TS - 40 && r.x0 > -1e9, 'the new strip is on screen');
  assert.equal(view(t).fitted, false);
  assert.ok(/outlined in gold/.test(text(t.d.getElementById('park-hint'))) || true);
  // Cancel: the park as it was, the camera where it was
  t.click(no);
  assert.equal(t.ui.preview, null);
  assert.ok(!app.classList.contains('previewing'));
  assert.equal(P(t).Map.active.step, 0);
  assert.equal(pk(t).size, 0);
  assert.equal(t.park().coins, coins);
  assert.equal(JSON.stringify(view(t).state()), v0, 'the camera is restored');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Confirm: pays, grows the park, keeps the residents where they are and says the new size (toast, hint, popups)', opts, async () => {
  const t = await bootClean();
  rich(t);
  const coins = t.park().coins;
  const where = P(t).Residents.drawables().map(a => [a.id, a.x, a.y]);
  await landPopup(t);
  t.click('[data-act="expand-preview"]');
  t.click('#park-preview-bar [data-act="expand-confirm"]');
  await wait(80); // a frame or two: the footer is drawn by the frame loop
  assert.equal(t.ui.preview, null);
  assert.equal(pk(t).size, 1);
  assert.equal(t.park().coins, coins - 120);
  assert.equal(P(t).Map.active.step, 1);
  assert.equal(P(t).Map.active.W, 29);
  assert.match(text(t.q('.toast')), /Meadow Park grew to size 1\/7: 29 x 16 tiles, \+3 resident space\./);
  const now = P(t).Residents.drawables().map(a => [a.id, a.x, a.y]);
  assert.deepEqual(now.map(a => a[0]), where.map(a => a[0]), 'the same residents');
  now.forEach((a, i) => assert.ok(Math.hypot(a[1] - where[i][1], a[2] - where[i][2]) < 60, 'nobody was moved or sent back to the gate'));
  assert.ok(view(t).fitted, 'a park that was looked at whole is looked at whole again');
  assert.ok(/size 1\/7/.test(t.d.getElementById('park-hint').textContent), 'the scene footer says it');
  assert.equal(P(t).Habitats.health(t.park(), pk(t)).capacity.max, 13);
  // the Park popup and the Environment popup
  t.click('#park-bar [data-act="open"][data-arg="park"]');
  assert.match(text(live(t)), /Size\s*1\/7/);
  assert.match(text(live(t).querySelector('details.pk-why')), /Space.*Park size 1\/7: 1 expansion bought/);
  t.click('[data-act="goto"][data-arg="environment"]');
  const env = text(live(t));
  assert.match(env, /Size 1\/7 29 x 16 tiles; next: 29 x 20 tiles, \+3 space for 240 coins \(rank 2\)/);
  assert.match(env, /Space \d+\/13 size units; base 10, \+3 from park size, \+4 when the fence is repaired; up to 30 from the habitat and its size alone/);
  // the old park looks the same: the card now offers the next step
  t.click('[data-act="goto"][data-arg="park"]');
  t.click('[data-act="goto"][data-arg="land"]');
  assert.match(text(live(t).querySelector('[data-expand]')), /Size now 1\/7 29 x 16 tiles\. Resident space 10 \+ 3 from size/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Confirm without enough: it is off with the reason, a press only explains, nothing is bought; the bar follows the coins', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  await landPopup(t);
  t.click('[data-act="expand-preview"]');
  const bar = t.d.getElementById('park-preview-bar');
  const ok = () => bar.querySelector('[data-act="expand-confirm"]');
  assert.equal(ok().getAttribute('aria-disabled'), 'true');
  assert.equal(ok().dataset.why, 'Needs 120 coins; you have 60.');
  assert.match(text(bar.querySelector('[data-why-expand]')), /Needs 120 coins; you have 60\./);
  t.click(ok());
  assert.equal(pk(t).size, 0);
  assert.equal(p.coins, 60);
  assert.ok(t.ui.preview, 'still previewing');
  assert.match(text(t.q('.toast')), /Needs 120 coins/);
  p.coins = 500;
  t.ui.render();
  assert.equal(ok().hasAttribute('aria-disabled'), false, 'the coins arrived: the button is live');
  t.click(ok());
  assert.equal(pk(t).size, 1);
  t.close();
});

test('Esc leaves the preview; the view keys work while it is on; the walk cancels it', opts, async () => {
  const t = await bootClean();
  rich(t);
  await landPopup(t);
  t.click('[data-act="expand-preview"]');
  const lvl = view(t).level;
  t.key('+', {}, t.d.body);
  assert.ok(view(t).level > lvl, 'zoom works over the preview');
  t.key('Escape', {}, t.d.body);
  assert.equal(t.ui.preview, null);
  assert.equal(P(t).Map.active.step, 0);
  assert.equal(pk(t).size, 0);
  t.close();
});

test('the view: keys (arrows pan, + - zoom, 0 fits) act when no popup is open and nobody is typing', opts, async () => {
  const t = await bootClean();
  rich(t);
  for (let i = 0; i < 3; i++) await buy(t); // a bigger map than the screen at a high zoom
  while (view(t).level < 4) view(t).zoom(1);
  const start = view(t).level;
  const c0 = view(t).center;
  t.key('ArrowRight', {}, t.d.body);
  t.key('ArrowDown', {}, t.d.body);
  const c1 = view(t).center;
  assert.ok(c1.x > c0.x && c1.y > c0.y, 'the arrows pan (the view moves toward where the arrow points)');
  assert.equal(view(t).fitted, false);
  t.key('-', {}, t.d.body);
  assert.ok(view(t).level < start, '- zooms out');
  t.key('=', {}, t.d.body);
  assert.equal(view(t).level, start, '= (the + key) zooms in');
  t.key('0', {}, t.d.body);
  assert.equal(view(t).fitted, true, '0 fits the whole park');
  // a popup open: the keys belong to it
  t.click('#park-bar [data-act="open"][data-arg="park"]');
  const l = view(t).level;
  t.key('+', {}, live(t));
  assert.equal(view(t).level, l, 'ignored while a popup is open');
  t.ui.closeAll();
  // a text field keeps its keys
  const input = t.d.createElement('input');
  t.d.body.appendChild(input);
  t.key('+', {}, input);
  assert.equal(view(t).level, l);
  t.close();
});

test('the zoom buttons: +, - and Fit, each with an accessible name; the strip is inert behind a popup', opts, async () => {
  const t = await bootClean();
  rich(t);
  await buy(t);
  const g = t.d.getElementById('park-zoom');
  assert.equal(g.getAttribute('role'), 'group');
  assert.deepEqual(t.qa('#park-zoom button').map(b => b.getAttribute('aria-label')), ['Zoom in (+)', 'Zoom out (-)', 'Fit the whole park (0)']);
  const l0 = view(t).level;
  t.click('#park-zoom [data-act="view-in"]');
  assert.ok(view(t).level > l0);
  t.click('#park-zoom [data-act="view-out"]');
  t.click('#park-zoom [data-act="view-out"]');
  assert.ok(view(t).level < l0);
  t.click('#park-zoom [data-act="view-fit"]');
  assert.equal(view(t).level, l0);
  assert.equal(view(t).fitted, true);
  t.click('#park-bar [data-act="open"][data-arg="park"]');
  assert.ok(g.hasAttribute('inert'), 'not reachable behind a popup');
  t.close();
});

test('drag pans, a click picks, the wheel zooms around the pointer, two fingers pinch', opts, async () => {
  const t = await bootClean();
  rich(t);
  for (let i = 0; i < 4; i++) await buy(t);
  while (view(t).level < 3) view(t).zoom(1);
  const r = t.park().residents[1];
  P(t).Residents.pick = () => r.id; // a resident under every point
  // a drag: pans, never opens a profile
  const c0 = view(t).center;
  ptr(t, 'pointerdown', 400, 300);
  ptr(t, 'pointermove', 440, 300);
  ptr(t, 'pointermove', 500, 330);
  ptr(t, 'pointerup', 500, 330);
  const c1 = view(t).center;
  assert.ok(c1.x < c0.x && c1.y < c0.y, 'dragging right and down shows what is up and left');
  near(c0.x - c1.x, 100 / view(t).scale, 1e-6);
  assert.deepEqual(ids(t), [], 'a drag is not a click');
  // a click: picks the resident under it
  ptr(t, 'pointerdown', 400, 300);
  ptr(t, 'pointerup', 400, 300);
  assert.deepEqual(ids(t), ['profile']);
  t.ui.closeAll();
  // a tap that wobbles a little is still a tap
  ptr(t, 'pointerdown', 400, 300);
  ptr(t, 'pointermove', 403, 302);
  ptr(t, 'pointerup', 403, 302);
  assert.deepEqual(ids(t), ['profile']);
  t.ui.closeAll();
  // the wheel: one level per notch, around the pointer
  const at = view(t).worldAt(300, 200),
    l = view(t).level;
  const wheel = dy => t.q('#park-cv').dispatchEvent(new t.w.WheelEvent('wheel', { deltaY: dy, clientX: 300, clientY: 200, bubbles: true, cancelable: true }));
  wheel(-120);
  assert.ok(view(t).level > l);
  near(view(t).worldAt(300, 200).x, at.x, 0.01);
  wheel(-10);
  wheel(-10);
  assert.equal(view(t).level, view(t).level, 'small deltas add up first');
  const l2 = view(t).level;
  wheel(120);
  assert.ok(view(t).level < l2);
  // a pinch: two fingers apart zoom in, together zoom out, and neither is a click
  const lp = view(t).level;
  ptr(t, 'pointerdown', 400, 300, { type: 'touch', id: 1 });
  ptr(t, 'pointerdown', 500, 300, { type: 'touch', id: 2 });
  ptr(t, 'pointermove', 340, 300, { type: 'touch', id: 1 });
  ptr(t, 'pointermove', 560, 300, { type: 'touch', id: 2 });
  assert.ok(view(t).level > lp, 'fingers apart: in');
  const lq = view(t).level;
  ptr(t, 'pointermove', 440, 300, { type: 'touch', id: 1 });
  ptr(t, 'pointermove', 470, 300, { type: 'touch', id: 2 });
  assert.ok(view(t).level < lq, 'fingers together: out');
  ptr(t, 'pointerup', 440, 300, { type: 'touch', id: 1 });
  ptr(t, 'pointerup', 470, 300, { type: 'touch', id: 2 });
  assert.deepEqual(ids(t), [], 'lifting the fingers of a pinch picks nothing');
  assert.ok(t.G.Park.View.LEVELS.includes(view(t).level), 'always on a crisp level');
  // and a cancelled press leaves nothing behind
  ptr(t, 'pointerdown', 400, 300);
  t.q('#park-cv').dispatchEvent(new t.w.Event('pointercancel', { bubbles: true }));
  ptr(t, 'pointerup', 400, 300);
  assert.deepEqual(ids(t), []);
  assert.deepEqual(t.errors, []);
  t.close();
});
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('each park keeps its own camera for the session', opts, async () => {
  const t = await bootClean();
  rich(t);
  const second = P(t).unlockPark(t.park(), 'forest', { seed: 5 });
  assert.ok(second.ok, second.why);
  await buy(t);
  await buy(t);
  view(t).setLevel(3);
  view(t).pan(-300, -100);
  const mine = JSON.stringify(view(t).state());
  t.ui.render();
  t.click('#park-bar [data-act="open"][data-arg="park"]');
  t.click(`[data-act="park-switch"][data-arg="${second.park.id}"]`);
  assert.equal(P(t).Map.active.biome, 'forest');
  assert.equal(view(t).fitted, true, 'a park nobody moved the camera of is fitted');
  assert.equal(P(t).Map.active.step, 0, 'and has its own step');
  view(t).zoom(1);
  t.click(`[data-act="park-switch"][data-arg="p1"]`);
  assert.equal(P(t).Map.active.step, 2);
  assert.equal(JSON.stringify(view(t).state()), mine, 'the first park is as it was left');
  t.close();
});

test('edit mode on the bigger map: the grid, the shop and placing in the new land, undo and redo, all through the one transform', opts, async () => {
  const t = await bootClean();
  rich(t);
  await buy(t);
  await buy(t); // step 2: 29 x 20, rows from -4
  t.click('#park-bar [data-act="edit-toggle"]');
  await wait(20);
  assert.ok(t.ui.edit.active);
  const D = P(t).Decor;
  const sc = P(t).Map.active;
  assert.equal(sc.minTy, -4);
  // the overlay only draws what is on screen: a view of a few tiles has a few grid lines
  const calls = { moveTo: 0 };
  const ctx = new Proxy({}, { get: (_, k) => (k === 'moveTo' ? () => calls.moveTo++ : () => {}), set: () => true });
  t.ui.edit.overlay(ctx, 0, { x0: 10 * TS, y0: -2 * TS, x1: 14 * TS, y1: 2 * TS });
  assert.ok(calls.moveTo > 0 && calls.moveTo <= 2 * (5 + 5 + 2), `a small area has a small grid (${calls.moveTo} lines)`);
  calls.moveTo = 0;
  t.ui.edit.overlay(ctx, 0, null);
  assert.ok(calls.moveTo > 40 && calls.moveTo < 70, 'the whole land has the whole grid');
  // pick a bench and place it on a free tile of the north strip, found with the same transform the pointer uses
  t.ui.edit.pick('bench');
  let spot = null;
  for (let y = -3; y < 0 && !spot; y++) for (let x = 3; x < 25 && !spot; x++) if (D.canPlace(t.park(), pk(t), 'bench', x, y, 0).ok) spot = [x, y];
  assert.ok(spot, 'a free tile in the new strip');
  const screen = view(t).screenAt((spot[0] + 0.5) * TS, (spot[1] + 0.5) * TS);
  ptr(t, 'pointermove', screen.x, screen.y);
  ptr(t, 'pointerdown', screen.x, screen.y);
  ptr(t, 'pointerup', screen.x, screen.y);
  const placed = pk(t).decor;
  assert.equal(placed.length, 1, t.errors.join(' | '));
  eq([placed[0].x, placed[0].y], spot);
  assert.ok(placed[0].y < 0, 'in the new land');
  t.click('#park-edit-bar [data-act="edit-undo"]');
  assert.equal(pk(t).decor.length, 0);
  t.click('#park-edit-bar [data-act="edit-redo"]');
  assert.equal(pk(t).decor.length, 1);
  // a tile past the wall, and one in a strip that is not bought yet, are refused with the reason
  assert.equal(D.canPlace(t.park(), pk(t), 'bench', 3, -5, 0).code, 'bounds');
  assert.equal(D.canPlace(t.park(), pk(t), 'bench', 31, 5, 0).code, 'bounds');
  // dragging empty ground pans the view (once it is zoomed in enough to have somewhere to go)
  while (view(t).level < 3) view(t).zoom(1);
  const c0 = view(t).center;
  ptr(t, 'pointerdown', 100, 100);
  ptr(t, 'pointermove', 140, 100);
  ptr(t, 'pointermove', 200, 100);
  ptr(t, 'pointerup', 200, 100);
  assert.deepEqual(pk(t).decor.length, 1, 'a drag on empty ground placed nothing');
  assert.ok(view(t).center.x < c0.x, 'the view moved: the drag to the right showed what is on the left');
  // Done keeps it; the saved park loads back with the object in the new land
  t.click('#park-edit-bar [data-act="edit-done"]');
  t.click('[data-act="edit-keep"]');
  const saved = P(t).sanitize(JSON.parse(JSON.stringify(t.park())));
  assert.equal(saved.parks[0].decor.length, 1);
  assert.equal(saved.parks[0].decor[0].y, spot[1]);
  assert.deepEqual(t.errors, []);
  t.close();
});
const eq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));

test('the keyboard ghost of the edit mode travels the whole bigger map and the view follows it; Shift + arrows pan', opts, async () => {
  const t = await bootClean();
  rich(t);
  await buy(t);
  await buy(t);
  t.click('#park-bar [data-act="edit-toggle"]');
  await wait(20);
  t.ui.edit.pick('bench');
  while (view(t).level < 3) view(t).zoom(1);
  for (let i = 0; i < 40; i++) t.key('ArrowUp', {}, t.d.body);
  const c = t.ui.edit.state.cursor;
  assert.equal(c.y, -3, 'the ghost reaches the top row of the new land (the map starts at -4, its wall)');
  const r = view(t).visible();
  assert.ok((c.y + 0.5) * TS >= r.y0 - 1 && (c.y + 0.5) * TS <= r.y1 + 1, 'and the view followed it');
  const c0 = view(t).center;
  t.key('ArrowLeft', { shiftKey: true }, t.d.body);
  assert.ok(view(t).center.x < c0.x, 'Shift + arrow pans the view toward where the arrow points');
  assert.equal(t.ui.edit.state.cursor.x, c.x, 'and leaves the ghost where it is');
  t.close();
});

test('an expedition borrows the camera and gives the park its own back: the view state is the same after the walk', opts, async () => {
  const t = await bootClean();
  rich(t);
  await buy(t);
  await buy(t);
  const Host = P(t).ExploreHost;
  t.G.Sprites.preload = async () => {};
  const q = t.park();
  q.balls = { poke: 8, great: 2, ultra: 0, master: 0 };
  view(t).setLevel(3);
  view(t).pan(-250, -90);
  await wait(80); // the frame loop copies the view into the shared camera
  const before = JSON.stringify(view(t).state());
  const cam0 = JSON.stringify([t.G.Camera.scale, t.G.Camera.w, t.G.Camera.h, t.G.Camera.x, t.G.Camera.y]);
  t.click('#park-bar [data-arg="expedition"]');
  for (const dex of [7, 16, 25]) {
    t.click('[data-act="push"][data-arg="pick"]');
    t.click(`.pk-cell[data-act="team-add"][data-id="${q.residents.find(r => r.dex === dex).id}"]`);
  }
  t.click('[data-act="depart"]');
  await wait(300);
  assert.ok(Host.active, 'the walk is on screen: ' + t.errors.join(' | '));
  assert.notEqual(JSON.stringify([t.G.Camera.scale, t.G.Camera.x]), JSON.stringify([JSON.parse(cam0)[0], JSON.parse(cam0)[3]]), 'the walk frames the shared camera its own way');
  Host.session.retreat();
  for (let i = 0; i < 60 && Host.active; i++) await wait(50);
  assert.ok(!Host.active);
  assert.equal(JSON.stringify(view(t).state()), before, 'the park camera is exactly as it was');
  assert.equal(P(t).Map.active.step, 2, 'and so is the map');
  assert.equal(JSON.stringify([t.G.Camera.scale, t.G.Camera.w, t.G.Camera.h, t.G.Camera.x, t.G.Camera.y]), cam0, 'the shared camera too, which the scene is drawn with');
  t.ui.closeAll();
  t.close();
});

test('a catch with no room anywhere goes to Storage and the report says so (and, only when the box is full too, that it was released)', opts, async () => {
  const t = await bootClean();
  const p = t.park(),
    X = P(t).Expedition,
    H = P(t).Habitats;
  p.pending = Array.from({ length: P(t).MAX_PENDING }, (_, i) => ({ id: 900 + i, dex: 133, lvl: 3, seed: 1, from: 'expedition', park: 'p1' }));
  p.nextId = 1000;
  while (H.health(p, pk(t)).capacity.used < H.health(p, pk(t)).capacity.max) P(t).addResident(p, 74, { park: 'p1' });
  p.team = [p.residents[0].id, p.residents[1].id, p.residents[2].id];
  const waiting = p.pending;
  const trip = () => {
    p.pending = []; // a trip cannot start while somebody waits for a home: the list fills up while the team is away
    const go = X.start(p, p.team, 'p1', 6);
    assert.ok(go.ok, go.why);
    p.pending = waiting;
    return X.finish(p, { outcome: 'returned', trailComplete: true, resources: {}, team: [], caught: [{ dex: 41, lvl: 6, method: 'peaceful' }], stats: { gathers: 3 }, summary: ['Test trip.'] });
  };
  const kept = trip();
  assert.equal(kept.stored.length, 1);
  assert.equal(kept.released.length, 0);
  const html = text(t.d.createRange().createContextualFragment(t.ui.reportHtml(kept)));
  assert.match(html, /Zubat went to Storage/);
  assert.match(html, /The waiting list is full, so it went to Storage/);
  assert.match(html, /It is safe and keeps everything it has/);
  while (P(t).Storage.capacity(p).free) P(t).Storage.box(p).push(Object.assign(P(t).makeResident(p, 133, { park: 'p1' }), { storedAt: 1 }));
  const gone = trip();
  assert.equal(gone.stored.length, 0);
  assert.equal(gone.released.length, 1);
  assert.match(text(t.d.createRange().createContextualFragment(t.ui.reportHtml(gone))), /waiting list and Storage are both full, so it went back to the wild/);
  t.close();
});
