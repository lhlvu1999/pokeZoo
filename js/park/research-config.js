/* ============ research-config.js — Pokemon Park: every number and table of the Research Lab and the research tree ============
 * Pure data (rules: js/park/research.js; screens: js/ui/park-research-ui.js). Design doc, sections 3.3 and 8.4.
 *
 *   LAB        the building: rank, price, upkeep, level table (the deepest tier of the tree each level opens, the upgrade prices)
 *   BRANCHES   the four themes of 8.4 (habitat science, field research, care and medicine, park operations)
 *   KEYS       the effect keys: how a key combines (add / mul), its neutral value and the bounds of its TOTAL; every key is read by
 *              ONE accessor, Research.effect(p, key), at a few well-chosen places of the existing rules (a scan test lists them)
 *   NODES      the tree: id, branch, tier 1..3, name, text, prerequisites, price { rp, coins } and the one effect it buys
 *   RESEARCH   (below) the repair of a save: a node whose prerequisites are missing is dropped and its research given back once
 *
 * Every effect is SMALL, PERMANENT and bounded; with nothing bought every number of the park is exactly what it was before the tree
 * existed (the accessor returns the neutral value and every hook leaves the plain number alone). Research is shared by every park
 * (it is stored once in the park save); only the LEVEL of the Lab is per park, and the best Lab of the account decides how deep the
 * tree can be bought. Nothing is refundable and nothing is ever paid for with real money.
 */
