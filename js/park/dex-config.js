/* ============ dex-config.js — Pokemon Park: every table and number of the Pokédex ============
 * Pure data (rules: js/park/dex.js, screens: js/ui/park-dex-ui.js), so balancing the Pokédex never means touching rules.
 *
 *   GENERATIONS  the nine generations of G.DEX (gen 1..9) with their region names
 *   MILESTONES   the research meter of each species: what to do, and the small one-time reward of each step
 *   SORTS        the orders of the grid
 *   GRID         the layout of the virtual grid and its memory budget
 *
 * Discovery states of a species (design doc 9.4 "The Pokédex"):
 *   unknown  never met: the grid shows its number, a silhouette and (when the data allows one) a hint
 *   seen     sighted on an expedition or as a sighting: name, types, habitats, rarity and where it was seen
 *   owned    welcomed to a park at least once: the full entry. A species STAYS owned after it is released or after it
 *            evolves (evolving marks the new form owned and keeps the old form discovered).
 */
G.Park = G.Park || {};
G.Park.DexConfig = (() => {
  const GENERATIONS = [
    [1, "Kanto"],
    [2, "Johto"],
    [3, "Hoenn"],
    [4, "Sinnoh"],
    [5, "Unova"],
    [6, "Kalos"],
    [7, "Alola"],
    [8, "Galar"],
    [9, "Paldea"],
  ].map(([gen, name]) => ({ gen, name }));

  /**
   * The per-species research meter. Each step pays ONCE per species, the first time it is met (never again, even if the
   * Pokémon is released or the step is met a second time), in research (rp) and reputation (rep):
   *   seen      the species is discovered (seen or owned)
   *   caught    a Pokémon of it has lived in a park
   *   friend    one of them reached friendship `at` (the best bond of the species is remembered, so a release keeps it)
   *   evolved   one of them evolved (only species that HAVE an evolution have this step)
   *   ko        one was knocked out in the wild (the park remembers it in `ko`)
   *   released  one was released into the wild
 *   hatched   one hatched from an egg (only species an egg can hatch as have this step: the first stage of a breedable line)
 *   shiny     a shiny one was caught or hatched in a park (only species that can be shiny have this step: shiny sheets, not legendary)
 *   guardian  its legend trail was finished and it moved in as a guardian (only the guardian species of the trails have this step)
   * At most 17 research and 1.75 reputation per species: a long-term goal, small enough that no step is a shortcut.
   */
  const MILESTONES = [
    { id: "seen", text: "Spot it in the wild", rp: 1, rep: 0 },
    { id: "caught", text: "Welcome one to a park", rp: 2, rep: 0 },
    {
      id: "friend",
      text: "Befriend one (friendship 70 or more)",
      at: 70,
      rp: 3,
      rep: 0.5,
    },
    { id: "evolved", text: "Evolve one", needs: "evolution", rp: 3, rep: 0.5 },
    { id: "ko", text: "Knock one out on an expedition", rp: 1, rep: 0 },
    { id: "released", text: "Release one into the wild", rp: 2, rep: 0 },
    { id: "hatched", text: "Hatch one from an egg", needs: "egg", rp: 2, rep: 0.25 },
    { id: "shiny", text: "Catch or hatch a shiny one", needs: "shiny", rp: 3, rep: 0.5 },
    // Only the guardian species of the legend trails have this step (legends.js): once, when the guardian moves in.
    { id: "guardian", text: "Win its trust and welcome it as a guardian", needs: "legend", rp: 6, rep: 0 },
  ];

  const SORTS = [
    { id: "num", label: "Number" },
    { id: "name", label: "Name" },
    { id: "rarity", label: "Rarity" },
    { id: "recent", label: "Recently found" },
  ];

  /** Where a species was first seen: a region id of biomes.js, or the park the game started with. */
  const WHERE_PARK = "park";

  /**
   * The virtual grid: only the rows in view (plus bufferRows above and below) exist, so the page never holds more than
   * `maxCanvases` sprite canvases whatever the screen size (the dialog is at most about 680 x 860 px: 7 columns x 9 rows
   * at the worst). Sprites of the visible cells are fetched `batch` at a time through the shared loader (G.Sprites.sheet:
   * ONE Idle sheet per species, kept under its own LRU limit), never the whole roster at once.
   *   minCell     narrowest cell (px): the column count follows the width
   *   cellH       height of a cell (px); also a comfortable touch target
   *   still       side of the sprite canvas (px)
   */
  const GRID = {
    minCell: 88,
    cellH: 124,
    bufferRows: 1,
    maxCanvases: 96,
    batch: 8,
    still: 80,
    stillTimeout: 4000,
  };

  return { GENERATIONS, MILESTONES, SORTS, WHERE_PARK, GRID };
})();
