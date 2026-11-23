# GDD — PokéSurvivor · Mystery Dungeon

> A living design document. It reflects the **current** state of the game; at the end there is
> a dated decision log.

## 1. Concept

- **Platform:** browser. It opens with a double-click on `index.html`, no server.
- **Genre:** bullet-heaven / horde survival + **roguelike** + **character gacha**.
- **References:** Survivor.io, Megabonk, Vampire Survivors.
- **Look:** **Pokémon Mystery Dungeon** (PMD sprites, blue dialogue
  boxes, pixel-art icons, village music).
- **The player is a Pokémon.** There are **967 Pokémon** from all 9 generations.
- **Everything is local:** sprites, data, font, music, and save. The game makes
  no requests to the internet.

## 2. Screen flow

```
Log in / Create account / Guest
        │
        ├─ (first time) Personality quiz ─> Assigned partner
        │                                    ├─ Let's go together!
        │                                    └─ Choose another (29 starters)
        ▼
Main menu  (the world in the background, with wild Pokémon walking around)
   ├─ Play       → run → summary (+ PokéCoins, shinies obtained) → menu
   ├─ Pokémon    → collection by region, choose partner (normal or shiny)
   ├─ Upgrades   → permanent upgrades
   ├─ Gacha      → 9 banners, one per region
   ├─ Friends    → add by nickname, online, invite → Room (up to 4) → group run
   └─ Ranking    → time survived: Solo / Group × day, week, month, year, all-time
```

### 2.3 Cooperative multiplayer (up to 4)

- **Friends by nickname.** Name-and-password accounts use their name; Google
  accounts choose a unique nickname (their real name is never shown).
- **Room:** the person who invites is the host; online friends receive the
  invitation in the menu. The host starts the run for everyone.
- **Connection:** direct between browsers (WebRTC, a star with the host);
  if the network does not allow it, through the Realtime Database (slower, but it works).
- **Who is in charge:** the host runs enemies, objects, experience, and the clock;
  each player runs their own Pokémon (position, health, attacks). Hits on enemies are
  sent to the host; teammates' attacks are seen as "ghosts".
- **Shared experience**; on level-up each player picks their card and the
  game **does not continue until everyone has chosen**.
- **Downed:** you stay on the ground; a teammate beside you for 3 s picks you up at
  half health. It ends when everyone is down.
- **Arrows** at the edge of the screen toward teammates who are off screen
  (name and meters; red if they are down).
- Difficulty: ×(1 + 0.75·(n−1)) enemies and ×(1 + 0.3·(n−1)) health; the
  team's experience is divided by (1 + 0.6·(n−1)).
- Pause does not stop the game; if the host leaves, the run ends for everyone.

### 2.4 Ranking

- Time survived. **Solo / Group** tabs; periods **daily, weekly,
  monthly, yearly, and all-time** (Spain time); **everyone or friends only**;
  **filter by Pokémon**; your rank at the bottom even if you are not in the top 50.
- One entry per player (or team) and board, only if it improves. In a group the
  whole team appears on the same row (the host submits it).
- Basic anti-cheat: at the start the server time is recorded and the rules
  do not accept a time greater than the real time elapsed.

### 2.1 Accounts

- Sign in, create an account, or **play as a guest** (nothing is saved).
- Temporary, in `localStorage` behind `js/core/db.js`. Passwords with salt +
  SHA-256, but it is local: it is not real security.
- The session is remembered when the game is reopened.

### 2.2 Personality quiz

- 8 Mystery Dungeon style questions; each answer adds trait points.
- The dominant trait picks the partner from the **29 starters**: starters from
  all 9 generations + Psyduck + Slowpoke. You can reject it and choose another.

## 3. Combat

- The Pokémon **attacks on its own** with the **active move** (1 of up to 4).
- You change the active one with `1`–`4` or `Q`/`E`. Move: `WASD` / arrows. Pause: `Esc`.
- Each attack plays the matching **PMD animation**: `Attack`, `Shoot`, or `Charge`.
- **Targeting:** whatever is touching you > the boss if it is in range > the nearest
  enemy > (with no enemies) the nearest rock or chest.
- **52 moves** in 7 families (projectile, melee, beam, orbs,
  nova, aura, buff), 5 levels each. They cover all **18 types**.
