/* ============ wild-config.js — Pokemon Park: which wild Pokémon live where (design doc 9.1 / 17.4) ============
 * DATA + GENERATOR. Nobody types 600 species by hand: every biome's pool is generated, once, from ONE table of biome PROFILES
 * (PROFILES, below) and a few shared tables, and is the same on every machine (no randomness, only a fixed hash). The selection of
 * a trip (js/park/wild.js) reads the pools.
 *
 * A BIOME IS PURE DATA. A profile says: is it open (`open`), which weather its park produces (`weather`), whether it is indoors
 * (`indoor`: no day / night), the type scores (`aff`), the edge habitats with their mandatory condition (`edge`), single-theme
 * types that may fill a tier (`theme`), how far a type may exceed its share of the type scores in a tier (`slack`), how many poor
 * habitats it takes (`poor`),
 * its taste in evolution stages (`stage`), its own condition rules (`when`, over the shared WHEN table), the size of each tier
 * (`quota`), the species that always live there (`pin`) and the starter types that fall back to it (`starter`).
 * A NEW BIOME NEEDS ONLY: a profile here, a region and a map entry in biomes.js and explore/config.js, art, and `open: true`.
 * All ten biomes are open: Meadow, Forest, Lake and Cave (`group: 1`), Power Garden and Cold Reserve (`group: 2`), Swamp, Highland,
 * Coast and Desert (`group: 3`). `group` is only the order the species are PLACED in (below), it does not change who can play what.
 *
 *   1. who is eligible   each biome gives every type an AFFINITY; a species scores its two types (best + half of the other).
 *                        Score >= 1.5 is a habitat of the species; a score of 1 to 1.5 is an EDGE habitat: only with the
 *                        condition of the profile's `edge` (a Fire-type in the Meadow by day), or `{}` = any time, but rarer.
 *                        Legendary / mythical (`leg`), Ultra Beasts and Paradox species are NEVER pooled (excludedWhy).
 *   2. which tier        by evolution stage and Pokédex rarity (tierOf): first stages and plain species are common or
 *                        uncommon, middle stages uncommon, FINAL evolutions are rare, the strongest are very rare.
 *   3. placing           waves in order (`group` 1, 2, 3: the starter four, then Power Garden and Cold Reserve, then the four new
 *                        biomes; each later wave goes first for species nobody can obtain yet, so a new biome adds new Pokémon, not repeats).
 *                        A) every species goes to its best biome with room (or one that suits it at least SPILL as well);
 *                        a full tier pushes it one tier up (a crowd of base forms becomes uncommon); a type takes at most its
 *                        share of the biome's type scores (times `slack`) of a tier, except a theme; each tier keeps
 *                        1 - PRIMARY of its quota for the second homes; B) the species with no room go to any biome that has any
 *                        habitat for them; C) the rest of every quota is filled with SECOND homes (a Water / Normal
 *                        species in the Lake and in the Meadow: a common one is uncommon in the second, a very rare one rare), up to MAX_HOMES biomes.
 *   4. rank gate         common and uncommon: rank 1; rare: 2; very rare: 3 (+1 for a rarity-5 species).
 *   5. conditions        a part of the non-common species needs a weather (rain / fog / chill / storm / heat) or the time of day
 *                        (night / day), by their type (the WHEN tables). Only weathers the biome's park really has are used.
 *   6. temperament       temperFor: derived from types, stats and size, with a short table of iconic exceptions (TEMPER_OVERRIDE).
 *
 * Who lives where in the OPEN biomes (the owner's question "where is my Fire / Ghost / Dragon..."):
 *   Fire      Meadow by day, Cave (any time, rarer)           Psychic  Meadow and Forest at night, Lake in fog, Cave
 *   Fighting  Cave, Meadow and Forest by day                  Ghost    Forest in fog, Lake in fog, Cave (any time)
 *   Dragon    Lake in rain, Cave                              Steel    Cave
 *   Fairy     Meadow, Forest, Lake, Cave (rarer)              Dark     Cave, Forest and Meadow at night, Lake at night
 * (the rest follows the type scores: Normal and Electric in the Meadow, Grass and Bug in the Forest, Water in the Lake, Rock, Ground
 * and Poison in the Cave...). Tiers, weights, slots, level ranges and the clue bonus are the tables TIER / LEVEL / SELECT.
 */
