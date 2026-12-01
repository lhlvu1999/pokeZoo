/* ============ explore/session.js — the expedition run: state machine, serialisation, rewards ============
 * ADAPTER INTERFACE (design doc 5.6.13). The park never reaches inside js/explore/; it only uses this:
 *
 *   const session = G.Explore.start({
 *     seed,                 // integer; the caller stores it with the expedition (a reload cannot re-roll)
 *     biome,                // 'meadow' | 'forest' | 'lake' | 'cave'
 *     region,               // park region id, echoed in the result (e.g. 'meadow_trail')
 *     team: [{ id, dex, role, level, friendship, stamina, types, name?, cdMul?, restMul?, energyCut?, lead? }],   // the three members (cdMul 0.5..1 and restMul 1..2: optional multipliers of the ability cooldowns and the camps' stamina; energyCut 0..2: energy its ability costs less; lead: informative, the first member leads)
 *     supplies: { berries, balls, medicine, bait, tools },                  // what the park packs
 *     rules: { size?, weather?, wildPool?, rarePool?, wildSpread?, objectives?, field?, legend? },          // all optional (field, legend: see below)
 *     onEncounter(e) {},    // e = { wildId, dex, name, temperament, rare, ambushed, approachOptions, position, modifiers, shiny? }
 *     onFinish(result) {}   // called exactly once, see below
 *   });
 *   session.update(dt, input);       // input: G.Explore.Team.readInput() (or built by hand), see Team.idle()
 *   session.draw(ctx);               // draws world + HUD on a canvas context (screen = canvas size)
 *   session.resolveEncounter({ outcome, caught?, suppliesUsed?, staminaCost? });
 *                                    // outcome: 'caught' | 'calmed' | 'observed' | 'fled' | 'left'
 *                                    // caught = { dex, lvl, method:'peaceful'|'battle' }; a scene that knocked a shiny out adds knocked: true
 *   A rules.wildPool entry flagged `shiny: true` is ONE extra wild Pokémon (plain data; config.js SHINY: more skittish, seen from farther,
 *   it slips away a while after it was first seen). The module draws it with the shiny sheets; it knows nothing else about shinies.
 *   rules.field = { reveal?, spot?, ambush? }: three small optional bonuses the host may pass (the park's research: Research.effect). With none, nothing
 *   changes. reveal (0..0.25) is the share of the map that starts on the minimap, round the start; spot (0..2) tiles more to the Scout's Spot;
 *   ambush (0..2) energy less lost to an ambush. It lives in the serialised rules, so a run resumed later keeps the bonuses it began with.
 *   rules.legend = { active: true, guardian: { dex, name?, spot? } }: the park's legend trails. The guardian is ONE extra calm wild Pokémon placed
 *   two to six tiles from the landmark (or on `spot`), shown with a crown and a glow, that never leaves, flees or chases; touching it calls
 *   onEncounter({ ..., legend: true, kind: 'legend' }) and the host plays its own scene, then resolveEncounter({ outcome: 'calmed' | 'left' }).
 *   The result then carries legend: { met }. Without the rule nothing changes (same map, same rolls, same result).
 *   session.retreat();               // recall the team at once ('retreated')
 *   const data = session.serialize();            // plain JSON; map is re-generated from the seed
 *
 * OPTIONAL DEBUG HOOKS. `cfg.debug` (start / resume) may be an object; with none (production) nothing below changes:
 *   { reveal, infinite, noHazards, freeAbilities, speed, world(ctx, sess, cam), screen(ctx, sess, w, h) }
 *   reveal         the fog of war is off (every tile counts as seen)       infinite       energy and stamina are never spent
 *   noHazards      terrain hazards and weather deal no harm                 freeAbilities  no cooldown, no energy, no stamina cost
 *   speed          multiplier of the walking speed                          world / screen  extra drawing in world / screen space
 * It lives only in the running session (serialize() does not write it): the page that sets it passes it again on resume.
 *   const again = G.Explore.resume(data, { onEncounter, onFinish });   // exact same future
 *
 *   result = {
 *     outcome: 'returned' | 'retreated' | 'exhausted',
 *     trailComplete,                 // left through the RETURN gate
 *     resources: { berries, herbs, ore, wood, coins, balls, rp },
 *     team: [{ id, dex, staminaStart, staminaLeft, staminaCost, status: ['burn', ...] }],
 *     staminaCost: { id: n }, statusLeft: { id: ['burn', ...] },   // the same, keyed by member id
 *     suppliesUsed, suppliesLeft,    // { berries, balls, medicine, bait, tools }
 *     clues: { dex: n }, sightings: [dex], caught: [{ dex, lvl, method, shiny? }], rescued: [{ dex, method }],
 *     shiny?: { dex, seen, gone },   // the trip's shiny wild Pokémon (when the rules placed one): was it seen, did it leave
 *     objectives: { haul, sighting, landmark, rescue },   // booleans
 *     reputation,                    // hint (number) for the park's reputation, objectives only
 *     summary: ['...'],              // lines for a report screen
 *     gathered: [{ id, kind }],      // the resource sites gathered (park: evolution finds roll once per site)
 *     seed, biome, region, timeSec, stats
 *   }
 *
 * Failure rules (5.6.11): no Pokemon is ever removed or fainted; stamina never drops below 0; catches,
 * rescues, clues and sightings are kept in EVERY outcome; only an 'exhausted' run loses 25% of the
 * gathered resources. Everything is deterministic: the map comes from the seed, every roll from the
 * run RNG saved in serialize(), every timer from the run clock, so resume() replays the same future.
 */