G.Park = G.Park || {};
G.Park.ResearchConfig = (() => {
  /**
   * The Research Lab building. One per park (like every building), one land slot, from reputation rank `rank`. Level 1 is the building
   * itself and opens the tier-1 nodes; each upgrade (coins AND research, and a rank) opens the next tier.
   *   tier    the deepest tier of the tree the account can buy while its best Lab is at this level
   *   upkeep  coins a day this level costs (habitats.js asks for it instead of the building's flat value)
   *   up      the price of REACHING this level: { rank, coins, rp }
   */
  const LAB = {
    id: "research_lab",
    rank: 3,
    cost: 240,
    upkeep: 1,
    MAX_LEVEL: 3,
    levels: [
      null,
      { tier: 1, upkeep: 1 },
      { tier: 2, upkeep: 1.5, up: { rank: 3, coins: 200, rp: 15 } },
      { tier: 3, upkeep: 2, up: { rank: 4, coins: 420, rp: 35 } },
    ],
  };

  const BRANCHES = [
    {
      id: "habitat",
      name: "Habitat science",
      icon: "research-habitat",
      text: "Capacity, comfort, climate control and mixed-species compatibility.",
    },
    {
      id: "field",
      name: "Field research",
      icon: "research-field",
      text: "Route information, rare spawn clues, tracking and safer travel.",
    },
    {
      id: "care",
      name: "Care and medicine",
      icon: "research-care",
      text: "Recovery, status treatment, nursery support and happiness.",
    },
    {
      id: "ops",
      name: "Park operations",
      icon: "research-ops",
      text: "Visitor flow, construction, storage, staff efficiency and energy.",
    },
  ];

  /**
   * The effect keys. `kind` 'add' sums the values of the bought nodes on top of 0, 'mul' multiplies them on top of 1; the accessor
   * clamps the TOTAL into [min, max]. `where` names the rule that reads it (the scan test checks the key is really read there).
   */
  const KEYS = {
    space: { kind: "add", min: 0, max: 1, unit: "space", where: "habitats.js health (capacity)" },
    guests: { kind: "add", min: 0, max: 1, unit: "places", where: "habitats.js guests" },
    comfortDecor: { kind: "add", min: 0, max: 2, unit: "comfort", where: "habitats.js health (comfort from decoration)" },
    weatherCut: { kind: "add", min: 0, max: 0.5, unit: "share", where: "habitats.js health (weather penalties)" },
    mapReveal: { kind: "add", min: 0, max: 0.1, unit: "share of the map", where: "explore-host.js input (rules.field.reveal)" },
    spotRange: { kind: "add", min: 0, max: 1, unit: "tiles", where: "explore-host.js input (rules.field.spot)" },
    rareTier: { kind: "mul", min: 1, max: 1.15, unit: "x weight", where: "wild.js select (the rare tier's draw weight)" },
    ambush: { kind: "add", min: 0, max: 1, unit: "energy", where: "explore-host.js input (rules.field.ambush)" },
    shinySight: { kind: "mul", min: 1, max: 2, unit: "x points", where: "expedition.js finish (Shiny.afterTrip sightMul)" },
    stamina: { kind: "add", min: 0, max: 0.25, unit: "stamina a day", where: "park.js tick (rest at home)" },
    medicine: { kind: "add", min: 0, max: 3, unit: "stamina", where: "bag.js canUseMedicine" },
    hatch: { kind: "mul", min: 1, max: 1.1, unit: "x speed", where: "nursery.js tickPark (hatch speed)" },
    happy: { kind: "add", min: 0, max: 3, unit: "happiness", where: "park.js tick (happiness settles)" },
    jobCoins: { kind: "mul", min: 1, max: 1.1, unit: "x coins", where: "habitats.js advance (visitor tips of park jobs)" },
    build: { kind: "mul", min: 0.9, max: 1, unit: "x price", where: "habitats.js canBuild, park.js sizeInfo (building and expansion prices)" },
    storage: { kind: "add", min: 0, max: 6, unit: "slots", where: "storage.js capacity" },
    reward: { kind: "mul", min: 1, max: 1.1, unit: "x coins", where: "requests.js claim (the coins of a request reward)" },
    upkeep: { kind: "mul", min: 0.9, max: 1, unit: "x upkeep", where: "habitats.js upkeepOf" },
  };

  /**
   * The tree. `req` lists the nodes that must be bought first (all of them; they sit in the same branch and one tier lower or equal);
   * `price` = { rp, coins } (the base price rises with the tier: 6, 12, 24; the game multiplies it by RP_MUL below); `fx` = { key: value } (one key each). `tier` also needs a Lab level
   * (LAB.levels[n].tier >= tier). `short` is the short effect line of the card.
   */
  const NODES = [
    // ---- Habitat science ----
    {
      id: "hab_space",
      branch: "habitat",
      tier: 1,
      name: "Space planning",
      text: "Better layouts: every park holds one more space.",
      short: "+1 space in every park",
      req: [],
      price: { rp: 6, coins: 0 },
      fx: { space: 1 },
    },
    {
      id: "hab_comfort",
      branch: "habitat",
      tier: 2,
      name: "Habitat enrichment",
      text: "A park with decoration is a little cozier: +2 comfort in every park that has comfort decoration placed.",
      short: "+2 comfort from decoration",
      req: ["hab_space"],
      price: { rp: 12, coins: 60 },
      fx: { comfortDecor: 2 },
    },
    {
      id: "hab_mixed",
      branch: "habitat",
      tier: 2,
      name: "Mixed-species compatibility",
      text: "Neighbours get along: every park accepts one more guest that prefers another habitat.",
      short: "+1 guest place in every park",
      req: ["hab_space"],
      price: { rp: 12, coins: 60 },
      fx: { guests: 1 },
    },
    {
      id: "hab_climate",
      branch: "habitat",
      tier: 3,
      name: "Climate control",
      text: "Shelters and ventilation: the comfort penalty of bad weather is halved in every park.",
      short: "Weather penalties halved",
      req: ["hab_comfort", "hab_mixed"],
      price: { rp: 24, coins: 200 },
      fx: { weatherCut: 0.5 },
    },
    // ---- Field research ----
    {
      id: "fld_route",
      branch: "field",
      tier: 1,
      name: "Route information",
      text: "Survey maps: a walk starts with the 10% of the map around the gate already on the minimap.",
      short: "Walks start with 10% of the map revealed",
      req: [],
      price: { rp: 6, coins: 0 },
      fx: { mapReveal: 0.1 },
    },
    {
      id: "fld_spot",
      branch: "field",
      tier: 1,
      name: "Scout training",
      text: "The Scout's Spot ability reaches one tile farther.",
      short: "Scout Spot range +1 tile",
      req: [],
      price: { rp: 6, coins: 0 },
      fx: { spotRange: 1 },
    },
    {
      id: "fld_clues",
      branch: "field",
      tier: 2,
      name: "Rare-spawn clues",
      text: "Field notes point to shy species: the rare tier is drawn 15% more often on a walk (its weight x1.15; the other tiers are unchanged).",
      short: "Rare tier +15% draw weight",
      req: ["fld_route"],
      price: { rp: 12, coins: 80 },
      fx: { rareTier: 1.15 },
    },
    {
      id: "fld_safety",
      branch: "field",
      tier: 2,
      name: "Safer travel",
      text: "Scouts mark the dangerous ground: an ambush costs 1 energy less.",
      short: "Ambush damage -1 energy",
      req: ["fld_spot"],
      price: { rp: 12, coins: 80 },
      fx: { ambush: 1 },
    },
    {
      id: "fld_tracking",
      branch: "field",
      tier: 3,
      name: "Tracking",
      text: "Careful records: each new sighting counts double for the Shiny Sign (the daily cap stays).",
      short: "Sightings count double for the Shiny Sign",
      req: ["fld_clues"],
      price: { rp: 24, coins: 200 },
      fx: { shinySight: 2 },
    },
    // ---- Care and medicine ----
    {
      id: "care_rest",
      branch: "care",
      tier: 1,
      name: "Recovery wing",
      text: "Quiet corners: every resident at home recovers 0.25 more stamina per park day.",
      short: "+0.25 stamina per park day at home",
      req: [],
      price: { rp: 6, coins: 0 },
      fx: { stamina: 0.25 },
    },
    {
      id: "care_medic",
      branch: "care",
      tier: 1,
      name: "Status treatment",
      text: "Better remedies: medicine restores 2 more stamina.",
      short: "Medicine +2 stamina",
      req: [],
      price: { rp: 6, coins: 0 },
      fx: { medicine: 2 },
    },
    {
      id: "care_medic2",
      branch: "care",
      tier: 2,
      name: "Advanced treatment",
      text: "A full pharmacy: medicine restores 1 more stamina (3 more in all with Status treatment).",
      short: "Medicine +1 stamina",
      req: ["care_medic"],
      price: { rp: 12, coins: 60 },
      fx: { medicine: 1 },
    },
    {
      id: "care_nursery",
      branch: "care",
      tier: 2,
      name: "Nursery support",
      text: "Warm lamps and patient hands: eggs develop 10% faster (it matters in a park with a Nursery).",
      short: "Eggs hatch 10% faster",
      req: ["care_rest"],
      price: { rp: 12, coins: 80 },
      fx: { hatch: 1.1 },
    },
    {
      id: "care_happy",
      branch: "care",
      tier: 3,
      name: "Wellness program",
      text: "Residents settle 3 points happier than their park's health alone would make them (never above 100).",
      short: "Happiness settles +3 higher",
      req: ["care_nursery", "care_medic2"],
      price: { rp: 24, coins: 200 },
      fx: { happy: 3 },
    },
    // ---- Park operations ----
    {
      id: "ops_flow",
      branch: "ops",
      tier: 1,
      name: "Visitor flow",
      text: "Signs and paths: the coins each park earns every park day (visitor tips and the park jobs of its residents) are 10% higher.",
      short: "+10% coins from park income and jobs",
      req: [],
      price: { rp: 6, coins: 0 },
      fx: { jobCoins: 1.1 },
    },
    {
      id: "ops_build",
      branch: "ops",
      tier: 2,
      name: "Construction crew",
      text: "Buying in bulk: buildings and park expansions cost 10% less (upgrades are unchanged).",
      short: "Buildings and expansions -10%",
      req: ["ops_flow"],
      price: { rp: 12, coins: 80 },
      fx: { build: 0.9 },
    },
    {
      id: "ops_storage",
      branch: "ops",
      tier: 2,
      name: "Storage logistics",
      text: "Shelving for the box: Storage holds 6 more Pokémon.",
      short: "+6 Storage slots",
      req: ["ops_flow"],
      price: { rp: 12, coins: 60 },
      fx: { storage: 6 },
    },
    {
      id: "ops_staff",
      branch: "ops",
      tier: 3,
      name: "Staff efficiency",
      text: "Well-run visits: the coins of a visitor request reward are 10% higher.",
      short: "Request reward coins +10%",
      req: ["ops_build"],
      price: { rp: 24, coins: 200 },
      fx: { reward: 1.1 },
    },
    {
      id: "ops_energy",
      branch: "ops",
      tier: 3,
      name: "Energy savings",
      text: "Efficient lamps and pumps: the daily upkeep of every park is 10% lower.",
      short: "Park upkeep -10%",
      req: ["ops_storage"],
      price: { rp: 24, coins: 200 },
      fx: { upkeep: 0.9 },
    },
  ];

  /**
   * The research PRICE SCALE. The base prices written above (6 / 12 / 24 a node, 15 and 35 for the Lab's levels) are the shape of
   * the tree; every research price is multiplied by RP_MUL, so the pace is one number. With the careful, modest player of the
   * dev simulator (about 65 research an hour, measured by the simulator of Dev mode: design doc 8.4) x9 means: the first tier-1 node in under an hour,
   * tier 1 in about 5 hours, the whole tree and both Lab upgrades in about 42 hours (about 96 for a slow player). x5 would be about
   * 22 hours. Set 1 to get the unscaled tree back (tests read the scale, so they follow). Coins are not scaled.
   */
  const RP_MUL = 9;
  for (const n of NODES) n.price.rp *= RP_MUL;
  for (const l of LAB.levels) if (l && l.up) l.up.rp *= RP_MUL;

  const BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]));
  const MAX_TIER = 3;
  /** The research of the whole tree and the coins it asks (the dev self-check and the docs show them). */
  const TOTAL = {
    rp: NODES.reduce((t, n) => t + n.price.rp, 0),
    coins: NODES.reduce((t, n) => t + n.price.coins, 0),
  };

  return { LAB, BRANCHES, KEYS, NODES, BY_ID, MAX_TIER, TOTAL, RP_MUL };
})();
