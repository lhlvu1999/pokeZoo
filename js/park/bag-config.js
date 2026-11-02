/* ============ bag-config.js — Pokemon Park: every number and table of the Bag ============
 * Pure data, so balancing supplies, materials and conversion never means touching rules (rules: bag.js).
 * The Bag (design doc 8.1 and 10.4) manages what the park owns:
 *
 *   MATERIALS   herbs, ore, wood: gathered at the resource sites of an expedition. They are STOCKED (before the Bag they
 *               were sold at the gate on the spot). They feed the supply recipes and can be converted into coins.
 *   SUPPLIES    medicine, bait, tools: crafted at the Workshop from materials and berries, packed for a trip on top of
 *               the free field kit (Expedition.FIELD_KIT), spent when the walk uses them. Medicine also works at home.
 *   MEDICINE    the park-side rule of medicine on a resident (the walk's own rule: js/explore/supplies.js)
 *   CONVERT     what a material is worth in coins, and the reserve kept for the recipes
 *   POCKETS     the tabs of the Bag popup
 *
 * Balls, berries and evolution items keep their own tables (balls.js, economy.js, evolution-config.js): the Bag only
 * reads them. Nothing here ever makes a ball or an evolution item convertible.
 */
G.Park = G.Park || {};
G.Park.BagConfig = (() => {
  /**
   * Materials. `cap` is the most the park holds of each (what a trip brings beyond it is sold at the gate, at `rate`,
   * so nothing is wasted); `rate` is the coins one unit converts into; `icon` is the pack icon id (res-*).
   */
  const MATERIALS = {
    herbs: {
      name: "Herbs",
      icon: "res-herbs",
      fb: "sprout", // the code-drawn icon shown until the picture of `icon` is delivered
      cap: 99,
      rate: 2,
      text: "Fresh herbs. Brewed into Medicine and Bait.",
      where: "Gathered at herb patches and forest sites on expeditions.",
    },
    ore: {
      name: "Ore",
      icon: "res-ore",
      fb: "shiny",
      cap: 99,
      rate: 3,
      text: "Raw ore. Forged into Tools.",
      where: "Mined at ore veins on expeditions (most of it in caves).",
    },
    wood: {
      name: "Wood",
      icon: "res-wood",
      fb: "star",
      cap: 99,
      rate: 1,
      text: "Timber. Cut into Tools.",
      where: "Cut at timber piles on expeditions.",
    },
  };

  /**
   * Supplies. Per kind:
   *   cap       the most the park holds
   *   packMax   the most of it added to a trip's pack on top of the free field kit (the Bag and Expedition steppers)
   *   recipe    Workshop recipe: material and berry costs plus `gives` (units per craft) and optional coins
   *   icon      pack icon id (res-*)
   *   walk      what it does on the trail (the real-time walk's own rule, in words)
   *   home      what it does at home (the park-side rule: see MEDICINE), or ''
   */
  const SUPPLIES = {
    medicine: {
      name: "Medicine",
      icon: "res-medicine",
      fb: "heart",
      cap: 20,
      packMax: 3,
      recipe: { herbs: 3, berries: 2, gives: 1 },
      walk: "On the trail: cures everyone's status and gives +8 energy.",
      home: "At home: restores 5 stamina to one resident and ends Tired.",
    },
    bait: {
      name: "Bait",
      icon: "res-bait",
      fb: "berry",
      cap: 20,
      packMax: 3,
      recipe: { berries: 2, herbs: 1, gives: 2 },
      walk: "On the trail: lures calm and curious Pokémon.",
      home: "",
    },
    tools: {
      name: "Tools",
      icon: "res-tool",
      fb: "gear",
      cap: 20,
      packMax: 3,
      recipe: { wood: 2, ore: 1, gives: 1 },
      walk: "On the trail: opens a soft obstacle without the right type.",
      home: "",
    },
  };

  /**
   * Medicine on a resident at home. Statuses (burn, poison, slow, soaked) only exist during a walk and are never saved;
   * "Tired" follows stamina (the walk calls a member Tired under Explore.Config.STAMINA.tiredBelow), so at home medicine
   * restores `stamina` and that ends Tired. It is refused for a resident that misses less than `minMissing` stamina
   * (nobody needs medicine then, as on the trail) and for one that is out on an expedition.
   */
  const MEDICINE = { stamina: 5, minMissing: 2, statuses: ["tired"] };

  /**
   * Converting materials into coins. Only materials convert: balls, evolution items and supplies never do.
   * `reserveRecipes`: the Bag keeps, of each material, what one craft of every supply recipe that uses it needs
   * (a hint explains it), so converting can never leave the Workshop short.
   */
  const CONVERT = { reserveRecipes: true };

  /** The tabs of the Bag popup, in order. */
  const POCKETS = [
    { id: "balls", label: "Balls" },
    { id: "food", label: "Food" },
    { id: "items", label: "Evolution items" },
    { id: "supplies", label: "Supplies" },
    { id: "materials", label: "Materials" },
  ];

  return { MATERIALS, SUPPLIES, MEDICINE, CONVERT, POCKETS };
})();
