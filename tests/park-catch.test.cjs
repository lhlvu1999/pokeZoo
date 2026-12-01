// Headless tests of the catch scene's three additions (design doc 5.4): BALL TIERS (js/park/balls.js), the KNOCK OUT
// (js/park/catch.js, numbers in catch-config.js) and the notes, the "what to do" line and the help (js/park/catch-help.js).
// The words are tested as data: the DOM only draws them (tests/park-ui.test.cjs checks the drawing).
//   node --test tests/park-catch.test.cjs
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park,
  X = P.Expedition,
  C = P.Catch,
  CH = P.CatchHelp,
  BL = P.Balls,
  CC = P.CatchConfig,
  E = P.Economy,
  Host = P.ExploreHost,
  Ex = G.Explore;
const clone = fx.clone;
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);

/** A park game and its standard team (starter, Pidgey the Scout, Pikachu the Charmer), all in the Meadow. */
function ready(starter = 7) {
  const p = P.create(starter, 'Calm');
  return { p, team: [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id] };
}
/** The scene of wild Pokémon `i` of the meadow's pool (seeded), with a bag of berries and balls per tier. */
function mk(o = {}) {
  const g = ready();
  if (o.noScout) for (const id of g.team) P.find(g.p, id).role = 'Battler';
  const bag = { berries: o.berries != null ? o.berries : 4, tiers: Object.assign(BL.fresh(0), o.tiers || { poke: 3 }) };
  fx.scene(G, g.p, g.team, 'p1', o.seed || 11, o.i || 0, Object.assign({}, o.payload, { bag }));
  const exp = g.p.expedition;
  if (o.enc) Object.assign(exp.enc, o.enc);
  return Object.assign(g, { exp, enc: exp.enc });
}
/** Species data is shared by every test: a test that changes a species' base catch confidence gets it back afterwards. */
const restore = [];
const setBase = (dex, v) => {
  const sp = P.Species.get(dex);
  restore.push([sp, sp.catchBase]);
  sp.catchBase = v;
};
afterEach(() => restore.splice(0).reverse().forEach(([sp, v]) => (sp.catchBase = v)));

// ---------------- the ball table ----------------

test('balls: the table has four tiers in order, every number in data, icons from the gacha set', () => {
  assert.deepEqual(clone(BL.TIERS), ['poke', 'great', 'ultra', 'master']);
  let prev = null;
  for (const t of BL.TIERS) {
    const b = BL.BALLS[t];
    assert.ok(b.name && b.short && b.blurb && b.icon && Number.isInteger(b.cap) && b.cap >= 1 && b.rank >= 1, t);
    if (prev) {
      assert.ok(b.guaranteed || b.mult >= prev.mult, `${t} is never worse than the tier before it`);
      assert.ok(b.rank >= prev.rank, `${t} needs the same rank or higher`);
      assert.ok(b.guaranteed || b.mult > prev.mult, `${t} adds something`);
    }
    prev = b;
  }
  assert.deepEqual(
    clone(BL.TIERS.map(t => BL.BALLS[t].mult)),
    [1, 1.5, 2, 1],
    'x1, x1.5, x2; the Master Ball is "guaranteed" instead of a multiplier'
  );
  assert.equal(BL.BALLS.poke.craft, null, 'Poké Balls are bought in the shop');
  assert.equal(E.SHOP.ball.cost, 15);
  assert.ok(BL.BALLS.master.guaranteed && BL.BALLS.master.cap === 1 && BL.BALLS.master.rank === E.RANKS.length, 'the Master Ball: top rank, one at a time');
  // The icons exist in the interface kit (the gacha's rarity balls).
  const icons = require('node:fs').readFileSync(require('node:path').join(fx.root, 'js/ui/icons.js'), 'utf8');
  for (const t of BL.TIERS) assert.ok(new RegExp(`\\b${BL.BALLS[t].icon}: \\{`).test(icons), `icon ${BL.BALLS[t].icon}`);
});

// ---------------- odds math ----------------

test('odds: a better ball never lowers the odds; Poké x1, Great x1.5, Ultra x2 (capped), Master always', () => {
  for (let base = 0.05; base <= 0.95001; base += 0.01) {
    const v = BL.TIERS.map(t => BL.chance(base, t));
    assert.equal(v[0], base, 'a Poké Ball does not change the odds');
    for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1] - 1e-12, `tier ${i} >= tier ${i - 1} at ${base}`);
    assert.ok(Math.abs(v[1] - Math.min(BL.MAX_ODDS, base * 1.5)) < 1e-9);
    assert.ok(Math.abs(v[2] - Math.min(BL.MAX_ODDS, base * 2)) < 1e-9);
    assert.equal(v[3], 1);
    assert.ok(v.every(x => x >= base && x <= 1));
    assert.ok(v[1] <= BL.MAX_ODDS && v[2] <= BL.MAX_ODDS, 'a boosted ball never makes a catch certain');
  }
  assert.equal(BL.chance(0.3, 'nonsense'), 0.3, 'unknown ball = no change');
});

test('odds: the scene lists the ball bonus as a factor, keeps the odds without it, and the labels are the same four', () => {
  const g = mk({ tiers: { poke: 2, great: 2, ultra: 2, master: 1 } });
  const none = C.confidence(g.p, g.exp);
  assert.equal(none.ball, null);
  assert.ok(!none.factors.some(f => f.ball), 'Befriend has no ball factor');
  const sum = f => f.filter(x => !x.ball).reduce((t, x) => t + x.v, 0);
  let last = none.value;
  for (const t of BL.TIERS) {
    const c = C.confidence(g.p, g.exp, { ball: t });
    assert.equal(c.base, none.value, 'the base is the odds without the ball');
    assert.ok(c.value >= last - 1e-12, t + ' never lowers');
    last = c.value;
    const f = c.factors.filter(x => x.ball);
    assert.equal(f.length, 1, 'exactly one ball factor');
    assert.ok(f[0].text.includes(BL.BALLS[t].name));
    assert.equal(f[0].v, Math.round((c.value - c.base) * 100), 'the factor is the bonus in points');
    assert.ok(['Low', 'Fair', 'Good', 'Excellent'].includes(c.label));
    assert.equal(c.label, C.labelOf(c.value));
  }
  assert.equal(C.confidence(g.p, g.exp, { ball: 'master' }).value, 1);
  assert.equal(C.confidence(g.p, g.exp, { ball: 'master' }).label, 'Excellent');
  assert.ok(sum(none.factors) === sum(C.confidence(g.p, g.exp, { ball: 'ultra' }).factors), 'the other factors are untouched');
  // Labels: Low < 30, Fair < 50, Good < 75, Excellent.
  assert.deepEqual(clone([0.05, 0.29, 0.3, 0.49, 0.5, 0.74, 0.75, 1].map(C.labelOf)), ['Low', 'Low', 'Fair', 'Fair', 'Good', 'Good', 'Excellent', 'Excellent']);
});

