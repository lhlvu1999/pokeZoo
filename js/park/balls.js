/* ============ balls.js — Pokemon Park: Poké Ball tiers ============
 * Design doc 5.4 and 8.1. Four tiers of ball, ALL of their numbers in one table (BALLS) so tuning a ball never
 * means touching rules:
 *
 *   Poké Ball    x1    the shop ball (Economy.SHOP); what an old save's single `balls` count becomes
 *   Great Ball   x1.5  crafted at the Workshop (rank 2)
 *   Ultra Ball   x2    crafted at the Workshop (rank 3)
 *   Master Ball  always catches (never a legendary or mythical one); a milestone: one very costly Workshop
 *                recipe at the top reputation rank, and only one can be carried
 *
 * The catch odds of a throw are the scene's confidence (catch.js, with its reasons) times the ball's multiplier,
 * capped at MAX_ODDS: a better ball NEVER lowers the odds (tests/park-balls.test.cjs checks it).
 *
 * The park keeps one count per tier: `p.balls = { poke, great, ultra, master }` (save version 5; an older save's
 * number becomes the Poké Balls, see clean()). An expedition packs balls per tier up to PACK.total in all,
 * the walk only knows the total, and the record says how many of each tier were thrown, so the trip's end
 * can charge the right tiers (expedition.js).
 */
