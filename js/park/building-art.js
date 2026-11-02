/* ============ building-art.js — Pokemon Park: code-drawn sprites of the buildings and their construction sites ============
 * The delivered hand-made art (assets/park/buildings/, js/park/art.js) is optional and may not be there (a page that could not
 * load it, a file that failed, a pack without the building): the park must never show an empty plot. So every building id of
 * the pack has a compact code-drawn sprite here, in the project's pixel style (docs/ART_PROMPTS.md section 3): a 1 px dark
 * outline (#1b1528), light from the top-left, a small palette per building whose roof colour matches the delivered art, for
 * the finished building AND for its construction site. The map (js/park/map.js) draws the delivered art when it has it and
 * these sprites otherwise; an id nobody drew (a new building in habitats.js) gets the plain cottage, so a plot is never empty.
 *
 * LAYOUT, the same as the art version: a 48 x 48 ART pixel cell (3 x 3 tiles), centred on the 2 x 2 footprint of the plot, its
 * bottom on the door row below it. In cell pixels the walls stand on the footprint (x 8..39, y 3..34), the door is at the
 * bottom centre (x 21..26) and ends at y 39; the steps and the path to it lie in the door row (y 35..47).
 *
 *   IDS                           the building ids that have a sprite (the `art` ids of habitats.js BUILDINGS and the rest of the pack)
 *   SIZE                          [48, 48], the cell in art pixels (the same as Art.size('buildings', id))
 *   pixels(id, built)             the sprite as { data (RGBA), w, h }: pure, no canvas (tests read it)
 *   canvas(id, built)             the sprite as a cached <canvas> (an unknown id gives the plain cottage)
 *   draw(ctx, id, built, x, y)    draws it with its bottom centre on (x, y), like Art.draw (true: always draws something)
 */
