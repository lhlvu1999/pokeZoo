/* ============ view.js — Pokemon Park: the camera of the park scene (pan and zoom) ============
 * Pure maths, no DOM. A park of a few expansions no longer fits one screen, so the scene has a view the player moves:
 *
 *   LEVELS    the zoom steps, in DEVICE pixels per art pixel (one art pixel is PX = 2 world units). Whole and half steps only, and the
 *             scene is drawn without smoothing, so pixel art stays crisp at every step. Below 1 the art is shrunk (only used to
 *             see a very large map on a small screen).
 *   fit       the largest level at which the whole map is on screen. A view that was never moved stays "fitted": it refits when the
 *             window or the map changes (the first look of a park is exactly the framed map, as before).
 *   clamp     the view never leaves the map (plus a small dark margin); an axis on which the map is smaller than the screen is centred.
 *   keys      pan speed of the arrow keys, wheel and pinch thresholds (see park-ui.js).
 *
 * One transform serves everything: worldAt / tileAt turn a pointer into a world point or a tile (picking residents, the edit
 * ghost and selection, the expansion preview), screenAt does the reverse (panels beside an object), and sync() copies the view
 * into the shared G.Camera that the scene is drawn with (G.Camera.scale, .w, .h and .x/.y are the same numbers, so code that
 * still reads them agrees). The state of a view is { cx, cy, level, fitted }: a park keeps its own for the session.
 */
