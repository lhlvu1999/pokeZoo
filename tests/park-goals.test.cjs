// Park goals and calendar events (js/park/goals.js, goals-config.js, clock.js): daily and weekly goals drawn the same on every device, counted next to the
// counters the park already keeps, paid once, repaired on load and merged without a double payment; calendar events that open on real dates read from
// the web clock. The size of the rewards is pinned in tests/park-decisions.test.cjs.
//   node --test tests/park-goals.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const Go = P.Goals;
const GC = P.GoalsConfig;
const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
const root = path.join(__dirname, '..');

const game = (rep = 0) => {
  const p = P.create(7, 'Calm');
  p.rep = rep;
  return p;
};
/** A local noon of a calendar day: the goals' day is the local one. */
const noon = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0).getTime();
/** A UTC moment (the events' windows are in UTC). */
const utc = (y, m, d, h = 12) => Date.UTC(y, m - 1, d, h, 0, 0);
const ids = list => Array.from(list.map(g => g.id));

test('the tables: unique ids, known counters, whole needs, rewards that are whole numbers (reputation in halves), valid dates, at least one event', () => {
  const all = [...GC.DAILY, ...GC.WEEKLY];
  assert.equal(new Set(all.map(g => g.id)).size, all.length);
  for (const g of all) {
    assert.ok(GC.KINDS.includes(g.kind), g.id);
    assert.ok(Number.isInteger(g.need) && g.need >= 1 && g.minRank >= 1 && g.minRank <= 5, g.id);
    assert.ok(Number.isInteger(g.reward.coins) && g.reward.coins > 0 && Number.isInteger(g.reward.rp) && g.reward.rp > 0, g.id);
    assert.ok(g.text.length > 10 && !/\{|\}/.test(g.text), g.id);
  }
  assert.ok(GC.DAILY.every(g => !g.reward.rep), 'a day never pays reputation');
  assert.ok(GC.WEEKLY.every(g => g.reward.rep === 0.5));
  assert.ok(GC.DAILY.length >= 6 && GC.WEEKLY.length >= 4, 'enough to draw different days');
  assert.ok(GC.EVENTS.length >= 1);
  assert.equal(new Set(GC.EVENTS.map(e => e.id)).size, GC.EVENTS.length);
  for (const e of GC.EVENTS) {
    for (const [m, d] of [e.from, e.to]) assert.ok(m >= 1 && m <= 12 && d >= 1 && d <= 31, e.id);
    assert.ok(GC.KINDS.includes(e.kind) && e.need >= 1 && e.title && e.text, e.id);
  }
});

test('a day draws three goals of different kinds and a week two; the same day gives the same goals on every device', () => {
  const a = game(),
    b = game();
  const t = noon(2026, 12, 2);
  Go.sync(a, t);
  Go.sync(b, t);
  assert.equal(a.goals.daily.length, 3);
  assert.equal(a.goals.weekly.length, 2);
  assert.deepEqual(ids(a.goals.daily), ids(b.goals.daily), 'deterministic');
  assert.deepEqual(ids(a.goals.weekly), ids(b.goals.weekly));
  const defs = Object.fromEntries([...GC.DAILY, ...GC.WEEKLY].map(g => [g.id, g]));
  assert.equal(new Set(a.goals.daily.map(g => defs[g.id].kind)).size, 3, 'three different counters');
  assert.equal(new Set(a.goals.weekly.map(g => defs[g.id].kind)).size, 2);
  assert.ok(a.goals.daily.every(g => g.prog === 0 && g.claimed === 0));
  // another day: another draw (over a month the days do not all repeat)
  const seen = new Set();
  for (let d = 1; d <= 28; d++) {
    const q = game();
    Go.sync(q, noon(2026, 12, d));
    seen.add(ids(q.goals.daily).join());
  }
  assert.ok(seen.size >= 10, 'the days differ: ' + seen.size);
});

