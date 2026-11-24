/* ============ art.js — Pokemon Park: the loader of hand-made art (assets/park/) ============
 * The game draws everything in code. The owner's PNGs (docs/ART_PROMPTS.md, section 5) replace the code-drawn sprites
 * ONE ASSET AT A TIME, with no code change at the call sites that have a fallback:
 *
 *   G.Park.Art.image(group, id)   the picture of assets/park/<group>/<id>.png as something ctx.drawImage takes, or null (not
 *                                 delivered, still loading, or failed): the caller then draws its code-drawn sprite, so a
 *                                 missing file is never an error. It is NOT the raw file: see "reduction" below
 *   groups                        props, icons, items, buildings, tiles, fx, scenes, biomes (the folders of the pack)
 *   size(group, id)               the cell of the asset in ART pixels [w, h] (the pack, section 3): PX screen pixels each
 *   anchor                        art for things standing on the ground is drawn with its BOTTOM CENTER on the object's base
 *                                 point (Art.drawAnchored / Art.draw), at the size the pack gives in ART pixels (x PX on screen)
 *   offset(group, id)             {dx, dy} in screen pixels that re-centres the VISIBLE art on its anchor (see "fit")
 *   manifest                      assets/park/manifest.js (a plain script that sets window.PS_PARK_ART, so it also loads from a
 *                                 page opened by double-click) and assets/park/manifest.json (the same data, fetched over http
 *                                 only when the script is absent): { v, ver, files: ["props/tree-oak-a.png", ...], ready: {...} }.
 *                                 Only listed files are ever requested, so a missing optional file causes no 404 and no console
 *                                 error; an empty list means everything is code-drawn. After dropping files into assets/park/ run
 *                                   node tools/prepare_park_art.js    (reduces the raw files into assets/park/ready/ and
 *                                                                      refreshes both manifests)
 *                                   node tools/make_park_manifest.js  (only the manifests, when nothing else changed)
 *   url(group, id, res)           a URL of the same picture for <img> in the DOM (js/park/art-ui.js builds the markup): the prepared
 *                                 file itself, or a data URL of a picture reduced here
 *
 * Images load lazily, the first time something asks for them, and stay cached; Art.onLoad(f) says when one arrived (a redraw hint).
 *
 * WHERE A PICTURE COMES FROM, in this order (image() decides, per asset and resolution):
 *   1. READY  assets/park/ready/<group>/<id>.png (2 pixels per art pixel; ready/1x/... for 1 px per art pixel), made by
 *             tools/prepare_park_art.js with the very same reduction (js/park/art-reduce.js). The browser never reads a pixel: it
 *             only draws the file, which is allowed on a page opened from file: (the manifest carries its size and visible box).
 *   2. RAW    the delivered 8x file, reduced here once (below), only where pixels can be read: never from a file: page, where
 *             the canvas of a file: image is tainted and getImageData throws. Used when the ready file is not listed or failed.
 *   3. none   image() is null and the caller draws its code-drawn sprite (buildings: js/park/building-art.js).
 *
 * REDUCTION (art-reduce.js). The delivered files are AI-made "pixel art" at 8x: thousands of colours, a grid that drifts by a few
 * pixels, and soft or noisy edges, so drawn with nearest-neighbour they shimmer and smear when scaled. Each image is therefore reduced ONCE
 * to PER_ART (2) pixels per art pixel: every f x f block of the file becomes one pixel, whose colour is the MOST COMMON colour of
 * the block (not an average, so edges and the dark outline stay crisp), and which is transparent when most of the block is.
 * The result is a small picture (a prepared file, or a canvas cached here) that is drawn at the pack's size (x PX) without
 * smoothing: 1 reduced pixel = 1 screen pixel at PX = 2. A file delivered at the final size (f = 1) is used as it is. `res` 1 gives one pixel per art pixel (small DOM icons).
 * The same pass drops the generator's CHROMA KEY: enclosed holes (a lock's shackle, a gate's arch, the gaps of a bench) were left
 * filled with an opaque hot magenta (about #fb03d3), which is treated as transparent; and, from 2 pixels per art pixel up, specks
 * (a lone pixel is smaller than an art pixel, so it is noise).
 *
 * FIT. The generator does not centre a picture in its cell (variants -a/-b/-c lean left, middle, right; some leave 3 art
 * pixels of empty margin below). `FIT` says, per group, to shift the VISIBLE pixels (their bounding box) onto the anchor:
 * 'x' centres them horizontally, 'y' sits their bottom edge on the base point. It is data: change FIT or add an OVERRIDE row.
 */