test('odds: with the same roll a better ball catches whenever a worse one did (a property over many scenes)', () => {
  let n = 0;
  for (let seed = 1; seed <= 60; seed++)
    for (let i = 0; i < 4; i++) {
      const out = {};
      for (const t of BL.TIERS) {
        const g = mk({ seed, i, tiers: { [t]: 1 }, enc: { trust: (seed * 7) % 90, hp: 3 + (seed % 5) } });
        g.enc.ball = t;
        const r = C.throwBall(g.p, g.exp);
        assert.ok(r.ok, r.msg);
        out[t] = g.enc.over === 'caught';
        n++;
      }
      if (out.poke) assert.ok(out.great && out.ultra && out.master, `seed ${seed}/${i}: ${JSON.stringify(out)}`);
      if (out.great) assert.ok(out.ultra && out.master);
      if (out.ultra) assert.ok(out.master);
      assert.equal(out.master, true, 'a Master Ball never fails');
    }
  assert.ok(n >= 960);
});

test('odds: a Master Ball cannot catch a legendary one (the one documented exception) and nothing is spent', () => {
  const leg = G.DEX.find(d => d.leg);
  assert.ok(leg, 'the data has legendary species');
  assert.equal(BL.canThrow('master', leg.dex).ok, false);
  assert.match(BL.canThrow('master', leg.dex).why, /legendary/i);
  assert.equal(BL.canThrow('ultra', leg.dex).ok, true, 'other balls still work: it is only the sure catch that is blocked');
  const g = mk({ tiers: { master: 1, poke: 1 } });
  g.enc.dex = leg.dex;
  const r = C.throwBall(g.p, g.exp, 'master');
  assert.equal(r.ok, false);
  assert.equal(g.enc.bag.tiers.master, 1);
  assert.equal(g.enc.used.balls, 0);
  assert.equal(CH.noteFor(g.p, g.exp, 'ball:master', g.team[0]).ok, false, 'the note says it is closed');
  assert.equal(CH.suggestBall(g.p, g.exp), null, 'and it is never suggested');
});

test('throwing: the chosen tier is spent, the total follows, a tier that ran out falls back, and the walk gets the total', () => {
  const g = mk({ tiers: { poke: 1, great: 2 } });
  assert.equal(g.enc.ball, 'poke', 'the cheapest ball is chosen first');
  assert.equal(C.selectBall(g.p, g.exp, 'great').ok, true);
  assert.equal(g.enc.ball, 'great');
  assert.equal(C.selectBall(g.p, g.exp, 'ultra').ok, false, 'a ball that is not in the bag cannot be chosen');
  const r = C.throwBall(g.p, g.exp);
  assert.ok(r.ok);
  assert.equal(g.enc.bag.tiers.great, 1);
  assert.equal(g.enc.bag.balls, 2, 'the total is the sum of the tiers');
  assert.deepEqual(clone(g.enc.usedBalls), { poke: 0, great: 1, ultra: 0, master: 0 });
  assert.equal(g.enc.used.balls, 1);
  if (!g.enc.over) {
    C.throwBall(g.p, g.exp);
    assert.equal(g.enc.ball, 'poke', 'the Great Balls ran out: the next ball in the bag');
  }
  const res = Host.sceneResult(g.enc);
  assert.equal(res.suppliesUsed.balls, g.enc.used.balls, 'the walk is told the TOTAL');
  assert.equal(C.throwBall(g.p, g.exp, 'ultra').ok, false);
  // An empty bag.
  const e = mk({ tiers: {} });
  assert.equal(e.enc.bag.balls, 0);
  assert.equal(C.throwBall(e.p, e.exp).msg, 'You are out of Poké Balls.');
});

test('suggestion: a better owned ball when the odds are Low, the cheapest that gets to Good, a Master Ball only as the last resort', () => {
  const g = mk({ tiers: { poke: 2, great: 1, ultra: 1 }, enc: { trust: 0 } });
  g.enc.ball = 'poke';
  const base = C.confidence(g.p, g.exp, { ball: 'poke' });
  // Force Low odds by making the species hard to catch.
  setBase(g.enc.dex, 0.12);
  const low = C.confidence(g.p, g.exp, { ball: 'poke' });
  assert.ok(low.value < CC.GUIDE.suggestBelow, 'Low: ' + low.value);
  const s = CH.suggestBall(g.p, g.exp);
  assert.ok(s && ['great', 'ultra'].includes(s.tier));
  assert.ok(s.to.value > s.from.value);
  assert.match(s.text, /would lift the odds from Low/);
  g.enc.ball = 'ultra';
  assert.equal(CH.suggestBall(g.p, g.exp), null, 'nothing better than Ultra to offer (and no Master Ball in the bag)');
  // Master Ball in the bag and nothing else lifts the odds out of Low: it is offered.
  const m = mk({ tiers: { poke: 1, master: 1 } });
  setBase(m.enc.dex, 0.1);
  m.enc.trust = 0;
  m.enc.hp = m.enc.maxHp;
  const ms = CH.suggestBall(m.p, m.exp);
  assert.ok(ms && ms.tier === 'master', 'last resort');
  // Good odds: no suggestion.
  const good = mk({ tiers: { poke: 1, great: 1 }, enc: { trust: 100 } });
  good.enc.hp = 2;
  assert.equal(CH.suggestBall(good.p, good.exp), null);
  void base;
});

// ---------------- the Workshop: recipes and rank gates ----------------

test('workshop: Great and Ultra Balls are crafted for coins + research + berries behind a reputation rank; the Master Ball is a milestone', () => {
  const p = P.create(7, 'Calm');
  for (const t of ['great', 'ultra', 'master']) {
    const rc = BL.recipe(t);
    assert.ok(rc.coins > 0 && rc.rp > 0 && rc.berries > 0 && rc.gives >= 1 && rc.rank === BL.BALLS[t].rank, t);
  }
  assert.equal(BL.recipe('poke'), null);
  assert.equal(BL.canCraft(p, 'poke').ok, false);
  // Rank gates (reputation: rank 2 at 10, rank 3 at 25, rank 5 at 70).
  p.coins = p.rp = p.berries = 99999;
  p.rep = 0;
  assert.match(BL.canCraft(p, 'great').why, /rank 2/);
  p.rep = 10;
  assert.equal(BL.canCraft(p, 'great').ok, true);
  assert.match(BL.canCraft(p, 'ultra').why, /rank 3/);
  p.rep = 25;
  assert.equal(BL.canCraft(p, 'ultra').ok, true);
  assert.match(BL.canCraft(p, 'master').why, /rank 5/);
  p.rep = 70;
  assert.equal(BL.canCraft(p, 'master').ok, true);
  // Paying: exact cost, exact yield.
  const q = P.create(7, 'Calm');
  q.rep = 25;
  q.coins = 400;
  q.rp = 30;
  q.berries = 40;
  const g = BL.recipe('great'),
    u = BL.recipe('ultra');
  assert.equal(BL.craft(q, 'great').ok, true);
  assert.deepEqual(clone([q.coins, q.rp, q.berries]), [400 - g.coins, 30 - g.rp, 40 - g.berries]);
  assert.equal(q.balls.great, g.gives);
  assert.equal(BL.craft(q, 'ultra').ok, true);
  assert.equal(q.balls.ultra, u.gives);
  assert.equal(q.balls.poke, 4, 'the Poké Balls are untouched');
  // What is missing is said.
  q.coins = 0;
  const no = BL.craft(q, 'great');
  assert.equal(no.ok, false);
  assert.match(no.why, /coins/);
  assert.equal(q.balls.great, g.gives, 'nothing was made');
  // The carry cap: one Master Ball at a time.
  const w = P.create(7, 'Calm');
  w.rep = 70;
  w.coins = w.rp = w.berries = 99999;
  assert.equal(BL.craft(w, 'master').ok, true);
  assert.equal(w.balls.master, 1);
  assert.match(BL.canCraft(w, 'master').why, /already carry/);
  w.balls.great = 99;
  assert.match(BL.canCraft(w, 'great').why, /at most 99/);
});

