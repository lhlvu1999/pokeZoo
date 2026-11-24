/* ============ explore/hazard-art.js — the code-drawn ground of the walk's hazard patches (docs/ART_PROMPTS.md 7.2, 12.1, 13.6) ============
 * Until the hand-made strips (`fx/haz-<kind>.png`, 4 frames of 16 x 16 in a row) are delivered, a hazard patch is painted from this module: a pure
 * function from (kind, tile, neighbours) to the 16 x 16 pixels of ONE tile, the size of the pack's cell, so it looks like the rest of the walk's art
 * (outlined, two or three tones, a motif) and not like a tinted rectangle. render.js bakes each tile once into a small canvas and draws the animated
 * specks (rising bubbles, sparks, foam) on top every frame; when the strip of a kind is delivered the render takes the picture and never calls this.
 *
 *   bake(kind, tx, ty, mask)   { w: 16, h: 16, data: RGBA } of the tile. `mask` says which of the eight neighbours are the same hazard (maskOf).
 *   maskOf(same)               the mask from a function same(dx, dy) -> boolean
 *
 * How it avoids a flat block: the patch is an organic blob, not the union of squares. A smooth field is made from the tiles round this one
 * (bilinear between the tile centres), a lattice noise and a pixel noise bend it, and the pixels under a threshold are left out, so the border of a
 * patch is irregular, an outline of a darker tone runs along it and a faint shadow softens it. Inside, two lattice noises choose between three tones
 * and a motif of the kind is laid over them (bubbles and reeds for the marsh, cracks for lava, thorns, wind streaks...). Everything is a function of
 * the WORLD pixel, so the tiles of one patch join without a seam and no two tiles look the same. No randomness, no state, no DOM.
 */
