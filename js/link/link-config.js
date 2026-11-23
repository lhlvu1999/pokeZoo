/* ============ link-config.js — the Survivor link: every number and table ============
 * The Survivor game and the Pokémon Park share ONE save document (G.DB.save). Their links live in a small section of
 * their own, `save.link` (rules: js/link/link.js, the park side: js/link/link-park.js). This file holds every number so the
 * owner can tune the link in one place, and the tests read it (tests/link-*.test.cjs). No code, no DOM.
 *
 * THE FAIRNESS RULE (non-negotiable): nothing the park owns ever applies INSIDE a Survivor run: no stats, damage, health,
 * speed, starting items, luck, starting coins or revive. The link only (1) writes down a delivery when a run ends,
 * (2) pays a weekly ticket and unlocks partners OUTSIDE runs, directly in the save. tests/link-fairness.test.cjs proves it.
 *
 * DEFAULTS IN FORCE (owner decisions of 2026-11-23, taken without blocking; design doc 20.11 lists them with their tests):
 *   companions   invited once per species, ever (no re-invite after a release); a companion pays nothing and is never released for rewards
 *   partners     rarity <= PARTNER.maxRarity (3), never legendary, PARTNER.perWeek (2) a week, once per species (653 species)
 *   co-op runs   count for supplies; guests, runs under RUN.minSec and test-shortcut runs do not
 *   gifts        GIFT_BY_RANK tickets a week, once per week across devices
 */