G.Park = G.Park || {};
G.Park.View = (() => {
  const PX = G.Sprites.PX;
  const LEVELS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6];
  const MARGIN = 16; // world units of dark margin the view may show around the map
  const KEYS = {
    panSpeed: 560,
    wheelStep: 60,
    pinchStep: 1.22,
    dragStart: 6,
    frameCap: 3,
  }; // px per second, wheel delta per level, distance ratio per level, px before a press is a drag, highest level of a framed area
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** A new view (no map, no size yet). */
  function create() {
    const s = {
      w: 0,
      h: 0,
      dpr: 1,
      cx: 0,
      cy: 0,
      level: 2,
      fitted: true,
      map: null,
    };
    /** CSS pixels per world unit at the current level. */
    const scale = () => s.level / (PX * s.dpr);
    const spanW = () => s.w / scale(),
      spanH = () => s.h / scale();

    /** The largest level at which `rect` ({ x, y, w, h } in world units, plus `pad` around it) fits the screen. */
    function levelFor(rect, pad = 0, cap = Infinity) {
      let best = LEVELS[0];
      for (const L of LEVELS) {
        const k = L / (PX * s.dpr);
        if (
          L <= cap &&
          (rect.w + 2 * pad) * k <= s.w &&
          (rect.h + 2 * pad) * k <= s.h
        )
          best = L;
      }
      return best;
    }

    /** Keeps the view over the map: an axis that is smaller than the screen is centred. */
    function clampView() {
      const m = s.map;
      if (!m || !s.w) return;
      const axis = (c, lo, hi, span) =>
        hi - lo <= span
          ? (lo + hi) / 2
          : clamp(c, lo + span / 2, hi - span / 2);
      s.cx = axis(s.cx, m.x - MARGIN, m.x + m.w + MARGIN, spanW());
      s.cy = axis(s.cy, m.y - MARGIN, m.y + m.h + MARGIN, spanH());
    }
    /** The whole map on screen, centred, at the largest level that fits it. */
    function fit() {
      s.fitted = true;
      if (!s.map || !s.w) return view;
      s.level = levelFor(s.map);
      s.cx = s.map.x + s.map.w / 2;
      s.cy = s.map.y + s.map.h / 2;
      clampView();
      return view;
    }

    const view = {
      LEVELS,
      get level() {
        return s.level;
      },
      get fitted() {
        return s.fitted;
      },
      get center() {
        return { x: s.cx, y: s.cy };
      },
      get size() {
        return { w: s.w, h: s.h, dpr: s.dpr };
      },
      get scale() {
        return scale();
      },
      /** The screen: CSS pixels and the pixel ratio. */
      resize(w, h, dpr = 1) {
        s.w = w;
        s.h = h;
        s.dpr = dpr || 1;
        return s.fitted ? fit() : (clampView(), view);
      },
      /** The map on screen: a world rect { x, y, w, h } (the walls included). A map that changed size keeps the view where it is. */
      setMap(rect) {
        s.map = rect;
        return s.fitted ? fit() : (clampView(), view);
      },
      fit,
      clamp: () => (clampView(), view),
      /** Moves the view by a drag of (dx, dy) CSS pixels: the map follows the pointer. */
      pan(dx, dy) {
        if (!dx && !dy) return view;
        s.fitted = false;
        s.cx -= dx / scale();
        s.cy -= dy / scale();
        clampView();
        return view;
      },
      /** Centres the view on a world point. */
      centerOn(x, y) {
        s.fitted = false;
        s.cx = x;
        s.cy = y;
        clampView();
        return view;
      },
      /** Moves the view the least it takes to show a world point with `pad` world units around it (a keyboard cursor going off screen). */
      reveal(x, y, pad = 48) {
        const v = view.visible();
        const dx =
          x - pad < v.x0 ? x - pad - v.x0 : x + pad > v.x1 ? x + pad - v.x1 : 0;
        const dy =
          y - pad < v.y0 ? y - pad - v.y0 : y + pad > v.y1 ? y + pad - v.y1 : 0;
        if (dx || dy) {
          s.fitted = false;
          s.cx += dx;
          s.cy += dy;
          clampView();
        }
        return view;
      },
      /** Moves to a level, keeping the world point under the screen point (sx, sy) where it is (the centre by default). */
      setLevel(level, sx = s.w / 2, sy = s.h / 2) {
        const L = LEVELS.includes(level)
          ? level
          : LEVELS.reduce((a, b) =>
              Math.abs(b - level) < Math.abs(a - level) ? b : a,
            );
        if (L === s.level) return view;
        const at = view.worldAt(sx, sy);
        s.level = L;
        s.fitted = false;
        s.cx = at.x - (sx - s.w / 2) / scale();
        s.cy = at.y - (sy - s.h / 2) / scale();
        clampView();
        return view;
      },
      /** One level in (dir > 0) or out (dir < 0) around a screen point. */
      zoom(dir, sx, sy) {
        const i = LEVELS.indexOf(s.level);
        return view.setLevel(
          LEVELS[clamp(i + (dir > 0 ? 1 : -1), 0, LEVELS.length - 1)],
          sx,
          sy,
        );
      },
      /** Shows a world rect: the largest level that fits it (at most `cap`), centred on it. */
      frame(rect, pad = 0, cap = KEYS.frameCap) {
        s.fitted = false;
        s.level = levelFor(rect, pad, cap);
        s.cx = rect.x + rect.w / 2;
        s.cy = rect.y + rect.h / 2;
        clampView();
        return view;
      },
      /** Screen point (CSS pixels inside the canvas) -> world point, and back. */
      worldAt: (sx, sy) => ({
        x: s.cx + (sx - s.w / 2) / scale(),
        y: s.cy + (sy - s.h / 2) / scale(),
      }),
      screenAt: (wx, wy) => ({
        x: (wx - s.cx) * scale() + s.w / 2,
        y: (wy - s.cy) * scale() + s.h / 2,
      }),
      /** The tile (of `ts` world units) under a screen point. */
      tileAt(sx, sy, ts) {
        const p = view.worldAt(sx, sy);
        return { x: Math.floor(p.x / ts), y: Math.floor(p.y / ts) };
      },
      /** The world rect on screen, with `pad` world units around it. */
      visible(pad = 0) {
        const sw = spanW(),
          sh = spanH();
        return {
          x0: s.cx - sw / 2 - pad,
          y0: s.cy - sh / 2 - pad,
          x1: s.cx + sw / 2 + pad,
          y1: s.cy + sh / 2 + pad,
        };
      },
      /** Copies the view into the shared camera the scene is drawn with. */
      sync(cam) {
        const k = scale();
        cam.dpr = s.dpr;
        cam.scale = k;
        cam.w = s.w / k;
        cam.h = s.h / k;
        cam.x = s.cx;
        cam.y = s.cy;
        cam.shake = 0;
        cam._sx = cam._sy = 0;
        return cam;
      },
      /** What a park keeps while it is not on screen (and what a walk's lending of the camera must give back). */
      state: () => ({ cx: s.cx, cy: s.cy, level: s.level, fitted: s.fitted }),
      restore(st) {
        if (!st) return view;
        s.cx = +st.cx || 0;
        s.cy = +st.cy || 0;
        s.level = LEVELS.includes(st.level) ? st.level : s.level;
        s.fitted = !!st.fitted;
        return s.fitted ? fit() : (clampView(), view);
      },
    };
    return view;
  }

  return { LEVELS, MARGIN, KEYS, create };
})();
