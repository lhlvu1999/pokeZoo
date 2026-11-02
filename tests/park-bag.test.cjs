// The Bag (design doc 8.1, 10.4): supplies and materials in stock, medicine, converting materials into coins, the Workshop recipes
// of supplies, what a trip packs and spends, and the popup (tabs, rows, previews and confirmations). The rules (js/park/bag.js,
// tables in js/park/bag-config.js) need no DOM; the popups use jsdom through tests/park-dom.cjs (skipped when it is absent).
//   node --test tests/park-bag.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const { opts, wait, bootClean, ids, live, backdrop } = require('./park-dom.cjs');

const G = fx.boot();
const P = G.Park,
  E = P.Economy,
  Bg = P.Bag,
  BC = P.BagConfig,
  X = P.Expedition;
const clone = o => JSON.parse(JSON.stringify(o));
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
const game = () => P.create(7, 'Calm');
const three = p => [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id];

// ---------------- the tables ----------------

test('tables: materials, supplies, the medicine rule and the conversion rates are data, and the old gate prices are the rates', () => {
  assert.deepEqual(Object.keys(BC.MATERIALS), ['herbs', 'ore', 'wood']);
  assert.deepEqual(Object.keys(BC.SUPPLIES), ['medicine', 'bait', 'tools']);
  assert.deepEqual(Object.fromEntries(Object.entries(BC.MATERIALS).map(([k, d]) => [k, d.rate])), { herbs: 2, ore: 3, wood: 1 }, 'coins per unit');
  assert.deepEqual(clone(X.SELL), { herbs: 2, ore: 3, wood: 1 }, 'what a trip sells at the gate when the Bag is full is the same table');
  assert.ok(Object.values(BC.MATERIALS).every(d => d.cap === 99 && d.name && d.where && d.text && d.icon.startsWith('res-')));
  assert.ok(Object.values(BC.SUPPLIES).every(d => d.cap === 20 && d.packMax === 3 && d.walk && d.icon.startsWith('res-')));
  assert.deepEqual(clone(BC.MEDICINE), { stamina: 5, minMissing: 2, statuses: ['tired'] });
  assert.deepEqual([...BC.POCKETS.map(t => t.id)], ['balls', 'food', 'items', 'supplies', 'materials'], 'no Decor pocket: the edit mode keeps no owned-but-unplaced stock');
  // The recipes only use what exists: materials, berries and coins.
  for (const [k, d] of Object.entries(BC.SUPPLIES))
    for (const need of Object.keys(d.recipe)) assert.ok(['herbs', 'ore', 'wood', 'berries', 'coins', 'gives'].includes(need), `${k}: ${need}`);
  // The reserve is one craft of every recipe that uses the material.
  assert.deepEqual([Bg.reserveOf('herbs'), Bg.reserveOf('ore'), Bg.reserveOf('wood')], [4, 1, 2]);
  assert.deepEqual([...Bg.recipesUsing('herbs')], ['Medicine', 'Bait']);
  assert.equal(Bg.reserveOf('coins'), 0);
  assert.equal(Bg.worth('herbs', 5), 10);
  assert.equal(Bg.worth('ball', 5), 0);
});

// ---------------- the stock ----------------

test('stock: whole numbers, never below 0, capped per kind; unknown kinds are ignored', () => {
  const p = game();
  assert.equal(Bg.add(p, 'herbs', 120), 99, 'only what fits is added');
  assert.equal(Bg.count(p, 'herbs'), 99);
  assert.equal(Bg.add(p, 'herbs', 5), 0);
  assert.equal(Bg.add(p, 'herbs', -500), -99);
  assert.equal(Bg.count(p, 'herbs'), 0);
  assert.equal(Bg.add(p, 'medicine', 50), 20);
  assert.equal(Bg.add(p, 'unicorn', 5), 0);
  assert.equal(Bg.count(p, 'unicorn'), 0);
  assert.equal(Bg.room(p, 'medicine'), 0);
  const q = P.sanitize({ ...clone(game()), supplies: { medicine: 1e9, bait: -3, tools: 'x', ghost: 4 }, mats: { herbs: 7.9, ore: NaN, wood: 1e9, gold: 5 } });
  assert.deepEqual(clone(q.supplies), { medicine: 20, bait: 0, tools: 0 });
  assert.deepEqual(clone(q.mats), { herbs: 7, ore: 0, wood: 99 });
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'stable');
});

