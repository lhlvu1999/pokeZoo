/* ============ goals.js — Pokemon Park: daily and weekly park goals, and calendar events (feature program F-DAILY, F-CAL) ============
 * Pure rules, no DOM; the numbers and the pools are in goals-config.js, the card is js/ui/park-goals-ui.js. Park seasons and their
 * spotlights (seasons.js) are a different, slower rhythm and are not touched.
 *
 *   THE SAVE   p.goals = { v, day, week, daily: [{ id, prog, claimed }], weekly: [...], events: { id: { y, prog, claimed } } }   (park save version 22)
 *              account-wide, like research, staff and seasons. Everything is repaired on load (clean): unknown ids are dropped, progress is
 *              capped by the need, a goal is claimed at most once.
 *   TODAY      the local calendar day (the visitor requests' day, requests.js dayIndex); the week starts on Monday. A new day draws
 *              PICK.daily goals from the pool, a new week PICK.weekly, from a seed made of the day number only (every device draws the same
 *              ones), among the goals the player's rank allows. What was not claimed is replaced: there is no streak and no punishment.
 *   COUNTING   note(p, kind, n) is called next to the counters the park already keeps (a trip home, a catch, a request claimed, a berry
 *              shared, a site gathered, a hatch, an evolution, a release). It only adds to goals that are running and not claimed.
 *   EVENTS     windows of real dates (UTC) from the web clock (clock.js); one goal each, once a year.
 *   PAYING     claim() pays coins, research and reputation through Economy.add, once. Nothing is ever paid for by real money.
 */
