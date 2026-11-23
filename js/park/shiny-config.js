/* ============ shiny-config.js — Pokemon Park: every number of the shiny encounters (design doc "Shiny encounters") ============
 * Pure data; the rules are js/park/shiny.js and the walk's own plain-data table (js/explore/config.js SHINY). Nothing here is
 * paid for and nothing is a bare gamble: the rate rises with a visible, earned progress meter (the SHINY SIGN) and has a hard bound.
 *
 * DEFAULTS IN FORCE (owner decisions of 2026-11-23, taken without blocking; design doc 21.13 lists them with their tests):
 *   the Sign resets when a shiny APPEARS (Shiny.afterTrip; a lost shiny leaves CONSOLE points), never on a catch
 *   a park shiny never becomes a Survivor shiny or partner (it gives two titles only: js/link/link-config.js)
 *   catch odds equal a normal Pokémon's; a knock out of a shiny asks twice
 *
 *   RATE       the base chance of ONE placed wild Pokémon being shiny, and how many the walk places (about ten per trip)
 *   METER      the Shiny Sign: what fills it, its steps and the rate multiplier of each, the daily cap
 *   PITY       the hard pity: after this many trips without a shiny the next trip always carries one
 *   CONSOLE    the consolation when a shiny that was seen got away
 *   BOOSTS     permanent small boosts earned with the Pokédex (visible in the Expedition popup)
 *   EGG        the shiny chance of an egg (a shiny parent raises it a little)
 *   RECORD     the Pokédex record of shinies and its milestone live in dex-config.js (`shiny`)
 * A species can only roll when its sprite meta has a shiny (`sh`), and never a legendary or mythical one (`leg`).
 */
G.Park = G.Park || {};
G.Park.ShinyConfig = (() => {
  /**
   * 1 in 256 per wild Pokémon placed; the walk places about ten per trip (80x80 map: size / 8). `share` = the typical part of a pool
   * whose species can be shiny (958 of the 967 species have shiny sheets; the plain words of the card use it).
   */
  const RATE = { base: 1 / 256, placed: 10, share: 0.99 };

  /**
   * The Shiny Sign meter (0..max). Each trip that made at least one stop adds points; scouting adds more. The rate is multiplied by the
   * highest step the meter has reached. It resets to 0 ONLY when a shiny appears (the trip that carried one), and a shiny that got away
   * gives a small consolation (CONSOLE).
   *   points   by how the trip ended, per NEW sighting (up to `sightingMax`), the rare sighting of the trip, and per catch
   *   daily    the most points that can be earned in one local day (so spamming trips cannot fill it in an afternoon)
   *   steps    [{ at, mult, name }] ordered; the multiplier of the highest `at` the meter has reached
   */
  const METER = {
    max: 100,
    daily: 20,
    points: {
      complete: 3,
      retreat: 2,
      exhausted: 1.5,
      sighting: 0.5,
      sightingMax: 3,
      rare: 1.5,
      catch: 0.25,
      catchMax: 2,
    },
    steps: [
      { at: 0, mult: 1, name: "Quiet" },
      { at: 25, mult: 1.5, name: "Stirring" },
      { at: 50, mult: 2, name: "Glimmering" },
      { at: 75, mult: 3, name: "Shimmering" },
      { at: 100, mult: 4, name: "Dazzling" },
    ],
  };

  /** Trips (that count) since the last shiny; the trip after `hard` of them is always a shiny trip. */
  const PITY = { hard: 150 };

  /** A seen shiny that was lost (it fled, was knocked out, left on its own): this many Shiny Sign points back, once per trip. */
  const CONSOLE = { points: 10 };

  /**
   * Pokédex boosts: when the share of species SEEN reaches `seen`, the rate gets `add` more of itself (additive: +25% and +25%
   * make x1.5). The total can never exceed `max` (x2).
   */
  const BOOSTS = {
    max: 2,
    steps: [
      { seen: 0.25, add: 0.25, text: "25% of the Pokédex seen" },
      { seen: 0.5, add: 0.25, text: "50% of the Pokédex seen" },
    ],
  };

  /** The most the whole rate can be multiplied by (the meter's best step times the Pokédex boost): a safety net for a hand-edited save. */
  const MULT_MAX = 8;

  /** Eggs: the chance an egg is shiny, by how many of its parents are shiny (never for a species with no shiny sheets). */
  const EGG = { base: 1 / 1024, one: 1 / 256, both: 1 / 128 };

  /** What a shiny's presence changes in the catch scene: nothing about the odds; only words (catch-help.js) and the confirmation. */
  const CATCH = {
    guide: "A shiny! Use your best ball: it will not wait forever.",
  };

  /** Caps of the saved state (a hand-edited save cannot go beyond them). */
  const CAPS = { since: 100000, found: 99999 };

  return {
    RATE,
    METER,
    PITY,
    CONSOLE,
    BOOSTS,
    MULT_MAX,
    EGG,
    CATCH,
    CAPS,
  };
})();