G.Explore = G.Explore || {};
G.Explore.Session = (() => {
  const C = G.Explore.Config,
    S = C.STAMINA,
    MG = G.Explore.MapGen,
    R = G.Explore.Rng;
  const TS = C.TS;
  const E = () => G.Explore;
  const RES = C.RESOURCES;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

  // Fog of war is stored as a hex string (one bit per tile).
  function packBits(a) {
    let s = "";
    for (let i = 0; i < a.length; i += 4)
      s += (
        (a[i] ? 8 : 0) |
        (a[i + 1] ? 4 : 0) |
        (a[i + 2] ? 2 : 0) |
        (a[i + 3] ? 1 : 0)
      ).toString(16);
    return s;
  }
  function unpackBits(s, n) {
    const a = new Uint8Array(n);
    for (let i = 0; i < s.length && i * 4 < n; i++) {
      const v = parseInt(s[i], 16) || 0;
      a[i * 4] = (v >> 3) & 1;
      a[i * 4 + 1] = (v >> 2) & 1;
      a[i * 4 + 2] = (v >> 1) & 1;
      a[i * 4 + 3] = v & 1;
    }
    return a;
  }

  /** Team members from the caller's data, with safe defaults. */
  function makeMember(src, i) {
    const dex = G.DEX_BY && G.DEX_BY[+src.dex];
    const role = C.ROLES.includes(src.role) ? src.role : "Battler";
    const types = (
      Array.isArray(src.types) && src.types.length
        ? src.types
        : (dex && dex.types) || ["normal"]
    ).map((t) => String(t).toLowerCase());
    return {
      id: src.id != null ? src.id : i + 1,
      dex: +src.dex || 1,
      name: String(
        src.name || src.nick || (dex && dex.name) || "#" + src.dex,
      ).slice(0, 24),
      role,
      level: clamp(num(src.level, 5), 1, 100),
      friendship: clamp(num(src.friendship, 0), 0, 100),
      cdMul: clamp(num(src.cdMul, 1), 0.5, 1), // optional multipliers the host may pass (an inherited trait): ability cooldowns, camp rest
      restMul: clamp(num(src.restMul, 1), 1, 2),
      energyCut: clamp(num(src.energyCut, 0), 0, 2), // optional: energy points its own ability costs less (the host passes it: a favourite partner); 0 = none
      types,
      stamina0: clamp(num(src.stamina, S.indMax), 0, S.indMax),
      stamina: clamp(num(src.stamina, S.indMax), 0, S.indMax),
      x: 0,
      y: 0,
      face: -Math.PI / 2,
      cd: 0,
      st: {},
      wet: 0,
      wadeT: 0,
      stuck: 0,
      ft: -1, // last tile the fog was revealed from
    };
  }

  class Session {
    constructor(cfg, data) {
      this.cb = { onEncounter: cfg.onEncounter, onFinish: cfg.onFinish };
      this.debug =
        cfg.debug && typeof cfg.debug === "object" ? cfg.debug : null; // optional test hooks, see the header
      this.fxq = [];
      this.focus = null;
      this.hazSpeed = 1;
      this.sprinting = false;
      this.leaderMoving = false;
      this.viewT = 0; // render-only clock
      this.seenRev = 0; // bumps whenever the fog changes (the minimap redraws on it)
      if (data) this.load(data);
      else this.init(cfg);
    }

    // ---------------- creation ----------------

    init(cfg) {
      this.seed = cfg.seed | 0 || 1;
      this.biome = C.BIOMES[cfg.biome] ? cfg.biome : "meadow";
      this.region = String(cfg.region || "");
      this.rules = JSON.parse(JSON.stringify(cfg.rules || {}));
      const src = (Array.isArray(cfg.team) ? cfg.team : []).slice(0, 3);
      this.members = src.map(makeMember);
      if (!this.members.length) throw new Error("G.Explore.start needs a team");
      this.map = MG.generate({
        seed: this.seed,
        biome: this.biome,
        size: this.rules.size,
        rules: this.rules,
      });
      this.size = this.map.size;
      this.t = 0;
      this.steps = 0;
      this.rng = R.make(R.mix("run", this.seed, this.biome));
      this.mode = "explore";
      this.leaderIdx = 0;
      this.sprintOn = false;
      const avg =
        this.members.reduce((s, m) => s + m.stamina / S.indMax, 0) /
        this.members.length;
      this.poolMax = Math.round(S.poolMin + (S.poolMax - S.poolMin) * avg);
      this.pool = this.poolMax;
      this.exhaustT = 0;
      this.supplies = E().Supplies.clean(cfg.supplies);
      this.used = {};
      for (const k of Object.keys(C.SUPPLIES)) this.used[k] = 0;
      this.res = {};
      for (const k of RES) this.res[k] = 0;
      this.open = new Set();
      this.taken = new Set();
      this.found = new Set();
      this.revealed = new Set();
      this.campUses = this.map.camps.map((c) => c.uses);
      this.wild = E().Wild.create(this.map, this.rules);
      this.legendMet = false; // rules.legend: the guardian of a legend trail was met (its trust scene was played)
      this.seen = new Uint8Array(this.map.w * this.map.h);
      this.boost = null;
      this.baits = [];
      this.nextBait = 1;
      const wid = E().Hazards.pickWeather(this.map, this.rules);
      this.weather = { id: wid, strikeT: 0, strike: null };
      if (C.WEATHER[wid].strikeEvery)
        this.weather.strikeT = this.rng.range(
          C.WEATHER[wid].strikeEvery[0],
          C.WEATHER[wid].strikeEvery[1],
        );
      this.enc = null;
      this.act = null;
      this.clues = {};
      this.sightings = [];
      this.caught = [];
      this.rescued = [];
      this.obj = E().Objectives.create(this.map);
      this.log = [];
      this.stats = {
        dist: 0,
        sprintT: 0,
        poolSpent: 0,
        gathers: 0,
        abilities: 0,
        cleared: 0,
        rests: 0,
        ambushes: 0,
        encounters: 0,
      };
      this.result = null;
      const sp = this.map.start.spawn;
      this.members.forEach((m, i) => {
        m.x = (sp.tx + 0.5) * TS + (i - 1) * 12;
        m.y = (sp.ty + 0.5) * TS + i * 6;
      });
      this.trail = [{ x: this.members[0].x, y: this.members[0].y }];
      this.revealAll();
      const startShare = this.field("reveal", 0.25);
      if (startShare > 0) {
        // the start of the minimap: the disc round the gate grows until `startShare` of the map's area is newly on it (a disc cut by the
        // map's edge, or one that overlaps what the team already sees, is simply a little wider)
        const area = this.map.w * this.map.h,
          count = () => this.seen.reduce((t, v) => t + v, 0),
          target = count() + Math.round(startShare * area);
        for (let r = this.vision() + 0.5; r < Math.max(this.map.w, this.map.h) && count() < target; r += 0.5)
          this.revealArea(this.members[0].x, this.members[0].y, r);
      }
      this.say(
        `${this.map.name} expedition begins. ${C.WEATHER[wid].name}.${this.todName() && this.rules.tod !== "day" ? " " + this.todName() + "." : ""}`,
        "info",
      );
    }

    /** Restores a serialised run (the map is regenerated from the seed). */
    load(d) {
      this.seed = d.seed | 0 || 1;
      this.biome = C.BIOMES[d.biome] ? d.biome : "meadow";
      this.region = String(d.region || "");
      this.rules = d.rules || {};
      this.map = MG.generate({
        seed: this.seed,
        biome: this.biome,
        size: this.rules.size,
        rules: this.rules,
      });
      this.size = this.map.size;
      this.t = num(d.t);
      this.steps = num(d.steps) | 0;
      this.rng = R.make(1);
      this.rng.state = num(d.rng) >>> 0;
      this.mode = ["explore", "encounter", "finished"].includes(d.mode)
        ? d.mode
        : "explore";
      this.leaderIdx = clamp(num(d.leaderIdx) | 0, 0, d.members.length - 1);
      this.sprintOn = !!d.sprintOn;
      this.poolMax = num(d.poolMax, S.poolMax);
      this.pool = clamp(num(d.pool), 0, this.poolMax);
      this.exhaustT = num(d.exhaustT);
      this.supplies = E().Supplies.clean(d.supplies);
      this.used = Object.assign({}, d.used);
      this.res = {};
      for (const k of RES) this.res[k] = Math.max(0, num(d.res && d.res[k]));
      this.open = new Set(d.open || []);
      this.taken = new Set(d.taken || []);
      this.found = new Set(d.found || []);
      this.revealed = new Set(d.revealed || []);
      this.campUses = (d.campUses || []).slice();
      this.members = d.members.map((m) =>
        Object.assign(makeMember(m, 0), {
          x: m.x,
          y: m.y,
          face: m.face,
          cd: m.cd,
          st: Object.assign({}, m.st),
          wet: m.wet,
          wadeT: m.wadeT,
          stuck: m.stuck,
          ft: m.ft,
          stamina0: m.stamina0,
          stamina: m.stamina,
        }),
      );
      this.trail = (d.trail || []).map((p) => ({ x: p.x, y: p.y }));
      this.wild = (d.wild || []).map((w) => Object.assign({}, w));
      this.legendMet = !!d.legendMet;
      this.seen = unpackBits(d.seen || "", this.map.w * this.map.h);
      this.boost = d.boost ? Object.assign({}, d.boost) : null;
      this.baits = (d.baits || []).map((b) => Object.assign({}, b));
      this.nextBait = num(d.nextBait, 1);
      this.weather = {
        id: d.weather.id,
        strikeT: num(d.weather.strikeT),
        strike: d.weather.strike ? Object.assign({}, d.weather.strike) : null,
      };
      this.enc = d.enc
        ? { wildId: d.enc.wildId, ambushed: !!d.enc.ambushed }
        : null;
      this.act = d.act
        ? Object.assign({}, d.act, { data: Object.assign({}, d.act.data) })
        : null;
      this.clues = Object.assign({}, d.clues);
      this.sightings = (d.sightings || []).slice();
      this.caught = (d.caught || []).map((c) => Object.assign({}, c));
      this.rescued = (d.rescued || []).map((c) => Object.assign({}, c));
      this.obj = JSON.parse(JSON.stringify(d.obj));
      this.log = (d.log || []).map((l) => Object.assign({}, l));
      this.stats = Object.assign({}, d.stats);
      this.result = d.result || null;
      this.hazSpeed = num(d.hazSpeed, 1);
      this.sprinting = !!d.sprinting;
      this.leaderMoving = !!d.leaderMoving;
      if (this.mode !== "finished") this.computeFocus();
      this.nextBait = num(d.nextBait, 1);
    }

    /** The time of day of the walk (rules.tod, config.js TOD): its name, or '' when the host gave none (daylight, as ever). */
    todName() {
      const t = C.TOD[this.rules && this.rules.tod];
      return t ? t.name : "";
    }

    /** Re-announces a pending encounter after a resume (the caller shows its scene again). */
    reannounce() {
      if (this.mode !== "encounter" || !this.enc) return;
      const w = this.wild.find((q) => q.id === this.enc.wildId);
      if (w && this.cb.onEncounter)
        this.cb.onEncounter(
          E().Wild.encounterPayload(this, w, this.enc.ambushed),
        );
    }

    // ---------------- helpers used by the other modules ----------------

    leader() {
      return this.members[this.leaderIdx];
    }
    nameOf(m) {
      return m.name;
    }
    /**
     * The first-walk strip (HUD): the host switches it on for a park's first walk and gets `done` called once when it goes (a tap on it, or
     * C.TIPS.autoSec seconds of walking). Render-only: never saved, and a session nobody called this on never shows it.
     */
    setTips(on, done) {
      this.tips = !!on;
      this.tipsDone = typeof done === "function" ? done : null;
    }
    dismissTips() {
      if (!this.tips) return;
      this.tips = false;
      const f = this.tipsDone;
      this.tipsDone = null;
      if (f) f();
    }
    /** The Pocket panel (HUD): open for a while on the render clock, never saved. A use of a supply from it keeps it open. */
    pocketOpen() {
      return (this.pocketUntil || 0) > this.viewT;
    }
    togglePocket() {
      this.pocketUntil = this.pocketOpen() ? 0 : this.viewT + C.POCKET.openFor;
    }
    carrying() {
      return this.obj.rescue.state === "carrying";
    }
    staminaCap() {
      return S.indMax;
    }
    /** Spends team energy; every point also wears each member's own stamina a little. */
    spend(n) {
      if (!(n > 0) || (this.debug && this.debug.infinite)) return;
      this.pool = Math.max(0, this.pool - n);
      this.stats.poolSpent += n;
      for (const m of this.members)
        m.stamina = Math.max(0, m.stamina - n * S.indShare);
    }
    gain(n) {
      this.pool = Math.min(this.poolMax, this.pool + n);
    }
    useSupply(k, n) {
      const q = Math.min(n, this.supplies[k] || 0);
      this.supplies[k] -= q;
      this.used[k] = (this.used[k] || 0) + q;
    }
    say(text, kind = "info") {
      if (kind === "warn") C.sound("warn"); // (a refused action, a closed way)
      this.log.push({ t: Math.round(this.t * 10) / 10, text, kind });
      if (this.log.length > 30) this.log.shift();
    }
    fx(ev) {
      if (this.fxq.length < 80) this.fxq.push(ev);
    }
    drainFx() {
      const q = this.fxq;
      this.fxq = [];
      return q;
    }
    addClue(dex) {
      this.clues[dex] = Math.min(3, (this.clues[dex] || 0) + 1);
    }
    recordSighting(dex) {
      if (!this.sightings.includes(dex)) this.sightings.push(dex);
    }
    completeSighting(w) {
      if (this.obj.sighting.done) return;
      this.obj.sighting.done = true;
      this.addClue(w.dex);
      this.say(
        `${this.rules && this.rules.lead ? "Rare lead found!" : "Rare sighting!"} You observed a ${E().Wild.nameOf(w)} without disturbing it.`,
        "good",
      );
    }
    tendInjuredNear(x, y, r) {
      const inj = this.map.injured;
      if (
        inj &&
        this.obj.rescue.state === "none" &&
        Math.hypot((inj.tx + 0.5) * TS - x, (inj.ty + 0.5) * TS - y) <= r
      )
        E().Objectives.heal(this, "healed");
    }
    /** Vision radius in tiles. */
    vision() {
      const B = C.BIOMES[this.biome];
      let v = B.indoors ? C.VISION.cave : C.VISION.base;
      v *= E().Hazards.weatherVision(this);
      if (this.members.some((m) => m.role === "Scout" && m.stamina > 0))
        v += C.VISION.scout;
      return v;
    }
    /** One of the host's optional field bonuses (rules.field), a number in [0, max]; 0 when the host gave none. */
    field(key, max) {
      const f = this.rules && this.rules.field;
      const v = f && typeof f === "object" ? +f[key] : 0;
      return Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;
    }
    /** Marks the tiles within r tiles of a world point as seen. */
    revealArea(x, y, r) {
      const mp = this.map,
        tx = Math.floor(x / TS),
        ty = Math.floor(y / TS),
        ri = Math.ceil(r);
      for (let j = -ri; j <= ri; j++)
        for (let i = -ri; i <= ri; i++) {
          const X = tx + i,
            Y = ty + j;
          if (X < 0 || Y < 0 || X >= mp.w || Y >= mp.h || i * i + j * j > r * r)
            continue;
          this.seen[Y * mp.w + X] = 1;
        }
      this.seenRev++;
    }
    revealAll() {
      if (this.debug && this.debug.reveal) {
        if (!this.debugSeen) {
          this.seen.fill(1); // debug: the whole map counts as seen
          this.debugSeen = true;
          this.seenRev++;
        }
      } else this.debugSeen = false;
      const r = this.vision();
      for (const m of this.members) {
        const t = Math.floor(m.y / TS) * this.map.w + Math.floor(m.x / TS);
        if (m.ft !== t) {
          m.ft = t;
          this.revealArea(m.x, m.y, r);
        }
      }
    }

    // ---------------- encounters ----------------

    requestEncounter(w, ambushed) {
      if (this.mode !== "explore") return;
      this.mode = "encounter";
      this.enc = { wildId: w.id, ambushed: !!ambushed };
      this.act = null;
      this.stats.encounters++;
      if (ambushed) {
        this.stats.ambushes++;
        const hit = Math.max(0, S.ambush - this.field("ambush", 2)); // the host's "safer travel" (0 = the plain damage)
        this.spend(hit);
        // The attacker's type decides the status (wild attacks are a status source, 5.6.7).
        const victim = E().Wild.nearest(this, w).m,
          wt = E().Wild.dexOf(w.dex).types;
        const st =
          C.AMBUSH_STATUS[wt.find((t) => C.AMBUSH_STATUS[t])] ||
          C.AMBUSH_STATUS.default;
        const hurt = E().Status.give(victim, st);
        this.say(
          `${E().Wild.nameOf(w)} ambushes the team! -${hit} energy${hurt ? `, ${this.nameOf(victim)} is ${C.STATUS[st].name.toLowerCase()}` : ""}.`,
          "bad",
        );
        this.fx({
          t: "text",
          x: this.leader().x,
          y: this.leader().y - 50,
          text: `-${hit}`,
          color: "#ff6b5e",
        });
      }
      const payload = E().Wild.encounterPayload(this, w, !!ambushed);
      if (this.cb.onEncounter) this.cb.onEncounter(payload);
      else this.resolveEncounter({ outcome: "left" }); // no scene to show: back away
    }

    resolveEncounter(res) {
      if (this.mode !== "encounter" || !this.enc) return false;
      const w = this.wild.find((q) => q.id === this.enc.wildId);
      this.mode = "explore";
      this.enc = null;
      if (w) E().Wild.resolve(this, w, res || {});
      return true;
    }

    // ---------------- interaction ----------------

    /** What the interact button would do right now (shown as the prompt). */
    computeFocus() {
      const l = this.leader(),
        mp = this.map,
        cands = [];
      const dT = (x, y) => Math.hypot(x - l.x, y - l.y) / TS;
      const push = (kind, id, d, extra) =>
        cands.push(Object.assign({ kind, id, d }, extra));
      for (const o of mp.obstacles) {
        if (this.open.has(o.id)) continue;
        let d = Infinity;
        for (const [tx, ty] of o.tiles)
          d = Math.min(d, dT((tx + 0.5) * TS, (ty + 0.5) * TS));
        if (d <= C.MOVE.interact) {
          const p = E().Traversal.plan(this, o);
          push("obstacle", o.id, d, {
            label: p.ok ? p.label : p.label,
            ok: p.ok,
            why: p.why,
            cost: p.cost,
            kind2: o.kind,
            plan: p.method,
          });
        }
      }
      for (const s of mp.sites) {
        if (this.taken.has(s.id)) continue;
        const d = dT((s.tx + 0.5) * TS, (s.ty + 0.5) * TS);
        if (d <= C.MOVE.interact)
          push("site", s.id, d, {
            label: `Gather: ${C.SITES[s.kind].name} (${E().Objectives.describe(this.yieldOf(s.yield, true))})`,
            ok: true,
            cost: S.gather,
            hazard: s.hazard,
          });
      }
      for (const c of mp.camps) {
        const d = dT((c.tx + 0.5) * TS, (c.ty + 0.5) * TS);
        if (d <= 2.4) {
          const r = E().Camps.canRest(this, c);
          push("camp", c.id, d, {
            label: r.ok
              ? `Rest at the camp (${E().Camps.usesLeft(this, c)} use${E().Camps.usesLeft(this, c) === 1 ? "" : "s"} left)`
              : "Camp used up",
            ok: r.ok,
            why: r.why,
          });
        }
      }
      const gate = (g, kind, label) => {
        const d = dT((g.tx + 0.5) * TS, (g.ty + 0.5) * TS);
        if (d <= 2.2) push("gate", kind, d, { label, ok: true });
      };
      gate(
        mp.start,
        "start",
        "Leave through the start gate (return to the park)",
      );
      const u = E().Objectives.haulUnits(this.res);
      gate(
        mp.ret,
        "return",
        `Leave through the return gate (haul ${Math.min(u, this.obj.haul.need)}/${this.obj.haul.need})`,
      );
      if (mp.landmark && !this.obj.landmark.done) {
        const d = dT((mp.landmark.tx + 0.5) * TS, (mp.landmark.ty + 0.5) * TS);
        if (d <= 2.2)
          push("landmark", 0, d, {
            label: `Survey the ${mp.landmark.name}`,
            ok: true,
          });
      }
      if (mp.injured && this.obj.rescue.state === "none") {
        const d = dT((mp.injured.tx + 0.5) * TS, (mp.injured.ty + 0.5) * TS);
        const nm = E().Wild.dexOf(mp.injured.dex).name;
        if (d <= 2.2)
          push("injured", 0, d, {
            label:
              this.supplies.medicine > 0
                ? `Heal the injured ${nm} (1 Medicine)`
                : `Carry the injured ${nm} home`,
            ok: true,
          });
      }
      for (const w of this.wild) {
        if (w.gone || w.follow || w.cool > this.t) continue; // (a pack's followers are never met on their own)
        const d = dT(w.x, w.y);
        if (d <= C.MOVE.approach)
          push("wild", w.id, d, {
            label: w.legend
              ? `Meet the guardian ${E().Wild.nameOf(w)}`
              : `Approach ${E().Wild.nameOf(w)} (${C.TEMPERS[w.temper].label.toLowerCase()})`,
            ok: true,
          });
      }
      cands.sort((a, b) => a.d - b.d);
      this.focus = cands[0] || null;
    }

    doInteract() {
      const f = this.focus;
      if (!f || this.act) return;
      if (!f.ok) {
        this.say(f.why || "Not possible right now.", "warn");
        return;
      }
      const mp = this.map;
      if (f.kind === "obstacle") {
        const o = mp.obstacles[f.id],
          p = E().Traversal.plan(this, o);
        if (!p.ok) return this.say(p.why, "warn");
        E().Traversal.open(this, o, p.method, p.by);
        this.startAct("clear", 0.6, {});
      } else if (f.kind === "site") {
        this.startAct("gather", 1, { id: f.id });
      } else if (f.kind === "camp") {
        this.startAct("rest", C.CAMP.restTime, { id: f.id });
        this.say("The team settles down by the fire...", "info");
      } else if (f.kind === "gate") {
        E().Objectives.arriveAtGate(this);
        this.finish("returned", f.id);
      } else if (f.kind === "landmark") {
        this.startAct("survey", C.OBJECTIVES.landmarkTime, {});
        this.say("You study the landmark carefully...", "info");
      } else if (f.kind === "injured") {
        if (this.supplies.medicine > 0) {
          this.useSupply("medicine", 1);
          E().Objectives.heal(this, "medicine");
        } else E().Objectives.carry(this);
      } else if (f.kind === "wild") {
        const w = this.wild.find((q) => q.id === f.id);
        if (w) this.requestEncounter(w, false);
      }
    }

    startAct(kind, dur, data) {
      this.act = { kind, t: 0, dur, data };
    }

    /** Applies the result of a finished busy action. */
    endAct() {
      const a = this.act;
      this.act = null;
      const mp = this.map;
      if (a.kind === "gather") {
        const s = mp.sites[a.data.id];
        if (!s || this.taken.has(s.id)) return;
        this.taken.add(s.id);
        this.spend(S.gather);
        this.stats.gathers++;
        const give = this.addYield(s.yield, true);
        const sx = (s.tx + 0.5) * TS,
          sy = (s.ty + 0.5) * TS;
        this.fx({ t: "burst", x: sx, y: sy - 8, color: "#f4d65c", n: 12 });
        this.gainFx(this.lastYield, sx, sy);
        this.say(`Gathered ${give}.`, "good");
      } else if (a.kind === "rest") {
        E().Camps.applyRest(this, mp.camps[a.data.id]);
      } else if (a.kind === "survey") {
        E().Objectives.surveyDone(this);
      }
    }

    /** What a yield object is worth now: { kind: n } (boost = the Gatherer passive and Forage apply). Pure: nothing is added. */
    yieldOf(y, boost) {
      let mult = 1;
      if (boost) {
        if (
          this.members.some(
            (m) => m.role === "Gatherer" && m.stamina >= S.spentBelow,
          )
        )
          mult += C.PASSIVE.gathererYield;
        if (this.boost && this.boost.until > this.t)
          mult += this.boost.mult - 1;
      }
      const out = {};
      for (const k in y) out[k] = Math.ceil(y[k] * mult - 1e-9);
      return out;
    }

    /**
     * Adds a yield object to the haul. boost = apply Gatherer passive and Forage. Returns a readable string, and leaves what was added in
     * `lastYield` (the floating "+3 berries" of the screen reads it). The message that the haul is big enough is said once, when it is.
     */
    addYield(y, boost) {
      const got = this.yieldOf(y, boost),
        before = E().Objectives.haulUnits(this.res);
      const parts = [];
      for (const k in got) {
        const n = got[k];
        this.res[k] = (this.res[k] || 0) + n;
        parts.push(
          `${n} ${k === "rp" ? "research" : k === "balls" ? "Poké Ball" + (n > 1 ? "s" : "") : k}`,
        );
      }
      this.lastYield = got;
      const need = this.obj.haul.need;
      if (before < need && E().Objectives.haulUnits(this.res) >= need)
        this.say("The haul is big enough for the trail bonus: leave through the return gate.", "good");
      return parts.join(", ");
    }

    /** Floating "+3 berries" over a spot for what was just added (one line per kind, each a little higher). */
    gainFx(got, x, y) {
      let i = 0;
      for (const k in got) {
        if (!got[k]) continue;
        this.fx({ t: "text", x, y: y - 26 - i * 14, text: `+${got[k]} ${E().Objectives.labelOf(k).toLowerCase()}`, color: E().Objectives.colorOf(k) });
        i++;
      }
    }

    // ---------------- the simulation ----------------

    /** Advances the run. `input` as built by G.Explore.Team.readInput() / Team.idle(). */
    update(dt, input) {
      if (this.mode === "finished") return;
      input = input || E().Team.idle();
      dt = clamp(num(dt), 0, 0.5);
      this.viewT += dt;
      // Edge-triggered actions apply once per call; long frames are cut into small steps.
      const n = Math.max(1, Math.ceil(dt / C.MOVE.simStep));
      for (let i = 0; i < n; i++) {
        this.step(dt / n, input, i === 0);
        if (this.mode === "finished") return;
      }
    }

    handleEdges(input) {
      const T = E().Team;
      if (input.sprintToggle) this.sprintOn = !this.sprintOn;
      if (input.pocket) this.togglePocket();
      if (input.tipsOff) this.dismissTips();
      if (input.item && this.pocketOpen()) this.pocketUntil = this.viewT + C.POCKET.openFor;
      if (input.retreat) {
        // Asking twice within 3 s confirms (the HUD shows "Confirm retreat?").
        if ((this.retreatAskUntil || 0) > this.viewT) return this.retreat();
        this.retreatAskUntil = this.viewT + 3;
        this.say(
          "Retreat again to recall the team. You keep everything you gathered.",
          "warn",
        );
      }
      if (this.mode !== "explore") return;
      if (input.switchLeader) T.switchLeader(this);
      if (
        input.leaderTo != null &&
        this.members[input.leaderTo] &&
        this.members[input.leaderTo].stamina > 0 &&
        input.leaderTo !== this.leaderIdx
      ) {
        this.leaderIdx = input.leaderTo;
        this.trail = [{ x: this.leader().x, y: this.leader().y }];
        this.say(`${this.nameOf(this.leader())} takes the lead.`, "info");
      }
      for (let i = 0; i < 3; i++) {
        if (!input.ability || !input.ability[i] || i >= this.members.length)
          continue;
        if (this.act) {
          this.say("Wait until the team is done.", "warn");
          continue;
        }
        const r = E().Abilities.use(this, i);
        if (!r.ok) this.say(r.why, "warn");
      }
      if (input.item && !this.act) {
        const r =
          input.item === "berries"
            ? E().Supplies.eatBerry(this)
            : input.item === "medicine"
              ? E().Supplies.useMedicine(this)
              : input.item === "bait"
                ? E().Supplies.dropBait(this)
                : { ok: true };
        if (!r.ok) this.say(r.why, "warn");
      }
      if (input.interact) this.doInteract();
    }

    step(h, input, edge) {
      if (this.mode !== "explore") return;
      if (edge) {
        this.handleEdges(input);
        if (this.mode !== "explore") return;
      }
      this.t += h;
      this.steps++;
      if (this.tips && this.t >= C.TIPS.autoSec) this.dismissTips();
      const frozen = !!this.act;
      E().Team.update(this, h, input, frozen);
      if (this.act) {
        this.act.t += h;
        if (this.act.t >= this.act.dur) this.endAct();
      }
      E().Abilities.update(this, h);
      for (const m of this.members) {
        E().Status.tick(this, m, h);
        this.spend(E().Status.drain(m) * h);
      }
      E().Hazards.updateZones(this, h);
      E().Hazards.updateWeather(this, h);
      E().Wild.update(this, h);
      if (this.mode !== "explore") return; // an encounter began
      this.baits = this.baits.filter((b) => b.until > this.t);
      if (this.boost && this.boost.until <= this.t) this.boost = null;
      this.pickups();
      this.revealAll();
      // Out of energy: a grace period, then the team heads home on its own.
      if (this.pool <= 0) {
        if (this.exhaustT === 0)
          this.say(
            "The team is worn out! Eat a berry, use medicine or find a camp, or head home.",
            "bad",
          );
        this.exhaustT += h;
        if (this.exhaustT >= S.exhaustGrace) return this.finish("exhausted");
      } else this.exhaustT = 0;
      if (this.members.every((m) => m.stamina <= 0))
        return this.finish("exhausted");
      this.computeFocus();
    }

    /** Hidden items are picked up by walking over them. */
    pickups() {
      const l = this.leader();
      for (const hd of this.map.hidden) {
        if (this.found.has(hd.id)) continue;
        if (
          Math.hypot((hd.tx + 0.5) * TS - l.x, (hd.ty + 0.5) * TS - l.y) <=
          C.MOVE.pickup * TS
        ) {
          this.found.add(hd.id);
          C.sound("hidden");
          const s = this.addYield(hd.yield, false);
          this.say(`Found a hidden item: ${s}.`, "good");
          this.gainFx(this.lastYield, (hd.tx + 0.5) * TS, (hd.ty + 0.5) * TS);
          this.fx({
            t: "twinkle",
            x: (hd.tx + 0.5) * TS,
            y: (hd.ty + 0.5) * TS,
          });
          this.fx({
            t: "burst",
            x: (hd.tx + 0.5) * TS,
            y: (hd.ty + 0.5) * TS - 8,
            color: "#fff3a8",
            n: 10,
          });
        }
      }
    }

    // ---------------- ending ----------------

    /** Recalls the team at once. It costs a walk-back to the nearest gate but keeps everything. */
    retreat() {
      if (this.mode === "finished") return false;
      if (this.mode === "encounter") this.resolveEncounter({ outcome: "left" });
      this.finish("retreated");
      return true;
    }

    finish(outcome, gate) {
      if (this.mode === "finished") return;
      this.mode = "finished";
      this.act = null;
      const l = this.leader();
      if (outcome === "retreated") {
        const dStart =
          Math.hypot(
            (this.map.start.tx + 0.5) * TS - l.x,
            (this.map.start.ty + 0.5) * TS - l.y,
          ) / TS;
        const dRet =
          Math.hypot(
            (this.map.ret.tx + 0.5) * TS - l.x,
            (this.map.ret.ty + 0.5) * TS - l.y,
          ) / TS;
        const cost = Math.min(
          S.retreatMax,
          S.retreatPerTile * Math.min(dStart, dRet),
        );
        for (const m of this.members) m.stamina = Math.max(0, m.stamina - cost);
        this.walkBack = Math.round(cost * 100) / 100;
      }
      const rw = E().Objectives.rewards(this, outcome, gate);
      const keep = outcome === "exhausted" ? C.REWARD.exhaustedKeep : 1;
      const resources = {};
      for (const k of RES)
        resources[k] =
          k === "rp" ? this.res[k] : Math.floor(this.res[k] * keep);
      resources.rp += rw.rp;
      resources.coins += rw.coins;
      const r2 = (x) => Math.round(x * 100) / 100;
      const team = this.members.map((m) => ({
        id: m.id,
        dex: m.dex,
        staminaStart: m.stamina0,
        staminaLeft: r2(m.stamina),
        staminaCost: r2(Math.max(0, m.stamina0 - m.stamina)),
        status: E()
          .Status.list(m)
          .filter((s) => s !== "tired"),
      }));
      const lost = {};
      for (const k of RES)
        if (this.res[k] > resources[k] && k !== "rp")
          lost[k] = this.res[k] - resources[k];
      const lines = [];
      lines.push(
        outcome === "returned"
          ? gate === "return"
            ? "The team made it through the return gate."
            : "The team came back through the start gate."
          : outcome === "retreated"
            ? "You called the team back. Everything gathered was kept."
            : "The team ran out of energy and limped home. Some of the haul was left behind.",
      );
      const got = RES.filter((k) => resources[k] > 0).map(
        (k) =>
          `${resources[k]} ${k === "rp" ? "research" : k === "balls" ? "Poké Balls" : k}`,
      );
      lines.push(
        got.length
          ? `Brought home: ${got.join(", ")}.`
          : "Brought home nothing this time, but everyone is safe.",
      );
      if (Object.keys(lost).length)
        lines.push(
          `Left behind: ${Object.keys(lost)
            .map((k) => `${lost[k]} ${k}`)
            .join(", ")}.`,
        );
      lines.push(...rw.lines);
      if (this.caught.length)
        lines.push(
          `Joined the team: ${this.caught.map((c) => (c.shiny ? "shiny " : "") + E().Wild.dexOf(c.dex).name).join(", ")}.`,
        );
      if (this.rescued.length)
        lines.push(
          `Rescued: ${this.rescued.map((c) => E().Wild.dexOf(c.dex).name).join(", ")}.`,
        );
      const clueN = Object.keys(this.clues).length;
      if (clueN) lines.push(`Clues noted about ${clueN} species.`);
      const used = Object.keys(this.used)
        .filter((k) => this.used[k] > 0)
        .map((k) => `${this.used[k]} ${C.SUPPLIES[k].label.toLowerCase()}`);
      lines.push(
        used.length
          ? `Supplies used: ${used.join(", ")}.`
          : "No supplies used.",
      );
      lines.push(
        `Stamina spent: ${team.map((t) => `${E().Wild.dexOf(t.dex).name} -${t.staminaCost}`).join(", ")}.`,
      );
      const shinyW = this.wild.find((q) => q.shiny);
      this.result = {
        outcome,
        trailComplete: outcome === "returned" && gate === "return",
        resources,
        team,
        staminaCost: Object.fromEntries(team.map((t) => [t.id, t.staminaCost])),
        statusLeft: Object.fromEntries(team.map((t) => [t.id, t.status])),
        suppliesUsed: Object.assign({}, this.used),
        suppliesLeft: Object.assign({}, this.supplies),
        clues: Object.assign({}, this.clues),
        sightings: this.sightings.slice(),
        caught: this.caught.map((c) => Object.assign({}, c)),
        rescued: this.rescued.map((c) => Object.assign({}, c)),
        // The trip's shiny (rules.wildPool `shiny`), if it was placed: was it seen, did it leave? (a catch is in `caught`)
        ...(shinyW ? { shiny: { dex: shinyW.dex, seen: shinyW.seenAt >= 0, gone: !!shinyW.gone } } : {}),
        // A legend trail's guardian (rules.legend): was it met? Only a trip that carries the rule says anything about it.
        ...(this.rules && this.rules.legend && this.rules.legend.active ? { legend: { met: !!this.legendMet } } : {}),
        objectives: {
          haul:
            outcome === "returned" &&
            gate === "return" &&
            E().Objectives.haulUnits(this.res) >= this.obj.haul.need,
          sighting: this.obj.sighting.done,
          landmark: this.obj.landmark.done,
          rescue: this.obj.rescue.state === "done",
        },
        reputation: r2(rw.rep),
        summary: lines,
        seed: this.seed,
        biome: this.biome,
        region: this.region,
        gathered: [...this.taken]
          .sort((a, b) => a - b)
          .slice(0, 80)
          .map((id) => ({
            id,
            kind: this.map.sites[id] ? this.map.sites[id].kind : "",
          })),
        timeSec: Math.round(this.t),
        stats: Object.assign({}, this.stats, { walkBack: this.walkBack || 0 }),
      };
      if (this.cb.onFinish) this.cb.onFinish(this.result);
    }

    // ---------------- save / draw ----------------

    serialize() {
      const m = this.map;
      return {
        v: C.VERSION,
        seed: this.seed,
        biome: this.biome,
        region: this.region,
        rules: this.rules,
        t: this.t,
        steps: this.steps,
        rng: this.rng.state,
        mode: this.mode,
        leaderIdx: this.leaderIdx,
        sprintOn: this.sprintOn,
        pool: this.pool,
        poolMax: this.poolMax,
        exhaustT: this.exhaustT,
        supplies: Object.assign({}, this.supplies),
        used: Object.assign({}, this.used),
        res: Object.assign({}, this.res),
        open: [...this.open],
        taken: [...this.taken],
        found: [...this.found],
        revealed: [...this.revealed],
        campUses: this.campUses.slice(),
        members: this.members.map((q) => ({
          id: q.id,
          dex: q.dex,
          name: q.name,
          role: q.role,
          level: q.level,
          friendship: q.friendship,
          types: q.types.slice(),
          stamina0: q.stamina0,
          stamina: q.stamina,
          x: q.x,
          y: q.y,
          face: q.face,
          cd: q.cd,
          st: Object.assign({}, q.st),
          wet: q.wet,
          wadeT: q.wadeT,
          stuck: q.stuck,
          ft: q.ft,
          // The host's optional multipliers (a trait, a favourite partner) are written only when they differ from the plain 1 / 1 / 0, so a trip
          // with none serialises exactly as before and a resumed trip keeps the bonuses it began with.
          ...(q.cdMul !== 1 ? { cdMul: q.cdMul } : {}),
          ...(q.restMul !== 1 ? { restMul: q.restMul } : {}),
          ...(q.energyCut > 0 ? { energyCut: q.energyCut } : {}),
        })),
        trail: this.trail.map((p) => ({ x: p.x, y: p.y })),
        wild: this.wild.map((w) => Object.assign({}, w)),
        ...(this.legendMet ? { legendMet: true } : {}),
        seen: packBits(this.seen.subarray(0, m.w * m.h)),
        boost: this.boost ? Object.assign({}, this.boost) : null,
        baits: this.baits.map((b) => Object.assign({}, b)),
        nextBait: this.nextBait,
        weather: {
          id: this.weather.id,
          strikeT: this.weather.strikeT,
          strike: this.weather.strike
            ? Object.assign({}, this.weather.strike)
            : null,
        },
        enc: this.enc ? Object.assign({}, this.enc) : null,
        act: this.act
          ? Object.assign({}, this.act, {
              data: Object.assign({}, this.act.data),
            })
          : null,
        clues: Object.assign({}, this.clues),
        sightings: this.sightings.slice(),
        caught: this.caught.map((c) => Object.assign({}, c)),
        rescued: this.rescued.map((c) => Object.assign({}, c)),
        obj: JSON.parse(JSON.stringify(this.obj)),
        log: this.log.map((l) => Object.assign({}, l)),
        stats: Object.assign({}, this.stats),
        hazSpeed: this.hazSpeed,
        sprinting: this.sprinting,
        leaderMoving: this.leaderMoving,
        result: this.result ? JSON.parse(JSON.stringify(this.result)) : null,
      };
    }

    draw(ctx) {
      E().Render.draw(this, ctx);
    }
  }

  return { Session, packBits, unpackBits };
})();

/** Starts a new expedition run. See the interface in the header of this file. */
G.Explore.start = (cfg) => new G.Explore.Session.Session(cfg, null);

/** Resumes a serialised run exactly where it was (an unresolved encounter is announced again). */
G.Explore.resume = (data, cfg) => {
  const s = new G.Explore.Session.Session(cfg || {}, data);
  s.reannounce();
  return s;
};
