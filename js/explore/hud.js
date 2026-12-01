/* ============ explore/hud.js — in-canvas interface of the expedition ============
 * Drawn in SCREEN coordinates (CSS px), in the style of js/ui/hud.js: rounded dark panels, sans-serif
 * for small text (G.FONT.sans), pixel font only for the big numbers. Two layouts:
 *   desktop  team cards top-left (with ability buttons), energy bar top-centre, minimap and objectives
 *            top-right, prompt bottom-centre, message log bottom-left, supplies bottom-right
 *   compact  (phones) smaller cards, big thumb buttons at the bottom-right (abilities, sprint),
 *            one-line objective, safe-area aware (G.Touch.safeArea)
 * Buttons are registered with G.Touch.addButton every frame, so they work with mouse and touch alike.
 * Nothing here changes the run, except through Team.press() which feeds the next readInput().
 */
G.Explore = G.Explore || {};
G.Explore.Hud = (() => {
  const C = G.Explore.Config;
  const TS = C.TS;
  const F = (w, s) => `${w} ${s}px ${s >= 20 ? G.FONT.pixel : G.FONT.sans}`;
  const ROLE_COLOR = {
    Battler: "#ff6b5e",
    Scout: "#6fb4ff",
    Healer: "#7ef0a0",
    Gatherer: "#f4d65c",
    Charmer: "#ff9ed8",
  };
  const STATUS_COLOR = {
    burn: "#ff7b3d",
    poison: "#b45ec4",
    slow: "#9bb8ff",
    soaked: "#4b9bff",
    tired: "#c9cfdc",
  };
  const TEMPER_COLOR = {
    timid: "#7fd8ff",
    curious: "#ffe27a",
    aggressive: "#ff6b5e",
    territorial: "#ff9a3d",
    calm: "#9be08a",
  };

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(ctx, x, y, w, h, border, r = 10) {
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = "rgba(10,18,38,.74)";
    ctx.fill();
    if (border) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = border;
      ctx.stroke();
    }
  }
  function bar(ctx, x, y, w, h, frac, col, bg = "rgba(0,0,0,.55)") {
    rr(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = bg;
    ctx.fill();
    if (frac > 0) {
      ctx.save();
      rr(ctx, x, y, w, h, h / 2);
      ctx.clip();
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
      ctx.restore();
    }
  }
  /** Small pill with centred text at (x, y). Returns its width. */
  function pill(ctx, x, y, text, color, size = 12, left = false) {
    ctx.font = F(700, size);
    const w = ctx.measureText(text).width + 12,
      h = size + 8,
      x0 = left ? x : x - w / 2;
    rr(ctx, x0, y - h / 2, w, h, h / 2);
    ctx.fillStyle = "rgba(10,18,38,.82)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = "#f4f8ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x0 + w / 2, y + 0.5);
    ctx.textBaseline = "alphabetic";
    return w;
  }
  /** Type emblem from the engine's pixel icons (falls back to a coloured disc). */
  function typeIcon(ctx, type, x, y, s) {
    if (G.Icons && G.Icons.draw) {
      try {
        G.Icons.draw(ctx, "type:" + type, x, y, s);
        return;
      } catch (e) {
        /* fall through */
      }
    }
    ctx.fillStyle = G.U.TYPE_COLOR[type] || "#888";
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, s / 2, 0, 6.2832);
    ctx.fill();
  }
  /**
   * Hand-made icon (config.js setArt) drawn at (x, y), s CSS px square, one source pixel per art pixel when small.
   * Returns false when the page has none: the caller then keeps its text-only look.
   */
  function pic(ctx, group, id, x, y, s) {
    const a = C.art(group, id, s <= 24 ? 1 : 2);
    if (a) ctx.drawImage(a.img, Math.round(x), Math.round(y), s, s);
    return !!a;
  }
  const has = (group, id) => !!C.art(group, id, 1);
  /** A status chip: the picture and the tag on a dark pill with the status colour as its border (or the flat coloured chip). */
  function statusChip(ctx, s, x, yMid, h, iconOnly) {
    const tag = C.STATUS[s].tag,
      art = has("icons", "st-" + s),
      w = iconOnly && art ? h + 2 : ctx.measureText(tag).width + 8 + (art ? h - 2 : 0);
    rr(ctx, x, yMid - h / 2, w, h, h / 2.6);
    if (art) {
      ctx.fillStyle = "rgba(10,18,38,.88)";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = STATUS_COLOR[s];
      ctx.stroke();
      pic(ctx, "icons", "st-" + s, x + 2, yMid - (h - 3) / 2, h - 3);
      ctx.fillStyle = "#f4f8ff";
    } else {
      ctx.fillStyle = STATUS_COLOR[s];
      ctx.fill();
      ctx.fillStyle = "#101826";
    }
    ctx.textAlign = "left";
    if (!(iconOnly && art)) ctx.fillText(tag, x + 4 + (art ? h - 2 : 0), yMid + 4);
    return w;
  }
  const Mk = () => G.Explore.Markers; // optional (markers.js): the pictures over the world and in the objective list
  // The rectangles the HUD took this frame (flat x, y, w, h numbers, in rs.zones): the compass markers keep clear of them.
  let Z = [];
  const zn = (x, y, w, h) => Z.push(x, y, w, h);
  const NOSA = { top: 0, right: 0, bottom: 0, left: 0 };
  const safeArea = () => (G.Touch && G.Touch.safeArea ? G.Touch.safeArea() : NOSA);
  const press = (name, i) => G.Explore.Team.press(name, i);
  const addBtn = (x, y, w, h, fn, pad = 4) =>
    G.Touch && G.Touch.addButton && G.Touch.addButton(x, y, w, h, fn, pad);

  // ---------------- labels floating over the world ----------------

  /** Obstacle badges, hazard names, wild name tags, gate and camp signs, status tags. */
  function drawWorldLabels(ctx, sess, rs, cam, l) {
    const k = cam.scale,
      mp = sess.map;
    const sx = (x) => (x - cam.left()) * k,
      sy = (y) => (y - cam.top()) * k;
    ctx.save();
    ctx.textAlign = "center";
    const on = (x, y) => x > -60 && y > -60 && x < rs.w + 60 && y < rs.h + 60;
    // obstacles: the types that open them, as icons + words
    for (const b of rs.badges) {
      const x = sx(b.x),
        y = sy(b.y);
      if (!on(x, y)) continue;
      const def = C.OBSTACLES[b.kind],
        types = Object.keys(def.clear);
      const near = Math.hypot(b.x - l.x, b.y - l.y) < 8 * TS;
      const s = 20,
        w = types.length * (s + 3) + 8;
      panel(
        ctx,
        x - w / 2,
        y - s / 2 - 4,
        w,
        s + 8,
        b.open ? "#5fe08a" : "#ffd23f",
        8,
      );
      if (b.open) {
        ctx.fillStyle = "#5fe08a";
        ctx.font = F(700, 13);
        ctx.fillText("open", x, y + 5);
      } else
        types.forEach((t, i) =>
          typeIcon(ctx, t, x - w / 2 + 6 + i * (s + 3), y - s / 2, s),
        );
      if (near && !b.open) {
        ctx.font = F(700, 12);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0,0,0,.8)";
        const txt = `${def.name}: ${def.short}`;
        ctx.strokeText(txt, x, y + s / 2 + 16);
        ctx.fillStyle = "#ffe9a8";
        ctx.fillText(txt, x, y + s / 2 + 16);
      }
    }
    // hazard zones: name tag over their centre (only where the ground has been seen)
    for (const z of mp.hazards) {
      const x = sx(z.cx * TS),
        y = sy(z.cy * TS);
      if (!on(x, y) || !sess.seen[Math.floor(z.cy) * mp.w + Math.floor(z.cx)])
        continue;
      if (Math.hypot(z.cx * TS - l.x, z.cy * TS - l.y) > 16 * TS) continue;
      const h = C.HAZARDS[z.kind];
      pill(
        ctx,
        x,
        y,
        h.name +
          " (immune: " +
          h.immune.map((t) => t[0].toUpperCase() + t.slice(1)).join("/") +
          ")",
        h.color,
        11,
      );
    }
    // gates and camps
    for (const [g, txt, col] of [
      [mp.start, "Start gate", "#6fb4ff"],
      [mp.ret, "Return gate", "#ffd23f"],
    ]) {
      const x = sx((g.tx + 0.5) * TS),
        y = sy((g.ty - 1.6) * TS);
      if (on(x, y) && sess.seen[g.ty * mp.w + g.tx])
        pill(ctx, x, y, txt, col, 12);
    }
    for (const c of mp.camps) {
      const x = sx((c.tx + 0.5) * TS),
        y = sy((c.ty - 1.4) * TS);
      if (on(x, y) && sess.seen[c.ty * mp.w + c.tx])
        pill(
          ctx,
          x,
          y,
          `Camp · ${sess.campUses[c.id]} use${sess.campUses[c.id] === 1 ? "" : "s"}`,
          "#ffb347",
          12,
        );
    }
    // wild Pokemon tags
    for (const t of rs.labels) {
      const x = sx(t.x),
        y = sy(t.y);
      if (!on(x, y)) continue;
      if (t.bare) {
        // a marker with no tag (the "rescued" moment): over the point itself, fading out
        if (Mk()) {
          ctx.globalAlpha = t.alpha == null ? 1 : t.alpha;
          Mk().drawLabelMark(ctx, t.mark, x, y, Mk().scaleOf(rs.w, rs.h), sess.viewT, 0, false);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      ctx.font = F(700, 12);
      const w1 = ctx.measureText(t.text).width;
      ctx.font = F(600, 11);
      const tIcon = t.temper ? (t.temper === "calm" ? "pers-calm" : "temper-" + t.temper) : "",
        ti = tIcon && t.sub && has("icons", tIcon) ? 14 : 0; // room for the temperament picture
      const w2 = t.sub ? ctx.measureText(t.sub).width + ti : 0;
      const w = Math.max(w1, w2) + 14,
        h = t.sub ? 32 : 20;
      rr(ctx, x - w / 2, y - h, w, h, 7);
      ctx.fillStyle = t.alert ? "rgba(120,20,20,.85)" : "rgba(10,18,38,.8)";
      ctx.fill();
      ctx.lineWidth = t.gold ? 2.5 : 1.5;
      ctx.strokeStyle = t.gold ? "#ffe66d" : t.color; // a shiny's tag has a gold edge
      ctx.stroke();
      ctx.fillStyle = t.gold ? "#fff3a8" : "#f4f8ff";
      ctx.font = F(700, 12);
      ctx.fillText(t.text, x, y - h + 14);
      if (t.sub) {
        ctx.fillStyle = t.color;
        ctx.font = F(600, 11);
        if (ti) {
          const sw = ctx.measureText(t.sub).width + ti;
          pic(ctx, "icons", tIcon, x - sw / 2, y - 16, 13);
          ctx.textAlign = "left";
          ctx.fillText(t.sub, x - sw / 2 + ti, y - 5);
          ctx.textAlign = "center";
        } else ctx.fillText(t.sub, x, y - 5);
      }
      // injured / sighting / objective marker over the tag
      if (t.mark && Mk()) Mk().drawLabelMark(ctx, t.mark, x, y - h, Mk().scaleOf(rs.w, rs.h), sess.viewT, t.prog || 0, !!t.flag && t.mark !== "objective");
    }
    // status tags over the team
    for (const m of sess.members) {
      const list = G.Explore.Status.list(m).filter(
        (s) => s !== "tired" || m === l,
      );
      if (!list.length) continue;
      const x = sx(m.x),
        y =
          sy(m.y) -
          G.Sprites.bodyHeight(m.dex, G.Sprites.playerScale(m.dex)) * k -
          26 * k -
          8;
      let wTot = 0;
      ctx.font = F(700, 11);
      const ws = list.map((s) => ctx.measureText(C.STATUS[s].tag).width + 8 + (has("icons", "st-" + s) ? 16 : 0));
      for (const w of ws) wTot += w + 3;
      let cx = x - wTot / 2;
      list.forEach((s, i) => {
        statusChip(ctx, s, cx, y, 18);
        cx += ws[i] + 3;
      });
    }
    ctx.restore();
  }

  // ---------------- minimap ----------------

  function drawMinimap(ctx, x, y, size, sess, rs) {
    const mp = sess.map,
      m = rs.mini;
    if (!m.cv) {
      m.cv = document.createElement("canvas");
      m.cv.width = mp.w;
      m.cv.height = mp.h;
      m.c = m.cv.getContext("2d");
      m.img = m.c.createImageData(mp.w, mp.h);
    }
    if (m.rev !== sess.seenRev) {
      m.rev = sess.seenRev;
      const B = G.Tiles.BIOMES[rs.tileIdx],
        hex = (h) => [
          parseInt(h.slice(1, 3), 16),
          parseInt(h.slice(3, 5), 16),
          parseInt(h.slice(5, 7), 16),
        ];
      const col = [hex(B.floor[0]), hex(B.wallTop[0]), hex(B.liq)];
      const d = m.img.data;
      for (let i = 0; i < mp.w * mp.h; i++) {
        const o = i * 4;
        if (!sess.seen[i]) {
          d[o] = 6;
          d[o + 1] = 10;
          d[o + 2] = 20;
          d[o + 3] = 210;
          continue;
        }
        let c = col[mp.terr[i]];
        if (mp.haz[i]) c = hex(C.HAZARDS[mp.hazKinds[mp.haz[i] - 1]].color);
        d[o] = c[0];
        d[o + 1] = c[1];
        d[o + 2] = c[2];
        d[o + 3] = 255;
      }
      m.c.putImageData(m.img, 0, 0);
    }
    panel(ctx, x - 3, y - 3, size + 6, size + 6, "rgba(160,190,255,.5)", 8);
    ctx.save();
    rr(ctx, x, y, size, size, 6);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(m.cv, x, y, size, size);
    const k = size / mp.w,
      dot = (tx, ty, col, r = 1.6) => {
        ctx.fillStyle = col;
        ctx.fillRect(x + tx * k - r, y + ty * k - r, r * 2, r * 2);
      };
    const seen = (tx, ty) => sess.seen[Math.floor(ty) * mp.w + Math.floor(tx)];
    dot(mp.start.tx + 0.5, mp.start.ty + 0.5, "#6fb4ff", 2.4);
    dot(mp.ret.tx + 0.5, mp.ret.ty + 0.5, "#ffd23f", 2.4);
    for (const c of mp.camps)
      if (seen(c.tx, c.ty)) dot(c.tx + 0.5, c.ty + 0.5, "#ffb347", 2);
    for (const s of mp.sites)
      if (!sess.taken.has(s.id) && seen(s.tx, s.ty))
        dot(s.tx + 0.5, s.ty + 0.5, "#8fe08a", 1.4);
    for (const o of mp.obstacles)
      if (!sess.open.has(o.id) && seen(o.cx, o.cy))
        dot(o.cx, o.cy, "#ffffff", 1.6);
    for (const h of mp.hidden)
      if (sess.revealed.has(h.id) && !sess.found.has(h.id))
        dot(h.tx + 0.5, h.ty + 0.5, "#fff3a8", 1.5);
    if (
      mp.landmark &&
      seen(mp.landmark.tx, mp.landmark.ty) &&
      !sess.obj.landmark.done
    )
      dot(mp.landmark.tx + 0.5, mp.landmark.ty + 0.5, "#d58cff", 2.2);
    if (
      mp.injured &&
      sess.obj.rescue.state === "none" &&
      seen(mp.injured.tx, mp.injured.ty)
    )
      dot(mp.injured.tx + 0.5, mp.injured.ty + 0.5, "#ff5f6d", 2.2);
    for (const w of sess.wild) // the guardian of a legend trail (rules.legend) while the team has not met it, once its ground was seen
      if (w.legend && !w.gone && !sess.legendMet && seen(Math.floor(w.hx / TS), Math.floor(w.hy / TS))) dot(w.hx / TS, w.hy / TS, "#ffe9a0", 2.8);
    for (const w of sess.wild)
      if (!w.gone && w.rev > sess.t && (!w.shiny || w.seenAt >= 0)) // a shiny's place is not on the minimap until it was seen
        dot(w.x / TS, w.y / TS, w.shiny ? "#ffe66d" : TEMPER_COLOR[w.temper], 1.8);
    sess.members.forEach((mb, i) =>
      dot(
        mb.x / TS,
        mb.y / TS,
        i === sess.leaderIdx ? "#ffffff" : "#cfe2ff",
        i === sess.leaderIdx ? 2.4 : 1.6,
      ),
    );
    ctx.restore();
  }

  // ---------------- main ----------------

  function draw(ctx, w, h, sess, rs, dt) {
    const touch = G.Touch && G.Touch.active;
    const compact = w < 700 || h < 460;
    const sa =
      G.Touch && G.Touch.safeArea
        ? G.Touch.safeArea()
        : { top: 0, right: 0, bottom: 0, left: 0 };
    if (G.Touch && G.Touch.clearButtons) G.Touch.clearButtons();
    Z = rs.zones || (rs.zones = []);
    Z.length = 0;
    ctx.save();
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    const M = 10;
    const l = sess.leader();

    // ---------- team cards ----------
    const cw = compact ? 148 : 236,
      ch = compact ? 44 : 60;
    // On narrow phones the energy bar becomes a full-width strip and everything else moves down.
    const strip = compact && w < 560,
      topOff = strip ? 40 : 0;
    const cx0 = M + sa.left,
      cy0 = M + sa.top + topOff;
    sess.members.forEach((m, i) => {
      const x = cx0,
        y = cy0 + i * (ch + 6),
        isL = i === sess.leaderIdx,
        spent = m.stamina < C.STAMINA.spentBelow;
      panel(ctx, x, y, cw, ch, isL ? "#ffd23f" : "rgba(160,190,255,.35)");
      // portrait
      ctx.save();
      rr(ctx, x + 4, y + 4, ch - 8, ch - 8, 6);
      ctx.clip();
      ctx.fillStyle = "rgba(60,90,150,.35)";
      ctx.fillRect(x + 4, y + 4, ch - 8, ch - 8);
      let a = rs.anims.get("h" + m.id);
      if (!a) {
        a = new G.Sprites.Animator(m.dex, 0.5);
        rs.anims.set("h" + m.id, a);
      }
      a.dir = 0;
      a.update(dt);
      a.draw(ctx, x + ch / 2, y + ch - 7, { alpha: spent ? 0.5 : 1 });
      ctx.restore();
      // name, role, stamina
      const tx = x + ch + 2;
      let roleEnd = 54; // where the status chips start, from the card's text column
      ctx.fillStyle = "#eaf2ff";
      ctx.font = F(700, compact ? 12 : 13);
      ctx.fillText(m.name, tx, y + (compact ? 16 : 18));
      if (!compact) {
        ctx.fillStyle = ROLE_COLOR[m.role];
        ctx.font = F(700, 11);
        const ri = pic(ctx, "icons", "role-" + m.role.toLowerCase(), tx, y + 21, 14);
        ctx.fillText(m.role.toUpperCase(), tx + (ri ? 17 : 0), y + 32);
        if (ri) roleEnd = 17 + ctx.measureText(m.role.toUpperCase()).width + 6; // the status chips start after the picture and the word
      }
      const bw = cw - ch - (compact ? 10 : 62);
      bar(
        ctx,
        tx,
        y + ch - (compact ? 14 : 16),
        bw,
        7,
        m.stamina / C.STAMINA.indMax,
        m.stamina < 2 ? "#ff6b5e" : "#5fe08a",
      );
      ctx.fillStyle = "#cfe2ff";
      ctx.font = F(600, 10);
      ctx.fillText(
        m.stamina.toFixed(1),
        tx + bw + 4,
        y + ch - (compact ? 7 : 9),
      );
      // statuses (icon-tags, never colour alone)
      const st = G.Explore.Status.list(m);
      if (st.length && !compact) {
        let sx = tx + roleEnd;
        ctx.font = F(700, 10);
        // Two or more at once: the picture alone (the tags are on the team over the map), so the chips never reach the ability button.
        for (const s of st) sx += statusChip(ctx, s, sx, y + 29.5, 13, st.length > 1) + 3;
      }
      if (!isL)
        addBtn(x, y, cw - (compact ? 0 : 64), ch, () => press("leaderTo", i));
      // ability button: on the card (desktop) or at the bottom-right (compact, handled below)
      if (!compact)
        drawAbilityButton(ctx, sess, i, x + cw - 56, y + 6, 48, false);
    });

    zn(cx0, cy0, cw, sess.members.length * (ch + 6) - 6);

    // ---------- energy bar ----------
    const mmSize = compact ? 84 : 128;
    const ex = cx0 + cw + 12,
      er = w - M - sa.right - mmSize - 14;
    const bw = strip ? w - 2 * M - sa.left - sa.right - 16 : Math.max(120, Math.min(340, er - ex)),
      bx = strip ? cx0 + 8 : compact ? ex : Math.max(ex, (w - bw) / 2),
      by = M + sa.top;
    const frac = sess.pool / sess.poolMax,
      low = frac <= C.STAMINA.lowFrac;
    zn(bx - 8, by - 2, bw + 16, compact ? 38 : 46);
    panel(
      ctx,
      bx - 8,
      by - 2,
      bw + 16,
      compact ? 38 : 46,
      low
        ? Math.sin(sess.viewT * 8) > 0
          ? "#ff6b5e"
          : "#7a2a2a"
        : "rgba(160,190,255,.35)",
    );
    ctx.font = F(700, 11);
    ctx.fillStyle = "#cfe2ff";
    ctx.fillText("TEAM ENERGY", bx, by + 12);
    ctx.textAlign = "right";
    ctx.fillStyle = low ? "#ff9a8f" : "#eaf2ff";
    ctx.fillText(`${Math.ceil(sess.pool)} / ${sess.poolMax}`, bx + bw, by + 12);
    ctx.textAlign = "left";
    bar(
      ctx,
      bx,
      by + 17,
      bw,
      10,
      frac,
      frac > 0.5 ? "#5fe08a" : frac > C.STAMINA.lowFrac ? "#ffd23f" : "#ff6b5e",
    );
    if (!compact) {
      const wx = C.WEATHER[sess.weather.id].name;
      ctx.font = F(600, 11);
      ctx.fillStyle = "#a9bde8";
      const wi = pic(ctx, "icons", "w-" + sess.weather.id, bx, by + 29, 14);
      ctx.fillText(
        `${sess.map.name} · ${wx}${sess.todName() ? " · " + sess.todName() : ""} · ${G.U.mmss(sess.t)}`,
        bx + (wi ? 17 : 0),
        by + 40,
      );
      ctx.textAlign = "right";
      ctx.fillStyle = sess.sprintOn ? "#ffd23f" : "#a9bde8";
      ctx.fillText(
        sess.carrying()
          ? "Carrying an injured Pokémon"
          : sess.pool <= 0
            ? ""
            : low
              ? "Tired: slower"
              : "",
        bx + bw,
        by + 40,
      );
      ctx.textAlign = "left";
    }
    if (sess.pool <= 0) {
      const left = Math.max(0, C.STAMINA.exhaustGrace - sess.exhaustT);
      ctx.font = F(700, 13);
      ctx.fillStyle = "#ff6b5e";
      ctx.textAlign = "center";
      ctx.fillText(
        `WORN OUT! Heading home in ${Math.ceil(left)}s unless you eat, use medicine or find a camp`,
        w / 2,
        by + (strip ? 56 : compact ? 58 : 66),
      );
      ctx.textAlign = "left";
    }

    // ---------- minimap + objectives + buttons (top-right) ----------
    const togglePocket = () => press("pocket"); // the Pocket panel: the Pocket button, the I key, or a tap on the haul line
    const mx = w - M - sa.right - mmSize,
      my = M + sa.top + 3 + topOff;
    drawMinimap(ctx, mx, my, mmSize, sess, rs);
    zn(mx - 3, my - 3, mmSize + 6, mmSize + 6);
    let ry = my + mmSize + 14;
    const objs = G.Explore.Objectives.list(sess);
    if (!compact && rs.showObj) {
      ctx.font = F(700, 12);
      const ow = 240,
        ox = w - M - sa.right - ow;
      panel(ctx, ox, ry - 6, ow, 22 + objs.length * 36, "rgba(160,190,255,.3)");
      zn(ox, ry - 6, ow, 22 + objs.length * 36);
      ctx.fillStyle = "#cfe2ff";
      ctx.fillText("OBJECTIVES", ox + 10, ry + 10);
      objs.forEach((o, i) => {
        const oy = ry + 28 + i * 36;
        ctx.fillStyle = o.done ? "#5fe08a" : o.optional ? "#c9b0ff" : "#ffd23f";
        ctx.font = F(700, 12);
        if (o.id === "haul") {
          // the haul row: the title, the count (the generic line cut it off), a thin bar and what the team carries; a tap opens the details
          const hv = G.Explore.Objectives.haul(sess);
          const ic = Mk() && Mk().rowIcon(ctx, o, ox + 10, oy - 12, 16);
          ctx.fillText(`${ic ? (o.done ? "✓ " : "") : o.done ? "✓ " : "○ "}${o.title}`, ox + 10 + (ic ? 20 : 0), oy);
          ctx.textAlign = "right";
          ctx.fillText(`${Math.min(hv.units, hv.need)}/${hv.need}`, ox + ow - 10, oy);
          ctx.textAlign = "left";
          bar(ctx, ox + 10, oy + 4, ow - 20, 3, o.progress, o.done ? "#5fe08a" : "#ffd23f");
          haulChips(ctx, ox + 10, oy + 9, ow - 20, hv, true);
          zn(ox, oy - 14, ow, 34);
          addBtn(ox, oy - 14, ow, 34, togglePocket, 0);
          return;
        }
        // the picture of the row (markers.js) replaces the circle; a done row keeps its tick in words (never the picture alone)
        const ic = Mk() && Mk().rowIcon(ctx, o, ox + 10, oy - 12, 16);
        ctx.fillText(
          `${ic ? (o.done && o.id !== "rescue" ? "✓ " : "") : o.done ? "✓ " : "○ "}${o.title}`,
          ox + 10 + (ic ? 20 : 0),
          oy,
        );
        ctx.fillStyle = "#a9bde8";
        ctx.font = F(500, 11);
        const txt = o.text.length > 40 ? o.text.slice(0, 38) + "…" : o.text;
        ctx.fillText(txt, ox + 10, oy + 14);
        if (!o.done && !o.optional)
          bar(ctx, ox + 160, oy - 9, 70, 6, o.progress, "#ffd23f");
      });
      ry += 22 + objs.length * 36 + 6;
      addBtn(ox, my + mmSize + 8, ow, 18, () => (rs.showObj = !rs.showObj), 0);
    } else if (compact) {
      const o = objs[0];
      zn(mx, ry - 11, mmSize, 22);
      const pw = pill(
        ctx,
        mx + mmSize / 2,
        ry,
        `Haul ${Math.min(G.Explore.Objectives.haulUnits(sess.res), o.progress ? sess.obj.haul.need : sess.obj.haul.need)}/${sess.obj.haul.need}`,
        o.done ? "#5fe08a" : "#ffd23f",
        11,
      );
      if (Mk()) Mk().rowIcon(ctx, objs[0], mx + mmSize / 2 - pw / 2 - 9, ry - 8, 16); // the objective flag on the pill's corner
      addBtn(mx, ry - 11, mmSize, 22, togglePocket, 6); // a tap on the pill opens the Pocket
      ry += 22;
    }
    // retreat + pause
    const armed = (sess.retreatAskUntil || 0) > sess.viewT;
    const bh = compact ? 30 : 28;
    const rw = compact ? mmSize : 112;
    zn(w - M - sa.right - rw, ry, rw, bh * 2 + 6);
    rr(ctx, w - M - sa.right - rw, ry, rw, bh, 8);
    ctx.fillStyle = armed ? "rgba(160,40,40,.92)" : "rgba(10,18,38,.74)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ff6b5e";
    ctx.stroke();
    ctx.fillStyle = "#ffd5d0";
    ctx.font = F(700, 12);
    ctx.textAlign = "center";
    ctx.fillText(
      armed ? "Confirm retreat?" : "Retreat (R)",
      w - M - sa.right - rw / 2,
      ry + bh / 2 + 4,
    );
    addBtn(w - M - sa.right - rw, ry, rw, bh, () => press("retreat"));
    rr(ctx, w - M - sa.right - rw, ry + bh + 6, rw, bh, 8);
    ctx.fillStyle = "rgba(10,18,38,.74)";
    ctx.fill();
    ctx.strokeStyle = "rgba(160,190,255,.5)";
    ctx.stroke();
    ctx.fillStyle = "#cfe2ff";
    ctx.fillText(
      "Pause (Esc)",
      w - M - sa.right - rw / 2,
      ry + bh + 6 + bh / 2 + 4,
    );
    addBtn(w - M - sa.right - rw, ry + bh + 6, rw, bh, () => press("pause"));
    ctx.textAlign = "left";

    // ---------- supplies, sprint, abilities (bottom-right) ----------
    let pocketBtn = null;
    let bx2 = w - M - sa.right,
      by2 = h - M - sa.bottom;
    // Space the thumb buttons take on the right (the prompt and the supply chips stay clear of it).
    const portrait = h >= 600;
    const r = 29;
    const thumbW = compact ? (portrait ? r * 4 + 12 + 14 : 3 * (r * 2) + 2 * 8 + 12 + r * 2 + 14) : 0;
    if (compact) {
      // thumb buttons: abilities in a column (portrait) or a row (landscape), sprint beside them
      sess.members.forEach((m, i) => {
        const bxx = portrait ? bx2 - r * 2 : bx2 - r * 2 - (2 - i) * (r * 2 + 8);
        const byy = portrait ? by2 - r * 2 - i * (r * 2 + 8) : by2 - r * 2;
        drawAbilityButton(ctx, sess, i, bxx, byy, r * 2, true);
      });
      drawSprintButton(
        ctx,
        sess,
        portrait ? bx2 - r * 2 - (r * 2 + 12) : bx2 - 3 * (r * 2) - 2 * 8 - 12 - r * 2,
        by2 - r * 2,
        r * 2,
      );
      // the Pocket button: above the prompt, left side (what the team carries, and what it gathered)
      const pbw = pocketBtnW(ctx, "");
      pocketBtn = { x: M + sa.left, y: h - M - sa.bottom - (portrait ? 118 : 78) + 4, w: pbw, h: 32 };
      drawPocketButton(ctx, pocketBtn, sess, "", togglePocket);
    } else {
      drawSprintButton(ctx, sess, bx2 - 56, by2 - 56, 56);
      const pbw = pocketBtnW(ctx, "I");
      pocketBtn = { x: bx2 - 64 - pbw, y: by2 - 32, w: pbw, h: 32 };
      drawPocketButton(ctx, pocketBtn, sess, "I", togglePocket);
    }

    // ---------- prompt ----------
    const f = sess.focus;
    if (f && sess.mode === "explore") {
      const pw = Math.min(compact ? w - thumbW - 16 - sa.left - sa.right : 520, w - 40),
        subText = f.ok ? [f.cost ? `Costs ${f.cost} energy` : "", f.hazard ? `Guarded by ${C.HAZARDS[f.hazard].name.toLowerCase()}` : ""].filter(Boolean).join(" · ") : f.why || "";
      ctx.font = F(700, compact ? 13 : 14);
      const labLines = wrap(ctx, f.label, pw - 24 - ctx.measureText(touch ? "TAP" : "E").width - 14 - 8).slice(0, 2);
      ctx.font = F(500, 12);
      const subLines = subText ? wrap(ctx, subText, pw - 20).slice(0, compact ? 3 : 2) : [];
      const ph = 16 + labLines.length * 18 + subLines.length * 15;
      const px = compact ? M + sa.left + 4 : (w - pw) / 2,
        py = h - sa.bottom - ph - (compact ? M + 6 : 58);
      zn(px, py, pw, ph);
      rr(ctx, px, py, pw, ph, 12);
      ctx.fillStyle = f.ok ? "rgba(30,50,20,.9)" : "rgba(60,30,20,.9)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = f.ok ? "#5fe08a" : "#ffb347";
      ctx.stroke();
      ctx.fillStyle = "#f4f8ff";
      ctx.font = F(700, compact ? 13 : 14);
      ctx.textAlign = "left";
      const key = touch ? "TAP" : "E";
      const kw = ctx.measureText(key).width + 14;
      rr(ctx, px + 8, py + 8, kw, 22, 6);
      ctx.fillStyle = f.ok ? "#5fe08a" : "#ffb347";
      ctx.fill();
      ctx.fillStyle = "#101826";
      ctx.fillText(key, px + 15, py + 24);
      ctx.fillStyle = "#f4f8ff";
      labLines.forEach((ln, i) => ctx.fillText(ln, px + 8 + kw + 8, py + 24 + i * 18));
      if (subLines.length) {
        ctx.font = F(500, 12);
        ctx.fillStyle = f.ok ? "#bfe8c0" : "#ffd9a0";
        subLines.forEach((ln, i) => ctx.fillText(ln, px + 10, py + 24 + labLines.length * 18 - 4 + i * 15));
      }
      addBtn(px, py, pw, ph, () => press("interact"));
    }

    // ---------- message log (newest at the bottom, fading out) ----------
    const nLog = compact ? 3 : 5;
    const msgs = sess.log.filter((q) => sess.t - q.t < 9).slice(-nLog);
    ctx.font = F(600, compact ? 12 : 13);
    const lw = compact ? Math.min(w - 24, 320) : Math.max(220, Math.min(430, w / 2 - 280));
    let ly = compact ? h - 168 - sa.bottom : h - 122 - sa.bottom;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const q = msgs[i],
        a = Math.min(1, (9 - (sess.t - q.t)) / 2);
      const lines = wrap(ctx, q.text, lw).slice(0, 2);
      const col = { good: "#bff0c0", bad: "#ffb0a8", warn: "#ffe08a", info: "#e6efff", shiny: "#fff0a0" }[q.kind] || "#e6efff";
      ctx.globalAlpha = a;
      for (let j = lines.length - 1; j >= 0; j--) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0,0,0,.8)";
        ctx.strokeText(lines[j], M + sa.left + 2, ly);
        ctx.fillStyle = col;
        ctx.fillText(lines[j], M + sa.left + 2, ly);
        ly -= 16;
      }
      ly -= 4;
      ctx.globalAlpha = 1;
    }
    // ---------- the shiny banner: a gold line at the top while the "appeared" message is fresh ----------
    const sh = sess.log.filter((q) => q.kind === "shiny" && sess.t - q.t < 5).pop();
    if (sh) {
      const age = sess.t - sh.t,
        pulse = 0.85 + 0.15 * Math.sin(age * 8);
      ctx.font = F(800, compact ? 14 : 16);
      const bw = Math.min(w - 24, ctx.measureText(sh.text).width + 34),
        bx = w / 2 - bw / 2,
        by = (compact ? 84 : 66) + sa.top;
      ctx.globalAlpha = Math.min(1, (5 - age) / 1.2) * pulse;
      rr(ctx, bx, by, bw, 30, 15);
      ctx.fillStyle = "rgba(60,44,6,.88)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffe66d";
      ctx.stroke();
      ctx.fillStyle = "#fff3a8";
      ctx.textAlign = "center";
      ctx.fillText(sh.text, w / 2, by + 20);
      ctx.globalAlpha = 1;
    }
    // ---------- the first-walk strip: the controls in a few lines, once per park save (session.setTips); a tap on it hides it ----------
    if (sess.tips && sess.mode === "explore") {
      const need = sess.obj.haul.need;
      const rows = touch
        ? [
            ["Move", "drag the joystick"],
            ["Interact", "tap the prompt at the bottom"],
            ["Pocket", "the bag button: supplies, and what you gathered"],
            ["Haul", `gather ${need} things, then leave by the return gate`],
            ["Retreat", "top right, tap twice: you keep what you gathered"],
          ]
        : [
            ["Move", "WASD or the arrows (Shift sprints)"],
            ["Interact", "E, Space or Enter"],
            ["Abilities", "1, 2 and 3"],
            ["Pocket", "I: supplies, and what you gathered"],
            ["Haul", `gather ${need} things, then leave by the return gate`],
            ["Retreat", "R twice: you keep what you gathered"],
          ];
      // Where it sits: never on the leader (the middle of the screen). Desktop: top centre. A phone on its side: in the free strip left of the
      // minimap column, narrow. A phone upright: under the leader, above the Pocket button.
      const side = compact && !portrait,
        tw = side ? 230 : Math.max(220, Math.min(w - 2 * M - sa.left - sa.right, compact ? 330 : 440)),
        lw = compact ? 92 : 118;
      ctx.font = F(500, compact ? 11.5 : 12);
      const lines = rows.map((r) => wrap(ctx, r[1], tw - 24 - lw));
      const th = 28 + lines.reduce((t, l) => t + Math.max(1, l.length) * 15 + 3, 0) + 6;
      const tx = side ? Math.round(mx - 12 - tw) : Math.round((w - tw) / 2 + (sa.left - sa.right) / 2),
        ty = side
          ? 64 + sa.top
          : compact
            ? Math.round(Math.min(h / 2 + 56, (pocketBtn ? pocketBtn.y : h - 140) - 8 - th))
            : 96 + sa.top + (sh ? 36 : 0);
      zn(tx, ty, tw, th);
      rr(ctx, tx, ty, tw, th, 10);
      ctx.fillStyle = "rgba(8,14,30,.9)";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255,210,63,.7)";
      ctx.stroke();
      ctx.textAlign = "left";
      ctx.font = F(700, 11.5);
      ctx.fillStyle = "#ffd23f";
      ctx.fillText("FIRST WALK", tx + 12, ty + 18);
      ctx.textAlign = "right";
      ctx.font = F(500, 10.5);
      ctx.fillStyle = "#8da2cc";
      ctx.fillText(touch ? "tap to hide" : "click to hide", tx + tw - 12, ty + 18);
      ctx.textAlign = "left";
      let yy = ty + 38;
      rows.forEach((r, i) => {
        ctx.font = F(700, compact ? 11.5 : 12);
        ctx.fillStyle = "#cfe2ff";
        ctx.fillText(r[0], tx + 12, yy);
        ctx.font = F(500, compact ? 11.5 : 12);
        ctx.fillStyle = "#eaf2ff";
        lines[i].forEach((ln, j) => ctx.fillText(ln, tx + 12 + lw, yy + j * 15));
        yy += Math.max(1, lines[i].length) * 15 + 3;
      });
      addBtn(tx, ty, tw, th, () => press("tipsOff"), 0);
    }
    // ---------- the Pocket panel: drawn last, so its rows and its close button win over everything under them ----------
    if (sess.pocketOpen() && pocketBtn) drawPocket(ctx, sess, { w, h, sa, M, compact, btn: pocketBtn, close: togglePocket });
    ctx.restore();
  }

  // ---------------- the Pocket: what the team carries in, and what it gathered ----------------

  /** The picture of one thing carried (the pack's, or a coloured dot where the pack has none: berries). */
  function resPic(ctx, row, x, y, s) {
    if (row.art && pic(ctx, row.art[0], row.art[1], x, y, s)) return;
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, s / 2 - 1, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = "rgba(10,18,38,.8)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  /** The chips of what is carried: a picture and the number, for every kind above zero, then the clues. Returns the width used. */
  function haulChips(ctx, x, yTop, maxW, hv, nothingText) {
    ctx.font = F(700, 10.5);
    let cx = x;
    const items = hv.rows.filter((r) => r.n > 0).map((r) => ({ row: r, n: r.n }));
    if (hv.clues > 0) items.push({ row: { color: "#ffd5a0", art: ["icons", "res-clue"] }, n: hv.clues });
    if (!items.length) {
      if (nothingText) {
        ctx.fillStyle = "#7f93bd";
        ctx.font = F(500, 10.5);
        ctx.fillText("Nothing gathered yet", x, yTop + 11);
      }
      return 0;
    }
    for (const it of items) {
      const t = it.n > 99 ? "99+" : String(it.n),
        cwid = 14 + ctx.measureText(t).width + 7;
      if (cx + cwid > x + maxW) {
        ctx.fillStyle = "#a9bde8";
        ctx.fillText("…", cx, yTop + 11);
        break;
      }
      resPic(ctx, it.row, cx, yTop, 12);
      ctx.fillStyle = "#eaf2ff";
      ctx.fillText(t, cx + 14, yTop + 10.5);
      cx += cwid;
    }
    return cx - x;
  }
  /** The Pocket button's width: the bag, the word and, on a keyboard, the key. */
  function pocketBtnW(ctx, hint) {
    ctx.font = F(700, 12);
    return 12 + 18 + ctx.measureText("Pocket").width + (hint ? 8 + ctx.measureText(hint).width + 8 : 6);
  }
  /** The bag: the pack's picture when it has one, a small satchel in code otherwise. */
  function drawBag(ctx, x, y, s) {
    if (pic(ctx, "icons", "bag", x, y, s)) return;
    ctx.fillStyle = "#b9814a";
    rr(ctx, x + 2, y + s * 0.3, s - 4, s * 0.62, 3);
    ctx.fill();
    ctx.fillStyle = "#8a5a2c";
    rr(ctx, x + 2, y + s * 0.18, s - 4, s * 0.3, 3);
    ctx.fill();
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(x + s / 2 - 2, y + s * 0.42, 4, 4);
  }
  /** The Pocket button: a bag and the word (gold edge while the panel is open); a tap or a click toggles the panel. */
  function drawPocketButton(ctx, b, sess, hint, toggle) {
    const open = sess.pocketOpen();
    zn(b.x, b.y, b.w, b.h);
    rr(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fillStyle = open ? "rgba(60,44,6,.88)" : "rgba(10,18,38,.8)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = open ? "#ffd23f" : "#9fd0ff";
    ctx.stroke();
    drawBag(ctx, b.x + 8, b.y + (b.h - 18) / 2, 18);
    ctx.font = F(700, 12);
    ctx.textAlign = "left";
    ctx.fillStyle = "#eaf2ff";
    ctx.fillText("Pocket", b.x + 30, b.y + b.h / 2 + 4);
    if (hint) {
      ctx.fillStyle = "#ffd23f";
      ctx.font = F(700, 10);
      ctx.fillText(hint, b.x + b.w - 6 - ctx.measureText(hint).width - 2, b.y + b.h / 2 + 4);
    }
    // a pulsing amber dot while the team is low on energy and something in the pocket could help
    const low = sess.pool < sess.poolMax * C.STAMINA.lowFrac && (sess.supplies.berries > 0 || sess.supplies.medicine > 0);
    if (low && !open) {
      ctx.fillStyle = "#ffb347";
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(sess.viewT * 6);
      ctx.beginPath();
      ctx.arc(b.x + b.w - 3, b.y + 3, 5, 0, 6.2832);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    addBtn(b.x, b.y, b.w, b.h, toggle, 4);
  }

  /**
   * The Pocket panel: one place for what the team carries in (supplies, tapped to use; the team energy and what weighs on it) and what it
   * gathered on this trip (Objectives.haul), with the rules under both. Two columns when there is room (desktop, a phone on its side),
   * one on a portrait phone; the rules are dropped when the screen is too short for them.
   */
  function drawPocket(ctx, sess, o) {
    const { w, h, sa, M, compact, btn } = o;
    const pk = G.Explore.Objectives.pocket(sess),
      hv = pk.gathered,
      two = w >= 600,
      pw = Math.max(200, Math.min(two ? 560 : 300, w - 2 * M - sa.left - sa.right)),
      colW = two ? (pw - 30) / 2 : pw - 20;
    const keep = Math.round(C.REWARD.exhaustedKeep * 100);
    const T = (x, y, t, font, col, align) => {
      ctx.font = font;
      ctx.fillStyle = col;
      ctx.textAlign = align || "left";
      ctx.fillText(t, x, y);
      ctx.textAlign = "left";
    };
    const rowH = compact ? 22 : 32;

    // each block is a list of lines { h, draw(x, y, w) }: measured first, drawn once the panel's size is known
    const carried = [{ h: 20, draw: (x, y) => T(x, y + 14, "CARRIED IN", F(700, 11.5), "#cfe2ff") }];
    const e = pk.carried.energy;
    carried.push({
      h: 24,
      draw: (x, y, cw) => {
        T(x, y + 11, "Team energy", F(500, 11.5), "#c9d8f6");
        T(x + cw, y + 11, `${e.n}/${e.max}`, F(700, 11.5), e.low ? "#ff9c8a" : "#eaf2ff", "right");
        bar(ctx, x, y + 16, cw, 4, e.max ? e.n / e.max : 0, e.low ? "#ff6b5e" : "#5fe08a");
      },
    });
    for (const r of pk.carried.supplies)
      carried.push({
        h: rowH,
        draw: (x, y, cw) => {
          const usable = r.use && r.n > 0;
          if (usable) {
            rr(ctx, x, y + 1, cw, rowH - 2, 7);
            ctx.fillStyle = "rgba(159,208,255,.1)";
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = "rgba(159,208,255,.7)";
            ctx.stroke();
            addBtn(x, y, cw, rowH, () => press("item", r.key), 0);
          }
          ctx.globalAlpha = r.n > 0 ? 1 : 0.5;
          resPic(ctx, r, x + 6, y + (compact ? 4 : 5), 14);
          T(x + 26, y + (compact ? 15 : 16), r.label, F(700, 11.5), "#eaf2ff");
          T(x + cw - 8, y + (compact ? 15 : 16), String(r.n), F(700, 11.5), "#eaf2ff", "right");
          if (r.hotkey && !compact) {
            ctx.font = F(700, 11.5);
            T(x + cw - 18 - ctx.measureText(String(r.n)).width, y + 16, r.hotkey, F(700, 10), "#ffd23f", "right");
          }
          if (!compact) T(x + 26, y + 27, r.text, F(500, 10), "#7f93bd");
          ctx.globalAlpha = 1;
        },
      });
    for (const l of pk.carried.load)
      carried.push({
        h: 16,
        draw: (x, y, cw) => {
          T(x, y + 12, l.text, F(700, 11), "#ffb347");
          T(x + cw, y + 12, `speed -${Math.round((1 - l.speed) * 100)}%`, F(500, 10.5), "#ffb347", "right");
        },
      });

    const rows = hv.rows.filter((r) => r.n > 0),
      extras = [
        hv.clues ? ["Clues", `${hv.clues} (${hv.clueSpecies} species)`] : null,
        hv.sightings ? ["Rare sightings", String(hv.sightings)] : null,
        hv.hidden ? ["Hidden items found", String(hv.hidden)] : null,
        hv.sites ? ["Sites gathered", String(hv.sites)] : null,
      ].filter(Boolean);
    const gathered = [
      {
        h: 20,
        draw: (x, y, cw) => {
          T(x, y + 14, "GATHERED THIS TRIP", F(700, 11.5), "#cfe2ff");
          T(x + cw, y + 14, `Haul ${Math.min(hv.units, hv.need)}/${hv.need}`, F(700, 11.5), hv.done ? "#5fe08a" : "#ffd23f", "right");
        },
      },
      { h: 12, draw: (x, y, cw) => bar(ctx, x, y + 2, cw, 5, Math.min(1, hv.units / hv.need), hv.done ? "#5fe08a" : "#ffd23f") },
    ];
    if (!rows.length) {
      ctx.font = F(500, 10.5);
      const lines = wrap(ctx, "Nothing gathered yet. Berry bushes, herb patches, ore, timber and caches give resources; hidden items turn up as you walk over them.", colW);
      gathered.push({ h: lines.length * 13 + 4, draw: (x, y) => lines.forEach((ln, i) => T(x, y + 11 + i * 13, ln, F(500, 10.5), "#a9bde8")) });
    }
    for (const r of rows)
      gathered.push({
        h: 18,
        draw: (x, y, cw) => {
          resPic(ctx, r, x + 2, y + 2, 14);
          T(x + 22, y + 13, r.label, F(700, 11.5), "#eaf2ff");
          T(x + cw - 2, y + 13, String(r.n), F(700, 11.5), "#eaf2ff", "right");
          const sub = r.key === "coins" ? `${r.units} unit${r.units === 1 ? "" : "s"}` : r.key === "rp" ? "on top" : "";
          if (sub) {
            ctx.font = F(700, 11.5);
            T(x + cw - 8 - ctx.measureText(String(r.n)).width, y + 13, sub, F(500, 10), "#7f93bd", "right");
          }
        },
      });
    if (extras.length) {
      gathered.push({ h: 8, draw: (x, y, cw) => ((ctx.fillStyle = "rgba(160,190,255,.25)"), ctx.fillRect(x, y + 3, cw, 1)) });
      for (const [k, v] of extras)
        gathered.push({
          h: 16,
          draw: (x, y, cw) => {
            T(x, y + 11, k, F(500, 11), "#c9d8f6");
            T(x + cw, y + 11, v, F(700, 11), "#eaf2ff", "right");
          },
        });
    }

    ctx.font = F(500, 10.5);
    const notes = [
      "Gathered goods count toward the trail bonus: berries, herbs, ore, wood, Poké Balls and 1 per 10 coins (research is paid on top).",
      `Retreat keeps everything you gathered; if the team runs out of energy you keep ${keep}%.`,
      "What you carry in is charged when the trip ends, only for what you used (the field kit is free).",
      "A gathered site may also turn up an evolution item: the report lists it when you are home.",
    ].flatMap((n) => wrap(ctx, n, pw - 20));
    const sum = (a) => a.reduce((t, l) => t + l.h, 0);
    const bodyH = two ? Math.max(sum(carried), sum(gathered)) : sum(carried) + 12 + sum(gathered);
    const head = 34;
    let notesH = notes.length * 13 + 12;
    const room = h - 2 * (M + 4) - sa.top - sa.bottom;
    if (head + bodyH + 16 + notesH > room) notesH = 0;
    const ph = head + bodyH + 12 + notesH;

    // where: beside the Pocket button on a desktop; centred on a phone (it covers the thumb buttons only while it is open)
    const px = !compact && two ? w - M - sa.right - pw : Math.round((w - pw) / 2 + (sa.left - sa.right) / 2),
      py = !compact && two ? Math.max(M + sa.top, Math.min(btn.y - 8, h - sa.bottom - 108) - ph) : Math.max(M + sa.top + 4, Math.round((h - ph) / 2));
    rr(ctx, px, py, pw, ph, 10);
    ctx.fillStyle = "rgb(8,14,30)"; // opaque: the world under it must not show through the text
    ctx.fill();
    panel(ctx, px, py, pw, ph, "rgba(255,210,63,.65)");
    zn(px, py, pw, ph);
    addBtn(px, py, pw, ph, () => {}, 0); // the panel takes the taps on it (the rows and the close button, registered after, win)
    T(px + 12, py + 22, "POCKET", F(700, 13), "#ffffff");
    drawBag(ctx, px + 12 + ctx.measureText("POCKET").width + 8, py + 8, 18);
    const cx = px + pw - 30;
    rr(ctx, cx, py + 6, 24, 24, 6);
    ctx.fillStyle = "rgba(255,255,255,.1)";
    ctx.fill();
    T(cx + 12, py + 23, "×", F(700, 16), "#eaf2ff", "center");
    addBtn(cx, py + 6, 24, 24, o.close, 8);
    const run = (list, x, y, cw) => {
      for (const l of list) {
        l.draw(x, y, cw);
        y += l.h;
      }
      return y;
    };
    const gx = px + (two ? 20 + colW : 10);
    run(carried, px + 10, py + head, colW);
    if (two) {
      ctx.fillStyle = "rgba(160,190,255,.25)";
      ctx.fillRect(px + 10 + colW + 5, py + head, 1, bodyH);
    } else {
      const y = py + head + sum(carried) + 5;
      ctx.fillStyle = "rgba(160,190,255,.25)";
      ctx.fillRect(px + 10, y, colW, 1);
    }
    run(gathered, gx, two ? py + head : py + head + sum(carried) + 12, colW);
    if (notesH) {
      const y0 = py + head + bodyH + 8;
      ctx.fillStyle = "rgba(160,190,255,.25)";
      ctx.fillRect(px + 10, y0 - 3, pw - 20, 1);
      notes.forEach((ln, i) => T(px + 10, y0 + 11 + i * 13, ln, F(500, 10.5), "#8da2cc"));
    }
    return ph;
  }

  function fit(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 4 && ctx.measureText(text + "…").width > maxW)
      text = text.slice(0, -1);
    return text + "…";
  }
  function wrap(ctx, text, maxW) {
    const words = text.split(" "),
      lines = [];
    let cur = "";
    for (const wd of words) {
      const t = cur ? cur + " " + wd : wd;
      if (ctx.measureText(t).width > maxW && cur) {
        lines.push(cur);
        cur = wd;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawSprintButton(ctx, sess, x, y, s) {
    zn(x, y, s, s);
    const on = sess.sprintOn;
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, s / 2, 0, 6.2832);
    ctx.fillStyle = on ? "rgba(255,210,63,.9)" : "rgba(10,18,38,.78)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = on ? "#a55f00" : "rgba(160,190,255,.6)";
    ctx.stroke();
    ctx.fillStyle = on ? "#2a1a00" : "#eaf2ff";
    ctx.font = F(700, 12);
    ctx.textAlign = "center";
    ctx.fillText("SPRINT", x + s / 2, y + s / 2 + 1);
    ctx.font = F(600, 10);
    ctx.fillText(on ? "ON" : "Shift", x + s / 2, y + s / 2 + 14);
    ctx.textAlign = "left";
    addBtn(x, y, s, s, () => press("sprintToggle"), 6);
  }

  function drawAbilityButton(ctx, sess, i, x, y, s, round) {
    zn(x, y, s, s);
    const m = sess.members[i],
      def = G.Explore.Abilities.defOf(m);
    if (!def) return;
    const rdy = G.Explore.Abilities.ready(sess, i),
      cd = m.cd > 0 ? m.cd / G.Explore.Abilities.cooldownOf(m) : 0;
    const col = ROLE_COLOR[m.role];
    if (round) {
      ctx.beginPath();
      ctx.arc(x + s / 2, y + s / 2, s / 2, 0, 6.2832);
    } else rr(ctx, x, y, s, s - 4, 8);
    ctx.fillStyle = rdy.ok ? "rgba(10,18,38,.88)" : "rgba(10,18,38,.6)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = rdy.ok ? col : "rgba(160,190,255,.3)";
    ctx.stroke();
    // cooldown sweep
    if (cd > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + s / 2, y + s / 2);
      ctx.arc(
        x + s / 2,
        y + s / 2,
        s / 2,
        -Math.PI / 2,
        -Math.PI / 2 + 6.2832 * cd,
      );
      ctx.closePath();
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.fill();
      ctx.restore();
    }
    ctx.textAlign = "center";
    // With the hand-made ability icon: the picture on top, the name smaller below it, the key at the foot.
    const ab = pic(ctx, "icons", "ab-" + def.id, x + s / 2 - (round ? 14 : 10), y + (round ? 5 : 3), round ? 28 : 20);
    if (ab && !rdy.ok) {
      ctx.fillStyle = "rgba(10,18,38,.45)";
      ctx.fillRect(x + s / 2 - (round ? 14 : 10), y + (round ? 5 : 3), round ? 28 : 20, round ? 28 : 20);
    }
    ctx.fillStyle = rdy.ok ? col : "#8a97b5";
    ctx.font = F(700, ab ? 10 : round ? 13 : 12);
    const nm = def.name.split(" ")[0];
    ctx.fillText(nm, x + s / 2, ab ? y + (round ? s - 15 : 34) : y + s / 2 + (round ? 1 : 2));
    ctx.fillStyle = "#ffd23f";
    ctx.font = F(700, ab ? 10 : 11);
    ctx.fillText(String(i + 1), x + s / 2, ab ? y + (round ? s - 4 : 43) : y + s / 2 + 15);
    if (cd > 0) {
      ctx.fillStyle = "#fff";
      ctx.font = F(700, 11);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,.8)";
      const ty = ab ? y + (round ? 24 : 17) : y + (round ? 14 : 12),
        txt = Math.ceil(m.cd) + "s";
      if (ab) ctx.strokeText(txt, x + s / 2, ty);
      ctx.fillText(txt, x + s / 2, ty);
    }
    ctx.textAlign = "left";
    addBtn(x, y, s, round ? s : s - 4, () => press("ability", i), 3);
  }

  return { draw, drawWorldLabels, typeIcon, panel, pill, safeArea };
})();