// ---------------- the save: migration and sanitize ----------------

test('save: version 5 keeps one count per tier; an old number becomes Poké Balls; the revision goes up once; merges still work', () => {
  assert.ok(P.VERSION >= 5, 'the ball tiers arrived in version 5');
  const fresh = P.create(7, 'Calm');
  assert.deepEqual(clone(fresh.balls), { poke: E.START.balls, great: 0, ultra: 0, master: 0 });
  assert.deepEqual(clone(fresh.ko), {});
  // A version-4 save: `balls` is a number.
  const old = clone(fresh);
  old.v = 4;
  old.rev = 6;
  old.balls = 9;
  delete old.ko;
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.deepEqual(clone(q.balls), { poke: 9, great: 0, ultra: 0, master: 0 }, 'the old count is the Poké Balls');
  assert.equal(q.rev, 7, 'revision +1 once, so the upgraded copy wins a merge');
  assert.deepEqual(clone(q.ko), {});
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'stable: a second load changes nothing');
  assert.equal(P.sanitize(clone(q)).rev, 7, 'and does not bump the revision again');
  // Merge: the park with the higher revision wins, with its tiers intact.
  const newer = clone(q);
  newer.rev = 9;
  newer.balls.great = 3;
  G.DB.playAsGuest();
  const older = clone(G.DB.save),
    other = clone(G.DB.save);
  older.updated = 2000;
  other.updated = 1000;
  older.park = clone(q);
  other.park = newer;
  const merged = G.DB.merge(older, other);
  assert.equal(merged.park.rev, 9, 'the higher revision wins, even from the older save');
  assert.equal(merged.park.balls.great, 3);
  assert.deepEqual(clone(G.DB.merge(other, older).park.balls), clone(merged.park.balls), 'in either order');
});

test('save: tampered ball counts are capped per tier and repaired; knock-out counters too', () => {
  const bad = clone(P.create(7, 'Calm'));
  bad.balls = { poke: 1e12, great: -5, ultra: 'lots', master: 7, platinum: 50 };
  bad.ko = { 25: 1e9, 19: -2, 99999: 3, foo: 4 };
  const q = P.sanitize(bad);
  assert.deepEqual(clone(q.balls), { poke: BL.BALLS.poke.cap, great: 0, ultra: 0, master: BL.BALLS.master.cap });
  assert.equal(q.ko[25], CC.KO.cap);
  assert.deepEqual(Object.keys(q.ko), ['25'], 'negative, unknown species and junk keys are dropped');
  for (const junk of [null, 'x', [], NaN, undefined, -3, true, { poke: NaN }]) {
    const p = clone(P.create(7, 'Calm'));
    p.balls = junk;
    const r = P.sanitize(p);
    assert.ok(BL.TIERS.every(t => Number.isInteger(r.balls[t]) && r.balls[t] >= 0 && r.balls[t] <= BL.BALLS[t].cap), String(junk));
  }
  // Strings and floats of an old number.
  const s = clone(P.create(7, 'Calm'));
  s.balls = '12';
  assert.equal(P.sanitize(s).balls.poke, 12);
  s.balls = 3.9;
  assert.equal(P.sanitize(s).balls.poke, 3);
  // The shop still sells Poké Balls into the tier count.
  const shop = P.create(7, 'Calm');
  shop.coins = 100;
  assert.ok(E.buy(shop, 'ball').ok);
  assert.equal(shop.balls.poke, E.START.balls + 1);
});

// ---------------- the pack ----------------

test('pack: at most the total in all and per tier, never more than the park holds, sensible defaults, a Master Ball only when chosen', () => {
  assert.equal(BL.PACK.total, 8);
  assert.equal(X.PACK.balls, BL.PACK.total);
  const want = (o = {}) => Object.assign({ poke: 0, great: 0, ultra: 0, master: 0 }, o);
  const stock = { poke: 99, great: 99, ultra: 99, master: 1 };
  assert.deepEqual(clone(BL.cleanPack(want({ poke: 20, great: 20, ultra: 20, master: 5 }), stock)), want({ poke: 8 }), 'the total cap, cheaper tiers first');
  assert.deepEqual(clone(BL.cleanPack(want({ great: 6, ultra: 6 }), stock)), want({ great: 6, ultra: 2 }));
  assert.deepEqual(clone(BL.cleanPack(want({ master: 3, poke: 2 }), stock)), want({ poke: 2, master: 1 }), 'one Master Ball per trip');
  assert.deepEqual(clone(BL.cleanPack(want({ poke: 5, great: 5 }), { poke: 2, great: 1, ultra: 0, master: 0 })), want({ poke: 2, great: 1 }), 'the park stock');
  assert.deepEqual(clone(BL.cleanPack({ poke: -4, great: 'x', ultra: NaN, master: Infinity }, stock)), want(), 'junk is nothing');
  assert.deepEqual(clone(BL.cleanPack(null, stock)), want());
  // Defaults: cheapest balls first, Master never.
  const p = P.create(7, 'Calm');
  p.balls = { poke: 3, great: 4, ultra: 5, master: 1 };
  assert.deepEqual(clone(BL.defaultPack(p)), want({ poke: 3, great: 4, ultra: 1 }));
  p.balls = { poke: 20, great: 4, ultra: 0, master: 1 };
  assert.deepEqual(clone(BL.defaultPack(p)), want({ poke: 8 }));
  // Starting a trip packs what was chosen, and the record carries the tiers and the total the walk knows.
  const g = ready();
  g.p.balls = { poke: 5, great: 4, ultra: 2, master: 1 };
  assert.ok(X.start(g.p, g.team, 'p1', 8, { balls: want({ poke: 2, great: 3, ultra: 2, master: 1 }) }).ok);
  const e = g.p.expedition;
  assert.deepEqual(clone(e.pack.tiers), want({ poke: 2, great: 3, ultra: 2, master: 1 }));
  assert.equal(e.pack.balls, 8);
  assert.deepEqual(clone(e.ballsUsed), want());
  assert.equal(Host.input(g.p, e).supplies.balls, 8, 'the walk gets the total');
  assert.deepEqual(clone(g.p.balls), { poke: 5, great: 4, ultra: 2, master: 1 }, 'the stock is only charged when the trip ends');
  // A choice above the stock is cut down.
  const h = ready();
  h.p.balls = { poke: 1, great: 0, ultra: 0, master: 0 };
  X.start(h.p, h.team, 'p1', 8, { balls: want({ poke: 8, great: 5 }) });
  assert.deepEqual(clone(h.p.expedition.pack.tiers), want({ poke: 1 }));
  // No choice: the default.
  const d = ready();
  d.p.balls = { poke: 2, great: 3, ultra: 0, master: 1 };
  X.start(d.p, d.team, 'p1', 8);
  assert.deepEqual(clone(d.p.expedition.pack.tiers), want({ poke: 2, great: 3 }));
});

