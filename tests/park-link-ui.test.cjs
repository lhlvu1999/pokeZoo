// DOM tests of the Survivor link in the park page (js/ui/park-link-ui.js): the "Supplies from your runs" card and its alert badge, the
// Invite companion flow (from Residents and from a Pokédex entry), the partner-unlock toast, the shiny star and sprites, the Account card.
// jsdom through tests/park-dom.cjs (skipped when it is absent).
//   node --test tests/park-link-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, bootClean, ids, live, alerts } = require('./park-dom.cjs');

const DAY = 86400000;
/** A park game (guest) with the toasts collected, no popup open, and a link-aware save: the Survivor fields are the guest save's own. */
async function game() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  t.save = t.G.DB.save;
  assert.equal(t.save.park, t.park(), 'the park lives in the same save document as the Survivor fields');
  return t;
}
/** Leaves a delivery as a finished Survivor run would (the real recorder), then lets the page look at the save. */
function run(t, sec = 900, bosses = 4, rifts = 3, at = Date.now()) {
  const r = t.G.Link.recordRun(t.save, { sec, bosses, rifts, counts: true }, at);
  assert.ok(r.ok);
  t.G.ParkLinkUI.recheck();
  t.ui.render();
  return r;
}
const own = (t, ...dex) => dex.forEach(d => (t.save.owned[d] = { at: Date.now(), from: 'gacha' }));
const open = (t, id) => t.click(`#park-bar [data-arg="${id}"]`);

test('supplies: a finished run is paid when the park looks, a badge says so until the card is seen, and the card lists it', opts, async () => {
  const t = await game();
  const p = t.park();
  const before = { coins: p.coins, berries: p.berries, rp: p.rp };
  assert.ok(!alerts(t).includes('supplies'));
  run(t);
  assert.equal(p.coins, before.coins + 39);
  assert.equal(p.berries, before.berries + 13);
  assert.equal(p.rp, before.rp + 3);
  assert.ok(t.toasts.some(m => /Supplies from your PokéSurvivor runs: 39 coins · 13 berries · 3 research/.test(m)), t.toasts.join('|'));
  assert.deepEqual(alerts(t).filter(a => a === 'supplies'), ['supplies'], 'the badge shows');
  assert.equal(t.save.link.claimed.length, 1);
  // pressing the badge opens the supplies popup: the card with the payment and the day's room
  t.click('#park-bar [data-alert="supplies"]');
  assert.deepEqual(ids(t), ['supplies']);
  const card = t.q('[data-card="supplies"]');
  assert.ok(card);
  assert.match(card.textContent, /15:00 run/);
  assert.match(card.textContent, /39 coins · 13 berries · 3 research/);
  assert.match(card.textContent, /Today the park can still take 111 coins · 37 berries · 5 research/);
  assert.match(card.textContent, /How supplies are counted/);
  // once the card has been looked at, the badge goes
  t.ui.closeAll();
  t.ui.render();
  assert.ok(!alerts(t).includes('supplies'));
  // the Park popup has the card too
  open(t, 'park');
  assert.ok(t.q('[data-card="supplies"]'));
  // nothing is paid twice by drawing again
  const coins = p.coins;
  t.G.ParkLinkUI.recheck();
  t.ui.render();
  assert.equal(p.coins, coins);
  assert.deepEqual(t.errors, []);
});

test('supplies: the day limit holds a run back, the badge stays until it is paid, and the next day pays it', opts, async () => {
  const t = await game();
  const p = t.park();
  for (let i = 0; i < 4; i++) run(t, 40 * 60, 5, 5, Date.now() + i);
  const paid = t.save.link.day.coins;
  assert.equal(paid, 150, 'the day cap');
  const waiting = t.G.Link.pending(t.save, t.w.Date.now()).length;
  assert.ok(waiting >= 1, 'something waits');
  assert.ok(alerts(t).includes('supplies'));
  t.click('#park-bar [data-alert="supplies"]');
  assert.match(t.q('[data-supplies-waiting]').textContent, /tomorrow/);
  assert.equal(t.q('[data-act="supplies-claim"]'), null, 'no Claim button while the day is spent');
  t.ui.closeAll();
  t.ui.render();
  assert.ok(alerts(t).includes('supplies'), 'the badge stays while runs wait');
  // tomorrow
  const D = t.w.Date,
    real = D.now; // (the page's own clock)
  D.now = () => real() + DAY + 1000;
  try {
    t.G.ParkLinkUI.recheck();
    t.ui.render();
    assert.ok(p.coins > 0);
    assert.ok(t.G.Link.pending(t.save, t.w.Date.now()).length < waiting);
  } finally {
    D.now = real;
  }
});

test('the Claim now button pays what a day change released while the park was open', opts, async () => {
  const t = await game();
  for (let i = 0; i < 4; i++) run(t, 40 * 60, 5, 5, Date.now() + i);
  const D = t.w.Date,
    real = D.now; // (the page's own clock)
  D.now = () => real() + DAY + 1000;
  try {
    t.click('#park-bar [data-alert="supplies"]');
    const btn = t.q('[data-act="supplies-claim"]');
    assert.ok(btn, 'a new day: the button is there');
    const coins = t.park().coins;
    t.click(btn);
    assert.ok(t.park().coins > coins);
    assert.ok(t.toasts.some(m => /Supplies: /.test(m)));
  } finally {
    D.now = real;
  }
});

