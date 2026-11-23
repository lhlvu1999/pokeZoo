/* ============ species-park.js — Pokemon Park: park data per species ============
 * Static, data-driven definitions (design doc, section 4.1 and Appendix A/B).
 * Names, types and stats are NOT repeated here: they come from G.DEX (pokedex.js).
 * Only what the sanctuary game adds lives in this file:
 *   habitats  preferred habitat types (= biome ids)     size   capacity units it takes up
 *   roles     expedition roles (first = primary)         skill  its park job (see SKILLS)
 *   temper    how it behaves when met in the wild        moves  two active skills for light battles
 *   catchBase base catch confidence (0..1)
 *
 * Evolution rules do NOT live here: they come from G.EVOLUTIONS (js/data/evolutions.js) through
 * G.Evolution, and the park side is js/park/evolution.js.
 *
 * ANY species of G.DEX works in the park. The hand-authored LIST below only holds the species the
 * slice cares about; every other species (evolved forms, newly caught ones) gets a deterministic
 * default profile (see profileFor): habitats from its types, roles from its stats, a generic park
 * skill from its primary type, a size from its base stat total. An evolved form with no entry of its
 * own inherits the skill, roles, habitats and temper of the nearest hand-authored ancestor that shares
 * one of its types, so a Pokémon keeps doing its job after it evolves (a Vaporeon is not an Eevee). Hand-authored entries always win.
 */
