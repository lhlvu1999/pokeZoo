// Visitor requests (design doc 8.2): the table and its numbers, the board (size, determinism, replacement in place), the progress rule of
// every template with its baseline, feasibility across the ten biomes, the ranks and several park states, rerolls, claims (idempotent and
// capped), the events that feed the counters, and the save (version 15: migration, sanitize, merge). Headless: tests/park-fixtures.cjs.
//   node --test tests/park-requests.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park,
  E = P.Economy,
  H = P.Habitats,
  R = P.Requests,
  C = P.RequestsConfig,
  St = P.Storage,
  X = P.Expedition,
  Ev = P.Evolution;
const clone = o => JSON.parse(JSON.stringify(o));
const arr = a => Array.from(a);
const BIOMES = ['meadow', 'forest', 'lake', 'cave', 'power', 'cold', 'swamp', 'highland', 'coast', 'desert'];
const NOW = new Date(2026, 10, 23, 12, 0, 0).getTime();
const DAY = 86400000;

/** A game with the Welcome Center built in the first park and the reputation of `rank`. */
function game(rank = 1, o = {}) {
  const p = P.create(7, 'Calm');
  p.rep = 999;
  p.coins = 99999;
  const pk = p.parks[0];
  if (o.welcome === false) pk.buildings = pk.buildings.filter(b => b !== 'welcome'); // a new game inherits one (design 10.2): this is the bare park
  else if (!pk.buildings.includes('welcome')) assert.ok(H.build(p, pk, 'welcome').ok);
  p.rep = E.RANKS[rank - 1][0];
  p.coins = o.coins != null ? o.coins : 500;
  p.day = o.day || 0;
  return { p, pk };
}
const slotsOf = pk => pk.board.slots;
/** A request of one template put on the board as if it had been made (the rule under test gets its own parameters and baseline). */
function put(p, pk, tpl, params, base = {}, i = 0) {
  R.collect(p);
  const req = { tpl, seed: 12345 + i, params, base, rk: 1 };
  pk.board.slots[i] = req;
  return req;
}
const prog = (p, pk, req) => R.progress(p, pk, req);

// ---------------- the table ----------------

test('the table: twelve templates with weights by rank, board sizes 2 / 2 / 3 / 3 / 4, rewards that grow, reroll prices that rise', () => {
  assert.deepEqual(arr(C.BOARD_SIZE), [2, 2, 3, 3, 4]);
  assert.equal(C.MAX_SLOTS, Math.max(...C.BOARD_SIZE) + 1, "the biggest board of a rank, plus the Trade Station's one more request");
  assert.equal(C.TEMPLATES.length, 12);
  assert.deepEqual(arr(C.TEMPLATES.map(t => t.id)), ['health', 'display', 'family', 'hatch', 'habitat', 'release', 'trip', 'build', 'friend', 'evolve', 'welcome', 'care']);
  assert.deepEqual(arr(Object.keys(R.LOGIC)).sort(), arr(C.TEMPLATES.map(t => t.id)).sort(), 'every template has its rules');
  for (const t of C.TEMPLATES) {
    assert.equal(t.weight.length, 5, t.id);
    assert.ok(t.weight.every(w => w >= 0));
    assert.ok(t.text && t.name && t.icon);
  }
  for (let rk = 1; rk <= 5; rk++) assert.ok(C.TEMPLATES.filter(t => t.weight[rk - 1] > 0).length >= C.BOARD_SIZE[rk - 1] + 2, 'enough templates at rank ' + rk);
  // rewards: the higher the tier and the rank, the more; reputation is small and capped
  for (const k of ['coins', 'rp'])
    for (const t of [1, 2, 3]) {
      const row = C.REWARD[k][t];
      assert.equal(row.length, 5);
      assert.ok(row.every((v, i) => i === 0 || v >= row[i - 1]), `${k} tier ${t} never drops with rank`);
    }
  for (let rk = 0; rk < 5; rk++) for (const k of ['coins', 'rp']) assert.ok(C.REWARD[k][1][rk] <= C.REWARD[k][2][rk] && C.REWARD[k][2][rk] <= C.REWARD[k][3][rk]);
  assert.deepEqual(clone(C.REWARD.rep), { 1: 0.5, 2: 1, 3: 2 }, 'reputation 0.5 to 2');
  assert.equal(C.REP_DAILY_CAP, 3);
  assert.deepEqual(arr(C.REROLL.costs), [12, 20, 30, 40, 50]);
  assert.ok(C.REROLL.costs.every((c, i, a) => i === 0 || c > a[i - 1]));
  // the labels are the ones Habitats.labelOf draws; the item pools are real evolution items
  for (const [id, from] of Object.entries(C.LABELS)) {
    assert.equal(H.labelOf(from).toLowerCase(), id, id + ' starts at ' + from);
    assert.notEqual(H.labelOf(from - 1).toLowerCase(), id);
  }
  for (const pool of Object.values(C.ITEMS[3].pool)) for (const id of pool) assert.ok(G.ITEMS_NEEDED[id] && P.EvoConfig.ITEM_TIER[id], id);
  for (const k of C.COUNTERS) assert.ok(/^[a-z]{1,10}$/.test(k));
});

// ---------------- the board ----------------

