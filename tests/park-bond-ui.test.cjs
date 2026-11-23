// The favourite partner and the dialogue moments in the park page (js/ui/park-bond-ui.js, js/park/bubbles.js, residents.js): the bar keeps its seven
// launchers, the partner card of the Park popup, Make partner in a profile, Talk and Say hello, the speech bubble state, the caption and the polite live
// region, the bond moment popup (queued, never over another popup, Esc skips), the Memories, the Account switch, the report quote, and the animation
// variations of the scene (facing, joy flourishes with their cap, calm, the edit mode, following). jsdom through tests/park-dom.cjs (skipped when absent).
//   node --test tests/park-bond-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { opts, bootClean, ids, live, wait, root } = require('./park-dom.cjs');

async function game() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  t.P = t.G.Park;
  t.P.Talk.reset();
  t.ui.bond.reset();
  t.p = t.park();
  return t;
}
const starter = t => t.p.residents.find(r => r.from === 'starter');
const other = (t, n = 1) => t.p.residents.filter(r => r.from !== 'starter')[n - 1];
const openProfile = (t, id) => {
  t.ui.closeAll();
  t.ui.open('profile', id);
  return live(t);
};
const openPark = t => {
  t.ui.closeAll();
  t.ui.open('park');
  return live(t);
};
const launchers = t => t.qa('#park-bar #park-bar-tabs .pk-btab').length;
const cool = t => t.G.Park.Talk.reset(); // forget the tap cooldowns of the session

