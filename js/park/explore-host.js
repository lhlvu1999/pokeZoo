/* ============ explore-host.js — Pokemon Park: hosts the real-time expedition (js/explore/) ============
 * The walk is a standalone module with a small adapter (design doc 5.6.13). This file is the park's side:
 *
 *   PURE   input(p, exp)   what G.Explore.start() gets: team, supplies, biome, region, rules.weather, rules.wildPool
 *   SCENE  begin / frame   runs ONE scene at a time on a full-screen canvas: the park scene is freed first (map,
 *                          actors, baked canvas) and comes back clean afterwards, the camera and G.Game stub are
 *                          lent to the walk only while it is on screen, and every listener is installed once
 *
 * WILD POKÉMON. The trip's wild list is `exp.wild` (wild.js, chosen at departure from the biome's pools); an older record without it uses
 * the region's list of biomes.js.
 *
 * Data flow of a trip:
 *   start (Expedition.start: the record) -> begin() builds the session from input() and saves it -> the frame loop
 *   plays it (autosave every 10 s, on hide/unload and at every encounter) -> onEncounter opens the catch scene
 *   over the map (catch.js through the UI) -> its end is resolved into the walk -> onFinish(result) ->
 *   Expedition.finish(p, result) maps everything into the park -> the report. "Save and continue later" stores
 *   session.serialize() in the record and leaves; a reload resumes exactly there (re-announcing an encounter).
 *
 * WEATHER. The park's weather ids (biomes.js) are mapped to the walk's ids (explore/config.js WEATHER):
 *
 *   meadow  sun -> clear      breeze -> clear     drizzle -> rain
 *   forest  sunbeams -> clear mist -> fog         rain -> rain
 *   lake    clear -> clear    rain -> rain        fog -> fog
 *   cave    still -> clear    drip -> clear       draft -> chill     (the cave is indoors: the walk keeps it clear)
 *   power   clear -> clear    storm -> storm      static -> clear
 *   cold    snow -> chill     flurry -> chill     blizzard -> chill
 *   swamp   fog -> fog        rain -> rain        still -> clear
 *   highland clear -> clear   draft -> chill      mist -> fog         storm -> storm
 *   coast   breeze -> clear   rain -> rain        fog -> fog          storm -> storm
 *   desert  heat -> heat      clear -> clear      storm -> storm
 * Anything unknown plays as clear. The map's LOOK follows the biome: each of the ten parks has a walk biome of its own
 * (explore/config.js BIOMES); an id the walk does not know plays as the meadow.
 */