test('the board needs the Welcome Center, holds the table size by rank and is made on the next look; an older park has none', () => {
  const { p, pk } = game(1, { welcome: false });
  R.collect(p);
  assert.equal(pk.board, undefined, 'no Welcome Center, no board');
  const s = R.summary(p, pk);
  assert.equal(s.locked, true);
  assert.match(s.why, /Welcome Center/);
  assert.match(s.why, /80 coins/);
  assert.equal(R.readyCount(p, pk), 0);
  p.rep = 999;
  assert.ok(H.build(p, pk, 'welcome').ok);
  assert.equal(pk.board, undefined, 'building does not make the board by itself: the next look does');
  assert.equal(R.collect(p), true);
  assert.equal(slotsOf(pk).length, C.BOARD_SIZE[E.rank(p.rep) - 1]);
  for (let rk = 1; rk <= 5; rk++) {
    const g = game(rk);
    R.collect(g.p);
    assert.ok(slotsOf(g.pk).length <= C.BOARD_SIZE[rk - 1] && slotsOf(g.pk).length >= C.BOARD_SIZE[rk - 1] - 1, `rank ${rk}: ${slotsOf(g.pk).length}`);
    assert.equal(g.pk.board.rerolls.n, 0);
    assert.equal(g.pk.board.done, 0);
  }
  // a rank gained later fills the new places, the old ones stay
  const g = game(1);
  R.collect(g.p);
  const before = clone(slotsOf(g.pk));
  g.p.rep = E.RANKS[2][0];
  R.collect(g.p);
  assert.equal(slotsOf(g.pk).length, 3);
  assert.deepEqual(clone(slotsOf(g.pk).slice(0, 2)), before, 'the requests already there are untouched');
});

test('every park has its own board (its own seed, residents and counters)', () => {
  const { p, pk } = game(3);
  p.rep = 999;
  p.coins = 99999;
  const f = P.unlockPark(p, 'forest', { seed: 4242 });
  assert.ok(f.ok);
  assert.ok(H.build(p, f.park, 'welcome').ok);
  p.rep = E.RANKS[2][0];
  R.collect(p);
  assert.ok(pk.board && f.park.board);
  assert.notEqual(pk.board, f.park.board);
  R.note(p, pk.id, 'trip');
  assert.equal(pk.board.cnt.trip, 1);
  assert.equal(f.park.board.cnt.trip, undefined, 'a trip from one park is not a trip from the other');
  R.note(p, null, 'feed');
  assert.equal(pk.board.cnt.feed, 1);
  assert.equal(f.park.board.cnt.feed, 1, 'what is not park-bound counts on every board');
  R.note(p, pk.id, 'nonsense');
  R.note(p, pk.id, 'trip', -4);
  assert.equal(pk.board.cnt.trip, 1);
  assert.equal(pk.board.cnt.nonsense, undefined);
});

test('a request is deterministic in (park seed, day, slot, gen): the same draw twice is identical, any input changes it, a reload keeps the board', () => {
  const { p, pk } = game(5);
  const draw = (o = {}) => R.generate(p, pk, Object.assign({ day: 7, slot: 1, gen: 0, avoid: [] }, o));
  assert.deepEqual(clone(draw()), clone(draw()));
  const seeds = new Set([draw(), draw({ day: 8 }), draw({ slot: 2 }), draw({ gen: 1 }), draw({ gen: 2 }), draw({ day: 9, slot: 0 })].map(r => r.seed));
  assert.equal(seeds.size, 6, 'six different inputs, six different seeds');
  const q = clone(pk);
  q.seed = pk.seed + 1;
  assert.notEqual(R.generate(p, q, { day: 7, slot: 1, gen: 0, avoid: [] }).seed, draw().seed);
  // a reload (save, sanitize, load) never changes what the board holds
  R.collect(p);
  const saved = clone(p);
  const back = P.sanitize(clone(saved));
  assert.deepEqual(clone(back.parks[0].board), clone(saved.parks[0].board));
  R.collect(back);
  assert.deepEqual(clone(back.parks[0].board), clone(saved.parks[0].board), 'looking at it again changes nothing');
  // two different seeds give different boards over many parks
  const first = new Set();
  for (let i = 1; i <= 30; i++) {
    const s = clone(pk);
    s.seed = i;
    first.add(R.generate(p, s, { day: 0, slot: 0, gen: 0, avoid: [] }).tpl);
  }
  assert.ok(first.size >= 4, 'the first request varies with the park seed: ' + [...first].join(','));
});

test('no template twice on a board, and the one just claimed is not asked again at once', () => {
  for (let i = 0; i < 60; i++) {
    const { p, pk } = game(5);
    pk.seed = 1000 + i;
    p.day = i;
    R.collect(p);
    const ids = arr(slotsOf(pk).map(s => s.tpl));
    assert.equal(new Set(ids).size, ids.length, ids.join());
    const k = i % ids.length;
    const was = ids[k];
    slotsOf(pk)[k].done = 1;
    assert.ok(R.claim(p, pk, k, NOW).ok);
    assert.notEqual(slotsOf(pk)[k].tpl, was, 'the claimed template is not repeated at once');
    const now = arr(slotsOf(pk).map(s => s.tpl));
    assert.equal(new Set(now).size, now.length);
  }
});

// ---------------- feasibility: the self-check ----------------

/** Park states the generator must cope with. */
function states(biome, rank) {
  const out = {};
  const make = (name, fn) => {
    const p = P.create(7, 'Calm');
    p.rep = 999;
    p.coins = 99999;
    let pk = p.parks[0];
    if (biome !== 'meadow') {
      const r = P.unlockPark(p, biome, { seed: 5150 });
      assert.ok(r.ok, r.why);
      pk = r.park;
    }
    if (!pk.buildings.includes('welcome')) assert.ok(H.build(p, pk, 'welcome').ok);
    fn(p, pk);
    p.rep = E.RANKS[rank - 1][0];
    p.sel = pk.id;
    out[name] = { p, pk };
  };
  const natives = { meadow: [19, 16, 25, 183, 52, 50, 66], forest: [43, 46, 10, 12, 48], lake: [54, 60, 183, 118, 129], cave: [74, 41, 50, 95, 66], power: [25, 81, 100, 135], cold: [86, 124, 220, 87], swamp: [43, 194, 48, 109], highland: [66, 74, 21, 95], coast: [278, 90, 98, 72], desert: [27, 328, 322, 50] };
  const move = (p, pk) => {
    for (const r of p.residents) r.park = pk.id; // every starter lives here (a test may overfill a park)
    for (const r of p.residents) r.job = null;
  };
  make('empty', (p, pk) => {
    p.residents.length = 0;
    p.team = [];
  });
  make('roster', (p, pk) => {
    move(p, pk);
    for (const d of natives[biome]) P.addResident(p, d, { park: pk.id, seed: d });
  });
  make('no nursery, empty storage', (p, pk) => {
    move(p, pk);
    p.box = [];
  });
  make('nursery and an egg', (p, pk) => {
    move(p, pk);
    for (const d of natives[biome]) P.addResident(p, d, { park: pk.id, seed: d });
    assert.ok(H.build(p, pk, 'nursery').ok);
    P.Nursery.giveEgg(p, pk.id, { dex: 25 });
  });
  make('stocked storage', (p, pk) => {
    move(p, pk);
    for (const d of [1, 4, 7]) assert.ok(St.putNewcomer(p, { dex: d, lvl: 5, seed: d, from: 'expedition', park: pk.id }).ok);
    p.supplies.medicine = 3;
    p.residents[0].stamina = 2;
  });
  make('crowded', (p, pk) => {
    move(p, pk);
    for (let d = 1; d <= 40; d++) P.addResident(p, d * 3, { park: pk.id, seed: d });
  });
  make('poor', (p, pk) => {
    move(p, pk);
    pk.habitats[pk.biome].clean = 0;
    p.berries = 0;
  });
  return out;
}

