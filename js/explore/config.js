/* ============ explore/config.js — every tuning number of the real-time expedition ============
 * Pokemon Park design doc, section 5.6. This file is DATA ONLY: change a number here and the
 * rules follow; nothing else in js/explore/ hard-codes balance. Keep it in sync with the GDD tables
 * (tests/explore.test.cjs checks the important invariants, so tuning cannot silently break them).
 *
 * Units: distances in TILES unless a name ends in Px (world units: 1 tile = 32), times in seconds,
 * speeds in world units per second. Energy = the shared team stamina pool (0..100).
 */
G.Explore = G.Explore || {};
G.Explore.Config = (() => {
  const C = {
    VERSION: 1,
    TS: 32, // world units per tile (G.Tiles.T x G.Sprites.PX)
    ROLES: ["Battler", "Scout", "Healer", "Gatherer", "Charmer"],

    MAP: { size: 80, min: 56, max: 96, border: 3, cells: 3 },

    MOVE: {
      walk: 88,
      sprint: 150,
      radius: 9, // body radius in world units (small, so two-tile corridors are easy)
      wade: 0.65, // speed in shallow water (non-immune)
      tired: 0.88,
      exhausted: 0.6,
      carry: 0.85, // while carrying an injured Pokemon
      followGap: 30, // trail distance between members, world units
      followBoost: 1.25, // followers may be this much faster than the leader to catch up
      interact: 1.9, // tiles: reach of the interact button
      approach: 2.2, // tiles: interact range to approach a wild Pokemon
      pickup: 1.0, // tiles: hidden items are picked up when walked over
      simStep: 0.05, // update() splits long frames into steps of at most this size
    },

    VISION: { base: 9, cave: 6.5, fog: 0.65, scout: 1.5 },

    STAMINA: {
      poolMax: 100,
      poolMin: 40, // pool at the start = poolMin + (poolMax - poolMin) x average individual stamina fraction
      indMax: 10, // the park's individual stamina scale (G.Park.MAX_STAMINA)
      walk: 0.06, // energy per second
      sprint: 1.1,
      wade: 0.25,
      clearType: 1, // opening an obstacle: with the right type
      clearTool: 2, // ...with a Tool
      clearForce: 6, // ...forced by a Battler (the ability's own cost is separate, see ABILITIES)
      gather: 1,
      ambush: 6, // contact with an aggressive or territorial Pokemon
      berry: 18,
      medicine: 8,
      indShare: 0.05, // each energy spent costs every member this much own stamina
      abilityInd: 0.5, // using an ability costs its user this much own stamina
      lowFrac: 0.2, // under this share of the pool everyone is Tired
      spentBelow: 1, // a member under this stamina is spent: no ability
      tiredBelow: 2,
      exhaustGrace: 10, // seconds at zero energy before the team heads home
      retreatPerTile: 0.03, // walk-back stamina per tile to the nearest gate (each member)
      retreatMax: 2.5,
    },

    // Supplies the caller passes in, with their hotkeys (shown in the HUD).
    SUPPLIES: {
      berries: {
        label: "Berries",
        short: "Berry",
        key: "B",
        text: "Eat: +18 energy",
      },
      medicine: {
        label: "Medicine",
        short: "Med",
        key: "M",
        text: "Cure everyone, +8 energy",
      },
      bait: {
        label: "Bait",
        short: "Bait",
        key: "T",
        text: "Lure calm and curious Pokemon",
      },
      tools: {
        label: "Tools",
        short: "Tool",
        key: "",
        text: "Open a soft obstacle without the type",
      },
      balls: {
        label: "Poké Balls",
        short: "Ball",
        key: "",
        text: "Used by the catch scene",
      },
    },
    BAIT: { range: 10, calm: 25, trust: 20, life: 40 },

    // Resource kinds the walk can return.
    RESOURCES: ["berries", "herbs", "ore", "wood", "coins", "balls", "rp"],

    // Role abilities (design doc 5.6.4). energy = pool cost, cd = cooldown s, r = radius in tiles.
    ABILITIES: {
      Scout: {
        id: "spot",
        name: "Spot",
        cd: 18,
        energy: 3,
        r: 11,
        item: 9,
        reveal: 40,
        text: "Reveals nearby wild Pokémon, hidden items and hazards",
      },
      Healer: {
        id: "soothe",
        name: "Soothe",
        cd: 28,
        energy: 0,
        r: 5,
        heal: 16,
        text: "Restores energy and clears status effects nearby",
      },
      Gatherer: {
        id: "forage",
        name: "Forage",
        cd: 24,
        energy: 3,
        r: 8,
        boost: 1.5,
        boostTime: 25,
        text: "Reveals hidden items; yields x1.5 for a while",
      },
      Charmer: {
        id: "calm",
        name: "Calm",
        cd: 22,
        energy: 3,
        r: 7,
        time: 25,
        trust: 20,
        text: "Calms wild Pokémon nearby and builds trust",
      },
      Battler: {
        id: "power",
        name: "Power Through",
        cd: 20,
        energy: 5,
        reach: 2.5,
        r: 6,
        scare: 25,
        text: "Smashes a nearby soft obstacle, or drives off aggressive Pokémon",
      },
    },
    // Passive effects of having a role on the team.
    PASSIVE: { gathererYield: 0.2, scoutVision: 1.5, healerCamp: 1.5 },
    // Friendship and level make abilities a little better.
    POWER: { level: 200, friendship: 500 },

    // Obstacles (5.6.5): who opens them. soft = a Battler or a Tool can also open it.
    OBSTACLES: {
      bramble: {
        name: "Thorn brambles",
        soft: true,
        depth: 1,
        clear: { fire: "burns" },
        short: "Fire",
      },
      vines: {
        name: "Tangled vines",
        soft: true,
        depth: 1,
        clear: { grass: "cuts", bug: "snips" },
        short: "Grass or Bug",
      },
      boulder: {
        name: "Boulder",
        soft: true,
        depth: 1,
        clear: { rock: "smashes", fighting: "smashes" },
        short: "Rock or Fighting",
      },
      block: {
        name: "Heavy block",
        soft: true,
        depth: 1,
        clear: { psychic: "moves" },
        short: "Psychic",
      },
      dirtwall: {
        name: "Dirt wall",
        soft: true,
        depth: 1,
        clear: { ground: "digs through" },
        short: "Ground",
      },
      gap: {
        name: "Chasm",
        soft: false,
        depth: 2,
        clear: { flying: "carries the team over" },
        short: "Flying",
      },
      deepwater: {
        name: "Deep water",
        soft: false,
        depth: 2,
        clear: {
          water: "ferries the team over",
          ice: "freezes a path over",
          flying: "carries the team over",
        },
        short: "Water, Ice or Flying",
      },
      gate: {
        name: "Powered gate",
        soft: false,
        depth: 1,
        clear: { electric: "powers up" },
        short: "Electric",
      },
    },
    // Types that do not suffer shallow water.
    WADE_IMMUNE: ["water", "ice", "flying"],

    STATUS: {
      burn: {
        name: "Burn",
        tag: "BRN",
        dur: 12,
        drain: 0.55,
        text: "-0.55 energy/s",
      },
      poison: {
        name: "Poison",
        tag: "PSN",
        dur: 20,
        drain: 0.4,
        text: "-0.4 energy/s",
      },
      slow: {
        name: "Slow",
        tag: "SLW",
        dur: 8,
        speed: 0.65,
        text: "Speed x0.65",
      },
      soaked: {
        name: "Soaked",
        tag: "WET",
        dur: 15,
        drain: 0.12,
        speed: 0.95,
        text: "-0.12 energy/s",
      },
      tired: {
        name: "Tired",
        tag: "TRD",
        dur: 0,
        speed: 0.88,
        text: "Speed x0.88, slower abilities",
      },
    },
    TIRED_CD: 1.3,
    // Status given by an ambush, by the attacker's first matching type.
    AMBUSH_STATUS: {
      fire: "burn",
      poison: "poison",
      bug: "poison",
      water: "soaked",
      default: "slow",
    },

    // Hazard zones (5.6.7). apply = status given while inside, immune = spared types.
    HAZARDS: {
      poison_marsh: {
        name: "Poison marsh",
        apply: "poison",
        drain: 0.45,
        speed: 0.85,
        immune: ["poison", "steel", "flying"],
        color: "#a043d0",
      },
      lava_edge: {
        name: "Lava edge",
        apply: "burn",
        drain: 0.9,
        speed: 1,
        immune: ["fire"],
        color: "#ff6a1f",
      },
      thorns: {
        name: "Thorn patch",
        apply: "slow",
        applyDur: 6,
        drain: 0.7,
        speed: 0.8,
        immune: ["grass", "flying"],
        color: "#3f8a3a",
      },
      cold_wind: {
        name: "Cold wind",
        apply: "slow",
        applyDur: 8,
        drain: 0.6,
        speed: 0.9,
        immune: ["ice", "fire"],
        color: "#bff3ff",
      },
    },

    // Weather (5.6.7). soak = seconds outdoors until Soaked; notice = wild awareness scale.
    WEATHER: {
      clear: { name: "Clear skies" },
      rain: {
        name: "Rain",
        soak: 12,
        notice: 0.85,
        refresh: ["water"],
        refreshRate: 0.1,
      },
      storm: {
        name: "Thunderstorm",
        soak: 12,
        notice: 0.85,
        strikeEvery: [14, 24],
        warn: 1.6,
        strikeR: 1.6,
        strikeEnergy: 5,
        absorb: ["electric"],
        absorbGain: 4,
        immune: ["ground", "electric"],
        refresh: ["water"],
        refreshRate: 0.1,
      },
      fog: { name: "Fog", vision: 0.65, notice: 0.7 },
      heat: {
        name: "Heatwave",
        drain: 0.04,
        immune: ["fire", "rock", "ground", "water"],
      },
      chill: {
        name: "Chilly wind",
        speed: 0.92,
        drain: 0.05,
        immune: ["ice", "fire"],
      },
    },
    // Park weather ids (js/park/biomes.js) -> expedition weather.
    WEATHER_ALIAS: {
      sun: "clear",
      sunny: "clear",
      breeze: "clear",
      drizzle: "rain",
      rain: "rain",
      storm: "storm",
      fog: "fog",
      mist: "fog",
      heat: "heat",
      snow: "chill",
      cold: "chill",
      chill: "chill",
    },

    // Wild temperaments (5.6.6): view/hear in tiles, fov = full cone angle in degrees, speeds in world units/s.
    TEMPERS: {
      timid: {
        label: "Timid",
        view: 7,
        fov: 140,
        hear: 3,
        wander: 30,
        flee: 128,
        fleeDist: 12,
        roam: 5,
        recommend: ["observe", "offer", "calm"],
      },
      curious: {
        label: "Curious",
        view: 8,
        fov: 120,
        hear: 3,
        wander: 30,
        approach: 50,
        stopDist: 2.2,
        interest: 12,
        backoff: 5,
        flee: 80, // when you sprint at it, it skips away
        fleeDist: 8,
        roam: 5,
        recommend: ["offer", "observe"],
      },
      aggressive: {
        label: "Aggressive",
        view: 8,
        fov: 110,
        hear: 4,
        wander: 34,
        chase: 112,
        leash: 14,
        giveUp: 6,
        roam: 5,
        ambush: true,
        recommend: ["calm", "battle", "back"],
      },
      territorial: {
        label: "Territorial",
        view: 6,
        fov: 360,
        hear: 0,
        wander: 22,
        chase: 100,
        guard: 5.5,
        warn: 2.5,
        roam: 2,
        ambush: true,
        recommend: ["back", "calm", "battle"],
      },
      calm: {
        label: "Calm",
        view: 4,
        fov: 100,
        hear: 2,
        wander: 25,
        roam: 5,
        recommend: ["observe", "offer"],
      },
    },
    WILD: {
      activeRadius: 28, // tiles around the leader in which wild Pokemon are simulated
      maxActive: 8,
      touch: 1.3, // tiles: contact distance
      sprintHear: 2, // hearing radius multiplier while sprinting
      coolMet: 25, // seconds a met Pokemon keeps its distance (a withdraw)
      coolLong: 60, // after observing or calming
      sightingRange: 8, // tiles: observe a rare Pokemon from this far
      sightingTime: 4, // seconds without being noticed
      sightingMaxCount: 3,
    },

    CAMP: {
      radius: 4.5,
      restTime: 5,
      energy: 35,
      stamina: 2,
      healer: 1.5,
      berryCost: 1,
      bareScale: 0.5,
      uses: 2,
    },

    // Objectives and rewards (5.6.9, 5.6.10).
    OBJECTIVES: {
      returnNeed: 6,
      landmarkTime: 3,
      landmarkReveal: 14,
      rescueCarry: true,
    },
    REWARD: {
      trail: { coins: 10, rp: 1, rep: 1 },
      rare: { rp: 3, rep: 0.5 },
      landmark: { rp: 3, rep: 0.5 },
      rescue: { rp: 3, rep: 2 },
      sighting: { rp: 1 }, // per NEW species, at most WILD.sightingMaxCount
      exhaustedKeep: 0.75,
    },

    // Wild pools per biome: { dex, temper, w (weight) }. A caller may pass its own (rules.wildPool).
    BIOMES: {
      meadow: {
        name: "Meadow",
        tile: { arena: "normal" },
        nodeR: [6.5, 9.5],
        corridor: 4,
        openness: 0.6,
        density: { tree: 0.03, rock: 0.006, grass: 0.1 },
        ponds: 2,
        hazards: { thorns: 2, poison_marsh: 1 },
        resources: { berries: 4, herbs: 2, wood: 1, cache: 1 },
        obstacles: {
          bramble: 3,
          vines: 3,
          boulder: 2,
          deepwater: 1,
          gap: 1,
          gate: 1,
          dirtwall: 1,
          block: 1,
        },
        weather: { clear: 4, rain: 2, heat: 1, fog: 1, storm: 1 },
        landmark: "Standing Stone",
        wild: [
          { dex: 133, temper: "timid", w: 3 },
          { dex: 19, temper: "curious", w: 3 },
          { dex: 16, temper: "calm", w: 3 },
          { dex: 21, temper: "aggressive", w: 2 },
          { dex: 10, temper: "timid", w: 2 },
          { dex: 52, temper: "curious", w: 1 },
        ],
        rare: [{ dex: 25, temper: "timid" }],
      },
      forest: {
        name: "Forest",
        tile: { arena: "grass" },
        nodeR: [5, 8],
        corridor: 3,
        openness: 0.38,
        density: { tree: 0.09, rock: 0.01, grass: 0.07 },
        ponds: 1,
        hazards: { thorns: 2, poison_marsh: 2 },
        resources: { berries: 3, herbs: 3, wood: 3, cache: 1 },
        obstacles: {
          bramble: 3,
          vines: 4,
          boulder: 2,
          block: 1,
          gap: 1,
          gate: 1,
          dirtwall: 1,
        },
        weather: { clear: 3, rain: 3, fog: 2, storm: 1 },
        landmark: "Ancient Tree",
        wild: [
          { dex: 43, temper: "timid", w: 3 },
          { dex: 46, temper: "curious", w: 3 },
          { dex: 10, temper: "timid", w: 3 },
          { dex: 133, temper: "timid", w: 2 },
          { dex: 21, temper: "aggressive", w: 2 },
          { dex: 16, temper: "calm", w: 2 },
        ],
        rare: [{ dex: 133, temper: "timid" }],
      },
      lake: {
        name: "Lake",
        tile: { index: 0 },
        nodeR: [6, 9],
        corridor: 4,
        openness: 0.5,
        density: { tree: 0.02, rock: 0.01, grass: 0.06 },
        ponds: 4,
        pondR: [3, 5.2],
        hazards: { poison_marsh: 1, cold_wind: 1, thorns: 1 },
        resources: { herbs: 3, berries: 2, wood: 1, cache: 1 },
        obstacles: {
          deepwater: 4,
          vines: 2,
          bramble: 1,
          boulder: 1,
          gap: 1,
          gate: 1,
          block: 1,
        },
        weather: { clear: 3, rain: 3, storm: 2, chill: 1, fog: 1 },
        landmark: "Heron Rock",
        wild: [
          { dex: 54, temper: "curious", w: 3 },
          { dex: 60, temper: "timid", w: 3 },
          { dex: 183, temper: "calm", w: 3 },
          { dex: 21, temper: "aggressive", w: 1 },
        ],
        rare: [{ dex: 183, temper: "timid" }],
      },
      cave: {
        name: "Cave",
        tile: { index: 1 },
        nodeR: [4.5, 7],
        corridor: 3,
        openness: 0.22,
        density: { tree: 0.03, rock: 0.015, grass: 0 },
        ponds: 1,
        hazards: { lava_edge: 2, poison_marsh: 1, cold_wind: 1 },
        resources: { ore: 4, cache: 2, herbs: 1 },
        obstacles: {
          boulder: 3,
          dirtwall: 3,
          block: 2,
          gap: 2,
          gate: 2,
          bramble: 1,
          deepwater: 1,
        },
        weather: { clear: 1 },
        landmark: "Crystal Cavern",
        indoors: true,
        wild: [
          { dex: 41, temper: "aggressive", w: 3 },
          { dex: 74, temper: "territorial", w: 3 },
          { dex: 50, temper: "curious", w: 2 },
          { dex: 66, temper: "territorial", w: 1 },
          { dex: 46, temper: "curious", w: 1 },
        ],
        rare: [{ dex: 50, temper: "timid" }],
      },
    },

    // Resource sites and hidden items: yield ranges [min, max] per kind.
    SITES: {
      berries: { name: "Berry bush", give: "berries", yield: [2, 4] },
      herbs: { name: "Herb patch", give: "herbs", yield: [1, 3] },
      ore: { name: "Ore vein", give: "ore", yield: [1, 3] },
      wood: { name: "Timber pile", give: "wood", yield: [2, 4] },
      cache: {
        name: "Supply cache",
        give: "coins",
        yield: [8, 20],
        extra: { balls: [0, 2] },
      },
    },
    HIDDEN: {
      coins: { name: "Coins", w: 4, give: "coins", yield: [6, 15] },
      herbs: { name: "Herbs", w: 2, give: "herbs", yield: [1, 2] },
      berries: { name: "Berries", w: 2, give: "berries", yield: [1, 3] },
      balls: { name: "Poké Ball", w: 1, give: "balls", yield: [1, 1] },
      relic: { name: "Old relic", w: 1, give: "rp", yield: [1, 1] },
    },
  };

  // ---- markers of the walk (js/explore/markers.js) ----
  // One static picture per marker (icons/mark-*), animated in code. Sizes are SCREEN px (a phone uses `compact` x). `art` is the id in
  // the icons group; without the picture the marker keeps a code-drawn shape. Times in seconds.
  C.MARKERS = {
    art: {
      leader: "mark-leader",
      injured: "mark-injured",
      rescued: "mark-rescued",
      sighting: "mark-sighting",
      objective: "mark-objective",
      gate: "mark-gate",
      landmark: "mark-landmark",
    },
    // leader: WORLD px (it rides over the leader's head); the rest: screen px.
    size: {
      leader: 16,
      injured: 30,
      rescued: 34,
      sighting: 28,
      objective: 26,
      badge: 15,
      edge: 30,
      row: 16,
    },
    compact: 0.8, // factor on phones (a width under 700 or a height under 460, like the HUD)
    carryScale: 0.75, // the leader's marker while it carries the injured Pokémon
    bob: {
      leader: [2, 5],
      injured: [3, 3.2],
      rescued: [3, 2.4],
      sighting: [2.5, 2.8],
      objective: [2.5, 3.4],
    }, // [amplitude px, speed rad/s]
    pulse: { injured: [0.1, 4.2], gateReady: [0.12, 5], objective: [0.06, 3] }, // [scale amplitude, speed rad/s]
    rescuedShow: 3, // seconds the "rescued" marker stays over the Pokémon (and the Pokémon stands there thanking the team)
    edge: { pad: 6, fade: 56, step: 8, idle: 0.62, ready: 1 }, // pad: gap to the screen edge; fade: px beyond the screen over which it appears; idle/ready: opacity of the gate marker before/after the haul is complete
  };

  // ---- optional hand-made art ----
  // The module draws everything in code and does not know where pictures come from. A page that has some plugs a source in:
  //   G.Explore.Config.setArt((group, id, res) => ({ img, w, h, dx, dy }) | null)
  // `img` is anything ctx.drawImage takes, w x h its cell in ART pixels (each drawn as G.Sprites.PX screen pixels), dx / dy a
  // fit offset in screen pixels, `res` (optional) the pixels per art pixel wanted: 1 for small HUD icons, 2 (default) otherwise. Groups used: tiles (obstacles), props (sites, camps, gates, scenery), icons, items.
  // Pages without a source (dev-explore.html alone) keep the code-drawn art; a source that fails counts as "none".
  let artFn = null;
  C.setArt = (f) => {
    artFn = typeof f === "function" ? f : null;
  };
  C.art = (group, id, res) => {
    if (!artFn) return null;
    try {
      return artFn(group, id, res) || null;
    } catch (e) {
      return null;
    }
  };

  /** Park weather id (or an expedition id) -> expedition weather id; null when unknown. */
  C.weatherFrom = (id) => (C.WEATHER[id] ? id : C.WEATHER_ALIAS[id] || null);

  return C;
})();
