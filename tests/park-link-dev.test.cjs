// DEV MODE's Survivor link lab (js/park/dev-link.js, the "Survivor link" sections of the Tools tab, the "Link lab" scenario): a FAKE
// Survivor save in the sandbox, fake run ends that create deliveries, the weekly gift with a jumped week, friendship 100 and the partner
// unlock, the ledgers; all through the real rules, and only pk.dev.* keys are written. Skipped when jsdom is not installed.
//   node --test tests/park-link-dev.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, wait, bootDev } = require('./park-dev-dom.cjs');

const open = async t => {
  t.click('#dv-launch');
  for (let i = 0; i < 60 && !t.ui.popups.length; i++) await wait(10);
  t.tab('tools');
};
const clone = o => JSON.parse(JSON.stringify(o));

test('the Tools tab has the Survivor link sections, no new tab; the Link lab scenario sets up the fake Survivor save', opts, async () => {
  const t = await bootDev();
  assert.ok(t.G.ParkDev.link, 'the link lab API');
  t.G.ParkDev.scenarios.apply('link-lab');
  await open(t);
  assert.equal(t.qa('[role=tab]').length, 10, 'a section of Tools, not a tab');
  for (const a of ['lnkOwn', 'lnkShiny', 'lnkPartner', 'lnkRun', 'lnkClaim', 'lnkGift', 'lnkFriend', 'lnkUnlock', 'lnkWeek', 'lnkDay', 'lnkClear']) assert.ok(t.q(`[data-dv="${a}"]`), a);
  const st = t.G.ParkDev.link.state();
  assert.deepEqual(clone(st.owned).sort((a, b) => a - b), [1, 6, 7, 25, 133, 150]);
  assert.equal(st.partner, 25);
  assert.deepEqual(clone(st.shiny).sort((a, b) => a - b), [6, 25]);
  assert.equal(st.pending.length, 2, 'two deliveries wait');
  assert.equal(st.gift.rank, 3);
  assert.deepEqual(t.errors, []);
});

test('End run: the real recorder; a 5 / 15 / 40 minute preset, a short run and a test-shortcut run; each counted once', opts, async () => {
  const t = await bootDev();
  const L = t.G.ParkDev.link,
    runs = () => L.state().link.tot.runs;
  await open(t);
  assert.equal(L.state().link, null);
  t.act('lnkPreset', '15');
  assert.equal(runs(), 1);
  assert.match(t.q('#dv-msg').textContent, /15 minutes: 42 coins · 14 berries · 3 research/);
  t.act('lnkPreset', '1');
  assert.equal(runs(), 1, 'a 1 minute run sends nothing');
  assert.match(t.q('#dv-msg').textContent, /Too short/);
  t.type('lnkMin', 20);
  t.type('lnkB', 2);
  t.type('lnkR', 1);
  t.act('lnkRun', '0');
  assert.equal(runs(), 1, 'a run that used the test shortcuts does not count');
  assert.match(t.q('#dv-msg').textContent, /test shortcuts/);
  t.act('lnkRun', '1');
  assert.equal(runs(), 2);
  assert.equal(L.state().runs, 2, 'the fake run counter');
  // the page paid both when it redrew (the lab asks it to look at once)
  assert.equal(L.state().link.claimed.length, 2);
  assert.equal(L.state().pending.length, 0);
});

test('Claim now pays the waiting runs through the park rules; the page claims by itself too; day and week jumps follow the dev clock', opts, async () => {
  const t = await bootDev();
  const L = t.G.ParkDev.link,
    p = t.park();
  await open(t);
  const c0 = p.coins;
  L.endRun({ sec: 900, bosses: 4, rifts: 3 });
  // the lab asks the page to look at once: the park claimed the run when it redrew (the same rule as when the page opens)
  assert.equal(L.state().pending.length, 0);
  assert.equal(p.coins, c0 + 39);
  assert.equal(L.claim().n, 0, 'the button has nothing left to pay');
  // a run the day cap holds back is paid by the button on the next day
  for (let i = 0; i < 4; i++) L.endRun({ sec: 2400, bosses: 5, rifts: 5 });
  assert.ok(L.state().pending.length >= 1, 'the day limit holds some back');
  assert.ok(t.qa('.dv-list li').length >= 1);
  const held = L.state().pending.length;
  L.jumpDay(1);
  L.claim();
  assert.ok(L.state().pending.length < held, 'the next day pays them');
  const claimed = t.G.DB.save.link.claimed.length;
  L.claim();
  assert.equal(t.G.DB.save.link.claimed.length, claimed, 'a second claim does nothing');
  // the day jump re-opens the day's room
  const day = L.state().day;
  L.jumpDay(1);
  assert.notEqual(L.state().day, day);
  const wk = L.state().week;
  L.jumpWeek(1);
  assert.notEqual(L.state().week, wk);
});