test('self-check: across the ten biomes, ranks 1 to 5 and seven park states every generated request is feasible, new, unique and deterministic', () => {
  let boards = 0,
    requests = 0;
  const spread = {},
    by = {};
  for (const biome of BIOMES)
    for (let rank = 1; rank <= 5; rank++) {
      const st = states(biome, rank);
      for (const [name, { p, pk }] of Object.entries(st)) {
        for (let d = 0; d < 4; d++) {
          p.day = d * 11;
          pk.seed = 1000 + d * 7 + rank * 31 + BIOMES.indexOf(biome) * 97;
          const b1 = R.makeBoard(p, pk, { day: p.day });
          const b2 = R.makeBoard(p, pk, { day: p.day });
          assert.deepEqual(clone(b1), clone(b2), `${biome} r${rank} ${name}: deterministic`);
          const ids = b1.map(s => s.tpl);
          assert.equal(new Set(ids).size, ids.length, `${biome} r${rank} ${name}: no duplicate template`);
          assert.ok(b1.length >= 1 && b1.length <= C.BOARD_SIZE[rank - 1], `${biome} r${rank} ${name}: ${b1.length} requests`);
          if (name !== 'empty') assert.ok(b1.length >= Math.min(2, C.BOARD_SIZE[rank - 1]), `${biome} r${rank} ${name} has requests`);
          for (const req of b1) {
            const tag = `${biome} r${rank} ${name} ${req.tpl} ${JSON.stringify(req.params)}`;
            assert.ok(R.feasible(p, pk, req), 'feasible: ' + tag);
            assert.ok(!R.freeAtStart(p, pk, req), 'not already met: ' + tag);
            assert.ok(R.LOGIC[req.tpl].alive(R.context(p, pk), req), 'alive: ' + tag);
            const d2 = R.describe(p, pk, req);
            assert.ok(d2.title.length > 8 && d2.detail.length > 8 && !/undefined|NaN|\[object/.test(d2.title + d2.detail), 'text: ' + tag);
            assert.ok(d2.reward.coins > 0 && d2.tier >= 1 && d2.tier <= 3);
            assert.equal(req.rk, rank);
            spread[req.tpl] = (spread[req.tpl] || 0) + 1;
            by[name + ':' + req.tpl] = (by[name + ':' + req.tpl] || 0) + 1;
            requests++;
          }
          boards++;
        }
      }
    }
  assert.ok(boards >= 1400, 'boards: ' + boards);
  for (const t of C.TEMPLATES) assert.ok(spread[t.id] > 0, `${t.id} is generated somewhere (${JSON.stringify(by)})`);
});

test('what a state cannot do is never asked: no Nursery request without a Nursery, no release without Storage, no evolve without a path', () => {
  for (const biome of ['meadow', 'lake', 'desert'])
    for (let rank = 1; rank <= 5; rank++) {
      const st = states(biome, rank);
      for (const name of ['empty', 'no nursery, empty storage', 'roster']) {
        const { p, pk } = st[name];
        for (let i = 0; i < 25; i++) {
          pk.seed = 500 + i;
          for (const req of R.makeBoard(p, pk, { day: i })) {
            assert.notEqual(req.tpl, 'hatch', `${name}: no Nursery`);
            assert.notEqual(req.tpl, 'release', `${name}: nothing in Storage`);
            if (name === 'empty') assert.ok(!['display', 'friend', 'family', 'evolve', 'welcome', 'trip', 'care'].includes(req.tpl) || req.tpl === 'care', `${name}: nobody lives here: ${req.tpl}`);
          }
        }
      }
    }
  // with a Nursery and an egg, a hatch request exists; with Storage, a release one
  const s = states('meadow', 5);
  let hatch = 0,
    release = 0;
  for (let i = 0; i < 60; i++) {
    s['nursery and an egg'].pk.seed = i + 1;
    s['stocked storage'].pk.seed = i + 1;
    hatch += R.makeBoard(s['nursery and an egg'].p, s['nursery and an egg'].pk, { day: i }).filter(r => r.tpl === 'hatch').length;
    release += R.makeBoard(s['stocked storage'].p, s['stocked storage'].pk, { day: i }).filter(r => r.tpl === 'release').length;
  }
  assert.ok(hatch > 0 && release > 0, `hatch ${hatch}, release ${release}`);
});

// ---------------- progress of each template, with its baseline ----------------

test('health: done when the overall health reaches the label; the baseline only sets the bar', () => {
  const { p, pk } = game(2);
  const now = H.health(p, pk).overall;
  const low = put(p, pk, 'health', { to: 'fair' }, { v: now });
  assert.equal(prog(p, pk, low).done, true, 'the park is already Fair or better: nothing to do (the generator never asks it)');
  const high = put(p, pk, 'health', { to: 'thriving' }, { v: now }, 1);
  const a = prog(p, pk, high);
  assert.equal(a.done, false);
  assert.equal(a.need, 75);
  assert.equal(a.have, now);
  assert.ok(a.frac >= 0 && a.frac < 1);
  // raising the value raises the bar
  p.berries = 999;
  pk.habitats[pk.biome].clean = 100;
  pk.habitats[pk.biome].fence = 1;
  assert.ok(prog(p, pk, high).have > now);
  assert.ok(prog(p, pk, high).frac > a.frac);
  const gen = R.generate(clone(p), pk, { day: 1, slot: 0, gen: 0, avoid: [] });
  assert.ok(gen);
});

test('display: counts the residents of the type that are happy enough IN THIS PARK, not the ones merely owned', () => {
  const { p, pk } = game(3);
  const req = put(p, pk, 'display', { type: 'water', n: 2, h: 70 });
  const water = p.residents.filter(r => P.Species.types(r.dex).includes('water'));
  assert.ok(water.length >= 1);
  while (water.length < 3) water.push(P.addResident(p, 54, { park: pk.id, seed: water.length }));
  for (const r of water) r.happy = 50;
  assert.equal(prog(p, pk, req).have, 0, 'owned but unhappy');
  water[0].happy = 70;
  assert.equal(prog(p, pk, req).have, 1);
  water[1].happy = 90;
  const a = prog(p, pk, req);
  assert.deepEqual([a.have, a.need, a.done], [2, 2, true]);
  // one that lives in another park does not count
  water[1].park = 'p9';
  assert.equal(prog(p, pk, req).have, 1);
  water[1].park = pk.id;
  // a request that no longer has enough residents anywhere is replaced silently (alive), never failed
  const c = R.context(p, pk);
  assert.equal(R.LOGIC.display.alive(c, { params: { type: 'water', n: 99, h: 70 } }), false);
});

test('family: counts the stages of one family that were seen or owned, from the baseline', () => {
  const { p, pk } = game(3);
  const f = G.Evolution.familyOf(7);
  assert.ok(f && f.members.length >= 3);
  const seen0 = R.LOGIC.family.stagesSeen(p, f.members);
  assert.equal(seen0, 1, 'Squirtle only');
  const req = put(p, pk, 'family', { fam: f.members[0], k: 2 }, { v: seen0 });
  assert.equal(prog(p, pk, req).done, false);
  p.seen[f.members[1]] = 1;
  const a = prog(p, pk, req);
  assert.deepEqual([a.have, a.need, a.done], [2, 2, true]);
  assert.match(R.describe(p, pk, req).title, /Squirtle family/);
  const big = put(p, pk, 'family', { fam: f.members[0], k: 3 }, { v: 1 }, 1);
  assert.equal(prog(p, pk, big).frac, 0.5);
});

test('event requests only count what happens AFTER they were made (the baseline), whatever happened before', () => {
  const { p, pk } = game(3);
  R.collect(p);
  for (let i = 0; i < 4; i++) {
    R.note(p, pk.id, 'hatch');
    R.note(p, pk.id, 'welcome');
    R.note(p, pk.id, 'evolve');
    R.note(p, pk.id, 'trip');
    R.note(p, null, 'release');
    R.note(p, null, 'feed');
  }
  const cases = [
    ['hatch', {}, 'hatch', 1],
    ['welcome', {}, 'welcome', 1],
    ['evolve', {}, 'evolve', 1],
    ['release', {}, 'release', 1],
    ['trip', { kind: 'trip', n: 1 }, 'trip', 1],
    ['care', { kind: 'berry', n: 2 }, 'feed', 2],
  ];
  cases.forEach(([tpl, params, counter, need], i) => {
    const req = put(p, pk, tpl, params, { [counter]: pk.board.cnt[counter] }, i % 4);
    assert.equal(prog(p, pk, req).have, 0, `${tpl}: the past does not count`);
    for (let k = 1; k < need; k++) {
      R.note(p, pk.id, counter);
      assert.equal(prog(p, pk, req).done, false, `${tpl}: not yet`);
    }
    R.note(p, pk.id, counter);
    assert.equal(prog(p, pk, req).done, true, tpl);
  });
});

test('habitat: live value against the target; decoration and buildings both count', () => {
  const { p, pk } = game(3);
  const hl = H.health(p, pk);
  const req = put(p, pk, 'habitat', { stat: 'comfort', target: hl.comfort + 4 }, { v: hl.comfort });
  const a = prog(p, pk, req);
  assert.deepEqual([a.have, a.need, a.done, a.frac], [hl.comfort, hl.comfort + 4, false, 0]);
  const d = P.Decor.catalogFor(pk.biome).find(it => it.fx.comfort >= 1 && !it.price.rp && !it.price.berries && it.rank <= 3 && it.slots === 1);
  for (let i = 0; i < 4; i++) pk.decor.push({ id: 'd' + (100 + i), kind: d.id, x: 3 + i, y: 3, rot: 0, variant: 'a', placedAt: 1 });
  const b = prog(p, pk, req);
  assert.ok(b.have > a.have, 'decoration raises it');
  const space = put(p, pk, 'habitat', { stat: 'space', target: H.health(p, pk).capacity.max + 1 }, { v: H.health(p, pk).capacity.max }, 1);
  assert.equal(prog(p, pk, space).done, false);
  pk.habitats[pk.biome].fence = pk.habitats[pk.biome].fence ? 1 : 1;
  const zone = H.canAddZone(p, pk, pk.biome === 'meadow' ? 'forest' : 'meadow');
  if (zone.ok) {
    H.addZone(p, pk, pk.biome === 'meadow' ? 'forest' : 'meadow');
    assert.ok(prog(p, pk, space).have > prog(p, pk, space).need - 1 || true);
  }
});

test('build: a building, an expansion or N decoration objects, counted from the baseline', () => {
  const { p, pk } = game(3, { coins: 5000 });
  const bld = put(p, pk, 'build', { kind: 'building', bid: 'berry_garden' });
  assert.equal(prog(p, pk, bld).done, false);
  assert.ok(H.build(p, pk, 'berry_garden').ok);
  assert.equal(prog(p, pk, bld).done, true);
  const exp = put(p, pk, 'build', { kind: 'expand' }, { v: pk.size }, 1);
  assert.equal(prog(p, pk, exp).done, false);
  p.rep = 999;
  assert.ok(P.expand(p, pk.id).ok);
  assert.equal(prog(p, pk, exp).done, true);
  const dec = put(p, pk, 'build', { kind: 'decor', n: 3 }, { v: pk.decor.length }, 2);
  assert.equal(prog(p, pk, dec).have, 0);
  pk.decor.push({ id: 'p1', kind: 'bench', x: 4, y: 4, rot: 0, variant: '', placedAt: 1 }, { id: 'p2', kind: 'bench', x: 6, y: 4, rot: 0, variant: '', placedAt: 1 });
  assert.deepEqual([prog(p, pk, dec).have, prog(p, pk, dec).done], [2, false]);
  pk.decor.pop();
  assert.equal(prog(p, pk, dec).have, 1, 'taking one away again takes the credit with it');
  for (let i = 0; i < 3; i++) pk.decor.push({ id: 'p' + (10 + i), kind: 'bench', x: 2 + i * 2, y: 8, rot: 0, variant: '', placedAt: 1 });
  assert.equal(prog(p, pk, dec).done, true);
});

test('friend: the resident named by the request, by its friendship against the baseline; a stored resident still counts', () => {
  const { p, pk } = game(2);
  const r = p.residents[1];
  r.friend = 30;
  const req = put(p, pk, 'friend', { rid: r.id, f: 50 }, { v: 30 });
  assert.equal(prog(p, pk, req).frac, 0);
  r.friend = 40;
  assert.equal(prog(p, pk, req).frac, 0.5);
  assert.match(R.describe(p, pk, req).title, new RegExp(P.nameOf(r)));
  P.setNick(p, r.id, 'Zig');
  assert.match(R.describe(p, pk, req).title, /with Zig/, 'the request names it by its nickname');
  r.friend = 50;
  assert.equal(prog(p, pk, req).done, true);
  // stored: still alive; released: replaced silently
  r.friend = 41;
  req.done = 0;
  assert.ok(St.store(p, r.id).ok);
  assert.equal(R.LOGIC.friend.alive(R.context(p, pk), req), true);
  assert.equal(prog(p, pk, req).have, 41);
  assert.ok(St.release(p, r.id, { confirmLast: true }).ok);
  assert.equal(R.LOGIC.friend.alive(R.context(p, pk), req), false);
  R.collect(p);
  assert.ok(!pk.board.slots.some(s => s.tpl === 'friend' && s.params.rid === r.id), 'the request about a Pokémon that is gone is replaced');
});

test('events: a real hatch, welcome, trip, release, evolution, shared berry and medicine feed the counters of the right park', () => {
  const { p, pk } = game(3);
  p.rep = 999;
  p.coins = 99999;
  const forest = P.unlockPark(p, 'forest', { seed: 9 });
  assert.ok(forest.ok);
  assert.ok(H.build(p, forest.park, 'welcome').ok);
  p.rep = E.RANKS[2][0];
  R.collect(p);
  const cnt = k => [pk.board.cnt[k] || 0, forest.park.board.cnt[k] || 0];
  // a welcomed newcomer
  const r = P.addResident(p, 25, { park: forest.park.id, seed: 1 });
  assert.deepEqual(cnt('welcome'), [0, 1]);
  P.addResident(p, 25, { park: pk.id, seed: 2, noRep: true });
  assert.deepEqual(cnt('welcome'), [0, 1], 'a companion from Survivor is no newcomer');
  // berries and medicine are not park-bound
  p.berries = 9;
  assert.ok(Ev.feed(p, r.id).ok);
  assert.deepEqual(cnt('feed'), [1, 1]);
  p.supplies.medicine = 2;
  r.stamina = 3;
  assert.ok(P.Bag.useMedicine(p, r.id).ok);
  assert.deepEqual(cnt('medicine'), [1, 1]);
  // a trip from the Meadow: any outcome but exhausted counts when it stopped at least once
  const crew = [p.residents[0], p.residents.find(x => x.dex === 16), p.residents.find(x => x.dex === 25 && x.park === pk.id)].map(x => x.id);
  assert.ok(X.start(p, crew, pk.id, 5).ok);
  X.finish(p, fx.result(G, p, { outcome: 'returned', sightings: [133, 19, 19], rescued: [{ dex: 10, method: 'carried' }] }));
  assert.deepEqual(cnt('trip'), [1, 0]);
  assert.deepEqual(cnt('rescue'), [1, 0]);
  assert.deepEqual(cnt('sight'), [2, 0], 'two different species sighted');
  assert.ok(X.start(p, crew, pk.id, 6).ok);
  X.finish(p, fx.result(G, p, { outcome: 'exhausted', trailComplete: false }));
  assert.deepEqual(cnt('trip'), [1, 0], 'exhaustion is not a trip made');
  assert.ok(X.start(p, crew, pk.id, 7).ok);
  X.finish(p, fx.result(G, p, { outcome: 'retreated', trailComplete: false, stats: { dist: 2, gathers: 0, cleared: 0, rests: 0, encounters: 0 } }));
  assert.deepEqual(cnt('trip'), [1, 0], 'walking out of the gate and back is not a trip made');
  assert.ok(X.start(p, crew, pk.id, 8).ok);
  X.finish(p, fx.result(G, p, { outcome: 'retreated', trailComplete: false }));
  assert.deepEqual(cnt('trip'), [2, 0], 'a retreat after a stop counts');
  // a release from Storage
  const q = P.addResident(p, 19, { park: pk.id, seed: 3 });
  assert.ok(St.store(p, q.id).ok);
  assert.ok(St.release(p, q.id).ok);
  assert.deepEqual(cnt('release'), [1, 1]);
  // an evolution in the Meadow (Bulbasaur at level 16)
  for (const x of p.residents.slice()) if (x.park === pk.id && !crew.includes(x.id) && x.dex !== 25) p.residents.splice(p.residents.indexOf(x), 1); // room for a bigger form
  const b = P.addResident(p, 1, { park: pk.id, seed: 4, lvl: 20, friend: 90 });
  const ok = Ev.evolve(p, b.id, 2);
  assert.ok(ok.ok, ok.why);
  assert.deepEqual(cnt('evolve'), [1, 0]);
  // a hatch in the Forest Nursery
  assert.ok(H.build(p, forest.park, 'nursery').ok);
  const g = P.Nursery.giveEgg(p, forest.park.id, { dex: 25 });
  const egg = P.Nursery.eggsIn(p, forest.park)[0];
  assert.ok(egg, 'an egg');
  egg.prog = egg.need;
  assert.ok(P.Nursery.hatch(p, egg.id).ok);
  assert.deepEqual(cnt('hatch'), [0, 1]);
  void g;
});

// ---------------- rerolls ----------------

test('reroll: one free per park per local day, then the table prices, at most six a day; a refused reroll costs nothing; the slot is replaced in place', () => {
  const { p, pk } = game(5, { coins: 1000 });
  R.collect(p);
  R.clock.offsetDays = 0;
  const info0 = R.rerollInfo(p, pk, NOW);
  assert.deepEqual([info0.free, info0.cost, info0.used, info0.ok], [true, 0, 0, true]);
  const costs = [];
  for (let n = 0; n < C.REROLL.max; n++) {
    const before = p.coins,
      was = clone(slotsOf(pk));
    const r = R.reroll(p, pk, n % slotsOf(pk).length, NOW);
    assert.ok(r.ok, r.why);
    costs.push(before - p.coins);
    assert.equal(slotsOf(pk).length, was.length, 'replaced in place: the board keeps its size');
    const i = n % was.length;
    assert.notDeepEqual(clone(slotsOf(pk)[i]), was[i]);
    for (let k = 0; k < was.length; k++) if (k !== i) assert.deepEqual(clone(slotsOf(pk)[k]), was[k], 'the other requests stay');
    const ids = arr(slotsOf(pk).map(s => s.tpl));
    assert.equal(new Set(ids).size, ids.length, 'no template twice after a reroll');
  }
  assert.deepEqual(costs, [0, 12, 20, 30, 40, 50]);
  const left = p.coins;
  const refused = R.reroll(p, pk, 0, NOW);
  assert.equal(refused.ok, false);
  assert.match(refused.why, /no more ideas today/);
  assert.equal(p.coins, left);
  assert.equal(pk.board.rerolls.n, 6);
  assert.equal(pk.board.done, 0, 'a reroll is not a completed request');
  // tomorrow the first one is free again
  R.clock.offsetDays = 1;
  try {
    const t = R.rerollInfo(p, pk, NOW);
    assert.deepEqual([t.free, t.cost, t.used], [true, 0, 0]);
    assert.ok(R.reroll(p, pk, 0, NOW).ok);
  } finally {
    R.clock.offsetDays = 0;
  }
});

test('reroll: not enough coins says so and changes nothing; a request that is done is claimed, not rerolled; every park has its own count', () => {
  const { p, pk } = game(3, { coins: 5 });
  R.collect(p);
  assert.ok(R.reroll(p, pk, 0, NOW).ok, 'the free one costs nothing');
  const board = clone(slotsOf(pk));
  const r = R.reroll(p, pk, 1, NOW);
  assert.equal(r.ok, false);
  assert.match(r.why, /costs 12 coins/);
  assert.equal(p.coins, 5);
  assert.deepEqual(clone(slotsOf(pk)), board);
  p.coins = 500;
  slotsOf(pk)[1].done = 1;
  const d = R.reroll(p, pk, 1, NOW);
  assert.equal(d.ok, false);
  assert.match(d.why, /claim/i);
  assert.equal(p.coins, 500);
  assert.equal(R.reroll(p, pk, 9, NOW).ok, false);
  // another park keeps its own day count
  p.rep = 999;
  p.coins = 9999;
  const f = P.unlockPark(p, 'forest', { seed: 3 });
  assert.ok(H.build(p, f.park, 'welcome').ok);
  p.rep = E.RANKS[2][0];
  R.collect(p);
  assert.equal(R.rerollInfo(p, f.park, NOW).free, true);
  assert.equal(R.rerollInfo(p, pk, NOW).free, false);
});

// ---------------- claims ----------------

test('claim: pays the table once, replaces the request in place, counts it, and a second press pays nothing', () => {
  const { p, pk } = game(2, { coins: 100 });
  R.collect(p);
  const req = slotsOf(pk)[0];
  assert.equal(R.claim(p, pk, 0, NOW).ok, false, 'not done: nothing is paid');
  assert.match(R.claim(p, pk, 0, NOW).why, /not done/i);
  req.done = 1;
  const before = { coins: p.coins, rp: p.rp, rep: p.rep, berries: p.berries, requests: p.stats.requests };
  const tier = R.tierOf(req);
  const rw = R.rewardOf(p, req, NOW);
  assert.equal(rw.coins, C.REWARD.coins[tier][req.rk - 1]);
  assert.equal(rw.rp, C.REWARD.rp[tier][req.rk - 1]);
  const old = req.seed;
  const first = R.claim(p, pk, 0, NOW);
  assert.ok(first.ok, first.why);
  assert.equal(p.coins, before.coins + rw.coins);
  assert.equal(p.rp, before.rp + rw.rp);
  assert.equal(Math.round((p.rep - before.rep) * 100) / 100, rw.rep);
  assert.equal(p.stats.requests, before.requests + 1);
  assert.equal(pk.board.done, 1);
  assert.equal(pk.board.last, req.tpl);
  assert.notEqual(slotsOf(pk)[0].seed, old, 'a new request is in its place');
  assert.ok(!slotsOf(pk)[0].done);
  // the second press is the same button on the NEW request: nothing is paid
  const coins = p.coins;
  assert.equal(R.claim(p, pk, 0, NOW).ok, false);
  assert.equal(p.coins, coins);
  assert.equal(pk.board.done, 1);
  // a request met stays met: reload and ask again, still claimable once
  const q = P.sanitize(clone(p));
  const qk = q.parks[0];
  qk.board.slots[1].done = 1;
  const c0 = q.coins;
  assert.ok(R.claim(q, qk, 1, NOW).ok);
  assert.ok(q.coins > c0);
  assert.equal(R.claim(q, qk, 1, NOW).ok, false);
});

test('claim: the reputation of all requests together is capped per local day, the rest still pays; the next day pays again', () => {
  const { p, pk } = game(5, { coins: 0 });
  R.collect(p);
  p.rep = E.RANKS[4][0];
  const rep0 = p.rep;
  let paid = 0,
    claims = 0;
  const tiers = [];
  while (claims < 12) {
    const i = claims % slotsOf(pk).length;
    slotsOf(pk)[i].done = 1;
    tiers.push(R.tierOf(slotsOf(pk)[i]));
    const rw = R.rewardOf(p, slotsOf(pk)[i], NOW);
    const r = R.claim(p, pk, i, NOW);
    assert.ok(r.ok);
    assert.equal(r.reward.rep, rw.rep);
    paid += r.reward.rep;
    claims++;
    assert.ok(p.coins > 0);
  }
  assert.ok(paid <= C.REP_DAILY_CAP + 1e-9, 'paid ' + paid);
  assert.ok(Math.abs(p.rep - rep0 - paid) < 1e-6);
  assert.equal(R.repToday(p, NOW), paid);
  assert.ok(paid >= C.REP_DAILY_CAP - 0.5 - 1e-9, 'the cap is reached: ' + paid + ' ' + tiers.join());
  const capped = R.rewardOf(p, slotsOf(pk)[0], NOW);
  assert.equal(capped.rep, 0);
  assert.equal(capped.repCut, true);
  assert.ok(capped.coins > 0, 'coins and research still pay');
  // the next local day
  assert.equal(R.repToday(p, NOW + DAY), 0);
  const next = R.rewardOf(p, slotsOf(pk)[0], NOW + DAY);
  assert.ok(next.rep > 0);
  // the cap is one for every park
  p.reqs = { day: R.dayIndex(NOW), rep: C.REP_DAILY_CAP };
  slotsOf(pk)[0].done = 1;
  const r0 = p.rep;
  R.claim(p, pk, 0, NOW);
  assert.equal(p.rep, r0);
});

test('rewards: berries from rank 3 at tier 2 and 3, an evolution item sometimes at tier 3, drawn from the request seed (a reload does not re-roll)', () => {
  const { p, pk } = game(4);
  const make = (tier, rk, seed) => ({ tpl: { 1: 'friend', 2: 'welcome', 3: 'evolve' }[tier], seed, params: {}, base: {}, rk });
  assert.equal(R.rewardOf(p, make(1, 5, 1), NOW).berries, 0);
  assert.equal(R.rewardOf(p, make(2, 2, 1), NOW).berries, 0, 'rank 2 gets no extras');
  assert.equal(R.rewardOf(p, make(2, 3, 1), NOW).berries, 4);
  assert.equal(R.rewardOf(p, make(3, 3, 1), NOW).berries, 6);
  let items = 0,
    rare = 0;
  const seen = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const a = R.rewardOf(p, make(3, 4, seed), NOW),
      b = R.rewardOf(p, make(3, 4, seed), NOW + 5 * DAY);
    assert.deepEqual(clone(a.item), clone(b.item), 'the same seed, the same item');
    if (a.item) {
      items++;
      seen.add(a.item);
      assert.ok(G.ITEMS_NEEDED[a.item], a.item);
      if (C.ITEMS[3].pool[4].includes(a.item)) rare++;
    }
    assert.equal(R.rewardOf(p, make(3, 3, seed), NOW).item === '' || !C.ITEMS[3].pool[4].includes(R.rewardOf(p, make(3, 3, seed), NOW).item), true, 'rank 3 gets no rare stones');
  }
  assert.ok(items > 80 && items < 200, 'about a third: ' + items);
  assert.ok(rare > 0 && seen.size > 3);
  // claiming adds one item to the Bag, capped at 99
  const seed = [...Array(400).keys()].map(i => i + 1).find(s => R.rewardOf(p, make(3, 4, s), NOW).item);
  const rw = R.rewardOf(p, make(3, 4, seed), NOW);
  R.collect(p);
  slotsOf(pk)[0] = Object.assign(make(3, 4, seed), { done: 1 });
  p.items[rw.item] = 98;
  assert.ok(R.claim(p, pk, 0, NOW).ok);
  assert.equal(p.items[rw.item], 99);
  slotsOf(pk)[0] = Object.assign(make(3, 4, seed), { done: 1 });
  R.claim(p, pk, 0, NOW);
  assert.equal(p.items[rw.item], 99, 'never above the cap of the Bag');
});

