/* ============ bubbles.js — Pokemon Park: the speech bubbles and the partner's heart in the scene (code-drawn) ============
 * The scene shows ONE bubble at a time over the resident that speaks. A line that arrives while one is showing waits in a short queue (a higher
 * priority, a tap, takes the place at once); a stale line is dropped. The text is drawn in screen space with the readable font of the game, wrapped,
 * with a tail pointing at the speaker; it fades in and out and floats up a little. With "calm" (the game's setting) or the system's reduced motion
 * it does not float and does not fade slowly: it simply stands, then goes. Everything is cosmetic: a rule never reads it.
 *
 *   show(entry, now)     a line { rid, text, prio, at... } for the scene → true when it is showing or queued
 *   update(now)          expires the bubble and starts the next one → the bubble showing, or null
 *   current()            the bubble showing (or null)
 *   draw(ctx, pos, now)  `pos(rid)` → { x, y } in CSS pixels of the speaker's head (or null: the speaker is not in the scene) and the canvas size
 *   heart(ctx, x, y, t)  the partner's small heart marker over its name plate (still with calm)
 *   clear()              forgets everything (a park switch)
 */
G.Park = G.Park || {};
G.Park.Bubbles = (() => {
  const B = () => G.Park.BondConfig.BUBBLE;
  let cur = null; // { rid, text, prio, start, end, lines, w }
  let queue = [];

  /** The game's "calm" setting or the system's reduced motion. */
  function calm() {
    try {
      if (G.Settings && G.Settings.get("calm")) return true;
      return !!(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }

  function start(e, now) {
    cur = { rid: e.rid, text: e.text, prio: e.prio || 1, start: now, end: now + B().showMs, lines: null, event: e.event, name: e.name };
  }

  /** Shows a line: now when nothing is showing or its priority is higher, else queued (at most `queueMax`). */
  function show(e, now = Date.now()) {
    if (!e || !e.text) return false;
    if (!cur || cur.end <= now) {
      start(e, now);
      return true;
    }
    if ((e.prio || 1) > cur.prio || (e.prio || 1) >= 3) {
      queue = queue.filter((x) => (x.prio || 1) >= (e.prio || 1));
      start(e, now);
      return true;
    }
    if (queue.length >= B().queueMax) queue.shift();
    queue.push(e);
    return true;
  }

  /** Ends a bubble that is over and starts the next fresh one. */
  function update(now = Date.now()) {
    if (cur && cur.end <= now) cur = null;
    if (!cur)
      while (queue.length) {
        const e = queue.shift();
        if (now - (e.at == null ? now : e.at) <= B().staleMs) {
          start(e, now);
          break;
        }
      }
    return cur;
  }
  const current = () => cur;
  const clear = () => {
    cur = null;
    queue = [];
  };
  const queued = () => queue.length;

  // Chinese has no spaces: every CJK character is a place where a line may break, but a closing mark never starts a line.
  const CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/;
  const CLOSING = /^[，。！？、：；）”’…」』》]$/;
  const TOKENS = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]+|\s+/g;
  /** Breaks the text into lines no wider than `max` px with the context's current font (`width(text)` measures; the context's own by default). */
  function wrap(ctx, text, max, width = (s) => ctx.measureText(s).width) {
    const lines = [];
    let line = "",
      space = false;
    for (const w of String(text).match(TOKENS) || []) {
      if (/^\s+$/.test(w)) {
        space = true;
        continue;
      }
      const t = line ? line + (space ? " " : "") + w : w;
      if (line && width(t) > max && !CLOSING.test(w)) {
        lines.push(line);
        line = w;
      } else line = t;
      space = false;
    }
    if (line) lines.push(line);
    return lines;
  }
  /** The words of a line in the player's language (the page's translator, js/core/i18n.js): the whole sentence, before it is wrapped into rows. */
  const inLanguage = (text) => (G.I18n && G.I18n.lang !== "en" ? G.I18n.t(text) : text);

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * Draws the bubble showing. `view` = { w, h } of the canvas in CSS pixels, `pos(rid)` the speaker's head point in the same pixels (null = hidden).
   * The context must be in CSS pixels (the caller sets its transform).
   */
  function draw(ctx, view, pos, now = Date.now()) {
    update(now);
    if (!cur) return false;
    const at = pos(cur.rid);
    if (!at) return false;
    const still = calm();
    const age = now - cur.start,
      left = cur.end - now;
    const fade = still ? 1 : Math.max(0, Math.min(1, age / 150, left / B().fadeMs));
    if (fade <= 0) return false;
    const f = B().font;
    ctx.save();
    ctx.font = `${f}px ${G.FONT.sans}`;
    // In another language the rows are made of the translated sentence and measured and drawn without a second translation of each row.
    const rawMode = G.I18n && G.I18n.lang !== "en" && !!G.I18n.rawCanvas;
    const measure = (s) => (rawMode ? G.I18n.rawCanvas(ctx, "measureText", s) : ctx.measureText(s)).width;
    if (!cur.lines) cur.lines = wrap(ctx, inLanguage(cur.text), B().maxWidth, measure);
    const lh = Math.round(f * 1.3),
      pad = 8;
    const tw = Math.max(...cur.lines.map(measure));
    const bw = Math.ceil(tw) + pad * 2,
      bh = cur.lines.length * lh + pad * 2 - 2;
    const rise = still ? 0 : Math.min(6, age / 600);
    let x = Math.round(at.x - bw / 2),
      y = Math.round(at.y - bh - 14 - rise);
    x = Math.max(4, Math.min(view.w - bw - 4, x));
    y = Math.max(4, y);
    ctx.globalAlpha = fade;
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0a1430";
    ctx.fillStyle = "#fffaf0";
    roundRect(ctx, x, y, bw, bh, 8);
    ctx.fill();
    ctx.stroke();
    // the tail: a small triangle pointing at the speaker, kept inside the bubble's width
    const tx = Math.max(x + 14, Math.min(x + bw - 14, at.x));
    ctx.beginPath();
    ctx.moveTo(tx - 6, y + bh - 1);
    ctx.lineTo(tx + 6, y + bh - 1);
    ctx.lineTo(Math.max(x + 4, Math.min(x + bw - 4, at.x)), Math.min(y + bh + 10, at.y - 4));
    ctx.closePath();
    ctx.fillStyle = "#fffaf0";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fffaf0";
    ctx.fillRect(tx - 5, y + bh - 3, 10, 4); // hides the bubble's outline under the tail
    ctx.fillStyle = "#1b2440";
    ctx.textBaseline = "top";
    cur.lines.forEach((l, i) => (rawMode ? G.I18n.rawCanvas(ctx, "fillText", l, x + pad, y + pad - 1 + i * lh) : ctx.fillText(l, x + pad, y + pad - 1 + i * lh)));
    ctx.restore();
    return true;
  }

  /** The partner's heart (a small code-drawn heart over the name plate); it bobs a little, and stands still with calm. */
  function heart(ctx, x, y, t = 0) {
    const bob = calm() ? 0 : Math.sin(t * 3) * 1.5;
    const art = G.Park.Art && G.Park.Art.image ? G.Park.Art.image("icons", "mark-partner") : null; // the hand-made 16 x 16 mark, when it was delivered (docs/ART_PROMPTS.md section 18)
    if (art) ctx.drawImage(art, Math.round(x - 8), Math.round(y - 8 + bob), 16, 16);
    else if (G.Icons && G.Icons.draw) G.Icons.draw(ctx, "heart", Math.round(x - 6), Math.round(y - 6 + bob), 12);
    else {
      ctx.fillStyle = "#ff5f6d";
      ctx.beginPath();
      ctx.arc(x - 3, y + bob, 3.5, 0, 6.2832);
      ctx.arc(x + 3, y + bob, 3.5, 0, 6.2832);
      ctx.fill();
    }
  }

  return { show, update, current, clear, queued, draw, heart, calm, wrap };
})();