G.LinkConfig = (() => {
  // ---------------- 1. runs pay the park (supply deliveries) ----------------

  /**
   * A run is recorded like a ranking run counts: at least `minSec` seconds (js/net/ranking.js MIN_T = 120), a signed-in
   * account (never a guest), never a run that used the test shortcuts (G.Game.debugTime / debugSpeed / debugLevelUp).
   */
  const RUN = { minSec: 120, maxSec: 7200, maxBosses: 20, maxRifts: 40 };

  /**
   * What a delivery is worth (formula, per delivery):
   *   minutes counted  m = floor(min(runSec, maxMin * 60) / 60); the first `fullMin` minutes pay the full rate, the rest
   *                    pay `lateMul` of it (a very long run is not a better farm than several normal ones).
   *   effective        eff = min(m, fullMin) + lateMul * max(0, m - fullMin)
   *   bosses / rifts   counted up to `max` each (the run has at most 5 bosses; rifts are capped the same way)
   *   amount           floor( eff * perMin + min(bosses, boss.max) * boss + min(rifts, rift.max) * rift ), per resource
   *   caps             perDelivery (one delivery never pays more) and perDay (everything the park claims in one local day)
   * Park income for scale (park.js / economy.js): a healthy park earns about 4 coins per 30 s tick, about 8 coins a minute while the
   * park is open; a first park expansion costs 120-160 coins, a second park 200. A 15-minute run is worth about 40 coins:
   * a few minutes of park time, never a shortcut past the park's own progression. Research is the scarce resource
   * (the Pokédex and releases pay it in single digits), so it pays the least.
   */
  const PAY = {
    maxMin: 45,
    fullMin: 20,
    lateMul: 0.5,
    perMin: { coins: 1, berries: 0.4, rp: 1 / 15 },
    boss: { coins: 3, berries: 1, rp: 0.25, max: 5 },
    rift: { coins: 4, berries: 1, rp: 0.5, max: 5 },
    perDelivery: { coins: 60, berries: 20, rp: 5 },
    perDay: { coins: 150, berries: 50, rp: 8 },
  };
  const RES = ["coins", "berries", "rp"]; // the three resources a delivery pays, in the order the UI shows them

  /**
   * The queue of deliveries waiting for the park: at most `max` (the oldest drop first: offline accumulation is capped) and none
   * older than `maxAgeDays`. `claimed` ids are remembered (capped); older ones are covered by `floor` (see link.js).
   */
  const QUEUE = { max: 12, maxAgeDays: 7, claimedMax: 240, logMax: 8 };

  // ---------------- 2. companions from the Survivor collection ----------------

  /**
   * A species owned in Survivor can be invited into the park ONCE, ever (link.companions[dex]): a COPY (Survivor ownership is never
   * touched). It arrives as a newcomer at this level (by rarity 1..5) and friendship, `from: 'survivor'`, with a history line.
   * It gives no reputation, no research and no coins when it arrives, and releasing it pays nothing (park.js releaseReward), so
   * nothing can be farmed; and because the record is permanent, invite -> release -> invite is impossible by construction.
   * `legendary` species are not invited (the park has its own rules for them).
   */
  const COMPANION = {
    friend: 30,
    levelByRarity: [5, 8, 12, 16, 20],
    noLegendary: true,
  };

  // ---------------- 3. park gifts to Survivor ----------------

  /** Reputation thresholds of the park ranks (a copy of Economy.RANKS: a test keeps them equal; Survivor does not load the park). */
  const RANK_REP = [0, 10, 25, 45, 70];
  /** Gacha tickets (x1) per ISO week by park rank 1..5, claimed when the Survivor menu opens. Rank 1 (just started) gets none. */
  const GIFT_BY_RANK = [0, 1, 1, 2, 3];

  /**
   * Titles earned in the park, shown in the Survivor profile title list (js/systems/progress.js titles()). Each row: id, the title
   * (at most 40 characters: firestore.rules limits the public profile title) and the rule over the park facts (link.js parkFacts):
   *   { started, rank, species (species caught or hatched), hatched, parks, biomes, shinies (shinies caught or hatched in the park) }
   */
  const TITLES = [
    { id: "start", title: "Sanctuary Keeper", need: (f) => f.started },
    { id: "rank2", title: "Community Host", need: (f) => f.rank >= 2 },
    { id: "rank3", title: "Reserve Warden", need: (f) => f.rank >= 3 },
    { id: "rank4", title: "Research Chief", need: (f) => f.rank >= 4 },
    { id: "rank5", title: "World Guardian", need: (f) => f.rank >= 5 },
    { id: "sp25", title: "Wild Friend", need: (f) => f.species >= 25 },
    { id: "sp100", title: "Species Scout", need: (f) => f.species >= 100 },
    { id: "egg10", title: "Egg Whisperer", need: (f) => f.hatched >= 10 },
    { id: "parks3", title: "Landowner", need: (f) => f.parks >= 3 },
    { id: "biomes", title: "Biome Master", need: (f) => f.biomes >= 10 },
    // The shiny encounters of the park (cosmetic titles only: a park shiny never becomes a Survivor shiny, see the design doc 21.7).
    { id: "shiny1", title: "Sparkling Keeper", need: (f) => f.shinies >= 1 },
    { id: "shiny5", title: "Shiny Collector", need: (f) => f.shinies >= 5 },
    // The legend trails of the park (design doc 9.3): cosmetic titles only (a guardian never becomes a Survivor partner, companion or shiny).
    { id: "guardian1", title: "Guardian Friend", need: (f) => f.guardians >= 1 },
    { id: "guardian5", title: "Legend Keeper", need: (f) => f.guardians >= 5 },
  ];
  const TITLE_MAX = 40;

  // ---------------- 4. park partners in Survivor ----------------

  /**
   * A species caught or hatched in the park (resident `from` 'expedition' or 'hatched': never the starting roster or a companion),
   * normal form (never shiny), whose resident reaches friendship 100, becomes a playable Survivor partner: G.DB.grant(dex, 'park').
   * Guards for the Survivor economy: at most `maxRarity` (Pokédex rarity 1-3: the 4-5 star species stay gacha-only), never `leg`,
   * at most `perWeek` unlocks per ISO week, once per species (link.partners), and unlocking never consumes the resident.
   */
  const PARTNER = {
    friend: 100,
    maxRarity: 3,
    perWeek: 2,
    fromOk: ["expedition", "hatched"],
  };

  const VERSION = 1;
  return {
    VERSION,
    RUN,
    PAY,
    RES,
    QUEUE,
    COMPANION,
    RANK_REP,
    GIFT_BY_RANK,
    TITLES,
    TITLE_MAX,
    PARTNER,
  };
})();