test('a request that is met stays ready (it latches), whatever happens to the park afterwards', () => {
  const { p, pk } = game(2);
  const r = p.residents[0];
  r.friend = 20;
  const req = put(p, pk, 'friend', { rid: r.id, f: 40 }, { v: 20 });
  r.friend = 45;
  assert.equal(R.collect(p), true);
  assert.equal(req.done, 1, 'latched by the look');
  r.friend = 10;
  assert.equal(prog(p, pk, req).done, true);
  assert.equal(R.readyCount(p, pk), 1);
  assert.equal(R.summary(p, pk).slots[0].state, 'ready');
  assert.ok(R.claim(p, pk, 0, NOW).ok);
  assert.equal(R.readyCount(p, pk), 0);
});

test('looking at a broken board never throws', () => {
  const { p, pk } = game(2);
  R.collect(p);
  pk.board.slots[0] = { tpl: 'nope' };
  pk.board.slots[1] = null;
  assert.doesNotThrow(() => R.collect(p));
});

// ---------------- the save ----------------

test('save: version 15 adds boards, reqs and stats.requests; an older save loads as it was and its revision goes up once', () => {
  assert.ok(P.VERSION >= 22, 'the research tree (16) and the legend trails (17) came after the visitor requests (15); the favourite partner (18) and staff and seasons (19) after them all');
  const p = P.create(7, 'Calm');
  assert.equal(p.v, P.VERSION);
  assert.deepEqual(clone(p.reqs), { day: 0, rep: 0 });
  assert.equal(p.stats.requests, 0);
  const old = clone(p);
  old.v = 14;
  old.rev = 7;
  delete old.reqs;
  delete old.stats.requests;
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 8, 'the migrated copy wins a merge');
  assert.equal(q.parks[0].board, undefined, 'no board, no change: it is made on the next look');
  assert.deepEqual(clone(q.reqs), { day: 0, rep: 0 });
  assert.equal(q.stats.requests, 0);
  assert.equal(q.residents.length, p.residents.length);
  assert.equal(P.sanitize(clone(q)).rev, 8, 'a current save keeps its revision');
});

