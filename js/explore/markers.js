/* ============ explore/markers.js — the markers of the walk: leader, injured, rescued, sighting, objective, gate, landmark ============
 * The owner delivered ONE static picture per marker (icons/mark-*, 16 x 16 art px). Code gives them life: a gentle bob, a pulse, a
 * progress ring, a fade. The picture comes through the optional art hook (config.js setArt / C.art, group "icons"); this module does
 * not know where it comes from. Without it (empty manifest, file:// without prepared files, any failure) every marker keeps a small
 * code-drawn shape, never logs and never throws. Numbers (sizes, speeds, times) are data: config.js C.MARKERS.
 *
 *   PURE   rescueMark / landmarkMark / wildMark / rowMark / gateReady / compassTargets   WHICH marker shows (fog and state rules)
 *          edge()                                                                       where a compass marker sits (clamp, safe areas, HUD zones, fade)
 *          rescueEvent()                                                                the brief "rescued" moment (a state change, not a state)
 *   DRAW   drawLeader (world space, over the leader), drawLabelMark (screen space, over a name tag), drawEdge (compass at the screen edge),
 *          rowIcon (objective list)
 *
 * Cost: a handful of drawImage calls per frame, no pixel read, and nothing is allocated per frame (scratch objects and flat number
 * arrays live in the walk's render state; distance labels are cached by tile count).
 */
