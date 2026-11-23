/* ============ dev-requests.js — Pokemon Park DEV MODE: the visitor requests lab (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js): inside the `dev:begin` / `dev:end` block of dev-park.html, stripped by tools/build_park.js, and a
 * no-op without `?dev`. It adds G.ParkDev.requests, which the Tools tab of the DEV popup shows (js/ui/park-dev-ui.js, "Visitor requests lab").
 * Every action works on the SANDBOX park and calls the same rules as the game (js/park/requests.js); nothing here has a rule of its own.
 *
 *   state(parkId)             the board with every request's parameters, baseline, progress and feasibility, the reroll and reputation limits
 *   complete(i) / claim(i)    mark a request as met at once (it stays to claim) / claim it now through the real rule
 *   reroll(i)                 a new idea WITHOUT the daily limit or the price      remove(i)  drop a request (the next look fills the place)
 *   setDay(n)                 the park-day index the next draws use (`p.day`)       shiftToday(n)  move the LOCAL day by n days (rerolls, reputation cap)
 *   bump(counter, n)          count an event of the park as if it happened       resetBoard()  throw the board away; the next look makes a new one
 *   scratch(biome, rank, st)  a scratch park in one of the seven states the generator is checked in (the sandbox is never touched)
 *   generate(n, o)            n boards of a biome and rank over the states: feasibility, newness, uniqueness, determinism and the template spread
 *   selfCheck(n)              the same for all ten biomes and ranks 1 to 5
 */