test('pack: a saved record is validated: a record from before the tiers is Poké Balls, tampered tiers are cut, used never exceeds packed', () => {
  const g = ready();
  X.start(g.p, g.team, 'p1', 8, { balls: { poke: 4, great: 2 } });
  const rec = clone(g.p.expedition);
  // Old record: only a count.
  const old = clone(g.p);
  delete old.expedition.pack.tiers;
  delete old.expedition.ballsUsed;
  old.expedition.pack.balls = 6;
  const q = P.sanitize(old);
  assert.deepEqual(clone(q.expedition.pack.tiers), { poke: 6, great: 0, ultra: 0, master: 0 });
  assert.equal(q.expedition.pack.balls, 6);
  assert.deepEqual(clone(q.expedition.ballsUsed), clone(BL.fresh(0)));
  // Tampered.
  const bad = clone(g.p);
  bad.expedition.pack.tiers = { poke: 1e9, great: -3, ultra: 'x', master: 9 };
  bad.expedition.ballsUsed = { poke: 500, great: 2, master: 5 };
  const r = P.sanitize(bad).expedition;
  assert.deepEqual(clone(r.pack.tiers), { poke: 8, great: 0, ultra: 0, master: 0 }, 'the total cap, the cheaper tier first');
  assert.deepEqual(clone(r.ballsUsed), { poke: 8, great: 0, ultra: 0, master: 0 }, 'never more used than packed');
  assert.equal(r.pack.balls, 8);
  // A valid record survives a round trip unchanged.
  const ok = P.sanitize(clone(g.p));
  assert.deepEqual(clone(ok.expedition.pack), clone(rec.pack));
  assert.deepEqual(clone(ok.expedition.ballsUsed), clone(rec.ballsUsed));
});

// ---------------- the trip's end: balls used by tier ----------------

test('finish: balls thrown are charged tier by tier, found balls are Poké Balls (rarely Great), and nothing goes below zero', () => {
  const g = ready();
  const { p } = g;
  p.balls = { poke: 5, great: 4, ultra: 2, master: 1 };
  X.start(p, g.team, 'p1', 8, { balls: { poke: 2, great: 3, ultra: 2, master: 1 } });
  const exp = p.expedition;
  // Two scenes were played and settled: 1 Poké + 2 Great, then 1 Ultra.
  X.settleScene(exp, { usedBalls: { poke: 1, great: 2 } });
  X.settleScene(exp, { usedBalls: { ultra: 1 } });
  assert.deepEqual(clone(exp.ballsUsed), { poke: 1, great: 2, ultra: 1, master: 0 });
  assert.deepEqual(clone(BL.packLeft(exp)), { poke: 1, great: 1, ultra: 1, master: 1 });
  const res = fx.result(G, p, { resources: { balls: 12 }, suppliesUsed: { balls: 4 } });
  const found = BL.foundTiers(exp.seed, 12);
  assert.equal(found.poke + found.great, 12);
  const out = X.finish(p, res);
  assert.deepEqual(clone(p.balls), { poke: 5 - 1 + found.poke, great: 4 - 2 + found.great, ultra: 2 - 1, master: 1 });
  assert.equal(out.got.balls, 12);
  assert.deepEqual(clone(out.got.ballTiers), clone(found));
  // The found tiers are seeded: the same trip always finds the same balls, and Great Balls are the minority.
  assert.deepEqual(clone(BL.foundTiers(exp.seed, 12)), clone(found));
  const many = BL.foundTiers(123, 99);
  assert.ok(many.great < many.poke && many.great <= 99 * 0.3, 'rarely Great: ' + many.great);
  // The walk's total wins over a record that claims more; unknown throws are Poké Balls.
  const h = ready();
  h.p.balls = { poke: 5, great: 4, ultra: 0, master: 0 };
  X.start(h.p, h.team, 'p1', 9, { balls: { poke: 3, great: 3 } });
  X.settleScene(h.p.expedition, { usedBalls: { great: 3 } });
  assert.deepEqual(clone(BL.usedTiers(h.p.expedition, 1)), { poke: 0, great: 1, ultra: 0, master: 0 }, 'the walk says 1: the record is cut');
  assert.deepEqual(clone(BL.usedTiers(h.p.expedition, 5)), { poke: 2, great: 3, ultra: 0, master: 0 }, 'balls the record does not know are Poké Balls');
  X.finish(h.p, fx.result(G, h.p, { suppliesUsed: { balls: 4 } }));
  assert.deepEqual(clone(h.p.balls), { poke: 5 - 1, great: 4 - 3, ultra: 0, master: 0 });
  // A heavy walk result never drives a tier negative or over its cap.
  const k = ready();
  k.p.balls = { poke: 1, great: 0, ultra: 0, master: 1 };
  X.start(k.p, k.team, 'p1', 10);
  X.finish(k.p, fx.result(G, k.p, { resources: { balls: 1e12 }, suppliesUsed: { balls: 1e9 } }));
  assert.ok(BL.TIERS.every(t => k.p.balls[t] >= 0 && k.p.balls[t] <= BL.BALLS[t].cap));
});

// ---------------- knock out ----------------

test('knock out: open at or below the threshold, or whenever the bag has no ball; closed otherwise, with the reason', () => {
  assert.equal(CC.KO.hpFraction, 0.25);
  const at = (hpFrac, tiers, o = {}) => {
    const g = mk({ tiers });
    g.enc.maxHp = 40;
    g.enc.hp = Math.max(1, Math.round(40 * hpFrac));
    Object.assign(g.enc, o);
    return { g, k: C.knockoutCheck(g.p, g.exp) };
  };
  let r = at(0.26, { poke: 2 });
  assert.equal(r.g.enc.hp, 10);
  assert.equal(r.k.ok, true, '10/40 = 25% exactly: open');
  assert.equal(r.k.mode, 'finish');
  r = at(0.3, { poke: 2 }); // 12/40 = 30%
  assert.equal(r.k.ok, false);
  assert.match(r.k.why, /30% health/);
  assert.match(r.k.why, /25%/);
  assert.equal(at(1, { poke: 2 }).k.ok, false, 'a healthy Pokémon with balls in the bag cannot be knocked out');
  r = at(1, {});
  assert.deepEqual([r.k.ok, r.k.mode, r.k.noBalls], [true, 'attrition', true], 'no balls: always open');
  assert.equal(at(0.01, { master: 1 }).k.ok, true);
  assert.equal(at(1, { master: 1 }).k.ok, false, 'a ball of any tier counts as a ball');
  // Nobody can act: closed (backing off still works).
  const dead = at(0.1, { poke: 1 });
  for (const id of dead.g.exp.team) dead.g.enc.sta[id] = 0;
  assert.equal(C.knockoutCheck(dead.g.p, dead.g.exp).ok, false);
  assert.match(C.knockoutCheck(dead.g.p, dead.g.exp).why, /stamina/);
  assert.equal(C.knockOut(dead.g.p, dead.g.exp).ok, false);
  assert.equal(C.retreat(dead.g.p, dead.g.exp).ok, true);
  // Over: closed.
  const over = at(0.1, { poke: 1 });
  C.retreat(over.g.p, over.g.exp);
  assert.equal(C.knockoutCheck(over.g.p, over.g.exp).ok, false);
  assert.equal(C.knockOut(over.g.p, over.g.exp).ok, false);
});

