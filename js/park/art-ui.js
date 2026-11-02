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
 *
 * It only builds strings: the DOM shows them with `image-rendering: pixelated` (img.pix). Pictures load lazily; Art.onLoad
 * says when one arrived so the park can redraw the screens that showed the fallback meanwhile.
 */
G.Park = G.Park || {};
G.Park.ArtUI = (() => {
  const A = () => G.Park.Art;

  // ---------------- code-drawn icons of the park ----------------
  // The Bag and the Storage have no delivered icon yet (docs/ART_PROMPTS.md section 11 lists `bag` and `storage`): until the
  // art comes, these two 12x12 pixel maps (the format of js/ui/icons.js, whose own icons are never touched) stand in for them.
  // They are registered in G.Icons.UI so every code-drawn path (ico, G.Icons.html) finds them by name.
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
    bag: ["icons", "bag", "bag"], // not delivered yet: the code-drawn satchel above
    storage: ["icons", "storage", "storage"], // not delivered yet: the code-drawn crate above
    lock: ["icons", "lock", "star"], // the code-drawn set has no padlock: the old star stays as the fallback
    check: ["icons", "check", "check"],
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

  return {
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