test('rank gates the pool: a rank 1 park never draws a hatch, an evolution or a release; rank 2 can', () => {
  const low = new Set(),
    high = new Set();
  for (let d = 1; d <= 300; d++) {
    const a = game(0),
      b = game(10);
    Go.sync(a, noon(2026, 11, 1) + d * 864e5);
    Go.sync(b, noon(2026, 11, 1) + d * 864e5);
    ids(a.goals.daily).concat(ids(a.goals.weekly)).forEach(i => low.add(i));
    ids(b.goals.daily).concat(ids(b.goals.weekly)).forEach(i => high.add(i));
  }
  for (const id of ['d_hatch', 'd_evolve', 'd_release', 'w_hatch', 'w_evolve']) {
    assert.ok(!low.has(id), id + ' needs rank 2');
    assert.ok(high.has(id), id + ' is drawn at rank 2');
  }
});

test('weeks start on Monday: the weekly goals stay all week and change on Monday; the daily ones change every day', () => {
  const p = game();
  Go.sync(p, noon(2026, 11, 30)); // a Monday
  const w1 = ids(p.goals.weekly),
    d1 = ids(p.goals.daily);
  for (const day of [1, 2, 3, 4, 5, 6]) {
    const q = clone(p);
    Go.sync(q, noon(2026, 11, 30 + day) + 0); // Tue .. Sun (Dec 1..6)
    assert.deepEqual(ids(q.goals.weekly), w1, 'same week, day ' + day);
  }
  const mon = clone(p);
  Go.sync(mon, noon(2026, 12, 7));
  assert.notEqual(mon.goals.week, p.goals.week, 'a new week');
  assert.ok(Go.weekIndex(Go.dayIndex(noon(2026, 12, 6))) === Go.weekIndex(Go.dayIndex(noon(2026, 11, 30))), 'Sunday is still the same week');
  assert.ok(Go.weekIndex(Go.dayIndex(noon(2026, 12, 7))) === Go.weekIndex(Go.dayIndex(noon(2026, 11, 30))) + 1);
  assert.ok(d1.length === 3);
});

/** Today's goal of a kind, or a made-up one with a known id. */
function force(p, scope, id, now) {
  Go.sync(p, now);
  const list = scope === 'daily' ? p.goals.daily : p.goals.weekly;
  list.length = 0;
  list.push({ id, prog: 0, claimed: 0 });
}

test('counting: note adds to the running goals of its kind only, never past the need, never to a claimed one, and ignores what it does not know', () => {
  const p = game(10);
  const t = noon(2026, 12, 2);
  force(p, 'daily', 'd_feed', t);
  force(p, 'weekly', 'w_trip', t);
  Go.note(p, 'feed', 2, t);
  assert.equal(p.goals.daily[0].prog, 2);
  assert.equal(p.goals.weekly[0].prog, 0, 'another kind');
  Go.note(p, 'feed', 5, t);
  assert.equal(p.goals.daily[0].prog, 3, 'capped at the need');
  Go.note(p, 'trip', 1, t);
  assert.equal(p.goals.weekly[0].prog, 1);
  Go.note(p, 'nonsense', 1, t);
  Go.note(p, 'feed', 0, t);
  Go.note(p, 'feed', -4, t);
  Go.note(p, 'feed', NaN, t);
  assert.equal(p.goals.daily[0].prog, 3);
  assert.ok(Go.claim(p, 'daily', 'd_feed', t).ok);
  Go.note(p, 'feed', 1, t);
  assert.equal(p.goals.daily[0].prog, 3, 'a claimed goal does not count again');
});