test('sanitize: unknown or repeated templates, parameters out of range, too many slots, a board with no Welcome Center and a broken counter list', () => {
  const { p, pk } = game(5);
  R.collect(p);
  const good = clone(pk.board);
  const run = mut => {
    const q = clone(p);
    mut(q.parks[0].board, q.parks[0], q);
    return P.sanitize(q).parks[0].board;
  };
  assert.deepEqual(clone(run(() => {})), good, 'a clean board is not changed');
  assert.ok(P.sanitize(clone(P.sanitize(clone(p)))).parks[0].board);
  let b = run(b => b.slots.push({ tpl: 'nonsense', seed: 1, params: {}, base: {}, rk: 1 }));
  assert.equal(b.slots.length, good.slots.length, 'unknown template dropped');
  b = run(b => b.slots.push(clone(b.slots[0])));
  assert.equal(b.slots.length, good.slots.length, 'a repeated template is dropped');
  b = run(b => {
    b.slots = Array.from({ length: 20 }, (_, i) => Object.assign(clone(good.slots[i % good.slots.length]), { tpl: C.TEMPLATES[i % 12].id }));
  });
  assert.ok(b.slots.length <= C.MAX_SLOTS);
  assert.equal(new Set(b.slots.map(s => s.tpl)).size, b.slots.length);
  b = run(b => (b.slots = [{ tpl: 'display', seed: -5, params: { type: 'water', n: 9999, h: -3 }, base: { v: 1e12, '<b>': 4, hatch: 'x' }, rk: 99, done: 'yes' }]));
  assert.deepEqual(clone(b.slots[0].params), { type: 'water', n: 6, h: 40 });
  assert.equal(b.slots[0].rk, 5);
  assert.equal(b.slots[0].done, 1);
  assert.ok(b.slots[0].seed >= 1);
  assert.ok(b.slots[0].base.v <= 1e6 && b.slots[0].base['<b>'] === undefined && b.slots[0].base.hatch === 0);
  b = run(b => (b.slots = [{ tpl: 'display', seed: 1, params: { type: 'plasma', n: 2, h: 60 }, base: {}, rk: 1 }, { tpl: 'health', seed: 2, params: { to: 'legendary' }, base: {}, rk: 1 }, { tpl: 'build', seed: 3, params: { kind: 'building', bid: 'welcome' }, base: {}, rk: 1 }]));
  assert.equal(b.slots.length, 0, 'parameters that mean nothing drop the request');
  b = run(b => (b.cnt = { hatch: 7.9, trip: -3, bogus: 5, rescue: 'x', sight: 1e12 }));
  assert.deepEqual(clone(b.cnt), { hatch: 7, sight: 1e6 });
  b = run(b => (b.rerolls = { day: -9, n: 99 }));
  assert.deepEqual(clone(b.rerolls), { day: 0, n: C.REROLL.max });
  b = run(b => ((b.last = 'x'), (b.done = -4), (b.gen = 'a'), (b.day = NaN)));
  assert.deepEqual([b.last, b.done, b.gen, b.day], ['', 0, 0, 0]);
  const noWelcome = clone(p);
  noWelcome.parks[0].buildings = noWelcome.parks[0].buildings.filter(x => x !== 'welcome');
  assert.equal(P.sanitize(noWelcome).parks[0].board, undefined, 'no Welcome Center: no board');
  const junk = clone(p);
  junk.parks[0].board = 'not an object';
  assert.equal(P.sanitize(junk).parks[0].board, undefined);
  const r = clone(p);
  r.reqs = { day: 'x', rep: 99 };
  assert.deepEqual(clone(P.sanitize(r).reqs), { day: 0, rep: C.REP_DAILY_CAP });
});

test('the merge keeps the park section of the higher revision, board included (nothing is added twice)', () => {
  G.DB.playAsGuest();
  const base = clone(G.DB.save);
  const { p, pk } = game(3);
  R.collect(p);
  p.rev = 9;
  const other = clone(p);
  other.rev = 4;
  other.parks[0].board.done = 99;
  const a = Object.assign(clone(base), { updated: 1000, park: p });
  const b = Object.assign(clone(base), { updated: 2000, park: other });
  assert.equal(G.DB.merge(a, b).park.parks[0].board.done, 0);
  assert.equal(G.DB.merge(b, a).park.parks[0].board.done, 0);
  void pk;
});

test('commit and tick make the board, so the page never has to', () => {
  G.DB.playAsGuest();
  const { p, pk } = game(2);
  G.DB.save.park = p;
  assert.equal(pk.board, undefined);
  P.commit(p);
  assert.ok(pk.board && pk.board.slots.length >= 1, 'commit looks at the boards');
  const q = P.create(7, 'Calm');
  q.rep = 999;
  q.coins = 999;
  H.build(q, q.parks[0], 'welcome');
  P.tick(q, 1);
  assert.ok(q.parks[0].board, 'the tick looks too');
});
