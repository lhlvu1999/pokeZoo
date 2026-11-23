/* ============ shiny-fx.js — Pokemon Park: the code-drawn sparkle of a shiny ============
 * Drawn in code, cheap and additive. The hand-made art of docs/ART_PROMPTS.md section 15 replaces it picture by picture, with no change at
 * the call sites: `fx/fx-shiny-glint` (6 frames of 32 x 32 side by side) and `fx/fx-shiny-reveal` (8 frames of 32 x 32).
 *
 *   mark(ctx, x, y, t, id, h)   the subtle twinkle of a shiny RESIDENT in the park scene: two tiny stars that blink around the body
 *   glint(ctx, x, y, t, k, ph)  one four-point star glint (rotating, with a soft pulse), as in the walk and the reveals
 *   reveal(ctx, w, h, p)        the burst of a shiny reveal (a catch report, a hatch): p 0..1 over the canvas
 *
 * "calm" (settings: less shaking and flashing) and prefers-reduced-motion make everything still: one steady star, no blinking.
 */
G.Park = G.Park || {};
G.Park.ShinyFx = (() => {
  const TAU = Math.PI * 2;
  /** Reduced motion: the game's own "calm" setting or the system's. */
  function calm() {
    try {
      if (G.Settings && G.Settings.get("calm")) return true;
      return !!(
        typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    } catch (e) {
      return false;
    }
  }
  /** A four-point star path of radius R centred on 0,0 (the points are sharp: the inner radius is a fifth). */
  function starPath(ctx, R) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? R * 0.2 : R;
      ctx[i ? "lineTo" : "moveTo"](
        Math.cos((i * Math.PI) / 4) * r,
        Math.sin((i * Math.PI) / 4) * r,
      );
    }
    ctx.closePath();
  }
  /** One star at (x, y): radius R, rotation, opacity (additive). */
  function star(ctx, x, y, R, rot, alpha) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(x, y);
    ctx.rotate(rot);
    starPath(ctx, R);
    ctx.fillStyle = "#fff6c0";
    ctx.fill();
    ctx.restore();
  }
  /** A picture of the hand-made art, or null. */
  const art = (id) =>
    G.Park.Art && G.Park.Art.image ? G.Park.Art.image("fx", id) : null;

  function glint(ctx, x, y, t, k = 1, ph = 0) {
    const still = calm();
    const img = art("fx-shiny-glint");
    if (img) {
      const fw = img.width / 6,
        f = still ? 2 : Math.floor(t * 9 + ph * 2) % 6;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(
        img,
        f * fw,
        0,
        fw,
        img.height,
        Math.round(x - 32 * k),
        Math.round(y - 32 * k),
        64 * k,
        64 * k,
      );
      ctx.restore();
      return;
    }
    const pulse = still ? 0.85 : 0.7 + 0.3 * Math.sin(t * 3.4 + ph);
    const R = (6 + 5 * pulse) * k;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(x, y, 0, x, y, R * 1.7);
    halo.addColorStop(0, "rgba(255,244,176,.45)");
    halo.addColorStop(1, "rgba(255,244,176,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, R * 1.7, 0, TAU);
    ctx.fill();
    ctx.restore();
    star(ctx, x, y, R, still ? 0.3 : t * 1.3 + ph, 0.95);
  }

  function mark(ctx, x, y, t, id, h = 30) {
    if (calm()) {
      star(ctx, x + h * 0.32, y - h * 0.15, 3.2, 0.2, 0.8); // one steady little star
      return;
    }
    for (let i = 0; i < 2; i++) {
      const ph = t * 0.85 + id * 1.7 + i * Math.PI;
      const blink = Math.max(0, Math.sin(ph));
      const slot = Math.floor(ph / Math.PI); // a new spot at every blink
      const a = id * 2.1 + i * 2.4 + slot * 1.9;
      star(
        ctx,
        x + Math.cos(a) * h * 0.38,
        y + Math.sin(a) * h * 0.34,
        1.5 + 3 * blink,
        t * 0.6 + a,
        blink * blink * 0.95,
      );
    }
  }

  /** The reveal burst on a canvas of w x h: rays and stars growing and fading over p = 0..1. */
  function reveal(ctx, w, h, p) {
    const img = art("fx-shiny-reveal");
    const cx = w / 2,
      cy = h / 2;
    if (img) {
      const fw = img.width / 8,
        f = Math.min(7, Math.floor(p * 8));
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(img, f * fw, 0, fw, img.height, 0, 0, w, h);
      ctx.restore();
      return;
    }
    const k = Math.min(w, h);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + p * 0.8;
      const d = k * (0.12 + 0.34 * p);
      star(
        ctx,
        cx + Math.cos(a) * d,
        cy + Math.sin(a) * d,
        k * 0.07 * (1 - p * 0.5),
        a,
        (1 - p) * 1.1,
      );
    }
    star(ctx, cx, cy, k * (0.16 + 0.22 * p), p * 1.5, Math.max(0, 1 - p * 0.9));
  }

  return { calm, glint, mark, reveal, star };
})();