test('invite companion: listed from Residents with the reasons, a COPY lands in the park, Survivor is untouched, the row goes away', opts, async () => {
  const t = await game();
  own(t, 25, 143, 150, 6);
  t.save.shiny[6] = { at: 1, from: 'gacha' };
  const ownedBefore = JSON.stringify(t.save.owned);
  open(t, 'residents');
  const btn = t.q('[data-act="push"][data-arg="invite"]');
  assert.ok(btn, 'the Invite companion button is in Residents');
  assert.match(btn.textContent, /Invite companion\s*3/, 'three can be invited (the legendary cannot)');
  t.click(btn);
  assert.deepEqual(ids(t), ['residents', 'invite'], 'stacked on Residents');
  const rows = t.qa('[data-invite]').map(r => +r.dataset.invite);
  assert.deepEqual(rows, [6, 25, 143, 150]);
  const row = d => t.q(`[data-invite="${d}"]`);
  assert.ok(row(150).querySelector('button').disabled);
  assert.match(row(150).textContent, /Legendary and mythical Pokémon do not live in the parks/);
  assert.match(row(25).querySelector('[data-invite-why]').textContent, /Will live in Meadow Park/);
  assert.ok(row(6).querySelector('.pk-shiny'), 'a shiny owned in Survivor shows its star');
  assert.ok(row(6).querySelector('canvas[data-shiny="1"]'), 'and its shiny sprite');
  assert.ok(!row(25).querySelector('canvas[data-shiny]'));
  assert.match(live(t).textContent, /copy of a Pokémon you own in PokéSurvivor/);
  // search
  const q = t.q('#pk-inv-q');
  q.value = 'snor';
  q.dispatchEvent(new t.w.Event('input'));
  assert.deepEqual(t.qa('[data-invite]').map(r => +r.dataset.invite), [143]);
  q.value = '';
  q.dispatchEvent(new t.w.Event('input'));
  // invite Pikachu
  const p = t.park(),
    rep = p.rep,
    rp = p.rp,
    coins = p.coins;
  t.click(row(25).querySelector('button'));
  const r = p.residents.find(x => x.dex === 25 && x.from === 'survivor');
  assert.ok(r && r.friend === 30 && r.hist[0].k === 'invite');
  assert.equal(p.rep, rep);
  assert.equal(p.coins, coins);
  assert.equal(p.rp, rp);
  assert.ok(t.toasts.some(m => /Pikachu joined as a companion: living in Meadow Park/.test(m)), t.toasts.join('|'));
  assert.equal(row(25), null, 'it is gone from the list');
  assert.equal(JSON.stringify(t.save.owned), ownedBefore, 'Survivor ownership is untouched');
  assert.ok(t.save.link.companions[25]);
  // invite the shiny: the resident carries the flag and its profile draws the shiny sheets
  t.click(row(6).querySelector('button'));
  const s6 = [...p.residents, ...p.pending, ...p.box].find(x => x.dex === 6 && x.from === 'survivor');
  assert.equal(s6.shiny, true);
  assert.deepEqual(t.errors, []);
});

test('invite companion: no room anywhere disables the button with the reason; the record is not consumed', opts, async () => {
  const t = await game();
  own(t, 25);
  const p = t.park();
  const real = t.G.Park.canHouse;
  t.G.Park.canHouse = () => ({ ok: false, why: 'full' });
  try {
    for (let i = 0; i < t.G.Park.MAX_PENDING; i++) p.pending.push({ id: 800 + i, dex: 19, lvl: 3, seed: 1, from: 'expedition', park: 'p1' });
    while (t.G.Park.Storage.capacity(p).free > 0) t.G.Park.Storage.putNewcomer(p, { dex: 19, lvl: 3, seed: 1, from: 'expedition', park: 'p1' });
    open(t, 'residents');
    t.click('[data-act="push"][data-arg="invite"]');
    const row = t.q('[data-invite="25"]');
    assert.ok(row.querySelector('button').disabled);
    assert.match(row.textContent, /No room anywhere/);
    assert.ok(!t.save.link || !t.save.link.companions[25]);
  } finally {
    t.G.Park.canHouse = real;
  }
});

