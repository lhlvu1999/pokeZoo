/* ============ explore/wild.js — roaming wild Pokemon with a temperament ============
 * Design doc 5.6.6. Wild Pokemon are PLACED by the map (mapgen.js), wander around a home point and
 * notice the team through an awareness cone (view distance + field of view; hearing only while the
 * team sprints). What they do next depends on their temperament:
 *
 *   timid       flees until it is far away       curious     walks up slowly, sniffs, loses interest
 *   aggressive  chases (slower than a sprint)    territorial warns, then chases inside its guard circle
 *   calm        wanders; never flees or chases
 *
 * Charmer's Calm, Battler's Power Through, bait and camps change that (calm / scared / lure /
 * safe circle). Contact (touching, or the interact button within reach) starts an ENCOUNTER: the
 * session pauses and onEncounter() hands the choice of approach to the catch scene.
 * Only the nearest few Pokemon are simulated (C.WILD.maxActive); every decision uses the run RNG
 * and every timer the run clock, so a serialised run replays exactly.
 */
G.Explore = G.Explore || {};
G.Explore.Wild = (() => {
  const C = G.Explore.Config,
    Team = () => G.Explore.Team;
  const TS = C.TS,
    W = C.WILD;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const alerted = new WeakSet(); // wild Pokémon whose noticing was already announced to the optional sound (config.js setAudio)
  const dexOf = (dex) =>
    (G.DEX_BY && G.DEX_BY[dex]) || { name: "#" + dex, types: ["normal"] };

  /** The wild id of the guardian of a legend trail (rules.legend): above every id the map gives (it has fewer than 60 spawns). */
  const LEGEND_ID = 990;

  /**
   * The tile the guardian of rules.legend stands on: the host's own `guardian.spot` ({ tx, ty }) when it is a free floor tile, else the
   * nearest free floor tile two to six tiles from the landmark (the return gate when a map has none): never on the landmark itself, so the
   * survey stays possible. Pure and deterministic. → { tx, ty } or null
   */
  function legendSpot(map, g) {
    const MG = G.Explore.MapGen;
    const free = (tx, ty) => {
      if (tx < 1 || ty < 1 || tx >= map.w - 1 || ty >= map.h - 1) return false;
      const i = ty * map.w + tx;
      return map.terr[i] === MG.FLOOR && !map.solid[i] && !map.obst[i] && !map.haz[i];
    };
    if (g && g.spot && free(g.spot.tx | 0, g.spot.ty | 0)) return { tx: g.spot.tx | 0, ty: g.spot.ty | 0 };
    const c = map.landmark || map.ret;
    const ring = [];
    for (let dy = -6; dy <= 6; dy++)
      for (let dx = -6; dx <= 6; dx++) {
        const d = Math.hypot(dx, dy);
        if (d >= 2 && d <= 6) ring.push([d, Math.atan2(dy, dx), dx, dy]);
      }
    ring.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, , dx, dy] of ring) if (free(c.tx + dx, c.ty + dy)) return { tx: c.tx + dx, ty: c.ty + dy };
    return null;
  }

  /** Wild Pokemon of a new run, from the map's spawn points (and, when rules.legend is active, the guardian of a legend trail). */
  function create(map, rules) {
    const out = createSpawns(map);
    const lg = rules && rules.legend;
    if (rules && rules.groups)
      for (const w of out.slice()) {
        const pack = packOf(w, map);
        if (!pack.length) continue;
        w.pack = pack.length;
        w.packDex = pack[0].dex;
        out.push(...pack);
      }
    if (lg && lg.active && lg.guardian && G.DEX_BY && G.DEX_BY[+lg.guardian.dex]) {
      const spot = legendSpot(map, lg.guardian);
      if (spot)
        out.push({
          id: LEGEND_ID,
          dex: +lg.guardian.dex,
          temper: "calm",
          rare: false,
          legend: true,
          guard: -1,
          x: (spot.tx + 0.5) * TS,
          y: (spot.ty + 0.5) * TS,
          hx: (spot.tx + 0.5) * TS,
          hy: (spot.ty + 0.5) * TS,
          roam: 0,
          face: Math.PI / 2,
          state: "wander",
          st: 0,
          tx: null,
          ty: null,
          rev: 0,
          calm: 0,
          scared: 0,
          cool: 0,
          trust: 0,
          obs: -999, // it is never "observed" as a sighting: the encounter is the whole point
          lure: -1,
          gone: false,
          moving: false,
        });
    }
    return out;
  }
  /** The pack of a leader species (config.js GROUPS): its followers, placed round its home. Pure, ids above the map's spawns. */
  function packOf(w, map) {
    const g = C.GROUPS[w.dex];
    if (!g || !G.DEX_BY || !G.DEX_BY[g.follow]) return [];
    const out = [];
    for (let k = 0; k < g.n; k++) {
      const side = (k - (g.n - 1) / 2) * C.PACK.side;
      out.push({
        id: PACK_ID + w.id * 4 + k,
        dex: g.follow,
        temper: w.temper,
        rare: false,
        guard: -1,
        follow: w.id,
        slot: side,
        x: w.hx + side * TS,
        y: w.hy + C.PACK.gap * TS,
        hx: w.hx,
        hy: w.hy,
        roam: 0,
        face: w.face,
        state: "wander",
        st: 0,
        tx: null,
        ty: null,
        rev: 0,
        calm: 0,
        scared: 0,
        cool: 0,
        trust: 0,
        obs: -999, // a follower is never a sighting on its own
        lure: -1,
        gone: false,
        moving: false,
      });
    }
    return out;
  }
  /** The wild id of the first follower slot: above the map's spawns (fewer than 60) and below the guardian's id. */
  const PACK_ID = 100;
  function createSpawns(map) {
    return map.spawns.map((s) => ({
      id: s.id,
      dex: s.dex,
      temper: s.temper,
      rare: !!s.rare,
      guard: s.guard,
      x: (s.tx + 0.5) * TS,
      y: (s.ty + 0.5) * TS,
      hx: (s.tx + 0.5) * TS,
      hy: (s.ty + 0.5) * TS,
      roam: s.roam,
      face: G.U.hash(s.id, map.seed, 17) * 6.2832,
      state: "wander",
      st: 0,
      tx: null,
      ty: null,
      rev: 0, // revealed (Scout) until this run time
      calm: 0, // calmed until
      scared: 0, // driven off until
      cool: 0, // keeps its distance until
      trust: 0,
      obs: 0, // seconds observed
      lure: -1,
      gone: false,
      moving: false,
      // A shiny (config.js SHINY): when it was first seen (run time, -1 = not yet) and whether its restless line was said.
      ...(s.shiny ? { shiny: true, seenAt: -1, warned: 0 } : {}),
    }));
  }

  /** The temperament table of a wild Pokémon: a shiny is a bit more skittish than its species (view and flee speed). */
  function tempOf(w) {
    const T = C.TEMPERS[w.temper];
    if (!w.shiny) return T;
    return Object.assign({}, T, {
      view: T.view * C.SHINY.viewMul,
      ...(T.flee ? { flee: T.flee * C.SHINY.fleeMul } : {}),
    });
  }

  const swims = (w) =>
    dexOf(w.dex).types.some((t) => ["water", "flying", "ice"].includes(t));
  const nameOf = (w) => dexOf(w.dex).name;

  /** Nearest member (alive or not: everyone is on the map). */
  function nearest(sess, w) {
    let best = null,
      bd = Infinity;
    for (const m of sess.members) {
      const d = Math.hypot(m.x - w.x, m.y - w.y);
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    return { m: best, d: bd };
  }

  /** Steps toward a point; returns the distance left. */
  function moveTo(sess, w, tx, ty, speed, dt) {
    const dx = tx - w.x,
      dy = ty - w.y,
      d = Math.hypot(dx, dy);
    if (d < 2 || !(speed > 0)) return d;
    const k = Math.min(1, (speed * dt) / d),
      ox = w.x,
      oy = w.y;
    w.x += dx * k;
    w.y += dy * k;
    w.face = Math.atan2(dy, dx);
    Team().collide(sess, w, 8, !swims(w));
    w.moving = Math.hypot(w.x - ox, w.y - oy) > 0.05;
    return Math.hypot(tx - w.x, ty - w.y);
  }

  /** Runs away from a point, choosing the first free heading so it does not get stuck on walls. */
  function moveAway(sess, w, fx, fy, speed, dt) {
    const base = Math.atan2(w.y - fy, w.x - fx),
      sgn = w.id % 2 ? 1 : -1;
    for (const off of [0, 0.7 * sgn, -0.7 * sgn, 1.5 * sgn, -1.5 * sgn]) {
      const a = base + off,
        px = w.x + Math.cos(a) * 18,
        py = w.y + Math.sin(a) * 18;
      if (
        Team().blockedTile(
          sess,
          Math.floor(px / TS),
          Math.floor(py / TS),
          !swims(w),
        )
      )
        continue;
      moveTo(sess, w, px, py, speed, dt);
      return true;
    }
    return false;
  }

  /** Does this wild Pokemon notice the nearest member right now? */
  function noticed(sess, w, T, nm, d) {
    const sc = G.Explore.Hazards.weatherNotice(sess),
      tiles = d / TS;
    // Hearing: only a sprinting team is loud.
    if (sess.sprinting && T.hear && tiles <= T.hear * W.sprintHear * sc)
      return true;
    if (w.temper === "territorial")
      return Math.hypot(nm.x - w.hx, nm.y - w.hy) <= T.guard * TS;
    if (tiles > T.view * sc) return false;
    const ang = Math.atan2(nm.y - w.y, nm.x - w.x);
    if (Math.abs(wrap(ang - w.face)) > (T.fov / 2) * (Math.PI / 180))
      return false;
    return Team().los(sess, w.x, w.y, nm.x, nm.y);
  }

  /** Keeps hostile Pokemon out of the camp circles. */
  function keepOutOfCamps(sess, w) {
    if (!["aggressive", "territorial"].includes(w.temper)) return;
    for (const c of sess.map.camps) {
      const cx = (c.tx + 0.5) * TS,
        cy = (c.ty + 0.5) * TS,
        d = Math.hypot(w.x - cx, w.y - cy),
        R = (C.CAMP.radius + 0.4) * TS;
      if (d < R) {
        const a = Math.atan2(w.y - cy, w.x - cx);
        w.x = cx + Math.cos(a) * R;
        w.y = cy + Math.sin(a) * R;
        if (["chase", "warn"].includes(w.state)) w.state = "return";
      }
    }
  }

  /** Wandering: walk to a point near home, pause, repeat. (tx == null means pausing.) */
  function wander(sess, w, T, dt) {
    if (w.tx == null) {
      if ((w.st -= dt) > 0) return;
      const a = sess.rng.range(0, 6.2832),
        r = sess.rng.range(0.3, 1) * w.roam * TS;
      const tx = w.hx + Math.cos(a) * r,
        ty = w.hy + Math.sin(a) * r;
      const blocked = Team().blockedTile(sess, Math.floor(tx / TS), Math.floor(ty / TS), !swims(w));
      w.tx = blocked ? w.hx : tx;
      w.ty = blocked ? w.hy : ty;
      w.st = sess.rng.range(3, 6); // longest walk before it stops to look around
    } else if ((w.st -= dt) <= 0) {
      w.tx = null;
      w.st = sess.rng.range(1.5, 4);
      return;
    }
    if (moveTo(sess, w, w.tx, w.ty, T.wander, dt) < 6) {
      w.tx = null;
      w.st = sess.rng.range(1, 3);
    }
  }

  /** One Pokemon, one step. */
  function step(sess, w, dt) {
    if (w.legend) {
      // The guardian of a legend trail waits where it is, never flees, never chases, ignores bait and turns to face the team when it is near.
      const { m: gm, d: gd } = nearest(sess, w);
      w.moving = false;
      if (gd < 10 * TS) w.face = Math.atan2(gm.y - w.y, gm.x - w.x);
      return;
    }
    const T = tempOf(w),
      t = sess.t;
    const { m: nm, d } = nearest(sess, w),
      tiles = d / TS;
    const calmed = w.calm > t,
      cooling = w.cool > t;
    w.moving = false;

    // Scared off by a Battler: heads home and ignores the team for a while.
    if (w.scared > t) {
      w.state = "retreat";
      moveAway(sess, w, nm.x, nm.y, 100, dt);
      return;
    }
    if (w.state === "retreat") w.state = "return";

    // Bait lures calm, curious and even aggressive Pokemon (territorial ones ignore it).
    if (w.temper !== "territorial" && w.state !== "eat" && w.state !== "lure") {
      const b = sess.baits.find(
        (q) => Math.hypot(q.x - w.x, q.y - w.y) <= C.BAIT.range * TS,
      );
      if (b) {
        w.state = "lure";
        w.lure = b.id;
      }
    }
    if (w.state === "lure" || w.state === "eat") {
      const b = sess.baits.find((q) => q.id === w.lure);
      if (!b) w.state = "wander";
      else if (w.state === "lure") {
        if (moveTo(sess, w, b.x, b.y, T.approach || 40, dt) < 0.9 * TS) {
          w.state = "eat";
          w.st = 3;
        }
        return;
      } else {
        w.st -= dt;
        if (w.st <= 0) {
          w.calm = t + C.BAIT.calm;
          w.trust = Math.min(100, w.trust + C.BAIT.trust);
          sess.baits = sess.baits.filter((q) => q.id !== b.id);
          w.state = "wander";
          w.lure = -1;
          sess.say(`${nameOf(w)} eats the bait and relaxes.`, "good");
        }
        return;
      }
    }

    const notice = !cooling && noticed(sess, w, T, nm, d);
    const hostileOK = !calmed; // calm blocks fleeing, chasing and guarding

    switch (w.state) {
      case "wander":
        if (notice) {
          // announced once per noticing (a calm Pokémon keeps wandering while it sees the team: no repeat until it loses sight)
          if (!alerted.has(w)) {
            alerted.add(w);
            C.sound("notice", { dex: w.dex, temper: w.temper });
          }
          if (w.temper === "timid" && hostileOK) w.state = "flee";
          else if (w.temper === "curious") w.state = "approach";
          else if (w.temper === "aggressive" && hostileOK) {
            w.state = "chase";
            w.st = T.giveUp;
          } else if (w.temper === "territorial" && hostileOK) {
            w.state = "warn";
            w.st = T.warn;
            sess.fx({
              t: "text",
              x: w.x,
              y: w.y - 40,
              text: "!",
              color: "#ff6b5e",
            });
            sess.say(`${nameOf(w)} is warning you off its territory!`, "warn");
          }
        }
        if (!notice) alerted.delete(w);
        if (w.state === "wander") wander(sess, w, T, dt);
        break;
      case "flee":
        moveAway(sess, w, nm.x, nm.y, T.flee, dt);
        if (tiles > T.fleeDist || calmed) w.state = "return";
        break;
      case "approach":
        w.face = Math.atan2(nm.y - w.y, nm.x - w.x);
        if (sess.sprinting && tiles < T.backoff) {
          w.state = "flee";
          w.st = 0;
        } else if (tiles <= T.stopDist) {
          w.state = "sniff";
          w.st = T.interest;
        } else if (tiles > T.view * 1.6) w.state = "return";
        else moveTo(sess, w, nm.x, nm.y, T.approach, dt);
        break;
      case "sniff":
        w.face = Math.atan2(nm.y - w.y, nm.x - w.x);
        if (tiles > T.stopDist * 2) w.state = "approach";
        else if (sess.sprinting && tiles < T.backoff) w.state = "flee";
        else if ((w.st -= dt) <= 0) {
          w.state = "return";
          w.cool = t + 15;
        }
        break;
      case "chase":
        if (!hostileOK) {
          w.state = "return";
          break;
        }
        moveTo(sess, w, nm.x, nm.y, T.chase, dt);
        if (
          Math.hypot(w.x - w.hx, w.y - w.hy) >
          (T.leash || T.guard + 1.5) * TS
        )
          w.state = "return";
        else if (
          w.temper === "territorial" &&
          Math.hypot(nm.x - w.hx, nm.y - w.hy) > (T.guard + 1.5) * TS
        )
          w.state = "return";
        else if (w.temper === "aggressive") {
          if (
            !noticed(sess, w, { ...T, fov: 360, view: T.view * 1.3 }, nm, d)
          ) {
            if ((w.st -= dt) <= 0) w.state = "return";
          } else w.st = T.giveUp;
        }
        break;
      case "warn":
        w.face = Math.atan2(nm.y - w.y, nm.x - w.x);
        if (calmed || Math.hypot(nm.x - w.hx, nm.y - w.hy) > T.guard * TS)
          w.state = "return";
        else if ((w.st -= dt) <= 0) w.state = "chase";
        break;
      case "return":
        if (moveTo(sess, w, w.hx, w.hy, T.wander * 1.6, dt) < 10) {
          w.state = "wander";
          w.tx = null;
          w.st = 1;
        } else if (notice && w.temper === "aggressive" && hostileOK) {
          w.state = "chase";
          w.st = T.giveUp;
        }
        break;
      default:
        w.state = "wander";
    }
    keepOutOfCamps(sess, w);
  }

  const PACE = { chase: "chase", flee: "flee", approach: "approach", return: "wander" };
  /** The followers of a pack leader walk in formation behind it: no decisions of their own (a follower is never met on its own). */
  function followStep(sess, w, dt) {
    const L = sess.wild.find((q) => q.id === w.follow);
    w.moving = false;
    if (!L || L.gone) {
      w.gone = true;
      return;
    }
    const f = L.face,
      tx = L.x - Math.cos(f) * C.PACK.gap * TS - Math.sin(f) * w.slot * TS,
      ty = L.y - Math.sin(f) * C.PACK.gap * TS + Math.cos(f) * w.slot * TS,
      d = Math.hypot(tx - w.x, ty - w.y);
    if (d < C.PACK.near * TS) {
      w.face = L.face;
      return;
    }
    const T = tempOf(L),
      pace = T[PACE[L.state] || "wander"] || 25; // as fast as the leader's own pace: its chase, its flight, its stroll
    moveTo(sess, w, tx, ty, pace * (1 + Math.min(2, d / (3 * TS))), dt);
  }

  /** The (up to maxActive) nearest live Pokemon around the leader. */
  function active(sess) {
    const l = sess.leader(),
      R = W.activeRadius * TS;
    return sess.wild
      .filter((w) => !w.gone && !w.follow && Math.hypot(w.x - l.x, w.y - l.y) <= R)
      .sort(
        (a, b) =>
          Math.hypot(a.x - l.x, a.y - l.y) - Math.hypot(b.x - l.x, b.y - l.y) ||
          a.id - b.id,
      )
      .slice(0, W.maxActive);
  }

  /** Observing: staying in sight and range builds a sighting (rare ones must not notice you). */
  function observe(sess, w, dt) {
    const nm = nearest(sess, w);
    const inRange =
      nm.d <= W.sightingRange * TS &&
      Team().los(sess, nm.m.x, nm.m.y, w.x, w.y);
    if (inRange && !(w.rare && ["flee", "chase", "warn"].includes(w.state)))
      w.obs += dt;
    else w.obs = Math.max(0, w.obs - dt * 0.5);
    const need = w.rare ? W.sightingTime : 1.5;
    if (w.obs >= need) {
      w.obs = -999; // done: never again
      sess.recordSighting(w.dex);
      if (w.rare) sess.completeSighting(w);
    }
  }

  /**
   * The life of the shiny of the trip: the moment it comes into view (a line, a sound, a twinkle: once), a restless line before it
   * goes and, after SHINY.stay seconds from the first sight, it slips away (config.js SHINY). Only the run clock is used.
   */
  function shinyLife(sess) {
    const vis = sess.vision() * TS * 0.95;
    for (const w of sess.wild) {
      if (!w.shiny || w.gone) continue;
      if (w.seenAt < 0) {
        if (!sess.members.some((m) => Math.hypot(m.x - w.x, m.y - w.y) <= vis)) continue;
        w.seenAt = sess.t;
        sess.say(`A shiny ${nameOf(w)} appeared!`, "shiny");
        C.sound("shiny", { dex: w.dex });
        sess.fx({ t: "twinkle", x: w.x, y: w.y - 10 });
        sess.fx({ t: "burst", x: w.x, y: w.y - 14, color: "#fff3a8", n: 14 });
        continue;
      }
      const left = C.SHINY.stay[w.temper] - (sess.t - w.seenAt);
      if (left <= 0) {
        w.gone = true;
        sess.say(`The shiny ${nameOf(w)} slipped away into the grass.`, "bad");
        C.sound("shinyGone", { dex: w.dex });
        sess.fx({ t: "burst", x: w.x, y: w.y - 14, color: "#ffffff", n: 10 });
      } else if (left <= C.SHINY.warn && !w.warned) {
        w.warned = 1;
        sess.say(`The shiny ${nameOf(w)} is getting restless. Hurry!`, "warn");
      }
    }
  }

  /** All wild updates for a step. Starts an encounter on contact (sess.requestEncounter). */
  function update(sess, dt) {
    shinyLife(sess);
    const act = active(sess);
    // Pokemon the team has left far behind stop whatever they were doing and wait at home.
    const l = sess.leader(),
      far = (W.activeRadius + 2) * TS;
    for (const w of sess.wild) {
      if (w.gone || (w.state === "wander" && w.x === w.hx && w.y === w.hy)) continue;
      if (Math.hypot(w.x - l.x, w.y - l.y) > far) {
        w.state = "wander";
        w.tx = null;
        w.st = 1;
        w.x = w.hx;
        w.y = w.hy;
        w.moving = false;
      }
    }
    for (const w of act) {
      step(sess, w, dt);
      if (w.obs > -900) observe(sess, w, dt);
    }
    for (const w of sess.wild) if (w.follow && !w.gone) followStep(sess, w, dt);
    // Contact with ANY member of the team starts an encounter.
    for (const w of act) {
      if (w.cool > sess.t || w.gone) continue;
      if (nearest(sess, w).d <= W.touch * TS) {
        const T = C.TEMPERS[w.temper];
        const ambush =
          !!T.ambush && w.calm <= sess.t && ["chase", "warn"].includes(w.state);
        sess.requestEncounter(w, ambush);
        return;
      }
    }
  }

  /** The approaches offered for an encounter, with the reason when one is unavailable. */
  function approachOptions(sess, w, ambushed) {
    const T = C.TEMPERS[w.temper],
      calmed = w.calm > sess.t;
    const charmer = sess.members.some(
      (m) => m.role === "Charmer" && m.stamina >= C.STAMINA.spentBelow,
    );
    const opt = (id, label, hint, ok = true, why = "") => ({
      id,
      label,
      hint,
      ok,
      why,
      recommended: T.recommend.includes(id),
    });
    return [
      opt(
        "observe",
        "Observe quietly",
        "Learn about it without disturbing it.",
        !ambushed,
        "It is too tense to sit and watch.",
      ),
      opt(
        "offer",
        "Offer a berry",
        "Food can build trust without a fight.",
        sess.supplies.berries > 0 && (!ambushed || calmed),
        sess.supplies.berries > 0
          ? "It will not take food from a stranger right now."
          : "No berries left.",
      ),
      opt(
        "calm",
        "Calm it down",
        "A Charmer can soothe it.",
        charmer || calmed,
        "Needs a Charmer on the team.",
      ),
      opt("battle", "Light battle", "Weaken it, then throw a Poké Ball."),
      opt("back", "Back away", "Leave it be. You still learn something."),
    ];
  }

  /** The payload handed to onEncounter(). */
  function encounterPayload(sess, w, ambushed) {
    const T = C.TEMPERS[w.temper];
    return {
      wildId: w.id,
      dex: w.dex,
      name: nameOf(w),
      temperament: w.temper,
      temperLabel: T.label,
      rare: w.rare,
      ...(w.shiny ? { shiny: true } : {}),
      ...(w.pack ? { group: { dex: w.packDex, name: nameOf({ dex: w.packDex }), n: sess.wild.filter((q) => q.follow === w.id && !q.gone).length || w.pack } } : {}), // the pack the leader came with
      ...(w.legend ? { legend: true, kind: "legend" } : {}), // the host opens the trust scene instead of the catch scene
      ambushed,
      approachOptions: w.legend ? [] : approachOptions(sess, w, ambushed),
      position: {
        x: w.x,
        y: w.y,
        tx: Math.floor(w.x / TS),
        ty: Math.floor(w.y / TS),
      },
      modifiers: {
        calmed: w.calm > sess.t,
        trust: Math.round(w.trust),
        clues: sess.clues[w.dex] || 0,
        weather: sess.weather.id,
        charmer: sess.members.some((m) => m.role === "Charmer"),
        scout: sess.members.some((m) => m.role === "Scout"),
      },
    };
  }

  /**
   * Applies the caller's result of an encounter. res = { outcome: 'caught'|'calmed'|'observed'|'fled'|'left',
   * caught?: { dex, lvl, method }, suppliesUsed?: { berries, balls, ... }, staminaCost?: { memberId: n } }
   */
  function resolve(sess, w, res) {
    if (w.legend) return resolveLegend(sess, w, res);
    const out = res && res.outcome;
    for (const k in (res && res.suppliesUsed) || {})
      sess.useSupply(k, res.suppliesUsed[k]);
    for (const id in (res && res.staminaCost) || {}) {
      const m = sess.members.find((q) => String(q.id) === String(id));
      if (m)
        m.stamina = Math.max(
          0,
          m.stamina - Math.max(0, +res.staminaCost[id] || 0),
        );
    }
    sess.recordSighting(w.dex);
    if (w.pack) sess.recordSighting(w.packDex); // its followers were seen with it
    if (w.rare) sess.completeSighting(w);
    const nm = nameOf(w);
    const scatter = () => {
      for (const f of sess.wild)
        if (f.follow === w.id && !f.gone) {
          f.gone = true;
          sess.fx({ t: "burst", x: f.x, y: f.y - 12, color: "#d7dce8", n: 8 });
        }
      if (w.pack) sess.say(`The ${nameOf({ dex: w.packDex })} of its pack scatter into the ${sess.biome === "cave" ? "dark" : "grass"}.`, "info");
    };
    if (out === "caught") {
      w.gone = true;
      scatter();
      const c = res.caught || {};
      sess.caught.push({
        dex: w.dex,
        lvl: c.lvl || 3,
        method: c.method === "battle" ? "battle" : "peaceful",
        ...(w.shiny ? { shiny: true } : {}),
      });
      sess.say(w.shiny ? `The shiny ${nm} decided to follow you home!` : `${nm} decided to follow you home!`, w.shiny ? "shiny" : "good");
    } else if (out === "fled") {
      w.gone = true;
      scatter();
      sess.addClue(w.dex);
      sess.say(
        w.shiny
          ? `The shiny ${nm} got away. You learned something about it, and the sign grows a little.`
          : `${nm} got away, but you learned something about it.`,
        "info",
      );
    } else if (out === "calmed" || out === "observed") {
      w.cool = sess.t + W.coolLong;
      w.calm = sess.t + W.coolLong;
      w.state = "wander";
      if (out === "observed") sess.addClue(w.dex);
      sess.say(`${nm} stays calm. You noted some details.`, "good");
    } else {
      // 'left': you backed away. (A shiny that was knocked out in the scene is told 'left' too: it faints and runs off for good.)
      const koShiny = w.shiny && res && res.knocked;
      if (koShiny) w.gone = true;
      w.cool = sess.t + W.coolMet;
      w.state = "return";
      sess.addClue(w.dex);
      sess.say(koShiny ? `The shiny ${nm} ran off for good. You noted some clues.` : `You back away from ${nm} and note some clues.`, "info");
    }
  }

  /**
   * The trust scene of the guardian is over: it is never caught, never leaves. 'calmed' = it trusts the team (a clue is noted); anything else:
   * the team backs away. Either way it keeps its distance for the rest of the trip, and the walk's result says it was met.
   */
  function resolveLegend(sess, w, res) {
    for (const k in (res && res.suppliesUsed) || {}) sess.useSupply(k, res.suppliesUsed[k]);
    for (const id in (res && res.staminaCost) || {}) {
      const m = sess.members.find((q) => String(q.id) === String(id));
      if (m) m.stamina = Math.max(0, m.stamina - Math.max(0, +res.staminaCost[id] || 0));
    }
    sess.recordSighting(w.dex);
    sess.legendMet = true;
    w.cool = sess.t + 1e9;
    w.state = "wander";
    const nm = nameOf(w);
    const ok = res && res.outcome === "calmed";
    sess.say(ok ? `${nm} trusts the team. It will follow your lead home, when its place is ready.` : `You step back from ${nm}. It watches you leave.`, ok ? "good" : "info");
  }

  return {
    legendSpot,
    packOf,
    followStep,
    LEGEND_ID,
    create,
    update,
    step,
    active,
    approachOptions,
    encounterPayload,
    resolve,
    nameOf,
    dexOf,
    nearest,
    tempOf,
    shinyLife,
  };
})();
