/* ============ art-ui.js — Pokemon Park: names -> hand-made art, for the interface ============
 * The park's screens ask for pictures by GAME names (a role, a status, a weather id, an item id, a biome) or by the
 * code-drawn icon names they always used ('coin', 'boot', 'type:grass'). This file turns each into the delivered
 * picture of assets/park/ (js/park/art.js) when there is one, and into the old code-drawn icon when there is not,
 * so a missing file is never a gap and never an error:
 *
 *   ico(name, size, label)       HTML of an icon. `name` is a pack id of icons/ ('park', 'res-herbs', 'role-scout'), a code-drawn
 *                                name that has a delivered twin ('coin' -> res-coin, 'ball' -> ball-poke) or any other G.Icons
 *                                name (unchanged: the PokéSurvivor icons are never touched). A pack-only name with no art
 *                                yet gives '' (nothing), never a wrong glyph. `label` becomes the alt text (default: decorative)
 *   item(id, size, label)        an evolution item or a ball tier ('great') from items/; falls back to the star
 *   emblem(biome, size)          the biome's medal (biomes/<id>), falling back to the type glyph of biomes.js `icon`
 *   role / status / weather / ability / temper / pers / res   the pack names of the game ids (pure, tested)
 *   sceneUrl(biomeId)            the catch-scene backdrop of a biome (scenes/<id>), or null
 *   sceneFallback(biomeId)       the code-drawn backdrop (an SVG as a CSS image) used while scenes/<id>.png does not exist
 *
 * It only builds strings: the DOM shows them with `image-rendering: pixelated` (img.pix). Pictures load lazily; Art.onLoad
 * says when one arrived so the park can redraw the screens that showed the fallback meanwhile.
 */
