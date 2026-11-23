/* ============ evolution-config.js — Pokemon Park: every number and table of the evolution mechanic ============
 * Pure data, so balancing evolution never means touching rules (rules: evolution.js).
 * The generated evolution data (G.EVOLUTIONS, js/data/evolutions.js) says WHAT each species needs;
 * this file says HOW the park provides it:
 *
 *   LEVEL / BOND   experience and friendship sources           (level, friendship conditions)
 *   TIMES          the clock                                    (time, weather conditions)
 *   HABITAT        biome id -> evolution habitat id, and levels (habitat conditions)
 *   ITEMS          workshop recipes + where items are found     (item conditions)
 *   LESSONS        moves a Pokémon can be taught                (learn_move / use_move achievements)
 *   ACH            how each achievement id is earned, or why it is DEFERRED (ach conditions)
 *   SIZE           capacity units of an evolved form
 *
 * Evolution is always optional and player-confirmed: nothing here ever forces or punishes it.
 */
G.Park = G.Park || {};
G.Park.EvoConfig = (() => {
  // ---------------- level and friendship ----------------

  const MAX_LEVEL = 100;
  /** Experience needed to go from `lvl` to `lvl + 1`: 8 + 2 per level (level 5 -> 16 needs 308 in all). */
  const xpToNext = (lvl) => 8 + 2 * lvl;
  const XP = {
    duty: 1, // per park day on a park job
    drill: 8, // a training drill (costs DRILL stamina and 1 berry)
    expedition: { complete: 12, retreat: 6, exhausted: 6 }, // for every team member
  };
  const DRILL = { stamina: 2, berries: 1 };
  /** Friendship: sharing a berry gives more while the bond is young; the numbers shrink toward 100. */
  const BOND = {
    berry: [
      [60, 3],
      [85, 2],
      [101, 1],
    ], // [below this friendship, gain]
    expedition: { complete: 3, retreat: 1, exhausted: 1 },
    exchange: 4,
  };
  /** Bond exchange (the in-park stand-in for a trade): two friendly residents of the same park. */
  const EXCHANGE = { minFriend: 40, stamina: 2 };

  // ---------------- the clock ----------------

  /** Local hour ranges. Evolution time conditions: day, dusk, night (+ full_moon = a night around the full moon). */
  const TIMES = { dayFrom: 6, duskFrom: 18, nightFrom: 20 };
  /** Full moon is a calendar rule: a night within this many days of the astronomical full moon (29.53-day cycle). */
  const MOON = {
    cycleDays: 29.530588853,
    refNewMoon: Date.UTC(2000, 0, 6, 18, 14),
    windowDays: 1,
  };
  /** Park weather ids that count as rain for evolution (the data only asks for `rain`). */
  const RAIN = ["drizzle", "rain", "storm"];

  // ---------------- habitats ----------------

  /** Park biome id -> evolution habitat id (evolutions.js G.EVOLUTION_HABITATS). */
  // The new biomes of step 2 (swamp, highland, coast, desert) have no evolution habitat of their own: no evolution of the data asks for
  // one, so they keep their own id here and evolve through the habitats they also host (the zones of a Swamp park count as forest / lake...).
  const HABITAT_ID = {
    meadow: "meadow",
    forest: "forest",
    lake: "lake",
    cave: "cave",
    power: "power_garden",
    cold: "cold_reserve",
  };
  /**
   * Habitat level (1..3), a pure function of the park, never saved:
   *   main habitat   1, +1 when the fence is repaired, +1 when the park's overall health is Good (60+)
   *   extra zone     1, +1 when the park's overall health is Good (60+)
   * The evolution data asks for level 2: repair the fence (or build up the park's health) and keep it Good.
   */
  const HABITAT_LEVEL = { max: 3, goodAt: 60 };

  // ---------------- capacity ----------------

  /** Capacity units of a species with no hand-authored size, from its base stat total. */
  const SIZE = [
    [360, 1],
    [500, 2],
    [600, 3],
    [Infinity, 4],
  ];

  // ---------------- rewards ----------------

  /** First evolution into a species: a little research and reputation (design doc 6.3). */
  const REWARD = { rp: 3, rep: 1 };

  // ---------------- items ----------------

  /** Workshop recipe tiers: cost in coins / research / berries and the reputation rank that opens them. */
  const TIERS = {
    stone: { coins: 80, rp: 5, rank: 1 },
    rare_stone: { coins: 140, rp: 10, rank: 2 },
    held: { coins: 160, rp: 12, rank: 2 },
    exotic: { coins: 220, rp: 20, rank: 3 },
    food: { berries: 16, rp: 4, rank: 1 },
    special_food: { berries: 24, rp: 8, rank: 2 },
    craft: { coins: 120, rp: 8, berries: 6, rank: 2 },
    legend: { coins: 300, rp: 40, rank: 4 },
  };
  /** Tier of every item id of G.ITEMS_NEEDED (a test keeps the two in step). */
  const ITEM_TIER = {
    fire_stone: "stone",
    water_stone: "stone",
    thunder_stone: "stone",
    leaf_stone: "stone",
    ice_stone: "stone",
    moon_stone: "stone",
    sun_stone: "stone",
    shiny_stone: "rare_stone",
    dusk_stone: "rare_stone",
    dawn_stone: "rare_stone",
    oval_stone: "held",
    kings_rock: "held",
    metal_coat: "held",
    razor_claw: "held",
    razor_fang: "held",
    dragon_scale: "exotic",
    up_grade: "exotic",
    dubious_disc: "exotic",
    protector: "exotic",
    electirizer: "exotic",
    magmarizer: "exotic",
    reaper_cloth: "exotic",
    deep_sea_tooth: "exotic",
    deep_sea_scale: "exotic",
    prism_scale: "exotic",
    peat_block: "exotic",
    black_augurite: "exotic",
    tart_apple: "food",
    sweet_apple: "food",
    sweet: "food",
    whipped_dream: "food",
    syrupy_apple: "special_food",
    cracked_pot: "craft",
    chipped_pot: "craft",
    unremarkable_teacup: "craft",
    masterpiece_teacup: "craft",
    auspicious_armor: "craft",
    malicious_armor: "craft",
    metal_alloy: "craft",
    galarica_cuff: "craft",
    galarica_wreath: "craft",
    scroll_of_darkness: "legend",
    scroll_of_waters: "legend",
  };
  /**
   * Finds at the resource sites of the walk, by region: [item id, weight]. Every site gathered rolls once: a
   * site of a FIND.quickSites kind (a berry bush, a light pick) has a FIND.quick chance of turning something
   * up, any other site (herbs, ore, timber, a cache: a thorough harvest) FIND.thorough, +FIND.gatherer with a
   * Gatherer on the team. FIND.rare of the finds are a "rare find" from the whole ITEM_TIER list (anything is
   * craftable anyway). A trip visits many sites, so at most FIND.maxPerRun items come home from one trip.
   */
  const FIND = { quick: 0.18, thorough: 0.4, gatherer: 0.1, rare: 0.06, maxPerRun: 2, quickSites: ['berries'] };
  const REGION_FINDS = {
    meadow_trail: [
      ["leaf_stone", 3],
      ["sun_stone", 2],
      ["thunder_stone", 2],
      ["tart_apple", 1],
      ["sweet_apple", 1],
      ["oval_stone", 1],
    ],
    whispering_woods: [
      ["leaf_stone", 3],
      ["moon_stone", 2],
      ["dawn_stone", 1],
      ["sweet_apple", 1],
      ["tart_apple", 1],
      ["razor_claw", 1],
    ],
    lakeside_run: [
      ["water_stone", 3],
      ["ice_stone", 2],
      ["shiny_stone", 1],
      ["kings_rock", 1],
      ["sweet", 1],
    ],
    echo_tunnels: [
      ["fire_stone", 3],
      ["moon_stone", 2],
      ["dusk_stone", 2],
      ["thunder_stone", 1],
      ["metal_coat", 1],
      ["razor_fang", 1],
    ],
    // The six regions of step 2: what is found at their sites follows what the land is known for.
    power_circuit: [
      ["thunder_stone", 3],
      ["metal_coat", 2],
      ["electirizer", 1],
      ["up_grade", 1],
      ["dubious_disc", 1],
      ["protector", 1],
    ],
    cold_trail: [
      ["ice_stone", 3],
      ["dawn_stone", 1],
      ["moon_stone", 1],
      ["razor_claw", 1],
      ["sweet", 1],
      ["deep_sea_scale", 1],
    ],
    bog_walk: [
      ["leaf_stone", 2],
      ["moon_stone", 2],
      ["dusk_stone", 2],
      ["tart_apple", 1],
      ["sweet_apple", 1],
      ["peat_block", 1],
    ],
    ridge_trail: [
      ["thunder_stone", 2],
      ["fire_stone", 2],
      ["dragon_scale", 1],
      ["protector", 1],
      ["razor_fang", 1],
      ["sun_stone", 1],
    ],
    tidepool_path: [
      ["water_stone", 3],
      ["shiny_stone", 1],
      ["deep_sea_tooth", 1],
      ["deep_sea_scale", 1],
      ["sweet", 1],
      ["kings_rock", 1],
    ],
    oasis_road: [
      ["sun_stone", 3],
      ["fire_stone", 2],
      ["dusk_stone", 1],
      ["oval_stone", 1],
      ["magmarizer", 1],
      ["razor_claw", 1],
    ],
  };

  // ---------------- lessons (moves) ----------------

  /** Teachable moves: type, power for light battles, research cost, and the rank that opens them. */
  const LESSON_LIMIT = 4;
  const lesson = (name, type, power, rp, rank = 1) => ({
    name,
    type,
    power,
    rp,
    rank,
  });
  const LESSONS = {
    ancient_power: lesson("Ancient Power", "rock", 8, 15, 2),
    barb_barrage: lesson("Barb Barrage", "poison", 8, 12),
    double_hit: lesson("Double Hit", "normal", 8, 10),
    dragon_cheer: lesson("Dragon Cheer", "dragon", 5, 15, 2),
    dragon_pulse: lesson("Dragon Pulse", "dragon", 9, 15, 2),
    hyper_drill: lesson("Hyper Drill", "normal", 9, 15, 2),
    mimic: lesson("Mimic", "normal", 5, 8),
    rollout: lesson("Rollout", "rock", 7, 10),
    stomp: lesson("Stomp", "normal", 8, 10),
    taunt: lesson("Taunt", "dark", 4, 8),
    twin_beam: lesson("Twin Beam", "psychic", 8, 12),
    rage_fist: lesson("Rage Fist", "ghost", 9, 12),
    psyshield_bash: lesson("Psyshield Bash", "psychic", 8, 12),
    disarming_voice: lesson("Disarming Voice", "fairy", 7, 8), // the lesson that counts as "a Fairy-type move"
  };

  // ---------------- achievements ----------------

  /** Counters: steps per stop (when a trip does not count its steps), steps per tile walked, damage points per stamina point lost in a battle. */
  const COUNT = { stepsPerNode: 120, stepsPerTile: 4, damagePerStamina: 25 };
  /**
   * Achievement ids of G.ACHIEVEMENT_DEFS that the park cannot award yet. They are LISTED, never hidden:
   * the UI says "not available yet" with this reason, so a missing condition never looks like a bug.
   */
  const DEFERRED = {
    beauty_showcase:
      "Needs a visitor showcase event, which the park does not have yet.",
    coop_session:
      "Needs a co-op mode between two players; the park is single-player for now.",
    defeat_bisharp_leaders:
      "Needs Bisharp leaders as wild encounters; the expeditions do not have them yet.",
    meltan_candies:
      "Needs Meltan Candy as a resource, which is not in the economy yet.",
    "recoil_damage:294":
      "Needs recoil moves; the light turn-based fights have none yet.",
    shed_shell:
      "Needs an evolution that creates a second resident; planned with the nursery.",
    spin_treat: "Needs the Care Center twirl activity, which is not built yet.",
    "trade_with:shelmet":
      "Needs a Shelmet, a species that is not in the Pokédex of the game yet.",
    "style_move:agile": "Needs move styles; park skills have no styles yet.",
    tower_of_darkness:
      "Needs the Tower story event from the real-time expeditions.",
    tower_of_waters:
      "Needs the Tower story event from the real-time expeditions.",
    turn_upside_down:
      "Needs the upside-down story event, which the park does not have yet.",
  };

  return {
    MAX_LEVEL,
    xpToNext,
    XP,
    DRILL,
    BOND,
    EXCHANGE,
    TIMES,
    MOON,
    RAIN,
    HABITAT_ID,
    HABITAT_LEVEL,
    SIZE,
    REWARD,
    TIERS,
    ITEM_TIER,
    FIND,
    REGION_FINDS,
    LESSON_LIMIT,
    LESSONS,
    COUNT,
    DEFERRED,
  };
})();