test('the Pokédex entry: the shiny star and sprite for a species Survivor owns shiny, and the Invite companion button', opts, async () => {
  const t = await game();
  own(t, 25, 6);
  t.save.shiny[6] = { at: 1, from: 'gacha' };
  t.G.Park.Dex.own(t.park(), 6);
  t.ui.render();
  t.ui.open('dexentry', 6);
  let card = t.q('[data-card="from-survivor"]');
  assert.ok(card);
  assert.match(card.textContent, /You own it in PokéSurvivor and its shiny too/);
  assert.ok(t.qa('.pk-dialog .pk-shiny').length >= 2, 'a star in the title and in the card');
  assert.ok(t.q('.pk-profile canvas[data-shiny="1"]'), 'the entry draws the shiny sprite');
  assert.match(t.q('[data-act="push"][data-arg="invite"]').textContent, /Invite companion/);
  // a species with no shiny: no star
  t.ui.open('dexentry', 25);
  assert.equal(t.qa('.pk-dialog .pk-shiny').length, 0);
  assert.ok(!t.q('.pk-profile canvas[data-shiny="1"]'));
  // the button opens the invite popup for just that species, stacked on the entry
  t.click('[data-act="push"][data-arg="invite"]');
  assert.deepEqual(ids(t), ['dexentry', 'invite']);
  assert.deepEqual(t.qa('[data-invite]').map(r => +r.dataset.invite), [25]);
  assert.equal(t.q('#pk-inv-q'), null, 'no search for a single species');
  t.click('[data-invite="25"] button');
  assert.ok(t.save.link.companions[25]);
  t.ui.close();
  assert.match(t.q('[data-card="from-survivor"]').textContent, /Invited as a companion on/);
  assert.equal(t.q('[data-card="from-survivor"] button'), null);
  // a species not owned in Survivor: no card at all
  t.ui.open('dexentry', 16);
  assert.equal(t.q('[data-card="from-survivor"]'), null);
});

test('the shiny flag of a resident reaches the profile and the scene actor', opts, async () => {
  const t = await game();
  const p = t.park();
  const r = p.residents.find(x => x.dex === 25);
  r.shiny = true;
  t.ui.render();
  t.ui.open('profile', r.id);
  assert.ok(t.q('.pk-profile canvas[data-shiny="1"]'));
  r.shiny = false;
  delete r.shiny;
  t.ui.render();
  t.ui.open('profile', r.id);
  assert.ok(!t.q('.pk-profile canvas[data-shiny="1"]'));
  // the scene's actor reads the flag when it is made
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../js/park/residents.js'), 'utf8');
  assert.match(src, /new G\.Sprites\.Animator\(rec\.dex, 1, !!rec\.shiny\)/);
});

test('partner unlock: a caught Pokémon at friendship 100 opens a Survivor partner, with a toast; nothing is consumed', opts, async () => {
  const t = await game();
  const p = t.park();
  const r = t.G.Park.makeResident(p, 16, { seed: 1, from: 'expedition', park: 'p1' });
  r.friend = 100;
  p.residents.push(r);
  delete t.save.owned[16];
  t.G.Park.Partner.collect(p); // (a friendship of 100 reaches its bond tiers once: written down before the snapshot)
  const snapshot = JSON.stringify(p.residents.find(x => x.id === r.id));
  t.G.ParkLinkUI.recheck();
  t.ui.render();
  assert.equal(t.save.owned[16].from, 'park');
  assert.ok(t.toasts.some(m => /Pidgey can now join you in PokéSurvivor!/.test(m)), t.toasts.join('|'));
  assert.ok(t.save.link.partners[16]);
  assert.equal(JSON.stringify(p.residents.find(x => x.id === r.id)), snapshot, 'the resident stays exactly as it was');
  // the starting roster's Pidgey (friendship low) and a second unlock round do nothing more
  t.toasts.length = 0;
  t.G.ParkLinkUI.recheck();
  t.ui.render();
  assert.equal(t.toasts.filter(m => /can now join you/.test(m)).length, 0);
});

test('the Account popup has the PokéSurvivor card; the link to the game shows only with the page hint', opts, async () => {
  const t = await game();
  open(t, 'status');
  const card = t.q('[data-card="link"]');
  assert.ok(card);
  assert.match(card.textContent, /nothing from the park ever helps inside a run/);
  const a = card.querySelector('a[data-link="survivor"]');
  assert.ok(a, 'dev-park.html carries the hint');
  assert.equal(a.getAttribute('href'), 'dev.html');
  assert.match(card.textContent, /no weekly gift yet \(it starts at rank 2\)/);
  t.ui.closeAll();
  // a rank-3 park: the gift line and the titles
  t.park().rep = 30;
  open(t, 'status');
  assert.match(t.q('[data-card="link"]').textContent, /1 gacha ticket a week at your rank/);
  assert.match(t.q('[data-card="link"]').textContent, /Sanctuary Keeper/);
  t.ui.closeAll();
  // the published page has no hint to a page that does not exist: no link
  t.d.querySelector('meta[name="ps-survivor"]').remove();
  open(t, 'status');
  assert.equal(t.q('[data-card="link"] a'), null);
  assert.deepEqual(t.errors, []);
});

test('the park page loads the link scripts in the right order and the production page names the published game', opts, async () => {
  const fs = require('node:fs'),
    path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '../dev-park.html'), 'utf8');
  const order = ['js/link/link-config.js', 'js/link/link.js', 'js/park/storage.js', 'js/park/dex.js', 'js/link/link-park.js', 'js/ui/park-link-ui.js', 'js/ui/park-ui.js'].map(f => html.indexOf(`src="${f}"`));
  assert.ok(order.every(i => i > 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(html, /<meta name="ps-survivor" content="dev\.html">/);
});