G.Park = G.Park || {};
G.Park.ExploreHost = (() => {
  const P = () => G.Park;
  const S = () => G.Park.Species;
  const X = () => G.Explore;
  const A = () => G.Park.Audio; // the park's sound director (js/park/audio.js): optional, every call is guarded

  const WEATHER = {
    sun: "clear",
    breeze: "clear",
    drizzle: "rain",
    sunbeams: "clear",
    mist: "fog",
    rain: "rain",
    clear: "clear",
    fog: "fog",
    still: "clear",
    drip: "clear",
    draft: "chill",
    storm: "storm",
    static: "clear",
    snow: "chill",
    flurry: "chill",
    blizzard: "chill",
    heat: "heat",
  };
  const AUTOSAVE_S = 10; // seconds of play between saves of the walk
  const OUTCOME = {
    caught: "caught",
    fled: "fled",
    left: "left",
    calmed: "calmed",
    observed: "observed",
    // A knock out: the wild Pokémon fainted, recovered and ran off. For the walk it simply left (clue and sighting once);
    // the park pays the knock out itself (catch.js, expedition.js finish).
    knocked: "left",
  };

  // ---------------- pure: the adapter input ----------------

  /** The walk's weather for a park weather id (see the table above). */
  const weatherFor = (id) =>
    WEATHER[id] || (X() && X().Config.weatherFrom(id)) || "clear";
  /** The walk's biome for a park biome (all ten have one of their own; an unknown id plays as the meadow). */
  const biomeFor = (id) => (X() && X().Config.BIOMES[id] ? id : "meadow");

  /**
   * Rules of the walk, derived from the record (never from the save): its weather and the wild Pokémon chosen at departure
   * (exp.wild, see wild.js: the pool and the rare sighting). A record with none (an older trip) uses the region's own list.
   */
  function rulesFor(p, exp) {
    const rules = baseRules(p, exp),
      field = fieldFor(p),
      legend = P().Legends ? P().Legends.rulesOf(exp) : null; // a guardian trip: the walk places the guardian of the trail (rules.legend)
    if (legend) rules.legend = legend;
    rules.groups = true; // pack leaders (explore/config.js GROUPS): a Bisharp comes with its Pawniard
    const pk = P().parkOf(p, exp.park) || p.parks[0],
      tod = exp.wild && P().Wild.todOf(exp.wild.hour, pk.biome); // the clock hour the trip left at (never the hour it is played at): a saved walk looks the same
    if (tod) rules.tod = tod;
    if (exp.wild && exp.wild.lead) rules.lead = true; // a rare lead trip: the rare sighting is its objective ("Rare lead", explore/objectives.js)
    return field ? Object.assign(rules, { field }) : rules; // no research: the walk gets exactly the rules it always got
  }
  /** The walk's small field bonuses from the park's research (rules.field): { reveal, spot, ambush } with only the ones bought, or null. */
  function fieldFor(p) {
    const R = P().Research;
    if (!R) return null;
    const f = {};
    if (R.effect(p, "mapReveal") > 0) f.reveal = R.effect(p, "mapReveal");
    if (R.effect(p, "spotRange") > 0) f.spot = R.effect(p, "spotRange");
    if (R.effect(p, "ambush") > 0) f.ambush = R.effect(p, "ambush");
    return Object.keys(f).length ? f : null;
  }
  function baseRules(p, exp) {
    const region =
      P().Biomes.REGIONS[exp.region] || P().Biomes.region("meadow");
    const w = exp.wild && P().Wild.rules(exp.wild);
    if (w)
      return {
        weather: weatherFor(exp.weather),
        wildPool: w.wildPool,
        ...(w.wildSpread ? { wildSpread: true } : {}),
        ...(w.rarePool.length ? { rarePool: w.rarePool } : {}),
      };
    return {
      weather: weatherFor(exp.weather),
      wildPool: region.pool.map((e) => ({
        dex: e.dex,
        temper: e.temper,
        w: e.w,
      })),
    };
  }

  /** What G.Explore.start() needs for the expedition `exp` of park `p` (callbacks are added by the host). */
  function input(p, exp) {
    const pk = P().parkOf(p, exp.park) || p.parks[0];
    return {
      seed: exp.seed,
      biome: biomeFor(pk.biome),
      region: exp.region,
      // The favourite partner (partner.js) leads by default (the first member is the walk's leader; the player can still switch on the trail) and
      // adds its small bonuses to the same optional inputs the traits use. Without a partner on the team every number below is exactly what it was.
      team: P().Partner.leadOrder(p, exp.team).map((id) => {
        const r = P().find(p, id),
          pf = P().Partner.memberFx(p, exp.team, id);
        return {
          id: r.id,
          dex: r.dex,
          role: r.role,
          level: r.lvl,
          friendship: r.friend,
          stamina: r.stamina,
          cdMul: P().Partner.combineCd(P().Traits.cdMul(r) * (P().Facilities ? P().Facilities.masteryEffect(r, "cdMul") : 1), pf.cd), // inherited traits (traits.js): keen scout cools abilities faster (and a partner of tier 2+: 5% more, never below 0.6x)...
          restMul: P().Partner.combineRest(P().Traits.restMul(r), pf.rest), // ...swift recovery rests better at camps (and a best-friend partner: +10%)
          ...(pf.cut ? { energyCut: pf.cut } : {}), // a best-friend partner's own ability costs 1 less energy
          ...(pf.lead ? { lead: true } : {}), // the partner is the leader by default (it is first in this list)
          types: S().types(r.dex),
          name: P().nameOf(r),
        };
      }),
      // The free field kit plus the supplies the player packed from the Bag.
      supplies: Object.assign(
        { berries: exp.pack.berries, balls: exp.pack.balls },
        Object.fromEntries(
          Object.entries(P().Expedition.FIELD_KIT).map(([k, n]) => [
            k,
            n + ((exp.pack.supplies && exp.pack.supplies[k]) || 0),
          ]),
        ),
      ),
      rules: rulesFor(p, exp),
    };
  }

  /** What the walk is told when the catch scene `enc` is over. */
  function sceneResult(enc) {
    if (enc.kind === "legend") return P().Legends.sceneResult(enc); // the trust scene of a guardian: 'calmed' when it trusts the team, else 'left'
    const res = {
      outcome: OUTCOME[enc.over] || "left",
      // The walk only knows the TOTAL of balls; the tiers are settled into the record (Expedition.settleScene).
      suppliesUsed: { berries: enc.used.berries, balls: enc.used.balls },
      staminaCost: {},
      ...(enc.over === "knocked" ? { knocked: true } : {}), // a shiny that was knocked out does not come back (the walk keeps a normal one)
    };
    for (const id of Object.keys(enc.sta0))
      res.staminaCost[id] = Math.max(
        0,
        Math.round((enc.sta0[id] - enc.sta[id]) * 100) / 100,
      );
    if (enc.over === "caught")
      res.caught = {
        dex: enc.dex,
        lvl: enc.lvl,
        method: enc.method === "battle" ? "battle" : "peaceful",
      };
    return res;
  }

  // ---------------- scene state ----------------

  let ui = null; // hooks of the page, see init()
  let dom = null; // { root, cv, ctx, pause, catchEl, loading } created once
  let active = false; // the walk owns the screen
  let session = null;
  let paused = false,
    encOpen = false,
    pendingEnc = null,
    pendingResult = null,
    saveT = 0,
    dpr = 1,
    w = 0,
    h = 0,
    retreatAsk = false;
  let lent = null; // what was borrowed from the page while the walk is on screen
  let touchReady = false;

  const $ = (id) => document.getElementById(id);
  const park = () => ui.park();
  const exp = () => park().expedition;

  /** Everything is created once; showing and hiding does not add listeners. */
  function ensureDom() {
    if (dom) return dom;
    const root = document.createElement("div");
    root.id = "pkx";
    root.className = "hidden";
    root.innerHTML =
      '<canvas id="pkx-cv"></canvas><div id="pkx-loading">Packing for the trail…</div>';
    document.body.appendChild(root);
    const mk = (id, html) => {
      const s = document.createElement("section");
      s.id = id;
      s.className = "scr dim hidden";
      // Dialogs above the walk (and above the park's bar and popups): announced as modal.
      s.setAttribute("role", "dialog");
      s.setAttribute("aria-modal", "true");
      s.setAttribute("aria-label", id === "pkx-pause" ? "Paused" : "Wild Pokémon");
      s.innerHTML = html;
      document.body.appendChild(s);
      return s;
    };
    const pause = mk(
      "pkx-pause",
      `<div class="box" style="width:min(420px,100%)"><h2 class="center">Paused</h2>
        <p class="sub center">The trail waits for you.</p>
        <div class="col" style="display:flex;flex-direction:column;gap:8px">
          <button class="btn gold" data-pkx="resume" type="button">Resume</button>
          <button class="btn" data-pkx="sound" data-snd-label type="button">Sound: on</button>
          <button class="btn" data-pkx="save" type="button">Save and continue later</button>
          <button class="btn ghost" data-pkx="retreat" type="button">Retreat</button></div>
        <p class="note center" id="pkx-pause-note">Saving keeps the whole trip. Retreating brings the team home with everything gathered.</p></div>`,
    );
    const catchEl = mk(
      "pkx-catch",
      '<div class="box" id="pkx-catch-box"></div>',
    );
    const cv = root.querySelector("canvas");
    dom = {
      root,
      cv,
      ctx: cv.getContext("2d"),
      pause,
      catchEl,
      box: catchEl.firstChild,
      loading: $("pkx-loading"),
    };
    pause.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pkx]");
      if (!b || !session) return;
      const a = b.dataset.pkx;
      if (A() && (a === "save" || a === "retreat")) A().onEvent(a === "save" ? "ui.confirm" : "ui.click");
      if (a === "resume") setPaused(false);
      else if (a === "sound") {
        if (A()) A().mute();
      } else if (a === "save") leave();
      else if (a === "retreat") {
        // Two steps, like the R key: the first press asks.
        if (!retreatAsk) {
          retreatAsk = true;
          b.textContent = "Really retreat? Press again";
        } else session.retreat();
      }
    });
    if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
    window.addEventListener("resize", resize);
    // Saves of the walk when the page is hidden or closed (a reload resumes it).
    document.addEventListener(
      "visibilitychange",
      () => document.hidden && save(),
    );
    window.addEventListener("pagehide", () => save());
    if (A()) A().refreshUi(); // the pause menu's Sound button shows the current state
    return dom;
  }

  /** Canvas size and pixel ratio, like js/explore/dev.js. */
  function resize() {
    if (!active || !dom) return;
    const cw = dom.cv.clientWidth,
      ch = dom.cv.clientHeight;
    if (!cw || !ch) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    w = cw;
    h = ch;
    dom.cv.width = Math.round(w * dpr);
    dom.cv.height = Math.round(h * dpr);
    G.Camera.resize(w, h, dpr);
    G.Touch.resetSafe();
  }

  const show = (el, on) => el.classList.toggle("hidden", !on);

  // ---------------- lending the page's shared things to the walk ----------------

  function lend() {
    const c = G.Camera;
    // The park scene's camera (js/park/view.js) is the shared one with its own numbers: all of them are given back.
    lent = {
      game: G.Game,
      viewW: c.VIEW_W,
      minH: c.MIN_VIEW_H,
      x: c.x,
      y: c.y,
      scale: c.scale,
      w: c.w,
      h: c.h,
      dpr: c.dpr,
    };
    G.Game = { state: "playing" }; // the engine's touch / gamepad code only checks this
    c.VIEW_W = 768; // the walk's own framing (the park frames its whole bounded map)
    c.MIN_VIEW_H = 420;
    c.shake = 0;
    if (!touchReady) {
      G.Touch.init(dom.cv); // listeners on the walk's own canvas, installed once
      touchReady = true;
    }
    if (G.FX) G.FX.clear();
    G.Input.endFrame();
  }

  function giveBack() {
    if (!lent) return;
    const c = G.Camera;
    G.Game = lent.game;
    if (lent.game === undefined) delete G.Game;
    c.VIEW_W = lent.viewW;
    c.MIN_VIEW_H = lent.minH;
    c.x = lent.x;
    c.y = lent.y;
    Object.assign(c, { scale: lent.scale, w: lent.w, h: lent.h, dpr: lent.dpr });
    c.shake = 0;
    lent = null;
  }

  /** Frees the baked ground, fog and minimap canvases of a walk. */
  function freeSession(s) {
    if (!s) return;
    const rs = X().Render.stateOf(s);
    const zero = (c) => {
      if (c && c.width !== undefined) c.width = c.height = 0;
    };
    for (const v of Object.values(rs)) {
      if (v instanceof Map) for (const c of v.values()) zero(c);
      else zero(v);
    }
    zero(rs.mini && rs.mini.cv);
    rs.chunks.clear();
    rs.propGrid.clear();
    rs.anims.clear();
  }

  // ---------------- starting, resuming, leaving ----------------

  /** Optional debug hooks for the walk (see js/explore/session.js): null in production, only a test page sets them. */
  let debugOpts = null;
  function callbacks() {
    return {
      debug: debugOpts || undefined,
      // Announced from inside start / resume / update: the frame loop opens the scene (the session is not assigned yet).
      onEncounter: (e) => {
        pendingEnc = e;
        if (A() && e.ambushed) A().onEvent("walk.encounter"); // an ambush is a warning; a meeting is announced by the scene's own sound
      },
      onFinish: (r) => {
        pendingResult = r;
        if (A()) A().onEvent("walk.finish", { outcome: r.outcome }); // returned, retreated or exhausted
      },
    };
  }

  /** Saves the walk (its serialized state) into the record and persists. */
  function save() {
    if (!active || !session || !exp()) return;
    exp().run = session.serialize();
    P().commit(park());
    saveT = 0;
  }

  /**
   * Opens the expedition `park().expedition` on screen: a new walk, or the saved one (a pending encounter is
   * announced again). `paused` starts it on the pause menu (after a reload). → false when it cannot be played.
   */
  async function begin(o = {}) {
    if (active || !exp()) return false;
    const p = park(),
      e = exp();
    ensureDom();
    active = true;
    session = null;
    paused = !!o.paused;
    encOpen = false;
    pendingEnc = pendingResult = null;
    retreatAsk = false;
    ui.suspend(); // the park scene frees its map, actors and timers
    lend();
    show(dom.root, true);
    show(dom.loading, true);
    resize();
    const cfg = input(p, e);
    // The walk's music and weather bed start with the loading (the park theme crossfades out).
    if (A()) A().walkStart(null, { biome: cfg.biome, weather: cfg.rules.weather });
    // Sprites of the team and of the wild Pokémon, so nothing pops in.
    await G.Sprites.preload(
      [
        ...cfg.team.map((m) => m.dex),
        ...cfg.rules.wildPool.filter((x) => !x.shiny).map((x) => x.dex),
        ...(cfg.rules.rarePool || []).map((x) => x.dex),
        ...(cfg.rules.legend ? [cfg.rules.legend.guardian.dex] : []),
      ],
      3000,
    );
    // the trip's shiny: its shiny sheets (the walk draws them)
    const sh = cfg.rules.wildPool.filter((x) => x.shiny).map((x) => x.dex);
    if (sh.length) await G.Sprites.preload(sh, 3000, true);
    try {
      if (!active || !exp()) return false; // abandoned while loading
      if (e.run) {
        e.run.rules = cfg.rules;
        session = X().resume(e.run, callbacks());
        if (!Number.isFinite(session.leader().x))
          throw new Error("unreadable walk");
      } else {
        session = X().start(Object.assign({}, cfg, callbacks()));
        e.run = session.serialize();
        P().commit(p);
      }
      // The first walk of a park save shows the strip of controls once; the flag is saved when it goes (a tap, or 45 s of walking).
      if (!p.flags.walk_tips_seen && session.setTips)
        session.setTips(true, () => {
          p.flags.walk_tips_seen = 1;
          P().commit(p);
        });
    } catch (err) {
      console.error("Expedition could not start", err);
      abort(
        "The expedition could not be restored, so the team came home safely. Nothing was lost.",
      );
      return false;
    }
    show(dom.loading, false);
    if (session.mode === 'encounter') paused = false; // the scene that was open comes back instead of the pause menu
    show(dom.pause, paused);
    setPauseText();
    return true;
  }

  function setPauseText() {
    const b = dom.pause.querySelector('[data-pkx="retreat"]');
    b.textContent = "Retreat";
    retreatAsk = false;
  }

  function setPaused(on) {
    if (!session || encOpen || pendingResult) return;
    paused = on;
    if (A()) {
      A().setPaused(on);
      A().onEvent(on ? "ui.open" : "ui.close");
    }
    if (on) save();
    setPauseText();
    show(dom.pause, on);
  }

  /** Takes the walk off the screen and gives everything back to the park. */
  function teardown() {
    const s = session;
    active = false;
    session = null;
    paused = encOpen = false;
    pendingEnc = pendingResult = null;
    show(dom.pause, false);
    show(dom.catchEl, false);
    show(dom.root, false);
    dom.cv.width = dom.cv.height = 1; // the pixel buffer is released with it
    freeSession(s);
    if (G.FX) G.FX.clear();
    giveBack();
    if (A()) {
      A().walkEnd();
      A().setScene("park"); // the park theme comes back
    }
    ui.resume(); // the park scene is rebuilt clean
  }

  /** "Save and continue later": the walk stays in the record and the team stays away. */
  function leave() {
    save();
    teardown();
    ui.saved();
  }

  /** Something went wrong: the team comes home untouched (nothing credited, nothing taken). */
  function abort(notice) {
    const p = park();
    if (p && p.expedition) p.expedition = null;
    P().commit(p);
    if (dom && active) teardown();
    ui.ended(null, notice);
  }

  /** The walk is over: the park takes everything home and shows the report. */
  function conclude(result) {
    const report = P().Expedition.finish(park(), result);
    teardown();
    ui.ended(report);
  }

  /** "Call the team home" from the Expedition tab: the saved walk retreats without being shown. */
  function recall() {
    const p = park(),
      e = exp();
    if (active || !e) return false;
    try {
      if (e.run) {
        const began = e.run.rules && e.run.rules.field; // the walk keeps the research bonuses it began with
        e.run.rules = rulesFor(p, e);
        delete e.run.rules.field;
        if (began) e.run.rules.field = began;
      }
      let result = null;
      const s = e.run
        ? X().resume(e.run, {
            onEncounter: () => {},
            onFinish: (r) => (result = r),
          })
        : X().start(
            Object.assign(input(p, e), {
              onEncounter: () => {},
              onFinish: (r) => (result = r),
            }),
          );
      // An encounter that was already won is not thrown away.
      if (s.mode === "encounter" && e.enc && e.enc.over) {
        s.resolveEncounter(sceneResult(e.enc));
        P().Expedition.settleScene(e, e.enc);
        settleLegend(p, e);
      }
      s.retreat();
      if (!result) throw new Error("no result");
      const report = P().Expedition.finish(p, result);
      ui.ended(report);
      return true;
    } catch (err) {
      console.error("Expedition could not be recalled", err);
      abort(
        "The expedition could not be restored, so the team came home safely. Nothing was lost.",
      );
      return false;
    }
  }

  // ---------------- encounters ----------------

  /** The walk met a wild Pokémon: the catch scene opens over the map (a reload re-opens the same one). */
  function openScene(e) {
    const p = park(),
      rec = exp();
    if (e.legend && !(rec.legend && P().Legends.trailOf(rec.legend.trail))) {
      // A guardian the record knows nothing about (the trail moved on): the team simply steps back, nothing is asked of the player.
      session.resolveEncounter({ outcome: "left" });
      return;
    }
    encOpen = true;
    if (e.legend && !(rec.enc && rec.enc.wildId === e.wildId)) {
      // The trust scene of the guardian (legends.js): not a capture, so no balls; the walk's berries are the gifts it can offer.
      rec.enc = P().Legends.createScene(
        p,
        rec,
        e,
        { berries: session.supplies.berries },
        session.members.map((m) => ({ id: m.id, stamina: Math.round(m.stamina * 100) / 100 })),
      );
      rec.caught = null;
      P().Dex.seen(p, e.dex, rec.region);
      save();
    } else if (!(rec.enc && rec.enc.wildId === e.wildId)) {
      const sup = session.supplies;
      // The bag: what is packed minus what finished scenes threw, per tier, never more than the walk says is left.
      const tiers = P().Balls.fit(P().Balls.packLeft(rec), sup.balls);
      rec.enc = P().Catch.createFrom(
        rec,
        e,
        { berries: sup.berries, tiers },
        session.members.map((m) => ({
          id: m.id,
          stamina: Math.round(m.stamina * 100) / 100,
        })),
      );
      rec.caught = null;
      P().Dex.seen(p, e.dex, rec.region);
      save(); // the run is in "encounter" mode with this scene: a reload comes back to it
    }
    dom.box.innerHTML = "";
    show(dom.catchEl, true);
    if (A()) {
      A().setScene("catch"); // the catch music crossfades in over the walk's
      if (e.legend) A().onEvent("legend.answers", { dex: e.dex }); // the guardian answers: a soft bed and its cry
      else {
        A().onEvent("catch.start", { dex: e.dex, shiny: !!e.shiny }); // and the species calls (only a species the player has met; a shiny's cry shimmers)
        if (e.shiny) A().onEvent("catch.shiny", { dex: e.dex }); // the shiny sting
      }
    }
    ui.openCatch(dom.box, sceneDone);
  }

  /** A finished trust scene is settled into its trail once (Legends.settle) and remembered in the record for the report. */
  function settleLegend(p, rec) {
    if (!rec.enc || rec.enc.kind !== "legend") return;
    const r = P().Legends.settle(p, rec);
    if (r) rec.legendRes = { trail: r.trail, won: r.won };
    else if (rec.enc.over && rec.legend) rec.legendRes = { trail: rec.enc.trail, won: rec.enc.over === "won" };
    if (A() && rec.enc.over) A().onEvent(rec.enc.over === "won" ? "legend.stays" : "legend.rest", { dex: rec.enc.dex });
  }

  /** The player is done with the scene: the walk is told how it ended and goes on. */
  function sceneDone() {
    const rec = exp();
    if (!encOpen || !rec || !rec.enc || !rec.enc.over || !session) return;
    const res = sceneResult(rec.enc);
    P().Expedition.settleScene(rec, rec.enc);
    settleLegend(park(), rec); // a trust scene is written into its trail now (a reload or a walk that never finishes keeps the answer)
    rec.enc = null;
    rec.caught = null;
    encOpen = false;
    show(dom.catchEl, false);
    ui.closeCatch();
    if (A()) A().setScene("walk");
    session.resolveEncounter(res);
    save();
  }

  // ---------------- the frame ----------------

  /** Called by the page every frame while `active`. */
  function frame(dt) {
    const c = dom.ctx;
    if (!session) {
      G.Input.endFrame();
      return;
    }
    try {
      if (G.Pad) G.Pad.poll(dt);
      const inp = X().Team.readInput();
      if (inp.pause && !encOpen && !pendingResult) setPaused(!paused);
      if (pendingEnc && !encOpen && !pendingResult) {
        const e = pendingEnc;
        pendingEnc = null;
        openScene(e);
      }
      if (!paused && !encOpen && !pendingResult) {
        session.update(dt, inp);
        saveT += dt;
        if (saveT >= AUTOSAVE_S && session.mode === "explore") save();
      }
      session.draw(c);
      if (A()) A().walkTick(session); // footsteps, sprint, camp and rest
      if (pendingResult) {
        const r = pendingResult;
        pendingResult = null;
        conclude(r);
      }
    } catch (err) {
      console.error("Expedition error", err);
      recoverFromError();
    }
    G.Input.endFrame();
  }

  /** A bug inside a frame must not trap the player: try a clean retreat, else send the team home untouched. */
  function recoverFromError() {
    try {
      let result = null;
      const s = session;
      s.cb.onFinish = (r) => (result = r);
      if (s.mode !== "finished") s.retreat();
      if (result) return conclude(result);
    } catch (err) {
      /* fall through */
    }
    abort(
      "Something went wrong on the trail, so the team came home safely. Nothing was lost.",
    );
  }

  function init(hooks) {
    ui = hooks;
  }

  // The engine's keyboard code (input.js) blocks Space / Tab / arrows page-wide, for the walk. Anywhere else (the park
  // page, a field, a button, a message) they must work normally, so their default-blocking is switched off for those
  // events: this capture listener runs first and makes preventDefault a no-op for the rest of the dispatch.
  if (typeof window.addEventListener === 'function')
    window.addEventListener(
      'keydown',
      e => {
        const t = e.target;
        const widget = t && t.closest && t.closest('input, textarea, select, button, a, [contenteditable], .scr');
        if (!active || widget) Object.defineProperty(e, 'preventDefault', { value() {}, configurable: true });
      },
      true
    );

  // The walk draws the park's hand-made art when it was delivered (js/park/art.js). The module does not depend on it:
  // it only receives this source, and every picture falls back to its code-drawn version.
  if (G.Park.Art && X().Config && X().Config.setArt) X().Config.setArt(G.Park.Art.forExplore);
  // The walk's sound the same way: the module only announces what happened (config.js setAudio), the director plays it ("walk.<name>").
  if (X().Config && X().Config.setAudio) X().Config.setAudio((name, data) => A() && A().onEvent("walk." + name, data));

  return {
    WEATHER,
    weatherFor,
    biomeFor,
    rulesFor,
    fieldFor,
    input,
    sceneResult,
    init,
    begin,
    frame,
    recall,
    leave,
    get debug() {
      return debugOpts;
    },
    set debug(o) {
      debugOpts = o && typeof o === "object" ? o : null;
    },
    get active() {
      return active;
    },
    get session() {
      return session;
    },
    get paused() {
      return paused;
    },
    get dom() {
      return dom;
    },
  };
})();