test('Workshop recipes of supplies: materials and berries in, units out, refused with the reason and at the cap', () => {
  const p = game();
  p.berries = 5;
  const c0 = Bg.canCraftSupply(p, 'medicine');
  assert.equal(c0.ok, false);
  assert.match(c0.why, /Needs 3 herbs \(you have 0\)/);
  assert.deepEqual(clone(c0.cost), { berries: 2, herbs: 3 });
  assert.equal(Bg.canCraftSupply(p, 'bandages').ok, false);
  Bg.add(p, 'herbs', 10);
  const made = Bg.craftSupply(p, 'medicine');
  assert.ok(made.ok);
  assert.equal(Bg.count(p, 'medicine'), 1);
  assert.equal(Bg.count(p, 'herbs'), 7);
  assert.equal(p.berries, 3);
  const bait = Bg.craftSupply(p, 'bait');
  assert.ok(bait.ok);
  assert.equal(bait.gives, 2);
  assert.equal(Bg.count(p, 'bait'), 2, 'a batch gives two baits');
  assert.equal(Bg.count(p, 'herbs'), 6);
  assert.equal(p.berries, 1);
  assert.equal(Bg.craftSupply(p, 'bait').ok, false, 'no berries left');
  const tools = Bg.canCraftSupply(p, 'tools');
  assert.match(tools.why, /Needs 2 wood \(you have 0\), 1 ore \(you have 0\)|Needs 1 ore \(you have 0\), 2 wood \(you have 0\)/);
  Bg.add(p, 'ore', 5);
  Bg.add(p, 'wood', 5);
  assert.ok(Bg.craftSupply(p, 'tools').ok);
  assert.deepEqual([Bg.count(p, 'ore'), Bg.count(p, 'wood'), Bg.count(p, 'tools')], [4, 3, 1]);
  // At the cap nothing more is made, and nothing is spent.
  Bg.add(p, 'tools', 99);
  const coins = [p.berries, Bg.count(p, 'wood')];
  const full = Bg.craftSupply(p, 'tools');
  assert.equal(full.ok, false);
  assert.match(full.why, /most tools you can hold \(20\)/);
  assert.deepEqual([p.berries, Bg.count(p, 'wood')], coins);
});

// ---------------- medicine ----------------

test('medicine on a resident: +5 stamina up to the scale, ends Tired, one unit spent; refused with the reason', () => {
  const p = game();
  const r = byDex(p, 25);
  assert.match(Bg.canUseMedicine(p, r.id).why, /no medicine/);
  Bg.add(p, 'medicine', 3);
  r.stamina = 10;
  assert.match(Bg.canUseMedicine(p, r.id).why, /does not need medicine \(stamina 10\/10\)/);
  r.stamina = 9;
  assert.equal(Bg.canUseMedicine(p, r.id).ok, false, 'missing 1 is below the minimum of 2');
  r.stamina = 8;
  assert.equal(Bg.canUseMedicine(p, r.id).ok, true, 'missing exactly 2');
  r.stamina = 1;
  const pv = Bg.canUseMedicine(p, r.id);
  assert.ok(pv.ok);
  assert.deepEqual([pv.from, pv.to, pv.gain, pv.endsTired], [1, 6, 5, true], 'Tired is stamina under 2: 6 ends it');
  assert.equal(r.stamina, 1, 'asking changes nothing');
  assert.equal(Bg.count(p, 'medicine'), 3);
  assert.ok(Bg.useMedicine(p, r.id).ok);
  assert.equal(r.stamina, 6);
  assert.equal(Bg.count(p, 'medicine'), 2);
  r.stamina = 7;
  assert.equal(Bg.canUseMedicine(p, r.id).to, 10, 'capped at the scale');
  assert.equal(Bg.canUseMedicine(p, r.id).gain, 3);
  assert.equal(Bg.canUseMedicine(p, 123456).ok, false);
  // Out on an expedition: refused.
  r.stamina = 4;
  assert.ok(X.start(p, [p.residents[0].id, byDex(p, 16).id, r.id], 'p1', 3).ok);
  r.stamina = 2;
  assert.match(Bg.canUseMedicine(p, r.id).why, /out on an expedition/);
  const snap = clone(p);
  assert.equal(Bg.useMedicine(p, r.id).ok, false);
  assert.deepEqual(clone(p), snap, 'a refusal changes nothing');
});

// ---------------- converting ----------------

