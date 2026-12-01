/* ============ goals-config.js — Pokemon Park: daily and weekly park goals and calendar events (feature program F-DAILY, F-CAL) ============
 * Pure data (the rules are js/park/goals.js, the card is js/ui/park-goals-ui.js, the clock is js/park/clock.js). Park seasons and their
 * conservation spotlights (seasons-config.js) are NOT touched: goals and events are a second, shorter rhythm beside them.
 *
 *   DAILY / WEEKLY   the pools a day (a week) draws from, deterministic from the day number so every device draws the same ones:
 *                    { id, kind, need, minRank, text, reward: { coins, rp, rep? } }. `kind` is the counter the park already keeps
 *                    (goals.js `note` is called next to the visitor requests and the spotlights): trip, catch, claim, feed, gather,
 *                    hatch, evolve, release.
 *   EVENTS           real-date windows in UTC (month and day, the year does not matter; a window may cross the new year). The date comes
 *                    from the web server's clock (clock.js), never from the device alone, so changing the device's date does not open one.
 *
 * THE SIZE OF IT (design 8.1: keep the economy readable): a day is worth at most DAILY_MAX, a week at most WEEKLY_MAX, an event EVENT_MAX.
 * About an hour of play earns 480 to 830 coins and 65 research: all the goals of a week together are about an hour and a half of that, so
 * they are a reason to come back and never a way past the park's own progression. tests/park-decisions.test.cjs pins the ceilings.
 */