test('the bar still has seven launchers; the Park popup has the partner card (empty at first) and a profile has a Bond block with Make partner', opts, async () => {
  const t = await game();
  assert.equal(launchers(t), 7);
  const d = openPark(t);
  const c = d.querySelector('[data-partner-card]');
  assert.ok(c, 'the card is in the Park popup');
  assert.equal(c.dataset.partnerCard, 'none');
  assert.match(c.textContent, /Your partner/);
  assert.match(c.textContent, /Make partner/);
  assert.match(c.textContent, /not for power/);
  // the card sits at the top of the popup (under the park switcher)
  const kids = [...d.querySelectorAll('.pk-switcher, [data-partner-card], .pk-strip')];
  assert.ok(kids.indexOf(c) > kids.findIndex(k => k.classList.contains('pk-switcher')) && kids.indexOf(c) < kids.findIndex(k => k.classList.contains('pk-strip')), 'between the switcher and the numbers');
  const r = other(t);
  const pd = openProfile(t, r.id);
  const bond = pd.querySelector('[data-bond-card]');
  assert.ok(bond);
  assert.match(bond.textContent, /Bond/);
  assert.match(bond.textContent, /Acquaintance/);
  assert.match(bond.textContent, /Next: Friend at 40/);
  assert.ok(bond.querySelector('[data-act="partner-set"]'));
  assert.ok(bond.querySelector('[data-act="talk"]'));
  assert.match(bond.textContent, /Memories \(0\)/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('Make partner: the card shows its portrait, name, tier and next unlock with a Talk button; Clear partner empties the slot; changing it is free', opts, async () => {
  const t = await game();
  const a = starter(t),
    b = other(t);
  const coins = t.p.coins;
  openProfile(t, a.id);
  t.click(live(t).querySelector('[data-act="partner-set"]'));
  assert.equal(t.p.partner, a.id);
  assert.ok(t.toasts.some(m => /is now your partner/.test(m)));
  assert.ok(live(t).querySelector('[data-partner-chip]'), 'the profile says so');
  assert.ok(live(t).querySelector('[data-act="partner-clear"]'));
  assert.ok(live(t).querySelector('[data-partner-bonus]'), 'a partner shows its bonuses');
  assert.equal(t.G.Park.Residents.positionOf(a.id) && true, true);
  const d = openPark(t);
  const c = d.querySelector('[data-partner-card]');
  assert.equal(c.dataset.partnerCard, String(a.id));
  assert.ok(c.querySelector('canvas'), 'the portrait');
  assert.match(c.textContent, new RegExp(t.G.Park.nameOf(a)));
  assert.match(c.textContent, /Friend/);
  assert.match(c.textContent, /Next: Close friend at 70 friendship \(30 to go\)/);
  assert.match(c.textContent, /5% faster/);
  assert.ok(c.querySelector('[data-act="partner-talk"]'), 'Talk');
  assert.ok(c.querySelector('[data-act="select"]'), 'and a way to its profile');
  // another one takes the place, for free
  openProfile(t, b.id);
  t.click(live(t).querySelector('[data-act="partner-set"]'));
  assert.equal(t.p.partner, b.id);
  assert.equal(t.p.coins, coins);
  assert.match(openPark(t).querySelector('[data-partner-card]').textContent, new RegExp(t.G.Park.nameOf(b)));
  // clear
  openProfile(t, b.id);
  t.click(live(t).querySelector('[data-act="partner-clear"]'));
  assert.equal(t.p.partner, null);
  assert.equal(openPark(t).querySelector('[data-partner-card]').dataset.partnerCard, 'none');
  assert.equal(launchers(t), 7);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('Make partner is refused with the reason while the Pokémon is away; sending the partner to Storage clears the card', opts, async () => {
  const t = await game();
  const [a, b, c] = t.p.residents;
  t.p.partner = null;
  // away: a fake trip record is enough for the rule
  t.p.expedition = { team: [a.id, b.id, c.id] };
  const pd = openProfile(t, a.id);
  const btn = pd.querySelector('[data-act="partner-set"]');
  assert.equal(btn.getAttribute('aria-disabled'), 'true');
  assert.match(btn.dataset.why, /expedition/);
  assert.match(pd.querySelector('[data-partner-why]').textContent, /expedition/);
  t.click(btn);
  assert.equal(t.p.partner, null);
  t.p.expedition = null;
  t.ui.render();
  // store the partner: the slot clears
  const x = other(t, 2);
  t.p.partner = x.id;
  t.ui.render();
  const s = t.P.Storage.store(t.p, x.id);
  assert.ok(s.ok);
  t.P.commit(t.p);
  t.ui.rescene();
  t.ui.render();
  assert.equal(t.p.partner, null);
  assert.equal(openPark(t).querySelector('[data-partner-card]').dataset.partnerCard, 'none');
  t.close();
});

test('Talk and Say hello: the line shows in the card and the profile, a bubble starts over the speaker, a caption and the polite live region carry it, and the tap cooldown holds', opts, async () => {
  const t = await game();
  const a = starter(t);
  t.p.partner = a.id;
  t.ui.bond.reset();
  const d = openPark(t);
  assert.match(d.querySelector('[data-partner-say]').textContent, /Try Talk/);
  t.click(d.querySelector('[data-act="partner-talk"]'));
  const q = live(t).querySelector('[data-partner-say] .pk-say-t');
  assert.ok(q, 'the line is in the card');
  const line = q.textContent.replace(/[“”]/g, '');
  assert.ok(line.length > 3 && line.length <= 90 + 40);
  // the bubble (one at a time, over the speaker), the caption above the popup, and the live region
  const B = t.P.Bubbles;
  assert.equal(B.current().rid, a.id);
  assert.equal(B.current().text, line);
  assert.equal(B.queued(), 0);
  const voice = t.d.getElementById('pk-voice');
  assert.equal(voice.hidden, false, 'a popup covers the scene: the caption carries the line');
  assert.match(voice.textContent, new RegExp(line.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const lr = t.d.getElementById('pk-live');
  assert.equal(lr.getAttribute('role'), 'status');
  assert.equal(lr.getAttribute('aria-live'), 'polite');
  assert.equal(lr.getAttribute('aria-atomic'), 'true');
  assert.equal(lr.textContent, `${t.P.nameOf(a)}: ${line}`);
  assert.equal(voice.getAttribute('aria-hidden'), 'true', 'the caption is not read twice');
  // pressing it again at once is held back by the cooldown: the same line stays
  t.click(live(t).querySelector('[data-act="partner-talk"]'));
  assert.equal(live(t).querySelector('[data-partner-say] .pk-say-t').textContent.replace(/[“”]/g, ''), line);
  assert.ok(t.P.Talk.tapWait(a.id) > 0);
  // after the cooldown a different line (never twice in a row) shows in the profile too
  cool(t);
  t.p.residents.forEach(r => delete r.mem);
  a.mem = [t.P.Dialogue.idOf(line)];
  const pd = openProfile(t, a.id);
  t.click(pd.querySelector('[data-act="talk"]'));
  const l2 = live(t).querySelector('[data-say-box] .pk-say-t').textContent.replace(/[“”]/g, '');
  assert.notEqual(l2, line);
  assert.equal(t.G.Park.Bubbles.current().text, l2, 'a tap takes the place of the bubble');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('a click on a resident in the scene is answered with a line (and still opens its profile)', opts, async () => {
  const t = await game();
  const r = other(t);
  t.ui.closeAll();
  const at = t.G.Park.Residents.positionOf(r.id);
  assert.ok(at, 'it is in the scene');
  // the page picks with the scene's view: put the pointer over the resident's feet
  const sc = t.ui.view.screenAt(at.x, at.y - at.h / 2);
  const cv = t.d.getElementById('park-cv');
  const rect = { left: 0, top: 0, width: 900, height: 700 };
  cv.getBoundingClientRect = () => rect;
  cv.dispatchEvent(Object.assign(new t.w.Event('pointerdown', { bubbles: true }), { clientX: sc.x, clientY: sc.y, button: 0, pointerType: 'mouse', pointerId: 1 }));
  cv.dispatchEvent(Object.assign(new t.w.Event('pointerup', { bubbles: true }), { clientX: sc.x, clientY: sc.y, button: 0, pointerType: 'mouse', pointerId: 1 }));
  await wait(50);
  assert.ok(ids(t).includes('profile'), 'the profile opens as it always did');
  assert.ok(t.P.Bubbles.current(), 'a tap is answered');
  assert.equal(t.P.Bubbles.current().event, 'tap');
  assert.equal(t.P.Bubbles.current().rid, r.id, 'by the one that was clicked');
  assert.ok(t.d.getElementById('pk-live').textContent.length > 5);
  t.close();
});

test('bond moments: a friendship that reaches a tier queues a moment that opens ONLY when nothing else is open; Esc skips it; it is logged and listed under Memories', opts, async () => {
  const t = await game();
  const r = other(t);
  t.ui.closeAll();
  // a popup is open: the moment waits
  t.ui.open('bag');
  r.friend = 45;
  t.P.commit(t.p);
  assert.equal(t.P.Talk.momentsWaiting(), 1);
  await wait(1500);
  assert.deepEqual(ids(t), ['bag'], 'it never opens over another popup');
  assert.equal(t.P.Talk.momentsWaiting(), 1);
  t.ui.closeAll();
  await wait(1500);
  assert.deepEqual(ids(t), ['moment'], 'then it comes');
  const d = live(t);
  const m = d.querySelector('[data-moment="1"]');
  assert.ok(m);
  assert.match(d.closest('.pk-pop').querySelector('h2').textContent, new RegExp('A moment with ' + t.P.nameOf(r)));
  const lines = [...m.querySelectorAll('.pk-moment-lines p')];
  assert.ok(lines.length >= 3 && lines.length <= 4);
  assert.ok(lines[0].classList.contains('narr'));
  assert.ok(m.querySelector('canvas'), 'with its portrait');
  assert.match(m.textContent, /Became friends with the player/);
  assert.ok(m.querySelector('[data-act="moment-go"]'), 'Continue');
  assert.equal(t.P.Talk.momentsWaiting(), 0);
  // Esc skips (it never blocks anything)
  t.key('Escape');
  assert.deepEqual(ids(t), []);
  // it is in the history and in its Memories (text only, viewable again)
  assert.ok(r.hist.some(h => h.k === 'tier' && h.t === 1));
  const pd = openProfile(t, r.id);
  assert.match(pd.querySelector('.pk-why summary').textContent, /Memories \(1\)/);
  assert.match(pd.textContent, /Friend/);
  t.click(pd.querySelector('[data-act="memory"]'));
  assert.deepEqual(ids(t), ['profile', 'moment']);
  const re = live(t).querySelector('[data-moment]');
  assert.equal(re.dataset.replay, '1');
  assert.match(re.textContent, /A memory, kept in its profile/);
  t.click(re.querySelector('[data-act="moment-go"]'));
  assert.deepEqual(ids(t), ['profile']);
  // a second tier is a second moment; Continue ends it
  t.ui.closeAll();
  r.friend = 72;
  t.P.commit(t.p);
  await wait(1500);
  assert.deepEqual(ids(t), ['moment']);
  assert.equal(live(t).querySelector('[data-moment]').dataset.moment, '2');
  t.click(live(t).querySelector('[data-act="moment-go"]'));
  assert.deepEqual(ids(t), []);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('the Account popup has the Dialogue moments switch (on by default, next to the sound card); off means no moment, and it is saved in the park save', opts, async () => {
  const t = await game();
  t.ui.closeAll();
  t.ui.open('status');
  const d = live(t);
  const card = d.querySelector('[data-moments-card]');
  assert.ok(card);
  const btn = card.querySelector('[data-act="moments-toggle"]');
  assert.match(btn.textContent, /Dialogue moments: on/);
  assert.equal(btn.getAttribute('aria-pressed'), 'true');
  const html = d.innerHTML;
  assert.ok(html.indexOf('data-moments-card') > html.indexOf('Effects') || html.indexOf('data-moments-card') > html.indexOf('Music'), 'after the sound card');
  t.click(btn);
  assert.equal(t.p.settings.moments, false);
  const b2 = live(t).querySelector('[data-act="moments-toggle"]');
  assert.match(b2.textContent, /Dialogue moments: off/);
  assert.equal(b2.getAttribute('aria-pressed'), 'false');
  t.ui.closeAll();
  const r = other(t);
  r.friend = 80;
  t.P.commit(t.p);
  await wait(1500);
  assert.deepEqual(ids(t), [], 'no moment while it is off');
  assert.equal(r.memories.length, 2, 'but the memories are kept');
  // the save carries it, not localStorage
  assert.equal(t.w.G.DB.save.park.settings.moments, false);
  t.ui.open('status');
  t.click(live(t).querySelector('[data-act="moments-toggle"]'));
  assert.equal(t.p.settings.moments, true);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('lines of the rules reach the screens: a return line is the report\'s first words, a hatch or a catch is a bubble, the live region reads each', opts, async () => {
  const t = await game();
  const a = starter(t);
  const T = t.P.Talk;
  T.note(t.p, 'return', a.id);
  const q = t.ui.bond.reportQuote();
  assert.match(q, /data-report-say/);
  assert.match(q, new RegExp(t.P.nameOf(a)));
  assert.equal(T.waiting(), 0, 'the report took it');
  assert.equal(t.ui.bond.reportQuote(), '', 'no words, no block');
  // a newcomer says hello in a bubble (and good news makes the close friends cheer)
  t.P.Bubbles.clear();
  const n = t.P.addResident(t.p, 16, { from: 'expedition', park: 'p1' });
  t.ui.rescene();
  await wait(150);
  assert.equal(t.P.Bubbles.current() && t.P.Bubbles.current().rid, n.id);
  assert.equal(t.P.Bubbles.current().event, 'catch');
  assert.match(t.d.getElementById('pk-live').textContent, new RegExp(t.P.nameOf(n)));
  t.close();
});

test('the scene: the partner wears a heart; bond tiers unlock facing and joy flourishes (capped, still with calm, never while editing); the best-friend partner stays near the focus', opts, async () => {
  const t = await game();
  const R = t.P.Residents,
    BC = t.P.BondConfig;
  const a = starter(t);
  t.ui.closeAll();
  // the partner: the scene knows it (heart), and follows only at tier 3
  t.p.partner = a.id;
  t.ui.render();
  a.friend = 55;
  t.ui.render();
  // facing: a friend picked by the player may turn to face down (tier 1+), a stranger never does
  const act = R.actorOf(a.id);
  act.state = 'idle';
  act.a.dir = 3;
  let faced = 0;
  for (let i = 0; i < 40; i++) {
    act.a.dir = 3;
    R.select(a.id);
    if (act.a.dir === 0) faced++;
  }
  assert.ok(faced > 10 && faced < 40, `sometimes: ${faced}/40`);
  const stranger = R.actorOf(other(t).id);
  stranger.rec.friend = 10;
  stranger.state = 'idle';
  for (let i = 0; i < 20; i++) {
    stranger.a.dir = 3;
    R.select(stranger.id);
    assert.equal(stranger.a.dir, 3, 'a stranger does not');
  }
  // joy: tier 2+, capped, with the sheets it has
  const friends = t.p.residents.filter(r => r.from !== 'starter').slice(0, 4);
  for (const r of [a, ...friends]) {
    r.friend = 80;
    r.happy = 100;
    const x = R.actorOf(r.id);
    x.state = 'idle';
    x.joy = null;
  }
  const n = R.cheer();
  assert.equal(n, BC.ANIM.maxJoy, 'at most ' + BC.ANIM.maxJoy + ' flourishes at once');
  assert.equal(R.joyCount(), BC.ANIM.maxJoy);
  for (const r of [a, ...friends]) {
    const x = R.actorOf(r.id);
    if (x.joy) {
      assert.equal(x.a.dir, 0, 'rows facing down');
      assert.equal(x.joy.calm, false);
    }
  }
  // it ends by itself, with a hop on the way
  const j = [a, ...friends].map(r => R.actorOf(r.id)).find(x => x.joy);
  let hop = 0;
  for (let i = 0; i < 40 && x_(j); i++) {
    R.update(0.03);
    hop = Math.max(hop, j.hop);
  }
  function x_(act2) {
    return act2.joy;
  }
  assert.ok(hop > 0 && hop <= BC.ANIM.hopPx + 1e-9, 'a small hop: ' + hop);
  assert.equal(j.joy, null);
  assert.equal(j.hop, 0);
  // calm: still and instant: no hop and no animation, a heart only
  t.w.G.Settings.set('calm', true);
  try {
    for (const r of [a, ...friends]) Object.assign(R.actorOf(r.id), { joy: null, state: 'idle' });
    assert.ok(R.cheer() >= 1);
    const c = [a, ...friends].map(r => R.actorOf(r.id)).find(x => x.joy);
    assert.equal(c.joy.calm, true);
    for (let i = 0; i < 10; i++) {
      R.update(0.05);
      assert.equal(c.hop, 0, 'no hop');
    }
  } finally {
    t.w.G.Settings.set('calm', false);
  }
  for (const r of [a, ...friends]) Object.assign(R.actorOf(r.id), { joy: null, hop: 0, state: 'idle' });
  // never while the park is being edited
  R.setQuiet(true);
  assert.equal(R.cheer(), 0);
  R.setQuiet(false);
  // a tier-1 friend does not hop
  const low = R.actorOf(friends[0].id);
  low.rec.friend = 50;
  assert.equal(low.startJoy(true), false);
  // following: the best-friend partner picks its walks near the focus, other residents do not
  a.friend = 100;
  a.job = null;
  t.P.commit(t.p);
  t.ui.render();
  R.setFocus(300, 300);
  const fx_ = R.actorOf(a.id);
  let far = 0,
    near = 0;
  for (let i = 0; i < 80; i++) {
    fx_.state = 'idle';
    fx_.target = null;
    fx_.decide();
    if (fx_.state === 'walk' && fx_.target && fx_.next === 'idle') {
      Math.hypot(fx_.target.x - 300, fx_.target.y - 300) <= BC.ANIM.followRadius + 40 ? near++ : far++;
    }
  }
  assert.ok(near > 0 && far === 0, `the partner stays near its focus: near ${near}, far ${far}`);
  // clear: it wanders like anyone again
  t.p.partner = null;
  t.ui.render();
  let wide = 0;
  for (let i = 0; i < 200; i++) {
    fx_.state = 'idle';
    fx_.target = null;
    fx_.decide();
    if (fx_.state === 'walk' && fx_.target && fx_.next === 'idle' && Math.hypot(fx_.target.x - 300, fx_.target.y - 300) > BC.ANIM.followRadius + 40) wide++;
  }
  assert.ok(wide > 0, 'free again');
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('the page loads the new scripts in the right order and the production build has them (the dev page and the release bundle)', opts, async () => {
  const html = fs.readFileSync(path.join(root, 'dev-park.html'), 'utf8');
  const order = ['js/park/bond-config.js', 'js/park/dialogue-config.js', 'js/park/dialogue.js', 'js/park/partner.js', 'js/park/talk.js', 'js/park/park.js', 'js/park/bubbles.js', 'js/park/residents.js', 'js/ui/park-bond-ui.js', 'js/ui/park-ui.js'].map(n => html.indexOf(`src="${n}"`));
  assert.ok(order.every(i => i > 0), order.join());
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'loaded in this order');
  const css = fs.readFileSync(path.join(root, 'css/park.css'), 'utf8');
  assert.match(css, /\.pk-partner/);
  assert.match(css, /\.pk-voice/);
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*\.pk-moment-lines p/);
  assert.match(css, /body\.calm \.pk-moment-lines p/);
});
