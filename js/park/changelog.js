/* ============ changelog.js — Pokemon Park: what is new in the park (the "What's new" card of the Account popup) ============
 * The park's own news, newest first, in English (the park page is not translated yet). The main game's News button (js/data/changelog.js) only carries
 * what a Survivor player meets: the link, the titles and a few lines about the park. Every milestone of the park goes here, by date and section:
 *   new  what is new · chg  changes and tweaks · fix  bugs fixed
 * Add an entry (or lines to the newest one) with every change a park player can see; a server, database or cost change does not belong here.
 */
G.Park = G.Park || {};
G.Park.Changelog = [
  {
    d: "2026-12-01",
    title: "Pack leaders and nightfall",
    new: [
      "Publish my park (optional): in the Trainer card you can now publish a signed copy of your card and one park, once a day, so other trainers can visit you by typing your trainer id (xxxxx-xxxxx) in Look at a code: no code to paste. Nothing is published until you tick the box and press the button, you see what becomes public first, and Stop publishing deletes the copy at once. A visited park is read-only like any visit, can be hidden on your device, and can be reported with a fixed reason. It needs a signed-in account; without one, or when the server is resting, codes work as before.",
      "Your partner and the other residents now speak your language: all their lines, the bond moments and their little remarks about the weather and their type are in French, Italian, Portuguese and Chinese, each in the voice of its personality (curious, calm, energetic, shy, protective) and in the tone of how close you are. The speech bubbles wrap Chinese correctly.",
      "Signed trainer codes: the codes you share are now signed with a key that belongs to your account, and carry your trainer id (xxxxx-xxxxx), the same on every code you share. When you look at, keep or visit someone's signed code, its signature is checked first: a code that was changed after it was made is not shown at all. Older unsigned codes still read and are marked as unsigned. Nothing is sent anywhere; the key is kept with your park save.",
      "The legend trails, the catch help panel and the guide lines now speak French, Italian, Portuguese and Chinese too. The partner's own lines are still English.",
      "Visit: in the Trainer card, the code of another trainer's card or park now opens a read-only visit: the stage with the Pokémon they show, their plate, their numbers and, for a park, its buildings and mood. You can only look; nothing in your game changes and nothing is sent anywhere. Visit is also on every Trainer book entry.",
      "More translated: the evolution achievements (every requirement and how the park earns it) and the walk itself (its abilities, obstacles, hazards, weather, the controls strip, the objectives and the messages of the trail) now speak French, Italian, Portuguese and Chinese.",
      "The park speaks your language: French, Italian, Brazilian Portuguese, and simplified and traditional Chinese, the same choice as PokéSurvivor. Pick it in the new Language card of the Account popup. The whole interface and the first-hour screens are translated; the Pokédex lore, achievements, legend stories and the partner's dialogue are still English for now.",
      "Pack leaders on the trail: a Bisharp now walks at the head of two Pawniard, a Primeape with two Mankey, a Houndoom with two Houndour and a Fearow with two Spearow. The followers keep formation behind it and are never met on their own; the leader is the encounter, and the scene says \"Leads 2 Pawniard\". The pack's watching eyes cost the catch odds 4 points per follower (the odds list says so). Catching the leader or letting it get away scatters the pack. Knocking out three Bisharp now really is three pack leaders.",
      "Nightfall on the trail: a trip that leaves at dusk (18:00) or at night (20:00 to 06:00 by your clock) looks that way on the walk: a warm dusk tint or a dark blue night with a soft glow round the team, and the walk's top line says Night. It is the hour the trip LEFT at, so a saved walk looks the same when you come back. The cave has no day or night. Only the look changes: the wild Pokémon that come out at night were already tied to the clock.",
      "Faster first translation: the known words of a language are found without the multi-second pause the French, Italian, Portuguese and Chinese pages had the first time a text was translated.",
      "Recorded cries: put a recording named after the species number (for example 25.ogg, or .mp3) in assets/park/cries next to the art and run tools/make_park_manifest.js; the species is listed and plays its recording, every other species keeps its synthesized cry. No recording is shipped today.",
    ],
  },
  {
    d: "2026-11-30",
    title: "The first hour: what to do next",
    new: [
      "The Park popup has a Next up card: the first expedition, the first visitor request at your Welcome Center, supplies waiting from PokéSurvivor, the first companion, the first research upgrade (or the Lab that opens it) and your trainer card. Each line has the button that deals with it, goes away when it is done, and Hide tips turns the card off for good.",
      "The Account popup says how the PokéSurvivor loop works in one sentence (a run of 2 minutes or more while signed in; its supplies arrive here by themselves) and offers Claim now and Invite companion when they apply.",
      "World projects (reputation rank 5): three long works for coins and research, in three stages each (the World Observatory, the Living Archive, the Great Garden), in the Account popup. They are prestige only: half a reputation a stage and a trainer-card title for each finished project (and World Builder for all three).",
      "Rare leads (reputation rank 4): a switch above Start in the Expedition popup sends the team on a trail built around one rare Pokémon. Every rare slot of the trail is open and finding the rare one is the trip's objective, Rare lead. Finding it pays a little research and reputation and a clue, twice a day at most; not finding it costs nothing.",
      "Role mastery: a resident that practises in the Training Yard builds a record in its role: Apprentice at 3 sessions, Skilled at 8, Master at 20. A tier makes its ability cooldowns on a walk a little shorter (3, 6, 10%) and its park job a little better (5, 10, 15%), while it keeps that role. The Training Yard now has three levels (4 and 5 sessions a day, a bit more experience) bought with coins, research and rank.",
      "Park goals: three small goals every day and two every week (bring a team home, win a Pokémon, claim a request, share berries, gather, hatch, evolve, release), each with its bar and a Claim button in the Park popup, an alert in the bar and a one-tap line in Next up. Rewards are small (a few coins and research, half a reputation for a weekly goal); what you do not claim is simply replaced.",
      "Calendar events: on real dates (New Year, the spring egg festival, midsummer, the lantern nights, the winter berry feast) one extra goal appears on the card, once a year. The date comes from the web, so changing your device's date does not open one.",
      "Your first catch has a short step-through (look, win its trust, throw a ball) that you can skip, and the Research popup has a four-step guide to your first upgrade (rank 3, a Lab, 54 research, buy a tier 1 node).",
      "The PokéSurvivor menu now shows your park rank on the Sanctuary button and tells you when supplies from your runs are waiting in the park.",
      "Time away now pays up to 10 minutes of the park's day (it was 3 minutes), and the welcome-back says so. The park still earns only while the page is open, and nothing is ever punished.",
      "A new game points you to the Park popup once when the first profile closes, and the Next up card now sits at the top of it with First steps folded under it. The Account popup says research is spent in the Research Lab, and the Expedition popup says to press I (or tap Pocket) in the walk. The main walk objective is now called Haul.",
      "Your first walk shows a small FIRST WALK strip with the controls (move, interact, abilities, the Pocket, the haul and the gate, retreat). Tap it to hide it; it also hides itself after 45 seconds, and never comes back in that save.",
    ],
  },
  {
    d: "2026-11-23",
    title: "Walk: see what you gather",
    new: [
      "A pickup now floats \"+3 berries\" (or herbs, ore, wood, coins, Poké Balls, research) where it happens, and the gather prompt says what the site will give, Gatherer bonus included.",
      "The haul line of the objectives shows its count (4/6), a thin bar and a chip for each kind gathered.",
      "A Pocket button (key I) opens one panel with what the team carries in (berries, medicine, bait, tools, Poké Balls, the team energy and what slows it) and what it gathered this trip (every kind, clues, sightings, hidden items, sites), with the trail bonus, retreat and exhausted rules under it. Tap a berry, medicine or bait row to use it. Tapping the haul line opens the same panel.",
      "The log says once when the haul is big enough for the trail bonus.",
    ],
    chg: ["The row of supply chips at the bottom of the walk is gone: the Pocket holds them (the B, M and T keys work as before)."],
  },
  {
    d: "2026-11-23",
    title: "Buildings, land and evolution stories",
    new: [
      "Four more buildings: the Training Yard (limited practice sessions for the residents of a park), the Workshop (crafts cost 20% less), the Conservation Office (releases pay 25% more research, with a higher daily limit) and the Trade Station (one more visitor request and free reroll). Each has its own plot on the map.",
      "A new game starts with a Welcome Center, and the visitors' board is open from the first look.",
      "Every biome can hold five buildings at its largest size (Forest, Cave, Cold Reserve, Swamp and Desert get a sixth land slot at their last size step).",
      "The twelve evolutions that were marked \"not available yet\" now have a way: Feebas (a showcase on your trainer card), Finizen (a co-op run of PokéSurvivor), Bisharp (three knocked out), Meltan (a hoard of candy), Basculin (recoil moves), Nincada (room for its shell), Milcery (a spin at the Care Center), Karrablast (an exchange with a Bug-type friend), Stantler (agile moves), Kubfu (the two towers) and Inkay (a night at the Training Yard).",
      "Two new lessons with recoil, Double-Edge and Head Smash, and styles for Double Hit, Mimic and Taunt.",
    ],
    chg: ["A decoration that stood where a new building plot is reserved was taken away and paid back at half its price, once."],
  },
  {
    d: "2026-11-23",
    title: "Trainer card and park snapshot",
    new: [
      "A trainer card with your name, motto, an earned title and up to three Pokémon on show, reached from the Account popup.",
      "A code to share your card or a picture of any park, a picture file of it, a box to read other trainers' codes (it only shows them) and a book of up to eight kept cards. Nothing in a code is worth anything.",
    ],
  },
  {
    d: "2026-11-23",
    title: "Specialist staff, seasons and conservation spotlights",
    new: [
      "Specialist staff you can hire with your reputation rank, each with a small effect on the whole sanctuary and an upkeep.",
      "Calendar seasons with migrants that are easier to meet on expeditions, and a conservation spotlight each season that pays a reward and leaves lasting clues.",
    ],
  },
  {
    d: "2026-11-23",
    title: "Favourite partner and dialogue moments",
    new: [
      "Choose one favourite partner out of love, not power: four bond tiers that unlock small bounded bonuses, short lines for every personality in speech bubbles, a bond moment the first time a friendship reaches a new tier and animation variations.",
    ],
  },
  {
    d: "2026-11-23",
    title: "Legendary quests",
    new: ["Fifteen five-step stories that end with a legendary or mythical guardian choosing to stay: regional research, restoration objectives, clue fragments, a trust scene, a Guardian shrine and a protected home."],
  },
  {
    d: "2026-11-23",
    title: "Research Lab and research tree",
    new: ["The Research Lab and a tree of 19 small permanent bonuses in four branches, bought with research, shared by every park."],
  },
  {
    d: "2026-11-23",
    title: "Visitor requests and nicknames",
    new: ["Every park with a Welcome Center has a board of visitor requests with rewards and rerolls, and every resident can be given a nickname."],
  },
  {
    d: "2026-11-23",
    title: "Shiny encounters and the Survivor link",
    new: [
      "Shiny Pokémon on expeditions and in eggs, with the Shiny Sign that raises the rate with play.",
      "The link with PokéSurvivor: supplies from runs, companions from your collection, a weekly gift and titles, with the rule that nothing of the park ever applies inside a run.",
    ],
  },
  {
    d: "2026-11-23",
    title: "Nursery, ten biomes and sound",
    new: ["The Nursery and eggs with inherited traits, all ten biomes with bigger wild pools, sound and music for the park and the expeditions."],
  },
  {
    d: "2026-11-03",
    title: "The first park",
    new: ["The Pokémon Park prototype: a sanctuary you repair and expand, residents with jobs, real-time expeditions with catches, evolution, a Pokédex and an edit mode for decoration."],
  },
];