test('knock out: the wild one is gone but NOT caught, the team is paid, the walk is told "left"', () => {
  const g = mk({ tiers: {}, enc: { hp: 1 } });
  const { p, exp, enc } = g;
  const lead = P.find(p, g.team[0]);
  const loot0 = clone(exp.loot);
  const battles = p.stats.battles;
  const r = C.knockOut(p, exp, lead.id);
  assert.equal(r.ok, true, r.msg);
  assert.equal(enc.over, 'knocked');
  assert.equal(r.over, 'knocked');
  assert.match(r.msg, /not caught/i);
  assert.equal(exp.caught, null, 'there is no catch');
  assert.equal(enc.method, 'knockout');
  const row = CC.KO.rewards[0];
  assert.deepEqual(clone(enc.ko), { mode: 'finish', rp: row.rp, berries: row.berries, xp: row.xp, prior: 0 });
  assert.equal(exp.loot.rp, loot0.rp + row.rp, 'research is the knock out row, not the +2 of a fled try');
  assert.equal(exp.loot.berries, row.berries);
  assert.equal(exp.loot.xp, row.xp);
  assert.deepEqual(clone(exp.loot.kos), [enc.dex]);
  assert.equal(p.stats.battles, battles + 1);
  assert.ok(r.events.some(e => e.t === 'foe-ko'));
  // For the walk it is a plain "left": clue and sighting are the walk's, once.
  const res = Host.sceneResult(enc);
  assert.equal(res.outcome, 'left');
  assert.equal(res.caught, undefined);
  assert.equal(res.suppliesUsed.balls, 0);
  // Cheaper than a catch: 5 research + reputation + the Pokémon itself.
  assert.ok(row.rp < 5 && !('rep' in row));
  // It cannot be done twice, and the scene stays over.
  assert.equal(C.knockOut(p, exp).ok, false);
  assert.deepEqual(clone(exp.loot.kos), [enc.dex]);
});

test('knock out: from above the threshold the team wears it down, pays stamina (never below 0), and counters see the right data', () => {
  const g = mk({ tiers: {} });
  const { p, exp, enc } = g;
  const spy = { move: [], hit: [], end: 0 };
  const Ev = P.Evolution,
    orig = { onMove: Ev.onMove, onHit: Ev.onHit, onBattleEnd: Ev.onBattleEnd };
  Ev.onMove = (r, id) => (spy.move.push([r.id, id]), orig.onMove(r, id));
  Ev.onHit = (r, n) => (spy.hit.push([r.id, n]), orig.onHit(r, n));
  Ev.onBattleEnd = (...a) => (spy.end++, orig.onBattleEnd(...a));
  try {
    g.team.forEach((id, i) => (enc.sta[id] = enc.sta0[id] = [0.5, 3, 10][i])); // one member too tired to act
    const sta0 = clone(enc.sta);
    const r = C.knockOut(p, exp, g.team[1]);
    assert.ok(r.ok);
    assert.equal(enc.ko.mode, 'attrition');
    assert.equal(enc.sta[g.team[0]], sta0[g.team[0]], 'a member who cannot act is not spent');
    assert.equal(enc.sta[g.team[1]], sta0[g.team[1]] - CC.KO.attritionStamina);
    assert.equal(enc.sta[g.team[2]], sta0[g.team[2]] - CC.KO.attritionStamina);
    assert.ok(Object.values(enc.sta).every(v => v >= 0));
    assert.equal(spy.move.length, 2, 'every member who acted used a skill (use_move achievements)');
    assert.ok(spy.move.some(([id]) => id === g.team[1]));
    assert.deepEqual(clone(spy.hit.map(h => h[1])), [1, 1], 'and took damage (damage_taken achievements)');
    assert.equal(spy.end, 1, 'the per-battle counter starts again once');
    assert.ok(P.find(p, g.team[1]).cnt['use:' + spy.move.find(([id]) => id === g.team[1])[1]] >= 1);
    assert.equal(P.find(p, g.team[1]).cnt.battle, undefined);
    // The stamina cost goes back to the walk through the scene result.
    const res = Host.sceneResult(enc);
    assert.equal(res.staminaCost[g.team[1]], CC.KO.attritionStamina);
  } finally {
    Object.assign(Ev, orig);
  }
  // "Finish it" (low health): only the striker acts, nobody pays.
  const f = mk({ tiers: { poke: 3 }, enc: { hp: 2 } });
  const before = clone(f.enc.sta);
  assert.equal(C.knockoutCheck(f.p, f.exp).mode, 'finish');
  assert.ok(C.knockOut(f.p, f.exp, f.team[0]).ok);
  assert.deepEqual(clone(f.enc.sta), before, 'no stamina is spent when it is already beaten');
  assert.equal(f.enc.ko.mode, 'finish');
});

test('knock out: the reward shrinks for the same species (park memory + this trip), never below the last row, and is paid when the trip ends', () => {
  const rows = CC.KO.rewards;
  assert.ok(rows.length >= 3);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].rp <= rows[i - 1].rp && rows[i].berries <= rows[i - 1].berries && rows[i].xp <= rows[i - 1].xp, 'diminishing, row ' + i);
  assert.equal(rows[rows.length - 1].rp, 0, 'in the end it pays no research');
  const g = mk({ tiers: {} });
  const { p, exp } = g;
  const dex = g.enc.dex;
  const paid = [];
  for (let n = 0; n < rows.length + 2; n++) {
    exp.enc = C.createFrom(exp, fx.payload(G, exp, 0), { berries: 0, tiers: {} }, exp.team.map(id => ({ id, stamina: 10 })));
    assert.equal(exp.enc.dex, dex);
    const r = C.knockOut(p, exp);
    assert.ok(r.ok);
    paid.push(exp.enc.ko.rp);
  }
  assert.deepEqual(
    paid,
    [...rows.map(r => r.rp), rows[rows.length - 1].rp, rows[rows.length - 1].rp],
    'research per knock out of the same species within one trip'
  );
  assert.equal(exp.loot.kos.length, rows.length + 2);
  // Finish: the counters of the park move, and the next trip starts from the shrunken row.
  const xp0 = P.find(p, g.team[0]).xp + P.find(p, g.team[0]).lvl * 1000;
  const stock = { rp: p.rp, berries: p.berries };
  const sumRp = paid.reduce((a, b) => a + b, 0),
    sumBerries = rows.map(r => r.berries).concat([rows[rows.length - 1].berries, rows[rows.length - 1].berries]).reduce((a, b) => a + b, 0);
  const out = X.finish(p, fx.result(G, p, { clues: { [dex]: 1 }, sightings: [dex] }));
  assert.equal(p.ko[dex], rows.length + 2);
  assert.equal(out.knockouts, rows.length + 2);
  assert.equal(p.rp, stock.rp + sumRp, 'the research of every knock out is paid when the trip ends');
  assert.equal(out.got.berries, sumBerries);
  assert.equal(p.berries, stock.berries + sumBerries);
  assert.equal(p.stats.catches, 0, 'a knock out is never a catch');
  assert.ok(!p.caught[dex] || p.caught[dex] === 1);
  assert.equal(p.pending.length + p.residents.filter(r => r.from === 'expedition').length, 0, 'no new resident');
  assert.equal(p.clues[dex], 1, 'the clue is the walk\'s own, once');
  void xp0;
  const again = mk({ tiers: {} });
  again.p.ko[dex] = 2;
  assert.equal(C.koReward(again.p, again.exp).rp, rows[2].rp, 'the park remembers earlier knock outs');
  again.p.ko[dex] = 999;
  assert.equal(C.koReward(again.p, again.exp).xp, rows[rows.length - 1].xp, 'the last row repeats');
});

