/* ============ expedition.js — Pokemon Park: the expedition record and what it brings home ============
 * An expedition is played as the real-time walk of js/explore/ (design doc 5.6): explore-host.js builds the
 * scene, the encounters use catch.js. THIS file owns the park's side of it, as pure rules over the park state:
 *
 *   start()     leaves from ONE park with a team of three and writes the record (seed, region, weather of the day
 *               and the packed supplies are fixed here: reloading the page cannot re-roll anything)
 *   finish()    maps the walk's result into the park: stamina, resources, supplies used, catches, rescues, clues,
 *               sightings, reputation and the evolution feeds. Nothing is ever lost: see "never lost" below.
 *   sanitize()  validates the record read from a save (the saved walk is a size-capped, shape-checked blob;
 *               anything unreadable is dropped and the team simply comes home) and converts an expedition of the
 *               old five-node version into a safe "returned" one.
 *
 * Record (version 1):
 *   { v, seed, park, region, weather, team:[residentId x3], at,
 *     wild: null | { v, hour, rank, weather, pool:[[dex, temper, w, tier]], rare:[dex, tier] | null },  the trip's wild Pokémon, chosen
 *                                      at departure (wild.js): the walk is built from THIS, never from the tables of today
 *     pack:{ berries, balls, tiers, supplies },  what was packed from the shared stock (it is only charged when the trip ends);
 *                                      `balls` is the total the walk knows, `tiers` = { poke, great, ultra, master } (balls.js);
 *                                      `supplies` = the extra { medicine, bait, tools } packed on top of the free field kit (bag.js)
 *     ballsUsed: { poke, great, ultra, master },      balls thrown so far in finished scenes (the finish charges these tiers)
 *     run:  null | <G.Explore session.serialize()>,   the saved walk (null before its first save)
 *     enc:  null | <catch.js scene>,  the encounter being played, with its own bag and stamina
 *     caught: null | { dex, lvl, method },            set by catch.js for the encounter being played
 *     legend: { trail, dex }  (only a GUARDIAN trip: legends.js) the trail whose guardian this trip goes to answer: the walk places it (rules.legend)
 *                                      and the scene of `enc` is then a trust scene (enc.kind 'legend'), not a catch;  legendRes: { trail, won } once it was played
 *     loot: { rp, items:{ itemId: n }, berries, xp, kos:[dex] } }   research of failed tries and evolution finds; what knock
 *                                      outs paid (berries, experience per member) and which species they were (catch-config.js KO)
 *
 * Never lost: a Pokémon is never removed by an expedition; whoever is won comes home to the park it left from
 * (or waits in p.pending when that park has no room / the species rules say no); when even the waiting list is full it goes
 * to Storage if that has room, and a release happens only when Storage is full too (the last resort; it pays research). A corrupt
 * record sends the team home untouched.
 */
