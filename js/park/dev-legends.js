/* ============ dev-legends.js — Pokemon Park DEV MODE: the Legends lab (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js): inside the `dev:begin` / `dev:end` block of dev-park.html, stripped by tools/build_park.js, and a
 * no-op without `?dev`. It adds G.ParkDev.legends, which the Tools tab of the DEV popup shows (js/ui/park-dev-ui.js, "Legends lab").
 * Everything works on the SANDBOX park and calls the same rule functions as the game (js/park/legends.js, habitats, decoration, expeditions):
 * a step is fulfilled by doing what the step asks, never by writing the result, so a rule that cannot be met is FOUND here, not hidden.
 *
 *   state()                          every trail with its steps, counters, clues, threshold and what each step still needs
 *   step(id, name)                   fulfills one step through the rules: 'gate' | 'start' | 'restore' | 'clues' | 'answer' | 'habitat'
 *   completeAll(id)                  all of them in order (the guardian moves in)       reset(id)  forget the trail (the guardian goes to Storage if it lives)
 *   setTrust(n) / forceEncounter(id) set the trust of the scene on screen / put a trail at "the guardian answers" and start its expedition at once
 *   team(parkId)                     a sensible team of three (Charmer, Scout, Healer) for the guardian trip
 *   placeShrine(id) / spawnGuardian(id)   the shrine through the edit rules / the guardian as a resident, with no steps
 *   skipCooldown()                   move the local day by one (a failed encounter answers again tomorrow)
 *   selfCheck(o)                     the tables are sound and EVERY trail can be completed from a fresh scratch park through the real rules
 */