test('knock out: a real walk — one clue and one sighting, no catch, experience for the team, and the balls are charged by tier', () => {
  const g = ready();
  const { p } = g;
  p.balls = { poke: 2, great: 2, ultra: 0, master: 0 };
  X.start(p, g.team, 'p1', 777, { balls: { poke: 2, great: 2 } });
  const rec = { enc: [], fin: [] };
  const s = Ex.start(Object.assign(Host.input(p, p.expedition), { onEncounter: e => rec.enc.push(e), onFinish: r => rec.fin.push(r) }));
  p.expedition.run = s.serialize();
  const w = s.wild[0];
  s.members.forEach((m, i) => {
    m.x = (Math.floor(w.x / Ex.Config.TS) + 0.5) * Ex.Config.TS + (i - 1) * 6;
    m.y = (Math.floor(w.y / Ex.Config.TS) + 0.5) * Ex.Config.TS;
  });
  s.trail = [{ x: s.leader().x, y: s.leader().y }];
  s.requestEncounter(w, true);
  assert.equal(s.mode, 'encounter');
  const exp = p.expedition;
  exp.enc = C.createFrom(exp, rec.enc[0], { berries: s.supplies.berries, tiers: BL.fit(BL.packLeft(exp), s.supplies.balls) }, s.members.map(m => ({ id: m.id, stamina: m.stamina })));
  const dex = exp.enc.dex;
  assert.deepEqual(clone(exp.enc.bag.tiers), { poke: 2, great: 2, ultra: 0, master: 0 });
  // Throw one Great Ball that misses without scaring it off (a seed found from the rule's own rolls), then knock it out.
  const value = C.confidence(p, exp, { ball: 'great' }).value;
  let sd = 1;
  while (!(P.rand(sd, 300, 0) >= value && P.rand(sd, 310, 0) >= 0.5)) sd++;
  exp.enc.seed = sd;
  const t = C.throwBall(p, exp, 'great');
  assert.ok(t.ok);
  assert.equal(exp.enc.over, null, 'the ball broke free');
  exp.enc.hp = 1;
  const ko = C.knockOut(p, exp, g.team[0]);
  assert.ok(ko.ok, ko.msg);
  const res = Host.sceneResult(exp.enc);
  X.settleScene(exp, exp.enc);
  s.resolveEncounter(res);
  assert.equal(s.caught.length, 0);
  assert.equal(s.clues[dex], 1, 'one clue from the walk');
  exp.enc = null;
  s.retreat();
  assert.equal(rec.fin.length, 1);
  const lvl0 = g.team.map(id => P.find(p, id).lvl * 1000 + P.find(p, id).xp);
  const out = X.finish(p, rec.fin[0]);
  assert.equal(out.caught.length + out.waiting.length + out.released.length, 0, 'no catch');
  assert.equal(p.clues[dex], 1, 'the clue is recorded once');
  assert.ok(p.seen[dex], 'the sighting too');
  assert.equal(p.ko[dex], 1);
  assert.deepEqual(clone(p.balls), { poke: 2, great: 1, ultra: 0, master: 0 }, 'the Great Ball thrown is charged to the Great tier');
  const lvl1 = g.team.map(id => P.find(p, id).lvl * 1000 + P.find(p, id).xp);
  lvl1.forEach((v, i) => assert.ok(v > lvl0[i], 'experience for every team member'));
  assert.equal(p.expedition, null);
});

// ---------------- no dead end ----------------

/** A small seeded generator (the tests must not use Math.random: a failure has to be reproducible). */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const pickOf = (r, list) => list[Math.floor(r() * list.length)];

/** A random scene in a random (legal) state: health, trust, patience, bag, stamina, closed approaches, temper. */
function randomState(seed) {
  const r = rng(seed);
  const tiers = {};
  for (const t of BL.TIERS) tiers[t] = r() < 0.5 ? 0 : t === 'master' ? 1 : Math.floor(r() * 4);
  const closed = ['observe', 'offer', 'calm'].filter(() => r() < 0.3);
  const g = mk({
    seed: 1 + Math.floor(r() * 5000),
    i: Math.floor(r() * 5),
    tiers,
    berries: Math.floor(r() * 4),
    noScout: r() < 0.5,
    payload: { temperament: pickOf(r, ['timid', 'aggressive', 'curious', 'calm', 'territorial']), ambushed: r() < 0.3, closed }
  });
  const e = g.enc;
  e.hp = 1 + Math.floor(r() * e.maxHp);
  e.trust = Math.floor(r() * 101);
  e.patience = 1 + Math.floor(r() * 4);
  e.observed = r() < 0.4 ? 1 : 0;
  e.soothed = r() < 0.2 ? 1 : 0;
  for (const id of g.exp.team) e.sta[id] = r() < 0.25 ? Math.floor(r() * 1) : Math.round(r() * 100) / 10;
  if (r() < 0.5) e.ball = pickOf(r, BL.TIERS.filter(t => tiers[t] > 0).concat(['poke']));
  if (!(e.bag.tiers[e.ball] > 0)) e.ball = C.defaultBall(e);
  return g;
}
/** Plays an action key through the rules, the way the UI wires it. */
function play(g, key) {
  const { p, exp } = g;
  const actor = C.alive(p, exp)[0];
  const [kind, arg] = key.split(':');
  switch (kind) {
    case 'observe':
      return C.observe(p, exp);
    case 'offer':
      return C.offer(p, exp);
    case 'calm':
      return C.calm(p, exp);
    case 'befriend':
      return C.befriend(p, exp);
    case 'move':
      return C.attack(p, exp, actor.id, +arg);
    case 'ball':
      return C.throwBall(p, exp, arg);
    case 'ko':
      return C.knockOut(p, exp, actor && actor.id);
    case 'retreat':
      return C.retreat(p, exp);
    default:
      throw new Error('unknown key ' + key);
  }
}

test('no dead end: in any state there is a valid way forward, the guidance points to one, and following it always ends the scene', () => {
  const variants = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const g = randomState(seed);
    const { p, exp, enc } = g;
    const actor = C.alive(p, exp)[0];
    const actorId = actor ? actor.id : 0;
    const gd = CH.guidance(p, exp, actorId);
    variants.add(gd.variant);
    assert.ok(gd.keys.length >= 1 && gd.keys.includes('retreat'), `seed ${seed}: backing off is always open`);
    assert.ok(gd.keys.includes(gd.primary), `seed ${seed}: the line points to a valid action (${gd.primary} of ${gd.keys})`);
    assert.ok(gd.text.length > 10);
    assert.deepEqual(clone(gd.keys), clone(CH.validKeys(p, exp, actorId)));
    // The rules for the way out.
    if (actor && enc.bag.balls < 1) assert.ok(gd.keys.includes('ko'), `seed ${seed}: no balls and someone can act: Knock out`);
    if (actor && enc.hp / enc.maxHp <= CC.KO.hpFraction) assert.ok(gd.keys.includes('ko'), `seed ${seed}: nearly beaten: Knock out`);
    if (enc.bag.balls < 1 && actor) assert.match(gd.text, /No balls left|Befriend/);
    // Every valid action does something when it is played (no listed action is a no-op or an error).
    for (const key of gd.keys) {
      const c = randomState(seed);
      const res = play(c, key);
      assert.ok(res.ok, `seed ${seed}: ${key} is listed as valid but said: ${res.msg}`);
    }
    // Follow the advice until the scene ends.
    let steps = 0;
    while (!enc.over && steps++ < 80) {
      const a = C.alive(p, exp)[0];
      const gg = CH.guidance(p, exp, a ? a.id : 0);
      assert.ok(gg.keys.includes(gg.primary), `seed ${seed} step ${steps}`);
      const res = play(g, gg.primary);
      assert.ok(res.ok, `seed ${seed} step ${steps}: ${gg.primary}: ${res.msg}`);
    }
    assert.ok(enc.over, `seed ${seed}: following the advice ended the scene after ${steps} steps`);
  }
  for (const v of ['no_balls', 'low_hp', 'unknown', 'timid', 'aggressive', 'gentle', 'patience', 'trust', 'closed', 'default', 'no_crew', 'no_balls_trust'])
    assert.ok(variants.has(v) || ['default', 'no_balls_trust', 'trust', 'closed'].includes(v), 'the fuzz reaches ' + v + ' (got ' + [...variants] + ')');
});

