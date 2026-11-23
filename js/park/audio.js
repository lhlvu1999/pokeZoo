/* ============ audio.js — Pokemon Park: the audio director ============
 * Decides WHAT plays and WHEN; the sounds themselves are in music.js (scores), sfx.js (effects) and cries.js. It reuses the game's own
 * engine (js/core/audio.js: G.Audio.music / sfx / setVolume / toggleMute and the nodes it exposes through G.Audio.engine) and adds three
 * things to its graph, once: a duck gain between the music bus and the master (so cries and scenes can lower the music without
 * fighting the game's volume code), an ambience bus (weather beds, through the music bus) and a cries bus.
 *
 *   G.Park.Audio.init()                          wires the first-click unlock, the mute button and the sliders (it runs by itself)
 *   .setScene('park'|'walk'|'catch'|'evolution') what is on screen: it picks the track, the beds and the ducking
 *   .setBiome(id, 'park'|'walk') .setWeather(id, 'park'|'walk')          the biome and weather of the park scene and of the walk
 *   .onEvent(name, data)                         an effect (sfx.js), a cry, or a popup / alerts notice; unknown names are ignored
 *   .cry(dex, why, opts)                         a species cry (never for a species the player has not met)
 *   .setVolume('music'|'sfx'|'cries', 0..1) .mute(on?) .setVolumes({...})   immediate and saved (the game's ps.audio)
 *   .actBegin(el) / .actToast()                  park-ui.js: the sound of a button press, decided when the press ends
 *   .walkStart / .walkTick / .walkEnd            explore-host.js: footsteps, sprint, camp and rest, from the walk's session
 *   .state                                       what is playing (the dev panel and the tests read it)
 *
 * NOTHING HERE MAY THROW OR BLOCK: an AudioContext that is missing, blocked or suspended just means silence, and every call into the
 * engine is guarded. The browser only allows sound after a click or key press: the game's engine creates its context on the first one
 * (and resumes it), and this file then adds its nodes and starts the beds the scene asked for.
 */
