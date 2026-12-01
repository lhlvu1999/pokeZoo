/* ============ trainer-config.js — Pokemon Park: the trainer card and the park snapshot (design doc 16.2) ============
 * Data only. The rules are in trainer.js and the screens in js/ui/park-trainer-ui.js.
 *
 *   LIMITS   the length of every text and list of a card, a snapshot, the Trainer book and a share code. Anything a pasted code
 *            carries beyond them is dropped by the decoder, so a stranger's code can never grow the save or the screen.
 *   TITLES   one title is shown under the trainer's name. Each is earned by one number of the save ({ id, name, need: [fact, n], text });
 *            "newcomer" is always there. A title is a decoration: it pays nothing and unlocks nothing.
 *
 * Nothing in a share code is worth anything: it carries no coins, items, Pokémon or rewards, a code that is imported changes no number
 * of the game, and nothing in it reaches PokéSurvivor (the link of js/link keeps its own rules).
 */
G.Park = G.Park || {};
G.Park.TrainerConfig = (() => {
  const LIMITS = {
    name: 16, // the trainer's name (the same letters a nickname accepts)
    motto: 40, // one short line under it
    showcase: 3, // Pokémon the trainer picks to show on the card
    featured: 6, // residents a park snapshot shows
    buildings: 12,
    decorTop: 5, // the most placed kinds of decoration a snapshot lists
    book: 8, // cards and snapshots kept in the Trainer book
    code: 3400, // characters of a share code (a PPK1 code is about 1,500 at most; a signed PPK2 one adds about 190)
    level: 100,
  };

  /** The facts of a save the titles read (trainer.js facts()). */
  const FACTS = ["owned", "expeditions", "hatched", "released", "legends", "shiny", "parks", "research", "projects", "observatory", "archive", "garden"];

  const TITLES = [
    { id: "newcomer", name: "Newcomer", need: ["owned", 0], text: "Everyone starts here." },
    { id: "collector", name: "Collector", need: ["owned", 25], text: "25 species live in your parks." },
    { id: "curator", name: "Curator", need: ["owned", 100], text: "100 species live in your parks." },
    { id: "archivist", name: "Archivist", need: ["owned", 300], text: "300 species live in your parks." },
    { id: "ranger", name: "Trail Ranger", need: ["expeditions", 10], text: "10 expeditions finished." },
    { id: "egg_keeper", name: "Egg Keeper", need: ["hatched", 10], text: "10 eggs hatched in your Nurseries." },
    { id: "conservationist", name: "Conservationist", need: ["released", 10], text: "10 Pokémon released back to the wild." },
    { id: "scholar", name: "Field Scholar", need: ["research", 12], text: "12 research nodes learned." },
    { id: "shiny_spotter", name: "Shiny Spotter", need: ["shiny", 1], text: "A shiny found in the park." },
    { id: "builder", name: "Sanctuary Builder", need: ["parks", 3], text: "Three parks open." },
    { id: "legend_keeper", name: "Legend Keeper", need: ["legends", 1], text: "One legend trail finished." },
    // The prestige projects of rank 5 (projects-config.js): a title for each finished project and one for all three.
    { id: "star_observer", name: "Star Observer", need: ["observatory", 3], text: "The World Observatory is finished." },
    { id: "archive_keeper", name: "Keeper of the Archive", need: ["archive", 3], text: "The Living Archive is finished." },
    { id: "garden_warden", name: "Garden Warden", need: ["garden", 3], text: "The Great Garden is finished." },
    { id: "world_builder", name: "World Builder", need: ["projects", 3], text: "All three world projects are finished." },
  ];
  const TITLE_BY_ID = {};
  for (const t of TITLES) TITLE_BY_ID[t.id] = t;

  /**
   * PUBLISHED PARKS (tier 2, docs/park-social-mvp.md): the defaults Bruce can change. The server side of every number is in firestore.rules (the rule
   * is slightly looser than the client so a clock that is a little off never refuses an honest write).
   *   enabled      false hides every publish and remote-visit control (a rebuild); the faster switch is `parkOpen()` in firestore.rules (a rules deploy)
   *   cooldownMs   one publish per account and trainer id in this time (rules: 20 hours)
   *   cacheMs      a visited trainer is kept on the device this long: a visit costs one read a day (offline, an older copy is still shown)
   *   cacheMax     trainers kept in that cache
   *   docChars     the most characters of the two codes in one published document (the two limits of a code, 3400 each)
   *   mutedMax     trainer ids a device can hide
   *   reportsPerDay  reports one device sends a day (the rules keep one per trainer per account)
   *   reasons      the fixed list of report reasons (no free text)
   */
  const PUBLISH = {
    enabled: true,
    project: "pokesurvivor-free",
    cooldownMs: 22 * 3600 * 1000,
    cacheMs: 24 * 3600 * 1000,
    cacheMax: 8,
    docChars: 6800,
    mutedMax: 50,
    reportsPerDay: 3,
    reasons: ["offensive", "impersonation", "spam", "other"],
  };

  return { LIMITS, FACTS, TITLES, TITLE_BY_ID, PUBLISH, PREFIX: "PPK1", PREFIX2: "PPK2", VERSION: 1 };
})();