G.Park = G.Park || {};
G.Park.WildConfig = (() => {
  const TIERS = ["common", "uncommon", "rare", "vrare"];

  /**
   * The tiers of a pool.
   *   w       spawn weight of ONE species in the walk (rules.wildPool): the table of the design doc
   *   slots   how many species of the tier are on the trail of one trip (drawn from the eligible ones)
   *   appear  chance that each of those slots is open on a trip (the rare ones are often missing)
   *   rank    reputation rank needed (+1 more for a rarity-5 species)
   *   sight   weight to be THE rare sighting of a trip (the one shy Pokémon of the remote clearing); 0 = never. With no rare or very rare
   *           species open to the player's rank (rank 1), the sighting is an uncommon one.
   *   lvl     levels added to the rank's range (a rarer species is met a little stronger)
   * (How many species a tier holds per biome is the profile's `quota`.)
   */
  const TIER = {
    common: { label: "common", w: 10, slots: 8, appear: 1, rank: 1, sight: 0, lvl: 0 },
    uncommon: { label: "uncommon", w: 5, slots: 6, appear: 1, rank: 1, sight: 0, lvl: 1 },
    rare: { label: "rare", w: 1.5, slots: 2, appear: 0.4, rank: 2, sight: 8, lvl: 2 },
    vrare: { label: "very rare", w: 0.4, slots: 1, appear: 0.25, rank: 3, sight: 2, lvl: 4 },
  };

  /** Level of a wild Pokémon: the range of the player's reputation rank (index = rank - 1) plus the tier's bonus. */
  const LEVEL = {
    byRank: [
      [3, 5],
      [4, 7],
      [6, 9],
      [8, 12],
      [10, 15],
    ],
  };

  /**
   * Selection tuning (wild.js):
   *   clue       each clue of a species (0-3, the park remembers them) multiplies its chance to be drawn by 1 + clue x this
   *   inWhen     an entry whose weather / time condition is active is drawn this much more (rain brings the water species out)
   */
  const SELECT = { clue: 0.5, inWhen: 2 };

  /** Night = the local park clock from `from` o'clock until `to` o'clock; the rest is day. Captured once, at departure. */
  const NIGHT = { from: 20, to: 6 };
  /** Dusk is the two hours before night (the same 18:00 the evolutions use): the walk looks warm and dim, nothing else changes. */
  const DUSK = { from: 18 };

  // ---------------- the shared rule tables ----------------

  /** A species that cannot fit its best biome goes to another one only when that suits it at least this share as well. */
  const SPILL = 0.7;
  /** A second or third home must suit the species at least this share of its best habitat (and be a habitat at all). */
  const SECOND = 0.6;
  /** The most biomes of one group a species may live in. */
  const MAX_HOMES = 3;
  /** Each tier keeps this share of its quota for the species that live in the biome FIRST; the rest goes to second homes (multi-biome species). */
  const PRIMARY = 0.85;

  /**
   * Conditions by type, shared by every profile (a profile's own `when` replaces single entries). `c` = [condition, chance] in order,
   * each chance a share of one fixed hash of (species, biome): the first range the hash falls in wins; a condition the biome cannot
   * have (a weather its park never makes, a time of day indoors) is skipped. Everyday (common) species have none, unless `all`
   * (Ghost and Dark are night creatures: they only ever go by time). `skip` = types that cancel the rule (a flying Poison species).
   */
  const WHEN = {
    ghost: { all: true, c: [["fog", 0.4], ["night", 0.6]] },
    dark: { all: true, c: [["fog", 0.4], ["night", 0.6]] },
    ice: { c: [["chill", 1]] },
    electric: { c: [["storm", 1]] },
    fire: { c: [["day", 0.8]] },
    water: { c: [["rain", 0.3]] },
    bug: { c: [["rain", 0.22], ["night", 0.18]] },
    fairy: { c: [["night", 0.3]] },
    psychic: { c: [["night", 0.5]] },
    flying: { c: [["day", 0.3]], skip: ["poison"] },
    grass: { c: [["day", 0.15]] },
  };

  /** Shorthand of a profile's `quota`: species of common / uncommon / rare / very rare. */
  const q = (common, uncommon, rare, vrare) => ({ common, uncommon, rare, vrare });

  /**
   * THE BIOME TABLE. Scores are 0-3 (see 1. above); `edge` conditions are { weather } or { time } objects, `{}` = no condition.
   * `stage` is a small preference (added to the score when sorting) for first / mid / final / single (no family) species.
   * Quotas: the starter four hold about 146 species, the others what their types supply (a later wave only takes
   * species nobody can obtain yet, then fills with the rest).
   */
  const PROFILES = {
    meadow: {
      open: true,
      group: 1,
      no: 1,
      weather: ["rain"],
      aff: { normal: 3, grass: 2, bug: 2, electric: 2, flying: 2, fairy: 2, fire: 1, psychic: 1, fighting: 1.4, dark: 1 },
      edge: { fire: { time: "day" }, psychic: { time: "night" }, fighting: { time: "day" }, dark: { time: "night" } },
      theme: [],
      slack: 1.2,
      poor: 34,
      stage: { first: 0.4, mid: 0, final: -0.3, single: 0.2 },
      quota: q(40, 68, 34, 11),
      pin: [25, 133, 19, 16, 21, 10, 52],
      starter: ["fire", "psychic"],
    },
    forest: {
      open: true,
      group: 1,
      no: 2,
      weather: ["rain", "fog"],
      aff: { grass: 3, bug: 3, flying: 2, poison: 2, fairy: 2, normal: 1.5, ghost: 1, dark: 1, psychic: 1, fighting: 1.4 },
      edge: { ghost: { weather: "fog" }, dark: { time: "night" }, psychic: { time: "night" }, fighting: { time: "day" } },
      when: { poison: { c: [["night", 0.2]] } },
      theme: [],
      slack: 1.2,
      poor: 34,
      stage: { first: 0.3, mid: 0, final: -0.2, single: 0 },
      quota: q(40, 68, 34, 11),
      pin: [25, 133, 19, 16, 21, 10, 43, 46],
      starter: [],
    },
    lake: {
      open: true,
      group: 1,
      no: 3,
      weather: ["rain", "fog"],
      aff: { water: 3, ice: 1, electric: 1.5, ground: 1.5, fairy: 1.5, bug: 1.5, flying: 1.5, dragon: 1, psychic: 1, ghost: 1, dark: 1, normal: 1 },
      edge: { ice: {}, dragon: { weather: "rain" }, psychic: { weather: "fog" }, ghost: { weather: "fog" }, dark: { time: "night" }, normal: {} },
      theme: ["water"],
      slack: 1.2,
      poor: 34,
      stage: { first: 0, mid: 0, final: 0, single: 0 },
      quota: q(42, 68, 34, 11),
      pin: [21, 54, 60, 183],
      starter: ["dragon"],
    },
    cave: {
      open: true,
      group: 1,
      no: 4,
      indoor: true,
      weather: ["chill"],
      aff: { rock: 3, ground: 3, steel: 2.5, fighting: 2.5, poison: 2, dark: 2, ghost: 1.5, flying: 1, ice: 1, fire: 1, dragon: 1, psychic: 1, fairy: 1, normal: 1 },
      edge: { ice: { weather: "chill" }, fire: {}, dragon: {}, psychic: {}, fairy: {}, normal: {} },
      theme: [],
      slack: 1.2,
      poor: 34,
      stage: { first: -0.3, mid: 0, final: 0.4, single: 0 },
      quota: q(40, 68, 34, 11),
      pin: [46, 41, 74, 50, 66],
      starter: ["ice"],
    },
    // ---- group 2: Power Garden and Cold Reserve (open since step 2) ----
    power: {
      open: true,
      group: 2,
      no: 5,
      weather: ["storm"],
      aff: { electric: 3, steel: 3, normal: 1, fire: 1, ground: 1, psychic: 1 },
      edge: { fire: {}, ground: {}, psychic: {}, normal: {} },
      theme: ["electric", "steel"],
      slack: 1.2,
      poor: 30,
      stage: { first: 0, mid: 0, final: 0.2, single: 0 },
      quota: q(26, 44, 24, 8),
      pin: [],
      starter: [],
    },
    cold: {
      open: true,
      group: 2,
      no: 6,
      weather: ["chill"],
      aff: { ice: 3, water: 1.5, steel: 1.5, rock: 1.5, flying: 1, normal: 1, fairy: 1, psychic: 1 },
      edge: { flying: {}, normal: {}, fairy: {}, psychic: {} },
      theme: ["ice"],
      slack: 1.2,
      poor: 30,
      stage: { first: 0, mid: 0, final: 0.2, single: 0 },
      quota: q(26, 44, 24, 8),
      pin: [],
      starter: [],
    },
    // ---- group 3: the four new biomes of step 2 ----
    swamp: {
      open: true,
      group: 3,
      no: 7,
      weather: ["rain", "fog"],
      aff: { poison: 3, water: 2, ground: 2.5, bug: 2, grass: 2, ghost: 2, dark: 1.5, fairy: 1, electric: 1, normal: 1, psychic: 1, dragon: 1 },
      edge: { fairy: { time: "night" }, electric: { weather: "rain" }, normal: {}, psychic: { weather: "fog" }, dragon: {} },
      theme: ["poison"],
      slack: 1.2,
      poor: 34,
      stage: { first: 0.3, mid: 0, final: 0, single: 0 },
      quota: q(32, 56, 30, 10),
      pin: [],
      starter: [],
    },
    highland: {
      open: true,
      group: 3,
      no: 8,
      weather: ["chill", "fog", "storm"],
      aff: { rock: 3, fighting: 2.5, flying: 2.5, steel: 2, ice: 1.5, dragon: 2, ground: 2, fire: 1.5, electric: 1.5, psychic: 1, normal: 1, fairy: 1, dark: 1 },
      edge: { psychic: { time: "night" }, normal: {}, fairy: {}, dark: { time: "night" } },
      theme: [],
      slack: 1.2,
      poor: 34,
      stage: { first: -0.2, mid: 0, final: 0.4, single: 0 },
      quota: q(32, 56, 30, 10),
      pin: [],
      starter: [],
    },
    coast: {
      open: true,
      group: 3,
      no: 9,
      weather: ["rain", "fog", "storm"],
      aff: { water: 3, flying: 2.5, normal: 2, ground: 1.5, rock: 1.5, electric: 1.5, fairy: 1.5, steel: 1, bug: 1, fire: 1, dragon: 1, psychic: 1, ice: 1, dark: 1 },
      edge: { steel: {}, bug: {}, fire: { time: "day" }, dragon: { weather: "storm" }, psychic: {}, ice: {}, dark: { time: "night" } },
      theme: ["water"],
      slack: 1.2,
      poor: 34,
      stage: { first: 0.2, mid: 0, final: 0, single: 0 },
      quota: q(34, 58, 30, 10),
      pin: [],
      starter: [],
    },
    desert: {
      open: true,
      group: 3,
      no: 10,
      weather: ["heat", "storm"],
      aff: { ground: 3, fire: 2.5, rock: 2, dark: 2, bug: 1.5, poison: 1.5, steel: 1.5, normal: 1.5, fighting: 1.5, dragon: 1.5, psychic: 1.5, grass: 1.5, ghost: 1, electric: 1, flying: 1 },
      edge: { ghost: { time: "night" }, electric: { weather: "storm" }, flying: {} },
      when: { fire: { c: [["heat", 0.5], ["day", 0.4]] } },
      theme: [],
      slack: 1.2,
      poor: 34,
      stage: { first: 0, mid: 0, final: 0.2, single: 0 },
      quota: q(32, 56, 30, 10),
      pin: [],
      starter: [],
    },
  };

  /** Biome ids by group, in the order the generator places them (the order of the table). */
  const ALL = Object.keys(PROFILES);
  const OPEN = ALL.filter((b) => PROFILES[b].open);
  /** Placement waves (`group` 1..3: the starter four, then Power Garden and Cold Reserve, then the four new biomes). Opening a
   *  biome never reshuffles an earlier wave: a later wave only takes species nobody can obtain yet, then fills with the rest. */
  const WAVES = [1, 2, 3].map((g) => ALL.filter((b) => PROFILES[b].group === g));
  /** Biomes that exist as data but are not offered (none now: every profile is open; kept so a future biome can be staged). */
  const CLOSED = ALL.filter((b) => !PROFILES[b].open && !PROFILES[b].planned);
  const PLANNED = ALL.filter((b) => PROFILES[b].planned);
  /** Derived views of the table: the weather each park makes, and species -> the biomes that pin them (the first version's lists). */
  const WEATHERS = Object.fromEntries(ALL.map((b) => [b, PROFILES[b].weather]));
  const HOME = {};
  for (const b of ALL) for (const dex of PROFILES[b].pin) (HOME[dex] = HOME[dex] || []).push(b);
  const quotaOf = (biome, tier) => PROFILES[biome].quota[tier];

  /** Never pooled: legendary and mythical (`leg`: the rifts own them), Ultra Beasts, Paradox species. */
  const ULTRA_BEASTS = [793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806];
  const PARADOX = [
    984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006,
    1007, 1008, 1009, 1010, 1020, 1021, 1022, 1023,
  ];
  const excludedWhy = (d) =>
    d.leg
      ? "legendary"
      : ULTRA_BEASTS.includes(d.dex)
        ? "ultra-beast"
        : PARADOX.includes(d.dex)
          ? "paradox"
          : "";

  /** Temperament of the iconic species, over the derived one. The walk's tempers: timid, curious, calm, aggressive, territorial. */
  const TEMPER_OVERRIDE = {
    133: "timid",
    19: "curious",
    16: "calm",
    21: "aggressive",
    10: "timid",
    52: "curious",
    43: "timid",
    46: "curious",
    54: "curious",
    60: "timid",
    183: "calm",
    41: "aggressive",
    74: "territorial",
    50: "curious",
    66: "territorial",
    25: "curious",
    143: "calm",
    95: "territorial",
    130: "aggressive",
    129: "timid",
    79: "calm",
    39: "curious",
    35: "timid",
    37: "timid",
    63: "timid",
    92: "curious",
    104: "timid",
    27: "curious",
    23: "aggressive",
    24: "aggressive",
    56: "aggressive",
    58: "curious",
    77: "curious",
    81: "curious",
    100: "curious",
    108: "calm",
    113: "calm",
    114: "calm",
    131: "calm",
    132: "curious",
    137: "curious",
    147: "timid",
    172: "timid",
    175: "timid",
    187: "timid",
    194: "calm",
    213: "calm",
    220: "curious",
    238: "timid",
  };
// ---------------- small helpers ----------------

/** A fixed 32-bit mix of a few integers -> [0, 1). Never changes: pools must be identical on every machine and every version. */
function mix(...n) {
  let h = 2166136261;
  for (const x of n) {
    h ^= Math.floor(x) | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const familySize = (dex) => {
  const f = G.Evolution && G.Evolution.familyOf(dex);
  return f ? f.members.length : 1;
};
const evolves = (dex) =>
  !!(G.EVOLUTIONS && G.EVOLUTIONS[dex] && G.EVOLUTIONS[dex].length);
const stageOf = (dex) =>
  G.EVOLUTION_FAMILIES && G.EVOLUTION_FAMILIES[dex]
    ? G.EVOLUTION_FAMILIES[dex][1]
    : 0;
/** 'single' (no family), 'first', 'mid' or 'final': the key of a profile's `stage` preference. */
const stageClass = (dex) =>
  familySize(dex) < 2
    ? "single"
    : !evolves(dex)
      ? "final"
      : stageOf(dex) === 0
        ? "first"
        : "mid";
  // ---------------- temperament ----------------

  /**
   * The wild temperament of a species: scores from its types, stats and size, the best one wins (ties: a fixed order by number).
   * Small and fast things are timid, mid-sized all-rounders curious, sturdy slow ones calm, strong fighters aggressive and the big
   * ground / rock / steel / dragon ones territorial (they guard a resource site). Iconic species are in TEMPER_OVERRIDE.
   */
  function deriveTemper(d) {
    const has = (...t) => t.some((x) => d.types.includes(x));
    const big = d.bst >= 480,
      small = d.bst <= 340;
    if (d.bst >= 500 && has("rock", "ground", "steel", "fighting", "dragon"))
      return "territorial";
    const s = {
      aggressive:
        (has("fighting", "dark", "dragon") ? 2 : 0) +
        (has("fire", "poison", "bug", "rock") ? 1 : 0) +
        (d.atk >= 1.12 ? 1.5 : 0) +
        (d.bst >= 420 ? 1 : 0) -
        (has("fairy", "grass", "water", "psychic") ? 1 : 0),
      timid:
        (small ? 2 : d.bst <= 400 ? 1 : 0) +
        (d.hp <= 80 ? 1 : 0) +
        (has("fairy", "psychic", "flying", "ice", "ghost") ? 1 : 0) +
        (d.spd >= 110 && d.hp <= 85 ? 1 : 0) -
        (d.atk >= 1.2 ? 2 : 0),
      curious:
        (has("bug", "electric", "normal", "poison", "water", "grass") ? 1 : 0) +
        (d.bst > 300 && d.bst < 440 ? 1 : 0) +
        (d.spd >= 95 ? 0.5 : 0),
      calm:
        (has("grass", "water", "ground", "steel", "rock") ? 1 : 0) +
        (d.df >= 75 || d.sd >= 75 ? 1 : 0) +
        (d.spd <= 75 ? 1.5 : 0) +
        (d.hp >= 100 ? 1 : 0) +
        (big ? 0.5 : 0),
    };
    const order = ["curious", "calm", "timid", "aggressive"];
    const rot = d.dex % 4; // a tie goes to a different temperament for different species, but always the same one for a species
    let best = null;
    for (let i = 0; i < 4; i++) {
      const t = order[(i + rot) % 4];
      if (best === null || s[t] > s[best] + 1e-9) best = t;
    }
    return best;
  }
  const temperFor = (dex) =>
    TEMPER_OVERRIDE[dex] ||
    (G.DEX_BY[dex] ? deriveTemper(G.DEX_BY[dex]) : "curious");

  // ---------------- tier, gate, condition ----------------

  /** Tier of a species by evolution stage and rarity (see the header). */
  function tierOf(d) {
    const r = d.rarity || 1;
    if (familySize(d.dex) < 2)
      return ["common", "common", "uncommon", "rare", "vrare"][r - 1];
    if (evolves(d.dex))
      return stageOf(d.dex) === 0
        ? r <= 2
          ? "common"
          : "uncommon"
        : r <= 3
          ? "uncommon"
          : "rare";
    return r >= 4 ? "vrare" : "rare";
  }
  const rankOf = (tier, d) =>
    Math.min(5, TIER[tier].rank + ((d.rarity || 1) >= 5 ? 1 : 0));

  /** Is the time of day / weather condition `c` something this biome can have? (indoors there is no day or night) */
  const canHave = (biome, c) =>
    c === "day" || c === "night"
      ? !PROFILES[biome].indoor
      : WEATHERS[biome].includes(c);
  const asWhen = (c) => (c === "day" || c === "night" ? { time: c } : { weather: c });

  /** The condition of a species in a biome (null = always there). `edge` is the mandatory one of an edge habitat. */
  function whenFor(biome, d, tier, edge) {
    if (edge) return edge.weather || edge.time ? Object.assign({}, edge) : null;
    const P = PROFILES[biome],
      h = mix(d.dex, P.no, 77);
    for (const t of d.types) {
      const rule = (P.when && P.when[t]) || WHEN[t];
      if (!rule || (rule.skip || []).some((s) => d.types.includes(s))) continue;
      if (tier === "common" && !rule.all) continue; // the everyday species are always there
      let acc = 0;
      for (const [c, p] of rule.c) {
        // A common species only ever goes by the clock (a weather would close it on most trips).
        if (!canHave(biome, c) || (tier === "common" && c !== "night" && c !== "day"))
          continue;
        acc += p;
        if (h < acc) return asWhen(c);
      }
    }
    return null;
  }

  // ---------------- the generator ----------------

  /** Score of a species in a biome and its edge rule: { score, edge, prim } (edge = the condition object, or undefined). */
  function scoreIn(biome, d) {
    const a = PROFILES[biome].aff;
    const x = a[d.types[0]] || 0,
      y = d.types[1] ? a[d.types[1]] || 0 : 0;
    const score = Math.max(x, y) + 0.5 * Math.min(x, y);
    const prim = x >= y ? d.types[0] : d.types[1]; // the type that makes it at home here
    if (score >= 1.5) return { score, prim };
    const rule = score >= 1 ? PROFILES[biome].edge[prim] : null;
    return rule ? { score, edge: rule, prim } : { score: 0 };
  }

  /** The sort key of a species' best habitat: its score, +5 when that habitat is a poor one (below 2: it goes first, see `poor`). */
  const best = (sc) => {
    const m = Math.max(0, ...sc.map((x) => x.score));
    return m > 0 && m < 2 ? m + 5 : m;
  };
  /** Every species reachable from `seed` (a Set of dex numbers) by evolving, the seed included. */
  function spread(seed) {
    const got = new Set(seed);
    const todo = [...seed];
    while (todo.length) {
      const d = todo.pop();
      for (const edge of (G.EVOLUTIONS && G.EVOLUTIONS[d]) || [])
        if (!got.has(edge.to)) (got.add(edge.to), todo.push(edge.to));
    }
    return got;
  }

  let POOLS = null;
  function generate() {
    const species = (G.DEX || []).filter((d) => !excludedWhy(d));
    const pools = {};
    for (const b of ALL)
      pools[b] = {
        biome: b,
        open: PROFILES[b].open,
        planned: !!PROFILES[b].planned,
        entries: [],
        count: { common: 0, uncommon: 0, rare: 0, vrare: 0 },
        byType: {}, // tier + type -> species placed (the variety cap)
        poor: 0, // species placed in a poor habitat (`poor`)
        has: new Set(),
      };
    // The most one type may take of a tier: its share of the biome's type scores (a Forest's Grass 3 of 17), times the profile's slack.
    const weight = Object.fromEntries(
      ALL.map((b) => [b, Object.values(PROFILES[b].aff).reduce((a, x) => a + x, 0)]),
    );
    const capOf = (b, tier, type) =>
      Math.max(
        2,
        Math.ceil(
          (PROFILES[b].slack * quotaOf(b, tier) * (PROFILES[b].aff[type] || 1)) /
            weight[b],
        ),
      );
    const homes = {}; // dex -> the biomes (of every group) it is placed in
    const place = (b, d, tier, sc, poor) => {
      const pool = pools[b];
      pool.count[tier]++;
      if (sc.prim) pool.byType[tier + sc.prim] = (pool.byType[tier + sc.prim] || 0) + 1;
      if (poor) pool.poor++;
      pool.has.add(d.dex);
      (homes[d.dex] = homes[d.dex] || []).push(b);
      pool.entries.push({
        dex: d.dex,
        tier,
        rank: rankOf(tier, d),
        temper: temperFor(d.dex),
        when: whenFor(b, d, tier, sc.edge),
        edge: !!sc.edge,
        score: sc.score,
      });
    };
    /**
     * The tier `d` takes in `b` when it starts at `from`, or null when there is no room. A full tier pushes it ONE tier up (a crowd
     * of base forms becomes uncommon; an uncommon species with no evolution may become rare); a very rare one may come down to rare.
     * `relax` ignores the type cap (the last resort of the second pass); a theme type never meets the cap.
     */
    const fit = (b, d, from, prim, relax) => {
      const seq = [from];
      if (from === "common") seq.push("uncommon");
      else if (from === "uncommon" && !evolves(d.dex)) seq.push("rare");
      else if (from === "vrare") seq.push("rare");
      return seq.find(
        (t) =>
          pools[b].count[t] < Math.ceil(PRIMARY * quotaOf(b, t)) &&
          (relax ||
            PROFILES[b].theme.includes(prim) ||
            (pools[b].byType[t + prim] || 0) < capOf(b, t, prim)),
      ) || null;
    };
    const placedHere = (dex, group) => group.some((b) => pools[b].has.has(dex));
    const isPoor = (sc) => !!sc.edge || sc.score < 2;
    const bias = (b, d) => PROFILES[b].stage[stageClass(d.dex)] || 0;
    const groupSpots = (group, d) =>
      group
        .map((b) => ({ b, ...scoreIn(b, d) }))
        .filter((x) => x.score > 0);

    let obtainable = new Set(); // species a player can get from the groups placed so far (placed ones and what they evolve into)
    for (const group of [...WAVES, CLOSED, PLANNED].filter((g) => g.length)) {
      // The species of this group, those nobody can obtain yet first, then the ones most at home in a poor habitat, then the best fit.
      const rows = [];
      for (const d of species) {
        const sc = groupSpots(group, d);
        const pins = group.filter((b) => PROFILES[b].pin.includes(d.dex));
        if (!sc.length && !pins.length) continue;
        rows.push({
          d,
          sc,
          top: Math.max(0, ...sc.map((x) => x.score)),
          tier: tierOf(d),
          key:
            best(sc) +
            (pins.length ? 10 : 0) +
            (obtainable.has(d.dex) ? 0 : 20) +
            mix(d.dex, 5) * 0.01,
        });
      }
      rows.sort((a, b) => b.key - a.key || a.d.dex - b.d.dex);

      // 0) the hand-made lists of the first version keep their place, whatever the quota says.
      for (const r of rows)
        for (const b of group.filter((x) => PROFILES[x].pin.includes(r.d.dex))) {
          const sc = r.sc.find((x) => x.b === b) || { score: 1.5 };
          place(b, r.d, r.tier, sc, false);
        }

      // A) the best biome with room; then B) any habitat at all, for what found no room.
      for (const pass of ["best", "any"])
        for (const r of rows) {
          if (placedHere(r.d.dex, group)) continue;
          const spots = r.sc
            .slice()
            .sort(
              (a, b) =>
                b.score + bias(b.b, r.d) - (a.score + bias(a.b, r.d)) ||
                pools[a.b].entries.length - pools[b.b].entries.length,
            );
          for (const s of spots) {
            if (pass === "best" && s.score < SPILL * r.top) continue;
            const poor = isPoor(s);
            if (poor && pools[s.b].poor >= PROFILES[s.b].poor) continue;
            const from = poor && r.tier === "common" ? "uncommon" : r.tier; // a poorer habitat is never "common"
            const t = fit(s.b, r.d, from, s.prim, pass === "any");
            if (!t) continue;
            place(s.b, r.d, t, s, poor);
            break;
          }
        }

      // Starters are always somewhere (a type with no natural home goes to a biome that names it).
      if (group === WAVES[0])
        for (const d of species) {
          if (!d.starter || (homes[d.dex] || []).length) continue;
          // The biome that suits it best, else the one that names its type (`starter`), else the first.
          const sc = groupSpots(WAVES[0], d).sort((a, c) => c.score - a.score)[0];
          const b = sc
            ? sc.b
            : WAVES[0].find((x) => PROFILES[x].starter.includes(d.types[0])) || WAVES[0][0];
          place(b, d, "uncommon", sc ? { ...sc, edge: undefined } : { score: 1.5 }, false);
        }

      // C) fill what is left of each quota with SECOND homes: round 1 gives a second biome, round 2 a third (a common one is uncommon there).
      for (let homesNow = 1; homesNow < MAX_HOMES; homesNow++) {
        const pairs = [];
        for (const r of rows)
          for (const s of r.sc)
            if (s.score >= SECOND * r.top)
              pairs.push({ r, s, key: s.score + bias(s.b, r.d) + mix(r.d.dex, s.b.length, 8) * 0.01 });
        pairs.sort((a, b) => b.key - a.key || a.r.d.dex - b.r.d.dex);
        for (const { r, s } of pairs) {
          const mine = (homes[r.d.dex] || []).filter((x) => group.includes(x));
          if (mine.length !== homesNow || pools[s.b].has.has(r.d.dex)) continue;
          const poor = isPoor(s);
          if (poor && pools[s.b].poor >= PROFILES[s.b].poor) continue;
          const from = r.tier === "common" ? "uncommon" : r.tier === "vrare" ? "rare" : r.tier;
          // Here a full tier does not push up: the second home only takes what its own tier has room for.
          if (
            pools[s.b].count[from] >= quotaOf(s.b, from) ||
            !(
              PROFILES[s.b].theme.includes(s.prim) ||
              (pools[s.b].byType[from + s.prim] || 0) < capOf(s.b, from, s.prim)
            )
          )
            continue;
          place(s.b, r.d, from, s, poor);
        }
      }
      obtainable = spread(new Set(Object.keys(homes).map(Number)));
    }
    for (const b of ALL) {
      pools[b].entries.sort(
        (a, c) =>
          TIERS.indexOf(a.tier) - TIERS.indexOf(c.tier) || a.dex - c.dex,
      );
      delete pools[b].has;
    }
    return pools;
  }
  /** The pools { biome: { biome, open, planned, entries: [{ dex, tier, rank, temper, when, edge, score }], count } } (built once). */
  const pools = () => POOLS || (POOLS = generate());
  const poolOf = (biome) => pools()[biome] || null;

  return {
    OPEN,
    WAVES,
    CLOSED,
    PLANNED,
    ALL,
    TIERS,
    TIER,
    LEVEL,
    SELECT,
    NIGHT,
    DUSK,
    WEATHERS,
    indoor: (biome) => !!(PROFILES[biome] && PROFILES[biome].indoor),
    PROFILES,
    WHEN,
    HOME,
    TEMPER_OVERRIDE,
    quotaOf,
    mix,
    excludedWhy,
    temperFor,
    deriveTemper,
    tierOf,
    stageClass,
    spread,
    pools,
    poolOf,
  };
})();
