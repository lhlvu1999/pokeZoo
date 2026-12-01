// The Survivor side of the link: THE FAIRNESS PROOFS, the run-end recorder, the menu notices, the collection and the titles.
//   node --test tests/link-survivor.test.cjs
// The fairness rule: NO PARK ADVANTAGE EVER APPLIES INSIDE A SURVIVOR RUN (no stats, damage, health, speed, starting items, luck, starting
// coins or revive). Gifts and unlocks are applied OUTSIDE runs, to the save. This file proves it three ways: a scan of the code a run
// runs, the same seeded run with and without a maxed park + link (identical player, identical random numbers), and the only places the
// link is reached (the delivery recorder at the END of a run, the menu).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const sd = require('./survivor-dom.cjs');
const fx = require('./park-fixtures.cjs');
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
const clone = o => JSON.parse(JSON.stringify(o));

const survivorScripts = () => [...src('dev.html').matchAll(/<script[^>]*\ssrc="(js\/[^"]+\.js)"/g)].map(m => m[1]).filter(f => !/locales|noframe|boot\.js/.test(f) || f === 'js/main.js');

// ---------------------------------------------------------------- 1. the scan of the code

/** Files where the Survivor game may mention the link, and what they may do with it (anything else is a failure). */
const ALLOWED = {
  'js/link/link-config.js': 'the numbers',
  'js/link/link.js': 'the pure rules',
  'js/ui/link-ui.js': 'the menu and the summary line (drawn outside a run)',
  'js/core/db.js': 'the save: newSave, sanitize, merge, creditOnce (never a run)',
  'js/game.js': 'the delivery recorder at the END of a run (endRun) and nothing else',
  'js/ui/menu.js': 'the Sanctuary button, the notices and the collection badge (the menu)',
  'js/ui/run-ui.js': 'the summary line after the run',
  'js/systems/progress.js': 'the profile titles list (titles())',
};
const LINK_WORDS = /\.park\b|\.link\b|\bG\.Link\b|\bLinkUI\b|\bLinkConfig\b|\bG\.Park\b|\bpark\.(rev|rep|coins|residents)\b/;

