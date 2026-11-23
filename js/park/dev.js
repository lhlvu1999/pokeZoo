/* ============ dev.js — Pokemon Park DEV MODE: the sandbox and the actions (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js): loaded by dev-park.html between the `dev:begin` / `dev:end` markers, stripped by
 * tools/build_park.js, and a no-op without `?dev` in the address. The screens are js/ui/park-dev-ui.js, the expedition and
 * catch lab are js/park/dev-lab.js, the tables are js/park/dev-data.js.
 *
 * THE SANDBOX. Dev mode never touches the player's real park. At load it swaps G.DB for a stand-in whose `save` is a
 * SEPARATE save kept in its own localStorage key (pk.dev.sandbox.v1): the park rules still call G.DB.save / G.DB.commit
 * exactly as always, but commit only writes the sandbox. The real G.DB is kept inside this file, never initialised (so no
 * cloud, no accounts, no sync) and only read for "Copy my real park into the sandbox" (a READ of ps.save.* / ps.cloud.*).
 *
 * THE ACTIONS go through the same pure rule functions as the game wherever one exists (P.addResident, Storage.putNewcomer,
 * Evolution.evolve, Park.sanitize...), so a bug is found, not hidden; they bypass only what the action says (costs, gates,
 * time, room). Everything is exposed as G.ParkDev for the console and the screens, grouped by section.
 */