G.Explore = G.Explore || {};
G.Explore.Markers = (() => {
  const C = G.Explore.Config,
    M = C.MARKERS,
    TS = C.TS;
  const FONT = () => (G.FONT && G.FONT.sans) || "sans-serif";
  const calm = () => !!(G.Settings && G.Settings.get && G.Settings.get("calm")); // reduced motion: still pictures
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const compact = (w, h) => w < 700 || h < 460; // the HUD's own rule
  const scaleOf = (w, h) => (compact(w, h) ? M.compact : 1);

  // ---------------- pure: which marker shows ----------------

  /** The rescue objective: 'injured' (lying where it was found), 'carried' (on the team's back), 'done', or '' (none on this map). */
  function rescueMark(sess) {
    const r = sess.obj && sess.obj.rescue;
    if (!r || !r.present) return "";
    return r.state === "none"
      ? "injured"
      : r.state === "carrying"
        ? "carried"
        : "done";
  }
  /** The landmark still to be surveyed shows the objective flag. */
  const landmarkMark = (sess) =>
    !!(
      sess.obj.landmark.present &&
      !sess.obj.landmark.done &&
      sess.map.landmark
    );
  /** The guardian of a legend trail (rules.legend) that was not met yet shows the crown (compass, tag and minimap). */
  const legendMark = (sess) => !!(!sess.legendMet && sess.wild.some((w) => w.legend && !w.gone));
  /** A rare wild Pokémon that is still the sighting objective shows the binoculars. */
  const wildMark = (sess, wd) =>
    !!(
      wd.rare &&
      !wd.gone &&
      sess.obj.sighting.present &&
      !sess.obj.sighting.done
    );
  /** Progress 0..1 of the quiet observation of a rare Pokémon (the ring around its marker). */
  const sightingProgress = (wd) =>
    wd.obs > 0 ? Math.min(1, wd.obs / C.WILD.sightingTime) : 0;
  /** The icon of an objective-list row (Objectives.list): the main one is the flag; rescue turns into the heart when done. */
  function rowMark(o) {
    return o.id === "haul"
      ? "objective"
      : o.id === "sighting"
        ? "sighting"
        : o.id === "landmark"
          ? "landmark"
          : o.id === "rescue"
            ? o.done
              ? "rescued"
              : "injured"
            : "";
  }
  /** Is the haul complete (the return gate is then THE objective)? */
  const gateReady = (sess) =>
    G.Explore.Objectives.haulUnits(sess.res) >= sess.obj.haul.need;

  /**
   * The compass targets, into `out` (slots { id, x, y, ready }, world px); returns how many. The return gate is always known (the
   * minimap shows it from the start); the landmark only once its ground was seen and until it is surveyed. Nothing during an encounter.
   */
  function compassTargets(sess, out) {
    let n = 0;
    if (sess.mode !== "explore") return 0;
    const mp = sess.map;
    const put = (id, tx, ty, ready) => {
      const o = out[n] || (out[n] = { id: "", x: 0, y: 0, ready: false });
      o.id = id;
      o.x = (tx + 0.5) * TS;
      o.y = (ty + 0.5) * TS;
      o.ready = ready;
      n++;
    };
    put("gate", mp.ret.tx, mp.ret.ty, gateReady(sess) || sess.carrying());
    if (
      landmarkMark(sess) &&
      sess.seen[Math.floor(mp.landmark.ty) * mp.w + Math.floor(mp.landmark.tx)]
    )
      put("landmark", mp.landmark.tx, mp.landmark.ty, false);
    if (!sess.legendMet) {
      const g = sess.wild.find((w) => w.legend && !w.gone);
      if (g) put("legend", g.hx / TS - 0.5, g.hy / TS - 0.5, true); // the guardian is always on the compass: it waits for the team
    }
    return n;
  }

  /**
   * The "rescued" moment: when the rescue objective turns done, a marker shows for C.MARKERS.rescuedShow seconds over where it happened
   * (the spot where the Pokémon lay, or over the leader when it was handed over at a gate). `mk` is the walk's marker state; the first
   * call only learns the current state, so a resumed walk never replays it. → null or { x, y, age, dex, heal, follow }.
   */
  function rescueEvent(mk, sess, t) {
    const st = sess.obj.rescue.state,
      inj = sess.map.injured;
    if (mk.prev === null) mk.prev = st;
    if (st === "done" && mk.prev !== "done" && inj) {
      mk.at = t;
      mk.heal = mk.prev === "none"; // healed on the spot (else carried to a gate)
      mk.follow = !mk.heal;
      mk.x = (inj.tx + 0.5) * TS;
      mk.y = (inj.ty + 1) * TS - 4;
    }
    mk.prev = st;
    const age = t - mk.at;
    if (mk.at < 0 || age < 0 || age > M.rescuedShow || !inj) return null;
    const ev = mk.ev;
    ev.x = mk.x;
    ev.y = mk.y;
    ev.age = age;
    ev.dex = inj.dex;
    ev.heal = mk.heal;
    ev.follow = mk.follow;
    return ev;
  }

  // ---------------- pure: where a compass marker sits ----------------

  const overlaps = (x, y, bw, bh, z, nz) => {
    for (let i = 0; i < nz; i += 4)
      if (
        x < z[i] + z[i + 2] &&
        x + bw > z[i] &&
        y < z[i + 1] + z[i + 3] &&
        y + bh > z[i + 1]
      )
        return true;
    return false;
  };

  /**
   * A compass marker for the target at screen point (tx, ty) on a w x h screen: fills `o` with
   *   a    opacity 0..1: 0 while the target is inside the visible area (safe areas excluded), growing over C.MARKERS.edge.fade px
   *   x, y centre of the icon: on the ray from the middle of the screen to the target, clamped inside the screen (safe area, pad and the
   *        icon's half size), and slid along the screen edge away from the HUD rectangles `z` (flat [x, y, w, h, ...], `nz` numbers)
   *   ang  direction from the icon to the target (the chevron points that way)
   *   below true when the distance label goes under the icon (top half of the screen), false above it
   * `half` is the icon's half size; `lab` the room the distance label needs next to it.
   */
  function edge(o, tx, ty, w, h, sa, half, z, nz, lab = 14) {
    const E = M.edge,
      l = sa.left,
      t = sa.top,
      r = w - sa.right,
      b = h - sa.bottom,
      inset = half + E.pad + 8; // room for the icon and its chevron
    const cl = l + inset,
      ct = t + inset,
      cr = Math.max(cl, r - inset),
      cb = Math.max(ct, b - inset),
      cx = (l + r) / 2,
      cy = (t + b) / 2,
      dx = tx - cx,
      dy = ty - cy;
    o.a = clamp(Math.max(l - tx, tx - r, t - ty, ty - b, 0) / E.fade, 0, 1);
    let s = 1;
    if (dx > 0) s = Math.min(s, (cr - cx) / dx);
    else if (dx < 0) s = Math.min(s, (cl - cx) / dx);
    if (dy > 0) s = Math.min(s, (cb - cy) / dy);
    else if (dy < 0) s = Math.min(s, (ct - cy) / dy);
    let x = cx + dx * s,
      y = cy + dy * s;
    o.below = y < cy;
    const bw = half * 2 + 16,
      bh = half * 2 + 16 + lab,
      box = (px, py) =>
        overlaps(
          px - half - 8,
          o.below ? py - half - 8 : py - half - 8 - lab,
          bw,
          bh,
          z,
          nz,
        );
    if (o.a > 0 && nz && box(x, y)) {
      // Slide along the rectangle the icons live on, to the nearest free spot (perimeter parameter p, clockwise from the top-left).
      const W = cr - cl,
        H = cb - ct,
        P = 2 * (W + H);
      const side = [
        Math.abs(y - ct),
        Math.abs(x - cr),
        Math.abs(y - cb),
        Math.abs(x - cl),
      ];
      const k = side.indexOf(Math.min(...side));
      const p0 =
        k === 0
          ? x - cl
          : k === 1
            ? W + (y - ct)
            : k === 2
              ? W + H + (cr - x)
              : 2 * W + H + (cb - y);
      for (let i = 1; i * E.step < P / 2; i++)
        for (const sg of [1, -1]) {
          const p = (((p0 + sg * i * E.step) % P) + P) % P;
          const px =
            p < W
              ? cl + p
              : p < W + H
                ? cr
                : p < 2 * W + H
                  ? cr - (p - W - H)
                  : cl;
          const py =
            p < W
              ? ct
              : p < W + H
                ? ct + (p - W)
                : p < 2 * W + H
                  ? cb
                  : cb - (p - 2 * W - H);
          if (!box(px, py)) {
            x = px;
            y = py;
            i = P; // done
            break;
          }
        }
      o.below = y < cy;
    }
    o.x = x;
    o.y = y;
    o.ang = Math.atan2(ty - y, tx - x);
    return o;
  }

  // ---------------- code-drawn fallbacks (a marker whose picture is missing) ----------------

  const FALLBACK = {
    // the triangle the walk always had above its leader (tip down at (cx, cy + 0.41 s), like the picture's visible tip)
    leader(ctx, cx, cy, s) {
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.375, cy - s * 0.09);
      ctx.lineTo(cx + s * 0.375, cy - s * 0.09);
      ctx.lineTo(cx, cy + s * 0.41);
      ctx.closePath();
      ctx.fill();
    },
    // the red cross it had over an injured Pokémon
    injured(ctx, cx, cy, s) {
      const a = s * 0.13,
        b = s * 0.4;
      ctx.fillStyle = "#ff5f6d";
      ctx.fillRect(cx - a, cy - b, a * 2, b * 2);
      ctx.fillRect(cx - b, cy - a, b * 2, a * 2);
    },
    rescued(ctx, cx, cy, s) {
      ctx.fillStyle = "#5fe08a";
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.42, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = "#0f2a18";
      ctx.lineWidth = Math.max(2, s * 0.1);
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.2, cy);
      ctx.lineTo(cx - s * 0.04, cy + s * 0.16);
      ctx.lineTo(cx + s * 0.22, cy - s * 0.14);
      ctx.stroke();
    },
    sighting(ctx, cx, cy, s) {
      ctx.fillStyle = "#4fb4ff";
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.42, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = "#2a2060";
      ctx.fillRect(cx - s * 0.27, cy - s * 0.1, s * 0.22, s * 0.22);
      ctx.fillRect(cx + s * 0.05, cy - s * 0.1, s * 0.22, s * 0.22);
    },
    objective(ctx, cx, cy, s) {
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(cx - s * 0.3, cy + s * 0.28, s * 0.4, s * 0.14);
      ctx.fillStyle = "#e8e8f0";
      ctx.fillRect(cx - s * 0.1, cy - s * 0.42, s * 0.07, s * 0.74);
      ctx.fillStyle = "#4f8fff";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.03, cy - s * 0.42);
      ctx.lineTo(cx + s * 0.38, cy - s * 0.24);
      ctx.lineTo(cx - s * 0.03, cy - s * 0.06);
      ctx.closePath();
      ctx.fill();
    },
    gate(ctx, cx, cy, s) {
      ctx.fillStyle = "#6a3fb5";
      ctx.fillRect(cx - s * 0.42, cy - s * 0.34, s * 0.4, s * 0.68);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(cx - s * 0.32, cy - s * 0.24, s * 0.2, s * 0.58);
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.04, cy - s * 0.14);
      ctx.lineTo(cx + s * 0.42, cy);
      ctx.lineTo(cx + s * 0.04, cy + s * 0.14);
      ctx.closePath();
      ctx.fill();
    },
    landmark(ctx, cx, cy, s) {
      ctx.fillStyle = "#6c7184";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.44, cy + s * 0.4);
      ctx.lineTo(cx - s * 0.1, cy - s * 0.08);
      ctx.lineTo(cx + s * 0.1, cy - s * 0.08);
      ctx.lineTo(cx + s * 0.44, cy + s * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(cx - s * 0.1, cy - s * 0.4, s * 0.2, s * 0.26);
    },
    // the guardian of a legend trail: a gold crown over a soft glow (docs/ART_PROMPTS.md section 17: icons/icon-legend)
    legend(ctx, cx, cy, s) {
      for (const [r, a] of [[0.62, 0.16], [0.5, 0.22]]) {
        ctx.fillStyle = `rgba(255,244,176,${a})`;
        ctx.beginPath();
        ctx.arc(cx, cy, s * r, 0, 6.2832);
        ctx.fill();
      }
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.34, cy + s * 0.2);
      ctx.lineTo(cx - s * 0.38, cy - s * 0.22);
      ctx.lineTo(cx - s * 0.17, cy - s * 0.02);
      ctx.lineTo(cx, cy - s * 0.3);
      ctx.lineTo(cx + s * 0.17, cy - s * 0.02);
      ctx.lineTo(cx + s * 0.38, cy - s * 0.22);
      ctx.lineTo(cx + s * 0.34, cy + s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#8a5a10";
      ctx.fillRect(cx - s * 0.34, cy + s * 0.2, s * 0.68, s * 0.1);
      ctx.fillStyle = "#fff6c8";
      for (const x of [-0.38, 0, 0.38]) ctx.fillRect(cx + s * x - s * 0.04, (x ? cy - s * 0.26 : cy - s * 0.34), s * 0.08, s * 0.08);
    },
  };

  /**
   * One marker centred on (cx, cy), `s` px square: its picture, else the code-drawn shape. `flip` mirrors it (the gate's arrow).
   * A picture drawn smaller than it is stays smooth (no shimmer); bigger stays crisp.
   */
  function icon(ctx, key, cx, cy, s, flip) {
    const a = C.art("icons", M.art[key], 2);
    if (flip) {
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      cx = 0;
    }
    if (a) {
      const smooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = s < (a.img.width || 32);
      ctx.drawImage(
        a.img,
        Math.round(cx - s / 2),
        Math.round(cy - s / 2),
        s,
        s,
      );
      ctx.imageSmoothingEnabled = smooth;
    } else FALLBACK[key](ctx, cx, cy, s);
    if (flip) ctx.restore();
    return !!a;
  }

  // ---------------- state kept per walk (render state) ----------------

  /** The walk's marker scratch: nothing here is created again per frame. */
  function stateOf(rs) {
    return (
      rs.mk ||
      (rs.mk = {
        prev: null,
        at: -1,
        x: 0,
        y: 0,
        heal: false,
        follow: false,
        ev: { x: 0, y: 0, age: 0, dex: 0, heal: false, follow: false },
        tg: [],
        pos: { a: 0, x: 0, y: 0, ang: 0, below: false },
        z: [],
      })
    );
  }
  /** Asks the art source for every marker once, so the pictures are loading before they are needed (no pop-in). */
  function prime() {
    for (const id of Object.values(M.art)) C.art("icons", id, 2);
    C.art("icons", "mark-objective", 1);
  }

  // ---------------- drawing ----------------

  const wob = (key, t, ph = 0) =>
    calm() ? 0 : Math.sin(t * M.bob[key][1] + ph) * M.bob[key][0];
  const beat = (cfg, t) => (calm() ? 1 : 1 + Math.sin(t * cfg[1]) * cfg[0]);

  /** The leader's marker in WORLD space: its tip `tipY` (bob included) over x. Smaller while the team carries the injured Pokémon. */
  function drawLeader(ctx, x, tipY, carrying) {
    const s = M.size.leader * (carrying ? M.carryScale : 1);
    icon(ctx, "leader", x, tipY - s * 0.41, s, false); // the picture's visible tip is about 0.41 s below its centre
  }

  /**
   * A marker over a name tag in SCREEN space: `mark` is the label's mark ('injured', 'sighting', 'objective', 'rescued'), (x, top) the top
   * centre of the tag (or of the Pokémon's head for a bare marker), `k` the phone factor, `prog` the observation ring (0 = none), `flag`
   * whether the small objective flag sits on its corner.
   */
  function drawLabelMark(ctx, mark, x, top, k, t, prog, flag) {
    const s = M.size[mark] * k,
      ph = x * 0.013;
    const sc =
      mark === "injured"
        ? beat(M.pulse.injured, t)
        : mark === "objective"
          ? beat(M.pulse.objective, t)
          : mark === "legend"
            ? beat(M.pulse.legend, t)
            : 1;
    const cy = top - 4 - s / 2 + wob(mark, t, ph);
    if (sc !== 1) {
      ctx.save();
      ctx.translate(x, cy);
      ctx.scale(sc, sc);
      icon(ctx, mark, 0, 0, s, false);
      ctx.restore();
    } else icon(ctx, mark, x, cy, s, false);
    if (prog > 0) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,.55)";
      ctx.beginPath();
      ctx.arc(x, cy, s * 0.62, 0, 6.2832);
      ctx.stroke();
      ctx.strokeStyle = "#7fe3ff";
      ctx.beginPath();
      ctx.arc(x, cy, s * 0.62, -1.5708, -1.5708 + 6.2832 * prog);
      ctx.stroke();
    }
    if (flag)
      icon(
        ctx,
        "objective",
        x + s * 0.5,
        cy - s * 0.42,
        M.size.badge * k,
        false,
      );
  }

  /** The icon of an objective-list row at (x, y) top-left, `s` px; false when there is none (the caller keeps its text glyph). */
  function rowIcon(ctx, o, x, y, s) {
    const key = rowMark(o),
      a = key && C.art("icons", M.art[key], 1);
    if (!a) return false;
    ctx.drawImage(a.img, Math.round(x), Math.round(y), s, s);
    return true;
  }

  const labelCache = new Map();
  const tilesText = (n) => {
    let s = labelCache.get(n);
    if (!s) {
      s = n === 1 ? "1 tile" : n + " tiles";
      if (labelCache.size > 400) labelCache.clear();
      labelCache.set(n, s);
    }
    return s;
  };

  /** The compass markers (return gate, landmark) at the screen edge with a chevron and the distance, over the HUD (it avoids its zones). */
  function drawEdge(ctx, sess, rs, w, h, sa, t) {
    const mk = stateOf(rs),
      n = compassTargets(sess, mk.tg);
    if (!n) return;
    const cam = G.Camera,
      k = cam.scale,
      l = sess.leader(),
      sz = M.size.edge * scaleOf(w, h),
      half = sz / 2;
    const z = mk.z,
      src = rs.zones || [];
    z.length = 0;
    for (let i = 0; i < src.length; i++) z.push(src[i]); // only grows to the HUD's own count, then is reused in place
    for (let i = 0; i < n; i++) {
      const g = mk.tg[i],
        o = edge(
          mk.pos,
          (g.x - cam.left()) * k,
          (g.y - cam.top()) * k,
          w,
          h,
          sa,
          half,
          z,
          z.length,
        );
      if (o.a < 0.02) continue;
      const ready = g.ready,
        alpha =
          o.a *
          (g.id === "gate"
            ? ready
              ? M.edge.ready
              : M.edge.idle
            : M.edge.ready);
      const sc = g.id === "gate" && ready ? beat(M.pulse.gateReady, t) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      // a dark disc under the icon keeps it readable over any ground
      ctx.fillStyle = "rgba(10,18,38,.62)";
      ctx.beginPath();
      ctx.arc(o.x, o.y, half + 3, 0, 6.2832);
      ctx.fill();
      ctx.translate(o.x, o.y);
      ctx.scale(sc, sc);
      icon(ctx, g.id, 0, 0, sz, g.id === "gate" && g.x < sess.leader().x); // the gate's own arrow points right: mirrored when the gate is on the left
      ctx.restore();
      // chevron toward the target, on the outer side of the disc
      const ca = Math.cos(o.ang),
        sa2 = Math.sin(o.ang),
        d = half + 9,
        cxv = o.x + ca * d,
        cyv = o.y + sa2 * d;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g.id === "gate" ? "#ffd23f" : g.id === "legend" ? "#ffe9a0" : "#d58cff";
      ctx.strokeStyle = "rgba(0,0,0,.75)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cxv + ca * 6, cyv + sa2 * 6);
      ctx.lineTo(cxv - ca * 4 - sa2 * 6, cyv - sa2 * 4 + ca * 6);
      ctx.lineTo(cxv - ca * 4 + sa2 * 6, cyv - sa2 * 4 - ca * 6);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      // distance in tiles (readable sans font, outlined)
      const tiles = Math.round(Math.hypot(g.x - l.x, g.y - l.y) / TS);
      ctx.font = `700 11px ${FONT()}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      const ty = o.below ? o.y + half + 15 : o.y - half - 7,
        txt = tilesText(tiles);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,.85)";
      ctx.strokeText(txt, o.x, ty);
      ctx.fillStyle = "#f4f8ff";
      ctx.fillText(txt, o.x, ty);
      ctx.restore();
    }
  }

  return {
    rescueMark,
    landmarkMark,
    legendMark,
    wildMark,
    sightingProgress,
    rowMark,
    gateReady,
    compassTargets,
    rescueEvent,
    edge,
    icon,
    prime,
    stateOf,
    drawLeader,
    wob,
    drawLabelMark,
    drawEdge,
    rowIcon,
    scaleOf,
    FALLBACK,
  };
})();
