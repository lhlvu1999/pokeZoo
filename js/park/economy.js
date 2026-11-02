/* ============ economy.js — Pokemon Park: coins, research points, supplies, reputation ============
 * A deliberately small economy (design doc, section 8.1). The park keeps its OWN
 * balances inside save.park; it never touches the PokéSurvivor coins or tickets.
 * They are shared by every park the player runs:
 *
 *   coins       earned from visitors, spent on repairs, buildings, new parks and supplies
 *   rp          Research Points, earned from discoveries and failed catches
 *   berries     food for residents and a trust item on expeditions (a supply)
 *   balls       Poké Balls for battle catches (a supply). START.balls and the shop are PLAIN Poké Balls: the park
 *               keeps one count per ball tier (balls.js), and add(p, 'balls', n) adds Poké Balls.
 *   rep         reputation: grows with new residents, catches, expedition returns and thriving
 *               habitats. Its rank (section 8.3) unlocks additional parks.
 */
G.Park = G.Park || {};
G.Park.Economy = (() => {
  const MAX = 999999;

  /** Balances of a brand new park. Berries start moderate: the starter garden has to keep up. */
  const START = { coins: 60, rp: 0, rep: 0, berries: 24, balls: 4 };

  /** Prices of the little shop in the Park tab. */
  const SHOP = {
    ball: { cost: 15, gives: { balls: 1 }, label: "Poké Ball" },
    berries: { cost: 10, gives: { berries: 4 }, label: "4 Berries" },
  };
  const REPAIR_COST = 40;

  // Reputation ranks (design doc 8.3): [reputation needed, name].
  const RANKS = [
    [0, "Small Sanctuary"],
    [10, "Community Park"],
    [25, "Regional Reserve"],
    [45, "National Research Park"],
    [70, "World Sanctuary"],
  ];
  // Reputation earned by each kind of good news (kept in one place so it is easy to tune).
  const REP = {
    resident: 1, // a new resident joins a park
    catch: 2, // a wild Pokémon is won on an expedition
    expedition: 1, // a team comes back with its route completed
    thriving: 0.03, // each park day a park is Thriving (health 75+); small but steady
  };

  /**
   * CONSERVATION RELEASE (design doc 4.3 and 8.1): letting a Pokémon go back to the wild pays research. The same
   * table pays a resident (js/park/park.js releaseResident) and a newcomer waiting for a home (releasePending);
   * the rules live in park.js (releaseReward). Raw reward = base + level + friendship + first, then:
   *   base      by rarity 1..5 (G.DEX rarity)
   *   level     +1 per `per` levels, at most `max`
   *   friend    +1 per `per` friendship, at most `max` (a newcomer has no bond yet: 0)
   *   first     one-time bonus for the first release of a species
   *   repeat    indexed by the earlier releases of the SAME species (the last row repeats): the raw reward is
   *             multiplied by `mul` (never below `min`; `mul: 0` pays nothing), so catch-and-release cannot farm
   *   dailyCap  research that releases can pay in one calendar day (local date), however many go
   * The flat +2 of the first prototype survives as the floor: the first two releases of a species pay at least 2.
   */
  const RELEASE = {
    base: [2, 3, 4, 6, 8],
    level: { per: 10, max: 3 },
    friend: { per: 25, max: 3 },
    first: 3,
    repeat: [
      { mul: 1, min: 2 },
      { mul: 0.5, min: 2 },
      { mul: 0.25, min: 1 },
      { mul: 0, min: 0 },
    ],
    dailyCap: 20,
    logMax: 50, // the released log keeps this many farewells
  };

  /**
   * STORAGE (the box, design doc 4.3 and 8.1): a limited number of slots for Pokémon that are not living in a park.
   *   base    slots of a Small Sanctuary (rank 1)
   *   perRank slots gained at each reputation rank above the first (rank 5 = base + 4 x perRank)
   *   step    slots of one expansion bought with coins
   *   max     the most slots in all (rank bonus and expansions together); no purchase goes past it
   *   prices  coins of the 1st, 2nd... expansion (it rises with every purchase; the list length is the most purchases)
   */
  const STORAGE = {
    base: 12,
    perRank: 6,
    step: 6,
    max: 60,
    prices: [80, 160, 280, 440, 640, 900, 1200, 1600],
  };

  // Multiple parks: at most MAX_PARKS, and the n-th needs a rank and a one-time fee.
  const MAX_PARKS = 4;
  // Indexed by the number of parks already owned: PARK_UNLOCKS[1] is the SECOND park.
  const PARK_UNLOCKS = [
    { rank: 1, cost: 0 },
    { rank: 2, cost: 200 },
    { rank: 3, cost: 500 },
    { rank: 4, cost: 1000 },
  ];

  /** Rank 1..5 for a reputation value. */
  const rank = (rep) => RANKS.filter((r) => rep >= r[0]).length;
  const rankOf = (rep) => RANKS[rank(rep) - 1][1];
  const rankName = (n) => RANKS[Math.max(1, Math.min(RANKS.length, n)) - 1][1];

  /** Rank, its name and progress to the next one (the UI shows this under the resources). */
  function rankInfo(rep) {
    const n = rank(rep),
      next = RANKS[n] || null;
    const from = RANKS[n - 1][0];
    return {
      n,
      name: RANKS[n - 1][1],
      next: next ? { n: n + 1, name: next[1], at: next[0] } : null,
      pct: next ? Math.round(((rep - from) / (next[0] - from)) * 100) : 100,
    };
  }

  /**
   * What the next park needs and whether the player meets it, with the reasons it is locked.
   * → { max, rank, rankName, cost, haveRank, haveCoins, ok, reasons: [text] } (ok=false when maxed out)
   */
  function nextPark(p) {
    const owned = p.parks.length;
    if (owned >= MAX_PARKS) {
      return {
        max: true,
        ok: false,
        reasons: [`You already run the maximum of ${MAX_PARKS} parks.`],
      };
    }
    const need = PARK_UNLOCKS[owned];
    const haveRank = rank(p.rep) >= need.rank,
      haveCoins = p.coins >= need.cost;
    const reasons = [];
    if (!haveRank)
      reasons.push(
        `Needs reputation rank ${need.rank} (${rankName(need.rank)}); you are ${rankOf(p.rep)}.`,
      );
    if (!haveCoins)
      reasons.push(
        `Needs ${need.cost} coins; you have ${Math.floor(p.coins)}.`,
      );
    return {
      max: false,
      rank: need.rank,
      rankName: rankName(need.rank),
      cost: need.cost,
      haveRank,
      haveCoins,
      ok: haveRank && haveCoins,
      reasons,
    };
  }

  /**
   * Adds (or removes, when negative) a balance, clamped to [0, MAX]. Balances keep two
   * decimals because skills can produce fractions of a berry; the UI shows whole numbers.
   */
  function add(p, key, n) {
    if (key === "balls") return G.Park.Balls.add(p, "poke", n);
    p[key] = Math.max(
      0,
      Math.min(MAX, Math.round(((p[key] || 0) + n) * 100) / 100),
    );
  }
  const can = (p, cost) => p.coins >= cost;

  /** Buys a shop item. → { ok, why? } */
  function buy(p, id) {
    const it = SHOP[id];
    if (!it) return { ok: false, why: "Unknown item." };
    if (!can(p, it.cost)) return { ok: false, why: "Not enough coins." };
    add(p, "coins", -it.cost);
    for (const k in it.gives) add(p, k, it.gives[k]);
    return { ok: true };
  }

  /** Repair price after any "Heavy Lifting" discount (percent, capped at 60). */
  const repairCost = (discount) =>
    Math.round(REPAIR_COST * (1 - Math.min(60, discount || 0) / 100));

  /**
   * Coins earned per tick by ONE park: visitors like healthy habitats (overall 0..100), plus
   * skill tips. A park with nobody living in it has nothing to visit, so it earns nothing.
   */
  const incomePerTick = (overall, tips, residents = 1) =>
    residents > 0 ? 1 + Math.floor(overall / 20) + Math.round(tips || 0) : 0;

  return {
    MAX,
    START,
    SHOP,
    REPAIR_COST,
    RANKS,
    REP,
    RELEASE,
    STORAGE,
    MAX_PARKS,
    PARK_UNLOCKS,
    rank,
    rankOf,
    rankName,
    rankInfo,
    nextPark,
    add,
    can,
    buy,
    repairCost,
    incomePerTick,
  };
})();
