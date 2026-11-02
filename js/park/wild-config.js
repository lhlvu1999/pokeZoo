/* ============ wild-config.js — Pokemon Park: which wild Pokémon live where (design doc 9.1 / 17.4) ============
 * DATA + GENERATOR. Nobody types 300 species by hand: every biome's pool is generated, once, from RULES plus a few OVERRIDE
 * tables, and is the same on every machine (no randomness, only a fixed hash). The selection of a trip (js/park/wild.js) reads it.
 *
 *   1. who is eligible   each biome gives every type an AFFINITY (AFF); a species scores its two types
 *                        (best + half of the other). Score >= 1.5 is a habitat of the species; a score of 1 to 1.5
 *                        is an EDGE habitat: only with a condition (EDGE, e.g. a Fire-type in the Meadow by day).
 *                        Legendary / mythical (`leg`), Ultra Beasts and Paradox species are NEVER pooled (EXCLUDED).
 *   2. which tier        by evolution stage and Pokédex rarity (tierOf): first stages and plain species are common or
 *                        uncommon, middle stages uncommon, FINAL evolutions are rare, the strongest are very rare.
 *   3. quotas            each tier of a biome has a size (TIER.quota). A species goes to its best biome with room (or to
 *                        another that suits it at least SPILL as well); a full tier pushes it one tier up (a crowd of base forms
 *                        becomes uncommon). Variety guards: no type takes more than TYPE_SHARE of a tier (single-theme biomes
 *                        are exempt: THEME), and the poor habitats (Fire in the Meadow, Ghost in the Forest...) get up to
 *                        POOR_MAX places first. Hand-made lists keep their place (HOME), starters are always placed.
 *   4. rank gate         common and uncommon: rank 1; rare: 2; very rare: 3 (+1 for a rarity-5 species).
 *   5. conditions        a part of the non-common species needs a weather (rain / fog / chill / storm) or the time of day
 *                        (night / day), by their type (whenFor). Only weathers the biome really has are used (WEATHERS).
 *   6. temperament       temperFor: derived from types, stats and size, with a short table of iconic exceptions (TEMPER_OVERRIDE).
 *
 * Tiers, weights, slots, level ranges and the clue bonus are the tables TIER / LEVEL / CLUES: change a number here and the rest follows
 * (tests/park-wild.test.cjs checks the invariants). The four open biomes get about 70 species each, the two closed ones (Power Garden,
 * Cold Reserve) about 30 each: data only, ready for the day they open.
 */
