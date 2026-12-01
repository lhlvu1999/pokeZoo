// Rare lead expeditions (feature program F-RARE, rank 4): js/park/wild.js (the trail), expedition.js (start, finish), goals.js (the daily limit of
// the reward), explore/objectives.js (the walk's "Rare lead" objective).
//   node --test tests/park-lead.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const X = P.Expedition;
const GC = P.GoalsConfig;
const clone = fx.clone;

const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
function game(rep = 45) {
  const p = P.create(7, 'Calm');
  p.rep = rep;
  const team = [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id];
  return { p, team };
}
const NOW = new Date(2026, 11, 2, 12, 0, 0).getTime();

test('the numbers: rank 4, two paid trips a day, a small reward', () => {
  assert.deepEqual(clone(GC.LEAD), { minRank: 4, perDay: 2, rp: 6, rep: 0.5, clue: 1 });
});

test('a rare lead opens at rank 4 only, and never together with a guardian trip', () => {
  const low = game(25);
  assert.equal(X.canLead(low.p).ok, false);
  assert.match(X.canLead(low.p).why, /rank 4/);
  const refused = X.start(low.p, low.team, low.p.parks[0].id, 5, { lead: true });
  assert.equal(refused.ok, false);
  assert.equal(low.p.expedition, null, 'nothing started');
  const g = game(45);
  assert.equal(X.canLead(g.p).ok, true);
  const both = X.start(g.p, g.team, g.p.parks[0].id, 5, { lead: true, legend: 'meadow-shaymin' });
  assert.equal(both.ok, false);
  assert.ok(X.start(g.p, g.team, g.p.parks[0].id, 5, { lead: true }).ok);
  assert.equal(g.p.expedition.wild.lead, 1, 'the record says so');
  assert.ok(g.p.expedition.wild.rare, 'with the rare Pokémon the trip is about');
});

test('the trail of a lead: every rare slot is open (never fewer rare Pokémon than a plain trip, and more over many seeds), the sighting is a rare one', () => {
  let plainRare = 0,
    leadRare = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = game(45);
    const pk = g.p.parks[0];
    const plain = P.Wild.forDeparture(g.p, pk, 'sun', seed, NOW);
    const lead = P.Wild.forDeparture(g.p, pk, 'sun', seed, NOW, { lead: true });
    const rare = w => w.pool.filter(e => e[3] === 'rare' || e[3] === 'vrare').length;
    assert.ok(rare(lead) >= rare(plain), 'seed ' + seed);
    plainRare += rare(plain);
    leadRare += rare(lead);
    assert.equal(plain.lead, undefined, 'a plain trip is not a lead');
    assert.equal(lead.lead, 1);
    assert.ok(['rare', 'vrare'].includes(lead.rare[1]), 'the lead is a rare or very rare species');
    // the same seed, the same trail (the record is deterministic)
    assert.deepEqual(clone(P.Wild.forDeparture(g.p, pk, 'sun', seed, NOW, { lead: true })), clone(lead));
  }
  assert.ok(leadRare > plainRare, `leads open more rare slots: ${leadRare} against ${plainRare}`);
});

test('the record keeps its lead flag through the save, and the walk is given it as a rule', () => {
  const g = game(45);
  assert.ok(X.start(g.p, g.team, g.p.parks[0].id, 9, { lead: true }).ok);
  const q = P.sanitize(clone(g.p));
  assert.equal(q.expedition.wild.lead, 1);
  const plain = game(45);
  assert.ok(X.start(plain.p, plain.team, plain.p.parks[0].id, 9).ok);
  assert.equal(P.sanitize(clone(plain.p)).expedition.wild.lead, undefined);
  assert.equal(P.ExploreHost.input(g.p, g.p.expedition).rules.lead, true);
  assert.equal('lead' in P.ExploreHost.input(plain.p, plain.p.expedition).rules, false);
});

function trip(g, o = {}) {
  assert.ok(X.start(g.p, g.team, g.p.parks[0].id, o.seed || 3, { lead: true }).ok);
  const dex = g.p.expedition.wild.rare[0];
  return { dex, res: fx.result(G, g.p, { sightings: [dex], clues: { [dex]: 1 }, objectives: { haul: false, sighting: !!o.found, landmark: false, rescue: false } }) };
}

test('finding the lead pays research, reputation and one more clue; not finding it pays nothing and loses nothing', () => {
  const a = game(45);
  const ta = trip(a, { found: true });
  const rp = a.p.rp,
    rep = a.p.rep;
  const out = X.finish(a.p, ta.res);
  assert.equal(out.lead.found, true);
  assert.equal(out.lead.paid, true);
  assert.deepEqual(clone(out.lead.reward), { rp: 6, rep: 0.5, clue: 1 });
  assert.equal(out.lead.left, 1);
  assert.ok(a.p.rp - rp >= 6, 'the research was paid');
  assert.ok(a.p.rep - rep >= 0.5);
  assert.equal(a.p.clues[ta.dex], 2, 'the walk gave a clue, the lead one more');
  const b = game(45);
  const tb = trip(b, { found: false });
  const rpb = b.p.rp;
  const outb = X.finish(b.p, tb.res);
  assert.equal(outb.lead.found, false);
  assert.equal(outb.lead.paid, false);
  assert.ok(b.p.rp - rpb < 6, 'nothing for a lead that was not found');
  // a plain trip says nothing about a lead
  const c = game(45);
  assert.ok(X.start(c.p, c.team, c.p.parks[0].id, 3).ok);
  assert.equal(X.finish(c.p, fx.result(G, c.p, {})).lead, null);
});

test('at most two found leads a day are paid; the third still finds its Pokémon and says so', () => {
  const g = game(45);
  const paid = [];
  for (let i = 0; i < 3; i++) {
    const t = trip(g, { found: true, seed: 3 + i });
    const out = X.finish(g.p, t.res);
    paid.push(out.lead.paid);
    // (the team is home again: start the next one)
    g.p.team = g.team;
  }
  assert.deepEqual(paid, [true, true, false]);
  assert.equal(P.Goals.leadToday(g.p).left, 0);
  // the next day it pays again
  assert.equal(P.Goals.leadToday(g.p, Date.now() + 864e5 * 1.2).left, 2);
});

test('the daily count is repaired on load and merged: a lead paid on the other device counts today', () => {
  const p = game(45).p;
  p.goals = { lead: { d: 'x', n: 99 } };
  P.Goals.clean(p);
  assert.deepEqual(clone(p.goals.lead), { d: -1, n: 2 });
  const a = game(45).p,
    b = game(45).p;
  P.Goals.sync(a);
  P.Goals.sync(b);
  const day = P.Goals.dayIndex(Date.now());
  a.goals.lead = { d: day, n: 1 };
  b.goals.lead = { d: day, n: 2 };
  P.Goals.mergeInto(a, b);
  assert.equal(a.goals.lead.n, 2);
  b.goals.lead = { d: day + 1, n: 1 };
  P.Goals.mergeInto(a, b);
  assert.deepEqual(clone(a.goals.lead), { d: day + 1, n: 1 }, 'a later day wins');
});
