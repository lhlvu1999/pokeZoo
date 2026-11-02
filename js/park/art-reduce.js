/* ============ art-reduce.js — Pokemon Park: the reduction of the hand-made art, as pure functions ============
 * ONE implementation of how a delivered 8x picture becomes the small one the game draws, used by two callers:
 *   - js/park/art.js in the browser, when it has to reduce a raw file itself (served over http, no prepared file listed), and
 *   - tools/prepare_park_art.js in Node, which writes the result to assets/park/ready/ so that a page opened by double-click
 *     (file://) never has to read pixels (a canvas that drew a file: image is tainted and refuses getImageData).
 * Because both run this very file, the prepared picture is the runtime picture. It is a UMD-style module: `require()` in Node,
 * G.Park.ArtReduce in the page (it must load before art.js). No DOM, no globals, no state.
 *
 *   reduceRGBA(src, w, h, f, despeckle)   each f x f block -> one pixel: the MOST COMMON colour of the block (not an average, so
 *                                         edges and the dark outline stay crisp), transparent when most of the block is; the
 *                                         generator's chroma key (hot magenta in enclosed holes) is transparent; with
 *                                         `despeckle` a lone pixel is dropped. → { data, w, h }
 *   boundsOf(data, w, h)                  the box of the visible pixels { x0, y0, x1, y1 } (x1, y1 exclusive), or null
 *   factorFor(width, cellW, res)          the block size that takes a file `width` px wide to `res` pixels per art pixel
 *   reduceFor(src, w, h, cellW, res)      the whole step for one picture: { data, w, h, bounds, raw }. `raw` is true when the file
 *                                         is already at the final size (factor 1) and is used as it is, without reduction
 *   isKey(r, g, b)                        is this colour the chroma key
 */
