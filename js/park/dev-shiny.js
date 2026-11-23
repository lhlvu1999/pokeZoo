/* ============ dev-shiny.js — Pokemon Park DEV MODE: the Shiny lab (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js): inside the `dev:begin` / `dev:end` block of dev-park.html, stripped by tools/build_park.js, and a
 * no-op without `?dev`. It adds G.ParkDev.shiny, which the Tools tab of the DEV popup shows (js/ui/park-dev-ui.js, "Shiny lab"). Every action
 * works on the SANDBOX park and calls the very same rules as the game (js/park/shiny.js, wild.js, nursery.js); nothing here has a rule of its own.
 *
 *   state()                   the Shiny Sign as the Expedition popup shows it, plus what the lab forces
 *   forceNext(dex)            the NEXT departure carries a shiny of that species (0 clears it); consumed by the departure
 *   setMeter(v) / setSince(n) the Shiny Sign points and the trips since the last shiny      setSeen(frac)  marks that share of the Pokédex as seen
 *   setMult(m | null)         a fixed rate multiplier replacing the meter step and the boost (never saved)
 *   giveResident(dex, o)      a SHINY resident (through the game's rules: record, counter, sprites); giveEgg(dex)  a shiny egg
 *   spawn(dex, temper)        a shiny wild Pokémon in a forced encounter of the running walk
 *   simulate(n, o)            n seeded trips: the empirical rate, trips per shiny, the distribution, the pity bound
 */