G.Explore = G.Explore || {};
G.Explore.HazardArt = (() => {
  const N = 16;

  /** A palette per kind: deep / mid / high tones, the rim (outline), the specks, the opacity of the ground and what it is made of. */
  const STYLE = {
    poison_marsh: { deep: [58, 26, 84], mid: [92, 44, 128], high: [146, 88, 186], rim: [34, 16, 52], spec: [226, 180, 250], alpha: 0.82, motif: "bubbles", th: 0.6 },
    lava_edge: { deep: [70, 22, 16], mid: [150, 44, 16], high: [255, 150, 40], rim: [34, 12, 10], spec: [255, 226, 120], alpha: 0.8, motif: "cracks", th: 0.6 },
    thorns: { deep: [58, 36, 24], mid: [98, 62, 38], high: [142, 96, 54], rim: [34, 20, 14], spec: [196, 76, 58], alpha: 0.66, motif: "thorns", th: 0.62 },
    cold_wind: { deep: [150, 196, 226], mid: [190, 225, 244], high: [236, 248, 255], rim: [120, 168, 206], spec: [255, 255, 255], alpha: 0.42, motif: "streaks", th: 0.5 },
    static_field: { deep: [150, 128, 40], mid: [220, 190, 70], high: [255, 240, 150], rim: [110, 92, 26], spec: [255, 255, 255], alpha: 0.42, motif: "sparks", th: 0.5 },
    hot_sand: { deep: [176, 110, 50], mid: [222, 160, 80], high: [246, 206, 128], rim: [130, 78, 34], spec: [255, 226, 140], alpha: 0.52, motif: "ripples", th: 0.56 },
    thin_air: { deep: [170, 196, 224], mid: [205, 224, 242], high: [240, 248, 255], rim: [150, 178, 210], spec: [255, 255, 255], alpha: 0.36, motif: "wisps", th: 0.5 },
    surf: { deep: [24, 96, 186], mid: [40, 138, 222], high: [130, 200, 250], rim: [16, 64, 140], spec: [255, 255, 255], alpha: 0.64, motif: "foam", th: 0.58 },
  };
  const KINDS = Object.keys(STYLE);
  // The neighbours in the order of the mask bits: N, NE, E, SE, S, SW, W, NW.
  const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

  const hash = (x, y, s) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  /** Smooth value noise on a lattice of `cell` pixels (0..1). */
  const vnoise = (x, y, cell, s) => {
    const gx = Math.floor(x / cell),
      gy = Math.floor(y / cell),
      fx = x / cell - gx,
      fy = y / cell - gy,
      u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy);
    const a = hash(gx, gy, s),
      b = hash(gx + 1, gy, s),
      c = hash(gx, gy + 1, s),
      d = hash(gx + 1, gy + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };

  const maskOf = (same) => DIRS.reduce((m, [dx, dy], i) => (same(dx, dy) ? m | (1 << i) : m), 0);
  const member = (mask, dx, dy) => (dx === 0 && dy === 0 ? 1 : mask & (1 << DIRS.findIndex(([a, b]) => a === dx && b === dy)) ? 1 : 0);

  /** The smooth 0..1 "is this patch" field at a pixel of the tile: 1 in the middle of a patch, 0.5 on a free tile edge. */
  function field(mask, px, py) {
    const sx = (px + 0.5) / N - 0.5,
      sy = (py + 0.5) / N - 0.5,
      dx = sx < 0 ? -1 : 1,
      dy = sy < 0 ? -1 : 1,
      wx = Math.abs(sx),
      wy = Math.abs(sy);
    return (1 - wx) * (1 - wy) + wx * (1 - wy) * member(mask, dx, 0) + (1 - wx) * wy * member(mask, 0, dy) + wx * wy * member(mask, dx, dy);
  }

  const put = (data, i, c, a) => {
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
  };

  /** Does the motif of the kind put a speck on this world pixel? → 0 (no), 1 (a high tone) or 2 (the speck colour) or 3 (the dark detail colour) */
  function motif(S, ax, ay, seed, shade) {
    switch (S.motif) {
      case "bubbles": {
        // 6 x 6 cells, a third of them hold a bubble: a bright pixel with a lighter ring on its upper left
        const cx = Math.floor(ax / 6),
          cy = Math.floor(ay / 6),
          h = hash(cx, cy, seed + 3);
        if (h < 0.32) {
          const bx = cx * 6 + 1 + Math.floor(h * 31) % 4,
            by = cy * 6 + 1 + Math.floor(h * 97) % 4;
          if (ax === bx && ay === by) return 2;
          if ((ax === bx - 1 && ay === by) || (ax === bx && ay === by - 1)) return 1;
        }
        // reeds of the bog: a dark green blade with a lighter tip, now and then
        const r = hash(ax, ay, seed + 7);
        if (r < 0.022) return 4;
        if (r < 0.044 && hash(ax, ay + 1, seed + 7) < 0.022) return 5;
        return 0;
      }
      case "cracks": {
        const n = vnoise(ax, ay, 5, seed + 4);
        if (Math.abs(n - 0.5) < 0.034) return shade > 0.55 ? 2 : 1;
        return hash(ax, ay, seed + 5) < 0.02 ? 2 : 0; // embers
      }
      case "thorns": {
        const h = hash(ax, ay, seed + 6);
        if (h < 0.05) return 3;
        if (h < 0.075 && hash(ax, ay + 1, seed + 6) < 0.05) return 2;
        return 0;
      }
      case "streaks": {
        const row = hash(Math.floor(ax / 5), ay, seed + 8);
        return row < 0.12 ? 2 : row < 0.2 ? 1 : 0;
      }
      case "sparks": {
        const h = hash(ax, ay, seed + 9);
        return h < 0.035 ? 2 : h < 0.06 && hash(ax, ay + 1, seed + 9) < 0.035 ? 1 : 0;
      }
      case "ripples": {
        const w = (ax * 0.55 + ay * 0.25 + vnoise(ax, ay, 7, seed + 10) * 7) % 4;
        return w < 0.7 ? 1 : hash(ax, ay, seed + 11) < 0.02 ? 2 : 0;
      }
      case "wisps": {
        const row = hash(Math.floor(ax / 7), ay, seed + 12);
        return row < 0.09 ? 2 : 0;
      }
      case "foam": {
        const w = (ay + vnoise(ax, ay, 6, seed + 13) * 5) % 6;
        return w < 0.9 ? 2 : w < 1.6 ? 1 : 0;
      }
    }
    return 0;
  }

  /**
   * The pixels of one tile of a hazard patch. → { w, h, data } (RGBA, 16 x 16). `mask`: bit i set when the neighbour DIRS[i] is the same hazard.
   * A tile with no neighbour is a small round pool, a tile inside a patch is filled to its edges and joins its neighbours.
   */
  function bake(kind, tx, ty, mask = 0) {
    if (!STYLE[kind]) kind = "poison_marsh"; // an unknown kind is drawn as the marsh
    const S = STYLE[kind];
    const seed = KINDS.indexOf(kind) * 131 + 17;
    const data = new Uint8ClampedArray(N * N * 4);
    for (let py = 0; py < N; py++)
      for (let px = 0; px < N; px++) {
        const ax = tx * N + px,
          ay = ty * N + py,
          i = (py * N + px) * 4;
        // the border: the field bent by a slow noise (the shape) and a fine one (the ragged pixels)
        const n = (vnoise(ax, ay, 4, seed) - 0.5) * 0.4 + (hash(ax, ay, seed + 1) - 0.5) * 0.14;
        const d = field(mask, px, py) + n - S.th;
        if (d <= -0.05) continue; // outside: the ground shows
        if (d <= 0) {
          put(data, i, S.rim, S.alpha * 0.32); // a faint shadow round the edge
          continue;
        }
        if (d < 0.1 && S.alpha > 0.5) {
          put(data, i, S.rim, Math.min(1, S.alpha + 0.16)); // the outline (the veils of wind and air have none)
          continue;
        }
        const shade = vnoise(ax, ay, 5, seed + 2) * 0.55 + vnoise(ax, ay, 11, seed + 21) * 0.32 + hash(ax, ay, seed + 20) * 0.13; // mottling at two scales, a little grain
        let c = shade < 0.4 ? S.deep : shade < 0.72 ? S.mid : S.high;
        let a = S.alpha * (0.88 + 0.12 * shade);
        const m = motif(S, ax, ay, seed, shade);
        if (m === 1) c = S.high;
        else if (m === 2) (c = S.spec), (a = Math.min(1, S.alpha + 0.2));
        else if (m === 3) (c = S.rim), (a = Math.min(1, S.alpha + 0.2));
        else if (m === 4) (c = [52, 92, 48]), (a = 0.95); // a reed
        else if (m === 5) (c = [96, 140, 72]), (a = 0.95); // its tip
        put(data, i, c, a);
      }
    return { w: N, h: N, data };
  }

  return { N, STYLE, KINDS, DIRS, maskOf, bake };
})();