test('no dead end: the owner\'s scenario — no balls left and the wild Pokémon at 1 HP — offers Knock out first, and it works', () => {
  const g = mk({ tiers: {}, noScout: true, payload: { ambushed: true }, enc: { hp: 1, trust: 0 } });
  setBase(g.enc.dex, 0.05);
  const gd = CH.guidance(g.p, g.exp, g.team[0]);
  assert.equal(gd.variant, 'no_balls');
  assert.equal(gd.primary, 'ko');
  assert.match(gd.text, /^No balls left: Knock out/);
  assert.match(gd.text, /retreat/);
  assert.ok(CH.noteFor(g.p, g.exp, 'ko', g.team[0]).ok);
  assert.equal(CH.noteFor(g.p, g.exp, 'ball:poke', g.team[0]).ok, false);
  const r = C.knockOut(g.p, g.exp, g.team[0]);
  assert.ok(r.ok);
  assert.equal(g.enc.over, 'knocked');
  // With odds that are already Good the advice may be to befriend: still a way out, with Knock out named.
  const h = mk({ tiers: {}, enc: { hp: 1, trust: 100 } });
  const hg = CH.guidance(h.p, h.exp, h.team[0]);
  assert.ok(hg.keys.includes('ko') && /Knock out/.test(hg.text));
});

// ---------------------------------------------------------------- notes and guidance

test('notes: every action of the scene has a complete note (what, cost, cooldown, best/worst, odds, expected effect)', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const g = randomState(seed);
    const { p, exp } = g;
    const actor = C.alive(p, exp)[0];
    const actorId = actor ? actor.id : 0;
    const keys = CH.keysFor(p, exp, actorId);
    for (const base of ['observe', 'offer', 'calm', 'befriend', 'ko', 'retreat', ...BL.TIERS.map(t => 'ball:' + t)]) assert.ok(keys.includes(base), base);
    if (actor) assert.equal(keys.filter(k => k.startsWith('move:')).length, P.Evolution.movesOf(actor).length, 'a note for each skill of the one acting');
    const all = CH.notes(p, exp, actorId);
    assert.deepEqual(clone(Object.keys(all)), clone(keys));
    for (const k of keys) {
      const n = all[k];
      assert.ok(n.title && n.what && n.cost && n.cooldown && n.odds, `${k}: title, what, cost, cooldown and odds`);
      assert.ok(n.best && n.worst, `${k}: works best / worst`);
      assert.ok(n.preview.length >= 1 && n.preview.every(x => typeof x === 'string' && x.length), `${k}: an expected effect`);
      assert.ok(n.text.includes(n.title) && n.text.includes('Cost:') && n.text.includes('Cooldown:') && n.text.includes('Expected:'), `${k}: the screen-reader text has it all`);
      assert.equal(typeof n.ok, 'boolean');
      if (!n.ok) assert.ok(n.why && n.text.includes('Not available'), `${k}: a closed action says why`);
      assert.ok(!/undefined|NaN|\[object/.test(n.text), `${k}: no broken text: ${n.text}`);
    }
  }
});

test('notes: skills show the type multiplier against THIS Pokémon, damage, strong and weak types; balls show their own odds; costs are the real ones', () => {
  const g = mk({ tiers: { poke: 2, great: 1 }, noScout: false });
  const actor = P.find(g.p, g.team[0]);
  const moves = P.Evolution.movesOf(actor);
  for (let i = 0; i < moves.length; i++) {
    const n = CH.noteFor(g.p, g.exp, 'move:' + i, actor.id);
    const m = G.Types.mult(moves[i].type, P.Species.types(g.enc.dex));
    assert.ok(n.type.includes('x' + Math.round(m * 100) / 100), `${n.title}: ${n.type}`);
    assert.ok(n.type.includes(P.Species.name(g.enc.dex)));
    assert.match(n.preview[0], /About \d+-\d+ damage/);
    assert.match(n.best, /strong against/);
    assert.match(n.worst, /weak against/);
    assert.match(n.cost, /stamina/);
    assert.match(n.cooldown, /None/);
    assert.ok(/odds/i.test(n.odds));
  }
  // Balls: the odds each ball gives, the count left, the bonus in words.
  for (const t of BL.TIERS) {
    const n = CH.noteFor(g.p, g.exp, 'ball:' + t, actor.id);
    const c = C.confidence(g.p, g.exp, { ball: t });
    assert.ok(n.preview.some(x => x.includes(`${Math.round(c.value * 100)}%`) && x.includes(c.label)), t);
    assert.ok(n.cost.includes(`(${g.enc.bag.tiers[t]} left`));
    assert.equal(n.ok, g.enc.bag.tiers[t] > 0);
    assert.equal(n.short, `${Math.round(c.value * 100)}% ${c.label}`);
  }
  assert.match(CH.noteFor(g.p, g.exp, 'ball:ultra', actor.id).why, /no Ultra Balls left/i);
  assert.match(CH.noteFor(g.p, g.exp, 'ball:master', actor.id).odds, /Never fails/);
  assert.match(CH.noteFor(g.p, g.exp, 'ball:great', actor.id).odds, /x1\.5/);
  // The peaceful costs and effects are the rules' own numbers.
  assert.match(CH.noteFor(g.p, g.exp, 'offer', actor.id).cost, /1 berry \(the bag holds 4\)/);
  assert.match(CH.noteFor(g.p, g.exp, 'calm', actor.id).cost, /1 stamina from .*Charmer/);
  assert.equal(CH.noteFor(g.p, g.exp, 'observe', actor.id).cooldown, 'Once per encounter.');
  g.enc.observed = 1;
  assert.equal(CH.noteFor(g.p, g.exp, 'observe', actor.id).ok, false);
  g.enc.bag.berries = 0;
  assert.match(CH.noteFor(g.p, g.exp, 'offer', actor.id).why, /no berries/);
  // The knock out note quotes the reward row and says it is not a catch.
  const ko = CH.noteFor(g.p, g.exp, 'ko', actor.id);
  assert.match(ko.what, /not caught/);
  assert.ok(ko.preview.join(' ').includes(`+${CC.KO.rewards[0].rp} research`));
  // The temperament is never given away before the player knows it.
  const unk = mk({ noScout: true, payload: { temperament: 'aggressive' } });
  const a2 = P.find(unk.p, unk.team[0]);
  const hidden = CH.noteFor(unk.p, unk.exp, 'offer', a2.id).preview.join(' ');
  assert.match(hidden, /Depends on its temperament/);
  assert.ok(!/patience/.test(hidden) && !/x0\.35/.test(hidden));
  unk.enc.observed = 1;
  assert.match(CH.noteFor(unk.p, unk.exp, 'offer', a2.id).preview.join(' '), /Patience \d to \d/, 'once observed, the numbers are shown');
});

