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
| **Research Lab**        | Species study, regional unlocks, and Pokédex milestones.   | Yes                        |
| **Nursery**             | Pairing, egg care, hatching, and inherited traits.         | Yes                        |
| **Training Yard**       | Level, role practice, and friendship activities.           | Yes                        |
| **Workshop**            | Great, Ultra and Master Balls, tools, decorations, and expedition supplies. | Yes                        |
| **Berry Garden**        | Food, bait, habitat enrichment, and healing ingredients.   | Yes                        |
| **Conservation Office** | Release programs and tracking research.                    | Later / simple MVP version |
| **Trade Station**       | Player-to-player exchange or asynchronous requests.        | Post-MVP                   |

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
- **Decoration capacity** (slots; a path or a flower takes half a slot, a shelter, a pond or a statue two): **50, 90, 140, 200, 280** at reputation ranks 1 to 5, **plus 10 per expansion step (8 in the Lake and the Cave)**, and never more than **300 objects** in a park (also what keeps the save small).

**Catalog.** Ids, sizes and variants follow `docs/ART_PROMPTS.md` section 7.4 (`-a`, `-b`, `-c` where the pack lists them); `grass-tuft` is the seeded tall grass. Biomes: M Meadow, F Forest, L Lake, C Cave, P Power Garden, K Cold Reserve (the last two are not open yet but have their catalogs). Price in coins (c), research points (rp) and berries (b); ↻ rotatable. Species liking `other` is the multiplier for every type not listed.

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
| `pond-small` | 2x2 | M F C P K | 45 c · rank 2 | comfort 4, care 2 | 0.6 | x1 | water x1.8, grass x1.2, bug x1.1 | 0.25 c | 4 / 2 |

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

- Friendship: bond with the player; affects performance, evolution, and special interactions.

- Stamina: limits repeated expedition use and encourages a wider roster.

- Happiness: reflects current care, habitat fit, and workload.

- Personality: a small behavior modifier such as Curious, Calm, Energetic, Shy, or Protective.

- Expedition role: Battler, Scout, Healer, Gatherer, or Charmer.

- Park skill: the species-flavored contribution used inside the sanctuary.

- Potential or trait slot: one light inherited bonus for long-term breeding depth.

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
| **Eat a berry / use medicine / drop bait**          | B / M / T (or click the supply chip)                       | Supply chips                                       | Right bumper eats a berry |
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

Approaches offered to the encounter: Observe quietly, Offer a berry, Calm it down (Charmer), Light battle, Back away. The recommended ones depend on the temperament. A rare sighting Pokemon is timid and only has to be **observed** (stay within 8 tiles for 4 s without being noticed). The wild list of a trip and its rare sighting come from the park (`rules.wildPool`, `rules.rarePool`, see 9.1); without them the module uses its own biome lists.

#### 5.6.7 Hazards, weather, and status effects

| Hazard zone      | Effect while inside                                                                               | Immune types          |
| ---------------- | ------------------------------------------------------------------------------------------------- | --------------------- |
| **Poison marsh** | Poison (20 s), 0.45 energy per second for the whole team (a third per member inside), speed x0.85 | Poison, Steel, Flying |
| **Lava edge**    | Burn (12 s), 0.9 energy per second                                                                | Fire                  |
| **Thorn patch**  | Slow (6 s), 0.7 energy per second, speed x0.8                                                     | Grass, Flying         |
| **Cold wind**    | Slow (8 s), 0.6 energy per second, speed x0.9                                                     | Ice, Fire             |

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
| **Return with resources** | Main                        | Leave through the return gate carrying at least 6 resource units (smaller hauls still come home, just without the bonus). | Trail bonus: +10 coins, +1 research, +1 reputation hint          |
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
  rules: { size, weather, wildPool, objectives }, // all optional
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

## 6. Training, Friendship & Evolution

### 6.1 Training channels

- **Expedition experience** - Growth earned through safe participation, discovery, and encounter resolution.
- **Training Yard** - Focused role practice with limits that prevent instant power leveling.
- **Park work mastery** - Repeated jobs improve a small role bonus and create visible routine.
- **Bond activities** - Feeding, play, grooming, and calm time primarily improve friendship and happiness.

### 6.2 Friendship rules

- Friendship rises through consistent care, compatible work, successful expeditions, and player interaction.

- Overwork, unsuitable habitats, repeated knockouts, and neglected needs slow progress instead of causing harsh permanent loss.

- Friendship unlocks small dialogue moments, animation variations, team bonuses, and some evolution conditions.

- A favorite partner can remain useful even when it is not the strongest combat option.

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
- **Habitat level (1-3, never saved).** Main habitat: 1, +1 with the fence repaired, +1 when the park's overall health is Good (60+). Extra zone: 1, +1 when Good. The data asks for level 2. Power Garden and Cold Reserve exist as data but are not open yet, so those edges are reachable through their stones until the biomes open (the panel says so).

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

**`DEFERRED_ACHIEVEMENTS`** (`EvoConfig.DEFERRED`): listed in the UI as "Not available yet" with the reason, never hidden, and never counted as met. The research note prefers a route that is possible today.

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

