/* ============ facilities-config.js — Pokemon Park: the Training Yard, Workshop, Conservation Office and Trade Station (design doc 3.3, 6.1, 22.1) ============
 * Data only. The rules are in facilities.js, the screens in js/ui/park-facilities-ui.js, the buildings themselves (price, rank, upkeep) in habitats.js
 * BUILDINGS, which reads them from here. None of the four has a daily effect on the park's numbers; each one changes one existing system, and a
 * park without it plays exactly as before (tests/park-facilities.test.cjs checks that).
 *
 *   YARD      Training Yard, one per park: a practice session for one resident of THAT park. Costs stamina, pays experience and a little
 *             friendship, and counts toward the role practice of the resident. The limits are the point ("limits that prevent instant power
 *             leveling", design 6.1): each resident practises once a local day, each Yard hosts `perDay` sessions a local day, the experience
 *             shrinks at high levels and nothing is paid at the top level. A drill of the profile (evolution.js) is unchanged.
 *   WORKSHOP  one is enough for the whole account (any park): what the Workshop crafts (balls, supplies, evolution items) costs less coins and
 *             berries. Research points are not discounted. Without a Workshop building the Workshop popup crafts at the plain price, as always.
 *   OFFICE    one is enough for the whole account: a release pays more research and the daily limit of release research is higher. The
 *             repeat table of the species and a companion's nothing (a companion from Survivor pays nothing) are untouched.
 *   STATION   one per park: the park's visitor board (needs the Welcome Center to have one) holds one request more and has one more free
 *             reroll a day. The Trade Station of the design is the place of "asynchronous requests"; visiting and trading between players are
 *             after the MVP (design 11.2), so this is the single-player half of it.
 */
G.Park = G.Park || {};
G.Park.FacilitiesConfig = (() => {
  const YARD = {
    id: "training_yard",
    name: "Training Yard",
    cost: 130,
    rank: 2,
    upkeep: 1, // coins a park day
    stamina: 3, // what a session costs the resident
    xp: 14, // experience of a session (park.js gainXp: bright_mind adds its 15%)
    xpLate: { from: 50, xp: 7 }, // from this level the experience is this
    friend: 2, // friendship of a session (traits: quick_bond adds its 25%)
    perDay: 3, // sessions a Yard hosts per local day
    count: "yard", // the resident's counter (r.cnt.yard) and `practice_<role>`
    MAX_LEVEL: 3,
    /**
     * The levels of the building (feature program F-BLD, the Research Lab's pattern): level 1 is the building itself (the numbers above are its
     * row); each upgrade costs coins AND research and a reputation rank, and a Yard hosts more sessions a day and pays a little more experience.
     * `xpLate` is the experience from level 50 (the Yard never replaces the trail). `up` = the price of REACHING the level.
     */
    levels: [
      null,
      { perDay: 3, xp: 14, xpLate: 7, upkeep: 1 },
      { perDay: 4, xp: 17, xpLate: 8, upkeep: 1.5, up: { rank: 3, coins: 240, rp: 40 } },
      { perDay: 5, xp: 20, xpLate: 10, upkeep: 2, up: { rank: 4, coins: 480, rp: 90 } },
    ],
  };
  /**
   * ROLE MASTERY (feature program F-MAST, design 6.1): a resident that practises in the Yard builds a record in the role it holds
   * (`r.cnt["practice:<role>"]`, one session a day at most, so a tier is a matter of days). The record becomes a tier, and a tier a SMALL permanent
   * bonus that only applies while the resident still holds that role, through one accessor (facilities.js `masteryEffect`):
   *   cdMul   every ability cooldown of the walk (the host passes it with the traits: keen scout x0.9 stacks with it, never below x0.6 together with the partner)
   *   jobMul  the output of its park job (habitats.js effects, with the green-thumb trait)
   * Tier names are Apprentice, Skilled and Master; `at` is the number of sessions in that role.
   */
  const MASTERY = {
    tiers: [
      { at: 3, name: "Apprentice" },
      { at: 8, name: "Skilled" },
      { at: 20, name: "Master" },
    ],
    cdMul: [0.97, 0.94, 0.9],
    jobMul: [1.05, 1.1, 1.15],
  };
  const WORKSHOP = {
    id: "workshop",
    name: "Workshop",
    cost: 140,
    rank: 2,
    upkeep: 1,
    discount: 0.2, // of the coins and the berries of a craft
  };
  const OFFICE = {
    id: "conservation_office",
    name: "Conservation Office",
    cost: 200,
    rank: 3,
    upkeep: 1,
    rpMul: 1.25, // research of a release, after the species' repeat row
    capMul: 1.5, // the daily limit of release research
  };
  const STATION = {
    id: "trade_station",
    name: "Trade Station",
    cost: 180,
    rank: 3,
    upkeep: 1,
    slots: 1, // requests more on the park's board
    rerolls: 1, // free rerolls more a local day
  };
  const IDS = [YARD.id, WORKSHOP.id, OFFICE.id, STATION.id];

  return { YARD, MASTERY, WORKSHOP, OFFICE, STATION, IDS };
})();
