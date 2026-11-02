/* ============ decor-config.js — Pokemon Park: every number of the edit mode, in tables ============
 * Pure data, no code paths: the rules live in decor.js. The ids and sizes follow docs/ART_PROMPTS.md section 7.4, so
 * hand-made art can drop in (assets/park/props/<id>[-a|-b|-c].png, see js/park/art.js). Terms:
 *
 *   cat       'decor' (looks), 'functional' (feeders, shelters, heaters...), 'terrain' (fences, paths, ponds)
 *   size      footprint in map tiles [w, h] (rotation swaps them); `art` is the sprite size in ART pixels (16 = 1 tile)
 *   rot       rotatable: R turns it a quarter (fences snap to their neighbours instead, see decor.js snap())
 *   variants  'abc' = three looks (a, b, c: the art files tree-oak-a...); '' = one look
 *   biomes    where it can be bought and placed (the catalog of each biome is simply the items that list it)
 *   on        'ground' (free floor), 'water' (water tiles only: lily), 'wet' (water or the shore: reed)
 *   flat      lies on the ground: drawn under everything else (paths, ponds, lily pads, nests)
 *   solid     blocks walking (residents go around); paths, flowers and nests are walked over
 *   slots     decoration slots it uses (see CAPACITY); `max` is the most of one kind a park may hold
 *   price     coins, plus research points (rp) and berries for the rarer ones: all of it is spent when placed
 *   rank      reputation rank needed (Economy.RANKS) to buy it
 *   upkeep    coins and/or berries per park day (added to the park's upkeep, with its softening rules)
 *   fx        what it adds to a habitat value: comfort, care (the Food value), safety, space (capacity units)
 *   fall      diminishing returns: the n-th copy of the same kind counts `fall` ^ (n-1) of the first
 *   fit       per-biome multiplier of its effect (default 1; 0 = wasted there)
 *   aff       per species type multiplier, averaged over the residents (`_` = any other type, default 1)
 *   rest      residents like to rest beside it
 */