- Each Pokémon's pool comes from its types plus the shared normal pool.
- Buffs do no damage: you go in, stack them, and switch back to an attack.
  More than 2 are never offered.
- On level-up: **1 of 3 cards**.

## 4. World

An open, infinite arena, generated with deterministic noise and painted in pixel art
from code (16 px per tile, ×2).

| Element              | Effect                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Rock formations      | Block anyone walking and projectiles                                                                                        |
| Water                | Slows (×0.6 player, ×0.55 enemies)                                                                                          |
| Lava (volcano biome) | Burns whoever steps on it — you can lure enemies onto it                                                                    |
| Trees / crystals     | Block; they give cover against enemy shots                                                                                  |
| Rocks                | Break; they drop XP, coins, or berries                                                                                      |
| Chests               | Break; a good coin haul                                                                                                     |
| Tall grass           | Cut by any attack; sometimes drops something                                                                                |
| **Power altar**      | On touch, 25 s of Fury (damage ×2), Bolt (+45% speed), Magnet (×4), or Haste (−40% cooldown); then it goes dark             |
| **Spring**           | Heals while you stand on it; it runs dry and refills on its own in ~45 s                                                    |
| **Locked chest**     | Stay beside it for 3.5 s (even while being attacked): coins, 1–3 tickets (15% a ×10), and enough experience to gain a level |
| **Traps**            | Poison, sticky (slows you), or explosive; they trigger when stepped on, including by enemies                                |
| **Rift**             | Rare (every 30 s, 14% from minute 1:15; lasts 45 s). It takes you to a legendary's arena                                    |

- **Flying, Ghost, and bosses** ignore terrain.
- **3 biomes** that rotate every 4 minutes, each with its own music:
  Shady Forest, Crystal Cave, Ash Volcano. The change is a **fade**
  of 2.6 s between the old palette and the new one (ground and objects).
- **Rift → arena:** a closed round zone in the _Distortion Rift_ biome,
  against a **legendary** (2 min). Win: an extra ×10 ticket, 3 tickets, and
  coins, and you return where you were. Lose (everyone down or time runs out):
  you return with no reward at 30% health. Meanwhile, the map's enemies wait.

### 4.0 Rift arenas (one per type)

The legendary waits in the arena of **one of its two types, at random**. Each
arena has its own palette, decoration, terrain, and weather, and plays its own
theme ("rift"). The legendary collides with walls and columns the way you do and cannot
leave the circle.

| Type     | Arena            | Terrain                    | Weather |
| -------- | ---------------- | -------------------------- | ------- |
| Normal   | Eternal Meadow   | columns                    | —       |
| Fire     | Igneous Volcano  | lava rivers (burns)        | sun     |
| Water    | Sea Grotto       | pools (slow)               | rain    |
| Grass    | Emerald Jungle   | swamp (slows a lot), trees | —       |
| Electric | Volt Plant       | pools with a discharge     | rain    |
| Ice      | Eternal Glacier  | ice plates (you slide)     | snow    |
| Fighting | Ancient Dojo     | many columns               | —       |
| Poison   | Toxic Swamp      | poison pools               | —       |
| Ground   | Red Desert       | quicksand                  | sand    |
| Flying   | Sky Peak         | cloud-trees                | —       |
| Psychic  | Mind Temple      | pink crystals, columns     | —       |
| Bug      | Hive Forest      | swamp, lots of grass       | —       |
| Rock     | Ancient Quarry   | many columns and rocks     | sand    |
| Ghost    | Gloomy Graveyard | dead trees                 | fog     |
| Dragon   | Dragon Sanctuary | draconic flames (burn)     | —       |
| Dark     | Dark Alley       | columns                    | —       |
| Steel    | Steel Fortress   | many columns               | —       |
| Fairy    | Enchanted Forest | pink trees, fountains      | —       |

Terrain immunities: Fire to lava, Poison/Steel to poison,
Electric/Ground to the discharge, Ice to ice. The legendary does not suffer its own arena.

### 4.1 Weather (rare event)

From minute 2, every minute there is an 18% chance that weather arrives (~1 minute):

| Weather        | Effect                                                                         |
| -------------- | ------------------------------------------------------------------------------ |
| Harsh sunlight | Fire ×1.5 · Water ×0.5                                                         |
| Rain           | Water ×1.5 · Electric ×1.2 · Fire ×0.5                                         |
| Sandstorm      | Rock, Ground, and Steel ×1.3; the rest lose 1.2% health every 2 s (never a KO) |
| Hail           | Ice ×1.5; the rest lose health the same way and move 10% slower                |
| Fog            | Ghost, Fairy, and Psychic ×1.3; the vignette closes in a little                |

