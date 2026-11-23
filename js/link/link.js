/* ============ link.js — the Survivor link: pure rules over the save (no DOM) ============
 * Used by BOTH games: the Survivor page (records a delivery when a run ends, claims the weekly gift, lists the park titles) and the
 * park page (js/link/link-park.js adds the parts that touch the park). The numbers are in js/link/link-config.js.
 *
 * THE SAVE SECTION  save.link  (null until the link is used; sanitized by G.DB sanitize, merged by G.DB merge):
 *   { v: 1,
 *     deliveries: [ { id, at, runSec, bosses, rifts } ],   // runs waiting for the park (at most QUEUE.max, none older than maxAgeDays)
 *     claimed:    [ id ],     // ids of the deliveries the park paid (newest QUEUE.claimedMax; a union across devices: nobody can undo a claim)
 *     floor:      id,         // every id at or below it counts as claimed (it covers the ids that fell off `claimed`: no replay)
 *     log:        [ { id, at, runSec, coins, berries, rp } ],  // the last QUEUE.logMax payments (the "Supplies from your runs" card)
 *     day:        { d: 'YYYY-MM-DD', coins, berries, rp },       // what the park claimed on that local day (the PAY.perDay cap)
 *     companions: { dex: { at } },  // species invited into the park as a companion (once per species, ever)
 *     partners:   { dex: { at, told? } },  // species the park unlocked as Survivor partners (once per species); told: the menu announced it
 *     gifts:      { week, count },  // the ISO week of the last weekly ticket gift and its size
 *     pw:         { week, n },      // partner unlocks made in that ISO week (PARTNER.perWeek)
 *     tot:        { runs, coins, berries, rp, gifts, companions, partners } }  // lifetime ledgers, only ever grow
 *
 * MERGE (merge): everything is a UNION or a MAX, so a device can never undo what another did: deliveries minus anything claimed,
 * claimed ids union, floor max, companions / partners union, week counters: the later week wins and in the same week the max,
 * ledgers take the max. The park section itself is merged whole by its `rev` (park.js): a claim is paid into one park copy.
 * If two devices claimed the same delivery offline, the id stays claimed and only the surviving park copy keeps what it paid, so the
 * worst case is a payment lost, never doubled (docs: "Survivor link").
 *
 * FAIRNESS: this file never runs inside a Survivor run. The only link code a run reaches is recordRun, at the END of a run.
 */
