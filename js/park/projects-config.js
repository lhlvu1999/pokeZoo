/* ============ projects-config.js — Pokemon Park: the prestige projects of rank 5 (feature program F-R5, design 8.3 and 8.6) ============
 * Pure data (the rules are js/park/projects.js, the card is js/ui/park-projects-ui.js). "World Sanctuary" (rank 5) is the end of the ranks: the five
 * mythical trails are its content. These projects are its SINK: three long, multi-stage works paid in coins and research, for people who have
 * everything else. They are prestige only, never power: a finished stage pays half a reputation, a finished project one more and a trainer-card
 * title (trainer-config.js reads `facts.projects` and `facts.<id>`); nothing in the park gets stronger, and nothing in PokéSurvivor changes.
 *
 *   RANK      the reputation rank the projects open at
 *   PROJECTS  { id, name, title, text, stages: [{ coins, rp }] } (each stage is paid whole, in order; there is no refund and no timer)
 *   REWARD    what a finished stage and a finished project pay
 *
 * The prices are the park's late-game numbers: the whole set is TOTAL (coins and research), about what the ten parks cost to open, so it takes a
 * long time and never blocks anything. tests/park-decisions.test.cjs pins them.
 */
G.Park = G.Park || {};
G.Park.ProjectsConfig = (() => {
  const RANK = 5;
  const PROJECTS = [
    {
      id: "observatory",
      name: "World Observatory",
      title: "Star Observer",
      text: "A dome on the highest ground of the sanctuary, where the migrations of the whole world are counted at night.",
      stages: [
        { coins: 2500, rp: 120 },
        { coins: 4000, rp: 200 },
        { coins: 6000, rp: 320 },
      ],
    },
    {
      id: "archive",
      name: "The Living Archive",
      title: "Keeper of the Archive",
      text: "A library of field notes, songs and drawings of every Pokémon that has ever lived in your parks, written by the people who cared for them.",
      stages: [
        { coins: 1500, rp: 250 },
        { coins: 2500, rp: 400 },
        { coins: 3500, rp: 600 },
      ],
    },
    {
      id: "garden",
      name: "The Great Garden",
      title: "Garden Warden",
      text: "One garden that holds a piece of every biome of the world, tended by the whole sanctuary.",
      stages: [
        { coins: 4000, rp: 40 },
        { coins: 6500, rp: 60 },
        { coins: 9000, rp: 80 },
      ],
    },
  ];
  const BY_ID = Object.fromEntries(PROJECTS.map((x) => [x.id, x]));
  const MAX_STAGE = 3;
  const REWARD = { stage: { rep: 0.5 }, done: { rep: 1 } };
  const sum = (k) => PROJECTS.reduce((t, pr) => t + pr.stages.reduce((s, st) => s + st[k], 0), 0);
  const TOTAL = { coins: sum("coins"), rp: sum("rp") };

  return { RANK, PROJECTS, BY_ID, MAX_STAGE, REWARD, TOTAL };
})();
