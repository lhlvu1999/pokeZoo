/* ============ legends-config.js — Pokemon Park: the legend trails, every table and number (design doc 9.3) ============
 * Pure data (the rules are js/park/legends.js, pure and tested; the screens are js/ui/park-legends-ui.js).
 *
 * A LEGEND TRAIL is the multi-step regional story that ends with one legendary or mythical Pokémon choosing to stay. There is one trail
 * per open biome (ten, rank 4) and a second "mythical" trail at rank 5 for the five biomes that have a natural mythical (fifteen in all).
 * Every trail has the five steps of the design doc:
 *   1  GATE         reputation rank + the REGIONAL RESEARCH of the biome (the share of its wild pool the player has seen or owned) + a park of that biome
 *   2  RESTORATION  three objectives, fixed per trail below (park state evaluated live, or counted from the moment the trail was started)
 *   3  CLUES        CLUES.need fragments, each from a different source (CLUES.kinds): earned by what the walk really reports, never by luck
 *   4  ENCOUNTER    "The guardian answers": a special expedition from a park of the biome; a TRUST scene of three story rounds (TRUST)
 *   5  HABITAT      a Guardian shrine in the park (decor-config.js), room for the guardian and park health Good or better (HABITAT)
 *
 * A guardian is NEVER obtainable any other way: the wild pools exclude `leg` (wild-config.js) and a Master Ball cannot catch a legendary
 * (balls.js). A park legendary never becomes a Survivor partner, a companion or a shiny (all three rules already exclude `leg`).
 * Nothing here ever fails for good: a failed encounter waits a day, a guardian that waited too long at the edge of the park goes back to
 * the quiet places and can be called again, and every counter and clue is kept.
 */
