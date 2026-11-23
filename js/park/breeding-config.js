/* ============ breeding-config.js — Pokemon Park: every number and table of eggs, breeding and the Nursery ============
 * Pure data (rules: js/park/breeding.js, js/park/nursery.js, js/park/traits.js; screens: js/ui/park-nursery-ui.js), so balancing
 * breeding never means touching rules. Design doc, section 7. The species data (egg groups, gender rate, hatch counter, baby and
 * legendary flags, the egg species) is GENERATED (js/data/breeding.js, tools/fetch_breeding.py); this file holds what the park adds.
 *
 *   HATCH_DAYS      PokeAPI hatch counter -> park days an egg needs (a park day is 30 s), bounded 6..40
 *   SIBLING         species whose eggs can also hatch as a sibling species (Nidoran♀ -> Nidoran♂, Illumise -> Volbeat)
 *   ROLL            the seeded rolls of an egg: the personality tendency and the one inherited trait
 *   TRAITS          the six inherited traits (one per Pokémon at most) and their small numbers; the hooks live in traits.js
 *   NURSERY         the building: unlock rank, price, upkeep, level table (slots, hatch speed, warmth), park-size slot bonus
 *   PAIR            what two residents need to be paired: friendship, happiness, comfort, food, the cooldown
 *   CARE            how an egg develops: park health speed, the two player actions (warm, turn) and their diminishing returns
 *   HATCH           the newborn: level, friendship, parents' bonus
 *   SOURCES         the rare mystery egg from a rescue or a cache (a config flag; off = no such eggs at all)
 *   DEX             the Pokédex 'hatched' step and what the Pokédex entry shows
 * Nothing here is ever paid for with real money or made faster by randomness for a price: eggs only follow the park clock and
 * the player's small, free actions.
 */