test('guidance: the line reacts to the situation (every variant) and always has a primary action among the valid ones', () => {
  const line = (o, fix) => {
    const g = mk(o);
    if (fix) fix(g);
    const a = C.alive(g.p, g.exp)[0];
    return Object.assign({ g }, CH.guidance(g.p, g.exp, a ? a.id : 0));
  };
  const timid = line({ noScout: true, tiers: { poke: 2 }, payload: { temperament: 'timid' } }, g => (g.enc.observed = 1));
  assert.equal(timid.variant, 'timid');
  assert.match(timid.text, /timid: try Observe or Offer a berry/);
  assert.equal(timid.primary, 'offer', 'Observe is used up: the next quiet option');
  const fresh = line({ noScout: true, tiers: { poke: 2 }, payload: { temperament: 'timid' } });
  assert.equal(fresh.variant, 'unknown');
  assert.match(fresh.text, /Observe first/);
  assert.equal(fresh.primary, 'observe');
  const agg = line({ noScout: true, tiers: { poke: 2 }, payload: { temperament: 'aggressive' } }, g => (g.enc.observed = 1));
  assert.equal(agg.variant, 'aggressive');
  assert.match(agg.text, /aggressive/);
  assert.match(agg.primary, /^move:/);
  const gentle = line({ noScout: true, tiers: { poke: 2 }, payload: { temperament: 'calm' } }, g => (g.enc.observed = 1));
  assert.equal(gentle.variant, 'gentle');
  const low = line({ tiers: { poke: 2 } }, g => (g.enc.hp = Math.max(1, Math.floor(g.enc.maxHp * 0.2))));
  assert.equal(low.variant, 'low_hp');
  assert.match(low.text, /It is low on HP: throw a ball now\./);
  assert.equal(low.primary, 'ball:poke');
  const pat = line({ tiers: { poke: 2 } }, g => (g.enc.patience = 1));
  assert.equal(pat.variant, 'patience');
  assert.match(pat.text, /patience is almost gone/);
  const trust = line({ tiers: { poke: 2 } }, g => {
    g.enc.trust = 95;
    setBase(g.enc.dex, 0.4);
  });
  assert.equal(trust.variant, 'trust');
  assert.equal(trust.primary, 'befriend');
  const none = line({ tiers: {}, noScout: true }, g => ((g.enc.trust = 0), setBase(g.enc.dex, 0.1)));
  assert.equal(none.variant, 'no_balls');
  assert.match(none.text, /No balls left: Knock out/);
  assert.equal(none.primary, 'ko');
  const nobT = line({ tiers: {} }, g => ((g.enc.trust = 100), (g.enc.hp = 2), setBase(g.enc.dex, 0.3)));
  assert.equal(nobT.variant, 'no_balls_trust');
  assert.equal(nobT.primary, 'befriend');
  const closed = line({ noScout: true, tiers: { poke: 2 }, payload: { closed: ['observe', 'offer', 'calm'], ambushed: true } });
  assert.equal(closed.variant, 'closed');
  assert.match(closed.text, /closed/);
  const crew = line({ tiers: { poke: 2 } }, g => g.exp.team.forEach(id => (g.enc.sta[id] = 0)));
  assert.equal(crew.variant, 'no_crew');
  assert.equal(crew.primary, 'retreat');
  // A better ball is part of the advice when the odds are Low.
  const sug = line({ tiers: { poke: 1, great: 1, ultra: 1 }, noScout: true, payload: { ambushed: true }, enc: { trust: 0 } }, g => {
    setBase(g.enc.dex, 0.1);
    g.enc.patience = 1;
    g.enc.ball = 'poke';
  });
  assert.equal(sug.variant, 'patience');
  assert.match(sug.text, /(Great|Ultra) Ball would lift the odds/);
  // Over: no advice to give.
  const done = line({ tiers: { poke: 1 } }, g => C.retreat(g.p, g.exp));
  assert.equal(done.variant, 'over');
});

test('help: short sections that quote the config numbers (odds, balls, patience, turns, knock out, backing away, shiny)', () => {
  const h = CH.help();
  assert.deepEqual(clone(h.map(([t]) => t)), ['Catch odds', 'Balls', 'Patience', 'Turns', 'Knock out', 'Backing away', 'Shiny']);
  const all = h.map(([t, x]) => t + '. ' + x).join(' ');
  assert.ok(all.includes(`x${BL.BALLS.great.mult}`) && all.includes(`x${BL.BALLS.ultra.mult}`) && all.includes('Master Ball'));
  assert.ok(all.includes(`${CC.KO.hpFraction * 100}%`) && all.includes('Knock out'));
  assert.ok(h.every(([t, x]) => t && x.length > 40 && x.length < 520), 'short');
});

// ---------------- the first-catch guide (design doc 11.4) ----------------

test('first catch guide: three steps that follow the scene (observe, trust, throw), off once skipped, once an encounter ends and for a legend', () => {
  const g = mk({ noScout: true });
  let f = CH.firstCatch(g.p, g.exp);
  assert.ok(f.on);
  assert.deepEqual(clone(f.steps.map(s => s.id)), ['observe', 'trust', 'throw']);
  assert.equal(f.current, 'observe', 'nothing is known yet');
  assert.ok(f.steps.every(s => !s.done));
  C.observe(g.p, g.exp);
  f = CH.firstCatch(g.p, g.exp);
  assert.ok(f.steps[0].done, 'a quiet look ticks the first step');
  assert.equal(f.current, 'trust');
  g.enc.trust = 40;
  f = CH.firstCatch(g.p, g.exp);
  assert.ok(f.steps[1].done);
  assert.equal(f.current, 'throw');
  assert.match(f.steps[2].text, /pick a ball and throw it/);
  g.enc.bag.balls = 0;
  g.enc.bag.tiers = BL.fresh(0);
  assert.match(CH.firstCatch(g.p, g.exp).steps[2].text, /No balls left: Befriend/);
});

test('first catch guide: the flag is written when the first encounter ends and the guide never comes back; Skip writes it too; a legend scene has none', () => {
  const g = mk();
  assert.ok(!g.p.flags.catch_guide_done);
  C.retreat(g.p, g.exp);
  assert.equal(g.p.flags.catch_guide_done, 1);
  const again = mk({ seed: 12 });
  again.p.flags.catch_guide_done = 1;
  assert.ok(!CH.firstCatch(again.p, again.exp).on, 'skipped or done: nothing');
  const legend = mk({ seed: 13 });
  legend.enc.kind = 'legend';
  assert.ok(!CH.firstCatch(legend.p, legend.exp).on, 'the trust scene of a guardian has its own guide');
  const over = mk({ seed: 14 });
  over.enc.over = 'fled';
  assert.ok(!CH.firstCatch(over.p, over.exp).on, 'an ended scene shows nothing');
});