## 8. Economy, Reputation & Research

### 8.1 Keep the economy readable

| **Layer**           | **Main sources**                                                       | **Main uses**                                                         |
| ------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Coins**           | Visitors, requests, park services, milestone rewards                   | Buildings, upgrades, food, decorations, routine supplies              |
| **Research Points** | New species, behavior study, evolution, breeding, conservation release | Region permits, technology, habitat expertise, advanced recipes       |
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

- Build or improve a Water habitat before the weekend crowd arrives.

- Display three Fire-type residents with high happiness, not merely three owned species.

- Complete an evolution family research exhibit.

- Prepare a baby Pokemon viewing period without interrupting nursery care.

- Improve accessibility, cleanliness, and comfort in a selected park area.

- Host a conservation education event after a successful release program.

Requests should direct players toward underused systems and reward healthy park operation. They should not demand impossible rare species on short timers.

### 8.3 Reputation ranks

| **Rank**                      | **Meaning**                                       | **Key unlock**                                         |
| ----------------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| **1. Small Sanctuary**        | A local recovery site with basic habitats.        | Starter region and essential buildings.                |
| **2. Community Park**         | A trusted public-facing sanctuary.                | More visitors, expanded land, and nursery access.      |
| **3. Regional Reserve**       | A recognized research and conservation center.    | Second region, specialist habitats, advanced crafting. |
| **4. National Research Park** | A major destination with complex care capability. | Rare expeditions and legendary quest prerequisites.    |
| **5. World Sanctuary**        | A complete multi-region institution.              | Endgame projects, prestige goals, and special events.  |

### 8.4 Research tree themes

- **Habitat science** - Capacity, comfort, climate control, and mixed-species compatibility.
- **Field research** - Route information, rare spawn clues, tracking, and safer travel.
- **Care & medicine** - Recovery, status treatment, nursery support, and happiness.
- **Park operations** - Visitor flow, construction, energy, storage, and staff efficiency.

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

The 40-60 species target of Green Valley is exceeded on purpose: **each open biome has about 70 wild species** (Meadow 68, Forest 75, Lake 75, Cave 68), balanced by tier, so a player who explores for weeks keeps meeting new Pokémon. The pools are **data generated by rules** (`js/park/wild-config.js`: type affinities, evolution stage, rarity and a few override tables, no hand-typed lists), and the selection of one trip is `js/park/wild.js`. The two closed biomes have their pools ready (Power Garden and Cold Reserve, 30 species each); nothing in the game reads them until they open.

| **Tier**      | **Species per open biome** | **Spawn weight (one species)** | **Slots on a trip** | **Chance a slot is open** | **Rank needed** | **Level bonus** | **Who is in it**                                                                  |
| ------------- | -------------------------- | ------------------------------ | ------------------- | ------------------------- | --------------- | --------------- | --------------------------------------------------------------------------------- |
| **Common**    | 14                         | 10                             | 8                   | always                    | 1               | +0              | Base forms of an evolving family (rarity 1-2) and plain rarity 1-2 species.       |
| **Uncommon**  | 26-33                      | 5                              | 6                   | always                    | 1               | +1              | Other base forms, middle stages, rarity-3 species, the starters.                  |
| **Rare**      | 20                         | 1.5                            | 2                   | 75%                       | 2               | +2              | Final evolutions (rarity 3-4) and rarity-4 species.                               |
| **Very rare** | 8                          | 0.4                            | 1                   | 35%                       | 3 (4 for rarity 5) | +4           | The strongest final evolutions (rarity 4-5).                                       |

*Per biome and tier.* Meadow 14 / 26 / 20 / 8, Forest 14 / 33 / 20 / 8, Lake 14 / 33 / 20 / 8, Cave 14 / 26 / 20 / 8 (common / uncommon / rare / very rare; a few species above a quota are the starters and the hand-made lists of the first version, which keep their place). Closed: Power Garden and Cold Reserve 6 / 10 / 10 / 4 each.

*Who lives where.* Each biome scores the two types of a species (best + half of the other): Meadow (Normal, Grass, Bug, Electric, Flying, Fairy; Fire by day and Psychic at night as edge habitats), Forest (Grass, Bug, Flying, Poison, Fairy; Ghost in fog, Dark and Psychic at night), Lake (Water, with Ice, Ground, Electric and Fairy partners; Dragon in rain), Cave (Rock, Ground, Steel, Poison, Dark, Fighting, Ghost; Ice in a cold draft, Fire, Dragon and Psychic as edge habitats), Power Garden (Electric, Steel, machines) and Cold Reserve (Ice, cold Water, Steel, Rock). No type takes more than 30% of a tier (the single-theme Lake, Power Garden and Cold Reserve are exempt), and up to 12 places per biome go first to the poor habitats, so Ghost, Dark, Psychic, Fire and Dragon species do appear. Legendary and mythical species (`leg`, the rifts own them), Ultra Beasts and Paradox species are never pooled.