G.Park = G.Park || {};
G.Park.Expedition = (() => {
  const S = () => G.Park.Species;
  const P = () => G.Park;
  const E = () => G.Park.Economy;
  const EC = () => G.Park.EvoConfig;
  const B = () => G.Park.Balls;
  const CC = () => G.Park.CatchConfig;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) =>
    Number.isFinite(+v) ? clamp(+v, 0, max) : d;
  const int = (v, max = 1e6) => Math.floor(num(v, 0, max));

  const RECORD_VERSION = 1;
  const MIN_STAMINA = 3; // a team member needs this much to depart
  // What the park packs: from the shared stock, at most this many (the walk's HUD keeps count).
  // Balls are packed per tier (balls.js PACK: the same total, and a limit per tier).
  const PACK = { berries: 12, balls: G.Park.Balls.PACK.total };
  // The park's field kit: free on every trip, whatever is left of it is not kept. More medicine, bait and tools can be
  // packed from the stock the Bag manages (bag.js, at most BagConfig.SUPPLIES[k].packMax of each), and only what the
  // walk uses of those is spent.
  const FIELD_KIT = { medicine: 1, bait: 1, tools: 1 };
  const Bg = () => G.Park.Bag;
  // Herbs, ore and wood are STOCKED (the Bag's Materials, up to their cap); what a trip brings beyond the cap is sold at
  // the gate, coins per unit = the conversion rate of bag-config.js, so nothing is wasted.
  const SELL = Object.fromEntries(
    Object.entries(G.Park.BagConfig.MATERIALS).map(([k, d]) => [k, d.rate]),
  );
  const RESCUE_BOND = 3; // friendship each team member gains from a rescue
  const MAX_RUN_JSON = 120000; // characters of a saved walk (a real one is 10-25k)
  const OUTCOMES = {
    returned: "complete",
    retreated: "retreat",
    exhausted: "exhausted",
  };
  const SCENE_OVER = [
    null,
    "caught",
    "fled",
    "left",
    "calmed",
    "observed",
    "knocked",
  ];

  /** The region of an expedition (set by its park's biome when it departs). */
  const regionOf = (exp) =>
    G.Park.Biomes.REGIONS[exp.region] || G.Park.Biomes.region("meadow");

  /** Residents currently away on an expedition (they leave the park scene until it ends). */
  const awayIds = (p) => (p.expedition ? p.expedition.team : []);

  // A message for the player about an expedition that was wrapped up on load (legacy or unreadable): shown once.
  let lastNotice = "";

  // ---------------- lifecycle ----------------

  /** Departure check for the Team Builder. → { ok, why? } */
  function canStart(p, ids, parkId) {
    if (p.expedition)
      return { ok: false, why: "An expedition is already underway." };
    if (p.pending.length)
      return {
        ok: false,
        why: `${S().name(p.pending[0].dex)} is waiting for a home: place it in a park or send it to Storage first.`,
      };
    if (!ids || ids.length !== 3)
      return { ok: false, why: "Pick exactly three Pokémon." };
    const rs = ids.map((id) => P().find(p, id));
    if (rs.some((r) => !r))
      return { ok: false, why: "Unknown Pokémon in the team." };
    const pk = P().parkOf(p, parkId);
    if (!pk)
      return { ok: false, why: "Choose the park the expedition leaves from." };
    const guard = rs.find((r) => r.legend);
    if (guard) return { ok: false, why: `${P().nameOf(guard)} guards ${pk.name} and does not leave on expeditions.` }; // a guardian stays in its park (legends.js)
    const elsewhere = rs.find((r) => r.park !== pk.id);
    if (elsewhere) {
      const home = P().parkOf(p, elsewhere.park);
      return {
        ok: false,
        why: `${P().nameOf(elsewhere)} lives in ${home.name}. An expedition leaves from one park: move it to ${pk.name} first.`,
      };
    }
    const tired = rs.find((r) => r.stamina < MIN_STAMINA);
    if (tired)
      return {
        ok: false,
        why: `${P().nameOf(tired)} is too tired (needs ${MIN_STAMINA} stamina).`,
      };
    return { ok: true };
  }

  /**
   * Departs from a park. `seed` is only given by tests; the real one is random and saved. `o.balls` = the balls the
   * player chose to pack per tier ({ poke, great, ultra, master }); it is cut down to what the park holds and to the
   * pack limits (balls.js). Without it the cheapest balls are packed, never a Master Ball. `o.supplies` = the extra
   * medicine, bait and tools to pack ({ medicine, bait, tools }), cut down to the stock and to packMax (bag.js).
   */
  /** May a RARE LEAD trip leave now (rank 4, GoalsConfig.LEAD)? → { ok, why? } */
  function canLead(p) {
    const L = G.Park.GoalsConfig.LEAD;
    if (G.Park.Economy.rank(p.rep) < L.minRank)
      return { ok: false, why: `Rare leads open at reputation rank ${L.minRank} (${G.Park.Economy.rankName(L.minRank)}).` };
    return { ok: true };
  }

  function start(p, ids, parkId, seed, o = {}) {
    const ok = canStart(p, ids, parkId);
    if (!ok.ok) return ok;
    const pk = P().parkOf(p, parkId);
    // A rare lead trip (`o.lead`): a trail built around one rare Pokémon (wild.js); never together with a guardian trip.
    if (o.lead) {
      const c = canLead(p);
      if (!c.ok) return c;
      if (o.legend) return { ok: false, why: "A guardian trip is its own trail: choose one or the other." };
    }
    // A guardian trip (`o.legend` = a trail id): only when that trail's guardian can be answered from this park now (legends.js canAnswer).
    let legend = null;
    if (o.legend) {
      const c = P().Legends.canAnswer(p, o.legend, parkId);
      if (!c.ok) return c;
      legend = { trail: o.legend, dex: P().Legends.trailOf(o.legend).dex };
    }
    const tiers = B().cleanPack(o.balls || B().defaultPack(p), B().stock(p));
    const weather = G.Park.Biomes.weatherNow(pk.biome, pk.seed);
    seed = seed || P().newSeed();
    p.expedition = {
      v: RECORD_VERSION,
      seed,
      park: pk.id,
      region: G.Park.Biomes.get(pk.biome).region,
      // The weather of the day is fixed at departure (the same 10-minute slot rule as the park's own weather).
      weather: weather.id,
      // The wild Pokémon of the trip: chosen once from the biome's pools by rank, weather, clock hour and seed (wild.js).
      wild: G.Park.Wild.forDeparture(p, pk, weather.id, seed, Date.now(), { lead: !!o.lead }),
      team: ids.slice(),
      at: Date.now(),
      pack: {
        berries: Math.min(PACK.berries, Math.floor(p.berries)),
        balls: B().sum(tiers),
        tiers,
        supplies: Bg().cleanPack(o.supplies || Bg().emptyPack(), Bg().supplies(p)),
      },
      ballsUsed: B().fresh(0),
      run: null,
      enc: null,
      caught: null,
      loot: { rp: 0, items: {}, berries: 0, xp: 0, kos: [] },
      ...(legend ? { legend } : {}),
    };
    p.team = ids.slice();
    return { ok: true };
  }

  /** Stops the walk made (gathers, routes opened, rests, encounters): the evolution's "nodes" of the trip. */
  const stopsOf = (r) => {
    const s = (r && r.stats) || {};
    return (
      int(s.gathers, 999) +
      int(s.cleared, 999) +
      int(s.rests, 999) +
      int(s.encounters, 999)
    );
  };

  /** Does the trip's record carry this species as its shiny? (the park only believes a shiny that it rolled at departure) */
  const isShinyOf = (exp, dex) => !!(exp.wild && exp.wild.shiny && exp.wild.shiny[0] === dex && G.Park.Shiny.eligible(dex));

  /**
   * A new arrival: research for the discovery, reputation, and a home in `park`, or a place on the waiting list. When even the
   * waiting list is full it goes to STORAGE if that has room (the player keeps it, and the report says why), and only when Storage
   * is full too is it released for research, as the last resort. → { resident, waiting, stored, why, released }
   */
  function welcome(p, c, park, seed) {
    const e = E();
    const shiny = !!c.shiny; // a shiny is never released, whatever is full (it may take an extra place of the waiting list)
    e.add(p, "rp", 5); // a new species discovered
    e.add(p, "rep", e.REP.catch);
    if (P().Goals) P().Goals.note(p, "catch"); // a park goal that asks for a wild Pokémon won
    P().Dex.caught(p, c.dex, Date.now(), (P().Biomes.get(park.biome) || {}).region);
    if (shiny) G.Park.Shiny.caught(p, c.dex, "wild"); // the Pokédex record, the counter, the titles
    const room = P().canHouse(p, c.dex, park.id);
    if (room.ok && p.residents.length < P().MAX_RESIDENTS) {
      const resident = P().addResident(p, c.dex, {
        seed,
        lvl: c.lvl,
        from: "expedition",
        friend: 30,
        park: park.id,
        shiny,
      });
      return { resident, waiting: null, stored: null, why: "", released: false };
    }
    const why = room.ok ? "The parks are at the resident limit." : room.why;
    if (p.pending.length >= P().MAX_PENDING) {
      const St = P().Storage,
        box = St.capacity(p);
      if (box.free > 0) {
        // Storage has room: the newcomer is kept there (a full record, off duty), to be sent to a park when there is space.
        const kept = St.putNewcomer(p, { dex: c.dex, lvl: c.lvl, seed, from: "expedition", park: park.id, shiny });
        return {
          resident: null,
          waiting: null,
          stored: kept,
          why: `${why} The waiting list is full, so it went to Storage (${box.used + 1}/${box.total} slots used). Send it to a park from Storage when there is room.`,
          released: false,
        };
      }
      if (shiny && p.pending.length < P().MAX_PENDING + P().SHINY_PENDING) {
        // Everything is full, but a shiny is never released: it waits in one of the extra places of the list.
        const w = { id: p.nextId++, dex: c.dex, lvl: c.lvl, seed, from: "expedition", park: park.id, shiny: true };
        p.pending.push(w);
        return { resident: null, waiting: w, stored: null, why, released: false };
      }
      // Waiting list and Storage are both full: the last resort is a conservation release, paid as when the player lets a
      // stored Pokémon go (park.js releaseReward).
      const rw = P().payRelease(
        p,
        { dex: c.dex, lvl: c.lvl, friend: 0 },
        { parkId: park.id },
      );
      return {
        resident: null,
        waiting: null,
        stored: null,
        why: `${why} The waiting list and Storage are both full, so it went back to the wild (+${rw.rp} research).`,
        released: true,
      };
    }
    const waiting = {
      id: p.nextId++,
      dex: c.dex,
      lvl: c.lvl,
      seed,
      from: "expedition",
      park: park.id,
      ...(shiny ? { shiny: true } : {}),
    };
    p.pending.push(waiting);
    return { resident: null, waiting, stored: null, why, released: false };
  }

  /**
   * Brings the walk's result home. `result` is what G.Explore passes to onFinish. Maps it into the park and
   * ends the expedition. → the report { how, evoHow, park, summary, got, caught, waiting, stored, released, rescued,
   * items, earned, rep } or null when no expedition is underway.
   */
  function finish(p, result) {
    const exp = p.expedition;
    if (!exp || !result) return null;
    const ev = P().Evolution,
      e = E();
    const evoHow = OUTCOMES[result.outcome] || "retreat";
    const stops = stopsOf(result);
    const how = evoHow === "complete" && stops < 1 ? "retreat" : evoHow; // walking out the start gate untouched is no trip
    const park = P().parkOf(p, exp.park) || p.parks[0];
    const team = exp.team.map((id) => P().find(p, id)).filter(Boolean);

    // 1. Evolution items come from the resource sites that were gathered (seeded per site: a reload cannot re-roll).
    const F = EC().FIND;
    const sites = (Array.isArray(result.gathered) ? result.gathered : []).slice(
      0,
      80,
    );
    let found = 0;
    for (const g of sites) {
      if (found >= F.maxPerRun) break;
      const at = {
        seed: exp.seed,
        node: int(g && g.id, 9999),
        team: exp.team,
        region: exp.region,
        loot: exp.loot,
      };
      if (ev.findItem(p, at, !F.quickSites.includes(g && g.kind))) found++;
    }

    // 2. Resources into the shared stock; supplies used out of it (one clamped step, so found balls cover used ones).
    const res = result.resources || {};
    const used = result.suppliesUsed || {};
    const got = {
      berries: int(res.berries),
      coins: int(res.coins),
      rp: int(res.rp) + int(exp.loot.rp),
      balls: int(res.balls),
      sold: 0, // coins of the materials that did not fit in the Bag (sold at the gate)
      mats: { herbs: 0, ore: 0, wood: 0 }, // herbs, ore and wood that went into the Bag
      supplies: { medicine: 0, bait: 0, tools: 0 }, // packed supplies the walk used up
    };
    got.berries += int(exp.loot.berries, 999); // what knock outs paid
    for (const k of Object.keys(SELL)) {
      const n = int(res[k]),
        kept = Bg().add(p, k, n);
      got.mats[k] = kept;
      got.sold += (n - kept) * SELL[k];
    }
    // Packed supplies: the free field kit covers the first uses; the rest comes out of what was packed, never more.
    got.supplies = Bg().spentOf(used, exp.pack.supplies, FIELD_KIT);
    for (const k of Object.keys(got.supplies)) Bg().add(p, k, -got.supplies[k]);
    e.add(p, "berries", got.berries - int(used.berries, 999));
    // Balls: found ones are Poké Balls (a few Great), thrown ones are charged to the tier that was thrown.
    const thrown = B().usedTiers(exp, used.balls),
      foundBalls = B().foundTiers(exp.seed, got.balls);
    got.ballTiers = foundBalls;
    for (const t of B().TIERS) B().add(p, t, foundBalls[t] - thrown[t]);
    e.add(p, "coins", got.coins + got.sold);
    e.add(p, "rp", got.rp);

    // 3. Stamina: what the walk left each member with (the park did not regenerate it while they were away).
    const tripRest = P().Staff ? P().Staff.effect(p, "tripRest") : 0;
    for (const t of Array.isArray(result.team) ? result.team : []) {
      const r = P().find(p, t && t.id);
      if (r && exp.team.includes(r.id)) {
        let st = clamp(num(t.staminaLeft, r.stamina), 0, P().MAX_STAMINA);
        if (tripRest > 0 && evoHow !== "exhausted") st = Math.min(P().MAX_STAMINA, st + tripRest);
        r.stamina = Math.round(st * 10) / 10;
      }
    }

    // 4. Clues (added: the park remembers past trips) and sightings. (New species sighted count for the Shiny Sign, below.)
    const newSightings = [...new Set(Array.isArray(result.sightings) ? result.sightings : [])].filter((d) => S().has(+d) && !p.seen[d]).length;
    for (const d of Object.keys(result.clues || {}))
      if (S().has(+d)) {
        const clueCap = 3 + (P().Seasons ? P().Seasons.clueCapBonus(p, d) : 0);
        p.clues[d] = Math.min(clueCap, int(p.clues[d], 3) + int(result.clues[d], 3));
      }
    for (const d of Array.isArray(result.sightings) ? result.sightings : [])
      if (S().has(+d)) P().Dex.seen(p, +d, exp.region);

    // 5. Whoever was won: into the park the trip left from, or waiting, never lost.
    const arrivals = [],
      waiting = [],
      stored = [],
      released = [];
    let shinyArrival = null; // the shiny of the trip, once it joined: { dex, name } (at most one per trip)
    (Array.isArray(result.caught) ? result.caught : [])
      .slice(0, 40)
      .forEach((c, i) => {
        if (!c || !S().has(+c.dex)) return;
        p.stats.catches++;
        const seed = 1 + ((exp.seed + 7919 * (i + 1)) % 2147483645);
        // A shiny is only believed when this trip's record carries exactly that species as its shiny (the walk's flag alone is not enough).
        const sh = !!c.shiny && !shinyArrival && isShinyOf(exp, +c.dex);
        const w = welcome(
          p,
          { dex: +c.dex, lvl: int(c.lvl, 100) || 3, shiny: sh },
          park,
          seed,
        );
        if (sh) shinyArrival = { dex: +c.dex, name: S().name(+c.dex), where: w.resident ? "park" : w.waiting ? "waiting" : "storage" };
        if (w.resident) arrivals.push(w.resident);
        else if (w.waiting) waiting.push({ w: w.waiting, why: w.why });
        else if (w.stored) stored.push({ dex: +c.dex, name: w.stored.name, why: w.why, ...(sh ? { shiny: true } : {}) });
        else released.push({ dex: +c.dex, why: w.why });
      });

    // 6. Rescues: a bond with the whole team and a line in each member's history.
    const rescued = (Array.isArray(result.rescued) ? result.rescued : [])
      .filter((x) => x && S().has(+x.dex))
      .slice(0, 4);
    for (const x of rescued) {
      P().Dex.seen(p, +x.dex, exp.region);
      for (const r of team) {
        r.friend = Math.min(100, r.friend + P().Traits.bond(r, RESCUE_BOND));
        r.hist = r.hist
          .concat({
            at: Date.now(),
            k: "rescue",
            from: 0,
            to: +x.dex,
            lvl: r.lvl,
            park: r.park,
          })
          .slice(-24);
      }
    }

    // 6b. A mystery egg from a rescue or a cache (nursery.js; only for a park with a Nursery, seeded by the trip, off when
    //     BreedingConfig.SOURCES.enabled is false): into a free slot, else turned into research with a line in the report.
    const egg = P().Nursery.fromTrip(p, {
      seed: exp.seed,
      park: exp.park,
      rescued: rescued.length,
      caches: sites.filter((g) => g && g.kind === "cache").length,
    });

    // 7. Reputation. The walk's number is only a hint: the trail bonus is the park's own "expedition" point, and
    //    catches and residents are the park's own too, so only the optional objectives are taken from the hint.
    const trailHint =
      result.objectives && result.objectives.haul ? C_TRAIL_REP() : 0;
    const extra = Math.max(0, num(result.reputation, 0, 50) - trailHint);
    const rep = (result.trailComplete ? e.REP.expedition : 0) + extra;
    e.add(p, "rep", rep);

    // 7b. Knock outs: the species counters (they pay less each time) and the experience they paid every team member.
    const kos = (Array.isArray(exp.loot.kos) ? exp.loot.kos : [])
      .filter((d) => S().has(+d))
      .slice(0, CC().KO.maxPerTrip);
    p.ko = p.ko || {};
    for (const d of kos)
      p.ko[d] = Math.min(CC().KO.cap, int(p.ko[d], CC().KO.cap) + 1);
    if (int(exp.loot.xp, 999))
      for (const r of team) P().gainXp(r, int(exp.loot.xp, 999));

    // 8. Evolution: items, experience, friendship, steps (4 per tile walked by the lead) and party achievements.
    ev.collectItems(p, exp.loot.items);
    const steps = Math.round(
      num(result.stats && result.stats.dist, 0, 1e5) * EC().COUNT.stepsPerTile,
    );
    const earned = ev.onExpeditionEnd(p, {
      team: exp.team,
      how,
      node: stops,
      steps,
      region: exp.region,
    });

    // 9. The Shiny Sign: a trip that made a stop adds its points (a shiny trip resets it: the shiny appeared; a seen shiny that was lost
    //    gives a small consolation). A trip with no stop counts for nothing.
    const sign = G.Park.Shiny.afterTrip(p, {
      counts: stops >= 1,
      how: evoHow,
      sightings: newSightings,
      rare: !!(result.objectives && result.objectives.sighting),
      caught: arrivals.length + waiting.length + stored.length,
      hadShiny: !!(exp.wild && exp.wild.shiny),
      shinySeen: !!(result.shiny && result.shiny.seen),
      shinyCaught: !!shinyArrival,
      sightMul: P().Research ? P().Research.effect(p, "shinySight") : 1, // research: tracking (each new sighting counts double; 1 = none)
    });

    // 9a. A rare lead trip: finding its rare Pokémon pays a little research and reputation and one more clue, at most twice a local day.
    let lead = null;
    if (exp.wild && exp.wild.lead && exp.wild.rare && P().Goals) {
      const found = !!(result.objectives && result.objectives.sighting);
      const dex = exp.wild.rare[0];
      lead = { dex, found, paid: false, left: P().Goals.leadToday(p).left };
      if (found) {
        const r = P().Goals.payLead(p);
        lead.paid = r.paid;
        lead.left = r.left;
        if (r.paid) {
          lead.reward = r.reward;
          p.clues[dex] = Math.min(3, int(p.clues[dex], 3) + r.reward.clue);
        }
      }
    }

    // 9b. The legend trails (legends.js): the trip's counters and the clues the walk earned, for the started trails of this park's biome.
    let legend = null;
    if (P().Legends) {
      const L = P().Legends,
        got = L.noteTrip(p, exp, result, {
          stops,
          how: evoHow,
          weather: P().ExploreHost ? P().ExploreHost.weatherFor(exp.weather) : exp.weather,
          caught: (Array.isArray(result.caught) ? result.caught : []).map((c) => +(c && c.dex)),
          newSight: newSightings > 0,
        });
      if (got.clues.length || exp.legend || (result.legend && result.legend.met))
        legend = {
          clues: got.clues.map((c) => ({ trail: c.trail, kind: c.kind })),
          trail: exp.legend ? exp.legend.trail : "",
          met: !!(result.legend && result.legend.met),
          won: !!(exp.legendRes && exp.legendRes.won),
        };
    }

    p.stats.expeditions++;
    p.flags.first_expedition = 1;
    if (P().Requests) {
      // The visitor requests count a trip made from the park (any outcome but exhaustion, with at least one stop), its rescues and its sightings.
      const R = P().Requests;
      if (evoHow !== "exhausted" && stops >= 1) R.note(p, exp.park, "trip");
      R.note(p, exp.park, "rescue", rescued.length);
      R.note(p, exp.park, "sight", new Set((Array.isArray(result.sightings) ? result.sightings : []).filter((d) => S().has(+d))).size);
    }
    if (P().Seasons && evoHow !== "exhausted" && stops >= 1) P().Seasons.note(p, "trip");
    if (P().Goals) {
      // The park goals count the same trip (any outcome but exhaustion, with at least one stop) and the resource sites it gathered.
      if (evoHow !== "exhausted" && stops >= 1) P().Goals.note(p, "trip");
      P().Goals.note(p, "gather", sites.length);
    }
    const items = Object.assign({}, exp.loot.items);
    // The partner (or the leader) says how the trip felt, and a rescue is remarked on (talk.js: lines for the screens, nothing for the rules).
    if (P().Talk) {
      const T = P().Talk;
      T.returned(p, exp, how);
      if (rescued.length) T.note(p, "rescue", T.speakerOf(p, exp));
    }
    p.expedition = null;
    return {
      how: result.outcome,
      evoHow: how,
      park,
      summary: (Array.isArray(result.summary) ? result.summary : [])
        .map(String)
        .slice(0, 12),
      got,
      caught: arrivals,
      waiting,
      stored,
      released,
      rescued,
      items,
      earned,
      knockouts: kos.length,
      shiny: shinyArrival, // null, or { dex, name, where } of the shiny that joined
      shinyLost: !!(exp.wild && exp.wild.shiny && !shinyArrival && result.shiny && result.shiny.seen), // a shiny that was seen and got away
      sign, // the Shiny Sign after this trip (shiny.js afterTrip)
      egg, // null, or { kind: 'egg' | 'swap', line } (a mystery egg from the trip: see nursery.js fromTrip)
      lead, // null, or { dex, found, paid, left, reward? } (a rare lead trip: the rare Pokémon it was built around, and what finding it paid)
      legend, // null, or { clues: [{ trail, kind }], trail, met, won } (the legend trails: new clues, and the guardian's answer when this trip went to it)
      rep: Math.round(rep * 100) / 100,
    };
  }

  /**
   * A catch scene that ended is settled into the record: the balls it threw, tier by tier, so the finish charges the
   * right ones (the walk is told the total). Called once per scene, by the host, together with resolveEncounter.
   */
  function settleScene(exp, enc) {
    const used = exp.ballsUsed || (exp.ballsUsed = B().fresh(0));
    for (const t of B().TIERS)
      used[t] = Math.min(
        999,
        int(used[t], 999) + int(enc.usedBalls && enc.usedBalls[t], 999),
      );
  }
  const C_TRAIL_REP = () =>
    G.Explore && G.Explore.Config ? G.Explore.Config.REWARD.trail.rep : 1;

  // ---------------- validation of what a save holds ----------------

  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const fin = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
  const intList = (v, max) =>
    Array.isArray(v) &&
    v.length <= max &&
    v.every((x) => Number.isInteger(x) && x >= 0 && x < 1e6);

  /**
   * Is the saved walk safe to resume? The shape and every size are checked here; the host additionally resumes
   * it inside a try/catch and drops it if that throws. The walk's rules are never read from the save (the host
   * rebuilds them from the region), and the map is regenerated from the seed. → the blob or null.
   */
  function cleanRun(r, out, p) {
    const X = G.Explore;
    if (!isObj(r)) return null;
    try {
      if (JSON.stringify(r).length > MAX_RUN_JSON) return null;
    } catch (err) {
      return null;
    }
    if (X && X.Config) {
      if (r.v !== X.Config.VERSION) return null;
      if (
        !X.Config.BIOMES[r.biome] ||
        r.biome !== G.Park.Biomes.get(P().parkOf(p, out.park).biome).id
      )
        return null;
      if (!isObj(r.weather) || !X.Config.WEATHER[r.weather.id]) return null;
    }
    if (!Number.isInteger(r.seed) || r.seed !== out.seed) return null;
    if (!["explore", "encounter"].includes(r.mode)) return null;
    if (!(Array.isArray(r.members) && r.members.length === 3)) return null;
    for (const [i, m] of r.members.entries()) {
      const res = P().find(p, out.team[i]);
      if (!isObj(m) || !res || +m.id !== res.id || +m.dex !== res.dex)
        return null;
      if (
        !fin(m.x, 0, 4000) ||
        !fin(m.y, 0, 4000) ||
        !fin(m.stamina, 0, P().MAX_STAMINA) ||
        !fin(m.stamina0, 0, P().MAX_STAMINA)
      )
        return null;
      if (!isObj(m.st)) return null;
    }
    if (
      !fin(r.t, 0, 1e6) ||
      !fin(r.pool, 0, 1000) ||
      !fin(r.poolMax, 1, 1000) ||
      !fin(r.rng, 0, 4294967296)
    )
      return null;
    if (
      !fin(r.leaderIdx, 0, 2) ||
      !isObj(r.supplies) ||
      !isObj(r.used) ||
      !isObj(r.res) ||
      !isObj(r.stats) ||
      !isObj(r.clues)
    )
      return null;
    if (
      !isObj(r.obj) ||
      !["haul", "sighting", "landmark", "rescue"].every((k) => isObj(r.obj[k]))
    )
      return null;
    for (const k of ["open", "taken", "found", "revealed"])
      if (!intList(r[k], 600)) return null;
    if (!(
      Array.isArray(r.campUses) &&
      r.campUses.length <= 10 &&
      r.campUses.every((n) => fin(n, 0, 20))
    ))
      return null;
    if (
      typeof r.seen !== "string" ||
      r.seen.length > 4000 ||
      !/^[0-9a-f]*$/.test(r.seen)
    )
      return null;
    const pt = (a) => isObj(a) && fin(a.x, 0, 4000) && fin(a.y, 0, 4000);
    if (!(Array.isArray(r.trail) && r.trail.length <= 400 && r.trail.every(pt)))
      return null;
    if (!(Array.isArray(r.baits) && r.baits.length <= 30 && r.baits.every(pt)))
      return null;
    if (!(Array.isArray(r.wild) && r.wild.length <= 60)) return null;
    for (const w of r.wild) {
      if (
        !pt(w) ||
        !G.DEX_BY[w.dex] ||
        !(!X || !X.Config || X.Config.TEMPERS[w.temper]) ||
        !fin(w.id, 0, 999)
      )
        return null;
    }
    if (!(
      Array.isArray(r.log) &&
      r.log.length <= 40 &&
      Array.isArray(r.caught) &&
      r.caught.length <= 40 &&
      Array.isArray(r.rescued) &&
      r.rescued.length <= 8
    ))
      return null;
    if (!(
      Array.isArray(r.sightings) &&
      r.sightings.length <= 100 &&
      Object.keys(r.clues).length <= 100
    ))
      return null;
    if (r.mode === "encounter" && !(isObj(r.enc) && fin(r.enc.wildId, 0, 999)))
      return null;
    if (
      r.act &&
      !(
        isObj(r.act) &&
        isObj(r.act.data) &&
        ["gather", "rest", "survey", "clear"].includes(r.act.kind)
      )
    )
      return null;
    delete r.rules;
    delete r.result;
    return r;
  }

  /** The encounter scene being played: every field clamped, nothing taken on trust. */
  function cleanScene(x, out, run) {
    if (
      !isObj(x) ||
      !run ||
      run.mode !== "encounter" ||
      !run.enc ||
      +x.wildId !== run.enc.wildId ||
      !S().has(+x.dex)
    )
      return null;
    const ids = out.team;
    const sta = (src) =>
      Object.fromEntries(
        ids.map((id) => [
          id,
          Math.round(num(isObj(src) ? src[id] : 0, 0, P().MAX_STAMINA) * 100) /
            100,
        ]),
      );
    // The bag: berries and the balls per tier (an older scene only has a `balls` count: Poké Balls). `balls` is always their sum.
    const tiersOf = (src) =>
      B().clean(
        isObj(src) && isObj(src.tiers)
          ? src.tiers
          : { poke: isObj(src) ? src.balls : 0 },
      );
    const bagTiers = tiersOf(x.bag);
    const usedTiers = B().clean(
      isObj(x.usedBalls)
        ? x.usedBalls
        : { poke: isObj(x.used) ? x.used.balls : 0 },
    );
    const pair = (src, tiers) => ({
      berries: int(isObj(src) && src.berries, 999),
      balls: B().sum(tiers),
    });
    const maxHp = clamp(int(x.maxHp, 999), 1, 999);
    const scene = {
      wildId: int(x.wildId, 999),
      seed: Math.floor(num(x.seed, 1, 2147483646)) || 1,
      dex: +x.dex,
      lvl: clamp(int(x.lvl, 100), 1, 100),
      ...(x.shiny && out.wild && out.wild.shiny && out.wild.shiny[0] === +x.dex ? { shiny: 1 } : {}), // only the trip's own shiny is one
      ...(isObj(x.group) && G.DEX_BY[+x.group.dex] ? { group: { dex: +x.group.dex, n: clamp(int(x.group.n, 3), 1, 3) } } : {}),
      maxHp,
      hp: clamp(int(x.hp, 999), 1, maxHp),
      temper: S().TEMPERS[x.temper] ? x.temper : S().get(+x.dex).temper,
      ambushed: x.ambushed ? 1 : 0,
      calmed: x.calmed ? 1 : 0,
      soothed: x.soothed ? 1 : 0,
      clues: clamp(int(x.clues, 3), 0, 3),
      trust: clamp(int(x.trust, 100), 0, 100),
      patience: Math.floor(clamp(+x.patience || 0, -5, 10)),
      observed: x.observed ? 1 : 0,
      turns: int(x.turns, 1000),
      tries: int(x.tries, 1000),
      balls: int(x.balls, 1000),
      over: SCENE_OVER.includes(x.over) ? x.over : null,
      method: ["peaceful", "battle", "knockout"].includes(x.method)
        ? x.method
        : "",
      bag: Object.assign(pair(x.bag, bagTiers), { tiers: bagTiers }),
      used: {
        berries: int(isObj(x.used) && x.used.berries, 999),
        balls: B().sum(usedTiers),
      },
      usedBalls: usedTiers,
      ball: B().known(x.ball) && bagTiers[x.ball] > 0 ? x.ball : null,
      ko: isObj(x.ko)
        ? {
            mode: x.ko.mode === "attrition" ? "attrition" : "finish",
            rp: int(x.ko.rp, 99),
            berries: int(x.ko.berries, 99),
            xp: int(x.ko.xp, 99),
            prior: int(x.ko.prior, 999),
          }
        : null,
      sta0: sta(x.sta0),
      sta: sta(x.sta),
      opts: (Array.isArray(x.opts) ? x.opts : [])
        .filter((o) => isObj(o) && /^[a-z]{1,12}$/.test(o.id))
        .slice(0, 6)
        .map((o) => ({
          id: o.id,
          ok: !!o.ok,
          why: String(o.why || "").slice(0, 80),
          rec: !!o.rec,
        })),
    };
    if (!scene.ball) scene.ball = G.Park.Catch.defaultBall(scene);
    return scene;
  }

  const cleanItems = (src) => {
    const o = {};
    for (const id of Object.keys(isObj(src) ? src : {}).slice(0, 20))
      if (G.ITEMS_NEEDED[id] && int(src[id], 99) > 0)
        o[id] = Math.min(9, int(src[id], 99));
    return o;
  };

  /**
   * An expedition of the five-node version (no `v`): the old route cannot continue, so it is wrapped up as a
   * safe return. What it had gathered comes home (berries, coins, research, evolution items, a Pokémon it had
   * won), nobody loses stamina or a place, and a notice tells the player. → always null.
   */
  function fromLegacy(e, p) {
    const pk = P().parkOf(p, e.park) || p.parks[0];
    const l = isObj(e.loot) ? e.loot : {};
    const gain = {
      berries: Math.min(int(l.berries), 40),
      coins: Math.min(int(l.coins), 80),
      rp: Math.min(int(l.rp), 30),
    };
    for (const k of Object.keys(gain)) E().add(p, k, gain[k]);
    P().Evolution.collectItems(p, cleanItems(l.items));
    const won = isObj(e.caught)
      ? e.caught
      : isObj(e.enc) && e.enc.over === "caught"
        ? e.enc
        : null;
    let line = "";
    if (won && S().has(+won.dex)) {
      const w = welcome(
        p,
        { dex: +won.dex, lvl: clamp(int(won.lvl, 100), 1, 100) || 3 },
        pk,
        Math.floor(num(e.seed, 1, 2147483646)) || 1,
      );
      line = w.resident
        ? ` ${P().nameOf(w.resident)} joined ${pk.name}.`
        : w.waiting
          ? ` ${S().name(+won.dex)} is waiting for a home.`
          : "";
    }
    lastNotice = `The expedition that was underway belonged to an older version, so the team came home safely with what it had gathered (${gain.berries} berries, ${gain.coins} coins, ${gain.rp} research).${line}`;
    return null;
  }

  /** Validates an expedition read from the save. → the clean record, or null (with a notice when one was dropped). */
  function sanitize(e, p) {
    if (!isObj(e)) return null;
    if (e.v !== RECORD_VERSION) return fromLegacy(e, p);
    const ids = new Set(p.residents.map((r) => r.id));
    const team = (Array.isArray(e.team) ? e.team : [])
      .map(Number)
      .filter((id, i, a) => ids.has(id) && a.indexOf(id) === i);
    const drop = () => {
      lastNotice =
        "The saved expedition could not be restored, so the team came home safely. Nothing was lost.";
      return null;
    };
    if (team.length !== 3 || !Number.isFinite(+e.seed) || +e.seed < 1)
      return drop();
    // The park must exist; the region and the weather always follow from its biome (never from the save).
    const pk = P().parkOf(p, e.park) || p.parks[0];
    const bio = G.Park.Biomes.get(pk.biome);
    const wx =
      G.Park.Biomes.weatherById(pk.biome, e.weather) ||
      G.Park.Biomes.weatherNow(pk.biome, pk.seed);
    const out = {
      v: RECORD_VERSION,
      seed: Math.floor(+e.seed) % 2147483647 || 1,
      park: pk.id,
      region: bio.region,
      weather: wx.id,
      wild: G.Park.Wild.clean(e.wild), // null for a trip of an older version: it plays with the region's own list
      team,
      at: int(e.at, 4e12),
      pack: {
        berries: Math.min(PACK.berries, int(e.pack && e.pack.berries, 999)),
        balls: 0,
        tiers: B().fresh(0),
        supplies: Bg().cleanPack(e.pack && e.pack.supplies, null),
      },
      ballsUsed: B().fresh(0),
      run: null,
      enc: null,
      caught: null,
      loot: {
        rp: int(e.loot && e.loot.rp, 1000),
        items: cleanItems(e.loot && e.loot.items),
        berries: int(e.loot && e.loot.berries, 999),
        xp: int(e.loot && e.loot.xp, 999),
        kos: (Array.isArray(e.loot && e.loot.kos) ? e.loot.kos : [])
          .map(Number)
          .filter((d) => S().has(d))
          .slice(0, CC().KO.maxPerTrip),
      },
    };
    // A guardian trip: the trail must still be waiting to be answered (a merge or an edit may have moved it), else it is an ordinary trip.
    const lg = P().Legends.cleanRecord(e.legend, p, pk);
    if (lg) {
      out.legend = lg;
      if (isObj(e.legendRes) && e.legendRes.trail === lg.trail) out.legendRes = { trail: lg.trail, won: !!e.legendRes.won };
    }
    // Balls: a record from before the tiers only has a count (all Poké Balls). Packs are re-checked against the pack limits.
    const packSrc =
      e.pack && isObj(e.pack.tiers)
        ? e.pack.tiers
        : { poke: e.pack && e.pack.balls };
    out.pack.tiers = B().cleanPack(packSrc, null);
    out.pack.balls = B().sum(out.pack.tiers);
    for (const t of B().TIERS)
      out.ballsUsed[t] = Math.min(
        int(e.ballsUsed && e.ballsUsed[t], 999),
        out.pack.tiers[t],
      );
    if (e.run != null) {
      out.run = cleanRun(e.run, out, p);
      if (!out.run) return drop();
      out.enc = e.enc && e.enc.kind === "legend" ? P().Legends.cleanScene(e.enc, out, out.run) : cleanScene(e.enc, out, out.run);
      if (
        out.enc &&
        out.enc.over === "caught" &&
        isObj(e.caught) &&
        S().has(+e.caught.dex)
      ) {
        out.caught = {
          dex: +e.caught.dex,
          lvl: clamp(int(e.caught.lvl, 100), 1, 100),
          method: e.caught.method === "battle" ? "battle" : "peaceful",
        };
      }
    }
    return out;
  }

  return {
    RECORD_VERSION,
    MIN_STAMINA,
    PACK,
    FIELD_KIT,
    SELL,
    RESCUE_BOND,
    regionOf,
    awayIds,
    canStart,
    canLead,
    start,
    finish,
    settleScene,
    stopsOf,
    welcome,
    sanitize,
    /** The message about an expedition wrapped up on load ('' when there is none). */
    notice: () => lastNotice,
    clearNotice() {
      lastNotice = "";
    },
  };
})();
