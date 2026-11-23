/* ============ shiny.js — Pokemon Park: shiny encounters, the Shiny Sign meter and shiny records ============
 * Design doc "Shiny encounters". Pure rules over the park state; every number is in js/park/shiny-config.js.
 *
 *   ROLL      rollTrip(p, pool, seed)   at DEPARTURE (wild.js) one seeded roll decides whether this trip carries ONE shiny wild Pokémon
 *                                       and which species. The result is stored in the trip's `wild` record (`wild.shiny`), so a reload
 *                                       can never re-roll it. Only species with shiny sheets and never a legendary or mythical one.
 *   METER     p.shiny = { v, meter, since, found, day: { d, pts }, last }   the Shiny Sign: earned by expeditions, raises the rate in
 *             steps, resets ONLY when a shiny appears (the trip that carried one); a hard pity bounds the wait (PITY.hard trips).
 *   TRIP END  afterTrip(p, info)        called once by Expedition.finish
 *   EGGS      eggChance / rollEgg       a shiny parent raises the egg's chance a little
 *   RECORDS   caught(p, dex, src)       first date, count and source of the shinies of a species (the Pokédex), the counter for titles
 *
 * Fairness: nothing here reads or writes the Survivor save; a shiny of the park is cosmetic (a sprite and a star).
 */