*Conditions.* About a third of the non-common species need a **weather** (rain, fog or chilly weather: only weather the biome's park really produces; storm is for the closed Power Garden) or the **time of day** (night is 20:00-05:59 on the park clock, day the rest). Rain: Water and Bug species, fog: Ghost, chill: Ice (the Cave's cold draft), night: Ghost, Dark, Psychic, Fairy, some Bug and Poison, day: Fire, Flying, some Grass. An active condition makes its species more likely to be on the trail (x2).

*Choosing the trail of a trip (`Wild.forDeparture`).* At departure the park builds the trip's wild list from **(biome, reputation rank, the stored weather, the park clock hour, the trip seed)** and stores it in the expedition record (`wild`: `hour`, `rank`, `weather`, `pool: [[dex, temper, weight, tier]]`, `rare: [dex, tier]`), so a reload or a later version can never change it. For each tier it draws that tier's slots from the species whose rank gate, weather and time of day are met (a seeded draw: the same inputs always give the same trail; each clue the park holds for a species raises its chance by 50%). The walk gets the list as `rules.wildPool` with each species' tier weight and places about 10 of them; **the rare sighting** of the trip (`rules.rarePool`, the shy Pokémon of the remote clearing) is one rare or very rare species of the eligible ones (a rare : very rare split of about 85 : 15, an uncommon one while the rank has none). Measured over 100 seeds per biome: **8.0-8.4 distinct species per trip**, 30-63 different species over 100 trips of one context, tier shares of the wild Pokémon placed: common 71-77%, uncommon 24-27%, rare 1-2%, very rare under 0.2%; from rank 2 the rare sighting is a rare species, from rank 3 sometimes a very rare one.

*Levels.* The rank of the trip sets the range of the wild Pokémon (rank 1: 3-5, 2: 4-7, 3: 6-9, 4: 8-12, 5: 10-15) and the tier adds its bonus; catch odds still come from the species' Pokédex rarity.

*Temperaments.* Every species has a walk temperament: derived from its types, stats and size (small and fast: timid; mid-sized all-rounders: curious; sturdy and slow: calm; Fighting, Dark, Dragon or strong attackers: aggressive; big Rock, Ground, Steel, Fighting or Dragon species: territorial, they guard a resource site), with a short table of iconic exceptions (Snorlax calm, Onix territorial, Eevee timid...). The catch scene knows four: territorial plays as aggressive. A species outside the hand-authored list takes its catch-scene temperament from the same rule.

*Coverage* (`node tools/wild_coverage.js`). Of the 967 species: **274 can be caught directly** in an open biome, **112 more can be reached by evolving** a catchable species (386 in all), 71 only live in the closed biomes' pools (or evolve from them), and 510 are out of reach for now: 87 legendary and mythical, 11 Ultra Beasts, 13 Paradox species, and 399 ordinary species that did not make a pool (mostly Normal, Grass, Water, Bug and Fighting species whose biome tiers were full; they wait for new biomes such as the Highlands, Marsh or Frozen North of the table above).

### 9.2 Species content template

- Types, evolution family, rarity, size class, and preferred habitat.

- One park skill with a visible assignment and effect.

- One or two likely expedition roles and two MVP-ready active skills.

- Temperament tags that influence encounter behavior and catch options.

- Breeding compatibility, inherited trait pool, and nursery conditions.

- Research milestones, conservation value, and one memorable discovery detail.

### 9.3 Legendary and mythical encounters

Legendary Pokemon should be the conclusion of multi-step regional stories, not random gacha rewards. A quest can require restoring habitats, completing species research, solving weather or pollution problems, and proving the park can safely support a special resident.

1. Reach the required park rank and regional research percentage.

2. Complete several environmental restoration objectives.

3. Find clues through rare sightings and specialist expeditions.

4. Resolve a unique encounter with battle, calming, or story choices.

5. Build or designate a protected habitat before the Pokemon can remain.

### 9.4 The Pokédex

All species of `G.DEX` are listed (967 today, national numbers up to 1024; only species with SpriteCollab sprites are in the game, the missing numbers are not counted). Rules: `js/park/dex.js`, tables and numbers: `js/park/dex-config.js`, screens: `js/ui/park-dex-ui.js`, tests: `tests/park-dex.test.cjs` and `tests/park-dex-ui.test.cjs`.

- **Three states.** *Unknown*: only the number, a silhouette (drawn in code with canvas compositing: the sprite filled dark with `source-in`) and a **hint**. *Seen* (`p.seen`: an encounter, a sighting of the walk, a rescue): name, types, preferred habitats, rarity, where and when it was first seen, and the hint. *Owned* (`p.caught`, or a resident, a stored Pokémon or a waiting newcomer of the species): the full entry. A species stays owned after it is released or evolves.
- **Hints** come only from the park's own data, the first rule that applies: its pre-evolution is owned or seen (*Evolves from X.*); a pool of an open biome lists it (*Found in the Forest region.*, with its weather, time of day, tier and rank when it has any: *Found in the Forest region at night.*, *Found in the Lake region in rain (rare, needs rank 2).*, *Found in the Cave region (very rare, needs rank 3).*; plus *Open a Forest park to explore it.* when the player has no park of that biome); a relative of its family is in a pool (*A relative of this Pokémon is found in the Meadow region.*); else *Not found in any region yet.* (legendary and mythical species, and the ones no pool lists). A hint says where and when, never another species the player has not met.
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