(function (root) {
  /** The chroma key the generator left in enclosed holes (hot magenta with a little noise): not a colour any art uses. */
  const isKey = (r, g, b) => r >= 236 && g <= 24 && b >= 170 && b <= 245;
  /** Magenta-ish blends at the edge of a keyed hole: only dropped within a few pixels of real key (see solidMask). */
  const isFringe = (r, g, b) => r > 150 && g < 100 && r - g > 100 && b - g > 70; // never the pink of the art (g >= 100)
  const KEY_REACH = 4; // source pixels around a key pixel where fringe colours are dropped too

  /** The pixels of RGBA data that count as drawn: opaque and not chroma key (nor its fringe). → Uint8Array of 0/1 */
  function solidMask(src, w, h) {
    const ok = new Uint8Array(w * h),
      key = new Uint8Array(w * h);
    let keys = 0;
    for (let i = 0; i < w * h; i++) {
      const a = src[i * 4 + 3] >= 128;
      if (a && isKey(src[i * 4], src[i * 4 + 1], src[i * 4 + 2])) {
        key[i] = 1;
        keys++;
      } else ok[i] = a ? 1 : 0;
    }
    if (!keys) return ok;
    // near[] = within KEY_REACH of a key pixel (two box passes: along x, then along y)
    const near = new Uint8Array(w * h),
      tmp = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      let last = -1e9;
      for (let x = 0; x < w; x++) {
        if (key[y * w + x]) last = x;
        if (x - last <= KEY_REACH) tmp[y * w + x] = 1;
      }
      last = 1e9;
      for (let x = w - 1; x >= 0; x--) {
        if (key[y * w + x]) last = x;
        if (last - x <= KEY_REACH) tmp[y * w + x] = 1;
      }
    }
    for (let x = 0; x < w; x++) {
      let last = -1e9;
      for (let y = 0; y < h; y++) {
        if (tmp[y * w + x]) last = y;
        if (y - last <= KEY_REACH) near[y * w + x] = 1;
      }
      last = 1e9;
      for (let y = h - 1; y >= 0; y--) {
        if (tmp[y * w + x]) last = y;
        if (last - y <= KEY_REACH) near[y * w + x] = 1;
      }
    }
    for (let i = 0; i < w * h; i++)
      if (
        near[i] &&
        ok[i] &&
        isFringe(src[i * 4], src[i * 4 + 1], src[i * 4 + 2])
      )
        ok[i] = 0;
    return ok;
  }

  /**
   * Reduces RGBA pixels (a Uint8ClampedArray of w x h) by an integer factor f: each f x f block becomes one pixel, the most
   * common colour of its opaque pixels (colours compared at 5 bits per channel, the winner is the mean of its members), and it
   * is transparent when fewer than half of the block's pixels are opaque (chroma-key pixels and their fringe count as
   * transparent). Never smooths, never leaves a half-transparent pixel. With `despeckle`, a lone opaque pixel (no opaque
   * neighbour) is removed. → { data, w, h } (w and h are rounded down to a multiple of f)
   */
  function reduceRGBA(src, w, h, f, despeckle) {
    const ok = solidMask(src, w, h),
      ow = Math.floor(w / f),
      oh = Math.floor(h / f),
      n = f * f,
      out = new Uint8ClampedArray(ow * oh * 4),
      keys = new Int32Array(n),
      idx = new Int32Array(n);
    for (let by = 0; by < oh; by++)
      for (let bx = 0; bx < ow; bx++) {
        let m = 0;
        for (let y = 0; y < f; y++)
          for (let x = 0; x < f; x++) {
            const p = (by * f + y) * w + bx * f + x,
              i = p * 4;
            if (!ok[p]) continue;
            keys[m] =
              ((src[i] >> 3) << 10) |
              ((src[i + 1] >> 3) << 5) |
              (src[i + 2] >> 3);
            idx[m++] = i;
          }
        if (m * 2 < n) continue; // mostly transparent: stays transparent
        let best = 0,
          bestN = 0;
        for (let a = 0; a < m; a++) {
          let c = 0;
          for (let b = 0; b < m; b++) if (keys[b] === keys[a]) c++;
          if (c > bestN) {
            bestN = c;
            best = keys[a];
          }
        }
        let r = 0,
          g = 0,
          bl = 0;
        for (let a = 0; a < m; a++)
          if (keys[a] === best) {
            r += src[idx[a]];
            g += src[idx[a] + 1];
            bl += src[idx[a] + 2];
          }
        const o = (by * ow + bx) * 4;
        out[o] = r / bestN;
        out[o + 1] = g / bestN;
        out[o + 2] = bl / bestN;
        out[o + 3] = 255;
      }
    if (despeckle) {
      const solid = (x, y) =>
        x >= 0 && y >= 0 && x < ow && y < oh && out[(y * ow + x) * 4 + 3] > 0;
      for (let y = 0; y < oh; y++)
        for (let x = 0; x < ow; x++)
          if (
            solid(x, y) &&
            !(
              solid(x - 1, y) ||
              solid(x + 1, y) ||
              solid(x, y - 1) ||
              solid(x, y + 1) ||
              solid(x - 1, y - 1) ||
              solid(x + 1, y - 1) ||
              solid(x - 1, y + 1) ||
              solid(x + 1, y + 1)
            )
          )
            out[(y * ow + x) * 4 + 3] = 0;
    }
    return { data: out, w: ow, h: oh };
  }

  /** The box of the pixels that are not transparent: { x0, y0, x1, y1 } (x1 and y1 exclusive), or null for an empty picture. */
  function boundsOf(data, w, h) {
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (data[(y * w + x) * 4 + 3] > 0) {
          if (x < x0) x0 = x;
          if (x >= x1) x1 = x + 1;
          if (y < y0) y0 = y;
          if (y >= y1) y1 = y + 1;
        }
    return x1 > x0 ? { x0, y0, x1, y1 } : null;
  }

  /** The block size that takes a file `width` px wide (whose art cell is `cellW` art pixels wide) to `res` pixels per art pixel. */
  const factorFor = (width, cellW, res) =>
    Math.max(1, Math.round(width / (cellW * res)));

  /**
   * The whole reduction of one picture: RGBA pixels of w x h, its cell width in art pixels and the pixels per art pixel wanted.
   * → { data, w, h, bounds, raw }; `raw` pictures (already at the final size) come back unchanged.
   */
  function reduceFor(src, w, h, cellW, res) {
    const f = factorFor(w, cellW, res);
    if (f <= 1)
      return { data: src, w, h, bounds: boundsOf(src, w, h), raw: true };
    const r = reduceRGBA(src, w, h, f, res >= 2);
    return {
      data: r.data,
      w: r.w,
      h: r.h,
      bounds: boundsOf(r.data, r.w, r.h),
      raw: false,
    };
  }

  const api = {
    isKey,
    isFringe,
    solidMask,
    reduceRGBA,
    boundsOf,
    factorFor,
    reduceFor,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else (root.Park = root.Park || {}).ArtReduce = api;
})(typeof G === "object" ? G : { Park: {} });
