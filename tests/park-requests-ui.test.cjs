// The visitor board in the park page (js/ui/park-requests-ui.js): the Visitors card of the Park popup, the stacked popup, claiming, rerolling,
// the alert badge, the seven launchers of the bar, keyboard and outside clicks. jsdom through tests/park-dom.cjs (skipped when it is absent).
//   node --test tests/park-requests-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, bootClean, ids, live, backdrop, alerts, press } = require('./park-dom.cjs');

/** A clean park game with the toasts collected; the Welcome Center is built when `welcome` is true. */
async function game(welcome = true, rank = 3) {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  const p = t.park();
  p.rep = t.G.Park.Economy.RANKS[rank - 1][0];
  p.coins = 1000;
  if (welcome) {
    if (!p.parks[0].buildings.includes('welcome')) assert.ok(t.G.Park.Habitats.build(p, p.parks[0], 'welcome').ok);
    t.G.Park.Requests.collect(p);
  } else p.parks[0].buildings = p.parks[0].buildings.filter(b => b !== 'welcome'); // a new game inherits one (design 10.2): this is the bare park
  t.ui.render();
  return t;
}
const board = t => t.park().parks[0].board;
const rows = t => t.qa('[data-card="visitors"] .pk-req, [data-card="visitors-popup"] .pk-req');
const openPark = t => t.click('#park-bar [data-arg="park"]');
const launchers = t => t.qa('#park-bar #park-bar-tabs .pk-btab').length;

test('the bar keeps seven launchers (six popups and Edit): the board adds none', opts, async () => {
  const t = await game();
  assert.equal(launchers(t), 7);
  assert.deepEqual(t.qa('#park-bar-tabs .pk-btab').map(b => b.dataset.arg || b.dataset.act), ['park', 'residents', 'expedition', 'evolve', 'pokedex', 'bag', 'edit-toggle']);
});

test('the Park popup has a Visitors card: locked with the way to the Welcome Center until it is built, then the board with progress bars', opts, async () => {
  const t = await game(false);
  openPark(t);
  const card = t.q('[data-card="visitors"]');
  assert.ok(card, 'the card is there');
  assert.match(card.textContent, /Welcome Center/);
  assert.match(card.textContent, /80 coins/);
  assert.equal(card.querySelectorAll('.pk-req').length, 0);
  assert.ok(card.querySelector('[data-arg="land"]'), 'a way to Land and buildings');
  // build it: the next look makes the board
  const p = t.park();
  assert.ok(t.G.Park.Habitats.build(p, p.parks[0], 'welcome').ok);
  t.G.Park.Requests.collect(p);
  t.ui.render();
  const now = t.q('[data-card="visitors"]');
  const list = now.querySelectorAll('.pk-req');
  assert.equal(list.length, board(t).slots.length);
  assert.ok(list.length >= 2 && list.length <= 3, 'rank 3: up to three requests');
  for (const li of list) {
    assert.ok(li.querySelector('[role="progressbar"]'), 'a progress bar');
    assert.ok(li.querySelector('[aria-valuenow]'));
    assert.match(li.querySelector('[data-req-state]').textContent, /In progress/);
    assert.equal(li.querySelector('[data-act="req-claim"]').disabled, true, 'nothing to claim yet');
    assert.equal(li.querySelector('[data-act="req-reroll"]').disabled, false);
    assert.match(li.querySelector('[data-act="req-reroll"]').textContent, /free/);
    assert.match(li.textContent, /Reward: \d+ coins/);
  }
  assert.ok(now.querySelector('[data-act="push"][data-arg="requests"]'), 'the way to the stacked popup');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the alert badge says "visitors waiting" until the board is looked at, and "request ready to claim" when one is done; it opens the popup', opts, async () => {
  const t = await game();
  assert.ok(alerts(t).includes('requests'));
  const a = () => t.q('#park-bar [data-alert="requests"]');
  assert.match(a().textContent, /visitors waiting/);
  assert.equal(launchers(t), 7);
  openPark(t); // looking at the card is looking at the board
  t.ui.closeAll();
  t.ui.render();
  assert.ok(!alerts(t).includes('requests'), 'looked at: nothing waits');
  // a request is done: the badge says so, whatever was seen
  board(t).slots[0].done = 1;
  t.ui.render();
  assert.match(a().textContent, /request ready to claim/);
  assert.equal(a().querySelector('b').textContent, '1');
  assert.match(a().getAttribute('aria-label'), /ready to claim/);
  assert.match(t.q('#park-bar [data-arg="park"]').getAttribute('aria-label'), /1 visitor request is ready to claim/);
  assert.equal(t.q('#park-bar [data-arg="park"] .pk-count').textContent, '1', 'the Park launcher carries a count');
  t.click(a());
  assert.deepEqual(ids(t), ['requests']);
  assert.match(live(t).querySelector('h2').textContent, /Visitor requests/);
  assert.equal(t.qa('[data-card="visitors-popup"] .pk-req').length, board(t).slots.length);
  assert.match(t.q('[data-card="visitors-popup"] .pk-req-detail').textContent, /\w{6}/, 'the popup explains each request');
  assert.ok(t.q('[data-visitors-info]'));
  assert.ok(t.q('details.pk-why summary').textContent.includes('How requests work'));
});

