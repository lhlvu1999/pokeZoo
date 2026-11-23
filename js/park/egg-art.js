/* ============ egg-art.js — Pokemon Park: the eggs, drawn in code ============
 * No egg art exists yet, so the park draws its own (and the owner's PNGs replace it later, id by id: see docs/ART_PROMPTS.md section 14).
 * Everything here is PURE pixel work (no canvas, no DOM): a picture is { w, h, data } with `data` a Uint8ClampedArray of RGBA, so the same
 * code runs in a test, and the screens turn it into an SVG data URL (rects of one colour per row: crisp at any size, no canvas needed).
 *
 *   spec(dex)              { type, dex }: the species' PRIMARY type decides the colours, the dex number the pattern (deterministic)
 *   egg(spec, frame)       24 x 24: an upright egg whose bottom centre sits on the bottom row. frame 0 = whole, 1..3 = cracked
 *   mystery(frame)         the neutral cream egg with a gold "?" and a glint (the species is unknown until it hatches)
 *   flash(frame)           the hatch flash: 8 frames of 32 x 32 (a bright core, a ring and rays that fade)
 *   url(pic) / img(...)    the SVG data URL / the <img> markup of a picture
 *   art(spec, frame)       the DELIVERED picture when there is one (props/egg-<type>, egg-mystery, egg-crack-1..3), else the code-drawn one
 *   icons                  the 12 x 12 fallbacks of the egg icon and the six trait icons, registered in G.Icons.UI (icon-egg, trait-<id>)
 *
 * The delivered art ids (all in assets/park/): props/egg-<type> (18 types, 24 x 24), props/egg-mystery, props/egg-crack-1..3 (24 x 24, one
 * crack stage each, the same egg of the mystery type or the type of the egg: a neutral cracked egg), fx/fx-hatch (8 frames of 32 x 32 side by
 * side), icons/icon-egg and icons/trait-<id> (16 x 16).
 */
