/* ============ bond-config.js — Pokemon Park: the numbers of friendship, the favourite partner and the dialogue moments ============
 * Design doc 6.2 ("Friendship and the favourite partner"). Every number of the feature is here; the rules are in partner.js (the partner, the
 * bond tiers, the team bonus accessor, the save), dialogue.js (which line a resident says), talk.js (the session: cooldowns, caps, queues)
 * and the screens in js/ui/park-bond-ui.js. Nothing here depends on a stat or a species: a favourite is chosen for love, not for power.
 *
 *   TIERS      the four bond tiers of a friendship value, and what each one unlocks (any resident: moments and animation; the partner: bonuses)
 *   PARTNER    the team bonus numbers (only while the partner is on the expedition team) and the park mood bonus
 *   MOMENT     the rules of a bond moment (a short scene, once per tier) and the limits of its text
 *   BUBBLE     the speech bubbles of the park scene: how long, how many, how often
 *   TALK       the limits of the chatter (cooldowns, the per-minute cap, the memory of the last lines)
 *   ANIM       the animation variations a bond unlocks (facing, joy flourish, following)
 *   SETTINGS   the default of the account switch "Dialogue moments"
 */
G.Park = G.Park || {};
G.Park.BondConfig = (() => {
  /**
   * The tiers of a friendship value (0..100). `at` = the friendship that reaches it. `partner` / `anyone` are the one-line texts of what it
   * unlocks (the partner card and the profile show them). The tier is always read from the friendship: nothing is stored but the bits of the
   * moments already played (resident.bond.seen).
   */
  const TIERS = [
    { id: 0, name: "Acquaintance", at: 0, anyone: "Polite, still unsure lines.", partner: "Not a partner bonus yet." },
    {
      id: 1,
      name: "Friend",
      at: 40,
      anyone: "Warmer lines, a bond moment, and it turns to look at you when you pick it.",
      partner: "Leads the walk by default and lifts the park's mood a little.",
    },
    {
      id: 2,
      name: "Close friend",
      at: 70,
      anyone: "Trusting lines, a second bond moment, and a happy hop now and then.",
      partner: "Expedition abilities cool down 5% faster.",
    },
    {
      id: 3,
      name: "Best friend",
      at: 100,
      anyone: "Playful lines and a third bond moment.",
      partner: "Camp rests restore 10% more, its ability costs 1 less energy, and it stays near you in the park.",
    },
  ];
  const MAX_TIER = TIERS.length - 1;

  /**
   * The partner's team bonus. Every one is small and bounded, none reads a stat or a species, and each applies only while the partner is on
   * the expedition team (Partner.effect). Without a partner (or with the partner at home) every number of the game is exactly what it was.
   *   lead        tier at which the partner is the team's LEADER by default (the player can still switch leader on the walk)
   *   cd          the multiplier of every team member's ability cooldown from `cdTier`, and `cdFloor` the lowest the product with a trait may reach
   *   rest        the multiplier of the camps' stamina rest of every team member from `restTier`
   *   energyCut   the energy points the partner's own ability costs less (never below 0) from `costTier`
   *   parkHappy   the happiness the park's residents settle at, higher, while the partner stands in that park (from `parkTier`)
   */
  const PARTNER = {
    leadTier: 1,
    cdTier: 2,
    cd: 0.95,
    cdFloor: 0.6,
    restTier: 3,
    rest: 1.1,
    costTier: 3,
    energyCut: 1,
    parkTier: 1,
    parkHappy: 0.5,
    followTier: 3,
  };
  /** The keys Partner.effect answers, with their neutral value (what every rule gets when no bonus applies). */
  const KEYS = { lead: 0, cdMul: 1, restMul: 1, energyCut: 0, parkHappy: 0 };

  /** The bond moments: how many lines, how many words, how many a resident keeps in its memories. */
  const MOMENT = { minLines: 3, maxLines: 4, minWords: 30, maxWords: 60, keep: 3 };

  /**
   * The speech bubbles of the scene (code-drawn). One bubble at a time. `ambientMs` is the quiet time between two chatters of the park
   * (a random point of the range), `cap` the most bubbles a minute that nobody asked for (a tap is always answered).
   */
  const BUBBLE = { showMs: 4600, fadeMs: 450, maxWidth: 190, font: 13, cap: 5, ambientMs: [38000, 80000], queueMax: 3, staleMs: 20000, voiceMs: 5200 };

  /** The memory of the chatter: lines remembered per resident (never the same twice in a row), the tap cooldown, the long window of the cap. */
  const TALK = { memory: 6, tapCooldownMs: 3000, windowMs: 60000, flavourOneIn: 4, partnerLineOneIn: 3 };

  /**
   * Animation variations (only with the PMD sheets that exist: Sprites.animName falls back). `joyAnims` is tried in order; a species with
   * none hops with Idle. `maxJoy` is the most flourishes at once (performance); with calm / reduced motion a flourish is still and instant.
   */
  const ANIM = {
    faceTier: 1,
    faceChance: 0.6,
    joyTier: 2,
    joyHappy: 80,
    joyEverySec: [40, 90],
    joyMs: 900,
    hopPx: 5,
    joyAnims: ["Charge", "Attack", "Shoot"],
    maxJoy: 2,
    followTier: 3,
    followRadius: 150,
    joyEvents: ["catch", "hatch", "request"],
  };

  const SETTINGS = { moments: true };

  /** The longest line of any text (characters), and the words that must never appear in a line (another game, a brand, a real person). */
  const LINE_MAX = 90;
  const FORBIDDEN = [
    "nintendo",
    "pokémon",
    "pokemon",
    "pokeball",
    "trainer",
    "zelda",
    "mario",
    "minecraft",
    "disney",
    "ash ketchum",
    "game freak",
    "survivor",
    "http",
    "www.",
    "abandon",
  ];

  /** The bond tier (0..3) of a friendship value: the highest tier whose `at` it reaches. */
  const tierOf = (friend) => {
    const f = Number.isFinite(+friend) ? +friend : 0;
    let t = 0;
    for (const x of TIERS) if (f >= x.at) t = x.id;
    return t;
  };

  return { tierOf, TIERS, MAX_TIER, PARTNER, KEYS, MOMENT, BUBBLE, TALK, ANIM, SETTINGS, LINE_MAX, FORBIDDEN };
})();