(() => {
  if (!window.G || !G.ParkDevData) return; // dev mode is off (no ?dev): nothing is defined
  const T = G.ParkDevData;
  const P = G.Park,
    E = P.Economy,
    B = P.Biomes,
    S = P.Species,
    H = P.Habitats,
    SZ = P.SizeConfig,
    Ev = P.Evolution,
    EC = P.EvoConfig;
  const realNow = Date.now.bind(Date);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const clamp = (v, a, b) =>
    Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));
  const int = (v, a, b) => Math.floor(clamp(v, a, b));
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const DAY = 86400000;

  /**
   * The FAKE SURVIVOR SAVE of the Survivor link (js/link/*): the sandbox simulates the Survivor side with these fields (owned species,
   * shinies, the partner, tickets, run counters and the `link` section). They live in `meta.survivor` (saved with the sandbox) and are
   * visible on sb.save through accessors (bindSurvivor), so G.Link reads them as it reads a real save.
   */
  const freshSurvivor = () => ({
    owned: {},
    shiny: {},
    partner: null,
    partnerShiny: false,
    coins: 0,
    tickets: { t1: 0, t10: 0 },
    stats: { runs: 0, bestTime: 0, riftWins: 0, bossesTotal: 0 },
    link: null,
  });
  /** Everything that is dev-only state (it lives in the sandbox blob next to the save). */
  const freshMeta = () => ({
    cheat: false,
    clock: 0,
    slot: 0,
    weather: {},
    survivor: freshSurvivor(),
  });
  /** Makes the fake Survivor fields readable and writable on the sandbox save (the data stays in sb.meta.survivor). */
  function bindSurvivor() {
    sb.meta.survivor = Object.assign(freshSurvivor(), sb.meta.survivor);
    if (G.Link && sb.meta.survivor.link) G.Link.sanitize(sb.meta.survivor.link);
    for (const k of Object.keys(freshSurvivor()))
      Object.defineProperty(sb.save, k, {
        get: () => sb.meta.survivor[k],
        set: (v) => {
          sb.meta.survivor[k] = v;
        },
        enumerable: false,
        configurable: true,
      });
  }
  const sb = { meta: freshMeta(), save: null };
  const listeners = new Set();

  // ================= 1. clock and weather overrides =================

  const clock = {
    /** Dev time = real time + this offset (ms). The page's Date.now follows it once install() ran (the browser does it at load). */
    get offset() {
      return sb.meta.clock;
    },
    now: () => realNow() + sb.meta.clock,
    install() {
      if (Date.now.__dev) return;
      const f = () => realNow() + sb.meta.clock;
      f.__dev = true;
      Date.now = f;
    },
    uninstall() {
      if (Date.now.__dev) Date.now = realNow;
    },
    /** Sets the offset, and moves the park's own clock along so no catch-up is triggered by a change of time. */
    setOffset(ms) {
      const p = sb.save && sb.save.park;
      if (p) p.tickAt = Math.max(0, p.tickAt + (ms - sb.meta.clock));
      sb.meta.clock = Math.round(ms);
      persist();
      emit("clock");
    },
    /** The local clock shows `h`:00 plus the minutes that are really on the clock (the clock keeps running from there). */
    setHour(h) {
      const d = new Date(realNow());
      clock.setOffset((int(h, 0, 23) - d.getHours()) * 3600000);
    },
    /** A moment (ms) for which Evolution.timeOf() says `kind` ('day' | 'dusk' | 'night' | 'full_moon'). */
    timeFor(kind) {
      const base = new Date(realNow());
      const hour =
        { day: 12, dusk: EC.TIMES.duskFrom + 1, night: 23, full_moon: 23 }[
          kind
        ] || 12;
      for (let d = 0; d < 40; d++) {
        const t = new Date(
          base.getFullYear(),
          base.getMonth(),
          base.getDate() + d,
          hour,
          0,
        ).getTime();
        if (kind !== "full_moon" || Ev.isFullMoon(t)) return t;
      }
      return base.getTime();
    },
    setTime(kind) {
      clock.setOffset(clock.timeFor(kind) - realNow());
    },
    shiftDays(n) {
      clock.setOffset(sb.meta.clock + n * DAY);
    },
    reset() {
      clock.setOffset(0);
    },
    /** What the clock says now: { iso, hour, time: 'day'|..., offsetH }. */
    info() {
      const t = clock.now();
      return {
        ms: t,
        hour: new Date(t).getHours(),
        time: Ev.timeOf(t),
        full: Ev.isFullMoon(t),
        offsetH: Math.round((sb.meta.clock / 3600000) * 10) / 10,
      };
    },
  };

  /** The weather of a biome as an object: from its own list, from any biome, or a plain test one. */
  function weatherObj(biomeId, id) {
    const own = B.weatherById(biomeId, id);
    if (own) return own;
    for (const b of B.LIST) {
      const w = b.weather.find((x) => x.id === id);
      if (w) return w;
    }
    const x = T.WEATHER_EXTRA.find((e) => e.id === id);
    return {
      id,
      name: (x ? x.name : id) + " (test)",
      w: 1,
      comfort: 0,
      catch: 0,
      note: "A weather picked in dev mode.",
    };
  }
  const weatherNow0 = B.weatherNow;
  // The one place the park's weather is read from: a dev override or a shifted 10-minute slot, else the real rule untouched.
  if (!weatherNow0.__dev) {
    B.weatherNow = function (biomeId, seed, at = Date.now()) {
      const m = sb.meta,
        id = m.weather[biomeId] || m.weather["*"];
      if (id) return weatherObj(biomeId, id);
      return weatherNow0(biomeId, seed, at + (m.slot || 0) * B.WEATHER_MS);
    };
    B.weatherNow.__dev = true;
  }
  const weather = {
    /** Fixes the weather of one biome (or '*' for every park); `id` = null releases it. */
    set(biomeId, id) {
      if (id) sb.meta.weather[biomeId] = id;
      else delete sb.meta.weather[biomeId];
      persist();
      emit("weather");
    },
    /** Moves the 10-minute weather slot n steps (the real rule picks the weather of the new slot). */
    nextSlot(n = 1) {
      sb.meta.slot = (sb.meta.slot || 0) + n;
      sb.meta.weather = {};
      persist();
      emit("weather");
    },
    reset() {
      sb.meta.weather = {};
      sb.meta.slot = 0;
      persist();
      emit("weather");
    },
    ids: () => [
      ...new Set([
        ...B.LIST.flatMap((b) => b.weather.map((w) => w.id)),
        ...T.WEATHER_EXTRA.map((w) => w.id),
      ]),
    ],
  };

  // (Section 2 was the test override of the two biomes that were closed: Power Garden and Cold Reserve are real, open biomes now.)

  // ================= 3. the sandbox: its own storage, and the G.DB stand-in =================

  const store = () => {
    try {
      return window.localStorage || null;
    } catch (e) {
      return null;
    }
  };
  let realDB = null;
  let writes = 0;

  function persist() {
    const ls = store();
    if (!ls || !sb.save) return false;
    try {
      ls.setItem(
        T.KEY_SANDBOX,
        JSON.stringify({
          v: 1,
          at: realNow(),
          meta: sb.meta,
          save: { park: sb.save.park },
        }),
      );
      writes++;
      return true;
    } catch (e) {
      return false;
    }
  }
  function emit(what) {
    for (const fn of [...listeners])
      try {
        fn(what);
      } catch (e) {
        /* a screen must never break an action */
      }
  }

  function freshPark() {
    const p = P.create(T.STARTER.dex, T.STARTER.pers);
    p.tickAt = Date.now();
    p.settings = { moments: false }; // fast-forwarded time (skip 200 days) must not open a moment over the screen under test; the Account switch (or the Bond lab) turns them on
    return p;
  }

  /** Reads the sandbox from storage (or starts a fresh one). The park is sanitized by the same rule as a real load. */
  function load() {
    const ls = store();
    let raw = null;
    try {
      raw = ls && JSON.parse(ls.getItem(T.KEY_SANDBOX));
    } catch (e) {
      raw = null;
    }
    sb.meta = Object.assign(freshMeta(), raw && raw.meta);
    sb.meta.weather = Object.assign({}, sb.meta.weather);
    sb.save = {
      name: "Sandbox",
      park:
        raw && raw.save && raw.save.park && typeof raw.save.park === "object"
          ? raw.save.park
          : null,
    };
    if (!sb.save.park || !P.sanitize(sb.save.park) || !sb.save.park.started)
      sb.save.park = freshPark();
    sb.save.park.tickAt = Date.now(); // no offline catch-up when the sandbox opens: fast-forward is an action
    bindSurvivor();
    persist();
    return sb.save.park;
  }

  /** The stand-in for G.DB: the same names the park pages call, a sandbox save behind them, nothing for the cloud. */
  const shim = {
    sandbox: true,
    ready: () => Promise.resolve(true),
    get save() {
      return sb.save;
    },
    commit() {
      if (!sb.save) return false;
      gates.topUp(sb.save.park);
      return persist();
    },
    flush: () => Promise.resolve(),
    saveNow: () => Promise.resolve({ ok: true }),
    logout: () => Promise.resolve(),
    playAsGuest: () => ({ ok: true }),
    register: () =>
      Promise.resolve({
        ok: false,
        error: "Dev sandbox: there are no accounts here.",
      }),
    login: () =>
      Promise.resolve({
        ok: false,
        error: "Dev sandbox: there are no accounts here.",
      }),
    loginWithGoogle: () =>
      Promise.resolve({
        ok: false,
        error: "Dev sandbox: there are no accounts here.",
      }),
    onSync() {},
    onLeave() {},
    merge: (a) => a,
    START_COINS: 500,
    mode: "local",
    localReason: "file",
    syncState: "local",
    user: "Sandbox",
    guest: false,
    online: false,
    fb: null,
    loggedIn: true,
    storageOk: true,
    nameAccount: false,
    hasGoogle: false,
  };

  /** Swaps G.DB for the stand-in and loads the sandbox. The real one is never initialised. Idempotent. */
  function install() {
    if (G.DB !== shim) {
      realDB = G.DB;
      G.DB = shim;
    }
    load();
    if (typeof document !== "undefined") clock.install(); // a page follows the dev clock; a bare script context leaves Date alone
    return shim;
  }

  /** Replaces the sandbox park IN PLACE (the screens keep their reference), through the real sanitize. → { park, repairs } */
  function replace(raw, o = {}) {
    const before = clone(raw);
    const cleaned = P.sanitize(clone(raw));
    if (!cleaned) return fail("That is not a park save.");
    if (o.meta) Object.assign(sb.meta, o.meta);
    const cur = sb.save.park;
    for (const k of Object.keys(cur)) delete cur[k];
    Object.assign(cur, cleaned);
    cur.started = true;
    cur.tickAt = Date.now();
    cur.expedition = null;
    const repairs = inspect.diff(before, cleaned); // (before the boards are made: a board made on the first look is not a repair)
    if (P.Requests) P.Requests.collect(cur); // the visitor boards are made on the first look
    persist();
    afterChange({ scene: true });
    return ok({ park: cur, repairs });
  }
  /** Tells the page the park changed: redraw the screens, or (a new save, a new map) rebuild the scene too. */
  function afterChange(o = {}) {
    const ui = G.ParkUI;
    if (ui) (o.scene && ui.rescene ? ui.rescene : ui.render)();
    emit(o.scene ? "scene" : "park");
  }
  /** The usual end of an action: pay the Pokédex steps like any change does, store, redraw. */
  function done(p, o = {}) {
    P.commit(p);
    afterChange(o);
  }
  const park = () => (sb.save && sb.save.park) || null;

  /** Real saves that could be copied: read only. → [{ key, name, at, park (parks / residents) }] */
  function realSaves() {
    const ls = store(),
      out = [];
    if (!ls) return out;
    let session = null;
    try {
      session = JSON.parse(ls.getItem(T.REAL_SESSION));
    } catch (e) {
      session = null;
    }
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (!k || !T.REAL_PREFIXES.some((pre) => k.startsWith(pre))) continue;
      try {
        const s = JSON.parse(ls.getItem(k));
        if (s && s.park && s.park.started)
          out.push({
            key: k,
            name: s.name || k,
            at: s.updated || 0,
            current: !!session && k === "ps.save." + session,
            parks: (s.park.parks || []).length || 1,
            residents: (s.park.residents || []).length,
          });
      } catch (e) {
        /* an unreadable entry is not offered */
      }
    }
    return out.sort((a, b) => b.at - a.at);
  }
  /** Copies a real park into the sandbox (READ ONLY on the real one: nothing is written outside the sandbox keys). */
  function copyReal(key) {
    const ls = store();
    if (!ls) return fail("No browser storage here.");
    const keys = realSaves();
    const pick = key ? keys.find((k) => k.key === key) : keys[0];
    if (!pick)
      return fail(
        "No real park was found in this browser (play the park page once, or pick another save).",
      );
    let src;
    try {
      src = JSON.parse(ls.getItem(pick.key)).park;
    } catch (e) {
      return fail("The real save could not be read.");
    }
    return replace(src);
  }
  /** Back to a brand new game (the owner's named scenarios stay). */
  function reset() {
    return replace(freshPark(), { meta: freshMeta() });
  }
  const exportJson = () =>
    JSON.stringify(
      { kind: "pokepark-sandbox", v: 1, meta: sb.meta, park: sb.save.park },
      null,
      1,
    );
  /** Imports an exported file / pasted text (or a bare park save). */
  function importJson(text) {
    let j;
    try {
      j = JSON.parse(text);
    } catch (e) {
      return fail("That is not valid JSON.");
    }
    const raw =
      j && j.kind === "pokepark-sandbox"
        ? j.park
        : j && j.park && j.park.parks
          ? j.park
          : j;
    if (
      !raw ||
      typeof raw !== "object" ||
      !(raw.parks || raw.residents || raw.v)
    )
      return fail("That JSON does not look like a park save.");
    return replace(raw, {
      meta:
        j && j.kind === "pokepark-sandbox"
          ? Object.assign(freshMeta(), j.meta)
          : undefined,
    });
  }

  // ================= 4. cheat gates =================

  const gates = {
    get on() {
      return !!sb.meta.cheat;
    },
    /** While ON, coins, research, berries, the rank and the materials are topped up after every action (so costs and rank gates never stop a test). */
    set(on) {
      sb.meta.cheat = !!on;
      if (on) gates.topUp(park());
      persist();
      emit("cheat");
      if (on && park()) afterChange();
    },
    topUp(p) {
      if (!sb.meta.cheat || !p) return;
      for (const k of ["coins", "rp", "berries"]) p[k] = E.MAX;
      p.rep = Math.max(p.rep, E.RANKS[E.RANKS.length - 1][0]);
      if (P.Bag)
        for (const k of Object.keys(P.BagConfig.MATERIALS))
          P.Bag.add(p, k, P.BagConfig.MATERIALS[k].cap);
    },
  };

  // ================= 5. actions: resources =================

  const BALL_TIERS = () => P.Balls.TIERS;
  /** One table of editable numbers: id -> { get, set(p, v), max }. The screens and the console use the same ids. */
  const FIELDS = () => {
    const f = {};
    for (const k of ["coins", "berries", "rp", "rep"])
      f[k] = {
        get: (p) => p[k],
        set: (p, v) => (p[k] = clamp(v, 0, E.MAX)),
        max: E.MAX,
      };
    for (const t of BALL_TIERS())
      f["balls." + t] = {
        get: (p) => p.balls[t],
        set: (p, v) => (p.balls[t] = int(v, 0, P.Balls.BALLS[t].cap)),
        max: P.Balls.BALLS[t].cap,
      };
    for (const k of Object.keys(P.BagConfig.SUPPLIES))
      f["supplies." + k] = {
        get: (p) => p.supplies[k] || 0,
        set: (p, v) => (p.supplies[k] = int(v, 0, P.BagConfig.SUPPLIES[k].cap)),
        max: P.BagConfig.SUPPLIES[k].cap,
      };
    for (const k of Object.keys(P.BagConfig.MATERIALS))
      f["mats." + k] = {
        get: (p) => p.mats[k] || 0,
        set: (p, v) => (p.mats[k] = int(v, 0, P.BagConfig.MATERIALS[k].cap)),
        max: P.BagConfig.MATERIALS[k].cap,
      };
    for (const id of Object.keys(G.ITEMS_NEEDED))
      f["item." + id] = {
        get: (p) => p.items[id] || 0,
        set: (p, v) => {
          const n = int(v, 0, 99);
          if (n) p.items[id] = n;
          else delete p.items[id];
        },
        max: 99,
      };
    f.boxBuys = {
      get: (p) => p.boxBuys || 0,
      set: (p, v) => (p.boxBuys = int(v, 0, E.STORAGE.prices.length)),
      max: E.STORAGE.prices.length,
    };
    return f;
  };
  const res = {
    fields: () => Object.keys(FIELDS()),
    maxOf: (id) => (FIELDS()[id] || {}).max,
    get: (id, p = park()) => (FIELDS()[id] ? FIELDS()[id].get(p) : undefined),
    set(id, v, p = park()) {
      const f = FIELDS()[id];
      if (!f) return fail("Unknown field " + id);
      f.set(p, v);
      done(p);
      return ok({ value: f.get(p) });
    },
    add: (id, n, p = park()) => res.set(id, (res.get(id, p) || 0) + n, p),
    max: (id, p = park()) => res.set(id, res.maxOf(id), p),
    zero: (id, p = park()) => res.set(id, 0, p),
    /** Sets the reputation to the first value of a rank 1..5 (the rank is derived from it). */
    setRank(n, p = park()) {
      p.rep = E.RANKS[int(n, 1, E.RANKS.length) - 1][0];
      done(p);
      return ok({ rank: E.rank(p.rep) });
    },
    /** `n` of every evolution item. */
    giveAllItems(n = 5, p = park()) {
      for (const id of Object.keys(G.ITEMS_NEEDED))
        FIELDS()["item." + id].set(p, n);
      done(p);
      return ok();
    },
  };

  // ================= 5b. actions: parks, biomes, time =================

  const parks = {
    biomes: () =>
      B.LIST.map((b) => ({
        id: b.id,
        name: b.name,
        open: B.isOpen(b.id),
      })),
    /** Adds a park of ANY biome. The count limit of the game still holds. */
    add(biomeId, o = {}, p = park()) {
      if (!B.has(biomeId)) return fail("Unknown biome.");
      if (p.parks.length >= E.MAX_PARKS)
        return fail(
          `The game keeps at most ${E.MAX_PARKS} parks: remove one first.`,
        );
      if (p.parks.some((x) => x.biome === biomeId))
        return fail("There is already a park of that biome.");
      const pk = P.makeParkRecord(biomeId, {
        id: "p" + p.nextParkId++,
        seed: o.seed,
        name: o.name,
      });
      p.parks.push(pk);
      if (o.size) pk.size = SZ.at(biomeId, o.size).step;
      done(p, { scene: true });
      return ok({ park: pk });
    },
    /** Removes a park: its residents move to another park with room, else to the waiting list or Storage (nobody is deleted). */
    remove(id, p = park()) {
      const pk = P.parkOf(p, id);
      if (!pk) return fail("No such park.");
      if (p.parks.length < 2) return fail("The last park cannot be removed.");
      if (p.expedition && p.expedition.park === id) p.expedition = null;
      const rest = p.parks.filter((x) => x.id !== id);
      for (const r of P.residentsIn(p, id).slice()) {
        const dest = rest.find(
          (o) =>
            P.canHouse(p, r.dex, o.id, { ignoreId: r.id, skipGuests: true }).ok,
        );
        r.job = null;
        if (dest) r.park = dest.id;
        else mons.shelve(p, r);
      }
      for (const w of p.pending) if (w.park === id) w.park = rest[0].id;
      for (const r of p.box) if (r.park === id) r.park = rest[0].id;
      p.parks = rest;
      P.Nursery.relocate(p); // its eggs go to another Nursery, or wait as newborns: never deleted
      if (p.sel === id) p.sel = rest[0].id;
      done(p, { scene: true });
      return ok();
    },
    setSize(id, step, p = park()) {
      const pk = P.parkOf(p, id);
      if (!pk) return fail("No such park.");
      pk.size = SZ.at(pk.biome, step).step;
      done(p, { scene: true });
      return ok({ size: pk.size, max: SZ.at(pk.biome, 0).max });
    },
    rename(id, name, p = park()) {
      const r = P.renamePark(p, id, name);
      if (r.ok) done(p);
      return r;
    },
    /** Habitat health: `clean` 0..100 and the fence. */
    setHabitat(id, o, p = park()) {
      const pk = P.parkOf(p, id);
      if (!pk) return fail("No such park.");
      const h = pk.habitats[pk.biome];
      if (o.clean != null) h.clean = clamp(o.clean, 0, 100);
      if (o.fence != null) h.fence = o.fence ? 1 : 0;
      done(p);
      return ok();
    },
    /** Builds or removes a building for free (it still needs a free land slot to be built). */
    toggleBuilding(id, b, p = park()) {
      const pk = P.parkOf(p, id);
      if (!pk || !H.BUILDINGS[b]) return fail("No such park or building.");
      if (pk.buildings.includes(b))
        pk.buildings = pk.buildings.filter((x) => x !== b);
      else {
        const land = H.health(p, pk).land;
        if (land.used >= land.total)
          return fail(
            `${pk.name} has no free land slot (${land.used}/${land.total}): expand it first.`,
          );
        pk.buildings.push(b);
      }
      done(p);
      return ok({ built: pk.buildings.includes(b) });
    },
    /**
     * The land policy of the page (land-policy.js: A accept, B one more slot at the last size step, C the habitat is free): which one is on,
     * and what every park of the sandbox holds under it. Nothing is saved: the next page load is back to the shipped default.
     */
    landPolicy(p = park()) {
      const LP = P.LandPolicy;
      return {
        active: LP.active,
        shipped: LP.ACTIVE,
        policies: Object.values(LP.POLICIES).map((x) => ({ id: x.id, name: x.name })),
        parks: p.parks.map((pk) => ({ id: pk.id, name: pk.name, land: H.land(pk), things: H.things(pk), over: H.land(pk).used > H.land(pk).total })),
      };
    },
    /** Switches the land policy of this page (for the sandbox only: the release page has no dev code). A park that holds more than the policy allows is only reported as over; the next load repairs it. */
    setLandPolicy(id, p = park()) {
      if (!P.LandPolicy.POLICIES[id]) return fail("No such land policy: A, B or C.");
      P.LandPolicy.use(id);
      done(p, { scene: true });
      return ok(parks.landPolicy(p));
    },
    /** Upkeep paid (short = 0) or unpaid (overdue: visitors tip half and comfort drops). */
    setUpkeep(id, paid, p = park()) {
      const pk = P.parkOf(p, id);
      if (!pk) return fail("No such park.");
      pk.upkeep.short = paid ? 0 : 3;
      done(p);
      return ok();
    },
    /** A new map for the park: the seed changes, seeded props that no longer exist are dropped by the real clean of the edit mode. */
    regenerate(id, seed, p = park()) {
      const pk = P.parkOf(p, id);
      if (!pk) return fail("No such park.");
      pk.seed = Math.floor(clamp(seed || P.newSeed(), 1, 2147483646));
      const c = P.Decor.clean(
        { decor: pk.decor, removedBase: pk.removedBase, dseq: pk.dseq },
        pk,
        E.rank(p.rep),
      );
      Object.assign(pk, c);
      done(p, { scene: true });
      return ok({ seed: pk.seed });
    },
    /**
     * Fast-forwards `days` park days (30 s each). 'offline' = the real catch-up (capped at MAX_CATCHUP days applied, upkeep
     * running, nothing punishing), 'online' = that many real ticks in a row. → the summary
     */
    fastForward(days, mode = "offline", p = park()) {
      const n = int(days, 1, 5000);
      let out;
      if (mode === "online") {
        out = P.tick(p, n);
        p.tickAt = Date.now();
      } else out = P.catchUp(p, p.tickAt + n * P.TICK_MS);
      p.tickAt = Date.now();
      done(p);
      return ok({ days: n, mode, summary: out });
    },
  };

  // ================= 5c. actions: Pokémon =================

  const mons = {
    /** Searches every species of G.DEX by number, name or type; → [{ dex, name, types }]. */
    search(q, limit = 60) {
      const s = String(q || "")
        .trim()
        .toLowerCase();
      const list = G.DEX.filter(
        (d) =>
          !s ||
          String(d.dex) === s.replace("#", "") ||
          d.name.toLowerCase().includes(s) ||
          d.types.some((t) => t.startsWith(s)),
      );
      return list.slice(0, limit).map((d) => ({
        dex: d.dex,
        name: d.name,
        types: d.types,
        total: list.length,
      }));
    },
    /** A resident's roles it may hold (the species' own); the walk roles are all five. */
    rolesOf: (dex) => (S.get(dex) ? S.get(dex).roles.slice() : []),
    /** The waiting list takes it: a newcomer that is not housed yet. */
    pend(p, dex, o = {}) {
      if (p.pending.length >= P.MAX_PENDING)
        return fail("The waiting list is full (10).");
      const w = {
        id: p.nextId++,
        dex,
        lvl: int(o.lvl || 5, 1, 100),
        seed: o.seed || 1,
        from: "expedition",
        park: o.park || p.sel,
      };
      p.pending.push(w);
      P.Dex.own(p, dex);
      return ok({ where: "waiting", id: w.id });
    },
    /** Moves a resident to the waiting list (or Storage when that is full): never deleted. */
    shelve(p, r) {
      if (p.pending.length < P.MAX_PENDING) {
        p.pending.push({
          id: r.id,
          dex: r.dex,
          lvl: r.lvl,
          seed: r.id,
          from: r.from,
          park: r.park,
        });
        p.residents.splice(p.residents.indexOf(r), 1);
        p.team = p.team.filter((x) => x !== r.id);
        return true;
      }
      return !!P.Storage.store(p, r.id).ok; // the box keeps the whole record
    },
    /**
     * Creates a Pokémon. `o`: where 'park' | 'storage' | 'waiting', park id, lvl 1-100, friend 0-100, stamina 0-10,
     * pers, role (one of its species' roles; `force` any walk role, which sanitize resets on the next load), gender,
     * fate, nick, ignoreRoom (skip the space and guest rules). The park rules still run (reputation, Pokédex, duty slot).
     */
    add(dex, o = {}, p = park()) {
      if (!S.has(dex)) return fail("Unknown species #" + dex);
      const where = o.where || "park",
        pk = P.parkOf(p, o.park) || P.currentPark(p),
        seed = o.seed || Math.floor(Math.random() * 1e6) + 1;
      const base = {
        seed,
        lvl: o.lvl ? int(o.lvl, 1, 100) : undefined,
        friend: o.friend != null ? int(o.friend, 0, 100) : undefined,
        pers: o.pers,
        park: pk.id,
      };
      if (where === "waiting") {
        const r = mons.pend(p, dex, { lvl: o.lvl, seed, park: pk.id });
        if (r.ok) done(p);
        return r;
      }
      let rec;
      if (where === "storage") {
        if (!P.Storage.capacity(p).free)
          return fail("Storage is full: buy slots or release something.");
        rec = P.Storage.putNewcomer(p, {
          dex,
          lvl: base.lvl || 5,
          seed,
          from: "start",
          park: pk.id,
        });
        const r = P.Storage.find(p, rec.id);
        mons.patch(r, o);
        P.Dex.own(p, dex);
        done(p);
        return ok({ where, id: r.id });
      }
      if (p.residents.length >= P.MAX_RESIDENTS)
        return fail(
          `The parks are at the resident limit (${P.MAX_RESIDENTS}).`,
        );
      if (!o.ignoreRoom) {
        const c = P.canHouse(p, dex, pk.id);
        if (!c.ok) return fail(c.why);
      }
      const r = P.addResident(p, dex, base);
      mons.patch(r, o);
      done(p);
      return ok({ where, id: r.id, resident: r });
    },
    /** Applies the fields of a form to a record (resident or stored). Values are clamped like sanitize would. */
    patch(r, o) {
      if (o.lvl != null) {
        r.lvl = int(o.lvl, 1, 100);
        r.xp = 0;
      }
      if (o.friend != null) r.friend = int(o.friend, 0, 100);
      if (o.stamina != null)
        r.stamina = Math.round(clamp(o.stamina, 0, P.MAX_STAMINA) * 10) / 10;
      if (o.pers && S.PERSONALITIES.includes(o.pers)) r.pers = o.pers;
      if (o.role) {
        if (S.get(r.dex).roles.includes(o.role) || o.force) r.role = o.role;
      }
      if (o.gender === "male" || o.gender === "female") r.gender = o.gender;
      if (o.fate === "a" || o.fate === "b") r.fate = o.fate;
      if (typeof o.nick === "string") r.nick = o.nick.slice(0, 16);
      return r;
    },
    find: (p, id) => P.find(p, id) || P.Storage.find(p, id) || null,
    update(id, o, p = park()) {
      const r = mons.find(p, id);
      if (!r) return fail("No such Pokémon.");
      mons.patch(r, o);
      if (o.job != null) H.setDuty(p, id, !!o.job);
      done(p);
      return ok();
    },
    remove(id, p = park()) {
      const lists = [p.residents, p.box, p.pending];
      for (const l of lists) {
        const i = l.findIndex((r) => r.id === id);
        if (i >= 0) {
          l.splice(i, 1);
          p.team = p.team.filter((x) => x !== id);
          done(p, { scene: true });
          return ok();
        }
      }
      return fail("No such Pokémon.");
    },
    healAll(p = park()) {
      for (const r of [...p.residents, ...p.box]) {
        r.stamina = P.MAX_STAMINA;
        r.happy = 100;
      }
      done(p);
      return ok();
    },
    /** Achievements (by id from G.ACHIEVEMENT_DEFS), per resident or for the whole park. */
    achievements: () => Object.keys(G.ACHIEVEMENT_DEFS).sort(),
    setAch(id, ach, on = true, p = park()) {
      const r = mons.find(p, id);
      if (!r || !G.ACHIEVEMENT_DEFS[ach])
        return fail("Unknown Pokémon or achievement.");
      if (on) r.ach[ach] = 1;
      else delete r.ach[ach];
      done(p);
      return ok();
    },
    clearAch(id, p = park()) {
      const r = mons.find(p, id);
      if (!r) return fail("No such Pokémon.");
      r.ach = {};
      done(p);
      return ok();
    },
    setCount(id, key, n, p = park()) {
      const r = mons.find(p, id);
      if (!r || !/^[a-z_]{1,12}(:[a-z_]{1,24})?$/.test(key))
        return fail(
          "Unknown Pokémon or a counter name that sanitize would drop.",
        );
      if (n > 0) r.cnt[key] = int(n, 0, 1e6);
      else delete r.cnt[key];
      done(p);
      return ok();
    },
    setParkAch(ach, on = true, p = park()) {
      if (!G.ACHIEVEMENT_DEFS[ach]) return fail("Unknown achievement.");
      if (on) p.ach[ach] = 1;
      else delete p.ach[ach];
      done(p);
      return ok();
    },
    /** The species a bulk preset adds. */
    presetDex(id, n) {
      const pre = T.MON_PRESETS.find((x) => x.id === id);
      if (!pre) return [];
      if (pre.dex) return pre.dex.filter((d) => S.has(d));
      if (pre.gen === "types")
        return Object.values(T.TYPE_PICKS)
          .map((l) => l.find((d) => S.has(d)))
          .filter(Boolean);
      const all = G.DEX.map((d) => d.dex),
        k = n || pre.n || 30,
        step = all.length / k;
      return Array.from({ length: k }, (_, i) => all[Math.floor(i * step)]);
    },
    /** Adds a preset: each Pokémon goes to the chosen park (or the first with room); what does not fit goes to Storage, then the waiting list. */
    bulk(id, o = {}, p = park()) {
      const list = mons.presetDex(id, o.n);
      const got = { park: 0, storage: 0, waiting: 0, failed: 0 };
      for (const dex of list) {
        let placed = false;
        const order = [P.parkOf(p, o.park) || P.currentPark(p), ...p.parks];
        for (const pk of order) {
          const r = pk && mons.add(dex, { park: pk.id, lvl: o.lvl }, p);
          if (r && r.ok) {
            got.park++;
            placed = true;
            break;
          }
        }
        if (placed) continue;
        const s = mons.add(dex, { where: "storage", lvl: o.lvl }, p);
        if (s.ok) got.storage++;
        else if (mons.add(dex, { where: "waiting" }, p).ok) got.waiting++;
        else got.failed++;
      }
      return ok({ added: list.length, got });
    },
  };

  // ================= 6. evolution =================

  /** Every edge of the data: [{ from, to, index, when, triggers }] (index = the position in G.EVOLUTIONS[from]). */
  function allEdges() {
    const out = [];
    for (const from of Object.keys(G.EVOLUTIONS)
      .map(Number)
      .sort((a, b) => a - b))
      G.EVOLUTIONS[from].forEach((e, index) =>
        out.push({
          from,
          to: e.to,
          index,
          when: e.when,
          triggers: G.Evolution.optionsFor(from)[index].triggers,
        }),
      );
    return out;
  }
  const habitatBiome = (hid) =>
    Object.keys(EC.HABITAT_ID).find((b) => EC.HABITAT_ID[b] === hid) || hid;
  /** A weather id (of the walk's / park lists) that the evolution data counts as rain. */
  const RAIN_ID = "rain";

  /**
   * Grows `p` until resident `r` has room for its form `to` (a bigger form takes more space): the fence, the park's size,
   * then other residents step aside to Storage or the waiting list. → what it did (text list)
   */
  function ensureRoom(p, r, to) {
    const did = [];
    for (let guard = 0; guard < 60; guard++) {
      const c = Ev.capacity(p, r, to);
      if (c.ok) return did;
      const pk = P.parkOf(p, r.park);
      if (!pk.habitats[pk.biome].fence) {
        pk.habitats[pk.biome].fence = 1;
        did.push("repaired the fence");
      } else if (SZ.at(pk.biome, pk.size).step < SZ.at(pk.biome, 0).max) {
        pk.size++;
        did.push("park size " + pk.size);
      } else {
        const other = P.residentsIn(p, pk.id).find((x) => x.id !== r.id);
        if (!other || !mons.shelve(p, other)) return did;
        did.push("moved " + P.nameOf(other) + " away");
      }
    }
    return did;
  }

  const evo = {
    allEdges,
    edgesOf: (dex) => allEdges().filter((e) => e.from === dex),
    triggerKinds: () => T.TRIGGERS.slice(),
    /** The evolution view of a resident (the same object the Evolve screen reads), at the dev clock. */
    view: (p, r, now = Date.now()) => Ev.view(p, r, { now }),
    /**
     * Sets exactly what is missing for ONE edge of the resident's species: level, friendship, the items (one each), the achievements /
     * traits, the park's habitat and level, the weather of its park, the time of day; then room for the new form.
     * `o.live` (default) moves the sandbox clock and weather override too; with `o.live === false` the clock is not touched and the
     * moment to use is returned as `now` (a scratch copy passes it to Evolution.view / evolve).
     * → { ok, did: [text], now, weather }
     */
    makeReady(p, r, edgeIndex, o = {}) {
      const edge = (G.EVOLUTIONS[r.dex] || [])[edgeIndex];
      if (!edge) return fail("That species has no edge " + edgeIndex + ".");
      const live = o.live !== false,
        did = [];
      let now = o.now || Date.now(),
        wx = null;
      for (const c of edge.when) {
        if (c.k === "level" && r.lvl < c.v) {
          r.lvl = c.v;
          r.xp = 0;
          did.push("level " + c.v);
        } else if (c.k === "friendship" && r.friend < c.v) {
          r.friend = c.v;
          did.push("friendship " + c.v);
        } else if (c.k === "item" && !(p.items[c.v] > 0)) {
          p.items[c.v] = 1;
          did.push("1 " + Ev.itemName(c.v));
        } else if (c.k === "time") {
          now = clock.timeFor(c.v);
          if (live) clock.setOffset(now - realNow());
          did.push("time: " + c.v);
        } else if (c.k === "weather") {
          wx = c.v === "rain" ? RAIN_ID : c.v;
          did.push("weather: " + wx);
        } else if (c.k === "habitat") {
          const bid = habitatBiome(c.v);
          let pk = p.parks.find((x) => x.biome === bid);
          if (!pk) {
            pk = P.makeParkRecord(bid, { id: "p" + p.nextParkId++, seed: 1 });
            p.parks.push(pk);
            did.push("opened a " + B.get(bid).name + " park");
          }
          if (r.park !== pk.id) {
            r.park = pk.id;
            r.job = null;
            did.push("moved to " + pk.name);
          }
          const hl = H.health(p, pk);
          if (Ev.habitatLevel(pk, bid, hl) < (c.lv || 1)) {
            pk.habitats[bid].fence = 1;
            did.push("repaired the fence of " + pk.name);
          }
        } else if (c.k === "ach") {
          const has = Ev.achievementsOf(p, r).has(c.v);
          if (has) continue;
          if (c.v.startsWith("gender:")) r.gender = c.v.slice(7);
          else if (c.v === "fate_a" || c.v === "fate_b") r.fate = c.v.slice(5);
          else if (c.v === "stats_atk_gt_def")
            ((r.cnt.train_atk = 2), delete r.cnt.train_def);
          else if (c.v === "stats_def_gt_atk")
            ((r.cnt.train_def = 2), delete r.cnt.train_atk);
          else if (c.v === "stats_balanced")
            (delete r.cnt.train_atk, delete r.cnt.train_def);
          else r.ach[c.v] = 1;
          did.push("achievement " + c.v);
        }
      }
      did.push(...ensureRoom(p, r, edge.to));
      if (wx) {
        const pk = P.parkOf(p, r.park);
        if (live) weather.set(pk.biome, wx);
      }
      if (live) done(p, { scene: true });
      return ok({ did, now, weather: wx });
    },
    /** "Evolve now" in the tester goes through the real confirm flow (the Evolution popup of the park UI). */
    openConfirm(resId) {
      if (!G.ParkUI) return fail("The park screens are not loaded.");
      G.ParkUI.push("evolution", resId);
      return ok();
    },
    /**
     * The self-check: for EVERY edge of the data, builds the state in a scratch copy of `p` (a fresh resident of the species,
     * made ready), checks the rule agrees it is ready, evolves it through Evolution.evolve, checks the items were consumed, the
     * species changed, and that the real sanitize keeps the evolved resident. → { total, pass, deferred, fail: [{ from, to, index, reason }], byTrigger, ms }
     */
    runAll(base = park(), o = {}) {
      const t0 = Date.now(),
        saved = {
          weather: Object.assign({}, sb.meta.weather),
          clock: sb.meta.clock,
        };
      const out = { total: 0, pass: 0, deferred: 0, fail: [], byTrigger: {} };
      const edges = allEdges().filter((e) => !o.only || o.only(e));
      try {
        for (const e of edges) {
          out.total++;
          const kinds = e.triggers;
          const bump = (key) =>
            kinds.forEach(
              (k) =>
                (out.byTrigger[k] = out.byTrigger[k] || { pass: 0, fail: 0 })[
                  key
                ]++,
            );
          const reason = checkEdge(base, e, o);
          const deferred = e.when.some(
            (c) => c.k === "ach" && EC.DEFERRED[c.v],
          );
          if (reason) {
            out.fail.push({
              from: e.from,
              to: e.to,
              index: e.index,
              name: `${S.name(e.from)} -> ${S.name(e.to)}`,
              reason,
            });
            bump("fail");
          } else {
            out.pass++;
            if (deferred) out.deferred++;
            bump("pass");
          }
        }
      } finally {
        sb.meta.weather = saved.weather;
        sb.meta.clock = saved.clock;
        persist();
      }
      out.ms = Date.now() - t0;
      return out;
    },
    /** One edge in a scratch copy: '' when it passes, else the reason. */
    checkEdge: (base, e, o) => checkEdge(base, e, o || {}),
    /** A few edges per trigger kind (the first ones whose conditions are all of that kind, plus level): for tests and the lab. */
    sampleEdges(perKind = 2) {
      const out = {};
      for (const k of T.TRIGGERS) {
        const pure = allEdges().filter(
          (e) =>
            e.triggers.includes(k) &&
            e.triggers.every((t) => t === k || t === "level") &&
            !e.when.some((c) => c.k === "ach" && EC.DEFERRED[c.v]),
        );
        out[k] = pure.slice(0, perKind);
      }
      return out;
    },
  };

  const checkEdge = (base, e, o) => checkEdge1(base, e, o);
  function checkEdge1(base, e, o) {
    const q = clone(base);
    q.expedition = null;
    q.pending = [];
    const host = q.parks[0];
    const seed = 1000 + e.from;
    const id = q.nextId++;
    const r = Object.assign(
      P.makeResident(q, e.from, { seed, lvl: 1, friend: 0, park: host.id }),
      { id },
    );
    r.job = null;
    q.residents.push(r);
    const saveWx = Object.assign({}, sb.meta.weather);
    try {
      const ready = evo.makeReady(q, r, e.index, { live: false });
      if (!ready.ok) return ready.why;
      const now = ready.now;
      if (ready.weather)
        sb.meta.weather[P.parkOf(q, r.park).biome] = ready.weather;
      const v = Ev.view(q, r, { now });
      const g = v.groups.find((x) => x.to === e.to);
      const edge = g && g.edges.find((x) => x.index === e.index);
      if (!edge) return "the rule does not list this edge";
      if (!edge.met)
        return 'still not ready after "make ready": ' + edge.reasons.join("; ");
      if (!g.cap.ok)
        return "ready, but the new form does not fit: " + g.cap.why;
      const items = edge.items.slice();
      const before = items.map((i) => Ev.countOf(q, i));
      const res = Ev.evolve(q, r.id, e.to, { edge: e.index, now });
      if (!res.ok) return "Evolution.evolve refused: " + res.why;
      if (r.dex !== e.to)
        return "evolve said ok but the species is still #" + r.dex;
      const spent = items.every(
        (i, k) => Ev.countOf(q, i) === Math.max(0, before[k] - 1),
      );
      if (!spent) return "the items of the edge were not consumed";
      if (o.sanitize !== false) {
        const s = P.sanitize(clone(q));
        const kept = s && s.residents.find((x) => x.id === r.id);
        if (!kept)
          return "the evolved Pokémon is not a resident after sanitize";
        if (kept.dex !== e.to) return "sanitize changed the evolved species";
      }
      return "";
    } catch (err) {
      return "exception: " + (err && err.message ? err.message : err);
    } finally {
      sb.meta.weather = saveWx;
    }
  }

  // ================= 10. the save inspector =================

  const short = (v) => {
    const s =
      typeof v === "string"
        ? JSON.stringify(v)
        : v === undefined
          ? "undefined"
          : JSON.stringify(v);
    return s && s.length > 60 ? s.slice(0, 57) + "..." : s;
  };
  const inspect = {
    /** Every difference between two plain values: [{ path, before, after }] (at most `limit`). */
    diff(a, b, limit = 200) {
      const out = [];
      const walk = (x, y, path) => {
        if (out.length >= limit) return;
        if (x === y || (Number.isNaN(x) && Number.isNaN(y))) return;
        const ox = x && typeof x === "object",
          oy = y && typeof y === "object";
        if (ox && oy && Array.isArray(x) === Array.isArray(y)) {
          const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
          for (const k of keys)
            walk(
              x[k],
              y[k],
              path ? path + (Array.isArray(x) ? "[" + k + "]" : "." + k) : k,
            );
          return;
        }
        out.push({ path, before: short(x), after: short(y) });
      };
      walk(a, b, "");
      return out;
    },
    info(p = park()) {
      const json = JSON.stringify(p);
      return {
        version: p.v,
        rev: p.rev,
        bytes:
          typeof TextEncoder !== "undefined"
            ? new TextEncoder().encode(json).length
            : json.length,
        parks: p.parks.length,
        residents: p.residents.length,
        box: p.box.length,
        pending: p.pending.length,
        eggs: (p.eggs || []).length,
        decor: p.parks.reduce((t, x) => t + (x.decor || []).length, 0),
      };
    },
    /** The real sanitize over a COPY: what it would repair. → { changes: [{ path, before, after }], clean } */
    validate(p = park()) {
      const before = clone(p),
        after = clone(p);
      P.sanitize(after);
      const changes = inspect.diff(before, after);
      return { changes, clean: !changes.length };
    },
    /** A flat list [{ path, value }] of every leaf whose path or value contains `q` (the screen's search). */
    search(p, q, limit = 200) {
      const s = String(q || "").toLowerCase(),
        out = [];
      const walk = (v, path) => {
        if (out.length >= limit) return;
        if (v && typeof v === "object")
          for (const k of Object.keys(v))
            walk(
              v[k],
              path ? path + (Array.isArray(v) ? "[" + k + "]" : "." + k) : k,
            );
        else if (
          !s ||
          path.toLowerCase().includes(s) ||
          String(v).toLowerCase().includes(s)
        )
          out.push({ path, value: short(v) });
      };
      walk(p, "");
      return out;
    },
    /** Old saves, built from a fresh game by removing what that version did not have. */
    fixture(id) {
      const p = clone(P.create(T.STARTER.dex, T.STARTER.pers));
      if (id === "v9") {
        p.v = 9;
        for (const pk of p.parks) delete pk.size;
      } else if (id === "v5") {
        p.v = 5;
        p.balls = 7;
        for (const k of [
          "supplies",
          "mats",
          "box",
          "boxBuys",
          "released",
          "conserve",
          "dex",
        ])
          delete p[k];
        for (const pk of p.parks)
          (delete pk.size,
            delete pk.decor,
            delete pk.removedBase,
            delete pk.dseq);
      } else if (id === "v1") {
        const r = p.residents.slice(0, 3).map((x) => ({
          id: x.id,
          dex: x.dex,
          lvl: x.lvl,
          job: "meadow",
          stamina: 7,
          friend: 30,
          happy: 50,
        }));
        return {
          v: 1,
          coins: 140,
          rp: 4,
          rep: 6,
          berries: 9,
          balls: 3,
          nextId: 9,
          tickAt: Date.now(),
          started: true,
          habitats: { meadow: { clean: 55, fence: 1 } },
          residents: r,
          team: [r[0].id],
          expedition: null,
        };
      }
      return p;
    },
    /** Loads a fixture or a pasted JSON through the real sanitize in a copy. → { before, after, changes } */
    migrationTest(src) {
      let raw;
      try {
        raw =
          typeof src === "string" && /^v\d+$/.test(src)
            ? inspect.fixture(src)
            : typeof src === "string"
              ? JSON.parse(src)
              : src;
      } catch (e) {
        return fail("That is not valid JSON.");
      }
      if (!raw || typeof raw !== "object") return fail("Nothing to migrate.");
      const brief = (x) => ({
        version: x.v,
        parks: (x.parks || (x.habitats ? [1] : [])).length,
        residents: (x.residents || []).length,
        rev: x.rev,
        balls: typeof x.balls === "object" ? "per tier" : x.balls,
      });
      const after = clone(raw);
      const out = P.sanitize(after);
      if (!out) return fail("Sanitize rejected it.");
      return ok({
        before: brief(raw),
        after: brief(after),
        changes: inspect.diff(raw, after, 60),
        total: inspect.diff(raw, after, 100000).length,
      });
    },
  };

  // ================= 11. scenarios =================

  /** A newcomer straight into Storage, and in the Pokédex as any welcomed Pokémon is. */
  function stash(p, dex, lvl, seed) {
    P.Storage.putNewcomer(p, { dex, lvl, seed, from: "start", park: p.sel });
    P.Dex.own(p, dex);
  }
  /** Mixes `n` species into `p`: spread over the species list, each in the first park that takes it, else Storage. */
  function addRoster(p, n) {
    const list = mons.presetDex(
      "roster-30",
      Math.max(0, n - p.residents.length),
    );
    let k = 0;
    for (const dex of list) {
      if (p.residents.length >= P.MAX_RESIDENTS) break;
      const order = p.parks.slice(k++ % p.parks.length).concat(p.parks);
      const pk = order.find((x) => P.canHouse(p, dex, x.id).ok);
      if (pk) {
        const r = P.addResident(p, dex, { seed: dex, park: pk.id });
        r.lvl = 5 + (dex % 40);
      } else if (P.Storage.capacity(p).free) stash(p, dex, 5, dex);
    }
  }
  /** Fills Storage: to the brim ('full'), to `n` Pokémon, or (negative n) leaving that many slots free. */
  function fillBox(p, n) {
    const cap = P.Storage.capacity(p).total;
    const want = n === "full" ? cap : n < 0 ? cap + n : n;
    const all = G.DEX.map((d) => d.dex);
    for (let i = p.box.length; i < want; i++) stash(p, all[(i * 7) % all.length], 5 + (i % 30), i + 1);
  }
  /** Residents ready to evolve, one per trigger kind: a custom builder of the scenario table. */
  function evolutionLab(p, meta) {
    const samples = evo.sampleEdges(1);
    for (const k of T.TRIGGERS) {
      const e = (samples[k] || [])[0];
      if (!e) continue;
      const r = P.addResident(p, e.from, { seed: e.from, park: p.parks[0].id });
      r.lvl = 1;
      r.friend = 0;
      const m = evo.makeReady(p, r, e.index, { live: false });
      if (m.weather) meta.weather[P.parkOf(p, r.park).biome] = m.weather;
      if (m.now && e.when.some((c) => c.k === "time"))
        meta.clock = m.now - realNow();
    }
  }
  /** A full team of three in every park, and the first one set as the team. */
  function expeditionTeams(p) {
    for (const pk of p.parks) {
      const ids = [];
      for (const role of T.TEAM_BALANCED) {
        const dex = teamDex(role);
        const r = P.addResident(p, dex, {
          seed: dex + ids.length,
          park: pk.id,
          lvl: 12,
        });
        r.role = S.get(dex).roles.includes(role) ? role : r.role;
        ids.push(r.id);
      }
      if (pk === p.parks[0]) p.team = ids;
    }
  }
  /** The species used for a role in a test team: the table's, else the first species that has the role. */
  function teamDex(role) {
    const d = T.TEAM_DEFAULT[role];
    if (d && S.has(d) && S.get(d).roles.includes(role)) return d;
    const f = S.LIST.find((s) => s.roles.includes(role));
    return f ? f.dex : 25;
  }
  /** Deliberately broken values: the owner loads it to watch sanitize repair them. */
  function tampered(p) {
    p.coins = -50;
    p.rp = "lots";
    p.rep = 1e12;
    p.berries = null;
    p.balls = { poke: -5, great: 1e9, ultra: "x", master: 7 };
    p.items = { fire_stone: 500, not_an_item: 3 };
    p.v = 3;
    p.parks[0].size = 99;
    p.parks[0].name = "<b>Evil</b>    name   with  <i>tags</i>";
    p.parks[0].habitats.meadow.clean = 999;
    p.parks.push(
      { id: "p1", biome: "meadow" },
      { id: "zz", biome: "meadow", size: 3 }, // a second Meadow: one park per biome, so it is repaired
      { id: "p9", biome: "nowhere" },
    );
    p.residents.push(
      { id: 1, dex: 99999, lvl: 5 },
      {
        id: 1,
        dex: 25,
        lvl: 500,
        friend: -3,
        stamina: "x",
        park: "nope",
        job: "cave",
        role: "Wizard",
        pers: "???",
        gender: "robot",
        fate: "z",
        ach: { fake: 1 },
      },
      {
        id: "x",
        dex: 4,
        lvl: 0,
        xp: 1e9,
        hist: [{ k: "evolve", from: "a", to: 5000 }],
      },
    );
    for (let i = 0; i < 12; i++)
      p.pending.push({ id: 700 + (i % 3), dex: 4 + i, lvl: 9 });
    p.team = [1, 1, 999, "a"];
    p.expedition = {
      v: 1,
      seed: "x",
      park: "nope",
      team: [1, 2, 3],
      junk: true,
    };
    p.ach = { fake_ach: 1, bond_trade: 1 };
    p.flags = { "BAD FLAG!": 1, ok_flag: 1 };
    p.dex = { 999999: { seen: 1 } };
    p.released = [{ dex: "x" }, { dex: 25, name: "<script>" }];
  }
  /**
   * The Nursery lab (scenario "nursery-lab"): a Meadow park with a level 2 Nursery (and the land for it), residents that are friendly
   * and happy with genders set so several pairs work (Rattata + Meowth, Diglett + Pikachu, Marill + a Ditto, a genderless Magnemite + the
   * Ditto), one egg ready to hatch and one growing. Raw park: the caller loads it through sanitize.
   */
  function nurseryLab(p) {
    const pk = p.parks[0];
    pk.size = SZ.at(pk.biome, 3).step; // a land slot for the Nursery
    if (!pk.buildings.includes("nursery")) pk.buildings.push("nursery");
    pk.nursery = 2;
    pk.habitats[pk.biome].fence = 1;
    const set = (dex, gender) => {
      let r = p.residents.find((x) => x.dex === dex);
      if (!r) r = P.addResident(p, dex, { seed: dex, park: pk.id });
      if (gender) r.gender = gender;
      return r;
    };
    set(19, "male");
    set(52, "female");
    set(50, "male");
    set(25, "female");
    set(183, "female");
    set(132);
    set(81); // Magnemite: genderless, pairs only with the Ditto
    for (const r of p.residents) {
      r.friend = 80;
      r.happy = 90;
    }
    P.Nursery.giveEgg(p, pk.id, { dex: 172, ready: true, pa: 25, pb: 25, trait: "quick_bond", pers: "Curious" });
    P.Nursery.giveEgg(p, pk.id, { dex: 175, prog: 3, pa: 35, pb: 132, pers: "Shy" });
  }
  /**
   * The "Link lab": rank 3 (a weekly gift of 1 ticket), a few residents at friendship 100 that tell the partner rules apart (eligible
   * species caught in a park; a rarity 4, a legendary, a shiny, a starting-roster Pokémon and a companion are NOT), and a fake Survivor save
   * (a few owned species, two shinies, a partner) with two deliveries waiting (a 5 and a 15 minute run). See js/park/dev-link.js.
   */
  function linkLab(p, meta) {
    const pk = p.parks[0];
    p.rep = E.RANKS[2][0];
    const add = (dex, o = {}) => {
      const r = P.addResident(p, dex, { seed: dex, park: pk.id, noRep: true, ...o });
      r.friend = 100;
      return r;
    };
    add(16, { from: "expedition" }); // Pidgey: rarity 1, eligible
    add(41, { from: "expedition" }); // Zubat: rarity 1, eligible
    add(130, { from: "expedition" }); // Gyarados: rarity 4, never
    add(150, { from: "expedition" }); // Mewtwo: legendary, never
    add(129, { from: "expedition", shiny: true }); // a shiny: never
    add(52, { from: "survivor" }); // a companion: never (it was not caught here)
    const sv = freshSurvivor();
    const now = Date.now();
    for (const d of [25, 6, 133, 150, 1, 7]) sv.owned[d] = { at: now, from: "gacha" };
    for (const d of [6, 25]) sv.shiny[d] = { at: now, from: "gacha" };
    sv.partner = 25;
    sv.stats.runs = 12;
    // Two runs waiting for the park (5 min with 1 boss and 1 rift, 15 min with 4 bosses and 2 rifts), as G.Link.recordRun would have left them.
    sv.link = G.Link.blank();
    [[300, 1, 1], [900, 4, 2]].forEach(([runSec, bosses, rifts], i) => {
      const at = now - (2 - i) * 60000;
      sv.link.deliveries.push({ id: G.Link.newId(at, () => 0.5), at, runSec, bosses, rifts });
    });
    sv.link.tot.runs = 2;
    meta.survivor = sv;
  }
  /**
   * The "Shiny lab": rank 3, a Meadow park with a Nursery, shiny residents (a Charmander ready to evolve into a form with shiny sheets, a Pikachu and a
   * Gyarados), one normal Magikarp, a shiny egg ready to hatch, a Shiny Sign at 60 with 12 trips since the last shiny and 30% of the Pokédex seen
   * (the first Pokédex boost). See js/park/dev-shiny.js.
   */
  function shinyLab(p) {
    const pk = p.parks[0];
    p.rep = E.RANKS[2][0];
    pk.size = SZ.at(pk.biome, 3).step;
    if (!pk.buildings.includes("nursery")) pk.buildings.push("nursery");
    pk.nursery = 1;
    pk.habitats[pk.biome].fence = 1;
    const add = (dex, o = {}) => {
      const r = P.addResident(p, dex, { seed: dex, park: pk.id, noRep: true, from: "expedition", ...o });
      r.friend = 70;
      return r;
    };
    const ch = add(4, { shiny: true, lvl: 16 }); // Charmander: evolves at 16
    add(25, { shiny: true });
    add(130, { shiny: true });
    add(129);
    ch.xp = 0;
    for (const d of [4, 25, 130]) P.Shiny.caught(p, d, "wild");
    P.Nursery.giveEgg(p, pk.id, { dex: 172, ready: true, pa: 25, pb: 25, shiny: true });
    const sh = P.Shiny.state(p);
    Object.assign(sh, { meter: 60, since: 12 });
    for (const d of G.DEX.slice(0, 300)) P.Dex.seen(p, d.dex, "", 1);
  }
  /**
   * The "Request lab": rank 3, a Meadow park with a Welcome Center and a Nursery (an egg developing), a Forest park with its own Welcome Center,
   * residents of several types at different friendship and happiness, two Pokémon in Storage, a few berries and medicine, one tired resident.
   * The visitor boards are made on the first look. See js/park/dev-requests.js.
   */
  function requestLab(p) {
    const pk = p.parks[0],
      fk = p.parks[1];
    p.rep = E.RANKS[2][0];
    for (const x of [pk, fk]) if (x && !x.buildings.includes("welcome")) x.buildings.push("welcome");
    if (!pk.buildings.includes("nursery")) pk.buildings.push("nursery");
    pk.nursery = 1;
    pk.habitats[pk.biome].fence = 1;
    const add = (dex, park, o = {}) => {
      const r = P.addResident(p, dex, { seed: dex, park: park.id, noRep: true, from: "expedition", ...o });
      r.friend = 30 + (dex % 45);
      r.happy = 50 + (dex % 35);
      return r;
    };
    for (const d of [4, 58, 37, 77, 7, 54, 118, 1, 43, 25, 133, 16]) add(d, pk); // fire x4, water x3, grass x2, electric, normal x2
    for (const d of [10, 46, 48]) add(d, fk);
    add(1, pk).lvl = 20; // Bulbasaur at 20: ready to evolve
    P.Nursery.giveEgg(p, pk.id, { dex: 172, prog: 3, pa: 25, pb: 25, pers: "Shy" });
    for (const d of [95, 63]) P.Storage.putNewcomer(p, { dex: d, lvl: 6, seed: d, from: "expedition", park: pk.id });
    p.berries = 40;
    p.supplies.medicine = 2;
    p.residents[0].stamina = 3;
  }
  /**
   * The "Research lab": rank 4, a Meadow park of size 6 (land for the Lab and a Nursery) with a level 2 Research Lab, three tier 1 nodes already
   * researched (space planning, recovery wing, visitor flow), 3000 research (enough for the whole tree and both Lab upgrades) and 3000 coins to buy the rest, a Welcome Center and a Nursery so the
   * effects have something to act on. See js/park/dev-research.js.
   */
  function researchLab(p) {
    const pk = p.parks[0];
    p.rep = E.RANKS[3][0];
    pk.size = SZ.at(pk.biome, 6).step;
    pk.habitats[pk.biome].fence = 1;
    for (const b of ["research_lab", "welcome"]) if (!pk.buildings.includes(b)) pk.buildings.push(b);
    pk.lab = 2;
    p.research = { bought: { hab_space: 0, care_rest: 0, ops_flow: 0 }, spent: 18 };
  }
  /**
   * The "Legend lab": 45% of the Meadow and the Forest regions studied (through the Pokédex rule, so the gate of both legend trails is open) and
   * natives at home in both parks. The trails are done step by step from the Legends lab section (js/park/dev-legends.js).
   */
  function legendLab(p) {
    for (const pk of p.parks) {
      const pool = P.WildConfig.poolOf(pk.biome).entries;
      const dexes = [...new Set(pool.map((e) => e.dex))];
      for (const d of dexes.slice(0, Math.ceil(dexes.length * 0.45))) P.Dex.seen(p, d, B.get(pk.biome).region, 1);
      let n = 0;
      for (const e of pool.filter((x) => x.tier === "common" && x.rank === 1)) {
        if (n >= 6) break;
        if (p.residents.some((r) => r.dex === e.dex)) continue;
        P.addResident(p, e.dex, { seed: e.dex, park: pk.id, noRep: true, from: "expedition" });
        n++;
      }
    }
  }
  /**
   * The "Bond lab": the eight residents of the first roster with the five personalities and friendship at every tier (100, 75, 45, 20, 55, 99, 39, 10),
   * the second of them the favourite partner, the tiers they already reached marked as seen (no burst of moments), the one at 39 one point short of
   * Friend. See js/park/dev-bond.js (the Bond lab section of the Tools tab).
   */
  function bondLab(p) {
    const PERS = S.PERSONALITIES,
      FRIEND = [100, 75, 45, 20, 55, 99, 39, 10];
    p.residents.forEach((r, i) => {
      r.pers = PERS[i % PERS.length];
      r.friend = FRIEND[i % FRIEND.length];
      r.happy = 90;
    });
    P.Partner.markAll(p);
    p.partner = p.residents[1].id;
    p.settings = { moments: true };
  }
  const CUSTOM = { evolutionLab, expeditionTeams, tampered, nurseryLab, linkLab, shinyLab, requestLab, researchLab, legendLab, bondLab };

  /** One park row of a scenario spec, applied (the first replaces the Meadow, the others are added). */
  function specPark(p, row, i) {
    let pk;
    if (i === 0) {
      pk = P.makeParkRecord(row.biome, { id: "p1", seed: 7 + i });
      p.parks[0] = pk;
    } else {
      pk = P.makeParkRecord(row.biome, {
        id: "p" + p.nextParkId++,
        seed: 11 * (i + 3),
      });
      p.parks.push(pk);
    }
    pk.size = SZ.at(row.biome, row.size || 0).step;
    if (row.fence) pk.habitats[row.biome].fence = 1;
    if (row.name) pk.name = row.name;
    return pk;
  }
  /** Builds the raw park of a scenario (NOT sanitized: the caller loads it through sanitize). → { park, meta } */
  function buildScenario(id) {
    const sc = T.SCENARIOS.find((x) => x.id === id);
    if (!sc) return null;
    const spec = sc.spec,
      meta = { weather: {}, clock: 0 };
    const p = P.create(T.STARTER.dex, T.STARTER.pers);
    p.tickAt = Date.now();
    if (spec.parks || spec.roster)
      p.residents = p.residents.filter((r) => r.from === "starter");
    if (spec.rank) p.rep = E.RANKS[spec.rank - 1][0];
    Object.assign(p, spec.res || {});
    if (spec.balls)
      p.balls = P.Balls.clean(Object.assign(P.Balls.fresh(0), spec.balls));
    if (spec.supplies) p.supplies = P.Bag.cleanSupplies(spec.supplies);
    if (spec.mats) p.mats = P.Bag.cleanMats(spec.mats);
    if (typeof spec.items === "string")
      for (const k of Object.keys(G.ITEMS_NEEDED))
        p.items[k] = +spec.items.split(":")[1] || 1;
    else if (spec.items) Object.assign(p.items, spec.items);
    if (spec.boxBuys) p.boxBuys = spec.boxBuys;
    (spec.parks || []).forEach((row, i) => specPark(p, row, i));
    // the partner lives in the first park whatever its biome
    for (const r of p.residents) r.park = p.parks[0].id;
    p.sel = p.parks[0].id;
    if (spec.roster) addRoster(p, spec.roster.n);
    if (spec.custom) CUSTOM[spec.custom](p, meta);
    (spec.parks || []).forEach((row, i) => {
      if (row.decor) decorStress(p, p.parks[i], row.decor);
    });
    if (spec.box) fillBox(p, spec.box.fill);
    for (let i = 0; i < (spec.pending || 0); i++)
      mons.pend(p, 10 + i * 3, {
        lvl: 4 + i,
        seed: i + 1,
        park: p.parks[0].id,
      });
    P.Partner.markAll(p); // a scenario is a game already in progress: the bond tiers its residents have reached are old news (no burst of moments)
    p.settings = { moments: sc.id === "bond-lab" }; // and fast-forwarded time must not open a moment over the screen under test: only the Bond lab plays them (the Account switch turns them on)
    return { park: p, meta, raw: !!sc.raw };
  }
  /** `n` decoration objects that the real clean accepts (walkable pieces cost half a slot): the edit mode's performance test. */
  function decorStress(p, pk, n) {
    const D = P.Decor,
      C = P.DecorConfig;
    const kinds = Object.values(C.ITEMS).filter(
      (it) =>
        it.biomes.includes(pk.biome) &&
        it.solid === false &&
        it.slots <= 0.5 &&
        it.size[0] === 1 &&
        it.size[1] === 1,
    );
    const scene = D.sceneOf(pk);
    const list = [];
    let seq = (pk.dseq || 1) - 1;
    const per = {};
    const step = 1;
    for (let ty = scene.minTy; ty < scene.H && list.length < n * 3; ty += step)
      for (let tx = 0; tx < scene.W && list.length < n * 3; tx += step) {
        const it = kinds[(tx * 7 + ty * 13) % kinds.length];
        if (!it || (per[it.id] || 0) >= it.max) continue;
        per[it.id] = (per[it.id] || 0) + 1;
        list.push({
          id: "d" + ++seq,
          kind: it.id,
          x: tx,
          y: ty,
          rot: 0,
          variant: it.variants[0] || "a",
          placedAt: 1 + seq,
        });
      }
    const cleaned = D.clean(
      {
        decor: (pk.decor || []).concat(list),
        removedBase: pk.removedBase,
        dseq: seq + 1,
      },
      pk,
      E.rank(p.rep),
    );
    cleaned.decor = cleaned.decor.slice(0, n);
    Object.assign(pk, cleaned);
    return cleaned.decor.length;
  }

  const customStore = {
    read() {
      try {
        return JSON.parse(store().getItem(T.KEY_SCENARIOS)) || {};
      } catch (e) {
        return {};
      }
    },
    write(o) {
      try {
        store().setItem(T.KEY_SCENARIOS, JSON.stringify(o));
        return true;
      } catch (e) {
        return false;
      }
    },
  };
  const scenarios = {
    list: () =>
      T.SCENARIOS.map((s) => ({ id: s.id, name: s.name, text: s.text })),
    build: buildScenario,
    /** Loads a table scenario into the sandbox (through the real sanitize). → { ok, repairs } */
    apply(id) {
      const b = buildScenario(id);
      if (!b) return fail("Unknown scenario.");
      const meta = {
        weather: b.meta.weather || {},
        clock: b.meta.clock || 0,
        slot: 0,
      };
      if (b.meta.survivor) meta.survivor = b.meta.survivor; // the Link lab brings its fake Survivor save
      const r = replace(b.park, { meta });
      if (r.ok) {
        if (!meta.clock) sb.meta.clock = 0;
        persist();
      }
      return r;
    },
    custom: {
      list: () => Object.keys(customStore.read()).sort(),
      /** Saves the sandbox as a named scenario (the park only). */
      save(name) {
        const n = String(name || "")
          .trim()
          .slice(0, 40);
        if (!n) return fail("Give the scenario a name.");
        const all = customStore.read();
        all[n] = { park: clone(park()), meta: clone(sb.meta), at: realNow() };
        return customStore.write(all)
          ? ok({ name: n })
          : fail("The browser storage is full.");
      },
      load(name) {
        const s = customStore.read()[name];
        return s
          ? replace(s.park, { meta: Object.assign(freshMeta(), s.meta) })
          : fail("No such scenario.");
      },
      remove(name) {
        const all = customStore.read();
        delete all[name];
        customStore.write(all);
        return ok();
      },
    },
  };

  // ================= the API =================

  const tools = {
    fillBox: (n = "full", p = park()) => (
      fillBox(p, n),
      done(p),
      ok({ used: p.box.length })
    ),
    /** Buys Storage slots through the rule (it costs coins unless the gates are cheated). */
    buyStorage(n = 1, p = park()) {
      let bought = 0;
      for (let i = 0; i < n; i++) {
        gates.topUp(p);
        const r = P.Storage.expand(p);
        if (!r.ok) break;
        bought++;
      }
      done(p);
      return ok({ bought, total: P.Storage.capacity(p).total });
    },
    /** Every park to its largest size, for free. */
    expandAll(p = park()) {
      for (const pk of p.parks) pk.size = SZ.at(pk.biome, SZ.MAX_STEP).step;
      done(p, { scene: true });
      return ok();
    },
    importDecor(n = T.DECOR_STRESS, id, p = park()) {
      const pk = P.parkOf(p, id) || P.currentPark(p);
      const got = decorStress(p, pk, n);
      done(p, { scene: true });
      return ok({ objects: got, park: pk.id });
    },
  };

  window.G.ParkDev = {
    active: true,
    data: T,
    install,
    load,
    clock,
    weather,
    gates,
    sandbox: {
      key: T.KEY_SANDBOX,
      get save() {
        return sb.save;
      },
      get park() {
        return park();
      },
      get meta() {
        return sb.meta;
      },
      get writes() {
        return writes;
      },
      get realDB() {
        return realDB;
      },
      shim,
      persist,
      replace,
      reset,
      copyReal,
      realSaves,
      exportJson,
      importJson,
      afterChange,
      done,
    },
    res,
    parks,
    mons,
    evo,
    inspect,
    scenarios,
    tools,
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit,
  };
  // In a page (not a bare test context) the sandbox opens at once, before park-ui.js asks G.DB for its save.
  if (typeof document !== "undefined") install();
})();