G.Park = G.Park || {};
G.Park.LegendsConfig = (() => {
  /** The biomes in the order of the waves of the design doc (the starter four, the advanced two, the new four). */
  const BIOME_ORDER = ["meadow", "forest", "lake", "cave", "power", "cold", "swamp", "highland", "coast", "desert"];

  /** The trail stages saved in `legends.trails[id].stage`: 0 not started, 1 started, 2 the guardian answers, 3 waiting at the edge, 4 done. */
  const STAGE = { none: 0, started: 1, answers: 2, waiting: 3, done: 4 };

  // ---------------- the gate (step 1) ----------------

  /** Default share of the biome's wild pool that must be seen or owned; each trail row may carry its own `research`. */
  const RESEARCH_SHARE = 0.4;

  // ---------------- the restoration objectives (step 2) ----------------

  /**
   * The objective templates. `live` ones are evaluated on the park as it is and latched when met; `count` ones count from the moment the
   * trail is started. `fmt` builds the sentence from the row's numbers. A row of a trail: { kind, n | v | w | kinds, note }.
   */
  const OBJECTIVE_KINDS = {
    comfort: { live: true, label: "Comfort", icon: "heart", fmt: (o) => `Raise the habitat's comfort to ${o.v}` },
    care: { live: true, label: "Food and care", icon: "berry", fmt: (o) => `Raise the habitat's food and care to ${o.v}` },
    safety: { live: true, label: "Safety", icon: "alert", fmt: (o) => `Raise the habitat's safety to ${o.v}` },
    clean: { live: true, label: "Clean water", icon: "park", fmt: (o) => `Keep the water clean: cleanliness ${o.v}% or more` },
    buildings: { live: true, label: "Develop the land", icon: "park", fmt: (o) => `Develop ${o.n} land slots with buildings or habitat zones` },
    plant: { live: true, label: "Planting", icon: "park", fmt: (o) => `Place ${o.n} ${o.what || "plants and landmarks"} from the edit shop` },
    thrive: { count: "thrive", label: "Thriving park", icon: "star", fmt: (o) => `Keep the park Thriving for ${o.n} park days` },
    weather: { count: "weather", label: "Weather work", icon: "expedition", fmt: (o) => `Complete ${o.n} ${o.n === 1 ? "expedition" : "expeditions"} in ${WEATHER_WORDS[o.w] || o.w}` },
    routes: { count: "routes", label: "Open routes", icon: "expedition", fmt: (o) => `Clear ${o.n} obstacles on the trails` },
    camps: { count: "camps", label: "Rest at camps", icon: "expedition", fmt: (o) => `Rest at ${o.n} trail camps` },
    trips: { count: "trips", label: "Field work", icon: "expedition", fmt: (o) => `Complete ${o.n} expeditions from the park` },
    gather: { count: "gather", label: "Gathering", icon: "bag", fmt: (o) => `Gather at ${o.n} resource sites` },
  };
  const WEATHER_WORDS = { rain: "the rain", fog: "fog", storm: "a thunderstorm", heat: "a heatwave", chill: "chilly weather", clear: "clear weather" };

  /** The counters the walk feeds (`Legends.note`), in the order they are saved. */
  const COUNTERS = ["thrive", "weather", "routes", "camps", "trips", "gather"];

  // ---------------- the clues (step 3) ----------------

  /**
   * Clue fragments. A trail needs `need` of the `kinds`, each earned ONCE per trail and only on an expedition from a park of that biome
   * while the trail is started. `get` says in words what earns it; the walk's own result decides (Legends.cluesOf), nothing is rolled.
   */
  const CLUES = {
    need: 5,
    kinds: [
      { id: "sighting", title: "A rare sighting", get: "Observe the shy Pokémon of the remote clearing quietly (the rare sighting objective).", icon: "pokedex" },
      { id: "landmark", title: "The landmark", get: "Survey the landmark of the trail.", icon: "flag" },
      { id: "rescue", title: "A helped Pokémon", get: "Heal or carry home the hurt Pokémon some trails hide.", icon: "heart" },
      { id: "rare", title: "A rare friend", get: "Win a rare or very rare Pokémon of the region on the trail.", icon: "star" },
      { id: "rough", title: "A camp in rough weather", get: "Rest at a camp on a trip in rain, fog, a storm, a heatwave or a chill.", icon: "wrain" },
      { id: "haul", title: "The full haul", get: "Finish a trail through the return gate with the haul complete.", icon: "bag" },
      { id: "new", title: "A new face", get: "Sight a species of the region you had never seen.", icon: "book" },
    ],
  };
  /** Walk weathers that count as "rough" for the camp clue (everything but a clear day). */
  const ROUGH = ["rain", "fog", "storm", "heat", "chill"];

  // ---------------- the trust encounter (step 4) ----------------

  /**
   * THE TRUST ENCOUNTER ("The guardian answers"). `rounds` story beats; each offers `cards` choices drawn from what the team and the Bag can
   * do, plus Step back, which is always there. Trust runs 0..100 and starts at `start` + `perClue` for every clue found; it must reach the
   * threshold after the last round: `base`, less `perClue` per clue, less `thriving` / `shrine` / `research` bonuses when the park is that
   * far along, never below `floor`. Every choice shows its effect and why; nothing is rolled (the cards offered follow the round's seed).
   *
   *   choices[id].base      trust it gives by itself            .role  the park role that must have stamina left in the scene
   *                         .sta   stamina it costs the acting member        .adv  strength: extra trust when the type chart favours the team, .none when it does not
   *   TONES[tone][id]       what the beat's mood adds or takes away (the guardian is wary, proud, gentle or curious)
   *   friend                +1 trust per `per` friendship of the acting member, at most `max`
   *   repeat                the same choice twice in a row loses this much (the guardian notices a habit)
   *   offer                 a berry gives `berry`, an evolution item of its type `item`
   */
  const TRUST = {
    rounds: 3,
    cards: 3,
    start: 10,
    perClue: 2,
    max: 100,
    threshold: { base: 80, perClue: 3, thriving: 4, shrine: 4, research: 4, researchFrom: 0.7, floor: 50, ceil: 85 },
    choices: {
      calm: { name: "Calm it", role: "Charmer", base: 24, sta: 1, text: "A Charmer's quiet voice and steady hands." },
      read: { name: "Read its mood", role: "Scout", base: 20, sta: 1, text: "A Scout watches the signs and answers what the guardian is feeling." },
      soothe: { name: "Soothe its worries", role: "Healer", base: 22, sta: 1, text: "A Healer eases the fear and the old hurts." },
      strength: { name: "Show strength", role: "Battler", base: 18, sta: 2, adv: 10, none: 0, text: "A Battler stands firm, with a type that holds the guardian's respect." },
      offer: { name: "Offer a gift", base: 0, sta: 0, berry: 14, item: 26, text: "A berry or an evolution item of its type, put down and left alone." },
      back: { name: "Step back", base: 6, sta: 0, text: "Give it room. It always counts for a little, and costs nothing." },
    },
    order: ["calm", "read", "soothe", "strength", "offer", "back"],
    tones: {
      wary: { calm: 4, read: 4, soothe: 2, strength: -8, offer: -2, back: 3 },
      proud: { calm: -2, read: 2, soothe: -2, strength: 6, offer: 2, back: -2 },
      gentle: { calm: 4, read: 0, soothe: 6, strength: -6, offer: 4, back: 2 },
      curious: { calm: 2, read: 6, soothe: 0, strength: -2, offer: 4, back: 0 },
    },
    toneNames: { wary: "wary", proud: "proud", gentle: "gentle", curious: "curious" },
    friend: { per: 20, max: 5 },
    repeat: -4,
    cooldown: 1, // local days a failed encounter waits
    failLine: "It watches you leave. It will answer again tomorrow.",
    winLine: "It lowers its head. It has decided to trust you.",
  };

  // ---------------- the habitat (step 5) and the guardian's life ----------------

  const HABITAT = {
    minHealth: 55, // park health Good or Thriving
    waitDays: 360, // park days a guardian waits at the edge of the park before it goes back to the quiet places (it can be called again)
    friend: 60, // friendship of the guardian when it moves in
    waitLine: "It waits at the edge of the park, watching the shrine.",
  };

  /** The bonus of a guardian in its park ("Guardian presence"): per guardian, capped for the park (a second one adds comfort and safety, never more weather relief). */
  const PRESENCE = {
    name: "Guardian presence",
    comfort: 6,
    safety: 6,
    weatherCut: 0.5, // the park's weather comfort penalty is cut by this share (research "climate control" is separate; the larger of the two is used)
    cap: { comfort: 12, safety: 12, weatherCut: 0.5 },
    text: "A guardian's calm spreads over the whole park: comfort +6, safety +6 and its bad weather weighs half as much.",
  };

  /**
   * The Guardian shrine of the edit shop: one per park, 3 x 3 tiles, only in a park of its biome. The numbers (rank, price, size, slots, the effect
   * and the ten names) are part of the decoration catalog (decor-config.js SHRINE), which stands alone for the art tools; they are read here.
   */
  const SHRINE = G.Park.DecorConfig.SHRINE;

  /** What a finished trail pays (once): the guardian itself, reputation and research. */
  const REWARD = { rep: 3, rp: { legend: 60, mythical: 90 } };

  /** Cosmetic Survivor titles (js/link/link-config.js reads these numbers); no Survivor power, ever. */
  const TITLES = { one: 1, five: 5 };

  /** Evolution items by guardian type, for the "Offer a gift" card (ids of G.ITEMS_NEEDED; a test keeps them in step). A type with no row offers berries only. */
  const ITEM_BY_TYPE = {
    fire: "fire_stone",
    water: "water_stone",
    electric: "thunder_stone",
    grass: "leaf_stone",
    ice: "ice_stone",
    psychic: "moon_stone",
    fairy: "moon_stone",
    dark: "dusk_stone",
    ground: "sun_stone",
    steel: "metal_coat",
    dragon: "dragon_scale",
  };

  // ---------------- the trails ----------------

  const O = (kind, rest) => Object.assign({ kind }, rest);

  /**
   * The table. Per trail: id, biome, dex (the guardian, a G.DEX species with `leg`), tier ('legend' rank 4 | 'mythical' rank 5), rank, lvl
   * (the guardian's level when it moves in), name, `story` (three short paragraphs), `tones` and `beats` (the three rounds of the encounter,
   * two to three sentences each), `stays` (the line when it moves in) and the three `objectives`.
   */
  const TRAILS = [
    // ---- Meadow ----
    {
      id: "meadow-shaymin", biome: "meadow", dex: 492, tier: "legend", rank: 4, lvl: 40,
      name: "The Gratitude Meadow",
      story: [
        "Every spring the Standing Stone stays warm for a week, and flowers open in rings around it. Old keepers say the meadow is thanking someone it cannot see.",
        "A small, shy guardian is said to follow the blooms across the hills. It never stays where the grass is thin or the air is crowded.",
        "Make the meadow worth thanking: plant it, keep it calm and let the weather pass over it. Then walk to the Standing Stone and ask Shaymin to stay.",
      ],
      tones: ["wary", "curious", "gentle"],
      beats: [
        "Shaymin watches from inside the flowers, one eye open. The wind stills, as if the whole meadow were holding its breath.",
        "It tests the ground with a careful step, then looks back at the beds you planted. It seems to be counting them.",
        "A seed-pod of light drifts onto your hand. It is waiting to hear whether you mean to keep this place gentle.",
      ],
      stays: "Shaymin settles among the beds of the shrine, and every flower in the park turns to face it.",
      objectives: [
        O("plant", { n: 8, what: "flowers, bushes or trees", kinds: ["flower-red", "flower-yellow", "flower-blue", "bush-flower", "bush-round", "tree-oak"], note: "Seed the meadow so there is something to be thankful for." }),
        O("comfort", { v: 72, note: "A gentle meadow is one nobody wants to leave." }),
        O("weather", { n: 2, w: "rain", note: "Walk the trails when the drizzle wakes the seeds." }),
      ],
    },
    {
      id: "meadow-mew", biome: "meadow", dex: 151, tier: "mythical", rank: 5, lvl: 45,
      name: "The Curious Visitor",
      story: [
        "Somewhere in the long grass, something is always one step ahead of the keepers. It leaves round pawprints in the dew and no other trace.",
        "The oldest notes in the Welcome Center call it the first of the park's friends. It only lets itself be found by a place that is already full of life.",
        "Fill the park with comfort, care and company, and follow what it leaves behind. Then ask Mew to stay.",
      ],
      tones: ["curious", "gentle", "curious"],
      beats: [
        "Mew floats upside down above the Standing Stone, as if the trail were a game it invented. It looks at your team and tilts its whole body.",
        "It darts behind each of you in turn, then comes back with a leaf in its tiny hands. It is checking who you really are.",
        "It settles on your shoulder, light as a breath, and goes very still. This is the question it came to ask.",
      ],
      stays: "Mew drifts up to the shrine and curls into the sunlight. Within a minute it is asleep, and the park hums.",
      objectives: [
        O("care", { v: 75, note: "A full larder is the oldest welcome." }),
        O("trips", { n: 5, note: "Keep walking the trails: it follows the keepers who do." }),
        O("buildings", { n: 3, note: "A park with a busy yard is a park worth visiting." }),
      ],
    },
    // ---- Forest ----
    {
      id: "forest-virizion", biome: "forest", dex: 640, tier: "legend", rank: 4, lvl: 40,
      name: "The Green Swordbearer",
      story: [
        "In the oldest part of the Forest, no branch has ever been cut. Keepers who pass the Ancient Tree after dusk say they hear hooves that do not break a single twig.",
        "The guardian of the grove protects what grows slowly. It watches who plants and who only picks.",
        "Grow the grove, keep the park thriving for a long while and listen on the trails. Then call Virizion at the Ancient Tree.",
      ],
      tones: ["proud", "wary", "gentle"],
      beats: [
        "Virizion steps out between two trunks and lowers its horns, not in threat but in greeting. It waits to see whether you flinch.",
        "It circles the team once, slowly. Every tree you planted gets a long look before it looks at you.",
        "The leaves go quiet. Virizion lifts its head and holds your eyes, and the grove waits with it.",
      ],
      stays: "Virizion folds itself down in the shade of the shrine. The young trees nearby seem to grow a little taller.",
      objectives: [
        O("plant", { n: 10, what: "trees", kinds: ["tree-oak", "tree-pine", "tree-berry", "bush-fern", "bush-round"], note: "A grove is made one tree at a time." }),
        O("thrive", { n: 30, note: "Keep the park flourishing, day after day." }),
        O("camps", { n: 3, note: "Rest at the trail camps and listen to the woods." }),
      ],
    },
    {
      id: "forest-celebi", biome: "forest", dex: 251, tier: "mythical", rank: 5, lvl: 45,
      name: "The Time Between Leaves",
      story: [
        "Some mornings the Forest looks a season ahead of itself. Seedlings stand where nothing grew yesterday, and old stumps are green.",
        "The keepers' ledger calls this the Visitor's work. It only appears in a forest that has proven it can look after time itself.",
        "Look after the grove, learn what grows where, and prove the park has a long memory. Then ask Celebi to stay.",
      ],
      tones: ["gentle", "curious", "wary"],
      beats: [
        "Celebi drifts down through the sunbeams, humming. Every plant it passes turns a little greener, and then a little greener again.",
        "It touches each of your team on the nose and watches what they do. A leaf curls around its hand like a question.",
        "It hovers close and still. For a moment the forest seems to forget what time it is, and wait.",
      ],
      stays: "Celebi tucks itself into the shrine's canopy. By evening the whole park smells like the first day of spring.",
      objectives: [
        O("plant", { n: 14, what: "trees and ferns", kinds: ["tree-oak", "tree-pine", "tree-berry", "bush-fern", "mushroom"], note: "The forest remembers every seed." }),
        O("thrive", { n: 50, note: "Hold the park in good health for a long while." }),
        O("buildings", { n: 4, note: "A forest that is cared for has a place to care from." }),
      ],
    },
    // ---- Lake ----
    {
      id: "lake-suicune", biome: "lake", dex: 245, tier: "legend", rank: 4, lvl: 40,
      name: "The North Wind on Still Water",
      story: [
        "On windless mornings the Heron Rock's reflection ripples against the wind. The keepers wipe their boots and speak softly there.",
        "The guardian of clear water has always followed clean streams. Where the water clouds, it simply does not come.",
        "Clear the water, plant the shore and learn the lake in rain and fog. Then ask Suicune to stay.",
      ],
      tones: ["wary", "proud", "gentle"],
      beats: [
        "Suicune runs over the surface without a ripple and stops at the foot of Heron Rock. Its mane moves though there is no wind.",
        "It lowers its head to drink and watches you across the water. The lake is showing it your work.",
        "A cold, clean breeze passes over the team. The guardian waits at the water's edge for an answer.",
      ],
      stays: "Suicune stretches out at the water's edge by the shrine. The lake goes glass-clear around it.",
      objectives: [
        O("clean", { v: 85, note: "Clean water is the whole invitation." }),
        O("plant", { n: 6, what: "reeds, lilies or shore flowers", kinds: ["reed", "lily", "flower-blue", "reed-cattail", "driftwood"], note: "A planted shore holds the water in place." }),
        O("weather", { n: 2, w: "fog", note: "Learn the lake on the mornings the fog sits on it." }),
      ],
    },
    {
      id: "lake-manaphy", biome: "lake", dex: 490, tier: "mythical", rank: 5, lvl: 45,
      name: "The Prince of the Sea",
      story: [
        "Now and then a keeper finds a small round egg in the reeds with nobody near. It is warm, and it is gone by the next walk.",
        "The old notes say it belongs to a water that is clean enough to hatch in. It will not trust a lake that has never nursed anything.",
        "Keep the water spotless, build a nursery and walk the lake in the rain. Then ask Manaphy to stay.",
      ],
      tones: ["gentle", "curious", "gentle"],
      beats: [
        "Manaphy rises in the shallows like a bubble that forgot to pop. It turns once, very slowly, and looks at each of your team.",
        "It holds out a drop of water in both hands, as if to compare it with the lake. It seems satisfied. It seems.",
        "It swims in a small circle around your feet and stops. It is waiting to see whether you will wait with it.",
      ],
      stays: "Manaphy floats at the shrine's pool and sings one clear note. Every ripple on the lake answers it.",
      objectives: [
        O("clean", { v: 92, note: "Spotless water, the kind a newborn could drink." }),
        O("buildings", { n: 3, note: "A lake nursery needs a shore with something to show for it." }),
        O("weather", { n: 3, w: "rain", note: "Walk the shore in the rain." }),
      ],
    },
    // ---- Cave ----
    {
      id: "cave-regirock", biome: "cave", dex: 377, tier: "legend", rank: 4, lvl: 40,
      name: "The Stone That Waits",
      story: [
        "Deep in the Crystal Cavern a slab of rock has not moved since the first keeper's notes. It is warm to the touch, and the lanterns near it never flicker.",
        "The guardian of the deep stone is made of patience. It stays where the roof is sound and the passages are open.",
        "Make the cave safe, light its halls and open its routes. Then knock on the Crystal Cavern and ask Regirock to stay.",
      ],
      tones: ["proud", "wary", "gentle"],
      beats: [
        "The slab shifts, and Regirock rises out of the wall in a slow rain of dust. It does not seem to see you; it seems to feel you.",
        "A heavy step, then another. It stops in front of the lanterns you set and holds still for a long time.",
        "The cave goes quiet. Regirock lowers a hand of rock to the floor and waits for you to decide what to say.",
      ],
      stays: "Regirock settles beside the shrine and becomes, to the casual eye, a very fine wall. The cave feels safer.",
      objectives: [
        O("safety", { v: 68, note: "A sound roof and lit halls: the stone's only demand." }),
        O("plant", { n: 6, what: "crystals, stalagmites or lamps", kinds: ["rock-crystal", "stalagmite", "mushroom", "lamp"], note: "Give the cave a little light and shape." }),
        O("routes", { n: 6, note: "Open the blocked passages so it can move freely." }),
      ],
    },
    {
      id: "cave-diancie", biome: "cave", dex: 719, tier: "mythical", rank: 5, lvl: 45,
      name: "The Gem Beneath",
      story: [
        "Once in a very long while a pink glint shows deep in the Cavern's cracks. It is gone by the time a lantern reaches it.",
        "The keepers' diary says it is the cave's own heart, shy of anyone who takes without giving back.",
        "Add crystals to the halls, make the cave a comfortable place and gather what the trails offer. Then ask Diancie to stay.",
      ],
      tones: ["curious", "wary", "gentle"],
      beats: [
        "Diancie steps out of a crack in the wall, sparkling faintly. It looks at the crystals in your lanterns and then at your hands.",
        "It crosses the floor in tiny steps and touches a stalagmite, then the shrine's rim. Whatever it is checking, you are being checked too.",
        "It holds a tiny gem in both hands, close to its chest. It is not offering it; it is deciding whether it might.",
      ],
      stays: "Diancie perches on the shrine and glows like a lamp. The cave floor sparkles around it.",
      objectives: [
        O("plant", { n: 8, what: "crystals", kinds: ["rock-crystal"], note: "Give the cave more of what it already loves." }),
        O("comfort", { v: 78, note: "It will only stay where it is truly at ease." }),
        O("gather", { n: 12, note: "Gather what the trails offer: it respects a tidy keeper." }),
      ],
    },
    // ---- Power Garden ----
    {
      id: "power-zapdos", biome: "power", dex: 145, tier: "legend", rank: 4, lvl: 40,
      name: "Storm Over the Garden",
      story: [
        "When the Storm Pylon hums on a still afternoon, the keepers bring the foals and the fledglings inside. Something very large is up there, circling.",
        "The guardian of the lightning answers a well-run grid: quiet wires, no overloads, a park that treats the storm as a guest.",
        "Put in the tesla coils and keep the walls sound. Walk the trails in the storm and ask Zapdos to stay.",
      ],
      tones: ["proud", "curious", "wary"],
      beats: [
        "Zapdos drops through the clouds in a crackle of white light and lands on the Storm Pylon. Every lamp for a mile flickers and steadies.",
        "It spreads its wings and the sparks run along its feathers. It looks at the coils and the wires with sudden interest.",
        "The static settles. Zapdos folds its wings and looks at the team, one at a time.",
      ],
      stays: "Zapdos roosts on the shrine's pylon and the park's lamps hum a note lower, steadier and warmer.",
      objectives: [
        O("plant", { n: 4, what: "coils, pylons or generators", kinds: ["tesla-coil", "pylon", "generator"], note: "Give the garden something to be proud of." }),
        O("buildings", { n: 3, note: "A garden that runs itself well." }),
        O("weather", { n: 2, w: "storm", note: "Walk the trails when the thunder rolls." }),
      ],
    },
    {
      id: "power-zeraora", biome: "power", dex: 807, tier: "mythical", rank: 5, lvl: 45,
      name: "The Thunderclap Friend",
      story: [
        "A flash too fast to follow, a crackle at the fence and the faint smell of ozone. Whatever it is, it keeps the circuit company.",
        "The notes call it a friend of anyone who is safe to be around. It leaves quickly from places that are not.",
        "Make the garden very safe, put the trails in order and keep the research humming. Then ask Zeraora to stay.",
      ],
      tones: ["curious", "proud", "gentle"],
      beats: [
        "Zeraora arrives as a flash, and then it is simply standing there, claws flexing. It sizes up the team with a grin.",
        "It races once around the shrine and stops in front of you, panting a little. It has found what it was looking for, or nearly.",
        "The sparks along its arms die down to a soft glow. It waits, very still, for you.",
      ],
      stays: "Zeraora curls up on the shrine's step. The lamps along the paths pulse in time with its breathing.",
      objectives: [
        O("safety", { v: 72, note: "It does not stay where anyone might get hurt." }),
        O("routes", { n: 8, note: "Open the routes: it likes room to run." }),
        O("buildings", { n: 4, note: "A circuit with plenty of stations." }),
      ],
    },
    // ---- Cold Reserve ----
    {
      id: "cold-articuno", biome: "cold", dex: 144, tier: "legend", rank: 4, lvl: 40,
      name: "The Frost Wing",
      story: [
        "The Frost Obelisk is covered in rime even in the warmest week. Keepers swear that on clear nights they see a long shadow cross the moon.",
        "The guardian of the frost does not like a park that is only cold. It stays where cold and care sit side by side.",
        "Warm the shelters, plant the frost and walk the trails in the chill. Then ask Articuno to stay.",
      ],
      tones: ["wary", "proud", "gentle"],
      beats: [
        "Articuno glides down out of the snowfall without a sound, wings glittering. It lands on the obelisk and looks down.",
        "It breathes out and the air in front of it turns to tiny crystals. It watches how you react to the cold.",
        "The snow stops falling around you, just for a moment. Articuno folds its wings and looks at each of you in turn. It is waiting.",
      ],
      stays: "Articuno perches on the shrine and the snow around it falls in slower, softer flakes.",
      objectives: [
        O("comfort", { v: 70, note: "Cold, yes. But a cold you can come in from." }),
        O("plant", { n: 4, what: "frost trees, pillars or shelters", kinds: ["tree-frost", "ice-pillar", "igloo", "hot-spring", "snowdrift"], note: "Shape the reserve with its own materials." }),
        O("weather", { n: 2, w: "chill", note: "Walk the trails in the cold." }),
      ],
    },
    // ---- Swamp ----
    {
      id: "swamp-mesprit", biome: "swamp", dex: 481, tier: "legend", rank: 4, lvl: 40,
      name: "The Heart of the Bog",
      story: [
        "Under the Heart Mangrove, the fog has a way of making you feel understood. Keepers who sit there too long leave feeling lighter.",
        "The guardian of feeling lives where the water is quiet and the roots are strong. It learns who you are by who you are with.",
        "Clear the water, root the mangroves and visit the swamp in the fog. Then ask Mesprit to stay.",
      ],
      tones: ["gentle", "curious", "wary"],
      beats: [
        "Mesprit rises out of the mist beside the mangrove, tails drifting. It looks at your team and seems to know how each of you is feeling.",
        "It floats from one of you to the next, resting for a moment beside each. It lingers longest next to whoever is most worried.",
        "The fog thins and parts. Mesprit waits at the edge of it, asking something without words.",
      ],
      stays: "Mesprit drifts to the shrine's pool and settles on a root. The swamp's fog turns soft and silvery.",
      objectives: [
        O("clean", { v: 80, note: "Clear water, even in a bog." }),
        O("plant", { n: 8, what: "mangroves, roots or ferns", kinds: ["reed-cattail", "mangrove-root", "bush-fern", "lamp-bog", "tree-mangrove"], note: "Root the shore." }),
        O("weather", { n: 2, w: "fog", note: "Walk the bog in the fog." }),
      ],
    },
    // ---- Highland ----
    {
      id: "highland-landorus", biome: "highland", dex: 645, tier: "legend", rank: 4, lvl: 40,
      name: "The Harvest on the Ridge",
      story: [
        "Where the Sky Cairn's wind blows hardest, small green things have started to grow in the cracks. The keepers think that is no accident.",
        "The guardian of the ridge tends fields nobody planted. It chooses to stay where the wind is respected and the paths are safe.",
        "Make the ridge safe, clear its routes and plant what the wind loves. Then ask Landorus to stay.",
      ],
      tones: ["proud", "wary", "gentle"],
      beats: [
        "Landorus lands on the cairn with the wind behind it. The grass around it flattens and rises again, greener than before.",
        "It walks the length of the path you cleared and looks at every stone. Then it looks at the team, as if deciding if the path is meant for them.",
        "The wind drops. Landorus waits on the cairn, calm, for something it has not yet said aloud.",
      ],
      stays: "Landorus settles on the shrine's ridge and the grass underfoot turns greener from edge to edge of the park.",
      objectives: [
        O("safety", { v: 70, note: "The ridge is high, so the park has to be safe." }),
        O("routes", { n: 5, note: "Open the blocked ways along the ridge." }),
        O("plant", { n: 6, what: "pillars, cairns or banners", kinds: ["rock-pillar", "rock-cairn", "flower-alpine", "wind-banner", "tree-pine"], note: "Dress the ridge in what the wind likes." }),
      ],
    },
    // ---- Coast ----
    {
      id: "coast-lugia", biome: "coast", dex: 249, tier: "legend", rank: 4, lvl: 40,
      name: "The Guardian of the Tides",
      story: [
        "The Tide Arch turns gold before storms. The keepers say it is warning the sea, not the shore.",
        "The guardian of the deep waters listens for a coast that looks after its travellers. It will not stay where the beacon is dark.",
        "Light the beacons, plant the shore and walk the beach when the storm is near. Then ask Lugia to stay.",
      ],
      tones: ["proud", "gentle", "wary"],
      beats: [
        "Lugia rises from beyond the surf with a long, low call. The waves fold back from the beach in a ring around it.",
        "It glides once over the beacons and the tide pools, then drops to the sand. It looks at the team the way a keeper looks at a ship.",
        "The sea goes calm to the horizon. Lugia is waiting, and so is everything it protects.",
      ],
      stays: "Lugia settles beside the shrine. The tide comes in softly, and the beacons shine a little warmer.",
      objectives: [
        O("safety", { v: 66, note: "Lit beacons and a safe shore." }),
        O("plant", { n: 6, what: "palms, shells, tide pools or beacons", kinds: ["tree-palm", "shells", "tide-pool", "beacon", "driftwood", "beach-umbrella"], note: "A coast with a proper shore." }),
        O("weather", { n: 2, w: "storm", note: "Walk the beach when the storm comes in." }),
      ],
    },
    // ---- Desert ----
    {
      id: "desert-entei", biome: "desert", dex: 244, tier: "legend", rank: 4, lvl: 40,
      name: "The Ember Under the Sun",
      story: [
        "At noon the Sun Ruin throws a second shadow, long and warm, that the keepers do not step in. It has paws.",
        "The guardian of the dunes keeps only what it can shelter. It stays where the shade is real and the water is always full.",
        "Raise the oasis, give the park shade and walk the road in the heat. Then ask Entei to stay.",
      ],
      tones: ["proud", "wary", "gentle"],
      beats: [
        "Entei pads out of the heat-haze and stops at the edge of the ruin. The sand around its paws turns to glass, then cools.",
        "It looks at the troughs, the shade and the cactus beds you set. Then it looks at the team, with a slow, measuring warmth.",
        "The heat softens, just a little. Entei sits, tail curling around its paws, and waits for you to speak.",
      ],
      stays: "Entei lies in the shade of the shrine, and the sand beneath it stays warm all night.",
      objectives: [
        O("care", { v: 70, note: "Food and water in the dunes are the whole hospitality." }),
        O("plant", { n: 6, what: "cacti, shades or palms", kinds: ["tree-cactus", "bush-cactus", "shade-awning", "tree-palm", "rock-sandstone"], note: "Give the desert shade." }),
        O("weather", { n: 2, w: "heat", note: "Walk the road in a heatwave." }),
      ],
    },
  ];

  const BY_ID = {};
  const BY_DEX = {};
  for (const t of TRAILS) {
    BY_ID[t.id] = t;
    BY_DEX[t.dex] = t;
  }

  /** Text limits the table is held to (a test keeps them: the screens have room for exactly this much). */
  const LIMITS = { name: 40, story: 260, beat: 280, stays: 200, note: 120 };

  return {
    BIOME_ORDER,
    STAGE,
    RESEARCH_SHARE,
    OBJECTIVE_KINDS,
    WEATHER_WORDS,
    COUNTERS,
    CLUES,
    ROUGH,
    TRUST,
    HABITAT,
    PRESENCE,
    SHRINE,
    REWARD,
    TITLES,
    ITEM_BY_TYPE,
    TRAILS,
    BY_ID,
    BY_DEX,
    LIMITS,
  };
})();
