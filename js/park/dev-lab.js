/* ============ dev-lab.js — Pokemon Park DEV MODE: the expedition lab, the catch lab and the performance meter ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js; a no-op without `?dev`). Rules and drawing, no DOM: the screens are in
 * js/ui/park-dev-ui.js. It extends G.ParkDev (js/park/dev.js).
 *
 *   EXPEDITION   builds the expedition record through Expedition.start (the real rule), then lets the host play it with the
 *                optional DEBUG hooks of js/explore (session.debug: reveal, infinite energy, no hazards, free abilities, speed,
 *                and two drawing hooks used by the overlay below). Production never sets them.
 *   CATCH LAB    puts a catch scene against any species / level / temperament / HP into the sandbox expedition record, shows the odds
 *                math (Catch.confidence) and simulates N throws with the real throw rule and a seeded RNG.
 *   PERF         frame time over the last seconds (a requestAnimationFrame loop that only runs while someone asks for it).
 */
(() => {
  if (!window.G || !G.ParkDev) return;
  const D = G.ParkDev,
    T = D.data;
  const P = G.Park,
    S = P.Species,
    X = P.Expedition,
    C = P.Catch,
    Host = P.ExploreHost;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const park = () => D.sandbox.park;
  const TS = () => G.Explore.Config.TS;
  const ROLES = () => G.Explore.Config.ROLES;

  // ================= performance meter =================

  const perf = {
    frames: [], // [{ t, dt }]
    raf: 0,
    last: 0,
    users: 0,
    /** Starts the sampling loop (counted: stop() needs as many calls). */
    start() {
      perf.users++;
      if (perf.raf || typeof requestAnimationFrame !== "function") return;
      const loop = (t) => {
        perf.raf = requestAnimationFrame(loop);
        if (perf.last) perf.frames.push({ t, dt: t - perf.last });
        perf.last = t;
        const cut = t - T.PERF_WINDOW_MS;
        while (perf.frames.length && perf.frames[0].t < cut)
          perf.frames.shift();
      };
      perf.raf = requestAnimationFrame(loop);
    },
    stop() {
      perf.users = Math.max(0, perf.users - 1);
      if (perf.users || !perf.raf) return;
      cancelAnimationFrame(perf.raf);
      perf.raf = 0;
      perf.last = 0;
      perf.frames = [];
    },
    /** { fps, p50, p95, max, n, cpu } over the window (frame times in ms; cpu = last update + draw of the park scene). */
    stats(list = perf.frames.map((f) => f.dt)) {
      const n = list.length;
      if (!n) return { fps: 0, p50: 0, p95: 0, max: 0, n: 0, cpu: cpuMs() };
      const s = list.slice().sort((a, b) => a - b);
      const q = (k) => s[Math.min(n - 1, Math.floor(k * n))];
      const mean = list.reduce((t, v) => t + v, 0) / n;
      return {
        fps: Math.round(1000 / mean),
        p50: round1(q(0.5)),
        p95: round1(q(0.95)),
        max: round1(s[n - 1]),
        n,
        cpu: cpuMs(),
      };
    },
  };
  const round1 = (v) => Math.round(v * 10) / 10;
  const cpuMs = () =>
    G.ParkUI && G.ParkUI.frameStats ? round1(G.ParkUI.frameStats.last) : 0;

  // ================= expedition: teams, record, hooks =================

  /** The shared debug options object the host hands to every walk (live: the screens flip its fields while a walk runs). */
  const debug = {
    reveal: false,
    infinite: false,
    noHazards: false,
    freeAbilities: false,
    speed: 1,
    overlay: {
      on: false,
      grid: true,
      reach: true,
      spawn: true,
      ai: true,
      ids: true,
      fps: true,
    },
    world: null,
    screen: null,
  };

  /** The three walk roles of a test team; the species is the table's default for each role. */
  function teamDex(role) {
    const d = T.TEAM_DEFAULT[role];
    if (d && S.has(d) && S.get(d).roles.includes(role)) return d;
    const f = S.LIST.find((s) => s.roles.includes(role));
    return f ? f.dex : 25;
  }
  /**
   * Makes a test team of three NEW residents in a park (rules: P.addResident; the room rule is skipped, it is a test) and heals
   * them. `spec` = [{ dex?, role }] (a role the species does not list is forced: sanitize resets it on the next load).
   */
  function autoTeam(p, parkId, spec) {
    const rows = (
      spec && spec.length ? spec : T.TEAM_BALANCED.map((role) => ({ role }))
    ).slice(0, 3);
    const ids = [];
    for (const row of rows) {
      const dex = row.dex || teamDex(row.role);
      const r = P.addResident(p, dex, {
        seed: dex + ids.length + 1,
        park: parkId,
        lvl: 10 + ids.length,
        friend: 50,
      });
      if (ROLES().includes(row.role)) r.role = row.role;
      r.stamina = P.MAX_STAMINA;
      ids.push(r.id);
    }
    return ids;
  }
  /** The biome whose pool a region uses (each of the ten biomes has a region of its own). */
  const biomeOfRegion = (id) => {
    const l = P.Biomes.LIST.filter((b) => b.region === id);
    return (l.find((b) => b.enabled) || l[0] || {}).id;
  };

  const regions = () =>
    Object.keys(P.Biomes.REGIONS).map((id) => ({
      id,
      name: P.Biomes.REGIONS[id].name,
    }));

  /** The record of a lab / test expedition: the REAL start rule, with the waiting list lifted for a moment (a test must not be blocked by it). */
  function makeRecord(p, ids, parkId, o = {}) {
    const pend = p.pending;
    p.pending = [];
    const prevTeam = p.team.slice();
    try {
      const r = X.start(p, ids, parkId, o.seed, {
        balls: o.balls,
        supplies: o.supplies,
      });
      if (!r.ok) return r;
      return ok({ exp: p.expedition, prevTeam });
    } finally {
      p.pending = pend;
    }
  }

  const expedition = {
    debug,
    regions,
    autoTeam,
    teamDex,
    /**
     * READ-ONLY view of the wild pools (wild.js): the whole pool of a biome with each species' tier, weight, rank gate and condition,
     * which of them the context { rank, weather, hour, seed } lets through, and the trail it would give. o: { park | biome (any
     * profile: closed and planned ones too), rank, weather (walk id), hour, seed, and the list filters q (a name part or a number),
     * tier, eligible (only what the context lets through) }. Nothing is stored or started. → { ..., total, rows (filtered) }
     */
    wildPools(o = {}, p = park()) {
      const pk = P.parkOf(p, o.park) || P.currentPark(p);
      const biome = o.biome || pk.biome;
      const pool = P.WildConfig.poolOf(biome);
      if (!pool) return fail("No pool for " + biome + ".");
      const ctx = {
        rank: Math.max(1, Math.min(5, +o.rank || P.Economy.rank(p.rep))),
        weather: o.weather || "clear",
        hour: Math.max(0, Math.min(23, o.hour != null ? +o.hour : P.Wild.hourAt())),
        seed: +o.seed || 1,
        clues: p.clues,
      };
      const trail = P.Wild.select(biome, ctx);
      const text = String(o.q || "").trim().toLowerCase().replace(/^#/, "");
      const rows = pool.entries.map((e) => {
        const m = P.Wild.meets(e, ctx);
        return {
          dex: e.dex,
          name: G.DEX_BY[e.dex].name,
          tier: e.tier,
          w: P.WildConfig.TIER[e.tier].w,
          rank: e.rank,
          temper: e.temper,
          when: P.Wild.whenText(e.when),
          meets: m,
          onTrail: trail.pool.some((x) => x.dex === e.dex),
          sighting: !!(trail.rare && trail.rare.dex === e.dex),
        };
      }).filter(
        (r) =>
          (!o.tier || r.tier === o.tier) &&
          (!o.eligible || r.meets.ok) &&
          (!text || r.name.toLowerCase().includes(text) || String(r.dex) === text),
      );
      return ok({
        biome,
        open: pool.open,
        ctx,
        rows,
        total: pool.entries.length,
        count: pool.count,
        trail: trail.pool,
        rare: trail.rare,
      });
    },
    /** Walk weather ids offered by the setup ('' = the park's own). */
    weathers: () => T.WALK_WEATHER.slice(),
    /**
     * Starts an expedition from `setup.park` through the real rule. setup: { park, region, seed, weather, team: [ids] | null,
     * roles: [{dex?, role}] (auto team), heal (default true), balls, supplies, begin (default true: the host plays it) }.
     * The park may be of ANY biome; region / weather / debug options are overridden after the record exists.
     */
    start(setup = {}, p = park()) {
      if (p.expedition)
        return fail(
          "An expedition is already underway: call it home or finish it first.",
        );
      const pk = P.parkOf(p, setup.park) || P.currentPark(p);
      if (!pk) return fail("No such park.");
      let ids = (setup.team || []).filter((id) => P.find(p, id));
      if (ids.length !== 3) ids = autoTeam(p, pk.id, setup.roles);
      for (const id of ids) {
        const r = P.find(p, id);
        r.park = pk.id;
        if (setup.heal !== false) r.stamina = P.MAX_STAMINA;
      }
      const rec = makeRecord(p, ids, pk.id, setup);
      if (!rec.ok) return rec;
      const exp = rec.exp;
      if (setup.region && P.Biomes.REGIONS[setup.region])
        exp.region = setup.region;
      if (setup.weather) exp.weather = setup.weather;
      // The trail of wild Pokémon was chosen at departure: choose it again for the weather / region / hour the developer forced.
      if (setup.region || setup.weather || setup.hour != null)
        P.Wild.refresh(p, exp, {
          hour: setup.hour,
          rank: setup.rank,
          biome: setup.region ? biomeOfRegion(setup.region) : undefined,
        });
      Object.assign(debug, setup.debug || {});
      Host.debug = debug;
      installOverlay();
      D.sandbox.done(p, { scene: true });
      if (setup.begin !== false && typeof document !== "undefined")
        Host.begin();
      return ok({ team: ids, record: exp });
    },
    /** The running walk (a G.Explore session) or null. */
    get session() {
      return Host.session || null;
    },
    /** Updates the live debug options; the walk reads them every frame. */
    setDebug(patch) {
      const { overlay, ...rest } = patch || {};
      const wasOn = debug.overlay.on;
      Object.assign(debug, rest);
      if (overlay) Object.assign(debug.overlay, overlay); // merged: toggling one layer keeps the others
      if (debug.overlay.on && !wasOn) perf.start();
      else if (!debug.overlay.on && wasOn) perf.stop();
      return debug;
    },
    /** Free tile near (tx, ty) to stand on: not a wall, not solid, not an obstacle. */
    freeTile(s, tx, ty, minDist = 0) {
      const mp = s.map;
      for (let r = minDist; r < 12; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x = tx + dx,
              y = ty + dy;
            if (x < 1 || y < 1 || x >= mp.w - 1 || y >= mp.h - 1) continue;
            const i = y * mp.w + x;
            if (mp.terr[i] === 1 || mp.solid[i] || mp.obst[i]) continue;
            return [x, y];
          }
      return [tx, ty];
    },
    /** Puts the team on a tile (and reveals around it). */
    tp(tx, ty, s = Host.session) {
      if (!s) return fail("No expedition is running.");
      const t = TS();
      s.members.forEach((m, i) => {
        m.x = (tx + 0.5) * t + (i - 1) * 10;
        m.y = (ty + 0.5) * t + i * 4;
        m.ft = -1;
      });
      s.trail = [{ x: s.leader().x, y: s.leader().y }];
      s.revealAll();
      s.computeFocus();
      return ok({ tile: [tx, ty] });
    },
    teleports: () => T.TELEPORTS.slice(),
    tpCounter: 0,
    /** Teleports to a named place of the map: start, return, camp, landmark, injured, site, obstacle (a tile beside it), wild. */
    teleport(where, s = Host.session) {
      if (!s) return fail("No expedition is running.");
      const mp = s.map,
        n = expedition.tpCounter++;
      const pickOf = (list) => list[n % list.length];
      let at = null;
      if (where === "start")
        at = [
          mp.start.spawn ? mp.start.spawn.tx : mp.start.tx,
          mp.start.spawn ? mp.start.spawn.ty : mp.start.ty,
        ];
      else if (where === "return") at = [mp.ret.tx, mp.ret.ty];
      else if (where === "camp" && mp.camps.length)
        ((at = pickOf(mp.camps)), (at = [at.tx, at.ty]));
      else if (where === "landmark" && mp.landmark)
        at = [mp.landmark.tx, mp.landmark.ty];
      else if (where === "injured" && mp.injured)
        at = [mp.injured.tx, mp.injured.ty];
      else if (where === "site" && mp.sites.length)
        ((at = pickOf(mp.sites)), (at = [at.tx, at.ty]));
      else if (where === "obstacle" && mp.obstacles.length)
        at = pickOf(mp.obstacles).tiles[0];
      else if (where === "wild") {
        const w = pickOf(s.wild.filter((x) => !x.gone) || []);
        if (w) at = [Math.floor(w.x / TS()), Math.floor(w.y / TS())];
      }
      if (!at) return fail("This map has no " + where + ".");
      const free = expedition.freeTile(
        s,
        at[0],
        at[1],
        where === "start" ? 0 : where === "wild" ? 6 : 1, // (beside a wild one, but not on it)
      );
      return expedition.tp(free[0], free[1], s);
    },
    /** Opens every obstacle (the real "open" set: the flood fill, the drawing and the walk all read it). */
    openAll(s = Host.session) {
      if (!s) return fail("No expedition is running.");
      for (const o of s.map.obstacles) s.open.add(o.id);
      s.seenRev++;
      return ok({ opened: s.map.obstacles.length });
    },
    /** Adds a landmark or an injured Pokémon beside the leader when the map has none (the real objectives pick it up). */
    spawnObjective(kind, s = Host.session) {
      if (!s) return fail("No expedition is running.");
      const l = s.leader(),
        t = TS();
      const at = expedition.freeTile(
        s,
        Math.floor(l.x / t) + 3,
        Math.floor(l.y / t),
        0,
      );
      if (kind === "landmark") {
        s.map.landmark = { tx: at[0], ty: at[1], name: "Test landmark" };
        s.obj.landmark = { present: true, done: false, prog: 0 };
      } else if (kind === "injured") {
        s.map.injured = {
          tx: at[0],
          ty: at[1],
          dex: G.Park.Biomes.REGIONS[s.region]
            ? G.Park.Biomes.REGIONS[s.region].pool[0].dex
            : 133,
          pocket: -1,
        };
        s.obj.rescue = { present: true, state: "none" };
      } else return fail("Unknown objective.");
      s.computeFocus();
      return ok({ tile: at });
    },
    /** A wild Pokémon appears NOW and the walk announces the encounter (the host opens the real catch scene). */
    force(o = {}, s = Host.session) {
      if (!s) return fail("No expedition is running.");
      if (s.mode !== "explore")
        return fail("The walk is not exploring right now.");
      const dex = +o.dex || 25;
      if (!S.has(dex)) return fail("Unknown species.");
      const l = s.leader(),
        t = TS();
      const at = expedition.freeTile(
        s,
        Math.floor(l.x / t) + 2,
        Math.floor(l.y / t),
        0,
      );
      const w = {
        id: 9000 + s.wild.length,
        dex,
        temper: G.Explore.Config.TEMPERS[o.temper] ? o.temper : "curious",
        rare: !!o.rare,
        guard: -1,
        x: (at[0] + 0.5) * t,
        y: (at[1] + 0.5) * t,
        hx: (at[0] + 0.5) * t,
        hy: (at[1] + 0.5) * t,
        roam: 2,
        face: 0,
        state: "wander",
        st: 0,
        tx: null,
        ty: null,
        rev: 0,
        calm: 0,
        scared: 0,
        cool: 0,
        trust: 0,
        obs: 0,
        lure: -1,
        gone: false,
        moving: false,
      };
      // A shiny encounter: the walk's flag, and the trip's record carries the same species as its shiny (the park believes only that).
      if (o.shiny && P.Shiny.eligible(dex)) {
        Object.assign(w, { shiny: true, seenAt: s.t, warned: 0 });
        const exp = park().expedition;
        if (exp && exp.wild) exp.wild.shiny = [dex, w.temper, "common"];
      }
      s.wild.push(w);
      s.requestEncounter(w, !!o.ambushed);
      return ok({ wildId: w.id });
    },
    /** Ends the walk now with an outcome (the host maps it into the park and opens the report). */
    finish(outcome = "returned", s = Host.session) {
      if (!s) return fail("No expedition is running.");
      if (!T.OUTCOMES.includes(outcome)) return fail("Unknown outcome.");
      if (outcome === "retreated") s.retreat();
      else s.finish(outcome, outcome === "returned" ? "return" : undefined);
      return ok({ outcome });
    },
    /** Without a window (tests, console): finishes the stored record through the real mapping and returns the report. */
    recall(p = park()) {
      return p.expedition
        ? ok({ done: Host.recall() })
        : fail("No expedition.");
    },
    /** Cancels a stored expedition record (a scene that was never played), the team stays home. */
    cancel(p = park()) {
      if (!p.expedition) return fail("No expedition.");
      p.expedition = null;
      D.sandbox.done(p, { scene: true });
      return ok();
    },
  };

  // ================= the debug overlay (drawn through the two hooks of the session) =================

  const cache = { key: "", dist: null };
  const TEMPER_COLOR = () =>
    (G.Explore.Render && G.Explore.Render.TEMPER_COLOR) || {};
  /** World-space overlay: tile grid, reachability, spawn areas, wild awareness cones and states, object ids. */
  function drawWorld(ctx, s, cam) {
    const ov = debug.overlay;
    if (!ov.on) return;
    const t = TS(),
      mp = s.map;
    const x0 = Math.max(0, Math.floor(cam.left() / t)),
      y0 = Math.max(0, Math.floor(cam.top() / t));
    const x1 = Math.min(mp.w - 1, Math.ceil((cam.left() + cam.w) / t)),
      y1 = Math.min(mp.h - 1, Math.ceil((cam.top() + cam.h) / t));
    ctx.save();
    if (ov.reach) {
      const l = s.leader(),
        lx = Math.floor(l.x / t),
        ly = Math.floor(l.y / t),
        key = [s.seed, lx, ly, s.open.size].join(":");
      if (cache.key !== key) {
        cache.key = key;
        cache.dist = G.Explore.MapGen.reach(mp, lx, ly, s.open);
      }
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const i = y * mp.w + x;
          if (mp.terr[i] === 1) continue;
          ctx.fillStyle =
            cache.dist[i] >= 0 ? "rgba(80,255,120,.22)" : "rgba(255,60,60,.34)";
          ctx.fillRect(x * t, y * t, t, t);
        }
    }
    if (ov.grid) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255,255,255,.34)";
      ctx.beginPath();
      for (let x = x0; x <= x1 + 1; x++)
        (ctx.moveTo(x * t, y0 * t), ctx.lineTo(x * t, (y1 + 1) * t));
      for (let y = y0; y <= y1 + 1; y++)
        (ctx.moveTo(x0 * t, y * t), ctx.lineTo((x1 + 1) * t, y * t));
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.55)";
      ctx.font = "8px monospace";
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          if (x % 5 === 0 && y % 5 === 0)
            ctx.fillText(x + "," + y, x * t + 2, y * t + 9);
    }
    const col = TEMPER_COLOR();
    for (const w of s.wild) {
      if (w.gone || w.x < cam.left() - 400 || w.x > cam.left() + cam.w + 400)
        continue;
      const tm = G.Explore.Config.TEMPERS[w.temper],
        c = col[w.temper] || "#fff";
      if (ov.spawn) {
        ctx.strokeStyle = c;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(w.hx, w.hy, Math.max(1, w.roam) * t, 0, 6.2832);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = c;
        ctx.fillRect(w.hx - 2, w.hy - 2, 4, 4);
      }
      if (ov.ai) {
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = c;
        ctx.beginPath();
        if (w.temper === "territorial")
          ctx.arc(w.hx, w.hy, tm.guard * t, 0, 6.2832);
        else {
          const half = (tm.fov / 2) * (Math.PI / 180);
          ctx.moveTo(w.x, w.y);
          ctx.arc(w.x, w.y, tm.view * t, w.face - half, w.face + half);
          ctx.closePath();
        }
        ctx.fill();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.arc(w.x, w.y, (tm.hear || 0) * t, 0, 6.2832);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#fff";
        ctx.font = "9px monospace";
        ctx.fillText(w.state, w.x - 14, w.y - 26);
      }
      if (ov.ids) {
        ctx.fillStyle = "#fff";
        ctx.font = "9px monospace";
        ctx.fillText(
          "#" + w.id + " dex" + w.dex + " " + w.temper,
          w.x - 24,
          w.y - 36,
        );
      }
    }
    if (ov.ids) {
      ctx.font = "9px monospace";
      ctx.fillStyle = "#ffd23f";
      for (const o of mp.obstacles)
        if (o.cx > x0 - 2 && o.cx < x1 + 2 && o.cy > y0 - 2 && o.cy < y1 + 2)
          ctx.fillText(
            (s.open.has(o.id) ? "o" : "x") + o.id + " " + o.kind,
            o.cx * t - 10,
            o.cy * t,
          );
      ctx.fillStyle = "#9bd0ff";
      for (const st of mp.sites)
        if (st.tx >= x0 && st.tx <= x1 && st.ty >= y0 && st.ty <= y1)
          ctx.fillText("site" + st.id + " " + st.kind, st.tx * t, st.ty * t);
      ctx.fillStyle = "#7ef0a0";
      ctx.fillText("START", mp.start.tx * t, mp.start.ty * t);
      ctx.fillText("RETURN", mp.ret.tx * t, mp.ret.ty * t);
      for (const c of mp.camps) ctx.fillText("camp" + c.id, c.tx * t, c.ty * t);
    }
    ctx.restore();
  }
  /** Screen-space overlay: seed, ids and counters, FPS and frame time. */
  function drawScreen(ctx, s, w, h) {
    const ov = debug.overlay;
    if (!ov.on) return;
    const st = perf.stats();
    const lines = [
      `seed ${s.seed} · ${s.biome} ${s.map.w}x${s.map.h}`,
      `region ${s.region || "-"} · weather ${s.weather.id}`,
      `t ${s.t.toFixed(1)}s · ${s.mode} · energy ${s.pool.toFixed(0)}/${s.poolMax}`,
      `wild ${s.wild.filter((x) => !x.gone).length} · obstacles ${s.open.size}/${s.map.obstacles.length} open`,
      ov.fps ? `${st.fps} fps · p50 ${st.p50} · p95 ${st.p95} ms · cpu ${st.cpu}` : "",
    ].filter(Boolean);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = "11px monospace";
    ctx.fillStyle = "rgba(0,0,0,.65)";
    const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12;
    ctx.fillRect(
      236,
      44, // under the energy bar of the walk, left of its objectives
      bw,
      lines.length * 14 + 8,
    );
    ctx.fillStyle = "#9ff0b8";
    lines.forEach((l, i) =>
      ctx.fillText(l, 242, 44 + 14 + i * 14 - 3),
    );
    ctx.restore();
  }
  function installOverlay() {
    debug.world = drawWorld;
    debug.screen = drawScreen;
    if (debug.overlay.on) perf.start();
  }

  // ================= catch lab =================

  /** A walk's encounter payload for a species (every approach open), as the catch scene wants it. */
  function payloadFor(exp, cfg) {
    const ids = ["observe", "offer", "calm", "battle", "back"];
    return {
      wildId: 77,
      dex: cfg.dex,
      name: G.DEX_BY[cfg.dex].name,
      temperament: cfg.temper,
      rare: false,
      ambushed: !!cfg.ambushed,
      approachOptions: ids.map((id) => ({
        id,
        label: id,
        hint: "",
        ok: true,
        why: "",
        recommended: id === "observe",
      })),
      position: { x: 0, y: 0, tx: 0, ty: 0 },
      modifiers: {
        calmed: !!cfg.calmed,
        trust: cfg.trust || 0,
        clues: 0,
        weather: "clear",
        charmer: true,
        scout: true,
      },
    };
  }
  /**
   * Builds the lab scene on park `q` (the live sandbox, or a scratch copy): an expedition record with a test team and a catch
   * scene against `cfg` = { dex, lvl, temper, hpPct, trust, ambushed, calmed, balls: {tier: n}, berries, team, park }.
   * → { ok, exp, prevTeam }
   */
  function labScene(q, cfg0) {
    const cfg = Object.assign({}, T.CATCH_DEFAULT, cfg0);
    if (!S.has(cfg.dex)) return fail("Unknown species.");
    const pk = P.parkOf(q, cfg.park) || P.currentPark(q);
    let ids = (cfg.team || []).filter((id) => P.find(q, id));
    if (ids.length !== 3) ids = autoTeam(q, pk.id, null);
    const balls = P.Balls.cleanPack(
      Object.assign(P.Balls.fresh(0), cfg.balls),
      null,
    );
    const rec = makeRecord(q, ids, pk.id, { seed: cfg.seed || 4242, balls });
    if (!rec.ok) return rec;
    const exp = rec.exp;
    const members = exp.team.map((id) => ({
      id,
      stamina: P.find(q, id).stamina,
    }));
    exp.enc = C.createFrom(
      exp,
      payloadFor(exp, cfg),
      { berries: cfg.berries != null ? cfg.berries : 6, tiers: balls },
      members,
    );
    const enc = exp.enc;
    enc.lvl = Math.max(1, Math.min(100, Math.floor(cfg.lvl) || 5));
    enc.maxHp = Math.round((G.DEX_BY[cfg.dex].hp || 90) / 3) + enc.lvl;
    enc.hp = Math.max(
      1,
      Math.round(
        (enc.maxHp * Math.max(1, Math.min(100, +cfg.hpPct || 100))) / 100,
      ),
    );
    enc.ball = C.defaultBall(enc);
    return ok({ exp, prevTeam: rec.prevTeam });
  }
  const catchLab = {
    /** The factors of the odds (peaceful and per ball tier) for a setup, in a scratch copy: nothing in the sandbox changes. */
    odds(cfg, p = park()) {
      const q = clone(p),
        s = labScene(q, cfg);
      if (!s.ok) return s;
      const peaceful = C.confidence(q, s.exp);
      const tiers = {};
      for (const t of P.Balls.TIERS) {
        const can = P.Balls.canThrow(t, s.exp.enc.dex);
        tiers[t] = can.ok
          ? C.confidence(q, s.exp, { ball: t })
          : {
              value: 0,
              base: peaceful.value,
              label: "Cannot be thrown",
              factors: [],
              blocked: can.why,
            };
      }
      return ok({
        peaceful,
        tiers,
        enc: {
          dex: s.exp.enc.dex,
          lvl: s.exp.enc.lvl,
          hp: s.exp.enc.hp,
          maxHp: s.exp.enc.maxHp,
          temper: s.exp.enc.temper,
        },
      });
    },
    /**
     * Throws `throws` balls of each tier at a fresh copy of the scene with the REAL throw rule (Catch.throwBall), the seed of every
     * throw coming from one seeded stream: the same setup and seed give the same numbers. → { rows: [{ tier, odds, caught, rate }] }
     */
    simulate(cfg, o = {}, p = park()) {
      const n = o.throws || T.SIM.throws,
        seed = o.seed != null ? o.seed : T.SIM.seed;
      const q = clone(p),
        s = labScene(q, cfg);
      if (!s.ok) return s;
      const { exp } = s,
        base = clone(exp.enc);
      const rows = [];
      P.Balls.TIERS.forEach((tier, ti) => {
        if (!P.Balls.canThrow(tier, base.dex).ok) {
          rows.push({
            tier,
            odds: 0,
            caught: 0,
            throws: 0,
            rate: 0,
            blocked: true,
          });
          return;
        }
        let caught = 0;
        const odds = C.confidence(q, exp, { ball: tier }).value;
        for (let i = 0; i < n; i++) {
          const enc = clone(base);
          enc.seed = 1 + Math.floor(P.rand(seed, 900 + ti, i) * 2147483645);
          enc.balls = 0;
          enc.over = null;
          enc.bag.tiers = P.Balls.fresh(0);
          enc.bag.tiers[tier] = 1;
          enc.bag.balls = 1;
          enc.ball = tier;
          exp.enc = enc;
          C.throwBall(q, exp, tier);
          if (enc.over === "caught") caught++;
        }
        rows.push({ tier, odds, caught, throws: n, rate: caught / n });
      });
      return ok({ rows, throws: n, seed });
    },
    /** Opens the scene IN the sandbox park (the real catch screen shows it). Close it with close(). */
    open(cfg, p = park()) {
      if (p.expedition)
        return fail(
          "An expedition record already exists: finish or cancel it first.",
        );
      const s = labScene(p, cfg);
      if (!s.ok) return s;
      lab.prevTeam = s.prevTeam;
      lab.active = true;
      D.sandbox.persist();
      return ok({ exp: s.exp });
    },
    /** Removes the lab record: the team goes back to what it was and nothing is paid or caught. */
    close(p = park()) {
      if (lab.active) {
        p.expedition = null;
        if (lab.prevTeam) p.team = lab.prevTeam.filter((id) => P.find(p, id));
        lab.active = false;
        D.sandbox.done(p);
      }
      return ok();
    },
    get active() {
      return lab.active;
    },
  };
  const lab = { active: false, prevTeam: null };
  // A lab record never survives a reload: the sandbox would resume it as an expedition.
  if (
    D.sandbox.park &&
    D.sandbox.park.expedition &&
    !D.sandbox.park.expedition.run &&
    D.sandbox.park.expedition.enc
  )
    D.sandbox.park.expedition = null;

  Host.debug = debug; // every walk of this page (also one resumed after a reload) gets the live debug options
  installOverlay();
  D.perf = perf;
  D.expedition = expedition;
  D.catchLab = catchLab;
  D.debug = debug;
})();