G.Park = G.Park || {};
G.Park.DecorConfig = (() => {
  const ALL = 'meadow forest lake cave power cold';

  // The item defaults; every row below only lists what differs.
  const DEFAULTS = {
    cat: 'decor', size: [1, 1], rot: false, variants: '', biomes: ALL, on: 'ground', solid: true, slots: 1, max: 20,
    price: 0, rank: 1, upkeep: null, flat: false, fx: {}, fall: 0.85, fit: {}, aff: {}, rest: false, art: [16, 16], tag: ''
  };
  const A = (w, h) => [w, h];

  /** [id, name, row]: the catalog. Rows in the order the shop lists them inside a category. */
  const ROWS = [
    // ---- decor: trees, bushes, rocks, flowers, scenery ----
    ['tree-oak', 'Oak tree', { variants: 'abc', biomes: 'meadow forest', price: 18, max: 30, fx: { comfort: 3 }, fit: { forest: 1.3 }, aff: { grass: 1.5, bug: 1.4, flying: 1.2 }, art: A(32, 48), tag: 'shade' }],
    ['tree-pine', 'Pine tree', { variants: 'abc', biomes: 'forest cold', price: 20, max: 30, fx: { comfort: 3 }, fit: { forest: 1.2, cold: 1.1 }, aff: { grass: 1.3, bug: 1.2, ice: 1.3 }, art: A(32, 48), tag: 'shade' }],
    ['tree-berry', 'Berry tree', { variants: 'abc', biomes: 'meadow forest', price: { coins: 26, berries: 3 }, max: 12, fx: { comfort: 2, care: 1.5 }, aff: { grass: 1.4, bug: 1.4, flying: 1.3, normal: 1.2 }, art: A(32, 48), tag: 'fruit' }],
    ['tree-dead', 'Dead tree', { variants: 'abc', biomes: 'cave cold power', price: 8, max: 20, fx: { comfort: 1 }, aff: { ghost: 1.6, dark: 1.4, poison: 1.4 }, art: A(32, 48), tag: 'gnarled' }],
    ['tree-frost', 'Frosted pine', { variants: 'abc', biomes: 'cold', price: 24, max: 20, fx: { comfort: 3 }, aff: { ice: 1.6, water: 1.2 }, art: A(32, 48), tag: 'snowy shade' }],
    ['bush-round', 'Round bush', { variants: 'abc', price: 8, max: 30, fx: { comfort: 1.2 }, aff: { grass: 1.3, bug: 1.3 }, art: A(24, 24), tag: 'greenery' }],
    ['bush-flower', 'Flowering bush', { variants: 'abc', biomes: 'meadow forest', price: 11, max: 30, fx: { comfort: 1.8 }, aff: { grass: 1.3, bug: 1.4, fairy: 1.4 }, art: A(24, 24), tag: 'blooms' }],
    ['rock-small', 'Small rock', { variants: 'abc', price: 5, max: 30, fx: { comfort: 0.5 }, aff: { rock: 1.5, ground: 1.4 }, art: A(16, 16), tag: 'stone' }],
    ['rock-large', 'Boulder', { variants: 'abc', price: 12, max: 30, fx: { comfort: 1 }, aff: { rock: 1.5, ground: 1.4, fighting: 1.2 }, art: A(24, 24), tag: 'stone' }],
    ['rock-crystal', 'Crystal rock', { variants: 'abc', biomes: 'cave lake power cold', price: { coins: 30, rp: 1 }, max: 16, fx: { comfort: 2.5 }, fit: { cave: 1.4 }, aff: { rock: 1.6, ground: 1.3, steel: 1.3, ghost: 1.2, psychic: 1.2 }, art: A(24, 24), tag: 'glow' }],
    ['stalagmite', 'Stalagmite', { variants: 'abc', biomes: 'cave', price: 9, max: 24, fx: { comfort: 1 }, fit: { cave: 1.3 }, aff: { rock: 1.5, ground: 1.5, ghost: 1.2 }, art: A(16, 24), tag: 'rock spires' }],
    ['flower-red', 'Red flowers', { variants: 'abc', biomes: 'meadow forest', solid: false, price: 3, max: 40, slots: 0.5, fx: { comfort: 0.8 }, aff: { grass: 1.3, bug: 1.4, fairy: 1.4, normal: 1.1 }, tag: 'blooms' }],
    ['flower-yellow', 'Yellow flowers', { variants: 'abc', biomes: 'meadow forest', solid: false, price: 3, max: 40, slots: 0.5, fx: { comfort: 0.8 }, aff: { grass: 1.3, bug: 1.4, fairy: 1.4, normal: 1.1 }, tag: 'blooms' }],
    ['flower-blue', 'Blue flowers', { variants: 'abc', biomes: 'meadow lake', solid: false, price: 3, max: 40, slots: 0.5, fx: { comfort: 0.8 }, aff: { grass: 1.3, bug: 1.4, fairy: 1.4, water: 1.2 }, tag: 'blooms' }],
    ['mushroom', 'Mushrooms', { variants: 'abc', biomes: 'forest cave', solid: false, price: 6, max: 30, slots: 0.5, fx: { comfort: 1 }, fit: { forest: 1.2, cave: 1.2 }, aff: { grass: 1.3, bug: 1.3, poison: 1.5, ghost: 1.3 }, tag: 'damp corner' }],
    ['grass-tuft', 'Tall grass', { solid: false, price: 2, max: 60, slots: 0.5, fx: { comfort: 0.25 }, fall: 0.95, aff: { grass: 1.3, bug: 1.3 }, art: A(20, 17), tag: 'cover' }],
    ['reed', 'Reeds', { variants: 'abc', biomes: 'lake meadow forest', on: 'wet', solid: false, price: 5, max: 30, slots: 0.5, fx: { comfort: 1.2 }, fit: { lake: 1.4 }, aff: { water: 1.8, ice: 1.3, _: 0.8 }, art: A(16, 24), tag: 'water edge' }],
    ['lily', 'Lily pad', { flat: true, variants: 'abc', biomes: 'lake meadow forest', on: 'water', solid: false, price: 6, max: 30, slots: 0.5, fx: { comfort: 1.4 }, fit: { lake: 1.4 }, aff: { water: 1.8, grass: 1.3, _: 0.8 }, tag: 'water garden' }],
    ['snowdrift', 'Snowdrift', { variants: 'abc', biomes: 'cold', solid: false, price: 6, max: 30, slots: 0.5, fx: { comfort: 1 }, aff: { ice: 1.6, water: 1.2, _: 0.8 }, art: A(24, 16), tag: 'cold play' }],
    ['bench', 'Bench', { rot: true, price: 15, max: 12, fx: { comfort: 2 }, fall: 0.8, rest: true, art: A(24, 24), tag: 'seat for visitors' }],
    ['lamp', 'Lamp post', { price: 14, max: 12, upkeep: { coins: 0.25 }, fx: { safety: 2, comfort: 0.6 }, fit: { cave: 1.3, forest: 1.1 }, art: A(24, 24), tag: 'light' }],
    ['sign', 'Signpost', { rot: true, price: 4, max: 6, fx: { comfort: 0.3 }, fall: 0.9, art: A(24, 24), tag: 'notice board' }],
    ['statue', 'Statue', { price: { coins: 90, rp: 4 }, rank: 3, slots: 2, max: 4, fx: { comfort: 5 }, fall: 0.5, art: A(24, 24), tag: 'a landmark visitors admire' }],

    // ---- terrain: fences, paths, ponds ----
    ['fence-post', 'Fence post', { cat: 'terrain', price: 3, max: 80, slots: 0.5, fx: { safety: 0.6 }, fall: 0.95, tag: 'fence' }],
    ['fence-rail', 'Fence rail', { cat: 'terrain', rot: true, price: 4, max: 80, slots: 0.5, fx: { safety: 0.8 }, fall: 0.95, tag: 'fence' }],
    ['fence-corner', 'Fence corner', { cat: 'terrain', rot: true, price: 4, max: 40, slots: 0.5, fx: { safety: 0.8 }, fall: 0.95, tag: 'fence' }],
    ['fence-gate', 'Fence gate', { cat: 'terrain', rot: true, solid: false, price: 8, max: 20, slots: 0.5, fx: { safety: 0.5 }, fall: 0.95, tag: 'fence gate (walk through)' }],
    ['path-dirt', 'Dirt path', { cat: 'terrain', flat: true, solid: false, price: 1, max: 120, slots: 0.5, fx: { comfort: 0.15 }, fall: 0.99, tag: 'path' }],
    ['path-stone', 'Stone path', { cat: 'terrain', flat: true, solid: false, price: 2, max: 120, slots: 0.5, fx: { comfort: 0.2 }, fall: 0.99, tag: 'path' }],
    ['path-wood', 'Wooden path', { cat: 'terrain', flat: true, biomes: 'meadow forest lake', solid: false, price: 3, max: 120, slots: 0.5, fx: { comfort: 0.2 }, fall: 0.99, fit: { lake: 1.3 }, tag: 'boardwalk' }],
    ['pond-small', 'Small pond', { cat: 'terrain', flat: true, size: [2, 2], biomes: 'meadow forest cave power cold', price: 45, rank: 2, slots: 2, max: 4, upkeep: { coins: 0.25 }, fx: { comfort: 4, care: 2 }, fall: 0.6, aff: { water: 1.8, grass: 1.2, bug: 1.1 }, art: A(32, 32), tag: 'fresh water' }],

    // ---- functional: they change the care, safety, comfort and space of the habitat ----
    ['feeder', 'Feeder', { cat: 'functional', price: { coins: 18, berries: 6 }, max: 6, upkeep: { berries: 0.25 }, fx: { care: 6 }, fall: 0.8, fit: { meadow: 1.2, forest: 1.2 }, aff: { flying: 1.3, normal: 1.2, bug: 1.2, grass: 1.2 }, art: A(24, 24), tag: 'berries for everyone' }],
    ['trough', 'Water trough', { cat: 'functional', price: 28, max: 6, upkeep: { coins: 0.25 }, fx: { care: 5 }, fall: 0.8, aff: { water: 1.4, grass: 1.2, normal: 1.1 }, art: A(24, 24), tag: 'fresh water' }],
    ['shelter', 'Shelter', { cat: 'functional', size: [2, 2], price: { coins: 60, rp: 2 }, rank: 2, slots: 2, max: 3, fx: { safety: 6, comfort: 2, space: 1 }, fall: 0.6, fit: { cave: 1.2 }, rest: true, art: A(24, 24), tag: 'a roof against the weather' }],
    ['nest', 'Nest', { cat: 'functional', flat: true, solid: false, price: { coins: 12, berries: 4 }, max: 8, fx: { comfort: 3, space: 0.5 }, fall: 0.75, aff: { flying: 1.4, normal: 1.3, bug: 1.2 }, rest: true, art: A(24, 24), tag: 'a soft place to sleep' }],
    ['toy-ball', 'Toy ball', { cat: 'functional', solid: false, price: 22, max: 6, fx: { comfort: 4 }, fall: 0.7, aff: { normal: 1.4, fighting: 1.3, electric: 1.3, fairy: 1.2 }, art: A(24, 24), tag: 'enrichment' }],
    ['seesaw', 'Seesaw', { cat: 'functional', size: [2, 1], rot: true, price: 38, rank: 2, slots: 2, max: 4, fx: { comfort: 5 }, fall: 0.65, aff: { normal: 1.3, fighting: 1.2, fairy: 1.2 }, art: A(24, 24), tag: 'enrichment' }],
    ['heater', 'Warm stone', { cat: 'functional', price: { coins: 50, rp: 2 }, rank: 2, max: 3, upkeep: { coins: 1 }, fx: { comfort: 6 }, fall: 0.7, fit: { cold: 1.5, cave: 0.8, lake: 0.5, forest: 0.3, power: 0.3, meadow: 0 }, aff: { ice: 1.8, water: 1.2, _: 0.7 }, art: A(24, 24), tag: 'warmth for cold climates' }],
    ['generator', 'Generator', { cat: 'functional', biomes: 'power cave meadow', price: { coins: 70, rp: 3 }, rank: 3, max: 2, upkeep: { coins: 1.5 }, fx: { comfort: 3, safety: 2, space: 1 }, fall: 0.6, fit: { power: 1.6, cave: 0.8, meadow: 0.3 }, aff: { electric: 1.8, steel: 1.4, _: 0.7 }, art: A(24, 24), tag: 'safe power' }]
  ];

  /** The catalog by id, every row completed with the defaults and normalised (price as an object, biomes as a list). */
  const ITEMS = {};
  const ORDER = [];
  for (const [id, name, o] of ROWS) {
    const it = Object.assign({}, DEFAULTS, o, { id, name });
    it.biomes = it.biomes.split(' ');
    it.price = typeof it.price === 'number' ? { coins: it.price } : Object.assign({ coins: 0 }, it.price);
    it.variants = it.variants ? it.variants.split('') : [];
    ITEMS[id] = it;
    ORDER.push(id);
  }

  /** Items made of several tiles of the same family look at their neighbours (see decor.js snap and decor-art.js). */
  const FENCES = ['fence-post', 'fence-rail', 'fence-corner', 'fence-gate'];
  const PATHS = ['path-dirt', 'path-stone', 'path-wood'];

  // The seeded scenery of a park (map.js) is editable too. Its kind comes from the biome's tile palette
  // (G.Tiles prop: 'tree' | 'crystal' | 'dead'); rocks and grass tufts have one kind each.
  const BASE_KIND = { tree: 'tree-oak', crystal: 'rock-crystal', dead: 'tree-dead', rock: 'rock-large', grass: 'grass-tuft' };

  /**
   * Decoration capacity: how many decoration SLOTS a park may use, by reputation rank 1..5 (an item costs `slots`).
   * The hard limit of objects in one park, whatever the rank, is MAX_OBJECTS (it also keeps the save small).
   */
  const CAPACITY = [50, 90, 140, 200, 280];
  const MAX_OBJECTS = 300;
  const MAX_REMOVED_BASE = 300;

  /** Most a habitat value can gain from decoration in total (so a park cannot be decorated to 100 for free). */
  const STAT_CAP = { comfort: 20, care: 20, safety: 20, space: 4 };
  /** Most the decorations may add to the daily upkeep: it stays modest even in a fully decorated park. */
  const UPKEEP_CAP = { coins: 5, berries: 2 };

  /** Refund when an object is removed: a fraction of everything it cost. */
  const REFUND = {
    placed: 0.5, // something bought in an earlier visit
    session: 1, // placed during this same edit session: free to take back
    base: 0.5 // scenery that came with the park
  };

  /** Rows of the editable map (tiles 1..W-2 x 1..H-2); the gate and the building plots are reserved by map.js. */
  const EDITABLE = { x0: 1, y0: 1 };

  /** One edit session takes at most this many steps (all of them can be undone or discarded); then Done, and carry on. */
  const UNDO_LIMIT = 1000;

  /** A preview of what an item does for the park shows these four values. */
  const STATS = ['comfort', 'care', 'safety', 'space'];
  const STAT_LABEL = { comfort: 'Comfort', care: 'Food and care', safety: 'Safety', space: 'Space' };

  return { ITEMS, ORDER, FENCES, PATHS, BASE_KIND, CAPACITY, MAX_OBJECTS, MAX_REMOVED_BASE, STAT_CAP, UPKEEP_CAP, REFUND, EDITABLE, UNDO_LIMIT, STATS, STAT_LABEL, DEFAULTS };
})();