G.Park = G.Park || {};
G.Park.Balls = (() => {
  const P = () => G.Park;
  const E = () => G.Park.Economy;
  const TIERS = ["poke", "great", "ultra", "master"];
  const int = (v, max = 1e9) =>
    Math.floor(Math.max(0, Math.min(max, Number.isFinite(+v) ? +v : 0)));

  /**
   * The table. Per tier:
   *   mult        multiplier of the catch chance (ignored when `guaranteed`)
   *   guaranteed  the throw always catches (unless the species rule below blocks the ball)
   *   rank        reputation rank that opens the ball (crafting); Poké Balls are sold from the start
   *   craft       Workshop recipe { coins, rp, berries, gives } (gives = balls per craft), null = not crafted
   *   cap         the most of this tier the park can hold (save sanitizing)
   *   icon        G.Icons id: the gacha's rarity balls, reused (red, blue, black-yellow, purple)
   */
  const BALLS = {
    poke: {
      name: "Poké Ball",
      short: "Poké",
      icon: "ball",
      mult: 1,
      guaranteed: false,
      rank: 1,
      craft: null,
      cap: 999,
      blurb: "The standard ball. Sold in the shop.",
    },
    great: {
      name: "Great Ball",
      short: "Great",
      icon: "ball2",
      mult: 1.5,
      guaranteed: false,
      rank: 2,
      craft: { coins: 50, rp: 3, berries: 4, gives: 2 },
      cap: 99,
      blurb: "A sturdier ball: 1.5 times the catch chance.",
    },
    ultra: {
      name: "Ultra Ball",
      short: "Ultra",
      icon: "ball3",
      mult: 2,
      guaranteed: false,
      rank: 3,
      craft: { coins: 120, rp: 10, berries: 8, gives: 2 },
      cap: 99,
      blurb: "A high-performance ball: double the catch chance.",
    },
    master: {
      name: "Master Ball",
      short: "Master",
      icon: "ball4",
      mult: 1,
      guaranteed: true,
      rank: 5,
      craft: { coins: 1500, rp: 150, berries: 60, gives: 1 },
      cap: 1,
      blurb:
        "Never fails, except against legendary and mythical Pokémon. One at a time: a milestone.",
    },
  };
  /** The ceiling of a boosted (non-guaranteed) throw: a Great or Ultra Ball never makes a catch certain. */
  const MAX_ODDS = 0.97;
  /** What an expedition packs: at most `total` balls in all, and at most `perTier` of each tier. */
  const PACK = {
    total: 8,
    perTier: { poke: 8, great: 8, ultra: 8, master: 1 },
  };
  /** Balls found at the resource sites of the walk are Poké Balls, `great` of them turn out to be Great Balls. */
  const FOUND = { great: 0.1 };

  const known = (t) => !!BALLS[t];
  const nameOf = (t) => (BALLS[t] || BALLS.poke).name;

  // ---------------- the inventory: { poke, great, ultra, master } ----------------

  const fresh = (poke = 0) => ({
    poke: int(poke, BALLS.poke.cap),
    great: 0,
    ultra: 0,
    master: 0,
  });
  const sum = (t) => TIERS.reduce((n, k) => n + int(t && t[k]), 0);

  /**
   * Any stored value as a clean inventory, every count clamped to its tier's cap. A NUMBER is an older save's
   * `balls` and becomes that many Poké Balls; anything unreadable becomes `fallback` Poké Balls.
   */
  function clean(src, fallback = 0) {
    if (src && typeof src === "object" && !Array.isArray(src))
      return Object.fromEntries(
        TIERS.map((t) => [t, int(src[t], BALLS[t].cap)]),
      );
    if (
      (typeof src === "number" || typeof src === "string") &&
      Number.isFinite(+src)
    )
      return fresh(src);
    return fresh(fallback);
  }
  /** The park's inventory, repaired in place when a test or an old object left a number there. */
  function stock(p) {
    if (!p.balls || typeof p.balls !== "object") p.balls = clean(p.balls);
    return p.balls;
  }
  const count = (p, tier) => int(stock(p)[tier]);
  const total = (p) => sum(stock(p));
  /** Adds (or removes, when negative) balls of one tier: whole numbers, never below 0, never above the tier's cap. */
  function add(p, tier, n) {
    if (!known(tier)) return;
    const s = stock(p);
    s[tier] = int(Math.round((int(s[tier]) + n) * 100) / 100, BALLS[tier].cap);
  }

  // ---------------- odds ----------------

  /** Catch chance of a throw of `tier` when the scene's confidence (without any ball) is `base`. */
  function chance(base, tier) {
    const b = BALLS[tier];
    if (!b) return base;
    if (b.guaranteed) return 1;
    return Math.max(base, Math.min(MAX_ODDS, base * b.mult));
  }
  /** Why a ball cannot be thrown at this species, or { ok: true }. Master Balls never work on legendary or mythical ones. */
  function canThrow(tier, dex) {
    if (!known(tier)) return { ok: false, why: "Unknown ball." };
    const sp = G.DEX_BY && G.DEX_BY[dex];
    if (BALLS[tier].guaranteed && sp && sp.leg)
      return {
        ok: false,
        why: `${sp.name} is legendary: a Master Ball cannot catch it. Win its trust instead.`,
      };
    return { ok: true };
  }
  /** "x1.5 catch chance", "never fails": the bonus in words. */
  const bonusText = (tier) =>
    BALLS[tier].guaranteed
      ? "never fails"
      : BALLS[tier].mult === 1
        ? "no bonus"
        : `x${BALLS[tier].mult} catch chance`;

  // ---------------- packing for an expedition ----------------

  /**
   * A wanted pack as a legal one: whole numbers, at most the stock of each tier, at most PACK.perTier of each, and at
   * most PACK.total in all (the cheaper tiers keep their places first). `stockOf` = the park's inventory, or null
   * (a saved record is checked without a stock: it was legal when it was packed).
   */
  function cleanPack(want, stockOf) {
    const out = fresh(0);
    let left = PACK.total;
    for (const t of TIERS) {
      const n = Math.min(
        int(want && want[t]),
        PACK.perTier[t],
        stockOf ? int(stockOf[t]) : Infinity,
        left,
      );
      out[t] = n;
      left -= n;
    }
    return out;
  }
  /** What is packed when the player does not choose: cheapest balls first, never a Master Ball. */
  function defaultPack(p) {
    const s = stock(p),
      want = fresh(0);
    let left = PACK.total;
    for (const t of TIERS.filter((x) => !BALLS[x].guaranteed)) {
      want[t] = Math.min(int(s[t]), PACK.perTier[t], left);
      left -= want[t];
    }
    return want;
  }
  /** A pack cut down to `n` balls in all, the best tiers going first (used when the walk's own count is lower). */
  function fit(tiers, n) {
    const out = Object.assign(
      fresh(0),
      Object.fromEntries(TIERS.map((t) => [t, int(tiers && tiers[t])])),
    );
    let over = sum(out) - int(n);
    for (const t of [...TIERS].reverse()) {
      const cut = Math.min(out[t], Math.max(0, over));
      out[t] -= cut;
      over -= cut;
    }
    return out;
  }
  /** Balls still in the pack of the expedition record `exp` (packed minus thrown, tier by tier). */
  function packLeft(exp) {
    const pack = (exp.pack && exp.pack.tiers) || fresh(0),
      used = exp.ballsUsed || {};
    return Object.fromEntries(
      TIERS.map((t) => [t, Math.max(0, int(pack[t]) - int(used[t]))]),
    );
  }
  /**
   * How many of each tier a finished trip threw. `exp.ballsUsed` is what the scenes recorded; `totalUsed` is the
   * walk's own count. A throw the record does not know (an older result) is a Poké Ball, and the record can never
   * claim more than the pack held or than the walk says.
   */
  function usedTiers(exp, totalUsed) {
    const pack = (exp.pack && exp.pack.tiers) || fresh(0),
      rec = exp.ballsUsed || {};
    const out = Object.fromEntries(
      TIERS.map((t) => [t, Math.min(int(rec[t], 999), int(pack[t], 999))]),
    );
    const walk = int(totalUsed, 999);
    const seen = sum(out);
    if (seen < walk) out.poke += walk - seen;
    else if (seen > walk) return fit(out, walk);
    return out;
  }
  /** The tiers of `n` balls found on the trail: Poké Balls, and each one is a Great Ball with chance FOUND.great (seeded). */
  function foundTiers(seed, n) {
    const out = fresh(0);
    for (let i = 0; i < int(n, 99); i++)
      out[P().rand(seed, 650, i) < FOUND.great ? "great" : "poke"]++;
    return out;
  }

  // ---------------- crafting at the Workshop ----------------

  /** { coins, rp, berries, gives, rank } of a crafted ball, or null (Poké Balls are bought, not crafted). */
  const recipe = (tier) =>
    BALLS[tier] && BALLS[tier].craft
      ? Object.assign({ rank: BALLS[tier].rank }, BALLS[tier].craft)
      : null;
  /** Can the Workshop make this ball now? → { ok, why?, cost: { coins, rp, berries }, rank, gives } */
  function canCraft(p, tier) {
    const rc = recipe(tier);
    if (!rc)
      return { ok: false, why: "This ball is not made at the Workshop." };
    // The Workshop building makes the coins and the berries of a craft cheaper (facilities.js); without one the cost is the plain recipe.
    const plain = {
      coins: rc.coins || 0,
      rp: rc.rp || 0,
      berries: rc.berries || 0,
    };
    const cost = G.Park.Facilities ? G.Park.Facilities.craftCost(p, plain) : plain;
    const base = { cost, rank: rc.rank, gives: rc.gives };
    if (E().rank(p.rep) < rc.rank)
      return Object.assign(
        {
          ok: false,
          why: `Needs reputation rank ${rc.rank} (${E().rankName(rc.rank)}).`,
        },
        base,
      );
    const room = BALLS[tier].cap - count(p, tier);
    if (room < rc.gives)
      return Object.assign(
        {
          ok: false,
          why:
            BALLS[tier].cap === 1
              ? `You already carry a ${nameOf(tier)}.`
              : `You can carry at most ${BALLS[tier].cap} ${nameOf(tier)}s.`,
        },
        base,
      );
    const lack = [];
    if (p.coins < cost.coins) lack.push(`${cost.coins} coins`);
    if (p.rp < cost.rp) lack.push(`${cost.rp} research`);
    if (p.berries < cost.berries) lack.push(`${cost.berries} berries`);
    if (lack.length)
      return Object.assign(
        { ok: false, why: `Needs ${lack.join(", ")}.` },
        base,
      );
    return Object.assign({ ok: true }, base);
  }
  /** Crafts one batch. → the canCraft result (ok = false when nothing was made) */
  function craft(p, tier) {
    const c = canCraft(p, tier);
    if (!c.ok) return c;
    E().add(p, "coins", -c.cost.coins);
    E().add(p, "rp", -c.cost.rp);
    E().add(p, "berries", -c.cost.berries);
    add(p, tier, c.gives);
    return c;
  }

  return {
    TIERS,
    BALLS,
    MAX_ODDS,
    PACK,
    FOUND,
    known,
    nameOf,
    fresh,
    sum,
    clean,
    stock,
    count,
    total,
    add,
    chance,
    canThrow,
    bonusText,
    cleanPack,
    defaultPack,
    fit,
    packLeft,
    usedTiers,
    foundTiers,
    recipe,
    canCraft,
    craft,
  };
})();