(() => {
  if (!window.G || !G.ParkDev || !G.Park.Requests) return;
  const D = G.ParkDev,
    P = G.Park,
    R = P.Requests,
    C = P.RequestsConfig,
    H = P.Habitats,
    E = P.Economy;
  const sbx = D.sandbox;
  const park = () => sbx.park;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const BIOMES = ["meadow", "forest", "lake", "cave", "power", "cold", "swamp", "highland", "coast", "desert"];
  const NATIVES = {
    meadow: [19, 16, 25, 183, 52, 50, 66],
    forest: [43, 46, 10, 12, 48],
    lake: [54, 60, 183, 118, 129],
    cave: [74, 41, 50, 95, 66],
    power: [25, 81, 100, 135],
    cold: [86, 124, 220, 87],
    swamp: [43, 194, 48, 109],
    highland: [66, 74, 21, 95],
    coast: [278, 90, 98, 72],
    desert: [27, 328, 322, 50],
  };
  const STATES = ["empty", "roster", "no nursery, empty storage", "nursery and an egg", "stocked storage", "crowded", "poor"];

  const parkOf = (p, id) => (id && P.parkOf(p, id)) || P.currentPark(p);
  /** Re-reads the board and redraws: the usual end of an action. */
  const done = (p) => sbx.done(p);

  // ---------------- scratch states ----------------

  /** A scratch park of a biome at a rank in one named state, with the Welcome Center built (the same states the tests use). → { p, pk } */
  function scratch(biome, rank, state = "roster") {
    const p = P.create(7, "Calm");
    p.rep = 999;
    p.coins = 99999;
    let pk = p.parks[0];
    if (biome !== "meadow") pk = P.unlockPark(p, biome, { seed: 5150 }).park;
    H.build(p, pk, "welcome");
    const move = () => {
      for (const r of p.residents) {
        r.park = pk.id;
        r.job = null;
      }
    };
    const natives = () => {
      for (const d of NATIVES[biome]) P.addResident(p, d, { park: pk.id, seed: d });
    };
    if (state === "empty") {
      p.residents.length = 0;
      p.team = [];
    } else if (state === "roster") {
      move();
      natives();
    } else if (state === "no nursery, empty storage") {
      move();
      p.box = [];
    } else if (state === "nursery and an egg") {
      move();
      natives();
      H.build(p, pk, "nursery");
      P.Nursery.giveEgg(p, pk.id, { dex: 25 });
    } else if (state === "stocked storage") {
      move();
      for (const d of [1, 4, 7]) P.Storage.putNewcomer(p, { dex: d, lvl: 5, seed: d, from: "expedition", park: pk.id });
      p.supplies.medicine = 3;
      p.residents[0].stamina = 2;
    } else if (state === "crowded") {
      move();
      for (let d = 1; d <= 40; d++) P.addResident(p, d * 3, { park: pk.id, seed: d });
    } else if (state === "poor") {
      move();
      pk.habitats[pk.biome].clean = 0;
      p.berries = 0;
    }
    p.rep = E.RANKS[rank - 1][0];
    p.sel = pk.id;
    return { p, pk };
  }

  // ---------------- the sandbox board ----------------

  const requests = {
    BIOMES,
    STATES,
    scratch,

    /** The board of a park with everything the rules know about each request. */
    state(parkId) {
      const p = park(),
        pk = parkOf(p, parkId);
      const sum = R.summary(p, pk);
      const b = R.board(pk);
      const now = Date.now();
      return {
        parkId: pk.id,
        park: pk.name,
        biome: pk.biome,
        rank: E.rank(p.rep),
        day: p.day,
        today: R.dayIndex(now),
        offset: R.clock.offsetDays,
        locked: sum.locked,
        why: sum.why,
        size: sum.size,
        done: sum.done,
        rep: sum.rep,
        reroll: R.rerollInfo(p, pk, now),
        cnt: b ? clone(b.cnt) : {},
        gen: b ? b.gen : 0,
        slots: sum.slots.map((s) => {
          const req = b.slots[s.i];
          return Object.assign({}, s, {
            params: clone(req.params),
            base: clone(req.base),
            rk: req.rk,
            seed: req.seed,
            latched: !!req.done,
            feasible: R.feasible(p, pk, req),
          });
        }),
      };
    },

    /** Marks a request as met (it stays ready to claim). */
    complete(i, parkId) {
      const p = park(),
        pk = parkOf(p, parkId),
        b = R.board(pk);
      if (!b || !b.slots[i]) return fail("There is no request there.");
      b.slots[i].done = 1;
      done(p);
      return ok({ i });
    },
    /** Claims a request through the real rule (it must be met). */
    claim(i, parkId) {
      const p = park(),
        pk = parkOf(p, parkId);
      const r = R.claim(p, pk, i);
      if (r.ok) done(p);
      return r;
    },
    /** A new idea without the limit or the price. */
    reroll(i, parkId) {
      const p = park(),
        pk = parkOf(p, parkId),
        b = R.board(pk);
      if (!b) return fail("There is no board here.");
      b.rerolls = { day: 0, n: 0 };
      const r = R.reroll(p, pk, i);
      b.rerolls = { day: 0, n: 0 };
      if (r.ok) done(p);
      return r;
    },
    remove(i, parkId) {
      const p = park(),
        pk = parkOf(p, parkId),
        b = R.board(pk);
      if (!b || !b.slots[i]) return fail("There is no request there.");
      b.slots.splice(i, 1);
      done(p);
      return ok();
    },
    /** Sets the park-day index the next draws use. */
    setDay(n) {
      const p = park();
      p.day = Math.max(0, Math.min(1e9, Math.floor(+n) || 0));
      done(p);
      return ok({ day: p.day });
    },
    /** Moves the LOCAL day by whole days (the daily reroll and the daily reputation cap follow). */
    shiftToday(n) {
      R.clock.offsetDays = Math.max(-3650, Math.min(3650, R.clock.offsetDays + Math.floor(+n || 0)));
      done(park());
      return ok({ offset: R.clock.offsetDays });
    },
    resetToday() {
      R.clock.offsetDays = 0;
      done(park());
      return ok({ offset: 0 });
    },
    /** Counts an event of the park (a hatch, a trip...) as if it had happened. */
    bump(counter, n = 1, parkId) {
      const p = park(),
        pk = parkOf(p, parkId);
      if (!C.COUNTERS.includes(counter)) return fail("Unknown counter.");
      if (!R.board(pk)) return fail("There is no board here.");
      R.note(p, pk.id, counter, Math.max(1, Math.floor(+n) || 1));
      done(p);
      return ok({ cnt: clone(R.board(pk).cnt) });
    },
    /** Throws the board away; the next look (the redraw below) makes a new one from the same park seed and the park day. */
    resetBoard(parkId) {
      const p = park(),
        pk = parkOf(p, parkId);
      delete pk.board;
      done(p);
      return ok({ made: !!pk.board });
    },
    /** Builds the Welcome Center on the park (free, as the sandbox does) so a board exists. */
    welcome(parkId) {
      const p = park(),
        pk = parkOf(p, parkId);
      if (!pk.buildings.includes("welcome")) pk.buildings.push("welcome");
      done(p);
      return ok({ board: !!pk.board });
    },

    // ---------------- the generator over many boards ----------------

    /**
     * `n` boards of one biome and rank, over the seven states of `scratch`: every request is checked for feasibility, for not being met at
     * its start, for liveness and for a text; every board for unique templates and for determinism (the same draw twice). Seeds and park days
     * differ from board to board. → { boards, requests, empty, bad: [reason], spread: { template: n }, kinds: { 'trip:sight': n }, perState }
     */
    generate(n = 1000, o = {}) {
      const biome = o.biome || "meadow",
        rank = Math.max(1, Math.min(5, o.rank || 3));
      const states = STATES.map((name) => ({ name, st: scratch(biome, rank, name) }));
      const out = { biome, rank, boards: 0, requests: 0, empty: 0, bad: [], spread: {}, kinds: {}, perState: {}, sizes: {}, tiers: { 1: 0, 2: 0, 3: 0 } };
      const bad = (why) => out.bad.length < 20 && out.bad.push(why);
      for (let i = 0; i < n; i++) {
        const { name, st } = states[i % states.length];
        const { p, pk } = st;
        pk.seed = 1 + ((i * 7919 + 13) % 2147483000);
        p.day = i;
        const b1 = R.makeBoard(p, pk, { day: i }),
          b2 = R.makeBoard(p, pk, { day: i });
        out.boards++;
        out.sizes[b1.length] = (out.sizes[b1.length] || 0) + 1;
        if (!b1.length) out.empty++;
        if (JSON.stringify(b1) !== JSON.stringify(b2)) bad(`board ${i} (${name}) is not deterministic`);
        const ids = b1.map((s) => s.tpl);
        if (new Set(ids).size !== ids.length) bad(`board ${i} (${name}) repeats a template: ${ids.join(",")}`);
        if (b1.length > C.BOARD_SIZE[rank - 1]) bad(`board ${i} (${name}) is bigger than its table size`);
        for (const req of b1) {
          const tag = `${req.tpl} ${JSON.stringify(req.params)} (${name}, board ${i})`;
          out.requests++;
          out.spread[req.tpl] = (out.spread[req.tpl] || 0) + 1;
          const kind = req.params.kind ? `${req.tpl}:${req.params.kind}` : req.tpl;
          out.kinds[kind] = (out.kinds[kind] || 0) + 1;
          out.perState[name] = (out.perState[name] || 0) + 1;
          out.tiers[R.tierOf(req)]++;
          if (!R.feasible(p, pk, req)) bad("not feasible: " + tag);
          if (R.freeAtStart(p, pk, req)) bad("already met when made: " + tag);
          if (!R.LOGIC[req.tpl].alive(R.context(p, pk), req)) bad("not alive: " + tag);
          const d = R.describe(p, pk, req);
          if (!d.title || /undefined|NaN|\[object/.test(d.title + d.detail)) bad("text: " + tag);
        }
      }
      out.ok = out.bad.length === 0;
      return out;
    },

    /** The generator over all ten biomes and ranks 1 to 5 (`n` boards each). → { ok, cells, boards, requests, bad, spread } */
    selfCheck(n = 70) {
      const out = { ok: true, cells: 0, boards: 0, requests: 0, empty: 0, bad: [], spread: {} };
      for (const biome of BIOMES)
        for (let rank = 1; rank <= 5; rank++) {
          const g = requests.generate(n, { biome, rank });
          out.cells++;
          out.boards += g.boards;
          out.requests += g.requests;
          out.empty += g.empty;
          for (const [k, v] of Object.entries(g.spread)) out.spread[k] = (out.spread[k] || 0) + v;
          for (const b of g.bad) out.bad.length < 30 && out.bad.push(`${biome} rank ${rank}: ${b}`);
        }
      out.ok = out.bad.length === 0 && C.TEMPLATES.every((t) => out.spread[t.id] > 0);
      out.missing = C.TEMPLATES.filter((t) => !out.spread[t.id]).map((t) => t.id);
      return out;
    },
  };
  D.requests = requests;
})();