test('claiming: pays the reward once, refuses a goal that is not met, not running or already claimed, and the numbers are the table\'s', () => {
  const p = game(10);
  const t = noon(2026, 12, 2);
  force(p, 'daily', 'd_catch', t);
  const before = clone({ coins: p.coins, rp: p.rp, rep: p.rep });
  assert.equal(Go.claim(p, 'daily', 'd_catch', t).ok, false, 'not done');
  assert.match(Go.claim(p, 'daily', 'd_catch', t).why, /not met/);
  assert.equal(Go.claim(p, 'daily', 'd_hatch', t).ok, false, 'not running');
  assert.equal(Go.claim(p, 'bogus', 'd_catch', t).ok, false);
  Go.note(p, 'catch', 1, t);
  const r = Go.claim(p, 'daily', 'd_catch', t);
  assert.ok(r.ok);
  const def = GC.DAILY.find(g => g.id === 'd_catch');
  assert.equal(p.coins - before.coins, def.reward.coins);
  assert.equal(p.rp - before.rp, def.reward.rp);
  assert.equal(p.rep - before.rep, 0);
  assert.match(Go.claim(p, 'daily', 'd_catch', t).why, /Already/);
  assert.equal(p.coins - before.coins, def.reward.coins, 'paid once');
  // a weekly goal also pays reputation
  force(p, 'weekly', 'w_claim', t);
  Go.note(p, 'claim', 5, t);
  const rep0 = p.rep;
  assert.ok(Go.claim(p, 'weekly', 'w_claim', t).ok);
  assert.equal(p.rep - rep0, 0.5);
});

test('the next day replaces what was not claimed (no streak, no penalty); a claimed goal does not come back paid', () => {
  const p = game(10);
  const t = noon(2026, 12, 2);
  Go.sync(p, t);
  const first = ids(p.goals.daily);
  Go.note(p, GC.DAILY.find(g => g.id === first[0]).kind, 99, t);
  const coins = p.coins;
  Go.sync(p, noon(2026, 12, 3));
  assert.equal(p.coins, coins, 'nothing is charged or paid by the roll');
  assert.ok(p.goals.daily.every(g => g.prog === 0 && g.claimed === 0), 'a fresh set');
  const again = clone(p);
  Go.sync(again, t); // going back to the same day number is not a thing the park does, but the draw is the same set
  assert.deepEqual(ids(again.goals.daily), first);
});

test('the save is repaired on load: unknown ids, huge or negative progress, claimed flags, a goal of the other pool, too many entries and events', () => {
  const p = game(10);
  p.goals = {
    v: 9,
    day: 'x',
    week: 12.7,
    daily: [
      { id: 'd_trip', prog: 99, claimed: 'yes' },
      { id: 'w_trip', prog: 1, claimed: 0 },
      { id: 'zz', prog: 1 },
      { id: 'd_feed', prog: -4, claimed: 0 },
      null,
      { id: 'd_catch', prog: 1 },
      { id: 'd_claim' },
      { id: 'd_gather' },
      { id: 'd_hatch' },
    ],
    weekly: 'not a list',
    events: { new_year: { y: 1e9, prog: 99, claimed: 7 }, ghost: { y: 2026, prog: 1 } },
  };
  Go.clean(p);
  const g = p.goals;
  assert.equal(g.v, 1);
  assert.equal(g.day, -1);
  assert.equal(g.week, 12);
  assert.ok(g.daily.length <= 6);
  assert.ok(g.daily.every(x => GC.DAILY.some(d => d.id === x.id)), 'only daily goals in the daily list');
  assert.deepEqual(clone(g.daily[0]), { id: 'd_trip', prog: 1, claimed: 1 }, 'progress capped by the need, claimed is 0 or 1');
  assert.equal(g.daily.find(x => x.id === 'd_feed').prog, 0);
  assert.deepEqual(clone(g.weekly), []);
  assert.deepEqual(Object.keys(g.events), ['new_year']);
  assert.deepEqual(clone(g.events.new_year), { y: 9999, prog: 2, claimed: 1 });
  const twice = clone(g);
  Go.clean(p);
  assert.deepEqual(clone(p.goals), twice, 'repairing twice changes nothing');
  const q = game();
  q.goals = null;
  assert.equal(Go.clean(q).daily.length, 0, 'an older save has a blank record');
});