G.Park = G.Park || {};
G.Park.BreedingConfig = (() => {
  /** A park day is 30 s (park.js TICK_MS). */
  const DAY_SECONDS = 30;

  /**
   * The hatch counter of the games (cycles of 255 steps; 5..120) as park days: [counter up to, days]. The first row that fits
   * wins. Bounded: never under MIN_DAYS (3 minutes of park time) and never over MAX_DAYS (20 minutes), so a common egg takes 7
   * minutes and the long ones (pseudo-legendary lines) 17-20, at the base speed.
   */
  const HATCH_DAYS = [
    [5, 6],
    [10, 8],
    [15, 11],
    [20, 14],
    [25, 18],
    [30, 22],
    [40, 27],
    [50, 31],
    [80, 35],
    [255, 40],
  ];
  const MIN_DAYS = 6,
    MAX_DAYS = 40;

  /** Eggs of these species can hatch as the sibling (50%), as in the games: Nidoran♀ -> Nidoran♂, Illumise -> Volbeat. */
  const SIBLING = {
    29: { dex: 32, chance: 0.5 },
    314: { dex: 313, chance: 0.5 },
  };

  /**
   * The rolls stored with an egg (seeded: the seed is saved with the egg, so a reload never re-rolls).
   *   pers      the personality tendency: from the first parent, from the second, else a neutral random one (the three shares add to 1)
   *   trait     the ONE minor inherited trait: when a parent has one, `inherit` chance to get it (from either parent that has one),
   *             then `fresh` chance of a random trait of the table; otherwise (no trait parent) `freshAlone` chance of a random one
   */
  const ROLL = {
    pers: { a: 0.4, b: 0.4, random: 0.2 },
    trait: { inherit: 0.55, fresh: 0.25, freshAlone: 0.3 },
  };

  /**
   * The inherited traits. One per Pokémon at most, never visible as a stat, always small:
   *   quick_bond      friendship gains x(1 + friend): berries, expeditions, bond exchanges and the daily bond of a healthy park
   *   keen_scout      expedition abilities cool down `cd` faster when it is on the team (an optional hook of the walk)
   *   swift_recovery  recovers `home` extra stamina per park day at home, and `camp` more at the camps of a walk
   *   green_thumb     its park job gives `job` more (every number of its skill)
   *   bright_mind     experience gains x(1 + xp)
   *   sunny_mood      happiness settles `happy` points higher than the park's health alone would (never above 100)
   */
  const TRAITS = {
    quick_bond: {
      name: "Quick bond",
      icon: "trait-quick_bond",
      text: "Friendship grows 25% faster.",
      friend: 0.25,
    },
    keen_scout: {
      name: "Keen scout",
      icon: "trait-keen_scout",
      text: "Expedition abilities cool down 10% faster when it is on the team.",
      cd: 0.1,
    },
    swift_recovery: {
      name: "Swift recovery",
      icon: "trait-swift_recovery",
      text: "Recovers 0.5 more stamina per park day at home, and rests better at camps (+25%).",
      home: 0.5,
      camp: 0.25,
    },
    green_thumb: {
      name: "Green thumb",
      icon: "trait-green_thumb",
      text: "Its park job gives 20% more.",
      job: 0.2,
    },
    bright_mind: {
      name: "Bright mind",
      icon: "trait-bright_mind",
      text: "Gains experience 15% faster.",
      xp: 0.15,
    },
    sunny_mood: {
      name: "Sunny mood",
      icon: "trait-sunny_mood",
      text: "Stays cheerful: happiness settles 8 points higher.",
      happy: 8,
    },
  };
  const TRAIT_IDS = Object.keys(TRAITS);

  /**
   * The Nursery building. `rank` = reputation rank to build it, `cost` coins, one per park (like every building). Level 1 is
   * the building itself; the upgrades cost coins AND research (`rp`) and a higher rank.
   *   slots   eggs the Nursery holds at that level
   *   speed   hatch speed (x progress per park day)
   *   warm    strength of the warm-the-egg action (x its bonus)
   *   upkeep  coins a day it costs on top of nothing else (the building's own `upkeep` in habitats.js is this level-1 value)
   *   up      the price of REACHING this level: { rank, coins, rp }
   * A bigger park holds more eggs: SIZE_SLOTS lists [park size step needed, +slots] (the most are MAX_SLOTS).
   * Eggs belong to the park whose Nursery holds them (the slots are NOT shared between parks: each Nursery park has its own).
   */
  const NURSERY = {
    rank: 2,
    cost: 150,
    upkeep: 1,
    levels: [
      null,
      { slots: 2, speed: 1, warm: 1, upkeep: 1 },
      {
        slots: 3,
        speed: 1.15,
        warm: 1.25,
        upkeep: 1.5,
        up: { rank: 3, coins: 220, rp: 12 },
      },
      {
        slots: 4,
        speed: 1.3,
        warm: 1.5,
        upkeep: 2,
        up: { rank: 4, coins: 450, rp: 30 },
      },
    ],
    SIZE_SLOTS: [
      [2, 1],
      [5, 1],
    ],
    MAX_LEVEL: 3,
    MAX_SLOTS: 6,
    MAX_EGGS: 40, // all eggs of the save (a safety cap for a tampered save)
  };

  /**
   * Pairing two residents. Everything is checked with a reason the screen can show.
   *   friend    both need this friendship
   *   happy     both need this happiness
   *   comfort   the park's comfort must be at least this (an egg wants a calm home)
   *   cooldown  park days before a resident can parent another egg (30 days = 15 minutes of play)
   *   berries   food for the pair: [hatch days up to, berries] (a short egg costs less)
   *   bond      friendship each parent gains when the egg is made
   */
  const PAIR = {
    friend: 40,
    happy: 50,
    comfort: 40,
    cooldown: 30,
    berries: [
      [10, 4],
      [20, 6],
      [30, 8],
      [40, 10],
    ],
    bond: 3,
  };

  /**
   * How an egg develops, in park days of progress per park day (the time it needs is its `need`, from HATCH_DAYS).
   *   health   speed by the park's health label (Good and Thriving are faster; nothing is ever slower than 0.75)
   *   warm     the berry action: the n-th warming of the SAME egg gives `first x decay^n` days of progress (rounded to 0.01) at
   *            most `max` times, x the Nursery's `warm`; costs `berries` each
   *   turn     the free action: the n-th turn of the egg today gives `first x decay^n` days of progress, `perDay` times a local day
   * Nothing spoils: an egg that is never touched just develops at the plain speed; it can never be harmed or lost.
   */
  const CARE = {
    health: { Poor: 0.75, Fair: 0.9, Good: 1.1, Thriving: 1.25 },
    warm: { berries: 1, first: 1.5, decay: 0.6, max: 5 },
    turn: { first: 0.4, decay: 0.75, perDay: 4 },
  };

  /** The newborn: level 1, a strong early bond (it was raised by the player), and what the parents get. */
  const HATCH = { level: 1, friend: 50, rep: 1 };

  /**
   * Mystery eggs from the expedition (enabled: false makes none at all). Granted only when the park the trip left from has a
   * Nursery: into a free slot, else the egg is turned into `swap` research with a line in the report (never stored, never lost
   * silently). The species is drawn from the wild pool of the park's biome by rarity (a tier's weight), breedable lines only.
   *   rescue  chance per rescue made (at most one egg a trip)     cache  chance per cache opened (at most one egg a trip)
   */
  const SOURCES = {
    enabled: true,
    rescue: 0.3,
    cache: 0.08,
    swap: 3,
    weight: { common: 4, uncommon: 3, rare: 1.5, vrare: 0.6 },
  };

  /** The Pokédex: the milestone of a species hatched from an egg, and the entry's wording. */
  const DEX = { hatchedId: "hatched" };

  return {
    DAY_SECONDS,
    HATCH_DAYS,
    MIN_DAYS,
    MAX_DAYS,
    SIBLING,
    ROLL,
    TRAITS,
    TRAIT_IDS,
    NURSERY,
    PAIR,
    CARE,
    HATCH,
    SOURCES,
    DEX,
  };
})();
