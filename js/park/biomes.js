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
 *   enabled   false = defined but not offered yet (Power Garden, Cold Reserve)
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
      enabled: false, // defined, not offered yet (design doc 3.1)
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
      likes: ['electric', 'steel', 'normal'],
      upkeep: { coins: 3, berries: 0.5 },
      weather: [
        wx('clear', 'Clear', 4, 1, 0, 'Steady power.'),
        wx('storm', 'Thunderstorm', 2, 2, 0.04, 'Electric Pokémon gather.'),
        wx('static', 'Static', 2, -1, 0, 'Everything crackles.')
      ],
      region: 'meadow_trail',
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
      enabled: false,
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
      likes: ['ice', 'water', 'steel'],
      upkeep: { coins: 4, berries: 0.75 },
      weather: [
        wx('snow', 'Snowfall', 4, 1, 0, 'Quiet and bright.'),
        wx('flurry', 'Flurries', 3, 0, 0.02, 'Cold-loving Pokémon come out to play.'),
        wx('blizzard', 'Blizzard', 1, -3, 0, 'Everyone huddles together.')
      ],
      region: 'meadow_trail',
      map: {
        tiles: 'ice',
        water: { cx: 17, cy: 5, rx: 4.5, ry: 2.6 },
        trees: 8,
        rocks: 5,
        pillars: 3,
        grass: 0.02
      }
    }
  ];
  const BY = {};
  for (const b of LIST) BY[b.id] = b;

  /**
   * Expedition regions (design doc 9.1: Green Valley). Each biome's park connects to one region, and an
   * expedition from that park is played as a real-time walk (js/explore/, see js/park/explore-host.js):
   *   pool   the FIRST wild list of the region, { dex, temper, w (weight) }: only 4-6 species. Since the wild pools
   *          (wild-config.js, wild.js) an expedition is given the trail chosen at departure instead (about 70 species per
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