G.Park = G.Park || {};
G.Park.EggArt = (() => {
  const W = 24,
    H = 24;
  const TYPES = [
    "normal",
    "fire",
    "water",
    "grass",
    "electric",
    "ice",
    "fighting",
    "poison",
    "ground",
    "flying",
    "psychic",
    "bug",
    "rock",
    "ghost",
    "dragon",
    "dark",
    "steel",
    "fairy",
  ];
  const OUTLINE = "#1b1528";
  // [base, light, dark, spot] of each type's egg
  const COLORS = {
    normal: ["#e8dcc4", "#f7efe0", "#b9a98a", "#a08a5e"],
    fire: ["#f5a35a", "#ffd2a0", "#c9622a", "#e23d28"],
    water: ["#6fb4f0", "#b8dcff", "#3d78c0", "#2a56a8"],
    grass: ["#8fd16a", "#c8f0a8", "#52913a", "#3b7a2c"],
    electric: ["#f7dc4a", "#fff2a0", "#c9a21c", "#b07a10"],
    ice: ["#aee6f0", "#e2f8fc", "#72b4c4", "#4e8ca8"],
    fighting: ["#d96a4c", "#f2a58e", "#9a3e28", "#6e2a1a"],
    poison: ["#b878d8", "#e0b8f0", "#7e4a9a", "#5a2e78"],
    ground: ["#d4a864", "#ecd09c", "#94703a", "#6e4e22"],
    flying: ["#b6c6f2", "#e0e8fc", "#7e90c8", "#5a6ca8"],
    psychic: ["#f58bb8", "#ffc4dc", "#bd5584", "#8e3a62"],
    bug: ["#b0d048", "#dcec98", "#7a9a28", "#587418"],
    rock: ["#c4b490", "#e2d8c0", "#8a7a58", "#605238"],
    ghost: ["#8a7ab8", "#bcb0dc", "#5a4c88", "#3a2e64"],
    dragon: ["#7a8ce8", "#b4c0fa", "#4a58b0", "#e8924a"],
    dark: ["#7a6a62", "#a89890", "#4a3e3a", "#2a2220"],
    steel: ["#b8c4d0", "#e0e8f0", "#7c8a9a", "#566474"],
    fairy: ["#f8bcd8", "#ffe0ee", "#c888a8", "#f070a8"],
  };
  const MYSTERY = ["#f2e6c8", "#fff8e4", "#c8b890", "#d9a441"];
  const CRACK = "#3a2a2a",
    GLOW = "#fff6b0";

  const rgb = (hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  /** A small integer hash (pure, no Math.random): the same inputs always give the same number in [0, 1). */
  const hash = (a, b = 0, c = 0) => {
    let h =
      (Math.imul(a | 0, 374761393) +
        Math.imul(b | 0, 668265263) +
        Math.imul(c | 0, 2147483647) +
        1274126177) |
      0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (((h ^ (h >>> 16)) >>> 0) % 100000) / 100000;
  };
  const blank = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
  function put(pic, x, y, hex, a = 255) {
    if (x < 0 || y < 0 || x >= pic.w || y >= pic.h) return;
    const [r, g, b] = rgb(hex),
      i = (y * pic.w + x) * 4;
    pic.data[i] = r;
    pic.data[i + 1] = g;
    pic.data[i + 2] = b;
    pic.data[i + 3] = a;
  }
  const at = (pic, x, y) =>
    x < 0 || y < 0 || x >= pic.w || y >= pic.h
      ? 0
      : pic.data[(y * pic.w + x) * 4 + 3];

  // ---------------- the egg ----------------

  /** Is the pixel inside the egg? An egg: narrower at the top, round and wide at the bottom (bottom row 22 of 24). */
  function inside(x, y) {
    const cx = 11.5,
      cy = 14,
      dy = y + 0.5 - cy;
    const t = dy / (dy < 0 ? 10.4 : 9.2);
    if (Math.abs(t) > 1) return false;
    // the top is pointier than a plain ellipse (exponent 0.72), the bottom is round and wide: an egg, not a pill
    const half = dy < 0 ? 6.3 * Math.pow(1 - t * t, 0.72) : 7.2 * Math.sqrt(1 - t * t);
    return Math.abs(x + 0.5 - cx) <= half;
  }
  /** The six spot patterns (by dex number % 6): each yields the pixels of its spots as [x, y]. */
  function spots(dex) {
    const out = [];
    const kind = ((dex % 6) + 6) % 6,
      r = (i, j = 0) => hash(dex, i, 7 + j);
    if (kind === 0)
      for (let i = 0; i < 5; i++) {
        // dots
        const x = 7 + Math.floor(r(i) * 9),
          y = 6 + Math.floor(r(i, 1) * 13);
        out.push([x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]);
      }
    else if (kind === 1)
      for (let x = 3; x < 21; x++) {
        // a band
        out.push([x, 12], [x, 13]);
      }
    else if (kind === 2)
      for (let x = 4; x < 20; x++) {
        // a zigzag
        out.push([x, 10 + (Math.floor(x / 2) % 2) * 2]);
      }
    else if (kind === 3)
      for (let x = 6; x < 19; x += 4)
        for (let y = 5; y < 21; y++) {
          // stripes
          out.push([x, y]);
        }
    else if (kind === 4)
      for (let i = 0; i < 3; i++) {
        // blotches
        const x = 7 + Math.floor(r(i) * 9),
          y = 6 + Math.floor(r(i, 1) * 12);
        for (let dx = 0; dx < 3; dx++)
          for (let dy = 0; dy < 3; dy++)
            if (dx + dy < 4) out.push([x + dx, y + dy]);
      }
    else
      for (let i = 0; i < 12; i++)
        out.push([6 + Math.floor(r(i) * 12), 5 + Math.floor(r(i, 1) * 16)]); // freckles
    return out;
  }
  /** The cracks: the points of the jagged line from the top to the middle, and how many of them each frame shows. */
  const CRACK_PATH = [
    [12, 5],
    [11, 6],
    [12, 8],
    [10, 9],
    [11, 11],
    [9, 12],
    [11, 14],
    [10, 16],
    [12, 17],
    [11, 19],
  ];
  const CRACK_LEN = [0, 4, 7, 10];
  const BRANCH = [
    [12, 12],
    [14, 13],
    [15, 15],
    [14, 17],
  ];

  /** The pictures of one egg: `colors` = [base, light, dark, spot]; `pattern` = spot pixels (or none); `frame` 0..3 (cracks); `glint` adds the "?". */
  function paint(colors, pattern, frame, glint) {
    const pic = blank(W, H);
    const [base, light, dark, spot] = colors;
    const inn = (x, y) => inside(x, y);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!inn(x, y)) continue;
        const edge =
          !inn(x - 1, y) || !inn(x + 1, y) || !inn(x, y - 1) || !inn(x, y + 1);
        if (edge) {
          put(pic, x, y, OUTLINE);
          continue;
        }
        const dx = x - 11.5,
          dy = y - 14;
        let c = base;
        if (dx * 0.8 + dy < -7.4 && dx < 0)
          c = light; // the highlight, upper left
        else if (dx + dy * 0.6 > 6.4) c = dark; // the shade, lower right
        put(pic, x, y, c);
      }
    for (const [x, y] of pattern)
      if (
        at(pic, x, y) &&
        inn(x - 1, y) &&
        inn(x + 1, y) &&
        inn(x, y - 1) &&
        inn(x, y + 1)
      )
        put(pic, x, y, spot);
    if (glint) {
      // a gold question mark (5 x 7) and a white glint at the top left
      const Q = ["01110", "10001", "00001", "00110", "00100", "00000", "00100"];
      Q.forEach((row, j) =>
        [...row].forEach((v, i) => v === "1" && put(pic, 9 + i, 9 + j, spot)),
      );
      put(pic, 8, 6, "#ffffff");
      put(pic, 7, 7, "#ffffff");
      put(pic, 8, 8, "#ffffff");
    }
    if (frame > 0) {
      const n = CRACK_LEN[Math.min(3, frame)];
      for (let i = 0; i < n; i++) {
        const [x, y] = CRACK_PATH[i];
        if (frame === 3) {
          put(pic, x + 1, y, GLOW);
          put(pic, x - 1, y, GLOW);
        }
        put(pic, x, y, CRACK);
        if (i > 0) {
          const [px, py] = CRACK_PATH[i - 1]; // fill the step between two points so the line is whole
          put(pic, px, y, CRACK);
          if (py !== y) put(pic, x, py, CRACK);
        }
      }
      if (frame >= 3) for (const [x, y] of BRANCH) put(pic, x, y, CRACK);
    }
    return pic;
  }

  /** The type and pattern seed of a species: { type, dex } (the primary type; an unknown number is a plain 'normal' egg). */
  function spec(dex) {
    const d = G.DEX_BY && G.DEX_BY[dex];
    const type = d && TYPES.includes(d.types[0]) ? d.types[0] : "normal";
    return { type, dex: +dex || 0 };
  }
  /** The egg of a species ({ type, dex } from spec()) at a crack frame 0..3 (a number is taken as a dex). */
  function egg(s, frame = 0) {
    if (typeof s === "number") s = spec(s);
    const t = TYPES.includes(s.type) ? s.type : "normal";
    return paint(
      COLORS[t],
      spots(s.dex),
      Math.max(0, Math.min(3, frame | 0)),
      false,
    );
  }
  /** The mystery egg: cream, a gold "?" and a glint, at a crack frame 0..3. */
  const mystery = (frame = 0) =>
    paint(MYSTERY, [], Math.max(0, Math.min(3, frame | 0)), true);

  /** The hatch flash: frame 0..7 of 32 x 32: a bright core that grows, a ring that spreads and eight rays, all fading out at the end. */
  function flash(frame) {
    const f = Math.max(0, Math.min(7, frame | 0)),
      pic = blank(32, 32);
    const t = f / 7,
      fade = f < 5 ? 1 : 1 - (f - 4) / 4; // 1 for the first five frames, then out
    const a = Math.max(0, Math.round(255 * fade));
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const dx = x + 0.5 - 16,
          dy = y + 0.5 - 16,
          d = Math.hypot(dx, dy),
          ang = Math.atan2(dy, dx);
        const core = d < 3 + t * 9;
        const ring = Math.abs(d - (4 + t * 11)) < 1.2;
        const ray =
          d < 6 + t * 10 && d > 3 && Math.abs(Math.sin(ang * 4)) > 0.96;
        if (core)
          put(pic, x, y, d < 2 + t * 5 ? "#ffffff" : GLOW, Math.round(a * 0.9));
        else if (ring) put(pic, x, y, "#ffe46b", a);
        else if (ray) put(pic, x, y, "#fff6b0", Math.round(a * 0.8));
      }
    return pic;
  }

  // ---------------- pictures to markup ----------------

  /** An SVG document of a picture: one rect per run of a colour in a row (crisp, no canvas). */
  function svg(pic) {
    let out = "";
    for (let y = 0; y < pic.h; y++)
      for (let x = 0; x < pic.w;) {
        const i = (y * pic.w + x) * 4,
          a = pic.data[i + 3];
        if (!a) {
          x++;
          continue;
        }
        let n = 1;
        while (
          x + n < pic.w &&
          ["0", "1", "2", "3"].every(
            (k) => pic.data[i + n * 4 + +k] === pic.data[i + +k],
          )
        )
          n++;
        const hex =
          "#" +
          (
            (1 << 24) |
            (pic.data[i] << 16) |
            (pic.data[i + 1] << 8) |
            pic.data[i + 2]
          )
            .toString(16)
            .slice(1);
        out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${hex}"${a < 255 ? ` fill-opacity="${(a / 255).toFixed(2)}"` : ""}/>`;
        x += n;
      }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pic.w} ${pic.h}" shape-rendering="crispEdges">${out}</svg>`;
  }
  const cacheUrl = new Map();
  /** The SVG data URL of a picture (cached by `key` when one is given). */
  function url(pic, key) {
    if (key && cacheUrl.has(key)) return cacheUrl.get(key);
    const u = "data:image/svg+xml," + encodeURIComponent(svg(pic));
    if (key) cacheUrl.set(key, u);
    return u;
  }
  /** The ids of the delivered art of an egg: [group, id]. */
  const artId = (s, frame, isMystery) =>
    frame > 0
      ? ["props", "egg-crack-" + Math.min(3, frame)]
      : isMystery
        ? ["props", "egg-mystery"]
        : ["props", "egg-" + (typeof s === "number" ? spec(s) : s).type];

  /**
   * <img> markup of an egg at `size` CSS pixels tall: the delivered picture when there is one (js/park/art-ui.js), else the code-drawn egg.
   * `s` = a species number or spec() (ignored for a mystery egg), `o` = { frame, mystery, label, cls }.
   */
  function html(s, size = 48, o = {}) {
    const frame = o.frame | 0,
      isM = !!o.mystery;
    const [g, id] = artId(s, frame, isM);
    const AUI = G.Park.ArtUI;
    // a delivered cracked egg is neutral: it is only used for the mystery egg, so a typed egg keeps its own colours while it cracks
    const delivered =
      AUI && (frame === 0 || isM)
        ? AUI.html(g, id, size, o.label || "", "pk-egg " + (o.cls || ""))
        : "";
    if (delivered) return delivered;
    const pic = isM ? mystery(frame) : egg(s, frame);
    const key = isM
      ? "m" + frame
      : (typeof s === "number" ? spec(s) : s).type +
        ":" +
        (typeof s === "number" ? s : s.dex) +
        ":" +
        frame;
    const label = o.label ? o.label.replace(/[&<>"']/g, "") : "";
    return `<img class="pix pk-egg ${o.cls || ""}" src="${url(pic, key)}" width="${size}" height="${size}" alt="${label}" draggable="false">`;
  }
  /** The hatch flash frame as <img> markup (the code-drawn one: the delivered fx/fx-hatch sheet is used by the scene through CSS when present). */
  const flashHtml = (frame, size = 96, cls = "") =>
    `<img class="pix pk-flash ${cls}" src="${url(flash(frame), "f" + frame)}" width="${size}" height="${size}" alt="" draggable="false">`;

  // ---------------- 12 x 12 icons (the fallback of icon-egg and the six trait icons) ----------------

  /** Builds a 12 x 12 icon from a `fill(x, y)` that returns a palette char or '': the transparent pixels next to a filled one become the outline 'k'. */
  function iconRows(fill) {
    const f = (x, y) =>
      x < 0 || y < 0 || x > 11 || y > 11 ? "" : fill(x, y) || "";
    const rows = [];
    for (let y = 0; y < 12; y++) {
      let row = "";
      for (let x = 0; x < 12; x++)
        row +=
          f(x, y) ||
          (f(x - 1, y) || f(x + 1, y) || f(x, y - 1) || f(x, y + 1)
            ? "k"
            : ".");
      rows.push(row);
    }
    return rows;
  }
  const disc = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) <= r;
  const ICON_DEFS = {
    "icon-egg": {
      pal: { e: "#f2e6c8", h: "#fff8e4", s: "#c8b890", y: "#d9a441" },
      fill: (x, y) => {
        const cy = 6.2,
          dy = y - cy,
          t = dy / (dy < 0 ? 4.6 : 4.3);
        if (
          Math.abs(t) > 1 ||
          Math.abs(x - 5.5) > (dy < 0 ? 3 : 3.8) * Math.sqrt(1 - t * t)
        )
          return "";
        return x < 5 && y < 5
          ? "h"
          : (x + y) % 5 === 0 && y > 5
            ? "y"
            : x > 6 && y > 6
              ? "s"
              : "e";
      },
    },
    "trait-quick_bond": {
      pal: { r: "#ff5f6d", s: "#c23a4b", w: "#ffd3d8" },
      fill: (x, y) => {
        const X = (x - 5.5) / 4.6,
          Y = (5.2 - y) / 4.2;
        const v = Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y;
        return v <= 0
          ? x < 5 && y < 5
            ? "w"
            : x > 6 && y > 6
              ? "s"
              : "r"
          : "";
      },
    },
    "trait-keen_scout": {
      pal: { w: "#f4f8ff", b: "#4aa8ff", d: "#1b3a73" },
      fill: (x, y) => {
        const X = Math.abs(x - 5.5) / 5.2,
          Y = Math.abs(y - 5.5) / 3;
        if (X * X + Y * Y > 1) return "";
        return Math.hypot(x - 5.5, y - 5.5) <= 1.5
          ? "d"
          : Math.hypot(x - 5.5, y - 5.5) <= 2.8
            ? "b"
            : "w";
      },
    },
    "trait-swift_recovery": {
      pal: { g: "#7fe07f", h: "#d6ffd6", d: "#3f9f3f" },
      fill: (x, y) =>
        (x >= 4 && x <= 7 && y >= 1 && y <= 10) ||
        (y >= 4 && y <= 7 && x >= 1 && x <= 10)
          ? x + y < 8
            ? "h"
            : x + y > 12
              ? "d"
              : "g"
          : "",
    },
    "trait-green_thumb": {
      pal: { g: "#6fcf5a", d: "#3a8a3a", b: "#a06a3a" },
      fill: (x, y) => {
        if (x >= 5 && x <= 6 && y >= 4) return y >= 9 ? "b" : "d"; // the stem and the soil
        if (y >= 10) return x >= 2 && x <= 9 ? "b" : "";
        if (disc(3.2, 3.2, 2.7)(x, y) || disc(8.6, 3.2, 2.7)(x, y))
          return (x + y) % 4 === 0 ? "d" : "g";
        return "";
      },
    },
    "trait-bright_mind": {
      pal: { y: "#ffd23f", h: "#fff3a8", o: "#e89a1d" },
      fill: (x, y) => {
        const d = Math.hypot(x - 5.5, y - 5.5);
        const star =
          d <= 5 &&
          (Math.abs(x - 5.5) < 1.2 ||
            Math.abs(y - 5.5) < 1.2 ||
            d <= 2.4 ||
            Math.abs(Math.abs(x - 5.5) - Math.abs(y - 5.5)) < 0.9);
        return star ? (d < 1.6 ? "h" : x + y > 11 ? "o" : "y") : "";
      },
    },
    "trait-sunny_mood": {
      pal: { y: "#ffd23f", h: "#fff3a8", o: "#ff9d2e" },
      fill: (x, y) => {
        const d = Math.hypot(x - 5.5, y - 5.5);
        if (d <= 3.4) return x < 5 && y < 5 ? "h" : "y";
        const ang = Math.atan2(y - 5.5, x - 5.5);
        return d <= 5.6 && d > 4.2 && Math.abs(Math.sin(ang * 4)) > 0.92
          ? "o"
          : "";
      },
    },
  };
  /** The icons as { id: { pal, rows } } in the format of G.Icons.UI (js/ui/icons.js). */
  const icons = {};
  for (const id of Object.keys(ICON_DEFS))
    icons[id] = { pal: ICON_DEFS[id].pal, rows: iconRows(ICON_DEFS[id].fill) };
  // Registered once, so G.Icons.html('trait-quick_bond') and the park's ico() find the code-drawn fallback (a page with no G.Icons skips it).
  if (G.Icons && G.Icons.UI)
    for (const id of Object.keys(icons))
      if (!G.Icons.UI[id]) G.Icons.UI[id] = icons[id];

  return {
    W,
    H,
    TYPES,
    COLORS,
    MYSTERY,
    spec,
    spots,
    egg,
    mystery,
    flash,
    svg,
    url,
    html,
    flashHtml,
    artId,
    icons,
    hash,
  };
})();