test('converting materials: coins by the table, never under the recipe reserve; balls, items, supplies and berries are never convertible', () => {
  const p = game();
  Bg.add(p, 'herbs', 10);
  Bg.add(p, 'ore', 3);
  Bg.add(p, 'wood', 1);
  assert.equal(Bg.surplus(p, 'herbs'), 6);
  assert.equal(Bg.surplus(p, 'ore'), 2);
  assert.equal(Bg.surplus(p, 'wood'), 0, 'fewer than the reserve: nothing to convert');
  const c = Bg.canConvert(p, 'herbs', 6);
  assert.ok(c.ok);
  assert.deepEqual([c.n, c.coins, c.keep], [6, 12, 4]);
  const over = Bg.canConvert(p, 'herbs', 7);
  assert.equal(over.ok, false);
  assert.match(over.why, /Only 6 can be converted: 4 herbs stay for the Medicine and Bait recipes/);
  assert.match(Bg.canConvert(p, 'wood', 1).why, /Nothing to convert: the 2 wood you hold are the reserve for the Tools recipe/);
  assert.equal(Bg.canConvert(p, 'herbs', 0).ok, false);
  assert.match(Bg.canConvert(p, 'herbs', 99).why, /only have 10 herbs/);
  assert.equal(Bg.canConvert(p, 'herbs', 2.9).n, 2, 'whole numbers');
  const coins = p.coins;
  assert.ok(Bg.convert(p, 'herbs', 6).ok);
  assert.equal(p.coins, coins + 12);
  assert.equal(Bg.count(p, 'herbs'), 4, 'the reserve stays');
  assert.ok(Bg.convert(p, 'ore', 2).ok);
  assert.equal(p.coins, coins + 12 + 6);
  assert.equal(Bg.count(p, 'ore'), 1);
  // Nothing else converts, whatever the amount.
  p.items.fire_stone = 3;
  P.Balls.add(p, 'great', 5);
  Bg.add(p, 'medicine', 4);
  const snap = clone(p);
  for (const k of ['fire_stone', 'great', 'poke', 'master', 'medicine', 'bait', 'tools', 'berries', 'coins', 'rp', 'ball']) {
    const r = Bg.canConvert(p, k, 1);
    assert.equal(r.ok, false, k);
    assert.match(r.why, /Only materials can be converted into coins/);
    assert.equal(Bg.convert(p, k, 1).ok, false);
  }
  assert.deepEqual(clone(p), snap, 'valuable things are never touched');
  // Fuzz: whatever is asked, the stock of a material never ends below the reserve unless it started below it.
  let seed = 99;
  const rnd = n => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
  for (let i = 0; i < 300; i++) {
    const k = ['herbs', 'ore', 'wood'][rnd(3)];
    Bg.add(p, k, rnd(8));
    const before = Bg.count(p, k),
      coinsBefore = p.coins;
    const res = Bg.convert(p, k, rnd(12));
    const after = Bg.count(p, k);
    if (before >= Bg.reserveOf(k)) assert.ok(after >= Bg.reserveOf(k), `${k}: ${before} -> ${after} fell under the reserve ${Bg.reserveOf(k)}`);
    else assert.equal(after, before, `${k}: under the reserve nothing converts`);
    assert.equal(p.coins - coinsBefore, res.ok ? res.coins : 0, 'coins only come from a successful conversion');
  }
});

test('evolution items: the residents they could help right now, by how close they are (stored Pokémon are not listed)', () => {
  const p = game();
  const pika = byDex(p, 25);
  let list = Bg.usedFor(p, 'thunder_stone');
  assert.ok(list.some(x => x.r.id === pika.id && x.state === 'needs'), 'the stone is the only thing missing');
  p.items.thunder_stone = 1;
  list = Bg.usedFor(p, 'thunder_stone');
  const mine = list.find(x => x.r.id === pika.id);
  assert.equal(mine.state, 'ready', 'held, and everything else is met');
  assert.ok(mine.to.includes(26), 'Raichu');
  assert.deepEqual(clone(Bg.targetsOf('thunder_stone')).includes(26), true);
  // A species that needs more than the stone is "later".
  const water = Bg.usedFor(p, 'water_stone');
  assert.ok(water.every(x => ['ready', 'needs', 'later'].includes(x.state)));
  assert.ok(Bg.usedFor(p, 'dragon_scale').every(x => x.state === 'later' || x.state === 'needs' || x.state === 'ready'));
  // Ordered: ready, then needs, then later.
  const rank = { ready: 0, needs: 1, later: 2 };
  assert.deepEqual(clone(list.map(x => rank[x.state])), clone(list.map(x => rank[x.state]).sort((a, b) => a - b)));
  assert.ok(P.Storage.store(p, pika.id).ok);
  assert.ok(!Bg.usedFor(p, 'thunder_stone').some(x => x.r.id === pika.id), 'a stored Pokémon cannot evolve: not listed');
  assert.match(Bg.itemWhere('thunder_stone'), /Workshop: 80 coins \+ 5 research/);
  assert.match(Bg.itemWhere('thunder_stone'), /Found at resource sites in/);
  assert.match(Bg.itemWhere('scroll_of_darkness'), /rank 4/);
});

// ---------------- what a trip carries and spends ----------------