G.Park = G.Park || {};
G.Park.BuildingArt = (() => {
  const W = 48,
    H = 48;
  const K = "#1b1528"; // the outline of the pack
  const SETTLE = 2; // screen pixels the visible bottom sits below the base point (the same as art.js)

  // ---------------- palettes: [light, mid, shade] unless said ----------------
  const WOOD = ["#8a5a30", "#6b4424", "#4a2e18"];
  const STONE = ["#a1aab4", "#7f8893", "#5e6670"];
  const SAND = ["#e6d6a0", "#d8c58a", "#c4b076"];
  const CREAM = ["#f6ebc8", "#e6d3a0", "#c2a870"];
  const ROOF = {
    blue: ["#4f7fd6", "#2c519f", "#1a3170"],
    purple: ["#a37de0", "#7a4fb0", "#4f2f80"],
    pink: ["#ff9ec4", "#e0668f", "#a8406a"],
    dark: ["#8a5a30", "#6b4424", "#3a2412"],
    orange: ["#f2a65a", "#d9803a", "#a85a28"],
    green: ["#5fc07a", "#3a7a4a", "#1c4a28"],
    gray: ["#a1aab4", "#7f8893", "#5e6670"],
  };

  // ---------------- a tiny painter on an RGBA buffer (no canvas: it runs in node too) ----------------
  const hexCache = {};
  const rgb = (hex) => hexCache[hex] || (hexCache[hex] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

  function painter() {
    const d = new Uint8ClampedArray(W * H * 4);
    const p = {
      d,
      px(x, y, hex) {
        x = Math.round(x);
        y = Math.round(y);
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        const o = (y * W + x) * 4,
          c = rgb(hex);
        d[o] = c[0];
        d[o + 1] = c[1];
        d[o + 2] = c[2];
        d[o + 3] = 255;
      },
      rect(x, y, w, h, hex) {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.px(x + i, y + j, hex);
      },
      /** Row y from x0 to x1 (inclusive). */
      span(y, x0, x1, hex) {
        for (let x = x0; x <= x1; x++) p.px(x, y, hex);
      },
      /** A filled ellipse (cut at row yMax), lit from the top-left with `pal` ([light, mid, shade]). */
      ellipse(cx, cy, rx, ry, pal, yMax = H) {
        for (let y = Math.floor(cy - ry); y <= Math.min(yMax, Math.ceil(cy + ry)); y++)
          for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
            const nx = (x - cx) / rx,
              ny = (y - cy) / ry;
            if (nx * nx + ny * ny > 1) continue;
            const lit = -nx * 0.6 - ny * 0.8;
            p.px(x, y, lit > 0.35 ? pal[0] : lit > -0.35 ? pal[1] : pal[2]);
          }
      },
      /** A pitched roof seen from the front: rows y0..y1 from the narrow top [t0, t1] to the wide eave [b0, b1] (inclusive). */
      roof(y0, y1, t0, t1, b0, b1, pal) {
        for (let y = y0; y <= y1; y++) {
          const t = (y - y0) / Math.max(1, y1 - y0),
            x0 = Math.round(t0 + (b0 - t0) * t),
            x1 = Math.round(t1 + (b1 - t1) * t),
            seam = (y - y0) % 3 === 2;
          for (let x = x0; x <= x1; x++) {
            let c = pal[1];
            if (y === y1) c = pal[2]; // the shadow under the eave
            else if (y === y0 || x <= x0 + 1) c = pal[0]; // top edge and the lit left side
            else if (x >= x1 - 1) c = pal[2];
            else if (seam && (x + y) % 4 !== 0) c = pal[2]; // shingle seams, staggered
            p.px(x, y, c);
          }
        }
      },
      /** A front wall: lit left edge, shaded right edge and foot; `planks` adds a horizontal seam every 4 rows. */
      wall(x0, y0, x1, y1, pal, planks) {
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            let c = pal[1];
            if (x === x0) c = pal[0];
            else if (x === x1 || y === y1) c = pal[2];
            else if (planks && (y - y0) % 4 === 3) c = pal[2];
            p.px(x, y, c);
          }
      },
      /** A wooden door with a frame, a lit left side and a knob; (x, y) is its top-left corner. */
      door(x, y, w, h) {
        p.rect(x, y, w, h, WOOD[2]);
        p.rect(x + 1, y + 1, w - 2, h - 1, WOOD[1]);
        p.rect(x + 1, y + 1, 1, h - 1, WOOD[0]);
        p.px(x + w - 3, y + Math.floor(h / 2), "#ffd23f");
      },
      /** A window: dark frame, glass (or a lit pane), a cross bar. */
      win(x, y, w, h, lit) {
        p.rect(x, y, w, h, WOOD[2]);
        p.rect(x + 1, y + 1, w - 2, h - 2, lit ? "#ffd23f" : "#9fd8ff");
        p.px(x + 1, y + 1, lit ? "#fff3b0" : "#e6f4ff");
        p.rect(x + Math.floor(w / 2), y + 1, 1, h - 2, WOOD[2]);
      },
      /** Two steps up to the door and the cobbled path in the door row below them. */
      approach(x0 = 19, x1 = 28) {
        p.rect(x0, 40, x1 - x0 + 1, 1, STONE[0]);
        p.rect(x0, 41, x1 - x0 + 1, 1, STONE[1]);
        p.rect(x0 + 1, 42, x1 - x0 - 1, 1, STONE[2]);
        for (let y = 43; y <= 46; y++) for (let x = x0 + 2; x <= x1 - 2; x++) p.px(x, y, (((x - x0) >> 1) + y) % 2 ? STONE[0] : STONE[1]);
      },
      /** A round bush of three tones, with optional berries (colour). */
      bush(cx, cy, r, berry) {
        p.ellipse(cx, cy, r, r * 0.8, ["#64b252", "#45943f", "#235a2b"]);
        if (berry) for (const [dx, dy] of [[-1, -1], [1, 0], [-1, 1], [0, 2]]) p.px(cx + dx * (r > 2 ? 2 : 1), cy + dy - 1, berry);
      },
      /** The 1 px dark outline around everything painted. */
      outline() {
        const a = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 0,
          edge = [];
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) if (!a(x, y) && (a(x + 1, y) || a(x - 1, y) || a(x, y + 1) || a(x, y - 1))) edge.push([x, y]);
        edge.forEach(([x, y]) => p.px(x, y, K));
      },
    };
    return p;
  }

  /** A cottage: roof on top of a front wall, a door at the bottom centre with its steps, the part every house shares. */
  function house(p, o) {
    p.wall(10, 20, 37, 39, o.wall, o.planks);
    p.roof(o.top || 8, 21, 16, 31, 6, 41, o.roof);
    p.door(21, 29, 6, 11);
    p.approach();
    return p;
  }

  // ---------------- the finished buildings (48 x 48 each) ----------------
  const BUILT = {
    "welcome-center"(p) {
      house(p, { roof: ROOF.blue, wall: CREAM });
      p.rect(24, 2, 1, 7, WOOD[2]); // the flag on the ridge
      p.rect(25, 2, 6, 4, "#ffd23f");
      p.rect(25, 2, 6, 1, "#fff0a0");
      p.px(30, 5, "#e0a21e");
      p.ellipse(24, 25, 3, 3, ["#e6f4ff", "#9fd8ff", "#4fb4ff"]); // the round window over the door
      p.span(25, 21, 27, WOOD[2]);
      p.win(13, 27, 5, 6);
      p.win(30, 27, 5, 6);
    },
    "berry-garden"(p) {
      // a small purple shed behind the garden
      p.wall(26, 15, 41, 31, WOOD, true);
      p.roof(8, 16, 29, 38, 24, 43, ROOF.purple);
      p.door(31, 22, 5, 9);
      // the garden bed with two rows of bushes
      p.rect(7, 32, 34, 9, "#6b4424");
      p.rect(7, 32, 34, 1, "#8a5a30");
      for (const [x, y] of [[11, 34], [18, 34], [30, 34], [37, 34], [11, 38], [18, 38], [30, 38], [37, 38]]) p.bush(x, y, 3, "#ff5f6d");
      // the fence round it, open at the middle (the gate on the door row)
      for (const y of [30, 41]) for (let x = 6; x <= 42; x += 6) if (!(x >= 18 && x <= 30 && y === 41)) p.rect(x, y - 1, 2, 4, WOOD[1]);
      p.rect(6, 41, 12, 1, WOOD[0]);
      p.rect(31, 41, 12, 1, WOOD[0]);
      p.rect(6, 32, 1, 9, WOOD[1]);
      p.rect(42, 32, 1, 9, WOOD[1]);
      p.approach(21, 26);
    },
    "care-center"(p) {
      house(p, { roof: ROOF.pink, wall: ["#fbf3ee", "#efe2dc", "#c9b6b0"] });
      p.rect(22, 11, 4, 9, "#ffffff"); // the white cross on the roof
      p.rect(19, 14, 10, 4, "#ffffff");
      p.rect(23, 12, 2, 7, "#e0403f");
      p.rect(20, 15, 8, 2, "#e0403f");
      p.rect(20, 22, 8, 6, "#ffffff"); // the red-cross sign over the door
      p.rect(23, 23, 2, 4, "#e0403f");
      p.rect(22, 24, 4, 2, "#e0403f");
      p.win(13, 27, 5, 6);
      p.win(30, 27, 5, 6);
      p.rect(12, 33, 7, 1, "#e0668f"); // flower boxes
      p.rect(29, 33, 7, 1, "#e0668f");
    },
    workshop(p) {
      house(p, { roof: ROOF.dark, wall: WOOD, planks: true });
      p.rect(31, 5, 5, 12, "#a8553a"); // the chimney, its smoke and the anvil
      p.rect(31, 5, 1, 12, "#cf7a55");
      p.rect(35, 5, 1, 12, "#6e3524");
      p.rect(30, 4, 7, 2, "#6e3524");
      p.rect(33, 2, 2, 1, "#c9d6ff");
      p.rect(32, 3, 2, 1, "#e6f4ff");
      p.rect(3, 38, 8, 2, "#3b4256"); // anvil base
      p.rect(2, 35, 10, 3, "#5e6670");
      p.rect(2, 35, 10, 1, "#a1aab4");
      p.rect(40, 27, 4, 13, WOOD[1]); // the tool rack
      p.rect(40, 27, 1, 13, WOOD[0]);
      p.rect(39, 29, 6, 1, WOOD[2]);
      p.px(40, 31, "#a1aab4");
      p.px(42, 31, "#a1aab4");
      p.win(13, 27, 5, 6, true);
      p.win(30, 27, 5, 6, true);
    },
    "research-lab"(p) {
      p.wall(9, 24, 38, 39, ["#dbe4ff", "#b6c4ec", "#8294c8"]);
      p.ellipse(24, 24, 17, 16, ROOF.blue, 24); // the dome
      p.rect(7, 24, 34, 1, "#1a3170");
      for (const y of [14, 19]) p.span(y, 14, 34, "#1a3170"); // panel seams
      p.rect(24, 8, 1, 16, "#1a3170");
      p.rect(23, 2, 2, 7, "#a1aab4"); // the antenna
      p.rect(23, 2, 1, 7, "#e6f4ff");
      p.rect(22, 1, 4, 2, "#ff5f6d");
      p.win(13, 28, 6, 7, true); // lit windows
      p.win(29, 28, 6, 7, true);
      p.rect(21, 29, 6, 11, "#5e6670"); // the steel door
      p.rect(22, 30, 4, 9, "#9fd8ff");
      p.rect(24, 30, 1, 9, "#4fb4ff");
      p.approach();
    },
    nursery(p) {
      house(p, { roof: ROOF.orange, wall: ["#ffe9a0", "#ffd86b", "#d9a93a"] });
      p.ellipse(15, 28, 3, 4.5, ["#fffbe8", "#f4ead0", "#d8c9a0"]); // the egg-shaped window
      p.rect(13, 28, 1, 1, "#ff9ec4");
      p.rect(16, 30, 1, 1, "#9fd8ff");
      p.win(30, 27, 5, 6);
      for (const [x, y, c] of [[11, 38, "#ff8ad8"], [14, 39, "#ffffff"], [32, 38, "#ffffff"], [35, 39, "#ff8ad8"]]) {
        p.px(x, y, c);
        p.px(x, y + 1, "#45943f");
      }
    },
    "training-yard"(p) {
      p.rect(5, 15, 38, 25, SAND[1]); // the sand
      p.rect(5, 15, 38, 1, SAND[0]);
      p.rect(5, 39, 38, 1, SAND[2]);
      for (const [x, y] of [[9, 36], [16, 30], [25, 34], [34, 20], [38, 33], [21, 21], [12, 24]]) p.px(x, y, SAND[2]);
      for (let x = 5; x <= 42; x += 8) p.rect(x, 12, 2, 5, WOOD[1]); // the back fence
      p.span(14, 5, 42, WOOD[0]);
      for (const y of [18, 28, 38]) p.rect(5, y - 3, 2, 5, WOOD[1]); // the sides
      for (const y of [18, 28, 38]) p.rect(41, y - 3, 2, 5, WOOD[1]);
      p.rect(14, 38, 2, 4, WOOD[1]); // the gate posts on the door row
      p.rect(32, 38, 2, 4, WOOD[1]);
      p.rect(14, 38, 1, 4, WOOD[0]);
      p.span(39, 16, 31, "#e6d3a0"); // the rope between them
      p.rect(11, 17, 5, 16, WOOD[1]); // the punching post
      p.rect(11, 17, 1, 16, WOOD[0]);
      p.rect(9, 20, 9, 7, "#e0403f");
      p.rect(9, 20, 9, 1, "#ff7a7a");
      p.rect(9, 26, 9, 1, "#8c2530");
      p.rect(9, 32, 9, 2, STONE[1]);
      p.rect(28, 30, 2, 7, WOOD[1]); // the hurdle
      p.rect(38, 30, 2, 7, WOOD[1]);
      p.rect(28, 31, 12, 2, "#ffffff");
      p.rect(31, 31, 3, 2, "#e0403f");
      p.rect(36, 31, 3, 2, "#e0403f");
      p.approach(21, 26);
    },
    "conservation-office"(p) {
      house(p, { roof: ROOF.green, wall: WOOD, planks: true });
      p.win(13, 27, 5, 6);
      p.win(30, 27, 5, 6);
      p.rect(4, 26, 2, 14, WOOD[1]); // the leaf sign on its post
      p.rect(2, 24, 9, 7, CREAM[1]);
      p.rect(2, 24, 9, 1, CREAM[0]);
      p.rect(2, 30, 9, 1, CREAM[2]);
      p.ellipse(6, 27, 3, 2, ["#64b252", "#3a7a4a", "#1c4a28"]);
      p.rect(6, 27, 3, 1, "#1c4a28");
    },
    "trade-station"(p) {
      p.rect(10, 14, 2, 26, WOOD[1]); // the posts
      p.rect(36, 14, 2, 26, WOOD[1]);
      p.rect(10, 14, 1, 26, WOOD[0]);
      p.rect(12, 20, 24, 14, WOOD[2]); // the dark back of the stall
      for (let y = 10; y <= 21; y++) {
        // the striped awning, wider at the bottom, with a scalloped edge
        const t = (y - 10) / 11,
          x0 = Math.round(10 - 4 * t),
          x1 = Math.round(37 + 4 * t);
        for (let x = x0; x <= x1; x++) p.px(x, y, ((x - 6) >> 2) % 2 ? "#f4f8ff" : "#ff5f6d");
      }
      for (let x = 6; x <= 41; x += 4) {
        p.rect(x, 22, 4, 1, ((x - 6) >> 2) % 2 ? "#f4f8ff" : "#ff5f6d");
        p.rect(x + 1, 23, 2, 1, ((x - 6) >> 2) % 2 ? "#f4f8ff" : "#ff5f6d");
      }
      p.rect(6, 10, 36, 1, "#ffb0b8");
      p.wall(9, 30, 38, 39, WOOD, true); // the counter
      p.rect(9, 29, 30, 2, WOOD[0]);
      for (const [x, c] of [[14, "#ff5f6d"], [19, "#ffd23f"], [24, "#5fe08a"], [29, "#4fb4ff"]]) p.rect(x, 26, 4, 4, c);
      p.rect(39, 31, 7, 9, "#8a5a30"); // crates
      p.rect(39, 31, 7, 1, "#b07a45");
      p.rect(39, 35, 7, 1, "#4a2e18");
      p.rect(40, 24, 6, 7, "#6b4424");
      p.rect(40, 24, 6, 1, "#8a5a30");
      p.rect(3, 24, 2, 16, WOOD[1]); // the sign with two arrows
      p.rect(1, 14, 9, 9, "#f4f8ff");
      p.rect(2, 16, 6, 1, "#2c519f");
      p.px(7, 15, "#2c519f");
      p.px(7, 17, "#2c519f");
      p.rect(3, 20, 6, 1, "#e0403f");
      p.px(3, 19, "#e0403f");
      p.px(3, 21, "#e0403f");
      p.approach(21, 26);
    },
    /** The plain cottage: a building nobody drew yet (a new id in habitats.js) still gets a house on its plot. */
    generic(p) {
      house(p, { roof: ROOF.gray, wall: CREAM });
      p.win(13, 27, 5, 6);
      p.win(30, 27, 5, 6);
    },
  };

  // ---------------- the construction sites: scaffold, half a wall, piles of planks and bricks, a hint of the roof ----------------
  /** Which kind of site a building has: a house frame, an open yard (fenced beds, sand) or a stall. */
  const SITE_KIND = { "berry-garden": "yard", "training-yard": "yard", "trade-station": "stall" };
  /** The colour of the roof it is going to have (the patch of finished shingles / cloth on the scaffold). */
  const SITE_ROOF = {
    "welcome-center": ROOF.blue,
    "berry-garden": ROOF.purple,
    "care-center": ROOF.pink,
    workshop: ROOF.dark,
    "research-lab": ROOF.blue,
    nursery: ROOF.orange,
    "training-yard": ROOF.dark,
    "conservation-office": ROOF.green,
    "trade-station": ROOF.pink,
    generic: ROOF.gray,
  };

  function piles(p) {
    for (let i = 0; i < 3; i++) {
      // planks stacked on the right, bricks on the left, both in front of the foundation
      p.rect(39, 37 - i * 2, 8, 2, WOOD[i % 2 ? 1 : 0]);
      p.rect(39, 38 - i * 2, 8, 1, WOOD[2]);
    }
    for (const [x, y] of [[2, 38], [5, 38], [8, 38], [3, 36], [6, 36], [4, 34]]) {
      p.rect(x, y, 3, 2, "#c0583c");
      p.rect(x, y, 3, 1, "#e07858");
    }
  }
  /** The stake and sign at the door row of every site (the banner has the colour of the building). */
  function stake(p, pal) {
    p.rect(23, 40, 2, 6, WOOD[1]);
    p.rect(19, 39, 10, 4, pal[1]);
    p.rect(19, 39, 10, 1, pal[0]);
    p.rect(19, 42, 10, 1, pal[2]);
    p.rect(26, 45, 4, 2, STONE[1]);
    p.rect(18, 46, 3, 1, STONE[2]);
  }

  const SITE = {
    house(p, roof) {
      p.rect(9, 33, 30, 7, STONE[1]); // the foundation slab
      p.rect(9, 33, 30, 1, STONE[0]);
      p.rect(9, 39, 30, 1, STONE[2]);
      for (let x = 9; x < 39; x += 5) p.rect(x, 35, 1, 3, STONE[2]); // its stones
      p.wall(10, 24, 22, 33, STONE, true); // half a wall of stone, on the left
      for (const x of [14, 18]) p.rect(x, 25, 1, 9, STONE[2]);
      for (const x of [10, 36]) p.rect(x, 12, 2, 28, WOOD[1]); // the front posts of the scaffold
      for (const x of [10, 36]) p.rect(x, 12, 1, 28, WOOD[0]);
      p.rect(10, 22, 28, 2, WOOD[1]); // the beams
      p.rect(10, 22, 28, 1, WOOD[0]);
      for (const [x0, x1] of [[10, 24], [24, 38]]) {
        // the rafters of the roof frame
        for (let x = x0; x <= x1; x++) {
          const t = (x - x0) / (x1 - x0),
            y = Math.round(x0 === 10 ? 22 - 14 * t : 8 + 14 * t);
          p.rect(x, y, 1, 2, WOOD[x0 === 10 ? 0 : 1]);
        }
      }
      p.rect(23, 6, 2, 4, WOOD[1]);
      for (const y of [14, 18]) p.span(y, 14 + (y === 14 ? 4 : 0), 34 - (y === 14 ? 4 : 0), WOOD[2]); // the battens
      p.rect(24, 8, 1, 14, WOOD[2]);
      for (let y = 11; y <= 20; y++) {
        // a patch of finished roof on the left slope
        const x0 = Math.round(10 + (22 - y) * 1.1),
          x1 = x0 + 6;
        for (let x = x0; x <= x1 && x < 23; x++) p.px(x, y, (y - 11) % 3 === 2 ? roof[2] : x === x0 ? roof[0] : roof[1]);
      }
      p.rect(37, 24, 2, 16, WOOD[2]);
      piles(p);
      stake(p, roof);
    },
    yard(p, roof) {
      p.rect(6, 22, 36, 18, "#8a5a30"); // turned earth
      p.rect(6, 22, 36, 1, "#b07a45");
      p.rect(6, 39, 36, 1, "#4a2e18");
      for (const [x, y] of [[10, 27], [17, 33], [24, 25], [31, 30], [37, 35], [13, 36], [28, 36]]) p.rect(x, y, 3, 1, "#6b4424");
      for (const [x, y] of [[6, 20], [40, 20], [6, 37], [40, 37]]) {
        // the corner stakes and the rope between them
        p.rect(x, y, 2, 6, WOOD[1]);
        p.rect(x, y, 1, 6, WOOD[0]);
      }
      p.span(21, 8, 39, "#e6d3a0");
      p.rect(7, 22, 1, 15, "#e6d3a0");
      p.rect(40, 22, 1, 15, "#e6d3a0");
      p.rect(27, 14, 2, 18, WOOD[1]); // a shovel stuck in the earth
      p.rect(24, 12, 8, 2, WOOD[0]);
      p.rect(25, 30, 5, 4, STONE[1]);
      p.rect(25, 30, 5, 1, STONE[0]);
      p.rect(15, 16, 8, 6, roof[1]); // a tarp over a heap of material
      p.rect(15, 16, 8, 1, roof[0]);
      p.rect(15, 21, 8, 1, roof[2]);
      piles(p);
      stake(p, roof);
    },
    stall(p, roof) {
      p.rect(10, 14, 2, 26, WOOD[1]); // four posts
      p.rect(36, 14, 2, 26, WOOD[1]);
      p.rect(10, 14, 1, 26, WOOD[0]);
      p.rect(10, 14, 28, 2, WOOD[0]); // the beam
      for (let y = 8; y <= 14; y++) for (let x = 10; x <= 22 - (14 - y); x++) p.px(x, y, y === 8 || x === 10 ? roof[0] : (x + y) % 5 === 0 ? roof[2] : roof[1]); // cloth being hung on one side
      p.wall(11, 30, 28, 39, WOOD, true); // half a counter
      p.rect(11, 29, 18, 2, WOOD[0]);
      p.rect(33, 24, 2, 16, WOOD[2]);
      piles(p);
      stake(p, roof);
    },
  };

  // ---------------- drawing ----------------
  const IDS = Object.keys(BUILT).filter((k) => k !== "generic");
  const SIZE = [W, H];
  const spriteId = (id) => (BUILT[id] && id !== "generic" ? id : "generic");

  /** The sprite as { data, w, h }: the finished building, or its construction site (`built` false). */
  function pixels(id, built = true) {
    const sid = spriteId(id),
      p = painter();
    if (built) BUILT[sid](p);
    else SITE[SITE_KIND[sid] || "house"](p, SITE_ROOF[sid] || ROOF.gray);
    p.outline();
    return { data: p.d, w: W, h: H };
  }

  // The DOM side, in one place so tests can replace it (there is no canvas in node).
  const env = {
    canvas: (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }),
  };
  const cache = new Map();
  /** The sprite as a cached <canvas> (one per id and state). */
  function canvas(id, built = true) {
    const k = spriteId(id) + (built ? "" : "-construction");
    let c = cache.get(k);
    if (!c) {
      const r = pixels(id, built);
      c = env.canvas(W, H);
      const x = c.getContext("2d"),
        im = x.createImageData(W, H);
      im.data.set(r.data);
      x.putImageData(im, 0, 0);
      cache.set(k, c);
    }
    return c;
  }

  /** Draws the sprite with its bottom centre on (x, y) at 48 x 48 art pixels, like Art.draw. Always draws (returns true). */
  function draw(ctx, id, built, x, y) {
    const px = (G.Sprites && G.Sprites.PX) || 2;
    ctx.drawImage(canvas(id, built), Math.round(x - (W * px) / 2), Math.round(y - H * px + SETTLE), W * px, H * px);
    return true;
  }

  return { IDS, SIZE, pixels, canvas, draw, env };
})();