(() => {
  if (!window.G || !G.ParkDev || !G.Park.Legends) return;
  const D = G.ParkDev,
    P = G.Park,
    L = P.Legends,
    C = P.LegendsConfig,
    H = P.Habitats,
    E = P.Economy,
    Dc = P.Decor,
    Mp = P.Map,
    St = P.Storage;
  const sbx = D.sandbox;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const STEPS = ["gate", "start", "restore", "clues", "answer", "habitat"];

  // ---------------- scratch parks ----------------

  /** A fresh game with a park of `biome`, the reputation of `rank` and plenty of coins, research and berries. → { p, pk } */
  function scratch(biome = "meadow", rank = 4) {
    const p = P.create(7, "Calm");
    p.rep = 999;
    p.coins = 99999;
    p.rp = 5000;
    p.berries = 5000;
    let pk = p.parks[0];
    if (biome !== "meadow") pk = P.unlockPark(p, biome, { seed: 5150 }).park;
    p.rep = E.RANKS[rank - 1][0];
    p.sel = pk.id;
    return { p, pk };
  }

  // ---------------- the habitat, through the rules ----------------

  /** Natives of the biome (common species of its pool) move in until the park has `n` residents of its own. */
  function natives(p, pk, n = 6) {
    const have = () => p.residents.filter((r) => r.park === pk.id).length;
    for (const e of P.WildConfig.poolOf(pk.biome).entries.filter((x) => x.tier === "common" && x.rank === 1)) {
      if (have() >= n) break;
      if (p.residents.some((r) => r.dex === e.dex) || !P.canHouse(p, e.dex, pk.id, { skipGuests: true }).ok) continue;
      P.addResident(p, e.dex, { park: pk.id, seed: e.dex, noRep: true, from: "expedition" });
    }
  }
  /** The first tile where `id` can go, scanning the map in reading order (null when none). */
  function spot(p, pk, id) {
    for (let y = 1; y < Mp.H - 1; y++) for (let x = 1; x < Mp.W - 1; x++) if (Dc.canPlace(p, pk, id, x, y, 0).ok) return [x, y];
    return null;
  }
  /** Buys and places one object through the edit rules. → true when it was placed */
  function place(p, pk, id) {
    const at = spot(p, pk, id);
    return !!at && Dc.begin(p, pk).place(id, at[0], at[1], 0).ok;
  }
  /** A well-kept habitat: the fence repaired, a full larder, clean water and natives at home. */
  function tidy(p, pk) {
    p.coins = Math.max(p.coins, 99999);
    p.berries = Math.max(p.berries, 5000);
    if (!pk.habitats[pk.biome].fence) H.repair(p, pk);
    pk.habitats[pk.biome].clean = 100;
    natives(p, pk);
  }
  const FIELD = { comfort: "comfort", care: "food", safety: "safety" };
  /** Decorates the park with the best items of its catalog until a habitat value reaches `target` (or nothing more helps). → the value reached */
  function raise(p, pk, stat, target) {
    tidy(p, pk);
    const rank = E.rank(p.rep);
    for (let i = 0; i < 80 && H.health(p, pk)[FIELD[stat]] < target; i++) {
      p.rp = Math.max(p.rp, 5000);
      const now = H.health(p, pk)[FIELD[stat]];
      let best = null;
      for (const it of Dc.catalogFor(pk.biome)) {
        if (!it.fx[stat] || it.rank > rank || Dc.countOf(pk, it.id) >= it.max || !spot(p, pk, it.id)) continue;
        const v = Dc.contribution(p, pk, [it.id])[stat];
        if (!best || v > best.v) best = { it, v };
      }
      if (!best || !place(p, pk, best.it.id)) break;
      if (H.health(p, pk)[FIELD[stat]] <= now && i > 40) break;
    }
    return H.health(p, pk)[FIELD[stat]];
  }
  /** Raises the park's land use to `n` slots with the buildings the rank allows. */
  function develop(p, pk, n) {
    for (const id of ["welcome", "berry_garden", "care_center", "nursery", "research_lab"]) {
      if (H.land(pk).used - 1 >= n) break;
      if (H.canBuild(p, pk, id).ok) H.build(p, pk, id);
    }
  }
  /** Makes room for a guardian: bigger park, else the newest other residents rest in Storage. */
  function makeRoom(p, pk, dex) {
    for (let i = 0; i < 12 && !P.canHouse(p, dex, pk.id, { skipGuests: true }).ok; i++) {
      p.coins = Math.max(p.coins, 99999);
      if (P.expand(p, pk.id).ok) continue;
      const r = p.residents.filter((x) => x.park === pk.id && !x.legend).sort((a, b) => b.at - a.at || b.id - a.id)[0];
      if (!r || !St.store(p, r.id).ok) break;
    }
  }

  // ---------------- a trip, through the finish mapping's own function ----------------

  /** Counts a trip (the same function Expedition.finish calls) for a park. `o` = { weather, stats, objectives, rescued, newSight, wild, caught, stops, how }. */
  function fakeTrip(p, pk, o = {}) {
    const exp = { park: pk.id, wild: o.wild || null, weather: "x" };
    const result = { objectives: Object.assign({ haul: false, sighting: false, landmark: false, rescue: false }, o.objectives), rescued: o.rescued || [], stats: Object.assign({ gathers: 0, cleared: 0, rests: 0 }, o.stats), caught: [] };
    return L.noteTrip(p, exp, result, { stops: o.stops != null ? o.stops : 1, how: o.how || "complete", weather: o.weather || "clear", caught: o.caught || [], newSight: !!o.newSight });
  }
  /** One trip per clue kind, until `want` kinds are found (the sources the table names). */
  const CLUE_TRIPS = {
    sighting: () => ({ objectives: { sighting: true } }),
    landmark: () => ({ objectives: { landmark: true } }),
    rescue: () => ({ rescued: [{ dex: 1 }] }),
    rare: (t) => ({ wild: { pool: [[19, "timid", 1, "rare"]], rare: null }, caught: [19] }),
    rough: () => ({ stats: { rests: 1 }, weather: "rain" }),
    haul: () => ({ objectives: { haul: true } }),
    new: () => ({ newSight: true }),
  };

  // ---------------- one step at a time ----------------

  const trailOr = (id) => L.trailOf(id);
  const stage = (p, id) => L.stageOf(p, id);

  /** Step 1: the rank, a park of the biome, and enough of its region studied (every species is seen through the Pokédex rule). */
  function gate(p, t) {
    if (!L.parkFor(p, t)) {
      const keep = p.rep;
      p.rep = 999;
      p.coins = Math.max(p.coins, 99999);
      P.unlockPark(p, t.biome, { seed: 5150 });
      p.rep = keep;
    }
    p.rep = Math.max(p.rep, E.RANKS[t.rank - 1][0]);
    const pool = [...new Set(P.WildConfig.poolOf(t.biome).entries.map((e) => e.dex))];
    for (const dex of pool) {
      if (L.gate(p, t).research.ok) break;
      P.Dex.seen(p, dex, P.Biomes.get(t.biome).region);
    }
    const g = L.gate(p, t);
    return g.ok ? ok() : fail(g.why);
  }
  /** Step 2: each objective, by doing it. */
  function restore(p, t) {
    const pk = L.parkFor(p, t);
    const st = L.rec(p, t.id);
    if (!st) return fail("Start the trail first.");
    for (const row of t.objectives) {
      const need = row.v != null ? row.v : row.n;
      switch (row.kind) {
        case "comfort":
        case "care":
        case "safety":
          raise(p, pk, row.kind, need);
          break;
        case "clean":
          tidy(p, pk);
          break;
        case "buildings":
          develop(p, pk, need);
          break;
        case "plant":
          for (let i = 0, n = 0; i < 200 && n < need; i++) {
            const id = row.kinds[i % row.kinds.length];
            p.coins = Math.max(p.coins, 99999);
            p.rp = Math.max(p.rp, 5000);
            p.berries = Math.max(p.berries, 5000);
            if (Dc.countOf(pk, id) < Dc.item(id).max && place(p, pk, id)) n++;
          }
          break;
        case "thrive":
          for (let i = 0; i < need; i++) L.onDay(p, pk, { overall: 80 });
          break;
        case "weather":
          for (let i = 0; i < need; i++) fakeTrip(p, pk, { weather: row.w });
          break;
        case "routes":
          fakeTrip(p, pk, { stats: { cleared: need } });
          break;
        case "camps":
          fakeTrip(p, pk, { stats: { rests: need } });
          break;
        case "gather":
          fakeTrip(p, pk, { stats: { gathers: need } });
          break;
        case "trips":
          for (let i = 0; i < need; i++) fakeTrip(p, pk);
          break;
        default:
          return fail(`No way to do ${row.kind}.`);
      }
    }
    L.collect(p);
    const bad = L.objectives(p, t).filter((o) => !o.done);
    return bad.length ? fail(`Still to do: ${bad.map((o) => o.title).join("; ")}`) : ok();
  }
  /** Step 3: one trip per missing clue kind (each earned by what the walk reports). */
  function clues(p, t) {
    const pk = L.parkFor(p, t);
    for (const k of C.CLUES.kinds) {
      if (L.clues(p, t).have >= C.CLUES.need) break;
      if (!L.clues(p, t).got.includes(k.id)) fakeTrip(p, pk, CLUE_TRIPS[k.id](t));
    }
    L.collect(p);
    return L.clues(p, t).have >= C.CLUES.need ? ok() : fail("The clues are not all found.");
  }
  /** A team of three for a guardian trip: a Charmer, a Scout and a Healer of the park (a species of each primary role moves in when it has none). */
  function teamFor(p, pk) {
    const team = [];
    for (const role of ["Charmer", "Scout", "Healer"]) {
      let r = p.residents.find((x) => x.park === pk.id && x.role === role && !x.legend && !team.includes(x.id));
      if (!r) {
        const e = P.Species.LIST.find((s) => P.Species.get(s.dex).roles[0] === role && !G.DEX_BY[s.dex].leg && !p.residents.some((x) => x.dex === s.dex));
        r = P.addResident(p, e.dex, { park: pk.id, seed: 7 + e.dex, noRep: true, noDuty: true, from: "expedition" });
      }
      r.stamina = P.MAX_STAMINA;
      team.push(r.id);
    }
    return team;
  }
  /** Step 4: the guardian expedition and the trust scene, played with the best card of every round; a failed scene is tried again the next day. */
  function answer(p, t, o = {}) {
    if (stage(p, t.id) >= C.STAGE.waiting) return ok({ already: true });
    const pk = L.parkFor(p, t);
    for (let tries = 0; tries < 4 && stage(p, t.id) < C.STAGE.waiting; tries++) {
      const team = teamFor(p, pk);
      p.pending = [];
      const s = P.Expedition.start(p, team, pk.id, 4242 + tries, { legend: t.id });
      if (!s.ok) return fail(s.why);
      const exp = p.expedition;
      const members = team.map((id) => ({ id, stamina: P.MAX_STAMINA }));
      L.createScene(p, exp, { wildId: 990 }, { berries: 12 }, members);
      if (o.trust != null) exp.enc.trust = o.trust;
      while (!exp.enc.over) {
        const v = L.view(p, exp);
        const r = L.choose(p, exp, v.cards.length ? v.cards[0].id : "back");
        if (!r.ok) return fail(r.msg);
      }
      const res = L.settle(p, exp);
      exp.legendRes = { trail: t.id, won: res.won };
      P.Expedition.finish(p, { outcome: "returned", trailComplete: true, team: [], resources: {}, suppliesUsed: {}, stats: { dist: 10, gathers: 1 }, clues: {}, sightings: [], caught: [], rescued: [], gathered: [], objectives: {}, reputation: 0, summary: [], legend: { met: true } });
      if (!res.won) P.Requests.clock.offsetDays++; // it answers again tomorrow
    }
    return stage(p, t.id) >= C.STAGE.waiting ? ok() : fail("The trust scene did not succeed.");
  }
  /** Step 5: the shrine through the edit rules, a healthy park and room: the guardian then moves in (Legends.collect). */
  function habitat(p, t) {
    const pk = L.parkFor(p, t);
    tidy(p, pk);
    makeRoom(p, pk, t.dex);
    p.coins = Math.max(p.coins, 99999);
    p.rp = Math.max(p.rp, 5000);
    if (!Dc.countOf(pk, C.SHRINE.idOf(t.biome)) && !place(p, pk, C.SHRINE.idOf(t.biome))) return fail("The shrine cannot be placed.");
    L.collect(p);
    return stage(p, t.id) >= C.STAGE.done ? ok() : fail(L.habitat(p, t).why || "The guardian is not here yet.");
  }

  /** Fulfills one named step on any park (the sandbox, or a scratch one). → { ok, why? } */
  function doStep(p, id, name, o) {
    const t = trailOr(id);
    if (!t) return fail("Unknown trail.");
    if (name === "gate") return gate(p, t);
    if (name === "start") {
      const r = L.start(p, id);
      return r.ok || stage(p, id) >= 1 ? ok() : r;
    }
    if (name === "restore") return restore(p, t);
    if (name === "clues") return clues(p, t);
    if (name === "answer") return answer(p, t, o);
    if (name === "habitat") return habitat(p, t);
    return fail("Unknown step.");
  }
  /** All the steps in order. → { ok, why?, step } (the step that stopped it) */
  function runAll(p, id, o) {
    for (const name of STEPS) {
      const r = doStep(p, id, name, o);
      if (!r.ok) return Object.assign({ step: name }, r);
    }
    return ok();
  }

  // ---------------- the self-check ----------------

  /**
   * The tables are sound and every trail can be COMPLETED through the real rules from a fresh scratch park: the guardian ends up a resident with
   * `legend: true`, housed without being a guest, the trail done once, the release refused, no copy anywhere. Never touches the sandbox.
   * → { ok, problems: [string], trails: [{ id, ok, problems }] }
   */
  function selfCheck(o = {}) {
    const out = { ok: true, problems: L.checkTable(), trails: [] };
    for (const t of L.trails()) {
      if (o.only && o.only !== t.id) continue;
      const bad = [];
      try {
        const { p } = scratch(t.biome, t.rank);
        const r = runAll(p, t.id);
        if (!r.ok) bad.push(`${r.step}: ${r.why}`);
        else {
          const res = p.residents.filter((x) => x.dex === t.dex);
          const copies = [...p.residents, ...p.box, ...p.pending].filter((x) => x.dex === t.dex);
          if (res.length !== 1 || !res[0].legend || res[0].from !== "legend") bad.push("the guardian is not a resident with legend: true");
          if (copies.length !== 1) bad.push(`the guardian exists ${copies.length} times`);
          if (L.stageOf(p, t.id) !== C.STAGE.done || L.doneCount(p) !== 1) bad.push("the trail is not done once");
          const pk = L.parkFor(p, t);
          if (res[0] && H.fitOf(pk, t.dex, res[0]).level === "away") bad.push("the guardian counts as a guest");
          if (!L.presence(p, pk)) bad.push("no guardian presence in the park");
          const q = P.sanitize(clone(p));
          if (!q || L.doneCount(q) !== 1 || [...q.residents, ...q.box, ...q.pending].filter((x) => x.dex === t.dex).length !== 1) bad.push("the save does not round-trip");
          if (P.Storage.store(p, res[0].id).ok && St.release(p, St.box(p).find((x) => x.dex === t.dex).id, { confirmLast: true }).ok) bad.push("the guardian could be released");
        }
      } catch (e) {
        bad.push("threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 2).join(" ") : e));
      }
      out.trails.push({ id: t.id, ok: !bad.length, problems: bad });
      for (const b of bad) out.problems.push(`${t.id}: ${b}`);
    }
    out.ok = !out.problems.length;
    return out;
  }

  // ---------------- the sandbox actions ----------------

  const park = () => sbx.park;
  const legends = {
    STEPS,
    scratch,
    fakeTrip,
    doStep,
    runAll,
    /** Every trail with what the screens show, plus the saved record. */
    state() {
      const p = park();
      const sum = L.summary(p);
      return { day: p.day, today: L.today(), offset: P.Requests.clock.offsetDays, done: sum.done, total: sum.total, cards: sum.cards.map((c) => Object.assign({}, c, { rec: L.rec(p, c.id) ? clone(L.rec(p, c.id)) : null })) };
    },
    /** Fulfills one step on the sandbox park through the rules. */
    step(id, name, o) {
      const p = park(),
        r = doStep(p, id, name, o);
      sbx.done(p);
      return r;
    },
    completeAll(id) {
      const p = park(),
        r = runAll(p, id);
      sbx.done(p);
      return r;
    },
    /** Forgets a trail (a guardian that lives rests in Storage first: nobody is deleted). */
    reset(id) {
      const p = park(),
        t = trailOr(id);
      if (!t) return fail("Unknown trail.");
      const g = p.residents.find((r) => r.dex === t.dex && r.legend);
      if (g) St.store(p, g.id);
      delete L.root(p).trails[id];
      L.root(p).done = L.doneCount(p);
      sbx.done(p);
      return ok();
    },
    /** Sets the trust of the trust scene on screen (the cards and the threshold follow). */
    setTrust(n) {
      const p = park(),
        e = p.expedition && p.expedition.enc;
      if (!e || e.kind !== "legend") return fail("There is no trust scene on screen.");
      e.trust = Math.max(0, Math.min(100, Math.floor(+n) || 0));
      sbx.done(p);
      return ok({ trust: e.trust });
    },
    /** Puts the trail at "the guardian answers" (its steps fulfilled through the rules) and starts its expedition from the park of its biome. */
    forceEncounter(id) {
      const p = park(),
        t = trailOr(id);
      if (!t) return fail("Unknown trail.");
      for (const name of ["gate", "start", "restore", "clues"]) {
        const r = doStep(p, id, name);
        if (!r.ok) return Object.assign({ step: name }, r);
      }
      const pk = L.parkFor(p, t);
      const rec = L.rec(p, id);
      rec.tryDay = 0;
      p.sel = pk.id;
      if (p.expedition) return fail("An expedition is already underway.");
      const team = teamFor(p, pk);
      p.pending = [];
      P.setTeam(p, team);
      const s = P.Expedition.start(p, team, pk.id, 777, { legend: id });
      sbx.done(p);
      return s.ok ? ok({ park: pk.id }) : s;
    },
    /** A sensible team of three (a Charmer, a Scout and a Healer of the park, moved in when it has none) set as the team of the sandbox. → { ok, ids } */
    team(parkId) {
      const p = park(),
        pk = (parkId && P.parkOf(p, parkId)) || P.currentPark(p);
      const ids = teamFor(p, pk);
      P.setTeam(p, ids);
      sbx.done(p);
      return ok({ ids, park: pk.id });
    },
    placeShrine(id) {
      const p = park(),
        t = trailOr(id),
        pk = t && L.parkFor(p, t);
      if (!pk) return fail("There is no park of that biome.");
      p.coins = Math.max(p.coins, 99999);
      p.rp = Math.max(p.rp, 5000);
      const sid = C.SHRINE.idOf(t.biome);
      if (Dc.countOf(pk, sid)) return ok({ already: true });
      const r = place(p, pk, sid);
      sbx.done(p);
      return r ? ok() : fail("The shrine cannot be placed (no room that keeps the way clear).");
    },
    /** The guardian as a resident of its park at once (Storage when there is no room): no steps, no rewards. */
    spawnGuardian(id) {
      const p = park(),
        t = trailOr(id),
        pk = t && L.parkFor(p, t);
      if (!pk) return fail("There is no park of that biome.");
      if (L.hasGuardian(p, t.dex)) return fail("The guardian is already here.");
      const rec = L.rec(p, id) || (L.root(p).trails[id] = { stage: 4, started: Date.now(), day: p.day, base: {}, clues: [], obj: {}, tryDay: 0, wait: 0, done: true });
      rec.stage = 4;
      rec.done = true;
      for (const row of t.objectives) if (rec.obj[row.kind] == null) rec.obj[row.kind] = 0;
      const room = P.canHouse(p, t.dex, pk.id, { skipGuests: true });
      if (room.ok) P.addResident(p, t.dex, { seed: 3, lvl: t.lvl, friend: C.HABITAT.friend, from: "legend", park: pk.id, noRep: true, noDuty: true, legend: true });
      else L.ensureGuardian(p, t);
      L.root(p).done = L.doneCount(p);
      sbx.done(p);
      return ok({ housed: room.ok });
    },
    /** Moves the local day forward by one (a guardian that watched you leave answers again). */
    skipCooldown() {
      P.Requests.clock.offsetDays++;
      sbx.done(park());
      return ok({ offset: P.Requests.clock.offsetDays });
    },
    selfCheck,
  };
  D.legends = legends;
})();
