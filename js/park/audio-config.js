/* ============ audio-config.js — Pokemon Park: every number and table of the sound ============
 * Pure data, no code that touches Web Audio (see audio.js, music.js, cries.js, sfx.js). Everything is generated at run time, as in the
 * game: there are no audio files. Design doc, section 19 (Audio).
 *
 *   KEY, VOLUME, BUS   the extra "cries" volume (it lives in the game's own ps.audio settings object) and how loud its bus is
 *   MIX                ambience levels, ducking (what lowers the music, by how much, for how long), voice limits
 *   GAP                minimum gap in ms between two plays of the same effect (the repeat limit; nothing spams)
 *   TRACKS, PLANNED    which track plays for which scene and biome (the scores are in music.js)
 *   LAYERS, WEATHER    the procedural noise beds that weather adds under the music
 *   ACT, RESULT        which button (data-act) makes which sound; which buttons can fail
 *   SUBKEY             events whose recipe depends on a field of their data (walk.step + surface -> walk.step.grass)
 *   STEP               footsteps: tiles per step and the surface of each biome
 *   CRY                the cry rules: bounds, pitch, the style of each type and the pitch contours (see cries.js)
 */
G.Park = G.Park || {};
G.Park.AudioConfig = (() => {
  const C = {};

  /** The park's extra volume lives in the same localStorage object as the game's (ps.audio), under this key. */
  C.KEY = "cries";
  C.VOLUME = { cries: 0.8 }; // default of the cries slider (music and effects keep the defaults of core/audio.js)
  /** Output factor of the cries bus: the game's effects are generated quiet and its bus multiplies them by 2.4, cries are alike. */
  C.BUS = { cries: 2.4 };

  C.MIX = {
    /** Ambience (weather beds) goes through the music bus: it follows the music slider, the mute and the ducking. */
    ambientFade: 1.6, // seconds to fade a bed in or out
    duckTau: 0.07, // time constant of the music duck (s): the music dips at once and comes back gently
    duckBack: 0.35,
    /** What lowers the music while it lasts: [level 0..1, extra seconds kept after the source ends]. */
    duck: {
      cry: [0.5, 0.12],
      jingle: [0.3, 0.4],
      screen: [0.72, 0], // Storage, Bag, Pokédex: a soft bed (the music stays, quieter)
      camp: [0.55, 0], // a camp on the walk: quieter, the team is resting
      pause: [0.5, 0], // the walk's pause menu
      catchHit: [0.8, 0.1], // not used by default; a hook for a heavier catch scene
    },
    /** Popups that count as the soft "screen bed" (the id of the popup registry in park-ui.js). */
    screens: [
      "storage",
      "storedprofile",
      "storepark",
      "bag",
      "bagact",
      "workshop",
      "pokedex",
      "dexentry",
    ],
    /** Voices: how many effect plays may overlap and how many oscillators and noise sources may run at once (music not counted). */
    maxPlays: 12,
    maxSources: 56,
    hardSources: 96, // the ceiling even priority sounds respect (a few of them may go over maxSources, never past this)
    crySlots: 2, // overlapping cries: a new one fades the oldest out
    cryFade: 0.04, // seconds to fade a cry that is cut
    /** Plays of these events are never dropped by the voice budget (feedback the player is waiting for). */
    priority: [
      "ui.error",
      "catch.caught",
      "catch.foe-flee",
      "evo.reveal",
      "jingle.catch",
      "jingle.rescue",
      "jingle.evolve",
      "jingle.hatch",
      "jingle.shinyGet",
      "shiny.join",
      "egg.hatch",
      "walk.lightning",
    ],
    pollMs: 120, // the director's timer (mute changes, ducks that end, the unlock after the first click)
  };

  /** Minimum ms between two plays of the same event (default 30). Footsteps and ticks are the ones that could spam. */
  C.GAP = {
    default: 30,
    "ui.click": 45,
    "ui.tab": 45,
    "ui.open": 60,
    "ui.close": 60,
    "ui.error": 150,
    "ui.alert": 400,
    "walk.step": 120,
    "walk.sprint": 900,
    "walk.warn": 450,
    "walk.status": 500,
    "walk.notice": 700,
    "catch.foe-hurt": 60,
    "catch.ally-hurt": 60,
    "catch.ball": 120,
    "edit.rotate": 60,
    "edit.invalid": 220,
    "park.switch": 400,
    "park.newcomer": 500,
    "park.talk": 1200,
    "egg.turn": 120,
    "egg.crack": 200,
  };

  // ---------------- music: which track plays where ----------------

  C.TRACKS = {
    /** The park theme of each biome, played in the park scene. All ten biomes of biomes.js have one; a closed biome simply never plays (no park exists in it). */
    park: {
      meadow: "pk_meadow",
      forest: "pk_forest",
      lake: "pk_lake",
      cave: "pk_cave",
      power: "pk_power",
      cold: "pk_cold",
      swamp: "pk_swamp",
      highland: "pk_highland",
      coast: "pk_coast",
      desert: "pk_desert",
    },
    /** The exploration track of each biome on the walk (an unknown biome id plays the fallback biome's). */
    walk: {
      meadow: "pk_x_meadow",
      forest: "pk_x_forest",
      lake: "pk_x_lake",
      cave: "pk_x_cave",
      power: "pk_x_power",
      cold: "pk_x_cold",
      swamp: "pk_x_swamp",
      highland: "pk_x_highland",
      coast: "pk_x_coast",
      desert: "pk_x_desert",
    },
    catch: "pk_catch", // the catch scene, over the walk
    fallback: "meadow", // an unknown biome id plays this one
  };
  /**
   * Track sets written ahead of their biome: a biome id listed here is not in biomes.js yet, so its tracks are DATA ONLY and nothing plays
   * them until the biome is added (the audio test reads this list). Empty today: the Swamp, Highland, Coast and Desert tracks were
   * written as "planned" and those biomes are now in biomes.js.
   */
  C.PLANNED = [];

  // ---------------- weather: procedural beds under the music ----------------

  /**
   * One entry per bed: the noise filters and levels, read by audio.js (it builds the nodes). `lvl` is the bed's own gain before the
   * weather's level; `lfo` = [rate Hz, depth 0..1] slow movement; `shimmer` = sine partials for the chill; `thunder` = [minS, maxS].
   */
  C.LAYERS = {
    rain: {
      lvl: 0.16,
      bands: [
        ["bandpass", 2600, 0.55, 1],
        ["highpass", 5200, 0.7, 0.35],
      ],
      lfo: [0.35, 0.2],
    },
    wind: {
      lvl: 0.22,
      bands: [["bandpass", 480, 1.1, 1]],
      sweep: [0.11, 220],
      lfo: [0.17, 0.45],
    },
    storm: {
      lvl: 0.2,
      bands: [
        ["bandpass", 2300, 0.5, 1],
        ["lowpass", 150, 0.7, 2.2],
      ],
      lfo: [0.08, 0.3],
      thunder: [9, 20],
    },
    fog: { lvl: 0.12, bands: [["lowpass", 420, 0.6, 1]], lfo: [0.05, 0.5] },
    chill: {
      lvl: 0.07,
      bands: [["bandpass", 3600, 4, 1]],
      lfo: [0.09, 0.5],
      shimmer: [1760, 2637],
    },
    drip: { lvl: 0.0, drip: [1.4, 3.8] }, // cave: sparse drops (no noise)
  };
  /** Weather ids of the parks (biomes.js) and of the walk (explore/config.js) -> the beds that play, and how strong. */
  C.WEATHER = {
    sun: [],
    breeze: [["wind", 0.7]],
    drizzle: [["rain", 0.6]],
    sunbeams: [],
    mist: [["fog", 0.9]],
    rain: [["rain", 1]],
    clear: [],
    fog: [["fog", 1]],
    still: [],
    drip: [["drip", 1]],
    draft: [
      ["chill", 0.9],
      ["wind", 0.35],
    ],
    storm: [["storm", 1]],
    static: [],
    snow: [["chill", 0.6]],
    flurry: [
      ["wind", 0.7],
      ["chill", 0.8],
    ],
    blizzard: [
      ["wind", 1.3],
      ["chill", 1],
    ],
    heat: [["wind", 0.3]],
    chill: [["chill", 0.9], ["wind", 0.35]], // the walk's own name for the cold (the park's are draft, snow, flurry, blizzard)
  };
  /** Gain of the beds in the scenes that are not the plain park: the catch scene keeps a hush of them, the evolution scene less. */
  C.WEATHER_SCENE = { park: 1, walk: 1, catch: 0.45, evolution: 0.3 };

  // ---------------- buttons: which press makes which sound ----------------

  /**
   * data-act -> event. An act may be keyed "act@arg" for one argument. "" = silent (the popup it opens plays its own sound, see POPUP,
   * or the rule it runs does). Anything not listed makes the soft click. The press itself decides at the end whether it worked (RESULT).
   */
  C.ACT = {
    open: "",
    push: "",
    goto: "",
    "popup-close": "",
    alert: "",
    "report-dismiss": "ui.close",
    "report-done": "ui.confirm",
    select: "ui.click",
    "pick-open": "",
    "duty@1": "park.job",
    "duty@0": "ui.click",
    "team-add": "ui.confirm",
    "team-del": "ui.close",
    repair: "park.repair",
    buy: "ui.buy",
    depart: "",
    "resume-trip": "ui.confirm",
    recall: "ui.click",
    actor: "ui.tab",
    observe: "catch.observe",
    offer: "catch.offer",
    calm: "catch.calm",
    befriend: "catch.befriend",
    attack: "",
    ball: "catch.throw",
    "ball-pick": "ui.tab",
    "ko-ask": "ui.click",
    "ko-more": "ui.click",
    "ko-cancel": "ui.close",
    "ko-do": "",
    help: "ui.tab",
    info: "ui.tab",
    pack: "ui.tab",
    "pack-sup": "ui.tab",
    "craft-supply": "bag.craft",
    "craft-ball": "bag.craft",
    "retreat-enc": "catch.retreat",
    continue: "ui.confirm",
    "park-switch": "park.switch",
    "unlock-pick": "ui.tab",
    "unlock-confirm": "park.expand",
    rename: "ui.confirm",
    build: "park.build",
    zone: "park.build",
    "expand-preview": "ui.open",
    "expand-confirm": "park.expand",
    "expand-cancel": "ui.close",
    "view-in": "ui.tab",
    "view-out": "ui.tab",
    "view-fit": "ui.tab",
    move: "park.switch",
    place: "park.newcomer",
    store: "store.in",
    "store-pending": "store.in",
    "store-send": "store.out",
    "store-expand": "ui.buy",
    "store-open": "",
    "bag-tab": "ui.tab",
    "bag-use": "",
    "bag-convert": "",
    "bag-pick": "ui.click",
    "bag-back": "ui.close",
    "bag-amt": "ui.tab",
    "bag-do": "bag.use",
    "bag-craft": "",
    "bag-pack": "",
    "dex-open": "",
    "dex-resident": "ui.click",
    "dex-shiny": "ui.tab",
    "release-ack": "ui.tab",
    "release-ack-shiny": "ui.tab",
    "release-do": "store.release",
    evolve: "",
    "evo-later": "ui.close",
    "evo-filter": "ui.tab",
    "evo-open": "",
    "evo-skip": "",
    "evo-skip-pic": "",
    "evo-done": "ui.confirm",
    feed: "bag.use",
    drill: "ui.confirm",
    learn: "ui.confirm",
    craft: "bag.craft",
    exchange: "park.friend",
    // the Nursery (js/ui/park-nursery-ui.js): the hatch scene plays its own sounds, the pairing / care / upgrade presses play theirs
    "pair-pick": "ui.click",
    "pair-clear": "ui.close",
    "pair-do": "egg.create",
    "egg-warm": "egg.warm",
    "egg-turn": "egg.turn",
    "egg-hatch": "",
    "hatch-skip": "",
    "hatch-done": "ui.confirm",
    "nursery-upgrade": "park.build",
    // the visitor requests (js/ui/park-requests-ui.js): claiming plays the jingle, a reroll the soft tick
    "req-claim": "park.request",
    "req-reroll": "ui.tab",
    // the favourite partner and the bond moments (js/ui/park-bond-ui.js): the lines play their own soft chime (park.talk), a moment its arpeggio (park.bond)
    talk: "",
    "partner-talk": "",
    "partner-set": "park.friend",
    "partner-clear": "ui.close",
    "moments-toggle": "ui.tab",
    "moment-go": "ui.confirm",
    memory: "ui.open",
    // the legend trails (js/ui/park-legends-ui.js): starting a trail has its own sound; the cards of the trust scene play their own (legend.trust, legend.trustdown)
    "legend-start": "legend.start",
    "legend-answer": "ui.click",
    "legend-pick": "",
    "legend-shrine": "ui.click",
    "legend-park": "ui.click",
    save: "ui.confirm",
    logout: "ui.click",
    // the edit mode: placing, removing and turning play their own sound where the rule runs (park-edit-ui.js)
    "edit-toggle": "",
    "edit-done": "ui.confirm",
    "edit-undo": "edit.undo",
    "edit-redo": "edit.undo",
    "edit-rotate": "",
    "edit-move": "ui.tab",
    "edit-remove": "",
    "edit-shop": "",
    "edit-discard": "",
    "edit-info": "ui.tab",
    "edit-deselect": "ui.close",
    "edit-keep": "ui.confirm",
    "edit-discard-do": "ui.close",
    "shop-cat": "ui.tab",
    "shop-scope": "ui.tab",
    "shop-pick": "ui.click",
  };
  /** The presses that apply a rule: when one ends with a message and nothing changed, it was refused and the error sound plays. */
  C.RESULT = [
    "duty@1",
    "team-add",
    "repair",
    "buy",
    "depart",
    "observe",
    "offer",
    "calm",
    "befriend",
    "attack",
    "ball",
    "ko-do",
    "retreat-enc",
    "craft-supply",
    "craft-ball",
    "build",
    "zone",
    "move",
    "place",
    "store",
    "store-pending",
    "store-send",
    "store-expand",
    "bag-do",
    "release-do",
    "evolve",
    "feed",
    "drill",
    "learn",
    "craft",
    "exchange",
    "expand-confirm",
    "unlock-confirm",
    "rename",
    "pair-do",
    "egg-warm",
    "egg-turn",
    "nursery-upgrade",
    "req-claim",
    "req-reroll",
  ];
  /** The catch scene's rule events (catch.js result.events[].t) -> the effects "catch.<t>" (a test checks both lists agree). */
  C.CATCH_EVENTS = [
    "ally-attack",
    "foe-hurt",
    "foe-attack",
    "ally-hurt",
    "ball",
    "caught",
    "foe-flee",
    "foe-ko",
  ];

  /** Events whose recipe depends on one field of their data: "walk.step" with { surface: "grass" } plays "walk.step.grass". */
  C.SUBKEY = {
    "walk.step": "surface",
    "walk.ability": "role",
    "walk.obstacle": "kind",
    "walk.status": "id",
    "walk.finish": "outcome",
    "walk.gather": "kind",
  };

  /** Events the director handles itself, with no recipe of the same name: a cry, a popup opening, the bar's list of alerts. */
  C.SPECIAL = ["cry", "ui.popup", "ui.alerts"];
  /** What a popup opening plays instead of the soft "open" (a popup id of park-ui.js); "" = nothing (a scene plays its own sound). */
  C.POPUP = { evolving: "", hatching: "", announce: "park.welcome", report: "ui.open" };
  /** The "announce" popup only plays the welcome-back sound for the welcome back (not for the note about a lost expedition). */
  C.POPUP_NEEDS = { announce: "back" };
  /** Alerts of the bar that never chime (the expedition one is there for the whole trip). */
  C.ALERT_IGNORE = ["expedition"];

  /**
   * Events that also make a species cry (`data.dex`): [why, delay in s]. The cry is only played for a species the player knows (audio.js).
   * CRY_INSTEAD lists the ones where the cry REPLACES the effect for a known species (an unknown species gets the effect: a rustle).
   */
  C.EVENT_CRY = {
    "catch.start": ["encounter", 0.12],
    "legend.answers": ["encounter", 0.2], // the guardian answers: its own cry, after the soft bed
    "legend.stays": ["calmed", 0.7], // it stays: its cry after the fanfare
    "catch.caught": ["caught", 0.5],
    "catch.calm": ["calmed", 0.15],
    "walk.notice": ["notice", 0],
    "evo.charge": ["evolve", 0],
    "evo.reveal": ["evolve", 0.4],
    "store.in": ["farewell", 0.05],
    "store.release": ["farewell", 0.05],
    "egg.hatch": ["hatch", 1.3], // the newborn's cry after the jingle (the species is owned by then, so it always cries)
    "park.talk": ["talk", 0.1], // a resident speaks: its cry, very softly, after the chime
    "park.bond": ["talk", 0.7], // a bond moment: the same soft cry after the arpeggio
  };
  C.CRY_INSTEAD = ["walk.notice"];

  /** Effects that run for a while and can be cut: a play joins a group, and an event can stop one (the evolution charge, when it is skipped). */
  C.GROUP = { "evo.charge": "evo" };
  C.STOPS = { "evo.reveal": "evo" };
  /** Short jingles: the music ducks while they play (their own length). */
  C.JINGLES = [
    "jingle.evolve",
    "jingle.catch",
    "jingle.rescue",
    "catch.caught",
    "walk.rescue",
    "walk.finish.returned",
    "park.welcome",
    "park.request",
    "legend.stays",
    "jingle.legend",
    "jingle.hatch",
    "jingle.shiny",
    "jingle.shinyGet",
  ];

  /** Footsteps: tiles walked per step (walking, sprinting) and the surface of each biome ("water" while wading, from the walk). */
  C.STEP = {
    walkTiles: 0.62,
    sprintTiles: 0.42,
    surface: {
      meadow: "grass",
      forest: "leaf",
      lake: "sand",
      cave: "stone",
      power: "metal",
      cold: "snow",
      swamp: "dirt",
      highland: "stone",
      coast: "sand",
      desert: "sand",
    },
    fallback: "grass",
  };

  // ---------------- cries ----------------

  /**
   * CRY RULES (cries.js). A cry is a small recipe derived only from the species' numbers, never an official recording:
   *   family  the root of the evolution line decides the contour, the waveform tweak, the vibrato rate and the layer amounts, so a line
   *           is recognizable; each stage lowers the pitch by STAGE_ST semitones and the size (base stat total) by up to SIZE_ST
   *   own     the species' own types add their layers and the dex number adds a small seeded detune and length
   * Style per type: hz (base pitch), wave [[oscillator, gain]], cut (lowpass as a multiple of the pitch), vib [Hz, semitones], layers
   * [[name, amount 0..1]], contours (pitch shapes the family picks from), dur (seconds added to the length).
   */
  C.CRY = {
    MIN_DUR: 0.25,
    MAX_DUR: 0.8,
    MIN_F0: 90,
    MAX_F0: 1400,
    STAGE_ST: 3,
    SIZE_ST: 9,
    SIZE_REF: 0.35,
    SIZE_MIN_BST: 180,
    SIZE_MAX_BST: 720,
    VOL: 0.085, // target peak of one cry before the bus (the offline render check measures it)
    SOFT: 0.5, // volume of the soft farewell
    SOURCES: 16, // how many oscillators and noise sources a cry may use at most
    TYPE: {
      normal: {
        hz: 440,
        wave: [
          ["triangle", 1],
          ["sine", 0.4],
        ],
        cut: 6,
        vib: [5, 0.12],
        layers: [["burst", 0.6]],
        contours: ["arch", "rise", "dip", "twoStep"],
        dur: 0,
      },
      fire: {
        hz: 520,
        wave: [
          ["sawtooth", 0.6],
          ["triangle", 0.5],
        ],
        cut: 5,
        vib: [7, 0.25],
        layers: [["crackle", 0.85]],
        contours: ["rise", "arch", "fall"],
        dur: 0.03,
      },
      water: {
        hz: 560,
        wave: [
          ["sine", 1],
          ["triangle", 0.4],
        ],
        cut: 7,
        vib: [6, 0.3],
        layers: [["bubbles", 0.9]],
        contours: ["arch", "rise", "warble"],
        dur: 0.02,
      },
      electric: {
        hz: 900,
        wave: [
          ["square", 0.5],
          ["sawtooth", 0.3],
        ],
        cut: 8,
        vib: [11, 0.35],
        layers: [["fm", 0.85]],
        contours: ["chirp", "rise", "zigzag"],
        dur: -0.04,
      },
      grass: {
        hz: 620,
        wave: [
          ["triangle", 1],
          ["sine", 0.5],
        ],
        cut: 8,
        vib: [8, 0.5],
        layers: [["breath", 0.25]],
        contours: ["arch", "twoStep", "warble"],
        dur: 0,
      },
      ice: {
        hz: 1000,
        wave: [
          ["sine", 1],
          ["triangle", 0.3],
        ],
        cut: 10,
        vib: [9, 0.2],
        layers: [["crystal", 0.9]],
        contours: ["fall", "arch", "rise"],
        dur: 0.02,
      },
      fighting: {
        hz: 330,
        wave: [
          ["sawtooth", 0.7],
          ["square", 0.35],
        ],
        cut: 3.5,
        vib: [4, 0.08],
        layers: [["burst", 0.8]],
        contours: ["punch", "dip", "arch"],
        dur: -0.03,
      },
      poison: {
        hz: 380,
        wave: [
          ["sawtooth", 0.8],
          ["triangle", 0.4],
        ],
        cut: 4,
        vib: [4.5, 0.6],
        layers: [["wobble", 0.8]],
        contours: ["warble", "dip", "fall"],
        dur: 0.03,
      },
      ground: {
        hz: 220,
        wave: [
          ["sawtooth", 0.7],
          ["triangle", 0.6],
        ],
        cut: 3,
        vib: [3.5, 0.1],
        layers: [["growl", 0.7]],
        contours: ["dip", "fall", "arch"],
        dur: 0.06,
      },
      flying: {
        hz: 880,
        wave: [
          ["triangle", 0.8],
          ["sine", 0.6],
        ],
        cut: 9,
        vib: [7, 0.35],
        layers: [["breath", 0.7]],
        contours: ["rise", "arch", "swoop"],
        dur: 0,
      },
      psychic: {
        hz: 760,
        wave: [
          ["sine", 1],
          ["triangle", 0.25],
        ],
        cut: 10,
        vib: [6.5, 0.25],
        layers: [["bell", 0.85]],
        contours: ["rise", "warble", "arch"],
        dur: 0.04,
      },
      bug: {
        hz: 840,
        wave: [
          ["square", 0.45],
          ["sawtooth", 0.45],
        ],
        cut: 7,
        vib: [14, 0.4],
        layers: [["fm", 0.9]],
        contours: ["zigzag", "chirp", "rise"],
        dur: -0.05,
      },
      rock: {
        hz: 200,
        wave: [
          ["sawtooth", 0.6],
          ["square", 0.5],
        ],
        cut: 2.6,
        vib: [3, 0.06],
        layers: [
          ["burst", 0.7],
          ["growl", 0.3],
        ],
        contours: ["dip", "fall"],
        dur: 0.04,
      },
      ghost: {
        hz: 480,
        wave: [
          ["sine", 1],
          ["triangle", 0.3],
        ],
        cut: 5,
        vib: [5, 0.55],
        layers: [["breath", 0.9]],
        contours: ["fall", "warble", "swoop"],
        dur: 0.05,
      },
      dragon: {
        hz: 250,
        wave: [
          ["sawtooth", 0.8],
          ["sine", 0.6],
        ],
        cut: 3.5,
        vib: [4, 0.2],
        layers: [["growl", 0.8]],
        contours: ["fall", "arch", "roar"],
        dur: 0.1,
      },
      dark: {
        hz: 300,
        wave: [
          ["sawtooth", 0.7],
          ["square", 0.3],
        ],
        cut: 3,
        vib: [4.5, 0.2],
        layers: [
          ["growl", 0.6],
          ["breath", 0.3],
        ],
        contours: ["dip", "fall"],
        dur: 0.02,
      },
      steel: {
        hz: 700,
        wave: [
          ["triangle", 0.7],
          ["sine", 0.5],
        ],
        cut: 8,
        vib: [3, 0.05],
        layers: [["ring", 0.9]],
        contours: ["dip", "arch", "twoStep"],
        dur: 0,
      },
      fairy: {
        hz: 1100,
        wave: [
          ["sine", 1],
          ["triangle", 0.2],
        ],
        cut: 12,
        vib: [7, 0.3],
        layers: [["bell", 0.95]],
        contours: ["rise", "arch", "twoStep"],
        dur: 0.02,
      },
    },
    FALLBACK_TYPE: "normal",
    /** Pitch shapes: [position 0..1 of the cry, semitones from its base pitch]. */
    CONTOURS: {
      arch: [
        [0, -2],
        [0.35, 3],
        [1, -4],
      ],
      rise: [
        [0, -3],
        [0.7, 4],
        [1, 5],
      ],
      fall: [
        [0, 5],
        [0.5, 0],
        [1, -6],
      ],
      dip: [
        [0, 2],
        [0.45, -4],
        [1, 0],
      ],
      warble: [
        [0, 0],
        [0.2, 3],
        [0.4, -2],
        [0.6, 3],
        [0.8, -2],
        [1, 0],
      ],
      twoStep: [
        [0, -1],
        [0.4, -1],
        [0.5, 5],
        [0.9, 4],
        [1, 2],
      ],
      chirp: [
        [0, -4],
        [0.15, 6],
        [0.35, -2],
        [0.55, 7],
        [1, 3],
      ],
      zigzag: [
        [0, 0],
        [0.15, 5],
        [0.3, -1],
        [0.45, 6],
        [0.6, 0],
        [0.8, 5],
        [1, -3],
      ],
      punch: [
        [0, 4],
        [0.12, -1],
        [0.5, -2],
        [1, -6],
      ],
      swoop: [
        [0, -4],
        [0.4, 5],
        [1, -3],
      ],
      roar: [
        [0, -2],
        [0.25, 4],
        [0.6, 2],
        [1, -8],
      ],
    },
    /** Optional real recordings the owner may add: assets/park/cries/<dex>.<ext> (see cries.js). Nothing is requested unless listed. */
    FILE_DIR: "assets/park/cries/",
    FILE_EXT: ["ogg", "mp3"],
    /** When each cry plays (the director's `why`): [volume factor, music duck on?]. A notice from afar is quieter than a catch. */
    WHY: {
      select: [1, true],
      profile: [1, true],
      dex: [1, true],
      notice: [0.8, true],
      encounter: [1, true],
      caught: [1, true],
      calmed: [0.9, true],
      evolve: [1, true],
      hatch: [1, true],
      talk: [0.55, false, true], // a line spoken in the park: quiet, soft, it never ducks the music
      farewell: [1, true, true], // the third value: the quiet, lower farewell
      test: [1, true],
    },
    /** Nothing plays twice in this many ms for the same species (a popup reopened at once does not repeat the cry). */
    REPEAT_MS: 900,
  };

  return C;
})();