G.Park = G.Park || {};
G.Park.Audio = (() => {
  const P = () => G.Park;
  const CFG = () => G.Park.AudioConfig;
  const MIX = () => G.Park.AudioConfig.MIX;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const now = () =>
    typeof performance !== "undefined" ? performance.now() : Date.now();
  const GA = () => (typeof G !== "undefined" ? G.Audio : null);
  const SCENES = ["park", "walk", "catch", "evolution"];

  // ---------------- state ----------------

  const st = {
    scene: "park", // what is on screen
    back: "park", // the scene an overlay (evolution) returns to
    biome: "meadow", // the biome of the park on screen
    weather: "", // its weather id
    walkBiome: "meadow", // the biome and weather of the walk
    walkWeather: "clear",
    paused: false, // the walk's pause menu is open
    source: "synth", // cries: 'synth' or 'file' (a listed recording when there is one, else the synth)
  };
  const stats = { played: 0, dropped: 0, skipped: 0, cries: 0 };
  const log = []; // the last events: { t, name, key, played } (the dev panel shows them; tests read them)
  const note = (name, key, played, extra) => {
    stats[played ? "played" : "dropped"]++;
    log.push(
      Object.assign({ t: Math.round(now()), name, key, played }, extra || {}),
    );
    if (log.length > 60) log.shift();
  };
  let curTrack; // the track asked of the game's engine (undefined before the first apply)
  let known = null; // test hook: (dex) => bool; the default reads the park's Pokédex
  let lastRunning = false;

  // ---------------- the engine and what is added to its graph ----------------

  const eng = () => {
    try {
      return GA() && GA().engine ? GA().engine : null;
    } catch (e) {
      return null;
    }
  };
  /** The engine when it can make sound now (a context that runs); null otherwise. */
  const live = () => {
    const e = eng();
    return e && e.ctx.state === "running" ? e : null;
  };
  let rigged = null,
    duck = null,
    amb = null,
    criesBus = null,
    broken = false;
  let duckLevel = 1;

  /** Adds the park's nodes to the engine's graph, once per context: music -> duck -> master, beds -> music, cries -> master. */
  function ensureRig() {
    const e = eng();
    if (!e || rigged === e.ctx) return e;
    rigged = e.ctx;
    layerNodes = {};
    try {
      const { ctx, master, musicBus } = e;
      duck = ctx.createGain();
      duck.gain.value = duckLevel = 1;
      musicBus.disconnect();
      musicBus.connect(duck);
      duck.connect(master);
      amb = ctx.createGain();
      amb.gain.value = 1;
      amb.connect(musicBus);
      criesBus = ctx.createGain();
      criesBus.gain.value = 0;
      criesBus.connect(master);
      broken = false;
      criesGain = -1;
      applyBuses();
    } catch (err) {
      broken = true; // the effects still play through the game's bus; the beds, the ducking and the cries stay off
      duck = amb = criesBus = null;
    }
    return e;
  }

  // ---------------- volumes and mute (the game's own settings object, ps.audio) ----------------

  const settings = () => (GA() && GA().settings) || null;
  const muted = () => !!(settings() && settings().muted);
  const volume = (k) => {
    const s = settings();
    if (!s) return k === "cries" ? CFG().VOLUME.cries : 0;
    const v = s[k];
    return typeof v === "number" ? v : k === "cries" ? CFG().VOLUME.cries : 0;
  };
  let criesGain = -1; // what the cries bus was last told (the timer only touches it when the settings changed)
  function applyBuses() {
    const e = eng();
    if (!e || !criesBus) return;
    const wanted = muted() ? 0 : volume("cries") * CFG().BUS.cries;
    if (wanted === criesGain) return;
    criesGain = wanted;
    try {
      criesBus.gain.setTargetAtTime(wanted, e.ctx.currentTime, 0.05);
    } catch (err) {
      /* a closed context */
    }
  }
  function setVolume(which, v) {
    if (!["music", "sfx", "cries"].includes(which)) return;
    const val = clamp(+v || 0, 0, 1);
    try {
      if (GA()) GA().setVolume(which, val); // saves to localStorage and applies the music and effects buses at once
    } catch (e) {
      /* storage may be blocked: the value still holds for the session */
    }
    applyBuses();
    refreshUi();
  }
  const setVolumes = (o) =>
    Object.keys(o || {}).forEach((k) => setVolume(k, o[k]));
  function mute(on) {
    const a = GA();
    if (a && (on == null || !!on !== muted())) {
      try {
        a.toggleMute();
      } catch (e) {
        /* nothing */
      }
    }
    applyBuses();
    apply(); // the beds are stopped while muted (no CPU for silence) and come back on unmute
    refreshUi();
    return muted();
  }

  // ---------------- ducking: the music dips under cries, jingles and quiet scenes ----------------

  const ducks = {}; // name -> { level, until (ms, Infinity while the source lasts) }
  function refreshDuck() {
    let lvl = 1;
    const t = now();
    for (const [n, d] of Object.entries(ducks)) {
      if (d.until <= t) delete ducks[n];
      else lvl = Math.min(lvl, d.level);
    }
    if (lvl === duckLevel) return;
    const e = eng(),
      was = duckLevel;
    duckLevel = lvl;
    if (e && duck) {
      try {
        duck.gain.setTargetAtTime(
          lvl,
          e.ctx.currentTime,
          lvl < was ? MIX().duckTau : MIX().duckBack,
        );
      } catch (err) {
        /* a closed context */
      }
    }
  }
  /** Lowers the music for `ms` (null = until duckOff) at a configured level (MIX.duck[kind]). */
  function duckOn(name, kind, ms) {
    const [level, extra] = MIX().duck[kind] || [1, 0];
    ducks[name] = {
      level,
      until: ms == null ? Infinity : now() + ms + extra * 1000,
    };
    refreshDuck();
  }
  const duckOff = (name) => {
    delete ducks[name];
    refreshDuck();
  };

  // ---------------- the weather beds ----------------

  let layerNodes = {}; // id -> { gain, stop() }
  let layersWanted = []; // [[id, level]]

  /** Builds one procedural bed from its LAYERS entry: noise bands (filters), slow movement, shimmer, thunder, drips. */
  function buildLayer(id, def, e) {
    const { ctx, noiseBuf } = e;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(amb);
    const nodes = [],
      timers = [];
    const start = (n) => {
      n.start();
      nodes.push(n);
      return n;
    };
    let first = null;
    (def.bands || []).forEach(([type, f, q, mul], i) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      src.playbackRate.value = 0.97 + i * 0.06; // the bands drift apart, so the 1 s loop is never heard
      const bq = ctx.createBiquadFilter();
      bq.type = type;
      bq.frequency.value = f;
      bq.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = mul;
      src.connect(bq).connect(bg).connect(g);
      src.start(0, i * 0.37);
      nodes.push(src);
      if (!first) first = bq;
    });
    if (def.sweep && first) {
      const o = start(ctx.createOscillator()),
        og = ctx.createGain();
      o.frequency.value = def.sweep[0];
      og.gain.value = def.sweep[1];
      o.connect(og).connect(first.frequency);
    }
    if (def.lfo) {
      const o = start(ctx.createOscillator()),
        og = ctx.createGain();
      o.frequency.value = def.lfo[0];
      og.gain.value = def.lvl * def.lfo[1] * 0.5;
      o.connect(og).connect(g.gain);
    }
    if (def.shimmer) {
      def.shimmer.forEach((f, i) => {
        const o = start(ctx.createOscillator()),
          sg = ctx.createGain(),
          tr = start(ctx.createOscillator()),
          tg = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        sg.gain.value = 0.012;
        tr.frequency.value = 0.21 + i * 0.13;
        tg.gain.value = 0.01;
        tr.connect(tg).connect(sg.gain);
        o.connect(sg).connect(g);
      });
    }
    // Thunder rolls and drips are events, not a constant sound: a timer places them (the beds are the only timers of the park audio).
    const sched = (range, fn) => {
      const again = () => {
        timers[0] = setTimeout(
          () => {
            try {
              if (live()) fn();
            } catch (err) {
              /* nothing */
            }
            again();
          },
          (range[0] + Math.random() * (range[1] - range[0])) * 1000,
        );
      };
      again();
    };
    const level = () => (layerNodes[id] ? layerNodes[id].level : 0);
    if (def.thunder)
      sched(def.thunder, () => {
        const t = ctx.currentTime,
          src = ctx.createBufferSource(),
          lp = ctx.createBiquadFilter(),
          tg = ctx.createGain();
        src.buffer = noiseBuf;
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(380, t);
        lp.frequency.exponentialRampToValueAtTime(60, t + 2.6);
        tg.gain.setValueAtTime(0.0001, t);
        tg.gain.linearRampToValueAtTime(0.32 * level(), t + 0.25);
        tg.gain.exponentialRampToValueAtTime(0.0005, t + 2.8);
        src.connect(lp).connect(tg).connect(amb);
        src.loop = true;
        src.start(t);
        src.stop(t + 2.9);
      });
    if (def.drip)
      sched(def.drip, () => {
        const t = ctx.currentTime,
          f = 1100 + Math.random() * 900;
        [0, 0.17].forEach((d, i) => {
          const o = ctx.createOscillator(),
            dg = ctx.createGain();
          o.frequency.setValueAtTime(f * (1 - i * 0.1), t + d);
          o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d + 0.06);
          dg.gain.setValueAtTime(0.0001, t + d);
          dg.gain.linearRampToValueAtTime(
            0.05 * level() * (1 - i * 0.6),
            t + d + 0.004,
          );
          dg.gain.exponentialRampToValueAtTime(0.0005, t + d + 0.14);
          o.connect(dg).connect(amb);
          o.start(t + d);
          o.stop(t + d + 0.2);
        });
      });
    return {
      gain: g,
      level: 0,
      stop(fade) {
        const t = ctx.currentTime;
        timers.forEach((x) => clearTimeout(x));
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(0, t, fade / 3);
        for (const n of nodes) {
          try {
            n.stop(t + fade + 0.3);
          } catch (err) {
            /* already stopped */
          }
        }
        setTimeout(
          () => {
            try {
              g.disconnect();
            } catch (err) {
              /* nothing */
            }
          },
          (fade + 0.5) * 1000,
        );
      },
    };
  }

  /** Brings the beds that play in line with `layersWanted` ([[id, level]]): fades the old out, builds the new, moves the levels. */
  function syncLayers() {
    const e = ensureRig();
    if (!e || !amb || broken) return;
    const fade = MIX().ambientFade,
      want = new Map(layersWanted.map(([id, lv]) => [id, lv]));
    for (const id of Object.keys(layerNodes)) {
      if (!want.has(id)) {
        try {
          layerNodes[id].stop(fade);
        } catch (err) {
          /* nothing */
        }
        delete layerNodes[id];
      }
    }
    for (const [id, level] of want) {
      const def = CFG().LAYERS[id];
      if (!def) continue;
      try {
        if (!layerNodes[id]) layerNodes[id] = buildLayer(id, def, e);
        const L = layerNodes[id];
        L.level = level;
        L.gain.gain.setTargetAtTime(
          Math.max(0.0001, def.lvl * level),
          e.ctx.currentTime,
          fade / 3,
        );
      } catch (err) {
        delete layerNodes[id];
      }
    }
  }

  // ---------------- what plays: the track and the beds of the scene ----------------

  const trackFor = (kind, biome) => {
    const T = CFG().TRACKS,
      table = T[kind] || {};
    const name = table[biome] || table[T.fallback];
    return G.MUSIC && G.MUSIC[name] ? name : null;
  };
  /** The beds of a weather id, scaled by the scene ([[id, level]]). */
  function bedsFor(weather, scene) {
    const k =
      CFG().WEATHER_SCENE[scene] == null ? 1 : CFG().WEATHER_SCENE[scene];
    return (CFG().WEATHER[weather] || []).map(([id, lv]) => [id, lv * k]);
  }
  /** What the current state asks for: { track, layers }. */
  function want() {
    const s = st.scene;
    const inWalk =
      s === "walk" ||
      s === "catch" ||
      (s === "evolution" && st.back !== "park");
    const weather = inWalk ? st.walkWeather : st.weather;
    let track = null;
    if (s === "park") track = trackFor("park", st.biome);
    else if (s === "walk") track = trackFor("walk", st.walkBiome);
    else if (s === "catch")
      track =
        G.MUSIC && G.MUSIC[CFG().TRACKS.catch] ? CFG().TRACKS.catch : null;
    // the evolution scene has no track: the music fades out for the charge and the park theme comes back after
    return { track, layers: muted() ? [] : bedsFor(weather, s) };
  }
  let hold = null; // a track a test or the dev panel asked for: it plays until released, whatever the scene says
  function apply() {
    const w = want();
    layersWanted = w.layers;
    const track = hold && G.MUSIC && G.MUSIC[hold] ? hold : w.track;
    if (track !== curTrack) {
      curTrack = track;
      try {
        if (GA()) GA().music(track);
      } catch (err) {
        /* the music is optional */
      }
    }
    syncLayers();
  }

  function setScene(name) {
    if (!SCENES.includes(name)) return;
    if (name === "evolution" && st.scene !== "evolution") st.back = st.scene;
    else if (name !== "evolution") st.back = name;
    if (name !== "walk" && name !== "catch") {
      st.paused = false;
      duckOff("pause");
      duckOff("camp");
    }
    st.scene = name;
    apply();
  }
  function setBiome(id, scope) {
    if (scope === "walk") st.walkBiome = id || "meadow";
    else st.biome = id || "meadow";
    apply();
  }
  function setWeather(id, scope) {
    if (scope === "walk") st.walkWeather = id || "clear";
    else st.weather = id || "";
    apply();
  }
  /** The park scene calls this every frame: the biome and weather of the park on screen (cheap when nothing changed). */
  function syncPark(biome, weather) {
    if (biome === st.biome && weather === st.weather) return;
    st.biome = biome || "meadow";
    st.weather = weather || "";
    apply();
  }

  // ---------------- effects ----------------

  const plays = []; // the effect plays that may still be sounding: { end (audio time), sources, out, group, key }
  const lastAt = {}; // gap key -> ms of the last play
  const costCache = {};
  function prune(e) {
    const t = e.ctx.currentTime;
    for (let i = plays.length - 1; i >= 0; i--)
      if (plays[i].end <= t) plays.splice(i, 1);
  }
  const voices = () => ({
    plays: plays.length,
    sources: plays.reduce((s, p) => s + p.sources, 0),
  });

  /** Fades out the oldest plays (ordinary ones first, then priority ones) until `need` sources are free; returns how many were freed. */
  function steal(e, need) {
    let freed = 0;
    for (const onlyOrdinary of [true, false]) {
      for (let i = 0; i < plays.length && freed < need; ) {
        const p = plays[i];
        if (onlyOrdinary && p.urgent) {
          i++;
          continue;
        }
        try {
          p.out.gain.setTargetAtTime(0, e.ctx.currentTime, 0.02);
        } catch (err) {
          /* nothing */
        }
        freed += p.sources;
        plays.splice(i, 1);
      }
    }
    return freed;
  }

  function stopGroup(group, e) {
    for (const p of plays) {
      if (p.group !== group) continue;
      try {
        p.out.gain.setTargetAtTime(0, e.ctx.currentTime, 0.04);
      } catch (err) {
        /* nothing */
      }
      p.end = e.ctx.currentTime + 0.2;
    }
  }

  /** Plays the recipe of an event. Returns true when a sound was started (or handed to the game's own effect). */
  function playSfx(name, data) {
    const S = P().Sfx;
    const key = S.resolve(name, data);
    if (!key) return false;
    const gapKey = CFG().SUBKEY[name] ? name : key;
    const t = now();
    const gap =
      CFG().GAP[gapKey] != null ? CFG().GAP[gapKey] : CFG().GAP.default;
    if (t - ((lastAt[gapKey] == null ? -Infinity : lastAt[gapKey])) < gap)
      return (note(name, key, false, { why: "gap" }), false);
    if (S.ALIAS[key]) {
      // the game's own effect: it has its own limits (and is silent while the context is not running)
      lastAt[gapKey] = t;
      try {
        if (GA()) GA().sfx(S.ALIAS[key], data);
      } catch (err) {
        /* nothing */
      }
      note(name, key, !!(GA() && GA().running));
      return true;
    }
    const e = ensureRig();
    if (!e || e.ctx.state !== "running" || muted() || volume("sfx") <= 0)
      return (note(name, key, false, { why: "silent" }), false);
    const ops = S.RECIPES[key],
      cost = costCache[key] || (costCache[key] = S.analyze(ops));
    prune(e);
    const v = voices();
    const urgent =
      MIX().priority.includes(key) || MIX().priority.includes(name);
    if (
      !urgent &&
      (v.plays >= MIX().maxPlays ||
        v.sources + cost.sources > MIX().maxSources)
    )
      return (note(name, key, false, { why: "voices" }), false);
    // a priority sound may go past the budget, but never past the ceiling: it takes the place of the oldest ordinary plays (faded out)
    const over = v.sources + cost.sources - MIX().hardSources;
    if (over > 0 && (!urgent || steal(e, over) < over))
      return (note(name, key, false, { why: "voices" }), false);
    if (CFG().STOPS[name]) stopGroup(CFG().STOPS[name], e);
    lastAt[gapKey] = t;
    try {
      const pitch =
        data && data.pitch
          ? data.pitch
          : name === "walk.step"
            ? 0.92 + Math.random() * 0.16
            : 1;
      const k = S.rig(
        e.ctx,
        e.sfxBus,
        e.noiseBuf,
        e.ctx.currentTime + 0.005,
        pitch,
      );
      S.run(ops, k);
      plays.push({
        end: k.end,
        sources: k.sources,
        out: k.out,
        group: CFG().GROUP[name] || null,
        key,
        urgent,
      });
      if (CFG().JINGLES.includes(name) || CFG().JINGLES.includes(key))
        duckOn("jingle:" + key, "jingle", cost.end * 1000);
    } catch (err) {
      return (note(name, key, false, { why: "error" }), false);
    }
    note(name, key, true);
    return true;
  }

  // ---------------- cries ----------------

  const park = () =>
    typeof G !== "undefined" && G.ParkUI ? G.ParkUI.park : null;
  /** Has the player met this species (owned or seen)? An unknown species never cries. */
  function isKnown(dex) {
    if (known) return !!known(dex);
    const p = park();
    try {
      return !!(p && P().Dex && P().Dex.stateOf(p, dex) !== "unknown");
    } catch (err) {
      return false;
    }
  }
  const cryPlays = []; // { end, out }
  const cryAt = {}; // dex -> ms

  /**
   * A cry. `why` (audio-config CRY.WHY) sets its loudness and whether it is the quiet farewell; `o.delay` waits that many seconds,
   * `o.vol` scales it. Returns true when it started. The recording of a LISTED species is used when the source is 'file'.
   */
  function cry(dex, why = "select", o = {}) {
    const W = CFG().CRY.WHY[why] || CFG().CRY.WHY.select;
    if (why !== "test" && !isKnown(dex))
      return (
        note("cry", "unknown", false, { dex, why: "unknown species" }),
        false
      );
    const r = P().Cries.recipe(dex, !!o.shiny); // a shiny's cry has a shimmering partial (cries.js)
    if (!r) return false;
    const t = now();
    if (t - ((cryAt[dex] == null ? -Infinity : cryAt[dex])) < CFG().CRY.REPEAT_MS && why !== "test")
      return (note("cry", "cry." + dex, false, { dex, why: "repeat" }), false);
    const e = ensureRig();
    if (
      !e ||
      !criesBus ||
      e.ctx.state !== "running" ||
      muted() ||
      volume("cries") <= 0
    )
      return (note("cry", "cry." + dex, false, { dex, why: "silent" }), false);
    cryAt[dex] = t;
    const ctx = e.ctx;
    const at = ctx.currentTime + 0.01 + (o.delay || 0);
    // a new cry cuts the oldest when the slots are full
    for (let i = cryPlays.length - 1; i >= 0; i--)
      if (cryPlays[i].end <= ctx.currentTime) cryPlays.splice(i, 1);
    while (cryPlays.length >= MIX().crySlots) {
      const old = cryPlays.shift();
      try {
        old.out.gain.setTargetAtTime(0, ctx.currentTime, MIX().cryFade / 3);
      } catch (err) {
        /* nothing */
      }
    }
    try {
      const vol = (W[0] == null ? 1 : W[0]) * (o.vol == null ? 1 : o.vol);
      const soft = !!(W[2] || o.soft);
      const buf =
        st.source === "file" && P().Cries.hasFile(dex)
          ? P().Cries.cached(dex)
          : null;
      if (st.source === "file" && P().Cries.hasFile(dex) && !buf)
        P().Cries.loadFile(ctx, dex); // ready for the next time; the synth plays now
      let end, out;
      if (buf) {
        const src = ctx.createBufferSource(),
          g = ctx.createGain();
        src.buffer = buf;
        g.gain.value = vol * (soft ? CFG().CRY.SOFT : 1) * 0.9;
        src.connect(g).connect(criesBus);
        src.start(at);
        end = at + buf.duration;
        out = g;
      } else {
        const k = P().Sfx.rig(ctx, criesBus, P().Sfx.seededNoise(ctx), at);
        P().Cries.render(k, r, { vol, soft });
        end = k.end;
        out = k.out;
      }
      cryPlays.push({ end, out });
      if (W[1] !== false)
        duckOn("cry", "cry", Math.max(0, (end - ctx.currentTime) * 1000));
    } catch (err) {
      return (note("cry", "cry." + dex, false, { dex, why: "error" }), false);
    }
    stats.cries++;
    note("cry", "cry." + dex, true, { dex, why });
    return true;
  }

  // ---------------- events ----------------

  /** The popup opening of park-ui.js: the soft "open" (or "tab" when a link replaced a popup), and the cry of a profile or entry. */
  function popupOpened(d) {
    const id = d && d.id;
    if (id == null) return;
    const own = CFG().POPUP[id];
    const need = CFG().POPUP_NEEDS[id];
    const useOwn = own !== undefined && (!need || (d.arg && d.arg[need]));
    const name = useOwn ? own : d.replace ? "ui.tab" : "ui.open";
    if (name) playSfx(name, d);
    const p = park();
    try {
      if (id === "profile" || id === "storedprofile") {
        const r = p && P().find(p, d.arg);
        if (r) cry(r.dex, "profile", { shiny: !!r.shiny });
      } else if (id === "dexentry") cry(+d.arg, "dex");
    } catch (err) {
      /* a cry never breaks a popup */
    }
  }
  let alertIds = null;
  /** The alerts of the bar: a chime when one that was not there appears (not for the first draw, not for the trip alert). */
  function alertsChanged(ids) {
    const list = (ids || []).filter((x) => !CFG().ALERT_IGNORE.includes(x));
    const fresh = alertIds && list.some((x) => !alertIds.includes(x));
    alertIds = list;
    if (fresh) playSfx("ui.alert", {});
  }

  /**
   * The one door for the park's sounds. `name` is an effect of sfx.js (or a name of AudioConfig.SPECIAL); `data` is its context.
   * The walk's names ("walk.*") only play while the walk (or its catch scene) is on screen.
   */
  function onEvent(name, data) {
    try {
      return dispatch(name, data || {});
    } catch (err) {
      return false; // sound must never break the game
    }
  }
  function dispatch(name, data) {
    if (name === "cry") return cry(data.dex, data.why || "select", data);
    if (name === "ui.popup") return (popupOpened(data), true);
    if (name === "ui.alerts") return (alertsChanged(data.ids || data), true);
    if (
      name.startsWith("walk.") &&
      !data.force &&
      st.scene !== "walk" &&
      st.scene !== "catch"
    )
      return false;
    const ec = CFG().EVENT_CRY[name];
    let played = false;
    if (!(
      ec &&
      data.dex &&
      CFG().CRY_INSTEAD.includes(name) &&
      isKnown(data.dex)
    ))
      played = playSfx(name, data);
    if (ec && data.dex) {
      if (!CFG().CRY_INSTEAD.includes(name) || isKnown(data.dex))
        cry(data.dex, ec[0], { delay: ec[1], shiny: !!data.shiny });
    }
    return played;
  }

  // ---------------- buttons: the sound of a press, decided when it ends ----------------

  let actFrame = null;
  /**
   * park-ui.js calls this when a data-act press begins and runs the returned function when it ends. The sound depends on how it ended:
   * a rule that was refused (a message and nothing saved) plays the error; any other press plays its own sound (audio-config ACT).
   */
  function actBegin(el) {
    if (!el || !el.dataset) return () => {};
    const A = CFG().ACT;
    const a = el.dataset.act,
      arg = el.dataset.arg;
    const key = A[a + "@" + arg] !== undefined ? a + "@" + arg : a;
    const p = park();
    const f = {
      a,
      key,
      rev: p ? p.rev : 0,
      toasted: false,
      dex: farewellDex(el, a),
    };
    const outer = actFrame;
    actFrame = f;
    return () => {
      actFrame = outer;
      try {
        const q = park();
        const ok = !!q && q.rev !== f.rev;
        const isRule =
          CFG().RESULT.includes(f.key) || CFG().RESULT.includes(f.a);
        if (isRule && f.toasted && !ok) return void playSfx("ui.error", {});
        const ev =
          A[f.key] !== undefined
            ? A[f.key]
            : A[f.a] !== undefined
              ? A[f.a]
              : "ui.click";
        if (ev) dispatch(ev, f.dex ? { dex: f.dex } : {});
      } catch (err) {
        /* nothing */
      }
    };
  }
  /** park-ui.js's toast says a message appeared during a press (a refused rule gives one and changes nothing). */
  function actToast() {
    if (actFrame) actFrame.toasted = true;
  }
  /** The species of the resident a Storage press is about (read at the start: it may be gone when the press ends). */
  function farewellDex(el, a) {
    if (!["store", "release-do"].includes(a)) return 0;
    try {
      const p = park(),
        r = p && P().find(p, +el.dataset.id);
      return r ? r.dex : 0;
    } catch (err) {
      return 0;
    }
  }

  // ---------------- the walk: footsteps, sprint, camp and rest, read from the session ----------------

  const walk = { dist: 0, acc: 0, sprinting: false, act: null };
  function walkStart(sess, o = {}) {
    walk.dist = sess && sess.stats ? sess.stats.dist : 0;
    walk.acc = 0;
    walk.sprinting = false;
    walk.act = sess && sess.act ? sess.act.kind : null;
    setBiome(o.biome || (sess && sess.biome), "walk");
    setWeather(o.weather || (sess && sess.weather && sess.weather.id), "walk");
    setScene("walk");
    onEvent("walk.start", {});
  }
  function surfaceOf(sess) {
    const S = CFG().STEP;
    try {
      const X = G.Explore,
        l = sess.leader();
      if (
        X &&
        X.Team &&
        X.MapGen &&
        X.Team.terrainAt(sess, l.x, l.y) === X.MapGen.LIQUID
      )
        return "water";
    } catch (err) {
      /* the biome's own surface */
    }
    return S.surface[sess.biome] || S.fallback;
  }
  /** Called every frame of the walk after the session updated. Cheap: a few comparisons. */
  function walkTick(sess) {
    if (st.scene !== "walk" || !sess || !sess.stats) return;
    const S = CFG().STEP;
    const d = sess.stats.dist - walk.dist;
    walk.dist = sess.stats.dist;
    if (d > 0 && d < 3 && sess.leaderMoving) {
      walk.acc += d;
      const stride = sess.sprinting ? S.sprintTiles : S.walkTiles;
      if (walk.acc >= stride) {
        walk.acc %= stride;
        onEvent("walk.step", { surface: surfaceOf(sess) });
      }
    }
    if (sess.sprinting && !walk.sprinting) onEvent("walk.sprint", {});
    walk.sprinting = !!sess.sprinting;
    const kind = sess.act ? sess.act.kind : null;
    if (kind !== walk.act) {
      walk.act = kind;
      if (kind === "rest") onEvent("walk.rest", {});
      else if (kind === "survey") onEvent("walk.survey", {});
      else if (kind === "gather") {
        const s =
          sess.map && sess.map.sites && sess.map.sites[sess.act.data.id];
        onEvent("walk.gather", { kind: s && s.kind });
      }
    }
    // a camp is a quiet place: the music dips while the team is near its fire or resting
    const camp = (sess.focus && sess.focus.kind === "camp") || kind === "rest";
    if (camp && !ducks.camp) duckOn("camp", "camp");
    else if (!camp && ducks.camp) duckOff("camp");
  }
  function walkEnd() {
    walk.acc = 0;
    duckOff("camp");
    duckOff("pause");
    st.paused = false;
  }
  /** The walk's pause menu: the music dips while it is open. */
  function setPaused(on) {
    st.paused = !!on;
    if (on) duckOn("pause", "pause");
    else duckOff("pause");
  }

  // ---------------- the screen: the mute button, the settings card, the sliders ----------------

  const icon = (n) =>
    typeof G !== "undefined" && G.Icons && G.Icons.html
      ? G.Icons.html(n, 16)
      : n === "mute"
        ? "🔇"
        : "🔊";
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  /** Keeps every visible control in line with the settings (the mute buttons, the labels, the sliders). */
  function refreshUi() {
    if (typeof document === "undefined") return;
    const m = muted();
    // Only what CHANGED is written: a button redrawn under a pointer that is pressing it would lose its click (the press and the release
    // would land on different nodes), and this runs on every press.
    document.querySelectorAll("[data-snd-mute]").forEach((b) => {
      const state = m ? "mute" : "sound";
      if (b.dataset.sndState !== state) {
        b.innerHTML = icon(state);
        b.dataset.sndState = state;
        b.setAttribute("aria-pressed", String(m));
        const label = m ? "Sound is off. Turn it on" : "Sound is on. Mute";
        b.setAttribute("aria-label", label);
        b.title = label;
      }
    });
    document.querySelectorAll("[data-snd-label]").forEach((b) => {
      const text = m ? "Sound: off" : "Sound: on";
      if (b.textContent !== text) b.textContent = text;
    });
    document.querySelectorAll("[data-snd-vol]").forEach((r) => {
      const v = Math.round(volume(r.dataset.sndVol) * 100);
      if (+r.value !== v && document.activeElement !== r) r.value = v;
      const out = r.parentNode && r.parentNode.querySelector("output");
      if (out) out.textContent = String(v);
    });
  }
  /** The Sound card of the Account popup (park-ui.js puts it in statusBody). */
  function settingsHtml() {
    const m = muted();
    const row = (k, label) => {
      const v = Math.round(volume(k) * 100);
      return `<div class="pk-vol"><label for="pk-vol-${k}">${label}</label><input id="pk-vol-${k}" type="range" min="0" max="100" step="5" value="${v}" data-snd-vol="${k}" aria-valuetext="${v} percent"><output>${v}</output></div>`;
    };
    return `<div class="pk-card" id="pk-sound"><h3>Sound <span class="pk-muted">saved on this device</span></h3>
        <div class="pk-actions"><button type="button" class="btn small ${m ? "" : "gold"}" data-act="sound-toggle" data-snd-label aria-pressed="${!m}">${m ? "Sound: off" : "Sound: on"}</button></div>
        ${row("music", "Music")}${row("sfx", "Effects")}${row("cries", "Cries")}
        <p class="pk-muted">Everything is made by your device as it plays: no sound files. Music includes the weather ambience. Browsers start sound after your first click or tap.</p></div>`;
  }
  /** park-ui.js hands every press here first: the sound buttons are handled and the press ends there. */
  function handleAct(el) {
    if (!el || !el.dataset || el.dataset.act !== "sound-toggle") return false;
    const on = !mute();
    if (on) onEvent("ui.toggle", {}); // a blip to hear that sound is back (silent when it was just muted)
    return true;
  }
  /** One slider moved: apply at once, and let the player hear the new level when they let go. */
  function onSlider(ev) {
    const t = ev.target;
    if (!t || !t.dataset || !t.dataset.sndVol) return;
    setVolume(t.dataset.sndVol, (+t.value || 0) / 100);
    if (ev.type !== "change") return;
    const k = t.dataset.sndVol;
    if (k === "sfx") onEvent("ui.confirm", {});
    else if (k === "cries") {
      const p = park(),
        r = p && p.residents && p.residents[0];
      if (r) cry(r.dex, "test");
    }
  }

  // ---------------- the timer and the first click ----------------

  function poll() {
    try {
      const e = eng();
      const running = !!e && e.ctx.state === "running";
      if (e && rigged !== e.ctx) {
        ensureRig();
        apply();
      }
      if (running !== lastRunning) {
        lastRunning = running;
        apply(); // the context started (or was suspended): the beds come with it
      }
      refreshDuck();
      if (e && !broken) applyBuses();
      // popups that count as the soft "screen bed" (Storage, Bag, Pokédex): the music dips while one is open
      const ui = typeof G !== "undefined" ? G.ParkUI : null;
      if (ui && ui.popups) {
        const screen = ui.popups.some((id) => MIX().screens.includes(id));
        if (screen && !ducks.screen) duckOn("screen", "screen");
        else if (!screen && ducks.screen) duckOff("screen");
      }
      if (e) prune(e);
    } catch (err) {
      /* the timer must never stop */
    }
  }

  let inited = false;
  function init() {
    if (inited) return;
    inited = true;
    if (typeof window === "undefined") return;
    // The game's engine creates (and resumes) its context on the first gesture; this runs after it and adds the park's nodes.
    const gesture = () => {
      try {
        if (GA()) GA().unlock();
        ensureRig();
        apply();
        refreshUi();
      } catch (err) {
        /* silence */
      }
    };
    if (window.addEventListener) {
      for (const ev of ["pointerdown", "pointerup", "touchend", "keydown"])
        window.addEventListener(ev, gesture, { capture: true });
    }
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("input", onSlider);
      document.addEventListener("change", onSlider);
    }
    const t =
      typeof setInterval === "function" ? setInterval(poll, MIX().pollMs) : 0;
    if (t && t.unref) t.unref(); // a node test never waits for it
    apply(); // asks for the park theme at once (it starts after the first click)
    refreshUi();
  }

  // ---------------- what the dev panel and the tests read ----------------

  const api = {
    init,
    setScene,
    setBiome,
    setWeather,
    syncPark,
    onEvent,
    cry,
    setVolume,
    setVolumes,
    mute,
    actBegin,
    actToast,
    handleAct,
    settingsHtml,
    refreshUi,
    walkStart,
    walkTick,
    walkEnd,
    setPaused,
    unlock: () => {
      try {
        if (GA()) GA().unlock();
        ensureRig();
        apply();
      } catch (err) {
        /* nothing */
      }
    },
    /** Which cries may play: the default asks the park's Pokédex; a test or the dev panel can replace it (null = the default). */
    setKnown: (fn) => (known = typeof fn === "function" ? fn : null),
    /** Cries from the synth, or from a listed recording when there is one. */
    setCrySource: (s) => (st.source = s === "file" ? "file" : "synth"),
    /** Runs the timer's work once (tests and the dev panel). */
    poll,
    /** Plays a track whatever the scene says until released with null (tests and the dev panel). */
    holdTrack(name) {
      hold = name || null;
      apply();
    },
    /** Forgets only the repeat limits (a second play of the same effect or cry sounds at once). */
    resetLimits() {
      for (const k of Object.keys(lastAt)) delete lastAt[k];
      for (const k of Object.keys(cryAt)) delete cryAt[k];
    },
    /** Forgets the repeat limits, the plays in progress and the counters (tests). */
    reset() {
      for (const k of Object.keys(lastAt)) delete lastAt[k];
      for (const k of Object.keys(cryAt)) delete cryAt[k];
      plays.length = cryPlays.length = log.length = 0;
      stats.played = stats.dropped = stats.skipped = stats.cries = 0;
      alertIds = null;
    },
    get log() {
      return log;
    },
    get state() {
      const e = eng();
      return {
        scene: st.scene,
        back: st.back,
        biome: st.biome,
        weather: st.weather,
        walkBiome: st.walkBiome,
        walkWeather: st.walkWeather,
        track: curTrack || null,
        layers: Object.keys(layerNodes),
        layersWanted: layersWanted.map(([id]) => id),
        muted: muted(),
        volumes: {
          music: volume("music"),
          sfx: volume("sfx"),
          cries: volume("cries"),
        },
        voices: Object.assign(voices(), { cries: cryPlays.length }),
        ducks: Object.keys(ducks),
        duckLevel,
        engine: !!e,
        running: !!e && e.ctx.state === "running",
        rigged: !!rigged && !broken,
        source: st.source,
        paused: st.paused,
        hold,
        criesGain,
        stats: Object.assign({}, stats),
      };
    },
    trackFor,
    bedsFor,
    isKnown,
  };
  init();
  return api;
})();