G.Park = G.Park || {};
G.Park.GoalsConfig = (() => {
  const PICK = { daily: 3, weekly: 2 };

  const DAILY = [
    { id: "d_trip", kind: "trip", need: 1, minRank: 1, text: "Bring a team home from an expedition.", reward: { coins: 25, rp: 2 } },
    { id: "d_catch", kind: "catch", need: 1, minRank: 1, text: "Win a wild Pokémon on an expedition.", reward: { coins: 30, rp: 2 } },
    { id: "d_claim", kind: "claim", need: 1, minRank: 1, text: "Claim a visitor request.", reward: { coins: 20, rp: 2 } },
    { id: "d_feed", kind: "feed", need: 3, minRank: 1, text: "Share 3 berries with your residents.", reward: { coins: 15, rp: 1 } },
    { id: "d_gather", kind: "gather", need: 4, minRank: 1, text: "Gather at 4 resource sites on an expedition.", reward: { coins: 20, rp: 1 } },
    { id: "d_hatch", kind: "hatch", need: 1, minRank: 2, text: "Hatch an egg in a Nursery.", reward: { coins: 30, rp: 3 } },
    { id: "d_evolve", kind: "evolve", need: 1, minRank: 2, text: "Evolve one of your residents.", reward: { coins: 30, rp: 3 } },
    { id: "d_release", kind: "release", need: 1, minRank: 2, text: "Release a Pokémon from Storage into the wild.", reward: { coins: 15, rp: 1 } },
  ];

  const WEEKLY = [
    { id: "w_trip", kind: "trip", need: 5, minRank: 1, text: "Bring teams home from 5 expeditions.", reward: { coins: 90, rp: 6, rep: 0.5 } },
    { id: "w_catch", kind: "catch", need: 6, minRank: 1, text: "Win 6 wild Pokémon on expeditions.", reward: { coins: 100, rp: 7, rep: 0.5 } },
    { id: "w_claim", kind: "claim", need: 5, minRank: 1, text: "Claim 5 visitor requests.", reward: { coins: 80, rp: 5, rep: 0.5 } },
    { id: "w_gather", kind: "gather", need: 20, minRank: 1, text: "Gather at 20 resource sites on expeditions.", reward: { coins: 80, rp: 5, rep: 0.5 } },
    { id: "w_hatch", kind: "hatch", need: 2, minRank: 2, text: "Hatch 2 eggs.", reward: { coins: 90, rp: 6, rep: 0.5 } },
    { id: "w_evolve", kind: "evolve", need: 2, minRank: 2, text: "Evolve 2 residents.", reward: { coins: 90, rp: 6, rep: 0.5 } },
  ];

  /**
   * Calendar events. `from` and `to` are [month, day] in UTC, both inclusive; a window with `to` before `from` crosses the new year.
   * One goal each, once a year (`goals.events[id] = { y, prog, claimed }`, `y` = the year the window started in).
   */
  const EVENTS = [
    {
      id: "new_year",
      title: "New Year open house",
      text: "Visitors drop in to wish the sanctuary well: claim 2 visitor requests.",
      from: [12, 31],
      to: [1, 2],
      kind: "claim",
      need: 2,
      reward: { coins: 100, rp: 6, rep: 0.5 },
    },
    {
      id: "spring_eggs",
      title: "Spring egg festival",
      text: "Eggs are everywhere this week: hatch an egg in a Nursery.",
      from: [3, 20],
      to: [3, 27],
      kind: "hatch",
      need: 1,
      reward: { coins: 80, rp: 6, rep: 0.5 },
    },
    {
      id: "midsummer",
      title: "Midsummer trails",
      text: "Long light, long walks: bring a team home from 3 expeditions.",
      from: [6, 20],
      to: [6, 27],
      kind: "trip",
      need: 3,
      reward: { coins: 90, rp: 6, rep: 0.5 },
    },
    {
      id: "lantern_nights",
      title: "Lantern nights",
      text: "The parks glow after dark: win 2 wild Pokémon on expeditions.",
      from: [10, 29],
      to: [11, 1],
      kind: "catch",
      need: 2,
      reward: { coins: 90, rp: 6, rep: 0.5 },
    },
    {
      id: "winter_feast",
      title: "Winter berry feast",
      text: "Share 10 berries with your residents before the year ends.",
      from: [12, 20],
      to: [12, 26],
      kind: "feed",
      need: 10,
      reward: { coins: 80, rp: 5, rep: 0.5 },
    },
  ];

  /**
   * RARE LEADS (feature program F-RARE, rank 4): an expedition built around one rare Pokémon (wild.js: every rare slot of the trail is open and the
   * rare sighting is the trip's own objective, "Rare lead"). Finding it pays once per trip, and at most `perDay` trips a local day pay: the lead is a
   * reason to choose a trip, not a way to farm research. The walk itself is the same walk.
   */
  const LEAD = { minRank: 4, perDay: 2, rp: 6, rep: 0.5, clue: 1 };

  /** The counters goals.js listens for (the park calls Goals.note with one of them next to the counters it already keeps). */
  const KINDS = ["trip", "catch", "claim", "feed", "gather", "hatch", "evolve", "release"];

  /** The most one day, one week and one event can pay (the pins of the economy: the three best daily goals, the two best weekly ones). */
  const sum = (list, k) => list.reduce((t, g) => t + (g.reward[k] || 0), 0);
  const top = (list, n, k) =>
    list
      .map((g) => g.reward[k] || 0)
      .sort((a, b) => b - a)
      .slice(0, n)
      .reduce((t, v) => t + v, 0);
  const DAILY_MAX = { coins: top(DAILY, PICK.daily, "coins"), rp: top(DAILY, PICK.daily, "rp"), rep: 0 };
  const WEEKLY_MAX = { coins: top(WEEKLY, PICK.weekly, "coins"), rp: top(WEEKLY, PICK.weekly, "rp"), rep: top(WEEKLY, PICK.weekly, "rep") };
  const EVENT_MAX = { coins: Math.max(...EVENTS.map((e) => e.reward.coins)), rp: Math.max(...EVENTS.map((e) => e.reward.rp)), rep: Math.max(...EVENTS.map((e) => e.reward.rep || 0)) };

  return { PICK, DAILY, WEEKLY, EVENTS, LEAD, KINDS, DAILY_MAX, WEEKLY_MAX, EVENT_MAX, sum };
})();