test('claim: pays once, replaces the request, plays the claim press and the second press pays nothing', opts, async () => {
  const t = await game();
  const p = t.park();
  openPark(t);
  const slot0 = board(t).slots[0];
  slot0.done = 1;
  t.ui.render();
  const li = t.q('[data-card="visitors"] .pk-req[data-req="0"]');
  assert.match(li.querySelector('[data-req-state]').textContent, /Ready to claim/);
  const claim = li.querySelector('[data-act="req-claim"]');
  assert.equal(claim.disabled, false);
  const before = { coins: p.coins, rp: p.rp, rev: p.rev, seed: slot0.seed, done: board(t).done };
  const rw = t.G.Park.Requests.rewardOf(p, slot0, Date.now());
  t.click(claim);
  assert.equal(p.coins, before.coins + rw.coins);
  assert.equal(p.rp, before.rp + rw.rp);
  assert.ok(p.rev > before.rev, 'saved');
  assert.equal(board(t).done, before.done + 1);
  assert.notEqual(board(t).slots[0].seed, before.seed);
  assert.ok(t.toasts.some(m => m.startsWith('Request done: ') && m.includes(`${rw.coins} coins`)), t.toasts.join('|'));
  const again = t.q('[data-card="visitors"] .pk-req[data-req="0"]');
  assert.match(again.querySelector('[data-req-state]').textContent, /In progress/);
  assert.equal(again.querySelector('[data-act="req-claim"]').disabled, true);
  const coins = p.coins;
  t.click(again.querySelector('[data-act="req-claim"]'));
  assert.equal(p.coins, coins, 'a disabled button does nothing');
  assert.ok(!alerts(t).includes('requests') || !/ready/.test(t.q('#park-bar [data-alert="requests"]').textContent));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('reroll: the first is free, the next costs coins, the button says so and is off with the reason when it cannot be used', opts, async () => {
  const t = await game(true, 5);
  const p = t.park();
  openPark(t);
  const btn = i => t.q(`[data-card="visitors"] [data-req="${i}"] [data-act="req-reroll"]`);
  assert.match(btn(0).textContent, /free/);
  const first = board(t).slots[0].seed,
    c0 = p.coins;
  t.click(btn(0));
  assert.notEqual(board(t).slots[0].seed, first);
  assert.equal(p.coins, c0, 'the first one is free');
  assert.ok(t.toasts.some(m => /^New idea: /.test(m)));
  assert.match(btn(1).textContent, /12 coins/);
  t.click(btn(1));
  assert.equal(p.coins, c0 - 12);
  assert.ok(t.toasts.some(m => /^New idea for 12 coins: /.test(m)));
  assert.match(btn(2).textContent, /20 coins/);
  assert.equal(board(t).done, 0, 'a reroll is no completed request');
  p.coins = 5;
  t.ui.render();
  assert.equal(btn(2).disabled, true);
  assert.match(btn(2).title, /costs 20 coins/);
  // a done request is claimed, not rerolled
  board(t).slots[3].done = 1;
  t.ui.render();
  assert.equal(btn(3).disabled, true);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('the popup stacks on Park, closes with Back, Esc and an outside click, and gives the focus back', opts, async () => {
  const t = await game();
  openPark(t);
  const opener = t.q('[data-act="push"][data-arg="requests"]');
  opener.focus();
  t.click(opener);
  assert.deepEqual(ids(t), ['park', 'requests']);
  assert.equal(live(t).getAttribute('aria-modal'), 'true');
  assert.ok(t.q('.pk-back [data-act="popup-close"]'), 'Back closes it: it was opened from Park');
  t.key('Escape');
  assert.deepEqual(ids(t), ['park']);
  assert.equal(t.d.activeElement.dataset.arg, 'requests', 'the focus returns to the button that opened it');
  t.click(opener);
  press(t, backdrop(t));
  backdrop(t).click();
  assert.deepEqual(ids(t), ['park'], 'an outside click closes only the top popup');
  t.click(opener);
  t.click('.pk-back [data-act="popup-close"]');
  assert.deepEqual(ids(t), ['park']);
  // the registry rule: it is a working popup that closes outside
  assert.equal(t.ui.POPUPS.requests.dismissOutside, true);
  // Tab stays inside the live dialog
  t.click(opener);
  const focusable = [...live(t).querySelectorAll('button:not([disabled]), summary')];
  focusable[focusable.length - 1].focus();
  const e = t.key('Tab', {}, focusable[focusable.length - 1]);
  assert.equal(e.defaultPrevented, true);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});

test('a nickname in a request is shown as text, and the card follows another park when the player switches', opts, async () => {
  const t = await game();
  const p = t.park();
  const r = p.residents[1];
  r.friend = 20;
  t.G.Park.setNick(p, r.id, 'Zig & <b>Zag</b>');
  r.nick = '<i>Zig</i> & Zag'; // (a tampered save would not be cleaned: it must still show as text)
  board(t).slots[0] = { tpl: 'friend', seed: 5, params: { rid: r.id, f: 40 }, base: { v: 20 }, rk: 3 };
  openPark(t);
  const li = t.q('[data-card="visitors"] .pk-req[data-req="0"]');
  assert.match(li.querySelector('.pk-req-title').textContent, /friendship 40 with <i>Zig<\/i> & Zag/);
  assert.equal(li.querySelectorAll('script, [onerror]').length, 0);
  // a second park has its own board (locked until its own Welcome Center)
  p.rep = 999;
  p.coins = 9999;
  const f = t.G.Park.unlockPark(p, 'forest', { seed: 3 });
  assert.ok(f.ok);
  t.ui.render();
  t.click(`[data-park="${f.park.id}"]`);
  assert.match(t.q('[data-card="visitors"]').textContent, /needs a Welcome Center/);
  t.click('[data-park="p1"]');
  assert.ok(t.q('[data-card="visitors"] .pk-req'));
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
});