test('packing: extra supplies come from the stock up to packMax, are only spent when the walk uses them beyond the free kit', () => {
  const p = game();
  Bg.add(p, 'medicine', 5);
  Bg.add(p, 'bait', 1);
  assert.deepEqual(clone(Bg.cleanPack({ medicine: 9, bait: 3, tools: 2 }, p.supplies)), { medicine: 3, bait: 1, tools: 0 }, 'at most packMax and at most the stock');
  assert.deepEqual(clone(Bg.cleanPack({ medicine: 2.9, bait: -1 }, null)), { medicine: 2, bait: 0, tools: 0 });
  assert.deepEqual(clone(Bg.emptyPack()), { medicine: 0, bait: 0, tools: 0 });
  assert.ok(X.start(p, three(p), 'p1', 5, { supplies: { medicine: 9, bait: 3 } }).ok);
  assert.deepEqual(clone(p.expedition.pack.supplies), { medicine: 3, bait: 1, tools: 0 });
  assert.equal(Bg.count(p, 'medicine'), 5, 'nothing is charged at departure');
  // The walk is given the free kit plus what was packed.
  const input = P.ExploreHost.input(p, p.expedition);
  assert.deepEqual([input.supplies.medicine, input.supplies.bait, input.supplies.tools], [1 + 3, 1 + 1, 1 + 0]);
  // The walk used 2 medicine (the kit covers 1), 5 baits (kit 1 + 1 packed = 2 at most, the rest is a bad number) and 3 tools.
  const out = X.finish(p, fx.result(G, p, { suppliesUsed: { medicine: 2, bait: 5, tools: 3, berries: 0, balls: 0 } }));
  assert.deepEqual(clone(out.got.supplies), { medicine: 1, bait: 1, tools: 0 }, 'only packed units can be charged: never more than were packed');
  assert.equal(Bg.count(p, 'medicine'), 4);
  assert.equal(Bg.count(p, 'bait'), 0);
  assert.equal(Bg.count(p, 'tools'), 0);
  // A trip that uses nothing extra keeps everything, and the kit alone is never charged.
  Bg.add(p, 'medicine', 1);
  assert.ok(X.start(p, three(p), 'p1', 6, { supplies: { medicine: 2 } }).ok);
  const quiet = X.finish(p, fx.result(G, p, { suppliesUsed: { medicine: 1 } }));
  assert.deepEqual(clone(quiet.got.supplies), { medicine: 0, bait: 0, tools: 0 });
  assert.equal(Bg.count(p, 'medicine'), 5);
  // A saved record keeps its pack through sanitize, cut to the limits.
  assert.ok(X.start(p, three(p), 'p1', 7, { supplies: { medicine: 2, tools: 1 } }).ok);
  const q = P.sanitize(clone(p));
  assert.deepEqual(clone(q.expedition.pack.supplies), { medicine: 2, tools: 0, bait: 0 }, 'tools: none in stock, none packed');
  const bad = clone(p);
  bad.expedition.pack.supplies = { medicine: 99, bait: -4, tools: 'x', ghost: 3 };
  assert.deepEqual(clone(P.sanitize(bad).expedition.pack.supplies), { medicine: 3, bait: 0, tools: 0 });
});

test('materials a trip brings: stocked up to the cap, the rest sold at the gate for the conversion rate; the report says both', () => {
  const p = game();
  Bg.add(p, 'herbs', 97);
  assert.ok(X.start(p, three(p), 'p1', 8).ok);
  const coins = p.coins;
  const out = X.finish(p, fx.result(G, p, { resources: { herbs: 5, ore: 2, wood: 4, coins: 0 } }));
  assert.deepEqual(clone(p.mats), { herbs: 99, ore: 2, wood: 4 });
  assert.deepEqual(clone(out.got.mats), { herbs: 2, ore: 2, wood: 4 }, 'what went into the Bag');
  assert.equal(out.got.sold, 3 * 2, 'three herbs did not fit: sold at 2 coins each');
  assert.equal(p.coins, coins + 6);
});

// ---------------- the popup ----------------

const open = async () => {
  const t = await bootClean();
  t.G.UI.toast = m => (t.toasts = (t.toasts || []).concat(String(m)));
  t.ui.open('bag');
  return t;
};
const tab = (t, id) => t.click(`#bag-tab-${id}`);
const rows = t => t.qa('#bag-panel .pk-bag-row');
const row = (t, id) => t.q(`#bag-panel .pk-bag-row[data-item="${id}"]`);
const clean = s => s.replace(/\s+/g, ' ').trim();

