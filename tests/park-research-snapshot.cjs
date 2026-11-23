// A deterministic snapshot of the park's numbers, used by tests/park-research.test.cjs to prove that a park with NO research bought plays exactly as it
// did before the research tree existed: the hash of this snapshot was recorded on the code of the commit before the tree (23f9590d) and is
// checked in the test. The snapshot only reads what that older code also had (it never touches a research or Lab field), and a fixed clock
// (UTC, no time zone) makes the weather, the hour of the walk and the days independent of the machine.
//   const { snapshot, fakeClock } = require('./park-research-snapshot.cjs');
const crypto = require('node:crypto');
const fx = require('./park-fixtures.cjs');

const FIXED = Date.UTC(2026, 10, 23, 12, 0, 0);

/** A Date whose clock stands still at FIXED and that reads the time in UTC, installed in a booted context. */
function fakeClock(ctx) {
  class Fake extends Date {
    constructor(...a) {
      if (a.length) super(...a);
      else super(FIXED);
    }
    static now() {
      return FIXED;
    }
  }
  for (const m of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds']) Fake.prototype['get' + m] = Date.prototype['getUTC' + m];
  Fake.prototype.getTimezoneOffset = () => 0;
  ctx.Date = Fake;
}

/** Boots a fresh context with the fixed clock. → G */
function boot() {
  const c = {};
  const G = fx.boot({ ctx: c });
  fakeClock(c.value);
  return G;
}

const r2 = v => Math.round(v * 1e6) / 1e6;

/** The numbers of one park state: health, upkeep, income, nursery speed, storage, medicine, requests, size and building prices. */
function numbers(G, p) {
  const P = G.Park,
    H = P.Habitats,
    out = {};
  out.parks = p.parks.map(pk => {
    const h = H.health(p, pk);
    return {
      id: pk.id,
      cap: [h.capacity.used, h.capacity.max, h.capacity.over],
      vals: [h.comfort, h.food, h.safety, h.overall, h.label],
      reasons: JSON.stringify(h.reasons),
      weather: h.weather.comfort,
      guests: H.guests(p, pk),
      upkeep: H.upkeepOf(pk, p),
      state: H.upkeepState(pk, p),
      land: h.land,
      rate: P.Nursery.rateOf(p, pk, h),
      size: P.sizeInfo(p, pk.id).next && P.sizeInfo(p, pk.id).next.price,
      build: ['welcome', 'berry_garden', 'care_center', 'nursery'].map(id => {
        const c = H.canBuild(p, pk, id);
        return [id, c.ok, c.cost == null ? H.BUILDINGS[id].cost : c.cost];
      }),
      income: P.Economy.incomePerTick(h.overall, h.fx.coins, H.residentsOf(p, pk).length)
    };
  });
  const cap = P.Storage.capacity(p);
  out.storage = [cap.base, cap.rankBonus, cap.bought, cap.total, cap.max, cap.used, cap.free];
  out.exp = P.Storage.nextExpansion(p).cost;
  out.med = p.residents.slice(0, 4).map(r => {
    const c = P.Bag.canUseMedicine(p, r.id);
    return [c.ok, c.to, c.gain];
  });
  return out;
}

/** A game that has been grown: three buildings and the Nursery in a big Meadow, a Forest park, residents moved, medicine and a board. */
function grown(G, o = {}) {
  const P = G.Park,
    H = P.Habitats;
  const p = P.create(o.starter || 7, 'Calm');
  Object.assign(p, { rep: 60, coins: 90000, berries: 300, rp: 150 });
  const pk = p.parks[0];
  pk.buildings = pk.buildings.filter(b => b !== 'welcome'); // a new game inherits a Welcome Center (design 10.2): the golden snapshot starts from the bare park it was recorded on
  pk.size = 3;
  pk.habitats[pk.biome].fence = 1;
  for (const id of ['welcome', 'berry_garden', 'care_center']) H.build(p, pk, id);
  if (o.nursery !== false) H.build(p, pk, 'nursery');
  const f = P.unlockPark(p, o.biome || 'forest', { seed: 99 });
  if (f.ok) for (const r of p.residents.slice(0, 3)) P.moveResident(p, r.id, f.park.id);
  p.supplies = Object.assign({}, p.supplies, { medicine: 5 });
  for (const r of p.residents.slice(0, 4)) r.stamina = 3;
  return p;
}

/** The whole snapshot: states before and after ticks (online and offline), a trip's trail and rules, and a short walk. */
function snapshot(G) {
  const P = G.Park,
    out = {};
  const p = grown(G);
  out.start = numbers(G, p);
  const log = [];
  for (let i = 0; i < 90; i++) {
    P.tick(p, 1);
    if (i % 10 === 0) log.push([r2(p.coins), r2(p.berries), r2(p.rp), r2(p.rep), p.residents.map(r => [r.stamina, r.happy, r2(r.friend)]).join(';')]);
  }
  P.tick(p, 6, { offline: true });
  out.log = log;
  out.end = numbers(G, p);
  out.cleanup = [p.coins, p.berries, p.rep, p.day];

  // a second state: the Lake, no Nursery, a crowded park (guests, overflow) and a poor balance (unpaid upkeep)
  const q = grown(G, { nursery: false, biome: 'lake' });
  q.coins = 3;
  for (let i = 0; i < 40; i++) P.tick(q, 1);
  out.poor = numbers(G, q);
  out.poorLog = [q.coins, q.berries, q.parks.map(pk => pk.upkeep.short)];

  // the visitor board: the rewards of every request
  P.Requests.collect(p);
  const pk = p.parks[0];
  out.board = pk.board
    ? pk.board.slots.map((req, i) => {
        const rw = P.Requests.rewardOf(p, req, Date.now());
        return [req.tpl, rw.coins, rw.rp, rw.rep, rw.berries];
      })
    : null;

  // a trip: the trail of the wild Pokémon (tier weights), the walk's rules and the Shiny Sign points
  const w = [];
  for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
    const rec = P.Wild.forDeparture(p, p.parks[0], 'sun', seed, FIXED);
    w.push(rec && rec.pool.map(e => e.join(',')).join('|'), rec && JSON.stringify(rec.rare));
  }
  out.wild = w;
  const home = p.residents.filter(r => r.park === p.parks[0].id).slice(0, 3);
  for (const r of home) r.stamina = 10;
  const team = home.map(r => r.id);
  const s = P.Expedition.start(p, team, p.parks[0].id, 4242);
  out.trip = s.ok ? JSON.stringify(P.ExploreHost.rulesFor(p, p.expedition)) : s.why;
  out.points = [{ how: 'complete', sightings: 3, rare: true, caught: 2 }, { how: 'retreat', sightings: 1 }].map(i => P.Shiny.pointsFor(i));
  if (s.ok) {
    const inp = P.ExploreHost.input(p, p.expedition);
    inp.onEncounter = e => sess.resolveEncounter({ outcome: 'left' });
    inp.onFinish = () => {};
    const sess = G.Explore.start(inp);
    for (let i = 0; i < 900; i++) {
      const ang = Math.sin(i / 37) * 3;
      sess.update(1 / 20, Object.assign(G.Explore.Team.idle(), { move: [Math.cos(ang), Math.sin(ang) * 0.8], sprint: i % 90 < 30, ability: [i % 200 === 5, false, false] }));
    }
    const d = sess.serialize();
    out.walk = [d.t, d.pool, d.stats, d.seen, JSON.stringify(d.members.map(m => [r2(m.x), r2(m.y), m.stamina])), JSON.stringify(d.log || null)];
    out.walkRules = JSON.stringify(d.rules);
  }
  return out;
}

const hash = o => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);

module.exports = { FIXED, boot, fakeClock, snapshot, numbers, grown, hash };