G.Park = G.Park || {};
G.Park.Art = (() => {
  const R = G.Park.ArtReduce; // the shared reduction (js/park/art-reduce.js, loaded before this file)
  const GROUPS = [
    "props",
    "icons",
    "items",
    "buildings",
    "tiles",
    "fx",
    "scenes",
    "biomes",
  ];
  const BASE = "assets/park/";
  const PER_ART = 2; // reduced pixels per art pixel
  const RES = [1, 2]; // the resolutions that have prepared files

  // The pack's cell size in art pixels per group; props have a table below (and the decor catalog's own sizes).
  const CELL = {
    icons: [16, 16],
    items: [24, 24],
    biomes: [24, 24],
    tiles: [16, 16],
    buildings: [48, 48],
    scenes: [256, 96],
    fx: [32, 32],
    props: [16, 16],
  };
  const PROP_CELL = [
    [/^site-(berries|ore|wood|cache)-/, [24, 24]],
    [/^site-herbs-/, [16, 16]],
    [/^camp-/, [32, 32]],
    [/^gate-/, [32, 48]],
    [/^egg-/, [24, 24]], // the eggs (egg-<type>, egg-mystery, egg-crack-1..3): upright, bottom centre on the anchor (docs/ART_PROMPTS.md 14)
  ];
  // Animated sheets of fx/ (frames side by side in one row): the whole sheet. hidden-glint is 4 frames of 16 x 16.
  const FX_CELL = [
    [/^hidden-glint$/, [64, 16]],
    [/^haz-[a-z_]+$/, [64, 16]], // a hazard patch: 4 frames of 16 x 16 side by side (docs/ART_PROMPTS.md 7.2 and 13.6; in fx/, or in tiles/ for the new biomes)
    [/^fx-hatch$/, [256, 32]], // the hatch flash: 8 frames of 32 x 32
    [/^fx-shiny-glint$/, [192, 32]], // the sparkle of a shiny: 6 frames of 32 x 32 (docs/ART_PROMPTS.md 15)
    [/^fx-shiny-reveal$/, [256, 32]], // the shiny reveal of a catch or a hatch: 8 frames of 32 x 32
    [/^fx-guardian-aura$/, [256, 32]], // the glow under a legend trail's guardian: 8 frames of 32 x 32 (docs/ART_PROMPTS.md 17)
  ];
  // How the visible pixels sit on the anchor, per group ('x' centred, 'y' bottom edge on the base). Icons, items, emblems and
  // scenes are laid out by the DOM / the caller, so they are not shifted.
  const FIT = { props: "xy", buildings: "xy", tiles: "x" };
  const SETTLE = 2; // screen pixels the visible bottom sits below the base point, like the code-drawn sprites (they end at y + 2)
  /** Hand-made corrections { "group/id": [dx, dy] } in screen pixels, added to the computed fit (empty: the fit is right). */
  const OVERRIDE = {};

  let listed = new Set(); // "group/id.png" of the delivered raw files
  let prepared = new Map(); // "group/id" -> { 1: { w, h, b }, 2: { w, h, b } }: the prepared files of ready/ ({ b } the visible box or null)
  let version = ""; // fingerprint of the prepared files (a cache-buster for them over http)
  // "group/id" -> { key, group, id, raw: slot, ready: { res: slot }, pic: Map(res -> picture), red: Map(res -> canvas), off, urls, ex }
  // where a slot is { img, state: 'loading' | 'ready' | 'failed' } of one file.
  const cache = new Map();
  const waiting = []; // callbacks for "something loaded" (a redraw hint)

  // ---------------- pixels: the reduction and the bounding box (pure, tested; the code is art-reduce.js) ----------------

  const { reduceRGBA, boundsOf, isKey } = R;

  // The DOM side, in one place so tests can replace it (there is no canvas in node).
  const env = {
    canvas(w, h) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    },
    /** Can this page read the pixels of a picture it loaded? Not from file:, where the canvas of a file: image is tainted. */
    canRead: () => !(typeof location !== "undefined" && location.protocol === "file:"),
    /** The pixels of an image or canvas: { data, w, h }. Throws for a tainted canvas (a file: image): see canRead(). */
    pixels(img) {
      const w = img.naturalWidth || img.width,
        h = img.naturalHeight || img.height,
        c = env.canvas(w, h),
        x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      return { data: x.getImageData(0, 0, w, h).data, w, h };
    },
    /** A canvas that shows `r` ({ data, w, h }). */
    fromPixels(r) {
      const c = env.canvas(r.w, r.h),
        x = c.getContext("2d"),
        id = x.createImageData(r.w, r.h);
      id.data.set(r.data);
      x.putImageData(id, 0, 0);
      return c;
    },
  };

  // ---------------- the pack: sizes ----------------

  /** The asset's cell in ART pixels [w, h]: the decor catalog's own size, the pack's table, or the group's cell. */
  function size(group, id) {
    if (group === "props") {
      const base = id.replace(/-[abc]$/, ""),
        it = G.Park.DecorConfig && G.Park.DecorConfig.ITEMS[base];
      if (it) return it.art.slice();
      const hit = PROP_CELL.find(([re]) => re.test(id));
      if (hit) return hit[1].slice();
    }
    if (group === "fx" || group === "tiles") {
      const hit = FX_CELL.find(([re]) => re.test(id));
      if (hit) return hit[1].slice();
    }
    return (CELL[group] || CELL.props).slice();
  }

  /**
   * One picture of the pack reduced to `res` pixels per art pixel, from its decoded RGBA pixels. Pure (no DOM): this is what the
   * browser does with a raw file and what tools/prepare_park_art.js writes to ready/. → { data, w, h, bounds, raw }
   */
  const reduceRaw = (group, id, data, w, h, res = PER_ART) => R.reduceFor(data, w, h, size(group, id)[0], res);

  // ---------------- the manifest ----------------

  const FILE_RE = /^[a-z]+\/[A-Za-z0-9_\-]+\.png$/;
  const num = (v) => typeof v === "number" && isFinite(v) && v >= 0;

  /** The prepared-file table of a manifest, cleaned: "group/id" -> { res: { w, h, b: {x0,y0,x1,y1} | null } }. */
  function parseReady(ready) {
    const out = new Map();
    if (!ready || typeof ready !== "object") return out;
    for (const [key, byRes] of Object.entries(ready)) {
      if (!FILE_RE.test(key + ".png") || !GROUPS.includes(key.split("/")[0]) || !byRes || typeof byRes !== "object") continue;
      const m = {};
      for (const r of RES) {
        const a = byRes[r];
        if (Array.isArray(a) && a.length >= 2 && num(a[0]) && num(a[1]) && a[0] > 0 && a[1] > 0)
          m[r] = { w: a[0], h: a[1], b: a.length >= 6 && a.slice(2, 6).every(num) ? { x0: a[2], y0: a[3], x1: a[4], y1: a[5] } : null };
      }
      if (Object.keys(m).length) out.set(key, m);
    }
    return out;
  }

  /** Replaces the list of delivered files and prepared files (the loader reads the manifest; tests call this directly). */
  function setManifest(files, ready, ver) {
    listed = new Set(
      (Array.isArray(files) ? files : []).filter((f) => typeof f === "string" && FILE_RE.test(f) && GROUPS.includes(f.split("/")[0])),
    );
    prepared = parseReady(ready);
    version = typeof ver === "string" && /^[A-Za-z0-9]+$/.test(ver) ? ver : "";
    cache.clear();
  }
  const applyManifest = (m) => setManifest(m && m.files, m && m.ready, m && m.ver);

  /**
   * Finds the manifest and applies it; never throws and never logs: no manifest means no art.
   *  - assets/park/manifest.js already ran (window.PS_PARK_ART): used as it is. It is a plain script, so this also works on a page
   *    opened from file:, where a request for the .json is refused by the browser (and logged).
   *  - otherwise, over http only, assets/park/manifest.json is fetched. From a file: page without the script there is simply no art.
   */
  function loadManifest() {
    const pre = typeof globalThis === "object" && globalThis.PS_PARK_ART;
    if (pre && typeof pre === "object") {
      applyManifest(pre);
      return Promise.resolve(listed.size);
    }
    if (typeof fetch !== "function" || (typeof location !== "undefined" && location.protocol === "file:")) return Promise.resolve(0);
    return fetch(BASE + "manifest.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        applyManifest(m);
        return listed.size;
      })
      .catch(() => 0);
  }

  const has = (group, id) => listed.has(`${group}/${id}.png`) || prepared.has(`${group}/${id}`);
  const isHttp = () => typeof location !== "undefined" && /^https?:$/.test(location.protocol);

  // ---------------- loading ----------------

  /** The resolution whose prepared file serves `res`: itself, else the other one; 0 when the asset has none. */
  function readyRes(key, res) {
    const m = prepared.get(key);
    return !m ? 0 : m[res] ? res : m[res === 1 ? 2 : 1] ? (res === 1 ? 2 : 1) : 0;
  }
  const rawUrl = (group, id) => `${BASE}${group}/${id}.png`;
  /** URL of the prepared file: ready/<group>/<id>.png (2 px per art pixel) or ready/1x/<group>/<id>.png (1 px). */
  const readyUrl = (group, id, res) => `${BASE}ready/${res === 1 ? "1x/" : ""}${group}/${id}.png`;

  /** The cache entry of an asset the manifest knows (no request yet), or null. */
  function entry(group, id) {
    if (!has(group, id)) return null;
    const k = group + "/" + id;
    let e = cache.get(k);
    if (!e) {
      e = { key: k, group, id, raw: null, ready: {}, pic: new Map(), red: new Map(), off: null, urls: {}, ex: {} };
      cache.set(k, e);
    }
    return e;
  }

  /** Starts loading one file: a slot that turns 'ready' or 'failed' (quiet) and tells the waiting callbacks. */
  function startLoad(e, src) {
    const slot = { img: null, state: "loading" };
    if (typeof Image !== "function") return Object.assign(slot, { state: "failed" });
    const img = (slot.img = new Image());
    img.onload = () => {
      slot.state = "ready";
      waiting.forEach((f) => f(e.group, e.id));
    };
    img.onerror = () => (slot.state = "failed"); // quiet: the next source, or the code-drawn sprite, keeps being used
    img.src = src;
    return slot;
  }

  /**
   * Where the picture of `res` comes from right now, starting the request the first time: a slot of the prepared file, else of
   * the raw file (only where pixels can be read), else null. A failed prepared file falls through to the raw one.
   */
  function request(e, res) {
    const rr = readyRes(e.key, res);
    if (rr) {
      const s = e.ready[rr] || (e.ready[rr] = startLoad(e, readyUrl(e.group, e.id, rr) + (version && isHttp() ? "?v=" + version : "")));
      if (s.state !== "failed") return { slot: s, kind: "ready", res: rr };
    }
    if (!listed.has(e.key + ".png") || !env.canRead()) return null;
    return { slot: e.raw || (e.raw = startLoad(e, rawUrl(e.group, e.id))), kind: "raw", res };
  }

  /** The reduced picture of a loaded raw file at `res` pixels per art pixel (the raw image itself when it needs no reduction). */
  function reduced(e, res) {
    if (e.red.has(res)) return e.red.get(res);
    let out = e.raw.img;
    try {
      const nw = out.naturalWidth || out.width;
      if (R.factorFor(nw, size(e.group, e.id)[0], res) > 1) {
        const px = env.pixels(out);
        out = env.fromPixels(reduceRaw(e.group, e.id, px.data, px.w, px.h, res));
      }
    } catch (err) {
      out = e.raw.img; // a browser that refuses to read pixels: the raw picture, still drawn at the pack's size
    }
    e.red.set(res, out);
    return out;
  }

  /**
   * The picture of an asset to draw, or null (not delivered, still loading, or no source works). Starts loading on the first
   * call. `res` is the pixels per art pixel of the reduction (default 2: drawn at the pack's size x PX it is exactly 1:1 at
   * PX = 2). Prepared file first (no pixel is read), then the raw file reduced here, else null: see the header.
   */
  function image(group, id, res = PER_ART) {
    const e = entry(group, id);
    if (!e) return null;
    if (e.pic.has(res)) return e.pic.get(res);
    const r = request(e, res);
    if (!r || r.slot.state !== "ready") return null;
    const pic = r.kind === "ready" ? r.slot.img : reduced(e, res);
    if (r.kind === "ready") e.pic.set(res, pic);
    return pic;
  }

  /** Where the picture of an asset comes from: 'ready' (prepared file), 'raw' (reduced here) or null (code-drawn). For tests and status lines. */
  function source(group, id, res = PER_ART) {
    const e = entry(group, id),
      r = e && request(e, res);
    return r ? r.kind : null;
  }

  /** A URL (or data URL) of the same picture for an <img> in the DOM, or null while it is not available. */
  function url(group, id, res = PER_ART) {
    const img = image(group, id, res),
      e = cache.get(group + "/" + id);
    if (!img) return null;
    const k = "r" + res;
    if (e.urls[k] === undefined) {
      try {
        // a prepared file is an <img> (its src is the file); a reduced picture is a canvas, saved as a data URL
        e.urls[k] = img.toDataURL ? img.toDataURL("image/png") : img.src || null;
      } catch (err) {
        e.urls[k] = img.src || null;
      }
    }
    return e.urls[k];
  }

  /** Starts loading every delivered file of the given groups (idle time): later asks then find them ready. */
  function preload(groups) {
    const keys = new Set([...[...listed].map((f) => f.replace(/\.png$/, "")), ...prepared.keys()]);
    for (const k of keys) {
      const [g, id] = k.split("/");
      const e = groups.includes(g) && entry(g, id);
      if (e) request(e, PER_ART);
    }
  }

  // ---------------- anchoring ----------------

  const PXS = () => (G.Sprites && G.Sprites.PX) || 2;
  const ZERO = { dx: 0, dy: 0 };

  /**
   * {dx, dy} in screen pixels that puts the visible art on its anchor (FIT), plus any OVERRIDE; zero until it is loaded. The
   * visible box comes from the manifest for a prepared picture (no pixel is read), else from the reduced raw picture.
   */
  function offset(group, id) {
    const e = cache.get(group + "/" + id);
    if (!e) return ZERO;
    const m = prepared.get(e.key),
      mine = m && m[PER_ART];
    if (!mine && !(e.raw && e.raw.state === "ready")) return ZERO;
    if (!e.off) {
      const fit = FIT[group] || "",
        ov = OVERRIDE[group + "/" + id] || [0, 0];
      let dx = 0,
        dy = 0;
      if (fit) {
        try {
          let b, pw;
          if (mine) (b = mine.b), (pw = mine.w);
          else {
            const px = env.pixels(reduced(e, PER_ART));
            (b = boundsOf(px.data, px.w, px.h)), (pw = px.w);
          }
          const [aw, ah] = size(group, id),
            k = pw / aw; // pixels of the picture per art pixel
          if (b) {
            if (fit.includes("x")) dx = Math.round((aw / 2 - (b.x0 + b.x1) / 2 / k) * PXS());
            if (fit.includes("y")) dy = Math.round((ah - b.y1 / k) * PXS()) + SETTLE;
          }
        } catch (err) {
          /* no pixels to read: the plain bottom-centre anchor */
        }
      }
      e.off = { dx: dx + ov[0], dy: dy + ov[1] };
    }
    return e.off;
  }
  /** Draws `img` with its bottom center at (x, y), `w` x `h` ART pixels big (each shown as PX screen pixels); `off` moves it. */
  function drawAnchored(ctx, img, x, y, w, h, off) {
    const px = PXS(),
      o = off || ZERO;
    ctx.drawImage(
      img,
      Math.round(x - (w * px) / 2 + o.dx),
      Math.round(y - h * px + o.dy),
      w * px,
      h * px,
    );
  }

  /** Draws an asset anchored at (x, y) at the pack's size, fitted; false (and nothing drawn) when there is no art for it yet. */
  function draw(ctx, group, id, x, y) {
    const img = image(group, id);
    if (!img) return false;
    const [w, h] = size(group, id);
    drawAnchored(ctx, img, x, y, w, h, offset(group, id));
    return true;
  }

  /**
   * What the expedition module takes through G.Explore.Config.setArt (it does not know this loader): the picture, its size in art
   * pixels and its fit offset, or null. The descriptor is cached: the walk asks for it every frame.
   */
  function forExplore(group, id, res = PER_ART) {
    const img = image(group, id, res),
      e = img && cache.get(group + "/" + id);
    if (!img) return null;
    return e.ex[res] || (e.ex[res] = { img, w: size(group, id)[0], h: size(group, id)[1], dx: offset(group, id).dx, dy: offset(group, id).dy });
  }

  const api = {
    GROUPS,
    PER_ART,
    FIT,
    OVERRIDE,
    setManifest,
    loadManifest,
    has,
    image,
    source,
    url,
    size,
    offset,
    preload,
    reduceRGBA,
    reduceRaw,
    isKey,
    boundsOf,
    readyUrl,
    drawAnchored,
    draw,
    forExplore,
    env, // the DOM side (canvas creation and pixel reads): tests replace it
    /** Is any art delivered at all? (a cheap test before looking for one asset) */
    get any() {
      return listed.size > 0 || prepared.size > 0;
    },
    /** Called with (group, id) whenever an image finishes loading. */
    onLoad: (f) => waiting.push(f),
    /** How many files the manifest lists, and how many are loaded: for the status line of tests. */
    stats: () => {
      const all = [...cache.values()],
        slots = (e) => [e.raw, ...Object.values(e.ready)].filter(Boolean);
      return {
        listed: listed.size,
        loaded: all.filter((e) => slots(e).some((s) => s.state === "ready")).length,
        failed: all.filter((e) => slots(e).length && slots(e).every((s) => s.state === "failed")).length,
      };
    },
  };
  api.ready = loadManifest();
  return api;
})();
