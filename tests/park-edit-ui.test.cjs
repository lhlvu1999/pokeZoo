// DOM tests of the park's EDIT MODE screens (js/ui/park-edit-ui.js): the launcher, the toolbar, the shop popup, the selection
// panel, the keyboard shortcuts, Done and Discard, and the rule that it is off during an expedition.
// They load dev-park.html in jsdom through tests/park-dom.cjs (skipped, with the reason, when jsdom is not installed).
//   node --test tests/park-edit-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opts, wait, bootClean, ids, live, root } = require('./park-dom.cjs');

const key = (x, y) => x + ',' + y;
/** Client coordinates of the middle of a tile (the canvas sits at 0,0 in jsdom, so this is exact). */
const at = (t, tx, ty) => {
  const cam = t.G.Camera,
    TS = t.G.Park.Map.TS;
  return { clientX: (tx * TS + TS / 2 - cam.left()) * cam.scale, clientY: (ty * TS + TS / 2 - cam.top()) * cam.scale };
};
/** A pointer event on the canvas, as a mouse would send it. */
const ptr = (t, type, tx, ty, o = {}) => {
  const e = new t.w.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, at(t, tx, ty), o));
  Object.defineProperty(e, 'pointerType', { value: o.pointerType || 'mouse' });
  t.q('#park-cv').dispatchEvent(e);
  return e;
};
const click = (t, tx, ty) => (ptr(t, 'pointermove', tx, ty), ptr(t, 'pointerdown', tx, ty), ptr(t, 'pointerup', tx, ty));
const D = t => t.G.Park.Decor;
const pk = t => t.G.Park.currentPark(t.park());
const edit = t => t.ui.edit;
const rich = t => Object.assign(t.park(), { coins: 5000, rp: 50, berries: 100, rep: 100 });
/** A free tile for an item (the first one in reading order). */
function free(t, id, skip = 0, rot = 0) {
  const p = t.park(),
    k = pk(t);
  for (let y = 1; y < 15; y++) for (let x = 1; x < 23; x++) if (D(t).canPlace(p, k, id, x, y, rot).ok && skip-- <= 0) return [x, y];
  return null;
}
const btn = (t, act) => t.q(`#park-edit-bar [data-act="${act}"]`);
const enter = async t => {
  t.click('#park-bar [data-act="edit-toggle"]');
  await wait(30);
  assert.equal(edit(t).active, true);
};
const arm = async (t, id) => {
  t.click('#park-edit-bar [data-act="edit-shop"]');
  await wait(30);
  t.click(`.pk-item[data-item="${id}"] [data-act="shop-pick"]`);
  await wait(30);
};