test('FAIRNESS (scan): no file a run executes mentions the park or the link, except the allowed ones', () => {
  const files = survivorScripts();
  assert.ok(files.length > 50 && files.includes('js/game.js') && files.includes('js/link/link.js'));
  const hits = [];
  for (const f of files) {
    if (ALLOWED[f]) continue;
    // a dev.html script may mention "park" in a comment or word; only the real references count
    if (LINK_WORDS.test(src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''))) hits.push(f);
  }
  assert.deepEqual(hits, [], 'these files mention the park or the link: a run must not');
  // the park scripts are not loaded by the Survivor page at all
  assert.deepEqual(files.filter(f => /^js\/(park|explore)\//.test(f)), []);
  assert.equal(files.filter(f => f.startsWith('js/link/')).join(), 'js/link/link-config.js,js/link/link.js');
});

test('FAIRNESS (scan): inside game.js the link is reached from ONE place, the end of a run; startRun and the frame code never touch it', () => {
  const g = src('js/game.js');
  const code = g.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const refs = [...code.matchAll(/G\.Link\b[^;\n]*/g)].map(m => m[0]);
  assert.equal(refs.length, 1, 'one reference to G.Link in game.js: ' + refs.join(' | '));
  assert.match(refs[0], /G\.Link\.recordRun\(save,/);
  const i = code.indexOf('function endRun('),
    j = code.indexOf('function clean(');
  assert.ok(i > 0 && j > i);
  assert.ok(code.slice(i, j).includes('G.Link.recordRun('), 'the recorder is inside endRun');
  assert.ok(code.indexOf("state = 'over'") < code.indexOf('G.Link.recordRun('), 'it runs after the run is over');
  assert.doesNotMatch(code.slice(0, i) + code.slice(j), /G\.Link|LinkUI|\.park\b|\.link\b|LinkConfig/, 'nothing else in game.js');
  // the run starts from the partner, its own upgrades and the player's perks: no park field
  const start = code.slice(code.indexOf('function startRun('), code.indexOf('function quitRun('));
  assert.doesNotMatch(start, /park|link|Link|sanctuary/i);
  assert.match(start, /G\.Upgrades\.perks\(G\.DB\.upgradesOf\(mon\.dex\)\)/, 'the perks come from the account upgrades of the partner only');
  // the entities and systems a run uses read no save.park / save.link at all
  for (const f of survivorScripts().filter(x => /^js\/(entities|systems|world|data)\//.test(x))) {
    if (f === 'js/systems/progress.js' || f === 'js/data/changelog.js') continue; // titles (a list shown outside runs) and the news
    assert.doesNotMatch(src(f).replace(/\/\/.*$/gm, ''), /\b(save|s|sv)\.(park|link)\b|\bG\.Link\b|\.park\b/, f);
  }
  // the one thing progress.js does with the link: the title list, which nothing in a run reads
  const pr = src('js/systems/progress.js');
  assert.equal((pr.match(/G\.Link/g) || []).length, 2);
  assert.match(pr, /function titles\(\)[\s\S]*G\.Link\.titles/);
});

test('FAIRNESS (scan): the ranking submit code and the rules of the leaderboard are untouched by the link', () => {
  assert.doesNotMatch(src('js/net/ranking.js'), /Link|link\b.*save|\.park\b/);
  assert.doesNotMatch(src('js/net/coop.js'), /\bG\.Link|\.park\b/);
  assert.doesNotMatch(src('js/net/social.js').replace(/\/\/.*$/gm, ''), /\bG\.Link\b|\.park\b/);
  // firestore.rules: the leaderboard functions do not mention the link
  const rules = src('firestore.rules');
  const lb = rules.slice(rules.indexOf('function validEntry'), rules.indexOf('match /pres/'));
  assert.doesNotMatch(lb, /link|park/);
});

// ---------------------------------------------------------------- 2. the same run, with and without a park

/** The player and everything a run is built from, as plain data (properties that are numbers, strings or booleans, moves, item, perks). */
function snapshot(t) {
  const G = t.G,
    pl = G.Game.player;
  const prim = {};
  for (const k of Object.keys(pl)) if (['number', 'string', 'boolean'].includes(typeof pl[k])) prim[k] = pl[k];
  // (a JSON copy: the objects of a page have the prototypes of that page, and two pages never compare equal otherwise)
  return clone({
    prim,
    moves: pl.moves.map(m => [m.id, m.lvl, m.cat]),
    item: pl.item || null,
    banned: [...(pl.banned || [])],
    bind: clone(pl.bind || {}),
    perks: clone(G.Upgrades.perks(G.DB.upgradesOf(pl.dex))),
    upgrades: clone(G.DB.upgradesOf(pl.dex)),
    coins: pl.coins,
    time: G.Game.st.time,
  });
}
const randoms = (t, n = 12) => clone(Array.from({ length: n }, () => t.w.Math.random()));

/** A park save at its richest, as plain data (made by the real park rules in a vm; the Survivor page does not load them). */
function maxedLink(owned) {
  const Gp = fx.boot();
  const p = Gp.Park.create(7, 'Calm');
  p.rep = 9999;
  p.coins = p.berries = p.rp = 999999;
  p.parks = Gp.Park.Biomes.LIST.map((b, i) => Object.assign(Gp.Park.makeParkRecord(b.id, { id: 'p' + (i + 1), seed: 5 + i }), { size: 7 }));
  for (const d of Gp.DEX.slice(0, 40)) p.dex[d.dex] = { seen: 1, own: 1, where: 'park', caught: 3, evolved: 1, hatched: 2, bond: 100, ms: [] };
  p.stats.hatched = 99;
  const link = Gp.Link.blank();
  for (let i = 0; i < 12; i++) link.deliveries.push({ id: Gp.Link.newId(Date.now() - i * 1000, () => 0.3), at: Date.now() - i * 1000, runSec: 2700, bosses: 5, rifts: 5 });
  for (const d of Gp.DEX) {
    link.companions[d.dex] = { at: 1 };
    if (!d.leg) link.partners[d.dex] = { at: 1 };
  }
  link.gifts = { week: '2026-W48', count: 3 };
  link.tot = { runs: 999, coins: 99999, berries: 99999, rp: 9999, gifts: 99, companions: 900, partners: 400 };
  return { park: clone(p), link: clone(link), owned };
}

async function seededRun(o = {}) {
  const t = await sd.boot({ seed: 424242, manual: true });
  const G = t.G;
  G.DB.playAsGuest(); // the save of a guest is in memory: the page loads nothing else
  const s = G.DB.save;
  for (const d of [25, 6, 150, 143]) G.DB.grant(d, 'starter');
  s.partner = 25;
  s.starter = 25;
  s.pupg = { 25: { hp: 3, speed: 2, damage: 2 } };
  if (o.linked) {
    const m = maxedLink();
    s.park = m.park;
    s.link = m.link;
    s.tickets = { t1: 50, t10: 5 };
  }
  return t;
}

test('FAIRNESS (run): the same seeded run with no park and with a maxed park + link starts with an identical player and random stream', async t => {
  const a = await seededRun();
  a.G.Game.startRun();
  const snapA = snapshot(a),
    rndA = randoms(a);
  const b = await seededRun({ linked: true });
  assert.ok(b.G.DB.save.park.rep === 9999 && Object.keys(b.G.DB.save.link.companions).length > 900, 'the second save really has a maxed park and link');
  b.G.Game.startRun();
  const snapB = snapshot(b),
    rndB = randoms(b);
  assert.deepEqual(snapB, snapA, 'stats, upgrades, moves, item, coins: identical');
  assert.deepEqual(rndB, rndA, 'the random numbers a run consumes are identical (nothing luck-related reads the park)');
  assert.equal(snapB.prim.coins, 0, 'no starting coins');
  assert.equal(snapB.prim.level, 1);
  assert.equal(snapB.item, null, 'no starting item');
  assert.equal(snapB.prim.hp, snapA.prim.hp);
  assert.equal(snapB.prim.maxHp, snapA.prim.maxHp);
  assert.deepEqual([a.errors, b.errors], [[], []]);
  a.close();
  b.close();
});

test('FAIRNESS (run): 60 seconds later the two runs are still identical (combat, spawns, experience, drops)', async () => {
  const a = await seededRun();
  a.G.Game.startRun();
  sd.drive(a, 60);
  const b = await seededRun({ linked: true });
  b.G.Game.startRun();
  sd.drive(b, 60);
  const sa = snapshot(a),
    sb = snapshot(b);
  assert.ok(sa.time > 59 && sb.time > 59);
  assert.ok(sa.prim.kills > 0 || sa.prim.xp > 0, 'something happened in those 60 seconds');
  assert.deepEqual(sb, sa);
  assert.deepEqual(randoms(b), randoms(a));
  // the park and the link of the second save were not touched by playing (only the END of a run may write the link)
  assert.equal(b.G.DB.save.park.rep, 9999);
  assert.equal(b.G.DB.save.link.deliveries.length, 12);
  assert.equal(b.G.DB.save.tickets.t1, 50, 'tickets are changed outside runs (the gift) and by pickups, not by the park inside a run');
  a.close();
  b.close();
});

test('FAIRNESS (run): a run revives and heals exactly like before: the player has no extra life or healing from the park', async () => {
  const a = await seededRun({ linked: true });
  a.G.Game.startRun();
  const pl = a.G.Game.player;
  assert.equal(pl.revives || 0, 0);
  assert.equal(pl.hp, pl.maxHp);
  for (const k of Object.keys(pl)) assert.ok(!/park|sanct|link|companion|partner/i.test(k), 'no player property about the park: ' + k);
  a.close();
});

// ---------------------------------------------------------------- 3. the end of a run: the delivery

async function parkAccount(o = {}) {
  const t = await sd.boot({ seed: 99, manual: true, url: o.url });
  const G = t.G;
  const r = await G.DB.register('walker', 'pass1234');
  assert.ok(r.ok, JSON.stringify(r));
  const s = G.DB.save;
  G.DB.grant(25, 'starter');
  s.partner = 25;
  s.starter = 25;
  if (o.park !== false) {
    const Gp = fx.boot();
    const p = Gp.Park.create(7, 'Calm');
    p.rep = o.rep != null ? o.rep : 25;
    s.park = clone(p);
  }
  return t;
}

test('a run of 2+ minutes leaves a delivery and the summary says so; a short run, a guest and a test-shortcut run leave nothing', async () => {
  const t = await parkAccount();
  const G = t.G;
  G.Game.startRun();
  sd.drive(t, 130);
  G.Game.quit();
  const s = G.DB.save;
  assert.equal(s.link.deliveries.length, 1, 'one delivery');
  const d = s.link.deliveries[0];
  assert.ok(d.runSec >= 129 && d.runSec <= 131 && d.bosses === 0 && d.rifts === 0, JSON.stringify(d));
  assert.equal(s.link.tot.runs, 1);
  const line = t.d.querySelector('#over-stats .link-line');
  assert.ok(line, 'the summary has the line');
  assert.match(line.textContent, /Supplies sent to your sanctuary: .*coins/);
  assert.equal(s.coins >= 0, true);
  // a short run
  G.Game.toUI();
  G.Game.startRun();
  sd.drive(t, 60);
  G.Game.quit();
  assert.equal(s.link.deliveries.length, 1, 'a run under 2 minutes sends nothing');
  assert.match(t.d.querySelector('#over-stats .link-line').textContent, /Runs of 2 minutes or more send supplies/);
  // a run that used the test shortcuts
  G.Game.toUI();
  G.Game.startRun();
  sd.drive(t, 5);
  G.Game.debugTime(400);
  G.Game.quit();
  assert.equal(s.link.deliveries.length, 1, 'a run that used the test shortcuts does not count');
  assert.equal(t.d.querySelector('#over-stats .link-line'), null);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the delivery counts the bosses of the run and the rifts won during it', async () => {
  const t = await parkAccount();
  const G = t.G;
  G.DB.save.stats.riftWins = 7; // earlier rifts do not count
  G.Game.startRun();
  sd.drive(t, 125, i => {
    if (i === 100) G.Game.player.bosses = 3;
    if (i === 200) G.DB.save.stats.riftWins += 2;
  });
  G.Game.quit();
  const d = G.DB.save.link.deliveries[0];
  assert.equal(d.bosses, 3);
  assert.equal(d.rifts, 2);
  t.close();
});

test('a player with no park gets a short invite line and no section; a guest gets neither', async () => {
  const t = await parkAccount({ park: false });
  const G = t.G;
  G.Game.startRun();
  sd.drive(t, 130);
  G.Game.quit();
  assert.equal(G.DB.save.link, null, 'no park: nothing is written');
  const line = t.d.querySelector('#over-stats .link-line');
  assert.ok(line);
  assert.match(line.textContent, /Build a sanctuary in Pokémon Park/);
  assert.doesNotMatch(line.textContent, /Supplies sent/);
  // the published game has no park page yet: without the hint there is no invite either
  G.Game.toUI();
  t.d.querySelector('meta[name="ps-park"]').remove();
  G.Game.startRun();
  sd.drive(t, 130);
  G.Game.quit();
  assert.equal(t.d.querySelector('#over-stats .link-line'), null);
  // a guest: no link at all
  const g = await sd.boot({ seed: 5, manual: true });
  g.G.DB.playAsGuest();
  g.G.DB.grant(25, 'starter');
  g.G.DB.save.partner = 25;
  g.G.Game.startRun();
  sd.drive(g, 130);
  g.G.Game.quit();
  assert.equal(g.G.DB.save.link, null);
  assert.equal(g.d.querySelector('#over-stats .link-line'), null);
  t.close();
  g.close();
});

// ---------------------------------------------------------------- 4. the menu

test('the menu: the Sanctuary button needs the page hint; the weekly gift is claimed once and shown; the partner notice is said once', async () => {
  const t = await parkAccount({ rep: 45 }); // rank 4: 2 tickets a week
  const G = t.G,
    d = t.d;
  const btn = d.querySelector('#scr-menu [data-go="sanctuary"]');
  assert.ok(btn, 'the button exists in dev.html');
  const s = G.DB.save;
  s.link = G.Link.blank();
  s.link.partners[16] = { at: Date.now() }; // the park unlocked Pidgey
  s.owned[16] = { at: Date.now(), from: 'park' };
  G.Progress.checkAch(); // (achievements pay tickets too: settle them first so only the gift is counted)
  const t1 = s.tickets.t1;
  G.MenuUI.open();
  assert.ok(!btn.classList.contains('hidden'), 'the hint is present: the button shows');
  assert.equal(s.tickets.t1, t1 + 2, 'the gift of rank 4');
  const note = d.getElementById('menu-link-note');
  assert.ok(!note.classList.contains('hidden'));
  assert.match(note.textContent, /Sanctuary gift: 2 gacha tickets/);
  assert.match(note.textContent, /Pidgey can now join you in PokéSurvivor!/);
  assert.equal(s.link.partners[16].told, 1, 'said once');
  assert.equal(s.link.gifts.count, 2);
  // the next time the menu opens: no second gift, no second partner notice, the gift notice stays on screen
  G.MenuUI.open();
  assert.equal(s.tickets.t1, t1 + 2);
  assert.match(note.textContent, /Sanctuary gift/);
  assert.equal((note.textContent.match(/Pidgey/g) || []).length, 1);
  // the page without the hint (the published game): no button
  d.querySelector('meta[name="ps-park"]').remove();
  G.MenuUI.open();
  assert.ok(btn.classList.contains('hidden'));
  // an account with no park: the button offers to start one, no gift, no notice section created
  const n = await parkAccount({ park: false });
  n.G.MenuUI.open();
  assert.equal(n.G.DB.save.link, null);
  assert.ok(n.d.getElementById('menu-link-note').classList.contains('hidden'));
  assert.match(n.d.querySelector('#scr-menu [data-go="sanctuary"] small').textContent, /Start your own sanctuary/);
  assert.deepEqual([t.errors, n.errors], [[], []]);
  t.close();
  n.close();
});

test('the menu shows the park rank on the Sanctuary button and says when supplies from runs are waiting in the park (read-only, no buff)', async () => {
  const t = await parkAccount({ rep: 45 }); // rank 4
  const G = t.G,
    d = t.d,
    s = G.DB.save;
  const sub = () => d.querySelector('#scr-menu [data-go="sanctuary"] small').textContent;
  const note = () => d.getElementById('menu-link-note').textContent;
  G.MenuUI.open();
  assert.equal(sub(), 'Your Pokémon Park · Rank 4');
  assert.doesNotMatch(note(), /Supplies from/, 'no run is waiting');
  const now = Date.now();
  s.link.deliveries.push({ id: 'r-1', at: now, runSec: 900, bosses: 1, rifts: 0 });
  const before = JSON.stringify([s.link.deliveries, s.link.claimed, s.coins, s.tickets]);
  G.MenuUI.open();
  assert.match(note(), /Supplies from your last run are waiting in your park/);
  s.link.deliveries.push({ id: 'r-2', at: now + 1, runSec: 600, bosses: 0, rifts: 0 });
  G.MenuUI.open();
  assert.match(note(), /Supplies from 2 runs are waiting in your park/);
  assert.equal(JSON.stringify([s.link.deliveries.slice(0, 1), s.link.claimed, s.coins]), JSON.stringify([JSON.parse(before)[0], JSON.parse(before)[1], JSON.parse(before)[2]]), 'looking at the menu pays and claims nothing');
  // the park took them: the line is gone
  s.link.claimed.push('r-1', 'r-2');
  G.MenuUI.open();
  assert.doesNotMatch(note(), /Supplies from/);
  // without the hint (a build with --no-park) there is no button and no line
  s.link.claimed.length = 0;
  d.querySelector('meta[name="ps-park"]').remove();
  G.MenuUI.open();
  assert.doesNotMatch(note(), /Supplies from/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the Sanctuary button opens the park page named by the hint', async () => {
  const t = await parkAccount();
  assert.equal(t.G.LinkUI.parkUrl(), 'dev-park.html');
  let opened = 0;
  t.G.LinkUI.openPark = () => opened++; // (jsdom cannot navigate: the menu calls it by name)
  t.G.MenuUI.open();
  t.d.querySelector('#scr-menu [data-go="sanctuary"]').click();
  assert.equal(opened, 1);
  // only plain page names are accepted from the hint
  t.d.querySelector('meta[name="ps-park"]').setAttribute('content', 'javascript:alert(1)');
  assert.equal(t.G.LinkUI.parkUrl(), '');
  t.d.querySelector('meta[name="ps-park"]').setAttribute('content', 'https://evil.example/x.html');
  assert.equal(t.G.LinkUI.parkUrl(), '');
  t.close();
});

test('the collection shows a species that joined from the park (badge and line); from: "park" does not break anything that reads `from`', async () => {
  const t = await parkAccount();
  const G = t.G,
    d = t.d,
    s = G.DB.save;
  s.owned[16] = { at: Date.now(), from: 'park' };
  G.MenuUI.open();
  d.querySelector('#scr-menu [data-go="dex"]').click();
  const cell = [...d.querySelectorAll('#dex-grid .cell')].find(c => /Pidgey/.test(c.textContent));
  assert.ok(cell, 'Pidgey is in the grid');
  assert.ok(cell.querySelector('.badge-r'), 'with the park badge');
  assert.match(cell.querySelector('.badge-r').title, /Joined from your Pokémon Park/);
  cell.click();
  assert.match(d.getElementById('dex-detail').textContent, /Joined from your Pokémon Park/);
  // the places that handle `from`: the gacha's duplicate rule and the profile read only the species, never `from`
  for (const f of survivorScripts()) {
    const code = src(f).replace(/\/\/.*$/gm, '');
    for (const m of code.matchAll(/\.from\s*===?\s*'([a-z]+)'/g)) assert.ok(['park'].includes(m[1]), `${f} switches on from === '${m[1]}'`);
  }
  assert.deepEqual(t.errors, []);
  t.close();
});

test('profile titles: the park titles join the list, within 40 characters, and do not disturb the achievement ones', async () => {
  const t = await parkAccount({ rep: 70 });
  const G = t.G,
    s = G.DB.save;
  s.ach = { rift1: Date.now() };
  const titles = G.Progress.titles();
  assert.ok(titles.includes('Brave'), 'the achievement title is still there');
  for (const x of ['Sanctuary Keeper', 'Community Host', 'Reserve Warden', 'Research Chief', 'World Guardian']) assert.ok(titles.includes(x), x);
  assert.ok(titles.every(x => x.length <= 40));
  assert.equal(new Set(titles).size, titles.length);
  // the profile screen lists them in the title select and a chosen one is kept
  G.GoalsUI.open('profile');
  const sel = t.d.querySelector('#goals-body select');
  assert.ok(sel);
  const opts = [...sel.options].map(o => o.value);
  assert.ok(opts.includes('Sanctuary Keeper') && opts.includes('Brave'));
  sel.value = 'World Guardian';
  sel.onchange();
  assert.equal(s.profile.title, 'World Guardian');
  assert.equal(G.Progress.modernTitle('World Guardian'), 'World Guardian');
  // an account without a park: only the achievements
  const n = await parkAccount({ park: false });
  n.G.DB.save.ach = { rift1: Date.now() };
  assert.deepEqual(clone(n.G.Progress.titles()), ['Brave']);
  t.close();
  n.close();
});