(() => {
  if (!window.G || !G.ParkDev) return;
  const D = G.ParkDev,
    P = G.Park,
    SH = P.Shiny,
    CF = P.ShinyConfig;
  const park = () => D.sandbox.park;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const clamp = (v, a, b) =>
    Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));

  /** The model of a trip the simulator plays (data): how it ends, how many new species it sights, the rare sighting, the catches. */
  const MODEL = {
    how: [
      ["complete", 0.7],
      ["retreat", 0.25],
      ["exhausted", 0.05],
    ],
    sightings: [0.15, 0.3, 0.3, 0.25], // chance of 0, 1, 2 and 3 NEW species sighted
    rare: 0.35,
    catches: [0.35, 0.45, 0.2], // 0, 1 and 2 catches
    tripsPerDay: 5, // trips made on one local day (the daily cap of the meter)
    seenFrac: 0.1, // share of the Pokédex seen (the Pokédex boost)
    trails: 48, // different trails (biome and seed) cycled through, so the pool shapes vary
    biomes: [
      "meadow",
      "forest",
      "lake",
      "cave",
      "power",
      "cold",
      "swamp",
      "highland",
      "coast",
      "desert",
    ],
  };

  /** A small seeded generator (mulberry32) for the simulator's own choices. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pickIdx = (r, weights) => {
    let x = r() * weights.reduce((t, w) => t + w, 0);
    for (let i = 0; i < weights.length; i++)
      if ((x -= weights[i]) < 0) return i;
    return weights.length - 1;
  };

  const shiny = {
    MODEL,
    /** The card's numbers, the lab's forced species and the multiplier override. */
    state() {
      const p = park();
      return Object.assign(SH.summary(p), {
        forced: SH.forcedNext(),
        state: Object.assign({}, SH.state(p)),
      });
    },
    forceNext(dex) {
      dex = +dex;
      if (!dex) return (SH.force(0), ok({ forced: 0 }));
      const f = SH.force(dex);
      return f
        ? ok({ forced: f })
        : fail(
            "That species cannot be shiny (no shiny sheets, or legendary / mythical).",
          );
    },
    setMeter(v) {
      const p = park();
      SH.state(p).meter = Math.round(clamp(v, 0, CF.METER.max) * 10) / 10;
      D.sandbox.done(p);
      return ok({ meter: SH.state(p).meter });
    },
    setSince(n) {
      const p = park();
      SH.state(p).since = Math.floor(clamp(n, 0, CF.CAPS.since));
      D.sandbox.done(p);
      return ok({ since: SH.state(p).since });
    },
    /** Marks `frac` (0..1) of the species as seen (the Pokédex boost steps are 25% and 50%). */
    setSeen(frac) {
      const p = park();
      const n = Math.round(clamp(frac, 0, 1) * G.DEX.length);
      p.seen = {};
      for (const d of G.DEX.slice(0, n)) P.Dex.seen(p, d.dex, "", 1);
      D.sandbox.done(p);
      return ok({ seen: n });
    },
    setMult(m) {
      const v = SH.setOverride(m);
      return ok({ mult: v });
    },
    /** A shiny resident of any species that can be shiny, in a park (the game's own record and counter). */
    giveResident(dex, o = {}) {
      dex = +dex;
      const p = park();
      if (!P.Species.has(dex)) return fail("Unknown species.");
      if (!SH.eligible(dex))
        return fail(
          "That species cannot be shiny (no shiny sheets, or legendary / mythical).",
        );
      const pk = P.parkOf(p, o.park) || P.currentPark(p);
      const c = P.canHouse(p, dex, pk.id);
      if (!c.ok) return fail(c.why);
      if (p.residents.length >= P.MAX_RESIDENTS)
        return fail("The parks are at the resident limit.");
      const r = P.addResident(p, dex, {
        seed: dex + 7,
        park: pk.id,
        lvl: o.lvl || 12,
        friend: 40,
        from: "expedition",
        shiny: true,
      });
      SH.caught(p, dex, "wild");
      D.sandbox.done(p, { scene: true });
      return ok({ resident: r });
    },
    /** A shiny egg (a Nursery is added to the park when it has none). */
    giveEgg(dex, o = {}) {
      dex = +dex;
      if (!SH.eligible(dex))
        return fail(
          "That species cannot be shiny (no shiny sheets, or legendary / mythical).",
        );
      return D.nursery.give({
        dex,
        ready: o.ready !== false,
        shiny: true,
        park: o.park,
      });
    },
    /** A shiny wild Pokémon in a forced encounter of the running walk (needs a walk: Expedition tab). */
    spawn(dex, temper = "curious") {
      dex = +dex;
      if (!SH.eligible(dex))
        return fail(
          "That species cannot be shiny (no shiny sheets, or legendary / mythical).",
        );
      return D.expedition.force({ dex, temper, shiny: true });
    },

    /**
     * Plays `n` seeded trips on a SCRATCH state (the sandbox is never touched) with the very same functions as the game: rollTrip at
     * departure, afterTrip at the end, the Pokédex boost and the hard pity. The trip model is MODEL. `o` = { seed, meter (start), since,
     * seenFrac, noMeter (a flat rate: the meter and the boost stay at their lowest step; the pity still applies) }.
     * → { n, shinyTrips, rate (per trip), tripsPerShiny, meanGap, p50, p90, max (the longest wait), pityTrips, pityBound (= PITY.hard),
     *     boundOk, histogram: [[from, to, count]], eligibleShare, flat: the same figures without the meter and boost (analytic) }
     */
    simulate(n, o = {}) {
      n = Math.floor(clamp(n, 1, 100000));
      const r = rng(Math.floor(+o.seed) || 1);
      const p = { shiny: SH.blank(), seen: {} };
      p.shiny.meter = o.noMeter ? 0 : clamp(o.meter || 0, 0, CF.METER.max);
      p.shiny.since = Math.floor(clamp(o.since || 0, 0, CF.CAPS.since));
      const frac = o.noMeter
        ? 0
        : o.seenFrac != null
          ? clamp(o.seenFrac, 0, 1)
          : MODEL.seenFrac;
      for (const d of G.DEX.slice(0, Math.round(frac * G.DEX.length)))
        p.seen[d.dex] = 1;
      // the trails: the pool of a trip is what the game selects for a biome, rank 3, a weather and an hour
      const trails = [];
      for (let i = 0; i < MODEL.trails; i++) {
        const biome = MODEL.biomes[i % MODEL.biomes.length];
        const s = P.Wild.select(biome, {
          rank: 3,
          weather: ["clear", "rain", "fog"][i % 3],
          hour: (i * 5) % 24,
          seed: 1000 + i * 7919,
          clues: {},
        });
        if (s.pool.length >= 3) trails.push(s.pool);
      }
      let gap = 0,
        maxGap = 0,
        shinyTrips = 0,
        pityTrips = 0,
        elig = 0,
        eligN = 0,
        cnt = 0;
      const gaps = [];
      const how = MODEL.how.map((h) => h[1]);
      const realPity = CF.PITY.hard;
      for (let i = 0; i < n; i++) {
        const pool = trails[i % trails.length];
        const seed = 1 + Math.floor(r() * 2147483645);
        const tot = pool.reduce((t, e) => t + e.w, 0) || 1;
        elig +=
          pool.filter((e) => SH.eligible(e.dex)).reduce((t, e) => t + e.w, 0) /
          tot;
        eligN++;
        const roll = SH.rollTrip(p, pool, seed);
        const rawHow = MODEL.how[pickIdx(r, how)][0];
        const info = {
          counts: true,
          how: rawHow,
          sightings: pickIdx(r, MODEL.sightings),
          rare: r() < MODEL.rare,
          caught: pickIdx(r, MODEL.catches),
          hadShiny: !!roll,
          shinySeen: !!roll,
          shinyCaught: !!roll,
          now:
            Date.UTC(2026, 0, 1) +
            Math.floor(i / MODEL.tripsPerDay) * 86400000 +
            (i % MODEL.tripsPerDay) * 3600000,
        };
        gap++;
        if (roll) {
          shinyTrips++;
          if (roll.pity) pityTrips++;
          gaps.push(gap);
          maxGap = Math.max(maxGap, gap);
          gap = 0;
        }
        SH.afterTrip(p, info);
        if (o.noMeter) {
          p.shiny.meter = 0; // a flat rate: the meter never fills
        }
        cnt++;
      }
      gaps.sort((a, b) => a - b);
      const pc = (q) =>
        gaps.length
          ? gaps[Math.min(gaps.length - 1, Math.floor(q * gaps.length))]
          : 0;
      const buckets = [1, 5, 10, 15, 20, 30, 40, 60, 90, 150];
      const hist = buckets.map((hi, k) => [
        k ? buckets[k - 1] + 1 : 1,
        hi,
        gaps.filter((g) => g <= hi && g > (k ? buckets[k - 1] : 0)).length,
      ]);
      const share = eligN ? elig / eligN : 1;
      const flatChance = SH.tripChance(1, share);
      const meanGap = gaps.length
        ? gaps.reduce((t, g) => t + g, 0) / gaps.length
        : 0;
      return {
        n: cnt,
        shinyTrips,
        rate: shinyTrips / cnt,
        tripsPerShiny: shinyTrips ? cnt / shinyTrips : Infinity,
        meanGap,
        p50: pc(0.5),
        p90: pc(0.9),
        max: Math.max(maxGap, gap),
        pityTrips,
        pityBound: realPity,
        boundOk: Math.max(maxGap, gap) <= realPity,
        histogram: hist,
        eligibleShare: share,
        flat: { chance: flatChance, tripsPerShiny: 1 / flatChance },
        start: { meter: o.noMeter ? 0 : o.meter || 0, seenFrac: frac },
      };
    },
  };
  D.shiny = shiny;
})();
