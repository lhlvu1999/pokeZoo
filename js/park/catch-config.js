/* ============ catch-config.js — Pokemon Park: every number of the catch scene that is not a ball ============
 * Pure data (design doc 5.4), so tuning the scene never means touching rules (rules: catch.js, the notes and
 * the "what to do" line: catch-help.js, the ball tiers: balls.js).
 *
 *   ODDS      the readable catch confidence: its floor and ceiling and the Low / Fair / Good / Excellent steps
 *   KO        the Knock out option: when it is open, what it pays and how the payment shrinks when repeated
 *   GUIDE     the thresholds the "what to do" line reacts to
 *   PEACE     the numbers the notes quote for the peaceful actions (the rules live in catch.js)
 */
G.Park = G.Park || {};
G.Park.CatchConfig = (() => {
  /** Confidence of a catch attempt: clamped to [min, max]; `steps` are [upper bound (exclusive), label]. */
  const ODDS = {
    min: 0.05,
    max: 0.95,
    steps: [
      [0.3, "Low"],
      [0.5, "Fair"],
      [0.75, "Good"],
      [Infinity, "Excellent"],
    ],
  };

  /**
   * KNOCK OUT. The player can always win a fight without a catch: the wild Pokémon faints, recovers and runs off
   * (nothing is hurt for good), the team is paid a little and the sighting is recorded.
   *   hpFraction         open when the wild Pokémon is at or below this share of its health ("finish it")
   *   attritionStamina   open at ANY health once the bag holds no ball: the team wears it down instead and every
   *                      member that acts loses this much stamina (never below 0, nobody faints)
   *   rewards            paid per knock out, indexed by the earlier knock outs of the SAME species (the park
   *                      remembers them; the last row repeats): research, berries, experience for each team member.
   *                      A catch pays 5 research, 2 reputation and the Pokémon itself, so a knock out stays smaller
   *   cap                the counter of a species never grows beyond this (save sanitizing)
   *   maxPerTrip         knock outs one trip can record (a trip meets few wild Pokémon; this only bounds a tampered save)
   */
  const KO = {
    hpFraction: 0.25,
    attritionStamina: 1,
    rewards: [
      { rp: 3, berries: 2, xp: 4 },
      { rp: 2, berries: 1, xp: 3 },
      { rp: 1, berries: 1, xp: 2 },
      { rp: 0, berries: 0, xp: 1 },
    ],
    cap: 99,
    maxPerTrip: 40,
  };

  /**
   * Thresholds of the guidance line.
   *   lowHp           health share at or below which "throw a ball now" is the advice
   *   goodTrust       trust at or above which "Befriend now" is the advice
   *   lastPatience    patience at or below which the advice warns it is about to leave
   *   suggestBelow    odds under which a better ball is suggested (the "Low" step)
   *   suggestTarget   the odds a suggested ball tries to reach (the cheapest owned ball that gets there)
   */
  const GUIDE = {
    lowHp: 0.35,
    goodTrust: 60,
    lastPatience: 1,
    suggestBelow: 0.3,
    suggestTarget: 0.5,
  };

  /**
   * Numbers the notes quote. The rules read the same constants from catch.js.
   *   trustOdds      share of the trust bar that counts toward the odds (confidence: 0.45 x trust)
   *   weakenOdds     share of lost health that counts toward the odds (confidence: 0.4 x lost health)
   *   befriendTrust  trust lost by a failed Befriend; befriendPatience patience lost
   *   gains          trust given by each peaceful action before temperament (and the Scout's observing bonus)
   *   hitStamina     stamina a retaliation takes: [usual, chance of one more for an aggressive / other temper]
   *   ballFlee       a ball that breaks free makes it run with this x the temperament's flee chance
   */
  const PEACE = {
    trustOdds: 0.45,
    weakenOdds: 0.4,
    befriendTrust: 10,
    befriendPatience: 1,
    gains: { observe: 10, observeScout: 10, offer: 18, calm: 22 },
    hitStamina: { base: 1, extraChance: { aggressive: 0.35, other: 0.1 } },
    ballFlee: 1.5,
  };

  /**
   * A PACK LEADER (explore/config.js GROUPS: a Bisharp met at the head of its Pawniard). Its followers watch the fight, so every
   * catch odds of the scene lose `odds` per follower (a factor of the odds, like the weather); knocking it out pays as any other.
   */
  const GROUP = { odds: 0.04 };

  return { ODDS, KO, GUIDE, PEACE, GROUP };
})();