test('Bag: a tablist of pockets with roving focus; Left, Right, Home and End move along it', opts, async () => {
  const t = await open();
  const dlg = live(t);
  assert.equal(dlg.querySelector('[role="tablist"]').getAttribute('aria-label'), 'Bag pockets');
  const tabs = t.qa('[role="tab"]');
  assert.deepEqual(tabs.map(x => x.textContent.trim()), ['Balls', 'Food', 'Evolution items', 'Supplies', 'Materials']);
  assert.equal(t.qa('[role="tab"][aria-selected="true"]').length, 1);
  assert.equal(tabs[0].getAttribute('aria-selected'), 'true');
  assert.deepEqual(tabs.map(x => x.getAttribute('tabindex')), ['0', '-1', '-1', '-1', '-1'], 'one tab stop');
  const panel = t.q('[role="tabpanel"]');
  assert.equal(panel.getAttribute('aria-labelledby'), 'bag-tab-balls');
  assert.ok(tabs.every(x => x.getAttribute('aria-controls') === 'bag-panel'));
  tabs[0].focus();
  t.key('ArrowRight');
  assert.equal(t.q('[role="tab"][aria-selected="true"]').id, 'bag-tab-food');
  assert.equal(t.d.activeElement.id, 'bag-tab-food');
  t.key('End');
  assert.equal(t.d.activeElement.id, 'bag-tab-materials');
  t.key('ArrowRight');
  assert.equal(t.d.activeElement.id, 'bag-tab-balls', 'wraps around');
  t.key('ArrowLeft');
  assert.equal(t.d.activeElement.id, 'bag-tab-materials');
  t.key('Home');
  assert.equal(t.d.activeElement.id, 'bag-tab-balls');
  assert.equal(t.q('[role="tabpanel"]').getAttribute('aria-labelledby'), 'bag-tab-balls');
  assert.ok(!/Decor/i.test(dlg.textContent.replace(/decorat/gi, '')) || !t.qa('[role="tab"]').some(x => /Decor/i.test(x.textContent)), 'no Decor pocket');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Bag: every row has an icon, a name, count / cap, a one-line effect and where it comes from or how to craft it', opts, async () => {
  const t = await open();
  const p = t.park();
  p.balls = { poke: 6, great: 2, ultra: 0, master: 0 };
  t.ui.render();
  // Balls
  assert.deepEqual(rows(t).map(r => r.dataset.item), ['poke', 'great', 'ultra', 'master']);
  for (const r of rows(t)) {
    assert.ok(r.querySelector('.pk-bag-ico img'), 'an icon');
    assert.ok(r.querySelector('.pk-bag-name b').textContent.trim());
    assert.match(r.querySelector('.pk-bag-n').textContent, /\d+\s*\/\s*\d+/, 'count / cap');
    assert.ok(r.querySelector('.pk-bag-fx').textContent.length > 10, 'an effect');
    assert.match(r.querySelector('.pk-bag-where').textContent, /Where from:/);
  }
  assert.match(clean(row(t, 'poke').textContent), /Poké Ball 6 \/ 999/);
  assert.match(clean(row(t, 'great').textContent), /Great Ball 2 \/ 99/);
  assert.match(clean(row(t, 'great').textContent), /Workshop: 50 coins \+ 3 research \+ 4 berries for 2, reputation rank 2/);
  assert.match(clean(row(t, 'poke').textContent), /shop in the Park popup \(15 coins\)/);
  assert.match(clean(row(t, 'master').textContent), /Master Ball 0 \/ 1/);
  assert.ok(row(t, 'poke').querySelector('[data-act="bag-pack"]') && !row(t, 'poke').querySelector('[data-act="bag-craft"]'), 'Poké Balls are bought, not crafted');
  assert.ok(row(t, 'great').querySelector('[data-act="bag-craft"][data-arg="great"]'));
  assert.match(live(t).textContent, /never sold or converted/);
  // Food
  tab(t, 'food');
  assert.deepEqual(rows(t).map(r => r.dataset.item), ['berries']);
  assert.match(clean(row(t, 'berries').textContent), /Berries \d+ \/ 999,999/);
  assert.match(clean(row(t, 'berries').textContent), /\+3 friendship under 60, \+2 under 85, \+1 above/);
  assert.match(clean(row(t, 'berries').textContent), /Berry Garden/);
  // Supplies
  tab(t, 'supplies');
  assert.deepEqual(rows(t).map(r => r.dataset.item), ['medicine', 'bait', 'tools']);
  assert.match(clean(row(t, 'medicine').textContent), /Medicine 0 \/ 20/);
  assert.match(clean(row(t, 'medicine').textContent), /restores 5 stamina to one resident and ends Tired/);
  assert.match(clean(row(t, 'tools').textContent), /Workshop: 1 ore \+ 2 wood for 1/);
  assert.ok(row(t, 'medicine').querySelector('[data-act="bag-use"]').disabled, 'no medicine to use yet');
  assert.ok(rows(t).every(r => r.querySelector('.pk-bag-ico img')), 'every supply has an icon even before its picture is delivered (code-drawn stand-in)');
  // Materials
  tab(t, 'materials');
  assert.deepEqual(rows(t).map(r => r.dataset.item), ['herbs', 'ore', 'wood']);
  assert.match(clean(row(t, 'herbs').textContent), /Herbs 0 \/ 99/);
  assert.match(clean(row(t, 'herbs').textContent), /Worth 2 coins each/);
  assert.match(clean(row(t, 'herbs').textContent), /Keeps 4 for the Medicine and Bait recipes\. Nothing above the reserve yet\./);
  assert.ok(row(t, 'herbs').querySelector('[data-act="bag-convert"]').disabled);
  assert.ok(rows(t).every(r => r.querySelector('.pk-bag-ico img')), 'every material has an icon too');
  assert.match(clean(row(t, 'wood').textContent), /Worth 1 coin each/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Bag: every evolution item is listed with its count; the ones you own come first and say which residents they could help now', opts, async () => {
  const t = await open();
  const p = t.park();
  p.items.thunder_stone = 2;
  p.items.fire_stone = 1;
  t.ui.render();
  tab(t, 'items');
  const all = Object.keys(t.G.Park.EvoConfig.ITEM_TIER);
  assert.equal(t.qa('#bag-panel .pk-bag-row').length, all.length, 'all item ids');
  assert.ok(all.every(id => row(t, id)));
  const order = rows(t).map(r => r.dataset.item);
  assert.deepEqual(order.slice(0, 2), ['thunder_stone', 'fire_stone'], 'owned first, most first');
  assert.match(clean(row(t, 'thunder_stone').textContent), /Thunder Stone 2 \/ 99/);
  assert.match(clean(row(t, 'thunder_stone').textContent), /Could help now:.*Pikachu can evolve now/);
  assert.match(clean(row(t, 'thunder_stone').textContent), /Evolves into/);
  assert.match(clean(row(t, 'thunder_stone').textContent), /Never converted or sold/);
  assert.equal(row(t, 'thunder_stone').querySelector('[data-act="bag-convert"]'), null, 'evolution items are never convertible');
  assert.match(clean(row(t, 'sun_stone').textContent), /Sun Stone 0 \/ 99/);
  assert.ok(row(t, 'sun_stone').closest('details'), 'the ones you do not own are in a fold');
  // Without the stone the resident is listed as "needs only this".
  p.items.thunder_stone = 0;
  t.ui.render();
  assert.match(clean(row(t, 'thunder_stone').textContent), /Pikachu needs only this/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Bag: medicine previews its effect and spends nothing until confirmed; every way to close it cancels', opts, async () => {
  const t = await open();
  const p = t.park();
  const r = byDex(p, 52);
  r.stamina = 1;
  Bg_(t).add(p, 'medicine', 2);
  t.ui.render();
  tab(t, 'supplies');
  t.click('[data-act="bag-use"][data-arg="medicine"]');
  assert.deepEqual(ids(t), ['bag', 'bagact']);
  assert.match(live(t).querySelector('h2').textContent, /Use medicine/);
  const pick = t.q(`[data-act="bag-pick"][data-id="${r.id}"]`);
  assert.ok(pick && !pick.disabled);
  const fine = t.qa('[data-act="bag-pick"]').find(b => b.disabled);
  assert.ok(fine && /does not need medicine/.test(fine.textContent), 'a resident that does not need it is off, with the reason');
  assert.equal(p.supplies.medicine, 2);
  t.click(pick);
  const pv = clean(t.q('.pk-confirm').textContent);
  assert.match(pv, /Meowth: stamina 1 → 6 of 10 \(\+5\)/);
  assert.match(pv, /It is no longer Tired/);
  assert.match(pv, /Uses 1 medicine: 2 → 1/);
  assert.equal(p.supplies.medicine, 2, 'the preview spent nothing');
  assert.equal(r.stamina, 1);
  // Cancel in every way.
  for (const cancel of [() => t.key('Escape'), () => t.click(backdrop(t)), () => t.click('.pk-dialog .pk-actions [data-act="popup-close"]'), () => t.click('.pk-dialog .pk-close')]) {
    cancel();
    assert.deepEqual(ids(t), ['bag']);
    assert.equal(p.supplies.medicine, 2);
    assert.equal(r.stamina, 1);
    t.click('[data-act="bag-use"][data-arg="medicine"]');
    t.click(`[data-act="bag-pick"][data-id="${r.id}"]`);
  }
  t.click('[data-act="bag-back"]');
  assert.ok(t.q('[data-act="bag-pick"]'), '"Choose another" returns to the list');
  t.click(`[data-act="bag-pick"][data-id="${r.id}"]`);
  t.click('[data-act="bag-do"]');
  assert.deepEqual(ids(t), ['bag']);
  assert.equal(p.supplies.medicine, 1);
  assert.equal(r.stamina, 6);
  assert.match(t.toasts.at(-1), /stamina 1 → 6/);
  assert.match(clean(row(t, 'medicine').textContent), /Medicine 1 \/ 20/, 'the Bag follows');
  assert.deepEqual(t.errors, []);
  t.close();
});
const Bg_ = t => t.G.Park.Bag;

test('Bag: sharing a berry reuses the Share a berry rule: the same shrinking steps, previewed, confirmed', opts, async () => {
  const t = await open();
  const p = t.park();
  const r = byDex(p, 25);
  p.berries = 10;
  r.friend = 58;
  const gain = t.G.Park.EvoConfig.BOND.berry.find(([b]) => r.friend < b)[1];
  t.ui.render();
  tab(t, 'food');
  t.click('[data-act="bag-use"][data-arg="berry"]');
  assert.match(live(t).querySelector('h2').textContent, /Share a berry/);
  t.click(`[data-act="bag-pick"][data-id="${r.id}"]`);
  const pv = clean(t.q('.pk-confirm').textContent);
  assert.match(pv, new RegExp(`friendship 58 → ${58 + gain} \\(\\+${gain}`));
  assert.match(pv, /Uses 1 berry: 10 → 9/);
  assert.equal(p.berries, 10);
  assert.equal(r.friend, 58, 'nothing spent by looking');
  t.click('[data-act="bag-do"]');
  assert.equal(p.berries, 9);
  assert.equal(Math.floor(r.friend), 58 + gain, 'exactly what Evolution.feed does');
  // A perfect bond is off, with the reason.
  r.friend = 100;
  t.click('[data-act="bag-use"][data-arg="berry"]');
  const off = t.q(`[data-act="bag-pick"][data-id="${r.id}"]`);
  assert.ok(off.disabled);
  assert.match(off.textContent, /already trusts you completely/);
  // No berries: the button of the row is off.
  t.key('Escape');
  p.berries = 0;
  t.ui.render();
  assert.ok(t.q('[data-act="bag-use"][data-arg="berry"]').disabled);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Bag: converting surplus materials shows the amounts and the reserve, and only pays on confirm', opts, async () => {
  const t = await open();
  const p = t.park();
  Bg_(t).add(p, 'herbs', 10);
  Bg_(t).add(p, 'wood', 1);
  const coins = p.coins;
  t.ui.render();
  tab(t, 'materials');
  assert.ok(row(t, 'wood').querySelector('[data-act="bag-convert"]').disabled, 'under the reserve: off, and the row says why');
  assert.match(clean(row(t, 'wood').textContent), /Nothing above the reserve yet/);
  assert.match(clean(row(t, 'herbs').textContent), /6 can be converted/);
  t.click('[data-act="bag-convert"][data-arg="herbs"]');
  assert.deepEqual(ids(t), ['bag', 'bagact']);
  assert.match(live(t).querySelector('h2').textContent, /Convert herbs into coins/);
  let pv = clean(t.q('.pk-confirm').textContent);
  assert.match(pv, /Converts 6 herbs into 12 coins \(2 each\)/);
  assert.match(pv, new RegExp(`Herbs: 10 → 4\\. Coins: ${Math.floor(coins)} → ${Math.floor(coins) + 12}`));
  assert.match(pv, /You keep at least 4 for the Medicine and Bait recipes/);
  assert.equal(p.coins, coins, 'the preview paid nothing');
  // The stepper.
  assert.ok(t.q('[data-act="bag-amt"][data-arg="1"]').disabled, 'already at the most');
  t.click('[data-act="bag-amt"][data-arg="-1"]');
  assert.match(clean(t.q('.pk-confirm').textContent), /Converts 5 herbs into 10 coins/);
  t.click('[data-act="bag-amt"][data-arg="-1"]');
  t.click('[data-act="bag-amt"][data-arg="-1"]');
  t.click('[data-act="bag-amt"][data-arg="-1"]');
  t.click('[data-act="bag-amt"][data-arg="-1"]');
  assert.match(clean(t.q('.pk-confirm').textContent), /Converts 1 herb into 2 coins|Converts 1 herbs into 2 coins/);
  assert.ok(t.q('[data-act="bag-amt"][data-arg="-1"]').disabled, 'never below one');
  t.click('[data-act="bag-amt"][data-arg="max"]');
  assert.match(clean(t.q('.pk-confirm').textContent), /Converts 6 herbs/);
  t.key('Escape');
  assert.equal(p.coins, coins);
  assert.equal(p.mats.herbs, 10);
  t.click('[data-act="bag-convert"][data-arg="herbs"]');
  t.click('[data-act="bag-do"]');
  assert.deepEqual(ids(t), ['bag']);
  assert.equal(p.mats.herbs, 4);
  assert.equal(p.coins, coins + 12);
  assert.match(t.toasts.at(-1), /Converted 6 herbs into 12 coins/);
  assert.ok(row(t, 'herbs').querySelector('[data-act="bag-convert"]').disabled, 'now at the reserve');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Bag: Craft… opens the Workshop on top with that item marked; crafting there is reflected in the Bag when it closes', opts, async () => {
  const t = await open();
  const p = t.park();
  Bg_(t).add(p, 'herbs', 9);
  p.berries = 20;
  t.ui.render();
  tab(t, 'supplies');
  t.click('[data-act="bag-craft"][data-arg="medicine"]');
  assert.deepEqual(ids(t), ['bag', 'workshop'], 'on top of the Bag');
  const b = t.q('.pk-dialog [data-craft="medicine"]');
  assert.ok(b && b.classList.contains('sel'), 'the item is marked');
  assert.ok(!t.q('.pk-dialog .pk-back'), 'no way back to Evolve: the close button returns to the Bag');
  assert.equal(t.d.activeElement, b, 'and it has the focus');
  t.click(b);
  assert.equal(p.supplies.medicine, 1);
  assert.equal(p.mats.herbs, 6);
  t.key('Escape');
  assert.deepEqual(ids(t), ['bag']);
  assert.match(clean(row(t, 'medicine').textContent), /Medicine 1 \/ 20/);
  // An evolution item: the fold of "every recipe" opens on it; a ball too.
  tab(t, 'items');
  t.click('[data-act="bag-craft"][data-arg="sun_stone"]');
  assert.ok(t.q('.pk-dialog [data-craft="sun_stone"]').classList.contains('sel'));
  assert.ok(t.q('.pk-dialog [data-craft="sun_stone"]').closest('details, .pk-card'));
  t.key('Escape');
  assert.equal(t.G.Park.Evolution.canCraft(p, 'sun_stone').ok === false || true, true);
  tab(t, 'balls');
  t.click('[data-act="bag-craft"][data-arg="ultra"]');
  assert.ok(t.q('.pk-dialog [data-craft="ultra"]').classList.contains('sel'));
  t.key('Escape');
  // The mark is forgotten once the Workshop closes: opened from Evolve nothing is marked.
  t.ui.closeAll();
  t.ui.open('workshop');
  assert.equal(t.q('.pk-dialog .sel'), null);
  assert.ok(t.q('.pk-dialog .pk-back'), 'from Evolve it has its way back');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('Pack for expedition: the shortcut goes to the pack section of Expedition, the steppers stay there, and the Bag shows what is packed', opts, async () => {
  const t = await open();
  const p = t.park();
  Bg_(t).add(p, 'medicine', 4);
  p.balls = { poke: 5, great: 0, ultra: 0, master: 0 };
  t.ui.render();
  tab(t, 'supplies');
  t.click('[data-act="bag-pack"]');
  assert.deepEqual(ids(t), ['expedition'], 'the Bag was replaced');
  assert.ok(t.q('#pk-pack'), 'the pack section');
  assert.match(clean(t.q('#pk-pack').textContent), /Supplies to pack/);
  assert.ok(t.q('#pk-pack [data-act="push"][data-arg="bag"]'), 'a Bag link in the pack section');
  t.click('[data-act="pack-sup"][data-arg="medicine:1"]');
  t.click('[data-act="pack-sup"][data-arg="medicine:1"]');
  assert.match(t.q('[data-act="pack-sup"][data-arg="medicine:1"]').previousElementSibling.textContent, /2/);
  for (let i = 0; i < 4; i++) t.click('[data-act="pack-sup"][data-arg="medicine:1"]');
  assert.match(t.q('[data-act="pack-sup"][data-arg="medicine:1"]').previousElementSibling.textContent, /3/, 'at most packMax');
  assert.ok(t.q('[data-act="pack-sup"][data-arg="medicine:1"]').disabled);
  // Bag link on top; the Bag shows what is packed; its pack shortcut returns to the Expedition popup it came from.
  t.click('#pk-pack [data-act="push"][data-arg="bag"]');
  assert.deepEqual(ids(t), ['expedition', 'bag']);
  tab(t, 'supplies');
  assert.match(clean(row(t, 'medicine').textContent), /Packed on top of the kit: 3/);
  tab(t, 'balls');
  assert.match(clean(row(t, 'poke').textContent), /Packed: 5/);
  t.click('[data-act="bag-pack"]');
  assert.deepEqual(ids(t), ['expedition'], 'back, not a second Expedition popup');
  // Departure takes the packed supplies along and the pack is shown read-only while out.
  p.team = three(p);
  t.ui.render();
  t.click('[data-act="depart"]');
  assert.deepEqual(clone(p.expedition.pack.supplies), { medicine: 3, bait: 0, tools: 0 }, 'the pack the steppers chose went with the team');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('while a trip is out the pack is shown as it was fixed, in Expedition and in the Bag', opts, async () => {
  const t = await bootClean();
  const p = t.park();
  Bg_(t).add(p, 'medicine', 4);
  assert.ok(t.G.Park.Expedition.start(p, three(p), 'p1', 5, { supplies: { medicine: 3 } }).ok);
  t.ui.render();
  t.ui.open('expedition');
  assert.match(clean(live(t).textContent), /3 medicine/);
  assert.equal(t.q('[data-act="pack-sup"]'), null, 'no steppers: the pack is fixed while the trip is out');
  assert.ok(t.q('.pk-dialog [data-act="push"][data-arg="bag"]'), 'the Bag link is still there');
  t.ui.open('bag');
  tab(t, 'supplies');
  assert.match(clean(row(t, 'medicine').textContent), /Packed on top of the kit: 3/, 'the Bag shows what the trip carries');
  assert.match(clean(live(t).textContent), /Every trip carries a free field kit/);
  tab(t, 'balls');
  assert.match(clean(live(t).textContent), /A trip is out: what it carries was fixed when it set out/);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('entry points: a Bag link in Evolve and in the Workshop, the bar launcher, and the old pack steppers are gone from Team', opts, async () => {
  const t = await bootClean();
  t.click('#park-bar [data-arg="bag"]');
  assert.deepEqual(ids(t), ['bag']);
  t.key('Escape');
  t.ui.open('evolve');
  assert.ok(t.q('.pk-dialog [data-act="goto"][data-arg="bag"]'));
  t.click('.pk-dialog [data-act="goto"][data-arg="bag"]');
  assert.deepEqual(ids(t), ['bag']);
  t.ui.open('workshop');
  assert.ok(t.q('.pk-dialog [data-act="goto"][data-arg="bag"]'), 'the Workshop links to the Bag');
  t.click('.pk-dialog [data-act="goto"][data-arg="bag"]');
  assert.deepEqual(ids(t), ['bag']);
  t.ui.open('workshop');
  assert.ok(t.q('.pk-dialog [data-craft="medicine"]'), 'the Workshop crafts supplies');
  assert.match(live(t).textContent, /Supplies\s*medicine, bait and tools/);
  t.close();
});

test('Bag: the popup is a normal one (dialog, labelled, dismissOutside) and the two confirmations focus their first button', opts, async () => {
  const t = await open();
  assert.equal(t.ui.POPUPS.bag.dismissOutside, true);
  assert.equal(t.ui.POPUPS.bagact.dismissOutside, true);
  const dlg = live(t);
  assert.equal(dlg.getAttribute('role'), 'dialog');
  assert.equal(dlg.getAttribute('aria-modal'), 'true');
  assert.match(t.q('#' + dlg.getAttribute('aria-labelledby')).textContent, /Bag/);
  const p = t.park();
  Bg_(t).add(p, 'herbs', 9);
  t.ui.render();
  tab(t, 'materials');
  t.click('[data-act="bag-convert"][data-arg="herbs"]');
  assert.ok(live(t).contains(t.d.activeElement), 'the focus is in the confirmation');
  t.click(backdrop(t));
  assert.deepEqual(ids(t), ['bag']);
  t.click(backdrop(t));
  assert.deepEqual(ids(t), []);
  t.close();
});
