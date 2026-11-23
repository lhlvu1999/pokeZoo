/* ============ facilities.js — Pokemon Park: the Training Yard, Workshop, Conservation Office and Trade Station (design doc 3.3, 6.1) ============
 * Pure rules, no DOM. Numbers: facilities-config.js; the screens: js/ui/park-facilities-ui.js; the buildings (land, plots, price): habitats.js.
 * Each building changes ONE existing system and is neutral without it, so a park or an account that has none plays exactly as before:
 *
 *   Training Yard        practice sessions of a resident of that park (practice below). Save: park.yard = { day, ids } (version 21): the local day
 *                        and the residents that practised on it, so each practises once a day and a Yard hosts `perDay` sessions a day.
 *   Workshop             craftCost(p, cost) for balls.js, bag.js and evolution.js: coins and berries less, research as it was (any park).
 *   Conservation Office  releaseMods(p) for park.js releaseReward: more research a release, a higher daily limit (any park).
 *   Trade Station        boardBonus(pk) for requests.js: one request more and one free reroll more on that park's board.
 */
G.Park = G.Park || {};
G.Park.Facilities = (() => {
  const C = () => G.Park.FacilitiesConfig;
  const P = () => G.Park;
  const E = () => G.Park.Economy;
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const int = (v, a = 0, b = 1e9) => (Number.isFinite(+v) ? Math.floor(clamp(+v, a, b)) : a);

  const has = (pk, id) => !!pk && pk.buildings.includes(id);
  /** Does any park of the account have the building? (the Workshop and the Conservation Office work account-wide) */
  const anywhere = (p, id) => p.parks.some((pk) => has(pk, id));

  /** The local calendar day (the daily limits of the game: requests.js dayIndex, with the Dev mode clock). */
  const today = (now = Date.now()) => (P().Requests && P().Requests.dayIndex ? P().Requests.dayIndex(now) : Math.floor(now / 864e5));

  // ---------------- Training Yard ----------------

  /** Who practised in the Yard of a park today: { day, ids } (a day that is over counts as nobody). Pure. */
  function yardToday(pk, now) {
    const y = pk && isObj(pk.yard) ? pk.yard : null;
    const day = today(now);
    return y && y.day === day ? { day, ids: y.ids.slice() } : { day, ids: [] };
  }
  const sessionsLeft = (pk, now) => Math.max(0, C().YARD.perDay - yardToday(pk, now).ids.length);
  /** The experience of a session for this resident (halved from level 50: the Yard never replaces the trail). */
  const xpFor = (r) => (r.lvl >= C().YARD.xpLate.from ? C().YARD.xpLate.xp : C().YARD.xp);

  /**
   * May this resident practise now? → { ok, why?, left (sessions the Yard has left today), xp, stamina, friend }.
   * The reasons, in the order a player meets them: no Yard, away, top level, too tired, already practised, the Yard is full today.
   */
  function canPractice(p, resId, now = Date.now()) {
    const r = P().find(p, resId);
    if (!r) return { ok: false, why: "Unknown Pokémon.", left: 0, xp: 0 };
    const Y = C().YARD;
    const pk = P().parkOf(p, r.park);
    const name = P().nameOf(r);
    const base = { left: pk ? sessionsLeft(pk, now) : 0, xp: xpFor(r), stamina: Y.stamina, friend: Y.friend };
    const no = (why) => Object.assign({ ok: false, why }, base);
    if (!has(pk, Y.id)) return no(`${pk ? pk.name : "This park"} has no ${Y.name}.`);
    if (p.expedition && p.expedition.team.includes(r.id)) return no(`${name} is out on an expedition.`);
    if (r.lvl >= P().EvoConfig.MAX_LEVEL) return no(`${name} is already at the top level: there is nothing left to practise.`);
    if (r.stamina < Y.stamina) return no(`${name} is too tired to practise (needs ${Y.stamina} stamina).`);
    if (yardToday(pk, now).ids.includes(r.id)) return no(`${name} has practised today. Come back tomorrow.`);
    if (base.left < 1) return no(`The ${Y.name} of ${pk.name} has hosted ${Y.perDay} sessions today. Come back tomorrow.`);
    return Object.assign({ ok: true }, base);
  }

  /** One practice session. → the canPractice result plus { up (levels gained), gain (friendship), done: true } when it was held. */
  function practice(p, resId, now = Date.now()) {
    const c = canPractice(p, resId, now);
    if (!c.ok) return c;
    const Y = C().YARD;
    const r = P().find(p, resId);
    const pk = P().parkOf(p, r.park);
    r.stamina = Math.max(0, Math.round((r.stamina - Y.stamina) * 10) / 10);
    const up = P().gainXp(r, c.xp);
    const before = r.friend;
    r.friend = Math.min(100, Math.round((r.friend + P().Traits.bond(r, Y.friend)) * 10) / 10);
    const ev = P().Evolution;
    ev.addCount(r, Y.count);
    ev.addCount(r, "practice:" + String(r.role || "none").toLowerCase().replace(/[^a-z_]/g, "").slice(0, 24));
    const day = today(now);
    const ids = yardToday(pk, now).ids.concat(r.id);
    pk.yard = { day, ids };
    const upside = !!(P().Milestones && P().Milestones.onPractice(r, now)); // an Inkay practising at night: turn_upside_down (milestones.js)
    return Object.assign({}, c, { done: true, up, gain: Math.round((r.friend - before) * 10) / 10, left: Math.max(0, Y.perDay - ids.length), upside });
  }

  // ---------------- Workshop ----------------

  /** The share of a craft's coins and berries the account saves (0 without a Workshop in any park). */
  const workshopRate = (p) => (anywhere(p, C().WORKSHOP.id) ? C().WORKSHOP.discount : 0);
  /**
   * A craft's cost after the Workshop building: coins and berries less (never to zero from something), every other field as it was. Without
   * a Workshop it returns the cost itself (the same object), so the plain price is exactly what it always was.
   */
  function craftCost(p, cost) {
    const d = workshopRate(p);
    if (!d || !cost) return cost;
    const out = Object.assign({}, cost);
    for (const k of ["coins", "berries"]) if (out[k] > 0) out[k] = Math.max(1, Math.round(out[k] * (1 - d)));
    return out;
  }

  // ---------------- Conservation Office ----------------

  /** What the Office changes about a release: { rpMul, capMul } (1 and 1 without one in any park). */
  function releaseMods(p) {
    const O = C().OFFICE;
    return anywhere(p, O.id) ? { rpMul: O.rpMul, capMul: O.capMul } : { rpMul: 1, capMul: 1 };
  }

  // ---------------- Trade Station ----------------

  /** What the Station adds to the visitor board of a park: { slots, rerolls } (zeros without one). */
  function boardBonus(pk) {
    const S = C().STATION;
    return has(pk, S.id) ? { slots: S.slots, rerolls: S.rerolls } : { slots: 0, rerolls: 0 };
  }

  // ---------------- repair ----------------

  /** Repairs park.yard: it exists only while the Yard does, the day is a whole number and the ids are distinct whole numbers (at most perDay). */
  function clean(p) {
    for (const pk of p.parks) {
      const y = pk.yard;
      if (!has(pk, C().YARD.id) || !isObj(y)) {
        delete pk.yard;
        continue;
      }
      const ids = (Array.isArray(y.ids) ? y.ids : []).map((v) => int(v, 0, 1e9)).filter((v, i, a) => v > 0 && a.indexOf(v) === i);
      pk.yard = { day: int(y.day, 0, 1e7), ids: ids.slice(0, C().YARD.perDay) };
    }
  }

  return { has, anywhere, today, yardToday, sessionsLeft, xpFor, canPractice, practice, workshopRate, craftCost, releaseMods, boardBonus, clean };
})();