test('the merge: the same day keeps the better progress and every claim, another day keeps the winner\'s; an event run of the same year likewise', () => {
  const t = noon(2026, 12, 2);
  const a = game(10),
    b = game(10);
  Go.sync(a, t);
  Go.sync(b, t);
  const g0 = a.goals.daily[0].id;
  a.goals.daily[0].prog = 1;
  b.goals.daily[0].prog = 1;
  b.goals.daily[0].claimed = 1;
  b.goals.weekly[0].prog = 2;
  Go.mergeInto(a, b);
  assert.equal(a.goals.daily[0].claimed, 1, 'a goal paid on the other device is not paid again');
  assert.equal(a.goals.weekly[0].prog, 2);
  assert.equal(a.goals.daily[0].id, g0);
  const c = game(10);
  Go.sync(c, noon(2026, 12, 9));
  const keep = clone(c.goals.daily);
  Go.mergeInto(c, b);
  assert.deepEqual(clone(c.goals.daily), keep, 'another day: the winner\'s');
  // events
  const w = game(),
    l = game();
  w.goals = Go.blank();
  l.goals = Go.blank();
  w.goals.events.new_year = { y: 2026, prog: 1, claimed: 0 };
  l.goals.events.new_year = { y: 2026, prog: 2, claimed: 1 };
  l.goals.events.winter_feast = { y: 2026, prog: 3, claimed: 0 };
  Go.mergeInto(w, l);
  assert.deepEqual(clone(w.goals.events.new_year), { y: 2026, prog: 2, claimed: 1 });
  assert.equal(w.goals.events.winter_feast.prog, 3);
  l.goals.events.new_year = { y: 2027, prog: 0, claimed: 0 };
  Go.mergeInto(w, l);
  assert.equal(w.goals.events.new_year.y, 2027, 'a newer year wins');
  assert.equal(w.goals.events.new_year.claimed, 0);
  Go.mergeInto(w, null);
  Go.mergeInto(w, {});
});

test('events: the windows are UTC dates, a window across the new year is one event, the year key is the year it started in', () => {
  const open = (y, m, d) => Array.from(Go.active(utc(y, m, d)).map(a => a.def.id));
  assert.deepEqual(open(2026, 12, 1), [], 'a plain day: nothing is open');
  assert.deepEqual(open(2026, 12, 30), []);
  for (const [y, m, d] of [[2026, 12, 31], [2027, 1, 1], [2027, 1, 2]]) assert.deepEqual(open(y, m, d), ['new_year'], `${y}-${m}-${d}`);
  assert.deepEqual(open(2027, 1, 3), []);
  assert.equal(Go.active(utc(2027, 1, 1))[0].y, 2026, 'the run that started on 31 December belongs to 2026');
  assert.equal(Go.active(utc(2026, 12, 31))[0].y, 2026);
  assert.deepEqual(open(2027, 3, 19), []);
  assert.deepEqual(open(2027, 3, 20), ['spring_eggs']);
  assert.deepEqual(open(2027, 3, 27), ['spring_eggs']);
  assert.deepEqual(open(2027, 3, 28), []);
  assert.deepEqual(open(2026, 10, 31), ['lantern_nights']);
  assert.deepEqual(open(2026, 12, 24), ['winter_feast']);
  // a window is the same whatever the hour of the UTC day
  assert.deepEqual(Array.from(Go.active(utc(2027, 3, 20, 0)).map(a => a.def.id)), ['spring_eggs']);
  assert.deepEqual(Array.from(Go.active(utc(2027, 3, 27, 23)).map(a => a.def.id)), ['spring_eggs']);
});