test('the weekly gift: claimed once a week, a week jump allows the next; the rank table decides the size', opts, async () => {
  const t = await bootDev();
  const L = t.G.ParkDev.link,
    p = t.park();
  p.rep = 0; // rank 1: no gift
  assert.equal(L.gift().ok, false);
  p.rep = 45; // rank 4: 2 tickets
  const sv = t.G.DB.save;
  const t0 = sv.tickets.t1;
  assert.ok(L.gift().ok);
  assert.equal(sv.tickets.t1, t0 + 2);
  assert.equal(L.gift().ok, false);
  L.jumpWeek(1);
  assert.ok(L.gift().ok);
  assert.equal(sv.tickets.t1, t0 + 4);
});

test('partners: friendship 100 on a caught resident opens a Survivor partner; never the starting roster; the weekly cap holds', opts, async () => {
  const t = await bootDev();
  const L = t.G.ParkDev.link,
    p = t.park(),
    sv = t.G.DB.save;
  t.G.ParkDev.scenarios.apply('link-lab');
  // the lab: Pidgey and Zubat are caught in the park (eligible), Gyarados rarity 4, Mewtwo legendary, a shiny, a companion (never)
  assert.deepEqual(clone(L.state().candidates), [16, 41]);
  t.G.Park.Partner.collect(p); // (the lab's friendship-100 residents reached their bond tiers: that is written down once, before the snapshot)
  const before = clone(p.residents.find(r => r.dex === 16));
  const u = L.unlock();
  assert.deepEqual(clone(u.unlocked), [16, 41]);
  assert.equal(sv.owned[16].from, 'park');
  assert.deepEqual(clone(p.residents.find(r => r.dex === 16)), before, 'the resident is untouched');
  for (const d of [130, 129, 52]) assert.ok(!sv.owned[d], 'never: ' + d);
  assert.equal(sv.owned[150].from, 'gacha', 'the legendary the save already owned keeps its own record');
  // a starting-roster Pokémon: friend100 with "counts as caught" off does not open a partner
  const roster = t.G.Park.addResident(p, 19, { seed: 19, park: p.parks[0].id, from: 'start' }); // a Rattata of the starting roster kind
  assert.ok(roster && !sv.owned[19] && t.G.Link.partnerSpeciesOk(19));
  L.friend100(roster.id, { caught: false });
  assert.deepEqual(clone(L.state().candidates), []);
  // ... and with "counts as caught here" it does, but the week is full (2 a week): it waits for the next ISO week
  L.friend100(roster.id, { caught: true });
  assert.deepEqual(clone(L.state().candidates), [roster.dex]);
  assert.equal(L.state().partnerRoom, 0);
  assert.deepEqual(clone(L.unlock().unlocked), []);
  L.jumpWeek(1); // the page checks on its redraw: the new ISO week lets the waiting one through by itself
  assert.equal(sv.owned[roster.dex].from, 'park');
  assert.deepEqual(clone(L.unlock().unlocked), [], 'nothing is left to unlock');
});

test('the fake Survivor save lives in the sandbox only: nothing but pk.dev.* keys is written, the real G.DB is never touched, reset clears it', opts, async () => {
  const t = await bootDev();
  const L = t.G.ParkDev.link;
  t.ls.writes.length = 0;
  L.own(25);
  L.shiny(25);
  L.partner(25);
  L.endRun({ sec: 600, bosses: 1, rifts: 0 });
  L.claim();
  L.gift();
  assert.ok(t.ls.writes.length > 0);
  assert.ok(t.ls.writes.every(k => k.startsWith('pk.dev.')), 'written: ' + [...new Set(t.ls.writes)].join(', '));
  const blob = JSON.parse(t.ls.store['pk.dev.sandbox.v1']);
  assert.ok(blob.meta.survivor.owned[25] && blob.meta.survivor.shiny[25] && blob.meta.survivor.link);
  assert.equal(t.G.ParkDev.sandbox.realDB && t.G.ParkDev.sandbox.realDB.save, null, 'the real G.DB has no save: it was never initialised');
  // a reload keeps it; a reset clears it
  const t2 = await bootDev({ storage: t.ls });
  assert.ok(t2.G.ParkDev.link.state().owned.includes(25));
  assert.ok(t2.G.ParkDev.link.state().link);
  t2.G.ParkDev.sandbox.reset();
  assert.deepEqual(clone(t2.G.ParkDev.link.state().owned), []);
  assert.equal(t2.G.ParkDev.link.state().link, null);
  // ledgers as text, and clearing the section
  t2.G.ParkDev.link.own(25);
  t2.G.ParkDev.link.endRun({ sec: 600 });
  assert.match(t2.G.ParkDev.link.ledgers(), /"deliveries"/);
  t2.G.ParkDev.link.clearLink();
  assert.equal(t2.G.ParkDev.link.ledgers(), 'null');
});

test('release safety: the link lab is a dev file (stripped from park.html), the production page never lists it', opts, async () => {
  const fs = require('node:fs'),
    path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '../dev-park.html'), 'utf8');
  const dev = html.slice(html.indexOf('<!-- dev:begin -->'), html.indexOf('<!-- dev:end -->'));
  assert.ok(dev.includes('js/park/dev-link.js'));
  assert.ok(!html.replace(dev, '').includes('dev-link'));
  const build = fs.readFileSync(path.join(__dirname, '../tools/build_park.js'), 'utf8');
  assert.match(build, /dev-\[\^\/\]\+/, 'dev-* files are refused outside the dev block by the build');
});
