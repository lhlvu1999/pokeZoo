/* ============ requests-config.js — Pokemon Park: visitor requests, every number and the template table ============
 * Pure data (design doc 8.2). The rules are in requests.js (pure, no DOM), the screens in js/ui/park-requests-ui.js.
 *
 * A request is a goal that DIRECTS the player toward a system and rewards healthy park operation. It never has a timer, never
 * fails and never costs anything: an untouched request stays on the board for ever. A board belongs to ONE park (its visitors) and
 * needs the Welcome Center to be built there.
 *
 *   BOARD_SIZE   requests on the board by reputation rank 1..5
 *   REROLL       one free reroll per park per local day, then a few coins (REROLL.costs[n] pays the (n+2)-th), at most `max` a day
 *   REWARD       coins, research and reputation by tier (1 easy .. 3 hard) and rank; REP_DAILY_CAP bounds the reputation that all
 *                requests of all parks pay in one local day, so rank stays tied to real park health
 *   ITEMS        a berry gift or a small item of the evolution items table (G.ITEMS_NEEDED) at the higher ranks
 *   TEMPLATES    the table: id, text with {parameters}, icon, the weight by rank (0 = not offered at that rank) and the tier
 *   SCALE        how the parameters grow with rank, park size and biome (every template reads its numbers from here)
 */