G.Park = G.Park || {};
G.Park.Goals = (() => {
  const C = () => G.Park.GoalsConfig;
  const E = () => G.Park.Economy;
  const R = () => G.Park.Requests;
  const Ck = () => G.Park.Clock;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const int = (v, max = 1e9) => (Number.isFinite(+v) ? Math.floor(clamp(+v, 0, max)) : 0);
  const nowOf = () => (Ck() ? Ck().now() : Date.now());
  const dayIndex = (now) => (R() && R().dayIndex ? R().dayIndex(now) : Math.floor(now / 864e5));
  /** Weeks start on Monday (day 0 of the epoch was a Thursday). */
  const weekIndex = (day) => Math.floor((day + 3) / 7);

  const blank = () => ({ v: 1, day: -1, week: -1, daily: [], weekly: [], events: {}, lead: { d: -1, n: 0 } });
  const state = (p) => {
    const g = p.goals && typeof p.goals === "object" ? p.goals : (p.goals = blank());
    if (!Array.isArray(g.daily)) g.daily = [];
    if (!Array.isArray(g.weekly)) g.weekly = [];
    if (!g.events || typeof g.events !== "object") g.events = {};
    if (!g.lead || typeof g.lead !== "object") g.lead = { d: -1, n: 0 };
    return g;
  };

  const DEF = () => Object.fromEntries([...C().DAILY, ...C().WEEKLY].map((d) => [d.id, d]));

  /** A small seeded generator (the same on every device for the same number). */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** `n` goals of different kinds from the pool, among those the rank allows, chosen by the seed. */
  function pick(pool, seed, n, rank) {
    const rnd = rng(seed);
    const open = pool.filter((g) => g.minRank <= rank);
    const out = [];
    const used = new Set();
    for (let i = open.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [open[i], open[j]] = [open[j], open[i]];
    }
    for (const g of open) {
      if (out.length >= n) break;
      if (used.has(g.kind)) continue;
      used.add(g.kind);
      out.push({ id: g.id, prog: 0, claimed: 0 });
    }
    return out;
  }

  /** Draws today's and this week's goals when the day or the week changed. → the state */
  function sync(p, now = nowOf()) {
    const st = state(p);
    const day = dayIndex(now),
      week = weekIndex(day),
      rank = E().rank(p.rep);
    if (st.day !== day) {
      st.day = day;
      st.daily = pick(C().DAILY, day * 7919 + 17, C().PICK.daily, rank);
    }
    if (st.week !== week) {
      st.week = week;
      st.weekly = pick(C().WEEKLY, week * 104729 + 31, C().PICK.weekly, rank);
    }
    return st;
  }

  // ---------------- events ----------------

  /** Month and day of a moment in UTC. */
  const mdOf = (now) => {
    const d = new Date(now);
    return { m: d.getUTCMonth() + 1, d: d.getUTCDate(), y: d.getUTCFullYear() };
  };
  const ord = (m, d) => m * 100 + d;
  /** The events open at `now`: [{ def, y }] where y is the year the window started in (a window across the new year starts the year before). */
  function active(now = nowOf()) {
    const t = mdOf(now),
      here = ord(t.m, t.d);
    const out = [];
    for (const e of C().EVENTS) {
      const a = ord(e.from[0], e.from[1]),
        b = ord(e.to[0], e.to[1]);
      const wraps = b < a;
      const open = wraps ? here >= a || here <= b : here >= a && here <= b;
      if (open) out.push({ def: e, y: wraps && here <= b ? t.y - 1 : t.y });
    }
    return out;
  }
  /** The state of an event run, reset when it is a new year's window. */
  function eventState(p, id, y) {
    const ev = state(p).events;
    if (!ev[id] || ev[id].y !== y) ev[id] = { y, prog: 0, claimed: 0 };
    return ev[id];
  }

  // ---------------- views ----------------

  function line(def, st, scope) {
    const prog = Math.min(def.need, int(st.prog));
    return {
      scope,
      id: def.id,
      kind: def.kind,
      text: def.text,
      title: def.title || "",
      need: def.need,
      prog,
      done: prog >= def.need,
      claimed: !!st.claimed,
      reward: def.reward,
    };
  }

  /** What the card shows: { daily, weekly, events, ready } (ready = goals done and not claimed yet). */
  function view(p, now = nowOf()) {
    const st = sync(p, now),
      defs = DEF();
    const daily = st.daily.filter((g) => defs[g.id]).map((g) => line(defs[g.id], g, "daily"));
    const weekly = st.weekly.filter((g) => defs[g.id]).map((g) => line(defs[g.id], g, "weekly"));
    const events = active(now).map(({ def, y }) => Object.assign(line(def, eventState(p, def.id, y), "event"), { until: def.to }));
    const ready = [...daily, ...weekly, ...events].filter((g) => g.done && !g.claimed).length;
    return { daily, weekly, events, ready };
  }
  /** How many goals wait to be claimed (the bar's alert and the Next up line). */
  const readyCount = (p, now = nowOf()) => view(p, now).ready;
  /** The first goal that can be claimed now: { scope, id } or null. */
  function firstReady(p, now = nowOf()) {
    const v = view(p, now);
    return [...v.daily, ...v.weekly, ...v.events].find((g) => g.done && !g.claimed) || null;
  }

  // ---------------- counting and paying ----------------

  /** Counts `n` of `kind` toward every running goal of that kind that is not claimed. */
  function note(p, kind, n = 1, now = nowOf()) {
    if (!C().KINDS.includes(kind)) return;
    const add = Math.max(0, Math.floor(+n) || 0);
    if (!add) return;
    const st = sync(p, now),
      defs = DEF();
    for (const g of [...st.daily, ...st.weekly]) {
      const d = defs[g.id];
      if (d && d.kind === kind && !g.claimed) g.prog = Math.min(d.need, int(g.prog) + add);
    }
    for (const { def, y } of active(now)) {
      if (def.kind !== kind) continue;
      const e = eventState(p, def.id, y);
      if (!e.claimed) e.prog = Math.min(def.need, int(e.prog) + add);
    }
  }

  /** Pays one finished goal, once. `scope` daily | weekly | event. → { ok, reward, why? } */
  function claim(p, scope, id, now = nowOf()) {
    const v = view(p, now);
    const list = scope === "daily" ? v.daily : scope === "weekly" ? v.weekly : scope === "event" ? v.events : [];
    const g = list.find((x) => x.id === id);
    if (!g) return { ok: false, why: "That goal is not running now." };
    if (g.claimed) return { ok: false, why: "Already claimed." };
    if (!g.done) return { ok: false, why: "The goal is not met yet." };
    const st = state(p);
    if (scope === "event") {
      const hit = active(now).find((a) => a.def.id === id);
      eventState(p, id, hit.y).claimed = 1;
    } else (scope === "daily" ? st.daily : st.weekly).find((x) => x.id === id).claimed = 1;
    const rw = g.reward;
    if (rw.coins) E().add(p, "coins", rw.coins);
    if (rw.rp) E().add(p, "rp", rw.rp);
    if (rw.rep) E().add(p, "rep", rw.rep);
    return { ok: true, reward: rw };
  }

  // ---------------- rare leads (F-RARE) ----------------

  /** Rare lead trips paid today and how many are left: { n, left, ok } (a trip pays while `ok`). */
  function leadToday(p, now = nowOf()) {
    const L = state(p).lead,
      day = dayIndex(now);
    const n = L.d === day ? int(L.n, 99) : 0;
    return { n, left: Math.max(0, C().LEAD.perDay - n), ok: n < C().LEAD.perDay };
  }
  /** Pays one found rare lead (research and reputation, once a trip, at most `perDay` a day). → { paid, reward?, left } */
  function payLead(p, now = nowOf()) {
    const t = leadToday(p, now);
    if (!t.ok) return { paid: false, left: 0 };
    const L = state(p).lead;
    L.d = dayIndex(now);
    L.n = t.n + 1;
    const rw = { rp: C().LEAD.rp, rep: C().LEAD.rep, clue: C().LEAD.clue };
    E().add(p, "rp", rw.rp);
    E().add(p, "rep", rw.rep);
    return { paid: true, reward: rw, left: Math.max(0, C().LEAD.perDay - L.n) };
  }

  // ---------------- the save ----------------

  /** Repairs p.goals in place: unknown ids dropped, progress capped, flags 0 or 1, a bounded number of events. */
  function clean(p) {
    const src = p.goals && typeof p.goals === "object" ? p.goals : {};
    const defs = DEF();
    const fix = (list, scope) =>
      (Array.isArray(list) ? list : [])
        .filter((g) => g && defs[g.id] && (scope === "daily" ? C().DAILY : C().WEEKLY).some((d) => d.id === g.id))
        .slice(0, 6)
        .map((g) => ({ id: g.id, prog: Math.min(defs[g.id].need, int(g.prog)), claimed: g.claimed ? 1 : 0 }));
    const events = {};
    for (const e of C().EVENTS) {
      const s = src.events && src.events[e.id];
      if (s && typeof s === "object") events[e.id] = { y: int(s.y, 9999), prog: Math.min(e.need, int(s.prog)), claimed: s.claimed ? 1 : 0 };
    }
    const lead = src.lead && typeof src.lead === "object" ? { d: Number.isFinite(+src.lead.d) ? Math.floor(+src.lead.d) : -1, n: Math.min(C().LEAD.perDay, int(src.lead.n, 99)) } : { d: -1, n: 0 };
    p.goals = { v: 1, day: Number.isFinite(+src.day) ? Math.floor(+src.day) : -1, week: Number.isFinite(+src.week) ? Math.floor(+src.week) : -1, daily: fix(src.daily, "daily"), weekly: fix(src.weekly, "weekly"), events, lead };
    return p.goals;
  }

  /**
   * The park section is merged whole by its revision (db.js): the winner takes from the loser what only grows. The same day or week keeps the
   * better progress and any claim (so a goal paid on one device cannot be paid again on the other); an event run of the same year likewise.
   */
  function mergeInto(win, lose) {
    if (!lose || !lose.goals || typeof lose.goals !== "object") return;
    const w = state(win),
      l = lose.goals;
    const merge = (a, b) => {
      for (const g of Array.isArray(b) ? b : []) {
        const mine = a.find((x) => x.id === g.id);
        if (mine) {
          mine.prog = Math.max(int(mine.prog), int(g.prog));
          mine.claimed = mine.claimed || g.claimed ? 1 : 0;
        }
      }
    };
    if (l.lead && w.lead) {
      // a lead paid on the other device counts toward today's limit; a later day wins
      if (l.lead.d === w.lead.d) w.lead.n = Math.max(int(w.lead.n), Math.min(C().LEAD.perDay, int(l.lead.n, 99)));
      else if (Number.isFinite(+l.lead.d) && l.lead.d > w.lead.d) w.lead = { d: Math.floor(+l.lead.d), n: Math.min(C().LEAD.perDay, int(l.lead.n, 99)) };
    }
    if (l.day === w.day) merge(w.daily, l.daily);
    if (l.week === w.week) merge(w.weekly, l.weekly);
    for (const id of Object.keys(l.events || {})) {
      const a = w.events[id],
        b = l.events[id];
      if (!b || typeof b !== "object") continue;
      if (!a || b.y > a.y) w.events[id] = { y: int(b.y, 9999), prog: int(b.prog), claimed: b.claimed ? 1 : 0 };
      else if (a.y === b.y) {
        a.prog = Math.max(int(a.prog), int(b.prog));
        a.claimed = a.claimed || b.claimed ? 1 : 0;
      }
    }
  }

  return { dayIndex, weekIndex, sync, active, view, readyCount, firstReady, note, claim, leadToday, payLead, clean, mergeInto, blank };
})();