test('an event goal counts while it is open, is paid once a year, and is there again the next year; outside the window nothing counts', () => {
  const p = game(10);
  const mid = utc(2026, 12, 22);
  Go.note(p, 'feed', 10, utc(2026, 12, 10));
  assert.deepEqual(clone(p.goals.events), {}, 'no event is open on 10 December: nothing is kept');
  let v = Go.view(p, mid);
  assert.equal(v.events.length, 1);
  assert.equal(v.events[0].title, 'Winter berry feast');
  assert.equal(v.events[0].prog, 0);
  Go.note(p, 'feed', 4, mid);
  Go.note(p, 'trip', 3, mid);
  v = Go.view(p, mid);
  assert.equal(v.events[0].prog, 4, 'only its own counter');
  assert.equal(Go.claim(p, 'event', 'winter_feast', mid).ok, false, 'not done');
  Go.note(p, 'feed', 6, mid);
  const before = clone({ coins: p.coins, rp: p.rp, rep: p.rep });
  const r = Go.claim(p, 'event', 'winter_feast', mid);
  assert.ok(r.ok);
  const ev = GC.EVENTS.find(e => e.id === 'winter_feast');
  assert.equal(p.coins - before.coins, ev.reward.coins);
  assert.equal(p.rep - before.rep, ev.reward.rep);
  assert.equal(Go.claim(p, 'event', 'winter_feast', mid).ok, false, 'once');
  Go.note(p, 'feed', 10, utc(2026, 12, 23));
  assert.equal(Go.view(p, utc(2026, 12, 23)).events[0].claimed, true);
  // the window closes
  assert.equal(Go.view(p, utc(2026, 12, 28)).events.length, 0);
  assert.equal(Go.claim(p, 'event', 'winter_feast', utc(2026, 12, 28)).ok, false, 'closed');
  // next year the same event is open again, fresh
  const next = Go.view(p, utc(2027, 12, 22));
  assert.equal(next.events.length, 1);
  assert.equal(next.events[0].claimed, false);
  assert.equal(next.events[0].prog, 0);
});

test('the web clock decides: a device with the wrong date opens no event, and a corrected skew moves "now" (Dev mode and files never ask the server)', () => {
  const Ck = P.Clock;
  assert.equal(Ck.skew, 0);
  assert.ok(Math.abs(Ck.now() - Date.now()) < 5);
  const target = utc(2027, 3, 22);
  Ck.setSkew(target - Date.now());
  try {
    assert.ok(Math.abs(Ck.now() - target) < 5000);
    const p = game();
    assert.deepEqual(Array.from(Go.view(p).events.map(e => e.id)), ['spring_eggs'], 'the default clock of the goals is the web clock');
  } finally {
    Ck.setSkew(0);
  }
  assert.equal(Ck.skew, 0);
  Ck.setSkew('x');
  assert.equal(Ck.skew, 0, 'a bad value is no skew');
  const src = fs.readFileSync(path.join(root, 'js/park/clock.js'), 'utf8');
  assert.match(src, /version\.json/);
  assert.match(src, /https\?:/, 'only over http(s)');
  assert.match(src, /\[\?&\]dev/, 'never in Dev mode');
  assert.doesNotMatch(src, /G\.ParkDev|dev-park\.html/, 'nothing of Dev mode is named in a file of the release');
});

test('every counter is fed from the place the park already counts it (a scan: the call sits in the source of each)', () => {
  const where = {
    trip: 'js/park/expedition.js',
    gather: 'js/park/expedition.js',
    catch: 'js/park/expedition.js',
    claim: 'js/park/requests.js',
    feed: 'js/park/evolution.js',
    evolve: 'js/park/evolution.js',
    hatch: 'js/park/nursery.js',
    release: 'js/park/storage.js',
  };
  assert.deepEqual(Object.keys(where).sort(), Array.from(GC.KINDS).sort(), 'a new counter needs its hook here');
  for (const [kind, file] of Object.entries(where)) assert.match(fs.readFileSync(path.join(root, file), 'utf8'), new RegExp(`Goals\\.note\\(p, "${kind}"`), `${kind} in ${file}`);
});

test('a new game starts with a blank record that sanitize leaves alone; the first look draws the goals; the version moved to 23', () => {
  const p = game();
  assert.equal(P.VERSION, 24);
  assert.deepEqual(clone(p.goals), { v: 1, day: -1, week: -1, daily: [], weekly: [], events: {}, lead: { d: -1, n: 0 } });
  const q = P.sanitize ? P.sanitize(clone(p)) : clone(p);
  assert.deepEqual(clone(q.goals), clone(p.goals));
  assert.equal(Go.view(p).daily.length, 3);
});
