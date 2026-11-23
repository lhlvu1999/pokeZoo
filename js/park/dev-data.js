/* ============ dev-data.js — Pokemon Park DEV MODE: every table, in one place ============
 * DEVELOPMENT PAGE ONLY. dev-park.html loads the dev scripts between the `dev:begin` / `dev:end` markers, and
 * tools/build_park.js strips that block, so none of this ever reaches park.html. Opened without `?dev` the file does
 * nothing at all: a mis-bundle can never activate dev mode.
 *
 * Data only (the rules are in dev.js, the screens in js/ui/park-dev-ui.js): to add a scenario or a Pokémon preset, add a row here.
 */
(() => {
  /** Dev mode is ON only for a page opened with `?dev` (or `&dev`) in its address. */
  const search =
    typeof location !== "undefined" &&
    location &&
    typeof location.search === "string"
      ? location.search
      : "";
  if (!/[?&]dev(=|&|$)/.test(search)) return;
  const GG = window.G;

  const T = {
    /** The only localStorage keys dev mode ever writes (a test asserts nothing else is touched). */
    KEY_SANDBOX: "pk.dev.sandbox.v1", // { v, at, meta, save: { park } }
    KEY_SCENARIOS: "pk.dev.scenarios.v1", // the owner's named scenarios { name: park }
    KEY_UI: "pk.dev.ui.v1", // sessionStorage: which tab, pinned or not, overlays

    /** The real save keys dev mode may READ (never write): db.js's local accounts and the cached cloud copy. */
    REAL_PREFIXES: ["ps.save.", "ps.cloud."],
    REAL_SESSION: "ps.session",

    STARTER: { dex: 7, pers: "Calm" }, // the partner of a fresh sandbox (Squirtle, the test partner of the DOM tests)

    /** The ball tiers, supplies, materials and resource fields the RESOURCES tab edits (ids are the save's own). */
    RESOURCES: [
      { id: "coins", label: "Coins" },
      { id: "berries", label: "Berries" },
      { id: "rp", label: "Research points" },
      { id: "rep", label: "Reputation" },
    ],
    QUICK: [100, 1000, 10000], // the "+" buttons of every resource field

    /** Species for the auto-built test team, per walk role (the first one that has the role wins when it is not in the list). */
    TEAM_DEFAULT: {
      Battler: 66,
      Scout: 16,
      Healer: 183,
      Gatherer: 1,
      Charmer: 52,
    },
    TEAM_BALANCED: ["Battler", "Scout", "Healer"],

    /** Bulk Pokémon presets: dex lists (a missing species is skipped) or a generator name read by dev.js. */
    MON_PRESETS: [
      { id: "starter-trio", name: "Starter trio", dex: [1, 4, 7] },
      { id: "one-of-each-type", name: "One of every type", gen: "types" },
      { id: "roster-30", name: "A full roster of 30", gen: "spread", n: 30 },
    ],
    /** A representative species per type for "one of every type" (the first existing one of each list). */
    TYPE_PICKS: {
      normal: [19],
      fire: [4],
      water: [7],
      grass: [1],
      electric: [25],
      ice: [124, 87],
      fighting: [66],
      poison: [23, 109],
      ground: [27],
      flying: [16],
      psychic: [63],
      bug: [10],
      rock: [74],
      ghost: [92],
      dragon: [147],
      dark: [198, 215],
      steel: [81, 208],
      fairy: [35],
    },

    /** Evolution items given by "5 of everything" and the achievement ids the tester can grant are read from G (live). */

    /** The six trigger kinds of the evolution data (G.EVOLUTION_TRIGGER_OF values) in the order the tester lists them. */
    TRIGGERS: [
      "level",
      "friendship",
      "item",
      "time_or_weather",
      "habitat_milestone",
      "expedition_achievement",
    ],

    /** Weather ids the weather override offers (park ids of every biome, plus the walk's own). */
    WEATHER_EXTRA: [
      { id: "rain", name: "Rain" },
      { id: "storm", name: "Thunderstorm" },
      { id: "clear", name: "Clear" },
      { id: "fog", name: "Fog" },
      { id: "heat", name: "Heatwave" },
      { id: "chill", name: "Chilly wind" },
    ],
    /** The walk's weather ids for the expedition setup. */
    WALK_WEATHER: ["", "clear", "rain", "storm", "fog", "heat", "chill"],
    OUTCOMES: ["returned", "retreated", "exhausted"],
    SPEEDS: [0.5, 1, 2, 4],
    TELEPORTS: [
      { id: "start", label: "Start gate" },
      { id: "return", label: "Return gate" },
      { id: "camp", label: "A camp" },
      { id: "landmark", label: "Landmark" },
      { id: "injured", label: "Injured Pokémon" },
      { id: "site", label: "A resource site" },
      { id: "obstacle", label: "A random obstacle" },
      { id: "wild", label: "A wild Pokémon" },
    ],
    TEMPERS: ["timid", "curious", "calm", "aggressive", "territorial"],

    /** Catch lab: how many throws "simulate" makes, and the default setup. */
    SIM: { throws: 1000, seed: 12345 },
    CATCH_DEFAULT: {
      dex: 25,
      lvl: 5,
      temper: "curious",
      hpPct: 100,
      trust: 0,
      ambushed: false,
      calmed: false,
      balls: { poke: 8, great: 4, ultra: 2, master: 1 },
    },

    /** Performance meter: how long the window is (ms) and how many decor objects "import" makes by default. */
    PERF_WINDOW_MS: 5000,
    DECOR_STRESS: 300,

    /**
     * SCENARIOS. One click sets up a whole situation. A row is data: dev.js applySpec() reads it.
     *   rank        reputation rank 1..5 (sets the reputation to the rank's threshold)
     *   res         { coins, berries, rp }          balls { poke, great, ultra, master }     supplies, mats { id: n }
     *   items       'all:N' (N of every evolution item) or { itemId: n }
     *   parks       [ { biome, size, fence, name, built: [buildings], decor } ]   the first one replaces the Meadow
     *   roster      { n, spread: 'park'|'each' }     residents spread over the species list, across the parks
     *   box         { fill: 'full'|n }               pending  n newcomers waiting for a home        boxBuys  n
     *   custom      the name of a builder in dev.js (CUSTOM) that does the rest
     */
    SCENARIOS: [
      {
        id: "fresh",
        name: "Fresh start",
        text: "A brand new game: the Meadow, the partner and the 7 starting residents.",
        spec: { fresh: true },
      },
      {
        id: "mid",
        name: "Mid game",
        text: "Rank 3, two parks (Meadow, Forest), 12 residents, some items and balls.",
        spec: {
          fresh: true,
          rank: 3,
          res: { coins: 1200, berries: 120, rp: 60 },
          balls: { poke: 20, great: 8, ultra: 2 },
          supplies: { medicine: 4, bait: 4, tools: 3 },
          mats: { herbs: 12, ore: 6, wood: 8 },
          items: {
            fire_stone: 1,
            water_stone: 1,
            thunder_stone: 2,
            moon_stone: 1,
            leaf_stone: 1,
          },
          parks: [
            { biome: "meadow", size: 2, fence: 1 },
            { biome: "forest", size: 1, fence: 1 },
          ],
          roster: { n: 12 },
        },
      },
      {
        id: "late",
        name: "Late game",
        text: "Rank 5, four parks at their largest size, 60 residents, a nearly full box, every ball.",
        spec: {
          fresh: true,
          rank: 5,
          res: { coins: 50000, berries: 900, rp: 800 },
          balls: { poke: 99, great: 40, ultra: 20, master: 1 },
          supplies: { medicine: 20, bait: 20, tools: 20 },
          mats: { herbs: 60, ore: 60, wood: 60 },
          items: "all:3",
          boxBuys: 8,
          parks: [
            { biome: "meadow", size: 7, fence: 1 },
            { biome: "forest", size: 7, fence: 1 },
            { biome: "lake", size: 7, fence: 1 },
            { biome: "cave", size: 7, fence: 1 },
          ],
          roster: { n: 60 },
          box: { fill: -3 },
        },
      },
      {
        id: "evo-lab",
        name: "Evolution lab",
        text: "One resident ready to evolve for each of the six trigger kinds (level, friendship, item, time or weather, habitat, achievement).",
        spec: {
          fresh: true,
          rank: 4,
          res: { coins: 3000 },
          custom: "evolutionLab",
        },
      },
      {
        id: "nursery-lab",
        name: "Nursery lab",
        text: "Rank 3, a Meadow park with a level 2 Nursery and room for it, several compatible pairs (Field group, a Ditto, a genderless one), one egg ready to hatch and one growing.",
        spec: {
          fresh: true,
          rank: 3,
          res: { coins: 2000, berries: 200, rp: 100 },
          custom: "nurseryLab",
        },
      },
      {
        id: "expedition",
        name: "Expedition test",
        text: "Every open biome has a park with a full team ready to depart (Meadow, Forest, Lake, Cave).",
        spec: {
          fresh: true,
          rank: 5,
          res: { coins: 5000, berries: 200 },
          balls: { poke: 30, great: 10, ultra: 5, master: 1 },
          supplies: { medicine: 6, bait: 6, tools: 6 },
          parks: [
            { biome: "meadow" },
            { biome: "forest" },
            { biome: "lake" },
            { biome: "cave" },
          ],
          custom: "expeditionTeams",
        },
      },
      {
        id: "edit-stress",
        name: "Edit mode stress",
        text: "Rank 5, a Meadow at its largest size with 300 decoration objects (performance test).",
        spec: {
          fresh: true,
          rank: 5,
          res: { coins: 90000, berries: 500, rp: 300 },
          parks: [{ biome: "meadow", size: 7, fence: 1, decor: 300 }],
          roster: { n: 12 },
        },
      },
      {
        id: "box-empty-wait-full",
        name: "Empty box and full waiting list",
        text: "Storage is empty and 10 newcomers wait for a home (an expedition cannot start).",
        spec: {
          fresh: true,
          rank: 2,
          res: { coins: 500 },
          box: { fill: 0 },
          pending: 10,
        },
      },
      {
        id: "balls-low",
        name: "Almost out of balls",
        text: "One Poké Ball, no other tier, a little coin: test the catch scene with no balls.",
        spec: {
          fresh: true,
          rank: 2,
          res: { coins: 20, berries: 4 },
          balls: { poke: 1, great: 0, ultra: 0, master: 0 },
        },
      },
      {
        id: "link-lab",
        name: "Link lab",
        text: "The Survivor link: rank 3, residents at friendship 100 (some eligible as Survivor partners, some never), a fake Survivor save (owned species, two shinies, a partner) and two supply deliveries waiting. Use the Survivor link tab.",
        spec: { fresh: true, custom: "linkLab", res: { coins: 100 }, parks: [{ biome: "meadow", size: 3, fence: true }] },
      },
      {
        id: "shiny-lab",
        name: "Shiny lab",
        text: "Shiny encounters: rank 3, a Meadow park with a Nursery, shiny residents (a Charmander to evolve, a Pikachu, a Gyarados), a shiny egg ready to hatch, a Shiny Sign at 60 and plenty of species seen. Use the Shiny lab section of the Tools tab (force the next trip's shiny, run N trips).",
        spec: { fresh: true, rank: 3, custom: "shinyLab", res: { coins: 2000, berries: 200, rp: 100 }, parks: [{ biome: "meadow", size: 3, fence: true }] },
      },
      {
        id: "request-lab",
        name: "Request lab",
        text: "Visitor requests: rank 3, a Meadow park with a Welcome Center, a Nursery with an egg, fire / water / grass residents at different friendship and happiness, a tired one, two in Storage, medicine, and a Forest park with its own Welcome Center. Use the Visitor requests lab section of the Tools tab (complete, claim, reroll without limit, move the day, generate 1000 boards).",
        spec: { fresh: true, rank: 3, custom: "requestLab", res: { coins: 1500, berries: 40 }, parks: [{ biome: "meadow", size: 3, fence: true }, { biome: "forest", size: 1 }] },
      },
      {
        id: "research-lab",
        name: "Research lab",
        text: "Rank 4, a Meadow park of size 6 with a level 2 Research Lab and a Welcome Center, three tier 1 nodes researched, 3000 research and 3000 coins (enough for the whole tree and both Lab upgrades).",
        spec: {
          fresh: true,
          rank: 4,
          res: { coins: 3000, berries: 200, rp: 3000 },
          custom: "researchLab",
        },
      },
      {
        id: "legend-lab",
        name: "Legend lab",
        text: "Rank 4, a Meadow park (size 2) and a Forest park (size 1) with the fence repaired and natives at home, 45% of both regions studied (so the trails of Shaymin and Virizion can start), 5000 coins, 500 research and 300 berries. Use the Legends lab section of the Tools tab (do a step, do them all, force the encounter, place the shrine, spawn the guardian, run the self-check).",
        spec: {
          fresh: true,
          rank: 4,
          custom: "legendLab",
          res: { coins: 5000, berries: 300, rp: 500 },
          parks: [{ biome: "meadow", size: 2, fence: true }, { biome: "forest", size: 1, fence: true }],
        },
      },
      {
        id: "bond-lab",
        name: "Bond lab",
        text: "Friendship and the favourite partner: the eight residents of the first roster with the five personalities and every bond tier (friendship 100, 75, 45, 20, 55, 99, 39, 10), the second one is your partner. The resident at 39 is a point short of Friend: raise it to see its bond moment. Use the Bond lab section of the Tools tab (choose the partner, set a tier, play any moment, read any line, validate the tables, run 1000 selections).",
        spec: { fresh: true, rank: 3, custom: "bondLab", roster: { n: 8 }, res: { coins: 500, berries: 100 }, parks: [{ biome: "meadow", size: 3, fence: true }] },
      },
      {
        id: "tampered",
        name: "Tampered save",
        text: "Deliberately broken values (negative coins, unknown species, a park of an unknown biome, size 99, duplicate ids...). Loading it shows what sanitize repaired.",
        spec: { fresh: true, custom: "tampered" },
        raw: true,
      },
    ],

    /** Old-version saves for "Run migration test": a builder name in dev.js (OLD) per id. */
    FIXTURES: [
      {
        id: "v1",
        name: 'Version 1 (a single Meadow, residents with job "meadow")',
      },
      {
        id: "v5",
        name: "Version 5 (before the Bag: balls per tier, no supplies)",
      },
      { id: "v9", name: "Version 9 (before park size: no size field)" },
    ],
  };
  GG.ParkDevData = T;
})();
