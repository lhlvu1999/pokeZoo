/* Seasons, migrations and conservation spotlights (design doc 8.3 and 14.1). Numbers only; rules in seasons.js. */
G.Park = G.Park || {};
G.Park.SeasonsConfig = (() => {
  /** Local calendar days in one season (then the next season begins). */
  const CYCLE = 28;

  /** Base weight multiplier for a migrant species during its season (fair boost, not a gate). */
  const MIGRATION_MUL = 1.4;

  /** After a conservation spotlight is claimed, each migrant of that season keeps +1 clue cap (catch-up, 14.1). */
  const CATCHUP_CLUE = 1;

  const SEASONS = [
  {
    id: "spring",
    name: "Spring migration",
    detail: "Travelers pass through on their way to summer grounds.",
    migrants: {
      meadow: [10, 52, 100],
      forest: [1, 19, 43],
      lake: [7, 72, 129],
      cave: [41, 74, 246],
      power: [81, 239, 312],
      cold: [79, 225, 363],
      swamp: [1, 69, 191],
      highland: [56, 238, 374],
      coast: [16, 120, 170],
      desert: [46, 187, 345],
    },
  },
  {
    id: "summer",
    name: "Summer bloom",
    detail: "Warm-weather species visit parks that can host them.",
    migrants: {
      meadow: [16, 81, 133],
      forest: [10, 21, 46],
      lake: [21, 79, 138],
      cave: [46, 95, 261],
      power: [100, 304, 374],
      cold: [138, 238, 410],
      swamp: [13, 72, 265],
      highland: [81, 299, 408],
      coast: [79, 138, 194],
      desert: [74, 228, 509],
    },
  },
  {
    id: "autumn",
    name: "Autumn passage",
    detail: "Flocks move south; a few species linger in every biome.",
    migrants: {
      meadow: [19, 83, 163],
      forest: [13, 29, 69],
      lake: [54, 116, 170],
      cave: [50, 111, 296],
      power: [172, 309, 403],
      cold: [140, 278, 458],
      swamp: [43, 92, 290],
      highland: [193, 304, 410],
      coast: [83, 140, 278],
      desert: [95, 246, 540],
    },
  },
  {
    id: "winter",
    name: "Winter shelter",
    detail: "Cold-country visitors seek calm habitats for a while.",
    migrants: {
      meadow: [21, 84, 173],
      forest: [16, 32, 92],
      lake: [60, 120, 194],
      cave: [66, 228, 302],
      power: [179, 311, 417],
      cold: [220, 361, 459],
      swamp: [48, 167, 406],
      highland: [225, 371, 415],
      coast: [84, 163, 283],
      desert: [102, 322, 551],
    },
  },
  ];
  const BY_ID = Object.fromEntries(SEASONS.map((s) => [s.id, s]));

  /**
   * One conservation spotlight per season (personal goal, 14.1: no synchronous multiplayer). Rewards are modest and never power-only.
   * Kinds match the counters seasons.js listens for: release (Storage), hatch (Nursery), trip (expedition return), claim (visitor request).
   */
  const SPOTLIGHTS = [
    {
      season: "spring",
      id: "spring_release",
      title: "Spring release circle",
      text: "Release one Pokémon from Storage into the wild while the spring migrants pass through.",
      kind: "release",
      need: 1,
      reward: { coins: 45, rp: 5, rep: 0.5 },
    },
    {
      season: "summer",
      id: "summer_hatch",
      title: "Summer hatch watch",
      text: "Hatch an egg in any Nursery before the summer bloom ends.",
      kind: "hatch",
      need: 1,
      reward: { coins: 50, rp: 6, rep: 0.5 },
    },
    {
      season: "autumn",
      id: "autumn_trip",
      title: "Autumn trail count",
      text: "Complete two expeditions that return safely during the autumn passage.",
      kind: "trip",
      need: 2,
      reward: { coins: 55, rp: 6, rep: 1 },
    },
    {
      season: "winter",
      id: "winter_claim",
      title: "Winter guest thanks",
      text: "Claim one visitor request while winter guests shelter in the parks.",
      kind: "claim",
      need: 1,
      reward: { coins: 60, rp: 8, rep: 1 },
    },
  ];
  const SPOT_BY_SEASON = Object.fromEntries(SPOTLIGHTS.map((s) => [s.season, s]));

  return { CYCLE, MIGRATION_MUL, CATCHUP_CLUE, SEASONS, BY_ID, SPOTLIGHTS, SPOT_BY_SEASON };
})();