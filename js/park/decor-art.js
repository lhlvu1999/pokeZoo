/* ============ decor-art.js — Pokemon Park: code-drawn sprites of the decoration, and how it is drawn ============
 * Every catalog item (decor-config.js) has a compact code-drawn sprite in the project's pixel style: a 1 px dark outline
 * (#1b1528), light from the top-left, a small palette per biome (docs/ART_PROMPTS.md section 3). Hand-made art from
 * assets/park/props/ (art.js) replaces a sprite as soon as its file is listed in the manifest. Sprites are painted at ART
 * resolution (1 px = PX screen pixels) and cached per (kind, variant, biome, turn). The three variants a, b, c differ by a mirror and a
 * tint. Seeded scenery that was never touched keeps the shared painters of G.Tiles (the exact look the park always had), and so
 * does a seeded prop that was only moved (`legacy`).
 *
 *   draw(ctx, rec, t)           one placed object; rec = { kind, variant, rot, legacy, mask, ax, ay, w, h, palette, biome }
 *   drawBase(ctx, o, t, pal)    a seeded prop, only when hand-made art exists for it (true when it drew)
 *   canvasFor(kind, variant, biome, rot)   the sprite as a canvas (the shop cards, the ghost, tests)
 */
G.Park = G.Park || {};
G.Park.DecorArt = (() => {
  const C = () => G.Park.DecorConfig;
  const K = "#1b1528"; // the outline of the pack
  const px = () => G.Sprites.PX;
  const hash = (x, y, s) => G.U.hash(x, y, s);

  // Palettes per biome (ART_PROMPTS section 3): leaf 4 tones dark -> light, wood, stone 3 tones, and the accent colours.
  const PAL = {
    meadow: {
      leaf: ["#235a2b", "#2f7535", "#45943f", "#64b252"],
      wood: ["#4a2e18", "#6b4424", "#8a5a30"],
      stone: ["#5e6670", "#7f8893", "#a1aab4"],
      pink: "#ff8ad8",
      sun: "#ffd23f",
      water: "#4fb4ff",
    },
    forest: {
      leaf: ["#1c4a28", "#2f5f35", "#3a6e3d", "#5fc07a"],
      wood: ["#3a2412", "#5b3b22", "#7a5130"],
      stone: ["#4f5a54", "#6f7b73", "#93a098"],
      pink: "#ff5f6d",
      sun: "#7dffb0",
      water: "#3a8fa8",
    },
    lake: {
      leaf: ["#2a5a3a", "#3a7a4a", "#4fa05a", "#5fe08a"],
      wood: ["#4a3a22", "#6b5a36", "#8a7646"],
      stone: ["#a89a66", "#c4b076", "#d8c58a"],
      pink: "#ff9ec4",
      sun: "#f4f8ff",
      water: "#4fb4ff",
    },
    cave: {
      leaf: ["#34374a", "#474b5c", "#5a5f73", "#7b8097"],
      wood: ["#2c2a3a", "#3c3a4e", "#54506a"],
      stone: ["#34374a", "#474b5c", "#5a5f73"],
      pink: "#c9a6ff",
      sun: "#f0a31e",
      water: "#4fb4ff",
    },
    power: {
      leaf: ["#2a3040", "#3b4256", "#566078", "#7d8aa8"],
      wood: ["#2a3040", "#3b4256", "#566078"],
      stone: ["#3b4256", "#566078", "#7a86a6"],
      pink: "#ffd23f",
      sun: "#ffd23f",
      water: "#4fb4ff",
    },
    cold: {
      leaf: ["#1f5a4a", "#2f7a62", "#c9d6ff", "#e6f4ff"],
      wood: ["#3a3040", "#5a4a58", "#7a6a78"],
      stone: ["#8fa8c0", "#b8cfe0", "#e6f4ff"],
      pink: "#9fd8ff",
      sun: "#e6f4ff",
      water: "#9fd8ff",
    },
  };
  // The four biomes of step 2 (same shape as above).
  Object.assign(PAL, {
    swamp: {
      leaf: ["#243a24", "#35552d", "#4a7a3a", "#6fa050"],
      wood: ["#2e2418", "#45341f", "#61492c"],
      stone: ["#4a4e44", "#666a5a", "#8a8e78"],
      pink: "#c8a0e8",
      sun: "#e8e0a0",
      water: "#3f6a58",
    },
    highland: {
      leaf: ["#1c4438", "#2d6a52", "#3f8a68", "#6fb892"],
      wood: ["#34281c", "#4d3a2c", "#6a523c"],
      stone: ["#6a707a", "#8b9099", "#b4bac4"],
      pink: "#c9a6ff",
      sun: "#f0c860",
      water: "#58a2da",
    },
    coast: {
      leaf: ["#2a6a3a", "#3f9a4a", "#5fc060", "#8be07f"],
      wood: ["#5a4528", "#8a6a40", "#b08a58"],
      stone: ["#8c7c66", "#bcae9c", "#e6dcc8"],
      pink: "#ff9ec4",
      sun: "#ffd23f",
      water: "#2fa6e0",
    },
    desert: {
      leaf: ["#2f5f2a", "#4f8f3c", "#6fb04e", "#9ad46e"],
      wood: ["#5a3a22", "#8a5a30", "#b88650"],
      stone: ["#7a4a2a", "#a2623b", "#d6a26a"],
      pink: "#ff7a9e",
      sun: "#ffd23f",
      water: "#3a9ad0",
    },
  });
  const pal = (biome) => PAL[biome] || PAL.meadow;
  const paletteIdx = (biome) => G.Tiles.paletteOf(G.Park.Biomes.get(biome).map.tiles);

  // ---------------- a tiny painter at art resolution ----------------
  class Paint {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.cv = document.createElement("canvas");
      this.cv.width = w;
      this.cv.height = h;
      this.c = this.cv.getContext("2d", { willReadFrequently: true });
    }
    rect(x, y, w, h, col) {
      this.c.fillStyle = col;
      this.c.fillRect(x, y, w, h);
    }
    px(x, y, col) {
      this.rect(x, y, 1, 1, col);
    }
    /** A shaded ellipse, light from the top-left: `s` = 3-4 tones dark -> light. */
    blob(cx, cy, rx, ry, s) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const nx = (x - cx) / rx,
            ny = (y - cy) / ry;
          if (nx * nx + ny * ny > 1) continue;
          const lit = -nx * 0.6 - ny * 0.8;
          this.px(
            x,
            y,
            s[
              Math.min(
                s.length - 1,
                Math.max(
                  0,
                  lit > 0.5
                    ? s.length - 1
                    : lit > 0.05
                      ? s.length - 2
                      : lit > -0.5
                        ? 1
                        : 0,
                ),
              )
            ],
          );
        }
    }
    /** A column that narrows to a point (crystals, spires, pines): base width `bw` at `y1`, tip at (cx, y0). */
    spire(cx, y0, y1, bw, s) {
      for (let y = y0; y <= y1; y++) {
        const hw = Math.round((bw * (y - y0)) / Math.max(1, y1 - y0));
        for (let x = cx - hw; x <= cx + hw; x++)
          this.px(
            x,
            y,
            x < cx ? s[Math.min(s.length - 1, 2)] : x === cx ? s[1] : s[0],
          );
        if (hw > 0) this.px(cx - hw, y, s[s.length - 1]);
      }
    }
    /** Adds the 1 px dark outline around everything painted. */
    outline() {
      const d = this.c.getImageData(0, 0, this.w, this.h).data,
        a = (x, y) =>
          x >= 0 &&
          y >= 0 &&
          x < this.w &&
          y < this.h &&
          d[(y * this.w + x) * 4 + 3] > 0;
      for (let y = 0; y < this.h; y++)
        for (let x = 0; x < this.w; x++)
          if (
            !a(x, y) &&
            (a(x + 1, y) || a(x - 1, y) || a(x, y + 1) || a(x, y - 1))
          )
            this.px(x, y, K);
      return this.cv;
    }
  }
  /** A canvas with room around the drawing for the outline. */
  const paint = (w, h) => new Paint(w, h);

  // ---------------- the painters: one per kind, (palette, variant index, turn) -> canvas ----------------
  const legacy = (type, bi) => G.Tiles.propSprite(bi, type, 0); // the shared painters of the endless world
  const copy = (src) => {
    const p = paint(src.width, src.height);
    p.c.drawImage(src, 0, 0);
    return p;
  };

  const P = {
    // The oak is the park's own tree (G.Tiles); the berry tree wears red berries on it.
    "tree-oak": (o) => legacy("tree", o.bi),
    "tree-berry": (o) => {
      const p = copy(legacy("tree", o.bi));
      [
        [9, 14],
        [16, 11],
        [21, 18],
        [12, 20],
        [18, 22],
        [8, 21],
        [15, 16],
      ].forEach(([x, y]) => (p.px(x, y, "#c23a4b"), p.px(x, y - 1, "#ff5f6d")));
      return p.cv;
    },
    "tree-dead": (o) => legacy("deadtree", o.bi),
    "tree-pine": (o) => pine(o, false),
    "tree-frost": (o) => pine({ pal: PAL.cold }, true),
    "bush-round": (o) => {
      const l = o.pal.leaf,
        p = paint(20, 15);
      p.blob(10, 9, 8, 5.5, l);
      p.blob(6, 8, 4.5, 4, l);
      p.blob(14, 8, 4.5, 4, l);
      return p.outline();
    },
    "bush-flower": (o) => {
      const p = copy(P["bush-round"](o));
      [
        [6, 5],
        [11, 3],
        [14, 7],
        [8, 9],
        [12, 10],
      ].forEach(
        ([x, y], i) => (
          p.px(x, y, i % 2 ? o.pal.sun : o.pal.pink),
          p.px(x + 1, y, "#fff3b0")
        ),
      );
      return p.cv;
    },
    "rock-small": (o) => {
      const s = o.pal.stone,
        p = paint(12, 9);
      p.blob(6, 5.5, 5, 3.5, s);
      p.px(4, 3, "#ffffff");
      return p.outline();
    },
    "rock-large": (o) => legacy("rock", o.bi),
    "rock-crystal": (o) => {
      const s = o.pal.stone,
        p = paint(20, 20);
      p.blob(10, 14, 8, 5, s);
      const cr =
        o.biome === "cave"
          ? ["#2a6fb0", "#4fb4ff", "#9fd8ff", "#e6f4ff"]
          : ["#4a7ab0", "#6fb4f0", "#b0e0ff", "#ffffff"];
      p.spire(10, 1, 13, 3, cr);
      p.spire(5, 5, 14, 2, cr);
      p.spire(15, 6, 14, 2, cr);
      return p.outline();
    },
    stalagmite: (o) => {
      const p = paint(12, 20);
      p.spire(6, 1, 18, 5, o.pal.stone);
      p.rect(3, 17, 7, 1, o.pal.stone[0]);
      return p.outline();
    },
    "flower-red": (o) => flowers(o, ["#ff5f6d", "#ffd3d8"]),
    "flower-yellow": (o) => flowers(o, ["#ffd23f", "#fff3b0"]),
    "flower-blue": (o) => flowers(o, ["#4fb4ff", "#d8f0ff"]),
    mushroom: (o) => {
      const p = paint(14, 12);
      for (const [x, y, r] of [
        [4, 8, 3],
        [9, 6, 4],
        [11, 9, 2],
      ]) {
        p.rect(x - 1, y, 2, 3, "#f4f0e0");
        p.blob(x, y - 0.5, r, r * 0.7, [
          "#a02838",
          "#d8404f",
          "#ff5f6d",
          "#ff8f98",
        ]);
        p.px(x - 1, y - 1, "#ffffff");
      }
      return p.outline();
    },
    "grass-tuft": (o) => legacy("grass", o.bi),
    reed: (o) => {
      const p = paint(12, 22);
      [
        [3, 20, 14],
        [6, 20, 17],
        [9, 20, 12],
      ].forEach(([x, y1, h], i) => {
        p.rect(x, y1 - h, 1, h, o.pal.leaf[i % 2 ? 3 : 2]);
        p.px(x - 1, y1 - h + 3, o.pal.leaf[1]);
        if (i === 1) p.rect(x - 1, y1 - h - 3, 3, 4, "#8a5a30");
      });
      return p.outline();
    },
    lily: (o) => {
      const p = paint(14, 9);
      p.blob(7, 5, 6, 3.4, ["#2a7a3a", "#3a9a4a", "#5fe08a"]);
      p.rect(7, 4, 1, 1, "#1b5a2a");
      p.blob(8, 3, 1.6, 1.4, ["#d8609a", "#ff8ad8", "#fff0f8"]);
      return p.outline();
    },
    snowdrift: () => {
      const p = paint(20, 10);
      p.blob(10, 6, 9, 4, ["#b8cfe0", "#c9d6ff", "#e6f4ff", "#ffffff"]);
      return p.outline();
    },
    bench: (o, rot) => {
      const w = o.pal.wood;
      if (rot & 1) {
        const p = paint(12, 20); // seen from the side
        p.rect(1, 6, 10, 10, w[1]);
        p.rect(1, 6, 10, 2, w[2]);
        p.rect(2, 16, 2, 3, w[0]);
        p.rect(8, 16, 2, 3, w[0]);
        p.rect(1, 2, 3, 12, w[2]);
        return p.outline();
      }
      const p = paint(22, 15);
      p.rect(1, 2, 20, 4, w[2]); // back
      p.rect(1, 6, 20, 5, w[1]);
      p.rect(1, 6, 20, 1, w[2]);
      p.rect(2, 11, 3, 3, w[0]);
      p.rect(17, 11, 3, 3, w[0]);
      return p.outline();
    },
    lamp: (o) => {
      const p = paint(10, 24);
      p.rect(4, 6, 2, 16, "#3c3a4e");
      p.rect(2, 21, 6, 2, "#54506a");
      p.rect(2, 1, 6, 6, "#ffe9a0");
      p.rect(3, 2, 2, 2, "#ffffff");
      p.rect(2, 0, 6, 1, "#54506a");
      return p.outline();
    },
    sign: (o, rot) => {
      const w = o.pal.wood,
        p = paint(14, 20);
      p.rect(6, 8, 2, 11, w[0]);
      p.rect(1, 2, 12, 8, w[2]);
      p.rect(1, 2, 12, 1, "#c8905a");
      p.rect(3, 5, 8, 1, w[0]);
      p.rect(3, 7, 5, 1, w[0]);
      return rot & 2 ? flip(p.outline()) : p.outline();
    },
    statue: (o) => {
      const s = o.pal.stone,
        p = paint(18, 24);
      p.rect(3, 19, 12, 4, s[1]);
      p.rect(3, 19, 12, 1, s[2]);
      p.blob(9, 12, 5, 7, s);
      p.blob(9, 5, 3.5, 3.5, s);
      p.px(7, 4, s[0]);
      p.px(11, 4, s[0]);
      return p.outline();
    },
    "pond-small": (o) => {
      const p = paint(34, 28),
        s = o.pal.stone;
      p.blob(17, 15, 16, 12, s);
      p.blob(17, 15, 13, 9, [o.pal.water, o.pal.water, "#9fd8ff"]);
      for (const [x, y] of [
        [10, 12],
        [11, 12],
        [22, 17],
        [23, 17],
        [17, 20],
      ])
        p.px(x, y, "#e6f4ff");
      return p.outline();
    },
    "path-dirt": (o) => tile(o, ["#7d6742", "#735e3b", "#86704a"], 0),
    "path-stone": (o) =>
      tile(o, [o.pal.stone[0], o.pal.stone[1], o.pal.stone[2]], 1),
    "path-wood": (o) =>
      tile(o, [o.pal.wood[1], o.pal.wood[0], o.pal.wood[2]], 2),
    feeder: (o) => {
      const w = o.pal.wood,
        p = paint(16, 15);
      p.rect(2, 7, 12, 6, w[1]);
      p.rect(2, 7, 12, 1, w[2]);
      p.rect(3, 12, 2, 2, w[0]);
      p.rect(11, 12, 2, 2, w[0]);
      p.rect(3, 4, 10, 3, "#2a2238");
      for (const x of [4, 7, 10])
        (p.px(x, 4, "#ff7a9e"), p.px(x + 1, 5, "#c23a6b"));
      return p.outline();
    },
    trough: (o) => {
      const s = o.pal.stone,
        p = paint(20, 12);
      p.rect(1, 3, 18, 8, s[1]);
      p.rect(1, 3, 18, 1, s[2]);
      p.rect(3, 4, 14, 3, o.pal.water);
      p.rect(4, 5, 4, 1, "#e6f4ff");
      p.rect(1, 9, 18, 2, s[0]);
      return p.outline();
    },
    shelter: (o) => {
      const w = o.pal.wood,
        p = paint(32, 28);
      p.rect(4, 14, 3, 12, w[0]);
      p.rect(25, 14, 3, 12, w[0]);
      p.rect(7, 16, 18, 9, "#2a2238");
      for (let y = 0; y < 12; y++)
        p.rect(
          2 + Math.floor(y * 0.6),
          2 + y,
          28 - Math.floor(y * 1.2),
          1,
          ["#d8b25c", "#c4a04e", "#b08c42"][Math.floor(y / 4)],
        );
      p.rect(2, 13, 28, 2, "#8a6a30");
      return p.outline();
    },
    nest: (o) => {
      const p = paint(20, 11);
      p.blob(10, 6, 9, 4, ["#8a6a30", "#b08c42", "#d8b25c"]);
      p.blob(10, 5, 6, 2.4, ["#6a4e22", "#8a6a30"]);
      for (const x of [3, 8, 14, 16]) p.px(x, 7, "#e8d08a");
      return p.outline();
    },
    "toy-ball": () => {
      const p = paint(14, 14);
      p.blob(7, 7, 6, 6, ["#c23a4b", "#ff5f6d", "#ff8f98"]);
      p.rect(1, 6, 12, 2, "#4fb4ff");
      p.rect(6, 1, 2, 12, "#ffd23f");
      p.px(4, 3, "#ffffff");
      return p.outline();
    },
    seesaw: (o, rot) => {
      const w = o.pal.wood;
      if (rot & 1) {
        const p = paint(12, 26);
        p.rect(4, 4, 4, 20, w[2]);
        p.rect(3, 12, 6, 5, "#54506a");
        p.rect(2, 3, 8, 3, "#ff5f6d");
        return p.outline();
      }
      const p = paint(28, 14);
      p.rect(2, 7, 24, 3, w[2]);
      p.rect(11, 8, 6, 5, "#54506a");
      p.rect(1, 5, 4, 3, "#ff5f6d");
      p.rect(23, 9, 4, 3, "#4fb4ff");
      return p.outline();
    },
    heater: (o) => {
      const s = o.pal.stone,
        p = paint(16, 18);
      p.rect(2, 8, 12, 9, s[1]);
      p.rect(2, 8, 12, 1, s[2]);
      p.rect(2, 15, 12, 2, s[0]);
      p.rect(4, 10, 8, 4, "#2a1a14");
      for (const [x, y, c] of [
        [5, 12, "#ff7b3d"],
        [8, 11, "#ffd23f"],
        [10, 12, "#ff5f6d"],
      ])
        p.rect(x, y, 2, 2, c);
      p.px(7, 6, "#ffd23f");
      p.px(9, 4, "#ff7b3d");
      return p.outline();
    },
    generator: (o) => {
      const p = paint(18, 20);
      p.rect(2, 8, 14, 11, "#566078");
      p.rect(2, 8, 14, 1, "#7d8aa8");
      p.rect(2, 17, 14, 2, "#3b4256");
      p.rect(4, 11, 6, 5, "#2a3040");
      p.rect(11, 11, 3, 3, "#ffd23f");
      p.rect(8, 3, 2, 5, "#7d8aa8");
      p.rect(6, 2, 6, 2, "#4fb4ff");
      p.px(7, 1, "#ffffff");
      return p.outline();
    },
    // ---- step 2: the items of one biome (ids and sizes: docs/ART_PROMPTS.md 13.5) ----
    "tree-palm": (o) => {
      const p = paint(34, 44),
        l = o.pal.leaf,
        w = o.pal.wood;
      for (let y = 14; y < 42; y++) {
        const k = (y - 14) / 28,
          cx = Math.round(18 - k * k * 7 - k * 2);
        p.rect(cx - 1, y, 3, 1, w[y % 4 === 0 ? 0 : 1]);
        p.px(cx + 1, y, w[2]);
      }
      p.rect(9, 41, 10, 1, w[0]);
      for (const [dx, dy, len] of [[-1, -0.35, 11], [1, -0.35, 11], [-1, 0.3, 10], [1, 0.3, 10], [0, -1, 7], [-0.5, -0.85, 9], [0.5, -0.85, 9]])
        for (let i = 0; i <= len; i++) {
          const t = i / len,
            x = Math.round(18 + dx * i * 1.15),
            y = Math.round(14 + dy * i * 0.9 + t * t * 6);
          p.px(x, y, l[t > 0.6 ? 3 : 2]);
          p.px(x, y + 1, l[t > 0.5 ? 1 : 0]);
        }
      p.blob(18, 14, 2.4, 2.2, w);
      return p.outline();
    },
    "tree-cactus": (o) => {
      const p = paint(28, 42),
        l = o.pal.leaf;
      const col = (x0, x1, y0, y1) => {
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            if (y < y0 + 2 && (x === x0 || x === x1)) continue;
            p.px(x, y, l[x === x0 ? 3 : x === x1 ? 0 : x === x0 + Math.floor((x1 - x0) / 2) ? 2 : 1]);
          }
      };
      col(11, 17, 4, 39);
      col(3, 6, 12, 23);
      col(4, 10, 21, 25);
      col(21, 24, 14, 27);
      col(18, 24, 25, 29);
      for (const [x, y] of [[12, 11], [16, 17], [13, 26], [15, 33], [4, 15], [22, 19]]) p.px(x, y, "#f4f0c8");
      p.px(14, 3, o.pal.pink);
      return p.outline();
    },
    "tree-mangrove": (o) => {
      const p = paint(38, 42),
        l = o.pal.leaf,
        w = o.pal.wood;
      for (const [bx, by, br] of [[19, 11, 9], [11, 14, 6], [27, 14, 6], [19, 6, 6]]) p.blob(bx, by, br, br * 0.9, l);
      p.rect(18, 15, 3, 14, w[1]);
      p.rect(18, 15, 1, 14, w[2]);
      for (const dir of [-1, 1, -0.55, 0.55])
        for (let i = 0; i <= 22; i++) {
          const t = i / 22,
            x = Math.round(19 + dir * 15 * Math.sqrt(t)),
            y = Math.round(22 + t * 17);
          p.px(x, y, w[2]);
          p.px(x + 1, y, w[0]);
        }
      return p.outline();
    },
    "bush-cactus": (o) => {
      const l = o.pal.leaf,
        p = paint(16, 16);
      p.blob(8, 9, 6, 6.5, l);
      for (const x of [5, 8, 11]) p.rect(x, 4, 1, 10, l[0]);
      for (const [x, y] of [[4, 7], [10, 6], [7, 11], [12, 10]]) p.px(x, y, "#f4f0c8");
      p.blob(8, 3, 2, 1.4, [o.pal.pink, o.pal.pink, "#fff0f8"]);
      return p.outline();
    },
    "bush-fern": (o) => {
      const l = o.pal.leaf,
        p = paint(22, 16);
      for (let k = -4; k <= 4; k++) {
        const len = 10 - Math.abs(k);
        for (let i = 0; i <= len; i++) {
          const t = i / len;
          p.px(Math.round(11 + k * t * 2.2), Math.round(14 - t * (len - 1) + t * t * 3), l[t > 0.5 ? 3 : 2]);
          if (i % 2) p.px(Math.round(11 + k * t * 2.2) + 1, Math.round(14 - t * (len - 1) + t * t * 3), l[1]);
        }
      }
      return p.outline();
    },
    "rock-pillar": (o) => spirePillar(o, 20, 40, [4, 8], 7, false),
    "rock-sandstone": (o) => spirePillar(o, 20, 40, [4, 7], 8, true),
    "rock-cairn": (o) => {
      const s = o.pal.stone,
        p = paint(16, 24);
      let y = 22;
      for (const [rx, ry] of [[6.5, 3.6], [5.2, 3.2], [4, 2.8], [2.8, 2.4]]) {
        p.blob(8, y - ry, rx, ry, s);
        y -= ry * 1.8;
      }
      p.px(7, 2, "#ffffff");
      return p.outline();
    },
    "flower-alpine": (o) => flowers(o, ["#c9a6ff", "#f4eaff"]),
    shells: (o) => {
      const p = paint(16, 10);
      for (const [x, y, c] of [[4, 6, "#ffd3e0"], [10, 5, "#fff0c8"], [13, 7, "#e8c8ff"]]) {
        p.blob(x, y, 3, 2.4, [o.pal.stone[0], o.pal.stone[1], c]);
        p.rect(x - 1, y - 2, 1, 3, o.pal.stone[0]);
        p.rect(x + 1, y - 2, 1, 3, o.pal.stone[0]);
      }
      return p.outline();
    },
    driftwood: (o) => {
      const w = o.pal.wood,
        p = paint(26, 14);
      p.rect(2, 7, 22, 4, w[1]);
      p.rect(2, 7, 22, 1, w[2]);
      p.rect(2, 10, 22, 1, w[0]);
      p.rect(8, 3, 2, 5, w[1]);
      p.rect(16, 4, 2, 4, w[1]);
      p.px(3, 9, w[0]);
      p.px(20, 8, w[0]);
      return p.outline();
    },
    "beach-umbrella": (o) => {
      const p = paint(26, 32);
      p.rect(12, 8, 2, 22, "#d6d0c0");
      for (let y = 0; y < 9; y++) {
        const hw = Math.round(Math.sqrt(1 - ((8 - y) / 9) ** 2 * 0.0 - ((y - 8) / 9) ** 2) * 12);
        for (let x = 13 - hw; x <= 13 + hw; x++) p.px(x, y + 1, Math.floor((x + 40) / 4) % 2 ? "#ff5f6d" : "#fff4e0");
      }
      p.px(13, 0, "#ffd23f");
      p.rect(4, 9, 18, 1, "#c23a4b");
      return p.outline();
    },
    "tide-pool": (o) => {
      const p = paint(34, 28),
        s = o.pal.stone;
      p.blob(17, 15, 16, 12, s);
      p.blob(17, 15, 13, 9, [o.pal.water, o.pal.water, "#9fe0ff"]);
      for (const [x, y, c] of [[11, 13, "#ff9a3d"], [21, 17, "#ff6a8a"]]) {
        p.rect(x - 1, y, 3, 1, c);
        p.rect(x, y - 1, 1, 3, c);
      }
      p.rect(15, 11, 3, 1, "#ffffff");
      return p.outline();
    },
    beacon: (o) => {
      const p = paint(14, 40);
      for (let y = 0; y < 28; y++) p.rect(3 + Math.floor(y * 0.12), 12 + y, 8 - Math.floor(y * 0.24), 1, Math.floor(y / 5) % 2 ? "#ff5f6d" : "#f4f0e8");
      p.rect(2, 8, 10, 4, "#3c3a4e");
      p.rect(4, 4, 6, 5, "#fff3b0");
      p.rect(5, 5, 2, 2, "#ffffff");
      p.rect(3, 2, 8, 2, "#c23a4b");
      return p.outline();
    },
    bones: (o) => {
      const p = paint(18, 10);
      p.blob(5, 5, 3.4, 2.8, ["#bdb59a", "#e0d9bf", "#f6f0dc"]);
      p.px(4, 4, "#2a2238");
      p.px(6, 4, "#2a2238");
      for (const x of [9, 11, 13, 15]) {
        p.rect(x, 3, 1, 5, "#e0d9bf");
        p.px(x + 1, 3, "#bdb59a");
      }
      p.rect(9, 7, 7, 1, "#bdb59a");
      return p.outline();
    },
    tumbleweed: (o) => {
      const w = o.pal.wood,
        p = paint(16, 16);
      p.blob(8, 8, 6.5, 6.5, [w[0], w[1], w[2]]);
      for (let k = 0; k < 7; k++) {
        p.px(2 + k * 2, 4 + (k % 3) * 3, w[0]);
        p.px(3 + k, 12 - (k % 4) * 2, w[2]);
      }
      p.rect(3, 7, 10, 1, w[0]);
      p.rect(7, 3, 1, 10, w[0]);
      return p.outline();
    },
    "shade-awning": (o) => {
      const w = o.pal.wood,
        p = paint(34, 28);
      p.rect(3, 12, 2, 14, w[1]);
      p.rect(29, 12, 2, 14, w[1]);
      for (let y = 0; y < 11; y++)
        for (let x = 1 + Math.floor(y * 0.4); x < 33 - Math.floor(y * 0.4); x++) p.px(x, 2 + y, Math.floor(x / 4) % 2 ? "#f4e2b4" : "#e8923d");
      p.rect(1, 13, 32, 1, w[0]);
      p.rect(6, 22, 22, 3, "rgba(0,0,0,.25)");
      return p.outline();
    },
    "mangrove-root": (o) => {
      const w = o.pal.wood,
        p = paint(26, 18);
      for (const [x0, dir] of [[4, 1], [10, -1], [16, 1], [21, -1]])
        for (let i = 0; i <= 14; i++) {
          const t = i / 14,
            x = Math.round(x0 + dir * 4 * Math.sin(t * 3.14 * 0.9)),
            y = Math.round(16 - Math.sin(t * 3.14) * 12 * 0.9 - (1 - t) * 0);
          p.px(x, Math.max(1, y), w[1]);
          p.px(x + 1, Math.max(1, y), w[2]);
        }
      p.rect(2, 16, 22, 1, w[0]);
      return p.outline();
    },
    "reed-cattail": (o) => P.reed(o),
    "lamp-bog": (o) => {
      const p = paint(12, 26);
      p.rect(5, 8, 2, 16, o.pal.wood[1]);
      p.rect(3, 23, 6, 2, o.pal.wood[0]);
      p.blob(6, 5, 3.6, 4, ["#4a9a7a", "#8fe8b4", "#e6fff0"]);
      p.px(5, 3, "#ffffff");
      p.rect(3, 9, 6, 1, o.pal.wood[0]);
      return p.outline();
    },
    "mud-wallow": (o) => {
      const p = paint(34, 22);
      p.blob(17, 12, 16, 9, ["#3a2a1c", "#5a4128", "#7a5a38"]);
      p.blob(17, 12, 12, 6, ["#2e2014", "#46321f", "#5a4128"]);
      for (const [x, y] of [[11, 10], [20, 14], [24, 9], [15, 15]]) {
        p.px(x, y, "#9a7a52");
        p.px(x + 1, y, "#caa878");
      }
      return p.outline();
    },
    "hot-spring": (o) => {
      const p = paint(34, 28),
        s = o.pal.stone;
      p.blob(17, 16, 16, 11, s);
      p.blob(17, 16, 13, 8, ["#3aa8b8", "#6fe8d8", "#c8fff4"]);
      for (const [x, y] of [[13, 7], [14, 5], [21, 6], [22, 3], [18, 4]]) p.px(x, y, "rgba(255,255,255,.8)");
      p.rect(14, 14, 3, 1, "#ffffff");
      return p.outline();
    },
    "climbing-wall": (o) => {
      const s = o.pal.stone,
        w = o.pal.wood,
        p = paint(32, 24);
      p.rect(2, 3, 28, 19, s[1]);
      p.rect(2, 3, 28, 1, s[2]);
      p.rect(2, 21, 28, 1, s[0]);
      p.rect(1, 2, 30, 2, w[2]);
      p.rect(1, 2, 2, 21, w[1]);
      p.rect(29, 2, 2, 21, w[1]);
      for (const [x, y, c] of [[7, 8, "#ff5f6d"], [13, 13, "#ffd23f"], [19, 7, "#4fb4ff"], [24, 15, "#5fe08a"], [10, 18, "#c9a6ff"], [21, 19, "#ff9a3d"]]) p.rect(x, y, 3, 2, c);
      return p.outline();
    },
    "wind-banner": (o) => {
      const p = paint(16, 32);
      p.rect(3, 2, 2, 28, o.pal.wood[1]);
      for (let x = 0; x < 10; x++) p.rect(5 + x, 3 + Math.round(Math.sin(x * 0.7) * 1.2), 1, 9, x % 5 < 3 ? o.pal.pink : "#fff4e0");
      p.px(3, 1, "#ffd23f");
      p.rect(1, 29, 6, 2, o.pal.wood[0]);
      return p.outline();
    },
    "tesla-coil": (o) => {
      const p = paint(22, 40);
      p.rect(3, 30, 16, 8, "#566078");
      p.rect(3, 30, 16, 1, "#7d8aa8");
      p.rect(3, 36, 16, 2, "#3b4256");
      for (let i = 0; i < 6; i++) p.rect(7 - (i < 3 ? 0 : 0) + Math.round(i * 0.4), 27 - i * 4, 8 - Math.round(i * 0.8), 3, i % 2 ? "#a8b4d0" : "#7d8aa8");
      p.blob(11, 4, 4.6, 4.2, ["#2a6fb0", "#4fb4ff", "#e6f4ff"]);
      for (const [x, y] of [[3, 2], [5, 0], [17, 3], [19, 1], [2, 8]]) p.px(x, y, "#fff3b0");
      return p.outline();
    },
    pylon: (o) => {
      const p = paint(26, 48);
      for (let i = 0; i < 42; i++) {
        const hw = Math.round(8 - i * 0.14);
        p.rect(13 - hw, 44 - i, 2, 1, "#566078");
        p.rect(13 + hw - 1, 44 - i, 2, 1, "#566078");
        if (i % 9 === 8) p.rect(13 - hw, 44 - i, hw * 2 + 1, 1, "#3b4256");
        else if (i % 9 < 8) p.px(13 - hw + 1 + Math.round(((i % 9) / 8) * (hw * 2 - 2)), 44 - i, "#7d8aa8");
      }
      p.rect(2, 2, 22, 2, "#7d8aa8");
      for (const x of [4, 12, 20]) p.rect(x, 0, 2, 3, "#4fb4ff");
      p.rect(3, 44, 20, 2, "#3b4256");
      return p.outline();
    },
    "ice-pillar": (o) => {
      const p = paint(22, 40);
      p.spire(11, 1, 37, 7, ["#5b83d6", "#9fd8ff", "#e6f4ff", "#ffffff"]);
      p.rect(3, 36, 16, 2, "#9fd8ff");
      p.px(9, 10, "#ffffff");
      p.px(10, 11, "#ffffff");
      p.rect(8, 22, 1, 6, "#5b83d6");
      return p.outline();
    },
    igloo: (o) => {
      const p = paint(34, 24);
      p.blob(17, 16, 15, 14, ["#9fb8d8", "#c9d6ff", "#e6f4ff", "#ffffff"]);
      p.rect(0, 16, 34, 7, "rgba(0,0,0,0)");
      for (let y = 6; y < 22; y += 5) p.rect(3, y, 28, 1, "#9fb8d8");
      for (const x of [9, 17, 25]) p.rect(x, 4, 1, 17, "#b8cfe0");
      p.blob(17, 21, 5, 6, ["#1b2a48", "#1b2a48", "#27406a"]);
      p.rect(0, 22, 34, 2, "#e6f4ff");
      return p.outline();
    },
  };
  // The Guardian shrine of each biome (legend trails): a 3 x 3 stone dais with two pillars, an altar bowl and a calm glow, in the palette of
  // the biome. 48 x 48 art pixels; hand-made art (props/guardian-shrine-<biome>) replaces it as soon as it is listed in the manifest.
  for (const b of G.Park.DecorConfig.SHRINE.biomes)
    P[G.Park.DecorConfig.SHRINE.idOf(b)] = (o) => {
      const s = o.pal.stone,
        p = paint(50, 50);
      p.rect(4, 38, 42, 8, s[1]);
      p.rect(4, 38, 42, 2, s[2]);
      p.rect(8, 33, 34, 6, s[1]);
      p.rect(8, 33, 34, 1, s[2]);
      p.rect(8, 38, 34, 1, s[0]);
      for (const x of [10, 36]) {
        p.rect(x, 12, 5, 22, s[1]);
        p.rect(x, 12, 1, 22, s[2]);
        p.rect(x + 4, 12, 1, 22, s[0]);
        p.rect(x - 1, 10, 7, 3, s[2]);
      }
      p.rect(15, 26, 20, 7, s[0]);
      p.rect(16, 24, 18, 3, s[2]);
      p.blob(25, 22, 7, 5, [o.pal.sun, o.pal.sun, "#fff6c8", "#ffffff"]);
      p.rect(24, 8, 2, 10, "rgba(255,246,200,.55)");
      p.px(25, 6, "#ffffff");
      for (const [x, y] of [[20, 14], [30, 12], [27, 17]]) p.px(x, y, o.pal.pink);
      return p.outline();
    };
  // Fences are drawn straight on the canvas (they join their neighbours), see drawFence.

  /** A tall stone pillar of `h` rows: narrow at the top, strata lines, a wider cap on a mesa (sandstone). */
  function spirePillar(o, w, h, [topHw, botHw], rows, cap) {
    const s = o.pal.stone,
      p = paint(w, h),
      cx = w / 2;
    for (let y = 1; y < h - 1; y++) {
      const hw = Math.round(topHw + ((botHw - topHw) * y) / h) + (cap && y < 5 ? 2 : 0);
      for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) {
        const lit = x < cx - hw * 0.3 ? 2 : x > cx + hw * 0.4 ? 0 : 1;
        p.px(x, y, y % rows === rows - 1 ? s[0] : s[lit]);
      }
    }
    p.rect(Math.round(cx - botHw) - 1, h - 2, botHw * 2 + 2, 1, s[0]);
    return p.outline();
  }
  /** A layered pine; `snow` caps each layer with white (the frosted pine). */
  function pine(o, snow) {
    const p = paint(26, 42);
    p.rect(11, 32, 4, 8, o.pal.wood[1]);
    p.rect(11, 32, 1, 8, o.pal.wood[0]);
    for (const [y0, y1, bw] of [[22, 34, 10], [12, 26, 8], [2, 17, 6]]) p.spire(13, y0, y1, bw, o.pal.leaf);
    if (snow) for (const [y, hw] of [[3, 1], [4, 2], [13, 3], [14, 4], [23, 5], [24, 6]]) p.rect(13 - hw, y, hw * 2 + 1, 1, "#f4f8ff");
    return p.outline();
  }
  function flowers(o, [c, hi]) {
    const p = paint(16, 12);
    for (const [x, y] of [[4, 7], [9, 4], [12, 8]]) {
      p.rect(x, y + 1, 1, 4, o.pal.leaf[2]);
      p.px(x - 1, y + 2, o.pal.leaf[1]);
      p.rect(x - 1, y - 1, 3, 3, c);
      p.px(x, y, hi);
    }
    return p.outline();
  }
  /** A 16x16 ground tile: pebbles (dirt), bricks (stone) or planks (wood); `s` = base, dark, light. */
  function tile(o, s, style) {
    const p = paint(16, 16);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const r = hash(x, y, 7 + style);
        let col = r < 0.25 ? s[1] : r > 0.85 ? s[2] : s[0];
        if (style === 1) {
          const off = (y >> 2) & 1 ? 4 : 0;
          col = y % 4 === 3 || (x + off) % 8 === 7 ? "#2a2f3e" : r < 0.4 ? s[1] : s[2];
        } else if (style === 2) col = y % 5 === 4 ? s[1] : x % 8 === 0 && y % 5 === 0 ? "#2a2238" : r < 0.2 ? s[1] : s[2];
        p.px(x, y, col);
      }
    return p.cv;
  }
  function flip(src) {
    const p = paint(src.width, src.height);
    p.c.translate(src.width, 0);
    p.c.scale(-1, 1);
    p.c.drawImage(src, 0, 0);
    return p.cv;
  }
  function tint(src, col) {
    const p = copy(src);
    p.c.globalCompositeOperation = "source-atop";
    p.rect(0, 0, src.width, src.height, col);
    return p.cv;
  }

  const sprites = new Map();
  /** The code-drawn sprite of an item as a canvas (cached). `rot` only matters for benches, signs and seesaws. */
  function canvasFor(kind, variant = "a", biome = "meadow", rot = 0) {
    const turn = rot & 3;
    const k = `${kind}|${variant}|${biome}|${turn}`;
    let cv = sprites.get(k);
    if (cv) return cv;
    const make = P[kind];
    if (!make) return null;
    const o = { pal: pal(biome), bi: paletteIdx(biome), biome };
    cv = make(o, turn);
    if (variant === "b") cv = flip(cv);
    else if (variant === "c") cv = tint(cv, "rgba(255,216,110,.16)");
    sprites.set(k, cv);
    return cv;
  }
  /** The sprite a seeded prop has always had, untouched: the shared painter and no variant. */
  const legacyFor = (kind, biome) => {
    const make = (kind === "tree-pine" && G.Tiles.BIOMES[paletteIdx(biome)].prop === "pine" ? { "tree-pine": "tree" } : {
      "tree-oak": "tree",
      "tree-berry": "tree",
      "tree-dead": "tree",
      "tree-palm": "tree", // the park-only palettes' own trees (tiles.js PARK_PROPS)
      "tree-cactus": "tree",
      "tree-mangrove": "tree",
      "rock-crystal": "tree",
      "rock-large": "rock",
      "grass-tuft": "grass",
    })[kind];
    return make ? G.Tiles.propSprite(paletteIdx(biome), make, 0) : null;
  };

  // ---------------- fences: posts and rails that join ----------------
  /** Draws one fence piece at its tile: a post at the centre and rails to the sides it joins (mask: N=1 E=2 S=4 W=8). */
  function drawFence(ctx, r) {
    const cx = r.ax,
      foot = r.ay - 7;
    const wood = ["#4a2e18", "#8a5a30", "#c8905a"];
    const rail = (dx, dy) => {
      // A rail towards (dx, dy): two boards at fence height; towards N/S it runs up the screen.
      for (const h of [17, 8]) {
        ctx.fillStyle = wood[0];
        if (dx) ctx.fillRect(dx > 0 ? cx : cx - 16, foot - h - 1, 16, 5);
        else ctx.fillRect(cx - 2, foot - h - 1 + (dy < 0 ? -16 : 0), 5, 17);
        ctx.fillStyle = wood[1];
        if (dx) ctx.fillRect(dx > 0 ? cx : cx - 16, foot - h, 16, 3);
        else ctx.fillRect(cx - 1, foot - h + (dy < 0 ? -16 : 0), 3, 16);
      }
    };
    const arms = {
      "fence-post": [
        [0, -1, 1],
        [1, 0, 2],
        [0, 1, 4],
        [-1, 0, 8],
      ].filter((a) => r.mask & a[2]),
      "fence-rail":
        r.rot & 1
          ? [
              [0, -1],
              [0, 1],
            ]
          : [
              [-1, 0],
              [1, 0],
            ],
      "fence-gate": [],
      "fence-corner": [
        [
          [0, 1],
          [1, 0],
        ],
        [
          [0, 1],
          [-1, 0],
        ],
        [
          [0, -1],
          [-1, 0],
        ],
        [
          [0, -1],
          [1, 0],
        ],
      ][r.rot & 3],
    }[r.kind];
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(cx, foot + 2, 9, 3, 0, 0, 6.2832);
    ctx.fill();
    // Rails behind the post first, those towards the viewer in front of it.
    const draw = (list) => list.forEach(([dx, dy]) => rail(dx, dy));
    draw(arms.filter((a) => a[1] <= 0));
    const post = (x) => {
      ctx.fillStyle = wood[0];
      ctx.fillRect(x - 4, foot - 23, 8, 26);
      ctx.fillStyle = wood[1];
      ctx.fillRect(x - 3, foot - 22, 6, 24);
      ctx.fillStyle = wood[2];
      ctx.fillRect(x - 3, foot - 22, 2, 22);
    };
    if (r.kind === "fence-gate") {
      // Two short posts and a gate board between them: it opens onto the way through.
      const v = r.rot & 1;
      for (const s of [-12, 12])
        v
          ? ((ctx.fillStyle = wood[1]),
            ctx.fillRect(cx - 3, foot - 22 + s, 6, 18))
          : post(cx + s);
      ctx.fillStyle = wood[2];
      if (v) ctx.fillRect(cx - 2, foot - 24, 4, 20);
      else ctx.fillRect(cx - 9, foot - 14, 18, 3);
    } else post(cx);
    draw(arms.filter((a) => a[1] > 0));
  }

  // ---------------- drawing ----------------
  /** The file of an asset in assets/park/props: tree-oak-a, bench... */
  const fileOf = (it, variant) =>
    it.variants.length ? `${it.id}-${variant}` : it.id;

  /** The hand-made picture of a kind when the owner delivered it (and it has loaded), else null. */
  function artImage(it, variant, rot) {
    const A = G.Park.Art;
    if (!A.any) return null;
    // Fence art has one orientation only: turned and corner pieces stay code-drawn.
    if (C().FENCES.includes(it.id) && it.id !== "fence-post" && (rot & 1 || it.id === "fence-corner")) return null;
    return A.image("props", fileOf(it, variant));
  }
  function artDraw(ctx, it, variant, rot, ax, ay) {
    const img = artImage(it, variant, rot);
    if (img) G.Park.Art.drawAnchored(ctx, img, ax, ay, it.art[0], it.art[1], G.Park.Art.offset("props", fileOf(it, variant)));
    return !!img;
  }

  /** One placed object. Shadows go under things that stand up; paths, ponds and lily pads lie flat on the ground. */
  function draw(ctx, r, t) {
    const it = C().ITEMS[r.kind];
    if (!it) return;
    if (!it.flat && it.solid && !C().FENCES.includes(r.kind)) {
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.beginPath();
      ctx.ellipse(r.ax, r.ay, r.w * 14, 5 + r.h * 2, 0, 0, 6.2832);
      ctx.fill();
    }
    if (artDraw(ctx, it, r.variant, r.rot, r.ax, r.ay)) return;
    if (C().FENCES.includes(r.kind)) return drawFence(ctx, r);
    // A seeded prop that only moved keeps the exact look it always had; a bought one is the variant it was bought as.
    // (the sprite is kept on the record: 300 objects must not build a cache key each, every frame)
    const cv = r._cv || (r._cv = r.legacy ? legacyFor(r.kind, r.biome) || canvasFor(r.kind, "a", r.biome, r.rot) : canvasFor(r.kind, r.variant, r.biome, r.rot));
    if (!cv) return;
    const w = cv.width * px(),
      h = cv.height * px();
    if (C().PATHS.includes(r.kind)) return void ctx.drawImage(cv, Math.round(r.ax - w / 2), Math.round(r.ay + 4 - h), w, h);
    // Everything else stands on its base point (bottom centre); a lily floats on its water tile.
    ctx.drawImage(cv, Math.round(r.ax - w / 2), Math.round(r.ay - h + (r.kind === "lily" ? 6 : 2)), w, h);
  }

  /** A seeded prop that was never touched: only drawn here when hand-made art exists for its kind (true when it did). */
  function drawBase(ctx, o, t, palette) {
    if (o.fixed || !G.Park.Art.any) return false;
    const it = C().ITEMS[o.type === "tree" ? C().BASE_KIND[G.Tiles.BIOMES[palette].prop] : C().BASE_KIND[o.type]];
    if (!it) return false;
    const variant = G.Park.Decor.variantFor(it, o.tx, o.ty);
    if (!artImage(it, variant, 0)) return false;
    if (o.type !== "grass") {
      ctx.fillStyle = "rgba(0,0,0,.3)";
      ctx.beginPath();
      ctx.ellipse(o.x, o.y, o.r * 1.1, o.r * 0.38, 0, 0, 6.2832);
      ctx.fill();
    }
    return artDraw(ctx, it, variant, 0, o.x, o.y);
  }

  /** Paints a sprite into a <canvas> of the DOM (the shop cards), fitted and centred, whatever its size. */
  function paintThumb(cv, kind, variant, biome, rot = 0) {
    const it = C().ITEMS[kind],
      c = cv.getContext("2d");
    c.clearRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = false;
    if (!it) return;
    const fence = C().FENCES.includes(kind);
    const src = (G.Park.Art.any && !fence && G.Park.Art.image("props", fileOf(it, variant))) || (fence ? null : canvasFor(kind, variant, biome, rot));
    if (!src) {
      // A fence has no sprite of its own: a post with its rails, drawn by the same code as in the park.
      c.save();
      c.scale(1.3, 1.3);
      drawFence(c, { kind, rot: kind === "fence-rail" || kind === "fence-gate" ? rot : 0, mask: kind === "fence-post" ? 10 : 0, ax: cv.width / 2.6, ay: cv.height / 1.3 - 1 });
      c.restore();
      return;
    }
    const sw = src.width || src.naturalWidth,
      sh = src.height || src.naturalHeight;
    const k = Math.max(0.5, Math.min((cv.width - 4) / sw, (cv.height - 4) / sh, 4));
    const s = sw > 64 ? k : Math.max(1, Math.floor(k)); // pixel art in whole multiples; a big delivered picture is simply fitted
    const w = Math.round(sw * s),
      h = Math.round(sh * s);
    c.drawImage(src, Math.round((cv.width - w) / 2), cv.height - h - 2, w, h);
  }

  return {
    PAL,
    canvasFor,
    legacyFor,
    draw,
    drawBase,
    drawFence,
    paintThumb,
    fileOf,
    paletteIdx,
  };
})();