It affects everyone (you and the enemies). Each biome prefers some weather. The visuals
are soft: a light tint and a few pixel particles. In a group the host decides it.

### 4.2 Type chart (softened)

The one from the games, but ×1.6 / ×0.6 / ×0.3 instead of ×2 / ×0.5 / ×0 (with a
single active attack, a total immunity would leave some enemies impossible). Two
types multiply, capped at ×0.3–×2.4. Your attacks use the move's type;
enemies use their primary type (or their shot's type). The number is
yellow when it is super effective; grey when it is not (no text, so the screen stays uncluttered).

## 5. Enemies

- **From every generation.** 6 brackets by total base stats; each run
  draws a cast of 7 Pokémon per bracket, so every run is different.
- AI by types: chase, telegraphed charge (`Charge` → `Attack`),
  ranged shot, or tank.
- **5 bosses** (min. 3, 6, 9, 12, 15): strong **non-legendary** Pokémon
  (pseudo-legendaries, Slaking...) at random, each stronger than the last; each drops
  a **×10 ticket**. Legendaries only appear in rifts. During a boss fight waves drop to 25%, there are
  no swarms, and the boss theme plays.
- Swarms about every 45 s. Cap of **280** enemies at once; once the cap is hit, the
  ones that keep spawning are elites (×1.6 health and experience, ×1.25 damage).
- **Pathfinding:** a distance field (BFS) around each player; those who
  walk go around rocks, walls, and dangerous pools. Only those that **float in their sprite**
  fly over them (`hv` in sprites-meta, tools/hover_flags.py):
  Rowlet or Pidgey walk even though they are Flying; Gastly or Zubat float.

### 5.1 Personalities

In each run, every enemy bracket brings at least 2 with a personality (1 in the
first, so you learn gradually). "Warned" attacks are visible on the ground first.

| Personality | Who                                       | What they do                               |
| ----------- | ----------------------------------------- | ------------------------------------------ |
| Healer      | Chansey, Blissey, Audino, Clefairy...     | Heals 15% of those around them every 3.5 s |
| Shield      | Shuckle, Bronzong, Mr. Mime, Bastiodon... | A shield of 35% health on 6 allies         |
| Summoner    | Nidoqueen, Vespiquen, Golbat, Gyarados... | Calls 2 of their pack (Nidoran, Combee...) |
| Kamikaze    | Voltorb, Electrode, Koffing, Geodude...   | Closes in and explodes (1 s warning)       |
| Beam        | Electric, Psychic, Dragon, Ice (some)     | A beam with a warning stripe               |
| Zones       | Fire, Ground, Poison (some)               | Circles under your feet that explode       |
| Fan         | Water, Grass, Bug, Fairy (some)           | 3 shots in a fan (5 later on)              |
| Leaper      | Fighting, Ground, Normal, Rock (some)     | Jumps and lands where you were             |

## 6. Shinies

- **Wild:** each enemy has a **1/4096** chance to be shiny (bosses too).
  It sparkles, has double health, gives ×5 experience, does not disappear when you
  walk away, and an arrow at the edge of the screen shows where it is.
  **If you defeat it, you keep it** (and the normal form if you did not have it). If you
  already had that shiny, +300 coins.
- **Gacha:** 1 in every 100 pulls is shiny. A duplicate shiny = triple coins.
- **Collection:** on the card of a Pokémon whose shiny you own there is a
  **Normal / Shiny** selector; you choose your partner in whichever form you want.
- 958 of the 967 Pokémon have a real shiny sprite from SpriteCollab.

## 7. Progression

### 7.1 PokéCoins

At the end of a run: `time/5 + defeated/4 + 80 per boss + coins picked up`,
multiplied by the Fortune upgrade. New account: 500 as a gift.

Coins are for **upgrades**; the gacha uses tickets.

### 7.2 Permanent upgrades — per Pokémon

Vitality, Strength, Stride, Reflexes, Armor, Synthesis, Magnet, Wisdom, Fortune,
and **Repertoire (start with 2 moves)**. Each Pokémon has its own and
they only count when you play as that Pokémon (the Upgrades screen is where you pick which).
The ones bought when they belonged to the account moved to the partner of that time.

### 7.2a Equippable items (one per run)

Leftovers, Choice Scarf, Quick Claw, Focus Band, Shell Bell, Amulet
Coin, Lucky Egg, Life Orb, Choice Specs, Rocky Helmet, and Assault
Vest. Dropped by **every boss**, locked chests (50%), and sometimes
normal chests (8%). If you already carry one, you choose (solo, the game pauses).

### 7.2c Move evolution

A move at max level evolves if in that run you have taken its condition
upgrade (Ember + Power → Flamethrower, Bubble + Sprint → Surf...): a
**gold card** appears (always, if it is ready). All 47 attack moves evolve.

### 7.2d Missions, achievements, and profile

- **3 daily + 2 weekly** (reward in tickets and coins); one daily can be
  rerolled each day. The same missions on any computer (seeded by account).
- **Achievements** with a medal (bronze, silver, gold), a reward, and sometimes a **title**;
  one for each **legendary** defeated in a rift.
- **Public profile** (from the ranking or the friends list): 3 favorites,
  title, best records, and the 8 best medals.

### 7.2b Gacha tickets

- **Ticket** (×1): each defeated Pokémon has a 1/400 chance to drop one; locked chests
  give 1–3.
- **×10 ticket**: bosses, the rift legendary (2), and sometimes
  locked chests.
- In a group, tickets belong to the team: everyone gets the ones that are picked up.

### 7.3 Gacha — one banner per region

Kanto, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar, and Paldea, each with
**its Pokémon, its 3 featured ones, and its own pity**.

| Rarity    | Prob.             | Duplicate returns |
| --------- | ----------------- | ----------------- |
| Common    | 45%               | 15                |
| Uncommon  | 30%               | 30                |
| Rare      | 17%               | 60                |
| Epic      | 6.5%              | 120               |
| Legendary | 1.5%              | 300               |
| _Shiny_   | _1% (any rarity)_ | _×3_              |

- ×1 pull: 1 ticket · ×10: **10 normal tickets or 1 ×10 ticket** (two buttons,
  you choose what to pay with), with **at least one
  Epic** guaranteed. Duplicates still give coins.
- **Animation: pixel-art slot machine** (lever, 3 reels, bulbs). The
  symbols are the rarity: Poké, Great, Ultra, Luxury, and Master Ball
  (Legendary) and the red star (shiny); with Epic or better the last reel
  holds. The ×10 is 10 quick pulls that fall into the tray. Click = speed up.
- **Pity:** at 70 pulls without a Legendary on a banner, the next one is.
- Some regions have almost empty rarities (Galar only has 4 Uncommons);
  if a rarity has no Pokémon on that banner, the nearest one comes out.

## 8. Music and sound

Composed for the game and played by a Web Audio synth (flute, marimba,
plucked guitar, bass, pad, lead, and drums, with reverb). Zero files.

| Theme   | Where         | Style                                          |
| ------- | ------------- | ---------------------------------------------- |
| Village | Menus         | F major, 100 bpm with swing, flute and marimba |
| Forest  | Run (forest)  | Adventurous D minor, 122 bpm                   |
| Cave    | Run (cave)    | Mysterious A minor, 92 bpm, little bells       |
| Volcano | Run (volcano) | Tense E Phrygian, 132 bpm                      |
| Boss    | Boss fight    | Intense E minor, 150 bpm                       |

- Effects for buttons, each attack family (pitched by type),
  hits, falls, experience (the pitch rises in a streak), coins, level-up, boss,
  shiny, breaks, gacha (drop, shakes, burst by rarity).
- Music and effects volume and a mute button on the top bar and in
  pause; remembered in the browser.
- Measured: the 5 themes side by side (RMS 0.075–0.09), no clipping even with boss + combat.

## 9. Interface

- **No emoji.** Pixel-art icons drawn in code (`js/ui/icons.js`):
  each move carries its **type emblem** (18) + a **family badge**;
  plus heart, glove, boot, clock, shield, sprout, magnet, book,
  coin, cards, berry, bomb, star, shiny sparkle, crown, Poké Ball…
- Always at integer multiples of their resolution, so the pixels stay sharp.

## 10. Technical

- Vanilla HTML + CSS + JavaScript on Canvas 2D. No build step, no dependencies.
- **Sprites:** [SpriteCollab](https://github.com/PMDCollab/SpriteCollab), 967
  Pokémon × 7 animations × 8 directions, normal and shiny, in `assets/pokemon/`
  (76 MB, lossless palette PNG). **CC BY-NC 4.0: non-commercial use and
  attribution** (114 artists in `CREDITS.md`).
- **Data:** stats and names downloaded **once** from PokeAPI.
- **Font:** Pixelify Sans (OFL).
- Generated files are rebuilt with the scripts in `tools/`.

## 11. Still to do

- [ ] Type effectiveness in damage
- [ ] Original graphics for projectiles (they are colored orbs for now)
- [ ] Moves unique to each Pokémon (for now they come from their types)
- [ ] Touch controls / gamepad
- [ ] 59 Pokémon with no sprite in SpriteCollab (mostly gen 5, 8, and 9)

---

## Decision log

**2026-10-07 · first version**

- Vanilla stack + Canvas. 1 active move, switched with 1–4. Combat first.

**2026-10-07 · second version**

- Everything local: the runtime API is gone.
- Mystery Dungeon sprites (SpriteCollab) with attack animations.
- Tiles painted in code (PMD's only exist by ripping the ROM).
- Map: **open arena with obstacles** (not PMD's strict rooms and corridors).
- Save: `localStorage` behind a single data layer.

**2026-10-07 · third version**

- **Every generation** (966 with a sprite). Gacha: **one banner per region**.
- **Shinies:** 1/4096 wild, 1/100 in the gacha; the partner is chosen as normal
  or shiny from the collection.
- **Music composed in code** (Nintendo's cannot be used) + effects.
- **Emoji out**: original pixel-art icons.

**2026-10-07 · combat fix**

- Bug: projectiles spawned at the Pokémon's edge and advanced up to 8 units
  per frame, so **enemies stuck to the player were immune** to every
  projectile move (in a survivor, there is almost always one stuck to you).
  They now spawn at the center and collision is swept (the whole frame segment).
  In the 10 min simulation that went from 0 to 1 boss defeated per run.
- Demo videos in `videos/` (boss, wild shiny, shiny in the gacha).

**2026-10-07 · effects and visual polish**

- **Attacks with pixel-art sprites** (`js/entities/vfx.js`): 23 shapes (flame,
  drop, bubble, leaf, bolt, crystal, rock, mud, stinger, star, wind,
  web, wave, crescent, sound, impact, slash, jaws, arrow,
  sphere, shadow ball, heart...) painted with each type's palette and with
  an outline like the PMD sprites. Beams as streams (flames, water, electric
  zigzag, crystals), hits as a pixel crescent with extras (jaws,
  slash, impact, leaves/feathers), auras and buffs with particles of the
  type, trails (embers, drops, poison bubbles, dust...). Enemy shots
  use the enemy's type and carry a red ring on the ground.
- **The same pixel size across the whole interface** (×2): large legendaries
  looked like another style because they were drawn at ×1. Bosses, in multiples of 0.5.
- **Shiny:** a pixel-art gem as the mark, and animated pixel sparkles.
- **Menu partner:** a dark frame with a border in its type color.
- **Targeting:** ranged attacks prioritize the boss; melee,
  whatever is stuck to you.

**2026-10-07 · database and publishing**

- **Firebase** (Authentication + Firestore): accounts with name + password or
  Google; the save follows you to any computer. A local copy to play
  offline, a live listen for other computers, and a **merge** when
  syncing (collections combined, maximums for upgrades/stats, coins and
  partner from the most recent version). Rules: each player only accesses
  `saves/{their uid}`. Old local accounts are uploaded when you sign in with the
  same name and password. Tested with the official emulator in two browsers.
- With no configuration, or opened with a double-click, it stays in local mode.
- **Legal and privacy notice** with a contact to take content down and a button
  to delete the account. Open source (MIT) on GitHub (JPTER78).
- Measures that are NOT applied, by request: renaming without "Pokémon" and removing the
  ripped game sprites (the CHUNSOFT ones).

**2026-10-08 · new name**

- The game is now called **PokéSurvivor** (no "Pokémon" in the name, like
  PokéRogue or Showdown). Repository: `pokesurvivor`.
- Firebase: new project **`pokesurvivor-jpter`** (Firestore in eur3, email/
  password and Google on, domains `jpter78.github.io` and `localhost`). The
  projects `pokemon-survivors-jpter` and `asdaad-9e84f` were deleted (30 days
  recoverable in Google Cloud).

**2026-10-09 · mobile and settings**

- **Playable on phone and tablet, in landscape** (in portrait it says "Turn your
  phone" and the run pauses). **Floating joystick**: it appears where you put your
  finger. Attack icons are tapped to switch (on PC, click works too) and
  there is a pause button. When you switch apps, the run pauses on its own.
- The camera guarantees a minimum world height on very wide screens.
- Compact interface on short screens (menu in two columns, small top bar,
  the credits line moves to Settings → About).
- **Settings** (PC and mobile): sound; graphics (Auto/High/Medium/Low quality,
  damage numbers, less shake and flashes, FPS, fullscreen);
  controls (joystick size, keys); account (fixed nickname, cloud, sign
  out, delete); about (version, credits, legal notice, contact).
- **Automatic quality**: it lowers effects if the game runs under 45 FPS.
- **Installable as an app** (PWA: icon, fullscreen, opens offline).
- Fixes: the extra orb on orbit moves when they are upgraded; sound
  that would not start on mobile; summoners respect the enemy cap;
  a clear notice if a game file fails to load.

**2026-10-09 · spend as little Firebase as possible (free plan)**

- **Ranking with a summary**: one `lbs/{board}` document with the top 50 per
  board (1 read per tab instead of ~52) and a 10 min cache in the
  browser; your own records are remembered so it does not read before writing.
  The Pokémon filter stays **only on the all-time board** (half the writes).
- **Approximate "online"** through Firestore (`pres/`, heartbeat every 10 min, read
  when opening Friends or the room) and **invitations through Firestore** (`inv/`). The
  Realtime Database only connects inside a room: the free plan's cap of 100
  connections no longer limits ordinary players.
- **Cloud save** at most every 30 s (and on close), with no live listen on
  your own document; public profile at most every 10 min.
- Measured in the emulator: viewing the whole ranking twice went from 1,275 to 20
  reads; finishing a run from 12 to 3.
- Fewer Pokémon on screen but stronger (×0.45 quantity, ×2.1 health,
  ×1.35 damage, ×2.6 experience) and no "Super effective!" text.

**2026-10-08 · multiplayer, friends, and ranking**

- **Co-op up to 4** with a **friends list** (no room codes and no public
  rooms). Shared experience and **cards that wait for everyone**; a downed
  player is **revived** by standing beside them.
- **Direct WebRTC** connection with signaling through the **Realtime Database**
  (new instance `pokesurvivor-jpter-default-rtdb`, europe-west1), and a **relay**
  through that same database if a direct connection is not possible. No own server
  and no paid TURN.
- **Unique nickname** for friends and ranking; Google accounts choose it on
  sign-in (privacy: their real name is not shown).
- **Time-survived ranking**: Solo / Group, daily through all-time, friends,
  by Pokémon, your rank. The group appears whole on one row.
- Privacy notice: in a group the browsers connect directly and
  can see each other's IP (as in a video call).

**2026-10-08 · per-Pokémon upgrades, tickets, rifts, and interactables**

- **Upgrades for each Pokémon** (not for the account); ones already bought move to the
  current partner. Coins are only for upgrades.
- **Gacha with tickets** earned by playing (no starting gift and no converting
  coins): ×1 from normal Pokémon (1/260), ×10 from legendaries (always) and bosses (1 in 3).
- **Casual non-legendary bosses**; legendaries only in **rifts**
  (a separate arena; losing sends you back with no reward). In a group you all travel.
- **Altars, springs, locked chests, and traps**, in original pixel art.
- A **fade** between biomes instead of a hard cut.
- Pokédex: `leg` field (legendary or singular) from PokeAPI.

**2026-10-08 · weather, type chart, and slot machine**

- **Weather** as a rare event (sun, rain, sand, snow, fog), soft visuals.
- **Softened type chart** in both directions.
- Gacha with a **pixel-art slot machine** instead of the Poké Ball.

**2026-10-08 · arenas by type**

- Bug: legendaries (bosses = flying) walked through the arena's rocks and
  could not be shot (Celebi). They now collide and cannot leave the circle.
- 18 rift arenas, one per type, with terrain that matters and its own weather;
  a new music theme for the rift.

**2026-10-08 · more Pokémon icons**

- Shiny: a **red star** with a sparkle (like the shiny mark in the games),
  instead of the gem.
- Rarity: no more stars; each rarity is its **Poké Ball** — Poké (Common),
  Great (Uncommon), Ultra (Rare), Luxury (Epic), and **Master (Legendary)**.

**2026-10-08 · camera, performance, and AI**

- Camera 20% farther out (768 world width instead of 640).
- Performance: the hit flash used `ctx.filter` (×95 more expensive than a
  precomputed white silhouette, which is what is used now); cap of 70 damage
  numbers; internal resolution ×1.5 at most; less work off screen;
  cap of 280 enemies with elites once the cap is hit.
- Enemies go around obstacles; only those that float in their sprite fly.

**2026-10-08 · missions, achievements, items, evolutions, and enemies with personality**

- Missions 3+2, achievements with a reward and a title, public profile (everyone sees it).
- Equippable items, one use per run (chests and bosses).
- Move evolution: max level + condition, gold card.
- Enemies with personality: healers, shields, summoners, and warned
  attacks (beams, zones, kamikazes, fan, leaps). Tuned with an autopilot:
  average survival is similar to before (89 s versus 60 s).

**2026-10-10 · last details before the website**

- Water-type Pokémon are not slowed in water or in the swamp.
- Leveling is half as fast (experience per level ×2).
- Fewer enemies at once (cap 64) but quite a bit tougher. The ones that fall
  behind while you run fade out and respawn ahead, so a tail does not
  form behind you and you cannot just run away. One "runner" per bracket
  (fast and fragile, it goes where you are going to be).
- Bosses and legendaries with 4 warned attacks (stomp, charge or leap, and two
  from range based on their type: a rain of zones, fan beams, a ring, or a fan
  of shots). They alternate between coming after you and fighting from range, and below
  half health they enrage. More health (×1.35) and damage (×1.2).
- Rifts: a big pulsing arrow, with distance and time, and its own notice when
  it opens.
- A "Press to start" screen (the browser will not play sound without a touch) and
  music on the login screen and during the personality questions too.
- 8 new ways to attack with the same graphics: boomerang, chain, mines,
  meteors, turret, dash, trail, and a short fan. 7 moves move over to
  them (same id) and there are 12 new ones (64 in total).
- Anti-cheat: the server rejects a level and a defeated count that are impossible for the
  time; the game watches the clock, health, speed, attack, level, coins, and the
  test tools. If something does not add up, the run does not count for the
  ranking or the records.
- Mid-run events every 4–5 min (systems/events.js): a horde of one type
  (30 s), golden hour (30 s, double experience and coins), and a lost Pokémon
  (you take it to the mark; heal, coins, a ticket, and 1 in 5 joins you).
  Treasure goblins 1–2 per run: Meowth (coins) or Gholdengo (×10 ticket;
  Gimmighoul has no sprite). They flee and escape after 15 s. In a group, everything
  is shared.
- Later (10-10): leveling half as fast again (experience
  per level ×4 versus the original) and rarer ×1 tickets (1/400 instead of 1/260).
  Level missions at 8/12/15 and level achievements at 15 and 30 (previously 12/16/20, 20, and 40).

**2026-11-23 · the Sanctuary link (Pokémon Park)**

- Pokémon Park and the survival game share one save and are now linked (design: section 20 of docs/Pokemon_Park_Game_Design_Document.md, code in js/link/).
- Hard rule, tested: no park advantage ever applies inside a run (no stats, damage, health, speed, starting items, luck, starting coins or revive). The link is reached from a run in one place only, after it ends: a supply delivery is written for the park (runs of 2+ minutes that count like a ranking run, not a guest, no test shortcut; berries, coins and research by time, bosses and rifts, with per-run and per-day caps).
- Park gifts, applied outside runs: a weekly gacha ticket by park rank (rank 2: 1, rank 4: 2, rank 5: 3), claimed when the menu opens and credited once even across devices; ten profile titles from park achievements; park partners (caught or hatched in the park, normal form, friendship 100, rarity 3 or less, never legendary, 2 a week, once per species) with the new `from: 'park'` and a heart in the collection.
- A Sanctuary button in the main menu opens the park page, only when the page carries the hint (the published game has none until the park page is published). New strings in the five languages; news entry of 2026-11-23.
