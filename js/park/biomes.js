/* ============ biomes.js — Pokemon Park: the environment of each park ============
 * Pure data (plus two tiny lookups): everything a biome changes lives here so a new biome
 * is one more entry, not new code (design doc: "Multiple parks"). A biome sets:
 *
 *   habitat   limits of the park's main habitat: resident capacity (size units), duty slots,
 *             wild berry growth, comfort/safety baselines and the reason texts shown to the player
 *   land      building and habitat slots (land size): the main habitat takes 1
 *   zones     other habitat types that may be added as extra zones on the land
 *   guests    species rule: how many "out of place" species may move in (see habitats.fitOf)
 *   likes     types that feel at ease here even when the species has another preferred habitat
 *   upkeep    daily cost in coins and supplies (berries); a park "day" is one 30 s tick
 *   weather   local weather: weighted states with a comfort and catch-odds effect
 *   region    the expedition region this park connects to (see REGIONS)
 *   map       how the bounded map is generated (map.js) and which G.Tiles palette it reuses
 *
 * Everything here is the park at SIZE 0. The expansion steps a player can buy add space, land, duty slots, guests and upkeep on top, and
 * their own tables live in size-config.js (one table per biome, read by habitats.js and map.js).
 *   enabled   true = the player may open a park here. All ten biomes are open; `false` stays available to stage a future biome
 *   group     'starter' (Meadow, Forest, Lake, Cave), 'advanced' (Power Garden, Cold Reserve) or 'new' (Swamp, Highland, Coast, Desert):
 *             how the unlock flow lists them (the rank and fee of each are in economy.js BIOME_UNLOCKS)
 *   brief     { species, weather, challenge }: one short line each for the unlock flow and the Environment popup
 *   look      the code-drawn fallback of the catch-scene backdrop until scenes/<id>.png exists (art-ui.js): sky and ground colours and
 *             the silhouette of the distance
 *   landmark  the walk's landmark of this biome (its name and code-drawn look are in explore/config.js BIOMES)
 *
 * `icon` is a G.Icons type emblem, always shown together with the name (never colour alone).
 */