G.Park = G.Park || {};
G.Park.ArtUI = (() => {
  const A = () => G.Park.Art;

  // ---------------- code-drawn icons of the park ----------------
  // The Bag and the Storage icons are delivered (icons/bag, icons/storage) and win everywhere ico('bag') / ico('storage') is used. These
  // two 12x12 pixel maps (the format of js/ui/icons.js, whose own icons are never touched) are only the FALLBACK of a page without the
  // art (empty manifest, a file that failed): they are registered in G.Icons.UI so every code-drawn path (ico, G.Icons.html) finds them.
  const OWN_ICONS = {
    bag: {
      pal: { c: "#d9a066", d: "#8a5a30", y: "#ffd23f", h: "#f0c28a" },
      rows: [
        "....kkkk....",
        "...kddddk...",
        "...kd..dk...",
        "..kkkkkkkk..",
        ".khhhcccccck",
        "kchhccccccck",
        "kddddddddddk",
        "kccccyycccck",
        "kccccykyccck",
        "kcccccccccck",
        ".kcccccccck.",
        "..kkkkkkkk..",
      ],
    },
    storage: {
      pal: { l: "#c9d6ff", s: "#7f93c9", d: "#4a5a8c", y: "#ffd23f" },
      rows: [
        "............",
        ".kkkkkkkkkk.",
        "kllllllllllk",
        "ksssssssssdk",
        "kkkkkkkkkkkk",
        "ksssssssssdk",
        "ksssskkkssdk",
        "kssskyyyksdk",
        "ksssskkkssdk",
        "ksssssssssdk",
        "kddddddddddk",
        ".kkkkkkkkkk.",
      ],
    },
    // The four branches of the research tree (docs/ART_PROMPTS.md section 16): code-drawn until icons/research-<branch> is delivered.
    "research-habitat": {
      pal: { g: "#5fe08a", d: "#2f9a52", b: "#a8703a", w: "#c8ffd8" },
      rows: [
        "....kkkk....",
        "...kwgggk...",
        "..kwggggdk..",
        ".kwggggggdk.",
        ".kgggggggdk.",
        ".kggggggddk.",
        "..kgggdddk..",
        "...kkgdkk...",
        ".....kbk....",
        ".....kbk....",
        "..kkkkbkkkk.",
        "............",
      ],
    },
    "research-field": {
      pal: { b: "#4fb4ff", d: "#2a6fb0", w: "#e6f4ff", y: "#ffd23f" },
      rows: [
        "............",
        "...kkkkk....",
        "..kbwwwbk...",
        ".kbwwwwwbk..",
        ".kbwwkywbk..",
        ".kbwwwwwbk..",
        "..kbwwwbk...",
        "...kkkkkk...",
        "......kddk..",
        ".......kddk.",
        "........kdk.",
        ".........kk.",
      ],
    },
    "research-care": {
      pal: { r: "#ff5f6d", s: "#c23a4b", w: "#ffffff" },
      rows: [
        "............",
        ".kkk....kkk.",
        "krrrk..krrrk",
        "krrrrkkrrrsk",
        "krrwwrrwwrsk",
        "krrwwwwwwrsk",
        ".krrwwwwrsk.",
        "..krrwwrsk..",
        "...krrrsk...",
        "....krsk....",
        ".....kk.....",
        "............",
      ],
    },
    "research-ops": {
      pal: { y: "#ffd23f", o: "#c08a10", g: "#c9d6ff", d: "#7f93c9" },
      rows: [
        "............",
        "....kkkk....",
        ".kk.kggk.kk.",
        ".kgkkggkkgk.",
        "..kggyyggk..",
        "kkggyooyggkk",
        "kgggyooyggdk",
        "kkggkyykddkk",
        "..kggddddk..",
        ".kgkkddkkdk.",
        ".kk.kddk.kk.",
        "....kkkk....",
      ],
    },
  };
  if (G.Icons && G.Icons.UI)
    for (const k of Object.keys(OWN_ICONS))
      if (!G.Icons.UI[k]) G.Icons.UI[k] = OWN_ICONS[k];

  // ---------------- names ----------------

  // Navigation and bar icons whose code-drawn twin has another name: [group, id, fallback G.Icons name].
  const ALIAS = {
    // the old G.Icons names that mean the same thing as a delivered icon
    coin: ["icons", "res-coin", "coin"],
    crown: ["icons", "res-reputation", "crown"],
    book: ["icons", "res-research", "book"],
    user: ["icons", "account", "user"],
    trophy: ["icons", "achievements", "trophy"],
    ball: ["items", "ball-poke", "ball"],
    ball2: ["items", "ball-great", "ball2"],
    ball3: ["items", "ball-ultra", "ball3"],
    ball4: ["items", "ball-master", "ball4"],
    // the park's own names (what the bar and the popup headers ask for)
    park: ["icons", "park", "sprout"],
    residents: ["icons", "residents", "heart"],
    team: ["icons", "team", "friends"],
    expedition: ["icons", "expedition", "boot"],
    evolve: ["icons", "evolve", "up"],
    workshop: ["icons", "workshop", "star"],
    parks: ["icons", "parks", "sprout"],
    achievements: ["icons", "achievements", "trophy"],
    account: ["icons", "account", "user"],
    help: ["icons", "help", "book"],
    info: ["icons", "info", "star"],
    alert: ["icons", "alert", "flag"],
    sparkle: ["icons", "sparkle", "shiny"],
    close: ["icons", "close", "trash"],
    edit: ["icons", "edit", "edit"],
    pokedex: ["icons", "pokedex", "pokedex"],
    bag: ["icons", "bag", "bag"], // delivered; the code-drawn satchel above is the fallback
    storage: ["icons", "storage", "storage"], // delivered; the code-drawn crate above is the fallback
    lock: ["icons", "lock", "star"], // the code-drawn set has no padlock: the old star stays as the fallback
    check: ["icons", "check", "check"],
    // shiny encounters (docs/ART_PROMPTS.md section 15): the star icon (16 x 16) and the badge of the catch scene (24 x 24), with the code-drawn star as the fallback
    shiny: ["icons", "icon-shiny", "shiny"],
    "badge-shiny": ["items", "badge-shiny", "shiny"],
    // eggs and the Nursery: the delivered icons (icons/icon-egg, icons/trait-*), with the code-drawn ones of egg-art.js as the fallback
    "icon-egg": ["icons", "icon-egg", "icon-egg"],
    "trait-quick_bond": ["icons", "trait-quick_bond", "trait-quick_bond"],
    "trait-keen_scout": ["icons", "trait-keen_scout", "trait-keen_scout"],
    "trait-swift_recovery": ["icons", "trait-swift_recovery", "trait-swift_recovery"],
    "trait-green_thumb": ["icons", "trait-green_thumb", "trait-green_thumb"],
    "trait-bright_mind": ["icons", "trait-bright_mind", "trait-bright_mind"],
    "trait-sunny_mood": ["icons", "trait-sunny_mood", "trait-sunny_mood"],
    // the research tree: one icon per branch (docs/ART_PROMPTS.md section 16), with the code-drawn glyphs above as the fallback
    "research-habitat": ["icons", "research-habitat", "research-habitat"],
    "research-field": ["icons", "research-field", "research-field"],
    "research-care": ["icons", "research-care", "research-care"],
    "research-ops": ["icons", "research-ops", "research-ops"],
    // the legend trails (docs/ART_PROMPTS.md section 17): the crown of a guardian and one fragment icon per clue kind, with code-drawn glyphs as the fallback
    "icon-legend": ["icons", "icon-legend", "crown"],
    "clue-sighting": ["icons", "clue-sighting", "pokedex"],
    "clue-landmark": ["icons", "clue-landmark", "flag"],
    "clue-rescue": ["icons", "clue-rescue", "heart"],
    "clue-rare": ["icons", "clue-rare", "star"],
    "clue-rough": ["icons", "clue-rough", "wrain"],
    "clue-haul": ["icons", "clue-haul", "bag"],
    "clue-new": ["icons", "clue-new", "book"],
  };
  // The families of pack-only names (no code-drawn twin): res-coin... role-scout... st-burn... w-rain... ab-spot... ach-move...
  const PACK_ONLY = /^(res|role|pers|temper|st|w|ab|ach)-[a-z]+$/;

  /** [group, id, fallback] of an icon name, or null when it is an ordinary code-drawn name. */
  function refOf(name) {
    if (ALIAS[name]) return ALIAS[name];
    return PACK_ONLY.test(name) ? ["icons", name, null] : null;
  }

  /** Pack icon ids of the game's own ids (data, not strings built in the screens). */
  const role = (r) => "role-" + String(r || "").toLowerCase();
  const status = (s) => "st-" + s;
  const pers = (n) => "pers-" + String(n || "").toLowerCase();
  const temper = (t) => (t === "calm" ? "pers-calm" : "temper-" + t);
  const ABILITY = {
    spot: "ab-spot",
    soothe: "ab-soothe",
    forage: "ab-forage",
    calm: "ab-calm",
    power: "ab-power",
  };
  const ability = (id) => ABILITY[id] || "";
  // Resources of the expedition and the park: what the interface calls them -> res-*.
  const RES = {
    coins: "res-coin",
    coin: "res-coin",
    rep: "res-reputation",
    reputation: "res-reputation",
    rp: "res-research",
    research: "res-research",
    herbs: "res-herbs",
    ore: "res-ore",
    wood: "res-wood",
    medicine: "res-medicine",
    bait: "res-bait",
    tools: "res-tool",
    tool: "res-tool",
    stamina: "res-stamina",
    friendship: "res-friendship",
    steps: "res-steps",
    clues: "res-clue",
    clue: "res-clue",
    sightings: "res-sighting",
    sighting: "res-sighting",
  };
  const res = (k) => RES[k] || "";
  /** The achievement category icon (ach-trade, ach-move, ach-party, ach-story) of an achievement id (evolution-rules ids). */
  const achCat = (id) =>
    "ach-" +
    (/^(bond_trade|trade_with)/.test(id)
      ? "trade"
      : /^(learn_move|use_move|style_move|recoil_damage|damage_taken|stats_)/.test(
            id,
          )
        ? "move"
        : /^(party_with|coop_session|defeat_)/.test(id)
          ? "party"
          : "story");
  // The park's weather ids (biomes.js) as the pictures show them; anything else goes through the walk's own aliases.
  const PARK_WEATHER = {
    sun: "clear",
    sunbeams: "clear",
    breeze: "clear",
    clear: "clear",
    still: "clear",
    drizzle: "rain",
    rain: "rain",
    drip: "rain",
    mist: "fog",
    fog: "fog",
    draft: "chill",
    snow: "chill",
    flurry: "chill",
    blizzard: "chill",
    static: "storm",
    storm: "storm",
  };
  /** The weather icon of a park weather id (sun, drizzle, snow...) or an expedition one (clear, storm, heat, chill...): w-clear... */
  const weather = (id) => {
    const C = G.Explore && G.Explore.Config;
    return (
      "w-" +
      (PARK_WEATHER[id] || (C && C.weatherFrom && C.weatherFrom(id)) || "clear")
    );
  };

  // ---------------- markup ----------------

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  /**
   * Pixels per art pixel the picture needs at a CSS size: the 1:1 reduction (one pixel per art pixel) up to 1.5x the cell,
   * the 2x one for anything bigger. `cell` is the cell's longest side in art pixels (16 for an icon, 24 for an item...).
   */
  const resFor = (size, cell = 16) => (size <= cell * 1.5 ? 1 : 2);

  /**
   * <img> of a delivered picture at `size` CSS pixels tall (square cells: also wide), or '' while it is not there.
   * Cell shape comes from the pack (Art.size), so a wide scene is not squashed.
   */
  function html(group, id, size, label, cls = "") {
    const a = A();
    if (!a || !a.any) return "";
    const [cw, ch] = a.size(group, id),
      src = a.url(group, id, resFor(size, Math.max(cw, ch)));
    if (!src) return "";
    return `<img class="pix pk-art ${cls}" src="${src}" width="${Math.round((size * cw) / ch)}" height="${size}" alt="${label ? esc(label) : ""}" draggable="false">`;
  }

  /**
   * Icon HTML: the delivered picture, else the code-drawn twin, else (pack-only names) nothing. See the header. `fb` is the
   * code-drawn name to show when the picture is not delivered (it overrides the twin the table lists).
   */
  function ico(name, size = 16, label = "", fb = "") {
    const ref = refOf(name);
    if (!ref) return G.Icons.html(name, size); // a plain code-drawn name: never touched
    const fallback = fb || ref[2];
    return (
      html(ref[0], ref[1], size, label) ||
      (fallback ? G.Icons.html(fallback, size) : "")
    );
  }

  const BALL_ICON = {
    poke: "ball",
    great: "ball2",
    ultra: "ball3",
    master: "ball4",
  }; // ball tier -> its code-drawn icon

  /** Like ico(), for a picture that did not exist before: the delivered art or nothing (never a code-drawn stand-in). */
  function only(name, size = 16, label = "") {
    const ref = refOf(name);
    return ref ? html(ref[0], ref[1], size, label) : "";
  }

  /** An item (evolution item id) or a ball (tier id: poke, great, ultra, master) as HTML; the star / the code-drawn ball without art. */
  function item(id, size = 24, label = "") {
    const ball = BALL_ICON[id];
    return (
      html("items", ball ? "ball-" + id : id, size, label) ||
      G.Icons.html(ball || "star", size)
    );
  }

  /** A biome's medal: biomes/<id>, else its type glyph (biomes.js `icon`, like 'type:grass'). `biome` is a Biomes entry or an id. */
  function emblem(biome, size = 24, label = "") {
    const b = typeof biome === "string" ? G.Park.Biomes.get(biome) : biome;
    return html("biomes", b.id, size, label) || G.Icons.html(b.icon, size);
  }

  /** The catch-scene backdrop of a biome as a URL (the prepared file, or a data URL), or null (the scene keeps its own flat colours). */
  function sceneUrl(biomeId) {
    const a = A();
    return a && a.any ? a.url("scenes", biomeId, 2) : null;
  }

  // ---------------- the code-drawn catch-scene backdrop (until scenes/<id>.png is delivered) ----------------

  /** The silhouette of the distance as SVG paths, 256 x 96, in the biome's `look.far` colour (back layer lighter, front layer solid). */
  const SILHOUETTE = {
    hills: (c) => `<path fill="${c}" opacity=".55" d="M0 66 Q40 36 90 58 T180 52 T256 60 V70 H0Z"/><path fill="${c}" d="M0 70 Q50 48 110 66 T256 64 V72 H0Z"/>`,
    pines: (c) => {
      let d = "";
      for (let x = 4; x < 256; x += 17) d += `M${x - 8} 70 L${x} ${36 + ((x * 7) % 12)} L${x + 8} 70Z`;
      return `<path fill="${c}" opacity=".6" d="${d}"/>` + (() => { let e = ""; for (let x = 12; x < 256; x += 23) e += `M${x - 10} 72 L${x} ${44 + ((x * 5) % 10)} L${x + 10} 72Z`; return `<path fill="${c}" d="${e}"/>`; })();
    },
    shore: (c) => `<path fill="#6fa070" opacity=".6" d="M0 60 Q60 44 130 58 T256 56 V62 H0Z"/><rect x="0" y="58" width="256" height="10" fill="${c}"/><rect x="0" y="60" width="256" height="1" fill="#ffffff" opacity=".5"/>`,
    stalactites: (c) => {
      let top = "",
        bot = "";
      for (let x = 6; x < 256; x += 22) top += `M${x - 9} 0 L${x} ${16 + ((x * 3) % 20)} L${x + 9} 0Z`;
      for (let x = 14; x < 256; x += 31) bot += `M${x - 10} 70 L${x} ${48 + ((x * 3) % 10)} L${x + 10} 70Z`;
      return `<path fill="${c}" d="${top}"/><path fill="${c}" opacity=".85" d="${bot}"/>`;
    },
    pylons: (c) => {
      let d = "";
      for (const x of [30, 100, 170, 236]) d += `M${x - 7} 70 L${x - 1} 30 H${x + 1} L${x + 7} 70 H${x + 4} L${x} 40 L${x - 4} 70Z M${x - 12} 34 H${x + 12} V37 H${x - 12}Z`;
      return `<path fill="${c}" d="${d}"/><path stroke="${c}" stroke-width="1" fill="none" d="M18 35 Q65 48 88 35 M112 35 Q140 48 158 35 M182 35 Q210 48 224 35"/>`;
    },
    peaks: (c) =>
      `<path fill="${c}" opacity=".7" d="M0 70 L40 30 L70 56 L110 24 L160 66 L200 34 L256 68 V72 H0Z"/><path fill="#ffffff" opacity=".8" d="M40 30 L33 41 L40 38 L46 42Z M110 24 L102 38 L110 34 L118 40Z M200 34 L193 46 L200 42 L207 47Z"/>`,
    mangroves: (c) => {
      let d = "";
      for (let x = 10; x < 256; x += 30) d += `M${x - 14} 70 Q${x - 12} 56 ${x - 6} 52 Q${x - 14} 34 ${x} 32 Q${x + 14} 34 ${x + 6} 52 Q${x + 12} 56 ${x + 14} 70 H${x + 9} Q${x + 7} 58 ${x} 56 Q${x - 7} 58 ${x - 9} 70Z`;
      return `<path fill="${c}" d="${d}"/>`;
    },
    sea: (c) => `<rect x="0" y="48" width="256" height="20" fill="${c}"/><rect x="0" y="48" width="256" height="2" fill="#ffffff" opacity=".7"/><circle cx="196" cy="30" r="10" fill="#fff3b0" opacity=".9"/><path fill="#2d6a52" d="M30 70 Q34 50 30 40 Q40 44 50 38 Q42 46 36 48 Q38 58 38 70Z"/>`,
    dunes: (c) => `<path fill="${c}" opacity=".6" d="M0 62 Q50 40 110 60 T256 56 V72 H0Z"/><path fill="${c}" d="M0 70 Q70 52 140 68 T256 64 V74 H0Z"/>`,
  };
  /** CSS background-image of a biome's backdrop: a sky gradient, the silhouette of the distance and the ground strip (biomes.js `look`); null for an unknown biome. */
  function sceneFallback(biomeId) {
    const b = G.Park.Biomes.get(biomeId),
      l = b && b.look;
    if (!l) return null;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 96" preserveAspectRatio="none" shape-rendering="crispEdges"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.sky[0]}"/><stop offset="1" stop-color="${l.sky[1]}"/></linearGradient></defs><rect width="256" height="96" fill="url(#s)"/>${SILHOUETTE[l.sil](l.far)}<rect y="66" width="256" height="30" fill="${l.ground}"/><rect y="66" width="256" height="2" fill="#000" opacity=".18"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  return {
    sceneFallback,
    ico,
    only,
    item,
    emblem,
    html,
    refOf,
    ALIAS,
    OWN_ICONS,
    role,
    status,
    pers,
    temper,
    ability,
    res,
    achCat,
    weather,
    sceneUrl,
    resFor,
  };
})();