G.Park = G.Park || {};
G.Park.WildConfig = (() => {
  const OPEN = ["meadow", "forest", "lake", "cave"];
  const CLOSED = ["power", "cold"];
  const TIERS = ["common", "uncommon", "rare", "vrare"];

  /**
   * The tiers of a pool.
   *   w       spawn weight of ONE species in the walk (rules.wildPool): the table of the design doc
   *   slots   how many species of the tier are on the trail of one trip (drawn from the eligible ones)
   *   appear  chance that each of those slots is open on a trip (the rare ones are often missing)
   *   rank    reputation rank needed (+1 more for a rarity-5 species)
   *   sight   weight to be THE rare sighting of a trip (the one shy Pokémon of the remote clearing); 0 = never. With no rare or very rare
   *           species open to the player's rank (rank 1), the sighting is an uncommon one.
   *   quota   species per tier in an open biome; `quotaClosed` in a closed one
   *   lvl     levels added to the rank's range (a rarer species is met a little stronger)
   */
  const TIER = {
    common: {
      label: "common",
      w: 10,
      slots: 8,
      appear: 1,
      rank: 1,
      sight: 0,
      quota: 14,
      quotaClosed: 6,
      lvl: 0,
    },
    uncommon: {
      label: "uncommon",
      w: 5,
      slots: 6,
      appear: 1,
      rank: 1,
      sight: 0,
      quota: 26,
      quotaClosed: 10,
      lvl: 1,
    },
    rare: {
      label: "rare",
      w: 1.5,
      slots: 2,
      appear: 0.75,
      rank: 2,
      sight: 8,
      quota: 20,
      quotaClosed: 10,
      lvl: 2,
    },
    vrare: {
      label: "very rare",
      w: 0.4,
      slots: 1,
      appear: 0.35,
      rank: 3,
      sight: 2,
      quota: 8,
      quotaClosed: 4,
      lvl: 4,
    },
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

  /** The walk's weather ids a biome can really produce (js/park/biomes.js + explore-host.js): conditions use only these. */
  const WEATHERS = {
    meadow: ["rain"],
    forest: ["rain", "fog"],
    lake: ["rain", "fog"],
    cave: ["chill"],
    power: ["storm"],
    cold: ["chill"],
  };

  // ---------------- the rules ----------------

  /** Type affinity per biome (0-3). Single-type species need a score of 1.5; below that a species needs an EDGE rule. */
  const AFF = {
    meadow: {
      normal: 3,
      grass: 2,
      bug: 2,
      electric: 2,
      flying: 2,
      fairy: 2,
      fire: 1,
      psychic: 1,
    },
    forest: {
      grass: 3,
      bug: 3,
      flying: 2,
      poison: 2,
      fairy: 2,
      normal: 1.5,
      ghost: 1,
      dark: 1,
      psychic: 1,
    },
    lake: {
      water: 3,
      ice: 0.5,
      ground: 0.5,
      electric: 0.5,
      fairy: 0.5,
      bug: 0.5,
      flying: 0.5,
      dragon: 1,
    },
    cave: {
      rock: 3,
      ground: 3,
      steel: 2.5,
      poison: 2,
      dark: 2,
      fighting: 2,
      ghost: 1.5,
      flying: 1,
      ice: 1,
      fire: 1,
      dragon: 1,
      psychic: 1,
    },
    power: { electric: 3, steel: 3, normal: 1, fire: 1, ground: 1, psychic: 1 },
    cold: {
      ice: 3,
      water: 1.5,
      steel: 1.5,
      rock: 1.5,
      flying: 1,
      normal: 1,
      fairy: 1,
    },
  };
  /** Edge habitats (score 1-1.5): the species of that primary type live there only under this condition. */
  const EDGE = {
    meadow: { fire: { time: "day" }, psychic: { time: "night" } },
    forest: {
      ghost: { weather: "fog" },
      dark: { time: "night" },
      psychic: { time: "night" },
    },
    lake: { dragon: { weather: "rain" } },
    cave: {
      ice: { weather: "chill" },
      fire: {},
      dragon: {},
      psychic: {},
      flying: null,
    },
    power: { fire: {}, ground: {}, psychic: {}, normal: {} },
    cold: { flying: {}, normal: {}, fairy: {} },
  };

  /** The most a single type may take of one tier of a biome (a share of its quota, at least 2). */
  const TYPE_SHARE = 0.3;
  /** Single-theme biomes may be all one type (a Lake of Water Pokémon): the cap does not apply to these. */
  const THEME = { lake: ["water"], power: ["electric", "steel"], cold: ["ice"] };
  /** A species that cannot fit its best biome goes to another one only when that suits it at least this share as well. */
  const SPILL = 0.7;
  /** Species whose habitat here is a poor one (an edge type or a score under 2) may take at most this many places of an open biome. */
  const POOR_MAX = 12;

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

  /** The hand-made lists of the first version keep their place: species -> the biomes it was listed in. */
  const HOME = {
    25: ["meadow", "forest"],
    133: ["meadow", "forest"],
    19: ["meadow", "forest"],
    16: ["meadow", "forest"],
    21: ["meadow", "forest", "lake"],
    10: ["meadow", "forest"],
    52: ["meadow"],
    43: ["forest"],
    46: ["forest", "cave"],
    54: ["lake"],
    60: ["lake"],
    183: ["lake"],
    41: ["cave"],
    74: ["cave"],
    50: ["cave"],
    66: ["cave"],
  };
  /** Starters (`starter` in the Pokédex) are always pooled somewhere: this is where a type without a natural home sends them. */
  const STARTER_HOME = {
    fire: ["meadow", "cave"],
    psychic: ["meadow"],
    dragon: ["lake"],
    ice: ["cave"],
  };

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
  const BIOME_NO = {
    meadow: 1,
    forest: 2,
    lake: 3,
    cave: 4,
    power: 5,
    cold: 6,
  };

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
  const tierUp = (t) => TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(t) + 1)];

  /** The condition of a species in a biome (null = always there). `edge` is the mandatory one of an edge habitat. */
  function whenFor(biome, d, tier, edge) {
    if (edge) return edge.weather || edge.time ? Object.assign({}, edge) : null;
    const has = (t) => d.types.includes(t),
      h = mix(d.dex, BIOME_NO[biome], 77),
      wx = WEATHERS[biome];
    const indoors = biome === "cave";
    if (has("ghost") || has("dark")) {
      if (indoors) return null;
      if (wx.includes("fog") && h < 0.4 && tier !== "common")
        return { weather: "fog" };
      return { time: "night" };
    }
    if (tier === "common") return null; // the everyday species are always there
    if (has("ice") && wx.includes("chill")) return { weather: "chill" };
    if (has("electric") && wx.includes("storm")) return { weather: "storm" };
    if (has("fire") && !indoors && h < 0.8) return { time: "day" };
    if (has("water") && wx.includes("rain") && h < 0.3)
      return { weather: "rain" };
    if (has("bug") && !indoors)
      return h < 0.22 && wx.includes("rain")
        ? { weather: "rain" }
        : h < 0.4
          ? { time: "night" }
          : null;
    if (has("fairy") && !indoors && h < 0.3) return { time: "night" };
    if (has("psychic") && !indoors && h < 0.5) return { time: "night" };
    if (has("flying") && !has("poison") && !indoors && h < 0.3)
      return { time: "day" };
    if (has("grass") && !indoors && h < 0.15) return { time: "day" };
    if (has("poison") && biome === "forest" && h < 0.2)
      return { time: "night" };
    return null;
  }

  // ---------------- the generator ----------------

  /** Score of a species in a biome and its edge rule: { score, edge } (edge = the condition object, or undefined). */
  function scoreIn(biome, d) {
    const a = AFF[biome];
    const x = a[d.types[0]] || 0,
      y = d.types[1] ? a[d.types[1]] || 0 : 0;
    const score = Math.max(x, y) + 0.5 * Math.min(x, y);
    const prim = x >= y ? d.types[0] : d.types[1]; // the type that makes it at home here
    if (score >= 1.5) return { score, prim };
    const rule = score >= 1 && EDGE[biome] ? EDGE[biome][prim] : null;
    return rule ? { score, edge: rule, prim } : { score: 0 };
  }

  /** The sort key of a species' best habitat: its score, +5 when that habitat is a poor one (below 2: it goes first, see POOR_MAX). */
  const best = (sc) => {
    const m = Math.max(0, ...sc.map((x) => x.score));
    return m > 0 && m < 2 ? m + 5 : m;
  };

  let POOLS = null;
  function generate() {
    const pools = {};
    const dex = (G.DEX || []).filter((d) => !excludedWhy(d));
    const place = (biome, d, tier, score, edge, prim) => {
      const pool = pools[biome];
      pool.count[tier]++;
      if (prim) pool.byType[tier + prim] = (pool.byType[tier + prim] || 0) + 1;
      pool.entries.push({
        dex: d.dex,
        tier,
        rank: rankOf(tier, d),
        temper: temperFor(d.dex),
        when: whenFor(biome, d, tier, edge),
        edge: !!edge,
        score,
      });
    };
    // No single type fills more than TYPE_SHARE of a tier (a Cave of only Rock and Ground, a Meadow of only Normal): the variety cap.
    const typeCap = (biome, tier) =>
      Math.max(2, Math.ceil(TYPE_SHARE * quotaOf(biome, tier)));
    const quotaOf = (biome, tier) =>
      TIER[tier][OPEN.includes(biome) ? "quota" : "quotaClosed"];
    for (const b of [...OPEN, ...CLOSED])
      pools[b] = {
        biome: b,
        open: OPEN.includes(b),
        entries: [],
        count: { common: 0, uncommon: 0, rare: 0, vrare: 0 },
        byType: {}, // tier + type -> species placed (the variety cap below)
        poor: 0, // species placed in a poor habitat (POOR_MAX)
      };
    const taken = {}; // dex -> the biomes of the same group (open / closed) it is already placed in

    for (const group of [OPEN, CLOSED]) {
      // Most at home first; the closed group prefers species the open biomes did not take (so opening one adds variety).
      const rows = dex.map((d) => {
        const sc = group
          .map((b) => ({ b, ...scoreIn(b, d) }))
          .filter((x) => x.score > 0);
        const home = (HOME[d.dex] || []).filter((b) => group.includes(b));
        const free = group === CLOSED && !(taken[d.dex] || []).length ? 1 : 0;
        return {
          d,
          sc,
          home,
          top: Math.max(0, ...sc.map((x) => x.score)),
          // Most at home first, but the poorer habitats (edge and 1.5-2 scores: a pure Ghost in the Forest, a Fire-type in the Meadow) are
          // given a head start over the ordinary 2s, or the crowd of everyday species would take every place and no Psychic, Ghost,
          // Dark, Fire or Dragon species would ever be wild.
          key:
            best(sc) +
            (home.length ? 10 : 0) +
            free * 0.25 -
            (group === CLOSED && !free ? 5 : 0),
        };
      });
      rows.sort((a, b) => b.key - a.key || mix(a.d.dex, 5) - mix(b.d.dex, 5));
      for (const r of rows) {
        const d = r.d;
        const tier = tierOf(d);
        const spots = r.home.length
          ? r.home.map((b) => ({
              b,
              ...(r.sc.find((x) => x.b === b) || { score: 1.5 }),
            }))
          : r.sc
              .slice()
              .sort(
                (a, b) =>
                  b.score - a.score ||
                  pools[a.b].entries.length - pools[b.b].entries.length,
              );
        let placed = 0;
        for (const s of spots) {
          // A second biome only for hand-made homes and a few true generalists (a fixed 15% of the species with a high score in both).
          if (
            placed &&
            !(r.home.length || (s.score >= 2.5 && mix(d.dex, 9) < 0.15))
          )
            break;
          if (placed >= Math.max(2, r.home.length)) break;
          // A species only spills over into a biome that suits it at least SPILL of its best (an Ivysaur is not a cave dweller).
          if (!r.home.length && s.score < SPILL * r.top) continue;
          let t = tier;
          const poor = !!s.edge || s.score < 2;
          if (poor && !r.home.length && pools[s.b].poor >= POOR_MAX) continue;
          if (poor) t = TIERS[Math.max(TIERS.indexOf(t), 1)]; // a poorer habitat is never "common"
          const start = TIERS.indexOf(t);
          let fit = null;
          // A full tier pushes a species ONE tier up at most (a crowd of base forms becomes uncommon); never from rare to very rare.
          for (let i = start; i <= (start <= 1 ? start + 1 : start); i++)
            if (
              pools[s.b].count[TIERS[i]] < quotaOf(s.b, TIERS[i]) &&
              ((THEME[s.b] || []).includes(s.prim) ||
                (pools[s.b].byType[TIERS[i] + s.prim] || 0) <
                  typeCap(s.b, TIERS[i]))
            ) {
              fit = TIERS[i];
              break;
            }
          if (!fit && r.home.length) fit = t; // a hand-made home is kept even when the tier is full
          if (!fit && d.starter && !placed && group === OPEN) fit = "uncommon";
          if (!fit) continue;
          place(s.b, d, fit, s.score, s.edge, s.prim);
          if (poor) pools[s.b].poor++;
          (taken[d.dex] = taken[d.dex] || []).push(s.b);
          placed++;
        }
        // Starters are always somewhere (a type with no natural home goes to its STARTER_HOME).
        if (d.starter && !placed && group === OPEN) {
          const b = (STARTER_HOME[d.types[0]] || [group[0]]).filter((x) =>
            group.includes(x),
          )[0];
          if (b) {
            place(b, d, "uncommon", 1.5, null);
            (taken[d.dex] = taken[d.dex] || []).push(b);
          }
        }
      }
    }
    for (const b of Object.keys(pools))
      pools[b].entries.sort(
        (a, c) =>
          TIERS.indexOf(a.tier) - TIERS.indexOf(c.tier) || a.dex - c.dex,
      );
    return pools;
  }

  /** The pools { biome: { biome, open, entries: [{ dex, tier, rank, temper, when, edge, score }], count } } (built once). */
  const pools = () => POOLS || (POOLS = generate());
  const poolOf = (biome) => pools()[biome] || null;

  return {
    OPEN,
    CLOSED,
    TIERS,
    TIER,
    LEVEL,
    SELECT,
    NIGHT,
    WEATHERS,
    AFF,
    EDGE,
    HOME,
    TEMPER_OVERRIDE,
    TYPE_SHARE,
    mix,
    excludedWhy,
    temperFor,
    deriveTemper,
    tierOf,
    pools,
    poolOf,
  };
})();
