/* Seasons, migrations and conservation spotlights (design doc 8.3 and 14.1). Pure rules; tables in seasons-config.js. */
G.Park = G.Park || {};
G.Park.Seasons = (() => {
  const C = () => G.Park.SeasonsConfig;
  const E = () => G.Park.Economy;
  const R = () => G.Park.Requests;
  const St = () => G.Park.Staff;
  const S = () => G.Park.Species;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) => (Number.isFinite(+v) ? clamp(+v, 0, max) : d);
  const int = (v, d = 0, max = 1e9) => Math.floor(num(v, d, max));

  const dayIndex = (now = Date.now()) => (R() && R().dayIndex ? R().dayIndex(now) : Math.floor(now / 864e5));

  const blank = () => ({
    v: 1,
    catchup: {},
    spotlight: { id: "", base: {}, prog: 0, claimed: 0 },
  });
  const state = (p) => {
    if (!p.seasons || typeof p.seasons !== "object") p.seasons = blank();
    if (!p.seasons.catchup || typeof p.seasons.catchup !== "object") p.seasons.catchup = {};
    if (!p.seasons.spotlight || typeof p.seasons.spotlight !== "object") p.seasons.spotlight = { id: "", base: {}, prog: 0, claimed: 0 };
    return p.seasons;
  };

  function seasonAt(now = Date.now()) {
    const i = Math.floor(dayIndex(now) / C().CYCLE) % C().SEASONS.length;
    return C().SEASONS[i];
  }
  const spotlightOf = (seasonId) => C().SPOT_BY_SEASON[seasonId] || null;

  /** Migrants of a biome in the active season: a set of dex numbers. */
  function migrantsOf(biome, now = Date.now()) {
    const s = seasonAt(now);
  const list = (s.migrants && s.migrants[biome]) || [];
    return list.filter((d) => S().has(+d));
  }

  /**
   * Weight multiplier for a species on a trail (wild.js). Accounts for the season, hired naturalist and post-event catch-up clue headroom
   * (14.1: favourites do not vanish when the season ends — clue cap rises for migrants once the spotlight is claimed).
   */
  function migrationMul(p, biome, dex, now = Date.now()) {
    const d = +dex;
    if (!migrantsOf(biome, now).includes(d)) return 1;
    let m = C().MIGRATION_MUL;
    if (St() && !St().neutral(p, "migration")) m *= St().effect(p, "migration");
    return m;
  }

  /** ctx fragment for wild.select: { [dex]: mul } for migrants this departure. */
  function migrationWeights(p, biome, now = Date.now()) {
    const out = {};
    for (const d of migrantsOf(biome, now)) out[d] = migrationMul(p, biome, d, now);
    return out;
  }

  /** Extra clue cap for a species after its season's spotlight was claimed (permanent on the save). */
  function clueCapBonus(p, dex) {
    const st = state(p);
    return int(st.catchup[+dex], 0, C().CATCHUP_CLUE);
  }

  /** Aligns the saved spotlight with the calendar season and resets progress when the season changes. */
  function sync(p, now = Date.now()) {
    const s = seasonAt(now);
    const spot = spotlightOf(s.id);
    const st = state(p).spotlight;
    if (!spot) {
      st.id = "";
      st.base = {};
      st.prog = 0;
      st.claimed = 0;
      return null;
    }
    if (st.id !== spot.id) {
      st.id = spot.id;
      st.base = {};
      st.prog = 0;
      st.claimed = 0;
    }
    return spot;
  }

  function progressMul(p) {
    return St() ? St().effect(p, "event") : 1;
  }

  function spotlightView(p, now = Date.now()) {
    const season = seasonAt(now);
    const spot = sync(p, now);
    if (!spot)
      return { season, spotlight: null, prog: 0, need: 0, done: false, claimed: false, reward: null };
    const st = state(p).spotlight;
    const need = spot.need;
    const prog = Math.min(need, int(st.prog, 0, 1e6));
    return {
      season,
      spotlight: spot,
      prog,
      need,
      done: prog >= need,
      claimed: !!st.claimed,
      reward: spot.reward,
    };
  }

  /** Counts progress toward the conservation spotlight (`kind` matches seasons-config). */
  function note(p, kind, n = 1, now = Date.now()) {
    const spot = sync(p, now);
    if (!spot || spot.kind !== kind || state(p).spotlight.claimed) return;
    const add = Math.max(0, n) * progressMul(p);
    state(p).spotlight.prog = Math.min(spot.need, num(state(p).spotlight.prog) + add);
  }

  /** Pays the spotlight reward once and applies catch-up clue bonuses for this season's migrants. */
  function claim(p, now = Date.now()) {
    const v = spotlightView(p, now);
    if (!v.spotlight) return { ok: false, why: "No conservation spotlight is running." };
    if (!v.done) return { ok: false, why: "The goal is not met yet." };
    if (v.claimed) return { ok: false, why: "Already claimed for this season." };
    const rw = v.spotlight.reward;
    if (rw.coins) E().add(p, "coins", rw.coins);
    if (rw.rp) E().add(p, "rp", rw.rp);
    if (rw.rep) E().add(p, "rep", rw.rep);
    state(p).spotlight.claimed = 1;
    const migrants = v.season.migrants || {};
    const catchup = state(p).catchup;
    for (const biome of Object.keys(migrants))
      for (const d of migrants[biome])
        if (S().has(+d)) catchup[+d] = Math.min(C().CATCHUP_CLUE, int(catchup[+d], 0, 3) + C().CATCHUP_CLUE);
    return { ok: true, reward: rw, season: v.season.id };
  }

  /** Record fragment stored on an expedition's `wild` field. */
  function forWild(p, biome, now = Date.now()) {
    const season = seasonAt(now);
    return {
      id: season.id,
      weights: migrationWeights(p, biome, now),
    };
  }

  function clean(p) {
    const st = state(p);
    const catchup = {};
    if (st.catchup && typeof st.catchup === "object")
      for (const k of Object.keys(st.catchup).slice(0, 400))
        if (S().has(+k)) catchup[+k] = Math.min(C().CATCHUP_CLUE, int(st.catchup[k], 0, 3));
    const sp = st.spotlight && typeof st.spotlight === "object" ? st.spotlight : {};
    const known = new Set(C().SPOTLIGHTS.map((s) => s.id));
    const id = known.has(sp.id) ? sp.id : "";
    p.seasons = {
      v: 1,
      catchup,
      spotlight: {
        id,
        base: sp.base && typeof sp.base === "object" ? sp.base : {},
        prog: int(sp.prog, 0, 1e6),
        claimed: sp.claimed ? 1 : 0,
      },
    };
    sync(p);
    return p.seasons;
  }

  function mergeInto(win, lose) {
    if (!lose.seasons) return;
    const w = state(win);
    const l = lose.seasons;
    if (l.catchup && typeof l.catchup === "object")
      for (const k of Object.keys(l.catchup)) {
        const d = +k;
        if (!S().has(d)) continue;
        w.catchup[d] = Math.max(int(w.catchup[d], 0, 3), Math.min(C().CATCHUP_CLUE, int(l.catchup[k], 0, 3)));
      }
    const ws = w.spotlight;
    const ls = l.spotlight || {};
    if (ls.id && ls.id === ws.id) {
      ws.prog = Math.max(int(ws.prog), int(ls.prog));
      ws.claimed = ws.claimed || ls.claimed ? 1 : 0;
    } else if (ls.claimed && !ws.claimed) {
      ws.id = ls.id;
      ws.prog = int(ls.prog);
      ws.claimed = 1;
    }
  }

  return {
    dayIndex,
    seasonAt,
    migrantsOf,
    migrationMul,
    migrationWeights,
    clueCapBonus,
    sync,
    spotlightView,
    note,
    claim,
    forWild,
    clean,
    mergeInto,
  };
})();