1. The player inherits a small sanctuary with one damaged Meadow habitat and a basic Welcome Center.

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

- **The bar (the launcher).** One button per popup, in this order: **Park**, **Residents**, **Expedition**, **Evolve**, **Pokédex**, **Bag** (icons, with labels where room allows), then **Edit** (not a popup: it switches to the edit mode of 3.5, and is dimmed with the reason during an expedition); **alert badges**; and the **key stats** (coins, reputation rank, health of the selected park; they open *Account and resources*). There is no park-name button and no Team button any more: the parks live in the Park popup and the team in the Expedition popup. A badge is an icon, a count and a short label, never colour alone, and opens the popup that deals with it: *evolution ready* opens Evolve, *waiting for a home* opens its own popup, *upkeep short* opens Park (habitat and upkeep, showing the park that is short), *expedition in progress* opens Expedition. The **Park launcher** also carries a count when OTHER parks (not the one on screen) have something to do (upkeep short, a newcomer that left from it waits for a home); the matching chip in the Park popup shows an alert dot. Each button opens only its own popup. On phones the bar has two rows (the seven launchers, equal widths; then badges and stats) and keeps the safe-area insets: the seven launchers fit a 390 px screen without scrolling, so no *More* menu is needed (if a later launcher no longer fits, the row should scroll horizontally, or the least used launchers go under a *More* menu).