G.Park = G.Park || {};
G.Park.Species = (() => {
  // Expedition roles (design doc, section 5.1).
  const ROLES = {
    Battler:
      "Power Through: smashes a soft obstacle or drives off aggressive Pokémon on the trail.",
    Scout:
      "Spot: reveals wild Pokémon and hidden items, and sees farther. +10 trust when observing.",
    Healer:
      "Soothe: restores team energy and clears status effects. Camps give more.",
    Gatherer:
      "Forage: reveals hidden items and boosts what you gather. +20% yield.",
    Charmer:
      "Calm: soothes wild Pokémon nearby and builds trust. +8% catch odds.",
  };

  // Personalities (section 4.2). They only flavour behaviour in the park.
  const PERSONALITIES = ["Curious", "Calm", "Energetic", "Shy", "Protective"];
  // The starter quiz traits (G.STARTERS) mapped to park personalities.
  const TRAIT_TO_PERSONALITY = {
    brave: "Protective",
    loyal: "Protective",
    tenacious: "Protective",
    impulsive: "Energetic",
    cheerful: "Energetic",
    proud: "Energetic",
    patient: "Calm",
    sweet: "Calm",
    serene: "Calm",
    calm: "Calm",
    cautious: "Shy",
    shy: "Shy",
    solitary: "Shy",
    mischievous: "Curious",
    cunning: "Curious",
    chaotic: "Curious",
  };

  // How wild Pokémon react (section 5.4). trustMul scales peaceful trust gains;
  // peacePatience / hitPatience is the patience lost per peaceful action / per hit taken.
  const TEMPERS = {
    timid: {
      label: "Timid",
      trustMul: 1.3,
      peacePatience: 0,
      hitPatience: 1,
      flee: 0.2,
    },
    aggressive: {
      label: "Aggressive",
      trustMul: 0.35,
      peacePatience: 1,
      hitPatience: 0,
      flee: 0.05,
    },
    curious: {
      label: "Curious",
      trustMul: 1,
      peacePatience: 0,
      hitPatience: 1,
      flee: 0.2,
    },
    calm: {
      label: "Calm",
      trustMul: 1,
      peacePatience: 0,
      hitPatience: 1,
      flee: 0.15,
    },
  };

  // Active skills for light turn-based encounters: name, type and base power.
  const MOVES = {
    tackle: { name: "Tackle", type: "normal", power: 6 },
    "quick-attack": { name: "Quick Attack", type: "normal", power: 5 },
    scratch: { name: "Scratch", type: "normal", power: 6 },
    ember: { name: "Ember", type: "fire", power: 7 },
    "water-gun": { name: "Water Gun", type: "water", power: 7 },
    bubble: { name: "Bubble", type: "water", power: 6 },
    "vine-whip": { name: "Vine Whip", type: "grass", power: 7 },
    "thunder-shock": { name: "Thunder Shock", type: "electric", power: 7 },
    "mud-slap": { name: "Mud-Slap", type: "ground", power: 6 },
    gust: { name: "Gust", type: "flying", power: 6 },
    peck: { name: "Peck", type: "flying", power: 7 },
    "karate-chop": { name: "Karate Chop", type: "fighting", power: 8 },
    "low-kick": { name: "Low Kick", type: "fighting", power: 7 },
    // One basic move per remaining type, used by the default profiles (see profileFor).
    "ice-shard": { name: "Ice Shard", type: "ice", power: 7 },
    "poison-sting": { name: "Poison Sting", type: "poison", power: 6 },
    confusion: { name: "Confusion", type: "psychic", power: 7 },
    "bug-bite": { name: "Bug Bite", type: "bug", power: 6 },
    "rock-throw": { name: "Rock Throw", type: "rock", power: 7 },
    lick: { name: "Lick", type: "ghost", power: 6 },
    "dragon-breath": { name: "Dragon Breath", type: "dragon", power: 7 },
    bite: { name: "Bite", type: "dark", power: 7 },
    "metal-claw": { name: "Metal Claw", type: "steel", power: 7 },
    "fairy-wind": { name: "Fairy Wind", type: "fairy", power: 7 },
  };
  // Basic move of each type (normal, fire, water... are the hand-authored ones above).
  const TYPE_MOVE = {
    normal: "tackle",
    fire: "ember",
    water: "water-gun",
    grass: "vine-whip",
    electric: "thunder-shock",
    ground: "mud-slap",
    flying: "gust",
    fighting: "karate-chop",
    ice: "ice-shard",
    poison: "poison-sting",
    psychic: "confusion",
    bug: "bug-bite",
    rock: "rock-throw",
    ghost: "lick",
    dragon: "dragon-breath",
    dark: "bite",
    steel: "metal-claw",
    fairy: "fairy-wind",
  };

  /*
   * Park skills: visible, simple, species-flavoured (section 3.4). A resident on duty
   * applies `fx` to its habitat every tick. fx keys (see habitats.js / park.js):
   *   clean    pond cleanliness per tick     berries  berries produced per tick
   *   comfort  flat comfort bonus            safety   flat safety bonus
   *   capacity extra capacity units          coins    coins per tick
   *   rest     extra stamina per tick for every resident   discount  % off repair costs
   * `site` is where the Pokémon works in the park map, `anim` the sprite animation it plays.
   */
  const SKILLS = {
    water_care: {
      name: "Water Care",
      site: "pond",
      anim: "Shoot",
      fx: { clean: 8 },
      text: "Keeps the pond clean: +8 cleanliness per tick.",
    },
    garden_growth: {
      name: "Garden Growth",
      site: "garden",
      anim: "Charge",
      fx: { berries: 1.5, comfort: 3 },
      text: "Grows berries (+1.5 per tick) and brightens the meadow (+3 comfort).",
    },
    foraging: {
      name: "Foraging",
      site: "garden",
      anim: "Attack",
      fx: { berries: 0.75 },
      text: "Digs up extra berries: +0.75 per tick.",
    },
    ember_warmth: {
      name: "Ember Warmth",
      site: "rest",
      anim: "Shoot",
      fx: { comfort: 8 },
      text: "Warms the resting spots: +8 comfort.",
    },
    generator_assist: {
      name: "Generator Assist",
      site: "meadow",
      anim: "Charge",
      fx: { safety: 6 },
      text: "Powers the park lanterns: +6 safety.",
    },
    groundwork: {
      name: "Groundwork",
      site: "meadow",
      anim: "Attack",
      fx: { capacity: 2 },
      text: "Digs burrows for newcomers: +2 capacity.",
    },
    visitor_charm: {
      name: "Visitor Charm",
      site: "gate",
      anim: "Attack",
      fx: { coins: 3 },
      text: "Charms visitors at the gate: +3 coins per tick.",
    },
    heavy_lifting: {
      name: "Heavy Lifting",
      site: "gate",
      anim: "Attack",
      fx: { discount: 30 },
      text: "Carries timber: repairs cost 30% less.",
    },
    aerial_survey: {
      name: "Aerial Survey",
      site: "meadow",
      anim: "Shoot",
      fx: { safety: 4 },
      text: "Spots trouble from above: +4 safety.",
    },
    bond_tending: {
      name: "Bond Tending",
      site: "rest",
      anim: "Charge",
      fx: { rest: 1 },
      text: "A calming presence: every resident recovers +1 stamina per tick.",
    },
    sky_watch: {
      name: "Sky Watch",
      site: "meadow",
      anim: "Shoot",
      fx: { safety: 5 },
      text: "Circles the meadow on guard: +5 safety.",
    },
    night_watch: {
      name: "Night Watch",
      site: "rest",
      anim: "Charge",
      fx: { safety: 5 },
      text: "Keeps an eye on the dark corners: +5 safety.",
    },
    // A guardian of a legend trail (legends.js): its effect is applied to the whole park by Legends.presence (not through a job), so it has no `fx` here.
    guardian_presence: {
      name: "Guardian presence",
      site: "meadow",
      anim: "Charge",
      fx: {},
      text: "A guardian's calm spreads over the whole park: comfort +6, safety +6 and its bad weather weighs half as much.",
    },
    frost_keeping: {
      name: "Frost Keeping",
      site: "pond",
      anim: "Shoot",
      fx: { clean: 5, comfort: 2 },
      text: "Chills the pond clear: +5 cleanliness per tick and +2 comfort.",
    },
  };
  // Generic park skill of a species with no hand-authored one, from its primary type.
  const TYPE_SKILL = {
    normal: "visitor_charm",
    fire: "ember_warmth",
    water: "water_care",
    electric: "generator_assist",
    grass: "garden_growth",
    ice: "frost_keeping",
    fighting: "heavy_lifting",
    poison: "foraging",
    ground: "groundwork",
    flying: "aerial_survey",
    psychic: "bond_tending",
    bug: "foraging",
    rock: "heavy_lifting",
    ghost: "night_watch",
    dragon: "sky_watch",
    dark: "night_watch",
    steel: "heavy_lifting",
    fairy: "bond_tending",
  };
  // Habitat types (= biome ids) each type feels at home in; a species takes those of its first two types. The first ids are the ones
  // it always had; the six biomes of step 2 follow, for every type their wild pool scores 1.5 or more (wild-config.js `aff`), so the
  // species a biome lists are, nearly all, at home there (Phase tests: park-biomes.test.cjs "who feels at home").
  const TYPE_HABITAT = {
    normal: ["meadow", "coast", "desert"],
    grass: ["forest", "meadow", "swamp", "desert"],
    bug: ["forest", "meadow", "swamp", "desert"],
    flying: ["meadow", "lake", "highland", "coast"],
    fairy: ["meadow", "forest", "coast"],
    psychic: ["meadow", "forest", "desert"],
    water: ["lake", "coast", "swamp", "cold"],
    ice: ["cold", "lake", "highland"],
    fire: ["cave", "meadow", "desert", "highland"],
    fighting: ["cave", "meadow", "highland", "desert"],
    ground: ["cave", "meadow", "desert", "swamp", "highland", "coast"],
    rock: ["cave", "highland", "desert", "cold", "coast"],
    poison: ["forest", "cave", "swamp", "desert"],
    ghost: ["cave", "forest", "swamp"],
    dark: ["cave", "forest", "desert", "swamp"],
    dragon: ["lake", "cave", "highland", "desert"],
    steel: ["cave", "power", "highland", "cold", "desert"],
    electric: ["power", "meadow", "highland", "coast"],
  };

  const def = (dex, o) =>
    Object.assign(
      {
        dex,
        habitats: ["meadow"],
        size: 1,
        temper: "calm",
        catchBase: 0.3,
        wild: false,
      },
      o,
    );

  // The prototype roster (design doc, Appendix B) plus the regional wild species of the other biomes.
  const LIST = [
    // Starter partners (reliable all-rounders with an early evolution).
    def(1, {
      habitats: ["meadow", "forest", "swamp"],
      starter: true,
      roles: ["Battler", "Gatherer"],
      skill: "garden_growth",
      moves: ["vine-whip", "tackle"],
    }),
    def(4, {
      habitats: ["meadow", "cave", "desert"],
      starter: true,
      roles: ["Battler", "Scout"],
      skill: "ember_warmth",
      moves: ["ember", "scratch"],
    }),
    def(7, {
      habitats: ["meadow", "lake", "coast"],
      starter: true,
      roles: ["Battler", "Healer"],
      skill: "water_care",
      moves: ["water-gun", "tackle"],
    }),
    // Meadow common / residents.
    def(19, {
      habitats: ["meadow", "forest", "coast"],
      roles: ["Gatherer"],
      skill: "foraging",
      moves: ["tackle", "quick-attack"],
      temper: "curious",
    }),
    def(25, {
      habitats: ["meadow", "forest", "power", "highland"],
      roles: ["Charmer", "Scout"],
      skill: "generator_assist",
      moves: ["thunder-shock", "quick-attack"],
      temper: "curious",
    }),
    def(16, {
      habitats: ["meadow", "forest", "highland", "coast"],
      roles: ["Scout"],
      skill: "aerial_survey",
      moves: ["gust", "quick-attack"],
    }),
    def(50, {
      habitats: ["meadow", "cave", "desert"],
      roles: ["Gatherer"],
      skill: "groundwork",
      moves: ["mud-slap", "scratch"],
      temper: "curious",
    }),
    def(52, {
      roles: ["Charmer"],
      skill: "visitor_charm",
      moves: ["scratch", "quick-attack"],
      temper: "curious",
    }),
    def(66, {
      habitats: ["meadow", "cave", "highland"],
      size: 2,
      roles: ["Battler"],
      skill: "heavy_lifting",
      moves: ["karate-chop", "low-kick"],
    }),
    def(183, {
      habitats: ["meadow", "lake", "coast"],
      roles: ["Healer"],
      skill: "water_care",
      moves: ["bubble", "tackle"],
    }),
    // Wild encounters of the slice: one timid (peaceful catch), one aggressive (battle catch).
    def(133, {
      habitats: ["meadow", "forest"],
      wild: true,
      temper: "timid",
      catchBase: 0.15,
      roles: ["Charmer", "Healer"],
      skill: "bond_tending",
      moves: ["tackle", "quick-attack"],
    }),
    def(21, {
      habitats: ["meadow", "highland"],
      wild: true,
      temper: "aggressive",
      catchBase: 0.25,
      roles: ["Battler", "Scout"],
      skill: "sky_watch",
      moves: ["peck", "quick-attack"],
    }),
    // Regional wild encounters (see Biomes.REGIONS): Whispering Woods, Lakeside Run, Echo Tunnels.
    def(43, {
      habitats: ["forest", "swamp"],
      wild: true,
      temper: "timid",
      catchBase: 0.2,
      roles: ["Gatherer", "Healer"],
      skill: "garden_growth",
      moves: ["vine-whip", "tackle"],
    }),
    def(46, {
      habitats: ["forest", "cave", "swamp"],
      wild: true,
      temper: "curious",
      catchBase: 0.25,
      roles: ["Gatherer"],
      skill: "foraging",
      moves: ["scratch", "vine-whip"],
    }),
    def(10, {
      habitats: ["forest", "meadow", "swamp"],
      wild: true,
      temper: "timid",
      catchBase: 0.3,
      roles: ["Scout"],
      skill: "foraging",
      moves: ["tackle", "quick-attack"],
    }),
    def(54, {
      habitats: ["lake", "swamp", "coast"],
      wild: true,
      temper: "curious",
      catchBase: 0.25,
      roles: ["Charmer", "Healer"],
      skill: "bond_tending",
      moves: ["water-gun", "scratch"],
    }),
    def(60, {
      habitats: ["lake", "meadow", "swamp"],
      wild: true,
      temper: "timid",
      catchBase: 0.25,
      roles: ["Healer"],
      skill: "water_care",
      moves: ["bubble", "tackle"],
    }),
    def(41, {
      habitats: ["cave", "highland"],
      wild: true,
      temper: "aggressive",
      catchBase: 0.25,
      roles: ["Scout", "Battler"],
      skill: "sky_watch",
      moves: ["gust", "quick-attack"],
    }),
    def(74, {
      habitats: ["cave", "highland", "desert"],
      size: 2,
      wild: true,
      temper: "aggressive",
      catchBase: 0.2,
      roles: ["Battler"],
      skill: "groundwork",
      moves: ["mud-slap", "tackle"],
    }),
  ];
  const BY = {};
  for (const s of LIST) BY[s.dex] = s;

  const dexOf = (dex) =>
    G.DEX_BY[dex] || { name: "#" + dex, types: ["normal"], hp: 90 };

  // ---------------- default profiles: any species of G.DEX works ----------------

  /** Capacity units from the base stat total (evolution-config.js SIZE): evolved forms need more room. */
  const sizeOf = (bst) =>
    G.Park.EvoConfig.SIZE.find(([max]) => (bst || 300) <= max)[1];

  /**
   * The nearest hand-authored species this one evolves from, if it still shares a type with it (a Vaporeon
   * is not an Eevee in the park: its own type decides, an evolved Charmander stays a fire-type worker).
   */
  function authoredAncestor(dex) {
    const mine = dexOf(dex).types;
    for (
      let d = G.Evolution && G.Evolution.preEvolutionOf(dex), n = 0;
      d != null && n < 8;
      d = G.Evolution.preEvolutionOf(d), n++
    )
      if (BY[d])
        return dexOf(d).types.some((t) => mine.includes(t)) ? BY[d] : null;
    return null;
  }

  /** Expedition roles from the stats and types: the first one is the primary role. */
  function rolesFrom(d) {
    const t = d.types,
      r = [];
    if (d.atk >= 1.15 || d.hp >= 105) r.push("Battler");
    if (d.spd >= 115) r.push("Scout");
    if (d.sd >= 90 && d.atk < 1.2) r.push("Healer");
    if (t.some((x) => ["grass", "bug", "ground"].includes(x)))
      r.push("Gatherer");
    if (t.some((x) => ["fairy", "normal", "psychic"].includes(x)))
      r.push("Charmer");
    if (!r.length) r.push(d.df >= d.sd ? "Battler" : "Scout");
    return [...new Set(r)].slice(0, 2);
  }

  /** The catch scene's temperament of a species with no authored entry: the walk's derived one (wild-config.js), or calm. */
  const wildTemper = (dex) => {
    const t = G.Park.WildConfig ? G.Park.WildConfig.temperFor(dex) : "calm";
    return t === "territorial" ? "aggressive" : t;
  };

  const PROFILES = {};
  /**
   * The park profile of a species with no hand-authored entry, derived only from G.DEX (and, for
   * evolved forms, the nearest authored ancestor): the same dex number always gives the same profile.
   */
  function profileFor(dex) {
    if (PROFILES[dex]) return PROFILES[dex];
    const d = G.DEX_BY[dex];
    if (!d) return null;
    const heir = authoredAncestor(dex);
    const habitats = heir
      ? heir.habitats.slice()
      : [
          ...new Set(
            d.types.slice(0, 2).flatMap((t) => TYPE_HABITAT[t] || ["meadow"]),
          ),
        ];
    const moves = [
      TYPE_MOVE[d.types[0]] || "tackle",
      TYPE_MOVE[d.types[1]] || "quick-attack",
    ];
    return (PROFILES[dex] = def(dex, {
      habitats,
      size: sizeOf(d.bst),
      roles: heir ? heir.roles.slice() : rolesFrom(d),
      skill: heir ? heir.skill : TYPE_SKILL[d.types[0]] || "visitor_charm",
      moves: moves[0] === moves[1] ? [moves[0], "tackle"] : moves,
      // Without an authored ancestor the wild temperament is derived from types, stats and size (wild-config.js); the catch scene
      // knows four: a territorial species plays as aggressive there.
      temper: heir ? heir.temper : wildTemper(dex),
      catchBase: Math.max(
        0.05,
        Math.round((0.32 - 0.05 * ((d.rarity || 1) - 1)) * 100) / 100,
      ),
      derived: true,
    }));
  }
  /** Hand-authored entry first, else the derived default (null only for a dex number that does not exist). */
  const get = (dex) => BY[dex] || profileFor(dex);

  return {
    ROLES,
    PERSONALITIES,
    TEMPERS,
    MOVES,
    SKILLS,
    LIST,
    BY,
    /** Does the species exist (every species of G.DEX can live in a park)? */
    has: (dex) => !!G.DEX_BY[dex],
    /** Does it have a hand-authored entry (otherwise its profile is derived)? */
    authored: (dex) => !!BY[dex],
    get,
    profileFor,
    name: (dex) => dexOf(dex).name,
    types: (dex) => dexOf(dex).types,
    skill: (dex) =>
      G.Park.Legends && G.Park.Legends.isGuardian(dex)
        ? SKILLS.guardian_presence
        : get(dex) ? SKILLS[get(dex).skill] || null : null,
    moves: (dex) =>
      (get(dex) ? get(dex).moves : []).map((id) =>
        Object.assign({ id }, MOVES[id]),
      ),
    /** Starters offered on the first screen: the park species flagged `starter` that are also in G.STARTERS. */
    starters: () => G.STARTERS.filter((s) => BY[s.dex] && BY[s.dex].starter),
    /** Park personality for a quiz trait list (first matching trait wins). */
    personalityFromTraits: (traits) =>
      TRAIT_TO_PERSONALITY[(traits || [])[0]] || "Calm",
  };
})();