G.Park = G.Park || {};
G.Park.Biomes = (() => {
  /** Weather states are identical in shape for every biome: { id, name, w, comfort, catch, note }. */
  const wx = (id, name, w, comfort, catchOdds, note) => ({
    id,
    name,
    w,
    comfort,
    catch: catchOdds,
    note
  });

  const LIST = [
    {
      id: 'meadow',
      name: 'Meadow',
      icon: 'type:normal',
      enabled: true,
      blurb: 'Open grassland with a pond. Flexible and cheap to run: a good first home.',
      habitat: {
        name: 'Meadow',
        capacity: 10,
        fenceCapacity: 4,
        fenceSafety: 25,
        dutySlots: 3,
        forage: 1.5,
        eats: 0.25,
        comfort: 35,
        safety: 40,
        comfortText: 'Open meadow',
        safetyText: 'Meadow edge',
        zone: { cost: 60, capacity: 3 }
      },
      land: 4,
      zones: ['forest', 'lake'],
      guests: 4,
      likes: ['normal', 'grass', 'bug', 'flying', 'electric', 'fairy'],
      upkeep: { coins: 1, berries: 0 },
      weather: [
        wx('sun', 'Sunny', 5, 2, 0, 'Pokémon bask in the sun.'),
        wx('breeze', 'Breezy', 3, 0, 0, 'A mild day.'),
        wx('drizzle', 'Drizzle', 2, -1, 0.02, 'Grass Pokémon wander closer in the rain.')
      ],
      region: 'meadow_trail',
      map: {
        tiles: 0,
        water: { cx: 18.5, cy: 4.5, rx: 3.9, ry: 2.7 },
        trees: 11,
        rocks: 3,
        pillars: 0,
        grass: 0.045
      }
    },
    {
      id: 'forest',
      name: 'Forest',
      icon: 'type:grass',
      enabled: true,
      blurb: 'Shady woods rich in berries. Roomier, but it needs more care.',
      habitat: {
        name: 'Forest',
        capacity: 12,
        fenceCapacity: 4,
        fenceSafety: 22,
        dutySlots: 3,
        forage: 2.25,
        eats: 0.25,
        comfort: 38,
        safety: 38,
        comfortText: 'Cool shade',
        safetyText: 'Dense woods',
        zone: { cost: 80, capacity: 3 }
      },
      land: 5,
      zones: ['meadow'],
      guests: 3,
      likes: ['grass', 'bug', 'flying', 'poison', 'ghost', 'fairy'],
      upkeep: { coins: 2, berries: 0.5 },
      weather: [
        wx('sunbeams', 'Sunbeams', 4, 2, 0, 'Light falls through the leaves.'),
        wx('mist', 'Morning mist', 4, 1, 0.03, 'Shy Pokémon feel safe in the mist.'),
        wx('rain', 'Rain', 2, 0, 0, 'The canopy keeps everyone dry.')
      ],
      region: 'whispering_woods',
      map: {
        tiles: 'grass',
        water: { cx: 5.5, cy: 4.5, rx: 2.9, ry: 2.1 },
        trees: 24,
        rocks: 2,
        pillars: 0,
        grass: 0.08
      }
    },
    {
      id: 'lake',
      name: 'Lake',
      icon: 'type:water',
      enabled: true,
      blurb: 'A wide lake and its shore. Great for water Pokémon, small on dry land.',
      habitat: {
        name: 'Lake',
        capacity: 8,
        fenceCapacity: 4,
        fenceSafety: 22,
        dutySlots: 2,
        forage: 1.25,
        eats: 0.25,
        comfort: 36,
        safety: 42,
        comfortText: 'Lakeside breeze',
        safetyText: 'Open shoreline',
        zone: { cost: 80, capacity: 3 }
      },
      land: 4,
      zones: ['meadow', 'forest'],
      guests: 2,
      likes: ['water', 'ice', 'flying', 'fairy'],
      upkeep: { coins: 2, berries: 0.5 },
      weather: [
        wx('clear', 'Clear', 4, 2, 0, 'The water is calm and bright.'),
        wx('rain', 'Rain', 3, 3, 0.04, 'Water Pokémon are lively in the rain.'),
        wx('fog', 'Fog', 2, 0, 0.02, 'Hard to see, but wild Pokémon are bold.')
      ],
      region: 'lakeside_run',
      map: {
        tiles: 'water',
        water: { cx: 12, cy: 4.2, rx: 8.6, ry: 3.1 },
        trees: 6,
        rocks: 3,
        pillars: 0,
        grass: 0.03
      }
    },
    {
      id: 'cave',
      name: 'Cave',
      icon: 'type:rock',
      enabled: true,
      blurb: 'Dim tunnels with an underground pool. Solid and safe, but costly to keep lit.',
      habitat: {
        name: 'Cave',
        capacity: 8,
        fenceCapacity: 3,
        fenceSafety: 15,
        dutySlots: 2,
        forage: 0.75,
        eats: 0.25,
        comfort: 30,
        safety: 46,
        comfortText: 'Dim cavern',
        safetyText: 'Solid rock walls',
        zone: { cost: 100, capacity: 3 }
      },
      land: 4,
      zones: ['lake'],
      guests: 2,
      likes: ['rock', 'ground', 'poison', 'dark', 'ghost', 'fighting'],
      upkeep: { coins: 3, berries: 0.75 },
      weather: [
        wx('still', 'Still air', 5, 0, 0, 'Nothing stirs underground.'),
        wx('drip', 'Dripping', 3, 1, 0.02, 'Echoes make wild Pokémon curious.'),
        wx('draft', 'Cold draft', 2, -2, 0, 'A chill runs through the tunnels.')
      ],
      region: 'echo_tunnels',
      map: {
        tiles: 1,
        water: { cx: 18, cy: 11, rx: 3.2, ry: 1.9 },
        trees: 6,
        rocks: 9,
        pillars: 8,
        grass: 0.01
      }
    },
    {
      id: 'power',
      name: 'Power Garden',
      icon: 'type:electric',
      enabled: true,
      blurb: 'Safe power infrastructure for Electric and machine-minded species.',
      habitat: {
        name: 'Power Garden',
        capacity: 8,
        fenceCapacity: 4,
        fenceSafety: 20,
        dutySlots: 3,
        forage: 0.75,
        eats: 0.25,
        comfort: 32,
        safety: 40,
        comfortText: 'Humming coils',
        safetyText: 'Insulated fences',
        zone: { cost: 120, capacity: 3 }
      },
      land: 5,
      zones: ['meadow'],
      guests: 2,
      likes: ['electric', 'steel', 'normal', 'ground', 'fire', 'psychic'],
      upkeep: { coins: 3, berries: 0.5 },
      weather: [
        wx('clear', 'Clear', 4, 1, 0, 'Steady power.'),
        wx('storm', 'Thunderstorm', 2, 2, 0.04, 'Electric Pokémon gather.'),
        wx('static', 'Static', 2, -1, 0, 'Everything crackles.')
      ],
      region: 'power_circuit',
      map: {
        tiles: 'electric',
        water: { cx: 6, cy: 4.5, rx: 2.2, ry: 1.6 },
        trees: 5,
        rocks: 4,
        pillars: 6,
        grass: 0.02
      }
    },
    {
      id: 'cold',
      name: 'Cold Reserve',
      icon: 'type:ice',
      enabled: true,
      blurb: 'Temperature-controlled land for ice and cold-climate species.',
      habitat: {
        name: 'Cold Reserve',
        capacity: 8,
        fenceCapacity: 4,
        fenceSafety: 20,
        dutySlots: 2,
        forage: 0.5,
        eats: 0.25,
        comfort: 28,
        safety: 42,
        comfortText: 'Crisp air',
        safetyText: 'Snow banks',
        zone: { cost: 140, capacity: 3 }
      },
      land: 4,
      zones: ['lake'],
      guests: 2,
      likes: ['ice', 'water', 'steel', 'rock', 'flying', 'normal', 'fairy', 'psychic'],
      upkeep: { coins: 4, berries: 0.75 },
      weather: [
        wx('snow', 'Snowfall', 4, 1, 0, 'Quiet and bright.'),
        wx('flurry', 'Flurries', 3, 0, 0.02, 'Cold-loving Pokémon come out to play.'),
        wx('blizzard', 'Blizzard', 1, -3, 0, 'Everyone huddles together.')
      ],
      region: 'cold_trail',
      map: {
        tiles: 'ice',
        water: { cx: 17, cy: 5, rx: 4.5, ry: 2.6 },
        trees: 8,
        rocks: 5,
        pillars: 3,
        grass: 0.02
      }
    },
    {
      id: 'swamp',
      name: 'Swamp',
      icon: 'type:poison',
      enabled: true,
      blurb: 'A mangrove bog of boardwalks, mud and fog. Rich in berries and odd species, but wet and slow to walk.',
      habitat: {
        name: 'Swamp',
        capacity: 9,
        fenceCapacity: 4,
        fenceSafety: 18,
        dutySlots: 2,
        forage: 2,
        eats: 0.25,
        comfort: 30,
        safety: 34,
        comfortText: 'Humid bog air',
        safetyText: 'Boardwalk edges',
        zone: { cost: 90, capacity: 3 }
      },
      land: 4,
      zones: ['forest', 'lake'],
      guests: 3,
      likes: ['poison', 'bug', 'grass', 'ghost', 'water'],
      upkeep: { coins: 2, berries: 0.5 },
      weather: [
        wx('fog', 'Marsh fog', 4, 1, 0.03, 'Ghosts and bugs drift out of the mist.'),
        wx('rain', 'Warm rain', 3, 1, 0.02, 'Grass and Water Pokémon splash through the bog.'),
        wx('still', 'Thick air', 2, -1, 0, 'The air hangs heavy and buzzing.')
      ],
      region: 'bog_walk',
      map: {
        tiles: 'park:swamp',
        water: { cx: 17, cy: 5, rx: 5.2, ry: 3.2 }, // the bog takes the north-east; the building plots keep the west
        pools: [{ cx: 4, cy: 12.5, rx: 2.2, ry: 1.4 }, { cx: 21, cy: 12.5, rx: 1.6, ry: 1.2 }],
        trees: 11,
        rocks: 1,
        pillars: 0,
        grass: 0.07
      }
    },
    {
      id: 'highland',
      name: 'Highland',
      icon: 'type:fighting',
      enabled: true,
      blurb: 'Windswept mountain meadows with rocky ledges. Roomy and safe, but the thin air makes it costly to keep warm.',
      habitat: {
        name: 'Highland',
        capacity: 7,
        fenceCapacity: 3,
        fenceSafety: 20,
        dutySlots: 3,
        forage: 0.75,
        eats: 0.25,
        comfort: 30,
        safety: 44,
        comfortText: 'Thin mountain air',
        safetyText: 'Rocky ledges',
        zone: { cost: 110, capacity: 3 }
      },
      land: 4,
      zones: ['meadow', 'cave'],
      guests: 2,
      likes: ['fighting', 'rock', 'flying', 'dragon', 'electric', 'steel'],
      upkeep: { coins: 3, berries: 0.5 },
      weather: [
        wx('clear', 'Crisp air', 3, 2, 0, 'Sharp light and a long view.'),
        wx('draft', 'Mountain gale', 3, -1, 0.02, 'Flying and Dragon Pokémon ride the wind.'),
        wx('mist', 'Cloud bank', 2, 0, 0.03, 'Clouds roll over the ridge.'),
        wx('storm', 'Mountain storm', 1, 1, 0.04, 'Electric Pokémon gather on the peaks.')
      ],
      region: 'ridge_trail',
      map: {
        tiles: 'park:highland',
        water: { cx: 19.5, cy: 4.5, rx: 3, ry: 2 },
        trees: 7,
        rocks: 8,
        pillars: 7,
        grass: 0.05
      }
    },
    {
      id: 'coast',
      name: 'Coast',
      icon: 'type:flying',
      enabled: true,
      blurb: 'A sunny beach with tide pools and a breezy sea edge. Wide and cheerful, with plenty of room for Water and Normal species.',
      habitat: {
        name: 'Coast',
        capacity: 9,
        fenceCapacity: 4,
        fenceSafety: 20,
        dutySlots: 2,
        forage: 1.5,
        eats: 0.25,
        comfort: 38,
        safety: 36,
        comfortText: 'Sea breeze',
        safetyText: 'Open dunes',
        zone: { cost: 90, capacity: 3 }
      },
      land: 4,
      zones: ['meadow', 'lake'],
      guests: 3,
      likes: ['water', 'normal', 'fairy', 'flying', 'ground'],
      upkeep: { coins: 2, berries: 0.25 },
      weather: [
        wx('breeze', 'Sea breeze', 5, 2, 0, 'Gulls wheel overhead.'),
        wx('rain', 'Squall', 3, 0, 0.03, 'Water Pokémon surf in with the rain.'),
        wx('fog', 'Sea fog', 2, 0, 0.02, 'The horizon disappears.'),
        wx('storm', 'Tide storm', 1, -2, 0.04, 'Big waves and bold wild Pokémon.')
      ],
      region: 'tidepool_path',
      map: {
        tiles: 'park:coast',
        water: { cx: 12, cy: 3.6, rx: 10.5, ry: 2.1 }, // the sea along the north wall
        pools: [{ cx: 4, cy: 13, rx: 1.4, ry: 1.1 }, { cx: 21, cy: 12, rx: 1.5, ry: 1.2 }],
        trees: 6,
        rocks: 5,
        pillars: 0,
        grass: 0.04
      }
    },
    {
      id: 'desert',
      name: 'Desert',
      icon: 'type:ground',
      enabled: true,
      blurb: 'Dunes, cacti and one oasis under a hard sun. Small and harsh: every drop of water and every berry is shipped in.',
      habitat: {
        name: 'Desert',
        capacity: 7,
        fenceCapacity: 3,
        fenceSafety: 18,
        dutySlots: 2,
        forage: 0.5,
        eats: 0.25,
        comfort: 26,
        safety: 40,
        comfortText: 'Dry heat',
        safetyText: 'Sandstone cliffs',
        zone: { cost: 130, capacity: 3 }
      },
      land: 3,
      zones: ['lake', 'cave'],
      guests: 2,
      likes: ['ground', 'rock', 'fire', 'dark', 'normal', 'fighting'],
      upkeep: { coins: 3, berries: 1 },
      weather: [
        wx('heat', 'Scorching sun', 4, -1, 0.02, 'Fire and Ground Pokémon bask in the heat.'),
        wx('clear', 'Dry and bright', 3, 1, 0, 'Clear skies over the dunes.'),
        wx('storm', 'Dry storm', 1, -1, 0.04, 'Lightning with no rain.')
      ],
      region: 'oasis_road',
      map: {
        tiles: 'park:desert',
        water: { cx: 6, cy: 5, rx: 2.7, ry: 1.9 },
        trees: 6,
        rocks: 6,
        pillars: 4,
        grass: 0.025
      }
    }
  ];
  const BY = {};
  for (const b of LIST) BY[b.id] = b;

  /**
   * What the unlock flow and the Environment popup say about a biome, and the fallback of its catch-scene backdrop.
   *   brief   species, weather and challenge, one short line each
   *   look    sky (top, bottom), ground colour, and the silhouette of the distance (see art-ui.js sceneFallback)
   */
  const INFO = {
    meadow: { group: 'starter', brief: { species: 'Normal, Grass, Bug, Electric', weather: 'Sun, breeze, drizzle', challenge: 'Gentle: brambles, vines and a pond.' }, look: { sky: ['#8fd0ff', '#e9f7ff'], ground: '#3e7a39', far: '#5fa04c', sil: 'hills' } },
    forest: { group: 'starter', brief: { species: 'Grass, Bug, Poison, Fairy', weather: 'Sunbeams, mist, rain', challenge: 'Dense trees, vines and thorn patches.' }, look: { sky: ['#7fbf9a', '#c8ecd2'], ground: '#2f5f35', far: '#24502c', sil: 'pines' } },
    lake: { group: 'starter', brief: { species: 'Water, Ice, Flying', weather: 'Clear, rain, fog', challenge: 'Deep water to cross and shallow fords.' }, look: { sky: ['#8fd0ff', '#e6f6ff'], ground: '#d8c58a', far: '#3a8fa8', sil: 'shore' } },
    cave: { group: 'starter', brief: { species: 'Rock, Ground, Steel, Fighting', weather: 'Still air, drips, cold draft', challenge: 'Boulders, chasms and lava edges in dim light.' }, look: { sky: ['#2a2f48', '#454b6a'], ground: '#34374a', far: '#1c1e30', sil: 'stalactites' } },
    power: { group: 'advanced', brief: { species: 'Electric, Steel, Ground', weather: 'Clear, thunderstorm, static', challenge: 'Powered gates and storm strikes: Electric types open the way.' }, look: { sky: ['#4a5472', '#8f9cc0'], ground: '#3b4256', far: '#232838', sil: 'pylons' } },
    cold: { group: 'advanced', brief: { species: 'Ice, Rock, Water', weather: 'Snowfall, flurries, blizzard', challenge: 'Frozen ponds and cold wind: Ice types freeze a path.' }, look: { sky: ['#bcd8f0', '#f2faff'], ground: '#e6f4ff', far: '#9fb8d8', sil: 'peaks' } },
    swamp: { group: 'new', brief: { species: 'Grass, Bug, Poison, Ghost', weather: 'Marsh fog, warm rain, thick air', challenge: 'Slow bog water, poison marsh and thorny mangroves.' }, look: { sky: ['#9fb89a', '#d6e2c0'], ground: '#4b5b36', far: '#2f3a2c', sil: 'mangroves' } },
    highland: { group: 'new', brief: { species: 'Fighting, Rock, Electric, Dragon, Flying', weather: 'Crisp air, gale, cloud bank, storm', challenge: 'Cliffs, chasms and boulders in thin, cold air.' }, look: { sky: ['#a9c8ee', '#eaf2fb'], ground: '#6f8c63', far: '#8b9099', sil: 'peaks' } },
    coast: { group: 'new', brief: { species: 'Water, Normal, Fairy, Flying', weather: 'Sea breeze, squall, sea fog, tide storm', challenge: 'Shallow crossings and crashing surf on wide beaches.' }, look: { sky: ['#7fd0ff', '#f6fbff'], ground: '#dcc78c', far: '#2fa6e0', sil: 'sea' } },
    desert: { group: 'new', brief: { species: 'Ground, Dark, Fire, Rock, Normal', weather: 'Scorching sun, clear, dry storm', challenge: 'Scorching sand, sand walls, few camps and long distances.' }, look: { sky: ['#f2c27a', '#ffe9b8'], ground: '#cba360', far: '#b08a4e', sil: 'dunes' } }
  };
  for (const b of LIST) Object.assign(b, INFO[b.id]);

  /**
   * Expedition regions (design doc 9.1: Green Valley). Each biome's park connects to one region, and an
   * expedition from that park is played as a real-time walk (js/explore/, see js/park/explore-host.js):
   *   pool   the FIRST wild list of the region, { dex, temper, w (weight) }: only 4-6 species. Since the wild pools
   *          (wild-config.js, wild.js) an expedition is given the trail chosen at departure instead (about 150 species per
   *          biome); this short list plays only for a trip saved before that, and keeps the hand-made tempers.
   *          Tempers are the walk's: timid, curious, calm, aggressive, territorial (the catch scene reads territorial as aggressive).
   *   wild   the same species as a plain list of Pokédex numbers.
   * The look of the map (tiles, hazards, camps) comes from the walk's own biome of the same name.
   */
  const pool = (...e) => e.map(([dex, temper, w]) => ({ dex, temper, w }));
  const REGIONS = {
    meadow_trail: {
      name: 'Green Valley: Meadow Trail',
      pool: pool([133, 'timid', 3], [19, 'curious', 3], [16, 'calm', 3], [21, 'aggressive', 2], [10, 'timid', 2], [52, 'curious', 1])
    },
    whispering_woods: {
      name: 'Green Valley: Whispering Woods',
      pool: pool([43, 'timid', 3], [46, 'curious', 3], [10, 'timid', 3], [133, 'timid', 2], [21, 'aggressive', 2], [16, 'calm', 2])
    },
    lakeside_run: {
      name: 'Green Valley: Lakeside Run',
      pool: pool([54, 'curious', 3], [60, 'timid', 3], [183, 'calm', 3], [21, 'aggressive', 1])
    },
    echo_tunnels: {
      name: 'Green Valley: Echo Tunnels',
      pool: pool([41, 'aggressive', 3], [74, 'territorial', 3], [50, 'curious', 2], [66, 'territorial', 1], [46, 'curious', 1])
    },
    // The regions of the other six biomes (step 2): each has its own trail, its own walk (explore/config.js BIOMES) and its own wild pool (wild-config.js).
    power_circuit: {
      name: 'Voltage Flats: Power Circuit',
      pool: pool([25, 'curious', 3], [81, 'calm', 3], [100, 'aggressive', 2], [135, 'timid', 1], [179, 'timid', 2])
    },
    cold_trail: {
      name: 'Frostmere: Icebound Trail',
      pool: pool([86, 'calm', 3], [124, 'curious', 2], [220, 'timid', 3], [225, 'curious', 2], [215, 'aggressive', 1])
    },
    bog_walk: {
      name: 'Misty Fen: Bog Boardwalk',
      pool: pool([43, 'timid', 3], [194, 'calm', 3], [48, 'curious', 2], [88, 'aggressive', 2], [114, 'curious', 1])
    },
    ridge_trail: {
      name: 'Skyreach: Ridge Trail',
      pool: pool([66, 'territorial', 3], [74, 'territorial', 3], [21, 'aggressive', 2], [179, 'timid', 2], [147, 'timid', 1])
    },
    tidepool_path: {
      name: 'Sunny Shore: Tide Pool Path',
      pool: pool([278, 'curious', 3], [90, 'calm', 3], [98, 'aggressive', 2], [183, 'calm', 2], [35, 'timid', 1])
    },
    oasis_road: {
      name: 'Dune Sea: Oasis Road',
      pool: pool([27, 'curious', 3], [328, 'calm', 3], [322, 'calm', 2], [551, 'aggressive', 2], [261, 'curious', 1])
    }
  };
  for (const r of Object.values(REGIONS)) r.wild = [...new Set(r.pool.map(e => e.dex))];

  /** Weather lasts this long in real time; it is picked from the park seed, so it is the same after a reload. */
  const WEATHER_MS = 10 * 60 * 1000;

  const get = id => BY[id] || null;
  const open = () => LIST.filter(b => b.enabled);
  /** Weather of a park at a moment: a weighted pick that depends only on (park seed, time slot). */
  function weatherNow(biomeId, seed, now = Date.now()) {
    const ws = BY[biomeId].weather;
    const total = ws.reduce((t, w) => t + w.w, 0);
    let roll = G.U.hash(Math.floor(now / WEATHER_MS) | 0, 31, seed | 0) * total;
    for (const w of ws) if ((roll -= w.w) < 0) return w;
    return ws[0];
  }

  return {
    LIST,
    REGIONS,
    WEATHER_MS,
    get,
    has: id => !!BY[id],
    /** A biome the player may start a park in. */
    isOpen: id => !!BY[id] && BY[id].enabled,
    open,
    weatherNow,
    weatherById: (biomeId, id) => (BY[biomeId] ? BY[biomeId].weather.find(w => w.id === id) || null : null),
    region: biomeId => REGIONS[BY[biomeId].region]
  };
})();
