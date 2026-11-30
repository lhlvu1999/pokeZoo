/* ============ explore/team.js — the walking team: leader control, followers, collision, input ============
 * One leader is controlled (WASD / arrows / touch joystick / gamepad); the other two follow along the
 * leader's trail with simple steering. Movement costs team energy (walking a little, sprinting a lot,
 * wading some) and is slowed by statuses, hazards, weather and low energy (design doc 5.6.2, 5.6.3).
 *
 * Also here: tile collision shared with wild.js, line of sight, and readInput(), which turns the
 * engine's keyboard / touch / gamepad state into the plain `input` object session.update() takes.
 */
G.Explore = G.Explore || {};
G.Explore.Team = (() => {
  const C = G.Explore.Config,
    MG = G.Explore.MapGen,
    Status = G.Explore.Status,
    Hz = () => G.Explore.Hazards;
  const TS = C.TS;

  // ---------------- collision ----------------

  /** Is this tile impassable? Walls, trees/boulders, closed obstacles (and water, for land-only walkers). */
  function blockedTile(sess, tx, ty, liquidBlocks) {
    const m = sess.map;
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return true;
    const i = ty * m.w + tx;
    if (m.terr[i] === MG.WALL || m.solid[i]) return true;
    if (m.obst[i] && !sess.open.has(m.obst[i] - 1)) return true;
    return !!liquidBlocks && m.terr[i] === MG.LIQUID;
  }

  /** Pushes a circle (e.x, e.y, radius r) out of blocked tiles, sliding along them. */
  function collide(sess, e, r, liquidBlocks) {
    for (let pass = 0; pass < 2; pass++) {
      const x0 = Math.floor((e.x - r) / TS),
        x1 = Math.floor((e.x + r) / TS),
        y0 = Math.floor((e.y - r) / TS),
        y1 = Math.floor((e.y + r) / TS);
      for (let ty = y0; ty <= y1; ty++)
        for (let tx = x0; tx <= x1; tx++) {
          if (!blockedTile(sess, tx, ty, liquidBlocks)) continue;
          const bx0 = tx * TS,
            by0 = ty * TS,
            bx1 = bx0 + TS,
            by1 = by0 + TS;
          const qx = Math.max(bx0, Math.min(bx1, e.x)),
            qy = Math.max(by0, Math.min(by1, e.y));
          const dx = e.x - qx,
            dy = e.y - qy,
            d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            e.x += (dx / d) * (r - d);
            e.y += (dy / d) * (r - d);
          } else {
            const l = e.x - bx0,
              rr = bx1 - e.x,
              u = e.y - by0,
              b = by1 - e.y,
              mn = Math.min(l, rr, u, b);
            if (mn === l) e.x = bx0 - r;
            else if (mn === rr) e.x = bx1 + r;
            else if (mn === u) e.y = by0 - r;
            else e.y = by1 + r;
          }
        }
    }
  }

  /** Clear line between two world points (walls, trees and closed obstacles block sight). */
  function los(sess, x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0),
      n = Math.ceil(d / 14);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (
        blockedTile(
          sess,
          Math.floor((x0 + (x1 - x0) * t) / TS),
          Math.floor((y0 + (y1 - y0) * t) / TS),
          false,
        )
      )
        return false;
    }
    return true;
  }

  // ---------------- movement ----------------

  const terrainAt = (sess, x, y) =>
    MG.terrainAt(sess.map, Math.floor(x / TS), Math.floor(y / TS));
  const wadeImmune = (m) => m.types.some((t) => C.WADE_IMMUNE.includes(t));
  const wading = (sess, m) =>
    terrainAt(sess, m.x, m.y) === MG.LIQUID && !wadeImmune(m);

  /** Leader speed in world units per second, with every modifier. */
  function leaderSpeed(sess, sprint) {
    const l = sess.leader();
    let v = sprint ? C.MOVE.sprint : C.MOVE.walk;
    if (wading(sess, l)) v *= C.MOVE.wade;
    v *= Status.speed(l) * sess.hazSpeed * Hz().weatherSpeed(sess, l);
    if (sess.pool <= 0) v *= C.MOVE.exhausted;
    if (sess.carrying()) v *= C.MOVE.carry;
    if (sess.debug && sess.debug.speed > 0) v *= sess.debug.speed; // debug hook: walking speed multiplier
    return v;
  }

  /** Point `dist` world units behind the leader along its trail. */
  function trailPoint(sess, dist) {
    const t = sess.trail;
    let left = dist,
      prev = { x: sess.leader().x, y: sess.leader().y };
    for (let i = t.length - 1; i >= 0; i--) {
      const seg = Math.hypot(prev.x - t[i].x, prev.y - t[i].y);
      if (seg >= left && seg > 0) {
        const k = left / seg;
        return {
          x: prev.x + (t[i].x - prev.x) * k,
          y: prev.y + (t[i].y - prev.y) * k,
        };
      }
      left -= seg;
      prev = t[i];
    }
    return prev;
  }

  /**
   * Moves the team one step. `input.move` = [x, y] (0..1), `sprint` = sprint wanted.
   * `frozen` = a busy action is running: the team stands still.
   */
  function update(sess, dt, input, frozen) {
    const l = sess.leader();
    const mv = frozen ? [0, 0] : input.move || [0, 0];
    const mag = Math.min(1, Math.hypot(mv[0], mv[1]));
    const wantSprint = !!(input.sprint || sess.sprintOn);
    const sprint = wantSprint && mag > 0.05 && sess.pool > 0;
    sess.sprinting = false;
    sess.leaderMoving = false;
    if (mag > 0.05) {
      const ux = mv[0] / Math.hypot(mv[0], mv[1]),
        uy = mv[1] / Math.hypot(mv[0], mv[1]);
      l.face = Math.atan2(uy, ux);
      const sp = leaderSpeed(sess, sprint) * mag;
      const ox = l.x,
        oy = l.y;
      l.x += ux * sp * dt;
      l.y += uy * sp * dt;
      collide(sess, l, C.MOVE.radius, false);
      const moved = Math.hypot(l.x - ox, l.y - oy);
      if (moved > 0.01) {
        sess.leaderMoving = true;
        sess.sprinting = sprint;
        sess.stats.dist += moved / TS;
        sess.spend((sprint ? C.STAMINA.sprint : C.STAMINA.walk) * dt);
        if (sprint) sess.stats.sprintT += dt;
        const last = sess.trail[sess.trail.length - 1];
        if (!last || Math.hypot(l.x - last.x, l.y - last.y) >= 6) {
          sess.trail.push({ x: l.x, y: l.y });
          if (sess.trail.length > 90) sess.trail.shift();
        }
      }
    }

    // Followers steer toward their place on the trail.
    let slot = 0;
    sess.members.forEach((m, i) => {
      if (i === sess.leaderIdx) return;
      slot++;
      const tp = trailPoint(sess, C.MOVE.followGap * slot);
      const dx = tp.x - m.x,
        dy = tp.y - m.y,
        d = Math.hypot(dx, dy);
      if (d > 8 * TS) {
        m.x = tp.x;
        m.y = tp.y; // lost: catch up at once
        return;
      }
      if (d > 3) {
        const sp = Math.min(
          d * 6,
          Math.max(leaderSpeed(sess, sprint), C.MOVE.walk) * C.MOVE.followBoost,
        );
        const ox = m.x,
          oy = m.y;
        m.x += (dx / d) * sp * dt;
        m.y += (dy / d) * sp * dt;
        collide(sess, m, C.MOVE.radius, false);
        if (Math.hypot(m.x - ox, m.y - oy) > 0.2) m.face = Math.atan2(dy, dx);
        m.stuck =
          Math.hypot(m.x - ox, m.y - oy) < 0.3 * dt ? (m.stuck || 0) + dt : 0;
        if (m.stuck > 2) {
          m.x = tp.x;
          m.y = tp.y;
          m.stuck = 0;
        }
      }
    });

    // Wading: soaks non-immune members and drains a little energy.
    let wet = 0;
    for (const m of sess.members) {
      if (wading(sess, m)) {
        wet++;
        if ((m.wadeT = (m.wadeT || 0) + dt) >= 3) {
          Status.give(m, "soaked");
          m.wadeT = 0;
        }
      } else m.wadeT = 0;
    }
    if (wet) sess.spend((C.STAMINA.wade * dt * wet) / sess.members.length);
  }

  /** Switches the leader to the next member that can still walk. */
  function switchLeader(sess) {
    const n = sess.members.length;
    for (let k = 1; k <= n; k++) {
      const i = (sess.leaderIdx + k) % n;
      if (sess.members[i].stamina > 0) {
        sess.leaderIdx = i;
        sess.trail = [{ x: sess.members[i].x, y: sess.members[i].y }];
        sess.say(`${sess.nameOf(sess.members[i])} takes the lead.`, "info");
        return true;
      }
    }
    return false;
  }

  // ---------------- input (engine -> plain object) ----------------

  // Presses made by on-screen buttons (hud.js) wait here until the next readInput().
  const pending = {
    ability: [false, false, false],
    interact: false,
    sprintToggle: false,
    item: null,
    pocket: false,
    tipsOff: false,
    retreat: false,
    switchLeader: false,
    pause: false,
  };
  const press = (name, i) => {
    if (name === "ability") pending.ability[i] = true;
    else if (name === "item") pending.item = i;
    else if (name === "leaderTo") pending.leaderTo = i;
    else pending[name] = true;
  };
  let padPrev = [];

  /** Builds the input for session.update() from G.Input / G.Touch / G.Pad and the on-screen buttons. */
  function readInput() {
    const I = G.Input;
    const out = {
      move: [0, 0],
      sprint: false,
      sprintToggle: false,
      interact: false,
      ability: [false, false, false],
      item: null,
      pocket: false,
      tipsOff: false,
      switchLeader: false,
      retreat: false,
      pause: false,
    };
    if (I) {
      out.move = I.axis();
      out.sprint = I.held("shiftleft") || I.held("shiftright");
      out.interact = I.tap("keye") || I.tap("space") || I.tap("enter");
      out.ability = [
        I.tap("digit1") || I.tap("numpad1"),
        I.tap("digit2") || I.tap("numpad2"),
        I.tap("digit3") || I.tap("numpad3"),
      ];
      out.item = I.tap("keyb")
        ? "berries"
        : I.tap("keym")
          ? "medicine"
          : I.tap("keyt")
            ? "bait"
            : null;
      out.pocket = I.tap("keyi");
      out.switchLeader = I.tap("tab");
      out.retreat = I.tap("keyr");
      out.pause = I.tap("escape");
    }
    // Raw gamepad buttons the engine's G.Pad does not map for walking: abilities, sprint, leader, supplies.
    const gp =
      typeof navigator !== "undefined" && navigator.getGamepads
        ? [...navigator.getGamepads()].find((p) => p && p.connected)
        : null;
    if (gp) {
      const now = gp.buttons.map((b) => !!(b && (b.pressed || b.value > 0.5)));
      const hit = (k) => now[k] && !padPrev[k];
      if (hit(0)) out.interact = true;
      if (hit(2)) out.ability[0] = true;
      if (hit(3)) out.ability[1] = true;
      if (hit(1)) out.ability[2] = true;
      if (hit(4)) out.switchLeader = true;
      if (hit(5)) out.item = "berries";
      if (now[7]) out.sprint = true;
      if (hit(9)) out.pause = true;
      if (hit(8)) out.retreat = true; // Back / Select (asks twice, like the R key)
      padPrev = now;
    } else padPrev = [];
    // On-screen buttons.
    for (let i = 0; i < 3; i++) if (pending.ability[i]) out.ability[i] = true;
    if (pending.interact) out.interact = true;
    if (pending.sprintToggle) out.sprintToggle = true;
    if (pending.item) out.item = pending.item;
    if (pending.pocket) out.pocket = true;
    if (pending.tipsOff) out.tipsOff = true;
    if (pending.retreat) out.retreat = true;
    if (pending.switchLeader) out.switchLeader = true;
    if (pending.pause) out.pause = true;
    if (pending.leaderTo != null) out.leaderTo = pending.leaderTo;
    pending.leaderTo = null;
    pending.ability = [false, false, false];
    pending.interact =
      pending.sprintToggle =
      pending.pocket =
      pending.tipsOff =
      pending.retreat =
      pending.switchLeader =
      pending.pause =
        false;
    pending.item = null;
    return out;
  }

  /** An input object that does nothing (tests, paused frames). */
  const idle = () => ({
    move: [0, 0],
    sprint: false,
    sprintToggle: false,
    interact: false,
    ability: [false, false, false],
    item: null,
    pocket: false,
    tipsOff: false,
    switchLeader: false,
    retreat: false,
    pause: false,
  });

  return {
    blockedTile,
    collide,
    los,
    update,
    switchLeader,
    leaderSpeed,
    wading,
    wadeImmune,
    readInput,
    press,
    idle,
    terrainAt,
  };
})();