- **The popups.** Each has a header (title, close button) and its own content, no tabs (the one exception is the Bag: its pockets are a real `tablist` inside one popup, with roving focus; Left, Right, Home and End move along it). The old ids `parks` and `team` are redirects in the `POPUPS` registry: an old link or alert that asks for them opens Park or Expedition. On desktop a centered dialog about 680 px wide, as tall as its content up to the screen (it scrolls inside); on phones a bottom sheet with a dimmed strip left above it. The backdrop dims the park, which stays visible and alive (it is only redrawn a few times a second meanwhile).

  | **Popup** | **Contents** |
  | --- | --- |
  | Park | **The park switcher** at the top (one chip per owned park: biome emblem, name, a health dot and, when that park has something to do, an alert dot; plus *+ New park*; a chip switches the park in place and the content below follows), summary strip (health, **Size n/max**, space, land, upkeep, residents, reputation), first steps, habitat health (bars, "Why these values?" with Space, Comfort, Food and Safety, repair fence, supplies); links to Environment, Land and buildings and Residents |
  | Environment | Rename, limits (**size and the next step**, space, land, guests, upkeep, weather, expedition region), who fits here |
  | Land and buildings | The **Expand park** card first (size now in tiles and space, the next step's size, space gain, price, rank requirement with met / not yet, extra upkeep, the reason it is locked, and **Preview the new land**), then extra zones and buildings, with costs and why a button is off |
  | Residents | A *Storage* button (used/total) at the top, park jobs and the roster of the park on screen; a resident opens its profile on top |
  | Profile (one resident) | Stats, park skill, job, team, move, *Send to storage* (disabled with the reason on an expedition or when the box is full), *See in Pokédex*; Bonding and training (berry, drills, bond exchange); Evolution button |
  | Storage | Used/total slots and the expansion, search, type filter and sort, one card per stored Pokémon with *Send to a park…*, *Open profile* and *Release into the wild* (8.1); drawn once and then alive, like the Pokédex grid |
  | Stored profile, Send to a park | A read-only profile of a stored Pokémon (the Evolution panel off, with the note); the parks a stored Pokémon can go to, each with its cost or reason |
  | Release (one stored Pokémon) | The confirmation of a release, on top of Storage: the Pokémon, friendship, level, history, research, "permanent", Keep (focused) and Release; the last Pokémon of all (parks, Storage and waiting together) asks for one more tick |
  | Pokédex | Summary header, search, sort, filters and the virtual grid of all species; an entry opens on top |
  | Pokédex entry | One species: unknown (number, silhouette, hint), seen, or owned (skill, family, research, your Pokémon) |
  | Evolution (one resident) | Branches, conditions, how to meet each, the Evolve button |
  | Waiting for a home | Newcomers without a park: welcome to a park, or *Send to storage* (with the reason and a link to Storage when the box is full) |
  | Expedition | Top to bottom: **the team** (three slots with role, stamina and readiness; an empty slot opens *Choose a Pokémon* on top, a filled one opens its profile; team roles and type coverage), **the pack** (the ball tier steppers, the supply steppers and a *Bag…* link), **Start expedition** (when it is off, the reason is always shown right under it: team not three, someone too tired, a newcomer waiting for a home with a link to its popup), then the trip in progress (continue, call home) and/or the last report, and the region of the current park. While a trip is out the roster is locked with a note and the pack is shown as fixed |
  | Evolve | Who can evolve (stored Pokémon listed apart as *withdraw to evolve*); links to Workshop, Bag and Achievements |
  | Bag | Pockets as tabs (Balls, Food, Evolution items, Supplies, Materials); every row with icon, count / cap, effect and where from; actions with a preview and a confirmation (8.1) |
  | Bag action | The confirmation of medicine or a berry for a resident, or of converting materials: pick, preview, confirm; closing it spends nothing |
  | Workshop and items | Items carried, balls, supplies, recipes; opened from the Bag it marks the item to craft |
  | Achievements | The ones some evolutions ask for, and how each is earned |
  | Open a new park | Requirements, biome, name; opens on top of Park (from *+ New park*) and returns to it |
  | Account and resources | Coins, berries, balls, research, reputation rank, Save, Log out |
  | Move resident, Bond exchange | Sub-flows on top of a profile |
  | Shop, Done, Discard | The edit mode's popups (3.5): the item palette with filters and effect previews, the summary of the changes (keep, back, discard), and the discard confirmation |
  | Report, Welcome back, Evolution scene | Announcements and the scene (see below) |

- **The view and the expansion preview.** The scene can be dragged, zoomed (wheel, pinch, buttons at the bottom right, keys) and fitted (3.6). **Preview the new land** closes the popups, shows the bigger map with the new strip tinted and outlined in gold, and pans the camera to it; a slim bar takes the launcher bar's place with the step (size, tiles, space, price, upkeep), **Confirm (price)** and **Cancel**. Cancel (or Esc) puts the park and the camera back as they were and buys nothing; Confirm pays, grows the park, keeps the residents where they stand, and a toast and the scene footer say the new size. Confirm is off, with the reason beside it (and a press says it again), while the rank or the coins are missing. The first focus is on Cancel; an update never reloads the page during a preview.
- **Stacking.** A popup may own live elements (the Pokédex grid, the Storage list): the registry has optional `mount`, `resume` and `unmount` hooks for it, and a `once` popup is drawn once and never rebuilt under the player. A cross-link (a plain button such as *Environment…* or *Workshop and items…*) replaces the open popup. A sub-flow (a profile from the roster, the roster from Expedition, Move, Bond exchange, Evolution from Evolve, the unlock flow from Park, a release confirmation or the parks list from Storage, the Workshop and a Bag action from the Bag, the evolution scene from a confirmed evolution) opens **on top** of the popup it came from; the one below is kept as it was, hidden, and comes back, with the focus on the control that opened the sub-flow, when the top one closes.
- **Closing.** The close button, Esc, or a click or tap on the dimmed backdrop closes the top popup; closing the last returns to the live park view and the selection is kept. Closing never commits or cancels anything permanent: every change is made by a button inside a popup. The rule for the backdrop is one flag per popup in the `POPUPS` registry, `dismissOutside`: true for every working popup (the release confirmation, the Bag confirmations and the Pokédex included: closing them keeps and spends nothing); **false for the report, the welcome-back summary and the evolution scene**, which close with their own buttons (the report and the summary also with Esc and their close button; the report stays reachable in Expedition until dismissed). The evolution scene has no close button and Esc skips it. The catch scene and the walk's pause menu belong to the walk and are not popups; they sit above everything and ignore outside clicks.
- **Scene, bar and walk.** A click on a resident in the scene opens its profile popup. While any popup is open the scene and the bar are `inert` (the backdrop covers them, so one outside click closes the popup and a second press uses the bar). During an expedition every popup is closed and the bar is hidden: the real-time walk takes the screen (its own HUD has the pause button), and the report opens as a popup when it ends.
- **Layers** (low to high): scene and bar, walk, popups, the walk's own screens (catch scene, pause menu), toast.
- **Accessibility.** Each popup is `role="dialog"` with `aria-modal` and a labelled title; Tab and Shift+Tab stay inside the live popup; Esc closes the innermost layer; Left/Right/Home/End move along the bar (and along the Bag's tabs); focus returns to the pressed button on close and focus rings are always visible. Controls are at least 44 px; titles and buttons use the pixel font, text the readable sans. With reduced motion popups appear and disappear at once (otherwise a short fade and slide); the Pokédex grid never animates. The grid is keyboard accessible (one tab stop; arrows, Home, End and Page keys move between cells, Enter opens an entry).
- **Testing.** `node --test tests/*.test.cjs` (the DOM tests need jsdom: `JSDOM_PATH` or `/tmp/parkdom/node_modules`; they skip without it); with real mouse clicks in headless Chrome: `CHROME_PATH=<chrome> NODE_PATH=<folder with puppeteer-core> node tools/smoke_park.js` (starter pick, every bar launcher, the Park popup's chips and unlock flow, Storage (store, keep, send to a park, release), the Bag (tabs, medicine and conversion with previews), an expedition from the merged popup and its retreat, and the **park size** (an expansion bought through Preview and Confirm, pan, zoom and the camera kept across a walk) with the frame time; fails on any console error; run it at 1280x860 and at `SMOKE_VIEWPORT=390x844`).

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
| **Breeding grind**            | Perfect-trait chasing can undermine the cozy fantasy.                    | Keep one light inherited trait and cap repetitive optimization rewards.                                   |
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
| **Social layer**         | Shareable park snapshot and trainer card before visits, trade, or multiplayer.                                                                                          |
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

**APPENDIX**

## 17. Multiple Parks (Biomes, Limits, Upkeep)

A player can run **several parks at once** (at most **4**). Each park is its own place with its own biome, limits and map; coins, supplies, the Bag, the Storage, reputation and the expedition team stay shared. The Park popup is their single home (a chip per park, *+ New park*). This extends sections 3, 8 and 12 and is implemented in `js/park/biomes.js`, `economy.js`, `habitats.js`, `park.js` and `js/ui/park-ui.js`.

### 17.1 What is per park and what is shared

| **Per park**                                                             | **Shared by all parks**                              |
| ------------------------------------------------------------------------ | ---------------------------------------------------- |
| Biome, player-editable name, unlock time, map seed                       | Coins, Research Points, Poké Balls, the Bag's supplies and materials |
| Main habitat (cleanliness, fence), extra habitat zones, buildings        | Berries (the larder is shared; food is per resident) |
| Size (expansion step), resident capacity, land slots, duty slots, guest limit | Reputation and rank                                  |
| Upkeep state (paid or overdue), local weather, expedition region         | Expedition team, expedition in progress and history  |
| Residents: each Pokémon belongs to **exactly one** park and can be moved | Pokédex discoveries, clues and statistics, **the Storage** (its Pokémon live in no park) |

### 17.2 Unlock rules: rank and coins

The n-th park needs reputation **rank n** (section 8.3) and a **one-time coin fee**. Each shortfall is explained in the "Open a new park" message; biomes that are taken or not yet open are listed with the reason they cannot be chosen.

| **Park** | **Rank needed**           | **Reputation** | **Fee**     |
| -------- | ------------------------- | -------------- | ----------- |
| 1        | 1. Small Sanctuary        | 0              | start       |
| 2        | 2. Community Park         | 10             | 200 coins   |
| 3        | 3. Regional Reserve       | 25             | 500 coins   |
| 4        | 4. National Research Park | 45             | 1,000 coins |

The maximum is `MAX_PARKS = 4` (in `economy.js`). A biome can be owned once. Reputation is earned simply and visibly: **+1** per new resident, **+2** per Pokémon won on an expedition, **+1** per completed expedition, and **+0.03** per park day for every Thriving park (health 75+).

### 17.3 Limits of a park

1. **Resident capacity** - size units (Machop takes 2); it grows with the park's size (3.6). New arrivals and moves are only accepted while there is room; residents already living there are never removed if capacity later drops (they only add crowding, which lowers comfort and safety).
2. **Building and habitat slots (land size)** - the main habitat takes 1 slot, every extra habitat zone and every building takes 1 more. Which zones a biome allows is data (a Meadow can add Forest or Lake zones). More land slots come with size (3.6). The three MVP buildings are the Welcome Center (+2 coins a day), Berry Garden (+1 berry a day) and Care Center (+0.5 stamina a day), one of each per park.
3. **Species rules** - a species is **at home** (a preferred habitat is in the park), **at ease** (one of its types likes the biome) or **out of place**. Out-of-place species ("guests") lower comfort and the biome only lets a limited number of them _move in_. Pokémon the player already owns are always cared for, even when they are out of place.
4. **Daily upkeep** - coins and berries per park day (30 s), see 17.5.

### 17.4 The six biomes

Meadow, Forest, Lake and Cave are fully playable. Power Garden and Cold Reserve are defined as data (`enabled: false`) and can be switched on later.

| **Biome** (size 0) | **Space (+fence)** | **Land** | **Duty** | **Guests** | **Upkeep a day**       | **Expedition region** |
| ---------------- | ------------------ | -------- | -------- | ---------- | ---------------------- | --------------------- |
| **Meadow**       | 10 (+4)            | 4        | 3        | 4          | 1 coin                 | Meadow Trail          |
| **Forest**       | 12 (+4)            | 5        | 3        | 3          | 2 coins + 0.5 berries  | Whispering Woods      |
| **Lake**         | 8 (+4)             | 4        | 2        | 2          | 2 coins + 0.5 berries  | Lakeside Run          |
| **Cave**         | 8 (+3)             | 4        | 2        | 2          | 3 coins + 0.75 berries | Echo Tunnels          |
| **Power Garden** | 8 (+4)             | 5        | 3        | 2          | 3 coins + 0.5 berries  | later                 |
| **Cold Reserve** | 8 (+4)             | 4        | 2        | 2          | 4 coins + 0.75 berries | later                 |

The biome also decides:

- **Map look** - an existing `G.Tiles` palette (Shady Forest, Emerald Jungle, Sea Grotto, Crystal Cave...) and a generated, bounded map (24x16 at size 0, up to 44x28 with the expansions of 3.6): water body, trees, rocks, and pillars in caves. The park's map seed makes every park look different but always the same. Only sites reachable from the gate are used, so nobody gets stuck.
- **Who thrives** - preferred habitat match gives a comfort bonus, an out-of-place species a penalty. The park detail panel explains each resident ("Pikachu prefers the Meadow / Forest; the Cave is out of place for it").
- **Local weather** - three weighted states per biome, picked from the park seed and a 10-minute time slot (so a reload never changes it). Each has a comfort effect and a small catch-odds effect (for example Rain at the Lake: +3 comfort, +4% catch odds).
- **Expedition region** - the map's look, its wild Pokemon and its hazards come from the park's region, never from another one (Echo Tunnels: a cave map, lava edges, ore and a Crystal Cavern, with about 70 wild species drawn per trip from the Cave pool: Zubat, Geodude, Diglett, Machop and Onix are the common ones, see 9.1). The old four-to-six species list of each region (`Biomes.REGIONS[].pool`) only plays for an expedition saved before the trails (an older record has no `wild`).

### 17.5 Upkeep and time away (never punishing)

- Each park day every park pays its upkeep from the shared coins and berries, after earning its own visitor income. A park with nobody living in it has no visitors, so it earns nothing.
- **Overdue upkeep only softens bonuses**: visitors tip half and comfort drops by 3 per overdue day (up to 15). It clears the moment the upkeep is paid again. It never harms, removes or releases a Pokémon.
- **Offline time only pauses or softens**: after being away, at most 6 park days are applied (`MAX_CATCHUP`). A park that cannot afford its upkeep during that catch-up simply **pauses** for the day: no income, no overdue mark. Resting is free, so tired residents recover.
- On return a **"Welcome back" summary** lists what changed (coins, berries, reputation, upkeep paid) and says that nothing was lost.

### 17.6 Moving residents and expeditions

- **Moving a resident** (and sending a stored Pokémon to a park) costs 2 stamina, or 8 coins when it is too tired to walk. The destination's space and species rules are checked first, with clear messages ("Cave Park is full (8/8 space used...)", "...already hosts 2 guests that do not belong in the Cave (limit 2)"). A move stops the park job and removes the resident from the expedition team; it arrives at the destination's gate.
- **Expeditions** start from the park being viewed; the whole team must live there. The region follows the biome. The seed, the park, the region and the weather of the day are stored with the expedition, and so is the walk itself (5.6.15), so reloading cannot re-roll anything and resumes where you were.
- **Returned Pokémon** move into the park the expedition left from when capacity and species rules allow it. Otherwise they **wait for a home** (never lost): the player picks another park (each option shows why it is available or not), keeps it waiting, or sends it to **Storage** (a release happens only from there, 8.1). A new expedition cannot leave while someone is waiting.

### 17.7 Save data

Saved in the `park` section as `parks: [ { id, biome, name, unlocked, seed, size, habitats, buildings, upkeep, decor, removedBase, dseq } ]`, `residents[].park`, `pending: []`, `box: []` (the Storage), `boxBuys`, `supplies`, `mats` and `expedition.park`. Park save **version 11** (2: parks, 3: evolution, 4: the real-time expedition record, 5: ball tiers, 6: released log and conservation counters, 7: the Pokédex records, 8: the edit mode's decoration, 9: the Storage and the Bag's stock, 10: the park size, 11: the wild trail of an expedition). Version 1 (a single Meadow park) is wrapped into `parks[0]` on load without losing anything; the revision goes up so the migrated copy wins a merge. On load the save is repaired: unknown or repeated biomes, duplicate ids, more than 4 parks, negative values, over-used land, and over-capacity (extra Pokémon move to another park with room or wait; none is deleted). Park names are sanitized. Version 3 adds the evolution fields (see 6.3). Version 4 replaces the expedition record (see 5.6.15); an expedition of the five-node version that is still in progress is wrapped up as a safe return on load. Version 5 turns `balls` from one number into `{ poke, great, ultra, master }` (the old count becomes the Poké Balls; every count is capped per tier on load) and adds `ko: { dex: n }`, the knock outs per species; the expedition record gains `pack.tiers`, `ballsUsed` and the knock out payments in `loot`. Version 8 adds the edit mode's per-park `decor`, `removedBase` and `dseq` (see 3.5); an older park has none and looks the same until the player edits. Version 9 adds `box` and `boxBuys` (see 8.1, Storage) and `supplies` and `mats` (the Bag), and `pack.supplies` in the expedition record: an older save gets an empty box, no purchases and no stock, its revision goes up once, and the repair on load keeps ids unique across residents, waiting newcomers and the box, caps the box and the counts, and never deletes a Pokémon that can be kept. Version 10 adds each park's `size` (see 3.6): an older park is size 0, exactly the park it was, and its revision goes up once; a step the biome does not have, a negative or a non-numeric one is cleaned, and the decoration is validated against the bounds of the step the park owns. Version 11 adds `wild` to the expedition record (the trip's wild Pokémon, chosen at departure, see 9.1): an expedition saved before it has none and plays with its region's old list, the revision goes up once, and a stored trail is cleaned on load (unknown, legendary or invalid species, temperaments, tiers and weights are dropped; a trail left with fewer than three species is discarded).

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
| **Parks & time** | add or remove a park of **any biome**, including the closed Power Garden and Cold Reserve (a clearly marked test override); size 0-7, rename, fence, cleanliness, buildings, upkeep paid / unpaid, regenerate the map with a seed; weather override (any id, per park or all), next 10-minute slot; clock hour, day / dusk / night / full moon, +1 day; fast-forward N park days with the offline cap or as online ticks. |
| **Pokémon** | searchable picker of every species, then create a resident, a stored Pokémon or a waiting newcomer with level, friendship, stamina, personality, role, gender, fate; bulk presets (starter trio, one of every type, a roster of 30); edit, remove, heal all; grant or clear achievements and counters. |
| **Evolution** | per resident: every edge with each condition met / missing and why; **Make ready** (sets exactly the missing level, friendship, items, habitat, achievements, time and weather), **Evolve now** (opens the real confirm screen); **Run all edges**: builds each edge of the data in a scratch copy, evolves it through the real rule, and lists the failures. |
| **Expedition** | start from any park and region (closed biomes too) with a seed, weather, **hour** (the park clock hour that picks the trip's wild Pokémon), team (picked or three auto test residents with chosen roles), balls and supplies; live toggles: reveal the map, infinite energy, no hazard damage, free abilities, speed x0.5-x4, **debug overlay** (tile grid, reachability, spawn areas, wild AI cones and states, seed and ids, FPS); teleport to the gates, a camp, the landmark, the injured Pokémon, a site, an obstacle or a wild Pokémon; open every obstacle; spawn a landmark or an injured Pokémon; force an encounter with a species and temperament (the real catch scene); finish as returned / retreated / exhausted; **Wild pools** (read-only): the pool of the chosen park for a rank, weather, hour and seed, each species with its tier, weight, rank gate and condition, which ones the context lets through and the trail the seed would give. |
| **Catch lab** | any species, level, temperament, HP %, trust and balls: the odds with every factor per ball tier, **simulate 1000 throws** per tier with the real throw rule and a seeded RNG, and the real catch scene in a popup. |
| **Tools** | fill the box, buy Storage expansions, fill / zero the Bag, rank 5 for the decoration budget, every park to its maximum size, jump into edit mode, import up to 300 decoration objects (checked by the edit rules), the **performance meter** (FPS and frame time p50 / p95 over 5 s). |
| **Save** | version, `rev`, size in bytes, a searchable tree, **Validate** (the real `sanitize` over a copy: what it would repair), **migration test** on old-version fixtures or pasted JSON, export / import, copy of the real park, reset. |
| **Scenarios** | Fresh start, Mid game, Late game, Evolution lab, Expedition test, Edit mode stress, Empty box and full waiting list, Almost out of balls, Tampered save (the load lists what sanitize repaired); and the owner's own named scenarios. |

### 18.4 The closed biomes, and the optional explore hooks

Power Garden and Cold Reserve stay closed in the game. The sandbox can open them for tests, with fallbacks the game data lacks: size rows (the Meadow's), a test region with its own wild list each, and a copy of the Meadow as the walk's biome entry; their hand-made walk art and balance are not provided (listed in the PARKS tab). `G.Explore.start({ ..., debug })` takes an optional object (`reveal`, `infinite`, `noHazards`, `freeAbilities`, `speed`, and the drawing hooks `world` / `screen`), kept on `session.debug` and never serialized; without it nothing changes (a test runs the same seed with and without and compares the whole saved run).

### 18.5 Release safety

`tools/build_park.js` removes the block between `<!-- dev:begin -->` and `<!-- dev:end -->` of `dev-park.html` (exactly one is required), refuses a dev file listed outside it, and refuses a page or bundle that mentions `G.ParkDev`. `tests/park-dev-build.test.cjs` builds a temporary copy of the repository and asserts that `park.html` and the bundle contain no dev code and no `G.ParkDev`.

### 18.6 How to add a scenario, a preset or an action

- **Scenario:** one row in `SCENARIOS` of `js/park/dev-data.js` (`spec` fields: `rank`, `res`, `balls`, `supplies`, `mats`, `items`, `parks`, `roster`, `box`, `pending`, `boxBuys`, `custom`); a `custom` name points to a small builder in `CUSTOM` of `js/park/dev.js`. The tests load every row and check that the save is valid.
- **Pokémon preset:** a row in `MON_PRESETS` (a dex list or a generator name). **Old-save fixture:** `FIXTURES` plus a case in `inspect.fixture`.
- **Action:** a function in the matching group of `G.ParkDev` (`js/park/dev.js`, `dev-lab.js`), a button with `data-dv="name"` in its tab of `js/ui/park-dev-ui.js`, a handler of that name in `ACT`, and a test.
- Run it with `node --test tests/park-dev*.test.cjs` and `SMOKE_DEV=1 node tools/smoke_park.js` (see the header of the script).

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