G.Park = G.Park || {};
G.Park.Shiny = (() => {
  const C = () => G.Park.ShinyConfig;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) =>
    Number.isFinite(+v) ? clamp(+v, 0, max) : d;
  const int = (v, max = 1e9) => Math.floor(num(v, 0, max));
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  /** The local calendar day of a moment: the key of the daily cap. */
  const dayKey = (now) => {
    const d = new Date(now);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  // ---------------- who can be shiny ----------------

  /** Can this species be shiny at all? It has shiny sheets (sprite meta `sh`) and is not legendary or mythical (`leg`). */
  function eligible(dex) {
    const d = G.DEX_BY && G.DEX_BY[+dex];
    if (!d || d.leg) return false;
    return !!(G.Sprites && G.Sprites.hasShiny && G.Sprites.hasShiny(+dex));
  }
  /** Do the shiny sheets of the species exist? (A resident keeps its shiny flag after evolving into one with none.) */
  const hasSheets = (dex) =>
    !!(G.Sprites && G.Sprites.hasShiny && G.Sprites.hasShiny(+dex));

  // ---------------- the saved state ----------------

  const blank = () => ({
    v: 1,
    meter: 0,
    since: 0,
    found: 0,
    day: { d: "", pts: 0 },
    last: null,
  });
  /** The state of the park (made on first use; every field checked, so a hand-edited value cannot break the rules). */
  function state(p) {
    if (!p.shiny || typeof p.shiny !== "object") p.shiny = blank();
    return p.shiny;
  }
  /** Cleans `p.shiny` IN PLACE (park.js sanitize): numbers clamped, the day key checked, the last shiny's species known. */
  function clean(p) {
    const s =
      p.shiny && typeof p.shiny === "object" && !Array.isArray(p.shiny)
        ? p.shiny
        : {};
    const d = s.day && typeof s.day === "object" ? s.day : {};
    const L = s.last && typeof s.last === "object" ? s.last : null;
    p.shiny = {
      v: 1,
      meter: Math.round(num(s.meter, 0, C().METER.max) * 10) / 10,
      since: int(s.since, C().CAPS.since),
      found: int(s.found, C().CAPS.found),
      day: {
        d: DAY_RE.test(d.d) ? d.d : "",
        pts: Math.round(num(d.pts, 0, C().METER.daily) * 10) / 10,
      },
      last:
        L && G.Park.Species.has(+L.dex)
          ? { at: int(L.at, 4e12), dex: +L.dex }
          : null,
    };
    return p.shiny;
  }

  // ---------------- the rate ----------------

  /** The meter's step reached at `meter`: { i, at, mult, name } and the next one (or null). */
  function stepOf(meter) {
    const st = C().METER.steps;
    let i = 0;
    for (let k = 0; k < st.length; k++) if (meter >= st[k].at) i = k;
    return { i, ...st[i], next: st[i + 1] || null };
  }
  /** The Pokédex boost earned so far: { mult, active: [text], next } (the sum of the steps met, never above BOOSTS.max). */
  function boostOf(p) {
    const B = C().BOOSTS,
      total = (G.DEX || []).length || 1;
    const seen = Object.keys(p.seen || {}).length / total;
    let add = 0;
    const active = [];
    let next = null;
    for (const s of B.steps) {
      if (seen >= s.seen) {
        add += s.add;
        active.push(s.text);
      } else if (!next) next = s;
    }
    return { mult: Math.min(B.max, 1 + add), active, next, seen };
  }
  /** Dev only (never saved): a fixed multiplier replacing the meter's step and the boost; null = off. */
  let override = null;
  const setOverride = (m) => (override = Number.isFinite(+m) && +m > 0 ? Math.min(C().MULT_MAX * 50, +m) : null);
  /** What multiplies the base rate now: the meter's step x the Pokédex boost (capped). */
  function multOf(p) {
    const s = state(p),
      st = stepOf(s.meter),
      b = boostOf(p);
    return {
      step: st,
      boost: b,
      mult: override != null ? override : Math.min(C().MULT_MAX, st.mult * b.mult),
      override: override != null,
    };
  }
  /** The chance that a trip carries a shiny: 1 - (1 - base x mult)^(placed x share), `share` = the part of the pool that can be shiny. */
  function tripChance(mult, share = 1) {
    const r = Math.min(1, C().RATE.base * mult);
    return 1 - Math.pow(1 - r, C().RATE.placed * share);
  }
  /** Is the next trip a guaranteed shiny trip (the hard pity)? `since` counts the trips that already counted. */
  const pityDue = (p) => state(p).since + 1 >= C().PITY.hard;

  // ---------------- the roll at departure ----------------

  /** Dev only (not saved): a species the NEXT trip will carry as its shiny (`dex` > 0), consumed by the next departure. */
  let forced = 0;
  const force = (dex) => {
    forced = eligible(dex) ? +dex : 0;
    return forced;
  };
  const forcedNext = () => forced;
  /** Reads and clears the forced species (the departure consumes it). */
  const takeForce = () => {
    const d = forced;
    forced = 0;
    return d;
  };

  /**
   * The shiny of a trip, or null. `pool` = [{ dex, temper, w, tier }] (wild.js select). The roll is seeded by the trip's `seed`, so the
   * same trip always gives the same answer; the park state (meter, boost, pity) only decides the chance. At most ONE shiny per trip.
   * → { dex, temper, tier, chance, mult, forced, pity } | null
   */
  function rollTrip(p, pool, seed, o = {}) {
    if (o.force) {
      const hit = pool.find((e) => e.dex === o.force);
      return {
        dex: o.force,
        temper: hit ? hit.temper : o.temper || "curious",
        tier: hit ? hit.tier : "common",
        chance: 1,
        mult: 0,
        forced: true,
        pity: false,
      };
    }
    const el = pool.filter((e) => eligible(e.dex));
    if (!el.length) return null;
    const totalW = pool.reduce((t, e) => t + e.w, 0) || 1;
    const share = el.reduce((t, e) => t + e.w, 0) / totalW;
    const m = multOf(p);
    const chance = tripChance(m.mult, share);
    const pity = pityDue(p);
    const hit = G.U.hash(seed | 0, 800, 1) < chance;
    if (!hit && !pity) return null;
    let roll = G.U.hash(seed | 0, 800, 2) * el.reduce((t, e) => t + e.w, 0);
    let pick = el[el.length - 1];
    for (const e of el)
      if ((roll -= e.w) < 0) {
        pick = e;
        break;
      }
    return {
      dex: pick.dex,
      temper: pick.temper,
      tier: pick.tier,
      chance,
      mult: m.mult,
      forced: false,
      pity: !hit && pity,
    };
  }

  // ---------------- the end of a trip ----------------

  /** Points a trip is worth: how it ended, new sightings, the rare sighting, catches. `info` = { how, sightings, rare, caught }. */
  function pointsFor(info) {
    const P = C().METER.points;
    return (
      (P[info.how] || 0) +
      Math.min(P.sightingMax, int(info.sightings, 99)) * P.sighting * Math.max(1, Math.min(2, +info.sightMul || 1)) + // sightMul: the research "tracking" (x2 at most); absent = 1
      (info.rare ? P.rare : 0) +
      Math.min(P.catchMax, int(info.caught, 99)) * P.catch
    );
  }
  /**
   * Settles a trip into the meter (Expedition.finish calls it once). `info` = { counts (made a stop), how ('complete' | 'retreat' |
   * 'exhausted'), sightings (new species sighted), rare (the rare sighting was done), caught, hadShiny, shinySeen, shinyCaught, now }.
   *   - a trip with no stop does not count at all (nothing changes, a shiny it carried is not consumed: it was never walked);
   *   - a trip that carried a shiny resets the meter and the trip counter (the shiny APPEARED), and a seen shiny that was lost gives the consolation;
   *   - any other counted trip adds its points (up to the daily cap) and one trip to the counter.
   * → { counted, before, after, gained, capped, reset, consolation, stepBefore, stepAfter }
   */
  function afterTrip(p, info) {
    const s = state(p),
      now = info.now || Date.now();
    const out = {
      counted: false,
      before: s.meter,
      after: s.meter,
      gained: 0,
      capped: false,
      reset: false,
      consolation: 0,
      stepBefore: stepOf(s.meter).i,
      stepAfter: stepOf(s.meter).i,
    };
    if (!info.counts) return out;
    out.counted = true;
    if (info.hadShiny) {
      s.meter = 0;
      s.since = 0;
      out.reset = true;
      if (!info.shinyCaught && info.shinySeen) {
        s.meter = Math.min(C().METER.max, C().CONSOLE.points);
        out.consolation = C().CONSOLE.points;
      }
    } else {
      s.since = Math.min(C().CAPS.since, s.since + 1);
      const day = dayKey(now);
      if (s.day.d !== day) s.day = { d: day, pts: 0 };
      const want = pointsFor(info);
      const room = Math.max(0, C().METER.daily - s.day.pts);
      const gain = Math.round(Math.min(want, room, C().METER.max - s.meter) * 10) / 10;
      s.day.pts = Math.round((s.day.pts + gain) * 10) / 10;
      s.meter = Math.round((s.meter + gain) * 10) / 10;
      out.gained = gain;
      out.capped = gain < want;
    }
    out.after = s.meter;
    out.stepAfter = stepOf(s.meter).i;
    return out;
  }

  /** A shiny joined the park (caught or hatched): the Pokédex record, the counter and the date of the last one. */
  function caught(p, dex, src = "wild", now = Date.now()) {
    const s = state(p);
    s.found = Math.min(C().CAPS.found, s.found + 1);
    s.last = { at: now, dex: +dex };
    G.Park.Dex.shiny(p, +dex, src, now);
  }

  // ---------------- merging two copies of the park (db.js merge) ----------------

  /**
   * The park section is merged whole, by its revision: the copy with the higher `rev` wins. So that a shiny can never be LOST (or counted
   * twice) by that rule, the winner takes from the loser what only grows: the Pokédex shiny records (the larger count, the earlier first date) and
   * the counter. A shiny the loser caught that the winner never counted (its species count is higher there) is brought over as a newcomer
   * waiting for a home (never more than the difference, so nothing is duplicated; the id is the winner's own next one). Both copies must be plain
   * data; the winner is changed in place. → how many shinies were brought over.
   */
  function mergeInto(win, lose) {
    if (!win || !lose || typeof win !== "object" || typeof lose !== "object") return 0;
    const wd = win.dex && typeof win.dex === "object" ? win.dex : (win.dex = {}),
      ld = lose.dex && typeof lose.dex === "object" ? lose.dex : {};
    let brought = 0;
    const holders = (p, dex) =>
      [...(p.residents || []), ...(p.box || []), ...(p.pending || [])].filter((r) => r && +r.dex === dex && r.shiny);
    for (const k of Object.keys(ld)) {
      const l = ld[k];
      if (!l || !(+l.shiny > 0)) continue;
      const dex = +k;
      const w = wd[k] || (wd[k] = {});
      const have = Math.floor(+w.shiny || 0),
        want = Math.floor(+l.shiny || 0);
      if (want > have) {
        // the loser holds shinies of this species that the winner never counted: bring over what is missing, newest first
        let missing = want - have;
        const mine = new Set([...(win.residents || []), ...(win.box || []), ...(win.pending || []), ...(win.eggs || [])].map((r) => r && r.id));
        for (const r of holders(lose, dex).sort((a, b) => (b.at || 0) - (a.at || 0))) {
          if (missing <= 0) break;
          if (mine.has(r.id) || (win.pending || []).length >= 10 + 3) continue; // already there, or no place in the waiting list
          win.pending = win.pending || [];
          const id = Math.max(+win.nextId || 1, 1);
          win.nextId = id + 1;
          win.pending.push({ id, dex, lvl: Math.max(1, +r.lvl || 1), seed: id, from: ["expedition", "hatched"].includes(r.from) ? r.from : "expedition", park: (win.parks && win.parks[0] && win.parks[0].id) || "p1", shiny: true });
          missing--;
          brought++;
        }
      }
      w.shiny = Math.min(999, Math.max(have, want));
      // the earlier first date wins, with its source
      const wAt = +w.shinyAt || 0,
        lAt = +l.shinyAt || 0;
      if (lAt && (!wAt || lAt < wAt)) {
        w.shinyAt = lAt;
        w.shinySrc = l.shinySrc === "egg" ? "egg" : "wild";
      } else if (!w.shinySrc) w.shinySrc = l.shinySrc === "egg" ? "egg" : "wild";
    }
    const ws = win.shiny && typeof win.shiny === "object" ? win.shiny : null,
      ls = lose.shiny && typeof lose.shiny === "object" ? lose.shiny : null;
    if (ws && ls) {
      ws.found = Math.min(C().CAPS.found, Math.max(+ws.found || 0, +ls.found || 0));
      if (ls.last && (!ws.last || +ls.last.at > +ws.last.at)) ws.last = ls.last;
    }
    return brought;
  }

  // ---------------- the card of the Expedition popup (and the dev panel) ----------------

  /** Everything the Shiny Sign card says, in plain data. */
  function summary(p, now = Date.now()) {
    const s = state(p),
      m = multOf(p),
      st = m.step;
    const day = s.day.d === dayKey(now) ? s.day.pts : 0;
    const chance = tripChance(m.mult, C().RATE.share);
    return {
      meter: s.meter,
      max: C().METER.max,
      pct: Math.round((s.meter / C().METER.max) * 100),
      step: st.name,
      stepMult: st.mult,
      next: st.next
        ? {
            name: st.next.name,
            mult: st.next.mult,
            left: Math.round((st.next.at - s.meter) * 10) / 10,
          }
        : null,
      boost: m.boost,
      mult: m.mult,
      chance,
      oneIn: Math.max(1, Math.round(1 / chance)),
      since: s.since,
      found: s.found,
      hard: C().PITY.hard,
      pityIn: Math.max(1, C().PITY.hard - s.since), // trips until the guaranteed one at the latest (1 = the next trip)
      dailyLeft: Math.max(0, C().METER.daily - day),
      last: s.last,
    };
  }

  // ---------------- eggs ----------------

  /** The shiny chance of an egg of a pair: the base, one shiny parent, or two. */
  function eggChance(a, b) {
    const n = (a && a.shiny ? 1 : 0) + (b && b.shiny ? 1 : 0);
    return n === 2 ? C().EGG.both : n === 1 ? C().EGG.one : C().EGG.base;
  }
  /** Is the egg shiny? Seeded by the egg's own seed; a species with no shiny sheets (or a legendary) never is. */
  const rollEgg = (seed, dex, a, b) =>
    eligible(dex) && G.U.hash(seed | 0, 810, +dex) < eggChance(a, b);

  return {
    eligible,
    hasSheets,
    blank,
    state,
    clean,
    stepOf,
    boostOf,
    multOf,
    tripChance,
    pityDue,
    force,
    setOverride,
    forcedNext,
    takeForce,
    rollTrip,
    pointsFor,
    afterTrip,
    caught,
    mergeInto,
    summary,
    eggChance,
    rollEgg,
    dayKey,
  };
})();
