# Pokemon Park: Sanctuary Builder

_Game Concept & MVP Design Document_

> **VISION - The player fantasy**
>
> Build a living Pokemon sanctuary, raise a trusted expedition team, discover new species, and give every Pokemon a meaningful place in the park.

| **DOCUMENT**      | Game Design Document                                        |
| ----------------- | ----------------------------------------------------------- |
| **VERSION**       | 0.1 - Concept Definition                                    |
| **PLATFORM**      | Web, desktop-first                                          |
| **PRIMARY GENRE** | Cozy park management + creature collection + expedition RPG |
| **PREPARED**      | October 2026                                                |

> **IP notice:** Fan-made concept. Pokemon and related characters are third-party intellectual property. A public or commercial release requires appropriate authorization or replacement with original IP.

## Executive Brief

### A park that turns collecting into a living world

Pokemon Park is a web game where the player restores and expands a sanctuary. The park funds exploration; exploration brings home new Pokemon; and every resident can contribute through habitats, park jobs, research, breeding, or expedition teams. The experience combines cozy management with lightweight strategy and long-term collection.

> **PLAYER PROMISE - Core differentiation**
>
> A caught Pokemon does not disappear into storage. It becomes a resident, teammate, helper, parent, research subject, visitor attraction, or conservation release.

### Experience at a glance

| **Dimension**             | **Recommended direction**                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| **Player role**           | Owner and caretaker of a growing Pokemon sanctuary.                                         |
| **Primary goal**          | Build a healthy park, discover species, and complete regional research.                     |
| **Session length**        | 5-15 minutes for care and management; 10-25 minutes for an expedition.                      |
| **Long-term progression** | Park reputation, new biomes, stronger teams, breeding, evolution, and regional collections. |
| **Emotional tone**        | Warm, exploratory, nostalgic, and respectful toward Pokemon.                                |
| **Launch format**         | Single-player web game with persistent save data; social features can follow later.         |

### Recommended product decisions

- **Sanctuary, not zoo** - Frame the park around care, research, and conservation rather than ownership alone.
- **Team of three** - Use three expedition members in the MVP. It is easier to read, balance, and build than a full six-Pokemon party.
- **Multiple catch paths** - Battle is useful, but food, observation, rescue, weather, friendship, and habitat readiness also matter.
- **Data-driven content** - Species, skills, habitats, encounters, and evolution rules live in structured data, not hard-coded game logic.

## 1. Product Vision & Design Pillars

### 1.1 Player fantasy

The player is not only a collector. They are a sanctuary owner responsible for building habitats, caring for residents, training expedition partners, supporting research, and expanding the park without harming Pokemon well-being.

The ideal feeling is: "This is my park, these are my partners, and every new discovery changes how the sanctuary grows."

### 1.2 Target audience

- Pokemon fans who enjoy collecting, evolution families, regional nostalgia, and team building.

- Players who like cozy management games, light simulation, idle progress, and visual customization.

- Players who want meaningful decisions without highly competitive or mechanically demanding combat.

- Web players looking for short daily sessions with deeper long-term goals.

### 1.3 Four design pillars

1. **A living sanctuary** - Pokemon visibly inhabit spaces, use facilities, interact, rest, and contribute to daily park life.
2. **Meaningful collection** - Every species and duplicate has a use through roles, research, breeding, teams, or conservation.
3. **Bonds over raw power** - Friendship, personality, and team composition matter alongside level and type advantage.
4. **Discovery with choice** - Expeditions reward preparation, route choices, observation, and peaceful solutions as well as battle.

### 1.4 Non-negotiable design principles

- Caring for Pokemon must be mechanically valuable, not only decorative.

- Players must be able to keep unevolved forms they love without being punished.

- Rare encounters should feel earned, not controlled only by low-probability gambling.

- Returning after a break should feel welcoming; the park should not collapse because the player was offline.

- The MVP should make a small number of species feel alive before expanding toward the full asset library.

## 2. Core Game Loop

1. **Care for the park** - Collect output, solve habitat needs, assign helpers, and respond to visitor requests.
2. **Earn resources** - Generate coins, research points, food, medicine, and expedition supplies.
3. **Prepare a team** - Choose three Pokemon, equipment, route goals, and a recovery plan.
4. **Explore a region** - Walk a generated map in real time, gather materials, and discover wild Pokemon.
5. **Catch or rescue** - Use battle, food, observation, rescue, or special conditions to gain trust.
6. **Expand the sanctuary** - Build the right habitat, add the new resident, unlock research, and repeat.

### 2.1 Three progression layers

| **Layer**     | **What progresses**                                                                 | **Why the player cares**                         |
| ------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------ |
| **Session**   | Current park tasks, supplies, fatigue, and the selected expedition route.           | Immediate decisions and satisfying completion.   |
| **Mid-term**  | Habitat upgrades, team levels, friendship, nursery projects, and reputation.        | Visible growth over several play sessions.       |
| **Long-term** | Regional research, rare species, complete evolution families, and legendary quests. | Mastery, collection pride, and new world access. |

### 2.2 Example 15-minute session

1. The player checks habitat alerts and collects overnight park output.

2. Squirtle is assigned to improve lake cleanliness while Bulbasaur supports the berry garden.

3. A migration event appears in Green Valley, so the player selects a scout, battler, and healer.

4. The expedition discovers materials, solves an environmental event, and encounters a wild Mareep.

5. The player offers food and uses a friendly Electric-type companion to calm Mareep rather than battling.

6. Back at the park, the player builds an Electric habitat and assigns Mareep to assist the visitor center.

> **RECOVERY RULE - Failure should create a new plan, not erase progress**
>
> An unsuccessful catch may still award research, clues, materials, or a future encounter bonus. A failed expedition should cost supplies and stamina, but not permanently remove a Pokemon.

## 3. The Park as the Heart of the Game

The park is both the player's home base and the main visual reward. Buildings create capabilities, habitats support species, residents perform jobs, and visitors convert a healthy sanctuary into sustainable growth.

### 3.1 Habitat model

| **Habitat**      | **Core need**                | **Example residents**                            | **Early gameplay purpose**                                |
| ---------------- | ---------------------------- | ------------------------------------------------ | --------------------------------------------------------- |
| **Meadow**       | Open space and basic food    | Normal, Bug, Grass, and small Electric species   | Starter habitat; low upkeep and flexible capacity.        |
| **Forest**       | Trees, shade, and enrichment | Grass, Bug, Flying, and some Ghost species       | Berries, wood materials, and scout bonuses.               |
| **Lake**         | Clean water and shoreline    | Water, Ice-adjacent, and amphibious species      | Water resources, healing ingredients, and visitor appeal. |
| **Cave**         | Low light and mineral safety | Rock, Ground, Poison, Dark, and Bat-like species | Ore, rare items, and evolution conditions.                |
| **Power Garden** | Safe power infrastructure    | Electric and machine-compatible species          | Energy capacity and advanced facility support.            |
| **Cold Reserve** | Temperature control          | Ice and cold-climate species                     | Late-region access and specialized breeding.              |
| **Swamp**        | Wet ground and shade         | Grass, Bug, Poison, Ghost, and Water species     | Berry-rich, many guests, slow and poisonous to cross.     |
| **Highland**     | Rocky ledges and thin air    | Fighting, Rock, Electric, Dragon, and Flying     | Big dry land, cliffs and chasms, thunder on the peaks.    |
| **Coast**        | Sand, tide pools, sea breeze | Water, Normal, Fairy, and Flying species         | The most open land and the most guests; cheap to run.     |
| **Desert**       | Shade, water and dry heat    | Ground, Dark, Fire, Rock, and Normal species     | The smallest, hardest park; long, scorching trails.       |

All **ten biomes are open** since step 2 (Power Garden and Cold Reserve are opened, Swamp, Highland, Coast and Desert are new): their numbers are in 17.4, how they unlock in 17.2, their wild pools in 9.1 and the shape of their walks in 5.6.1. Each biome is one entry in `js/park/biomes.js` plus its rows in the other data files, so a new biome is data, not code.

### 3.2 Habitat health values

- **Capacity** - How many residents the habitat safely supports. Larger evolved forms consume more space. It grows when the player expands the park (3.6).
- **Comfort** - Decor, enrichment, social fit, and climate suitability.
- **Food & care** - Whether daily needs, medicine, and cleanliness are covered.
- **Safety** - Protection from hazards, overcrowding, and incompatible residents.

High habitat health improves happiness, friendship growth, visitor satisfaction, research output, breeding readiness, and expedition recovery. Low health should reduce bonuses before it creates harsher consequences, giving the player time to respond.

### 3.3 Core buildings

| **Building**            | **Function**                                               | **MVP?**                   |
| ----------------------- | ---------------------------------------------------------- | -------------------------- |
| **Welcome Center**      | Visitor flow, requests, reputation, and basic coin income. | Yes                        |
| **Care Center**         | Healing, fatigue recovery, and status treatment.           | Yes                        |
| **Research Lab**        | Species study, regional unlocks, and Pokédex milestones. **Built** (rank 3, 240 coins, one per park, one land slot, levels 1 to 3 whose upgrades cost 135 and 315 research): it is where the account-wide research tree (8.4) is bought, and its level decides how deep. | Yes (implemented)          |
| **Nursery**             | Pairing, egg care, hatching, and inherited traits. **Built** (rank 2, 150 coins, one per park, one land slot, upgrades to level 3): see 7.2. | Yes (implemented)          |
| **Training Yard**       | Level, role practice, and friendship activities. **Built** (rank 2, 130 coins, one per park): practice sessions, see 3.3.1. | Yes (implemented)          |
| **Workshop**            | Great, Ultra and Master Balls, tools, decorations, and expedition supplies. **Built** (rank 2, 140 coins): the Workshop popup always worked; the building makes every craft 20% cheaper, see 3.3.1. | Yes (implemented)          |
| **Berry Garden**        | Food, bait, habitat enrichment, and healing ingredients.   | Yes                        |
| **Conservation Office** | Release programs and tracking research. **Built** (rank 3, 200 coins): releases pay more research, see 3.3.1. | Yes (implemented)          |
| **Trade Station**       | Player-to-player exchange or asynchronous requests. **Built** as the single-player half (rank 3, 180 coins): a bigger visitor board, see 3.3.1; trading between players stays post-MVP (11.2). | Single-player half         |

#### 3.3.1 The last four buildings (built; the Training Yard has levels, F-BLD)

**Training Yard levels** (the Research Lab's pattern: a level table, coins AND research AND a rank, upkeep that grows; `FacilitiesConfig.YARD.levels`, `Facilities.upgradeInfo` / `upgrade`, the Land card of the park). Level 1 is the building (3 sessions a day, 14 experience, upkeep 1). **Level 2** (rank 3, 240 coins, 40 research): 4 sessions a day, 17 experience, upkeep 1.5. **Level 3** (rank 4, 480 coins, 90 research): 5 sessions a day, 20 experience, upkeep 2. Each resident still practises once a day and the experience still halves from level 50, so a higher Yard is more rooms, never faster leveling for one Pokémon. Save: park `yardLv` (1..3), only while the building stands; the save merge takes the higher level and charges its research like the Lab's.


Rules: `js/park/facilities.js`, numbers: `js/park/facilities-config.js` (the buildings' price, rank and upkeep are read from it by `habitats.js` `BUILDINGS`), screens: `js/ui/park-facilities-ui.js`, tests: `tests/park-facilities.test.cjs` and `tests/park-facilities-ui.test.cjs`, browser run: `SMOKE_FACILITIES=http|file node tools/smoke_park.js`. They are built from the Land card like the others (one land slot each, one per park, 1 coin a day of upkeep, a rank gate) and each changes **one** existing system; a park or account without it plays exactly as before (tested: every number of the four systems is the plain one, and the old golden snapshot of the research tests did not move). They sit last in `BUILDINGS`, so the plots of the first five never moved.

| **Building** | **Rank, price** | **What it changes** | **Scope** |
| --- | --- | --- | --- |
| **Training Yard** | 2, 130 coins | A **practice session** for a resident of that park (a Practise button in its profile): 3 stamina for 14 experience (7 from level 50, nothing at the top level) and 2 friendship (quick bond adds its 25%, bright mind its 15% of the experience), and the counters `yard` and `practice:<role>` of the resident. **Limits (design 6.1, no instant power levelling):** each resident practises **once a local day**, each Yard hosts **3 sessions a local day**; a profile drill (stamina 2 and a berry for 8 experience) is unchanged. State: a park's `yard = { day, ids }`. | one park |
| **Workshop** | 2, 140 coins | What the Workshop crafts (balls, supplies, evolution items) costs **20% less coins and berries** (never to zero from something); research points and materials are not discounted. The Workshop popup works without the building at the plain price, as it always did, and shows a card about it. | the whole account (any park) |
| **Conservation Office** | 3, 200 coins | A release pays **25% more research** (after the species' repeat row; a companion from Survivor still pays nothing) and the daily limit of release research is **50% higher** (the Storage release dialog names it and shows the higher limit). | the whole account (any park) |
| **Trade Station** | 3, 180 coins | The park's visitor board holds **one request more** (five at the top rank) and has **one more free reroll** a day (the daily maximum of rerolls is unchanged). It needs the park's Welcome Center to have a board to help; the Land card says so. The "asynchronous requests" of the design: visiting and trading between players stay after the MVP. | one park |

**Map plots.** The map reserves a 2x2 plot (and a door row) for **every** building from the start, in the order of `BUILDINGS` (`map.js` `PLOT_ANCHORS`): the first five are where they always were, the four new ones are anchored in a second row (Training Yard (4,6), Workshop (8,6), Conservation Office (12,6), Trade Station (20,12)), searched ring by ring from there, and a plot with no room in the original park is found in the first expansion strip with room, like the Lab's (`tests/park-facilities.test.cjs`: nine plots, none overlapping, the gate and the garden clear, all nine found at size 7 on every biome and several seeds). The seeded props, sites, reach and water of step 0 are exactly what they were (the golden fingerprints of `tests/park-size.test.cjs` changed only in the terrain/reserved and plot entries). **Save version 21:** a park's `yard`, and one migration rule: a decoration the player had placed on tiles of a new plot can no longer stand there, so the repair of a save older than version 21 takes it away and **pays half its price back once** (the removal refund of the edit mode).

### 3.4 Park jobs and species utility

| **Pokemon example** | **Park skill**   | **Practical effect**                                      |
| ------------------- | ---------------- | --------------------------------------------------------- |
| **Pikachu**         | Generator Assist | Adds safe power capacity to Electric facilities.          |
| **Squirtle**        | Water Care       | Improves lake cleanliness and irrigation output.          |
| **Bulbasaur**       | Garden Growth    | Increases berry yield and Grass habitat comfort.          |
| **Chansey**         | Care Support     | Reduces recovery time in the Care Center.                 |
| **Diglett**         | Groundwork       | Reduces construction material cost for habitat expansion. |
| **Machop**          | Heavy Lifting    | Speeds building upgrades and supply transport.            |
| **Pidgeot**         | Aerial Survey    | Reveals more expedition route information.                |
| **Meowth**          | Visitor Charm    | Raises coin tips when assigned near visitor facilities.   |
| **Rotom**           | Machine Link     | Improves selected workshop or research equipment.         |
| **Audino**          | Wellness Check   | Increases happiness recovery across one habitat.          |

> **CONTENT RULE - Park skills are simple, visible, and species-flavored**
>
> Each species needs one clear park contribution. The goal is not perfect simulation; it is making a newly caught Pokemon immediately useful and memorable.

### 3.5 Edit mode: decorating the park

The player can change the look and the care of a park in an **edit mode**: move, remove or buy trees, rocks, flowers, bushes, fences, paths, ponds, benches, lamps and signs, plus **functional** items (feeders, water troughs, shelters, nests, toys, heaters, generators, statues). What they place feeds the habitat values of section 3.2. Rules and numbers: `js/park/decor.js` (pure, tested) and `js/park/decor-config.js` (every number, in tables); screens: `js/ui/park-edit-ui.js`; sprites: `js/park/decor-art.js` and the art loader `js/park/art.js`.

**Using it.** The bar has an **Edit** launcher. While editing, a slim toolbar takes the bar's place: **Done**, **Undo**, **Redo**, **Rotate**, **Move**, **Remove**, the coin counter, **Shop** and **Discard**; the scene shows a faint tile grid, the gate apron (red) and berry garden (green) that stay clear, and the **building plots** (a 2x2 footprint per building, with a door row below): a built building is a block that cannot be moved, a free plot is a dashed outline. Residents keep living and walk around the edits; the park clock keeps ticking. Edit mode is **off during an expedition and while a catch scene is open**: the launcher is dimmed and says why (pressing it explains).

- **Shop** (a normal popup, closes on an outside click or Esc): filters by category (Decor, Functional, Terrain) and by *This biome* / *All biomes*. Each card shows the sprite, name, price, effects as a **preview computed with the real rules** ("+3.1 comfort", "value already full", or "No use in the Meadow"), the diminishing note, upkeep, how many are owned, and the lock reason (rank, limit, biome, money). **Select** closes the popup and arms the item; it stays armed to place more.
- **Placing** snaps to the **tile grid**. A **ghost** follows the pointer, green when the spot is valid and red with the reason ("Blocked by the oak tree", "Too close to the gate", "Would block the path"...). Click or tap places. **Fences snap** to their neighbours: a rail follows the line of the fences beside it, a corner turns to the two sides that join, a post joins every neighbour, and a gate sits in the line and is walked through (fence pieces are tile pieces that join, not pieces on the edge between two tiles).
- **Selecting** an object (click, tap, long press, Enter) shows a small panel beside it, clamped to the stage: **Move**, **Rotate** (when it has a turn), **Remove** (with its refund) and **Info**. Dragging an object moves it; a drop on a bad tile leaves it where it was.
- **Keys:** arrows move the ghost a tile (the view follows it; **Shift + arrows pan the view**), Enter places or selects, R turns, Delete removes, Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z redoes, Esc cancels the armed action, then the selection. **Touch:** tap places, drag moves an object, **a drag on empty ground pans the view and two fingers zoom** (3.6), long press selects (on phones a tile is about 15 px: the ghost shows where a tap lands); every button is 44 px (48 px on phones). On a big map the grid is drawn only over the part on screen, and the pointer, the ghost, the selection panel and the new land all use the same view transform.
- **Done** opens a summary of the net money and each value (Comfort, Food and care, Safety, Space, Overall, Upkeep), before and after; *Keep the changes* saves (one write), *Back to editing* closes only the popup, *Discard...* asks first. With nothing changed Done just leaves.

**The seeded scenery is editable.** The trees, rocks and tall-grass tufts the map generates are objects like any other: move them, remove them. They keep a **stable id**, a 32-bit hash of (park seed, kind, tile), so a removal survives reloads and a later change of the generator. The garden's berry bushes are part of the garden site and are not editable. Seeded scenery is part of the biome's own look (already in its base comfort), so it **counts for nothing**: moving it does not change a value, and only what the player buys does.

**Rules of placement** (`Decor.canPlace`, the reasons are the texts the player reads), in this order:

| **Check** | **Reason shown** |
| --- | --- |
| The biome sells it | Not allowed in this biome |
| Reputation rank (`rank`) | You need rank 2 (Community Park) |
| Per-kind limit, 300 objects, decoration capacity | Limit reached: 6 feeders per park / Decoration capacity is full (50/50); it grows with your reputation rank and the size of the park |
| Inside the land the park owns (tiles 1..22 x 1..14 at size 0; each expansion adds its strip, 3.6) and not on a rock wall | Outside the park / Blocked by a rock wall |
| Water: land things refuse it, a lily needs it, reeds take the water or the shore | Not on the water / Needs water / Needs the water's edge |
| Gate apron (the two rows in front of the gate), the berry garden, building plots and doors | Too close to the gate / Keep the berry garden clear / Reserved for a building |
| Another object or seeded prop on a tile of the footprint; nothing goes on a path | Blocked by the oak tree / Not on a path |
| **The guard** (solid things only): see below | Would block the path |
| Coins, research points and berries | Not enough coins / research / berries |

**The guard against blocking.** With the edit applied, every tile that the seed alone leaves reachable from the gate (the map keeps that set, `baseReach`) must still be reachable or covered by the new object. So decoration can never wall in the gate, a building door, the berry garden, the pond or a resting spot, and never traps a resident in a pocket; a pen needs a **fence gate**. Moving and turning obey it too, and so does **taking an object away**: removing a solid one that was the last thing closing a pocket is refused ("Take away what surrounds it first"); undo and redo replay states that were valid, and **sanitize enforces the same on load** (the newest solid objects are dropped until nothing is cut off). After every edit the map recomputes its sites (pond, garden, rest, gate, meadow) in place and the residents are re-routed: one standing on a tile that is now blocked steps to the nearest free one, and everybody picks a new destination. Benches, nests and shelters become resting places.

**Money.** Placing pays the **price** (coins, plus research points and berries for the rarer items) from the shared balances. Removing refunds **50%** of every part (rounded down); something **placed in the same edit session** refunds **100%**, so trying things out is free; scenery that came with the park refunds 50% of its kind's price. **Moving and turning are free.** Every step goes in a ledger: **Undo** and **Redo** reverse the money exactly, **Discard** rolls the whole session back (undoing a refund asks for the coins back and says so when they are not there). The park is edited live and the clock keeps ticking; **Done writes the save once**, and closing the page mid-edit keeps what is on the map (nothing paid is lost).

**Effects on the habitat.** Each kind adds to up to four of the existing values: **comfort**, **care** (the Food value: feeders, troughs, berry trees, ponds), **safety** (fences, lamps, shelters) and **space** (capacity units: shelters, nests, generators). For one kind with `n` copies: `base x (1 - fall^n) / (1 - fall) x biome fit x species liking`.

- **Diminishing returns:** the n-th copy of a kind counts `fall^(n-1)` of the first (0.5 for statues, 0.6 shelters and ponds, 0.65 to 0.8 for most furniture, 0.85 for plants, 0.95 for fence pieces).
- **Biome fit** multiplies it per biome: oaks x1.3 in a Forest, crystals x1.4 in a Cave, reeds and lilies x1.4 at a Lake, a heater x1.5 in the Cold Reserve and **x0 in a Meadow** (it is allowed there, and the shop says it would change nothing).
- **Species liking** is the mean over the park's residents of the best-matching type multiplier (trees: Grass x1.5, Bug x1.4; reeds and lilies: Water x1.8; crystals and stalagmites: Rock/Ground; heaters: Ice x1.8; generators: Electric x1.8; toys: Normal/Fighting/Electric/Fairy), others x1 (x0.7 to x0.8 where the table says `other`). A park nobody lives in is neutral (x1).
- **Caps:** decoration adds at most **+20 comfort, +20 care, +20 safety and +4 space** in total; a capped value shows its own "Decoration limit" line.
- **Explanations:** *Why these values?* lists the top three contributors of each value with their numbers (`+3.1 Decoration: Oak tree x3: shade, each extra counts less; suits the Forest, residents like it`), the rest as one line, and the limit when it bites; the Environment card shows the same upkeep numbers.
- **Upkeep:** lamps, ponds, troughs, feeders, heaters and generators cost coins and/or berries **per park day**, added to the park's own upkeep and paid, softened and paused offline by exactly the same rules as section 17.5 (overdue upkeep only halves tips and lowers comfort; offline it just pauses; nothing harms a Pokémon). The decoration's share is capped at **5 coins and 2 berries a day** in total.
- **Decoration capacity** (slots; a path or a flower takes half a slot, a shelter, a pond or a statue two): **50, 90, 140, 200, 280** at reputation ranks 1 to 5, **plus a number per expansion step that depends on the biome** (10 in the Meadow, the Forest and the Coast, 9 in the Power Garden and the Swamp, 8 in the Lake, the Cave, the Cold Reserve, the Highland and the Desert), and never more than **300 objects** in a park (also what keeps the save small).

**Catalog.** Ids, sizes and variants follow `docs/ART_PROMPTS.md` section 7.4 (`-a`, `-b`, `-c` where the pack lists them); `grass-tuft` is the seeded tall grass. Biomes: M Meadow, F Forest, L Lake, C Cave, P Power Garden, K Cold Reserve, S Swamp, H Highland, O Coast, D Desert (all ten are open; the table below is the first 40 items, the 28 items of step 2 follow it). Price in coins (c), research points (rp) and berries (b); ↻ rotatable. Species liking `other` is the multiplier for every type not listed.

| Item | Tiles | Biomes | Price | Effect at best | Falloff | Biome fit | Species liking | Upkeep a day | Max / slots |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **decor** | | | | | | | | | |
| `tree-oak` | 1x1 | M F | 18 c | comfort 3 | 0.85 | F x1.3 | grass x1.5, bug x1.4, flying x1.2 | none | 30 / 1 |
| `tree-pine` | 1x1 | F K | 20 c | comfort 3 | 0.85 | F x1.2 K x1.1 | grass x1.3, bug x1.2, ice x1.3 | none | 30 / 1 |
| `tree-berry` | 1x1 | M F | 26 c + 3 b | comfort 2, care 1.5 | 0.85 | x1 | grass x1.4, bug x1.4, flying x1.3, normal x1.2 | none | 12 / 1 |
| `tree-dead` | 1x1 | C K P | 8 c | comfort 1 | 0.85 | x1 | ghost x1.6, dark x1.4, poison x1.4 | none | 20 / 1 |
| `tree-frost` | 1x1 | K | 24 c | comfort 3 | 0.85 | x1 | ice x1.6, water x1.2 | none | 20 / 1 |
| `bush-round` | 1x1 | all | 8 c | comfort 1.2 | 0.85 | x1 | grass x1.3, bug x1.3 | none | 30 / 1 |
| `bush-flower` | 1x1 | M F | 11 c | comfort 1.8 | 0.85 | x1 | grass x1.3, bug x1.4, fairy x1.4 | none | 30 / 1 |
| `rock-small` | 1x1 | all | 5 c | comfort 0.5 | 0.85 | x1 | rock x1.5, ground x1.4 | none | 30 / 1 |
| `rock-large` | 1x1 | all | 12 c | comfort 1 | 0.85 | x1 | rock x1.5, ground x1.4, fighting x1.2 | none | 30 / 1 |
| `rock-crystal` | 1x1 | C L P K | 30 c + 1 rp | comfort 2.5 | 0.85 | C x1.4 | rock x1.6, ground x1.3, steel x1.3, ghost x1.2, psychic x1.2 | none | 16 / 1 |
| `stalagmite` | 1x1 | C | 9 c | comfort 1 | 0.85 | C x1.3 | rock x1.5, ground x1.5, ghost x1.2 | none | 24 / 1 |
| `flower-red` | 1x1 | M F | 3 c | comfort 0.8 | 0.85 | x1 | grass x1.3, bug x1.4, fairy x1.4, normal x1.1 | none | 40 / 0.5 |
| `flower-yellow` | 1x1 | M F | 3 c | comfort 0.8 | 0.85 | x1 | grass x1.3, bug x1.4, fairy x1.4, normal x1.1 | none | 40 / 0.5 |
| `flower-blue` | 1x1 | M L | 3 c | comfort 0.8 | 0.85 | x1 | grass x1.3, bug x1.4, fairy x1.4, water x1.2 | none | 40 / 0.5 |
| `mushroom` | 1x1 | F C | 6 c | comfort 1 | 0.85 | F x1.2 C x1.2 | grass x1.3, bug x1.3, poison x1.5, ghost x1.3 | none | 30 / 0.5 |
| `grass-tuft` | 1x1 | all | 2 c | comfort 0.25 | 0.95 | x1 | grass x1.3, bug x1.3 | none | 60 / 0.5 |
| `reed` | 1x1 | L M F | 5 c | comfort 1.2 | 0.85 | L x1.4 | water x1.8, ice x1.3, other x0.8 | none | 30 / 0.5 |
| `lily` | 1x1 | L M F | 6 c | comfort 1.4 | 0.85 | L x1.4 | water x1.8, grass x1.3, other x0.8 | none | 30 / 0.5 |
| `snowdrift` | 1x1 | K | 6 c | comfort 1 | 0.85 | x1 | ice x1.6, water x1.2, other x0.8 | none | 30 / 0.5 |
| `bench` | 1x1 ↻ | all | 15 c | comfort 2 | 0.8 | x1 | none | none | 12 / 1 |
| `lamp` | 1x1 | all | 14 c | safety 2, comfort 0.6 | 0.85 | C x1.3 F x1.1 | none | 0.25 c | 12 / 1 |
| `sign` | 1x1 ↻ | all | 4 c | comfort 0.3 | 0.9 | x1 | none | none | 6 / 1 |
| `statue` | 1x1 | all | 90 c + 4 rp · rank 3 | comfort 5 | 0.5 | x1 | none | none | 4 / 2 |
| **functional** | | | | | | | | | |
| `feeder` | 1x1 | all | 18 c + 6 b | care 6 | 0.8 | M x1.2 F x1.2 | flying x1.3, normal x1.2, bug x1.2, grass x1.2 | 0.25 b | 6 / 1 |
| `trough` | 1x1 | all | 28 c | care 5 | 0.8 | x1 | water x1.4, grass x1.2, normal x1.1 | 0.25 c | 6 / 1 |
| `shelter` | 2x2 | all | 60 c + 2 rp · rank 2 | safety 6, comfort 2, space 1 | 0.6 | C x1.2 | none | none | 3 / 2 |
| `nest` | 1x1 | all | 12 c + 4 b | comfort 3, space 0.5 | 0.75 | x1 | flying x1.4, normal x1.3, bug x1.2 | none | 8 / 1 |
| `toy-ball` | 1x1 | all | 22 c | comfort 4 | 0.7 | x1 | normal x1.4, fighting x1.3, electric x1.3, fairy x1.2 | none | 6 / 1 |
| `seesaw` | 2x1 ↻ | all | 38 c · rank 2 | comfort 5 | 0.65 | x1 | normal x1.3, fighting x1.2, fairy x1.2 | none | 4 / 2 |
| `heater` | 1x1 | all | 50 c + 2 rp · rank 2 | comfort 6 | 0.7 | K x1.5 C x0.8 L x0.5 F x0.3 P x0.3 M x0 | ice x1.8, water x1.2, other x0.7 | 1 c | 3 / 1 |
| `generator` | 1x1 | P C M | 70 c + 3 rp · rank 3 | comfort 3, safety 2, space 1 | 0.6 | P x1.6 C x0.8 M x0.3 | electric x1.8, steel x1.4, other x0.7 | 1.5 c | 2 / 1 |
| **terrain** | | | | | | | | | |
| `fence-post` | 1x1 | all | 3 c | safety 0.6 | 0.95 | x1 | none | none | 80 / 0.5 |
| `fence-rail` | 1x1 ↻ | all | 4 c | safety 0.8 | 0.95 | x1 | none | none | 80 / 0.5 |
| `fence-corner` | 1x1 ↻ | all | 4 c | safety 0.8 | 0.95 | x1 | none | none | 40 / 0.5 |
| `fence-gate` | 1x1 ↻ | all | 8 c | safety 0.5 | 0.95 | x1 | none | none | 20 / 0.5 |
| `path-dirt` | 1x1 | all | 1 c | comfort 0.15 | 0.99 | x1 | none | none | 120 / 0.5 |
| `path-stone` | 1x1 | all | 2 c | comfort 0.2 | 0.99 | x1 | none | none | 120 / 0.5 |
| `path-wood` | 1x1 | M F L | 3 c | comfort 0.2 | 0.99 | L x1.3 | none | none | 120 / 0.5 |
| `pond-small` | 2x2 | all ten | 45 c · rank 2 | comfort 4, care 2 | 0.6 | x1 | water x1.8, grass x1.2, bug x1.1 | 0.25 c | 4 / 2 |

**Step 2: the ten biomes' catalogs.** The items of the table above that list biomes now also allow the new ones where they fit: `tree-pine` (+ H, fit x1.2), `tree-berry` (+ S O), `tree-dead` (+ S H D), `bush-flower` (+ O), `rock-crystal` (+ H), `flower-red` (+ O), `flower-yellow` (+ H D), `flower-blue` (+ O H), `mushroom` (+ S), `reed` (+ S O), `lily` (+ S), `path-wood` (+ S O), `pond-small` (all ten); `bush-round`, `rock-small`, `rock-large`, `bench`, `lamp` (S x1.2), `sign`, `statue`, `feeder`, `trough`, `nest`, `toy-ball`, `seesaw`, `grass-tuft` and the fences and paths are in every biome; `shelter` fits C, H and D x1.2; the **heater** fits K x1.5, H x0.8, C x0.8, L x0.5, F x0.3, P x0.3, S x0.2 and **x0 in a Meadow, a Coast and a Desert**. 28 items belong to few biomes (each has a code-drawn sprite; ids and sizes for the art: `docs/ART_PROMPTS.md` 13.5):

| Item | Tiles | Biomes | Price | Effect at best | Biome fit | Species liking |
| --- | --- | --- | --- | --- | --- | --- |
| `tesla-coil` | 1x1 | P | 60 c + 2 rp · rank 2 | comfort 4, safety 1, space 0.5 (0.5 c a day) | P x1.5 | electric x1.8, steel x1.3 |
| `pylon` | 1x1 | P | 18 c | comfort 1.5 | x1 | electric x1.4, steel x1.3 |
| `ice-pillar` | 1x1 | K | 20 c | comfort 2.5 | x1 | ice x1.6, water x1.2 |
| `igloo` | 2x2 | K | 65 c + 2 rp · rank 2 | safety 5, comfort 3, space 1 | K x1.3 | ice x1.5, water x1.2 |
| `tree-mangrove` | 1x1 | S | 22 c | comfort 3 | S x1.3 | grass, bug x1.4, poison, water x1.3, ghost x1.2 |
| `mangrove-root` | 1x1 (water) | S | 6 c | comfort 1.2 | S x1.3 | water x1.5, bug, poison x1.3 |
| `reed-cattail` | 1x1 (water) | S L | 5 c | comfort 1.2 | S x1.4 | water x1.6, bug x1.4, grass, poison x1.3 |
| `bush-fern` | 1x1 | S F | 4 c | comfort 1 | x1 | grass x1.4, bug x1.3, poison x1.2 |
| `lamp-bog` | 1x1 | S | 16 c | safety 3, comfort 1 (0.25 c a day) | S x1.3 | ghost x1.4, bug x1.3 |
| `mud-wallow` | 2x2 | S | 30 c · rank 2 | comfort 4, care 1 | x1 | ground x1.8, poison x1.5, water x1.4 |
| `rock-pillar` | 1x1 | H | 14 c | comfort 1.5 | H x1.3 | rock x1.6, fighting x1.4, flying, dragon x1.3 |
| `rock-cairn` | 1x1 | H K | 6 c | comfort 0.8 | x1 | rock x1.4, fighting x1.3, ice x1.2 |
| `flower-alpine` | 1x1 | H K | 4 c | comfort 1 | x1 | fairy x1.4, grass x1.3, flying, ice x1.2 |
| `climbing-wall` | 2x1 ↻ | H | 55 c + 2 rp · rank 2 | comfort 4, safety 1 | H x1.3 | fighting x1.8, rock x1.4 |
| `wind-banner` | 1x1 | H O | 6 c | comfort 0.8 | x1 | flying x1.4, dragon x1.3 |
| `hot-spring` | 2x2 | K H | 70 c + 2 rp · rank 2 | comfort 5, care 1 (0.25 c a day) | K x1.5 H x1.3 | water x1.5, fire x1.3, normal x1.2 |
| `tree-palm` | 1x1 | O D | 22 c | comfort 3 | O x1.3 | water, flying x1.3, normal x1.2 |
| `driftwood` | 1x1 | O S L | 7 c | comfort 1 | O x1.2 | water x1.3, bug x1.2 |
| `shells` | 1x1 | O | 3 c | comfort 0.8 | x1 | water x1.5, normal, fairy x1.2 |
| `beach-umbrella` | 1x1 | O | 14 c | comfort 2 (a resting place) | x1 | normal, fairy x1.2, water x1.1 |
| `tide-pool` | 2x2 | O | 30 c · rank 2 | comfort 3, care 2 | O x1.3 | water x1.8 |
| `beacon` | 1x1 | O | 44 c + 2 rp · rank 2 | safety 5, comfort 1 (0.5 c a day) | x1 | flying x1.3, water x1.2 |
| `tree-cactus` | 1x1 | D | 14 c | comfort 2 | D x1.3 | ground x1.5, fire, grass x1.3, dark x1.2 |
| `bush-cactus` | 1x1 | D | 7 c | comfort 1.2 | x1 | ground x1.4, fire, grass x1.3 |
| `rock-sandstone` | 1x1 | D | 12 c | comfort 1.5 | D x1.3 | ground, rock x1.5, fire, dark x1.2 |
| `bones` | 1x1 | D C | 5 c | comfort 0.5 | x1 | ghost x1.5, dark x1.4, ground x1.2 |
| `tumbleweed` | 1x1 | D | 3 c | comfort 0.5 | x1 | ground, normal x1.2 |
| `shade-awning` | 2x2 | D | 40 c | comfort 4, safety 1 (a resting place) | D x1.5 | none |

**Step 3: the Guardian shrines (legend trails, 9.3).** Ten more catalog rows, one per biome, sold ONLY in their own biome (the rows are built from `SHRINE` in `decor-config.js`, so the art tools that read the catalog alone see them): a large functional object that a guardian needs before it can stay.

| Item | Tiles | Biomes | Price | Effect at best | Falloff | Biome fit | Species liking | Upkeep a day | Max / slots |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `guardian-shrine-<biome>` (Meadow, Grove, Lakeside, Cavern, Circuit, Frost, Bog, Ridge, Tide and Sun shrine) | 3x3 solid | its own biome only | 400 c + 12 rp · rank 4 | comfort 2 | 0.6 | x1 | none | none | 1 / 4 |

It follows every rule of placement above (it is solid, so **the guard against blocking applies to it** and a test places it in all ten biomes and then fuzzes the park around it); its art is `props/guardian-shrine-<biome>` (48 x 48, docs/ART_PROMPTS.md section 17) with a code-drawn dais, pillars and a calm glow until delivered. Having one in the park is the first of the three conditions of a trail's habitat step (9.3).

The seeded trees of the four park-only palettes (G.Tiles `PARK`, below) are a palm, a cactus, a mangrove and a mountain pine; when one is picked up and moved it becomes the matching item of the Swamp, Highland, Coast or Desert catalog (`BASE_KIND`), keeping its look until hand-made art exists.

**Save model.** Park save **version 8** (7 -> 8, section 17.7): each park gets `decor: [ { id, kind, x, y, rot, variant, placedAt } ]` (the tile of the top-left of the footprint, the turn, the look, seconds since 1970), `removedBase: [ 'b<hash>' ]` and `dseq` (the next object id). An object id is `d<n>`, or the id of the seeded prop it came from (**conversion**: moving a seeded prop turns it into an object with the same id and kind; a seeded prop is visible when its id is in neither list). An older park loads unchanged (no objects, same map, same values) and its revision goes up once, so the upgraded copy wins a merge; committing an edit raises `rev` by one, so the merge rule keeps working. On load, sanitize drops unknown kinds, kinds that the biome does not sell, bad or duplicate ids, a seeded id that does not exist or has another kind, out-of-bounds or blocked tiles (**the bounds are those of the expansion step the park owns**: an object in a strip that is not bought is dropped), overlaps (the older object stays), per-kind overbuying and anything over the rank's capacity (the oldest stay), a list longer than 300, and the objects that would cut the gate's reach off; removed ids of props that no longer exist are pruned. A placed object always wins over a seeded prop under it (the prop is hidden): the player's work is never dropped for the generator's sake.

**Art contract.** Hand-made PNGs drop into `assets/park/<group>/<id>.png` with no code change: the loader `G.Park.Art.image(group, id)` (groups `props`, `icons`, `items`, `buildings`, `tiles`, `fx`, `scenes`, `biomes`) returns the picture or `null`, and the caller draws its code-drawn sprite. Only files listed in `assets/park/manifest.json` (`{ "v": 1, "files": ["props/tree-oak-a.png", ...] }`) are ever requested, so a missing optional file causes no 404 and no console error; **run `node tools/make_park_manifest.js` after adding files** (an empty list, the shipped default, means everything is code-drawn). Art is drawn with its **bottom centre on the object's base point**, at the size of the pack in art pixels (x2 on screen) without smoothing, delivered at the final size or at 8x. The `props` group is consumed now by the placed objects and the seeded scenery (variants `-a/-b/-c` by tile); see the *Integration status* of `docs/ART_PROMPTS.md`. Fences use the art for posts and horizontal rails/gates only (turned and corner pieces stay code-drawn).

**Tests.** `tests/park-decor.test.cjs` (rules, guard fuzz in every biome, money round trips, effects, upkeep, save) and `tests/park-edit-ui.test.cjs` (jsdom screens); `tools/smoke_park.js` has an edit-mode step with real clicks.

### 3.6 Park size: expanding the park

A park starts at **size 0**, the 24 x 16 tile map of section 17.4, and the player can **buy up to 7 expansion steps** with coins. Each step **opens a strip of new land** the player can fill (decoration, edit mode, room to walk), raises the **resident space** of the park (the map and the space grow together), and adds a little upkeep. Every number lives in `js/park/size-config.js` (tables per biome); the rules are `Park.sizeInfo`, `Park.canExpand` and `Park.expand` (`js/park/park.js`, pure, tested), the map is `js/park/map.js`, the camera `js/park/view.js`.

**The steps.** The strips are appended **east and north only**, alternately 5, 4, 5, 4, 5, 4, 5 tiles, so every tile coordinate of the old map stays valid (the new rows have a negative y), and the gate, its apron, the building plots and the garden stay exactly where they were. Size 7 is **44 x 28 tiles**. Space is the resident space gained (size units); price and rank are per step; the price always rises. A step is a **purchase** (it asks for a confirmation in a preview, see 10.4) and is not undone.

| **Step** | **Map (tiles)** | **Meadow**: coins / rank / space | **Forest** | **Lake** | **Cave** |
| --- | --- | --- | --- | --- | --- |
| 0 | 24 x 16 | space 10 | space 12 | space 8 | space 8 |
| 1 | 29 x 16 | 120 / 1 / +3 | 140 / 1 / +2 | 130 / 1 / +2 | 160 / 2 / +2 |
| 2 | 29 x 20 | 240 / 2 / +3 | 280 / 2 / +2 | 260 / 2 / +2 | 310 / 2 / +2 |
| 3 | 34 x 20 | 400 / 2 / +3 | 460 / 3 / +2 | 440 / 2 / +2 | 520 / 3 / +2 |
| 4 | 34 x 24 | 650 / 3 / +3 | 750 / 3 / +2 | 720 / 3 / +2 | 850 / 3 / +2 |
| 5 | 39 x 24 | 1,000 / 4 / +3 | 1,150 / 4 / +3 | 1,100 / 4 / +2 | 1,300 / 4 / +2 |
| 6 | 39 x 28 | 1,500 / 4 / +3 | 1,730 / 5 / +3 | 1,650 / 4 / +3 | 1,950 / 5 / +2 |
| 7 | 44 x 28 | 2,200 / 5 / +2 | 2,530 / 5 / +2 | 2,420 / 5 / +3 | 2,860 / 5 / +2 |
| **Cap** | | **30** (+20) | **28** (+16) | **24** (+16) | **22** (+14) |

The caps (the habitat's own space plus every step) are inside the 20 to 30 asked for and each biome keeps its character: the open Meadow is the roomiest, the dense Forest comes next, the Lake keeps much of its land under water, and the Cave stays cramped (and costs the most). The fence, extra zones, decoration (up to +4) and skills still add on top of them. Besides space, steps give (all of it by table, per biome):

- **Land slots** (buildings and zones): Meadow +1 at steps 3 and 6, Lake +1 at 4 and 7, Cave +1 at 5, Forest none (its 5 slots already hold the habitat, its zone and the three buildings).
- **Job slots:** Meadow +1 at 3 and 6, Forest +1 at 2 and 5, Lake +1 at 3 and 6, Cave +1 at 4 and 7.
- **Guest places** (species out of place that may move in): Meadow +1 at 2, 4 and 6, Forest +1 at 2 and 5, Lake +1 at 3 and 6, Cave +1 at 4.
- **Decoration capacity:** +10 slots per step (+8 in the Lake and the Cave), see 3.5.
- **Upkeep a day**, small: Meadow +0.2 coins a step (+1.4 at the top), Forest and Lake +0.25 coins and +0.05 berries, Cave +0.25 coins and +0.08 berries. It is paid and softened like the rest of the upkeep (17.5). *Why these values?* lists the size under **Space** ("+6 Park size 2/7: 2 expansions bought"); the Environment popup shows the size, the space and the next step.

**Why a step is off.** `canExpand` lists every reason, in this order: the largest size is reached; the rank (`Needs reputation rank 2 (Community Park); you are Small Sanctuary.`); the coins (`Needs 240 coins; you have 100.`). An expedition in progress is not a reason. Each park has its own step; the fee of a new park is not touched by it.

**The map join.** A map of step n is deterministic from `(biome, seed, step)`: the map of step 0 plus strips 1..n generated in that order, each from its own random stream and only on new tiles (the old wall line and beyond), so **the old floor, its water, every seeded prop and its stable id, the plots and the garden are identical in every step**; new props get new ids. The old east or north **wall** is plain terrain and simply becomes floor (scenery can grow on it) while the new wall moves out; the **fence** is drawn along the south side only, so it just gets longer to the east (the posts of the old stretch stay broken or whole as they were, and the repaired flag carries over). Each strip is filled with the biome's own density of trees, rocks, tall grass and (caves) pillars, and a small 2 x 2 or wider pool when it fits, kept one tile from the old floor; a dirt path carries on north and east. A solid thing is only placed where it cannot close a pocket, so the strips add no unreachable tile. The meadow sites (where residents idle), rest spots and shores are extended into every strip; residents plan a way around obstacles (breadth-first, smoothed) when the straight line is blocked.

**The camera.** The scene has a view the player moves (`js/park/view.js`): **drag** (mouse or touch) pans, the **wheel** or a **pinch** zooms around the pointer, the **Fit** button (or key `0`) frames the whole park, **+ / -** keys and buttons zoom, **arrow keys** pan when no popup is open (in the edit mode Shift + arrows). Zoom levels are a data table of **device pixels per art pixel** (0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6: whole and half steps, never smoothed, so pixel art stays crisp); a park nobody moved the camera of is fitted (the first look of every park is the whole map at the largest level that fits, as before). The view never leaves the map (a small dark margin) and each park keeps its own camera for the session. The map draws only the ground chunks, objects, water and residents in view; at the largest size with 300 objects and 30 residents a frame costs about 1 ms of script on a laptop (target: under 4 ms). The walk borrows the shared camera and gives it back: the park view is saved before and restored after.

**Save.** Park save **version 10** (17.7): each park has `size` (0 to 7). An older park is size 0; unknown, negative or over-maximum steps are cleaned on load; decoration is checked against the bounds of the step the park owns.

**Tests.** `tests/park-size.test.cjs` (tables, caps, rules and reasons, what a step changes, the map of every step: fingerprints of step 0, determinism, the old land untouched, reachability, the guard fuzz, the save), `tests/park-view.test.cjs` (zoom levels, fit, clamp, pointer / world / tile round trips) and `tests/park-size-ui.test.cjs` (the Expand card, the preview, the view, the edit mode on a bigger map, the walk lending the camera); `tools/smoke_park.js` buys an expansion with real clicks and reports the frame time at the largest size.

## 4. Pokemon Lifecycle & Identity

### 4.1 Species data vs. individual data

| **Layer**      | **Stored information**                                                                                     | **Why it matters**                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Species**    | Name, types, habitat preferences, base roles, evolution chain, rarity, encounter rules, park skill.        | Shared definition used by every instance.                          |
| **Individual** | Nickname, level, friendship, stamina, personality, inherited trait, current job, current habitat, history. | Creates attachment and prevents duplicates from feeling identical. |

### 4.2 Recommended individual attributes

- Level: general growth and access to stronger expedition skills.

- Friendship: bond with the player; affects performance, evolution, and special interactions. It has four **bond tiers** (Acquaintance, Friend, Close friend, Best friend: 6.2) that unlock dialogue moments, animation variations and, for the favourite partner, small team bonuses.

- Stamina: limits repeated expedition use and encourages a wider roster.

- Happiness: reflects current care, habitat fit, and workload.

- Personality: a small behavior modifier such as Curious, Calm, Energetic, Shy, or Protective. It weights what a resident does in the scene (residents.js) and is **its voice**: every line it says (6.2) is written for its personality and for the tone of its bond tier.

- Expedition role: Battler, Scout, Healer, Gatherer, or Charmer.

- Park skill: the species-flavored contribution used inside the sanctuary.

- Potential or trait slot: one light inherited bonus for long-term breeding depth.

#### Nicknames (implemented)

Every resident can be given a **nickname** in the *Nickname* field of its profile popup (`js/ui/park-ui.js`, `nickBlock`): type, then **Save** or **Enter**; **Clear** takes it away; **Esc** inside the field leaves the field (the saved nickname is put back, the profile stays open; a second Esc closes it). A text that is refused (nothing usable left) says why under the field and keeps what was typed; what is typed is never lost to a redraw (`data-keep`).

- **The rule is one pure function**, `P.setNick(p, id, text) -> { ok, nick, why?, first?, same? }` (`js/park/park.js`), with `P.cleanNick(text)` as its sanitizer and `P.clearNick(p, id)`. Rules of `cleanNick`: Unicode NFKC, a pasted tag is dropped whole (`<b>Bolt</b>` becomes `Bolt`), white space of any kind becomes one space, **only letters of any script, digits, spaces and the marks `' - . ! ?`** are kept (emoji, symbols, control and bidirectional characters, zero-width characters and quotes go), a pile of combining marks is cut to two per letter, no leading or double or trailing space, **1 to 16 characters** (`NICK_MAX`), at least one letter or digit (so it is never only spaces or only punctuation). The same function repairs the saved `nick`, the release log and the name in a history line on load.
- **History.** The first time a Pokémon is named its history gets a line, *Named Bolt* (`hist` kind `name`, field `n`); renaming, clearing and naming it again add none.
- **Where it shows** (everything that names a resident uses `P.nameOf`, which is the nickname or the species name): the profile and its title, the roster, the team slots and the expedition team lists, park jobs, Storage cards and search (it finds a nickname or a species name), the stored profile, the Pokédex entry's list of *your Pokémon*, reports and toasts, the catch scene's team (moves, the charmer), the Nursery pair-up lists and the egg messages, edit-mode and habitat texts about a resident (`Habitats.fitOf` takes the resident), the scene's name plate, the evolution scene text (*Bolt evolved into Wartortle!*), the Bag's medicine and berry previews, the Evolve list, the visitor requests, and the **release log** (the log keeps the nickname, with the species beside it). **Never**: the Pokédex entries and grid, species lines, the wild Pokémon of the catch scene, newcomers waiting for a home (they have no nickname yet). Everything is HTML-escaped where it is drawn (a tampered save with markup shows as text); toasts use `textContent`.
- **It survives** evolution (the same record changes species), Storage and back, a move to another park, a merge of saves and the Survivor link; a **companion** invited from Survivor and a **hatched newborn** start unnamed (the nickname never reaches Survivor). The hatch scene's card offers an optional one-tap **Give it a name** that opens the profile with the field focused.
- Tests: `tests/park-nick.test.cjs` (the sanitization table with emoji, long text, scripts, bidi, empty and white space, the save and merge, evolution and Storage and release, the screens, the profile field with the keyboard); the browser run is `SMOKE_REQUESTS=http node tools/smoke_park.js`.

### 4.3 Lifecycle states

1. **Wild encounter** - The species is discovered and basic Pokédex information becomes visible.
2. **Caught or rescued** - The individual joins the player and enters a short care assessment.
3. **Resident** - The Pokemon receives a habitat, daily care, and a visible park routine.
4. **Assigned role** - The player chooses park work, expedition team, nursery, training, or rest.
5. **Growth** - Friendship, level, traits, and evolution conditions develop over time.
6. **Storage** - Optional and always the player's choice: a resident (or a newcomer that has no home yet) can be sent to the Storage, a box with limited slots (rules and numbers in 8.1). It leaves its park, its job and the team, costs no upkeep and is **frozen** exactly as it was (level, friendship, history, evolution progress); it cannot evolve until it is sent back to a park, and it still counts as owned in the Pokédex.
7. **Conservation release** - Optional release returns the Pokemon to the wild and grants research value (rules and numbers in 8.1). A Pokemon is released **only from Storage**: a resident is sent there first, and the confirmation is opened from its card there.

### 4.4 Duplicate design

Duplicates are useful because individuals can have different personalities, traits, jobs, expedition roles, and breeding value. They should never be treated as disposable upgrade material.

- Maintain multiple expedition teams with different roles and fatigue schedules.

- Use separate park assignments for habitat care, visitors, research, and construction.

- Breed for a desired personality or inherited trait.

- Complete family or behavior research that requires several observations.

- Release suitable Pokemon into conservation programs for tracking data and Research Points.

- Enable fair trading later, after anti-abuse and economy rules are proven.

> **FAN TRUST - No sacrifice or fusion loop**
>
> Do not require players to consume duplicate Pokemon to strengthen another one. The sanctuary theme is stronger when extra residents are cared for, assigned, traded, or released responsibly.

## 5. Expedition System

Expeditions convert park preparation into discovery. An expedition is **walked in real time** over a generated map (5.6), with visible choices, limited stamina, and a clear option to return safely with collected rewards. This is the park's expedition gameplay: the earlier five-node route is gone, and the node language of 5.2 below describes the same loop (resources, hazards, rest, encounters, return) as places on the map.

### 5.1 Team structure

| **Role**     | **Primary value**               | **Typical contribution**                              |
| ------------ | ------------------------------- | ----------------------------------------------------- |
| **Battler**  | Controls dangerous encounters   | Damage, defense, status effects, and protection.      |
| **Scout**    | Improves information and rarity | Reveals nodes, tracks species, avoids hazards.        |
| **Healer**   | Extends safe expedition length  | Restores stamina and removes negative status.         |
| **Gatherer** | Improves material output        | Finds food, crafting materials, and hidden resources. |
| **Charmer**  | Supports peaceful catches       | Calms timid Pokemon and improves trust actions.       |

A team can include any combination of three. A balanced team is reliable; a specialized team creates higher risk and stronger rewards. Species can support more than one role, but each individual should have one primary identity in the MVP.

### 5.2 Route structure

1. **Choose biome** - Select a region, difficulty, weather, and expedition objective.
2. **Prepare** - Equip balls, food, medicine, tools, and one limited-use support item.
3. **Travel the map** - Walk between resource sites, routes that need the right type, camps, hazards, and wild Pokemon.
4. **Manage risk** - Track team stamina, supplies, injuries, and the distance to a safe exit.
5. **Resolve encounter** - Battle, observe, feed, rescue, distract, or withdraw.
6. **Return** - Bring back residents, materials, research, clues, and route progress.

### 5.3 Encounter types

| **Encounter**            | **Player decision**                                          | **Possible reward**                                         |
| ------------------------ | ------------------------------------------------------------ | ----------------------------------------------------------- |
| **Wild Pokemon**         | Choose a catch approach based on temperament and team roles. | New resident, research, or future encounter bonus.          |
| **Environmental hazard** | Spend tools, use a type advantage, or take a safer path.     | Materials, route access, or avoided fatigue.                |
| **Injured Pokemon**      | Use medicine, carry it home, or call specialist support.     | Rescue bond, reputation, and unique individual history.     |
| **Research sighting**    | Observe without disturbing the Pokemon.                      | Pokédex detail, behavior data, and rare spawn clues.        |
| **Resource site**        | Gather now or preserve supplies for deeper travel.           | Food, crafting materials, or evolution items.               |
| **Story event**          | Make a choice tied to the region or legendary quest.         | Quest progress, persistent world change, or special access. |

### 5.4 Catching model

Catch chance should be understandable enough that preparation feels meaningful. The exact calculation can remain hidden, but the interface should show a confidence level and explain the strongest factors.

| **Factor**                   | **How it helps**                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| **Pokemon condition**        | Lower health or safe status effects can improve a battle-based catch.                         |
| **Temperament and mood**     | A timid Pokemon may prefer calm observation; an aggressive one may require control.           |
| **Ball and equipment**       | The ball tier multiplies the odds (Poké x1, Great x1.5, Ultra x2, Master always); other tools can follow. |
| **Food or bait**             | Preferred berries and meals can create trust without combat.                                  |
| **Team role and friendship** | Charmer and Scout actions become stronger when the acting Pokemon trusts the player.          |
| **Weather and time**         | Some species are more comfortable or more available under specific conditions.                |
| **Park readiness**           | Having a suitable habitat provides a small trust bonus and prevents irresponsible collection. |

> **SCOPE DECISION - Recommended battle depth for MVP**
>
> Use lightweight turn-based encounters with two active skills per Pokemon, type advantage, a small number of status effects, and clear retreat. The game is about preparation and bonds, not reproducing a full competitive battle system.

#### Implemented catching scene (the park)

Rules: `js/park/catch.js` (the scene), `js/park/balls.js` (ball tiers), `js/park/catch-help.js` (notes, guidance, help); every number: `js/park/catch-config.js` and the `BALLS` table. Tests: `tests/park-catch.test.cjs`, `tests/park-ui.test.cjs`.

**Odds.** Low (under 30%), Fair (30-49%), Good (50-74%), Excellent (75%+), always with the listed reasons ("What affects the odds?"). Befriend uses the odds without a ball. Throwing a ball shows the odds WITH that ball, and the ball bonus is one more listed factor (for example "+21% Ultra Ball: x2 on the other factors").

**Ball tiers.** Chance of a throw = the scene's odds x the ball's multiplier, capped at 97% (a Great or Ultra Ball never makes a catch certain). A better ball never lowers the odds (a test checks it over the whole range).

| Ball | Multiplier | Where it comes from | Reputation rank | Carry cap | Per trip |
| ---- | ---------- | ------------------- | --------------- | --------- | -------- |
| **Poké Ball** | x1 | Shop (15 coins), found on the trail; what an old save's single `balls` count becomes | 1 | 999 | up to 8 |
| **Great Ball** | x1.5 | Workshop: 2 balls for 50 coins + 3 research + 4 berries (10% of the balls found on the trail are Great) | 2 (Community Park) | 99 | up to 8 |
| **Ultra Ball** | x2 | Workshop: 2 balls for 120 coins + 10 research + 8 berries | 3 (Regional Reserve) | 99 | up to 8 |
| **Master Ball** | always catches | Workshop: 1 ball for 1500 coins + 150 research + 60 berries | 5 (World Sanctuary) | 1 | 1 |

The Master Ball is a milestone item: one very costly recipe at the top rank, one carried at a time, never chosen by the default pack. Its one exception: it cannot catch a legendary or mythical Pokémon (`leg` in the Pokédex data); those must be won over with trust. The scene suggests a better ball when the odds with the chosen one are Low: the cheapest owned ball that reaches Good, else the best owned one, and a Master Ball only when nothing else lifts the odds out of Low.

**Packing.** An expedition carries at most **8 balls in all** (and at most 1 Master Ball), any mix of tiers chosen with steppers in the pack section of the Expedition popup (the Bag shows what is packed and links there). The default is the cheapest balls first (Poké, then Great, then Ultra). The walk only knows the total; the record keeps the tiers (`pack.tiers`, `ballsUsed`) and the trip's end charges the tiers that were thrown. Found balls come home as Poké Balls (each has a 10% chance to be a Great Ball, seeded per trip).

**Knock out.** The way out of a fight that cannot be won with a ball, so the player never gets stuck. It is open when the wild Pokémon is at **25% health or less**, and at any health when the bag holds **no ball**. In the second case the team wears it down at a cost of 1 stamina for each member who acts (never below 0, nobody faints). A confirm step says that it will NOT be caught. The wild Pokémon faints, recovers and runs off (nothing is hurt for good). The team gets a small reward, paid when the trip ends, that shrinks for each earlier knock out of the same species (the park remembers them in `ko`):

| Earlier knock outs of the species | Research | Berries | Experience (each team member) |
| --------------------------------- | -------- | ------- | ----------------------------- |
| 0 | 3 | 2 | 4 |
| 1 | 2 | 1 | 3 |
| 2 | 1 | 1 | 2 |
| 3 or more | 0 | 0 | 1 |

A catch pays 5 research, reputation and the Pokémon itself, so a knock out always pays less. For the walk a knock out is a plain "left": the clue and the sighting are recorded once by the walk. The striker's skill counts as used and, when the team wears the Pokémon down, damage taken counts for the evolution achievements.

**Shiny Pokémon.** A wild Pokémon may be a shiny (rare, earned through the Shiny Sign, cosmetic only): the odds do not change, a knock out of one asks twice, see section 21.

**Never a dead end.** At any moment the player can back away, and while the scene is open the "what to do" line points to at least one valid action (a test plays thousands of random scene states and follows the advice to the end of the scene).

**Notes and guidance.** Every action has a note: what it does, its cost, its cooldown (none exist yet, and it says so), which temperaments and types it works best and worst against, the type multiplier against THIS wild Pokémon, how it changes the catch odds, and its expected effect before it is committed. Notes show on hover, on keyboard focus (`aria-describedby` carries the same words), and on a tap of the (i) button for touch; closed actions stay focusable so their note says why. Touch targets are 44 px and sentences use the readable font. The temperament is never given away in a note before the player has observed it or has a Scout. A short "what to do" line reacts to the situation (for example "This Pokémon is timid: try Observe or Offer a berry", "It is low on HP: throw a ball now", "No balls left: Knock out or retreat"), and a Help button explains odds, balls, patience, turns, the knock out and backing away.

### 5.5 Fatigue and roster variety

Expedition stamina creates natural rotation. A tired Pokemon can still live in the park, but should recover before another demanding trip. High happiness, proper habitats, the Care Center, and healer assignments shorten recovery.

### 5.6 Real-time exploration

> **OWNER DECISION - Expeditions are walked, not clicked**
>
> The five-node route of the vertical slice becomes a real-time walk over a generated top-down map. The team of three explores, finds resources, sees wild Pokemon roaming, and chooses how to meet them. Depth is MEDIUM: roles, stamina, supplies, ability cooldowns, status effects, and **type matchups that change which routes are open**. Everything in 5.1-5.5 still applies: caring and peaceful solutions matter as much as battle, retreat is always possible, and failure never removes a Pokemon.

The module lives in `js/explore/` (data in `config.js`, one small file per system) with its own test page `dev-explore.html` and tests `tests/explore.test.cjs`. It reuses the PokéSurvivor camera, tile painter, sprites, input, touch, gamepad, and FX. **It is now the park's expedition gameplay**: every expedition started from a park is played with it, through the adapter in 5.6.13 and the host layer in 5.6.15. Nothing in the module knows about the park save.

#### 5.6.1 Map generation

The map is a **pure function of (seed, biome, size)**: the same triple always gives the same tiles, props, gates, resources, hidden items, hazards, camps, and wild spawn points. Size is about 80x80 tiles (allowed 56-96). The run stores only the seed, so a reload cannot re-roll anything.

1. Place 9 clearings ("nodes") on a jittered 3x3 grid. The start node is in the bottom row and the return node in the top row.
2. Join neighbours with L-shaped corridors. A random spanning tree is always **open**: the start, the return gate, and every ungated resource are reachable with no special type, so progress can never be blocked.
3. Extra corridors form loops. Each loop is open (30%), a **ford** (25%, wading shortcut, only where water exists), or **gated** (45%, an obstacle that a matching type opens). Gated loops are shortcuts, never the only way.
4. Two or three **sealed pockets** hang off clearings behind an obstacle. A pocket holds a rich cache, a hidden item, or the injured Pokemon. A pocket is only reachable when the team can open its obstacle.
5. Terrain is then roughened (organic edges, ponds), and the features are placed: gates, camps, resource sites, hidden items, hazard zones, wild spawns, one rare sighting, one landmark, and optional rescue. Last, props are placed and the whole map is checked by flood fill (props that would block a route are removed).

| Biome      | Palette (G.Tiles) | Clearing size          | Hazards (weight)                         | Resources (weight)                  | Weather (weight)                         |
| ---------- | ----------------- | ---------------------- | ---------------------------------------- | ----------------------------------- | ---------------------------------------- |
| **Meadow** | Eternal Meadow    | Large, open            | Thorns 2, Poison marsh 1                 | Berries 4, Herbs 2, Wood 1, Cache 1 | Clear 4, Rain 2, Heat 1, Fog 1, Storm 1  |
| **Forest** | Shady Forest      | Medium, dense trees    | Thorns 2, Poison marsh 2                 | Berries 3, Herbs 3, Wood 3, Cache 1 | Clear 3, Rain 3, Fog 2, Storm 1          |
| **Lake**   | Sea Grotto        | Large, ponds and fords | Poison marsh 1, Cold wind 1, Thorns 1    | Herbs 3, Berries 2, Wood 1, Cache 1 | Clear 3, Rain 3, Storm 2, Chill 1, Fog 1 |
| **Cave**   | Crystal Cave      | Small, narrow tunnels  | Lava edge 2, Poison marsh 1, Cold wind 1 | Ore 4, Cache 2, Herbs 1             | Clear only (indoors)                     |
| **Power Garden** | Volt Plant (Electric arena) | Small, clean-edged, a grid of aisles | Static field 4, Poison marsh 1, Lava edge 1 | Ore 3, Cache 3, Herbs 1, Wood 1 | Clear 4, Storm 3, Fog 1 |
| **Cold Reserve** | Eternal Glacier (Ice arena) | Large, frozen lakes | Cold wind 5, Thorns 1 | Ore 3, Herbs 2, Cache 2, Berries 1 | Chill 5, Clear 2, Fog 1 |
| **Swamp**  | Mangrove Bog (park palette) | Small, ragged edges, bog water everywhere | Poison marsh 5, Thorns 2 | Berries 4, Herbs 4, Wood 2, Cache 1 | Fog 3, Rain 3, Clear 2 |
| **Highland** | Windswept Highland (park palette) | Small flat terraces on narrow ledges | Thin air 4, Cold wind 3 | Ore 4, Herbs 2, Cache 2, Wood 1 | Clear 2, Chill 3, Fog 2, Storm 1 |
| **Coast**  | Sunny Shore (park palette) | Huge open beaches, wide paths | Surf 5, Thorns 1 | Wood 3, Berries 2, Herbs 2, Cache 2 | Clear 4, Rain 2, Fog 1, Storm 1 |
| **Desert** | Dune Sea (park palette) | Huge dunes, wide sand roads | Scorching sand 5, Lava edge 1 | Cache 3, Ore 2, Herbs 1, Wood 1, Berries 1 | Heat 4, Clear 3, Storm 1 |

**Each biome has its own SHAPE, not only its own colours.** The generator reads a few optional numbers of the biome's entry in `js/explore/config.js` (`BIOMES`); each has the value the first four biomes always used, so those four make exactly the maps they always made (a test keeps the digest of 20 of them): `blob` (how ragged the edge of a clearing is), `aspect` (stretch of a clearing), `loops` and `loopKinds` (how many extra corridors, and their open / ford / gated weights), `pockets`, `camps`, `hazN` and `hazR` (number and radius of the hazard zones), plus the older `nodeR`, `corridor`, `openness`, `ponds` and `pondR`. What each biome does with them (averages of 12 maps of 80 x 80):

| Biome | Clearings and ground | Water | Blocking (obstacles per map) | Camps | Hazard area (tiles) |
| ----- | -------------------- | ----- | ---------------------------- | ----- | ------------------- |
| Meadow | large, round, 48% open ground | 1% | 4.2: brambles, vines, boulders | 3 | 144 |
| Forest | medium, dense trees, 32% | 0% | 4.6: vines, brambles | 3 | 123 |
| Lake | large, ponds and fords, 40% | 2.6% | 3.9: deep water 4 of 16 | 3 | 123 |
| Cave | small tunnels, 25% | 0% | 3.7: dirt walls, boulders | 3 | 119 |
| Power Garden | small, regular, clean edges, 26% | 0% | 5.5: **powered gates** (an Electric type opens them), a grid of 6-7 extra corridors, 78% of them gated | 3 | 120 |
| Cold Reserve | large, frozen lakes, 36% | 2.3% | 4.3: deep water (an Ice type freezes a path), ice blocks | **4** (a place to warm up) | 112 |
| Swamp | small, ragged edges (`blob` 3.8), 29% | **6%** (9 bogs of radius 3.4-6) | 4.8: vines, mud walls, flooded paths; fords are 42% of the loops | **2** | 144 |
| Highland | small terraces (`aspect` 1.4 x 0.8), sharp cliffs, **narrow 2-tile ledges**, 23% | 0% | **6.5, the most**: chasms 4, boulders 4; 82% of the loops are gated; 3-4 sealed pockets | 3 | 107 |
| Coast | huge open beaches, 5-tile roads, 52% | **7%** (7 pools of radius 3.6-6.4) | **2.5, the fewest**: deep channels; fords are 50% of the loops | 3 | 136 |
| Desert | huge dunes, 5-tile roads, 57% | 0% (one oasis) | 3.2: sand walls (Ground digs through), boulders | **2** | **279, the largest** (zones of radius 3-5.2) |

*Four new hazard zones* (5.6.7) belong to them. *Each biome has its own landmark*, drawn in code (hand-made art can replace it: `docs/ART_PROMPTS.md` 13.4): Standing Stone, Ancient Tree, Heron Rock and Crystal Cavern keep the generic altar; **Storm Pylon** (a steel lattice pylon with three coils, lit when surveyed), **Frost Obelisk** (an ice obelisk with carved rings), **Heart Mangrove** (a giant mangrove with fireflies), **Sky Cairn** (stacked stones and a pennant), **Tide Arch** (a sandstone sea arch in the shallows) and **Sun Ruin** (three columns and a sun disc). If a clearing has no room for the landmark or the rare sighting (a map with a lot of water), the other clearings are tried, so every map has both.

The fog of war reveals tiles around the team (vision radius in 5.6.3). Seen tiles stay dimly visible; unseen tiles are black. The minimap shows only what has been seen.

#### 5.6.2 Controls

One leader is controlled; the other two follow in a trail behind it with simple steering. Every action is available on keyboard, touch, and gamepad.

| Action                                              | Keyboard / mouse                                           | Touch                                              | Gamepad                   |
| --------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------- | ------------------------- |
| **Move**                                            | WASD or arrow keys                                         | Floating joystick anywhere (fixed joystick option) | Left stick or D-pad       |
| **Sprint**                                          | Hold Shift                                                 | Sprint toggle button                               | Hold right trigger        |
| **Interact** (gather, clear, rest, approach, leave) | E, Space, or Enter                                         | Tap the prompt box at the bottom                   | A                         |
| **Ability of member 1 / 2 / 3**                     | 1 / 2 / 3 (or click the button)                            | Ability buttons                                    | X / Y / B                 |
| **Switch leader**                                   | Tab                                                        | Tap a member card                                  | Left bumper               |
| **Eat a berry / use medicine / drop bait**          | B / M / T (or click the row in the Pocket)                 | Tap the row in the Pocket                          | Right bumper eats a berry |
| **Open or close the Pocket**                        | I (or click the Pocket button, or the haul line)           | Pocket button, or the Haul pill                    |                           |
| **Retreat**                                         | R twice within 3 seconds (the first press asks to confirm) | Retreat button (tap twice)                         | Back / Select twice       |

#### 5.6.3 Stamina and supplies

Stamina has two layers. The **team energy pool** is spent by travel and actions and decides how long the trip can last. **Individual stamina** is each Pokemon's own bar (0-10, the park value); the pool drains it slowly, and what is left when the trip ends is what the park sees. A rested team starts with a full pool; a tired team starts with a smaller one (pool maximum = 40 + 60 x average individual stamina fraction).

| Item                                                                     | Value                                                                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Pool maximum                                                             | 100 (40 when the whole team is at 0 stamina)                                                                                               |
| Walk speed / sprint speed                                                | 88 / 150 world units per second (2.75 / 4.7 tiles per second)                                                                              |
| Walking drain / sprinting drain                                          | 0.06 / 1.1 energy per second; standing still is free                                                                                       |
| Wading drain (non-Water, non-Ice, non-Flying)                            | 0.25 energy per second, speed x0.65, applies Soaked                                                                                        |
| Open an obstacle with the right type / with a Tool / forced by a Battler | 1 / 2 / 6 energy                                                                                                                           |
| Gather at a resource site                                                | 1 energy                                                                                                                                   |
| Individual cost of the pool                                              | every energy spent costs each member 0.05 stamina; using an ability costs its user 0.5                                                     |
| Low energy (under 20%)                                                   | Tired on everyone: speed x0.88, ability cooldowns x1.3                                                                                     |
| Zero energy                                                              | Worn out: speed x0.6, no sprint. After 10 seconds without a berry, medicine, or camp the team heads home on its own: outcome **exhausted** |
| Vision radius (tiles)                                                    | 9 (cave 6.5, fog x0.65, Scout +1.5)                                                                                                        |

| Supply         | Use                                                                                                                                                                            | Rule                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| **Berries**    | Eat: +18 energy. Offer to a wild Pokemon. A camp rest uses one.                                                                                                                | Consumed. Shared with the park's berries.                        |
| **Medicine**   | Cures every status on the team and gives +8 energy. Tends an injured Pokemon.                                                                                                  | Consumed.                                                        |
| **Bait**       | Drop it: calm and curious Pokemon within 10 tiles walk to it, eat, and stay calm for 25 seconds with +20 trust. Aggressive ones come too (a risk). Territorial ones ignore it. | Consumed.                                                        |
| **Tools**      | Open a soft obstacle (bramble, vines, boulder, heavy block, dirt wall) for 2 energy with no matching type. Cannot cross gaps, deep water, or powered gates.                    | Consumed.                                                        |
| **Poké Balls** | Used by the encounter resolver (the catch scene), not by the walk itself. The walk knows the total; the park packs and charges the tiers (see 5.4).                          | Consumed by the park's catch scene; reported back in the result. |

Resources found: Berries, Herbs, Ore, Wood, Coins, Poké Balls, and Research Points. Supplies are passed in at the start and reported back with what was used.

**Teaching the first walk** (`session.setTips`, `hud.js`). The host (`explore-host.js` `begin`) switches on a small **FIRST WALK** strip when the park save has no `flags.walk_tips_seen`: the controls in five or six lines (move, interact, abilities, the Pocket, the haul and the return gate, retreat; one wording for a keyboard and one for touch). A tap on it, or `C.TIPS.autoSec` (45) seconds of walking, hides it and calls the host once, which saves the flag and never shows it again in that save. It is render-only state (never in the walk's save) and `dev-explore.html?tips=1` shows it for a look.

**The Pocket** (`hud.js` `drawPocket`, numbers from the pure `Objectives.pocket(sess)`; open state `session.pocketOpen()`, render-only and never saved, `C.POCKET.openFor` = 15 s). One panel answers "what do we have?" during the walk, in two parts:

- **Carried in**: the five supplies with their count (a row is tapped to use it: berries, medicine and bait, the same `item` input as B / M / T; tools are spent by obstacles and balls by the catch scene), the team energy bar, and what weighs on the team with its speed cost (an injured Pokémon on the back -15%, Tired -12%, Worn out -40%). What was brought is charged when the trip ends, only for what was used (the free field kit is not charged).
- **Gathered this trip**: exactly `Objectives.haul(sess)`: every kind picked up with its count (coins also as haul units, research marked "on top"), clues (and species), rare sightings, hidden items and sites gathered, and the bar of the haul (the trail bonus line). Evolution items are not shown: they are rolled when the trip ends and listed in the report.
- **Rules under it** (the same numbers as the result): gathered goods count toward the trail bonus (berries, herbs, ore, wood, balls, 1 per 10 coins; research on top), a retreat keeps everything gathered, running out of energy keeps `REWARD.exhaustedKeep` (75%).
- **Entry**: a Pocket button (a bag and the word; "I" on a keyboard) replaces the old row of supply chips, so the phone bar has one control instead of five; a pulsing dot on it says the team is low on energy and a berry or medicine could help. A tap on the haul line of the objectives (the Haul pill on a phone) opens the same panel. It has a close button, closes after 15 s without a use, and never pauses the walk. Desktop: two columns beside the button; a phone: centred (two columns on its side, one in portrait), the rules dropped if the screen is too short.

#### 5.6.4 Roles and abilities

Each member uses the ability of its role with the number key of its slot. Abilities cost team energy and a short cooldown. A member below 1 stamina is **spent** and cannot use its ability. Friendship and level make abilities slightly better: effect x(1 + level/200 + friendship/500), cooldown x(1 - friendship/500).

| Role         | Ability       | Cooldown | Energy | Effect                                                                                                                                                                                               |
| ------------ | ------------- | -------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scout**    | Spot          | 18 s     | 3      | Radius 11 tiles: reveals wild Pokemon with their temperament and awareness cone for 40 s, reveals hidden items (radius 9), and marks hazard zones and fog. Also +1.5 vision passively.               |
| **Healer**   | Soothe        | 28 s     | 0      | Radius 5 tiles: +16 energy, clears every status on members in range, and tends an injured Pokemon in range (rescue without medicine). Camp rests are +50% stronger.                                  |
| **Gatherer** | Forage        | 24 s     | 3      | Radius 8 tiles: reveals hidden items, and for 25 s yields are x1.5. Passively +20% resource yield (rounded up).                                                                                      |
| **Charmer**  | Calm          | 22 s     | 3      | Radius 7 tiles: wild Pokemon stop fleeing, chasing, or guarding for 25 s and gain +20 trust (carried into the encounter).                                                                            |
| **Battler**  | Power Through | 20 s     | 5      | If a soft obstacle is within 2.5 tiles it is cleared whatever the team's types. Otherwise aggressive and territorial Pokemon within 6 tiles are driven off for 25 s (they go home and stop chasing). |

#### 5.6.5 Type-matchup traversal

Obstacles are drawn with the icons of the types that open them, and a prompt explains why something is blocked ("Needs a Fire type; no Fire type on this team"). If **any** healthy team member has a matching type, interacting next to the obstacle opens it for good (the matching Pokemon does the work). Soft obstacles can also be opened by a Battler's ability or a Tool; hard ones need the type.

| Obstacle           | Opened by (verb)                                        | Other ways    | Typical use               |
| ------------------ | ------------------------------------------------------- | ------------- | ------------------------- |
| **Thorn brambles** | Fire (burns)                                            | Battler, Tool | Shortcuts, berry thickets |
| **Tangled vines**  | Grass (cuts), Bug (snips)                               | Battler, Tool | Shortcuts, herb pockets   |
| **Boulder**        | Rock, Fighting (smash)                                  | Battler, Tool | Shortcuts, ore pockets    |
| **Heavy block**    | Psychic (moves it)                                      | Battler, Tool | Pockets                   |
| **Dirt wall**      | Ground (digs a tunnel)                                  | Battler, Tool | Cave shortcuts            |
| **Chasm**          | Flying (carries the team over)                          | None          | Pockets, shortcuts        |
| **Deep water**     | Water (ferries), Ice (freezes a path), Flying (carries) | None          | Lake shortcuts, pockets   |
| **Powered gate**   | Electric (powers it)                                    | None          | Pockets, shortcuts        |

Other type effects on the walk: Water, Ice, and Flying types are not slowed or soaked by shallow water; the hazard immunities are in 5.6.7; Electric types absorb lightning; Water types are refreshed by rain.

#### 5.6.6 Wild Pokemon by temperament

Wild Pokemon are placed by the map (never rolled during play), wander around a home point, and notice the team through an **awareness cone** (view distance, field of view). Only a **sprinting** team is heard (the hearing radius below, doubled); walking is quiet, so a patient team can come up behind a shy Pokemon. At most 8 wild Pokemon within 28 tiles of the team are simulated at once; Pokemon left far behind stop what they were doing and wait at home. Contact (any member touching it, or pressing interact within 2.2 tiles) starts an **encounter**: the session pauses and the park's catch scene decides the outcome. A Pokemon that has been met keeps its distance for 25-60 seconds.

| Temperament     | View / field of view / hearing (tiles, sprinting only)  | Behaviour                                                                                                                                                                                                                                                                                                                                      | How to meet it                                                                                  |
| --------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Timid**       | 7 / 140 degrees / 3                                     | Flees at 128 speed once it notices, until 12 tiles away, then goes back to wandering.                                                                                                                                                                                                                                                          | Approach slowly from outside its cone; Charmer or bait; observe from a distance for a sighting. |
| **Curious**     | 8 / 120 degrees / 3                                     | Approaches at 50 speed, stops 2.2 tiles away, sniffs. Backs off if you sprint close. Loses interest after 12 s.                                                                                                                                                                                                                                | Stand still and let it come; offer a berry.                                                     |
| **Aggressive**  | 8 / 110 degrees / 4                                     | Chases at 112 speed (faster than walking, slower than sprinting) up to 14 tiles from home; gives up after 6 s without seeing you. Contact is an **ambush**: -6 energy, a status from the attacker's type (Fire burns, Poison and Bug poison, Water soaks, anything else slows the member it hit), and the encounter offers fewer calm options. | Sprint away, Battler's Power Through, Charmer's Calm, or fight.                                 |
| **Territorial** | 6 (guard radius 5.5) / 360 degrees inside the guard / 0 | Warns for 2.5 s when you enter its guard circle, then chases at 100 inside it only. Guards a resource site.                                                                                                                                                                                                                                    | Detour around the circle, Calm, Power Through, or accept the ambush.                            |
| **Calm**        | 4 / 100 degrees / 2                                     | Wanders and never flees or chases.                                                                                                                                                                                                                                                                                                             | Walk up and choose any approach.                                                                |

Approaches offered to the encounter: Observe quietly, Offer a berry, Calm it down (Charmer), Light battle, Back away. The recommended ones depend on the temperament. A rare sighting Pokemon is timid and only has to be **observed** (stay within 8 tiles for 4 s without being noticed). The wild list of a trip and its rare sighting come from the park (`rules.wildPool`, `rules.rarePool`, and `rules.wildSpread` for a version-2 trail: a species already placed counts for a tenth, `WILD.repeat`, see 9.1); without them the module uses its own biome lists.

**Pack leaders (F-GRP, built).** A wild Pokémon of a **leader species** is met at the head of a pack: `explore/config.js GROUPS` (Bisharp with 2 Pawniard, Primeape with 2 Mankey, Houndoom with 2 Houndour, Fearow with 2 Spearow), switched on by the park for every walk (`rules.groups`; a walk resumed from before has none). `Wild.create` adds the followers next to the leader's home (ids from 100: above the map's spawns, below the legend guardian's 990; they carry `follow`, `slot` and never `obs`, so they are never a sighting of their own). They have no decisions of their own: each step they walk to a formation slot (`PACK`: 1.1 tiles behind the leader, 0.9 tiles apart) at the pace of the leader's own state (stroll, chase, flight), stand still near it and vanish if it is gone. They are not in the active list, so they are never an encounter and the Approach hint, the Scout and Charmer abilities skip them; the leader is the encounter and its payload carries `group: { dex, name, n }`. The park keeps `{ dex, n }` in the scene (`enc.group`, repaired on load), shows a "Leads 2 Pawniard" chip, and every catch odds of the scene lose `CatchConfig.GROUP.odds` = 0.04 per follower (a listed factor: "Its pack of 2 Pawniard stands behind it"). Catching the leader or its getting away scatters the pack; any end of the meeting notes the followers as sightings; backing away leaves the pack with its leader. A leader's label says "leads a pack". The achievement `defeat_bisharp_leaders` still counts the park's knock outs of Bisharp (6.3), which are now all pack leaders in a new walk.

**Time of day (F-TOD, built).** `rules.tod` = `day`, `dusk` or `night` is given by the park from the clock hour the trip LEFT at (`Wild.todOf(hour, biome)`: dusk from 18:00 with `WildConfig.DUSK`, night 20:00 to 06:00 with `NIGHT`, nothing indoors), so the record decides and a saved walk looks the same when it is resumed at another hour. The walk draws it in screen space after the weather (`drawTimeOfDay`: a tint, a darker edge and a soft glow round the team; `config.js TOD` has the colours), the HUD line and the start message name it, and the Expedition popup says Dusk or Night on a trip under way. It changes how the walk LOOKS only: map, Pokémon, rolls, results and every number are exactly what they were (the species that come out at night were already tied to the same hour by their pool conditions, 8.1).

#### 5.6.7 Hazards, weather, and status effects

| Hazard zone      | Effect while inside                                                                               | Immune types          |
| ---------------- | ------------------------------------------------------------------------------------------------- | --------------------- |
| **Poison marsh** | Poison (20 s), 0.45 energy per second for the whole team (a third per member inside), speed x0.85 | Poison, Steel, Flying |
| **Lava edge**    | Burn (12 s), 0.9 energy per second                                                                | Fire                  |
| **Thorn patch**  | Slow (6 s), 0.7 energy per second, speed x0.8                                                     | Grass, Flying         |
| **Cold wind**    | Slow (8 s), 0.6 energy per second, speed x0.9                                                     | Ice, Fire             |
| **Static field** (Power Garden) | Slow (6 s), 0.6 energy per second, speed x0.88                                      | Electric, Ground, Steel |
| **Scorching sand** (Desert)     | Burn (5 s), 0.55 energy per second, speed x0.9                                      | Fire, Ground, Rock, Flying |
| **Thin air** (Highland)         | Slow (6 s), 0.5 energy per second, speed x0.9                                       | Flying, Dragon, Fighting, Rock |
| **Crashing surf** (Coast)       | Soaked (8 s), 0.4 energy per second, speed x0.85                                    | Water, Flying, Ice    |

| Weather   | Effect                                                                                                         | Who is spared or helped                                       |
| --------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Clear** | None                                                                                                           |                                                               |
| **Rain**  | Non-Water members become Soaked after 12 s outdoors; wild notice range x0.85                                   | Water types gain 0.1 energy per second                        |
| **Storm** | Rain, plus a lightning strike every 14-24 s that is telegraphed for 1.6 s; a hit gives Slow and costs 5 energy | Electric types absorb it (+4 energy); Ground types are immune |
| **Fog**   | Vision x0.65; wild notice range x0.7                                                                           |                                                               |
| **Heat**  | +0.04 energy per second for everyone                                                                           | Fire, Rock, Ground, Water                                     |
| **Chill** | Speed x0.92, +0.05 energy per second                                                                           | Ice, Fire                                                     |

| Status     | Duration                                  | Effect                                                               | Cured by                              |
| ---------- | ----------------------------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| **Burn**   | 12 s                                      | 0.55 energy per second per afflicted member                          | Soaked, Healer, medicine, camp        |
| **Poison** | 20 s                                      | 0.4 energy per second per afflicted member                           | Healer, medicine, camp                |
| **Slow**   | 8 s                                       | Speed x0.65                                                          | Time, Healer, medicine, camp          |
| **Soaked** | 15 s                                      | 0.12 energy per second per afflicted member; turns Slow in cold wind | Time, camp (Fire types dry it faster) |
| **Tired**  | While energy is low or stamina is under 2 | Speed x0.88, cooldowns x1.3                                          | Camp, berries                         |

Statuses are tracked per member and always shown with an icon and a three-letter label (never colour alone).

#### 5.6.8 Camps

Two or three camps are placed along the route. A camp is a safe spot: aggressive and territorial Pokemon will not enter its circle (4.5 tiles). Resting takes 5 seconds and **cures every status**, restores +35 energy (+52 with a Healer) and +2 stamina to each member (+3 with a Healer), and uses 1 berry; with no berries the rest still works at half strength. Each camp can be used twice.

#### 5.6.9 Objectives and retreat

| Objective                 | Kind                        | Completion                                                                                                                | Reward                                                           |
| ------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **Haul** | Main                             | Leave through the return gate carrying at least 6 resource units (smaller hauls still come home, just without the bonus). | Trail bonus: +10 coins, +1 research, +1 reputation hint          |
| **Rare sighting**         | Optional                    | Observe the rare Pokemon (or meet it)                                                                                     | +3 research, a clue, a sighting                                  |
| **Landmark**              | Optional                    | Stand at the landmark and survey it for 3 s                                                                               | +3 research, reveals the nearby map                              |
| **Rescue**                | Optional, sometimes present | Heal the injured Pokemon (medicine or Healer's Soothe), or carry it to a gate (speed x0.85)                               | +3 research, +2 reputation hint, a rescued Pokemon in the result |

**Retreat is always possible.** Leaving through either gate is free (**returned**). The Retreat command works anywhere and recalls the team at once (**retreated**); it costs a walk-back of 0.03 stamina per tile to the nearest gate (at most 2.5 each) and keeps every resource. Running out of energy for 10 seconds ends the trip as **exhausted**.

#### 5.6.10 Rewards

The result keeps resources, clues, sightings, caught or rescued Pokemon, and a reputation hint. Hidden items and pockets are the main source of rare finds. Research Points come from sightings (+1 per new species, at most 3), relics, objectives, and the landmark.

| Outcome       | Resources               | Other                                                       |
| ------------- | ----------------------- | ----------------------------------------------------------- |
| **Returned**  | All kept                | Trail bonus when leaving by the return gate with the haul   |
| **Retreated** | All kept                | Walk-back stamina cost                                      |
| **Exhausted** | 75% kept (rounded down) | The team limps home; clues, sightings, and catches are kept |

#### 5.6.11 Failure rules

- A Pokemon is **never** removed, lost, or fainted by an expedition. Stamina cannot go below 0 and wild contact only costs energy and stamina.
- Failing costs supplies, energy, and some resources (exhausted), never progress that is already banked: catches, rescues, clues, and sightings are kept in every outcome.
- An encounter that ends with the wild Pokemon fleeing leaves a clue (+1) instead of a loss.
- The run state is deterministic and serialisable: closing the page and resuming reproduces the same future, so a bad roll cannot be re-rolled and a good one cannot be farmed.

#### 5.6.12 Accessibility and mobile controls

- Every obstacle, hazard, status, and wild temperament has an icon and a text label; colour is never the only signal. Blocked routes explain the missing type in words.
- Small text uses the sans-serif font; HUD scale follows the viewport. The compact layout (phones) shows member icons, a single energy bar, and big (at least 48 px) ability, interact, sprint, and retreat buttons placed for thumbs. Floating joystick by default, fixed on request.
- Reduced motion (the existing "calm" setting) removes camera shake and ring flashes. Sprint is a toggle on touch (no holding). No action needs precise timing: abilities have cooldowns, not reaction windows, and encounters pause the world.
- The pause button is always visible; all text is English source text ready for the localisation step.

#### 5.6.13 Adapter interface

```js
const session = G.Explore.start({
  seed, // integer, stored by the caller with the expedition
  biome, // 'meadow' | 'forest' | 'lake' | 'cave'
  region, // park region id (echoed in the result)
  team: [{ id, dex, role, level, friendship, stamina, types }], // exactly three
  supplies: { berries, balls, medicine, bait, tools },
  rules: { size, weather, wildPool, objectives, legend }, // all optional (legend: the guardian of a legend trail, 9.3: { active, guardian: { dex, name?, spot? } })
  onEncounter(e) {}, // { wildId, dex, temperament, approachOptions, position, ambushed, modifiers }
  onFinish(result) {}, // see below
});
session.update(dt, input); // input from G.Explore.Team.readInput() or built by hand
session.draw(ctx);
session.resolveEncounter({ outcome, caught, suppliesUsed }); // 'caught' | 'calmed' | 'observed' | 'fled' | 'left'
const data = session.serialize(); // plain JSON, small
const again = G.Explore.resume(data, callbacks);
```

`result` = `{ outcome: 'returned'|'retreated'|'exhausted', trailComplete, resources: { berries, herbs, ore, wood, coins, balls, rp }, team: [{ id, dex, staminaStart, staminaLeft, staminaCost, status: [] }], staminaCost: { id: n }, statusLeft: { id: [] }, suppliesUsed, suppliesLeft, clues: { dex: n }, sightings: [dex], caught: [{ dex, lvl, method }], rescued: [{ dex }], objectives: { id: bool }, reputation, summary: [lines], seed, biome, region, timeSec }`.

The park integration step maps `team[i].staminaCost` to resident stamina, `resources` to the park stock, `suppliesUsed` to its balances, `clues` and `sightings` to the Pokedex data, `caught` to its catch result, and `reputation` to its reputation rank.

#### 5.6.14 Tuning data

All numbers above live in `js/explore/config.js`. `tests/explore.test.cjs` checks the rules (determinism, route connectivity, type traversal, stamina accounting, abilities, temperaments, statuses, camps, objectives, serialisation, and the failure rules), so tuning cannot silently break them.

#### 5.6.15 Park integration (host layer)

`js/park/explore-host.js` runs the walk for the park; `js/park/expedition.js` owns the expedition record and what it brings home; `js/park/catch.js` is the encounter scene.

- **One scene at a time.** While the walk is on screen the park scene is freed (map, actors, baked canvas) and rebuilt clean afterwards. The walk borrows the shared camera and the `G.Game` stub only while it is shown, and every listener is installed once, so repeated trips do not leak (checked with 20 start-and-finish cycles). The pause menu offers Resume, **Save and continue later**, and Retreat (asks twice). A trip saved this way, or interrupted by a reload, comes back on the pause menu exactly where it was; an open encounter comes back as the same scene.
- **Launch.** The team comes from the residents (id, species, role, level, friendship, stamina, types, name). The biome, region and weather of the day follow the park (weather ids are mapped to the walk's, table in `explore-host.js`); `rules.wildPool` is the region's wild list in `biomes.js`. Berries (at most 12) and balls (at most 8 in all, any mix of tiers, see 5.4) are packed from the shared stock and charged only when the trip ends; a free field kit (1 medicine, 1 bait, 1 tool) is added. The seed is random and stored.
- **Encounters.** The walk's encounter opens the park's catch scene over the map. `territorial` plays as aggressive. An **ambush** lowers the odds (-15%) and the Pokémon's patience, with the reason listed; being calmed beforehand adds +10%; the walk's trust and clues carry over; the walk's closed approaches (for example Observe while ambushed) are closed in the scene with the same reason. The scene has its own bag, stamina copy and luck, and ends as `caught`, `calmed` (backed away after calming), `observed` (after a quiet look), `fled` or `left`, reporting the supplies used and each member's stamina cost.
- **Result.** Resident stamina is what the walk left (away residents do not rest at home). Berries, coins and research are added; found balls are added (Poké Balls, a few Great) and used supplies subtracted, the balls tier by tier; what knock outs paid (research, berries, experience) is added; herbs, ore and wood go into the Bag as materials (at most 99 of each: what does not fit is sold at the gate for the conversion rate, 2, 3 and 1 coins each, so nothing is wasted), and the supplies the player packed on top of the free field kit (medicine, bait, tools) are charged only for what the walk used beyond that kit. Caught Pokémon arrive in the park the trip left from, or wait in the pending list (never lost; only when even that list is full is one released for research). Rescues give each team member +3 friendship and a history line. Clues are added to the park's, sightings to its Pokédex. Reputation: the park's own +1 for a completed trail, plus the walk's hint for the optional objectives only; catches and new residents are the park's own, so nothing counts twice. The evolution system is fed (steps of the lead at 4 per tile, party achievements, experience, friendship); evolution items turn up at gathered resource sites (18% at a berry bush, 40% elsewhere, +10% with a Gatherer, 6% of finds rare, at most 2 per trip). A trip that made no stop at all does not count as completed.
- **Saves.** The record is `{ v, seed, park, region, weather, team, at, pack, run, enc, caught, loot }`; `run` is `session.serialize()` (a few KB, capped at 120,000 characters). On load every field of the saved walk is shape-checked and size-capped; anything corrupt or foreign is dropped, the team returns to the park untouched with a clear notice, and nothing is refunded.

#### 5.6.16 Markers and hand-made art

The walk tells the player where things are with seven small markers (`js/explore/markers.js`, numbers in `config.js` `MARKERS`; the pictures are `icons/mark-*`, see `docs/ART_PROMPTS.md` section 11). The module receives them only through the optional art hook (`G.Explore.Config.setArt`, group `icons`) and never depends on `js/park`; without a picture each keeps a code-drawn shape, so nothing changes in `dev-explore.html` alone.

- **Leader**: a triangle bobbing over the team leader (smaller while it carries an injured Pokémon).
- **Injured**: over the tag of the injured Pokémon while it lies where it was found and its ground has been seen; gone while it is carried. When the rescue completes (healed on the spot, or handed over at a gate) a **rescued** marker shows for 3 seconds over the Pokémon, which stands up where it lay; a walk that is loaded already rescued never replays it.
- **Sighting**: binoculars over the rare Pokémon of the sighting objective while it is in sight or revealed by the Scout, with a progress ring while it is observed unnoticed.
- **Objective**: a flag over the landmark that is still to be surveyed (a small one on the corner of the injured and sighting markers), and the icon of the main line of the objective list. The other lines of the list use the sighting, landmark and injured pictures (the heart once the rescue is done); the tick stays in words.
- **Compass** (gate and landmark): when the target is off screen its picture sits on the edge of the screen, clamped inside the phone's safe areas and clear of the HUD, with a chevron toward the target and the distance in tiles; it fades in as the target leaves the screen and out as it comes back. The return gate is always known (the minimap shows it from the start), strong and pulsing once the haul of 6 units is complete or an injured Pokémon is being carried (leaving by either gate is always free, so it is never hidden); the landmark appears only after its ground was seen and until it is surveyed. Nothing is shown during an encounter, and the "calm" setting (reduced motion) shows every marker still.

## 6. Training, Friendship & Evolution

### 6.1 Training channels

- **Expedition experience** - Growth earned through safe participation, discovery, and encounter resolution.
- **Training Yard** - Focused role practice with limits that prevent instant power leveling.
- **Park work mastery** - Repeated jobs improve a small role bonus and create visible routine. **Built as role mastery** (feature program F-MAST; `facilities.js` `masteryOf` and `masteryEffect`, numbers in `facilities-config.js` `MASTERY`, pinned in `tests/park-decisions.test.cjs`): every Training Yard session adds one to the record of the role the resident holds (`r.cnt["practice:<role>"]`, once a day at most). The record becomes a tier: **Apprentice at 3 sessions, Skilled at 8, Master at 20**. A tier gives two small, permanent bonuses, only while the resident still holds that role: its **ability cooldowns on a walk 3%, 6%, 10% shorter** (`cdMul`, passed by the host with the traits, so a keen scout stacks with it and nothing goes under x0.6 with the partner) and its **park job 5%, 10%, 15% better** (`jobMul`, with the green-thumb trait). The profile shows the tier, what it gives and how many sessions the next one needs. Changing role starts that role's record from what was practised in it before; nothing is lost.
- **Bond activities** - Feeding, play, grooming, and calm time primarily improve friendship and happiness.

### 6.2 Friendship rules, the favourite partner and dialogue moments (implemented)

The rules of the design stay the promise: friendship rises through consistent care, compatible work, successful expeditions and player interaction; overwork, unsuitable habitats, repeated knockouts and neglected needs slow progress instead of causing harsh permanent loss; friendship unlocks small dialogue moments, animation variations, team bonuses and some evolution conditions; **a favourite partner can remain useful even when it is not the strongest combat option.** Pillar 3 (bonds over raw power) is what the feature is for: the partner is **chosen for love, never for power**, and nothing it unlocks reads a stat or a species.

Numbers are data in `js/park/bond-config.js`, the words in `js/park/dialogue-config.js`; the rules are `js/park/partner.js` (the partner, the tiers, the one bonus accessor, the moments, the save), `js/park/dialogue.js` (which line, a pure function), `js/park/talk.js` (the session: cooldowns, caps, queues) and `js/park/bubbles.js` (the speech bubble and the heart); the screens are `js/ui/park-bond-ui.js`; the visible behaviour is in `js/park/residents.js`.

#### Bond tiers

The tier is always read from the friendship value (nothing stores it). Any resident unlocks the **moments**, the **tone of its lines** and the **animation variations** by tier; only the partner gets the **team bonuses**.

| **Tier** | **Friendship** | **Name** | **Any resident** | **The partner also** |
| --- | --- | --- | --- | --- |
| 0 | below 40 | Acquaintance | polite, a little unsure lines | nothing yet |
| 1 | 40 | Friend | warmer lines, a bond moment, turns to look at you when picked | **leads the walk** by default; its park settles **+0.5 happiness** |
| 2 | 70 | Close friend | trusting lines, a second moment, a happy hop now and then | every team member's **ability cooldown x0.95** |
| 3 | 100 | Best friend | playful lines, a third moment | camp rests restore **+10%** to every member, **its own ability costs 1 less energy**, and it **stays near you** in the park |

#### The favourite partner

- **One slot for the account**, stored once in the park save (`partner: residentId | null`; a new game has none: the starter is not chosen for the player). It is set from a resident's profile (*Make partner* / *Clear partner*). Only a **resident that lives in a park** can be chosen, and not one that is **away on an expedition** (the button is off with the reason); a stored Pokémon cannot be (bring it out first). **Changing it is free.** If the partner is sent to **Storage**, released, or no longer exists, the slot clears by itself (`Partner.reconcile`, run by Storage, `commit` and `sanitize`); an expedition keeps it. A guardian can be a partner; it never goes on the walk, so only the lines apply to it.
- **The card.** The Park popup shows **Your partner** between the park switcher and the numbers: its portrait, name, tier chip (a heart and the tier's name, never colour alone), the friendship bar, *Next: Close friend at 70 friendship (n to go)* with what the tier gives the partner, its last line, **Talk** and *Profile...*. With no partner it explains how to choose one. In the scene the partner wears a small **heart** over its head (and over its name plate while it is picked; the optional picture `icons/mark-partner`, ART_PROMPTS 18; still with the calm setting).

#### The team bonus: one accessor, bounded, equivalence-tested

Every bonus goes through **`Partner.effect(p, key, o)`** (the pattern of `Research.effect`): keys `lead`, `cdMul`, `restMul`, `energyCut` (while the partner is on the expedition team `o.team`) and `parkHappy` (its park, `o.park`, while it is home). With **no partner, or with the partner not on the team, or below the tier, it returns the neutral value** (0, or 1 for a multiplier) and every hook leaves the plain number alone: the walk's input, the walk itself and the park's numbers are **exactly what they were** (tests compare the whole input of the walk and a 400-step play).

- **Leader.** `ExploreHost.input` puts the partner first in the team list it hands the walk (`Partner.leadOrder`; the others keep their order) and marks it `lead: true`; the walk's leader is the first member. The player can still switch leader on the trail (the walk's own control) and a walk already saved keeps its order.
- **Cooldowns x0.95** (tier 2): the existing optional `cdMul` input, multiplied with the member's own trait (keen scout x0.9): `Partner.combineCd` = `min(trait, max(0.6, trait x 0.95))`: **never below 0.6x**, never worse than the trait alone. There is no research key for cooldowns yet; a future one would join the same product under the same floor.
- **Camp rests +10%** (tier 3): the existing `restMul` input of every member, times its trait's, clamped to x2 by the walk.
- **One energy less** (tier 3): the partner's own ability costs its team energy minus 1, never below 0 (the new optional member input `energyCut`, 0 to 2; `abilities.js` `costOf`, also used by the ready check; an ability that costs nothing still costs nothing). *Decision:* the brief said "stamina cost -1"; a member's own stamina cost is 0.5, so the 1 is taken from the team energy the ability spends.
- **The park's mood** (tier 1): the partner's company adds **+0.5** to the happiness its residents settle at in the park it lives in (`tick`), only while it is home; numbers stay out of the scene.
- **Any role works.** A partner needs no role; whatever its role it gets its bonus, so a favourite that is not the best fighter stays useful.
- A walk that is **saved and resumed** keeps the optional numbers (`cdMul`, `restMul`, `energyCut` are now written by `serialize` only when they differ from 1 / 1 / 0, which also fixes traits being lost on a resume); a trip with none serialises exactly as before.

#### Dialogue: events, voices and lines

A line is chosen by **`Dialogue.line(resident, event, { day, counter, mem, partner, kind, vars })`**, a pure function of (resident id, park day, event, counter): the same inputs give the same line. The voice is the resident's **personality** (Curious, Calm, Energetic, Shy, Protective) in the **tone of its bond tier**. The common events have three tone groups (`a` tier 0, `b` tiers 1-2, `c` tier 3) of **at least 3 lines**; the rare events have two (`lo` tiers 0-1, `hi` tiers 2-3) of **at least 2**. In all: **21 events**, **572 voice lines** (Curious 115, Calm 115, Energetic 114, Shy 114, Protective 114: 54 of each in the six common events, 60 or 61 in the fifteen rare ones), plus **10** lines about the partner, **18** weather lines (six kinds), **36** type lines (all 18 types, 2 each), **34** species lines (17 starters and favourites) and **15** moment scripts. A tap or greeting uses a flavour line about **one time in four** (the species' own lines, else its type's), a friend mentions the partner about one time in three of its taps and greetings, and half of the weather remarks are about the weather itself.

| **Event** | **Who speaks, when** | **Groups** |
| --- | --- | --- |
| `tap` | the resident the player clicked in the scene, or *Talk* / *Say hello* | a b c |
| `greet` | the partner (else the closest friend of the park) when the park opens | a b c |
| `work`, `rest` | the resident given a job / stood down; quiet chatter of one that works or rests in the scene | a b c |
| `weather` | the partner (else the closest friend) when the park's weather **changed** (rain, sunshine, fog, cold air, storm, heat; `{weather}` is that word) | a b c |
| `return` | the partner if it was on the team, else the leader, when a trip ends **complete**; `return_retreat` (the team retreated) and `return_tired` (it ran out of energy) are their own cells; shown first in the report | a b c / lo hi |
| `rescue` | the same speaker when a trip rescued someone | lo hi |
| `catch`, `hatch`, `shiny` | the newcomer that joined (a shiny says its own lines); `{n}` is the park's residents | lo hi |
| `evolve_pre`, `evolve` | the resident whose scene begins / that evolved | lo hi |
| `request` | the partner (else the closest friend) when a request is claimed (`{n}` = requests so far) | lo hi |
| `gift` | the resident that was given a berry (`{item}`) | lo hi |
| `upkeep` | the partner (else the closest friend) when upkeep runs short, gently | lo hi |
| `store`, `withdraw`, `release` | the resident sent to Storage, brought out, or released (a farewell) | lo hi |
| `legend` | the partner (else the closest friend, never the guardian) when a legend answers or a guardian stays | lo hi |
| `bond1`, `bond2`, `bond3` | **bond moments**, below | scripts |

Rules every line obeys (`Dialogue.check()`, a test and the dev lab): at most **90 characters**, original and warm, a sanctuary tone (**no harsh or guilt-tripping line**: *abandon* and the like are forbidden words), nothing about another game, a brand or a real person (`BondConfig.FORBIDDEN`), never starts with a placeholder, **only the placeholders its event allows** (`{name}` the nickname or species, `{park}`, `{weather}`, `{item}`, `{n}`; `{partner}` only in the partner lines), no two lines the same, every weather id of every biome and all 18 types covered. Tier 0 is polite and unsure; tier 3 is playful and trusting.

**Selection and memory.** Never the same line twice in a row: each resident keeps the ids of its last **6** everyday lines **in the save** (`mem`; an id is a short hash of the text, so adding or editing a line needs no id); a goodbye or a hatch remembers for the session only, so a rule never rewrites a record. Counters per (resident, event) are session-only. A tap on the same resident is answered again only after **3 seconds**; unasked chatter (the weather, quiet muttering, the greeting) is capped at **5 bubbles a minute** for the whole park; a tap and the player's own actions are always answered. Tests run 1000 selections for every personality, tier and event: variety, no immediate repeat.

#### Bond moments

The **first time** a resident's friendship reaches tier 1, 2 or 3 (any resident of a park, whatever raised it): its history gets a line (*Became friends / close friends / best friends with the player*), a **memory** `{ tier, day }` is stored (at most 3; the text is regenerated from the table, never stored), the tier's bit is set in `bond.seen`, and a **moment** is queued. A moment is a small stacked popup *A moment with X*: its portrait, the tier chip, **3 or 4 short lines** (the personality's script for that tier; about 40 words; the first is narration), *Continue*; **Esc skips it**. A big jump (30 to 100) writes every tier it crossed but plays only the **highest**.

- **They never block anything.** At most one at a time; it opens only when **no popup is open, no walk, no catch scene, no edit mode and no expansion preview**, a moment after it is due (never over another popup; it waits). Skipping loses nothing: the moment stays in the profile under **Memories** (*Memories (n)*, each tier a button that opens it again, text only).
- **Account switch.** The Account popup has **Dialogue moments: on / off** right after the Sound card (default on, saved in the park save, `settings.moments`, not in `localStorage`). Off: no moment is queued, but the history lines and the memories are still written. Speech bubbles stay on either way.
- **No burst on migration.** A save from before version 18 and a **new game's first roster** mark the tiers they already reached as seen, silently (no history, memory or moment); the next tier is a real moment. A moment waiting in the session when the page is reloaded is lost (its memory is kept).

#### Showing the lines

- **Speech bubble** in the scene (`bubbles.js`): code-drawn in screen space, the game's readable sans at 13 px, wrapped to 190 px, with a tail, over the speaker (above its heart or name plate); **one at a time**, fading in and out and floating up a little; a line that arrives meanwhile waits in a queue of 3 (a tap takes the place), a stale one (20 s) is dropped. **With calm or reduced motion it does not float or fade slowly.**
- A **caption** above the popups (`#pk-voice`, top centre, 5 s) carries a line when a popup covers the scene or the speaker is not in the scene (a stored one, a return); the **report** opens with the partner's or the leader's words. A **polite live region** (`#pk-live`, `role="status"`, `aria-live="polite"`) reads every line to a screen reader (the caption is `aria-hidden` so nothing is read twice). The partner card and the profile show the last line in a text box with *Talk* / *Say hello*.
- **Sound.** A line plays `park.talk` (a very soft two-note chime) and the speaker's **synthesized cry very softly** (`EVENT_CRY`, why `talk`: quiet, never ducks the music; repeats of one species within 0.9 s are dropped, the chime has a 1.2 s gap); a moment plays `park.bond` (a rising arpeggio over a warm pad). See 19.

#### Animation variations

Only with the PMD sheets a species has (`Sprites.animName` falls back to Idle / Walk): **tier 1** residents *sometimes* (60%) turn to face down, towards the player, when picked; **tier 2** residents play a **joy flourish** now and then (every 40 to 90 s when happiness is at least 80) and after good news (a catch, a hatch, a claimed request): the first of its **Charge, Attack or Shoot** sheets once, rows facing down, a hop of 5 px (a species with none only hops); **tier 3** and only **the partner** stays within about 150 units of the player's focus (the middle of the view, else the gate) when it chooses where to wander (never while on duty, never out of its park, other residents unaffected). **At most 2 flourishes at once; none in the edit mode or a preview** (a flourish in progress ends); with **calm or reduced motion a flourish is still and instant**: no hop, no animation, only a small heart for a moment.

#### Save

Park save **version 18**: `partner` (`residentId | null`), `settings: { moments: bool }`, and per resident (also in Storage) `bond: { seen }` (bits 1, 2, 4 of the tiers whose moment it had), `mem` (up to 6 line ids), `memories` (up to 3 `{ tier, day }`), and the history kind `tier` (`t` 1 to 3). `sanitize` repairs all of it: an unknown, stored or non-numeric partner becomes null; `seen` is a mask of three bits (and the memories add theirs); `mem` keeps only short ids; memories are unique tiers 1 to 3 with whole days; huge lists are cut. **Merge** (`G.DB.merge`, `Partner.mergeInto`): the copy with the higher `rev` wins as always, so **the winner's partner and switch are kept**; for a Pokémon both copies know (same id and arrival time) the seen tiers are **unioned** and the memories joined **without duplicates**. An older save loads unchanged and its revision goes up once.

#### Dev mode, tests, adding lines

- **Bond lab** (Tools tab, `js/park/dev-bond.js`, scenario *Bond lab*: eight residents with the five personalities and every tier, the second one the partner): choose the partner, set any resident to a tier or a friendship (the commit writes the moment like the game), queue or open any moment, forget a resident's tiers, **read every line of any (personality, tier, event) cell as a text list** (with the tone group, the placeholders and the lengths), say one for a counter, **validate the tables**, run **1000 selections** of a cell, and the **self-check** of all 420 cells (variety, no immediate repeat). See 18.
- **Tests:** `tests/park-bond-dialogue.test.cjs` (tables, determinism, repeats, cooldowns, caps, bubbles, event wiring), `tests/park-bond.test.cjs` (tiers, the partner rules, the accessor and its equivalence proofs, the leader, the walk's numbers, moments, migration, sanitize, merge, animation rules, sound names), `tests/park-bond-ui.test.cjs` (the card, Make partner, Talk, bubble and live region, the moment popup, Memories, the Account switch, the scene's variations with calm, the cap and the edit mode), `tests/park-bond-dev.test.cjs`; the browser run is `SMOKE_BOND=http node tools/smoke_park.js` (a partner by real clicks, Talk, a bubble in the canvas, a moment, the switch, the partner leading a walk, the report, the phone rules).
- **To add lines:** append strings to the right array of `DialogueConfig.VOICES[personality][event][group]` (or `WEATHER`, `TYPES`, `SPECIES`, `ABOUT_PARTNER`, `MOMENTS`), then run `node --test tests/park-bond-dialogue.test.cjs`: the self-check says what is wrong. A new event needs an entry in `EVENTS` (its placeholders), lines in all 5 voices and a `Talk.note` call where it happens.

#### Decisions for the owner (the defaults in force)

1. **No partner by default** (the starter is not chosen for the player); choosing is free and can be changed any time.
2. **A partner on an expedition stays the partner**; it just cannot be *chosen* while away.
3. **The partner leads the walk by default at tier 1+** and the player overrides it with the walk's own leader switch (no extra setting).
4. **"Stamina cost -1" became 1 less team energy** for the partner's own ability (its own stamina cost is only 0.5).
5. **The park mood bonus is +0.5**, only while the partner is home, bounded, no number in the scene.
6. **A moment waiting at reload is lost** (its memory stays); the switch off still writes history and memories.
7. **Tap on a resident still opens its profile** (as before) and now also answers with a line.

### 6.3 Evolution

| **Evolution trigger**      | **Example use in this game**                                           |
| -------------------------- | ---------------------------------------------------------------------- |
| **Level**                  | Traditional growth milestone reached through training and exploration. |
| **Friendship**             | Rewards long-term care and partner-focused play.                       |
| **Item**                   | Evolution stones or region-specific materials found through research.  |
| **Time or weather**        | Day, night, rain, cold, or special seasonal conditions.                |
| **Habitat milestone**      | Thriving in a compatible upgraded habitat.                             |
| **Expedition achievement** | Completing a specific biome, role challenge, or story event.           |

> **FAN-FIRST RULE - Evolution is always optional**
>
> The player must confirm evolution and may delay it indefinitely. Unevolved favorites should retain meaningful park and expedition roles.

#### Evolution data

Generated by `tools/fetch_evolutions.py` (PokeAPI evolution chains, cached in `tools/cache/evolutions/`, re-runnable offline) into `js/data/evolutions.js`; read through the hand-written `js/data/evolution-rules.js` (`G.Evolution.optionsFor / canEvolve / familyOf / preEvolutionOf`). Covered by `tests/evolutions.test.cjs`.

- `G.EVOLUTIONS = { [fromDex]: [ { to, when: [ {k, v[, lv]}, ... ] }, ... ] }`: all conditions of an edge must hold (AND); several edges of a species are alternatives (OR), so branches (Eevee, Tyrogue, Wurmple...) keep every edge. Species outside `G.DEX` are dropped.
- `G.EVOLUTION_FAMILIES = { [dex]: [familyRootDex, stage] }`, plus `G.HABITAT_MAP`, `G.ACHIEVEMENT_DEFS` and `G.ITEMS_NEEDED` (the item ids the park must be able to drop or craft).
- Every PokeAPI condition maps to one of the six triggers; the generator fails if any condition type stays unmapped:

| **Trigger**            | **Condition `k`**  | **Mapping**                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level                  | `level`            | `min_level`.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Friendship             | `friendship`       | `min_happiness` (0-255) or `min_affection` (0-5 hearts) scaled to the game's 0-100 and rounded to 5 (160 -> 65, 220 -> 85, 2 hearts -> 40).                                                                                                                                                                                                                                                                                                                          |
| Item                   | `item`             | `item` or `held_item`, as a snake_case id (`thunder_stone`). The seven Alcremie sweets collapse into one `sweet` item.                                                                                                                                                                                                                                                                                                                                               |
| Time or weather        | `time`, `weather`  | `time_of_day` (`day`, `night`, `dusk`, `full_moon`; a full moon also counts as night) and `needs_overworld_rain` (`rain`).                                                                                                                                                                                                                                                                                                                                           |
| Habitat milestone      | `habitat` (+ `lv`) | PokeAPI `location` via `G.HABITAT_MAP`: magnetic fields -> `power_garden`, Mossy Rock -> `forest` (open routes -> `meadow`), Icy Rock -> `cold_reserve`, ruins -> `cave`; always level 2.                                                                                                                                                                                                                                                                            |
| Expedition achievement | `ach`              | Everything with no park equivalent, as a named id in `G.ACHIEVEMENT_DEFS`: `trade` -> `bond_trade` (a held item stays as an extra `item` condition), `known_move` -> `learn_move:<move>`, `used_move` -> `use_move:<move>:<n>`, party species/type -> `party_with:<species>` / `party_with_type:<type>`, gender -> `gender:<male\|female>`, relative stats -> `stats_*`, damage, steps, critical hits, upside-down, co-op, towers, candies and coins -> one id each. |

Judgement calls: regional/visual form fields are ignored (the data is per species, so regional evolutions appear as extra alternatives); sibling edges that differ only by a form selector (gender, time of day, hidden fate roll, spin direction) collapse into one edge (Meowstic, Lycanroc, Maushold, Alcremie), while Wurmple keeps both branches through `fate_a` / `fate_b`; chain links without evolution details (Phione -> Manaphy) are breeding, not evolution. `state` for `canEvolve`: `{ level, friendship, items, time, weather, habitat: {id, level}, achievements }`.

#### Implemented rules (the park)

Rules: `js/park/evolution.js` (state, view, `evolve`, items, counters); every number and table: `js/park/evolution-config.js`; screens: `js/ui/park-evo-ui.js` (profile sections, the **Evolve** tab, the evolution scene). Tests: `tests/park-evolution.test.cjs`.

- **Always optional.** `view()` and the "Evolution ready" badge (a small arrow over the sprite, a count on the Evolve tab, one toast when someone becomes ready) only report. **Not now** does nothing. `evolve()` runs only on the player's Confirm and changes the resident **in place**: same id, nickname, friendship, level, stamina, job, park and history; the species changes, the role is kept when the new species has it (else its primary role), the park skill follows the new species, the Pokédex learns it, a history entry is written and the items of the chosen edge are consumed (one of each). A resident out on an expedition waits until it is back. Unevolved forms keep their skill and roles; a new form with no hand-authored entry inherits them from its family when it shares a type (a Charmeleon is still a fire worker; a Vaporeon is not an Eevee).
- **Any species works.** `Species.get(dex)` returns the hand-authored entry or a deterministic default from `G.DEX`: habitats from its first two types, roles from stats, a generic skill from its primary type, two moves from its types, size from the base stat total (up to 360 = 1, 500 = 2, 600 = 3, else 4 space).
- **Capacity.** A form that is not bigger always fits. A bigger one needs the extra space in the park the resident lives in; if not, Confirm stays off and the panel says why, lists the parks that have room and offers the move. Caring for the resident (berries, drills, jobs) is never blocked. First evolution into each species pays **+3 research and +1 reputation**.
- **State read by `canEvolve`.** `level`, `friendship` (floored), `items` (the player's stock), `time` from the **local clock** (06-17 day, 18-19 dusk, 20-05 night; a night within a day of the astronomical full moon is `full_moon`, computed from the 29.53-day cycle, and also counts as night), `weather` (the weather of the resident's own park; drizzle, rain and storm count as `rain`), `habitat` (the main habitat and extra zones of its park as `meadow`, `forest`, `lake`, `cave`, `power_garden`, `cold_reserve`), `achievements`.
- **Habitat level (1-3, never saved).** Main habitat: 1, +1 with the fence repaired, +1 when the park's overall health is Good (60+). Extra zone: 1, +1 when Good. The data asks for level 2. Power Garden and Cold Reserve are real parks now: a park of the **Power** biome counts as the `power_garden` habitat (Magneton to Magnezone, Nosepass to Probopass, Charjabug to Vikavolt need level 2 there, or a Thunder Stone) and a **Cold** park as `cold_reserve` (Eevee to Glaceon, Swinub to Piloswine need level 2 there, or an Ice Stone); Eevee still becomes Leafeon in a level-2 Meadow or Forest (`EvoConfig.HABITAT_ID`). The four new biomes (Swamp, Highland, Coast, Desert) have **no evolution habitat of their own** (no evolution of the data asks for one): they count only through the zones they host (a Swamp park with a Forest grove counts as a Forest habitat).

| **Trigger**            | **How the player meets it**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level                  | Experience (`8 + 2 x level` to the next level): +1 per park day on a job, +8 per training drill (2 stamina and 1 berry; Strength or Guard), +12 per expedition completed (+6 retreat).                                                                                                                                                                                                                                                                                                                                                                                          |
| Friendship             | Share a berry (+3 below 60, +2 below 85, +1 above), +3 per expedition completed (+1 retreat), +4 per bond exchange, +0.1 per park day in a healthy park.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Item                   | **Expedition finds**: a quick pick finds an item 18% of the time, a thorough harvest 40% (+10% with a Gatherer), 6% of finds are rare (any item); each region has its own stones (seeded, saved with the loot). **Workshop** crafts every item in `G.ITEMS_NEEDED`: stones 80 coins + 5 research; Shiny, Dusk and Dawn stones 140 + 10 (rank 2); held items 160 + 12 (rank 2); exotic items 220 + 20 (rank 3); apples and sweets 16-24 berries + 4-8 research; pots, teacups, armors and alloys 120 coins + 6 berries + 8 research (rank 2); the two scrolls 300 + 40 (rank 4). |
| Time or weather        | Nothing to do: the panel says "Only at night" and so on; it follows the clock and the park's weather.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Habitat milestone      | Live in a park whose habitat (or extra zone) has the id and level.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Expedition achievement | See the next table.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

| **Achievement source**                           | **Ids**                                                | **Rule**                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bond exchange (the in-park stand-in for a trade) | `bond_trade`                                           | Two residents of the same park with friendship 40+ and 2 stamina each swap keepsakes: both earn it, +4 friendship, a history entry; nobody leaves. |
| Lessons                                          | `learn_move:*` (11 moves), `learn_move_type:fairy`     | A lesson costs 8-15 research (some need rank 2) and adds the move to the resident's battle skills (up to 4).                                       |
| Battle counters                                  | `use_move:*:20`, `damage_taken:49`                     | Each use in an expedition battle is counted; every stamina point lost counts as 25 damage and the count restarts after each battle.                |
| Expedition                                       | `party_with:*`, `party_with_type:*`, `walk_steps:1000` | Everyone on a team that reached the first stop earns the party ids for the other members; the lead walks 120 steps per stop.                       |
| Traits                                           | `gender:*`, `fate_a/b`, `stats_*`                      | Gender and the Wurmple fate come from the resident's seed once, forever. `stats_*` follow its Strength and Guard drills (equal = balanced).        |

**The last twelve achievements (built).** `EvoConfig.DEFERRED` is now empty (the plumbing stays: an id put there is listed in the UI as "Not available yet" with its reason, never hidden, never counted as met, and the research note prefers a route that is possible today). The twelve ids that were deferred each have a source of the single-player park (`js/park/milestones.js`, numbers in `js/park/milestones-config.js`, screens `js/ui/park-milestones-ui.js`, tests `tests/park-milestones*.test.cjs`). Four are **derived** (true by the state of the save, nothing stored, so no save version moved), four are **counters** in the resident's `cnt` and one a flag in its `ach`:

| **Achievement** (evolution it opens) | **How the park earns it** |
| --- | --- |
| `beauty_showcase` (Feebas to Milotic) | derived: the Pokémon is **on show** on the trainer card (16.2) and lives in a park with a Welcome Center and a Thriving mood (75+), happy (80+) and a friend (50+): "shine at a park showcase and win over the visitors" |
| `coop_session` (Finizen to Palafin, with level 38) | derived: a co-op run of PokéSurvivor was finished on this account (the park reads `save.stats.bestGroupTime`, which game.js writes when a co-op run ends; a read, never a write, and the fairness rule of 20 is untouched) |
| `defeat_bisharp_leaders` (Bisharp to Kingambit) | derived: three Bisharp knocked out in expedition battles (the park's `ko` counter; Bisharp is in the cave and highland pools) |
| `meltan_candies` (Meltan to Melmetal) | the profile's **Share candy** (3 berries a candy, 40 candies for the 400 of the main games): `cnt.candy`, then `ach` |
| `recoil_damage:294` (Basculin to Basculegion) | two new lessons with **recoil** (Double-Edge, 1 stamina; Head Smash, 2) cost their user stamina in an expedition battle, never its last point; each stamina counts 25, so 294 is twelve points: `cnt.recoil` |
| `shed_shell` (Nincada to Shedinja) | derived: its park has room for one more resident. When a Nincada evolves into Ninjask with room, the shell stays as a **Shedinja resident** (the second resident the old reason said was missing) |
| `spin_treat` (Milcery to Alcremie, holding a sweet) | the profile's **Spin** at a park with a Care Center while the player holds a sweet (the sweet is not used up: it is what evolves it): `ach` |
| `trade_with:shelmet` (Karrablast to Escavalier) | a bond exchange with a **Bug-type** resident of the same park. Shelmet is not in the Pokédex of the game (no sprites), so any Bug-type friend stands in; another Karrablast does not |
| `style_move:agile` (Stantler to Wyrdeer, with Psyshield Bash 20) | lessons now have a **style**: Double Hit, Mimic and Taunt are agile; twenty uses of agile lessons together in expedition battles: `cnt['style:agile']` |
| `tower_of_darkness`, `tower_of_waters` (Kubfu to Urshifu) | **Tower trips**: three expeditions finished (not retreats) from a Cave park (the echo tunnels) or a Lake park (the lakeside run) with it on the team; the profile shows both counts: `cnt['tower:dark']`, `cnt['tower:water']` |
| `turn_upside_down` (Inkay to Malamar, with level 30) | an Inkay's **Training Yard practice at night** (21:00 to 05:00 by the player's clock): `ach` |

| **Id**                                 | **Reason**                                                   |
| -------------------------------------- | ------------------------------------------------------------ |
| `beauty_showcase`                      | Needs a visitor showcase event.                              |
| `coop_session`                         | Needs a co-op mode between two players.                      |
| `defeat_bisharp_leaders`               | Needs Bisharp leaders as wild encounters.                    |
| `meltan_candies`                       | Needs Meltan Candy as a resource.                            |
| `recoil_damage:294`                    | Needs recoil moves in battle.                                |
| `shed_shell`                           | Needs an evolution that creates a second resident (nursery). |
| `spin_treat`                           | Needs the Care Center twirl activity.                        |
| `style_move:agile`                     | Needs move styles.                                           |
| `tower_of_darkness`, `tower_of_waters` | Need the Tower story event of the real-time expeditions.     |
| `trade_with:shelmet`                   | Shelmet is not in the Pokédex of the game yet.               |
| `turn_upside_down`                     | Needs the upside-down story event.                           |

- **Pokédex.** Evolving marks the new form **owned** and keeps the old form discovered (the species flags are never cleared, whatever happens to the Pokémon); the evolution is counted for the old form and is one of its research steps. The entry of an owned species shows its whole family, every stage with the requirements of each edge in words (`G.Evolution.canEvolve` with an empty state), and keeps the name of a stage the player has not met hidden (see 9.4).

Save: park version **3** adds `items`, `ach`, `evos` and, per resident, `xp`, `gender`, `fate`, `ach`, `cnt` (counters), `learned`, `hist`. A version-2 save loads unchanged and its revision goes up once; every field is clamped and checked against the data on load.

## 7. Breeding & Egg Care

1. **Prepare parents** - Choose compatible Pokemon with good happiness and available nursery time.
2. **Meet conditions** - Provide a suitable habitat, food, comfort, and any required item.
3. **Create an egg** - The egg receives a species result and a small inherited trait roll.
4. **Care period** - Maintain warmth, attention, and nursery quality while the egg develops.
5. **Hatch** - Meet the new individual, reveal personality, and begin a strong early friendship bond.
6. **Raise or place** - Assign a habitat, role, training path, or future conservation plan.

### 7.1 Simple inheritance model

- One personality tendency from either parent or a neutral random option.

- One minor inherited trait, such as faster friendship, stronger scouting, better recovery, or improved park work.

- A small chance for a rare cosmetic treatment only when matching assets exist.

- No deep stat genetics, hidden perfect values, or mandatory repeated breeding in the MVP.

Breeding should create attachment and roster variety, not become the only path to competitive power. Wild-caught and rescued Pokemon must remain fully valuable.

### 7.2 Implemented rules (the park)

Code: `js/park/breeding.js` (who can breed, the egg, the roll; pure), `js/park/nursery.js` (the building's slots, pairing, care, hatching, the save; pure), `js/park/traits.js` (the effects of the traits), numbers in `js/park/breeding-config.js`, the species data in the generated `js/data/breeding.js` (`node tools/fetch_breeding.py`: PokeAPI `/pokemon-species/{id}`: egg groups, gender rate, hatch counter, baby / legendary flags and the line each species starts from; cached in `tools/cache/breeding/`, re-runnable with `--offline`, it prints the coverage). Screens: `js/ui/park-nursery-ui.js` (the Nursery, pair-up and hatch popups), pictures `js/park/egg-art.js` (code-drawn; section 14 of `docs/ART_PROMPTS.md` asks for the real art). Breeding is **optional**: nothing here is required for any other system, and a wild-caught or rescued Pokémon is exactly as valuable as a hatched one.

**Who can breed.** 829 of the 967 species. Never: the 87 legendary / mythical species, the 19 babies (a Pichu has to grow up first) and the 32 species of the Undiscovered egg group (Ultra Beasts, Paradox species, Unown, Nidorina, Nidoqueen, Dracozolt and the other fossil mixes, Gholdengo). Of the 853 species the open biomes can give (directly or by evolution) 827 can breed; the other 26 are 18 babies and 8 Undiscovered ones, no legendary is in a wild pool. A **Ditto** (#132) pairs with any species that can breed (never with another Ditto) and a **genderless** species only with a Ditto. Otherwise the two species share an egg group and are one male and one female; a species that is always male or always female by its gender rate (Tauros, Miltank) counts as that gender, the others use the `gender` the park stores per resident. The rule is symmetric (the order of the parents never matters) and every refusal has a sentence.

**The egg.** It hatches as the **first stage of the mother's line inside the Pokédex** (a Raichu mother lays a Pichu egg; with a Ditto, the other parent's line; Nidoran♀ and Illumise eggs hatch as the male sibling half of the time). The generator walks `evolves_from_species` and stops at the last link that exists in `G.DEX`: a baby missing from the Pokédex makes the first stage that exists the egg (none is missing today), and a line with several branches (Eevee, Tyrogue) has ONE egg species, so an egg never picks the branch. Hatch time = the species' hatch counter through a table, always 6 to 40 park days (a park day is 30 s, so 3 to 20 minutes at the base speed):

| **Hatch counter (up to)** | 5 | 10 | 15 | 20 | 25 | 30 | 40 | 50 | 80 | 255 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Park days (minutes)** | 6 (3) | 8 (4) | 11 (5.5) | 14 (7) | 18 (9) | 22 (11) | 27 (13.5) | 31 (15.5) | 35 (17.5) | 40 (20) |

**The roll** is seeded and stored with the egg (`seed`), so a reload can never re-roll it: the personality tendency is the first parent's (40%), the second parent's (40%) or a neutral random one (20%); the **one** trait is, when a parent has one, inherited with 55% (25% a random one, 20% none), and with no trait parent a random one 30% of the time. No stats, no hidden perfect values.

**The Nursery building.** Reputation rank 2, 150 coins, one per park, one land slot (the Meadow has land for three buildings beside its habitat until it grows; the map has a fourth plot for it). Upkeep 1 coin a day (1.5 and 2 at the higher levels), inside the park's upkeep, which is softened like all upkeep (unpaid it pauses a park offline and halves the tips online; an egg is never harmed by it). The slots belong to the Nursery of each park (they are **not** shared between parks) and grow with its level and the park's size:

| **Level** | **Egg slots** | **Hatch speed** | **Warming** | **Upkeep a day** | **Upgrade price** |
| --- | --- | --- | --- | --- | --- |
| 1 | 2 | x1 | x1 | 1 coin | built: 150 coins, rank 2 |
| 2 | 3 | x1.15 | x1.25 | 1.5 coins | 220 coins + 12 research, rank 3 |
| 3 | 4 | x1.3 | x1.5 | 2 coins | 450 coins + 30 research, rank 4 |

A park of size step 2 or more holds one more egg, step 5 or more another (at most 6 slots). A park without a Nursery holds no egg.

**Pairing** ("Pair up…" in the Nursery popup or on the profile of a Pokémon that can breed): two residents of the same park (no stored Pokémon, nobody out on an expedition), both with **friendship 40+ and happiness 50+**, the park's **comfort 40+**, a free slot and **berries as food** (4 for an egg of up to 10 days, 6 up to 20, 8 up to 30, 10 up to 40). Each parent then gains 3 friendship and **rests 30 park days (15 minutes)** before it can parent again, with anyone: breeding is no grind. The preview names the egg species **only if the species is already discovered** (otherwise "a mystery egg": it is revealed at the hatch) and lists every unmet condition. There is no incense-like item in the data, so no item is asked.

**Care.** Progress per park day = the Nursery's speed x the park health's speed (Poor 0.75, Fair 0.9, Good 1.1, Thriving 1.25): an egg nobody touches just develops, never slower than 0.75 x. **Warm it** (1 berry): +1.5 days of progress, then x0.6 each time, at most 5 times per egg (x the Nursery's warming). **Turn it** (free): +0.4 days, x0.75 each time, 4 times per local day. Nothing can spoil, harm or lose an egg. Offline, only the park's own capped catch-up counts (6 park days at most), never harmful.

**Hatching.** A finished egg waits, ready, until the player opens it: the badge on the Park launcher, the bar's "egg ready to hatch" alert, the Nursery card. The skippable scene shows the egg wobbling, cracking three times, a flash and the newborn with its cry (the synthesized cry after the hatch jingle). The newborn: level 1, **friendship 50**, the stored personality and trait, gender and fate from its seed, the Pokédex "caught" credited as **hatched**, a history line "Hatched from an egg of X and Y in Park Z." and +1 reputation like any newcomer. It lives in the egg's park, else another park with room, else the waiting list, else Storage; with no room anywhere the egg keeps waiting (never lost). Eggs cannot be stored or sent on an expedition; a Pokémon in Storage cannot be a parent.

**Inherited traits** (one per Pokémon at most; shown in the profile, the newborn's card, the pair-up preview and the Pokédex entry; each effect is small and exactly 1 for a Pokémon with none):

| **Trait** | **Effect** | **Where it acts** |
| --- | --- | --- |
| Quick bond | friendship gains +25% | berries, expedition returns, bond exchanges, rescues, the daily bond of a healthy park |
| Keen scout | expedition ability cooldowns -10% | the walk: the host passes `cdMul` on the team member and `js/explore/abilities.js` reads it |
| Swift recovery | +0.5 stamina a park day at home; +25% stamina at the camps of a walk | `park.js` tick; the host passes `restMul`, `js/explore/camps.js` reads it |
| Green thumb | its park job gives +20% | `habitats.js` effects |
| Bright mind | experience gains +15% | `park.js` gainXp |
| Sunny mood | happiness settles 8 points higher (never over 100) | `park.js` tick |

**Mystery eggs from expeditions** (optional, `SOURCES.enabled` in the config; off = none at all): a rescue gives one with 30%, an opened cache 8% (at most one a trip, seeded by the trip), and only for the park the trip left from **when it has a Nursery** (a park without one is exactly as before). It goes into a free slot; with the Nursery full it is turned into 3 research with a clear line in the report. The species is drawn from the wild pool of the park's biome by rarity (common 4, uncommon 3, rare 1.5, very rare 0.6), breedable lines only, and stays a mystery until the hatch.

**Pokédex.** The entry of an owned species shows its egg group, the species it can breed with **among the ones already seen or owned** (an unmet name never leaks), the species its eggs hatch as (`???` while unmet) and the hatch time; a species that cannot breed says why. New research step **Hatch one from an egg** (2 research, 0.25 reputation, once per species, only for species an egg can hatch as) and a `hatched` counter.

**Save** (park version **13**): `eggs: []`, `day` (park days elapsed: the cooldowns are measured in it), each park's `nursery` level, each resident's `trait` and `parent` (`{ until, n }`), `stats.hatched`, `dex[n].hatched`, newborns waiting for a home carry `b` (personality, trait, parents), `from: 'hatched'`. An older save loads unchanged (its revision goes up once). Sanitize bounds everything (unknown species, progress, hatch time, traits, personalities, seeds), gives duplicate ids new ones, seats an egg whose park has no Nursery or no free slot in another Nursery, then the waiting list, then Storage, and keeps it where it is when there is no room anywhere: ids are unique across residents, waiting, box and eggs, and the park section is merged whole by its revision, so no merge can duplicate an egg or a Pokémon.

**Shiny eggs** (section 21.6): an egg is shiny with a seeded 1 in 1024 chance (1 in 256 with one shiny parent, 1 in 128 with two), stored on the egg and revealed by the hatch scene. The park version is now **14** (section 21.10).

**Tests.** `tests/park-breeding.test.cjs` (data, compatibility, egg species, Ditto, hatch times, the roll, coverage of the wild), `park-nursery.test.cjs` (building, slots, pairing, cooldowns, care, offline cap, hatch and housing, sources, save, a random walk of pair / hatch / store / release / reload, the dev self-check), `park-traits.test.cjs`, `park-egg-art.test.cjs`, `park-nursery-ui.test.cjs`, `park-nursery-dev-ui.test.cjs`; `SMOKE_NURSERY=http|file node tools/smoke_park.js` for the real-click run.

### 7.3 Ship notes: tuning, flags, plot constraint and optional art

What to know before shipping or rebalancing the Nursery. Everything below is checked by the tests named in 7.2.

**Tuning the numbers (`js/park/breeding-config.js`).** Every number of eggs, breeding and the Nursery is data in that one file; no rule has to change to rebalance. The knobs, their defaults and what moving them does:

| **Knob** | **Default** | **What changing it does** |
| --- | --- | --- |
| `HATCH_DAYS` rows, `MIN_DAYS`, `MAX_DAYS` | 6 to 40 park days (3 to 20 minutes) | Length of a hatch. Applied when an egg is **made**: each egg stores its own `need`, so eggs already in a save keep the time they were made with. |
| `NURSERY.rank`, `cost`, `upkeep`, `levels[].up` | rank 2, 150 coins, 1 coin a day; upgrades 220 + 12 research and 450 + 30 research | When and how dearly the building opens and grows. Upkeep follows the park's usual softening, so a raise never harms an egg. |
| `NURSERY.levels[].slots`, `SIZE_SLOTS`, `MAX_SLOTS` | 2 / 3 / 4 slots, +1 at size step 2 and 5, at most 6 | Egg capacity per Nursery. Lowering it never deletes an egg: a Nursery over its slots takes no new eggs, and a load-time repair moves the surplus to another Nursery with room, else leaves it where it is (`nursery.js` sanitize; eggs are only ever removed by hatching). |
| `PAIR.friend`, `happy`, `comfort` | 40, 50, 40 | How much care a pair needs before an egg is possible. |
| `PAIR.cooldown`, `PAIR.bond` | 30 park days (15 minutes), +3 friendship | The anti-grind brake (design risk "Breeding grind", section 15). The cooldown is stored as an absolute park day on each parent (`parent.until`), so a changed value only affects eggs made afterwards. |
| `PAIR.berries` | 4 / 6 / 8 / 10 by hatch length | The food price of an egg. |
| `CARE.health`, `warm`, `turn` | Poor 0.75, Fair 0.9, Good 1.1, Thriving 1.25; warm +1.5 days x0.6 each, at most 5; turn +0.4 days x0.75 each, 4 a day | How fast an egg develops and how much the two free-ish actions help. Nothing here can slow an egg below 0.75x or harm it. |
| `ROLL.pers`, `ROLL.trait` | 40/40/20 personality; 55% inherit, 25% fresh, 20% none; 30% fresh with no trait parent | Stored with the egg's seed, so a change never re-rolls an egg that exists. |
| `TRAITS.*` | 25% friendship, 10% cooldowns, +0.5 stamina a day and +25% at camps, +20% job, +15% experience, +8 happiness | Effects of a trait; a Pokémon without one is exactly 1x. |
| `HATCH` | level 1, friendship 50, +1 reputation | The newborn. |

After changing any of these run `node --test tests/park-breeding.test.cjs tests/park-nursery.test.cjs tests/park-traits.test.cjs tests/park-nursery-ui.test.cjs`. Most checks read the config; the ones that pin a documented example (a hatch counter of 20 = 14 days, 829 breedable species, the 2 / 3 / 4 slot levels) are the ones that will fail on purpose when you change those exact values, and the fix is to update the test and the tables in 7.2 together. The breedable count only changes when `js/data/breeding.js` is regenerated (`python tools/fetch_breeding.py`, then update the pinned count).

**The mystery-egg flag (`SOURCES.enabled`).** On by default. A rescue gives an egg with 30% (`rescue`) and an opened cache with 8% (`cache`), at most one a trip, only for a park that has a Nursery; a full Nursery turns the egg into 3 research (`swap`) with a line in the report. Setting `enabled: false` removes the whole source: no egg is ever granted, no report line appears, and the walk, the catch scene and the save behave exactly as before the feature (a test covers the flag off). It is safe to flip at any time: eggs already granted stay in their slots. To ship without surprise eggs, flip the flag and nothing else.

**The plot constraint.** (Superseded in part: the land policy of 22.5 now decides how many buildings fit, and the default B gives the five short biomes a sixth slot at their last size step; the text below describes policy A, the tables of the rows.) (Since version 16 the Research Lab is the **fifth** plot, 8.4: five buildings need 6 land slots, and Forest, Cave, Cold Reserve, Swamp and Desert never reach 6, so a park there builds four of the five. The table below is about the Nursery and the first four.) The Nursery is the **fourth** building plot of the park map (after the Welcome Center, the Berry Garden and the Care Center). Land slots are shared by the park's habitat (1 slot), its extra zones and its buildings (`habitats.js`: `used = 1 + zones + buildings`, `total = the biome's land + the land its size steps add`), so a park needs a total of **5** land slots to hold all four buildings with no extra zone. Where each biome gets there:

| **Biome** | **Land by size step 0..7** | **First step with room for all four buildings** |
| --- | --- | --- |
| Forest | 5, 5, 5, 5, 5, 5, 5, 5 | step 0 |
| Power Garden | 5, 5, 5, 6, 6, 6, 7, 7 | step 0 |
| Highland | 4, 4, 5, 5, 5, 6, 6, 6 | step 2 |
| Meadow, Coast | 4, 4, 4, 5, 5, 5, 6, 6 | step 3 |
| Lake | 4, 4, 4, 4, 5, 5, 5, 6 | step 4 |
| Cold Reserve, Swamp | 4, 4, 4, 4, 5, 5, 5, 5 | step 4 |
| Cave | 4, 4, 4, 4, 4, 5, 5, 5 | step 5 |
| **Desert** | 3, 3, 3, 3, 3, 4, 4, 5 | step 7, the last one (until then a Desert park holds at most three buildings: the player chooses which three) |

Until then the Nursery card shows "has no free land (used/total slots used)" (`habitats.js` `canBuild`) and says it needs "a free land slot". This is intended for most biomes (the Nursery is a rank 2 building bought after the first expansions). The Desert is the hardest case, so its last size step (step 7) **also opens a fifth land slot** (`ROWS.desert` in `js/park/size-config.js`, the land column; the owner default of 2026-11-23, checked by a test that every biome reaches room for all four buildings): before that a Desert park chooses three of the four buildings. The fourth plot changes the map's terrain / reserved fingerprint and its plots fingerprint (props, sites, reachable tiles and water are untouched); the golden hashes in `tests/park-size.test.cjs` (`GOLDEN`, the Meadow, Forest, Lake and Cave maps) were regenerated once for it. If a later change moves plots again, regenerate those two hash columns from the failing test's output, check that props, sites, reach and water still match, and note the reason beside the table.

**The 30 optional art ids.** The art is optional: the code-drawn eggs and icons in `js/park/egg-art.js` are shipped and complete, so a missing file is a to-do, never a gap. The ids, with their prompts and cell sizes in `docs/ART_PROMPTS.md` section 14: `props/egg-<type>` for the 18 types (24x24), `props/egg-mystery` and `props/egg-crack-1..3` (24x24), `fx/fx-hatch` (8 frames, a 256x32 sheet), `icons/icon-egg` and `icons/trait-quick_bond`, `trait-keen_scout`, `trait-swift_recovery`, `trait-green_thumb`, `trait-bright_mind`, `trait-sunny_mood` (16x16). Run `node tools/park_art_coverage.js` to list what is still missing: it prints "step 3 art (eggs) not delivered yet ... 30 of 30 ids" and the count drops as files arrive. To deliver: put the PNGs in `assets/park/<group>/`, run `node tools/prepare_park_art.js` (the small clean copies the page loads, also on a double-clicked page) and `node tools/make_park_manifest.js`, then re-run the coverage tool. The release uploads `assets/park/ready/`, `manifest.js` and `manifest.json` together (the whole `assets/park/` folder).

**Ship checklist for the Nursery.** (1) `node --test tests/*.test.cjs` green. (2) `SMOKE_NURSERY=http node tools/smoke_park.js` and `SMOKE_NURSERY=file ...` at 1440x900 and `SMOKE_VIEWPORT=390x844` pass. (3) `SOURCES.enabled` is the value you intend. (4) `js/data/breeding.js` is current (`python tools/fetch_breeding.py --offline` reproduces it). (5) The release bundle excludes the dev Nursery section (the existing `dev:begin` / `dev:end` guard, checked by `tests/park-dev-build.test.cjs`).

## 8. Economy, Reputation & Research

### 8.1 Keep the economy readable

| **Layer**           | **Main sources**                                                       | **Main uses**                                                         |
| ------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Coins**           | Visitors, requests, park services, milestone rewards                   | Buildings, upgrades, food, decorations, routine supplies              |
| **Research Points** | New species, behavior study, evolution, breeding, conservation release | Region permits, technology, habitat expertise, advanced recipes: the **research tree** (8.4: 2,268 research in all, the biggest sink by far), Research Lab upgrades (450), Workshop recipes (an Ultra Ball 10, a Master Ball 150, evolution items 5 to 40), Nursery upgrades (12 and 30), move lessons (8 to 15); they all draw on the same balance, so every one of them delays the tree |
| **Supplies**        | Crafting, gathering, visitor trade, expedition finds                   | Poké, Great, Ultra and Master Balls (Workshop recipes by rank, see 5.4), medicine, bait, tools, nursery items, construction |
| **Reputation**      | Healthy habitats, happy residents, visitor satisfaction, story quests  | Park rank, capacity, specialist staff, rare requests, regional access |

Supplies are inventory categories rather than one abstract currency. This preserves the feeling of preparing for an expedition while keeping the top-level economy limited to Coins, Research Points, and Reputation.

#### Conservation release

A Pokémon can be released into the wild for good, **only from Storage** (see below): the *Release into the wild* button of its card there opens a confirmation on top of Storage (it names the Pokémon, shows its friendship, level, history length and the research, says that it is permanent, and **Keep** is the default and focused button; clicking outside, Esc and the close button also keep it). A resident or a newcomer waiting for a home is first sent to Storage by the player (`P.releaseResident` and `P.releasePending` refuse and say so, so no path releases around it). The reward is one function (`P.releaseReward`, table `Economy.RELEASE` in `js/park/economy.js`); a catch that has no room in any park, no place on the waiting list **and** finds Storage full too is the one automatic release (the last resort) and pays the same; when Storage has room it goes there instead (see Storage).

- **Rules** (`Storage.canRelease` / `Storage.release`, pure). A resident on an expedition cannot go to Storage, so it cannot be released: its *Send to storage* button stays visible, disabled, with the reason beside it. A released Pokémon leaves the box; the species stays seen and owned in the Pokédex. Releasing the **last Pokémon of all** is allowed only after an extra confirmation (a second box to tick), so the player cannot be left with nobody by accident: the guard counts residents of every park, Pokémon in Storage and newcomers waiting for a home together. A farewell toast says what it gave; the park keeps a log of the last **50** releases (`{ dex, name, at, parkId }`, shown in Residents) and `stats.released`.
- **Reward** = base by rarity (1-5: **2, 3, 4, 6, 8**) + level (+1 per 10 levels, at most +3) + friendship (+1 per 25, at most +3; a newcomer has none) + **+3** the first time that species is released. The reward is then scaled by the earlier releases of the **same species**: first and second x1 and x0.5 (never below **2**, the flat +2 of the first prototype), third x0.25 (never below 1), then **0**. Releases pay at most **20 research per local calendar day**; past that the Pokémon still goes and the popup says it pays nothing today. Examples: a new level-3 Pikachu released once 3 + 0 + 0 + 3 = **6**; a level-100, fully bonded Mewtwo 8 + 3 + 3 + 3 = **17**; a third Zubat released 1.

#### Storage

A box for Pokémon that live in no park (`js/park/storage.js`, popups in `js/ui/park-store-ui.js`, table `Economy.STORAGE`).

- **Send to storage** (the profile's button, and the Waiting for a home card; a choice of the player, with the one exception below). The resident leaves its park (its space and job slot are free), the expedition team and any transient state; it costs **no upkeep** and keeps its level, experience, friendship, stamina, personality, achievements, history and evolution progress **exactly** (frozen: park days, upkeep and time away change nothing). It is blocked while the resident is on an expedition (the button is disabled and says why) and when the box is full (the button explains and points to the Storage popup, where Pokémon can be released, sent to a park or room can be bought). A catch that cannot be housed still **waits for a home** as before; the waiting card then offers *Send to storage* (a newcomer becomes a full record at friendship 30, as when a park welcomes it). **When even the waiting list (10 places) is full, a new catch goes to Storage by itself if the box has room**: it arrives as a full record (friendship 30, off duty, no reputation), and the expedition report says it went to Storage and why; only when the box is full too is it released, as the last resort, with the same reward rules, and the report says so ("the waiting list and Storage are both full, so it went back to the wild").
- **Capacity.** Base **12** slots, **+6 per reputation rank above the first** (rank 5: 36), and expansions bought with coins: **+6 slots each**, at **80, 160, 280, 440, 640, 900, 1,200 and 1,600 coins** (the n-th costs the n-th price), never above **60** slots in all. The popup shows used/total, where the slots come from and the next price (or why it is off).
- **The Storage popup** (`dismissOutside: true`): the used/total strip, the expansion button, search (name or number), type filter, sort (newest stored, name, level, friendship, number, reversible) and one card per stored Pokémon (sprite, name, level, friendship, types, date stored and the park it came from) with **Send to a park…**, **Open profile** and **Release into the wild**. *Send to a park* lists every park with the cost or the reason it is off: the very same room, species and guest rules and the same price as moving a resident (2 stamina, or 8 coins when too tired); on success it appears there as a resident with all its data, off duty and with no reputation (it was welcomed once). *Open profile* is a read-only profile with the same facts and the Evolution panel switched off with the note "In Storage: it cannot evolve".
- **Entry points.** A *Storage* button (with used/total) at the top of the Residents popup, the profile's *Send to storage*, the Waiting for a home popup and the Pokédex entry (the owned individuals list shows *In storage* with *Open in Storage*). The Evolve list shows stored Pokémon apart as "In storage: withdraw to evolve". There is no bar launcher for it.
- **Save.** Version 9: `box: [ resident record + { storedAt } ]` and `boxBuys`. Ids are unique across residents, waiting newcomers and the box; the park section is merged whole by its revision, so a Pokémon is never in two places and never lost (a fuzz test shuffles random stores, sends, releases and reloads).

#### Park size

Coins also buy **expansions of a park** (3.6): up to 7 steps per park, at a price that rises with every step (the first step costs 120 to 160 coins, the seventh 2,200 to 2,860, depending on the biome; a Meadow made as big as it gets costs 6,110), each gated by a reputation rank (the last one needs rank 5). They are paid from the shared coins, once per step, and make the park's upkeep a little higher (a few coins a day at the largest size). The fee of opening another park (17.2) is unaffected.

#### The Bag

Everything the park owns, managed in one popup (`js/park/bag.js`, tables in `js/park/bag-config.js`, popups in `js/ui/park-bag-ui.js`). Pockets are tabs of one popup (the one tablist of the park page): **Balls** (by tier), **Food** (berries), **Evolution items** (every item id, with counts; each says which residents it could help right now: *can evolve now*, *needs only this*), **Supplies** and **Materials**. There is no Decor pocket: the edit mode places what it sells at once and keeps no owned-but-unplaced stock. Every row shows an icon, the name, count / cap, a one-line effect and where it comes from or how to craft it.

- **Materials** (herbs, ore, wood) are now **stocked** (cap 99 each) instead of being sold on the spot. They feed the supply recipes and convert into coins: **herbs 2, ore 3, wood 1** coins each. The Bag always keeps a **reserve** of what one craft of every recipe that uses the material needs (herbs 4, ore 1, wood 2), with a hint; only the surplus converts, with a preview and a confirmation (amounts, coins before and after, what stays). **Balls, evolution items, supplies and berries are never convertible.**
- **Supplies** (medicine, bait, tools; cap 20 each) are crafted at the Workshop: **Medicine** 3 herbs + 2 berries for 1, **Bait** 2 berries + 1 herb for 2, **Tools** 2 wood + 1 ore for 1. Every trip still carries the free field kit (1 of each); the player can pack up to **3 more of each** from the stock in the Expedition popup, and only what the walk uses beyond the kit is spent.
- **Medicine at home** (`BagConfig.MEDICINE`): restores **5 stamina** to one resident and ends *Tired* (statuses such as burn or poison only exist during a walk and are never saved; Tired is stamina under 2). It is refused with a reason for a resident missing less than 2 stamina, one out on an expedition, or when there is none. On the trail it keeps the walk's own rule (cures everyone's status, +8 energy).
- **Berries to a resident** reuse the *Share a berry* rule (`Evolution.feed`: +3 friendship under 60, +2 under 85, +1 above, one berry); the Bag shows the numbers before and asks first.
- **Craft…** opens the Workshop on top of the Bag with that item marked; **Pack for expedition…** goes to the pack section of Expedition (the steppers stay there); the Bag shows what is packed, or what the trip carries while one is out. Entry points: the bar launcher, a *Bag* link in the Expedition pack section, and in the Workshop and Evolve popups.
- **Save.** Version 9: `supplies: { medicine, bait, tools }` and `mats: { herbs, ore, wood }`, every count whole and under its cap on load; the expedition record gains `pack.supplies`.

#### Pokédex research

Each species has a six-step meter (`DexConfig.MILESTONES` in `js/park/dex-config.js`); every step pays **once per species**, even if the Pokémon is released later, up to 12 research and 1 reputation per species. They are checked on every commit, so any action of the game can complete one; the screen announces them in one toast.

| **Step**   | **Met when**                                                                  | **Research** | **Reputation** |
| ---------- | ----------------------------------------------------------------------------- | ------------ | -------------- |
| Seen       | the species is seen or owned                                                  | 1            | 0              |
| Caught     | a Pokémon of it has lived in a park                                           | 2            | 0              |
| Befriended | one of them reached friendship **70** (the best bond is remembered)           | 3            | 0.5            |
| Evolved    | one of them evolved (only for species that have an evolution)                 | 3            | 0.5            |
| Knocked out | one was knocked out on an expedition (the park's `ko` counter)               | 1            | 0              |
| Released   | one was released into the wild                                                | 2            | 0              |

A save from before the Pokédex is credited, not paid: the steps already met count as done with no payout (so no windfall), as does the first roster of a new game.

### 8.2 Visitor requests

The design intent, which the implementation below keeps:

- Build or improve a Water habitat before the weekend crowd arrives.
- Display three Fire-type residents with high happiness, not merely three owned species.
- Complete an evolution family research exhibit.
- Prepare a baby Pokemon viewing period without interrupting nursery care.
- Improve accessibility, cleanliness, and comfort in a selected park area.
- Host a conservation education event after a successful release program.

Requests should direct players toward underused systems and reward healthy park operation. They should not demand impossible rare species on short timers.

#### Implemented rules (the park)

Files: `js/park/requests-config.js` (every number and the template table), `js/park/requests.js` (pure rules, no DOM), `js/ui/park-requests-ui.js` (the Visitors card, the popup and the alert), `js/park/dev-requests.js` (the dev lab, section 18). Tests: `tests/park-requests.test.cjs` (rules), `tests/park-requests-ui.test.cjs` (jsdom), `tests/park-requests-dev.test.cjs` (the lab and the self-check); the browser run is `SMOKE_REQUESTS=http node tools/smoke_park.js` (and the default run has a step too).

- **The visitor board belongs to each park** (every park has its own visitors, its own counters and its own rerolls) and needs the **Welcome Center built there** (80 coins, one land slot). Note: the Welcome Center is **not** built at the start of a new game today (a park begins with no building), so until the player builds it the Visitors card says so and offers *Land and buildings...*; this makes the first building a small goal of its own. It is made on the first look after the building stands (`commit`, the park tick and a load all look at every board).
- **Board size by reputation rank 1 to 5: 2, 2, 3, 3, 4** (`BOARD_SIZE`). A rank gained later fills the new places and leaves the others as they are.
- **No timers, no failure, no penalty.** An untouched request stays for ever. A completed or rerolled request is **replaced in place** by the next draw of its slot. A request that can never be done any more (the resident it names is gone, the park no longer holds enough residents of the type) is replaced silently: it is not a failure, a completion or a reroll. A request that was met stays ready to claim even if the park changes afterwards (it latches: `done: 1`).
- **Deterministic.** A request is drawn from `hash(park seed, park day index, board slot, how many requests the board has made)` (the park day index is `p.day`, the park clock; the count keeps a replacement from being the same draw). The draw is stored with the request (`seed`), so a reload or a merge never changes what the board shows. The draw takes the templates the rank offers in a seeded weighted order and keeps the first whose parameters pass that template's **feasibility check**; a template already on the board is never drawn again, and the template just claimed or rerolled is skipped unless nothing else is possible.
- **Feasible by construction.** The one check `feasible(context, params)` of each template is what the generator uses and what the self-check (dev lab, tests) runs again over ten biomes x ranks 1 to 5 x seven park states (empty, with residents, no Nursery, Nursery and an egg, stocked Storage, crowded, poor); it also checks that a request is **not already met** when made (no free reward) and that its text has no holes.
- **Rerolls.** One **free** reroll per park per local calendar day; then **12, 20, 30, 40 and 50 coins** for the next ones, at most **6 a day** per park. A refused reroll (no coins, the daily limit, the request is done, no other idea is possible) costs nothing. A request that is done is claimed, not rerolled. Rerolling is not a completion.
- **Claiming.** A button on the request, or `P.Requests.claim(p, pk, slot)`: it pays the table once, counts it (`board.done`, `stats.requests`), remembers the template (`board.last`) and puts the next request in its place; a second press finds the new request, which is not done, so nothing is paid twice. A met request is never lost on reload.
- **Rewards** (`REWARD`, by tier 1 easy, 2 medium, 3 hard and by the rank the request was made at):

| Tier | Coins at rank 1 / 2 / 3 / 4 / 5 | Research | Reputation |
| --- | --- | --- | --- |
| 1 | 25 / 35 / 50 / 70 / 90 | 0 / 0 / 1 / 1 / 1 | 0.5 |
| 2 | 45 / 65 / 90 / 125 / 160 | 1 / 1 / 2 / 2 / 3 | 1 |
| 3 | 80 / 110 / 150 / 200 / 260 | 2 / 3 / 4 / 5 / 6 | 2 |

  From **rank 3**, tier 2 also gives **4 berries** and tier 3 **6 berries** and a **35% chance of one evolution item** drawn from the request's own seed (rank 3: a stone, from the `stone` tier of the Workshop table: Fire, Water, Thunder, Leaf, Ice, Moon, Sun; from rank 4 also Shiny, Dusk or Dawn Stone). The Bag keeps at most 99 of an item.
- **Reputation cap.** All requests of all parks together pay at most **3 reputation per local day** (`p.reqs = { day, rep }`); past it a claim still pays coins, research, berries and items, and the request says so. Reputation therefore stays tied to the health of the parks.
- **The twelve templates** (`TEMPLATES`; weights are by rank 1 to 5, 0 = not offered at that rank). "Done when" is evaluated live for state-based requests and from a **baseline** counter for event-based ones (the counter is saved when the request is made, so earlier progress never counts):

| # | Id | Text | Done when | Offered only when (feasibility) | Tier | Weights |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `health` | Bring {park} to {Fair / Good / Thriving} health | the park's overall health reaches the label (35, 55, 75) | the park is below the label that follows its own (Poor to Fair, Fair to Good, Good to Thriving), and for Thriving it is already 62 or more | 1 / 2 / 3 by label | 5 4 3 3 3 |
| 2 | `display` | Show {n} {Type}-type residents with happiness {h} or more | n residents of the type **in this park** have happiness >= h | the player owns at least n of the type (it is in the roster of the park or is one the biome likes), the park health is 45+, h is asked at most 10 above that health and `[55, 60, 65, 70, 75]` by rank, n at most `[2, 2, 3, 3, 4]` by rank (x biome factor) and more than the ones already happy | 2 (3 for n >= 3) | 3 4 4 4 4 |
| 3 | `family` | Research exhibit: study {k} stages of the {Name} family | k stages of one evolution family are seen or owned (from the stages already met) | k is one more than the stages already met, and a resident of the family has a way to a stage not yet met (no achievement, at most 3 conditions missing) | 2 | 0 2 3 3 3 |
| 4 | `hatch` | Hatch an egg in the {park} Nursery | an egg of this park's Nursery hatches (counter `hatch`) | the park has a Nursery and an egg developing, or a free egg slot and a pair of residents that can breed | 2 | 0 3 3 3 3 |
| 5 | `habitat` | Raise {park}'s {comfort / food and care / safety / space} to {target} | the live habitat value reaches the target (decoration, repairs, buildings: anything) | the gain is at least 3 (1 for space, from rank 2) and at most 55% of what a greedy fill of the free decoration slots with the biome's items of the rank could still add; never above 95 | 2 | 3 3 3 3 3 |
| 6 | `release` | Conservation talk: release a Pokémon from Storage into the wild | a Pokémon is released from Storage (counter `release`, any park) | there is one in Storage and the player owns at least two Pokémon | 2 | 0 1 2 2 2 |
| 7 | `trip` | Complete an expedition from {park} / Log {n} sightings on expeditions from {park} / Help a hurt Pokémon on an expedition from {park} | counters `trip` (any outcome but exhausted, with at least one stop), `sight` (different species sighted) or `rescue` | the park holds at least 3 residents (a team lives where it leaves from); sightings n is 1 to 3 by rank; rescue from rank 2 | 2 (3 for a rescue) | 4 4 3 3 3 |
| 8 | `build` | Build a {Building} in {park} / Expand {park} one step / Place {n} decoration objects in {park} | the building stands / the size step went up / the park holds n more objects than at the start (taking one away takes the credit with it) | a building the rank allows and a free land slot / the next step exists and the rank allows it / n is `[3, 4, 6, 8, 10]` by rank (x biome factor) and the decoration slots hold it | 2 / 3 / 1 | 4 3 3 2 2 |
| 9 | `friend` | Reach friendship {f} with {name} | that resident's friendship reaches f (the nickname is used) | a resident of the park under 95; f is its friendship plus `[10, 12, 15, 18, 20]` by rank, rounded up to a multiple of 5 | 1 | 4 4 3 3 3 |
| 10 | `evolve` | Help a resident of {park} evolve | a resident evolves in this park (counter `evolve`) | a resident of the park is ready (with room) or has a path with at most 2 conditions missing, none an achievement | 3 | 2 2 3 3 3 |
| 11 | `welcome` | Welcome a newcomer to {park} | a newcomer joins this park, caught, hatched or placed from the waiting list (counter `welcome`; a companion from Survivor does not count) | the park has room and a way to a newcomer (3 residents for a team, a waiting newcomer, or an egg) | 2 | 4 3 3 3 3 |
| 12 | `care` | Share berries with residents {n} times / Use medicine on a tired resident | counters `feed` or `medicine` (any park) | berries: someone is under friendship 100 and the stock plus what coins can buy covers n (n is 1 to 3 by rank); medicine: there is one in the Bag and a resident is missing 2 stamina or more | 1 | 4 3 2 2 2 |

  The numbers that scale the templates are `SCALE` in the config: counts by rank, the happiness and friendship steps, the reach of decoration, and a **biome factor** (Desert x0.8, Swamp, Highland and Cave x0.9; the others x1) that makes a hard park ask a little less. The design examples map to templates: the Water habitat and the accessibility, cleanliness and comfort of an area are `habitat`, the Fire display is `display`, the research exhibit is `family`, the baby viewing is `hatch`, the conservation event is `release`. "Fill the box" of the original brief was read as `care` (use the Bag): see the decisions below.
- **Counters** (`COUNTERS`, kept per board in `board.cnt`): `hatch` (the Nursery of the egg's park), `trip`, `rescue` and `sight` (the park the trip left from), `evolve` (the resident's park), `welcome` (the park the newcomer joined), and the ones that belong to no park and count on every board: `release`, `feed` and `medicine`. They are fed by one call, `Requests.note(p, parkId | null, kind, n)`, from `Nursery.hatch`, `Expedition.finish`, `Storage.release`, `Evolution.evolve` and `Evolution.feed`, `Bag.useMedicine` and `addResident`. A park without a board counts nothing.
- **Screens** (10.4): the Park popup's *Visitors* card (each request with its progress bar, *Ready to claim* or *In progress*, the reward, *Claim* and *New idea (free / n coins)*), the stacked popup *Visitor requests* (the same board with the explanation of each request and *How requests work*), and one alert in the bar: *request ready to claim* (the number of met requests in all parks) or, until the board has been looked at in this session, *visitors waiting*. The Park launcher also counts a ready request of the park on screen. The bar keeps its **seven launchers**. Sound: claiming plays the existing catch jingle under the name `park.request` (it ducks the music like the other jingles) and a reroll plays the soft `ui.tab` tick.
- **Save** (version 15, 17.7): per park `board: { day, gen, slots: [ { tpl, seed, params, base, rk, done? } ], rerolls: { day, n }, done, cnt, last }`, `p.reqs = { day, rep }` and `stats.requests`. The sanitizer drops unknown or repeated templates, parameters that mean nothing, more than 4 slots, a board with no Welcome Center and keeps every number in range; an older park has no board and is unchanged (its revision goes up once, so the migrated copy wins a merge); the merge is the park section's revision rule, so a board is never added twice.

#### Decisions for the owner (the defaults in force)

- **The Welcome Center is built by the player** (80 coins, rank 1): a new park has no building, so a brand new game shows the Visitors card locked. If the owner wants the board from the first minute, give the first park a Welcome Center at creation (`create()` in `js/park/park.js`): nothing else changes.
- **Reputation from requests is capped at 3 a day for all parks** (a tier 3 request pays 2). Ranks need 10, 25, 45 and 70 reputation: at 3 a day, requests alone need at least four days of claiming for the first rank-up and far longer later, so the parks' own health (residents, catches, thriving days) stays the main source. The cap is `REP_DAILY_CAP`.
- **Rewards are modest on purpose** (a tier 1 request at rank 1 pays 25 coins, about five park days of visitor income; the best one pays 260 coins at rank 5): `REWARD` in the config is the one table to change.
- **Reroll prices** 12, 20, 30, 40 and 50 coins after the free one, six a day at most; there is no way to buy a specific request.
- **"Fill the box" and "open a Bag use"** (template 12 of the brief) became one template, `care`: share berries or use medicine. Sending Pokémon to Storage is never asked for, because Storage is a choice of the player.
- **Sightings** count different species sighted over trips from the park since the request was made (not "on one trip"); a rescue is the hardest field-work request (tier 3) because a trail may have no hurt Pokémon, but it never expires.
- **No changelog entry**: the park is not published, so nothing of this goes to `js/data/changelog.js`.

### 8.3 Reputation ranks

| **Rank**                      | **Meaning**                                       | **Key unlock**                                         |
| ----------------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| **1. Small Sanctuary**        | A local recovery site with basic habitats.        | Starter region and essential buildings.                |
| **2. Community Park**         | A trusted public-facing sanctuary.                | More visitors, expanded land, and nursery access.      |
| **3. Regional Reserve**       | A recognized research and conservation center.    | Second region, specialist habitats, advanced crafting. |
| **4. National Research Park** | A major destination with complex care capability. | Rare expeditions and the legend trails (9.3): ten legend trails, the Guardian shrine (3.5). |
| **5. World Sanctuary**        | A complete multi-region institution.              | The five mythical trails (9.3), endgame projects, prestige goals, and special events. |

#### Implemented rules (specialist staff, seasons and conservation spotlights)

Files: `js/park/staff-config.js`, `js/park/staff.js`, `js/park/seasons-config.js`, `js/park/seasons.js` (pure rules), `js/ui/park-events-ui.js` (Account popup), `js/park/dev-staff-events.js` (the dev self-check). Tests: `tests/park-staff-seasons.test.cjs`.

- **Specialist staff (8.3).** Four roles unlock at reputation ranks 2–5 and are hired once from the Account popup with shared coins: Park ranger (+1 stamina after a safe return), Veterinarian (+1 stamina from medicine at home), Field naturalist (seasonal migrants weigh more on trails), Conservation coordinator (conservation spotlights progress faster). Hiring is permanent; upkeep is a few coins per park day from shared coins (`p.staff.hired`).
- **Seasons and migrations (14.1).** The local calendar cycles in **28-day** seasons (spring, summer, autumn, winter). Each season lists migrant species per biome; trails drawn at departure store the season on `wild.season` and apply a modest weight boost (not exclusive spawns). The Field naturalist raises that boost further.
- **Conservation spotlights (14.1).** One personal goal per season (release, hatch, trips or claim a visitor request): progress is saved on `p.seasons.spotlight`, rewards are coins/research/reputation (no power-only exclusives). Claiming applies **catch-up**: migrants of that season can earn one more clue each (stored in `p.seasons.catchup`).
- **Save (version 19).** `staff`, `seasons` (account-wide); merge takes the union of hired staff and the better spotlight progress, like the research tree.

### 8.4 The research tree (implemented)

A tree of **19 small, permanent bonuses** in four branches (the four themes of the first draft), bought with Research Points (8.1) and sometimes coins, in the **Research Lab** (3.3). Files: `js/park/research-config.js` (every number and the table below), `js/park/research.js` (pure rules, no DOM), `js/ui/park-research-ui.js` (the screens), `js/park/dev-research.js` (the dev lab, section 18). Tests: `tests/park-research.test.cjs` (table, accessor, Lab, buying, every hook, equivalence, save), `tests/park-research-ui.test.cjs` (jsdom), `tests/park-research-dev.test.cjs` (the lab, the self-check, the pace model); the browser run is `SMOKE_RESEARCH=http node tools/smoke_park.js`.

**The Research Lab (the building).** One per park, one land slot, reputation rank **3**, **240 coins**, upkeep 1 coin a day at level 1 (`ResearchConfig.LAB`). It has no daily effect of its own. Level 1 opens tier 1 of the tree, level 2 tiers up to 2, level 3 all of them; the upgrades cost coins **and** research and a rank:

| **Level** | **Opens** | **Upkeep a day** | **Price of reaching it** |
| --- | --- | --- | --- |
| 1 | tier 1 | 1 coin | 240 coins, rank 3 (the building) |
| 2 | tiers 1 and 2 | 1.5 coins | 200 coins + 135 research (base 15 x 9), rank 3 |
| 3 | all three tiers | 2 coins | 420 coins + 315 research (base 35 x 9), rank 4 |

The tree is **account-wide**: stored once in the park save (`research`), shared by every park, and the **best Lab of the account** decides how deep it can be bought (a second Lab adds nothing but a higher level in its own park). The Lab must stand in at least one park to buy anything; a node that is bought works for good, wherever the Lab is. The Lab is the **fifth building plot** of the map (the first four plots never move: a test compares them with the earlier generator). Where the original park has no free ground left for a plot (at step 0 the Lab's plot exists in Lake 43, Swamp 45 and Coast 30 of 60 seeds, and the Nursery's in most), the plot is looked for in the strips the park has grown by, strip 1 first (`map.js`); once found it never moves, and after the first expansion 299 of 300 sampled parks have all five plots. Until then the building works and its card shows it; it is only not drawn on the map.

**Land.** (Policy A, see 22.5 for B, the default, which lets every biome hold five buildings at size 7.) The Lab competes with the other buildings for land slots (7.3): five buildings need 6 land slots (the habitat takes one). The first size step with room for all five is Power Garden 3, Highland 5, Meadow 6, Coast 6 and Lake 7; **Forest (5 slots in all), Cave, Cold Reserve, Swamp and Desert (5 at most) never hold all five at once**, so a park there builds four of them and the player chooses which (the tree is account-wide, so a Lab in one park and the Nursery in another is a normal setup). Every biome can hold the Lab from the start (the tightest, the Desert, has 3 slots: the habitat, the Lab and one more building), so no land table was changed.

**Buying.** A node asks its prerequisites, the Lab level of its tier, research and sometimes coins, and the screen says which one is missing. Buying is **permanent and never refundable** (there is no respec: the confirm step says so), and pressing twice charges once. A node card shows its name, tier, effect, price and a state: *Researched*, *Available* or *Locked* with the reason. The nodes are grouped by branch in the **Research** popup; **Research…** on a node opens a confirm step with the effect before and after, what is left, and Cancel / Confirm.

**The effects.** Every node buys **one** small bonus under an effect key; `Research.effect(p, key)` is the one accessor every rule calls (an additive key adds up, a multiplier multiplies, the total is clamped into the bounds of the key; with nothing bought it returns the neutral value, 0 or 1). With no research bought every number of the game is **exactly** what it was before the tree existed: a test hashes a long deterministic scenario (health, ticks, upkeep, income, the Nursery, Storage, medicine, requests, the wild draws and a walk of 900 steps) and compares it with the hash recorded on the code before the tree.

| **Branch** | **Node** (id) | **Tier** | **Needs** | **Price** (base x 9) | **Effect** (key, bound; hook) |
| --- | --- | --- | --- | --- | --- |
| Habitat science | Space planning (`hab_space`) | 1 | - | 54 rp | +1 resident space in every park (`space`, max +1; `health` capacity) |
| | Habitat enrichment (`hab_comfort`) | 2 | Space planning | 108 rp, 60 coins | +2 comfort in a park that has comfort decoration (`comfortDecor`, max 2; `health` comfort) |
| | Mixed-species compatibility (`hab_mixed`) | 2 | Space planning | 108 rp, 60 coins | +1 guest place in every park (`guests`, max +1; `Habitats.guests`) |
| | Climate control (`hab_climate`) | 3 | Enrichment, Mixed-species | 216 rp, 200 coins | the comfort penalty of a bad weather is halved (`weatherCut` 0.5; `health` comfort) |
| Field research | Route information (`fld_route`) | 1 | - | 54 rp | a walk starts with 10% of the map on the minimap round the gate (`mapReveal` 0.1; `ExploreHost.fieldFor` -> `rules.field.reveal`) |
| | Scout training (`fld_spot`) | 1 | - | 54 rp | the Scout's Spot reaches 1 tile farther (`spotRange` 1; `rules.field.spot`) |
| | Rare-spawn clues (`fld_clues`) | 2 | Route information | 108 rp, 80 coins | the rare tier is drawn 15% more often: its weight 1.5 -> 1.725 (`rareTier` x1.15; `Wild.select`) |
| | Safer travel (`fld_safety`) | 2 | Scout training | 108 rp, 80 coins | an ambush costs 1 energy less (6 -> 5) (`ambush` 1; `rules.field.ambush`) |
| | Tracking (`fld_tracking`) | 3 | Rare-spawn clues | 216 rp, 200 coins | each new sighting counts double for the Shiny Sign (`shinySight` x2; `Shiny.pointsFor` `sightMul`; the daily cap of 20 and the meter maximum stay) |
| Care and medicine | Recovery wing (`care_rest`) | 1 | - | 54 rp | +0.25 stamina per park day at home (`stamina` 0.25; `Park.tick`) |
| | Status treatment (`care_medic`) | 1 | - | 54 rp | medicine restores 2 more stamina (`medicine`, max +3; `Bag.canUseMedicine`) |
| | Advanced treatment (`care_medic2`) | 2 | Status treatment | 108 rp, 60 coins | medicine restores 1 more (3 more in all) |
| | Nursery support (`care_nursery`) | 2 | Recovery wing | 108 rp, 80 coins | eggs develop 10% faster (`hatch` x1.1; `Nursery.rateOf`) |
| | Wellness program (`care_happy`) | 3 | Nursery support, Advanced treatment | 216 rp, 200 coins | happiness settles 3 points higher, never above 100 (`happy` 3; `Park.tick`) |
| Park operations | Visitor flow (`ops_flow`) | 1 | - | 54 rp | +10% of the coins each park earns a park day, tips and park jobs together (`jobCoins` x1.1; `Habitats.advance`; coins keep two decimals) |
| | Construction crew (`ops_build`) | 2 | Visitor flow | 108 rp, 80 coins | buildings and park expansions cost 10% less (`build` x0.9; `Habitats.buildCost`, `sizeInfo`; upgrades are not discounted) |
| | Storage logistics (`ops_storage`) | 2 | Visitor flow | 108 rp, 60 coins | +6 Storage slots, still inside the maximum of 60 (`storage` 6; `Storage.capacity`) |
| | Staff efficiency (`ops_staff`) | 3 | Construction crew | 216 rp, 200 coins | the coins of a visitor request reward +10% (`reward` x1.1; `Requests.rewardOf`) |
| | Energy savings (`ops_energy`) | 3 | Storage logistics | 216 rp, 200 coins | the daily upkeep (coins and berries) of every park -10% (`upkeep` x0.9; `Habitats.upkeepOf`) |

**The price scale (`RP_MUL`).** The research prices are written in `js/park/research-config.js` as the authored base (6 / 12 / 24 a node by tier, 15 and 35 for the Lab's two upgrades) and multiplied by **one constant, `RP_MUL = 9`** (exported as `ResearchConfig.RP_MUL`; it is applied right after the `NODES` table to every `price.rp` and to the Lab's `up.rp`). **That is the one place to change the pace**; coins are not scaled, and the tests read the prices and the scale from the config. The whole tree costs **2,268 research (252 x 9) and 1,560 coins** (`ResearchConfig.TOTAL`), plus 450 research (135 + 315) and 620 coins for the Lab's two upgrades: 2,718 research in all. The walk learns the three field bonuses through one new **optional** input, `rules.field = { reveal?, spot?, ambush? }` (`js/explore/session.js`; each value is bounded by the module itself: reveal 0..0.25, spot 0..2, ambush 0..2): with none, the walk is exactly as before (a test), and the bonus is part of the serialised rules, so a walk resumed after a purchase keeps the bonuses it began with. **Effect on the tier shares** of a trail (the share of the draw weight of a trail's species, 300 trails of the Meadow): the rare tier's share rises by 15% of itself (1.02% -> 1.17% of the weight), the common tier's share falls from 71.9% to 71.8%, the uncommon from 27.0% to 26.9%, and the very rare tier (0.1%) is untouched; the rare tier can never exceed its table's own bounds (a weight of 1.725 against 10 for a common species).

**Pace and the reward loop.** Research keeps coming from play and from every source that already existed (nothing was changed): **every Pokémon won pays 5** (expedition.js), a walk's encounter that ends with no catch **2**, the Pokédex steps once per species (seen 1, caught 2, befriended 3, evolved 3, knocked out 1, released 2, hatched 2, shiny 3), the first evolution of a species 3, conservation releases (up to 20 a day), visitor requests (0 to 6 each by tier and rank), a mystery egg that finds no slot 3, and Survivor deliveries (up to 8 a day). A seeded model of a normal player (`G.ParkDev.research.simulate`, the dev section "the pace of research"; two trips an hour of five encounters, 55% caught, three requests and one release an hour) earns **about 67 research an hour in hours 1 to 3, 72 in hours 4 to 10, 63 in hours 11 to 40 and 56 after 40 hours**; a slow player (one trip an hour, 40% caught, two requests, no release) about 32 falling to 27, a fast one (three trips, 70% caught) about 104 falling to 84. The model does **not** subtract what the other sinks take (Workshop recipes, Nursery and Lab upgrades, lessons, evolution items), so the real pace is a little slower. With the shipped x9 table the real numbers of the model are (hours of play, `simulate` with the default `priceMul` 1 = the game as it ships):

| **Milestone** | **Modest player** (default) | **Slow player** | **Fast player** |
| --- | --- | --- | --- |
| the first tier 1 node (54 research) | 0.7 h | 1.7 h | 0.4 h |
| all of tier 1 (324) | 4.7 h | 10.3 h | 3.1 h |
| tier 1 and the Lab's level 2 (459) | 6.9 h | 14.5 h | 4.6 h |
| tiers 1 and 2 and the Lab's level 2 (1,323) | 19.6 h | 43.1 h | 12.9 h |
| the whole tree and both Lab upgrades (2,718) | **41.9 h** | **95.5 h** | 27.1 h |

(The modest column was re-run after the staff and seasons hooks joined the sources; the slow column was re-run too; the fast column is from the first run and moves by about one percent.)

That is the "one tier 1 node in the first hour, the full tree after many hours" the owner asked for (the decision of 2026-11-23: x9 instead of the x1 first draft, which finished the whole tree in 4.4 hours). Real play also waits for the gates that do not depend on research: the Lab itself (rank 3), level 3 (rank 4) and the land. x5 would be about 22 hours for the modest player; `simulate({ priceMul })` multiplies the shipped prices to try any other factor (the dev section has a field for it), and changing `RP_MUL` itself needs no other edit. The Shiny Sign, tier shares and every other number are unaffected by the scale.

**Save (version 16).** `research: { bought: { nodeId: parkDay }, spent }` (account-wide) and each park's `lab` (the Lab's level, 0 without the building). `spent` is recomputed from the table on every load (never trusted). The repair: an unknown node is dropped; a node whose prerequisites are not all bought is dropped too and its research is **given back once** (the next load finds nothing to drop); the Lab's level exists only while the building does and is clamped to 1..3. An older save has no research and no Lab: nothing changes for it, and its revision goes up once. **The merge** (the park section is merged whole by its revision, `js/core/db.js`): the winner takes from the loser the **union of the bought nodes** (the earlier day of a node both have) and the **highest Lab level** of every park both copies have with a Lab, and is **charged the research** of what it takes over (the nodes' prices and the Lab levels' research, never below 0), so a merge never creates research and no device can undo a purchase; merging the same copy again charges nothing.

### 8.5 Park goals and calendar events (built, feature program F-DAILY and F-CAL)

A second, shorter rhythm beside the visitor requests (8.2) and the seasonal spotlights (8.3, which are not touched). Files: `js/park/goals-config.js` (the pools and the numbers), `js/park/goals.js` (pure rules), `js/park/clock.js` (the web clock), `js/ui/park-goals-ui.js` (the card and the bar's alert). Tests: `tests/park-goals.test.cjs`, the ceilings in `tests/park-decisions.test.cjs`, the card in `tests/park-ui.test.cjs`.

- **Daily and weekly goals.** Each local day the park draws **three** goals of different kinds from eight (trip home, win a Pokémon, claim a request, share berries, gather at sites; and, from rank 2, hatch, evolve, release), each week **two** from six; the draw is a pure function of the day number, so every device draws the same ones and a save merge never pays a goal twice. Weeks start on Monday. What is not claimed is replaced: no streak, no penalty. Goals count through `Goals.note(p, kind, n)`, called next to the counters the park already keeps (an expedition's return and its gathered sites, a Pokémon won, a request claimed, a berry shared, a hatch, an evolution, a release).
- **Rewards (small on purpose).** A day pays at most **90 coins and 8 research** and no reputation; a week's two goals at most **190 coins, 13 research and 1 reputation**; so a whole best week is 820 coins and 69 research, under an hour and a half of the park's own income. The ceilings are pinned in `park-decisions.test.cjs`.
- **Calendar events.** Real-date windows in **UTC** (`GoalsConfig.EVENTS`): New Year open house (31 Dec to 2 Jan), Spring egg festival (20 to 27 Mar), Midsummer trails (20 to 27 Jun), Lantern nights (29 Oct to 1 Nov), Winter berry feast (20 to 26 Dec). One goal each, paid once a year (at most 100 coins, 6 research, half a reputation). The date comes from the **web server's clock** (`Park.Clock`: the Date header of `version.json`, the same method as Survivor's friends and invites), so changing the device's date opens nothing; Dev mode never asks the server (its own clock moves "today"), and a file opened by double-click uses the device clock like everything else. Park seasons and migrations are unchanged.
- **Where it shows.** A **Park goals** card in the Park popup (today, this week, the open event with its end date, a Claim button on a finished goal), an alert in the bar ("park goal ready"), and a Next up line with a one-tap Claim.
- **Save (park version 22).** `p.goals = { v, day, week, daily: [{ id, prog, claimed }], weekly: [...], events: { id: { y, prog, claimed } } }`, account-wide, repaired on load (unknown ids dropped, progress capped, flags 0 or 1) and merged with the same rule as research and seasons (same day or week: the better progress and any claim; an event run: the newer year).

### 8.6 Rare leads and prestige projects (built, feature program F-RARE and F-R5)

**Rare lead expeditions (rank 4).** The design's "rare expeditions" of rank 4 (8.3): a second kind of trip, chosen with the **Rare lead** switch above the Start button of the Expedition popup (a teaser at rank 3, nothing before). Numbers in `GoalsConfig.LEAD`, pinned in `park-decisions.test.cjs`; rules in `wild.js` (`forDeparture(..., { lead: true })`), `expedition.js` (`canLead`, `start`, `finish`) and `goals.js` (`leadToday`, `payLead`); the walk's side is one rule (`rules.lead`).

- **The trail.** Every rare and very rare slot of the trail is open (a plain trip draws them with chances of 40% and 25%), and the rare sighting species is a rare or very rare one. The record says `wild.lead = 1`; it survives the save and the walk is given `rules.lead`.
- **The objective.** In the walk the shy Pokémon of the remote clearing is no longer an optional "Rare sighting" but the trip's own, required objective **"Rare lead"** (its row has a bar like the haul's); the message says "Rare lead found!". The walk is otherwise the same walk.
- **The reward.** Finding the lead pays **6 research and half a reputation and one more clue** for that species, at most **two trips a local day** (12 research and 1 reputation at most): a lead is a reason to choose a trip, not a way to farm. Not finding it pays nothing and costs nothing; the report says what happened (`r.lead`). The day's count is `p.goals.lead = { d, n }` (repaired on load, merged: a lead paid on the other device counts today).
- **Never with a guardian trip** (9.3): a legend trail is its own trip.

**Prestige projects (rank 5, World Sanctuary).** The sink after the mythical trails (8.3: "endgame projects, prestige goals"). Files: `js/park/projects-config.js`, `js/park/projects.js` (pure rules), `js/ui/park-projects-ui.js` (a card of the Account popup). Three works of three stages each, paid whole and in order in coins **and** research, with no refund and no timer:

| **Project** | **Stage 1** | **Stage 2** | **Stage 3** | **Title** |
| --- | --- | --- | --- | --- |
| World Observatory | 2,500 coins, 120 research | 4,000, 200 | 6,000, 320 | Star Observer |
| The Living Archive | 1,500, 250 | 2,500, 400 | 3,500, 600 | Keeper of the Archive |
| The Great Garden | 4,000, 40 | 6,500, 60 | 9,000, 80 | Garden Warden |

All three: **39,500 coins and 2,070 research**, about what opening the ten parks costs. They are **prestige only**: a built stage pays half a reputation, a finished project one more, and the trainer card has a title for each and **World Builder** for all three; nothing in the park gets stronger and nothing in PokéSurvivor changes. The Fund button asks twice. Save: `p.projects = { v, stage: { id: 0..3 } }` (park version 23), repaired on load and merged as the higher stage per project, charged to the winner in coins and research like the Research Lab's levels. A Next up line mentions them once at rank 5 until the first stage is built.

## 9. World Structure & Content Strategy

Do not launch with all 967 species' assets. The roster is limited to the species that have Mystery Dungeon sprites in SpriteCollab (`G.DEX`; some national numbers up to 1024 have no sprites yet, and the Pokédex counts only the species that do). Visual assets are only one part of a species: each also needs habitat rules, rarity, roles, evolution, breeding, encounter behavior, catch conditions, and balance values.

### 9.1 Recommended launch region

| **Zone**              | **Biomes**                       | **Purpose**                                                         | **Species target** |
| --------------------- | -------------------------------- | ------------------------------------------------------------------- | ------------------ |
| **Green Valley**      | Meadow, Forest, Lake, Cave       | Teach every core system in a familiar, flexible environment.        | 40-60              |
| **Ember Mountain**    | Highland, Volcano, Hot Spring    | Introduce heat management, stronger hazards, and specialized roles. | Post-MVP           |
| **Frozen North**      | Snowfield, Ice Cave, Frozen Lake | Add temperature systems, endurance, and cold-reserve care.          | Expansion          |
| **Midnight Wetlands** | Marsh, Ruins, Haunted Grove      | Add night exploration, Ghost behavior, and unusual catch methods.   | Expansion          |

#### Wild pools of the expeditions (implemented)

The 40-60 species target of Green Valley is exceeded on purpose: **each open biome has about 146 wild species** (Meadow 146, Forest 146, Lake 148, Cave 146), balanced by tier, so a player who explores for weeks keeps meeting new Pokémon. Together the four open pools list **529 species directly, and 682 of the 856 ordinary species are obtainable** (the others come by evolving). The pools are **data generated by rules** (`js/park/wild-config.js`: ONE table of biome profiles, plus the rules below, no hand-typed lists), and the selection of one trip is `js/park/wild.js`. The other six biomes hold the species their types supply: Power Garden 93, Cold Reserve 89, Swamp 123, Highland 123, Coast 126 and Desert 123 species (the last column of the table below lists the species that live in none of the biomes before them). Each is a real region of its own (`power_circuit`, `cold_trail`, `bog_walk`, `ridge_trail`, `tidepool_path`, `oasis_road`), with its own expedition walk.

| **Tier**      | **Species per open biome** | **Spawn weight (one species)** | **Slots on a trip** | **Chance a slot is open** | **Rank needed** | **Level bonus** | **Who is in it**                                                                  |
| ------------- | -------------------------- | ------------------------------ | ------------------- | ------------------------- | --------------- | --------------- | --------------------------------------------------------------------------------- |
| **Common**    | 34-36                      | 10                             | 8                   | always                    | 1               | +0              | Base forms of an evolving family (rarity 1-2) and plain rarity 1-2 species.       |
| **Uncommon**  | 68                         | 5                              | 6                   | always                    | 1               | +1              | Other base forms, middle stages, rarity-3 species, the starters.                  |
| **Rare**      | 34                         | 1.5                            | 2                   | 40%                       | 2               | +2              | Final evolutions (rarity 3-4) and rarity-4 species.                               |
| **Very rare** | 10                         | 0.4                            | 1                   | 25%                       | 3 (4 for rarity 5) | +4           | The strongest final evolutions (rarity 4-5).                                       |

There is no fifth ("legendary-adjacent") tier: the pseudo-legendary species are ordinary very rare finals (rank 3), and `leg`, Ultra Beast and Paradox species are never pooled. *Per biome and tier* (common / uncommon / rare / very rare): Meadow 34 / 68 / 34 / 10, Forest 34 / 68 / 34 / 10, Lake 36 / 68 / 34 / 10, Cave 34 / 68 / 34 / 10 (a few species above a quota are the starters and the hand-made lists of the first version, which keep their place; a tier keeps 15% of its quota for second homes, so the common tier is a little under it). Power Garden 23 / 41 / 22 / 7, Cold Reserve 22 / 39 / 21 / 7, Swamp 28 / 56 / 30 / 9, Highland 28 / 56 / 30 / 9, Coast 29 / 58 / 30 / 9, Desert 28 / 56 / 30 / 9. The rare slots are open 40% of the time and the very rare ones 25% (they were 75% and 35% with the pools of 70 species): with the spreading walk below, that keeps rare at 1-2% of the wild Pokémon placed.

**The biome profile table** (`PROFILES` in `wild-config.js`). A biome is *pure data*: a profile gives its type scores (`aff`, 0-3: 1.5 or more is a habitat, 1 to 1.5 an *edge* habitat that has its own mandatory condition or none), the edge conditions (`edge`), the single-theme types that may fill a tier (`theme`), how far a type may exceed its share of the type scores in a tier (`slack`), a limit of poor habitats (`poor`), a taste in evolution stages (`stage`), its own condition rules (`when`), the size of each tier (`quota`), the species that always live there (`pin`) and the starter types that fall back to it (`starter`). **A new biome needs only: a profile entry in `wild-config.js`, a region entry in `biomes.js` (map look, weather table), its art, and `open: true`.** A test generates a valid pool for every profile (species exist, no `leg` / Ultra Beast / Paradox species, unique, counts per tier within the table, deterministic).

| **Biome** | **State** | **Pool** | **Type scores (highest first; edge habitats in brackets, with their condition)** | **Weather it uses** | **Species no earlier biome lists** |
| --- | --- | --- | --- | --- | --- |
| **Meadow** | open (wave 1) | 146 | Normal 3; Grass, Bug, Electric, Flying, Fairy 2 (Fire by day, Psychic at night, Fighting by day, Dark at night) | rain; day / night | - |
| **Forest** | open (wave 1) | 146 | Grass, Bug 3; Flying, Poison, Fairy 2; Normal 1.5 (Ghost in fog, Dark and Psychic at night, Fighting by day) | rain, fog; day / night | - |
| **Lake** | open (wave 1) | 148 | Water 3 (a theme); Electric, Ground, Fairy, Bug, Flying 1.5 (Ice, Dragon in rain, Psychic and Ghost in fog, Dark at night, Normal) | rain, fog; day / night | - |
| **Cave** | open (wave 1) | 146 | Rock, Ground 3; Steel, Fighting 2.5; Poison, Dark 2; Ghost 1.5 (Ice in a cold draft, Fire, Dragon, Psychic, Fairy, Normal at any time: rarer) | chill; no day or night (indoors) | - |
| **Power Garden** | open (wave 2) | 93 | Electric, Steel 3 (themes) (Normal, Fire, Ground, Psychic) | storm; day / night | 56 |
| **Cold Reserve** | open (wave 2) | 89 | Ice 3 (a theme); Water, Steel, Rock 1.5 (Flying, Normal, Fairy, Psychic) | chill; day / night | 34 |
| **Swamp** (marsh) | open (wave 3) | 123 | Poison 3 (a theme); Ground 2.5; Water, Bug, Grass, Ghost 2; Dark 1.5 (Fairy at night, Electric in rain, Psychic in fog, Normal, Dragon) | rain, fog | 40 |
| **Highland** (mountain) | open (wave 3) | 123 | Rock 3; Fighting, Flying 2.5; Steel, Dragon, Ground 2; Ice, Fire, Electric 1.5 (Psychic and Dark at night, Normal, Fairy) | chill, fog, storm | 33 |
| **Coast** (shore and sea) | open (wave 3) | 126 | Water 3 (a theme); Flying 2.5; Normal 2; Ground, Rock, Electric, Fairy 1.5 (Steel, Bug, Fire by day, Dragon in a storm, Psychic, Ice, Dark at night) | rain, fog, storm | 24 |
| **Desert** (dry and badlands) | open (wave 3) | 123 | Ground 3; Fire 2.5; Rock, Dark 2; Bug, Poison, Steel, Normal, Fighting, Dragon, Psychic, Grass 1.5 (Ghost at night, Electric in a storm, Flying) | heat, storm | 28 |

The biomes are placed in three **waves** (`group` 1, 2, 3 of the profile: the starter four, then Power Garden and Cold Reserve, then Swamp, Highland, Coast and Desert), and each later wave goes **first** for the species nobody can obtain yet, so a later biome adds new Pokémon instead of repeating the old ones (the last column). **All ten are open** (`open: true`) and the pools did not change when they opened: the waves are only the order of placement, and a test keeps the digest of the first four pools.

*Who lives where.* The rules score the two types of a species (best + half of the other); a species goes to its best biome with room (or to another that suits it at least 70% as well), a full tier pushes it one tier up (a crowd of base forms becomes uncommon), and no type takes more than its share of the biome's type scores (times a slack of 1.2) of a tier, except a theme type (Water in the Lake). The species that found no room go to any biome that has a habitat for them, and what is left of each quota is filled with **second homes**, so a species may live in two or three biomes where its types fit: 56 species live in more than one open biome, 21 of them with a different tier in each (Pidgey in the Meadow and the Forest, a Normal / Flying species is common in one and uncommon in the next, a Zubat is uncommon in the Forest and common in the Cave, a Ghost is rare in the Forest, the Lake and the Cave...). The second home is one tier rarer than the first for a common species and one tier more common for a very rare one. Where the types go in the **open** biomes:

| **Type** | **Meadow** | **Forest** | **Lake** | **Cave** | **Obtainable (direct or by evolving) / all** |
| --- | --- | --- | --- | --- | --- |
| **Fire** | by day (30 species) | few | - | any time, rarer (14) | 60 / 66 |
| **Psychic** | at night (18) | at night (18) | in fog (16) | any time (14) | 70 / 71 |
| **Fighting** | by day (4) | by day (2) | - | native (20) | 39 / 53 |
| **Ghost** | - | in fog or at night (13) | in fog (2) | native, any time (21) | 46 / 53 |
| **Dragon** | few | - | in rain (11) | any time, rarer (16) | 42 / 50 |
| **Steel** | few (4) | - | - | native (26) | 41 / 48 |
| **Fairy** | native (27) | native (13) | partner type (6) | rarer (7) | 48 / 49 |
| **Dark** | at night (8) | at night (8) | at night (5) | native (28) | 46 / 54 |
| **Normal / Electric / Flying** | Normal 39, Electric 25, Flying 50 | Normal 18, Flying 31 | Electric 10, Flying 16 | - | 62 / 114, 36 / 53, 89 / 90 |
| **Grass / Bug / Poison** | Grass 13, Bug 15 | Grass 53, Bug 33, Poison 43 | Bug 9 | Poison 20 | 86 / 110, 64 / 85, 71 / 71 |
| **Water / Ice** | - | - | Water 109, Ice 18 | Ice 10 (cold draft) | 138 / 139, 34 / 41 |
| **Rock / Ground** | - | - | Ground 11, Rock 6 | Rock 27, Ground 30 | 44 / 61, 53 / 65 |

(Counts include the second type of dual-type species.) The Fire, Psychic, Dragon, Fighting, Ghost, Steel and Fairy species therefore have real homes in at least two open biomes, with a condition (day, night, rain, fog, chill) or a higher rarity, and are no longer only *conditional*.

*Conditions.* About a third of the non-common species need a **weather** (rain, fog, chilly weather, and for the Power Garden, the Highland, the Coast and the Desert storm and heat: only weather the biome's park really produces) or the **time of day** (night is 20:00-05:59 on the park clock, day the rest; an indoor biome like the Cave has none). Tables by type in `WHEN` (a profile may replace single entries): Ghost and Dark go by fog or night (even the common ones, only at night), Ice in chilly weather, Electric in a storm, Fire by day, Water and Bug in rain, Fairy and Psychic at night, Flying and Grass by day. An active condition makes its species more likely to be on the trail (x2).

*Choosing the trail of a trip (`Wild.forDeparture`).* At departure the park builds the trip's wild list from **(biome, reputation rank, the stored weather, the park clock hour, the trip seed)** and stores it in the expedition record (`wild`: `v` 2, `hour`, `rank`, `weather`, `pool: [[dex, temper, weight, tier]]`, `rare: [dex, tier]`), so a reload or a later version can never change it. For each tier it draws that tier's slots (8, 6, up to 2, up to 1) from the species whose rank gate, weather and time of day are met (a seeded draw: the same inputs always give the same trail; each clue the park holds for a species raises its chance by 50%); a trail has 15 candidates on average (up to 17). The walk gets the list as `rules.wildPool` with each species' tier weight and places the same ~11 wild Pokémon as before (about W/8 plus the rare sighting), but a record of version 2 also sets `rules.wildSpread`: **each copy of a species already on the map cuts its weight to a tenth** (`C.WILD.repeat`), so a trip meets about 10 different species instead of 8. A record of version 1 (a walk saved before) is built exactly as it was. **The rare sighting** of the trip (`rules.rarePool`, the shy Pokémon of the remote clearing) is one rare or very rare species of the eligible ones (an uncommon one while the rank has none). Measured over 400 seeds per open biome at rank 5: **10.4 distinct species per trip** (it was 8.0-8.4), 96-135 different species over 400 trips, tier shares of the wild Pokémon placed: common 65-67%, uncommon 31-33%, **rare 1.4-1.7%, very rare 0.10-0.18%**; from rank 2 the rare sighting is a rare species, from rank 3 sometimes a very rare one. Building a trail takes about 0.1 ms (a whole departure under 5 ms); the pools of all ten profiles are built once, lazily, in about 30 ms, and cached.

*Levels.* The rank of the trip sets the range of the wild Pokémon (rank 1: 3-5, 2: 4-7, 3: 6-9, 4: 8-12, 5: 10-15) and the tier adds its bonus; catch odds still come from the species' Pokédex rarity, which the bigger pools do not touch.

*Temperaments.* Every species has a walk temperament: derived from its types, stats and size (small and fast: timid; mid-sized all-rounders: curious; sturdy and slow: calm; Fighting, Dark, Dragon or strong attackers: aggressive; big Rock, Ground, Steel, Fighting or Dragon species: territorial, they guard a resource site), with a short table of iconic exceptions (Snorlax calm, Onix territorial, Eevee timid...). The catch scene knows four: territorial plays as aggressive. A species outside the hand-authored list takes its catch-scene temperament from the same rule.

*Coverage* (`node tools/wild_coverage.js`, `--summary`, `--planned`, `--status=...`, `--json`). Of the 967 species, with all ten biomes open: **744 can be caught directly**, **109 more can be reached by evolving** a catchable species (**853 obtainable of the 856 ordinary species**; 3 of them only through an achievement the park cannot give yet), 111 are excluded on purpose (87 legendary and mythical, 11 Ultra Beasts, 13 Paradox species), and **3 ordinary species are in no pool** (Teddiursa, Slakoth and Munchlax: only their evolutions are pooled). With the first four biomes alone 529 were direct and 682 obtainable: the other six add **215 species that live nowhere else**: Power Garden 56 (Electric, Ground, Normal, Steel), Cold Reserve 34 (Rock, Normal, Ice), Swamp 40 (mostly Grass and Bug), Highland 33 (Fighting, Rock, Electric, Dragon), Coast 24 (Normal, Fairy) and Desert 28 (Dark, Normal); `--planned` lists them by name.

### 9.2 Species content template

- Types, evolution family, rarity, size class, and preferred habitat.

- One park skill with a visible assignment and effect.

- One or two likely expedition roles and two MVP-ready active skills.

- Temperament tags that influence encounter behavior and catch options.

- Breeding compatibility, inherited trait pool, and nursery conditions.

- Research milestones, conservation value, and one memorable discovery detail.

### 9.3 Legendary and mythical encounters: the legend trails (implemented)

Legendary Pokemon are the conclusion of multi-step regional stories, not random gacha rewards. A quest can require restoring habitats, completing species research, solving weather or pollution problems, and proving the park can safely support a special resident. Rules: `js/park/legends.js` (pure, tested); every number, every trail and every text: `js/park/legends-config.js`; the screens: `js/ui/park-legends-ui.js` (10.4); the shrine: the decoration catalog (3.5).

**A guardian is never obtainable any other way.** The wild pools exclude `leg` (9.1), a Master Ball cannot catch a legendary or mythical one (`balls.js`), and a park legendary never becomes a Survivor partner, a companion or a shiny (20, 21; their rules already exclude `leg`, and a test keeps it that way). A trail is the only door.

**Fifteen trails: one legend trail per open biome (rank 4) and a second, mythical trail at rank 5 for the five biomes that have a natural mythical.** Each ends with ONE species of `G.DEX` with `leg` and sprites, never listed in a wild pool and never shared by two trails (the self-check of 18.3 keeps all of it). All gates ask the same: reputation rank and **40% of the region studied** (the share of the biome's wild pool, `wild-config.js`, that the player has seen or owned) and a park of that biome.

| **Trail** | **Biome** | **Guardian** | **Gate and level** | **Name** | **The three restoration objectives** |
| --- | --- | --- | --- | --- | --- |
| `meadow-shaymin` | Meadow | **Shaymin** (#492, Grass) | Legend · rank 4 · 40% · level 40 | The Gratitude Meadow | Place 8 flowers, bushes or trees; comfort 72; 2 expeditions in the rain |
| `meadow-mew` | Meadow | **Mew** (#151, Psychic) | Mythical · rank 5 · 40% · level 45 | The Curious Visitor | Food and care 75; 5 expeditions from the park; develop 3 land slots |
| `forest-virizion` | Forest | **Virizion** (#640, Grass/Fighting) | Legend · rank 4 · 40% · level 40 | The Green Swordbearer | Place 10 trees; Thriving for 30 park days; rest at 3 camps |
| `forest-celebi` | Forest | **Celebi** (#251, Psychic/Grass) | Mythical · rank 5 · 40% · level 45 | The Time Between Leaves | Place 14 trees and ferns; Thriving for 50 park days; develop 4 land slots |
| `lake-suicune` | Lake | **Suicune** (#245, Water) | Legend · rank 4 · 40% · level 40 | The North Wind on Still Water | Cleanliness 85%; place 6 reeds, lilies or shore flowers; 2 expeditions in fog |
| `lake-manaphy` | Lake | **Manaphy** (#490, Water) | Mythical · rank 5 · 40% · level 45 | The Prince of the Sea | Cleanliness 92%; develop 3 land slots; 3 expeditions in the rain |
| `cave-regirock` | Cave | **Regirock** (#377, Rock) | Legend · rank 4 · 40% · level 40 | The Stone That Waits | Safety 68; place 6 crystals, stalagmites or lamps; clear 6 obstacles |
| `cave-diancie` | Cave | **Diancie** (#719, Rock/Fairy) | Mythical · rank 5 · 40% · level 45 | The Gem Beneath | Place 8 crystals; comfort 78; gather at 12 sites |
| `power-zapdos` | Power Garden | **Zapdos** (#145, Electric/Flying) | Legend · rank 4 · 40% · level 40 | Storm Over the Garden | Place 4 coils, pylons or generators; develop 3 land slots; 2 expeditions in a thunderstorm |
| `power-zeraora` | Power Garden | **Zeraora** (#807, Electric) | Mythical · rank 5 · 40% · level 45 | The Thunderclap Friend | Safety 72; clear 8 obstacles; develop 4 land slots |
| `cold-articuno` | Cold Reserve | **Articuno** (#144, Ice/Flying) | Legend · rank 4 · 40% · level 40 | The Frost Wing | Comfort 70; place 4 frost trees, pillars or shelters; 2 expeditions in chilly weather |
| `swamp-mesprit` | Swamp | **Mesprit** (#481, Psychic) | Legend · rank 4 · 40% · level 40 | The Heart of the Bog | Cleanliness 80%; place 8 mangroves, roots or ferns; 2 expeditions in fog |
| `highland-landorus` | Highland | **Landorus** (#645, Ground/Flying) | Legend · rank 4 · 40% · level 40 | The Harvest on the Ridge | Safety 70; clear 5 obstacles; place 6 pillars, cairns or banners |
| `coast-lugia` | Coast | **Lugia** (#249, Psychic/Flying) | Legend · rank 4 · 40% · level 40 | The Guardian of the Tides | Safety 66; place 6 palms, shells, tide pools or beacons; 2 expeditions in a thunderstorm |
| `desert-entei` | Desert | **Entei** (#244, Fire) | Legend · rank 4 · 40% · level 40 | The Ember Under the Sun | Food and care 70; place 6 cacti, shades or palms; 2 expeditions in a heatwave |

Each trail also has a story of **three short paragraphs** (a sanctuary tone, original wording), the **three beats** of its trust scene (two to three sentences each, with a mood: wary, proud, gentle or curious) and the line when the guardian moves in. A test holds them to the limits of the table (name 40, paragraph 260, beat 280 characters) and checks that no passage is used twice.

**The five steps** (the card of a trail shows them as a checklist with bars; the numbers are `legends-config.js`):

1. **Gate.** Reputation rank (4 or 5), a park of the biome and the **regional research** (live percentage shown: "59 of 146 species seen or owned"). When it is met the trail can be started: **Start the trail** writes the baselines (objects already placed count for nothing, every counter starts at 0). The quest belongs to the account; steps 2 and 5 happen in the park of the biome.
2. **Restoration (three objectives per trail, fixed in the table, picked from twelve kinds).** *Live* kinds are evaluated on the park as it is and **latched** (the best value is kept: a bad day never undoes the work): habitat **comfort**, **food and care** and **safety** at or above a value, **clean water** (the pond's cleanliness), **develop the land** (land slots used by buildings and extra zones, the main habitat not counted), **planting** (N objects of the listed kinds bought from the edit shop since the start). *Counted* kinds count from the start, fed by the finish mapping of the walk (`Legends.noteTrip`) and the park day (`Legends.onDay`): **Thriving** park days (health 75 or more), **weather work** (expeditions in a walk weather the park really has: rain, fog, storm, heat or chill; a trip counts when it made a stop and was not cut short by exhaustion), **obstacles cleared**, **camps rested at**, **trips made** and **sites gathered**. Only trips and days of the trail's own biome park count.
3. **Clues.** `CLUES.need` = **5 fragments of different kinds**, each earned **once per trail** from what the walk reports, only on an expedition from a park of that biome while the trail is started; nothing is rolled and a fragment is a deterministic function of the trip (`Legends.cluesOf`). Seven kinds exist, so no single source is needed: **a rare sighting** (the rare sighting objective), **the landmark** surveyed, **a helped Pokémon** (the rescue), **a rare friend** (a rare or very rare species of the trail's pool caught), **a camp in rough weather** (rested at a camp on a trip in rain, fog, a storm, a heatwave or a chill), **the full haul** (the trail finished through the return gate with the haul complete) and **a new face** (a species sighted that the park had never seen). The quest popup shows them as a collage: found fragments are tilted pieces with a picture, the others dashed outlines that say how to earn them.
4. **The encounter ("The guardian answers").** When steps 1 to 3 are done the trail UNLOCKS (stage 2): a bar alert says so and the Expedition popup lists **Set out to answer {guardian}** for the park of that biome. The walk places the guardian two to six tiles from the landmark (on a free floor tile, never on the landmark: the survey stays possible) with a crown over its tag, a calm aura under it and a crown on the compass until it is met; it never flees, chases or follows bait. Touching it opens the **trust scene** (below), which is not a capture and has no balls. A failure waits one local day and nothing is lost; a win moves the trail to stage 3, "waiting at the edge of the park".
5. **Protected habitat.** The park of the biome needs a **Guardian shrine** (3.5: `guardian-shrine-<biome>`, 3 x 3 tiles, rank 4, 400 coins and 12 research, one per park, only sold in its own biome, placed through the edit mode so the reachability guard applies), **room** for the guardian (`Park.canHouse`: the capacity rule, its size 3 or 4) and **park health Good or better (55%)**. All three can be done before the encounter. A guardian that has trusted the player and finds all three ready (after any trip that is over) **moves in at once**; one that waits more than `HABITAT.waitDays` = **360 park days** goes back to the quiet places (stage 2: it can be called again, every step kept).

**The trust scene** (`Legends.createScene` / `view` / `choose` / `settle`). The guardian has **Trust 0 to 100** and the scene has **3 rounds** (one story beat each, with a mood). Trust starts at **10 + 2 per clue found** and must reach the **threshold** after the third round: **80, less 3 per clue found, less 4 when the park is Thriving, less 4 when its shrine stands, less 4 when 70% or more of the region is studied; never below 50 or above 85**. So a trail done well asks 53 to 65 and a bare one about 80, and a Thriving park with a shrine asks 57 at five clues. Each round offers **3 cards** drawn from what the team and the Bag can do, always including the best one; the other two follow the round's seed (nothing is rolled: a card does what its reasons say). The kinds:

| **Card** | **Needs** | **Base trust** | **Cost** |
| --- | --- | --- | --- |
| **Calm it** | a Charmer with stamina left | 24 | 1 stamina |
| **Read its mood** | a Scout | 20 | 1 stamina |
| **Soothe its worries** | a Healer | 22 | 1 stamina |
| **Show strength** | a Battler with a type the chart favours against the guardian's | 18, +10 for the advantage | 2 stamina |
| **Offer a gift** | a berry of the pack, or an evolution item of the guardian's type in the Bag (`ITEM_BY_TYPE`) | 14 for a berry, 26 for an item | the berry; the item only if it trusts you in the end |
| **Step back** | nothing: always there | 6 | nothing |

Every card also shows: the **mood** of the beat (wary: Calm +4, Read +4, Soothe +2, Strength -8, Offer -2, Back +3; proud: Calm -2, Read +2, Soothe -2, Strength +6, Offer +2, Back -2; gentle: Calm +4, Soothe +6, Strength -6, Offer +4, Back +2; curious: Calm +2, Read +6, Strength -2, Offer +4), **+1 per 20 friendship** of the acting member (at most 5) and **-4 when the same card is played twice in a row** (Step back is exempt). The sum is shown with each reason ("+24 Pikachu, your Charmer", "+4 It feels wary now"), the same way the catch odds are. A card that is closed says why ("Needs a Healer with stamina left"). With a Charmer, a Scout and a Healer the best card of every round wins the scene on its own with room to spare (a test checks all fifteen trails); a team that cannot do much can still offer berries; `reachable` is tested over every sequence of cards for every trail, at the hardest threshold a started trail can have.

**Failure is gentle and repeatable.** "It watches you leave. It will answer again tomorrow." The trail keeps every step, every counter and every clue; the berries and the items offered are given back (a win spends the items it used); the next local day (the one clock of the daily limits, which the dev mode can move) the guardian answers again, as often as the player likes. The only price of a scene is the stamina of the members who acted, which goes back to the walk like any other.

**The guardian moves in.** It becomes a resident with `legend: true` and `from: 'legend'`, friendship 60, the trail's level (40, or 45 for a mythical), housed in the park of its biome as **home** (never a guest, so it never counts against the guest limit) and **off duty**. It takes its space like any resident (the capacity rule). **It cannot be released** (Storage says "A guardian stays by its own choice. It can rest in Storage."), but it can rest in Storage and come back (only to a park of its biome, beside its shrine, with the park healthy enough); it cannot be moved to another park, put to work or sent on an expedition (it guards its park); **evolution does not apply** and it **never breeds** (the no-eggs rule already excludes legendaries). Its park skill is **Guardian presence** (`PRESENCE`): **comfort +6 and safety +6 in its park, and the park's bad weather weighs half as much** (the larger of that and the research "climate control"); a second guardian in the same park adds comfort and safety up to +12 each and the weather relief stays the same. The bonus shows in "Why these values?" as a line of its own and is bounded by the table.

**Rewards (once, when it moves in).** The guardian; **reputation +3**; **research** 60 (legend trail) or 90 (mythical trail); a one-time **Pokédex step** ("Win its trust and welcome it as a guardian", 6 research, only on the guardian species, the entry shows a *Befriended* marker and a crown on its cell); and a cosmetic **Survivor profile title** (the existing title list, `link-config.js`): **Guardian Friend** for the first guardian and **Legend Keeper** for five, translated in the five languages. No Survivor power, partner, companion or shiny comes with any of it (20.1; `tests/link-survivor.test.cjs` is untouched). **A guardian is never shiny**: `Shiny.eligible` excludes `leg`, so no sign, egg or encounter can make one.

**Save (park save version 17).** `p.legends = { trails: { <trail id>: { stage, started, day, base, clues, obj, tryDay, wait, done } }, done }`, with `stage` 0 none, 1 started, 2 the guardian answers, 3 waiting at the edge, 4 done; `base` the starting values (planting), `clues` the kinds found, `obj` the best live value or the count since the start of each objective, `tryDay` the local day of the last failed encounter and `wait` the park day it began to wait. A resident of a guardian carries `legend: true` (and so does a waiting or stored record of it). An older save has none and loads unchanged (its revision goes up once, so the upgraded copy wins a merge). **Sanitize** drops unknown trails, takes a stage outside 0 to 4 as a started trail (never a free guardian), keeps a stage 2 or 3 only while its steps are done in the tables, makes the clues unique and the counters whole and bounded, and **repairs a finished trail whose guardian is nowhere** by giving it a place in Storage (the waiting list when Storage is full) ONCE, never a second copy; a guardian that lives with the player finishes its trail; ids stay unique across residents, the waiting list, Storage and eggs. **The merge** keeps the `rev` rule (the higher revision wins) and then takes from the other copy the union of the finished trails, the highest stage, the union of the clues and the best of every counter; a finished trail brings its guardian once, as a record in the winner's Storage with a fresh id, unless the winner has it. An expedition record may carry `legend: { trail, dex }` and its trust scene (`enc.kind: 'legend'`), checked field by field on load.

**The walk (additive).** `rules.legend = { active: true, guardian: { dex, name?, spot? } }` (5.6.13) is the only change to `js/explore/`: with it the walk adds ONE calm wild entry (id 990) at the landmark's neighbourhood, a crown label mark, a compass target, a minimap dot and a code-drawn aura (`fx/fx-guardian-aura` when delivered); the encounter payload carries `legend: true, kind: 'legend'`, the result says `legend: { met }`. Without the rule the same seed gives the same map, the same rolls and the same result (a test runs both and compares the saved walk). The park host opens the trust scene instead of the catch scene, writes the answer into the trail the moment the scene is closed (a reload or an abandoned walk keeps it), and the report lists the clues earned and the guardian's answer.

**Art, sound, dev and tests.** Art (all optional, code-drawn until delivered, `docs/ART_PROMPTS.md` section 17): ten shrines `props/guardian-shrine-<biome>` (48 x 48), `fx/fx-guardian-aura` (8 frames of 32 x 32), `icons/icon-legend` and seven `icons/clue-<kind>` (16 x 16): 19 ids. Sound (19.3): `legend.start`, the soft `legend.answers` bed (with the guardian's cry), the `legend.trust` and `legend.trustdown` ticks, the `legend.stays` fanfare (`jingle.legend`) and `legend.rest`. Dev (18.3): the **Legends lab** and the **Legend lab** scenario. Tests: `tests/park-legends.test.cjs` (the table, every step as a pure rule, the trust maths, the arrival and what follows from it, the shrine and its guard, the Survivor boundary, art and sound), `park-legends-save.test.cjs` (version 17, sanitize, merge, the expedition record), `park-legends-walk.test.cjs` (the walk hook and its equivalence), `park-legends-ui.test.cjs` (the popup in every state, the alert, the scene), `park-legends-dev.test.cjs` (the lab and the self-check); `SMOKE_LEGENDS=http|file node tools/smoke_park.js` plays a whole trail with real clicks at 1440 x 900 and 390 x 844.

**Decisions in force (one line each to change).** (1) The ten legend trails and the five mythical ones use the species of the table above; a species is one row of `TRAILS`. (2) The "specialist expeditions" of the brief are the clue kinds: a fragment is earned by what a trip does (a sighting, a survey, a rescue, a rare friend, a camp in bad weather, a full haul, a new face), not by the roles of the team. (3) The guardian takes its normal space (size 3 or 4), so a small park needs a size step or room made first; only the guest limit is waived. (4) The shrine can be bought from rank 4 before a trail is started (the Legends popup is where its use is explained). (5) A guardian that waited 360 park days returns to the quiet places (about three hours of play; offline time only pauses it). (6) The clue need is 5 of 7 and the research share is 40% for every trail (`research` in a trail row changes one). (7) The restoration kinds are the ones the walk really reports: it counts obstacles cleared in all (not by kind of route) and does not report hazard zones, so the brief's "open N type-gated routes of kind K" and "clear N hazard zones" are the generic *clear N obstacles*; a "develop the land" objective counts buildings and extra habitat zones together, so a park that used its land for zones can still meet it. (8) The three failure-proofing rules of a save: a stage outside 0 to 4 is a started trail (never a free guardian), a finished trail repairs a missing guardian once, a merge never copies one.

### 9.4 The Pokédex

All species of `G.DEX` are listed (967 today, national numbers up to 1024; only species with SpriteCollab sprites are in the game, the missing numbers are not counted). Rules: `js/park/dex.js`, tables and numbers: `js/park/dex-config.js`, screens: `js/ui/park-dex-ui.js`, tests: `tests/park-dex.test.cjs` and `tests/park-dex-ui.test.cjs`.

- **Three states.** *Unknown*: only the number, a silhouette (drawn in code with canvas compositing: the sprite filled dark with `source-in`) and a **hint**. *Seen* (`p.seen`: an encounter, a sighting of the walk, a rescue): name, types, preferred habitats, rarity, where and when it was first seen, and the hint. *Owned* (`p.caught`, or a resident, a stored Pokémon or a waiting newcomer of the species): the full entry. A species stays owned after it is released or evolves.
- **Hints** come only from the park's own data, the first rule that applies: its pre-evolution is owned or seen (*Evolves from X.*); a pool of an open biome lists it (*Found in the Forest region.*, or in several: *Found in the Meadow and Forest regions.*, *Found in the Meadow, Forest and Lake regions.*, each region with its own weather, time of day, tier and rank when it has any: *Found in the Forest region at night.*, *Found in the Lake region in rain (rare, needs rank 2).*, *Found in the Cave region (very rare, needs rank 3).*; plus *Open a Forest park to explore it.* when the player has no park of that biome); a relative of its family is in a pool (*A relative of this Pokémon is found in the Meadow region.*); else, when only a biome that is not open lists the species (or a relative), *Not found in the open regions yet.* (no biome is named; with all ten biomes open no species says it any more, the rule stays for a future biome); else *Not found in any region yet.* (only the species nobody lists: legendary, mythical, Ultra Beast and Paradox species). With the ten pools 853 species show a region or a relative's region, none the *not in the open regions yet* line and 111 the last one (it was 510 before the bigger pools). A species of several biomes names them all (*Found in the Forest, Cave and Swamp regions. Open a Forest, Cave or Swamp park to explore them.*). The *has a hint* filter ignores the *not yet* line. A hint says where and when, never another species the player has not met.
- **The owned entry** adds the park skill and roles, the evolution family (every stage, each edge's requirements in words, the names of unmet stages hidden as ??? with their number), the research meter with its six steps (8.1), the counters (welcomed, evolved, knocked out, released), first seen and first obtained dates, and the player's individuals of the species (residents, stored Pokémon marked *In storage* with *Open in Storage*, and waiting newcomers), each with a button that opens its profile on top.
- **Summary header:** seen, owned, total and completion (owned / total), and the owned percentage of each of the nine generations. **Browse:** search by name or number, sort by number, name, rarity or recently found (with a reverse button), and filter by generation, state, type (any of the chosen), habitat, *can evolve now* and *has a hint*. An unknown species leaks nothing through them: it is found by number and generation only, and sorts last. The filters and the scroll position are kept for the session.
- **Performance.** The grid is a virtual list: only the rows in view plus one above and below exist, one sprite canvas per cell, at most **96** canvases whatever the screen (`DexConfig.GRID`: cells at least 88 px wide and 124 px tall, 8 sheets fetched at a time). A canvas that leaves the view is released at once; sprites are drawn once, still (frame 0 of Idle, no animation), from the shared sprite loader under its own LRU limit (one Idle sheet per species, not the seven animations `G.Sprites.preload` fetches).
- **Save.** Park version **7** adds `dex: { [dex]: { seen, own, where, caught, evolved, bond, ms } }` for every seen species (first times in ms, first region, counters, best friendship, milestone ids paid); `seen` and `caught` stay the flags, `ko` and `conserve.species` are the knocked-out and released counters. Version **6** adds `released`, `conserve` and `stats.released`. Older saves load unchanged, every field is clamped and the revision goes up once.

## 10. Screens, Navigation & Onboarding

### 10.1 Primary screens

| **Screen**               | **Primary actions**                                                        | **Design priority**                                            |
| ------------------------ | -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Park View**            | Place buildings, inspect habitats, assign residents, collect output.       | The emotional home screen; Pokemon should visibly live here.   |
| **Expedition Map**       | Walk the map, open routes, meet wild Pokemon, manage supplies and stamina. | Fast choices with clear risk and return options.               |
| **Pokemon Profile**      | Review identity, history, happiness, friendship, roles, and evolution.     | Make each individual feel personal, not like an inventory row. |
| **Team Builder**         | Create expedition teams, compare roles, and preview route strengths (the top of the Expedition popup). | Explain synergy without overwhelming statistics.               |
| **Pokédex & Research**   | Track discovery, research milestones, families, and regional completion.   | Turn the full asset library into long-term goals.              |
| **Nursery**              | Pair parents, track conditions, care for eggs, and hatch.                  | Warm and celebratory, with clear inherited outcomes.           |
| **Workshop & Inventory** | Craft supplies, manage materials (the Bag), store Pokémon (Storage), and prepare loadouts. | Readable categories and low friction before expeditions.       |
| **Visitor & Reputation** | Review requests, satisfaction, events, and park rank.                      | Connect park quality to progression.                           |

### 10.2 First 10 minutes

1. The player inherits a small sanctuary with one damaged Meadow habitat and a basic Welcome Center. **(Built:** `create()` gives the first park `buildings: ['welcome']`, the plain building of the Land card with its 1 coin of upkeep and 2 coins a day; the visitors' board is open from the first look and the Park launcher shows the "visitors waiting" alert; the second and later parks start bare, and a save already on disk is never given one. `tests/park-new-game.test.cjs`.)

2. They choose a starter partner and learn to feed, assign, and inspect happiness.

3. A short guided expedition introduces one route choice, one resource site, and one catch encounter.

4. The new Pokemon returns to the park and immediately demonstrates its park skill.

5. The player completes one visitor request and earns enough resources for the next habitat.

6. The tutorial ends with a visible goal: unlock Forest access and discover five regional species.

### 10.3 Interface principles

- Desktop-first park view; management screens remain responsive for tablet and mobile web.

- Use clear icons plus labels. Do not depend on color alone for type, status, rarity, or warnings.

- Show the reason behind bonuses and penalties: habitat mismatch, fatigue, friendship, weather, or equipment.

- Avoid excessive modal windows; keep park interactions anchored near the selected habitat or Pokemon. Sections are small popups (10.4), one purpose each, never one big combined screen.

- Support reduced motion, scalable text, keyboard navigation, and readable contrast from the beginning.

- Save frequently and make offline or reconnect behavior understandable.

> **ART PRIORITY - The park should look alive before it becomes large**
>
> A smaller map with visible walking, sleeping, eating, playing, and work animations will feel more valuable than a huge park filled with static sprites.

### 10.4 The park page: a bar and one popup per section

The management UI (`js/ui/park-ui.js`, `css/park.css`) never covers the living park with one big screen. The scene fills the viewport above a slim bottom bar, and every section is its own popup.

- **The bar (the launcher).** One button per popup, in this order: **Park**, **Residents**, **Expedition**, **Evolve**, **Pokédex**, **Bag** (icons, with labels where room allows), then **Edit** (not a popup: it switches to the edit mode of 3.5, and is dimmed with the reason during an expedition); **alert badges**; and the **key stats** (coins, reputation rank, health of the selected park; they open *Account and resources*). There is no park-name button and no Team button any more: the parks live in the Park popup and the team in the Expedition popup. A badge is an icon, a count and a short label, never colour alone, and opens the popup that deals with it: *evolution ready* opens Evolve, *waiting for a home* opens its own popup, *request ready to claim* (met visitor requests of any park) or *visitors waiting* (new requests not looked at yet) opens Visitor requests (it first shows the park that has them), *research available* (a research node that can be bought now and was not there at the last look at the tree; it is announced again when it can be bought again) opens Research, *upkeep short* opens Park (habitat and upkeep, showing the park that is short), *expedition in progress* opens Expedition. The **Park launcher** also carries a count when OTHER parks (not the one on screen) have something to do (upkeep short, a newcomer that left from it waits for a home, a visitor request is ready to claim; an egg or a request ready in the park on screen counts too); the matching chip in the Park popup shows an alert dot. Each button opens only its own popup. On phones the bar has two rows (the seven launchers, equal widths; then badges and stats) and keeps the safe-area insets: the seven launchers fit a 390 px screen without scrolling, so no *More* menu is needed (if a later launcher no longer fits, the row should scroll horizontally, or the least used launchers go under a *More* menu).

- **Next up (the first hour).** The Park popup opens with a **Next up** card above the First steps list (`js/park/guide.js` decides, `nextUpCard()` in `park-ui.js` draws; pure rules that only read the park and the shared save and change no number). At most three lines, the most useful first, each with the button of the popup that deals with it: launch the first expedition; finish the first visitor request (the Welcome Center is inherited, 10.2); the Survivor loop (supplies waiting, or the first run of 2 minutes or more while signed in, or the first companion to invite: only for an account with a link section); the first research upgrade (or the Research Lab that opens the tree, once rank 3 and 54 research are there); the trainer card (after the first expedition or at rank 2, once three residents live in a park). A line disappears by itself when its state is met, so nothing repeats after it is done; **Hide tips** saves `flags.hints_off` and silences the card for good (the flags of the park save are free `[a-z_]` keys: no version change). The Account popup's PokéSurvivor card says the loop in one sentence and offers Claim now and Invite companion when they apply. The card is the first thing under the park chips; the First steps list folds under it (a closed `details` with its count, open as a plain card when Next up is empty or hidden). When a new game's first profile closes, one toast points at the Park popup (it is not saved and follows a fresh start only, and it hides itself when a popup opens). The Account popup also says that research is spent in the Research Lab, and the Expedition popup's pack section says to press I for the Pocket.

- **The bar's width.** On a phone the bar has two rows by design. From 641 px up it is one row while the launchers, the alerts and the key stats fit; when they do not (about 1280 px with three alerts at once) the alerts and the stats move together to a second row, right-aligned, and an alert chip is never squeezed under the stats (`css/park.css`, `.pk-bar-alerts { min-width: max-content }`). The step *the bar never covers an alert chip* of `SMOKE_RESEARCH` forces three alerts and checks, at the page's viewport, that every launcher, chip and the stats are whole, do not overlap and can be pressed at their centre (it fails without the rule at 1280 x 860, where `SMOKE_NURSERY` used to fail the same way).
- **The popups.** Each has a header (title, close button) and its own content, no tabs (the one exception is the Bag: its pockets are a real `tablist` inside one popup, with roving focus; Left, Right, Home and End move along it). The old ids `parks` and `team` are redirects in the `POPUPS` registry: an old link or alert that asks for them opens Park or Expedition. On desktop a centered dialog about 680 px wide, as tall as its content up to the screen (it scrolls inside); on phones a bottom sheet with a dimmed strip left above it. The backdrop dims the park, which stays visible and alive (it is only redrawn a few times a second meanwhile).

  | **Popup** | **Contents** |
  | --- | --- |
  | Park | **The park switcher** at the top (one chip per owned park: biome emblem, name, a health dot and, when that park has something to do, an alert dot; plus *+ New park*; a chip switches the park in place and the content below follows), then the **Your partner** card (6.2: portrait, name, tier chip, friendship bar, the next unlock, its last line, *Talk* and *Profile...*; a short explanation with no partner), summary strip (health, **Size n/max**, space, land, upkeep, residents, reputation), first steps, habitat health (bars, "Why these values?" with Space, Comfort, Food and Safety, repair fence, supplies), the **Visitors** card (8.2), the **Nursery** card (7.2) and the **Research Lab** card (8.4: its level and tier and *Open research...*, or how to build one); links to Environment, Land and buildings and Residents |
  | Environment | Rename, limits (**size and the next step**, space, land, guests, upkeep, weather, expedition region), who fits here |
  | Research | Stacked on **Park** (the *Research Lab* card of the Park popup and of Land and buildings, *Research tree...* in Evolve and the Workshop, and the bar's alert; `dismissOutside: true`, Back / Esc / outside click close it): the strip (research, researched n/19, the best Lab's level and the tier it opens), what is active now, the **Lab upgrade** card (what the next level opens, the three prices with met / not yet, why it is off), then one card per branch (icon, name, n researched) with its nodes by tier, each with its tier, state (*Researched* / *Available* / *Locked* and the reason: the Lab level, the missing prerequisites, the research or coins missing), the effect, the price and **Research...**; *How research works*. A park with no Lab anywhere says how to build one |
  | Research confirm | On top of Research: the effect before and after, the price, what is left, "permanent: it cannot be undone or refunded", **Research it** and Cancel (Esc and an outside click cancel; a node bought meanwhile closes it) |
  | Legend trails | Stacked popup (`dismissOutside: true`; Back / Esc / outside click close it), reached from the **Legend trails** card of the Park popup, from the same card of the Expedition popup (which also lists the guardians of the park on screen that answer, with **Set out to answer {guardian}**, closed with its reason while the team is not three or the guardian answers again tomorrow), from the **Legend trails (n/15)** button of the Pokédex popup and from the bar's alert. The strip (guardians n/15, waiting, answering, rank), then the **fifteen trails as cards in three waves** (starter, advanced and new biomes) grouped by biome. A card shows the guardian (a silhouette while locked), the name, the tier and a state chip: **Locked** (the reason and the three gate conditions with the live regional research percentage), **Ready to start** (*Start the trail*), **In progress** (the five steps as a checklist with bars, the three objectives with bars, the **clue collage**), **The guardian answers** (what the scene is, about how much trust it needs, *Prepare the guardian expedition…*, and why it cannot go today when it cannot), **Waiting at the edge of the park** (the three things its home needs with a check each, the park days left, *Place the shrine…* which enters the edit mode, *Open the park*) or **Guardian of the park** (its line, the presence, *See in Pokédex*); *The story* (three paragraphs) in a details; a short *How a legend trail works*. |
  | Land and buildings | The **Expand park** card first (size now in tiles and space, the next step's size, space gain, price, rank requirement with met / not yet, extra upkeep, the reason it is locked, and **Preview the new land**), then extra zones and buildings, with costs (less with *Construction crew*, 8.4) and why a button is off, and the **Research Lab** card (level, upkeep, the way to the tree) where a Lab stands |
  | Residents | A *Storage* button (used/total) at the top, park jobs and the roster of the park on screen; a resident opens its profile on top |
  | Profile (one resident) | Stats, park skill, job, team, move, *Send to storage* (disabled with the reason on an expedition or when the box is full), *See in Pokédex*; Bonding and training (berry, drills, bond exchange); Evolution button |
  | Storage | Used/total slots and the expansion, search, type filter and sort, one card per stored Pokémon with *Send to a park…*, *Open profile* and *Release into the wild* (8.1); drawn once and then alive, like the Pokédex grid |
  | Stored profile, Send to a park | A read-only profile of a stored Pokémon (the Evolution panel off, with the note); the parks a stored Pokémon can go to, each with its cost or reason |
  | Release (one stored Pokémon) | The confirmation of a release, on top of Storage: the Pokémon, friendship, level, history, research, "permanent", Keep (focused) and Release; the last Pokémon of all (parks, Storage and waiting together) asks for one more tick |
  | Visitor requests | Under **Park** (a *Visitors* card: each request of the park on screen with its type icon, title, a progress bar with its numbers, *In progress* or *Ready to claim*, the reward, **Claim** and **New idea (free / n coins)**; locked with the way to Land and buildings until the Welcome Center stands), and the stacked popup *Visitor requests* (opened from the card with *Visitor requests...* and from the bar's alert, `dismissOutside: true`, Back / Esc / outside click close it): the same board with an explanation of each request and *How requests work* (8.2) |
| Nursery | Under **Park** (a *Nursery* card with the eggs count, the next hatch and a ready badge), also from the bar's egg alert, Residents and the profile of a Pokémon that can breed: level, slots, speed and upkeep, one card per egg (picture, development and warmth bars with the estimated time, the parents, *Warm it* and *Turn it* or *Hatch it!*), *Pair up…*, the upgrade card and *How breeding works*; a park with no Nursery offers to build one |
  | Pair up | Pick two residents (the list says why each is disabled; the second list shows the compatibility reason), a preview of the egg (the species only when discovered, time, berries, the parents' traits, every unmet condition) and *Make an egg* |
  | Hatching scene | The skippable scene (no dismiss outside; Esc skips) and the newborn's card (personality, trait, where it lives, *Meet it*, Continue) |
  | Pokédex | Summary header, search, sort, filters and the virtual grid of all species; an entry opens on top |
  | Pokédex entry | One species: unknown (number, silhouette, hint), seen, or owned (skill, family, **breeding**, research, your Pokémon with their traits) |
  | Evolution (one resident) | Branches, conditions, how to meet each, the Evolve button |
  | Waiting for a home | Newcomers without a park: welcome to a park, or *Send to storage* (with the reason and a link to Storage when the box is full) |
  | Expedition | Top to bottom: **the team** (three slots with role, stamina and readiness; an empty slot opens *Choose a Pokémon* on top, a filled one opens its profile; team roles and type coverage), **the pack** (the ball tier steppers, the supply steppers and a *Bag…* link), **Start expedition** (when it is off, the reason is always shown right under it: team not three, someone too tired, a newcomer waiting for a home with a link to its popup), then the trip in progress (continue, call home) and/or the last report, and the region of the current park. While a trip is out the roster is locked with a note and the pack is shown as fixed |
  | Evolve | Who can evolve (stored Pokémon listed apart as *withdraw to evolve*); links to Workshop, Bag, Achievements and the Research tree |
  | Bag | Pockets as tabs (Balls, Food, Evolution items, Supplies, Materials); every row with icon, count / cap, effect and where from; actions with a preview and a confirmation (8.1) |
  | Bag action | The confirmation of medicine or a berry for a resident, or of converting materials: pick, preview, confirm; closing it spends nothing |
  | Workshop and items | Items carried, balls, supplies, recipes; opened from the Bag it marks the item to craft |
  | Achievements | The ones some evolutions ask for, and how each is earned |
  | Open a new park | Requirements, biome, name; opens on top of Park (from *+ New park*) and returns to it |
  | Account and resources | Coins, berries, balls, research, reputation rank, the Sound card, the **Dialogue moments: on / off** switch (6.2), Save, Log out |
  | A moment with X | The bond moment (6.2): stacked on nothing (it opens only when no popup, walk or edit mode is on screen), `dismissOutside: false`, drawn once: the portrait, the tier chip, three or four short lines (the first is narration), *Continue*; Esc and the close button skip it. The same popup replays a **Memory** from a profile (text only) |
  | Move resident, Bond exchange | Sub-flows on top of a profile |
  | Shop, Done, Discard | The edit mode's popups (3.5): the item palette with filters and effect previews, the summary of the changes (keep, back, discard), and the discard confirmation |
  | Report, Welcome back, Evolution scene | Announcements and the scene (see below) |

- **The view and the expansion preview.** The scene can be dragged, zoomed (wheel, pinch, buttons at the bottom right, keys) and fitted (3.6). **Preview the new land** closes the popups, shows the bigger map with the new strip tinted and outlined in gold, and pans the camera to it; a slim bar takes the launcher bar's place with the step (size, tiles, space, price, upkeep), **Confirm (price)** and **Cancel**. Cancel (or Esc) puts the park and the camera back as they were and buys nothing; Confirm pays, grows the park, keeps the residents where they stand, and a toast and the scene footer say the new size. Confirm is off, with the reason beside it (and a press says it again), while the rank or the coins are missing. The first focus is on Cancel; an update never reloads the page during a preview.
- **Stacking.** A popup may own live elements (the Pokédex grid, the Storage list): the registry has optional `mount`, `resume` and `unmount` hooks for it, and a `once` popup is drawn once and never rebuilt under the player. A cross-link (a plain button such as *Environment…* or *Workshop and items…*) replaces the open popup. A sub-flow (a profile from the roster, the roster from Expedition, Move, Bond exchange, Evolution from Evolve, the unlock flow from Park, a release confirmation or the parks list from Storage, the Workshop and a Bag action from the Bag, the evolution scene from a confirmed evolution) opens **on top** of the popup it came from; the one below is kept as it was, hidden, and comes back, with the focus on the control that opened the sub-flow, when the top one closes.
- **Closing.** The close button, Esc, or a click or tap on the dimmed backdrop closes the top popup; closing the last returns to the live park view and the selection is kept. Closing never commits or cancels anything permanent: every change is made by a button inside a popup. The rule for the backdrop is one flag per popup in the `POPUPS` registry, `dismissOutside`: true for every working popup (the release confirmation, the Bag confirmations and the Pokédex included: closing them keeps and spends nothing); **false for the report, the welcome-back summary and the evolution scene**, which close with their own buttons (the report and the summary also with Esc and their close button; the report stays reachable in Expedition until dismissed). The evolution scene has no close button and Esc skips it. The catch scene and the walk's pause menu belong to the walk and are not popups; they sit above everything and ignore outside clicks.
- **Scene, bar and walk.** A click on a resident in the scene opens its profile popup (and the resident answers with a line: a speech bubble over it, one at a time, 6.2). The profile has a **Bond** block (tier, what it unlocks, *Say hello*, *Make partner* / *Clear partner* with the reason when off, and **Memories**). A caption above the popups and a polite live region carry the lines for the cases the bubble cannot (a popup covers the scene, the speaker is away or stored, a screen reader). While any popup is open the scene and the bar are `inert` (the backdrop covers them, so one outside click closes the popup and a second press uses the bar). During an expedition every popup is closed and the bar is hidden: the real-time walk takes the screen (its own HUD has the pause button), and the report opens as a popup when it ends.
- **Layers** (low to high): scene and bar, walk, popups, the walk's own screens (catch scene, **trust scene of a guardian**, pause menu), toast, the **voice caption** (6.2).
- **The trust scene.** Over the walk, in the catch scene's layer and with its conventions: a header ("The guardian answers", Round n of 3), the team and the guardian with its calm aura (code-drawn; still for reduced motion and the calm setting), the beat of the round as a story panel with the mood ("It feels wary"), the **Trust meter** (`role="meter"`, with the threshold marked and read aloud), the "What to do" line, **three cards** (a real button each, 44 px on touch, the effect on Trust and the reasons on the card, a note on hover and keyboard focus and an (i) button for touch, the strongest one marked *suggested*), **Step back**, and what is closed with its reason. Keyboard: Tab to a card, Enter plays it, Esc closes a note. At the end: what happened, the habitat checklist when it won ("will wait at the edge of the park" or "will move in when you get home"), or "It watches you leave. It will answer again tomorrow" with "every step is kept, nothing was spent", and **Continue the walk**. The bar's alert chip says **the guardian answers** (a guardian is ready to be answered) or **a legend trail step is ready** (something changed that the player has not looked at); the bar keeps its seven launchers.
- **Accessibility.** Each popup is `role="dialog"` with `aria-modal` and a labelled title; Tab and Shift+Tab stay inside the live popup; Esc closes the innermost layer; Left/Right/Home/End move along the bar (and along the Bag's tabs); focus returns to the pressed button on close and focus rings are always visible. Controls are at least 44 px; titles and buttons use the pixel font, text the readable sans. With reduced motion popups appear and disappear at once (otherwise a short fade and slide); the Pokédex grid never animates. The grid is keyboard accessible (one tab stop; arrows, Home, End and Page keys move between cells, Enter opens an entry).
- **Testing.** `node --test tests/*.test.cjs` (the DOM tests need jsdom: `JSDOM_PATH` or `/tmp/parkdom/node_modules`; they skip without it); with real mouse clicks in headless Chrome: `CHROME_PATH=<chrome> NODE_PATH=<folder with puppeteer-core> node tools/smoke_park.js` (starter pick, every bar launcher, the Park popup's chips and unlock flow, Storage (store, keep, send to a park, release), the Bag (tabs, medicine and conversion with previews), an expedition from the merged popup and its retreat, and the **park size** (an expansion bought through Preview and Confirm, pan, zoom and the camera kept across a walk) with the frame time; fails on any console error; run it at 1280x860 and at `SMOKE_VIEWPORT=390x844`; `SMOKE_REQUESTS=http` adds the visitor board and nickname steps, and the default run has a short step for both; `SMOKE_RESEARCH=http` builds the Research Lab with a real click, buys a node through the confirm step and checks the effect, the alert, the Lab upgrade and the phone rules).

## 11. Minimum Viable Product

The MVP should prove one complete promise: park care prepares the player for an expedition, the expedition brings home a meaningful new resident, and that resident changes the park.

### 11.1 Included scope

| **Area**           | **MVP commitment**                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| **Species**        | 40-60 fully defined Pokemon from one launch region.                                                               |
| **Park**           | One map, four habitats, 8-10 buildings, placement, upgrades, and visible residents.                               |
| **Expeditions**    | One region walked in real time (5.6), five encounter categories, team of three, stamina and supplies.             |
| **Catching**       | Light battle plus food, observation, and rescue approaches.                                                       |
| **Pokemon growth** | Level, friendship, happiness, one personality, one park skill, one primary role.                                  |
| **Evolution**      | Level, friendship, and item-based rules for supported families.                                                   |
| **Nursery**        | Compatibility, egg timer, one inherited trait, hatching, and early bond bonus.                                    |
| **Progression**    | Coins, Research Points, supplies, visitor requests, research unlocks, and park ranks.                             |
| **Persistence**    | Shared PokéSurvivor account or guest save, cloud-synced through the existing save layer, safe reconnect behavior. |
| **Presentation**   | Pixel park, simple resident animations, audio feedback, and readable management UI.                               |

### 11.2 Explicitly outside the MVP

- **No PvP** - Competitive balance would distract from proving the sanctuary loop.
- **No global trading** - Economy abuse and duplicate value need to be understood first.
- **No real-time multiplayer** - Park simulation and synchronization add major technical cost.
- **No full move catalog** - Each supported species receives a small curated skill kit.
- **No complex genetics** - One inherited trait is enough to test nursery value.
- **No full 967-species roster** - New species arrive in balanced, themed content batches.

### 11.3 MVP user stories

- As a player, I can place and upgrade habitats so different species can live comfortably.

- As a player, I can inspect why a Pokemon is happy, tired, or unsuitable for an assignment.

- As a player, I can prepare three partners and choose a route through an expedition.

- As a player, I can catch or rescue a wild Pokemon using more than one strategy.

- As a player, I can bring a new resident home and immediately assign a useful park role.

- As a player, I can build friendship, evolve by choice, breed compatible residents, and hatch an egg.

- As a player, I can see regional and park progress and understand what unlocks next.

- As a player, I can close the browser and safely continue later.

### 11.4 Definition of done for the first public test

- A new player completes onboarding without developer help.

- The full park -\> expedition -\> catch -\> assignment loop works with persistent save data.

- At least 40 species have complete data and no placeholder rules in the launch region.

- No common path can permanently block progression or leave a Pokemon unusable.

- The game performs acceptably on a typical laptop browser and reloads assets efficiently.

- Analytics can measure tutorial completion, expeditions, catches, assignments, and return sessions.

## 12. Web Architecture (built on the PokéSurvivor codebase)

This game ships as a **separate page in the same repository** (`park.html` / `dev-park.html`), reusing the PokéSurvivor core, data, and platform layers. It follows the project rules: plain browser JavaScript on the shared `G` namespace, no framework, no build dependencies beyond `tools/build.js`, nothing paid, and it still opens by double-click. See Appendix D for the file-by-file reuse map.

### 12.1 High-level stack

| **Layer**             | **Responsibility in this project**                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Page and UI**       | Plain DOM screens plus pixel icons, reusing `G.UI`, `G.Icons`, the font, the CSS, and the screen-show pattern. No React or Next.js.  |
| **Game scenes**       | Canvas 2D park view and expedition map using `G.Camera`, `G.Tiles`/`G.World`, and `G.Sprites`. No Phaser.                            |
| **Rules and economy** | Deterministic client-side modules under `js/park/` driven by JSON-like data files. Seeded randomness so rolls can be reproduced.     |
| **Persistence**       | `G.DB` save (local plus Firebase `saves/{uid}`), with the park stored in its own namespaced section of the same save document.       |
| **Authentication**    | Existing flow in `G.DB`: guest, username and password, or Google. Same account as PokéSurvivor.                                      |
| **Asset delivery**    | Existing per-species sheets in `assets/pokemon/{dex}/`, loaded by region and habitat through `G.Sprites.preload` with its LRU limit. |
| **Localization**      | Existing `G.I18n` (English source text, 6 languages) and the build step that generates language files.                               |
| **Analytics**         | None at first. Local counters in the save; any remote metric must respect the Firestore write budget.                                |

### 12.2 Action flow (client-authoritative, with sanity checks)

1. **UI action** - Player issues a park, expedition, crafting, or care action.
2. **Rule check** - A pure function validates ownership, stamina, inventory, and prerequisites against the save.
3. **Resolve** - Deterministic rules plus seeded randomness compute the outcome; the seed is stored with the expedition so a reload cannot re-roll it.
4. **Apply** - State changes, rewards, timers, and history are written to the in-memory save in one step.
5. **Commit** - `G.DB.commit()` persists locally; cloud upload follows the existing throttled push and the manual Save button.
6. **Feedback** - Animations, sounds, and toasts reflect the applied delta.

> **PROJECT CONSTRAINT - No server of our own**
>
> The project may not add paid services, and recent work has been cutting Firestore writes. The sanctuary game therefore runs client-side. Anti-cheat is limited to what the current save layer already does (sanitizing and capping values on load) and is acceptable because the MVP is single-player with no shared economy or ranking. Re-evaluate before adding trading, visiting, or leaderboards.

### 12.3 Core entities

| **Entity**           | **Key data**                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| **Player**           | Identity, settings, progression, currencies, tutorial state, last active time.                         |
| **Park**             | Map layout, reputation, unlocked land, buildings, decorations, active requests.                        |
| **Habitat**          | Type, level, capacity, health values, resident IDs, assigned helpers.                                  |
| **PokemonSpecies**   | Static definition: types, assets, habitats, roles, skills, evolution, breeding, encounter rules.       |
| **PokemonInstance**  | Owner, nickname, level, friendship, stamina, happiness, personality, trait, assignment, history.       |
| **Expedition**       | Region, seed, weather of the day, team, packed supplies, the saved walk, the catch scene being played. |
| **Encounter**        | Species, temperament, conditions, actions taken, catch confidence, resolution.                         |
| **Egg**              | Parents, species result, inherited trait, care progress, hatch state.                                  |
| **InventoryItem**    | Item definition, quantity, source, use rules, and stack limits.                                        |
| **ResearchProgress** | Species observations, milestones, regional completion, and unlocks.                                    |

### 12.4 Content pipeline

1. Normalize every sprite: filename, dimensions, anchor point, animation capability, and region grouping.

2. Create a species source sheet or content editor with validation for required fields.

3. Export versioned JSON consumed by both the server and client.

4. Validate evolution references, breeding groups, habitats, skills, and encounter tables in CI.

5. Pack sprites into regional texture atlases and lazy-load only the current park or expedition content.

6. Track content version on saved data so balance changes and migrations remain safe.

### 12.5 Example species definition

```json
{
  "speciesId": 25,
  "name": "Pikachu",
  "types": ["Electric"],
  "preferredHabitats": ["Meadow", "PowerGarden"],
  "parkSkill": "generator_assist",
  "expeditionRoles": ["Scout", "Charmer"],
  "rarity": "Uncommon",
  "temperamentTags": ["Curious", "Social"],
  "evolution": {
    "method": "item",
    "item": "thunder_stone"
  }
}
```

> **SAVE INTEGRITY - Validate on load, not on a server**
>
> Catches, breeding results, timers, crafting, and rewards are computed by pure rule functions with seeded randomness, and the save is sanitized and capped when it loads (as `G.DB` already does). This is enough for a single-player MVP and avoids any server cost.

## 13. Development Roadmap

| **Phase**             | **Goal**                                                                                                  | **Exit criteria**                                                                           |
| --------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **0. Paper rules**    | Prove loops and economy with spreadsheets, wireframes, and simulated encounters.                          | Core resources, catch logic, fatigue, and park output can be balanced without art polish.   |
| **1. Vertical slice** | One habitat, one building, 6-10 species, one short expedition, and one complete catch-to-assignment loop. | A tester understands the fantasy and wants to repeat the loop.                              |
| **2. Systems alpha**  | All MVP systems function with placeholder content and persistent saves.                                   | No critical blockers across park, expedition, growth, nursery, and research.                |
| **3. Content beta**   | 40-60 species, launch region, onboarding, audio, polish, and analytics.                                   | Public testers can play independently and content is balanced enough for retention testing. |
| **4. Post-MVP**       | New regions, social visiting, trading, events, deeper customization, and original content.                | Expansion decisions are guided by real player behavior.                                     |

### 13.1 First prototype backlog

- Build a data loader for 10 species and one evolution family.

- Render a small park map and move assigned sprites between idle points.

- Implement habitat capacity, comfort, food, safety, and one helper bonus.

- Create a three-member team builder with stamina and role labels.

- Implement a short real-time expedition (5.6) with a resource site, a type-gated route, and one wild encounter.

- Resolve one peaceful catch and one lightweight battle catch.

- Return the new Pokemon to the park and assign its park skill.

- Save and reload all player state.

## 14. Analytics & Balance Questions

| **Metric**                        | **Question it answers**                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| **Tutorial completion**           | Do players understand the park-to-expedition loop?                      |
| **First expedition completion**   | Is preparation clear and is the route appropriately difficult?          |
| **First catch success / failure** | Does catching feel fair, readable, and exciting?                        |
| **Resident assignment rate**      | Do collected Pokemon immediately become meaningful?                     |
| **Habitat health distribution**   | Are care systems understandable or constantly frustrating?              |
| **Roster rotation**               | Does stamina encourage variety without feeling restrictive?             |
| **Nursery usage**                 | Is breeding attractive without becoming mandatory?                      |
| **D1 / D7 return**                | Does the daily park rhythm create a reason to come back?                |
| **Species usage spread**          | Are only a few powerful Pokemon dominating all roles?                   |
| **Session length and exit state** | Do players leave at natural stopping points rather than from confusion? |

### 14.1 Fair live-event model

- Seasonal migrations that change encounter tables for a limited period.

- Community-style conservation goals that do not require synchronous multiplayer.

- Decorations, trainer-card themes, and park visual rewards instead of power-only exclusives.

- Guaranteed progress toward rare encounters rather than extremely low-probability draws.

- Catch-up paths when an event ends, so favorite species do not disappear forever.

> **TRUST & RETENTION - Monetization guardrail**
>
> For a fan-first experience, avoid paid random Pokemon acquisition and pay-to-win stamina. If a future authorized product needs monetization, prioritize cosmetics, optional expansion content, and transparent convenience that does not reduce care or collection fairness.

## 15. Key Risks & Mitigations

| **Risk**                      | **Why it matters**                                                       | **Mitigation**                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| **Intellectual property**     | Pokemon assets and characters cannot automatically be used commercially. | Treat as a fan prototype, obtain permission, or replace with original creatures before commercialization. |
| **Roster scope**              | 967 sprites create a false sense that all content is ready.              | Ship regional batches only after each species has complete rules and QA.                                  |
| **Static park**               | A management UI without life will feel like a spreadsheet with sprites.  | Prioritize idle routines and a few expressive animations early.                                           |
| **One best team**             | Players may ignore most species if raw combat power dominates.           | Use roles, fatigue, biome conditions, jobs, and peaceful approaches.                                      |
| **Breeding grind**            | Perfect-trait chasing can undermine the cozy fantasy.                    | One light trait (never guaranteed, 55% at best), no stats; a parent rests 30 park days; a few egg slots; the hatched research step pays once per species; warming and turning shrink with use; nothing is bought or sped up by money; wild-caught and rescued Pokémon stay fully valuable; mystery eggs are rare and optional (7.2). |
| **Economy inflation**         | Passive park output can make choices meaningless.                        | Balance sources and sinks in simulation before adding more currencies.                                    |
| **Offline punishment**        | Timers and care needs can create anxiety.                                | Pause harsh consequences offline and provide a welcoming return summary.                                  |
| **Browser performance**       | Many animated pixel assets can overload memory and draw calls.           | Use atlases, culling, limited active residents, and region-based lazy loading.                            |
| **Cheating / save tampering** | Client-only outcomes can break progression and future social systems.    | Use seeded rules, sanitize and cap the save on load, and revisit a server before any shared economy.      |

## 16. Open Design Decisions

| **Decision**             | **Recommended default for prototype**                                                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Battle interaction**   | Turn-based, two active skills per Pokemon, short encounters, clear retreat.                                                                                             |
| **Time model**           | Real-time park timers with no harsh offline decay; expeditions are active sessions.                                                                                     |
| **Park layout**          | Grid or snap placement with authored paths and habitat boundaries.                                                                                                      |
| **Catch visibility**     | Show Low / Fair / Good / Excellent confidence plus contributing factors.                                                                                                |
| **Resident population**  | Limit visible active residents per habitat; rotate background residents intelligently.                                                                                  |
| **Breeding time**        | Progresses in real time, accelerated by care and nursery quality, never by paid randomness.                                                                             |
| **Player avatar**        | Simple trainer profile and card in MVP; walking avatar can follow later.                                                                                                |
| **Social layer**         | Shareable park snapshot and trainer card before visits, trade, or multiplayer. Built (16.2): codes and a picture, nothing of value in them, no server.
| **Commercial direction** | Decide early whether this remains a private fan project or transitions to original IP.                                                                                  |
| **Evolution**            | Optional and player-confirmed, all six triggers playable; rules and numbers in 6.3 (Implemented rules). Open: real-time expedition feeds for the deferred achievements. |

### 16.1 Immediate next design outputs

1. Create the 10-species prototype roster and complete every field in the content template.

2. Wireframe Park View, Team Builder, Expedition Map, Encounter, and Pokemon Profile.

3. Define the launch-region economy in a balance sheet: sources, sinks, timers, and upgrade costs.

4. Prototype one habitat with visible residents and one park job.

5. Test the full vertical slice before preparing data for additional species.

> **PRODUCT TEST - North-star test**
>
> After one expedition, the player should care about the Pokemon they met, understand why it belongs in the park, and look forward to the next habitat or discovery.

### 16.2 Trainer card and park snapshot (built)

The first social step needs no server, no account link and no shared economy: a player can show another player who they are and what a park looks like, and nothing else changes. Rules: `js/park/trainer.js`, numbers and the title table: `js/park/trainer-config.js`, screens: `js/ui/park-trainer-ui.js`, tests: `tests/park-trainer.test.cjs` and `tests/park-trainer-ui.test.cjs`, browser run: `SMOKE_SOCIAL=http|file node tools/smoke_park.js`.

- **Where it lives.** The Account popup has a "Trainer card" entry that opens one popup (`trainer`). The bar keeps its seven launchers. The popup has five parts: your card, the profile, Share, Look at a code, the Trainer book.
- **The profile** (`p.trainer`, account-wide, cosmetic; park save version 20): a name (16 letters, numbers and spaces; the same character rules as a nickname), a motto (40), one title and up to three Pokémon "on show". The name is never taken from the login: nothing about the account (email, uid, display name) is on a card unless the player types it. A title is earned by one number of the save and pays nothing: Newcomer, Collector (25 species), Curator (100), Archivist (300), Trail Ranger (10 expeditions), Egg Keeper (10 hatched), Conservationist (10 released), Field Scholar (12 research nodes), Shiny Spotter, Sanctuary Builder (3 parks), Legend Keeper. An unearned title is refused and a faked one is reset by `sanitize`.
- **The card** shows the name, motto, title, reputation rank, the park day, the counts (species owned of all and seen, parks, residents, shiny species, legend trails, research nodes, staff, achievements, hatched, expeditions), the partner and the Pokémon on show (species, nickname, level, shiny, bond tier).
- **The snapshot** of one park shows its name and biome, size step, residents (count, species, the six best: shiny first, then friendship, then level), buildings, Nursery and Lab levels, decoration (total and the five most placed kinds) and the mood (overall, comfort, food, safety, with the habitat words).
- **The code.** `PPK1-<base64url of the JSON>-<8 hex>`: about 1,000 to 2,000 characters (the limit is 3,000; the longest possible one, with multi-byte names everywhere, is tested to stay under 85% of it). It can be pasted over several lines. The 8 hex digits catch a mistyped or cut code; they are **not a signature**, because a code is a picture of a moment and never worth anything. Share also saves the same view as a PNG (text and bars only, so it works from a `file://` page) and Copy falls back to "select and press Ctrl+C" when there is no clipboard.
- **Reading a code is safe.** `decode` rebuilds the view field by field from a whitelist (`cleanView`): unknown species, buildings, decoration, biomes and titles are dropped (own keys only, so `__proto__` or `constructor` find nothing), every text is cleaned and cut, every number clamped and every list capped, a text over the length limit is refused before it is parsed, and the screens HTML-escape what is left. A code holds no coins, items, Pokémon or rewards, and **nothing in the game changes when one is read or kept** (tested: the save is identical apart from the book and its revision).
- **The Trainer book** keeps up to eight cards or snapshots (`p.trainer.book`: the code and the park day). Keeping a newer code of the same trainer or park replaces the older one. A save repair drops invalid or duplicate entries; a merge of two copies keeps the winner's profile (a blank name or motto takes the other's) and joins the books.
- **Fairness.** No reward, no ranking, no effect inside PokéSurvivor: the trainer files read nothing of `G.Link`, `G.DB` or the network (tested by a source scan).
- **Defaults chosen** (change `trainer-config.js` and the tests that follow it): 3 Pokémon on show, 8 book entries, the title table above, and no automatic name from the account.
- **Still after the MVP** (design 11.2): visiting another park, trading, friends lists and any server, which would be the moment to revisit a signature on the code.

**APPENDIX**

## 17. Multiple Parks (Biomes, Limits, Upkeep)

A player can run **several parks at once** (at most **10**, one per biome). Each park is its own place with its own biome, limits and map; coins, supplies, the Bag, the Storage, reputation and the expedition team stay shared. The Park popup is their single home (a chip per park, *+ New park*). This extends sections 3, 8 and 12 and is implemented in `js/park/biomes.js`, `economy.js`, `habitats.js`, `park.js` and `js/ui/park-ui.js`.

### 17.1 What is per park and what is shared

| **Per park**                                                             | **Shared by all parks**                              |
| ------------------------------------------------------------------------ | ---------------------------------------------------- |
| Biome, player-editable name, unlock time, map seed                       | Coins, Research Points, Poké Balls, the Bag's supplies and materials |
| Main habitat (cleanliness, fence), extra habitat zones, buildings        | Berries (the larder is shared; food is per resident) |
| Size (expansion step), resident capacity, land slots, duty slots, guest limit | Reputation and rank                                  |
| Upkeep state (paid or overdue), local weather, expedition region         | Expedition team, expedition in progress and history  |
| Residents: each Pokémon belongs to **exactly one** park and can be moved | Pokédex discoveries, clues and statistics, **the Storage** (its Pokémon live in no park) |

### 17.2 Unlock rules: rank and coins

The n-th park needs the rank of its slot and a **one-time coin fee**, and **the biome itself may ask for more**: the player needs the higher of the two ranks and pays both fees. Each shortfall is explained in the "Open a new park" message, which lists the ten biomes in three groups (the starter four, the advanced two, the new four), each with its rank and fee, the species it hosts, its weather and its challenge; biomes that are taken are listed with the reason they cannot be chosen.

| **Park (slot)** | **Rank needed**           | **Reputation** | **Fee**     |
| --------------- | ------------------------- | -------------- | ----------- |
| 1               | 1. Small Sanctuary        | 0              | start       |
| 2               | 2. Community Park         | 10             | 200 coins   |
| 3               | 3. Regional Reserve       | 25             | 500 coins   |
| 4               | 4. National Research Park | 45             | 1,000 coins |
| 5               | 4. National Research Park | 45             | 1,500 coins |
| 6               | 4. National Research Park | 45             | 2,200 coins |
| 7               | 5. World Sanctuary        | 70             | 3,000 coins |
| 8               | 5. World Sanctuary        | 70             | 4,000 coins |
| 9               | 5. World Sanctuary        | 70             | 5,200 coins |
| 10              | 5. World Sanctuary        | 70             | 6,500 coins |

| **Group**    | **Biome**    | **Rank the biome asks** | **Fee on top** | **Cost of the 2nd / 3rd / 4th / 5th park of it** |
| ------------ | ------------ | ----------------------- | -------------- | ------------------------------------------------ |
| **Starter**  | Meadow, Forest, Lake, Cave | 1 | 0 | 200 / 500 / 1,000 / 1,500 |
| **Advanced** | Power Garden | 3. Regional Reserve | 150 coins | 350 / 650 / 1,150 / 1,650 |
| **Advanced** | Cold Reserve | 3. Regional Reserve | 150 coins | 350 / 650 / 1,150 / 1,650 |
| **New**      | Swamp, Highland, Coast, Desert | 4. National Research Park | 250 coins each | 450 / 750 / 1,250 / 1,750 |

`MAX_PARKS = 10`, `PARK_UNLOCKS` (the slots) and `BIOME_UNLOCKS` (the biomes) are in `economy.js`; `Economy.nextPark(p, biomeId)` adds the two (`rank` = the higher, `cost` = the sum, with the slot and the biome parts also returned) and `Park.canUnlock` / `unlockPark` use it. **A biome can be owned once** (a second park of the same biome is refused with the reason): with ten parks at most, every biome can be run at the same time, so every wild species can be caught and every park kept. The old table (four parks, `MAX_PARKS = 4`) is the first four rows, unchanged; an old save loads as it was. Reputation is earned simply and visibly: **+1** per new resident, **+2** per Pokémon won on an expedition, **+1** per completed expedition, and **+0.03** per park day for every Thriving park (health 75+).

### 17.3 Limits of a park

1. **Resident capacity** - size units (Machop takes 2); it grows with the park's size (3.6). New arrivals and moves are only accepted while there is room; residents already living there are never removed if capacity later drops (they only add crowding, which lowers comfort and safety).
2. **Building and habitat slots (land size)** - the main habitat takes 1 slot, every extra habitat zone and every building takes 1 more. Which zones a biome allows is data (a Meadow can add Forest or Lake zones). More land slots come with size (3.6). The three MVP buildings are the Welcome Center (+2 coins a day), Berry Garden (+1 berry a day) and Care Center (+0.5 stamina a day), one of each per park.
3. **Species rules** - a species is **at home** (a preferred habitat is in the park), **at ease** (one of its types likes the biome) or **out of place**. Out-of-place species ("guests") lower comfort and the biome only lets a limited number of them _move in_. Pokémon the player already owns are always cared for, even when they are out of place.
4. **Daily upkeep** - coins and berries per park day (30 s), see 17.5.

### 17.4 The ten biomes

All ten are open. Meadow, Forest, Lake and Cave are the **starter** biomes; Power Garden and Cold Reserve (opened by step 2, with their own region, size rows, catalog, walk and look) are **advanced**; Swamp, Highland, Coast and Desert are **new**: each one entry in `biomes.js` (data) plus its rows in `size-config.js`, `decor-config.js`, `explore/config.js` and `wild-config.js`.

| **Biome** (size 0) | **Space (+fence)** | **Cap at size 7** | **Land** | **Duty** | **Guests** | **Upkeep a day** | **Unlock (rank / fee)** | **Walk landmark and hazards** | **Wild pool** | **Expedition region** |
| ------------------ | ------------------ | ----------------- | -------- | -------- | ---------- | ---------------- | ----------------------- | ----------------------------- | ------------- | --------------------- |
| **Meadow**       | 10 (+4)  | 30 | 4 | 3 | 4 | 1 coin                 | 1 / 0       | Standing Stone; thorns, poison marsh | 146 | Meadow Trail |
| **Forest**       | 12 (+4)  | 28 | 5 | 3 | 3 | 2 coins + 0.5 berries  | 1 / 0       | Ancient Tree; thorns, poison marsh   | 146 | Whispering Woods |
| **Lake**         | 8 (+4)   | 24 | 4 | 2 | 2 | 2 coins + 0.5 berries  | 1 / 0       | Heron Rock; poison marsh, cold wind, thorns | 148 | Lakeside Run |
| **Cave**         | 8 (+3)   | 22 | 4 | 2 | 2 | 3 coins + 0.75 berries | 1 / 0       | Crystal Cavern; lava edge, poison marsh, cold wind | 146 | Echo Tunnels |
| **Power Garden** | 8 (+4)   | 26 | 5 | 3 | 2 | 3 coins + 0.5 berries  | 3 / 150     | Storm Pylon; static field, poison marsh, lava edge | 93 | Voltage Flats: Power Circuit |
| **Cold Reserve** | 8 (+4)   | 23 | 4 | 2 | 2 | 4 coins + 0.75 berries | 3 / 150     | Frost Obelisk; cold wind, thorns | 89 | Frostmere: Icebound Trail |
| **Swamp**        | 9 (+4)   | 25 | 4 | 2 | 3 | 2 coins + 0.5 berries  | 4 / 250     | Heart Mangrove; poison marsh, thorns | 123 | Misty Fen: Bog Boardwalk |
| **Highland**     | 7 (+3)   | 27 | 4 | 3 | 2 | 3 coins + 0.5 berries  | 4 / 250     | Sky Cairn; thin air, cold wind | 123 | Skyreach: Ridge Trail |
| **Coast**        | 9 (+4)   | 29 | 4 | 2 | 3 | 2 coins + 0.25 berries | 4 / 250     | Tide Arch; crashing surf, thorns | 126 | Sunny Shore: Tide Pool Path |
| **Desert**       | 7 (+3)   | 21 | 3 | 2 | 2 | 3 coins + 1 berry      | 4 / 250     | Sun Ruin; scorching sand, lava edge | 123 | Dune Sea: Oasis Road |

*How they differ.* **Power Garden:** steel and cable land, roomy (cap 26) and priced to match; Electric natives, powered gates in the walk; at ease for Ground, Fire and Psychic species too. **Cold Reserve:** compact (cap 23), costly to keep cool; frozen lakes in the walk, an Ice type freezes the way across deep water. **Swamp:** berry-rich (forage 2) and welcoming (3 guests), a bog in the north-east of the park, a pool in every expansion strip; slow, poisonous trails. **Highland:** the biggest dry land after the Meadow (cap 27 from a base of 7: three space a step), rock spires, thin air and narrow ledges on the walk. **Coast:** the most open land (cap 29) and cheap to run, the sea along the north wall, tide pools; wide beaches and fords on the walk. **Desert:** the smallest, hardest park (cap 21, 3 land slots, water and food shipped in: 3 coins + 1 berry), one oasis, long trails with two camps. The size steps of each (prices, ranks, space, land, duty, guests, decoration, upkeep) are the rows of `size-config.js`; every biome ends at rank 5 and at most 2.5 coins and 1 berry more a day. The seeded **scenery** of a strip follows the biome's own density (`SCENERY`): a bog in every Swamp strip, one oasis only in a Desert.

The biome also decides:

- **Map look** - a `G.Tiles` palette (Shady Forest, Emerald Jungle, Sea Grotto, Crystal Cave, the Volt Plant and Glacier arenas for the Power Garden and the Cold Reserve, and **four park-only palettes appended to the game's list for the Swamp, Highland, Coast and Desert**: Mangrove Bog, Windswept Highland, Sunny Shore, Dune Sea, with their own palm, cactus, mangrove and pine trees) and a generated, bounded map (24x16 at size 0, up to 44x28 with the expansions of 3.6): water body (a biome may add `pools`: the Swamp's two bogs, the Coast's two tide pools; the Coast's sea runs along the north wall), trees, rocks, and pillars (caves, the Highland's spires, the Desert's sandstone). The game's own palettes are never changed (a test hashes them) and `BIOMES.length` only grows at the end: the game's biome rotation uses its first three entries. The park's map seed makes every park look different but always the same. Only sites reachable from the gate are used, so nobody gets stuck.
- **Who thrives** - preferred habitat match gives a comfort bonus, an out-of-place species a penalty. A species' habitats come from its types (`TYPE_HABITAT` in `species-park.js`: each type is at home in the biomes whose wild pool scores it 1.5 or more) and a biome also **likes** some types (at ease). So the species a biome lists are almost all at home or at ease there (at most 3% of a new biome's pool is out of place; 0% in the Power Garden and the Cold Reserve, whose `likes` include the edge types of their pools). The park detail panel explains each resident ("Pikachu prefers the Meadow / Forest; the Cave is out of place for it").
- **Local weather** - three or four weighted states per biome, picked from the park seed and a 10-minute time slot (so a reload never changes it). Each has a comfort effect and a small catch-odds effect (for example Rain at the Lake: +3 comfort, +4% catch odds). The ids are shared (the audio and the walk read them), the names are the biome's own: Power Garden clear / thunderstorm / static; Cold Reserve snowfall / flurries / blizzard; **Swamp** marsh fog / warm rain / thick air (the walk plays fog, rain, clear); **Highland** crisp air / mountain gale / cloud bank / mountain storm (clear, chill, fog, storm); **Coast** sea breeze / squall / sea fog / tide storm (clear, rain, fog, storm); **Desert** scorching sun / dry and bright / dry storm (heat, clear, storm). A biome's wild pool only uses weather its park really makes. The park scene tints and draws rain, snow or none for each (snow flakes for the Cold Reserve).
- **Expedition region** - the map's look, its wild Pokemon and its hazards come from the park's region, never from another one (Echo Tunnels: a cave map, lava edges, ore and a Crystal Cavern, with about 146 wild species in the Cave pool, 15 drawn per trip and about 10 kinds placed: Zubat, Geodude, Diglett, Machop and Onix are among the common ones, see 9.1). The old four-to-six species list of each region (`Biomes.REGIONS[].pool`) only plays for an expedition saved before the trails (an older record has no `wild`). Each of the ten biomes has a region of its own and the walk plays the biome of the park (`ExploreHost.biomeFor`): a biome that the walk does not know plays as the Meadow, but all ten are known.

### 17.5 Upkeep and time away (never punishing)

- Each park day every park pays its upkeep from the shared coins and berries, after earning its own visitor income. A park with nobody living in it has no visitors, so it earns nothing.
- **Overdue upkeep only softens bonuses**: visitors tip half and comfort drops by 3 per overdue day (up to 15). It clears the moment the upkeep is paid again. It never harms, removes or releases a Pokémon.
- **Offline time only pauses or softens**: after being away, at most 20 park days (10 minutes) are applied (`MAX_CATCHUP`; it was 6 days, 3 minutes, until 2026-12-01: a modest idle payout that stays far below the income of playing: a few hundred coins at most for a healthy park). A park that cannot afford its upkeep during that catch-up simply **pauses** for the day: no income, no overdue mark. Resting is free, so tired residents recover.
- On return a **"Welcome back" summary** lists what changed (coins, berries, reputation, upkeep paid) and says that nothing was lost.

### 17.6 Moving residents and expeditions

- **Moving a resident** (and sending a stored Pokémon to a park) costs 2 stamina, or 8 coins when it is too tired to walk. The destination's space and species rules are checked first, with clear messages ("Cave Park is full (8/8 space used...)", "...already hosts 2 guests that do not belong in the Cave (limit 2)"). A move stops the park job and removes the resident from the expedition team; it arrives at the destination's gate.
- **Expeditions** start from the park being viewed; the whole team must live there. The region follows the biome. The seed, the park, the region and the weather of the day are stored with the expedition, and so is the walk itself (5.6.15), so reloading cannot re-roll anything and resumes where you were.
- **Returned Pokémon** move into the park the expedition left from when capacity and species rules allow it. Otherwise they **wait for a home** (never lost): the player picks another park (each option shows why it is available or not), keeps it waiting, or sends it to **Storage** (a release happens only from there, 8.1). A new expedition cannot leave while someone is waiting.

### 17.7 Save data

Saved in the `park` section as `parks: [ { id, biome, name, unlocked, seed, size, habitats, buildings, upkeep, decor, removedBase, dseq } ]`, `residents[].park`, `pending: []`, `box: []` (the Storage), `boxBuys`, `supplies`, `mats` and `expedition.park`. Park save **version 18** (2: parks, 3: evolution, 4: the real-time expedition record, 5: ball tiers, 6: released log and conservation counters, 7: the Pokédex records, 8: the edit mode's decoration, 9: the Storage and the Bag's stock, 10: the park size, 11: the wild trail of an expedition, 12: that trail's record version 2, 13: the eggs and the Nursery, 14: the shiny encounters, 15: the visitor requests, 16: the research tree and the Research Lab's level, 8.4, 17: the legend trails and the guardians, 9.3, 18: the favourite partner and the dialogue moments, 6.2). Version 1 (a single Meadow park) is wrapped into `parks[0]` on load without losing anything; the revision goes up so the migrated copy wins a merge. On load the save is repaired: unknown or repeated biomes, duplicate ids, more than 4 parks, negative values, over-used land, and over-capacity (extra Pokémon move to another park with room or wait; none is deleted). Park names are sanitized. Version 3 adds the evolution fields (see 6.3). Version 4 replaces the expedition record (see 5.6.15); an expedition of the five-node version that is still in progress is wrapped up as a safe return on load. Version 5 turns `balls` from one number into `{ poke, great, ultra, master }` (the old count becomes the Poké Balls; every count is capped per tier on load) and adds `ko: { dex: n }`, the knock outs per species; the expedition record gains `pack.tiers`, `ballsUsed` and the knock out payments in `loot`. Version 8 adds the edit mode's per-park `decor`, `removedBase` and `dseq` (see 3.5); an older park has none and looks the same until the player edits. Version 9 adds `box` and `boxBuys` (see 8.1, Storage) and `supplies` and `mats` (the Bag), and `pack.supplies` in the expedition record: an older save gets an empty box, no purchases and no stock, its revision goes up once, and the repair on load keeps ids unique across residents, waiting newcomers and the box, caps the box and the counts, and never deletes a Pokémon that can be kept. Version 10 adds each park's `size` (see 3.6): an older park is size 0, exactly the park it was, and its revision goes up once; a step the biome does not have, a negative or a non-numeric one is cleaned, and the decoration is validated against the bounds of the step the park owns. Version 11 adds `wild` to the expedition record (the trip's wild Pokémon, chosen at departure, see 9.1): an expedition saved before it has none and plays with its region's old list, the revision goes up once, and a stored trail is cleaned on load (unknown, legendary or invalid species, temperaments, tiers and weights are dropped; a trail left with fewer than three species is discarded). Version 12 only gives the wild record a version: a trail drawn by the bigger pools is `v: 2` and its walk spreads the species over the map (`wildSpread`), while a `v: 1` trail already in a save is kept as stored and its walk is rebuilt exactly as it was drawn; the revision goes up once, so the migrated copy wins a merge, and the sanitizer accepts both versions (an unknown version drops the trail). Version 15 (visitor requests, 8.2) adds each park's `board`, the shared `reqs` (`{ day, rep }`: the reputation requests paid on a local day) and `stats.requests`: an older save has none of it, its revision goes up once (so the migrated copy wins a merge) and a park that already has a Welcome Center gets its board on the first look; the repair on load drops unknown or repeated templates and parameters that mean nothing, cuts a board to four slots, drops a board whose park has no Welcome Center and clamps every number; a resident's `nick` is cleaned by `P.cleanNick` and the history gains the `name` kind (4.2). **Step 2 (ten biomes) changed no stored field**, so the version stayed where it was and no revision was bumped: the sanitizer accepts the ids `power`, `cold`, `swamp`, `highland`, `coast` and `desert` (it used to repair them to a free open biome), still repairs unknown or repeated biome ids, clamps `size` to the 7 steps of the biome's own rows, drops decoration that its biome does not sell, and keeps at most 10 parks (the old limit of 4 only ever cut a corrupt save). An old save loads exactly as it was.

## 18. Dev mode

A testing tool for the owner, **in the development page only**: every system of the park can be set up in a click, on a save of its own.

### 18.1 How to open it

Open `dev-park.html?dev` (by double-click with `?dev` added, or from the local server). A red **DEV · SANDBOX: your real save is untouched** ribbon and a **DEV** button appear; **Ctrl+Shift+D** (or the button) opens and closes the **DEV popup**, which follows the popup rules (outside click, Esc, focus trap). **Pin** docks it as a **side drawer** (a sheet at the bottom on phones) that does not block the scene or the walk: the park, the popups and the catch scene shrink beside it. Without `?dev` the dev scripts do nothing at all, and `park.html` never contains them.

### 18.2 The sandbox (safety rules)

- **A save of its own.** The page swaps `G.DB` for a stand-in whose save lives in the browser key `pk.dev.sandbox.v1` (named scenarios in `pk.dev.scenarios.v1`). The real `G.DB` is never initialised: no sign-in, no cloud, no sync; `commit`, `flush` and the cloud hooks never reach it. A test asserts that only `pk.dev.*` keys are written and that the stand-in's calls never touch a spy `G.DB`.
- **Copy my real park** reads `ps.save.*` / `ps.cloud.*` (read only) and puts a copy through the real `sanitize` into the sandbox. **Reset** starts a fresh game, **Export / Import** moves the sandbox as a JSON file or text, **Scenarios** load presets or the owner's own named ones.
- **Rules are not changed.** Actions call the same pure functions as the game (`addResident`, `Storage.putNewcomer`, `Evolution.evolve`, `Expedition.start`, `Catch.throwBall`, `sanitize`...) and bypass only what the action says (a cost, a gate, the clock, room). The only game-code additions are small optional hooks, inert without a dev page: `session.debug.*` in `js/explore` (below) and `ParkUI.rescene / mountCatch(box, done)`.

### 18.3 What each section does

| Section | Actions |
| --- | --- |
| **Resources** | set / add (+100, +1000, +10000) / max / zero coins, berries, research, reputation; rank 1-5 selector (sets the reputation); balls per tier, supplies, materials, every evolution item (`give N of everything`), Storage expansions; **cheat gates** (rank and costs ignored by refilling after each action, shown in red while ON). |
| **Parks & time** | add or remove a park of **any of the ten biomes** (the sandbox skips the rank and the fee; one park per biome, ten parks at most); size 0-7, rename, fence, cleanliness, buildings, upkeep paid / unpaid, regenerate the map with a seed; the **land policy switch** (A, B or C of 22.5: three buttons, the active one gold, each park's land under it, a park over the limit reported and never deleted; it changes the page only, the reload is the shipped default); weather override (any id, per park or all), next 10-minute slot; clock hour, day / dusk / night / full moon, +1 day; fast-forward N park days with the offline cap or as online ticks. |
| **Pokémon** | searchable picker of every species, then create a resident, a stored Pokémon or a waiting newcomer with level, friendship, stamina, personality, role, gender, fate; bulk presets (starter trio, one of every type, a roster of 30); edit, remove, heal all; grant or clear achievements and counters. |
| **Evolution** | per resident: every edge with each condition met / missing and why; **Make ready** (sets exactly the missing level, friendship, items, habitat, achievements, time and weather), **Evolve now** (opens the real confirm screen); **Run all edges**: builds each edge of the data in a scratch copy, evolves it through the real rule, and lists the failures. |
| **Expedition** | start from any park and region with a seed, weather, **hour** (the park clock hour that picks the trip's wild Pokémon), team (picked or three auto test residents with chosen roles), balls and supplies; live toggles: reveal the map, infinite energy, no hazard damage, free abilities, speed x0.5-x4, **debug overlay** (tile grid, reachability, spawn areas, wild AI cones and states, seed and ids, FPS); teleport to the gates, a camp, the landmark, the injured Pokémon, a site, an obstacle or a wild Pokémon; open every obstacle; spawn a landmark or an injured Pokémon; force an encounter with a species and temperament (the real catch scene); finish as returned / retreated / exhausted; **Wild pools** (read-only): the pool of the chosen park, or of any of the ten profiles, for a rank, weather, hour and seed, each species with its tier, weight, rank gate and condition, which ones the context lets through and the trail the seed would give; the lists are long (about 146 species), so the view has a **search** (name or number), a **tier** filter and an *only what the context lets through* box. |
| **Catch lab** | any species, level, temperament, HP %, trust and balls: the odds with every factor per ball tier, **simulate 1000 throws** per tier with the real throw rule and a seeded RNG, and the real catch scene in a popup. |
| **Tools** | fill the box, buy Storage expansions, fill / zero the Bag, rank 5 for the decoration budget, every park to its maximum size, jump into edit mode, import up to 300 decoration objects (checked by the edit rules), the **performance meter** (FPS and frame time p50 / p95 over 5 s). |
| **Save** | version, `rev`, size in bytes, a searchable tree, **Validate** (the real `sanitize` over a copy: what it would repair), **migration test** on old-version fixtures or pasted JSON, export / import, copy of the real park, reset. |
| **Audio** | what is playing (scene, biome and weather, the track, the beds, voices and sources in use, ducking, mute, volumes, counters); play **any track** (held until released), **any species' cry** (even one the game would keep silent), **any effect**; the cry source (synth or a listed recording); a **burst of 60 effects** to see the voice limits; set the scene or the weather bed by hand; the last events with why each was played or dropped. |
| **Nursery and eggs** (a section of the Pokémon tab) | give an egg of any species with a chosen trait and personality, set its progress (half, ready), **Hatch now** or **Hatch with the scene**, remove, let the eggs develop N days without a tick or fast-forward N real park ticks, **pair any two residents ignoring cooldowns and conditions** (compatibility stays the rule), show **the game's reasons** for a pair, reset all cooldowns, and the **breeding self-check** (every breedable species makes an egg of its line, it hatches and the newborn survives sanitize, on a scratch copy: `js/park/dev-nursery.js`). |
| **Visitor requests lab** (a section of the Tools tab, `js/park/dev-requests.js`) | the board of any park with every request's **parameters**, baseline, progress, feasibility and reward; **Complete** (marks it met, it stays to claim), **Claim**, **Reroll without the daily limit or the price**, **Remove**; build the Welcome Center free; throw the board away; set the **park day** (what the next draws use) and move the **local day** by whole days (the free reroll and the reputation limit follow); count an event (`+1 hatch`, `trip`, `feed`...); **Generate N boards** (default 1000) for a chosen biome and rank over seven scratch park states and report feasibility, requests already met when made, repeated templates, determinism, board sizes, tiers and the **spread of templates** (trip, build and care kinds apart); **Self-check all ten biomes x ranks 1 to 5** (`G.ParkDev.requests.selfCheck`, also run by `tests/park-requests-dev.test.cjs`). |
| **Research lab** (two sections of the Tools tab, `js/park/dev-research.js`) | the Lab of every park and the tree: **set the Lab** of a park to level 0 to 3 (free; the park grows until it has the land), **give research**, **Buy** any node together with the nodes it needs ignoring the price and the Lab level (a lone node would be repaired away and its research given back), **Take away** a node and the ones that need it, **Buy all**, **Reset** (with or without giving the research back); the table of every node (state, price, effect, what it needs); the **totals of every effect key** with its bounds and where it is read; the **self-check** (the table is sound: unique ids, prerequisites that exist, in the same branch on a lower tier, research prices 6 / 12 / 24 by tier, one declared key each, every value and total in its bounds; and **every key applied at its hook** on scratch games: buying its nodes changes what the park's own rule reads, a game with nothing bought reads the plain number, and the whole tree survives a sanitize round trip; `G.ParkDev.research.selfCheck`, also run by a test); and **the pace of research**: a seeded model of a normal player over N hours (trips an hour and a factor on the shipped prices are inputs) with the research by source and the hour each milestone is reached (8.4), which only reports. |
| **Legends lab** (a section of the Tools tab, `js/park/dev-legends.js`) | the fifteen trails with their state, stage, objectives and saved record; **Gate, Start, Restore, Clues, Answer and Habitat** per trail, each **done through the rules** (the Pokédex rule for the region, the edit rules for the objects and the shrine, `noteTrip` with the trips the walk would report, a real expedition and a real trust scene played with the best card of each round, `Legends.collect` for the arrival), **Complete all steps**, **Force the encounter** (steps 1 to 3 and the guardian trip started from its park), **Place the shrine**, **Spawn the guardian** (a resident, or in Storage when there is no room; no steps, no rewards), **Reset** (a guardian that lives rests in Storage first), **Set the trust** of the scene on screen, move the **local day** (a failed encounter answers again), and the **self-check**: the tables are sound (species exist, are `leg`, have sprites, are in no wild pool and are used once; ranks, texts, objectives feasible in their biome, weathers the park really has, plant kinds the biome sells) and **every trail can be COMPLETED from a fresh scratch park through the real rules**: the guardian ends as one resident with `legend: true`, housed and not a guest, the trail done once, the release refused and the save round-tripping. The sandbox is never touched by the self-check. |
| **Bond lab** (a section of the Tools tab, `js/park/dev-bond.js`) | the partner and every resident with its personality, friendship, tier, seen bits and memories; **Make partner**, **Clear partner**, **Tier 0 to 3** (the lowest friendship of it: the commit writes the history line, the memory and the moment like the game), **Forget tiers** (so a moment can come again), a friendship field; **queue** any moment (plays when nothing blocks) or **open it now**; **the lines of any (personality, tier, event) cell as a text list** (the tone group, the placeholders, each length), **say one** for a counter, **Validate the tables** (`Dialogue.check`), **1000 selections** of the cell (different lines, immediate repeats) and the **self-check of all 420 cells**. Scenario *Bond lab*. |
| **Scenarios** | Fresh start, Mid game, Late game, Evolution lab, **Bond lab** (the eight residents of the first roster with the five personalities and friendship 100, 75, 45, 20, 55, 99, 39 and 10, the second one your partner, no burst of moments; every other scenario and the sandbox's own new game start with the Dialogue moments switch off, so a tier reached by fast-forwarded time never opens a popup over the screen under test; the Account switch turns them on), **Research lab** (rank 4, a Meadow park of size 6 with a level 2 Research Lab and a Welcome Center, three tier 1 nodes researched, 3,000 research and 3,000 coins), **Legend lab** (rank 4, a Meadow park of size 2 and a Forest park of size 1 with the fence repaired and natives at home, 45% of both regions studied so the trails of Shaymin and Virizion can start, 5,000 coins, 500 research and 300 berries), **Request lab** (rank 3, a Welcome Center in a Meadow park and a Forest park, a Nursery with an egg, fire / water / grass residents at different friendship and happiness, a tired one, two in Storage and medicine), **Nursery lab** (rank 3, a level 2 Nursery, compatible pairs including a Ditto and a genderless one, one egg ready and one growing), Expedition test, Edit mode stress, Empty box and full waiting list, Almost out of balls, Tampered save (the load lists what sanitize repaired); and the owner's own named scenarios. |

### 18.4 The ten biomes, and the optional explore hooks

There are no closed biomes any more: Power Garden and Cold Reserve are real, open biomes (their old test override, `T.CLOSED`, `openClosed`, the checkbox and the fallback notes of the PARKS tab, is gone) and the Parks tab lists all ten as real biomes. The Wild pools view works for each of them. A scenario that used to build a closed-biome park (the "Tampered save" has a second Meadow instead) shows the same repair. `G.Explore.start({ ..., debug })` takes an optional object (`reveal`, `infinite`, `noHazards`, `freeAbilities`, `speed`, and the drawing hooks `world` / `screen`), kept on `session.debug` and never serialized; without it nothing changes (a test runs the same seed with and without and compares the whole saved run).

### 18.5 Release safety

`tools/build_park.js` removes the block between `<!-- dev:begin -->` and `<!-- dev:end -->` of `dev-park.html` (exactly one is required), refuses a dev file listed outside it, and refuses a page or bundle that mentions `G.ParkDev`. `tests/park-dev-build.test.cjs` builds a temporary copy of the repository and asserts that `park.html` and the bundle contain no dev code and no `G.ParkDev`.

### 18.6 How to add a scenario, a preset or an action

- **Scenario:** one row in `SCENARIOS` of `js/park/dev-data.js` (`spec` fields: `rank`, `res`, `balls`, `supplies`, `mats`, `items`, `parks`, `roster`, `box`, `pending`, `boxBuys`, `custom`); a `custom` name points to a small builder in `CUSTOM` of `js/park/dev.js`. The tests load every row and check that the save is valid.
- **Pokémon preset:** a row in `MON_PRESETS` (a dex list or a generator name). **Old-save fixture:** `FIXTURES` plus a case in `inspect.fixture`.
- **Action:** a function in the matching group of `G.ParkDev` (`js/park/dev.js`, `dev-lab.js`), a button with `data-dv="name"` in its tab of `js/ui/park-dev-ui.js`, a handler of that name in `ACT`, and a test.
- Run it with `node --test tests/park-dev*.test.cjs` and `SMOKE_DEV=1 node tools/smoke_park.js` (see the header of the script).

## 19. Audio

Everything is generated at run time with Web Audio, as in PokéSurvivor: there are **no audio files**. The park reuses the game's engine (`js/core/audio.js`: its synthesizer, sequencer, buses, `G.Audio.music / sfx / setVolume / toggleMute`) and adds its own files: `js/park/audio-config.js` (every number and table), `music.js` (the scores), `cries.js` (species cries), `sfx.js` (effect recipes) and `audio.js` (the director, `G.Park.Audio`). The only change to a game file is one getter, `G.Audio.engine`, that hands the live nodes to add-ons (`null` before the first click). The park adds its scores to `G.MUSIC` without touching `js/data/music.js` (every park name starts with `pk_`), so the game does not change.

### 19.1 Music: what plays where

A park theme plays in the park scene (and on the sign-in screen: the Meadow's). The walk has its own track per biome; the catch scene has one; the evolution scene plays no track (the music fades out for the charge and the park theme comes back after). Tracks are 8-bar loops in the score format of `data/music.js`; every track crossfades with the game's own 0.7 to 0.8 s fade, so switching park, entering or leaving the walk or the catch scene, and coming back are all crossfades. A park theme only plays in a park of its biome, so each of the ten biomes has its own:

| Biome | Park theme (scene: park) | Walk track (scene: walk) | Colour |
| --- | --- | --- | --- |
| Meadow | `pk_meadow` · C major · 92 bpm | `pk_x_meadow` · C major · 112 bpm | open and sunny; the walk adds pluck, hat and a soft snare |
| Forest | `pk_forest` · A minor · 84 bpm | `pk_x_forest` · D minor · 104 bpm | shady, a little mysterious |
| Lake | `pk_lake` · F major · 76 bpm | `pk_x_lake` · F major · 100 bpm | floating bells and shaker |
| Cave | `pk_cave` · E minor · 70 bpm | `pk_x_cave` · A minor · 88 bpm | sparse bells that echo; no drums in the park |
| Power Garden | `pk_power` · D major · 118 bpm | `pk_x_power` · D major · 124 bpm | humming lead and a steady kick |
| Cold Reserve | `pk_cold` · F# minor · 66 bpm | `pk_x_cold` · B minor · 80 bpm | glassy bells over a pad |
| Swamp | `pk_swamp` · D minor · 72 bpm, swing | `pk_x_swamp` · D minor · 92 bpm, swing | low flute, murky |
| Highland | `pk_highland` · G major · 100 bpm | `pk_x_highland` · G major · 108 bpm | breezy and wide |
| Coast | `pk_coast` · C mixolydian · 88 bpm | `pk_x_coast` · C mixolydian · 106 bpm | a rolling sea breeze |
| Desert | `pk_desert` · A, flat second · 80 bpm | `pk_x_desert` · A, flat second · 96 bpm | warm and dry |
| Catch scene | `pk_catch` · E minor · 116 bpm (over the walk, in any biome) | | curious and a little tense |

The Swamp, Highland, Coast and Desert tracks were written as data-only "planned" tracks before those biomes existed; the biomes are open now. `AudioConfig.PLANNED` lists track sets whose biome is not in `biomes.js` yet (empty today): such tracks are data, nothing plays them. The walk plays quieter at a camp: the music dips to 55% while the team is at a camp's fire or resting (and to 50% in the pause menu). Storage, Bag, Workshop and Pokédex are a soft bed instead of a track of their own: the park music stays and dips to 72% while one of them is open (decision: no extra bed track).

Jingles are short effects, not looping tracks (they duck the music while they last): `jingle.catch` (a catch), `jingle.rescue` (a rescue on the walk) and `jingle.evolve` (the fanfare of an evolution).

**Weather beds.** Weather adds procedural noise beds under the music (they go through the music bus, so they follow the Music slider, the mute and the ducking, and they are stopped while muted): `rain` (a band of noise with a patter), `wind` (a swept band), `storm` (rain, a low rumble and a thunder roll every 9 to 20 s), `fog` (a low hush), `chill` (a thin icy band with two quiet shimmering partials) and `drip` (sparse drops in the cave). `AudioConfig.WEATHER` maps every weather id of the parks and of the walk to its beds and strengths (a Blizzard is wind 1.3 plus chill; a drizzle is rain at 0.6; a sunny day has none); the catch scene keeps 45% of them and the evolution scene 30%.

### 19.2 Cries: synthesized, deterministic, never the recordings

**Why not the official recordings:** the official cries are the franchise owners' copyrighted audio, and this is a non-commercial fan game that must neither ship nor fetch them. So every cry is **synthesized from the species' own numbers** (`cries.js`), and a species always sounds the same.

**The rule** (numbers in `AudioConfig.CRY`; `Cries.recipe(dex)` is pure and cached):

- The **root of the evolution line** decides the family: the pitch contour (one of 11 shapes: arch, rise, fall, dip, warble, two-step, chirp, zigzag, punch, swoop, roar), the vibrato rate and depth, the tilt of the two-oscillator waveform mix, how strong the layers are, and the line's base pitch (its root's primary type: normal 440 Hz, fire 520, water 560, electric 900, ground 220, dragon 250, fairy 1100...). A line is recognizable by ear.
- Each **stage** lowers the pitch by 3 semitones and the **size** (base stat total) by up to 9 more; a form is always at least one semitone below the form it evolves from (unless both sit on the lowest allowed pitch, 90 Hz). A later form with new types keeps the line's pitch: its types change the **timbre** (layers and brightness), not the pitch. Legendaries drop 2 more semitones and last a little longer.
- The species' **own types** add the layers (the strongest two are kept, for the voice budget): a short **noise burst** for Normal, Rock and Fighting; **bell-like inharmonic partials** for Fairy and Psychic; **FM buzz** for Electric and Bug; **breath** for Ghost and Flying; a **low growl** (a sub-octave saw chopped at about 30 Hz) for Dragon, Dark and Ground; **bubble blips** for Water; a **crackle** of seeded pops for Fire; a glassy **crystal** shimmer for Ice; a **metallic ring** for Steel; a slow **wobble** for Poison; a soft breath and a stronger warble for Grass.
- **Length** 0.25 to 0.8 s grows with size and stage (a Caterpie is 0.27 s, a Dragonite 0.78 s); the dex number adds a seeded detune of under a semitone and a few hundredths of a second.
- Nothing uses `Math.random`: even the noise is a seeded buffer, so two renders of a species are the same samples (checked offline).

Examples (computed, not heard): Charmander 528 Hz, 0.44 s, arch + crackle, Charmeleon 415 Hz, 0.54 s, Charizard 294 Hz, 0.68 s, arch + crackle + breath (the line's arch, lower and longer, with Flying's breath); Pichu 1033 Hz, Pikachu 791 Hz (rise + FM buzz); Eevee 496 Hz (arch + burst), Vaporeon 362 Hz (arch + bubbles + burst), Jolteon 341 Hz (arch + FM + burst); Onix 169 Hz (fall + burst + growl); Gengar 347 Hz (swoop + breath + wobble); Dragonite 145 Hz, 0.78 s (arch + growl + breath); Caterpie 966 Hz, 0.27 s (zigzag + FM).

**When a species calls** (`Audio.cry(dex, why)`; **never for a species the player has not met**: Unknown Pokédex entries stay silent, and an unmet wild Pokémon that notices the team only gets a soft rustle): selecting a resident in the scene (its profile opens); opening a profile or a Pokédex entry of an owned or seen species; a wild Pokémon **noticing** the team on the walk; the **start** of its catch scene; a **caught** moment (after the jingle); a **calmed** reply to Calm; evolution (the old form at the charge, the new form after the reveal); and releasing or storing (a **soft farewell**: half as loud, lower and duller). Two cries sound at most (a new one fades the oldest out), a species never repeats within 0.9 s, and each cry ducks the music to 50% while it lasts.

**Optional real recordings.** A recording is only ever used for a species that is **listed** (so a missing file is never requested: no 404 noise), from `assets/park/cries/<dex>.ogg` or `.mp3`. List them with a plain script next to the art manifest, `window.PS_PARK_CRIES = { "25": "ogg", "1": "mp3" };` (add its `<script>` tag to `dev-park.html` when the first file exists), or as `cries/<dex>.<ext>` entries of the art manifest's `files`, or with `G.Park.Cries.setFiles({...})`. The Account popup does not offer a switch (the dev panel does: the cry source, synth or recording); with a listed file the first cry loads it in the background and the synth plays that once; a file that fails to load is never asked for again. **No file exists today.** `node tools/make_park_manifest.js` lists the recordings it finds (`assets/park/cries/<dex>.ogg` or `.mp3`, the .ogg first when both exist) in a `cries` object of both manifests (only when there is any; they also change the manifest's fingerprint), and `Cries.scanManifests` reads it, so dropping the files and running the tool is all it takes (F-CRY, Phase 4).

### 19.3 Effects

Recipes are short lists of synthesis steps in `sfx.js` (tone, filtered noise, bell, pluck, pad, FM, arpeggio, a melody in the score notation, seeded crackles); the live game and the offline render check run the same code. Seven names reuse the game's own effects (`click`, `confirm`, `error`, `coin`, `buy`, `levelup`, `ball`); the others are the park's:

| Group | Effects |
| --- | --- |
| Interface | popup open and close (a link that replaces a popup is a "tab" tick), tab, confirm, error, coins spent, a new alert chime, sound toggled |
| Park | newcomer arrives, job assigned, building built, upkeep paid, level up, friendship up, welcome back, park switched, park expanded, repair, a research step |
| Edit mode | enter, leave, place, remove, rotate, invalid spot (buzz), undo and redo |
| Walk | footsteps by surface (grass, leaf, sand, dirt, stone, metal, snow, water), sprint, the five roles' abilities (Battler punch, Scout sonar ping, Healer chime, Gatherer rustle, Charmer lullaby bells), opening each obstacle (bramble, vines, boulder, block, dirt wall, gap, deep water, powered gate), gathering at each site (berries, herbs, ore, wood, cache), a hidden item, camp rest, survey, a status applied (burn, poison, slow, soaked, tired), lightning, a refused action, a wild notice, ambush, carrying and rescuing the injured, leaving (returned, retreated, exhausted) |
| Catch scene | start, ball throw (the game's), the ball shaking, caught (jingle), escaped, knocked out, ally and foe attacks and hits, the peaceful actions (observe, offer, calm, befriend), retreat |
| Evolution | charge (a 2.7 s shimmer with accelerating blips, cut when skipped), reveal (hit, bells and the fanfare) |
| Eggs (7.2) | egg created (a warm pad and two bells), warm (a swell), turn (a soft thud), crack (seeded crackles), hatch (a burst, then the hatch jingle; the newborn's synthesized cry follows 1.3 s later through `EVENT_CRY`) |
| Shiny (21.7) | the shimmering chime when a shiny comes into view and its goodbye, the catch scene's sting, the bright join jingle, and the shiny cry (the species' cry plus one shimmering layer) |
| Legend trails (9.3) | a trail begins, the guardian answers (a soft low bed, then its cry), trust up and down (two short ticks), it stays (a calm fanfare, then its cry), it watches you leave (four falling notes) |
| Partner and moments (6.2) | a resident speaks (`park.talk`: a very soft two-note chime, 1.2 s gap; the speaker's cry plays very quietly after it, `EVENT_CRY` why `talk`, which never ducks the music) and a bond moment (`park.bond`: a rising arpeggio over a warm pad, the same soft cry after it) |
| Storage and Bag | store, withdraw, release (a farewell of three falling bells), use an item, craft |

**Presses.** A button makes its sound when the press *ends* (`AudioConfig.ACT`): a rule that was refused (a message and nothing saved) plays the error chime instead; a button that opens a popup is silent itself (the popup's own sound plays); presses with no entry make the soft click.

**Mix and limits.** Effects use the game's effect bus, cries their own bus (default 80%), beds the music bus, and the music goes through a duck gain the park adds between the music bus and the master. Every effect has a minimum gap between repeats (`AudioConfig.GAP`, default 30 ms; footsteps 120 ms, sprint 0.9 s...). At most 12 effect plays and 56 oscillator or noise sources run at once; priority sounds (error, caught, escaped, reveal, the jingles, lightning) may go past that to a hard ceiling of 96 sources (past it, a priority sound fades out the oldest plays to take their place); everything else is dropped, and the dev panel says why. The worst case a test fires (120 distinct effects in one instant) costs about 2.5 ms of main-thread time and holds 92 sources.

### 19.4 Settings

The Account popup has a **Sound** card: a Sound on/off toggle and three sliders, **Music** (which also carries the weather beds), **Effects** and **Cries**, with the value beside each; they apply at once and are saved in the game's own `ps.audio` object in `localStorage` (the cries volume is one more key of it, default 80; an old save without it gets the default). A **mute button** sits over the scene (bottom right, above the zoom buttons; 44 px on phones), and the walk's pause menu has a Sound button. The first click, tap or key press unlocks audio (the game's engine creates and resumes the context; the park's nodes are added right after); until then a track is only asked for. A blocked or suspended context, or a browser without Web Audio, means silence and no errors.

### 19.5 How to add things

- **A track**: add a score to `T` in `js/park/music.js` (8 bars; melody bars must add up to 16 sixteenths), then name it in `AudioConfig.TRACKS`; `tests/park-audio.test.cjs` checks bar lengths, notes, chords and drums, that every biome has a park and a walk track, and that the game's sequencer plays it. A new biome needs a `park` and a `walk` entry, a `STEP.surface` and a `WEATHER` list for each of its weather ids.
- **An effect**: add a recipe to `RECIPES` in `js/park/sfx.js` and send it with `snd("name")` (park UI) or `A.onEvent("name")`; the test scans the code for calls and fails on a name with no recipe. A button's sound is one line of `AudioConfig.ACT`.
- **A cry file**: drop `assets/park/cries/<dex>.ogg` (or `.mp3`), list it as above, and choose the "recording" source in the dev panel to hear it.
- **A walk event**: `G.Explore.Config.sound(name, data)` in `js/explore/` (it does nothing without a handler, so `dev-explore.html` stays silent), then a recipe `walk.<name>`.

### 19.6 Dev tools and how the sound is checked

The Audio section of the dev panel (section 18) plays any track, cry or effect and shows what is playing and how many voices are used. Checks: `node --test tests/park-audio.test.cjs` (no browser: cry derivation and bounds for all 967 species, family relation, music validity, the code scanned for effect names, the director's scene, biome, weather, ducking, mute and volume persistence, voice limits, no AudioContext, a blocked one), `tests/park-audio-ui.test.cjs` (jsdom: the mute button, the Sound card, the screens reaching the director, the dev section) and `SMOKE_AUDIO=http|file node tools/smoke_park.js` in headless Chrome: the unlock after the first real click, the scenes through a real expedition and catch scene, and an **offline render** of every cry and effect (non-silent, below 0 dBFS alone and through the game's master chain at 100%, finite, inside the length bounds, repeatable). Last run: 967 cries peak -16.6 dBFS at most before the bus (median RMS -29 dBFS) and -10.8 dBFS through the chain; 91 effects -8.4 dBFS at most (walk lightning, -4.6 dBFS through the chain); the 12 loudest effects at once peak at -2.5 dBFS; in the live mix the Meadow theme alone measures -11.3 dBFS peak (RMS -23.3) and with a cry and an effect every 0.56 s -6.4 dBFS. **These are numbers, not listening:** nothing here says that a cry sounds pleasant.

## 20. Survivor link

PokéSurvivor (the survival game) and the Pokémon Park share ONE save document per account (`G.DB.save`): the Survivor fields (coins, owned species, shinies, partner, tickets, stats, missions, achievements, profile) and `park`. The two games are linked in five ways and by one hard rule. Everything below is data-driven: every number is in `js/link/link-config.js`, the pure rules are `js/link/link.js` (no DOM, used by both games), the park's side is `js/link/link-park.js`, the Survivor screens `js/ui/link-ui.js` and the park screens `js/ui/park-link-ui.js`.

### 20.1 The fairness guarantee (non-negotiable)

**No park advantage ever applies inside a Survivor run**: no stats, damage, health, speed, starting items, luck, starting coins or revive. The link touches a Survivor run in exactly ONE place, and only after the run is over: `endRun` in `js/game.js` calls `G.Link.recordRun` (write a delivery for the park). Gifts (tickets) and unlocks (partners) are written to the SAVE, outside runs: the weekly gift when the Survivor menu opens, the partner unlock in the park. `tests/link-survivor.test.cjs` proves it three ways: (1) a scan of every script the Survivor page loads (only the allow-listed files mention `G.Link` / `.park` / `.link`; `game.js` has exactly one reference, inside `endRun` after the run is over; `startRun` and the frame code have none; the park scripts are not even loaded); (2) the same SEEDED run started with a save without a park and with a maxed park plus a full link section gives an identical player (every numeric field, moves, item, perks, upgrades, coins), an identical stream of random numbers, and is still identical 60 seconds of play later; (3) the ranking submit code (`js/net/ranking.js`) and the leaderboard rules of `firestore.rules` do not mention the link.

### 20.2 Supply deliveries: Survivor runs pay the park

When a run ends and it counts like a ranking run (at least **120 seconds**, a signed-in account, no test shortcut such as `debugTime`; the account must have a park, otherwise nothing is written and the section stays `null`), a delivery `{ id, at, runSec, bosses, rifts }` is queued. The run summary says `Supplies sent to your sanctuary: ...` for an account with a park (a short hint for a run under 2 minutes), or a one-line invite for an account without one (only when the page names the park page, see 20.7). The park claims the queue when it opens (and on every redraw, rate limited to once a second): coins, berries and research are added to the park's own balances (`park.coins`, `park.berries`, `park.rp`), the id moves to `link.claimed`, a toast and the bar badge say so, and the **Supplies from your runs** card (Park popup, and its own popup from the badge) lists the last payments.

**The formula** (per delivery): minutes counted `m = floor(min(runSec, 45 min) / 60)`; effective minutes `eff = min(m, 20) + 0.5 x max(0, m - 20)`; bosses (at most 5 count) and rifts won (at most 5 count); then per resource `floor(eff x perMin + bosses x boss + rifts x rift)`:

| Resource | per effective minute | per boss | per rift | one delivery at most | the park takes per local day at most |
| --- | --- | --- | --- | --- | --- |
| Coins | 1 | 3 | 4 | 60 | 150 |
| Berries | 0.4 | 1 | 1 | 20 | 50 |
| Research | 1/15 | 0.25 | 0.5 | 5 | 8 |

**Expected values** (a run has at most 5 bosses, at minutes 3, 6, 9, 12 and 15; about one rift every 5 minutes is assumed, at most 5 count):

| Run | no boss, no rift | typical (bosses, rifts) | what it is worth |
| --- | --- | --- | --- |
| 5 min | 5 coins, 2 berries, 0 research | (1, 1): **12 coins, 4 berries, 1 research** | a minute and a half of a healthy park |
| 15 min | 15 coins, 6 berries, 1 research | (4, 3): **39 coins, 13 berries, 3 research** | about 5 minutes of a healthy park |
| 40 min | 30 coins, 12 berries, 2 research | (5, 5): **60 coins, 20 berries, 5 research** (the caps) | about 8 minutes of a healthy park |

*Why these numbers.* A healthy park (health 60) earns 4 coins per 30 second tick, 8 coins a minute while it is open, a perfect one 6 per tick (economy.js `incomePerTick`); the first park expansion costs 120-160 coins, a second park 200. A 15 minute run is therefore a few minutes of park time, never a shortcut past the park's own progression; a whole day of runs is held to 150 coins, 50 berries and 8 research. Research is the scarce resource (the Pokédex and releases pay it in single digits, releases at most 20 a day), so it pays the least. The tests assert all of this (`tests/link-rules.test.cjs`: monotonic in time, bosses and rifts, per-delivery caps, the six values above, the scale checks).

*Never double-claimed.* A claim is closed by moving the id to `claimed` (a union across devices, newest 240 ids) and the `floor` (every id at or below it counts as claimed: an id that fell off the list can never be replayed). Deliveries older than 7 days are dropped and at most **12** wait (offline accumulation is capped; the oldest go first). A delivery the day cap would leave with nothing to pay waits for the next day (the badge stays); one that is only cut pays what is left and is closed. A clock set back keeps the tighter ledger of the later day.

### 20.3 Companions: species you own in Survivor, invited into the park

The **Invite companion** flow (a popup stacked on Residents, or on a Pokédex entry through its "From PokéSurvivor" card) lists every species owned in Survivor (`save.owned`) that has not been invited, with the reason when it cannot be: not owned, already invited, legendary or mythical (`species rules`), the park does not know it, or no room anywhere. A companion is a **copy**: `save.owned` is never touched or consumed. It is housed like a newcomer: a park that has room (the one on screen first), else the waiting list, else Storage; when all three are full the button is disabled with the reason and nothing is recorded (it is never lost). It arrives with `from: 'survivor'`, friendship **30**, a level by rarity (1-5 stars: **5, 8, 12, 16, 20**) and a history line ("Invited from your PokéSurvivor collection"). A shiny owned in Survivor makes the companion shiny (the `shiny` flag, 20.6).

*No exploit.* The record `link.companions[dex]` is **permanent**: each species can be invited **once, ever**, so invite -> release -> invite cannot happen. A companion brings no reputation (not even when it moves in later from the waiting list: `noRep`), no coins, and no research: the Pokédex steps `seen` and `caught` of its species are marked done without a payout and its `caught` counter is not raised (it counts for neither the titles nor the partner rule). Releasing it (only from Storage, as always) pays nothing and does not move the species' release counter, so a later real release still pays in full; the confirmation says so. The one cost is deliberate: a released companion cannot be invited again (the owner's alternative, re-invite when it no longer exists anywhere, was rejected because an evolved companion makes "exists" ambiguous; see the decisions below).

### 20.4 Park gifts to Survivor (cosmetic or convenience only)

- **Weekly gift**: gacha tickets (x1) by park rank, claimed when the Survivor menu opens, idempotent per ISO week (local date; Monday starts the week): rank 1: **0**, rank 2: **1**, rank 3: **1**, rank 4: **2**, rank 5: **3** a week. The menu shows "Sanctuary gift: N gacha tickets from your park". The tickets are credited through `G.DB.creditOnce(tag, 't1', n)`: a ledger entry named by the week (`gift2026W48`); merging takes the max per entry, so **two devices that both claim it offline merge into ONE gift**. A clock set back never pays a week twice.
- **Titles** (the existing profile title list, `G.Progress.titles()`, the `profile.title` string limit of 40 characters in `firestore.rules`; each title is at most 40 characters in every language): **Sanctuary Keeper** (a park started), **Community Host** (rank 2), **Reserve Warden** (rank 3), **Research Chief** (rank 4), **World Guardian** (rank 5), **Wild Friend** (25 species caught or hatched in a park), **Species Scout** (100), **Egg Whisperer** (10 eggs hatched), **Landowner** (3 parks), **Biome Master** (all 10 biomes), **Sparkling Keeper** and **Shiny Collector** (21), **Guardian Friend** (the first guardian of a legend trail) and **Legend Keeper** (five guardians, 9.3). They are read from the park data when the list is drawn; nothing is stored and nothing changes combat.

### 20.5 Park partners in Survivor

A species **caught or hatched in the park** (resident `from` `expedition` or `hatched`: never the starting roster, never a companion), **normal form** (never shiny), whose resident (a park or Storage) reaches **friendship 100**, becomes a playable Survivor partner: `G.DB.grant(dex, 'park')` (a new `from` value: the collection shows a heart badge and "Joined from your Pokémon Park"; nothing else in the game switches on `from`, a test scans for it; the gacha and the profile only read the species). The park announces "X can now join you in PokéSurvivor!" and the Survivor menu says it once. Unlocking never consumes the resident. **Guards** for the Survivor economy: Pokédex rarity **3 or less**, never `leg`, at most **2 a week**, once per species (`link.partners`), a species the save already owns is never touched.

Eligibility by Pokédex rarity (967 species; the 4 and 5 star species stay gacha only):

| Rarity | 1 | 2 | 3 | 4 | 5 | legendary or mythical |
| --- | --- | --- | --- | --- | --- | --- |
| Species | 234 | 171 | 248 | 211 | 16 | 87 |
| May become a partner | 234 | 171 | 248 | 0 | 0 | 0 |

So 653 species are eligible; of those, 593 appear in the park's wild pools, 388 can hatch from an egg (596 either way), and evolved forms of caught or hatched residents add the rest. Rarity 1-3 is 92% of gacha pulls (odds 45 / 30 / 17), duplicates convert to coins, and at most two a week need a friendship-100 resident: the park route is a slow, free alternative to the cheap end of the gacha, not to the 4-5 star species the gacha sells.

### 20.6 Shared shinies

(The shinies that the park itself finds, on expeditions and in eggs, are section 21: they stay in the park and only give two cosmetic titles in Survivor.)

A shiny owned in Survivor (`save.shiny[dex]`) shows as shiny in the park: the Pokédex grid cell and entry get the shiny star and the shiny sprite for that species (`assets/pokemon/{dex}/s/`, `js/core/sprites.js`), and a **companion** of that species uses the shiny sheets everywhere (the scene actor, the profile, Storage, the Pokédex "your Pokémon" list, the Invite rows). No gameplay effect. The hook for the shiny encounters of a later job: residents (and waiting newcomers, and the Storage records) have an optional `shiny` flag, **sanitized (only `true` survives, otherwise the key is removed) and saved**, that any code can set (`P.makeResident(p, dex, { shiny: true })`, `park.js`); the sprite code reads only that flag.

### 20.7 Entry points between the games

A **Sanctuary** button in the Survivor main menu opens the park page, and a **PokéSurvivor** link in the park's Account popup opens the game. Each appears only when the other page exists: `<meta name="ps-park" content="dev-park.html">` in `dev.html` and `<meta name="ps-survivor" content="dev.html">` in `dev-park.html` (only plain page names are accepted). `tools/build.js` removes the `ps-park` hint from `index.html` (the park page is not published: no dead button, no invite line on the published game) and `tools/build_park.js` points the `ps-survivor` hint of `park.html` at `index.html`. The day the park page is published, that one line of `build.js` is the one to change.

### 20.8 Save format, merge rules and the server

`save.link` is `null` until used (an old save has no key: `migrate` fills `null`; the Survivor save `VERSION` stays 3 because nothing needs converting), sanitized by `G.Link.sanitize` (called by `db.js` sanitize) and merged by `G.Link.merge` (called by `db.js` merge):

```
link = { v: 1,
  deliveries: [ { id, at, runSec, bosses, rifts } ],   // at most 12, none older than 7 days
  claimed: [ id ], floor: id,                           // newest 240 claimed ids; the floor covers the rest
  log: [ { id, at, runSec, coins, berries, rp } ],      // the last 8 payments (the card)
  day: { d, coins, berries, rp },                       // what the park claimed on that local day
  companions: { dex: { at } },                          // invited species (permanent)
  partners: { dex: { at, told? } },                     // unlocked partners; told: the menu announced it
  gifts: { week, count }, pw: { week, n },              // the weekly gift; partner unlocks this ISO week
  tot: { runs, coins, berries, rp, gifts, companions, partners } }   // lifetime ledgers (only grow)
```

*Merge* is a union or a max everywhere, so no device can undo another's claim, invite or unlock: deliveries minus anything claimed, `claimed` union, `floor` max, `companions` / `partners` union (earliest date, `told` if either), week counters (later week wins, same week the max), the day ledger (later day wins, same day the max per resource), `tot` max. It is idempotent and commutative (tested). The park section itself is still merged whole by its `rev`: if two devices claimed the same delivery offline, the id stays claimed and only the surviving park copy keeps what it paid, so **the worst case is a payment lost, never doubled**. A hand-edited section is repaired on load: unknown keys dropped, ids checked against `/^[0-9a-z]{9}-[0-9a-z]{4}$/`, species known, every list capped, numbers clamped.

*Server.* `firestore.rules` `saneSave` now also requires `save.link` and `save.park` to be maps (or absent / `null`) with at most 12 / 80 keys; both live INSIDE the `save` map, so the document keys do not change, and **no new Firestore write exists**: link changes ride the existing save commits and throttles (the Save button, the update reload, sign-out). `tests/link-firestore.test.cjs` checks the rule text against a mirror, and that the largest possible save (every park at size 7, 60 residents and 60 stored, the whole Pokédex owned with shinies and every upgrade, a full link section) is **about 0.6 MB** (the document limit is 1 MiB; the link section alone is at most about 67 KB).

### 20.9 Dev mode: the link lab

The **Tools** tab of the DEV popup has the **Survivor link** sections (`js/park/dev-link.js`, `G.ParkDev.link`): a FAKE Survivor save kept in the sandbox (own or disown species, shinies, the partner, presets), **End run** with minutes / bosses / rifts (or a run that used the test shortcuts, or a 1 minute run) and 5 / 15 / 40 minute presets, the supplies (waiting, the day's room, Claim now, Next day, Next week), the weekly gift, partners (give friendship 100 to a resident, "counts as caught here", check now) and the ledgers as text. Every button calls the real rules. The scenario **Link lab** (rank 3, residents at friendship 100 that tell the partner rules apart, a fake Survivor save with two shinies and two deliveries waiting) loads them in one click.

### 20.10 Tests

`tests/link-rules.test.cjs` (reward table, recording, idempotent claims and merges, companion rules and the no-exploit loop, gift, partners, titles, sanitize / merge, size, `db.js` unchanged for the old fields, `creditOnce`), `tests/link-survivor.test.cjs` (the fairness proofs, the run-end recorder in a real Survivor page on a manual clock, the menu, the collection, the titles), `tests/park-link-ui.test.cjs` (the park cards and flows in jsdom), `tests/link-i18n.test.cjs`, `tests/link-firestore.test.cjs`, `tests/link-build.test.cjs` (both bundles in a temporary copy: no park hint or park code in the published game, `version.json` still written, the guarded load order of `build_park.js`). The browser run is `SMOKE_LINK=http|file node tools/smoke_park.js` (see its header): a REAL Survivor run on a fast virtual clock, then the park, then back, with real clicks, at 1440x900 and 390x844 over http and file://.

### 20.11 Decisions for the owner (and the defaults in force)

Nothing waits on an answer: these are the **defaults in force since 2026-11-23** (chosen so the build never blocked). Each is one value or one line, so changing a default is cheap, and the tests named here fail on purpose when it moves (update the test and this table together).

| **Decision** | **Default in force** | **Change it here** | **Pinned by** |
| --- | --- | --- | --- |
| Re-inviting a companion | Never: one invite per species, ever | `link.companions` is permanent by design (`js/link/link.js`); a 7-day re-invite would mean letting a record expire there | `tests/link-rules.test.cjs`, `tests/link-survivor.test.cjs` |
| Partner ceiling | Pokédex rarity 3, never legendary, 2 a week, once per species (653 species; rarity 2 would leave 405) | `LinkConfig.PARTNER.maxRarity`, `.perWeek` (`js/link/link-config.js`) | `tests/link-rules.test.cjs` |
| Co-op runs | Count for supplies (solo, host or guest of a co-op room); guest play (not signed in), runs under 2 minutes and test-shortcut runs do not | `LinkConfig.RUN` | `tests/link-rules.test.cjs` |
| Weekly gift | 0, 1, 1, 2, 3 tickets for ranks 1 to 5, claimed when the Survivor menu opens, once a week across devices | `LinkConfig.GIFT_BY_RANK` | `tests/link-rules.test.cjs` |
| Two-device offline race | A payment can be lost (never doubled) | the claim ledger design in 20.8 | `tests/link-rules.test.cjs` |


- **Re-inviting a released companion** is not possible (one per species, forever). It was the only way to guarantee that no loop exists even with evolutions; if you want a second chance, the safe version is a re-invite after 7 days with the same "pays nothing" rules.
- **A payment can be lost in the rare multi-device race** (two devices claim offline, the park copy with the older revision loses the merge). The other choice, re-opening the claim, would allow a double payment. The numbers make the loss small (at most a few coins).
- **Rarity 3 as the partner ceiling** (653 species) and 2 a week; lowering `PARTNER.maxRarity` to 2 leaves 405 species.
- **Runs count in a group too** (solo, host or guest of a co-op room); only guests, runs under 2 minutes and runs that used the test shortcuts do not.
- **The weekly gift needs the Survivor menu to be opened**, as asked; it is credited once per week even across devices.

## 21. Shiny encounters

A shiny Pokémon is the same Pokémon in different colours (the shiny sheets of `assets/pokemon/{dex}/s/`; 958 of the 967 species have them). In the park it is a **rare, earned moment** and a **cosmetic keepsake**: it changes nothing about friendship, park skills, odds or evolution. Design rules from the owner: rare encounters should feel earned, not controlled only by low-probability gambling; no paid random acquisition; fan-first; never a dead end. Every number is in `js/park/shiny-config.js` (the park) and `js/explore/config.js` `SHINY` (the walk); the rules are `js/park/shiny.js`; the screens `js/ui/park-shiny-ui.js` (the Shiny Sign card and the report lines) and the places listed below. Tests: `tests/park-shiny.test.cjs`, `park-shiny-audio.test.cjs`, `park-shiny-ui.test.cjs`; the browser run is `SMOKE_SHINY=http|file node tools/smoke_park.js`.

### 21.1 The roll at departure (deterministic, stored)

When the trail of a trip is built (`js/park/wild.js`, the record `exp.wild`, now **version 3**) one seeded roll decides whether the trip carries **one** shiny wild Pokémon. It is stored in the record (`wild.shiny = [dex, temper, tier]`), so a reload, a resume or a later version of the tables can never re-roll it; an older record (version 1 or 2) has no shiny and plays exactly as it was drawn.

- **Who can roll:** a species of the trail whose sprite meta has shiny sheets (`sh`) and that is not legendary or mythical (`leg`); Ultra Beasts and Paradox species are not in any pool. A pool with no such species never carries one. The rare sighting of a trip (the shy Pokémon of the remote clearing) never is the shiny.
- **The base rate:** 1 in 256 for each wild Pokémon placed; the walk places about ten (`size / 8`, `RATE.placed`). A trip's chance is `1 - (1 - 1/256 x mult)^(10 x share)` where `share` is the part of the pool that can be shiny (99.8%). **Expected trips per shiny with the flat rate: 26.1** (a median of 19; one trip in 26 meets one).
- **Which species:** weighted by the pool's own spawn weights among the eligible ones; at most one shiny per trip.
- **Hard pity:** after 149 trips that counted without a shiny the next trip always carries one (`PITY.hard` = 150), so nobody waits for ever. At the flat rate the chance to reach it is 0.3%; with the Shiny Sign it never happens in 100,000 simulated trips.

### 21.2 The Shiny Sign (earned, visible)

A per-account meter in the park save (`p.shiny`) that fills with expedition activity and raises the rate in steps. It is shown in the **Expedition popup** (a "Shiny Sign" card: the meter, its step, the rate in plain words, the next step, the trips since the last shiny, the pity, today's room and the Pokédex boosts) and in the dev panel.

| Step | Sign | Rate multiplier | 1 trip in (about) |
| ---- | ---- | --------------- | ----------------- |
| Quiet | 0-24 | x1 | 26 |
| Stirring | 25-49 | x1.5 | 18 |
| Glimmering | 50-74 | x2 | 13 |
| Shimmering | 75-99 | x3 | 9 |
| Dazzling | 100 | x4 | 7 |

- **What fills it** (`METER.points`), only for a trip that made at least one stop (a trip that never left the gate counts for nothing and does not use up a shiny it carried): trail finished **3**, retreat **2**, worn out **1.5**; **0.5** for each new species sighted (up to 3), **1.5** for the rare sighting, **0.25** for each catch (up to 2). About 4.2 points per trip, so a full meter is about 24 trips. **At most 20 points a day** (local date), so spamming trips cannot fill it in an afternoon.
- **When it resets:** only when a shiny **appears**, that is the trip that carried one (caught or not). A shiny that was **seen and then lost** (it fled, it was knocked out, it slipped away) leaves a consolation of **10 points** on the freshly reset meter, and the report and the scene say so kindly.
- **Pokédex boosts** (`BOOSTS`, visible in the card): +25% of the rate at 25% of the Pokédex seen and +25% more at 50% seen; never more than x2 in total, and the whole rate is capped at x8.
- **Expected trips per shiny** (simulated, 100,000 trips, a typical mix of how trips end, 5 trips a day): flat rate **26.5**; with the sign and 10% of the Pokédex seen **15.7** (median 14, 90% by 29, the longest wait 72); 25% seen **13.6**; 50% seen **12.1**. The meter is the earned part of the odds: about 40% fewer trips per shiny than the flat rate, not a promise.

### 21.3 In the walk

The park passes a plain flag: the shiny is one more `rules.wildPool` entry with `shiny: true` (the module stays independent of the park; `tests/park-shiny.test.cjs` scans it). `mapgen.js` places it as ONE extra wild Pokémon after everything else with a generator of its own, so a trip with no shiny, and all the other spawns of a trip with one, are exactly what they always were. A territorial species keeps its temperament when a resource site is free to guard, otherwise it plays as aggressive.

- **Drawn with its shiny sheets**, with a code-drawn sparkle: a rotating four-point star glint with a soft pulse, additive, and three small stars orbiting it once it is in view. The glint **peeks through the fog** up to the vision radius plus 4 tiles (`SHINY.glint`), but the Pokémon itself stays hidden until it is really in view, and **its place is not on the minimap until it was seen**. Art ids for later: `fx-shiny-glint` (6 frames of 32 x 32), loader hook with the code-drawn fallback.
- **The first sight** (once): the HUD line **"A shiny X appeared!"** (gold, with a banner at the top of the screen for five seconds), the chime (event `walk.shiny`: the notes of the game's own `shiny` sound, shimmering) and a twinkle. Its name tag has a gold edge and the word "Shiny".
- **Behaviour:** it keeps its species temperament but is a bit more skittish (view distance x1.25, flee speed x1.15) and **does not hang around**: from the moment it was first seen it stays `stay` seconds by temperament (timid 70, curious 110, calm 140, aggressive 100, territorial 110; the run clock, never counted while an encounter is open), says "getting restless" 15 seconds before, then slips away. It is **never impossible**: contact starts the normal catch scene. The result of the walk tells the park whether it was seen and whether it left. The module's cap of simultaneous wild Pokémon (8 within 28 tiles) and its determinism are unchanged. Frame cost: a drawn frame costs about 0.1 ms more with the shiny in view (0.47 ms against 0.34 ms at 1440x900), and the walk stays at the screen's refresh rate.

### 21.4 The catch scene

The scene is the usual one with more words and a stronger confirmation; **the odds math is exactly the same** (a test compares them ball by ball). The pressure comes only from the walk's timer.

- The head says "Wild shiny X" with a gold **Shiny** badge, a golden scene with the shiny sprite, a sparkle (CSS stars; still for "calm" and reduced motion) and a corner badge (`badge-shiny`, art id for later); the sting `catch.shiny` plays and its cry is the shiny cry (21.7). The "what to do" line starts with **"A shiny! Use your best ball: it will not wait forever."** and then gives the usual advice (same variant, same action). The Help button has a "Shiny" section.
- **Knock out** of a shiny asks **twice**: the first step says plainly "If you knock it out it will leave for good and you will NOT catch it" with "Keep trying to catch it" as the focused first button; "Knock it out anyway..." leads to a "Last check" step whose button is "Yes, let the shiny go". A stray press of the last button does nothing before the two steps. A normal Pokémon keeps its single confirmation.
- The **Master Ball** still works on a shiny (it is not legendary).
- A shiny that **flees** (patience, a failed throw) or is **knocked out** ends the encounter with a kind message ("It was a shiny, and it got away. The Shiny Sign grows a little: the next one will come sooner."), and the trip's end gives the consolation (21.2). Clues, sightings and the evolution counters are recorded once, as for any other encounter. A shiny that was knocked out is gone for good (the walk marks it); a normal one only keeps its distance for a while.

### 21.5 Keeping it

A caught shiny is a resident with `shiny: true`; the park only believes the flag when the trip's own record carries exactly that species as its shiny (a forged flag is a normal Pokémon, and only one shiny joins per trip).

- **Where it shows:** the park scene (shiny sheets and a subtle glint that is a single steady star in "calm"), the profile (title "Eevee · Lv 13 · Shiny", a gold star, a "Shiny" chip, a note), the Residents roster, the jobs list, the team list, Storage grid and stored profile, the waiting list, the Pokédex "your Pokémon" lists, the Bag's pick lists, the Nursery's parent lists, the catch report, the evolution scene and the hatch scene. A jingle (`shiny.join`) plays once when it joins (the report, the hatch).
- **Cosmetic only:** friendship, park skill, odds and stats are unchanged.
- **Evolution:** the evolved form keeps `shiny` and the scene uses the shiny sheets of the new species; if the new species has no shiny sheets the flag is **kept** (`shinyKept`), the sprite falls back to the normal sheets and the result says so ("... is still a shiny, but it has no shiny sheets yet"); a later form with sheets shows it again. The Pokédex shows the star of the new form too.
- **Moving between parks, Storage, the waiting list:** the flag travels everywhere a resident goes. When every place is full a shiny is **never released** as the last resort: it waits in one of three extra places of the waiting list (`SHINY_PENDING`) that only a shiny can take.
- **Release** (only from Storage, as always): a shiny asks for its **own extra confirmation** that names it as a shiny and says nothing can undo it (a checkbox next to Release); the reward is the normal one.
- **Sanitize and merge:** the flag survives every repair (the overflow repair, a Nursery that is gone, Storage that overflows); a species with no shiny sheets cannot carry it, except after evolving out of one that had them. The park section is still merged whole by its revision; so that a shiny can never be lost or doubled by that rule, the winner takes from the loser the Pokédex shiny records (the larger count, the earlier date), the counter, and a shiny the loser caught that the winner never counted (its species count is higher there), brought over as a newcomer waiting for a home, once (`G.Park.Shiny.mergeInto`, called by `db.js` merge; the inputs are not changed).

### 21.6 Eggs

Every egg has a small seeded chance to be shiny, **rolled once from its own seed** when it is made and stored on the egg (`shiny: true`, only when true): **1 in 1024** by default (a mystery egg of a trip too), **1 in 256** when one parent is shiny and **1 in 128** when both are, and never for a species with no shiny sheets. The egg card does not hint at it: the hatch scene is the reveal. A shiny hatchling arrives as a shiny resident (or newcomer, or stored Pokémon), the Pokédex records "hatched" as the source, and the scene shows the shiny sheets from the first frame, a sparkle burst (`fx-shiny-reveal`, code-drawn, still for "calm"), the "A SHINY X hatched!" line and the join jingle. The pair-up preview tells the player the chance. If the Nursery is gone, the egg becomes a waiting shiny newborn (never dropped).

### 21.7 Audio

All through the park's audio event API (`js/park/sfx.js`, `audio-config.js`, `cries.js`): `walk.shiny` (a shimmering chime made of the notes of the game's own `shiny` sound), `walk.shinyGone`, `catch.shiny` (the sting of the catch scene, a short jingle that ducks the music), `shiny.join` (the bright jingle `jingle.shinyGet`, played once when a shiny joins, a priority sound) and the **shiny cry**: the species' own synthesized cry with one more layer, `shimmer` (two thin partials a little above the voice and a quick sparkle), deterministic (no `Math.random`), the same length, pitch and volume as the species' cry, at most three more voices. Tests check that every name has a recipe and that the cry is deterministic and bounded. (The offline render of the browser run found that a gain envelope of `sfx.js` was 1 before it began, so a noise that started a few samples late could click at half scale; every envelope now starts silent. No other sound changes.) (The offline render of the browser run found that a gain envelope of `sfx.js` was 1 before it began, so a noise that started a few samples late could click at half scale; every envelope now starts silent. No other sound changes.)

### 21.8 The Pokédex

- **Records:** per species in the park save (`p.dex[dex].shiny` count, `shinyAt` first date, `shinySrc` `'wild'` or `'egg'`; the fields exist only once a shiny was caught, so the save stays small).
- **The grid** shows the shiny star (and the shiny sprite) of an owned species when the player owns a shiny of it in the park (a record, or a shiny that lives in the park now: an evolved shiny is a shiny of its new form) **or** in PokéSurvivor (the star of the link), never for a species that is not owned. The summary header has a **Shiny** counter and the filters a **Shiny** chip.
- **The entry** has the star, a small switch "Showing: shiny / normal" to compare the colours, and a Shiny card (the count, the first date, where it came from; what Survivor adds). A species the player has not seen shows nothing of it.
- **A milestone** "Catch or hatch a shiny one" (3 research, 0.5 reputation, once per species, only for species that can be shiny); the research of a species is now at most 17 and 1.75 reputation.

### 21.9 The Survivor boundary and fairness

**A park shiny does not flow to Survivor as an owned shiny partner**: it never writes `save.shiny` or `save.owned`, a shiny resident never opens a Survivor partner unlock (`link.js residentReady`), and the park only **reads** the Survivor shinies for the star. The reason is the gacha and the collection economy of the survival game. What the park gives in Survivor is two cosmetic titles through the existing title list: **Sparkling Keeper** (the first shiny caught or hatched in a park) and **Shiny Collector** (five), in English and in the five translation rows of `js/data/lang-updates.js`, at most 40 characters, rebuilt with `node tools/build_langs.js`. `link.js` only gained a fact (`shinies`, the park's counter) and `db.js` merge a guarded call (it does nothing on the Survivor page, which does not load the park). Nothing here touches a Survivor run: the fairness tests of the link stay green and their allow-list did not need a new entry.

### 21.10 Save and migration

The park save version is **14** (a save of 13 or older loads unchanged; its revision goes up once): `p.shiny = { v, meter, since, found, day: { d, pts }, last }` (sanitized: every number clamped, the day key checked, `last` a known species), the Pokédex shiny records, an egg's and a waiting newcomer's `shiny`, a resident's `shiny` / `shinyKept`, the expedition trail `wild.v` 3 with `shiny` (a trail without it plays as drawn). Sanitize caps: the meter at 100, the daily points at 20, `since` and `found` at 100,000 / 99,999, a shiny count at 999.

### 21.11 Dev mode

The **Shiny lab** (`js/park/dev-shiny.js`, `G.ParkDev.shiny`; the Tools tab of the DEV popup and the scenario "Shiny lab") works on the sandbox through the very same rules: force the NEXT trip's shiny (any species that can be shiny, even outside the pool), set the Shiny Sign and the trips since the last shiny, set the share of the Pokédex seen (the boost steps), a fixed rate multiplier (never saved), give a shiny resident or a shiny egg, spawn a shiny in a forced encounter of the running walk, and the **simulator**: "run N trips" (up to 100,000, seeded, on a scratch state with the real roll, meter, boost and pity) that reports the empirical rate, trips per shiny, the median and 90% points, the longest wait, a histogram and whether the pity bound held, with or without the sign, and a "check the pity bound" button. The scenario sets rank 3, shiny residents (a Charmander ready to evolve, a Pikachu and a Gyarados), a Nursery with a shiny egg ready to hatch, a Shiny Sign at 60 and 30% of the Pokédex seen. The dev block stays out of the park bundle (a test checks it).

### 21.12 Art and sound ids

No shiny-specific art exists: everything is code-drawn with fallbacks ready for the owner's pictures, prompts in `docs/ART_PROMPTS.md` section 15: `fx/fx-shiny-glint` (6 frames of 32 x 32, the walk, the park and the catch), `fx/fx-shiny-reveal` (8 frames of 32 x 32, the hatch and the join), `icons/icon-shiny` (16 x 16, the star everywhere) and `items/badge-shiny` (24 x 24, the catch scene badge). `node tools/park_art_coverage.js` prints "step 4 art (shiny encounters) not delivered yet: 4 of 4 ids". Sound is synthesized (21.7).

### 21.13 Decisions for the owner (and the defaults in force)

These are the **defaults in force since 2026-11-23**; the rationale bullets follow the table. All the numbers are one file, `js/park/shiny-config.js`, and the Shiny lab's simulator shows the effect of a change in a second.

| **Decision** | **Default in force** | **Change it here** | **Pinned by** |
| --- | --- | --- | --- |
| When the Shiny Sign resets | When a shiny **appears** (the trip that carried one); 10 points of consolation when one was seen and lost | `Shiny.afterTrip` in `js/park/shiny.js` (one line to reset on catch instead), `SHINY.CONSOLE` | `tests/park-shiny.test.cjs` |
| Rates | 1 in 256 per placed wild, at most one shiny a trip, 5 sign steps (x1 to x4), Pokédex boosts capped at x2, hard pity after 149 trips | `RATE`, `METER`, `BOOSTS`, `PITY` | `tests/park-shiny.test.cjs` |
| Eggs | 1 in 1024; 1 in 256 with one shiny parent, 1 in 128 with two | `EGG` | `tests/park-shiny.test.cjs` |
| Survivor boundary | A park shiny never becomes a Survivor shiny or partner; it gives two titles only | `js/link/link-config.js` titles (`shiny1`, `shiny5`) | `tests/link-survivor.test.cjs` |
| Catch rules | Odds equal a normal Pokémon's; knocking one out asks twice | `CATCH` | `tests/park-shiny.test.cjs` |


- **The meter resets when a shiny appears, not when it is caught.** That is what was asked, and it means a shiny that is never reached still uses the sign up; the consolation (10 points) softens a shiny that was seen and lost. If you prefer, resetting only on a catch is one line in `Shiny.afterTrip`.
- **Flat rate 1 in 26 trips, with the sign 1 in 12 to 16.** The numbers are one table (`RATE`, `METER`, `BOOSTS`); the simulator shows the effect of any change in a second.
- **Hard pity 150 trips** is mostly a promise: with the sign nobody gets near it.
- **A park shiny never becomes a Survivor shiny** (the gacha economy); it gives two titles only. If you want a gift, the safe version is a one-time cosmetic item in Survivor, never a shiny partner.
- **A shiny that evolves into a form with no shiny sheets** keeps its flag and is drawn normal (the data has no such edge today).
- **The shiny never counts as the rare sighting** and is not shown on the minimap before it is seen.

## 22. Implementation status (audit of 2026-11-23)

What the tree does against what this document promises. Updated whenever a gap is closed; the code is the truth, this table is the map. (The first gaps of the audit of 2026-11-23, visitor requests, resident nicknames, the research tree with its Research Lab, the legendary quests, and then the favourite partner with its dialogue moments, are closed and moved to the Built table.)

### 22.1 Built (sections of this document)

| **Area** | **Where** | **State** |
| --- | --- | --- |
| Parks, ten biomes, limits, upkeep, size steps | 3, 17 | Built: one park per biome, 7 expansion steps, camera, edit mode and decoration catalog (3.5 to 3.6) |
| Residents, jobs, habitats, 'why these values?' | 3, 4 | Built |
| Real-time expedition, roles, abilities, type routes, hazards, camps, landmarks, rescues, sightings | 5.6 | Built (hazard, mood-bubble and effect art still code-drawn) |
| Catch scene: peaceful and battle catches, four ball tiers, knock out, notes and guidance | 5.3, 5.4 | Built |
| Evolution, all six triggers (477 edges self-checked), items, workshop | 6.3 | Built (12 achievement ids deferred, below) |
| Breeding, Nursery, traits, mystery eggs | 7 | Built |
| Pokédex (967 species), Storage, Bag, release | 4.3, 8.1, 9 | Built |
| Wild pools (744 species catchable directly, more by evolving), weather and time conditions | 9.1 | Built |
| Audio: music, weather beds, synthesized cries, effects | 19 | Built (verified numerically; not by ear) |
| Survivor link (supplies, companions, gifts, partners, shared shinies) | 20 | Built, with the fairness guarantee tested |
| Shiny encounters (the Shiny Sign) | 21 | Built |
| Research tree and Research Lab: 19 permanent bonuses in four branches, the building (rank 3, three levels) that opens them tier by tier, the account-wide save with its merge, the walk's optional field rules | 3.3, 8.4, 10.4 | Built (no source of research was changed; the prices are the base x `RP_MUL` = 9: the whole tree in about 42 hours of play, 8.4) |
| Visitor requests: a board per park with twelve templates, rerolls, rewards and a daily reputation cap | 8.2, 10.4 | Built (needs the Welcome Center, which the player builds: see the decisions in 8.2) |
| Resident nicknames: the profile field, one pure rule, shown everywhere a resident is named | 4.2 | Built |
| Legend trails: fifteen five-step stories (ten at rank 4, five mythical at rank 5), the clue collage, the trust scene, the Guardian shrine, the guardians as residents with their presence, rewards and titles | 9.3, 3.5, 10.4 | Built (park save version 17; the art is optional and code-drawn until delivered, ART_PROMPTS 17) |
| Favourite partner and dialogue moments: one account-wide partner chosen for love, four bond tiers, small bounded team bonuses through one accessor (leader, cooldowns x0.95, camp rests +10%, one energy less, a little park mood), 21 events x 5 personalities x tone by tier (572 lines), speech bubbles, bond moments with Memories and an Account switch, animation variations | 4.2, 6.2, 10.4, 19 | Built (park save version 18; every number is in `bond-config.js`, every word in `dialogue-config.js`; the heart mark `icons/mark-partner` is optional art, ART_PROMPTS 18) |
| Specialist staff, seasonal migrations and conservation spotlights | 8.3, 14.1 | Built (park save version 19; staff-config, seasons-config, park-events-ui, dev self-check) |
| The last four buildings (Training Yard, Workshop, Conservation Office, Trade Station), their map plots and the land policy switch (A, B or C; B ships) | 3.3, 3.3.1, 22.5 | Built (park save version 21; facilities-config, facilities, park-facilities-ui, land-policy; tests and `SMOKE_FACILITIES`) |
| The twelve last evolution achievements (towers, candy, showcase, recoil moves, shell, spin, agile style, night practice, co-op, Bisharp, Shelmet stand-in), a Welcome Center at the start of a new game, a dev switch for the land policy and the park's own changelog | 6.3, 10.2, 18.3, 22.4 | Built (no save version: derived achievements and counters in `cnt`; `milestones`, `changelog`; tests `park-milestones*`, `park-new-game`, `park-changelog`) |
| Trainer card and park snapshot: a profile with titles and Pokémon on show, safe share codes, a picture, a look-at-a-code box and the Trainer book | 16, 16.2 | Built (park save version 20; trainer-config, trainer, park-trainer-ui; no server, nothing of value in a code) |
| **Phase 1 of the feature program** (2026-12-01): the park page is **publishable** with the game (`tools/build.js` builds `park.html` in the same run and points the Sanctuary button at it; `--no-park` for the game alone; `sw.js` caches it; `docs/PUBLICAR.md`; `tests/park-publish.test.cjs`); the **first catch** and the **first research buy** have step-through guides (`catch-help.js firstCatch`, `guide.js firstUpgrade`); the Survivor main menu shows the **park rank** and when **supplies from runs are waiting** (read-only); a break pays up to **10 minutes** of the park's day (`MAX_CATCHUP` 20) | 10.4, 11.4, 17.5, 20 | Built (no save version; tests `park-publish`, `park-guide`, `park-catch`, `link-survivor`) |
| Daily and weekly park goals and calendar events (feature program Phase 2): the card, the bar alert, the Next up claim, five events from the web clock | 8.5 | Built (park save version 22; goals-config, goals, clock, park-goals-ui; tests `park-goals`, `park-decisions`, `park-ui`) |
| Signed trainer codes (F-SOC tier 1: `PPK2`, Ed25519 / ECDSA P-256, trainer id; park save version 24) and the third translation slice (legend trails, catch help, guide) | 16.2, 22.3 | Built (`tests/park-signing.test.cjs`, `tests/park-i18n-data.test.cjs`; `docs/park-social-mvp.md`) |
| The read-only Visit of a trainer code (F-SOC tier 0), and the second translation slice: achievements and the walk's own texts (feature program, after Phase 5) | 16.2, 19, 22.3 | Built (`tests/park-trainer-ui.test.cjs`, `tests/park-i18n-walk.test.cjs`; no save change) |
| Park translations (fr, it, pt-BR, zh-Hans, zh-Hant), the Language card, and the social MVP plan (feature program Phase 5) | 11.2, 22.3 | Built (translations: `docs/park-i18n.md`, `tests/park-i18n.test.cjs`, `tools/park_strings.cjs`; no save change). Visits: **plan only, blocked** (`docs/park-social-mvp.md`) |
| Pack leaders (Bisharp with Pawniard and three more), the walk's time of day, the cry recording pipeline (feature program Phase 4) | 5.6.6, 6.3, 19 | Built (tests `explore-pack`, `park-phase4`, `park-pack-ui`, `park-decisions`; `SMOKE_WALK` night and pack step; no save change) |
| Role mastery, Training Yard levels, rare lead expeditions and the rank 5 prestige projects (feature program Phase 3) | 3.3.1, 6.1, 8.6 | Built (park save version 23: `yardLv`, `goals.lead`, `p.projects`; tests `park-facilities`, `park-lead`, `park-projects`, `park-decisions`; `SMOKE_WALK`) |
| Dev mode (sandbox, evolution self-check, shiny lab, link lab, legends lab, bond lab, staff and events lab...) | 18 | Built, never in the release bundle |
| Hand-made art pipeline (ready files, manifest, file:// support) | ART_PROMPTS 11 | Built; 256 of 257 pack ids delivered |

### 22.2 Not built yet, in the order I would build them

| **#** | **Gap** | **Promised in** | **Notes** |
| --- | --- | --- | --- |
| 1 | **Analytics** | 14 | Intentionally none: no server and no paid services (CLAUDE.md). The Dev mode counters stand in for balance questions. |

### 22.3 Stubs and deferrals inside built features

- **The twelve former deferrals (6.3)** all have a source now; their honest limits: Shelmet is stood in for by any Bug-type friend (it is not in the Pokédex); "Bisharp leaders" are Bisharp met at the head of two Pawniard (5.6.6); a leader's followers are for show and cost the odds, they are never caught or fought on their own; the Meltan candy is berries and 40 candies (not a separate resource, 400 in the main games); the Towers are repeated finished trips, not a story event of their own; the showcase is the trainer card on show in a Thriving park, not a timed visitor event; recoil exists only on the two new lessons (Double-Edge, Head Smash); the co-op source is a read of the Survivor save (`bestGroupTime`), so it follows that game's own record.
- **Art still code-drawn** (every one has a working fallback): hazards, mood bubbles, pickups, ability and obstacle effects, status effects, weather overlays, ground markers (ART_PROMPTS 12), the four new biomes' emblems, backdrops, landmarks and decor (13), eggs and trait icons (14), shiny effects (15), the legend trails' shrines, aura, crown and clue icons (17).
- **Translations (F-I18N):** the page speaks the game's five languages with the game's own mechanism (the English text is the key; `docs/park-i18n.md`). Covered: the interface chrome and the first-hour screens (99 % of the harvested core screens, 92 % of the whole harvested page, pinned). English still: the Pokédex lore, the achievements' requirement texts, the legend trails' stories, the partner's dialogue tables, dev panels, messages the walk builds in code, and the park changelog (English by rule). **Visits and trading (F-SOC)** are not built: `docs/park-social-mvp.md` has the plan (read-only visits from signed codes with no server; published parks only with a hosting go from Bruce).
- **Not obtainable in the park:** 72 of the 87 legendary and mythical species (the other 15 are the guardians of the legend trails, 9.3), 11 Ultra Beasts and 13 Paradox species by design, and the species that have no Mystery Dungeon sprites yet (the Pokédex counts only the 967 that do).
- **Visitor requests (8.2):** there is no weekend crowd or any other timer (by design: "before the weekend crowd arrives" is only a flavour of a habitat request); a new game now starts with the inherited Welcome Center (10.2), so the Visitors card is open from the first look and only a second park shows it locked; the brief's "fill the box" is folded into the Bag use request; the art uses existing icons (no new art ids). **Nicknames (4.2):** a stored Pokémon's profile is read-only, so it cannot be renamed until it is sent back to a park.
- **Research tree (8.4):** the four branch icons (`icons/research-habitat`, `research-field`, `research-care`, `research-ops`, ART_PROMPTS 16) are code-drawn until delivered; the Lab's own art is delivered. The Lab is the fifth building plot: on 30 of 60 Coast seeds, 17 of 60 Lake seeds and 15 of 60 Swamp seeds the open ground of the original park has no free place for it at size 0, so it is drawn only once the park has grown one step (the plot is then found in the first strip with room). The research prices are the authored base times `RP_MUL = 9` (8.4), about 42 hours of play for the whole tree and the Lab for the modest player model, 96 for a slow one. The Lab, like the Nursery, competes for land: under land policy A five biomes never hold five buildings in one park; under the default B every biome does at its largest size (22.5).
- **Partner and dialogue (6.2):** the lines are English only (the park page is not translated); a bond moment that was queued and not shown when the page was reloaded is lost (its memory stays); there is no way to trigger a moment for a stored Pokémon (a stored profile is read-only); the heart mark and the bubble tail are code-drawn (the optional `icons/mark-partner`, ART_PROMPTS 18).
- **Trainer card (16.2):** the texts are English only; a code carries no signature, so a stranger's code can claim anything about its own card (harmless: it holds nothing of value, and it is only shown); the saved picture is text and bars, with no Pokémon art; there is no dev-mode lab for it (the rules are covered by tests); the Pokémon on show are picked from the 24 best friends plus those already on show.
- **The last four buildings (3.3.1):** the Training Yard's role practice (the counters `yard`, `practice:<role>`) feeds **role mastery** and the Yard has **three levels** (6.1, 3.3.1; the numbers were chosen as part of the feature program of 2026-12-01 and are pinned in `park-decisions.test.cjs`); the Workshop discount does **not** apply to decorations, **intentionally**: decorations are bought in the edit mode's Shop (their own price table, rank gates and removal refund), and a second discount there would stack with the research "construction crew" in a way the design never priced; the Conservation Office's "tracking research" is the higher release payout and limit, with no tracking screen beyond the farewell log; the Trade Station is the single-player half (no exchange between players, no gifts); a park cannot hold all nine buildings under any land policy (22.5); a decoration placed on a tile that became a plot in version 21 is refunded once, not restored.
- **The walk has no time of day**: the park clock hour only selects wild pools and evolution time conditions.
- **Roadmap (section 13):** phases 0 to 2 are done; phase 3 (content beta) has its content, audio and polish, with onboarding limited to the "first steps" list and no analytics (by design); phase 4 is post-MVP.

### 22.4 Documents versus the tree

README, the design doc and the changelogs agree with the tree: README lists the park pages, dev mode, the data scripts and every milestone; the **park has its own changelog** (`js/park/changelog.js`, a milestone by date since the first park, shown in the "What's new in the park" card of the Account popup, English only like the page; `tests/park-changelog.test.cjs`), and the main game's News (`js/data/changelog.js`, with its five translations) carries the Survivor link lines of 2026-11-23 and three lines about the park for the players who open it from there.

### 22.5 Decisions in force until the owner picks

Nothing waits on these; each is the default in force since 2026-11-23 and each is one line to change.

| **Decision** | **Status** | **Where** |
| --- | --- | --- |
| Land for the last buildings (A, B or C) | **Closed** (confirmed 2026-11-30): the owner asked for all three behind one switch; **B ships**, A and C are one constant away, with a dev switch in the DEV popup (Parks tab) | land-policy.js, below |
| Welcome Center at the start of a game (10.2) | **Closed**: inherited by the first park of a new game | 10.2, `create()` in park.js |
| Research prices (`RP_MUL`) | **Closed 2026-11-30 (owner chose the defaults)**: **9** (about 42 hours for the whole tree); 5 would have been about 22 | below, 8.4 |
| The park limit of ten and the price of the next park (17.2) | **Closed 2026-11-30 (defaults)**: **ten** parks, one per biome; slots 5 to 10 cost **1,500 / 2,200 / 3,000 / 4,000 / 5,200 / 6,500** coins (ranks 4, 4, 5, 5, 5, 5) plus the biome fee | 17.2, economy.js |
| Companions from Survivor are invited once per species, ever (20.11) | **Closed 2026-11-30 (defaults)**: **once per species**, no re-invite after a release and no 7-day window | 20.11, link-config.js |
| Which legendary species are guardians (9.3) | **Closed 2026-11-30 (defaults)**: **the current table**, fifteen picked, five of them mythical | legends-config.js |
| Role practice and park work mastery numbers (6.1) | **Closed 2026-12-01** (feature program F-MAST): tiers at 3, 8 and 20 sessions, cooldowns 3, 6 and 10% shorter, park job 5, 10 and 15% better | 6.1, facilities-config.js |

**Locked on 2026-11-30: the owner chose the defaults.** The five product decisions above are closed and **no economy constant changes with them**; a later change is one deliberate edit of the value, of `tests/park-decisions.test.cjs` (which pins them) and of this table together. The locked values, with where they live:

| **Decision** | **Locked value** | **Code** |
| --- | --- | --- |
| Research pace | `RP_MUL` = **9** | `research-config.js` |
| Parks 5 to 10 and the park limit | **10** biomes and parks; 5th to 10th park **1,500 to 6,500 coins** (current prices) | `economy.js` `PARK_UNLOCKS`, `MAX_PARKS` |
| Companions | **Invite once per species** (no 7-day re-invite) | `link.js` (`link.companions`), `link-config.js` |
| Legend guardians | **Current species table** (ten legends at rank 4, five mythicals at rank 5) | `legends-config.js` `TRAILS` |
| Land policy | **B** (one more land slot at the last size step) | `land-policy.js` `ACTIVE` |

The playtest-to-rebalance loop stays open only as an observation list (`docs/park-product-decisions.md` says what to watch and which single value to move if a playtest finds a wall). The role-practice and park-work mastery numbers (6.1) are not part of this lock.

**Research prices (`RP_MUL = 9`).** Every research price of the tree and of the Lab's upgrades is the authored base (6 / 12 / 24 a node, 15 and 35 for the Lab) times `RP_MUL` in `js/park/research-config.js`: the first tier-1 node after under an hour of modest play, all of tier 1 in about 5 hours, the whole tree plus both Lab upgrades in about 42 hours (about 96 hours for a slow player, 27 for a fast one; the table is in 8.4). `RP_MUL = 5` would be about 22 hours and `1` is the unscaled tree; coins are never scaled. The tests follow the constant (they also pass at 1 and 4).

**Land policy: how many buildings a park holds (A, B or C; B ships).** Land is what limits buildings. A park holds `total land - extra zones` things beside the habitat, and nine buildings exist now (Welcome Center, Berry Garden, Care Center, Nursery, Research Lab, Training Yard, Workshop, Conservation Office, Trade Station), so no biome ever holds all nine: the player picks which to build in every park, which is the point (the research tree, the Workshop and the Conservation Office are account-wide, one is enough; the Yard, the Station and the Nursery are per park). The three ways to count land are **one switch**, `ACTIVE` in `js/park/land-policy.js` (`'A'`, `'B'` or `'C'`), and nothing else needs editing:

| **Policy** | **What it does** | **Buildings at size 7** |
| --- | --- | --- |
| **A** accept | the habitat takes a slot: `used = 1 + zones + buildings`; the tables of `size-config.js` as they are. Forest, Cave, Cold Reserve, Swamp and Desert never reach six slots, so a park there builds four of the five first buildings | Power 6, Highland, Meadow, Coast, Lake 5, the five short biomes 4 |
| **B** (the default) | as A, plus **one more land slot at the biome's last size step wherever fewer than six slots exist** (`LandPolicy.lastStepBonus`: exactly what is missing, so a biome with 3 would get 3; today Forest, Cave, Cold Reserve, Swamp and Desert get one each, the pattern the Desert's fifth slot started). `SizeConfig.at(...).land` includes it and `.landRows` is the rows alone; the size card shows it as +1 land on the last step | Power 6, every other biome 5 |
| **C** the habitat is free | the main habitat takes no slot: `used = zones + buildings`, `total` as in A. One more building than A at every step, and the five short biomes hold five at size 7 as under B | Power 7 (all land), Highland, Meadow, Coast, Lake 6, the five short biomes 5 (nine never fit) |

| **Biome** | **Land by size step 0..7 (A, C)** | **Step 7 under B** | **Five buildings from: A** | **B** | **Buildings at size 7 (A / B / C)** |
| --- | --- | --- | --- | --- | --- |
| Power Garden | 5, 5, 5, 6, 6, 6, 7, 7 | 7 | step 3 | step 3 | 6 / 6 / 7 |
| Highland | 4, 4, 5, 5, 5, 6, 6, 6 | 6 | step 5 | step 5 | 5 / 5 / 6 |
| Meadow | 4, 4, 4, 5, 5, 5, 6, 6 | 6 | step 6 | step 6 | 5 / 5 / 6 |
| Coast | 4, 4, 4, 5, 5, 5, 6, 6 | 6 | step 6 | step 6 | 5 / 5 / 6 |
| Lake | 4, 4, 4, 4, 5, 5, 5, 6 | 6 | step 7 | step 7 | 5 / 5 / 6 |
| **Forest** | 5, 5, 5, 5, 5, 5, 5, 5 | **6** | never | **step 7** | 4 / 5 / 5 |
| **Cave** | 4, 4, 4, 4, 4, 5, 5, 5 | **6** | never | **step 7** | 4 / 5 / 5 |
| **Cold Reserve** | 4, 4, 4, 4, 5, 5, 5, 5 | **6** | never | **step 7** | 4 / 5 / 5 |
| **Swamp** | 4, 4, 4, 4, 5, 5, 5, 5 | **6** | never | **step 7** | 4 / 5 / 5 |
| **Desert** | 3, 3, 3, 3, 3, 4, 4, 5 | **6** | never | **step 7** | 4 / 5 / 5 |

(Tests: `tests/park-land-policy.test.cjs` runs every claim of these tables under all three policies; `tests/park-research.test.cjs` "land: five buildings need six slots" and `tests/park-size.test.cjs` follow the active policy.)

*To flip it:* change `const ACTIVE = "B";` in `js/park/land-policy.js` to `"A"` or `"C"`. Nothing else in the code reads the policy: `habitats.js` `land()` / `things()`, `size-config.js` `at()`, the repair of a save (`park.js`), the size card and the legend objective of "N buildings" all go through `LandPolicy`. The tests were run under all three (full suite, 1,131 tests): under **A** exactly six fail, the ones that name B as the shipped default (the "switch", "tables" and "save repair" tests of `park-land-policy.test.cjs`, the land table of `park-research.test.cjs`, and the two dev-switch tests, which expect B to be the default they start from); under **C** sixteen fail, because they pin the habitat's own slot in hard-coded counts (`used` / `total` in the new-game, Nursery, Lab, size, limits and biome tests, the Land card and building-plot tests of the UI, and the golden snapshot of the research equivalence test): they need their numbers moved by one, which is the honest cost of C. The browser run `SMOKE_FACILITIES` expects six slots at size 7 and a new game's land of 2 used (B and A differ there only for the five short biomes, not for the Meadow it uses; under C the new game uses 1).

*What a flip does to a save already on disk:* the repair of a save keeps as many zones and buildings as the **active** policy allows. Flipping to a more generous policy (A to B, A or B to C) loses nothing. Flipping to a less generous one (C to B or A, B to A) trims the last zone or building of a park that used the extra slot, at its next load (nothing in a save names the policy it was made under), so decide before a release.

*Limits of C:* zones and buildings still share one pool of land, so even under C nine buildings never fit (the most land any biome has is 7); the maps are not touched by any policy (a plot is reserved on the map for every building from the start, see 3.3.1), so C is only a different count. A separate pool of building plots would be a table of its own: `habitatCost`, `things` and `lastStepBonus` in `land-policy.js` are the only places that know about land, which is where it would go.

Related defaults that are already documented elsewhere: the park limit of ten (17.2), the companion and partner rules (20.11) and the Shiny Sign rules (21.13).

## Appendix A. Content Definition Checklist

Use this checklist before a species is marked ready for a playable build.

| **Category**   | **Required fields / checks**                                                                         |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| **Identity**   | ID, display name, generation/region, types, size class, asset path, anchor point.                    |
| **Park**       | Preferred habitats, capacity cost, compatibility tags, park skill, visible job behavior.             |
| **Expedition** | Primary role, secondary role if any, two active skills, stamina curve, biome advantages.             |
| **Encounter**  | Rarity, zones, weather/time rules, temperament, peaceful actions, battle behavior, flee rules.       |
| **Catch**      | Ball modifiers, preferred food, trust conditions, habitat readiness bonus, failure rewards.          |
| **Growth**     | Level curve, friendship thresholds, happiness modifiers, evolution rules, optional evolution choice. |
| **Breeding**   | Compatibility group, nursery conditions, egg duration, inherited trait pool, hatch state.            |
| **Research**   | Discovery text, behavior observations, milestones, regional completion contribution.                 |
| **QA**         | No broken references, readable UI text, balanced output, correct asset, save/load compatibility.     |

## Appendix B. Prototype Data Set

A compact prototype roster should intentionally cover different habitats, roles, evolution rules, and catch methods. The exact species can change based on the available asset quality.

| **Slot**                 | **Design purpose**                                                    |
| ------------------------ | --------------------------------------------------------------------- |
| **Starter partner**      | Reliable all-rounder with an early evolution and a simple park skill. |
| **Meadow common**        | Easy first catch and basic resident assignment.                       |
| **Forest scout**         | Introduces route information and Flying or Bug behavior.              |
| **Lake helper**          | Demonstrates water care and habitat cleanliness.                      |
| **Cave gatherer**        | Introduces resource discovery and low-light conditions.               |
| **Timid species**        | Teaches food, observation, and non-battle catching.                   |
| **Aggressive species**   | Teaches lightweight battle and safe retreat.                          |
| **Rescue encounter**     | Creates an individual history and care-center tutorial.               |
| **Friendship evolution** | Proves long-term bond progression.                                    |
| **Breeding family**      | Includes compatible parents, an egg, and one inherited trait.         |

## Appendix C. One-page Vertical Slice Brief

| **Question**                 | **Answer**                                                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What does the player do?** | Repair a Meadow habitat, care for a starter, prepare a three-member team, walk a real-time expedition, catch or rescue one Pokemon, and assign it to the park. |
| **What systems are real?**   | Habitat health, one park job, stamina, one peaceful catch, one short battle, rewards, save/load, and visible resident behavior.                                |
| **What can remain fake?**    | Broad research tree, multiple regions, full visitor simulation, advanced breeding, social systems, and final art effects.                                      |
| **What proves success?**     | Testers repeat the loop, remember the new resident, understand its park value, and ask what region or habitat comes next.                                      |

> **BUILD PRINCIPLE - Final scope reminder**
>
> The strongest first build is not the one with the most Pokemon. It is the smallest build where one Pokemon feels alive before, during, and after it joins the sanctuary.

## Appendix D. Reuse Map from PokéSurvivor

What already exists, what the sanctuary game takes from it, and what is new. All paths are relative to the repository root.

| **Need**                       | **Reuse from PokéSurvivor**                                                                                                             | **New work**                                                                                              |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Species roster**             | `js/data/pokedex.js` (967 species: types, stats, rarity, generation), `js/data/types.js` type chart, `js/data/moves.js`.                | `js/park/species-park.js`: habitat, park skill, roles, temperament, evolution, breeding per species.      |
| **Sprites**                    | `assets/pokemon/{dex}/*.png` (Idle, Walk, Attack, Hurt, Faint, 8 directions, shinies), `js/core/sprites.js`, `js/data/sprites-meta.js`. | Resident behaviors (wander, rest, work) that pick the right animation and direction.                      |
| **Park map and terrain**       | `js/world/tiles.js` (code-painted autotiles, biomes, water, trees) and `js/world/world.js` (seeded chunks, props, Y-sorted drawing).    | Bounded grid map, habitat zones, building placement, path tiles. Chunking can be skipped for a small map. |
| **Camera and input**           | `js/core/camera.js`, `js/core/input.js`, `js/core/touch.js`, `js/core/gamepad.js`.                                                      | Pan and select, drag-to-place, tap targets for mobile.                                                    |
| **Personality and onboarding** | `js/data/starters.js` (29 starters, trait sets) and the personality quiz flow.                                                          | Map existing traits to park personalities (Curious, Calm, Energetic, Shy, Protective).                    |
| **Accounts and save**          | `js/core/db.js`: guest, name/password, Google, local plus Firestore, `commit()`, `saveNow()`, migrations, merge across devices.         | A `park` section in the save, its `migrate` step, and its `sanitize` caps.                                |
| **Languages**                  | `js/core/i18n.js`, `js/data/lang-*.js`, `tools/build_langs.js`, `tests/i18n.test.cjs`.                                                  | English source strings for every new screen, then translations.                                           |
| **UI kit**                     | `js/ui/ui.js` (screens, toasts, animated sprite canvases), `js/ui/icons.js` (pixel icons), `css/style.css`, bundled Pixelify font.      | Park-specific icons (habitats, buildings, resources) and screens from section 10.                         |
| **Audio**                      | `js/core/audio.js` synthesizer and `js/data/music.js` score format.                                                                     | A calm park theme and a few care, build, and catch sound effects.                                         |
| **Collection and Pokédex**     | Collection screen and discovery tracking in the existing menu and `G.DB.owned`.                                                         | Research milestones per species and family completion.                                                    |
| **Weather and events**         | `js/systems/weather.js`, `js/systems/events.js`.                                                                                        | Hook weather into catch conditions and expedition nodes.                                                  |
| **Missions and goals**         | `js/data/missions.js`, `js/data/achievements.js`, `js/ui/goals-ui.js`.                                                                  | Visitor requests and park-rank goals.                                                                     |
| **Build and publishing**       | `tools/build.js` (bundle, minify, `version.json`), `js/core/updater.js`, `sw.js`, `js/data/changelog.js`.                               | Second page entry and bundle so both games update independently without breaking each other.              |
| **Optional later**             | `js/net/*` (co-op, friends, ranking) for visiting parks and leaderboards.                                                               | Only after the single-player loop is proven (post-MVP).                                                   |

### D.1 What the sanctuary game deliberately does not reuse

- **Survivor combat** (`js/systems/combat.js`, `spawner.js`, enemies, projectiles, level-up cards): the sanctuary uses lightweight turn-based encounters instead.
- **Gacha** (`js/systems/gacha.js`, `js/ui/gacha-ui.js`, `js/ui/slots.js`): the sanctuary acquires Pokemon through expeditions, rescue, and breeding, in line with the design pillars.
- **Run, rift, and judgment systems**: they model a timed bullet-heaven run, not a persistent park.

### D.2 Proposed file layout

```
park.html / dev-park.html      page entry (same pattern as index.html / dev.html); dev-park.html?dev opens Dev mode (section 18)
js/park/species-park.js        park data per species
js/park/biomes.js              biome data: limits, upkeep, weather, regions, map style
js/park/habitats.js            habitat definitions and health rules
js/park/buildings.js           building definitions and effects
js/park/park.js                park state, placement, daily tick
js/park/residents.js           resident behavior and animation choice
js/park/expedition.js          the expedition record, what a walk brings home, legacy and corrupt saves
js/park/explore-host.js        hosts the real-time walk (js/explore/): adapter input, scene, saves
js/park/catch.js               catch confidence and resolution
js/park/economy.js             coins, research points, reputation, the release reward table
js/park/dex-config.js          Pokédex tables: generations, research milestones, grid budget
js/park/dex.js                 Pokédex rules: states, hints, filters, family, milestones, save cleaning
js/ui/park-ui.js               park view and management screens
js/ui/park-dex-ui.js           the Pokédex popups: virtual grid, still sprites, entries
```

### D.3 Vertical slice mapped to existing code

| **Slice step**                     | **Built on**                                                                                                               |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Render a small Meadow map          | `G.Tiles` and a bounded variant of `G.World`                                                                               |
| Residents wandering and resting    | `G.Sprites.Animator` with Idle and Walk rows from `G.SPRITE_META`                                                          |
| Starter choice and personalities   | `G.STARTERS` and the existing quiz screen                                                                                  |
| One habitat with health values     | New `habitats.js`                                                                                                          |
| One park job (Squirtle water care) | New `park.js` tick and `species-park.js`                                                                                   |
| Expedition, one catch              | `js/explore/` (the walk), `expedition.js`, `explore-host.js` and `catch.js`; battle visuals use the Attack and Hurt sheets |
| Save and reload                    | `G.DB.commit()` with a new `park` section                                                                                  |