G.Park = G.Park || {};
G.Park.RequestsConfig = (() => {
  const BOARD_SIZE = [2, 2, 3, 3, 4];
  const MAX_SLOTS = 5; // the rank's biggest board (4) and the Trade Station's one more (facilities.js)

  const REROLL = { free: 1, costs: [12, 20, 30, 40, 50], max: 6 };
  const REP_DAILY_CAP = 3;

  /** Counters the park keeps for the event-based templates (a request saves the value of the one it watches when it is made). */
  const COUNTERS = ["hatch", "trip", "rescue", "sight", "release", "evolve", "welcome", "feed", "medicine"];

  // Tier -> amount by reputation rank 1..5. Income today is about 3 to 6 coins per 30 seconds, a Nursery costs 150 and a building 60 to 120.
  const REWARD = {
    coins: { 1: [25, 35, 50, 70, 90], 2: [45, 65, 90, 125, 160], 3: [80, 110, 150, 200, 260] },
    rp: { 1: [0, 0, 1, 1, 1], 2: [1, 1, 2, 2, 3], 3: [2, 3, 4, 5, 6] },
    rep: { 1: 0.5, 2: 1, 3: 2 },
  };
  /**
   * Extras by tier and rank, drawn from the request's own seed (so a reload never re-rolls them): `berries` always arrive as a
   * stack, `item` is a chance of ONE evolution item of the tier's list. A rank or tier with no row gets no extra.
   */
  const ITEMS = {
    2: { minRank: 3, berries: 4, item: 0 },
    3: {
      minRank: 3,
      berries: 6,
      item: 0.35,
      // ids of G.ITEMS_NEEDED (a test keeps them in step): stones first, the rare ones from rank 4
      pool: { 3: ["fire_stone", "water_stone", "thunder_stone", "leaf_stone", "ice_stone", "moon_stone", "sun_stone"], 4: ["shiny_stone", "dusk_stone", "dawn_stone"] },
    },
  };

  /** Health labels as Habitats.labelOf draws them (a test keeps them equal): the overall value each one starts at. */
  const LABELS = { fair: 35, good: 55, thriving: 75 };
  const LABEL_TEXT = { fair: "Fair", good: "Good", thriving: "Thriving" };
  const LABEL_TIER = { fair: 1, good: 2, thriving: 3 };

  /** The four habitat values a request can ask to raise (the Habitats.health field, the decoration stat and its words). */
  const STATS = {
    comfort: { field: "comfort", deco: "comfort", text: "comfort" },
    care: { field: "food", deco: "care", text: "food and care" },
    safety: { field: "safety", deco: "safety", text: "safety" },
    space: { field: "space", deco: "space", text: "space" },
  };

  /** How the numbers of the templates scale. Arrays are indexed by reputation rank 1..5. */
  const SCALE = {
    // how many of something (display, sightings, medicines...): by rank, then times the biome factor (never below 1)
    count: [1, 2, 2, 3, 3],
    // residents asked to be happy in a display (the Species type must already be owned that often)
    displayMax: [2, 2, 3, 3, 4],
    // happiness asked for a display: never above the park's own health plus `slack`
    happy: [55, 60, 65, 70, 75],
    happySlack: 10,
    // a habitat value raised above where it is now, by rank; never more than `reach` of what the decoration can still add
    gain: { comfort: [6, 8, 10, 12, 14], care: [6, 8, 10, 12, 14], safety: [6, 8, 10, 12, 14], space: [1, 1, 2, 2, 3] },
    reach: 0.55,
    // friendship asked beyond what the resident has, by rank; the target is a multiple of 5
    friend: [10, 12, 15, 18, 20],
    // decoration objects to place, by rank
    decor: [3, 4, 6, 8, 10],
    // the biome factor of the counts (a hard park asks a little less); 1 where it is not listed
    biome: { desert: 0.8, swamp: 0.9, highland: 0.9, cave: 0.9 },
    // Thriving is only asked of a park that is already this healthy (Good, in its upper part)
    thrivingFrom: 62,
    // a display needs the park to be at least this healthy for happiness to follow
    displayFrom: 45,
    // evolve: the nearest path may miss this many conditions, none of them an achievement
    evolveMissing: 2,
    // family: the stages asked are one more than those already met
    familySteps: 1,
    // a trip request needs this many residents in the park
    team: 3,
    // a building to build needs the rank and the land, not the coins (coins are earned meanwhile)
  };

  /**
   * The template table. `weight` is the chance weight by rank 1..5 (0 = never offered at that rank); `tier` the reward tier, or a
   * function name of requests.js that fixes it from the parameters (`tierBy`). `text` uses {name} parameters filled by requests.js.
   */
  const TEMPLATES = [
    { id: "health", name: "Park health", text: "Bring {park} to {label} health", icon: "heart", tier: 0, tierBy: "label", weight: [5, 4, 3, 3, 3] },
    { id: "display", name: "Display", text: "Show {n} {type}-type residents with happiness {h} or more", icon: "star", tier: 2, weight: [3, 4, 4, 4, 4] },
    { id: "family", name: "Research exhibit", text: "Research exhibit: study {k} stages of the {family} family", icon: "book", tier: 2, weight: [0, 2, 3, 3, 3] },
    { id: "hatch", name: "Baby viewing", text: "Hatch an egg in the {park} Nursery", icon: "icon-egg", tier: 2, weight: [0, 3, 3, 3, 3] },
    { id: "habitat", name: "Habitat care", text: "Raise {park}'s {stat} to {target}", icon: "park", tier: 2, weight: [3, 3, 3, 3, 3] },
    { id: "release", name: "Conservation event", text: "Conservation talk: release a Pokémon from Storage into the wild", icon: "storage", tier: 2, weight: [0, 1, 2, 2, 2] },
    { id: "trip", name: "Field work", text: "{trip}", icon: "expedition", tier: 0, tierBy: "trip", weight: [4, 4, 3, 3, 3] },
    { id: "build", name: "Improvements", text: "{build}", icon: "park", tier: 0, tierBy: "build", weight: [4, 3, 3, 2, 2] },
    { id: "friend", name: "Bond", text: "Reach friendship {f} with {name}", icon: "heart", tier: 1, weight: [4, 4, 3, 3, 3] },
    { id: "evolve", name: "Evolution", text: "Help a resident of {park} evolve", icon: "evolve", tier: 3, weight: [2, 2, 3, 3, 3] },
    { id: "welcome", name: "Newcomer", text: "Welcome a newcomer to {park}", icon: "residents", tier: 2, weight: [4, 3, 3, 3, 3] },
    { id: "care", name: "Care", text: "{care}", icon: "bag", tier: 1, weight: [4, 3, 2, 2, 2] },
  ];
  const BY_ID = {};
  for (const t of TEMPLATES) BY_ID[t.id] = t;

  /** Trip request kinds: its tier and what it counts. */
  const TRIP_KINDS = { trip: { tier: 2 }, sight: { tier: 2 }, rescue: { tier: 3 } };
  /** Build request kinds. */
  const BUILD_KINDS = { building: { tier: 2 }, expand: { tier: 3 }, decor: { tier: 1 } };
  /** Care request kinds. */
  const CARE_KINDS = { berry: { tier: 1 }, medicine: { tier: 1 } };

  return {
    BOARD_SIZE,
    MAX_SLOTS,
    REROLL,
    REP_DAILY_CAP,
    COUNTERS,
    REWARD,
    ITEMS,
    LABELS,
    LABEL_TEXT,
    LABEL_TIER,
    STATS,
    SCALE,
    TEMPLATES,
    BY_ID,
    TRIP_KINDS,
    BUILD_KINDS,
    CARE_KINDS,
  };
})();