G.Link = (() => {
  const C = () => G.LinkConfig;
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, max = 1e9) =>
    Number.isFinite(+v) && +v > 0 ? Math.min(max, Math.floor(+v)) : 0;
  const ID_RE = /^[0-9a-z]{9}-[0-9a-z]{4}$/;
  const WEEK_RE = /^\d{4}-W\d{2}$/;
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const DAY_MS = 86400000;
  const EPS = 1e-9;

  // ---------------- time keys ----------------

  /** The local calendar day of a moment: 'YYYY-MM-DD' (the same key the park uses for its daily caps). */
  function dayKey(now = Date.now()) {
    const d = new Date(now);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  /** The ISO week (local date) of a moment: 'YYYY-Www'. Strings compare in time order. */
  function isoWeek(now = Date.now()) {
    const d = new Date(now);
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); // the Thursday of this week decides the year
    const y = t.getUTCFullYear();
    const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / DAY_MS + 1) / 7);
    return `${y}-W${String(w).padStart(2, "0")}`;
  }

  // ---------------- the section ----------------

  const blank = () => ({
    v: C().VERSION,
    deliveries: [],
    claimed: [],
    floor: "",
    log: [],
    day: { d: "", coins: 0, berries: 0, rp: 0 },
    companions: {},
    partners: {},
    gifts: { week: "", count: 0 },
    pw: { week: "", n: 0 },
    tot: {
      runs: 0,
      coins: 0,
      berries: 0,
      rp: 0,
      gifts: 0,
      companions: 0,
      partners: 0,
    },
  });
  /** The link section of a save, created on first use. */
  function ensure(save) {
    if (!isObj(save.link)) save.link = blank();
    return save.link;
  }
  const hasPark = (save) => !!(save && isObj(save.park) && save.park.started);

  /** A delivery id: the moment in base 36 (nine characters, so ids sort in time order) and four random characters. */
  function newId(at = Date.now(), rnd = Math.random) {
    let r = "";
    for (let i = 0; i < 4; i++) r += Math.floor(rnd() * 36).toString(36);
    return (
      clamp(Math.floor(at), 0, 36 ** 9 - 1)
        .toString(36)
        .padStart(9, "0") +
      "-" +
      r
    );
  }

  const cleanDelivery = (d, now) => {
    if (!isObj(d) || !ID_RE.test(d.id)) return null;
    const R = C().RUN;
    return {
      id: d.id,
      at: clamp(num(d.at, 4e12), 0, now + DAY_MS),
      runSec: clamp(num(d.runSec), 0, R.maxSec),
      bosses: clamp(num(d.bosses), 0, R.maxBosses),
      rifts: clamp(num(d.rifts), 0, R.maxRifts),
    };
  };
  const speciesOk = (k) => !G.DEX_BY || !!G.DEX_BY[k];
  /** { dex: { at, told? } } with known species only. */
  const cleanSpecies = (src, now) => {
    const out = {};
    if (!isObj(src)) return out;
    for (const k of Object.keys(src).slice(0, 2000))
      if (/^\d{1,4}$/.test(k) && speciesOk(k) && isObj(src[k]))
        out[k] = {
          at: clamp(num(src[k].at, 4e12), 0, now + DAY_MS),
          ...(src[k].told ? { told: 1 } : {}), // a partner the Survivor menu has already announced
        };
    return out;
  };
  const cleanWeek = (w, wk) => ({
    week: WEEK_RE.test(w && w.week) ? w.week : "",
    [wk]: num(w && w[wk], 1000),
  });

  /**
   * Cleans a section IN PLACE (a hand-edited or older save): unknown keys dropped, numbers clamped, ids checked, species known,
   * every list capped, deliveries older than the queue allows removed. → the same object (or null for a non-object).
   */
  function sanitize(l, now = Date.now()) {
    if (!isObj(l)) return null;
    const Q = C().QUEUE,
      base = blank();
    const allClaimed = [
      ...new Set(
        (Array.isArray(l.claimed) ? l.claimed : []).filter((id) =>
          ID_RE.test(id),
        ),
      ),
    ].sort();
    const claimed = allClaimed.slice(-Q.claimedMax);
    // What falls off the claimed list is covered by the floor, so an old id can never be claimed again.
    const dropped =
      allClaimed.length > Q.claimedMax
        ? allClaimed[allClaimed.length - Q.claimedMax - 1]
        : "";
    const floor = [ID_RE.test(l.floor) ? l.floor : "", dropped].reduce(
      (m, x) => (x > m ? x : m),
      "",
    );
    const done = new Set(claimed);
    const seen = new Set();
    const deliveries = (Array.isArray(l.deliveries) ? l.deliveries : [])
      .map((d) => cleanDelivery(d, now))
      .filter(
        (d) =>
          d &&
          !done.has(d.id) &&
          d.id > floor &&
          !seen.has(d.id) &&
          seen.add(d.id) &&
          now - d.at <= Q.maxAgeDays * DAY_MS,
      )
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .slice(-Q.max);
    const log = [];
    for (const e of Array.isArray(l.log) ? l.log : []) {
      if (!isObj(e) || !ID_RE.test(e.id) || log.some((x) => x.id === e.id))
        continue;
      log.push({
        id: e.id,
        at: clamp(num(e.at, 4e12), 0, now + DAY_MS),
        runSec: clamp(num(e.runSec), 0, C().RUN.maxSec),
        coins: num(e.coins, 1e5),
        berries: num(e.berries, 1e5),
        rp: num(e.rp, 1e5),
      });
    }
    log.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
    const day = isObj(l.day) && DAY_RE.test(l.day.d) ? l.day : base.day;
    const tot = isObj(l.tot) ? l.tot : {};
    const out = {
      v: C().VERSION,
      deliveries,
      claimed,
      floor,
      log: log.slice(0, Q.logMax),
      day: {
        d: day.d,
        coins: num(day.coins, 1e5),
        berries: num(day.berries, 1e5),
        rp: num(day.rp, 1e5),
      },
      companions: cleanSpecies(l.companions, now),
      partners: cleanSpecies(l.partners, now),
      gifts: cleanWeek(l.gifts, "count"),
      pw: cleanWeek(l.pw, "n"),
      tot: {},
    };
    for (const k of Object.keys(base.tot)) out.tot[k] = num(tot[k], 1e9);
    for (const k of Object.keys(l)) delete l[k]; // in place: whoever holds the object sees the clean one
    return Object.assign(l, out);
  }

  /**
   * Merges two sections (see the header). Either side may be null. Pure: the inputs are not changed. Idempotent and commutative.
   */
  function merge(a, b, now = Date.now()) {
    a = isObj(a) ? sanitize(JSON.parse(JSON.stringify(a)), now) : null;
    b = isObj(b) ? sanitize(JSON.parse(JSON.stringify(b)), now) : null;
    if (!a || !b) return a || b || null;
    const Q = C().QUEUE;
    const out = blank();
    const claimedAll = [...new Set([...a.claimed, ...b.claimed])].sort();
    out.claimed = claimedAll.slice(-Q.claimedMax);
    // The floor also covers whatever fell off the claimed list.
    out.floor = [
      a.floor,
      b.floor,
      claimedAll.length > Q.claimedMax
        ? claimedAll[claimedAll.length - Q.claimedMax - 1]
        : "",
    ].reduce((m, x) => (x > m ? x : m), "");
    const done = new Set(out.claimed),
      byId = new Map();
    for (const d of [...a.deliveries, ...b.deliveries])
      if (!done.has(d.id) && d.id > out.floor && !byId.has(d.id))
        byId.set(d.id, d);
    out.deliveries = [...byId.values()]
      .sort((x, y) => (x.id < y.id ? -1 : 1))
      .slice(-Q.max);
    const lg = new Map();
    for (const e of [...a.log, ...b.log]) if (!lg.has(e.id)) lg.set(e.id, e);
    out.log = [...lg.values()]
      .sort((x, y) => y.at - x.at || (x.id < y.id ? 1 : -1))
      .slice(0, Q.logMax);
    for (const k of ["companions", "partners"]) {
      for (const src of [a[k], b[k]])
        for (const d of Object.keys(src)) {
          const cur = out[k][d],
            x = src[d];
          out[k][d] = cur
            ? { at: Math.min(cur.at, x.at), ...(cur.told || x.told ? { told: 1 } : {}) }
            : { ...x };
        }
    }
    // Week counters: the later week wins; in the same week the larger count.
    for (const [k, f] of [
      ["gifts", "count"],
      ["pw", "n"],
    ]) {
      const [x, y] = [a[k], b[k]];
      out[k] =
        x.week === y.week
          ? { week: x.week, [f]: Math.max(x[f], y[f]) }
          : x.week > y.week
            ? { week: x.week, [f]: x[f] }
            : { week: y.week, [f]: y[f] };
    }
    // The day ledger: the later day wins; the same day, the larger of each resource.
    out.day =
      a.day.d === b.day.d
        ? {
            d: a.day.d,
            coins: Math.max(a.day.coins, b.day.coins),
            berries: Math.max(a.day.berries, b.day.berries),
            rp: Math.max(a.day.rp, b.day.rp),
          }
        : Object.assign({}, a.day.d > b.day.d ? a.day : b.day);
    for (const k of Object.keys(out.tot))
      out.tot[k] = Math.max(a.tot[k], b.tot[k]);
    return out;
  }

  // ---------------- 1. runs pay the park ----------------

  /**
   * What a run is worth to the park (the formula in link-config.js PAY), before the daily cap.
   * → { coins, berries, rp, eff } where eff is the effective minutes.
   */
  function payOf(runSec, bosses = 0, rifts = 0) {
    const P = C().PAY;
    const m = Math.floor(
      Math.min(Math.max(0, +runSec || 0), P.maxMin * 60) / 60,
    );
    const eff = Math.min(m, P.fullMin) + P.lateMul * Math.max(0, m - P.fullMin);
    const b = clamp(Math.floor(+bosses || 0), 0, P.boss.max),
      r = clamp(Math.floor(+rifts || 0), 0, P.rift.max);
    const out = { eff };
    for (const k of C().RES)
      out[k] = Math.min(
        P.perDelivery[k],
        Math.floor(eff * P.perMin[k] + b * P.boss[k] + r * P.rift[k] + EPS),
      );
    return out;
  }

  /**
   * A run just ended: write down a delivery for the park if the run counts. `run` = { sec, bosses, rifts, counts } where `counts` is
   * false for a run that used the test shortcuts. The account must have a park (the section is not created otherwise).
   * → { ok, why?: 'nopark' | 'nocount' | 'short', delivery?, pay? }
   */
  function recordRun(save, run, now = Date.now(), rnd = Math.random) {
    if (!hasPark(save)) return { ok: false, why: "nopark" };
    if (!run || run.counts === false) return { ok: false, why: "nocount" };
    const R = C().RUN,
      sec = clamp(Math.floor(+run.sec || 0), 0, R.maxSec);
    if (sec < R.minSec) return { ok: false, why: "short" };
    const L = ensure(save),
      Q = C().QUEUE;
    const d = {
      id: newId(now, rnd),
      at: now,
      runSec: sec,
      bosses: clamp(num(run.bosses), 0, R.maxBosses),
      rifts: clamp(num(run.rifts), 0, R.maxRifts),
    };
    L.deliveries.push(d);
    L.deliveries.sort((x, y) => (x.id < y.id ? -1 : 1));
    if (L.deliveries.length > Q.max)
      L.deliveries.splice(0, L.deliveries.length - Q.max); // offline accumulation is capped
    L.tot.runs = num(L.tot.runs) + 1;
    return { ok: true, delivery: d, pay: payOf(d.runSec, d.bosses, d.rifts) };
  }

  /** The deliveries waiting for the park now: not claimed, not at or below the floor, not older than the queue allows. */
  function pending(save, now = Date.now()) {
    const L = save && save.link;
    if (!isObj(L)) return [];
    const done = new Set(L.claimed || []),
      Q = C().QUEUE;
    return (L.deliveries || [])
      .filter(
        (d) =>
          !done.has(d.id) &&
          d.id > (L.floor || "") &&
          now - d.at <= Q.maxAgeDays * DAY_MS,
      )
      .sort((x, y) => (x.id < y.id ? -1 : 1));
  }

  // ---------------- 3. park gifts and titles ----------------

  /** The park rank 1..5 for a reputation value. */
  const rankOfRep = (rep) => C().RANK_REP.filter((t) => rep >= t).length || 1;
  const parkRank = (save) =>
    hasPark(save) ? rankOfRep(+save.park.rep || 0) : 0;
  /** What the weekly gift would be now: { rank, n, week, claimed }. */
  function giftInfo(save, now = Date.now()) {
    const rank = parkRank(save),
      week = isoWeek(now);
    const n = rank ? C().GIFT_BY_RANK[rank - 1] || 0 : 0;
    const L = save && isObj(save.link) ? save.link : null;
    return { rank, n, week, claimed: !!(L && L.gifts.week >= week) };
  }
  /**
   * Claims the weekly gift: x1 tickets by park rank, once per ISO week. The tickets are credited through G.DB.creditOnce under a name
   * of the week, so two devices that both claim it offline merge into ONE gift. → { ok, n, week } or { ok: false, why }
   */
  function claimGift(save, now = Date.now()) {
    const g = giftInfo(save, now);
    if (!g.rank || g.n <= 0) return { ok: false, why: "rank" };
    if (g.claimed) return { ok: false, why: "claimed" };
    const L = ensure(save);
    const tag = "gift" + g.week.replace("-", "");
    const DB = G.DB;
    if (DB && DB.save === save && DB.creditOnce) DB.creditOnce(tag, "t1", g.n);
    else {
      save.tickets = save.tickets || { t1: 0, t10: 0 };
      save.tickets.t1 = num(save.tickets.t1) + g.n;
    }
    L.gifts = { week: g.week, count: g.n };
    L.tot.gifts = num(L.tot.gifts) + g.n;
    return { ok: true, n: g.n, week: g.week };
  }

  /** What the park has achieved, for the titles: { started, rank, species, hatched, parks, biomes, shinies, guardians }. */
  function parkFacts(park) {
    if (!isObj(park) || !park.started)
      return {
        started: false,
        rank: 0,
        species: 0,
        hatched: 0,
        parks: 0,
        biomes: 0,
        shinies: 0,
        guardians: 0,
      };
    const dex = isObj(park.dex) ? park.dex : {};
    const parks = Array.isArray(park.parks) ? park.parks.filter(isObj) : [];
    return {
      started: true,
      rank: rankOfRep(+park.rep || 0),
      species: Object.keys(dex).filter(
        (k) => isObj(dex[k]) && +dex[k].caught >= 1,
      ).length, // welcomed by a start, a catch or a hatch (never an invited companion)
      hatched: num(park.stats && park.stats.hatched),
      parks: parks.length,
      biomes: new Set(parks.map((x) => x.biome)).size,
      shinies: Math.min(99999, num(park.shiny && park.shiny.found)), // shinies caught or hatched in the park (the Shiny Sign's counter)
      guardians: Math.min(99, num(park.legends && park.legends.done)), // legend trails finished (the guardians that live in the park)
    };
  }
  /** The titles the park earned this save: [ { id, title } ] (the Survivor profile list adds them to the achievement titles). */
  function titles(save) {
    const f = parkFacts(save && save.park);
    return C()
      .TITLES.filter((t) => t.need(f))
      .map((t) => ({ id: t.id, title: t.title }));
  }

  // ---------------- 4. park partners ----------------

  /** May this species ever become a partner through the park? (rarity and legendary rules; never depends on the save.) */
  function partnerSpeciesOk(dex) {
    const d = G.DEX_BY && G.DEX_BY[dex],
      P = C().PARTNER;
    return (
      !!d &&
      !d.leg &&
      d.rarity <= P.maxRarity &&
      (!G.SPRITE_META || !!G.SPRITE_META[dex])
    );
  }
  /** Is this resident record ready to open a partner unlock? (friendship, normal form, caught or hatched in the park.) */
  const residentReady = (r) =>
    isObj(r) &&
    +r.friend >= C().PARTNER.friend &&
    !r.shiny &&
    C().PARTNER.fromOk.includes(r.from) &&
    partnerSpeciesOk(+r.dex);
  /** Species a resident (a park or Storage) makes eligible right now and the save does not own or already unlocked, in number order. */
  function partnerCandidates(save) {
    if (!hasPark(save)) return [];
    const L = isObj(save.link) ? save.link : blank();
    const out = new Set();
    for (const r of [
      ...(save.park.residents || []),
      ...(save.park.box || []),
    ]) {
      if (
        residentReady(r) &&
        !(save.owned && save.owned[r.dex]) &&
        !L.partners[r.dex]
      )
        out.add(+r.dex);
    }
    return [...out].sort((a, b) => a - b);
  }
  /** Partner unlocks left this ISO week. */
  function partnerRoom(save, now = Date.now()) {
    const L = isObj(save.link) ? save.link : blank(),
      P = C().PARTNER;
    return L.pw.week === isoWeek(now)
      ? Math.max(0, P.perWeek - L.pw.n)
      : P.perWeek;
  }
  /**
   * Unlocks the partners that are ready, up to the weekly room: G.DB.grant(dex, 'park') (a species the save already owns is never
   * touched). The resident is not consumed. → [dex, ...] unlocked now
   */
  function unlockPartners(save, now = Date.now()) {
    const todo = partnerCandidates(save),
      done = [];
    if (!todo.length) return done;
    const L = ensure(save),
      week = isoWeek(now);
    if (L.pw.week !== week) L.pw = { week, n: 0 };
    for (const dex of todo) {
      if (L.pw.n >= C().PARTNER.perWeek) break;
      if (G.DB && G.DB.save === save && G.DB.grant) G.DB.grant(dex, "park");
      else if (!save.owned[dex]) save.owned[dex] = { at: now, from: "park" };
      L.partners[dex] = { at: now };
      L.pw.n++;
      L.tot.partners = num(L.tot.partners) + 1;
      done.push(dex);
    }
    return done;
  }

  // ---------------- 2 and 5. companions and shared shinies ----------------

  const ownedIn = (save, dex) => !!(save && save.owned && save.owned[dex]);
  /** A shiny owned in Survivor (save.shiny[dex]): the park shows it as shiny. */
  const shinyOwned = (save, dex) => !!(save && save.shiny && save.shiny[dex]);
  /** The level a companion of this species arrives at (table by rarity). */
  const companionLevel = (dex) =>
    C().COMPANION.levelByRarity[
      clamp(((G.DEX_BY[dex] || {}).rarity || 1) - 1, 0, 4)
    ];
  /**
   * Can this species be invited as a companion, as far as the SAVE is concerned? (The room in the park is the park's question:
   * link-park.js.) → { ok, why? }
   */
  function companionCheck(save, dex) {
    const d = G.DEX_BY && G.DEX_BY[dex];
    if (!d) return { ok: false, why: "Unknown species." };
    if (!ownedIn(save, dex))
      return { ok: false, why: "You do not own it in PokéSurvivor yet." };
    if (isObj(save.link) && save.link.companions[dex])
      return {
        ok: false,
        why: "Already invited: each species can be invited once.",
      };
    if (C().COMPANION.noLegendary && d.leg)
      return {
        ok: false,
        why: "Legendary and mythical Pokémon do not live in the parks.",
      };
    return { ok: true };
  }

  return {
    dayKey,
    isoWeek,
    blank,
    ensure,
    hasPark,
    newId,
    sanitize,
    merge,
    payOf,
    recordRun,
    pending,
    rankOfRep,
    parkRank,
    giftInfo,
    claimGift,
    parkFacts,
    titles,
    partnerSpeciesOk,
    residentReady,
    partnerCandidates,
    partnerRoom,
    unlockPartners,
    shinyOwned,
    companionLevel,
    companionCheck,
  };
})();
