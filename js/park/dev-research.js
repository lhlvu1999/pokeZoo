/* ============ dev-research.js — Pokemon Park DEV MODE: the research lab (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js): inside the `dev:begin` / `dev:end` block of dev-park.html, stripped by tools/build_park.js, and a
 * no-op without `?dev`. It adds G.ParkDev.research, which the Tools tab of the DEV popup shows (js/ui/park-dev-ui.js, "Research lab").
 * Everything works on the SANDBOX park; it only bypasses what the action says (the price, the Lab level), never the prerequisites: a node
 * is always bought together with the ones it needs, so the tree stays a tree (the save repair would hand a lone node's research back).
 *
 *   state()            the Lab of every park, the tree (state, price, effect of each node), the totals of every effect key and what the tree costs
 *   lab(parkId, lv)    a Research Lab of level 0..3 in a park (free; the park grows to have the land); 0 takes it away
 *   buy(id)            a node and its prerequisites, ignoring the price and the Lab level          remove(id)  a node and the ones that need it
 *   buyAll()           every node          reset(refund)  nothing researched (the research is given back when `refund`)
 *   give(rp)           research points      selfCheck()  the table, and every key applied at its hook on scratch parks
 */
(() => {
  if (!window.G || !G.ParkDev || !G.Park.Research) return;
  const D = G.ParkDev,
    P = G.Park,
    R = P.Research,
    RC = P.ResearchConfig,
    H = P.Habitats,
    SZ = P.SizeConfig;
  const park = () => D.sandbox.park;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const done = (p) => D.sandbox.done(p);

  /** The ids a node needs, itself last, prerequisites first. */
  function chain(id, out = []) {
    const n = RC.BY_ID[id];
    if (!n) return out;
    for (const r of n.req) chain(r, out);
    if (!out.includes(id)) out.push(id);
    return out;
  }
  /** The ids that need this node (itself first), directly or not. */
  function needing(id) {
    const out = [id];
    for (let i = 0; i < out.length; i++) for (const n of RC.NODES) if (n.req.includes(out[i]) && !out.includes(n.id)) out.push(n.id);
    return out;
  }
  const settle = (p) => {
    p.research.spent = R.spentOf(p);
  };

  // ---------------- the sandbox ----------------

  const research = {
    state() {
      const p = park();
      const s = R.summary(p);
      return {
        rp: Math.floor(p.rp),
        summary: s,
        labs: p.parks.map((pk) => ({ id: pk.id, name: pk.name, level: R.labLevel(pk), size: pk.size })),
        nodes: RC.NODES.map((n) => {
          const c = R.check(p, n.id);
          return { id: n.id, name: n.name, branch: n.branch, tier: n.tier, status: c.status, ok: c.ok, why: c.why, price: n.price, short: n.short, req: n.req.slice(), day: p.research.bought[n.id] };
        }),
        totals: Object.keys(RC.KEYS).map((k) => ({ key: k, kind: RC.KEYS[k].kind, value: R.effect(p, k), neutral: R.neutral(p, k), min: RC.KEYS[k].min, max: RC.KEYS[k].max, where: RC.KEYS[k].where })),
        tree: RC.TOTAL,
        spent: R.spentOf(p),
      };
    },
    lab(parkId, level) {
      const p = park(),
        pk = P.parkOf(p, parkId) || P.currentPark(p);
      const lv = Math.max(0, Math.min(RC.LAB.MAX_LEVEL, Math.floor(+level) || 0));
      if (!lv) {
        pk.buildings = pk.buildings.filter((b) => b !== RC.LAB.id);
        pk.lab = 0;
        done(p);
        return ok({ park: pk.name, level: 0 });
      }
      if (!pk.buildings.includes(RC.LAB.id)) {
        // the park grows until it has a free land slot (the real rule would refuse: this is the dev shortcut)
        while (H.land(pk).used >= H.land(pk).total && pk.size < SZ.MAX_STEP) pk.size++;
        if (H.land(pk).used >= H.land(pk).total) return fail(`${pk.name} has no land for a Lab even at its largest size.`);
        pk.buildings.push(RC.LAB.id);
      }
      pk.lab = lv;
      done(p);
      return ok({ park: pk.name, level: lv });
    },
    buy(id) {
      const p = park();
      if (!RC.BY_ID[id]) return fail("No such node.");
      const added = [];
      for (const n of chain(id)) if (!R.isBought(p, n)) (R.state(p).bought[n] = Math.floor(p.day) || 0), added.push(n);
      settle(p);
      done(p);
      return ok({ added });
    },
    remove(id) {
      const p = park();
      if (!RC.BY_ID[id]) return fail("No such node.");
      const gone = needing(id).filter((n) => R.isBought(p, n));
      for (const n of gone) delete p.research.bought[n];
      settle(p);
      done(p);
      return ok({ removed: gone });
    },
    buyAll() {
      const p = park();
      for (const n of RC.NODES) R.state(p).bought[n.id] = R.isBought(p, n.id) ? p.research.bought[n.id] : Math.floor(p.day) || 0;
      settle(p);
      done(p);
      return ok({ count: RC.NODES.length });
    },
    reset(refund) {
      const p = park();
      const back = R.spentOf(p);
      p.research = R.blank();
      if (refund) P.Economy.add(p, "rp", back);
      done(p);
      return ok({ refunded: refund ? back : 0 });
    },
    give(rp) {
      const p = park();
      P.Economy.add(p, "rp", Math.max(-1e6, Math.min(1e6, Math.floor(+rp) || 0)));
      done(p);
      return ok({ rp: Math.floor(p.rp) });
    },

    /**
     * The self-check (the DEV button, mirrored by a test). Part 1, the table: unique ids, prerequisites that exist, sit in the same branch on a
     * lower tier (no cycle), prices that rise with the tier, one declared key per node, every value and every total inside its bounds, every key
     * bought by some node. Part 2, "applied": on a scratch game for each key, buying its node(s) changes what the hook reads (the park's own
     * number: capacity, guests, comfort, the walk's rules, the rare tier's weight, the Shiny Sign's points, stamina, happiness, medicine, hatch
     * speed, income, prices, Storage, the request reward, upkeep) and a game with nothing bought reads the neutral value. The sandbox is untouched.
     * → { ok, checked, keys, failures: [text], applied: { key: [before, after] }, ms }
     */
    selfCheck() {
      const t0 = Date.now();
      const failures = [];
      const bad = (m) => failures.push(m);
      const ids = RC.NODES.map((n) => n.id);
      if (new Set(ids).size !== ids.length) bad("node ids are not unique");
      for (const n of RC.NODES) {
        const keys = Object.keys(n.fx);
        if (keys.length !== 1 || !RC.KEYS[keys[0]]) bad(`${n.id}: one declared effect key expected, got ${keys.join(",")}`);
        else if (n.fx[keys[0]] < RC.KEYS[keys[0]].min - 1e-9 || n.fx[keys[0]] > RC.KEYS[keys[0]].max + 1e-9) bad(`${n.id}: ${keys[0]} ${n.fx[keys[0]]} is out of its bounds`);
        if (n.tier === 1 && n.req.length) bad(`${n.id}: a tier 1 node needs nothing`);
        for (const r of n.req) {
          const q = RC.BY_ID[r];
          if (!q) bad(`${n.id}: needs ${r}, which does not exist`);
          else if (q.branch !== n.branch || q.tier >= n.tier) bad(`${n.id}: ${r} must be in the same branch on a lower tier`);
        }
        const want = { 1: 6, 2: 12, 3: 24 }[n.tier] * RC.RP_MUL; // the authored base of the tier, times the one scale (research-config.js RP_MUL)
        if (n.price.rp !== want) bad(`${n.id}: the research price of tier ${n.tier} is not ${want} (base x ${RC.RP_MUL})`);
      }
      for (const [k, key] of Object.entries(RC.KEYS)) {
        const vals = RC.NODES.filter((n) => n.fx[k] != null).map((n) => n.fx[k]);
        if (!vals.length) bad(`key ${k} is bought by no node`);
        const raw = key.kind === "mul" ? vals.reduce((t, v) => t * v, 1) : vals.reduce((t, v) => t + v, 0);
        if (raw < key.min - 1e-9 || raw > key.max + 1e-9) bad(`key ${k}: the total of every node (${raw}) is out of its bounds`);
      }

      // the hooks, on scratch games
      const applied = {};
      const game = (nodes = []) => {
        const p = P.create(7, "Calm");
        Object.assign(p, { rep: 100, coins: 99999, berries: 300, rp: 999 });
        const pk = p.parks[0];
        pk.size = 6;
        pk.habitats[pk.biome].fence = 1;
        H.build(p, pk, "research_lab");
        pk.lab = 3;
        for (const id of nodes) for (const n of chain(id)) p.research.bought[n] = 0;
        return { p, pk };
      };
      const probe = {
        space: ({ p, pk }) => H.health(p, pk).capacity.max,
        guests: ({ p, pk }) => H.guests(p, pk).max,
        comfortDecor: ({ p, pk }) => {
          pk.decor.push({ id: "d1", kind: "tree-oak", x: 3, y: 3, rot: 0, variant: "a", placedAt: 0 });
          return H.health(p, pk).comfort;
        },
        weatherCut: ({ p }) => {
          // a biome and a seed whose weather has a real penalty (the weather of the moment, read twice in a row)
          for (const b of P.Biomes.open())
            for (const w of b.weather.filter((x) => x.comfort <= -2)) {
              const rec = P.makeParkRecord(b.id, { id: "p1", seed: 1 });
              for (let s = 0; s < 3000; s++) if (P.Biomes.weatherNow(b.id, s).id === w.id) return ((rec.seed = s), (p.parks = [rec]), (p.residents = []), H.health(p, rec).comfort);
            }
          return null;
        },
        mapReveal: ({ p }) => (P.ExploreHost.fieldFor(p) || {}).reveal || 0,
        spotRange: ({ p }) => (P.ExploreHost.fieldFor(p) || {}).spot || 0,
        ambush: ({ p }) => (P.ExploreHost.fieldFor(p) || {}).ambush || 0,
        rareTier: ({ p, pk }) => {
          let t = 0;
          for (let seed = 1; seed <= 60; seed++) {
            const rec = P.Wild.forDeparture(p, pk, "sun", seed, 1.7e12);
            for (const e of (rec && rec.pool) || []) if (e[3] === "rare") t += e[2];
          }
          return Math.round(t * 1000) / 1000;
        },
        shinySight: ({ p }) => {
          let seen = null;
          const real = P.Shiny.afterTrip;
          // the park's own call at the end of a trip, read through the Sign's points
          P.Shiny.afterTrip = (q, info) => ((seen = info), real(q, info));
          try {
            const home = p.residents.filter((r) => r.park === p.parks[0].id).slice(0, 3);
            home.forEach((r) => (r.stamina = 10));
            const s = P.Expedition.start(p, home.map((r) => r.id), p.parks[0].id, 99);
            if (!s.ok) return null;
            const res = {
              outcome: "returned", trailComplete: true, resources: { berries: 0, herbs: 0, ore: 0, wood: 0, coins: 0, balls: 0, rp: 0 },
              team: home.map((r) => ({ id: r.id, dex: r.dex, staminaStart: r.stamina, staminaLeft: r.stamina, staminaCost: 0, status: [] })),
              suppliesUsed: { berries: 0, balls: 0, medicine: 0, bait: 0, tools: 0 }, suppliesLeft: {}, clues: {}, sightings: [10, 11, 13], caught: [], rescued: [], gathered: [],
              objectives: { haul: false, sighting: false, landmark: false, rescue: false }, reputation: 0, summary: ["Self-check."], seed: 99, biome: "meadow", region: p.expedition.region, timeSec: 60,
              stats: { dist: 40, gathers: 1, cleared: 1, rests: 0, encounters: 1 },
            };
            const before = p.shiny.meter;
            P.Expedition.finish(p, res);
            return seen && P.Shiny.pointsFor(seen) + 0 * (p.shiny.meter - before);
          } finally {
            P.Shiny.afterTrip = real;
          }
        },
        stamina: ({ p }) => {
          p.residents.forEach((r) => (r.stamina = 0));
          p.residents.forEach((r) => (r.job = null));
          for (let i = 0; i < 4; i++) P.tick(p, 1);
          return p.residents.reduce((t, r) => t + r.stamina, 0);
        },
        medicine: ({ p }) => {
          p.supplies.medicine = 3;
          p.residents[0].stamina = 1;
          return P.Bag.canUseMedicine(p, p.residents[0].id).to;
        },
        hatch: ({ p, pk }) => {
          H.build(p, pk, "nursery");
          return P.Nursery.rateOf(p, pk);
        },
        happy: ({ p }) => {
          p.residents.forEach((r) => (r.happy = 40));
          for (let i = 0; i < 12; i++) P.tick(p, 1);
          return p.residents.reduce((t, r) => t + r.happy, 0);
        },
        jobCoins: ({ p, pk }) => H.advance(p, pk).coins,
        build: ({ p }) => H.buildCost(p, "nursery") + P.sizeInfo(p, p.parks[0].id).next.price,
        storage: ({ p }) => P.Storage.capacity(p).total,
        reward: ({ p, pk }) => {
          H.build(p, pk, "welcome");
          return P.Requests.rewardOf(p, { tpl: "welcome", seed: 7, params: {}, base: {}, rk: 5 }, 1.7e12).coins;
        },
        upkeep: ({ p, pk }) => H.upkeepOf(pk, p).coins,
      };
      for (const k of Object.keys(RC.KEYS)) {
        const owners = RC.NODES.filter((n) => n.fx[k] != null).map((n) => n.id);
        if (!probe[k]) {
          bad(`key ${k}: the self-check has no probe for it`);
          continue;
        }
        try {
          const a = probe[k](game()),
            b = probe[k](game(owners));
          applied[k] = [a, b];
          if (a == null || b == null) bad(`key ${k}: the probe could not read its hook`);
          else if (a === b) bad(`key ${k}: buying ${owners.join(", ")} changes nothing at its hook (${RC.KEYS[k].where})`);
          // nothing bought must read exactly what a game that never heard of research reads
          const none = game();
          none.p.research = R.blank();
          const c = probe[k](none);
          if (c !== a) bad(`key ${k}: an empty research record reads ${c}, not ${a}`);
        } catch (e) {
          bad(`key ${k}: the probe threw ${e && e.message}`);
        }
      }
      // every state of the tree survives the save repair unchanged
      const g = game(ids);
      const before = JSON.stringify(g.p.research.bought);
      P.sanitize(g.p);
      if (JSON.stringify(g.p.research.bought) !== before) bad("the whole tree does not survive a sanitize round trip");
      return { ok: !failures.length, checked: ids.length, keys: Object.keys(RC.KEYS).length, failures, applied: clone(applied), ms: Date.now() - t0 };
    },
  };

  // ---------------- the pace of research: where it comes from, per hour of play ----------------

  /**
   * HOW MUCH RESEARCH A NORMAL PLAYER EARNS (design doc 8.4): a seeded model of play over `hours` hours made of the game's own tables and trails. It
   * changes NOTHING in the game (no source is touched; the sandbox is not used): it only reports. One play hour is `trips` expeditions of
   * `meet` encounters each (a walk is 10 to 25 minutes, section 2: two an hour with care and management in between), the biomes open up with the
   * hours (one more every 3) and the rank rises with them. Per trip it uses the real trail of `Wild.forDeparture` (species and weights), and pays
   * what the rules pay:
   *   catch      +5 research for every Pokémon won (expedition.js welcome) and, the first time a species is met, the Pokédex steps seen (1) and caught (2)
   *   walk       +2 for every encounter that ends without a catch (catch.js end: fled / left), at most 30 a trip (the legacy cap of a walk)
   *   sighting   the Pokédex step 'seen' (1) for every other new species met on the trail
   *   dex        the later Pokédex steps of the species won: befriended (3, `friend` of them in the hours that follow) and evolved (3, `evolve` of them)
   *   requests   `requests` an hour, the research of a request of the tier mix `tiers` at the rank (requests-config.js REWARD.rp)
   *   release    `releases` an hour of a Pokémon sent back (reward of Economy.RELEASE for a level 5 newcomer; at most `dailyCap` a day)
   *   survivor   `survivor` research per hour from Survivor runs (link-config.js caps it at 8 a day); 0 = the park alone
   * The assumptions are parameters (the defaults are a careful, modest player; `priceMul` scales the SHIPPED research prices, which already include RP_MUL: 1 = the game as it ships); the pace
   * is the ratio to the price of the tree. The research the other sinks take (Workshop recipes, Nursery upgrades, lessons, items) is NOT subtracted.
   * → { hours, perHour: [rp], bySource: { source: rp }, cumulative: [rp at the end of each hour], hoursTo: { target: hour | null }, species, tree }
   */
  research.simulate = function simulate(o = {}) {
    const hours = Math.max(1, Math.min(200, Math.floor(+o.hours || 40)));
    const cfg = Object.assign({ trips: 2, meet: 5, catchRate: 0.55, friend: 0.35, evolve: 0.15, requests: 3, releases: 1, survivor: 0, seed: 1, priceMul: 1 }, o);
    let a = (cfg.seed >>> 0) || 1;
    const rnd = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const DX = P.DexConfig.MILESTONES.reduce((m, x) => ((m[x.id] = x.rp), m), {});
    const ER = P.Economy.RELEASE;
    const open = P.Biomes.open().map((b) => b.id);
    const known = new Set(),
      caught = new Set();
    const perHour = [],
      cumulative = [],
      by = { catch: 0, walk: 0, sighting: 0, dex: 0, requests: 0, release: 0, survivor: 0 };
    let total = 0,
      relToday = 0,
      relDay = -1;
    const hoursTo = {};
    // what the player must have earned for each milestone (every price scaled by `priceMul`, to try other tables without touching the config)
    const tier = (t) => RC.NODES.filter((n) => n.tier === t).reduce((x, n) => x + n.price.rp, 0) * cfg.priceMul;
    const labUp = (l) => RC.LAB.levels[l].up.rp * cfg.priceMul;
    const targets = {
      "first tier 1 node": RC.NODES.find((n) => n.tier === 1).price.rp * cfg.priceMul,
      "all of tier 1": tier(1),
      "tier 1 and Lab level 2": tier(1) + labUp(2),
      "tiers 1 and 2 and Lab level 2": tier(1) + tier(2) + labUp(2),
      "the whole tree and Lab level 3": tier(1) + tier(2) + tier(3) + labUp(2) + labUp(3),
    };
    const scratch = P.create(7, "Calm");
    for (let h = 0; h < hours; h++) {
      const rank = 1 + (h >= 2) + (h >= 6) + (h >= 14) + (h >= 30);
      const nb = Math.min(open.length, 1 + Math.floor(h / 3));
      scratch.rep = P.Economy.RANKS[rank - 1][0];
      let gain = 0;
      const add = (src, v) => ((by[src] += v), (gain += v));
      for (let t = 0; t < cfg.trips; t++) {
        const biome = open[(h * cfg.trips + t) % nb];
        const pk = P.makeParkRecord(biome, { id: "p1", seed: 5 });
        const rec = P.Wild.forDeparture(scratch, pk, "sun", 1 + h * 977 + t * 131, 1.7e12 + ((h * cfg.trips + t) % 24) * 3600000);
        if (!rec) continue;
        const pool = rec.pool.slice();
        const walk = { catch: 0, walk: 0 };
        for (let m = 0; m < cfg.meet && pool.length; m++) {
          let roll = rnd() * pool.reduce((x, e) => x + e[2], 0),
            i = 0;
          while (i < pool.length - 1 && (roll -= pool[i][2]) >= 0) i++;
          const e = pool.splice(i, 1)[0];
          const fresh = !known.has(e[0]);
          known.add(e[0]);
          if (rnd() < cfg.catchRate) {
            add("catch", 5);
            if (!caught.has(e[0])) {
              caught.add(e[0]);
              add("dex", (fresh ? DX.seen : 0) + DX.caught + DX.friend * cfg.friend + DX.evolved * cfg.evolve);
            }
          } else {
            walk.walk += 2;
            if (fresh) add("sighting", DX.seen);
          }
        }
        add("walk", Math.min(30, walk.walk));
      }
      // visitor requests: tier mix by rank (the board offers easy ones early), the real research table
      for (let r = 0; r < cfg.requests; r++) {
        const x = rnd(),
          tier = x < 0.45 ? 1 : x < 0.85 ? 2 : 3;
        add("requests", P.RequestsConfig.REWARD.rp[tier][rank - 1]);
      }
      // conservation release: a level 5 newcomer of rarity 2 (base 3, first release of its species +3), at most the daily cap a day
      const day = Math.floor(h / 6); // six play hours make a "day" of play
      if (day !== relDay) (relDay = day), (relToday = 0);
      for (let r = 0; r < cfg.releases; r++) {
        const pay = Math.min(ER.base[1] + ER.first, ER.dailyCap - relToday);
        if (pay > 0) (relToday += pay), add("release", pay);
      }
      add("survivor", cfg.survivor);
      total += gain;
      perHour.push(Math.round(gain * 10) / 10);
      cumulative.push(Math.round(total * 10) / 10);
      for (const [name, need] of Object.entries(targets)) if (!(name in hoursTo) && total >= need) hoursTo[name] = Math.round(((h + (need - (total - gain)) / gain) * 10)) / 10;
    }
    for (const name of Object.keys(targets)) if (!(name in hoursTo)) hoursTo[name] = null;
    for (const k of Object.keys(by)) by[k] = Math.round(by[k] * 10) / 10;
    return { hours, perHour, bySource: by, cumulative, hoursTo, species: { seen: known.size, caught: caught.size }, tree: RC.TOTAL, params: cfg };
  };

  D.research = research;
})();
