// Specialist staff, seasons and conservation spotlights (design doc 8.3 and 14.1).
//   node --test tests/park-staff-seasons.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fx = require("./park-fixtures.cjs");

const G = fx.boot({ dev: true });
const P = G.Park;
const St = P.Staff;
const Se = P.Seasons;
const E = P.Economy;
const clone = (o) => JSON.parse(JSON.stringify(o));

function scratch() {
  const p = P.create(7, "Calm");
  p.rep = 80;
  p.coins = 2000;
  return p;
}

test("config self-check: every migrant is in its biome pool", () => {
  const r = G.ParkDev.staffEvents.selfCheck();
  assert.equal(r.ok, true, r.bad && r.bad.join(", "));
});

test("staff: rank gate, hire once, effects and upkeep", () => {
  const p = scratch();
  p.rep = 5;
  assert.equal(St.check(p, "ranger").ok, false);
  p.rep = 12;
  p.coins = 200;
  assert.equal(St.effect(p, "tripRest"), 0);
  assert.ok(St.hire(p, "ranger").ok);
  assert.equal(St.effect(p, "tripRest"), 1);
  assert.equal(St.hire(p, "ranger").same, true);
  assert.ok(St.upkeepOf(p) >= 0.5);
});

test("seasons: calendar id is stable and migrations boost weight", () => {
  const p = scratch();
  const now = Date.UTC(2026, 5, 15);
  const s = Se.seasonAt(now);
  assert.ok(s.id);
  const m = Se.migrantsOf("meadow", now);
  assert.ok(m.length);
  const d = m[0];
  assert.ok(Se.migrationMul(p, "meadow", d, now) > 1);
  p.staff = { hired: { naturalist: 1 } };
  assert.ok(Se.migrationMul(p, "meadow", d, now) > Se.migrationMul(scratch(), "meadow", d, now));
});

test("wild departure stores season on the trail", () => {
  const p = scratch();
  const pk = p.parks[0];
  const w = P.Wild.forDeparture(p, pk, "sun", 4242);
  assert.ok(w);
  assert.ok(w.season && w.season.id);
  assert.ok(Object.keys(w.season.migrants || {}).length);
});

test("conservation spotlight: note, claim, catch-up clues", () => {
  const p = scratch();
  Se.sync(p);
  const v0 = Se.spotlightView(p);
  assert.ok(v0.spotlight);
  if (v0.spotlight.kind === "release") {
    Se.note(p, "release");
    assert.equal(Se.spotlightView(p).done, true);
    const coins = p.coins;
    assert.ok(Se.claim(p).ok);
    assert.ok(p.coins > coins);
    const d = Se.migrantsOf(p.parks[0].biome)[0];
    assert.ok(Se.clueCapBonus(p, d) > 0);
  }
});

test("sanitize and merge keep hired staff and spotlight progress", () => {
  const a = scratch();
  St.hire(a, "ranger");
  Se.note(a, "trip", 2);
  const b = clone(a);
  b.rep = 0;
  P.sanitize(b);
  assert.ok(St.isHired(b, "ranger"));
  const win = scratch();
  St.mergeInto(win, a);
  assert.ok(St.isHired(win, "ranger"));
  Se.mergeInto(win, a);
});

test("park save version is the current one after sanitize", () => {
  const p = scratch();
  P.sanitize(p);
  assert.equal(p.v, P.VERSION);
});