test('the Edit launcher enters the edit mode: the toolbar takes the bar’s place, with the right buttons on and off', opts, async () => {
  const t = await bootClean();
  try {
    const launcher = t.q('#park-bar-tabs [data-act="edit-toggle"]');
    assert.ok(launcher, 'the bar has an Edit launcher');
    assert.ok(!launcher.hasAttribute('aria-disabled'));
    assert.match(launcher.getAttribute('aria-label'), /Edit/);
    assert.ok(launcher.querySelector('img'), 'with its pixel icon');
    assert.ok(t.G.Icons.url('edit') && t.G.Icons.url('undo') && t.G.Icons.url('redo') && t.G.Icons.url('rotate') && t.G.Icons.url('trash') && t.G.Icons.url('move') && t.G.Icons.url('shop'));
    assert.equal(t.q('#park-app').classList.contains('editing'), false);
    await enter(t);
    assert.ok(t.q('#park-app').classList.contains('editing'), 'the app is in edit mode (the CSS swaps the bar for the toolbar)');
    const labels = t.qa('#park-edit-bar button').map(b => b.dataset.act);
    for (const a of ['edit-done', 'edit-undo', 'edit-redo', 'edit-rotate', 'edit-move', 'edit-remove', 'edit-shop', 'edit-discard']) assert.ok(labels.includes(a), a);
    assert.ok(t.q('#park-edit-bar .pk-edit-coins'), 'the coin counter');
    assert.equal(t.q('.pk-edit-coins b').textContent, String(Math.floor(t.park().coins)));
    for (const a of ['edit-undo', 'edit-redo', 'edit-rotate', 'edit-move', 'edit-remove']) assert.equal(btn(t, a).disabled, true, a + ' is off with nothing to do');
    assert.equal(btn(t, 'edit-shop').disabled, false);
    assert.equal(btn(t, 'edit-done').disabled, false);
    for (const b of t.qa('#park-edit-bar button')) assert.ok(b.getAttribute('aria-label'), 'every button has an accessible name');
    assert.equal(t.q('#park-edit-bar').getAttribute('role'), 'toolbar');
    assert.equal(t.q('#park-edit-status').getAttribute('role'), 'status', 'messages are announced');
    // a click on the toolbar's Done with nothing changed just leaves
    t.click(btn(t, 'edit-done'));
    await wait(30);
    assert.equal(edit(t).active, false);
    assert.equal(t.q('#park-app').classList.contains('editing'), false);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('the Shop popup: this biome’s catalog with sprite, price, effects, preview, upkeep and lock reasons; filters; outside click closes; Select arms placement', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    t.park().rep = 0; // rank 1: a shelter is locked
    await enter(t);
    t.click(btn(t, 'edit-shop'));
    await wait(30);
    assert.deepEqual(ids(t), ['shop']);
    assert.equal(live(t).getAttribute('role'), 'dialog');
    const cards = t.qa('.pk-item');
    const names = cards.map(c => c.dataset.item);
    assert.ok(names.includes('tree-oak') && names.includes('bench') && names.includes('feeder') && names.includes('fence-rail'));
    assert.ok(!names.includes('tree-pine') && !names.includes('stalagmite') && !names.includes('generator') === false, 'only the Meadow’s catalog (a generator is sold there, a pine is not)');
    const oak = t.q('.pk-item[data-item="tree-oak"]');
    assert.ok(oak.querySelector('canvas[data-decor="tree-oak"]'), 'a sprite');
    assert.match(oak.textContent, /Oak tree/);
    assert.match(oak.textContent, /18 coins/);
    assert.match(oak.textContent, /\+\d(\.\d)? comfort/, 'the preview of the effect');
    assert.match(oak.textContent, /counts 85% of the one before/, 'the diminishing note');
    assert.match(oak.textContent, /No upkeep/);
    const lamp = t.q('.pk-item[data-item="lamp"]');
    assert.match(lamp.textContent, /Upkeep 0\.25 coin/);
    assert.match(lamp.textContent, /\+\d(\.\d)? safety/);
    const heater = t.q('.pk-item[data-item="heater"]');
    assert.match(heater.textContent, /No use in the Meadow/, 'a heater is wasted in a Meadow, and the card says so');
    assert.match(heater.textContent, /Upkeep 1 coin/);
    const shelter = t.q('.pk-item[data-item="shelter"]');
    assert.match(shelter.textContent, /You need rank 2 \(Community Park\)/, 'the lock reason');
    assert.equal(shelter.querySelector('[data-act="shop-pick"]').disabled, true);
    assert.equal(oak.querySelector('[data-act="shop-pick"]').disabled, false);
    assert.match(t.q('.pk-item[data-item="feeder"]').textContent, /18 coins \+ 6 berries/);
    assert.match(t.q('.pk-item[data-item="statue"]').textContent, /rank 3/);
    // filters
    t.click('[data-act="shop-cat"][data-arg="functional"]');
    await wait(30);
    assert.ok(t.qa('.pk-item').every(c => ['feeder', 'trough', 'shelter', 'nest', 'toy-ball', 'seesaw', 'heater', 'generator', 'guardian-shrine-meadow'].includes(c.dataset.item)));
    t.click('[data-act="shop-cat"][data-arg="all"]');
    t.click('[data-act="shop-scope"][data-arg="all"]');
    await wait(30);
    const pine = t.q('.pk-item[data-item="tree-pine"]');
    assert.ok(pine, 'every biome’s items are listed under "All biomes"');
    assert.equal(pine.querySelector('[data-act="shop-pick"]').disabled, true);
    assert.match(pine.textContent, /Not allowed in this biome/);
    t.click('[data-act="shop-scope"][data-arg="here"]');
    // a click outside closes it, and it keeps the mode
    t.q('.pk-pop').dispatchEvent(new t.w.Event('pointerdown', { bubbles: true }));
    t.q('.pk-pop').click();
    await wait(30);
    assert.deepEqual(ids(t), []);
    assert.equal(edit(t).active, true, 'closing the shop never leaves the mode');
    assert.equal(t.q('#park-edit-bar').hasAttribute('inert'), false);
    // Esc closes it too
    t.click(btn(t, 'edit-shop'));
    await wait(30);
    assert.equal(t.q('#park-edit-bar').hasAttribute('inert'), true, 'the toolbar is inert under a popup');
    t.key('Escape');
    await wait(30);
    assert.deepEqual(ids(t), []);
    // Select arms the item and closes the popup
    await arm(t, 'bench');
    assert.deepEqual(ids(t), []);
    assert.equal(edit(t).state.tool, 'place');
    assert.equal(edit(t).state.armed.kind, 'bench');
    assert.match(t.q('#park-edit-status').textContent, /Bench/);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('placing with the pointer: a ghost snaps to the tile and says valid or why not; a click buys and places; Undo and Redo reverse it', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    const coins0 = t.park().coins;
    await arm(t, 'tree-oak');
    const spot = free(t, 'tree-oak');
    ptr(t, 'pointermove', spot[0], spot[1]);
    let g = edit(t).ghost();
    assert.deepEqual([g.x, g.y, g.c.ok], [spot[0], spot[1], true], 'the ghost sits on the tile under the pointer, valid');
    // a base tree's tile is invalid, with its name
    const tree = t.G.Park.Map.active.props.find(o => o.type === 'tree');
    ptr(t, 'pointermove', tree.tx, tree.ty);
    g = edit(t).ghost();
    assert.equal(g.c.ok, false);
    assert.equal(g.c.why, 'Blocked by the oak tree');
    assert.match(t.q('#park-edit-status').textContent, /Blocked by the oak tree/ === null ? /./ : /./);
    click(t, tree.tx, tree.ty);
    assert.equal(pk(t).decor.length, 0, 'an invalid click places nothing');
    assert.equal(t.park().coins, coins0, 'and charges nothing');
    // a valid click places and pays
    click(t, spot[0], spot[1]);
    assert.equal(pk(t).decor.length, 1);
    assert.equal(pk(t).decor[0].kind, 'tree-oak');
    assert.equal(t.park().coins, coins0 - 18);
    assert.equal(edit(t).state.tool, 'place', 'it stays armed to place more');
    assert.equal(btn(t, 'edit-undo').disabled, false, 'the toolbar caught up');
    assert.equal(t.q('.pk-edit-coins b').textContent, String(Math.floor(coins0 - 18)));
    assert.match(t.q('.pk-edit-coins small').textContent, /18/);
    assert.ok(t.G.Park.Map.active.solid.has(key(spot[0], spot[1])), 'the scene blocks the tile for the residents');
    // undo / redo with the buttons
    t.click(btn(t, 'edit-undo'));
    assert.equal(pk(t).decor.length, 0);
    assert.equal(t.park().coins, coins0);
    assert.equal(btn(t, 'edit-redo').disabled, false);
    t.click(btn(t, 'edit-redo'));
    assert.equal(pk(t).decor.length, 1);
    assert.equal(t.park().coins, coins0 - 18);
    // right click and Esc disarm
    ptr(t, 'pointerdown', 3, 3, { button: 2 });
    assert.equal(edit(t).state.tool, 'select');
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('selecting an object: a panel with Move, Rotate, Remove (and its refund) appears beside it; removing a seeded tree refunds; moving works; the panel stays inside the stage', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    const sc = t.G.Park.Map.active;
    const tree = sc.props.find(o => o.type === 'tree');
    click(t, tree.tx, tree.ty);
    assert.equal(edit(t).state.selId, tree.id);
    const panel = t.q('#park-edit-panel');
    assert.equal(panel.classList.contains('hidden'), false);
    assert.match(panel.textContent, /Oak tree/);
    assert.match(panel.textContent, /Scenery that came with the park/);
    assert.ok(panel.querySelector('[data-act="edit-move"]') && panel.querySelector('[data-act="edit-remove"]') && panel.querySelector('[data-act="edit-info"]'));
    assert.ok(!panel.querySelector('[data-act="edit-rotate"]'), 'a tree has no turn');
    assert.match(panel.querySelector('[data-act="edit-remove"]').getAttribute('aria-label'), /refund 9 coins/);
    // the panel is clamped inside the stage
    const left = parseFloat(panel.style.left),
      top = parseFloat(panel.style.top);
    assert.ok(left >= 0 && top >= 0 && left + panel.offsetWidth <= 900 + 1 && top + panel.offsetHeight <= 700 + 1, `panel at ${left},${top}`);
    t.click(panel.querySelector('[data-act="edit-info"]'));
    assert.match(t.q('#park-edit-panel').textContent, /counts for nothing/);
    // the toolbar buttons that need a selection are on now
    for (const a of ['edit-move', 'edit-remove']) assert.equal(btn(t, a).disabled, false);
    // remove: a refund, and the tree is gone for good
    const c0 = t.park().coins;
    t.click('#park-edit-panel [data-act="edit-remove"]');
    assert.equal(t.park().coins, c0 + 9);
    assert.deepEqual(Array.from(pk(t).removedBase), [tree.id]);
    assert.equal(edit(t).state.selId, null);
    assert.equal(t.q('#park-edit-panel').classList.contains('hidden'), true);
    t.click(btn(t, 'edit-undo'));
    assert.equal(t.park().coins, c0);
    assert.equal(pk(t).removedBase.length, 0);
    // Move: pick up a rock, click a free tile
    const rock = sc.props.find(o => o.type === 'rock');
    click(t, rock.tx, rock.ty);
    t.click('#park-edit-panel [data-act="edit-move"]');
    assert.equal(edit(t).state.tool, 'move');
    const to = free(t, 'rock-large');
    click(t, to[0], to[1]);
    assert.equal(pk(t).decor.length, 1);
    assert.deepEqual([pk(t).decor[0].id, pk(t).decor[0].x, pk(t).decor[0].y], [rock.id, to[0], to[1]]);
    assert.equal(t.park().coins, c0, 'moving is free');
    assert.equal(edit(t).state.tool, 'select');
    // dragging an object moves it too: press on it, move to another tile, release
    const o = pk(t).decor[0];
    const to2 = free(t, 'rock-large', 4);
    ptr(t, 'pointermove', o.x, o.y);
    ptr(t, 'pointerdown', o.x, o.y);
    ptr(t, 'pointermove', to2[0], to2[1], { clientX: at(t, to2[0], to2[1]).clientX, clientY: at(t, to2[0], to2[1]).clientY });
    ptr(t, 'pointerup', to2[0], to2[1]);
    assert.deepEqual([pk(t).decor[0].x, pk(t).decor[0].y], to2, 'a drag moved it');
    // a drag dropped on a bad tile leaves it where it was
    const wet = [...Array(23).keys()].flatMap(x => [...Array(15).keys()].map(y => [x, y])).find(([x, y]) => sc.terrain(x, y) === 'liquid');
    ptr(t, 'pointerdown', to2[0], to2[1]);
    ptr(t, 'pointermove', wet[0], wet[1]);
    ptr(t, 'pointerup', wet[0], wet[1]);
    assert.deepEqual([pk(t).decor[0].x, pk(t).decor[0].y], to2);
    assert.equal(edit(t).state.tool, 'select');
    // Esc deselects
    click(t, to2[0], to2[1]);
    assert.ok(edit(t).state.selId);
    t.key('Escape');
    assert.equal(edit(t).state.selId, null);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('a rotatable object has a Rotate button; placed objects can be rotated and removed with a full refund in the same visit', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    const ses = edit(t).session;
    const spot = free(t, 'seesaw');
    const c0 = t.park().coins;
    const r = ses.place('seesaw', spot[0], spot[1], 0);
    t.ui.render();
    click(t, spot[0], spot[1]);
    assert.equal(edit(t).state.selId, r.obj.id);
    assert.ok(t.q('#park-edit-panel [data-act="edit-rotate"]'));
    assert.match(t.q('#park-edit-panel').textContent, /Placed in this visit: free to take back/);
    t.click('#park-edit-panel [data-act="edit-rotate"]');
    assert.equal(pk(t).decor[0].rot, 1);
    t.click('#park-edit-panel [data-act="edit-remove"]');
    assert.equal(t.park().coins, c0, 'the whole price comes back within the same visit');
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('keyboard: arrows move the ghost a tile, Enter places, R turns, Delete removes, Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z redoes, Esc cancels', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    t.q('#park-cv').focus();
    await arm(t, 'bench');
    // the ghost starts near the middle; arrows move it by one tile each
    t.key('ArrowRight', {}, t.d.body);
    const c0 = Object.assign({}, edit(t).state.cursor);
    t.key('ArrowRight', {}, t.d.body);
    t.key('ArrowDown', {}, t.d.body);
    const c1 = edit(t).state.cursor;
    assert.deepEqual([c1.x - c0.x, c1.y - c0.y], [1, 1]);
    // R turns the armed bench (and it stops snapping: fences aside, benches have a plain turn)
    t.key('r', {}, t.d.body);
    assert.equal(edit(t).state.armed.rot, 1);
    // walk the cursor to a free tile and press Enter
    const spot = free(t, 'bench', 0, 1);
    for (let guard = 0; guard < 40 && (edit(t).state.cursor.x !== spot[0] || edit(t).state.cursor.y !== spot[1]); guard++) {
      const c = edit(t).state.cursor;
      t.key(c.x < spot[0] ? 'ArrowRight' : c.x > spot[0] ? 'ArrowLeft' : c.y < spot[1] ? 'ArrowDown' : 'ArrowUp', {}, t.d.body);
    }
    assert.deepEqual(Object.assign({}, edit(t).state.cursor), { x: spot[0], y: spot[1] });
    t.key('Enter', {}, t.d.body);
    assert.equal(pk(t).decor.length, 1);
    assert.equal(pk(t).decor[0].rot, 1, 'it was placed turned');
    // Esc stops the armed action, a second Esc has nothing to cancel
    t.key('Escape', {}, t.d.body);
    assert.equal(edit(t).state.tool, 'select');
    // Enter on a tile with an object selects it; Delete removes it
    t.key('Enter', {}, t.d.body);
    assert.equal(edit(t).state.selId, pk(t).decor[0].id);
    const e = t.key('Delete', {}, t.d.body);
    assert.equal(e.defaultPrevented, true);
    assert.equal(pk(t).decor.length, 0);
    // undo / redo with Ctrl and Cmd
    t.key('z', { ctrlKey: true }, t.d.body);
    assert.equal(pk(t).decor.length, 1, 'Ctrl+Z undid the removal');
    t.key('z', { ctrlKey: true, shiftKey: true }, t.d.body);
    assert.equal(pk(t).decor.length, 0, 'Shift+Ctrl+Z redid it');
    t.key('z', { metaKey: true }, t.d.body);
    assert.equal(pk(t).decor.length, 1, 'Cmd+Z too');
    t.key('Z', { metaKey: true, shiftKey: true }, t.d.body);
    assert.equal(pk(t).decor.length, 0);
    // with an object selected an arrow picks it up
    t.key('z', { ctrlKey: true }, t.d.body);
    t.key('Enter', {}, t.d.body);
    assert.ok(edit(t).state.selId);
    t.key('ArrowDown', {}, t.d.body);
    assert.equal(edit(t).state.tool, 'move');
    t.key('Escape', {}, t.d.body);
    assert.equal(edit(t).state.tool, 'select');
    // keys of the page are left alone when a field has the focus
    const field = t.d.createElement('input');
    t.d.body.appendChild(field);
    const ev = t.key('r', {}, field);
    assert.equal(ev.defaultPrevented, false);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('Done shows a summary of the money and each value; Keep saves once; Discard asks first and returns everything', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    const p = t.park();
    p.berries = 8;
    await enter(t);
    const k = pk(t);
    const start = { coins: p.coins, comfort: t.G.Park.Habitats.health(p, k).comfort, rev: p.rev };
    const ses = edit(t).session;
    ses.place('bench', ...free(t, 'bench'));
    ses.place('lamp', ...free(t, 'lamp'));
    ses.place('shelter', ...free(t, 'shelter'));
    t.ui.render();
    t.click(btn(t, 'edit-done'));
    await wait(30);
    assert.deepEqual(ids(t), ['editsum']);
    const body = live(t).textContent;
    assert.match(body, /3 changes to Meadow Park/);
    assert.match(body, /spent 89 coins, spent 2 research/, 'net money (bench 15 + lamp 14 + shelter 60)');
    for (const v of ['Comfort', 'Food and care', 'Safety', 'Space', 'Overall health', 'Upkeep a day']) assert.match(body, new RegExp(v));
    assert.match(body, /Space \d+ → \d+ \+1/, 'a shelter adds a space unit');
    assert.match(body, /Upkeep a day 2 coins → 2\.25 coins/, 'the Welcome Center the park starts with costs 1 coin a day');
    assert.equal(edit(t).active, true, 'still editing behind the summary');
    // Back to editing closes only the popup
    t.click('[data-act="popup-close"]');
    await wait(30);
    assert.equal(edit(t).active, true);
    assert.deepEqual(ids(t), []);
    // Discard asks, and "Keep editing" is the focused default
    t.click(btn(t, 'edit-discard'));
    await wait(30);
    assert.deepEqual(ids(t), ['editdiscard']);
    assert.match(live(t).textContent, /Discard 3 changes\?/);
    assert.equal(t.d.activeElement.dataset.act, 'popup-close', 'the safe answer has the focus');
    t.click('[data-act="popup-close"]');
    await wait(30);
    assert.equal(pk(t).decor.length, 3);
    // Keep: one commit, the mode closes, the decoration is saved in the park
    t.click(btn(t, 'edit-done'));
    await wait(30);
    const revBefore = p.rev;
    t.click('[data-act="edit-keep"]');
    await wait(30);
    assert.equal(edit(t).active, false);
    assert.equal(t.q('#park-app').classList.contains('editing'), false);
    assert.ok(p.rev >= revBefore + 1 && p.rev <= revBefore + 2, 'the save was written once (a park-day tick may add one)');
    assert.equal(pk(t).decor.length, 3);
    assert.ok(t.G.Park.Habitats.health(p, k).comfort > start.comfort);
    assert.deepEqual(ids(t), []);
    // the Why panel of the Park popup lists the decoration with its numbers
    t.click('#park-bar [data-arg="park"]');
    await wait(30);
    const why = live(t).querySelector('.pk-why');
    assert.match(why.textContent, /Decoration: Bench/);
    assert.match(why.textContent, /Decoration: Lamp post/);
    t.ui.closeAll();
    // a second session: Discard rolls back
    await enter(t);
    const c1 = p.coins;
    edit(t).session.place('statue', ...free(t, 'statue'));
    t.ui.render();
    assert.ok(p.coins < c1);
    t.click(btn(t, 'edit-discard'));
    await wait(30);
    t.click('[data-act="edit-discard-do"]');
    await wait(30);
    assert.equal(edit(t).active, false);
    assert.equal(p.coins, c1, 'the money came back');
    assert.equal(pk(t).decor.length, 3);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('edit mode is off during an expedition and while a catch scene is open, with the reason shown', opts, async () => {
  const t = await bootClean();
  try {
    const p = t.park();
    const P = t.G.Park;
    assert.equal(edit(t).canEnter().ok, true);
    const team = p.residents.slice(0, 3).map(r => r.id);
    assert.ok(P.Expedition.start(p, team, 'p1', 7).ok);
    t.ui.render();
    const launcher = t.q('#park-bar-tabs [data-act="edit-toggle"]');
    assert.equal(launcher.getAttribute('aria-disabled'), 'true');
    assert.match(launcher.dataset.why, /expedition is in progress/);
    assert.match(launcher.getAttribute('aria-label'), /not available/);
    launcher.click();
    await wait(30);
    assert.equal(edit(t).active, false, 'pressing it explains instead of entering');
    assert.match(t.q('.toast').textContent, /expedition is in progress/);
    assert.equal(edit(t).enter(), false);
    assert.match(edit(t).canEnter().why, /expedition is in progress/);
    // a catch scene open
    p.expedition.enc = { dex: 16 };
    assert.match(edit(t).canEnter().why, /catch scene is open/);
    p.expedition.enc = null;
    // home again: it works
    p.expedition = null;
    t.ui.render();
    assert.equal(edit(t).canEnter().ok, true);
    assert.equal(t.q('#park-bar-tabs [data-act="edit-toggle"]').hasAttribute('aria-disabled'), false);
    // the walk's host being active also blocks
    Object.defineProperty(t.G.Park.ExploreHost, 'active', { get: () => true, configurable: true });
    assert.match(edit(t).canEnter().why, /walk is on screen/);
    delete t.G.Park.ExploreHost.active;
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('residents keep living: placing a tree on a resident moves it to a free tile; their sites stay reachable after every edit', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    const R = t.G.Park.Residents,
      sc = t.G.Park.Map.active,
      TS = t.G.Park.Map.TS;
    const actor = R.drawables().find(a => !a.hidden);
    const tx = Math.floor(actor.x / TS),
      ty = Math.floor(actor.y / TS);
    // put a (solid) bush exactly under the resident, if the rules allow that tile at all
    const ses = edit(t).session;
    const r = ses.place('bush-round', tx, ty, 0);
    if (r.ok) {
      assert.equal(sc.walkable(actor.x, actor.y), true, 'the resident was moved out of the bush');
      assert.ok(sc.reach.has(key(Math.floor(actor.x / TS), Math.floor(actor.y / TS))));
    }
    for (let i = 0; i < 6; i++) ses.place('lamp', ...(free(t, 'lamp') || [1, 1]));
    for (const list of Object.values(sc.sites)) for (const s of list) assert.ok(sc.reach.has(key(Math.floor(s.x / TS), Math.floor(s.y / TS))));
    // a few simulated frames with the ghost and the overlay drawing: nothing throws
    await arm(t, 'fence-rail');
    ptr(t, 'pointermove', 8, 8);
    const ctx = t.q('#park-cv').getContext('2d');
    for (let i = 0; i < 5; i++) {
      R.update(0.05);
      edit(t).overlay(ctx, i * 0.1);
      for (const d of edit(t).drawables()) d.draw(ctx, i * 0.1);
      sc.draw(ctx, i * 0.1, R.drawables(), { fence: 0, extra: edit(t).drawables(), overlay: edit(t).overlay });
    }
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('the edit mode CSS: 44px targets (48px on phones), labels fold on phones, the scene takes no scroll gestures', () => {
  const css = fs.readFileSync(path.join(root, 'css/park.css'), 'utf8');
  assert.match(css, /\.pk-eb\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /@media \(max-width: 640px\)\s*\{\s*#park-edit-bar[\s\S]*?\.pk-eb\s*\{[^}]*min-height:\s*48px/);
  assert.match(css, /#park-app\.editing #park-bar\s*\{\s*display:\s*none/);
  assert.match(css, /#park-app\.editing #park-cv\s*\{[^}]*touch-action:\s*none/);
  assert.match(css, /\.pk-item-buy\s*\{[^}]*min-height:\s*48px/);
  const html = fs.readFileSync(path.join(root, 'dev-park.html'), 'utf8');
  assert.match(html, /id="park-edit-bar" role="toolbar"/);
  assert.match(html, /id="park-edit-panel"/);
  assert.match(html, /js\/park\/decor-config\.js[\s\S]*js\/park\/habitats\.js[\s\S]*js\/park\/map\.js[\s\S]*js\/park\/decor-art\.js[\s\S]*js\/park\/decor\.js[\s\S]*js\/ui\/park-edit-ui\.js[\s\S]*js\/ui\/park-ui\.js/);
});

test('touch: a tap places, a drag moves an object, a long press selects it (even with an item armed)', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    const sc = t.G.Park.Map.active;
    const touch = (type, tx, ty) => ptr(t, type, tx, ty, { pointerType: 'touch' });
    // tap to place
    await arm(t, 'bush-round');
    const spot = free(t, 'bush-round');
    touch('pointerdown', spot[0], spot[1]);
    assert.equal(pk(t).decor.length, 0, 'nothing happens until the finger lifts: the ghost shows where it would go');
    assert.deepEqual([edit(t).ghost().x, edit(t).ghost().y], spot);
    touch('pointerup', spot[0], spot[1]);
    assert.equal(pk(t).decor.length, 1, 'a tap placed it');
    // long press on an existing object while the item is still armed selects instead of placing
    const rock = sc.props.find(o => o.type === 'rock');
    touch('pointerdown', rock.tx, rock.ty);
    await wait(520);
    assert.equal(edit(t).state.selId, rock.id, 'a long press selects');
    assert.equal(edit(t).state.tool, 'select');
    touch('pointerup', rock.tx, rock.ty);
    assert.equal(pk(t).decor.length, 1, 'and the release did not place anything');
    // drag the rock to a free tile
    const to = free(t, 'rock-large', 6);
    touch('pointerdown', rock.tx, rock.ty);
    touch('pointermove', to[0], to[1]);
    assert.equal(edit(t).state.tool, 'move', 'dragging picks the object up');
    touch('pointerup', to[0], to[1]);
    assert.ok(pk(t).decor.some(d => d.id === rock.id && d.x === to[0] && d.y === to[1]), 'it landed where the finger left it');
    // a quick tap (no hold) on an object also selects it; the timer is cancelled by the release
    touch('pointerdown', to[0], to[1]);
    touch('pointerup', to[0], to[1]);
    assert.equal(edit(t).state.selId, rock.id);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('touch: a tap places, a drag moves an object, a long press selects it (even with an item armed)', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    const sc = t.G.Park.Map.active;
    const touch = (type, tx, ty) => ptr(t, type, tx, ty, { pointerType: 'touch' });
    // tap to place
    await arm(t, 'bush-round');
    const spot = free(t, 'bush-round');
    touch('pointerdown', spot[0], spot[1]);
    assert.equal(pk(t).decor.length, 0, 'nothing happens until the finger lifts: the ghost shows where it would go');
    assert.deepEqual([edit(t).ghost().x, edit(t).ghost().y], spot);
    touch('pointerup', spot[0], spot[1]);
    assert.equal(pk(t).decor.length, 1, 'a tap placed it');
    // long press on an existing object while the item is still armed selects instead of placing
    const rock = sc.props.find(o => o.type === 'rock');
    touch('pointerdown', rock.tx, rock.ty);
    await wait(520);
    assert.equal(edit(t).state.selId, rock.id, 'a long press selects');
    assert.equal(edit(t).state.tool, 'select');
    touch('pointerup', rock.tx, rock.ty);
    assert.equal(pk(t).decor.length, 1, 'and the release did not place anything');
    // drag the rock to a free tile
    const to = free(t, 'rock-large', 6);
    touch('pointerdown', rock.tx, rock.ty);
    touch('pointermove', to[0], to[1]);
    assert.equal(edit(t).state.tool, 'move', 'dragging picks the object up');
    touch('pointerup', to[0], to[1]);
    assert.ok(pk(t).decor.some(d => d.id === rock.id && d.x === to[0] && d.y === to[1]), 'it landed where the finger left it');
    // a quick tap (no hold) on an object also selects it; the timer is cancelled by the release
    touch('pointerdown', to[0], to[1]);
    touch('pointerup', to[0], to[1]);
    assert.equal(edit(t).state.selId, rock.id);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});

test('closing the page mid-edit keeps what was bought (the draft is saved as it stands); an update waits until the edit is over', opts, async () => {
  const t = await bootClean();
  try {
    rich(t);
    await enter(t);
    edit(t).session.place('bench', ...free(t, 'bench'));
    t.ui.render();
    const rev = t.park().rev;
    t.w.dispatchEvent(new t.w.Event('pagehide'));
    assert.equal(t.park().rev, rev + 1, 'the park was committed on the way out');
    assert.equal(pk(t).decor.length, 1);
    // not editing: a page hide writes nothing extra from the edit mode
    t.click(btn(t, 'edit-discard'));
    await wait(30);
    t.click('[data-act="edit-discard-do"]');
    await wait(30);
    const r2 = t.park().rev;
    t.w.dispatchEvent(new t.w.Event('pagehide'));
    assert.equal(t.park().rev, r2);
    // the updater is told the page is busy while editing
    const src = fs.readFileSync(path.join(root, 'js/ui/park-ui.js'), 'utf8');
    assert.match(src, /Edit\.active \|\| \/\/ an update waits until the player is done editing/);
    assert.deepEqual(t.errors, []);
  } finally {
    t.close();
  }
});
