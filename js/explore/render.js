/* ============ explore/render.js — draws the expedition: terrain, sprites, fog, weather ============
 * Reuses the PokéSurvivor engine: G.Tiles.paintChunk / propSprite paint the ground and the scenery of
 * the generated map (chunks are baked lazily, only the visible ones plus one ahead), G.Camera follows
 * the leader, G.Sprites.Animator plays the Pokemon, G.FX does the effects. Everything specific to the
 * expedition (obstacles, hazard overlays, camps, gates, fog of war, minimap, HUD) is drawn here and in
 * hud.js. Pure drawing: it never changes the run (it only consumes the session's fx queue).
 *
 * Draw order: ground -> water sparkle -> hazard overlays -> flat obstacles -> awareness cones ->
 * Y-sorted things (props, sites, camps, gates, Pokemon) -> effects -> fog -> weather -> labels -> HUD.
 */
G.Explore = G.Explore || {};
G.Explore.Render = (() => {
  const C = G.Explore.Config,
    MG = G.Explore.MapGen;
  const TS = C.TS,
    N = 16,
    CW = N * TS;
  const PX = (G.Sprites && G.Sprites.PX) || 2;
  const H = (x, y, s) => G.U.hash(x, y, s);
  const KIND = ["floor", "wall", "liquid"];
  const states = new WeakMap();

  // ---------------- hand-made art (optional: config.js setArt) ----------------

  /**
   * Draws a picture of the art source with its bottom centre on (x, y) at its own size; false (and nothing drawn) when the
   * page has no art for it, and the caller draws its code-drawn version. The pictures are small pre-reduced canvases, so
   * this is one drawImage per thing.
   */
  function blit(ctx, a, x, y) {
    ctx.drawImage(a.img, Math.round(x - (a.w * PX) / 2 + a.dx), Math.round(y - a.h * PX + a.dy), a.w * PX, a.h * PX);
  }
  function drawArt(ctx, group, id, x, y) {
    const a = C.art(group, id);
    if (a) blit(ctx, a, x, y);
    return !!a;
  }
  // Scenery of the walk -> the pack's props (variants -a, -b, -c come from the tile). Grass has no art in the pack.
  const SCENERY = {
    tree: { tree: "tree-oak", crystal: "rock-crystal", dead: "tree-dead", palm: "tree-palm", cactus: "tree-cactus", mangrove: "tree-mangrove", pine: "tree-pine" },
    rock: "rock-large",
  };
  // Where the walk's biome has a better-fitting prop in the pack: the forest's trees are pines, the cave's rocks are stalagmites.
  const SCENERY_BY_BIOME = { forest: { tree: "tree-pine" }, cave: { rock: "stalagmite" } };
  let sceneBiome = ""; // the walk's biome being drawn (set by draw)
  function sceneryId(p, bi, biome = sceneBiome) {
    const own = SCENERY_BY_BIOME[biome] || {};
    const base = p.type === "tree" ? own.tree || SCENERY.tree[G.Tiles.BIOMES[bi].prop] || "tree-oak" : p.type === "rock" ? own.rock || SCENERY.rock : null;
    return base && base + "-" + "abc"[Math.min(2, Math.floor(H(p.tx, p.ty, 17) * 3))];
  }
  const TEMPER_COLOR = {
    timid: "#7fd8ff",
    curious: "#ffe27a",
    aggressive: "#ff6b5e",
    territorial: "#ff9a3d",
    calm: "#9be08a",
  };
  const STATE_TEXT = {
    chase: "Chasing!",
    warn: "Warning!",
    flee: "Running away",
    approach: "Curious",
    sniff: "Sniffing",
    lure: "Hungry",
    eat: "Eating",
    retreat: "Backing off",
  };

  function stateOf(sess) {
    let rs = states.get(sess);
    if (rs) return rs;
    const B = C.BIOMES[sess.biome];
    rs = {
      chunks: new Map(),
      anims: new Map(),
      prev: new Map(),
      w: 0,
      h: 0,
      dpr: 1,
      lastT: sess.viewT,
      camInit: false,
      tileIdx:
        B.tile.index != null
          ? B.tile.index
          : B.tile.park != null
            ? G.Tiles.PARK[B.tile.park] // a park-only palette (tiles.js PARK)
            : G.Tiles.arenaBiome(B.tile.arena),
      propGrid: new Map(),
      fog: null,
      mini: { cv: null, rev: -1 },
      parts: [],
      flash: 0,
      warns: [],
      labels: [],
      badges: [],
      retreatArmed: 0,
      showObj: true,
    };
    for (const p of sess.map.props)
      rs.propGrid.set(p.ty * sess.map.w + p.tx, p);
    states.set(sess, rs);
    if (G.Explore.Markers) G.Explore.Markers.prime(); // the marker pictures start loading now, not when they first show
    return rs;
  }

  // ---------------- ground ----------------

  function chunkImage(rs, sess, cx, cy) {
    const k = cx + "," + cy;
    let img = rs.chunks.get(k);
    if (img) return img;
    const mp = sess.map,
      at = (tx, ty) => KIND[MG.terrainAt(mp, tx, ty)];
    const S = 6 * G.Tiles.T;
    img = G.Tiles.paintChunk(
      cx,
      cy,
      N,
      at,
      (gx, gy) => MG.fbm(gx / S, gy / S, mp.seed + 303),
      rs.tileIdx,
      mp.seed,
    );
    if (rs.chunks.size > 64) rs.chunks.delete(rs.chunks.keys().next().value);
    rs.chunks.set(k, img);
    return img;
  }

  function drawGround(ctx, cam, rs, sess) {
    ctx.imageSmoothingEnabled = false;
    const x0 = Math.floor(cam.left() / CW),
      x1 = Math.floor((cam.left() + cam.w) / CW);
    const y0 = Math.floor(cam.top() / CW),
      y1 = Math.floor((cam.top() + cam.h) / CW);
    for (let cy = y0; cy <= y1; cy++)
      for (let cx = x0; cx <= x1; cx++)
        ctx.drawImage(
          chunkImage(rs, sess, cx, cy),
          cx * CW,
          cy * CW,
          CW + 1,
          CW + 1,
        );
    // Bake one neighbouring chunk per frame so walking never hitches on a fresh one.
    for (let cy = y0 - 1; cy <= y1 + 1; cy++)
      for (let cx = x0 - 1; cx <= x1 + 1; cx++) {
        if (rs.chunks.has(cx + "," + cy)) continue;
        if (cx < -1 || cy < -1 || cx > 6 || cy > 6) continue;
        chunkImage(rs, sess, cx, cy);
        return;
      }
  }

  const tileRange = (cam, pad = 1) => ({
    x0: Math.floor(cam.left() / TS) - pad,
    x1: Math.floor((cam.left() + cam.w) / TS) + pad,
    y0: Math.floor(cam.top() / TS) - pad,
    y1: Math.floor((cam.top() + cam.h) / TS) + pad,
  });

  /** Foam sparkles on shallow water. */
  function drawWater(ctx, cam, sess, t) {
    const B = G.Tiles.BIOMES[states.get(sess).tileIdx],
      mp = sess.map,
      r = tileRange(cam);
    ctx.fillStyle = B.foam;
    for (let ty = r.y0; ty <= r.y1; ty++)
      for (let tx = r.x0; tx <= r.x1; tx++) {
        if (MG.terrainAt(mp, tx, ty) !== MG.LIQUID) continue;
        const ph = H(tx, ty, 77) * 6.28,
          k = (Math.sin(t * 1.6 + ph) + 1) / 2;
        ctx.globalAlpha = k * 0.7;
        ctx.fillRect(
          tx * TS +
            (Math.floor(H(tx, ty, 78) * 12) + 2) * PX +
            Math.round(k * 2) * PX,
          ty * TS + (Math.floor(H(tx, ty, 79) * 12) + 2) * PX,
          PX * 3,
          PX,
        );
      }
    ctx.globalAlpha = 1;
  }

  /** Rock far from any floor is darkened so the walkable area stands out (and the walls read as depth). */
  function drawDeepWalls(ctx, cam, sess) {
    const mp = sess.map,
      r = tileRange(cam);
    const wall = (x, y) => MG.terrainAt(mp, x, y) === MG.WALL;
    ctx.fillStyle = "rgba(2,6,16,.5)";
    for (let ty = r.y0; ty <= r.y1; ty++) {
      let run = -1; // runs of deep tiles are filled in one piece, so no seams show
      for (let tx = r.x0; tx <= r.x1 + 1; tx++) {
        let deep = tx <= r.x1;
        for (let j = -1; j <= 1 && deep; j++) for (let i = -1; i <= 1; i++) if (!wall(tx + i, ty + j)) deep = false;
        if (deep && run < 0) run = tx;
        else if (!deep && run >= 0) {
          ctx.fillRect(run * TS, ty * TS, (tx - run) * TS, TS);
          run = -1;
        }
      }
    }
  }

  // ---------------- hazard zones ----------------
  // Each patch is drawn as ground, not as a tinted square: the hand-made strip `haz-<kind>` (4 frames of 16 x 16 in a row, groups fx, then tiles) when
  // it was delivered, else the code-drawn tile of hazard-art.js (an organic blob with an outline, tones and a motif, joined to its neighbours)
  // baked once into a small canvas. The small animated specks (bubbles, sparks, foam...) are drawn over either every frame.
  const hazTiles = new Map(); // "kind|tx,ty|mask" -> canvas (the baked tile; a function of the world tile only, so one cache serves every map)
  function hazardTile(kind, tx, ty, mask) {
    const key = kind + "|" + tx + "," + ty + "|" + mask;
    let c = hazTiles.get(key);
    if (c) return c;
    if (!G.Explore.HazardArt || typeof document === "undefined") return null;
    const b = G.Explore.HazardArt.bake(kind, tx, ty, mask);
    c = document.createElement("canvas");
    c.width = b.w;
    c.height = b.h;
    const cx = c.getContext("2d");
    if (!cx || !cx.createImageData) return null;
    const im = cx.createImageData(b.w, b.h);
    im.data.set(b.data);
    cx.putImageData(im, 0, 0);
    if (hazTiles.size > 4000) hazTiles.clear();
    hazTiles.set(key, c);
    return c;
  }
  /** The ground of one hazard tile: the delivered strip (a frame of it), else the baked code-drawn tile. Never a flat fill. */
  function drawHazardGround(ctx, mp, kind, k, tx, ty, t) {
    const x = tx * TS,
      y = ty * TS;
    const strip = C.art("fx", "haz-" + kind) || C.art("tiles", "haz-" + kind);
    if (strip && strip.img) {
      const fw = Math.floor(strip.img.width / 4),
        f = Math.floor(t * 5) % 4;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(strip.img, f * fw, 0, fw, strip.img.height, x, y, TS, TS);
      return;
    }
    const at = (dx, dy) => {
      const nx = tx + dx,
        ny = ty + dy;
      return nx >= 0 && ny >= 0 && nx < mp.w && ny < mp.h && mp.haz[ny * mp.w + nx] === k;
    };
    const mask = G.Explore.HazardArt ? G.Explore.HazardArt.maskOf(at) : 0;
    const tile = hazardTile(kind, tx, ty, mask);
    if (tile) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tile, x, y, TS, TS);
    }
  }

  function drawHazards(ctx, cam, sess, t) {
    const mp = sess.map,
      r = tileRange(cam);
    for (let ty = r.y0; ty <= r.y1; ty++)
      for (let tx = r.x0; tx <= r.x1; tx++) {
        if (tx < 0 || ty < 0 || tx >= mp.w || ty >= mp.h) continue;
        const k = mp.haz[ty * mp.w + tx];
        if (!k) continue;
        const kind = mp.hazKinds[k - 1],
          x = tx * TS,
          y = ty * TS,
          h = H(tx, ty, 99),
          ph = h * 6.28;
        drawHazardGround(ctx, mp, kind, k, tx, ty, t);
        // the animated specks (small, inside the tile: the baked ground already has the colour)
        if (kind === "poison_marsh") {
          const b = (Math.sin(t * 2 + ph) + 1) / 2;
          ctx.fillStyle = "rgba(240,200,255," + (0.25 + b * 0.5) + ")";
          ctx.fillRect(x + 8 + Math.floor(h * 12), y + 20 - Math.round(b * 8), 2, 2);
          ctx.fillStyle = "rgba(240,200,255," + (0.15 + (1 - b) * 0.4) + ")";
          ctx.fillRect(x + 22 - Math.floor(h * 10), y + 12 + Math.round(b * 4), 2, 2);
        } else if (kind === "lava_edge") {
          ctx.fillStyle = "rgba(255,210,90," + (0.2 + 0.45 * Math.sin(t * 3 + ph) ** 2) + ")";
          ctx.fillRect(x + 6 + Math.floor(h * 8), y + 10, 6, 2);
          ctx.fillRect(x + 14, y + 10, 2, 8);
          ctx.fillRect(x + 12 + Math.floor(h * 8), y + 20, 4, 2);
        } else if (kind === "thorns") {
          // the thorns sway: a few dark tips lean one pixel to and fro
          const sw = Math.round(Math.sin(t * 2 + ph));
          ctx.fillStyle = "#2a160c";
          for (let i = 0; i < 3; i++) ctx.fillRect(x + 6 + i * 9 + sw, y + 10 + i * 3, 2, 4);
        } else if (kind === "cold_wind") {
          ctx.fillStyle = "rgba(255,255,255,.6)";
          const sx = (t * 40 + h * 40) % 40;
          ctx.fillRect(x + Math.max(2, Math.min(TS - 14, sx - 6)), y + 8 + Math.floor(h * 10), 12, 2);
          ctx.fillRect(x + Math.max(2, Math.min(TS - 10, ((sx + 18) % 40) - 6)), y + 22, 8, 2);
        } else if (kind === "static_field") {
          // charged ground: short blue-white sparks that flicker
          if (Math.sin(t * 9 + ph) > 0.2) {
            ctx.fillStyle = "rgba(255,255,255,.9)";
            const sx = x + 6 + Math.floor(h * 16);
            ctx.fillRect(sx, y + 8, 2, 6);
            ctx.fillRect(sx + 2, y + 12, 2, 6);
            ctx.fillRect(sx, y + 16, 2, 5);
          }
        } else if (kind === "hot_sand") {
          // scorching sand: ember specks and a shimmering heat line
          ctx.fillStyle = "rgba(255,226,140," + (0.25 + 0.35 * Math.sin(t * 2.4 + ph) ** 2) + ")";
          ctx.fillRect(x + 4 + Math.floor(h * 14), y + 10 + Math.round(Math.sin(t * 3 + ph) * 3), 12, 2);
          ctx.fillStyle = "rgba(120,60,20,.5)";
          ctx.fillRect(x + 8 + Math.floor(h * 12), y + 4 + Math.floor(h * 20), 3, 3);
        } else if (kind === "thin_air") {
          // thin mountain air: slow drifting wisps
          ctx.fillStyle = "rgba(255,255,255,.5)";
          const sx = (t * 18 + h * 40) % 40;
          ctx.fillRect(x + Math.max(2, Math.min(TS - 16, sx - 8)), y + 6 + Math.floor(h * 8), 14, 2);
          ctx.fillRect(x + Math.max(2, Math.min(TS - 12, ((sx + 20) % 40) - 8)), y + 20, 10, 2);
        } else if (kind === "surf") {
          // crashing surf: a white foam line that rolls in and out
          const b = (Math.sin(t * 2.2 + ph) + 1) / 2;
          ctx.fillStyle = "rgba(255,255,255," + (0.35 + b * 0.45) + ")";
          ctx.fillRect(x + 4, y + 6 + Math.round(b * 14), TS - 8, 2);
          ctx.fillRect(x + 8 + Math.floor(h * 8), y + 24 - Math.round(b * 6), 8, 2);
        }
      }
  }

  // ---------------- landmarks ----------------
  // The landmark of each biome (config.js BIOMES `lm`). The first four keep the generic altar; the six of step 2 have a code-drawn
  // look of their own (art ids lm-<id> and lm-<id>-done, docs/ART_PROMPTS.md 12.2 and 13). Hand-made art replaces any of them.
  // `r(ax, ay, w, h, colour)` paints a rectangle in ART pixels around the bottom centre (negative ay is up); `glow` is a 0..1 pulse
  // that only runs once the survey is done.
  const LM_LOOK = {
    pylon: (r, done, glow) => {
      r(-10, -2, 20, 2, "#3b4256");
      r(-9, -3, 18, 1, "#7d8aa8");
      for (let i = 0; i < 40; i++) {
        const hw = Math.round(8 - i * 0.14);
        r(-hw, -3 - i, 2, 1, "#566078");
        r(hw - 1, -3 - i, 2, 1, "#566078");
        if (i % 9 === 8) r(-hw, -3 - i, hw * 2 + 1, 1, "#3b4256");
        else if (i % 9 < 8) {
          const d = Math.round(((i % 9) / 8) * (hw * 2 - 2));
          r(-hw + 1 + d, -3 - i, 1, 1, "#7d8aa8");
        }
      }
      r(-11, -45, 22, 2, "#7d8aa8");
      for (const x of [-9, -1, 7]) {
        r(x, -49, 2, 4, done ? "#ffd23f" : "#4fb4ff");
        r(x, -50, 2, 1, "#ffffff");
      }
      if (done) {
        r(-8, -52 - Math.round(glow * 3), 1, 3, "#fff3b0");
        r(7, -52 - Math.round((1 - glow) * 3), 1, 3, "#fff3b0");
      }
    },
    obelisk: (r, done, glow) => {
      r(-9, -3, 18, 3, "#8fa8c0");
      r(-9, -3, 18, 1, "#e6f4ff");
      for (let i = 0; i < 40; i++) {
        const hw = Math.round(6 - i * 0.07);
        r(-hw, -3 - i, hw, 1, "#e6f4ff");
        r(0, -3 - i, hw, 1, "#9fd8ff");
        r(hw - 1, -3 - i, 1, 1, "#5b83d6");
      }
      for (let i = 0; i < 6; i++) {
        r(-3 + i, -43 - i, 6 - i * 2 > 0 ? 6 - i * 2 : 1, 1, i < 3 ? "#ffffff" : "#9fd8ff");
      }
      for (const y of [-14, -24, -33]) r(-2, y, 4, 2, done ? "#ffffff" : "#5b83d6"); // the carved rings
      if (done) r(-7, -46 - Math.round(glow * 2), 14, 1, "rgba(200,240,255,.7)");
    },
    sky_cairn: (r, done, glow) => {
      r(-12, -2, 24, 2, "#5a5f73");
      let y = -2,
        w = 22;
      for (const c of ["#8e939c", "#a8aeb8", "#8e939c", "#bcc2cc", "#a8aeb8"]) {
        r(-w / 2, y - 6, w, 6, c);
        r(-w / 2, y - 6, w, 1, "#e6ecf4");
        r(-w / 2 + w - 3, y - 5, 3, 5, "#6d727c");
        y -= 6;
        w -= 3;
      }
      r(0, y - 24, 1, 24, "#4d3a2c");
      r(1, y - 24, 10, 6, done ? "#ffd23f" : "#ff5f6d");
      r(1, y - 24, 10, 1, "#ffffff");
      if (done) r(-1, y - 30 - Math.round(glow * 4), 3, 5, "rgba(255,255,255,.65)");
    },
    tide_arch: (r, done, glow) => {
      r(-14, -3, 28, 3, "#2fa6e0");
      r(-12, -2, 24, 1, "#ffffff");
      r(-12, -34, 8, 32, "#a48c72");
      r(4, -30, 8, 28, "#a48c72");
      r(-12, -34, 3, 32, "#c8b496");
      for (let i = 0; i < 24; i++) {
        const h = Math.round(Math.sqrt(1 - ((i - 12) / 12) ** 2) * 10);
        r(-12 + i, -34 - h, 1, h + 1, i < 9 ? "#c8b496" : "#8a7258");
      }
      r(-7, -30, 16, 2, "#a48c72");
      r(-6, -3, 14, 1, done ? "#e6fbff" : "#9fd8ff");
      if (done) {
        r(-10, -5 - Math.round(glow * 2), 20, 1, "rgba(255,255,255,.75)");
        r(-3, -26 + Math.round(glow * 2), 6, 6, "rgba(160,235,255,.55)");
      }
    },
    sun_ruin: (r, done, glow) => {
      r(-14, -2, 28, 2, "#a2623b");
      for (const [x, h] of [[-12, 30], [-1, 38], [9, 22]]) {
        r(x, -h - 2, 5, h, "#d6b27a");
        r(x, -h - 2, 2, h, "#ecd29c");
        r(x - 1, -h - 3, 7, 2, "#a2623b");
        for (let k = 8; k < h; k += 8) r(x, -k - 2, 5, 1, "#a2623b");
      }
      r(-9, -33, 8, 6, "#d6b27a"); // a fallen lintel
      r(-7, -36, 9, 8, done ? "#ffd23f" : "#c4a04e"); // the sun disc
      r(-5, -38, 5, 2, done ? "#fff3b0" : "#d6b27a");
      if (done) r(-9, -40 - Math.round(glow * 3), 13, 1, "rgba(255,230,140,.8)");
    },
  };
  /** Draws the landmark `id` of biome `B` with its bottom centre on (x, y): hand-made art, else its code-drawn look, else the altar. */
  function drawLandmark(ctx, B, x, y, done, t, bi) {
    const id = B.lm || String(B.landmark || "").toLowerCase().replace(/[^a-z]+/g, "_"),
      hand = C.art("props", "lm-" + id + (done ? "-done" : ""));
    const look = LM_LOOK[id];
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath();
    ctx.ellipse(x, y, look ? 22 : 14, look ? 7 : 5, 0, 0, 6.2832);
    ctx.fill();
    if (hand) return blit(ctx, hand, x, y + 4);
    if (look) {
      const glow = (Math.sin(t * 3) + 1) / 2;
      return look(
        (ax, ay, w, h, col) => {
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(x + ax * PX), Math.round(y + ay * PX), w * PX, h * PX);
        },
        done,
        glow,
      );
    }
    if (id === "heart_mangrove") {
      // The great mangrove: the biome's own tree, half as big again, with lantern-fireflies once the survey is done.
      const tree = G.Tiles.propSprite(bi, "tree", 0),
        k = 1.5,
        w = tree.width * PX * k,
        h = tree.height * PX * k;
      ctx.drawImage(tree, Math.round(x - w / 2), Math.round(y - h + 4), w, h);
      if (done)
        for (let i = 0; i < 6; i++) {
          const a = t * 0.8 + i * 1.05;
          ctx.fillStyle = "rgba(255,244,160," + (0.55 + 0.4 * Math.sin(t * 4 + i)) + ")";
          ctx.fillRect(Math.round(x + Math.cos(a) * 30), Math.round(y - 50 + Math.sin(a * 1.3) * 26), 4, 4);
        }
      return;
    }
    const img = G.Tiles.propSprite(bi, "altar", done ? 1 : 3);
    ctx.drawImage(img, Math.round(x - (img.width * PX) / 2), Math.round(y - img.height * PX + 2), img.width * PX, img.height * PX);
  }

  // ---------------- obstacles ----------------

  const FILL = { gap: "#07040d", deepwater: "#143f78" }; // the colour under the art of the flat, whole-tile obstacles
  /** One tile of an obstacle. Open obstacles leave a faint trace so the route reads as open. */
  function drawObstacleTile(ctx, kind, tx, ty, t, open, bi) {
    const x = tx * TS,
      y = ty * TS,
      h = H(tx, ty, 5);
    // Hand-made art: one 16x16 picture per state. A chasm or deep water is a whole-tile fill, so its code-drawn colour stays
    // under the picture (the tile art has a small margin: no seams between neighbouring tiles).
    const art = C.art("tiles", kind + (open ? "-open" : "-closed"));
    if (art) {
      if (!open && FILL[kind]) {
        ctx.fillStyle = FILL[kind];
        ctx.fillRect(x, y, TS, TS);
      }
      blit(ctx, art, x + TS / 2, y + TS);
      return;
    }
    if (open) {
      if (kind === "gap" || kind === "deepwater") {
        ctx.fillStyle =
          kind === "gap" ? "rgba(150,110,60,.75)" : "rgba(205,236,255,.55)";
        ctx.fillRect(x, y + 4, TS, TS - 8);
        ctx.fillStyle = "rgba(0,0,0,.25)";
        for (let i = 1; i < 4; i++)
          ctx.fillRect(x + i * 8 - 1, y + 4, 1, TS - 8);
      } else if (kind === "gate") {
        ctx.fillStyle = "#5fe08a";
        ctx.fillRect(x + 14, y + 12, 4, 4);
      } else {
        ctx.fillStyle = "rgba(60,45,30,.5)";
        ctx.fillRect(x + 6 + h * 10, y + 20, 5, 3);
        ctx.fillRect(x + 18, y + 14 + h * 8, 4, 3);
      }
      return;
    }
    switch (kind) {
      case "bramble": {
        ctx.fillStyle = "#24170d";
        ctx.fillRect(x + 1, y + 5, TS - 2, TS - 8);
        ctx.strokeStyle = "#6b4528";
        ctx.lineWidth = 3;
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.moveTo(x + 2 + k * 8, y + TS - 3);
          ctx.lineTo(x + 6 + k * 7 + h * 4, y + 16);
          ctx.lineTo(x + 2 + k * 8 + h * 6, y + 6);
          ctx.stroke();
        }
        ctx.fillStyle = "#d8c8a0";
        for (let k = 0; k < 5; k++)
          ctx.fillRect(x + 3 + k * 6, y + 8 + ((k * 7 + h * 9) % 14), 3, 3);
        ctx.fillStyle = "#3f8a3a";
        ctx.fillRect(x + 8 + h * 6, y + 14, 4, 3);
        break;
      }
      case "vines": {
        ctx.fillStyle = "#17341b";
        ctx.fillRect(x + 1, y + 2, TS - 2, TS - 4);
        for (let i = 0; i < 6; i++) {
          const sx = x + 3 + i * 5 + Math.sin(t * 1.5 + i + h * 6) * 1.5;
          ctx.fillStyle = i % 2 ? "#2f7a35" : "#47a244";
          ctx.fillRect(Math.round(sx), y + 2, 3, TS - 4);
          ctx.fillStyle = "#8fe08a";
          ctx.fillRect(
            Math.round(sx) - 1,
            y + 6 + ((i * 9 + h * 11) % 18),
            5,
            3,
          );
        }
        break;
      }
      case "boulder": {
        const img = G.Tiles.propSprite(bi, "rock", 0),
          w = img.width * PX,
          hh = img.height * PX;
        ctx.drawImage(
          img,
          Math.round(x + TS / 2 - w / 2),
          Math.round(y + TS - hh + 3),
          w,
          hh,
        );
        break;
      }
      case "block": {
        ctx.fillStyle = "#6a7080";
        ctx.fillRect(x + 2, y + 6, TS - 4, TS - 8);
        ctx.fillStyle = "#a9afbf";
        ctx.fillRect(x + 2, y + 2, TS - 4, 6);
        ctx.fillStyle = "#3a3f4d";
        ctx.fillRect(x + 2, y + TS - 4, TS - 4, 2);
        ctx.strokeStyle = "#d58cff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + TS / 2, y + 19, 5, 0, 6.2832);
        ctx.stroke();
        ctx.fillStyle = "#d58cff";
        ctx.fillRect(x + TS / 2 - 1, y + 17, 2, 2);
        break;
      }
      case "dirtwall": {
        ctx.fillStyle = "#6b4a2a";
        ctx.fillRect(x, y + 2, TS, TS - 2);
        ctx.fillStyle = "#8a6238";
        ctx.fillRect(x, y + 2, TS, 6);
        ctx.fillStyle = "#3d2814";
        for (let k = 0; k < 7; k++)
          ctx.fillRect(
            x + ((k * 11 + h * 20) % 28),
            y + 10 + ((k * 7) % 18),
            3,
            2,
          );
        ctx.fillRect(x + 12, y + 8, 2, 14);
        ctx.fillRect(x + 14, y + 20, 8, 2);
        break;
      }
      case "gap": {
        ctx.fillStyle = "#07040d";
        ctx.fillRect(x, y, TS, TS);
        ctx.fillStyle = "#2a1c46";
        ctx.fillRect(x, y, TS, 3);
        for (let k = 0; k < 5; k++)
          ctx.fillRect(x + ((k * 9 + h * 14) % 28), y + 8 + k * 4, 4, 2);
        break;
      }
      case "deepwater": {
        ctx.fillStyle = "#143f78";
        ctx.fillRect(x, y, TS, TS);
        ctx.fillStyle = "#1d5aa6";
        const o = Math.sin(t * 2 + h * 6) * 3;
        ctx.fillRect(x + 4 + o, y + 8, 10, 2);
        ctx.fillRect(x + 16 - o, y + 20, 10, 2);
        ctx.fillStyle = "#0b2a55";
        ctx.fillRect(x, y + TS - 3, TS, 3);
        break;
      }
      case "gate": {
        ctx.fillStyle = "#3a3f4c";
        ctx.fillRect(x + 2, y + 4, TS - 4, TS - 6);
        ctx.fillStyle = "#aab6c8";
        for (let k = 0; k < 5; k++)
          ctx.fillRect(x + 4 + k * 5, y + 6, 3, TS - 10);
        ctx.fillStyle = Math.sin(t * 8 + h * 9) > 0 ? "#ffd23f" : "#8a6a10";
        ctx.beginPath();
        ctx.moveTo(x + 17, y + 8);
        ctx.lineTo(x + 11, y + 17);
        ctx.lineTo(x + 16, y + 17);
        ctx.lineTo(x + 13, y + 26);
        ctx.lineTo(x + 21, y + 14);
        ctx.lineTo(x + 16, y + 14);
        ctx.closePath();
        ctx.fill();
        break;
      }
    }
  }

  // ---------------- things that stand on the ground ----------------

  const bush = (ctx, x, y, fruit, taken) => {
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.ellipse(x, y, 14, 5, 0, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = taken ? "#3a5a2c" : "#2f7a35";
    for (const [dx, dy, r] of [
      [-8, -8, 9],
      [8, -8, 9],
      [0, -14, 10],
    ]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.fillStyle = taken ? "#4a6a38" : "#58b04a";
    ctx.fillRect(x - 6, y - 20, 6, 4);
    if (!taken) {
      ctx.fillStyle = fruit;
      for (const [dx, dy] of [
        [-9, -8],
        [6, -6],
        [-1, -15],
        [10, -12],
      ])
        ctx.fillRect(x + dx, y + dy, 4, 4);
    }
  };

  function drawSite(ctx, s, taken, t, bi) {
    const x = (s.tx + 0.5) * TS,
      y = (s.ty + 1) * TS - 4;
    // props/site-<kind>-<state>: ripe/picked, full/mined, full/gathered, closed/open
    const done = { berries: ["ripe", "picked"], herbs: ["ripe", "picked"], ore: ["full", "mined"], wood: ["full", "gathered"], cache: ["closed", "open"] }[s.kind];
    if (done && drawArt(ctx, "props", `site-${s.kind}-${done[taken ? 1 : 0]}`, x, y)) return;
    ctx.save();
    if (s.kind === "berries") bush(ctx, x, y, "#ff5f6d", taken);
    else if (s.kind === "herbs") {
      bush(ctx, x, y, "#e6a3f0", taken);
      if (!taken) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x - 4, y - 20, 3, 3);
      }
    } else if (s.kind === "ore") {
      const img = G.Tiles.propSprite(bi, "rock", 0);
      ctx.globalAlpha = taken ? 0.45 : 1;
      ctx.drawImage(
        img,
        Math.round(x - img.width),
        Math.round(y - img.height * PX + 4),
        img.width * PX,
        img.height * PX,
      );
      if (!taken) {
        ctx.fillStyle = Math.sin(t * 4 + s.id) > 0 ? "#bff3ff" : "#4fd0e8";
        ctx.fillRect(x - 8, y - 22, 4, 4);
        ctx.fillRect(x + 6, y - 14, 4, 4);
      }
    } else if (s.kind === "wood") {
      ctx.globalAlpha = taken ? 0.45 : 1;
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.beginPath();
      ctx.ellipse(x, y, 16, 5, 0, 0, 6.2832);
      ctx.fill();
      for (const [dx, dy] of [
        [-10, -6],
        [4, -6],
        [-3, -14],
      ]) {
        ctx.fillStyle = "#6b4528";
        ctx.fillRect(x + dx, y + dy, 18, 8);
        ctx.fillStyle = "#c9a06a";
        ctx.fillRect(x + dx + 14, y + dy + 1, 4, 6);
      }
    } else {
      const img = G.Tiles.propSprite(bi, "chest", 0);
      ctx.globalAlpha = taken ? 0.4 : 1;
      ctx.drawImage(
        img,
        Math.round(x - img.width),
        Math.round(y - img.height * PX + 4),
        img.width * PX,
        img.height * PX,
      );
    }
    ctx.restore();
  }

  function drawCamp(ctx, c, left, t) {
    const x = (c.tx + 0.5) * TS,
      y = (c.ty + 1) * TS - 4;
    if (drawArt(ctx, "props", left > 0 ? "camp-lit" : "camp-out", x, y)) return;
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath();
    ctx.ellipse(x, y, 26, 8, 0, 0, 6.2832);
    ctx.fill();
    // tent
    ctx.fillStyle = "#b5733a";
    ctx.beginPath();
    ctx.moveTo(x - 30, y);
    ctx.lineTo(x - 14, y - 28);
    ctx.lineTo(x + 2, y);
    ctx.fill();
    ctx.fillStyle = "#8a5226";
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 28);
    ctx.lineTo(x + 2, y);
    ctx.lineTo(x - 10, y);
    ctx.fill();
    ctx.fillStyle = "#2a1a0e";
    ctx.fillRect(x - 17, y - 10, 6, 10);
    // fire pit
    ctx.fillStyle = "#4a4a4a";
    for (let i = 0; i < 6; i++)
      ctx.fillRect(x + 12 + Math.cos(i) * 8, y - 6 + Math.sin(i) * 3, 4, 3);
    if (left > 0) {
      const f = 8 + Math.sin(t * 9 + c.id) * 2;
      ctx.fillStyle = "#ff7b3d";
      ctx.fillRect(x + 16, y - 8 - f, 8, f);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(x + 18, y - 8 - f * 0.6, 4, f * 0.6);
    } else {
      ctx.fillStyle = "#6a6a6a";
      ctx.fillRect(x + 14, y - 8, 10, 3);
    }
  }

  function drawGate(ctx, g, kind, t) {
    const x = (g.tx + 0.5) * TS,
      y = (g.ty + 1) * TS - 2,
      col = kind === "return" ? "#ffd23f" : "#6fb4ff";
    if (drawArt(ctx, "props", kind === "return" ? "gate-return-open" : "gate-start", x, y)) return;
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath();
    ctx.ellipse(x, y, 30, 7, 0, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = "#6b4528";
    ctx.fillRect(x - 30, y - 46, 8, 46);
    ctx.fillRect(x + 22, y - 46, 8, 46);
    ctx.fillStyle = "#8a5a32";
    ctx.fillRect(x - 32, y - 52, 64, 8);
    ctx.fillStyle = col;
    const sway = Math.sin(t * 2 + g.tx) * 2;
    ctx.fillRect(x - 20 + sway, y - 44, 40, 16);
    ctx.fillStyle = "#1b2438";
    if (kind === "return") {
      ctx.beginPath();
      ctx.moveTo(x - 10 + sway, y - 33);
      ctx.lineTo(x + 8 + sway, y - 33);
      ctx.lineTo(x + 8 + sway, y - 40);
      ctx.lineTo(x + 16 + sway, y - 30);
      ctx.lineTo(x + 8 + sway, y - 30 + 7);
      ctx.lineTo(x + 8 + sway, y - 27);
      ctx.lineTo(x - 10 + sway, y - 27);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(x - 10 + sway, y - 40, 20, 3);
      ctx.fillRect(x - 10 + sway, y - 32, 14, 3);
    }
  }

  function drawPropSprite(ctx, p, bi, t) {
    const px = p.tx * TS + TS / 2,
      py = p.ty * TS + TS - 4;
    const variant =
      p.type === "grass"
        ? Math.sin(t * 2.4 + H(p.tx, p.ty, 9) * 6.28) > 0.55
          ? 1
          : 0
        : 0;
    const id = sceneryId(p, bi),
      hand = id && C.art("props", id);
    if (hand || p.type !== "grass") {
      ctx.fillStyle = "rgba(0,0,0,.3)";
      ctx.beginPath();
      ctx.ellipse(px, py, 13 * 1.1, 13 * 0.38, 0, 0, 6.2832);
      ctx.fill();
    }
    if (hand) return blit(ctx, hand, px, py);
    const img = G.Tiles.propSprite(bi, p.type, variant),
      w = img.width * PX,
      hh = img.height * PX;
    ctx.drawImage(
      img,
      Math.round(px - w / 2),
      Math.round(py - hh + (p.type === "grass" ? 4 : 2)),
      w,
      hh,
    );
  }

  // ---------------- Pokemon ----------------

  function anim(rs, key, dex, shiny) {
    let a = rs.anims.get(key);
    if (!a) {
      a = new G.Sprites.Animator(dex, G.Sprites.playerScale(dex), !!shiny); // a shiny wild Pokémon uses the shiny sheets (plain flag from the map)
      rs.anims.set(key, a);
    }
    return a;
  }

  function drawMon(ctx, rs, key, dex, x, y, face, moving, dt, extra, shiny) {
    const a = anim(rs, key, dex, shiny);
    a.dir = G.Sprites.dirFromAngle(face);
    if (!(extra && extra.pose)) a.loop(moving ? "Walk" : "Idle");
    a.update(dt);
    G.Sprites.drawShadow(ctx, dex, x, y, G.Sprites.playerScale(dex));
    a.draw(ctx, x, y, extra || {});
  }

  // ---------------- the glow of a legend trail's guardian (rules.legend; hand-made art: fx/fx-guardian-aura, 8 frames of 32 x 32) ----------------

  /** A calm aura under the guardian: the art when delivered (8 frames in a row), else a soft code-drawn glow; still when "reduced motion" is on. */
  function drawGuardianAura(ctx, x, y, t) {
    const calm = !!(G.Settings && G.Settings.get && G.Settings.get("calm"));
    const pulse = calm ? 0.85 : 0.8 + 0.2 * Math.sin(t * 2.2);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const a = C.art("fx", "fx-guardian-aura", 2);
    if (a) {
      const fw = a.img.width / 8,
        f = calm ? 0 : Math.floor(t * 8) % 8;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(a.img, f * fw, 0, fw, a.img.height, Math.round(x - 24 * PX), Math.round(y - 30 * PX), 48 * PX, 48 * PX);
      ctx.restore();
      return;
    }
    const R = 1.5 * TS * pulse;
    const g = ctx.createRadialGradient(x, y - 10, 0, x, y - 10, R);
    g.addColorStop(0, "rgba(255,244,176,.45)");
    g.addColorStop(0.6, "rgba(255,226,140,.18)");
    g.addColorStop(1, "rgba(255,226,140,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y - 10, R, R * 0.8, 0, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }

  // ---------------- the sparkle of a shiny (config.js SHINY; hand-made art: fx/fx-shiny-glint, 6 frames of 32 x 32) ----------------

  /** A four-point star glint at (x, y): additive, rotating, with a soft pulse. `k` scales it, `ph` offsets its phase. Code-drawn unless the art exists. */
  function drawGlint(ctx, x, y, t, k = 1, ph = 0) {
    const pulse = 0.7 + 0.3 * Math.sin(t * 3.4 + ph);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const a = C.art("fx", "fx-shiny-glint", 2);
    if (a) {
      const fw = a.img.width / 6,
        f = Math.floor(t * 9 + ph * 2) % 6;
      ctx.globalAlpha = Math.min(1, 0.6 + 0.4 * pulse);
      ctx.drawImage(a.img, f * fw, 0, fw, a.img.height, Math.round(x - 16 * PX * k), Math.round(y - 16 * PX * k), 32 * PX * k, 32 * PX * k);
      ctx.restore();
      return;
    }
    const R = (10 + 7 * pulse) * k;
    const halo = ctx.createRadialGradient(x, y, 0, x, y, R * 1.6);
    halo.addColorStop(0, "rgba(255,244,176,.5)");
    halo.addColorStop(1, "rgba(255,244,176,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, R * 1.6, 0, 6.2832);
    ctx.fill();
    ctx.translate(x, y);
    ctx.rotate(t * 1.3 + ph);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? R * 0.2 : R;
      ctx[i ? "lineTo" : "moveTo"](Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(255,252,214,.95)";
    ctx.fill();
    ctx.restore();
  }

  /**
   * The sparkle of every shiny wild Pokémon within the vision radius plus SHINY.glint tiles: a big glint where it stands (it peeks through
   * the fog; its exact position is NOT on the minimap until it was seen) and, once it is really in view, a few small stars around it.
   */
  function drawShinyFx(ctx, cam, sess, vis, t) {
    for (const wd of sess.wild) {
      if (!wd.shiny || wd.gone || !cam.sees(wd.x, wd.y, 80)) continue;
      let d = Infinity;
      for (const m of sess.members) d = Math.min(d, Math.hypot(m.x - wd.x, m.y - wd.y));
      if (d > (vis + C.SHINY.glint) * TS) continue;
      const bh = G.Sprites.bodyHeight(wd.dex, G.Sprites.playerScale(wd.dex)),
        inView = visibleMon(sess, wd.x, wd.y, vis) || wd.rev > t;
      drawGlint(ctx, wd.x, wd.y - bh * 0.55, t, inView ? 1 : 1.35, wd.id);
      if (inView)
        for (let i = 0; i < 3; i++) {
          const a = t * 1.6 + (i * 6.2832) / 3 + wd.id,
            rr = C.SHINY.sparkle.radius + 4 * Math.sin(t * 2 + i);
          drawGlint(ctx, wd.x + Math.cos(a) * rr, wd.y - bh * 0.5 + Math.sin(a) * rr * 0.7, t, 0.34, i * 2);
        }
    }
  }

  // ---------------- fog of war ----------------

  function drawFog(ctx, cam, rs, sess) {
    const mp = sess.map,
      r = tileRange(cam, 1),
      cols = r.x1 - r.x0 + 1,
      rows = r.y1 - r.y0 + 1,
      sub = 2;
    const W = cols * sub,
      Hh = rows * sub;
    if (!rs.fog || rs.fog.cv.width !== W || rs.fog.cv.height !== Hh) {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = Hh;
      rs.fog = { cv, c: cv.getContext("2d"), img: null };
      rs.fog.img = rs.fog.c.createImageData(W, Hh);
    }
    const vis = sess.vision(),
      d = rs.fog.img.data,
      amb = C.BIOMES[sess.biome].indoors ? 0.16 : 0;
    const ms = sess.members.map((m) => [m.x / TS, m.y / TS]);
    for (let j = 0; j < Hh; j++)
      for (let i = 0; i < W; i++) {
        const tx = r.x0 + i / sub,
          ty = r.y0 + j / sub;
        let dist = 99;
        for (const m of ms)
          dist = Math.min(dist, Math.hypot(tx + 0.25 - m[0], ty + 0.25 - m[1]));
        const itx = Math.floor(tx),
          ity = Math.floor(ty);
        const seen =
          itx >= 0 &&
          ity >= 0 &&
          itx < mp.w &&
          ity < mp.h &&
          sess.seen[ity * mp.w + itx];
        const k = Math.max(0, Math.min(1, (dist - (vis - 3)) / 3));
        const base = seen ? 0.55 : 0.96;
        const a = Math.max(amb, base * (k * k * (3 - 2 * k)));
        const o = (j * W + i) * 4;
        d[o] = 4;
        d[o + 1] = 8;
        d[o + 2] = 18;
        d[o + 3] = Math.round(a * 255);
      }
    rs.fog.c.putImageData(rs.fog.img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      rs.fog.cv,
      0,
      0,
      W,
      Hh,
      r.x0 * TS,
      r.y0 * TS,
      cols * TS,
      rows * TS,
    );
    ctx.imageSmoothingEnabled = false;
  }

  // ---------------- weather (screen space) ----------------

  function drawWeather(ctx, w, h, sess, rs, dt) {
    const id = sess.weather.id;
    if (id === "clear") return;
    const TINT = {
      rain: "rgba(40,70,140,.10)",
      storm: "rgba(30,40,90,.20)",
      fog: "rgba(200,205,220,.16)",
      heat: "rgba(255,170,60,.07)",
      chill: "rgba(210,230,255,.08)",
    };
    ctx.fillStyle = TINT[id] || "rgba(0,0,0,0)";
    ctx.fillRect(0, 0, w, h);
    const want =
      { rain: 70, storm: 110, heat: 14, chill: 40, fog: 0 }[id] *
      (w / 1280) *
      (G.Settings && G.Settings.get && G.Settings.get("calm") ? 0.5 : 1);
    const parts = rs.parts;
    while (parts.length < want)
      parts.push({
        x: Math.random() * (w + 200),
        y: Math.random() * h,
        vx: id === "chill" ? -90 : id === "heat" ? 0 : -120,
        vy: id === "heat" ? -20 : id === "chill" ? 30 : 720,
        a: 0.5,
      });
    if (parts.length > want + 4) parts.length = Math.ceil(want);
    const s = Math.max(2, Math.round(w / 640));
    ctx.fillStyle =
      id === "heat" ? "#fff1b0" : id === "chill" ? "#ffffff" : "#cfe2ff";
    for (const p of parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > h + 20 || p.y < -20 || p.x < -40 || p.x > w + 40) {
        p.x = Math.random() * (w + 200);
        p.y = id === "heat" ? h + 5 : -10;
      }
      ctx.globalAlpha = p.a;
      if (id === "rain" || id === "storm")
        for (let j = 0; j < 3; j++)
          ctx.fillRect(
            Math.round(p.x - j * s * 0.5),
            Math.round(p.y - j * s * 1.5),
            s * 0.5,
            s * 1.5,
          );
      else ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
    }
    ctx.globalAlpha = 1;
    if (id === "fog") {
      const g = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.3,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.65,
      );
      g.addColorStop(0, "rgba(200,205,220,0)");
      g.addColorStop(1, "rgba(200,205,220,.4)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    if (rs.flash > 0) {
      ctx.fillStyle = `rgba(255,255,230,${rs.flash * 0.6})`;
      ctx.fillRect(0, 0, w, h);
      rs.flash = Math.max(0, rs.flash - dt * 3);
    }
  }

  // ---------------- time of day (screen space) ----------------

  /** Dusk and night (rules.tod): a tint, a darker edge and a soft glow round the team. Looks only; daylight draws nothing. */
  function drawTimeOfDay(ctx, w, h, sess) {
    const T = C.TOD[sess.rules && sess.rules.tod];
    if (!T || !T.tint) return;
    ctx.fillStyle = T.tint;
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.max(w, h) * 0.7);
    g.addColorStop(0, `rgba(255,214,150,${T.glow})`);
    g.addColorStop(0.35, "rgba(0,0,0,0)");
    g.addColorStop(1, T.edge);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // ---------------- effects queued by the rules ----------------

  function consumeFx(sess, rs) {
    for (const e of sess.drainFx()) {
      if (e.t === "act") {
        const a = rs.anims.get("m" + e.id);
        if (a) a.play(e.anim || "Attack");
      } else if (!G.FX) continue;
      else if (e.t === "ring") G.FX.ring(e.x, e.y, 4, e.r, e.color, 0.45, 3);
      else if (e.t === "burst") G.FX.burst(e.x, e.y, e.color, e.n || 10, 120);
      else if (e.t === "twinkle") G.FX.twinkle(e.x, e.y);
      else if (e.t === "text")
        G.FX.dmgText(e.x, e.y, e.text, e.color || "#fff", true);
      else if (e.t === "warn")
        rs.warns.push({ x: e.x, y: e.y, r: e.r, t: 0, life: e.life });
      else if (e.t === "bolt") {
        rs.flash = 1;
        G.FX.burst(e.x, e.y, "#ffe14d", 24, 200);
        G.FX.ring(e.x, e.y, 6, 70, "#ffe14d", 0.4, 4);
        if (G.Camera.kick) G.Camera.kick(0.3);
      }
    }
  }

  // ---------------- main ----------------

  function visibleMon(sess, x, y, vis) {
    for (const m of sess.members)
      if (Math.hypot(m.x - x, m.y - y) <= vis * TS * 0.95) return true;
    return false;
  }

  function draw(sess, ctx) {
    const cv = ctx.canvas,
      w = cv.clientWidth || cv.width,
      h = cv.clientHeight || cv.height,
      dpr = cv.width / w || 1;
    const rs = stateOf(sess),
      cam = G.Camera,
      t = sess.viewT;
    const MK = G.Explore.Markers; // optional: a page without it just has no markers
    sceneBiome = sess.biome;
    if (rs.w !== w || rs.h !== h || rs.dpr !== dpr) {
      cam.resize(w, h, dpr);
      rs.w = w;
      rs.h = h;
      rs.dpr = dpr;
    }
    const dt = Math.min(0.1, Math.max(0, sess.viewT - rs.lastT));
    rs.lastT = sess.viewT;
    const l = sess.leader();
    if (!rs.camInit) {
      cam.x = l.x;
      cam.y = l.y - 10;
      rs.camInit = true;
    }
    cam.follow(l.x, l.y - 10, dt);
    consumeFx(sess, rs);
    if (G.FX) G.FX.update(dt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#05080f";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.scale(cam.scale, cam.scale);
    cam.apply(ctx);

    const mp = sess.map,
      bi = rs.tileIdx,
      vis = sess.vision(),
      r = tileRange(cam, 2);
    drawGround(ctx, cam, rs, sess);
    drawWater(ctx, cam, sess, t);
    drawDeepWalls(ctx, cam, sess);
    drawHazards(ctx, cam, sess, t);
    rs.labels = [];
    rs.badges = [];

    // Obstacles: flat ones (chasm, deep water, powered gate closed/open traces) go under everything.
    const items = [];
    const seenAt = (tx, ty) =>
      tx >= 0 && ty >= 0 && tx < mp.w && ty < mp.h && sess.seen[ty * mp.w + tx];
    for (const o of mp.obstacles) {
      if (
        o.cx < r.x0 - 4 ||
        o.cx > r.x1 + 4 ||
        o.cy < r.y0 - 4 ||
        o.cy > r.y1 + 4
      )
        continue;
      const open = sess.open.has(o.id),
        flat = o.kind === "gap" || o.kind === "deepwater" || open;
      for (const [tx, ty] of o.tiles) {
        if (flat) drawObstacleTile(ctx, o.kind, tx, ty, t, open, bi);
        else
          items.push({
            y: (ty + 1) * TS,
            f: () => drawObstacleTile(ctx, o.kind, tx, ty, t, false, bi),
          });
      }
      if (seenAt(Math.floor(o.cx), Math.floor(o.cy)))
        rs.badges.push({ x: o.cx * TS, y: o.cy * TS - 14, kind: o.kind, open });
    }
    // Awareness cones of revealed wild Pokemon (Scout's Spot).
    for (const wd of sess.wild) {
      if (wd.gone || wd.rev <= t) continue;
      const T = C.TEMPERS[wd.temper],
        col = TEMPER_COLOR[wd.temper];
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = col;
      ctx.beginPath();
      if (wd.temper === "territorial")
        ctx.arc(wd.hx, wd.hy, T.guard * TS, 0, 6.2832);
      else {
        const half = (T.fov / 2) * (Math.PI / 180);
        ctx.moveTo(wd.x, wd.y);
        ctx.arc(wd.x, wd.y, T.view * TS, wd.face - half, wd.face + half);
        ctx.closePath();
      }
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Y-sorted things.
    for (let ty = r.y0; ty <= r.y1; ty++)
      for (let tx = r.x0; tx <= r.x1; tx++) {
        if (tx < 0 || ty < 0 || tx >= mp.w || ty >= mp.h) continue;
        const p = rs.propGrid.get(ty * mp.w + tx);
        if (p)
          items.push({
            y: p.ty * TS + TS - 4,
            f: () => drawPropSprite(ctx, p, bi, t),
          });
      }
    for (const s of mp.sites) {
      if (!cam.sees((s.tx + 0.5) * TS, (s.ty + 0.5) * TS, 60)) continue;
      items.push({
        y: (s.ty + 1) * TS - 4,
        f: () => drawSite(ctx, s, sess.taken.has(s.id), t, bi),
      });
    }
    mp.camps.forEach((c) => {
      if (cam.sees((c.tx + 0.5) * TS, (c.ty + 0.5) * TS, 90))
        items.push({
          y: (c.ty + 1) * TS - 4,
          f: () => drawCamp(ctx, c, sess.campUses[c.id], t),
        });
    });
    for (const [g, k] of [
      [mp.start, "start"],
      [mp.ret, "return"],
    ])
      if (cam.sees((g.tx + 0.5) * TS, (g.ty + 0.5) * TS, 90))
        items.push({ y: (g.ty + 1) * TS - 2, f: () => drawGate(ctx, g, k, t) });
    if (
      mp.landmark &&
      cam.sees((mp.landmark.tx + 0.5) * TS, (mp.landmark.ty + 0.5) * TS, 90)
    ) {
      const lm = mp.landmark,
        done = sess.obj.landmark.done;
      items.push({
        y: (lm.ty + 1) * TS,
        f: () =>
          drawLandmark(ctx, C.BIOMES[sess.biome], (lm.tx + 0.5) * TS, (lm.ty + 1) * TS - 4, done, t, bi),
      });
      if (seenAt(lm.tx, lm.ty))
        rs.labels.push({
          x: (lm.tx + 0.5) * TS,
          y: lm.ty * TS - 36,
          text: lm.name + (done ? " ✓" : ""),
          color: "#e8d9ff",
          small: true,
          mark: MK && MK.landmarkMark(sess) ? "objective" : "", // the flag while the survey is still to do
        });
    }
    // hidden items that have been revealed
    for (const hd of mp.hidden) {
      if (sess.found.has(hd.id) || !sess.revealed.has(hd.id)) continue;
      const x = (hd.tx + 0.5) * TS,
        y = (hd.ty + 1) * TS - 6;
      if (!cam.sees(x, y, 40)) continue;
      items.push({
        y,
        f: () => {
          const bob = Math.sin(t * 3 + hd.id) * 3;
          ctx.fillStyle = "rgba(0,0,0,.25)";
          ctx.beginPath();
          ctx.ellipse(x, y, 8, 3, 0, 0, 6.2832);
          ctx.fill();
          ctx.fillStyle = "#c9a06a";
          ctx.fillRect(x - 6, y - 12 + bob, 12, 10);
          ctx.fillStyle = "#fff3a8";
          ctx.fillRect(x - 2, y - 17 + bob, 4, 4);
          ctx.fillRect(x - 6, y - 14 + bob, 2, 2);
        },
      });
    }
    for (const b of sess.baits) {
      items.push({
        y: b.y,
        f: () => {
          ctx.fillStyle = "#e8b04a";
          ctx.fillRect(b.x - 8, b.y - 6, 5, 5);
          ctx.fillRect(b.x - 2, b.y - 9, 5, 5);
          ctx.fillStyle = "#ff5f6d";
          ctx.fillRect(b.x + 3, b.y - 5, 5, 5);
        },
      });
    }
    const inj = mp.injured;
    if (inj && sess.obj.rescue.state === "none") {
      const x = (inj.tx + 0.5) * TS,
        y = (inj.ty + 1) * TS - 4;
      if (cam.sees(x, y, 60)) {
        items.push({
          y,
          f: () => {
            const a = anim(rs, "injured", inj.dex);
            if (!a.once) a.play("Faint", { hold: true });
            a.dir = 0;
            a.update(dt);
            G.Sprites.drawShadow(ctx, inj.dex, x, y, 1);
            a.draw(ctx, x, y);
          },
        });
        if (seenAt(inj.tx, inj.ty))
          rs.labels.push({
            x,
            y: y - 62,
            text: "Injured " + G.Explore.Wild.dexOf(inj.dex).name,
            color: "#ffb0b8",
            small: true,
            mark: "injured", // the marker over the tag (markers.js): the bandaged bubble, or the red cross without the picture
            flag: true,
          });
      }
    }
    // The rescue just completed: the Pokémon stands up where it lay (or the leader hands it over) and "rescued" shows over it for a moment.
    const rz = MK && MK.rescueEvent(MK.stateOf(rs), sess, t);
    if (rz) {
      const fx = rz.follow ? l.x : rz.x,
        fy = rz.follow ? l.y : rz.y,
        head = rz.follow
          ? G.Sprites.bodyHeight(l.dex, G.Sprites.playerScale(l.dex)) + 30
          : G.Sprites.bodyHeight(rz.dex, 1) + 6;
      if (rz.heal && cam.sees(rz.x, rz.y, 60))
        items.push({
          y: rz.y,
          f: () => {
            const a = anim(rs, "thanks", rz.dex);
            a.loop("Idle");
            a.dir = 0;
            a.update(dt);
            G.Sprites.drawShadow(ctx, rz.dex, rz.x, rz.y, 1);
            a.draw(ctx, rz.x, rz.y);
          },
        });
      rs.labels.push({
        x: fx,
        y: fy - head,
        bare: true,
        mark: "rescued",
        alpha: Math.min(1, (C.MARKERS.rescuedShow - rz.age) / 0.7),
      });
    }
    // wild Pokemon: seen inside the vision radius, or revealed by the Scout
    for (const wd of sess.wild) {
      if (wd.gone) continue;
      if (!cam.sees(wd.x, wd.y, 80)) continue;
      if (!(wd.rev > t || visibleMon(sess, wd.x, wd.y, vis))) continue;
      items.push({
        y: wd.y,
        f: () => {
          const alpha = wd.cool > sess.t && sess.mode === "explore" && !wd.legend ? 0.85 : 1;
          if (wd.legend) drawGuardianAura(ctx, wd.x, wd.y, t);
          drawMon(
            ctx,
            rs,
            "w" + wd.id,
            wd.dex,
            wd.x,
            wd.y,
            wd.face,
            wd.moving,
            dt,
            { alpha },
            wd.shiny,
          );
        },
      });
      const near = Math.hypot(wd.x - l.x, wd.y - l.y) < (wd.legend ? 22 : 11) * TS || wd.rev > t;
      if (near && !wd.follow) {
        const T = C.TEMPERS[wd.temper];
        rs.labels.push({
          x: wd.x,
          y:
            wd.y -
            G.Sprites.bodyHeight(wd.dex, G.Sprites.playerScale(wd.dex)) -
            6,
          text: (wd.shiny ? "Shiny " : wd.legend ? "Guardian " : "") + G.Explore.Wild.nameOf(wd) + (wd.rare ? " ★" : ""),
          gold: !!(wd.shiny || wd.legend),
          sub: wd.legend
            ? sess.legendMet
              ? "Guardian · you have met"
              : "Guardian · waits for you"
            : T.label +
              (STATE_TEXT[wd.state]
                ? " · " + STATE_TEXT[wd.state]
                : wd.calm > sess.t
                  ? " · Calm"
                  : "") +
              (wd.pack ? " · leads a pack" : ""),
          color: TEMPER_COLOR[wd.temper],
          temper: wd.temper,
          alert: ["chase", "warn"].includes(wd.state),
          mark: MK && MK.wildMark(sess, wd) ? "sighting" : MK && wd.legend && !sess.legendMet ? "legend" : "", // the binoculars over the rare Pokémon of the sighting objective; the crown over a legend trail's guardian
          prog: MK ? MK.sightingProgress(wd) : 0, // and the ring while it is being observed
          flag: !wd.legend,
        });
      }
    }
    // the team
    sess.members.forEach((m, i) => {
      const pv = rs.prev.get(m.id),
        moving = !pv || Math.hypot(m.x - pv.x, m.y - pv.y) > 0.15;
      rs.prev.set(m.id, { x: m.x, y: m.y });
      items.push({
        y: m.y,
        f: () => {
          const flash = m.stamina < C.STAMINA.spentBelow;
          drawMon(
            ctx,
            rs,
            "m" + m.id,
            m.dex,
            m.x,
            m.y,
            m.face,
            moving && !sess.act,
            dt,
            { alpha: flash ? 0.8 : 1 },
          );
          if (i === sess.leaderIdx && MK) {
            const hh =
              G.Sprites.bodyHeight(m.dex, G.Sprites.playerScale(m.dex)) +
              12 +
              MK.wob("leader", t);
            MK.drawLeader(ctx, m.x, m.y - hh + 4, sess.carrying());
          }
        },
      });
    });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.f();

    // storm warnings
    for (let i = rs.warns.length - 1; i >= 0; i--) {
      const wn = rs.warns[i];
      wn.t += dt;
      if (wn.t >= wn.life) {
        rs.warns.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(255,225,77,${0.4 + 0.5 * Math.sin(wn.t * 14) ** 2})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wn.x, wn.y, wn.r * (1 - 0.3 * (wn.t / wn.life)), 0, 6.2832);
      ctx.stroke();
    }
    if (G.FX) G.FX.draw(ctx);
    const dbg = sess.debug;
    if (!(dbg && dbg.reveal)) drawFog(ctx, cam, rs, sess); // debug hook: no fog when the map is revealed
    drawShinyFx(ctx, cam, sess, vis, t); // after the fog: its sparkle peeks through
    if (dbg && dbg.world) dbg.world(ctx, sess, cam); // debug hook: extra drawing in world space
    ctx.restore();

    // ---- screen space ----
    drawWeather(ctx, w, h, sess, rs, dt);
    drawTimeOfDay(ctx, w, h, sess);
    const g = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.36,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.78,
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,.45)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    G.Explore.Hud.drawWorldLabels(ctx, sess, rs, cam, l);
    G.Explore.Hud.draw(ctx, w, h, sess, rs, dt);
    if (MK) MK.drawEdge(ctx, sess, rs, w, h, G.Explore.Hud.safeArea(), t); // compass markers of the gate and the landmark, over the HUD
    if (G.Touch && G.Touch.draw) G.Touch.draw(ctx);
    if (dbg && dbg.screen) dbg.screen(ctx, sess, w, h); // debug hook: extra drawing in screen space
  }

  return { draw, stateOf, TEMPER_COLOR, STATE_TEXT, setArt: C.setArt, drawArt, drawObstacleTile, drawSite, drawCamp, drawGate, sceneryId };
})();
