# Pokemon Park: art prompt pack

Everything the park and the real-time expedition show today is drawn in code (flat rectangles and tiny pixel maps). This pack lists the art that is missing, how it must look so it matches the game, and a ready-to-paste prompt for each group. Pokemon sprites are NOT needed: all 967 species already have full Mystery Dungeon style sheets in `assets/pokemon/`.

> IP notice: the project is a fan game. Draw generic, original-looking versions of items and creatures' accessories; do not copy official Nintendo, Creatures or GAME FREAK artwork.

## 1. How to use this pack

1. Generate each group with the **master style block** (section 2) pasted first, then the group prompt (section 6).
2. Generate larger than needed (see "generate at" in section 3) and reduce with **nearest-neighbor** scaling. Then clean up in a pixel editor (Aseprite, Pixelorama, LibreSprite): remove anti-aliasing, snap to the palette, fix the outline. AI tools rarely output true pixel art on the first pass; this cleanup step is what makes it match the game.
3. Save as transparent PNG using the file names in section 5.
4. Drop the files under `assets/park/` (layout in section 5). Send them or tell me they are in place and I will wire them up.

You can deliver **one PNG per asset** (preferred) or **a sheet** per group (grid, fixed cell size, ids in the exact order of the tables below); I can slice either. Deliver in any order. Priority is in section 7. The game keeps working with the current code-drawn art for anything not delivered yet, because I will add a loader that falls back to the placeholder per asset.

## 2. Master style block (paste before every prompt)

```
Pixel art game asset in the style of Pokemon Mystery Dungeon (Explorers of Sky) menu and dungeon art: crisp 1-pixel dark outline (very dark navy-purple #1b1528), flat cel shading with 2 to 3 tones per material, a light source from the top-left, a small rich palette (maximum 16 colors per asset), saturated but friendly colors, a slight 3/4 top-down view for objects on the map, no anti-aliasing, no gradients, no blur, no soft shadows, no text, no watermark, no background (transparent), the object centered with a 1 pixel empty margin, a clean readable silhouette that works at small size.
```

Negative prompt (for tools that support it): `photorealistic, 3d render, vector, smooth gradient, anti-aliased, blurry, noisy dithering, text, letters, signature, watermark, background scenery, cropped, perspective distortion, outline in black pure #000, multiple objects`

## 3. Technical specs

| Item                 | Spec                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Format               | PNG, 32-bit with transparency, no color profile                                                                          |
| Art pixel scale      | The game draws 1 art pixel as 2 screen pixels (`PX = 2`) and never smooths. Do not supply pre-scaled art                 |
| Map tile             | 16 x 16 art pixels (shown as 32 x 32)                                                                                    |
| Outline              | 1 art pixel, `#1b1528`, on the outside of every shape                                                                    |
| Light                | Top-left. Highlight tone on top-left edges, shade tone on bottom-right                                                   |
| Palette              | Max 16 colors per asset; reuse the biome palettes below so groups look related                                           |
| Alignment            | Objects on the ground: the feet/base touch the bottom row, centered horizontally (the game anchors at the bottom center) |
| Margin               | Leave 1 empty pixel on each side unless the asset must tile                                                              |
| Animation            | Frames side by side in one row, left to right, same cell size; frame counts are given per asset                          |
| Tiles that must tile | Seamless on all four edges (test by tiling 3 x 3)                                                                        |

| Group                                       | Cell size (art px) | Generate at (then reduce) |
| ------------------------------------------- | ------------------ | ------------------------- |
| UI icons                                    | 16 x 16            | 128 x 128                 |
| Large icons, items, balls, biome emblems    | 24 x 24            | 192 x 192                 |
| Map tiles and terrain features              | 16 x 16            | 128 x 128                 |
| Small props (flowers, rocks, bushes, signs) | 16 x 16 to 24 x 24 | 8x                        |
| Trees and tall props                        | 32 x 48            | 256 x 384                 |
| Buildings                                   | 48 x 48            | 384 x 384                 |
| Large features (gate, camp, tent)           | 32 x 32 or 32 x 48 | 8x                        |
| Effects (animated)                          | 32 x 32 per frame  | 8x                        |
| Scene backdrops                             | 256 x 96           | 1024 x 384                |

### Shared biome palettes (use these hues so everything matches)

| Biome        | Ground                              | Accent                                       | Water or special              |
| ------------ | ----------------------------------- | -------------------------------------------- | ----------------------------- |
| Meadow       | `#3e7a39` `#44813d` `#397134`       | flower pinks `#ff8ad8`, yellows `#ffd23f`    | `#4fb4ff`                     |
| Forest       | `#2f5f35` `#3a6e3d` `#24502c`       | mushroom red `#ff5f6d`, leaf light `#7dffb0` | `#3a8fa8`                     |
| Lake         | sand `#d8c58a` `#c4b076`            | reeds `#5fe08a`, shell white `#f4f8ff`       | `#2f78d6` `#4fb4ff` `#9fd8ff` |
| Cave         | stone `#5a5f73` `#474b5c` `#34374a` | crystal cyan `#4fb4ff`, ore amber `#f0a31e`  | pool `#2a4a8a`                |
| Power Garden | dark metal `#3b4256`                | electric yellow `#ffd23f`                    | cable blue `#4fb4ff`          |
| Cold Reserve | snow `#e6f4ff` `#c9d6ff`            | ice blue `#9fd8ff`                           | `#5b83d6`                     |
| Swamp        | murky olive `#4b5b36` `#5d8a3b`     | will-o-wisp `#8fe8b4`, bog flower `#c8a0e8`  | bog water `#3f6a58`           |
| Highland     | alpine green `#6f8c63` `#6f9d5e`    | alpine violet `#c9a6ff`, pennant `#f0c860`   | tarn `#58a2da`                |
| Coast        | sand `#dcc78c` `#bcae9c`            | shell pink `#ff9ec4`, palm green `#3f9a4a`   | sea `#2fa6e0` and foam white  |
| Desert       | dune `#cba360` `#a2623b`            | cactus green `#4f8f3c`, bloom `#ff7a9e`      | oasis `#3a9ad0`               |

## 4. UI colors to respect

The interface uses deep blue boxes (`#2c519f` to `#1a3170`), white edges, gold `#ffd23f` highlights, red `#ff5f6d`, green `#5fe08a`. Icons sit on those blues: keep the outline dark and the fill bright.

## 5. Delivery layout and file names

```
assets/park/
  icons/        16x16   <id>.png        (section 6.1 to 6.8)
  items/        24x24   <id>.png        (section 6.9 and 6.10)
  biomes/       24x24   <id>.png        (emblems) and <id>-<piece>.png (optional tiles)
  tiles/        16x16   <id>.png or <id>-<frame>.png
  props/        <id>.png (size per table)
  buildings/    48x48   <id>.png  and <id>-construction.png
  fx/           <id>.png (frames in one row)
  scenes/       256x96  <biome>.png
```

If you prefer sheets, name them `<group>-sheet.png` and put the ids in this order in a `<group>-sheet.txt` file (one id per line), with a fixed cell size and 8 columns.

## 6. Prompts by group

For each group: the prompt template, then the subjects. In the template replace `{SUBJECT}` with the description from the table. Generate one asset per prompt unless the tool can keep a consistent grid.

### 6.1 Navigation and bar icons (16 x 16, 18 assets)

Template:

```
{MASTER STYLE BLOCK} A tiny 16x16 pixel icon of {SUBJECT}, bright fill on a transparent background, readable on a dark blue interface, bold simple shapes.
```

| id             | Subject                                                                        |
| -------------- | ------------------------------------------------------------------------------ |
| `park`         | a small tree and a fence post on a patch of grass                              |
| `residents`    | a heart over a tiny round Pokemon silhouette                                   |
| `team`         | three small overlapping round heads in a row, the middle one in front          |
| `expedition`   | a trail marker flag on a winding dirt path                                     |
| `evolve`       | a swirling spiral of light with a small upward arrow                           |
| `workshop`     | a crossed hammer and wrench                                                    |
| `pokedex`      | a small closed red handheld device with a round blue lens                      |
| `edit`         | a pencil over a tiny square grid                                               |
| `parks`        | three small flags on one pole at different heights                             |
| `achievements` | a gold medal on a ribbon                                                       |
| `account`      | a floppy disk with a small cloud                                               |
| `help`         | a speech bubble containing a question mark (draw the mark as pixels, not text) |
| `info`         | a round badge with a lowercase i drawn in pixels                               |
| `lock`         | a padlock                                                                      |
| `close`        | a bold X                                                                       |
| `alert`        | a small round red badge with a white exclamation shape                         |
| `check`        | a green check mark                                                             |
| `sparkle`      | a four-point white star sparkle                                                |

### 6.2 Biome emblems (24 x 24, 6 assets)

```
{MASTER STYLE BLOCK} A 24x24 pixel emblem badge for the {BIOME} biome: a round medal shape with a dark outline, a small landscape scene inside it, bright and readable.
```

| id       | Scene inside the medal                                    |
| -------- | --------------------------------------------------------- |
| `meadow` | green rolling hill with two flowers and a blue sky corner |
| `forest` | two layered pine and round trees with a small mushroom    |
| `lake`   | blue water with a wave line, a reed and a small lily pad  |
| `cave`   | a dark cave mouth with two cyan crystals                  |
| `power`  | a yellow lightning bolt over a coil and cable             |
| `cold`   | a snowflake and a small snowy pine                        |

The four biomes of step 2 (`swamp`, `highland`, `coast`, `desert`) use this same template: their ids and scenes are in section 13.2.

### 6.3 Expedition roles (16 x 16, 5 assets)

| id              | Subject                                           |
| --------------- | ------------------------------------------------- |
| `role-battler`  | a clenched fist inside a small shield             |
| `role-scout`    | an eye with a small compass needle                |
| `role-healer`   | a heart with a plus sign (pixels) and a tiny leaf |
| `role-gatherer` | a woven basket with a berry and a leaf            |
| `role-charmer`  | a smiling face with two tiny sparkles             |

### 6.4 Personalities and wild temperaments (16 x 16, 9 assets)

| id                   | Subject                                            |
| -------------------- | -------------------------------------------------- |
| `pers-curious`       | a magnifying glass over a paw print                |
| `pers-calm`          | a leaf floating on three tiny water ripples        |
| `pers-energetic`     | a lightning zig-zag over a running shoe            |
| `pers-shy`           | a small face half hidden behind a leaf             |
| `pers-protective`    | a round shield with a heart                        |
| `temper-timid`       | a small rabbit-ear silhouette with two sweat drops |
| `temper-curious`     | a head tilted with a question-mark shape           |
| `temper-aggressive`  | an angry brow and bared fang                       |
| `temper-territorial` | a wooden stake with a red ring around it           |

(`temper-calm` can reuse `pers-calm`.)

### 6.5 Status effects (16 x 16, 5 assets)

| id          | Subject                                                   |
| ----------- | --------------------------------------------------------- |
| `st-burn`   | a small orange flame with a dark core                     |
| `st-poison` | a purple bubble with a skull-like dot pattern (no text)   |
| `st-slow`   | a snail shell with two small motion lines going backwards |
| `st-soaked` | a blue water droplet with a darker outline                |
| `st-tired`  | a half-closed eye with a small blue Z shape (pixels)      |

### 6.6 Weather (16 x 16, 6 assets)

| id        | Subject                                       |
| --------- | --------------------------------------------- |
| `w-clear` | a bright yellow sun with short rays           |
| `w-rain`  | a gray cloud with three blue drops            |
| `w-storm` | a dark cloud with a yellow lightning bolt     |
| `w-fog`   | three stacked soft horizontal pale bands      |
| `w-heat`  | a red-orange sun with wavy heat lines         |
| `w-chill` | a light-blue snowflake with a cold wind swirl |

### 6.7 Resources, supplies and stats (16 x 16, 14 assets)

| id               | Subject                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| `res-research`   | a glowing blue lightbulb-shaped orb with a small book                                                          |
| `res-reputation` | a gold crown-shaped star with a ribbon                                                                         |
| `res-herbs`      | a bundle of three green herbs tied with string                                                                 |
| `res-ore`        | a gray rock with amber and cyan crystal chips                                                                  |
| `res-wood`       | two stacked logs with ring ends                                                                                |
| `res-medicine`   | a small purple bottle with a cork and a white cross                                                            |
| `res-bait`       | a pink round bait ball with a leaf wrapper                                                                     |
| `res-tool`       | a small wrench crossed with a trowel                                                                           |
| `res-stamina`    | a green bolt-shaped boot                                                                                       |
| `res-friendship` | two small hearts linked                                                                                        |
| `res-steps`      | two footprints                                                                                                 |
| `res-clue`       | a torn paper scrap with a footprint                                                                            |
| `res-sighting`   | a small binocular                                                                                              |
| `res-coin`       | optional: a gold coin with a P shape (the current coin exists; deliver only if you want the park set to match) |

### 6.8 Expedition abilities (16 x 16, 5 assets) and achievement categories (4 assets)

| id          | Subject                                     |
| ----------- | ------------------------------------------- |
| `ab-spot`   | an eye with radiating lines                 |
| `ab-soothe` | a green leaf with a droplet and tiny hearts |
| `ab-forage` | a hand picking a berry from a bush          |
| `ab-calm`   | a bell with soft concentric rings           |
| `ab-power`  | a fist breaking a rock into pieces          |
| `ach-trade` | two arrows swapping two small orbs          |
| `ach-move`  | a scroll with a swirl                       |
| `ach-party` | three small circles connected in a triangle |
| `ach-story` | a small castle tower with a flag            |

### 6.9 Balls (24 x 24, 4 assets, plus throw animation)

Template:

```
{MASTER STYLE BLOCK} A 24x24 pixel art capture sphere in a Pokemon Mystery Dungeon style, a round ball split into a top half and a bottom half by a dark band with a round button in the center, {SUBJECT}, with a small white highlight top-left.
```

| id            | Subject                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| `ball-poke`   | classic red top, white bottom                                                                                   |
| `ball-great`  | blue top with two red stripes, white bottom                                                                     |
| `ball-ultra`  | black top with two yellow bands, white bottom                                                                   |
| `ball-master` | purple top with two pink bumps and an M-like emblem drawn as simple pixel shapes, white bottom, a faint sparkle |

Animation (in `fx/`, 16 x 16 per frame, one row each):

- `ball-throw`: 6 frames of the ball spinning while moving diagonally.
- `ball-open`: 6 frames of the ball opening with white light.
- `ball-shake`: 3 frames (tilt left, center, tilt right).
- `ball-caught`: 6 frames of a sparkle burst of stars.

### 6.10 Evolution items (24 x 24, 43 assets)

Template:

```
{MASTER STYLE BLOCK} A 24x24 pixel art inventory item icon: {SUBJECT}. Chunky readable shape, one clear main color, a white highlight top-left, a small drop shadow under it is NOT allowed.
```

Evolution stones (13):

| id               | Subject                                                |
| ---------------- | ------------------------------------------------------ |
| `fire_stone`     | a faceted orange-red gem with a small flame engraved   |
| `water_stone`    | a faceted blue gem with a droplet engraved             |
| `thunder_stone`  | a yellow jagged gem with a bolt engraved               |
| `leaf_stone`     | a green gem with a leaf engraved                       |
| `moon_stone`     | a dark gray-purple gem shaped like a crescent          |
| `sun_stone`      | an orange round gem with sun rays                      |
| `shiny_stone`    | a white-cream gem with a sparkle                       |
| `dusk_stone`     | a dark violet gem with a candle-flame shape            |
| `dawn_stone`     | a pale blue-green gem with a bright dot like a sunrise |
| `ice_stone`      | a light-blue crystal with a snowflake                  |
| `oval_stone`     | a smooth white oval pebble with a soft sheen           |
| `black_augurite` | a black angular gem with red edges                     |
| `peat_block`     | a brown block of compressed peat with grass fibers     |

Held items (14):

| id               | Subject                                                 |
| ---------------- | ------------------------------------------------------- |
| `kings_rock`     | a small golden crown on a gray rock                     |
| `metal_coat`     | a silver-gray metal plate with rivets                   |
| `dragon_scale`   | a teal scale with a diamond pattern                     |
| `up_grade`       | a small boxy blue-white machine part with a green light |
| `dubious_disc`   | a dark disc with a purple glow and a scribble pattern   |
| `electirizer`    | a yellow-black striped cylinder with sparks             |
| `magmarizer`     | a red-orange cylinder with a molten crack               |
| `protector`      | a gray rocky shoulder plate with spikes                 |
| `reaper_cloth`   | a tattered purple cloth with a ghostly wisp             |
| `razor_claw`     | a curved gray claw                                      |
| `razor_fang`     | a curved white fang                                     |
| `prism_scale`    | a rainbow-sheen pink scale                              |
| `deep_sea_tooth` | a blue-white sharp tooth                                |
| `deep_sea_scale` | a pink-white pearl-like scale                           |

Food and sweets (6):

| id              | Subject                                              |
| --------------- | ---------------------------------------------------- |
| `sweet_apple`   | a golden-red apple with a leaf and a glaze highlight |
| `tart_apple`    | a green apple with a sour lemon-like tint            |
| `syrupy_apple`  | a brown-amber apple dripping syrup                   |
| `sweet`         | a pink swirl candy with a small flower               |
| `whipped_dream` | a white swirl of whipped cream with a pink cherry    |
| `metal_alloy`   | a shiny silver ingot with a blue gleam               |

Crafts and relics (10):

| id                    | Subject                                                    |
| --------------------- | ---------------------------------------------------------- |
| `cracked_pot`         | a brown clay pot with a visible crack                      |
| `chipped_pot`         | a brown clay pot with a chipped rim                        |
| `masterpiece_teacup`  | a fancy white teacup with gold trim and a small steam curl |
| `unremarkable_teacup` | a plain beige teacup                                       |
| `auspicious_armor`    | a small green-gold armor chest piece                       |
| `malicious_armor`     | a small dark purple armor chest piece with red eyes        |
| `galarica_cuff`       | a yellow bracelet cuff with small flowers                  |
| `galarica_wreath`     | a green-yellow leafy wreath                                |
| `scroll_of_darkness`  | a rolled scroll with a dark purple seal                    |
| `scroll_of_waters`    | a rolled scroll with a blue seal                           |

## 7. Map tiles, terrain features and props

### 7.1 Obstacles for the expedition map (16 x 16 tiles, two states each: `-closed` and `-open`)

Template:

```
{MASTER STYLE BLOCK} A 16x16 pixel art top-down map tile of {SUBJECT}, on a {BIOME} ground colour, seamless, readable at 32x32.
```

| id          | Closed                                      | Open (after it is cleared)                             |
| ----------- | ------------------------------------------- | ------------------------------------------------------ |
| `bramble`   | dense thorny bramble bush blocking the tile | ash and cut stems on bare ground                       |
| `vines`     | tangled green vines hanging as a curtain    | cut vines lying on the ground                          |
| `boulder`   | a big round gray boulder                    | small rubble and dust                                  |
| `block`     | a heavy square stone block with moss        | the block pushed aside, a pressed square on the ground |
| `dirtwall`  | a packed dirt wall with roots               | an open tunnel mouth                                   |
| `gap`       | a dark chasm with cracked edges             | a plank bridge over the gap                            |
| `deepwater` | dark deep water with ripple lines           | the same water with stepping platform or ice floe      |
| `gate`      | a metal gate with unlit blue sockets        | the gate open with lit yellow lights                   |

### 7.2 Hazards (16 x 16, 4 frames each in one row, looping)

| id                 | Subject                                         |
| ------------------ | ----------------------------------------------- |
| `haz-poison_marsh` | purple murky marsh with rising bubbles          |
| `haz-lava_edge`    | glowing lava cracks on dark rock, embers rising |
| `haz-thorns`       | low red-brown thorn patch swaying               |
| `haz-cold_wind`    | pale blue wind streaks and tiny snow flakes     |

### 7.3 Resource sites, camp and gates

| id                | Cell  | Subject                                               | States               |
| ----------------- | ----- | ----------------------------------------------------- | -------------------- |
| `site-berries`    | 24x24 | a green berry bush with red-pink berries              | `-ripe`, `-picked`   |
| `site-herbs`      | 16x16 | a patch of leafy herbs with a small flower            | `-ripe`, `-picked`   |
| `site-ore`        | 24x24 | a gray rock vein with amber and cyan crystals         | `-full`, `-mined`    |
| `site-wood`       | 24x24 | a cut tree stump with a stack of logs and an axe mark | `-full`, `-gathered` |
| `site-cache`      | 24x24 | a small wooden chest half buried, with a clasp        | `-closed`, `-open`   |
| `fx/hidden-glint` | 16x16 | a small sparkle for hidden items, 4 frames            | animated             |
| `camp`            | 32x32 | a small tent with a campfire and a log seat           | `-lit`, `-out`       |
| `gate-return`     | 32x48 | a wooden arch gate with a flag, a path through it     | `-open`              |
| `gate-start`      | 32x48 | a simple trail entrance made of two posts             | single               |

`hidden-glint` is an effect, so it lives in `fx/` (`assets/park/fx/hidden-glint.png`), not in `props/`: **4 frames** of 16x16 side by side in one row (a 64x16 file), as in 12.3.

### 7.4 Park decoration (these will also be the edit mode catalog)

Sizes: trees 32 x 48, bushes and rocks 16 x 16 or 24 x 24, flowers 16 x 16. Make 2 or 3 variants of each so the park does not look repeated. All have the base on the bottom row.

| id (variants `-a`, `-b`, `-c`) | Size  | Subject                              | Biome          |
| ------------------------------ | ----- | ------------------------------------ | -------------- |
| `tree-oak`                     | 32x48 | round leafy oak                      | Meadow, Forest |
| `tree-pine`                    | 32x48 | tall layered pine                    | Forest, Cold   |
| `tree-berry`                   | 32x48 | small tree with red berries          | Meadow, Forest |
| `tree-dead`                    | 32x48 | bare gnarled tree                    | Cave, Cold     |
| `tree-frost`                   | 32x48 | snow-covered pine                    | Cold           |
| `bush-round`                   | 24x24 | round green bush                     | all            |
| `bush-flower`                  | 24x24 | bush with pink flowers               | Meadow         |
| `rock-small`                   | 16x16 | small gray rock                      | all            |
| `rock-large`                   | 24x24 | big mossy rock                       | all            |
| `rock-crystal`                 | 24x24 | rock with cyan crystals              | Cave           |
| `flower-red`                   | 16x16 | three small red flowers              | Meadow         |
| `flower-yellow`                | 16x16 | three small yellow flowers           | Meadow         |
| `flower-blue`                  | 16x16 | three small blue flowers             | Meadow, Lake   |
| `mushroom`                     | 16x16 | small red-and-white mushroom cluster | Forest, Cave   |
| `reed`                         | 16x24 | tall reeds with cattail              | Lake           |
| `lily`                         | 16x16 | a lily pad with a pink flower        | Lake           |
| `stalagmite`                   | 16x24 | pointed cave rock                    | Cave           |
| `snowdrift`                    | 24x16 | a small snow mound                   | Cold           |

Park furniture and functional items (24 x 24 unless noted):

| id                                                                                          | Subject                                                  |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `fence-post`, `fence-rail`, `fence-corner`, `fence-gate` (16x16 each)                       | wooden fence set (patchy and repaired versions optional) |
| `path-dirt`, `path-stone`, `path-wood` (16x16, tile seamlessly, plus corner pieces if easy) | walkable path tiles                                      |
| `pond-small` (32x32)                                                                        | a small pond with a stone rim                            |
| `bench`                                                                                     | a wooden park bench                                      |
| `lamp`                                                                                      | a lamp post with a warm light                            |
| `sign`                                                                                      | a wooden signpost with a blank board                     |
| `feeder`                                                                                    | a wooden feeder tray with berries                        |
| `trough`                                                                                    | a stone water trough                                     |
| `shelter`                                                                                   | a small thatched shelter                                 |
| `nest`                                                                                      | a round straw nest                                       |
| `toy-ball`                                                                                  | a big colorful play ball                                 |
| `seesaw`                                                                                    | a small wooden seesaw                                    |
| `heater`                                                                                    | a stone heater with embers (Cold)                        |
| `generator`                                                                                 | a small machine with a coil and light (Power Garden)     |
| `statue`                                                                                    | a small stone statue of a round Pokemon silhouette       |

### 7.5 Buildings (48 x 48, each also in `-construction`)

Template:

```
{MASTER STYLE BLOCK} A 48x48 pixel art top-down 3/4 view building: {SUBJECT}. A small cozy sanctuary building with a visible door facing the viewer, roof in the upper half, a 1 pixel dark outline.
```

| id                    | Subject                                                       |
| --------------------- | ------------------------------------------------------------- |
| `welcome-center`      | a welcoming blue-roof house with a flag and a round window    |
| `berry-garden`        | a fenced garden with rows of berry bushes and a small shed    |
| `care-center`         | a pink-roof clinic with a heart sign and a white cross        |
| `workshop`            | a wooden workshop with a chimney, anvil and tool rack outside |
| `research-lab`        | a round blue dome lab with an antenna and a lit window        |
| `nursery`             | a warm yellow cottage with an egg-shaped window               |
| `training-yard`       | an open sand yard with a punching post and a small hurdle     |
| `conservation-office` | a green-roof cabin with a leaf sign                           |
| `trade-station`       | a small stall with a crate and a two-arrow sign               |

### 7.6 Biome terrain sets (optional, later; the game currently paints terrain in code)

If you want hand-made terrain instead of the generated one: for each biome deliver 16 x 16 tiles `ground-a`, `ground-b`, `ground-c` (variations), `dirt`, `water` (4 frames), `shore-n/e/s/w` and corner pieces, `wall` (rock or tree wall), seamless, using the palettes in section 3.

## 8. Effects and scenes

| id                    | Size  | Subject                                           | Frames |
| --------------------- | ----- | ------------------------------------------------- | ------ |
| `fx-evolution-glow`   | 32x32 | a soft white-gold pulse ring                      | 8      |
| `fx-evolution-sparks` | 32x32 | small stars rising                                | 8      |
| `fx-knockout`         | 32x32 | spinning stars and a small swirl                  | 6      |
| `fx-ability-spot`     | 32x32 | an expanding scan ring                            | 6      |
| `fx-ability-soothe`   | 32x32 | rising green leaves and hearts                    | 6      |
| `fx-ability-forage`   | 32x32 | falling berry sparkles                            | 6      |
| `fx-ability-calm`     | 32x32 | concentric blue rings                             | 6      |
| `fx-ability-power`    | 32x32 | an impact star and rock chips                     | 6      |
| `fx-rain`, `fx-snow`  | 32x32 | tileable falling streaks (seamless vertical loop) | 4      |
| `fx-heart`            | 16x16 | a heart popping up                                | 6      |

Scene backdrops for the catch scene (the four backdrops of step 2 are in section 13.3) (256 x 96, one per biome, ground row at the bottom 30 pixels, soft distant shapes at the top): `scenes/meadow.png`, `scenes/forest.png`, `scenes/lake.png`, `scenes/cave.png`, `scenes/power.png`, `scenes/cold.png`. Prompt:

```
{MASTER STYLE BLOCK} A wide 256x96 pixel art battle backdrop for the {BIOME} biome seen from the side: distant hills or trees or rocks in two layers of parallax, a flat walkable ground strip in the bottom third, calm colors so characters stand out, no characters.
```

## 9. Priority

1. **Now (blocks clarity in play):** balls (6.9), resources and statuses (6.5, 6.7), navigation icons (6.1), roles (6.3), obstacles (7.1) and resource sites (7.3).
2. **Next:** evolution items (6.10), biome emblems (6.2), weather (6.6), abilities (6.8), hazards (7.2), buildings (7.5).
3. **Edit mode and polish:** park decoration and furniture (7.4), effects (8), scene backdrops, optional terrain sets (7.6).
4. **The new biomes (step 2):** the order of section 13.8 (emblems and backdrops first, then landmarks, the decoration and the hazards).

## 10. Quick quality checklist before sending

- Exact cell size, transparent background, no semi-transparent edge pixels.
- One dark outline, not pure black; palette under 16 colors.
- Light from the top-left everywhere.
- Silhouette readable when shown at 1x (16 px) on a dark blue background.
- Same asset in several states (open/closed, ripe/picked, lit/out) keeps identical size and base position.
- File names match the ids above exactly (lowercase, hyphens and underscores as written).

## 11. Integration status

Status of the delivered pack (256 raw files in `assets/park/`, listed in `assets/park/manifest.js` and `manifest.json`; check the pack with `node tools/park_art_coverage.js`).

**Two commands after delivering or changing any PNG** (the raw files are never modified):

```
node tools/prepare_park_art.js      reduces every raw picture ONCE into assets/park/ready/ (2x) and assets/park/ready/1x/, and refreshes the manifests
                                    (--check only reports raw files whose prepared copy is missing or stale, and PNGs it cannot read: exit code 1)
node tools/make_park_manifest.js    only the manifests: assets/park/manifest.js and manifest.json (prepare_park_art.js already runs it at its end)
```

Why prepared files: the page must work when it is opened by double-click (`file://`, no server). There the browser refuses `fetch()` of a `.json` and taints any canvas that drew a `file:` image, so `getImageData` (what the runtime reduction below needs) throws. So the reduction runs in Node (`js/park/art-reduce.js`, the very same code the browser runs, loaded by `tools/prepare_park_art.js`), its result is committed as small PNGs, and the manifest is a plain script (`window.PS_PARK_ART`, loaded with a `<script>` tag in `dev-park.html` and `park.html`) that also carries each picture's size and visible box, which is all `art.js` needs to centre it. The browser never reads a pixel of art. Size: the 256 raw files are 10.36 MB; the prepared 2x set the map and the big icons load is 1.63 MB (15.8%), the 1x set for small icons 0.22 MB (1.86 MB in all). **A release must publish** `assets/park/ready/` (both folders), `assets/park/manifest.js` and `manifest.json` together with the raw `assets/park/<group>/` files (the page falls back to them over http while a prepared file is missing); `node tools/build_park.js` refuses to build when the manifests are stale and puts a version on the `manifest.js` tag.

**How the art is used** (`js/park/art.js`, `js/park/art-ui.js`). Only files listed in the manifest are requested (no 404, no console error; a missing file means the code-drawn sprite). **Where a picture comes from, in this order:** (1) its prepared file in `assets/park/ready/` (`ready/1x/` for small icons), drawn as it is; (2) the raw 8x file reduced in the browser, only where pixels can be read (over http, when the prepared file is not listed or failed to load, and never from a `file:` page); (3) nothing: the caller draws its code-drawn sprite (for buildings: `js/park/building-art.js`, see below). The reduction itself (done once, by `prepare_park_art.js` or, in case 2, in the browser): the files are AI-made "pixel art" at 8x (thousands of colours, a grid that drifts a few pixels, noisy edges), so every block of the file becomes one pixel of its most common colour (2 pixels per art pixel; 1 for small DOM icons), the opaque magenta chroma key left in holes (lock shackle, gate arch, bench gaps) is made transparent, and lone specks are dropped. The result is drawn at the pack's size x2 without smoothing. Because the generator does not centre its pictures (variants `-a/-b/-c` lean left, middle, right; some float 1 to 4 art pixels above the bottom of the cell), the **visible pixels are centred on the anchor and their bottom edge sits on the base point** (`FIT` and `OVERRIDE` in `art.js`). A file delivered at the final size (1x) is used as it is. Everything is cached: the walk costs the same per frame with or without art.

**Delivered and wired**

| Group                                                                                                                                                                  | Files                                                                     | Where it is used                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `icons/` navigation (park, residents, team, expedition, evolve, pokedex, edit, parks, achievements, account, workshop, help, info, lock, alert, check, sparkle, close) | 18                                                                        | the bar launchers, the popup headers, the popup close button (`close`), the upkeep alert (`alert`), the Help button of the catch scene (`help`), the Environment header (`info`), the edit shop's lock and the Done button (`lock`, `check`), the "Evolution ready" chips (`sparkle`)                                                  |
| `icons/` resources `res-*`                                                                                                                                             | 14 (7 used: coin, reputation, research, friendship, medicine, bait, tool) | the bar stats and every coin / crown / book of the popups, the expedition HUD supply chips, evolution conditions. Not shown anywhere yet: `res-herbs`, `res-ore`, `res-wood` (the report no longer lists them: they are sold into coins), `res-stamina`, `res-steps`, `res-clue`, `res-sighting`                                       |
| `icons/` roles `role-*`, personalities `pers-*`, temperaments `temper-*`                                                                                               | 5 + 5 + 4                                                                 | role chips (Team popup, profile, roster, trip card), the personality in the profile and the catch report, the HUD team cards, the temperament chip of the catch scene and the tags over wild Pokémon (`temper-calm` reuses `pers-calm`)                                                                                                |
| `icons/` statuses `st-*`, weather `w-*`, abilities `ab-*`, achievement categories `ach-*`                                                                              | 5 + 6 + 5 + 4                                                             | the HUD status chips (cards and over the team), the weather line of the HUD and the Environment popup, the ability buttons, the achievements list                                                                                                                                                                                      |
| `items/` evolution items (43) and balls (4)                                                                                                                            | 47                                                                        | the Workshop recipes and bag, evolution conditions (Evolve popup, profile, Pokédex entry), the ball steppers of Team, the ball selector and the Throw button of the catch scene, the trip report's finds, the resources popup                                                                                                          |
| `biomes/` emblems                                                                                                                                                      | 6                                                                         | the park switcher, Your parks, Environment, Open a new park, Move, Waiting for a home, the Pokédex habitat chips (the glyph of `biomes.js` `icon` stays as the fallback)                                                                                                                                                               |
| `scenes/` backdrops                                                                                                                                                    | 6                                                                         | the catch scene strip (the biome of the park the trip left from)                                                                                                                                                                                                                                                                       |
| `buildings/` (3 buildings x built / `-construction`)                                                                                                                   | 6 of 18                                                                   | the park map: each building has a reserved plot (2x2 tiles + the door row); a built building shows the finished art, an unbuilt plot its construction site (the data has no build timer, a plot exists from the start); also the Land popup. The edit mode keeps the plots reserved and shows only a light tint, an outline and a label under it. **A plot is never empty:** when the art is not there (no manifest, a failed file, an id without art) the map draws the code-drawn building or construction site of `js/park/building-art.js` (48 x 48 cell, door at the bottom centre on the door row, roof colours of the delivered art) for all nine buildings of the pack; an unknown id gets a plain cottage |
| `tiles/` obstacles (8 x closed / open)                                                                                                                                 | 16                                                                        | the walk (`js/explore/render.js` through the optional art hook): closed and open art per tile; a chasm and deep water keep a flat colour under the art                                                                                                                                                                                 |
| `props/` resource sites, camps, gates                                                                                                                                  | `site-*` 10, `camp-*` 2, `gate-*` 2                                       | the walk: berries ripe/picked, herbs ripe/picked, ore full/mined, wood full/gathered, cache closed/open, camp lit/out, return gate, start gate. `site-berries-ripe` also draws the berry bushes of the park's garden                                                                                                                   |
| `props/` decoration and furniture (7.4)                                                                                                                                | 70 (every catalog item)                                                   | the edit mode and the seeded scenery of the park maps; the walk's trees (`tree-oak`, `tree-pine` in the forest, `rock-crystal` or `tree-dead` by biome) and rocks (`rock-large`, `stalagmite` in the cave)                                                                                                                                                                                  |
| `icons/` Bag and Storage (`bag`, `storage`)                                                                                                                            | 2                                                                         | the Bag launcher of the bar and the Bag popup header, the Storage button of Residents and the Storage popup header, "Send to storage" (profile, Waiting for a home), "Open Storage…", "Open in Storage" (Pokédex, Evolve), the "In Storage" chips, the "Bag…" links (Expedition pack, Evolve, Workshop). The 12 x 12 code-drawn satchel and crate stay as the fallback |
| `icons/` expedition markers (`mark-leader`, `mark-injured`, `mark-rescued`, `mark-sighting`, `mark-objective`, `mark-gate`, `mark-landmark`)                            | 7 (single images)                                                         | the walk (`js/explore/markers.js`, through the optional art hook, group `icons`); animated in code, see "Expedition markers" below. Each keeps a code-drawn shape as its fallback |

**Delivered but not used yet:** the `workshop`, `training-yard`, `conservation-office` and `trade-station` buildings and their `-construction` art (8 files: the Nursery and the Research Lab are plots now, and the Workshop is a popup, not a plot); the icons listed above as "not shown anywhere yet"; `fence-corner` and the turned fences (only the straight rail, the gate and the post use the art); the `path-*` tiles have a transparent margin, so a run of them shows the ground between the tiles.

**Missing (not delivered):**

- `fx/hidden-glint` (animated sparkle, 4 frames of 16 x 16 side by side: a 64 x 16 sheet; sections 7.3 and 12.3 both place it in `fx/`, not in `props/`). The walk keeps its code-drawn marker. It is the one `fx/` id the coverage tool asks for by name (257 ids in all: 256 delivered, 1 missing; the nine icons `bag`, `storage` and `mark-*` are delivered and wired), and it is part of the `fx/` group below.
- the rest of the `fx/` group (section 8: evolution, knock-out, ability effects, rain and snow, heart, ball throw / open / shake / caught) and `haz-*` hazard animations (7.2 and 12.1): hazards stay code-drawn; the throw of the ball has no animation art.
- the rest of section 12 (see the status table at the end of section 12: only the rescue and sighting markers 12.4 are delivered) and the optional biome terrain pieces of 7.6.
- `grass-tuft` (the seeded tall grass, 20x17; an extra id with no art in the pack).
- **Step 3 (eggs, the Nursery and traits), all code-drawn until delivered (section 14.6):** 18 typed eggs, the mystery egg and 3 crack stages (`props/`), the hatch flash sheet (`fx/fx-hatch`) and 7 icons (`icon-egg`, `trait-*`): 30 ids.
- **Step 2 (new biomes), all code-drawn until delivered (section 13.9):** the emblems and the backdrops of `swamp`, `highland`, `coast` and `desert` (8 files), the 6 landmarks x 2 states, the 28 decoration items of one biome each (58 files with their variants) and the 4 new hazard strips. `node tools/park_art_coverage.js` lists them as "step 2 art not delivered yet", apart from `missing`.

**Things to regenerate or fix** (found while wiring; none blocks the game): the `-construction` buildings keep a thin magenta fringe at some edges (chroma key not fully removed); the walk's obstacle tiles are 16x16 objects with a margin, so a row of `gap` or `deepwater` tiles shows square frames instead of one connected shape; the trees fill only the lower 55 to 70 percent of their 32x48 cell (the rest is empty); the buildings are about 80 px wide on a 64 px plot, so seeded trees next to a plot overlap their roofs.

Without a manifest entry, a missing file or an empty manifest the game is exactly as before (code-drawn art, no request, no error). A page opened from `file:` (double-click) uses the prepared files; if it also lacks `manifest.js` it has no art and draws everything in code. `tools/smoke_park.js` checks all of this in a real browser (`SMOKE_PLOTS=file|http`, see its header).

**Icons for the Bag and the Storage** (16 x 16, same template and style block as 6.1; `icons/bag.png` and `icons/storage.png` are delivered, in `pack()` of `tools/park_art_coverage.js` and wired through `art-ui.js` (`ico('bag')`, `ico('storage')`); run the two commands above after changing them). The park keeps two 12 x 12 code-drawn stand-ins (`js/park/art-ui.js`, `OWN_ICONS`) as the fallback for pages without the art:

| id        | Subject                                                                             | Used by                                             |
| --------- | ----------------------------------------------------------------------------------- | --------------------------------------------------- |
| `bag`     | a small brown satchel with a flap, a round golden buckle and a short carrying strap | the Bag launcher of the bar, the Bag popup header   |
| `storage` | a steel-blue storage crate with a lid line and a small golden latch on the front    | the Storage button of Residents, the Storage popups |

**Expedition markers** (`icons/mark-*`, delivered as ONE static 128 x 128 image each, not the 2-frame strips 12.4 asked for: the code animates them; `js/explore/markers.js`, numbers in `js/explore/config.js` `MARKERS`; the module gets the pictures only through `G.Explore.Config.setArt`, group `icons`, and `dev-explore.html` loads the art loader and `manifest.js` too). How each looks (visible box in the 16 x 16 cell, from the manifest) and where the walk draws it:

| id               | Looks like (delivered art)                                                                                           | Where and how it is drawn                                                                                                                                                                                                                  | Fallback without the picture                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `mark-leader`    | yellow downward triangle with a purple outline, tip down, centred (box 2..30 x 3..29 of 32)                          | over the team leader's head, in world space at 16 world px, tip 4 px over the head, bobbing; 75% size while the team carries the injured Pokémon; the minimap keeps its white dot                                                          | the yellow triangle the walk always had       |
| `mark-injured`   | a sad teal blob with a bandage and a purple bruise (reads as "hurt creature", not the bubble with a cross asked for) | over the tag "Injured <name>" of the rescue target (only once its ground was seen), 32 px, pulsing and bobbing; gone while it is carried or after the rescue; with the small objective flag on its corner                                  | the red cross it had (now over the tag)       |
| `mark-rescued`   | a green heart with a check mark, centred                                                                             | for 3 s over the Pokémon when a rescue completes (the Pokémon stands up where it lay when it was healed on the spot; over the leader when it is handed over at a gate), fading; in the objective list as the done state of the rescue line | a green disc with a check                     |
| `mark-sighting`  | a blue bubble with purple binoculars, centred                                                                        | over the tag of the rare Pokémon of the sighting objective (visible or revealed by the Scout) until the sighting is done, with a progress ring while it is observed; in the objective list for the sighting line                           | a blue disc with two dark lenses              |
| `mark-objective` | a blue flag on a gold star, pole slightly left of centre, base at the bottom                                         | over the tag of the landmark still to be surveyed; a small flag on the corner of the injured and sighting markers; the icon of the main (haul) line of the objective list and of the phone's "Haul n/6" pill                              | a small blue flag on a gold base              |
| `mark-gate`      | a purple arch with a yellow door and a yellow arrow pointing right (box 2..30 x 5..26: wider than tall)              | compass at the screen edge for the RETURN gate (always known, like the minimap): chevron toward it, distance in tiles; the picture is mirrored when the gate is on the left so its arrow points the right way; strong and pulsing when the haul is complete or an injured Pokémon is carried, 62% before | a purple door with a yellow arrow             |
| `mark-landmark`  | a grey rock heap with a gold star on top, centred                                                                    | compass at the screen edge for the landmark once its ground was seen and until it is surveyed                                                                                                                                              | a grey mound with a gold square               |

Compass markers fade in over 56 px as the target leaves the screen (nothing while it is on screen), stay inside the safe areas of a phone and slide along the edge away from the HUD (team cards, energy bar, minimap, objective list, buttons, supply chips, prompt). Reduced motion (the "calm" setting) shows them still. Per frame they cost a few `drawImage` calls: no pixel is read and nothing is allocated.

**What the walk draws from delivered art and what is still code-drawn** (audit of `js/explore/render.js` and `hud.js`):

- from art: the 8 obstacle kinds x 2 states (`tiles/`), the 5 resource-site kinds x 2 states, camps (lit / out), the return gate and the start gate, scenery trees and rocks (`tree-oak`, `tree-pine` in the forest, `rock-crystal`, `tree-dead`, `rock-large`, `stalagmite` for cave rocks; variants a/b/c per tile), the HUD icons (roles, statuses, weather, abilities, temperaments, supplies, balls) and the seven markers above.
- **How this is kept honest:** `SMOKE_WALK=http|file node tools/smoke_park.js` starts a real walk in each of the ten biomes and counts every picture the walk asks the art loader for. A picture that has a file in the manifest but was drawn in code FAILS the run (a wrong id, a lost registration, a stale manifest); a picture with no file yet is listed ("still code-drawn (no file yet)"). Today that list is `icons/icon-legend` (everywhere), `props/tree-mangrove-a/b/c` (Swamp), `props/tree-palm-a/b/c` (Coast) and `props/tree-cactus-a/b/c` (Desert): the trees of section 13.5, to be delivered. When one is delivered, run `node tools/prepare_park_art.js` (it regenerates the manifest and the version tag of `dev-park.html` and `dev-explore.html`) and the list shrinks by itself. A browser that cached an older `manifest.js` shows newer art in code until it is reloaded: the tag of the dev pages now carries the manifest's fingerprint (`manifest.js?v=...`), so that cannot outlast a reload; hard-reload (Cmd+Shift+R) once after pulling.
- still code-drawn: hazard tiles (12.1; **no longer flat tinted squares**: `js/explore/hazard-art.js` paints each patch as an organic pool with an outline, three tones and a motif of its kind (bubbles and reeds for the marsh, cracks for lava, thorns, wind streaks, sparks, ripples, wisps, foam), joined to its neighbours, with the small animated specks on top; a delivered strip `haz-<kind>.png` (4 frames of 16 x 16 in one row, in `fx/` or in `tiles/`, sections 7.2 and 13.6) replaces it with no code change: `render.js` asks `fx/haz-<kind>`, then `tiles/haz-<kind>`, and `art.js` knows the 64 x 16 cell), the landmark itself (the generic altar, 12.2), hidden items and the Scout's glint (12.3), the dropped bait, tall grass (`grass-tuft` is not in the pack), the camp radius (12.9), wild mood bubbles (12.5), status effects on Pokémon (12.6), ability and obstacle-opening effects (12.7), rain / snow / fog / storm overlays (12.8), the type icons of the obstacle badges (the engine's own pixel icons), the start gate has no `closed` state and the return gate only `gate-return-open`.

## 12. Expedition objects that still have no art

The real-time expedition draws these in code today (flat shapes and tiny pixel patterns). Everything here is new or still undelivered. Same rules as section 3 (outline `#1b1528`, top-left light, max 16 colors, transparent PNG, bottom-center anchor for objects). Put objects in `assets/park/props/`, animated strips and effects in `assets/park/fx/` (frames side by side in one row), small markers in `assets/park/icons/`. After delivering, run `node tools/make_park_manifest.js` and tell me.

### 12.1 Hazard tiles (16 x 16 per frame, 4 frames, seamless, in `fx/`)

Not delivered yet (these were in section 7.2). They are drawn on top of the biome ground, so keep the background transparent where ground should show through, and make the edges blend (irregular, not square).

| id                 | Subject                                                              |
| ------------------ | -------------------------------------------------------------------- |
| `haz-poison_marsh` | murky purple bog with slow bubbles popping, a few toxic green flecks |
| `haz-lava_edge`    | cracks of glowing orange lava on dark rock with rising embers        |
| `haz-thorns`       | low red-brown thorn patch swaying slightly, small sharp spikes       |
| `haz-cold_wind`    | pale blue wind streaks and tiny snow flakes drifting sideways        |

### 12.2 Landmarks (one per biome, two states, in `props/`)

Each biome has one special place the team can study (Standing Stone, Ancient Tree, Heron Rock, Crystal Cavern). They must look special but friendly, and clearly different from normal scenery. `-done` is the same object after it was studied, with a calm glow.

Template:

```
{MASTER STYLE BLOCK} A {SIZE} pixel art landmark for a Pokemon sanctuary expedition: {SUBJECT}. A special, slightly mystical place with a small glowing detail, clearly different from ordinary scenery, a 1 pixel dark outline.
```

| id                                             | Size  | Subject                                                                                                              |
| ---------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------- |
| `lm-standing_stone` / `lm-standing_stone-done` | 32x48 | a tall carved standing stone in a meadow with faded spiral marks; done: the marks glow soft gold                     |
| `lm-ancient_tree` / `lm-ancient_tree-done`     | 48x64 | a huge ancient tree with a wide trunk, hanging roots and tiny lanterns of moss; done: white-green glow in the leaves |
| `lm-heron_rock` / `lm-heron_rock-done`         | 32x48 | a tall rock in shallow water shaped roughly like a heron with a curved neck; done: blue ripples and a soft light     |
| `lm-crystal_cavern` / `lm-crystal_cavern-done` | 48x48 | a cave mouth ringed by large cyan and violet crystals; done: the crystals glow brightly                              |
| `lm-pylon` / `lm-pylon-done`                   | 32x48 | (Power Garden, now an open biome: see 13.4) a metal pylon with coils; done: lit yellow                               |
| `lm-obelisk` / `lm-obelisk-done`               | 32x48 | (Cold Reserve, now an open biome: see 13.4) a frosted ice obelisk; done: pale blue glow                              |

### 12.3 Pickups and ground items (16 x 16, 2 frames bouncing, in `fx/`)

Hidden items the team walks over. Show a tiny shadow under them.

| id                | Subject                                                                    |
| ----------------- | -------------------------------------------------------------------------- |
| `fx/hidden-glint` | a small four-point sparkle, 4 frames (for hidden items found by the Scout) |
| `pickup-berry`    | a single pink-red berry with a leaf                                        |
| `pickup-herb`     | a small green herb sprig                                                   |
| `pickup-coin`     | a gold coin spinning (2 frames)                                            |
| `pickup-stone`    | a small glowing evolution stone, generic gray-blue                         |
| `pickup-ball`     | a small red-white capture ball                                             |
| `pickup-clue`     | a torn paper scrap with a footprint                                        |
| `pickup-bait`     | a pink bait ball                                                           |

### 12.4 Rescue and sighting markers (16 x 16, in `icons/`)

| id               | Subject                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| `mark-injured`   | a small round bubble with a bandage cross, gently pulsing (2 frames) above an injured Pokemon        |
| `mark-rescued`   | a green check inside a heart                                                                         |
| `mark-sighting`  | a small binocular inside a round bubble (rare sighting spot)                                         |
| `mark-objective` | a small flag on a star, shown over the current objective                                             |
| `mark-gate`      | a small arrow pointing right with a gate shape (used on the screen edge to point to the return gate) |
| `mark-landmark`  | a small star over a rock silhouette (edge arrow to a landmark)                                       |
| `mark-leader`    | a small downward-pointing triangle with an outline, 2 frames bobbing (above the team leader)         |

### 12.5 Wild Pokemon mood bubbles (16 x 16, 3 frames each, in `fx/`)

Floating above wild Pokemon so the player reads their temperament and awareness without text.

| id            | Subject                                                       |
| ------------- | ------------------------------------------------------------- |
| `bub-notice`  | a white exclamation shape in a speech bubble (it noticed you) |
| `bub-curious` | a question mark in a bubble                                   |
| `bub-timid`   | two sweat drops and a small trembling mark                    |
| `bub-angry`   | a red angry brow mark with small lines                        |
| `bub-guard`   | a small shield in a bubble (territorial warning)              |
| `bub-calm`    | a soft heart or music note in a bubble                        |
| `bub-sleep`   | two small Z shapes in a bubble                                |

### 12.6 Status effects on Pokemon (24 x 24, 4 frames, in `fx/`)

Drawn over the affected team member or wild Pokemon. Transparent center so the Pokemon stays visible.

| id            | Subject                                                            |
| ------------- | ------------------------------------------------------------------ |
| `stfx-burn`   | small flames licking around the base, orange and yellow            |
| `stfx-poison` | purple bubbles rising with a faint green mist                      |
| `stfx-slow`   | three blue-gray swirl lines and a few falling droplets, heavy look |
| `stfx-soaked` | blue droplets dripping and a small puddle ring                     |
| `stfx-tired`  | two blue Z shapes drifting up and a small sweat drop               |

### 12.7 Ability and action effects (32 x 32 per frame, 6 frames, in `fx/`)

Section 8 already listed five of these; they are still not delivered. The rest are new.

| id                  | Subject                                                            |
| ------------------- | ------------------------------------------------------------------ |
| `fx-ability-spot`   | an expanding scan ring with small sparkles at the edge (Scout)     |
| `fx-ability-soothe` | rising green leaves and small hearts (Healer)                      |
| `fx-ability-forage` | falling berry sparkles and a leaf swirl (Gatherer)                 |
| `fx-ability-calm`   | concentric soft blue rings with a bell-like glint (Charmer)        |
| `fx-ability-power`  | a bright impact star and flying rock chips (Battler)               |
| `fx-bait`           | a pink ring spreading with tiny lure sparkles                      |
| `fx-camp-rest`      | warm rising hearts and sparkles around a fire glow                 |
| `fx-gather`         | a quick pop of sparkle and small leaves where something is picked  |
| `fx-open-bramble`   | orange burst of fire and drifting ash (a Fire-type opens brambles) |
| `fx-open-vines`     | green leaf burst with cut vine pieces                              |
| `fx-open-boulder`   | gray rock chips and a dust puff                                    |
| `fx-open-block`     | a dust cloud and small sliding motion lines                        |
| `fx-open-dirtwall`  | a brown soil puff and small stones                                 |
| `fx-open-gap`       | wooden planks sliding into place with a small thud puff            |
| `fx-open-deepwater` | blue ripples and a small splash ring                               |
| `fx-open-gate`      | yellow electric sparks arcing across the gate                      |

### 12.8 Weather and ambience overlays (seamless, in `fx/`)

Drawn over the whole screen, so they must be mostly transparent and tile seamlessly (test 3 x 3). Keep pixels sparse so the game stays readable.

| id             | Size  | Subject                                                       | Frames |
| -------------- | ----- | ------------------------------------------------------------- | ------ |
| `fx-rain`      | 32x32 | thin slanted blue-white rain streaks, seamless vertical loop  | 4      |
| `fx-snow`      | 32x32 | sparse white flakes drifting down                             | 4      |
| `fx-lightning` | 32x64 | a jagged yellow-white bolt with a small glow (not seamless)   | 3      |
| `fx-fog`       | 64x32 | pale gray dithered fog bands (pixel dither, no soft gradient) | 1      |
| `fx-heat`      | 32x32 | faint wavy white heat-shimmer lines                           | 4      |
| `fx-leaves`    | 32x32 | a few green and orange leaves drifting (forest ambience)      | 4      |
| `fx-petals`    | 32x32 | a few pink petals drifting (meadow ambience)                  | 4      |
| `fx-dust`      | 32x32 | a few drifting dust motes (cave ambience)                     | 4      |

### 12.9 Ground and world markers (in `fx/` and `props/`)

| id                 | Size  | Subject                                                                                         |
| ------------------ | ----- | ----------------------------------------------------------------------------------------------- |
| `mark-camp-radius` | 48x48 | a dotted circle of tiny pixels around a camp showing where resting works (transparent, 1 frame) |
| `trail-step`       | 16x16 | a pair of faint footprints, 2 frames (spawned behind the team)                                  |
| `mark-shadow`      | 16x8  | a soft oval dark shadow (single color at 40 percent alpha) for items and markers                |
| `ring-select`      | 32x16 | a glowing ring around a selected Pokemon, 4 frames pulsing                                      |

### 12.10 Optional: biome terrain for the walk (16 x 16, seamless)

Still optional and later (see 7.6): `ground-a/b/c`, `dirt`, `water` (4 frames), `shore-n/e/s/w` and corners, `wall` (rock or tree wall for the map edge and cave walls) for each biome, using the palettes of section 3. If delivered, the expedition and the park can use them instead of the generated terrain.

### 12.11 Priority for this section

1. **Needed to make the walk readable:** hazards (12.1), mood bubbles (12.5), markers (12.4), pickups (12.3), ability effects (12.7).
2. **Next:** landmarks (12.2), status effects (12.6), weather overlays (12.8).
3. **Polish:** world markers (12.9), obstacle-open effects in 12.7, terrain sets (12.10).

### 12.12 Integration status of section 12 (what to generate next)

| Section                     | Status                                       | Notes                                                                                                                                                                              |
| --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12.1 Hazard tiles           | **not delivered**                            | still code-drawn overlays. Wiring is ready to add in `drawHazards` (render.js) the same way as `drawObstacleTile`.                                                                 |
| 12.2 Landmarks              | **not delivered**                            | the first four biomes draw the generic altar sprite; the six of step 2 have a code-drawn landmark each (13.4); the flag and compass markers are art already.                       |
| 12.3 Pickups, `hidden-glint` | **not delivered**                           | hidden items and the Scout's reveal are code-drawn.                                                                                                                                |
| 12.4 Rescue / sighting markers | **delivered and wired** (7 static images) | see "Expedition markers" in section 11. Optional: the 2-frame versions asked for (`mark-injured`, `mark-leader`) would replace the code pulse and bob.                              |
| 12.5 Mood bubbles           | **not delivered**                            | the wild tags show the temperament as text and its icon.                                                                                                                           |
| 12.6 Status effects         | **not delivered**                            | the HUD chips use `st-*` (delivered); nothing is drawn on the Pokémon.                                                                                                             |
| 12.7 Ability FX             | **not delivered**                            | rings and bursts are drawn by `G.FX`.                                                                                                                                              |
| 12.8 Weather overlays       | **not delivered**                            | tint and particles in code.                                                                                                                                                        |
| 12.9 World markers          | **not delivered**                            | `mark-camp-radius`, `trail-step`, `mark-shadow`, `ring-select`.                                                                                                                    |
| 12.10 Terrain               | **not delivered**                            | optional; the ground is generated.                                                                                                                                                 |

Suggested order to generate next: hazards (12.1), landmarks (12.2), pickups (12.3), mood bubbles (12.5), ability FX (12.7), status effects (12.6), weather (12.8), world markers (12.9).

## 13. New biomes (step 2: Power Garden and Cold Reserve opened, Swamp, Highland, Coast and Desert added)

Ten biomes now exist (`js/park/biomes.js`). The first six (Meadow, Forest, Lake, Cave, Power Garden, Cold Reserve) have their emblem and backdrop; the four new ones, and a lot of what belongs to the last six, have none. EVERYTHING in this section already has a code-drawn version in the game, so each file is an upgrade that can be delivered in any order, one by one (the loader, `js/park/art.js`, needs no change: it reads the manifest). Do NOT touch the PNGs that exist. Same technical rules as sections 2 and 3 (master style block, outline `#1b1528`, light from the top-left, max 16 colours, transparent background, base on the bottom row, generate at 8x and reduce) and the palettes of section 3 (the four new rows are the hues of the code-drawn palettes `G.Tiles.PARK`, so art and ground match).

How the six look and play, so the pictures match the numbers (full table: design doc 3.1 and 5.6):

| Biome        | Land and mood                                              | Weather                                 | Walk hazards                         | Landmark (id)                  |
| ------------ | ---------------------------------------------------------- | --------------------------------------- | ------------------------------------ | ------------------------------ |
| Power Garden | a walled yard of steel, pylons, coils and powered gates    | clear, thunderstorm, static             | static field, poison marsh, lava     | Storm Pylon (`pylon`)          |
| Cold Reserve | snowfields, frozen ponds, ice blocks, pines                | snowfall, flurries, blizzard            | cold wind, thorns                    | Frost Obelisk (`obelisk`)      |
| Swamp        | a mangrove bog: boardwalks, mud, fog, glowing lanterns     | marsh fog, warm rain, thick air         | poison marsh, thorns                 | Heart Mangrove (`heart_mangrove`) |
| Highland     | windswept mountain meadows, cliffs, rock spires, pines     | crisp air, gale, cloud bank, storm      | thin air, cold wind                  | Sky Cairn (`sky_cairn`)        |
| Coast        | a sunny beach, tide pools, palms, shells, a breezy sea     | sea breeze, squall, sea fog, tide storm | crashing surf, thorns                | Tide Arch (`tide_arch`)        |
| Desert       | dunes, cacti, sandstone, one oasis under a hard sun        | scorching sun, clear, dry storm         | scorching sand, lava edge            | Sun Ruin (`sun_ruin`)          |

### 13.1 Order of work (priority)

1. **First:** the four emblems (13.2) and the four backdrops (13.3): they are on screen in the unlock flow, the park chips and the catch scene.
2. **Then:** the six landmarks (13.4: 12 files), the biggest visible gain in the walk.
3. **Then:** the decoration (13.5), starting with the trees and pillars the park generates by itself (`tree-mangrove`, `tree-palm`, `tree-cactus`, `rock-pillar`, `rock-sandstone`) and the items the shop shows first.
4. **Last:** the four hazard strips (13.6) and the optional terrain sets (13.7).

### 13.2 Biome emblems (24 x 24, 4 new assets; `power` and `cold` are in 6.2 and delivered)

Template of 6.2 (the same `{MASTER STYLE BLOCK}` badge, "round medal shape with a dark outline"). Folder `assets/park/biomes/<id>.png`. Until delivered the park shows the type glyph of the biome (`swamp` poison, `highland` fighting, `coast` flying, `desert` ground), always next to the name.

| id         | Scene inside the medal                                                          |
| ---------- | ------------------------------------------------------------------------------- |
| `swamp`    | murky green water with a twisted mangrove, a purple bubble and a tiny firefly   |
| `highland` | a grey rocky peak with a small pine, thin white clouds and a gold pennant       |
| `coast`    | golden sand, a blue wave line, a palm tree and a small white shell              |
| `desert`   | an orange dune with a green cactus under a small hot yellow sun                 |

### 13.3 Scene backdrops (256 x 96, 4 new assets; `power` and `cold` are delivered)

Template of section 8 ("A wide 256x96 pixel art battle backdrop for the {BIOME} biome..."), generate at 1024 x 384. Folder `assets/park/scenes/<id>.png`. Until delivered the catch scene shows a code-drawn backdrop (a sky gradient, the silhouette of the distance and a ground strip, `js/park/art-ui.js` `sceneFallback`). Ground row at the bottom 30 pixels, distant shapes at the top, calm colours.

| id         | Distance (two parallax layers) and the ground strip                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `swamp`    | mangrove roots and hanging moss, grey-green mist; a muddy ground strip with a few reeds and a puddle              |
| `highland` | grey peaks with white caps and green slopes under thin clouds; a short mountain-grass strip with small rocks      |
| `coast`    | a bright sea horizon with a distant island and a small lighthouse, palms at the edge; a golden beach with shells  |
| `desert`   | layers of orange dunes and flat mesas under a pale sun; a sandy strip with pebbles and one small cactus           |

### 13.4 Landmarks (6 biomes x 2 states, in `props/`)

Same template and rules as 12.2 ("a special, slightly mystical place with a small glowing detail"); `-done` is the same object after the survey, with a calm glow, same size and base position. The walk looks for `props/lm-<id>.png` and `props/lm-<id>-done.png` (the id is the `lm` of `js/explore/config.js` `BIOMES`); until then it draws the code-drawn look. The first four biomes keep the generic altar until 12.2 is delivered.

| id                                                 | Size  | Subject                                                                                                         | Frames |
| -------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------- | ------ |
| `lm-pylon` / `lm-pylon-done`                       | 32x48 | a tall steel lattice pylon with three blue insulator coils on a cross-arm; done: the coils lit yellow with sparks | 1      |
| `lm-obelisk` / `lm-obelisk-done`                   | 32x48 | a tall frosted ice obelisk with three carved rings and a pointed tip on a snowy base; done: pale blue glow       | 1      |
| `lm-heart_mangrove` / `lm-heart_mangrove-done`     | 48x64 | an enormous mangrove with arched stilt roots and a heart-shaped hollow in the trunk; done: fireflies and a soft green glow | 1 |
| `lm-sky_cairn` / `lm-sky_cairn-done`               | 32x48 | a stack of five flat grey stones, narrowing upward, with a small red pennant on a pole; done: a gold pennant and a pale light column | 1 |
| `lm-tide_arch` / `lm-tide_arch-done`               | 48x48 | a natural sandstone sea arch standing in shallow blue water with white foam at its feet; done: aqua ripples and a glow under the arch | 1 |
| `lm-sun_ruin` / `lm-sun_ruin-done`                 | 48x48 | three broken sandstone columns with a fallen lintel and a round sun disc between them; done: the disc glows gold  | 1      |

### 13.5 Park decoration of one biome each (the edit mode catalog of step 2)

Sizes are the `art` cell of `js/park/decor-config.js`; all have the base on the bottom row. Variants `-a`, `-b`, `-c` differ clearly in silhouette. Place them in `assets/park/props/`. The tree, the pillar and the cairn also stand in for the seeded scenery of their biome's park (a seeded tree is a `tree-mangrove`, `tree-palm`, `tree-cactus` or `tree-pine` once it is picked up and moved).

| id (variants `-a`, `-b`, `-c`) | Size  | Subject                                                                    | Biome           |
| ------------------------------ | ----- | -------------------------------------------------------------------------- | --------------- |
| `tree-mangrove`                | 32x48 | a mangrove with a thin round canopy on arched stilt roots                  | Swamp           |
| `mangrove-root`                | 24x20 | a tangle of low arched roots in shallow water                              | Swamp           |
| `reed-cattail`                 | 16x24 | tall reeds with brown cattail heads                                        | Swamp, Lake     |
| `bush-fern`                    | 20x16 | a fan of green fern fronds                                                 | Swamp, Forest   |
| `rock-pillar`                  | 24x40 | a tall grey stone spire with strata lines                                  | Highland        |
| `rock-cairn`                   | 16x24 | a small stack of four stones, narrowing upward                             | Highland, Cold  |
| `flower-alpine`                | 16x16 | three small violet and white mountain flowers                              | Highland, Cold  |
| `tree-palm`                    | 32x48 | a coconut palm with a leaning ringed trunk and drooping fronds             | Coast, Desert   |
| `driftwood`                    | 24x16 | a weathered log with a short branch                                        | Coast, Swamp, Lake |
| `shells`                       | 16x16 | two or three pink and cream scallop shells                                 | Coast           |
| `tree-cactus`                  | 32x48 | a saguaro cactus with two raised arms and a pink flower                    | Desert          |
| `bush-cactus`                  | 24x24 | a round barrel cactus with ribs and a small pink flower                    | Desert          |
| `rock-sandstone`               | 24x40 | a wind-carved sandstone pillar with a wider cap                            | Desert          |
| `bones`                        | 16x16 | bleached animal bones: a skull and a few ribs                              | Desert, Cave    |
| `tumbleweed`                   | 16x16 | a round ball of dry brown brush                                            | Desert          |

| id                                                                                        | Subject                                                                    |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `tesla-coil` (24x40)                                                                      | a steel Tesla coil with a stack of metal rings and a glowing blue sphere on top (Power Garden) |
| `pylon` (24x48)                                                                           | a small steel lattice pylon with blue insulators (Power Garden)            |
| `ice-pillar` (24x40)                                                                      | a glittering ice spire (Cold Reserve)                                      |
| `igloo` (32x32)                                                                           | a snow-block igloo with a dark arched door (Cold Reserve)                  |
| `lamp-bog` (24x24)                                                                        | a wooden post with a pale green will-o-wisp lantern (Swamp)                |
| `mud-wallow` (32x32)                                                                      | a round pit of brown mud with bubbles (Swamp)                              |
| `climbing-wall` (32x24)                                                                   | a stone climbing wall in a wooden frame with coloured holds (Highland)     |
| `wind-banner` (16x32)                                                                     | a tall pole with a violet and white banner flying (Highland, Coast)        |
| `hot-spring` (32x32)                                                                      | a round stone-rimmed pool of turquoise steaming water (Cold Reserve, Highland) |
| `beach-umbrella` (24x32)                                                                  | a red and white striped beach umbrella (Coast)                             |
| `tide-pool` (32x32)                                                                       | a sand-rimmed rock pool with an orange starfish (Coast)                    |
| `beacon` (16x40)                                                                          | a small red and white striped light tower with a glowing lamp (Coast)      |
| `shade-awning` (32x32)                                                                    | a striped sand-and-orange canvas awning on two wooden poles (Desert)       |

### 13.6 Hazards of the new biomes (16 x 16, 4 frames in one row, looping, in `tiles/`)

Same rules as 7.2 (seamless, a flat tile seen from above). The walk draws code-drawn overlays today (12.1).

| id                 | Subject                                                              |
| ------------------ | -------------------------------------------------------------------- |
| `haz-static_field` | yellow-tinted ground with short white-blue sparks flickering         |
| `haz-hot_sand`     | orange sand with rippling heat lines and a few glowing embers        |
| `haz-thin_air`     | a pale blue veil with slow white wisps drifting across               |
| `haz-surf`         | blue shallow water with a white foam line rolling in and out         |

### 13.7 Optional terrain sets (later)

The ground of each biome is painted in code from `G.Tiles.PARK` / the arena palettes. If you ever want hand-made ground, section 7.6 and 12.10 apply (`ground-a/b/c`, `dirt`, `water` 4 frames, `shore-n/e/s/w`, corners, `wall`) with these notes per biome:

| Biome        | Ground and wall                                                        | Water                                   |
| ------------ | ---------------------------------------------------------------------- | --------------------------------------- |
| Power Garden | dark metal plates `#4a4840` with yellow cable lines; wall: riveted steel | yellow spark pools                      |
| Cold Reserve | packed snow `#b8cfe0` with ice patches; wall: blue-grey ice cliff      | frozen pond with cracks                 |
| Swamp        | olive mud `#4b5b36` with moss and puddles; wall: dark root tangle      | dark green bog water with algae         |
| Highland     | short alpine grass `#6f8c63` with stones; wall: grey layered cliff     | cold blue tarn                          |
| Coast        | golden sand `#dcc78c` with shell flecks; wall: pale cliff rock         | bright sea with foam shore              |
| Desert       | dune sand `#cba360` with ripple lines; wall: red sandstone layers      | small clear oasis                       |

### 13.8 Suggested order (10 batches)

1. Emblems `swamp`, `highland`, `coast`, `desert` (4 files).
2. Backdrops `swamp`, `highland`, `coast`, `desert` (4 files).
3. Landmarks `lm-heart_mangrove`, `lm-sky_cairn`, `lm-tide_arch`, `lm-sun_ruin`, then `lm-pylon`, `lm-obelisk` (12 files with the `-done` states).
4. Trees of the four new biomes: `tree-mangrove`, `tree-palm`, `tree-cactus` (3 x 3 variants).
5. Pillars and rocks: `rock-pillar`, `rock-sandstone`, `rock-cairn` (3 x 3).
6. Small scenery: `mangrove-root`, `reed-cattail`, `bush-fern`, `flower-alpine`, `driftwood`, `shells`, `bush-cactus`, `bones`, `tumbleweed` (9 x 3).
7. Functional items: `lamp-bog`, `mud-wallow`, `climbing-wall`, `beach-umbrella`, `tide-pool`, `beacon`, `shade-awning`.
8. Terrain items: `hot-spring`, `wind-banner`, `tesla-coil`, `pylon`, `ice-pillar`, `igloo`.
9. Hazard strips (4 files).
10. Optional terrain sets (13.7).

### 13.9 Integration status (what is delivered and what is missing)

| Group                                        | Asked | Delivered | Missing                                                            |
| -------------------------------------------- | ----- | --------- | ------------------------------------------------------------------ |
| `biomes/` emblems of the four new biomes     | 4     | 0         | `swamp`, `highland`, `coast`, `desert` (the type glyph meanwhile)  |
| `scenes/` backdrops of the four new biomes   | 4     | 0         | `swamp`, `highland`, `coast`, `desert` (a code-drawn gradient meanwhile) |
| `biomes/` and `scenes/` of `power` and `cold` | 4    | 4         | none (delivered with the first pack)                               |
| `props/` landmarks `lm-*` and `-done`        | 12    | 0         | all (code-drawn looks meanwhile; the first four biomes keep the altar) |
| `props/` decoration of step 2                | 58 files (28 items) | 0 | all (code-drawn sprites meanwhile)                         |
| `tiles/` hazards `haz-*` of the new biomes   | 4     | 0         | all (code-drawn overlays)                                          |

`node tools/park_art_coverage.js` prints the same count as "step 2 art not delivered yet: 78 of 78 ids" (4 emblems, 4 backdrops and 70 props: 12 landmark files and 58 decoration files; the hazards are not in the pack check, like the four older ones). After delivering run `node tools/prepare_park_art.js` as in section 11.

## 14. Eggs, Nursery and traits (step 3: breeding)

The Nursery, eggs and inherited traits are in the game and drawn **in code** (`js/park/egg-art.js`: a pixel egg whose colours come from the species' primary type and whose spots follow its Pokédex number, a cream mystery egg with a gold "?", three crack stages, the hatch flash, and 12 x 12 icons for the egg and the six traits). Everything in this section is OPTIONAL art that replaces those pictures id by id as soon as a file is delivered (no code change): `js/park/art.js` already knows the cells (`props/egg-*` 24 x 24, `fx/fx-hatch` 256 x 32, `icons/*` 16 x 16) and `js/park/art-ui.js` maps the icon ids. Same master style block (section 2) and technical specs (section 3). Run `node tools/prepare_park_art.js` after adding files.

### 14.1 Order of work (priority)

1. **First:** `egg-mystery` and the 18 typed eggs (14.2, 14.3): they are on screen in the Nursery for every egg.
2. **Then:** `fx-hatch` (14.4), the biggest moment of the feature, and `icon-egg` (14.5, the Park popup card and the Nursery headers).
3. **Last:** the six trait icons (14.5) and the three crack stages (14.3).

### 14.2 Eggs by type (24 x 24, 18 assets, `props/egg-<type>.png`)

Template:

```
{MASTER STYLE BLOCK} A single {TYPE}-type Pokemon egg standing upright on the ground (pointed end up, round wide bottom), {SUBJECT}, 24x24 pixels, the bottom center of the egg on the bottom row of the cell, one soft highlight on the upper left, transparent background, no nest, no shadow.
```

The game picks the file by the species' PRIMARY type; the spots of the code-drawn egg depend on the dex number (six patterns), so one picture per type is enough. Ground-anchored art (bottom centre on the base point, like the props).

| id             | Subject                                                                  |
| -------------- | ------------------------------------------------------------------------ |
| `egg-normal`   | a cream egg with a beige band and two tan freckles                       |
| `egg-fire`     | an orange egg with a red flame-shaped marking near the bottom            |
| `egg-water`    | a blue egg with a darker blue wave stripe and a white droplet spot       |
| `egg-grass`    | a green egg with dark green leaf-shaped spots                            |
| `egg-electric` | a yellow egg with a brown zigzag lightning band                          |
| `egg-ice`      | a pale cyan egg with white crystal facets and a frosty rim               |
| `egg-fighting` | a red-brown egg with two dark bruise-like patches and a pale scar        |
| `egg-poison`   | a purple egg with violet bubbles and a toxic green drip                  |
| `egg-ground`   | a sandy brown egg with layered earth stripes and pebbles                 |
| `egg-flying`   | a light blue-grey egg with white feather-shaped swirls                   |
| `egg-psychic`  | a pink egg with a magenta spiral and a tiny gold star                    |
| `egg-bug`      | a lime green egg with dark segment lines like a beetle shell             |
| `egg-rock`     | a grey-tan egg with a rough chipped surface and darker rock flecks       |
| `egg-ghost`    | a dusky purple egg with a faint pale swirl and two small eye-like dots   |
| `egg-dragon`   | an indigo egg with orange scale-like spots and a golden stripe           |
| `egg-dark`     | a dark brown-grey egg with black jagged patches and red flecks           |
| `egg-steel`    | a silver-blue metallic egg with riveted bands and a bright glint         |
| `egg-fairy`    | a soft pink egg with white sparkles and a small heart marking            |

### 14.3 Mystery egg and crack stages (24 x 24, 4 assets, `props/`)

Same template as 14.2 (single egg, upright, bottom centre on the base row). The mystery egg is what the player sees while the species is not discovered yet (and always for the mystery eggs of expeditions). The crack stages are one NEUTRAL cracked egg (a cream egg) each: they are used for the mystery egg's hatch scene; a typed egg keeps its code-drawn cracks in its own colours.

| id             | Subject                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------- |
| `egg-mystery`  | a neutral cream egg with a small golden question mark in the middle and a white glint      |
| `egg-crack-1`  | the cream egg with one short dark zigzag crack near the top                                |
| `egg-crack-2`  | the cream egg with a longer crack across the upper half and a tiny chip missing            |
| `egg-crack-3`  | the cream egg with cracks nearly all around, a gap letting warm yellow-white light through |

### 14.4 Hatch flash (32 x 32 per frame, 8 frames in one row = a 256 x 32 sheet, `fx/fx-hatch.png`)

Template of section 8 (effects): "{MASTER STYLE BLOCK} A 32x32 pixel animation frame strip of 8 frames side by side, left to right: {SUBJECT}, transparent background, centred in every frame."

| id         | Size            | Subject                                                                                                                       | Frames |
| ---------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------ |
| `fx-hatch` | 32x32 per frame | a burst of warm white-gold light from a point: a bright core that grows, a spreading ring and eight thin rays, fading out at the end | 8      |

### 14.5 Icons (16 x 16, 7 assets, `icons/`)

Template of 6.1 ("A tiny 16x16 pixel icon of {SUBJECT}, bright fill on a transparent background, readable on a dark blue interface, bold simple shapes."). The six trait icons are shown beside the trait name (profile, the newborn's card, the Pokédex entry, the pair-up preview).

| id                     | Subject                                                              |
| ---------------------- | -------------------------------------------------------------------- |
| `icon-egg`             | a small cream egg with golden freckles and a white glint             |
| `trait-quick_bond`     | a red heart with two tiny white sparkles (friendship grows faster)    |
| `trait-keen_scout`     | a watchful eye with a blue iris and a small bright pupil glint        |
| `trait-swift_recovery` | a green plus sign with a small swoosh behind it (recovers faster)     |
| `trait-green_thumb`    | a young green sprout with two leaves rising from a brown soil mound   |
| `trait-bright_mind`    | a golden four-pointed star with a small white centre                  |
| `trait-sunny_mood`     | a small round yellow sun with short orange rays                       |

### 14.6 Integration status (what is delivered and what is missing)

| Group                                      | Asked | Delivered | Missing                                                                 |
| ------------------------------------------ | ----- | --------- | ----------------------------------------------------------------------- |
| `props/` typed eggs `egg-<type>`           | 18    | 0         | all (the code-drawn eggs of `js/park/egg-art.js` meanwhile)             |
| `props/` `egg-mystery`, `egg-crack-1..3`   | 4     | 0         | all (code-drawn cream egg, "?" and cracks meanwhile)                    |
| `fx/` `fx-hatch` (8 frames, 256 x 32)      | 1     | 0         | the sheet (a code-drawn burst meanwhile)                                |
| `icons/` `icon-egg`, `trait-*`             | 7     | 0         | all (12 x 12 code-drawn icons in `egg-art.js` meanwhile)                |

`node tools/park_art_coverage.js` prints "step 3 art (eggs) not delivered yet: 30 of 30 ids" for these. A delivered `egg-<type>` replaces the code-drawn egg in the Nursery, the pair-up preview and the hatch scene; a typed crack stage is never replaced (only the neutral `egg-crack-*` of the mystery egg).

**Ship note (all 30 ids are optional).** The game ships complete with the code-drawn eggs, crack stages, hatch flash and 12 x 12 trait icons of `js/park/egg-art.js`; nothing waits for these files. Shipping with none, some or all of them is safe. Order of value if you generate only a few: the 18 typed eggs first (they are seen most), then `icon-egg` and the six `trait-*` icons, then `egg-mystery` with `egg-crack-1..3`, then `fx-hatch` (the least needed: the code-drawn burst reads well). `node tools/park_art_coverage.js` prints the live count ("step 3 art (eggs) not delivered yet ... N of 30 ids"). To deliver: put the PNGs in `assets/park/props`, `fx` and `icons`, run `node tools/prepare_park_art.js` then `node tools/make_park_manifest.js`, and re-run the coverage tool; a typed crack stage is never replaced (only the neutral `egg-crack-*` of the mystery egg is). The release uploads the whole `assets/park/` folder (`ready/`, `manifest.js` and `manifest.json` included). Tuning, the mystery-egg flag and the plot constraint are in section 7.3 of the design doc.

## 15. Shiny encounters (step 4: shiny Pokémon on expeditions)

Shiny Pokémon (a rare, lucky version with different colours) can appear on expeditions and hatch from eggs; the game ships complete with **no shiny-specific art**: the shiny Pokémon use the shiny sprite sheets that already exist for 958 of the 967 species (`assets/pokemon/{dex}/s/`), and everything around them is drawn **in code** (`js/park/shiny-fx.js` for the park, `js/explore/render.js` for the walk, the gold star of `js/ui/icons.js`, CSS stars in the catch scene). Everything in this section is OPTIONAL art that replaces those pictures id by id as soon as a file is delivered (no code change): `js/park/art.js` already knows the cells (`fx/fx-shiny-glint` 192 x 32, `fx/fx-shiny-reveal` 256 x 32, `icons/icon-shiny` 16 x 16, `items/badge-shiny` 24 x 24) and `js/park/art-ui.js` maps the icon names `shiny` and `badge-shiny`. Same master style block (section 2) and technical specs (section 3). Run `node tools/prepare_park_art.js` after adding files.

### 15.1 Order of work (priority)

1. **First:** `icon-shiny` (15.3): it is the star on every shiny's name tag, profile, Storage card, Pokédex cell and filter.
2. **Then:** `fx-shiny-glint` (15.2): the sparkle that peeks through the fog of the walk and glints on a shiny resident.
3. **Last:** `badge-shiny` (15.3, the catch scene badge) and `fx-shiny-reveal` (15.2, the catch and hatch reveal).

### 15.2 Effects (32 x 32 per frame, frames side by side in one row, `fx/`)

Template of section 8: "{MASTER STYLE BLOCK} A 32x32 pixel animation frame strip of {N} frames side by side, left to right: {SUBJECT}, transparent background, centred in every frame, additive-friendly: bright warm-white and pale-gold colours only, no dark pixels except a thin darker-gold outline."

| id                | Sheet size | Subject                                                                                                                                                                                              | Frames |
| ----------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `fx-shiny-glint`  | 192 x 32   | a four-pointed star glint with long thin points and a soft glow: it grows from a dot, shines at full size with a small cross flare, shrinks and rotates a quarter turn over the six frames, then loops | 6      |
| `fx-shiny-reveal` | 256 x 32   | a burst of sparkle for the moment a shiny joins: a bright core, eight small four-pointed stars flying outwards on rays, a thin ring, then drifting sparkles fading out (it plays once)                 | 8      |

The game draws the glint ADDITIVELY (the dark outline is not needed; a plain white-gold star on transparent is best) over the Pokémon in the walk (small, near its feet and head), on a shiny resident of the park and in the catch scene; with the "less shaking and flashing" setting or a reduced-motion system it shows a single still frame (the third).

### 15.3 Icons (`icons/` 16 x 16 and `items/` 24 x 24)

Template of 6.1 ("A tiny 16x16 pixel icon of {SUBJECT}, bright fill on a transparent background, readable on a dark blue interface, bold simple shapes.").

| id            | Size    | Subject                                                                                                                                  |
| ------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `icon-shiny`  | 16 x 16 | a gold four-pointed sparkle star with a smaller second sparkle at its upper right and a white centre (replaces the red star of the games) |
| `badge-shiny` | 24 x 24 | a round gold medal with a bright four-pointed star in the middle and three tiny sparkles around it, a short ribbon below                 |

The icon is shown at 12 to 18 pixels beside a name (it must read at 12); the badge sits in the corner of the catch scene of a shiny.

### 15.4 Integration status (what is delivered and what is missing)

| Group                                        | Asked | Delivered | Missing                                                            |
| -------------------------------------------- | ----- | --------- | ------------------------------------------------------------------ |
| `fx/` `fx-shiny-glint`, `fx-shiny-reveal`     | 2     | 0         | both (the code-drawn star glint and burst meanwhile)               |
| `icons/` `icon-shiny`, `items/` `badge-shiny` | 2     | 0         | both (the code-drawn red star of `js/ui/icons.js` meanwhile)       |

`node tools/park_art_coverage.js` prints "step 4 art (shiny encounters) not delivered yet: 4 of 4 ids". Shipping with none, some or all of them is safe: nothing waits for these files. A delivered `icon-shiny` also replaces the star of the Survivor link (the Pokédex star of a species owned shiny in PokéSurvivor), which uses the same icon name.

**Sound is not art:** the shiny chime, jingles and cry shimmer are synthesized in `js/park/sfx.js` and `js/park/cries.js` (events `walk.shiny`, `walk.shinyGone`, `catch.shiny`, `shiny.join`); the owner's own recordings of the species cries (`assets/park/cries/`) stay possible and are not shiny-specific.

## 16. The research tree (step 5: the Research Lab and its four branches)

The Research Lab and the research tree (design doc 3.3 and 8.4) ship complete with **one piece of optional art**: four 16 x 16 icons, one per branch of the tree. The Lab's own building art is **already in the pack and delivered** (section 7: `buildings/research-lab.png` and `buildings/research-lab-construction.png`, the plot of the map and the Land card use it), and `icons/res-research` (the book) is the research currency icon everywhere. Every icon below has a 12 x 12 code-drawn glyph in `js/park/art-ui.js` that is used until a file is delivered (`G.Icons.UI['research-habitat']`...), so a missing file is a to-do, never a gap. The nodes themselves have no art of their own: a node shows its branch's icon and text. Same master style block (section 2) and technical specs (section 3). Run `node tools/prepare_park_art.js` and `node tools/make_park_manifest.js` after adding files.

### 16.1 Icons (16 x 16, 4 assets, `icons/`)

Template of 6.1 ("A tiny 16x16 pixel icon of {SUBJECT}, bright fill on a transparent background, readable on a dark blue interface, bold simple shapes.").

| id                 | Size    | Subject                                                                                                  |
| ------------------ | ------- | -------------------------------------------------------------------------------------------------------- |
| `research-habitat` | 16 x 16 | a small green tree on a brown trunk with a white highlight (habitat science: space, comfort, climate)     |
| `research-field`   | 16 x 16 | a round blue magnifying glass with a white lens and a short handle (field research: routes, clues, tracking) |
| `research-care`    | 16 x 16 | a red heart with a white plus sign in the middle (care and medicine: recovery, treatment, happiness)       |
| `research-ops`     | 16 x 16 | a gold and silver gear with a round hole (park operations: flow, construction, storage, energy)           |

The icon is shown at 14 to 18 pixels beside the name of a branch (it must read at 14).

### 16.2 Integration status (what is delivered and what is missing)

| Group                  | Asked | Delivered | Missing                                                              |
| ---------------------- | ----- | --------- | -------------------------------------------------------------------- |
| `icons/` `research-*`  | 4     | 0         | all four (the 12 x 12 code-drawn glyphs of `js/park/art-ui.js` meanwhile) |

`node tools/park_art_coverage.js` prints "step 5 art (research tree) not delivered yet: 4 of 4 ids". Shipping with none, some or all of them is safe: nothing waits for these files. (The Lab's picture is `buildings/research-lab`, not a `props/` file: there is nothing to add for the building.)

## 17. Legends: shrines and trust scene (step 6: the legend trails)

The legend trails (design doc 9.3) ship complete with **optional art only**: ten Guardian shrines, one aura strip, the crown icon and seven clue icons (19 ids). Every one has a code-drawn version that is used until a file is delivered (`js/park/decor-art.js` for the shrines, `js/explore/render.js` for the aura, `js/explore/markers.js` and the glyphs of `js/park/art-ui.js` for the icons), so a missing file is a to-do, never a gap. (The numbering follows section 16: the research tree took 16.) Same master style block (section 2) and technical specs (section 3). Run `node tools/prepare_park_art.js` and `node tools/make_park_manifest.js` after adding files.

### 17.1 Order of work (priority)

1. **First:** the ten shrines (17.2): the player buys and places one, it is the visible goal of step 5.
2. **Then:** `icon-legend` and the clue icons (17.4): the crown marks every guardian (compass, tag, alert, cards), the fragments make the collage of each trail.
3. **Last:** `fx-guardian-aura` (17.3): the calm glow under the guardian on the walk.

### 17.2 Guardian shrines (props, 48 x 48, 10 assets, `props/guardian-shrine-<biome>.png`)

Template of 7.4 ("{MASTER STYLE BLOCK} A 48x48 pixel game object, drawn with its base at the bottom centre, on a transparent background: {SUBJECT}."). It is a **3 x 3 tile** solid object (the game anchors the bottom centre on the base point of the footprint). One look per biome (no a/b/c variants). Each is the same idea in the biome's own materials: a low stone dais, two slim pillars and a shallow bowl or altar between them holding a soft pale-gold light, calm and a little mysterious (a place, never a statue of a Pokémon).

| id                         | Biome     | Subject                                                                                                        |
| -------------------------- | --------- | -------------------------------------------------------------------------------------------------------------- |
| `guardian-shrine-meadow`   | Meadow    | a pale grey stone dais with flowers growing between the slabs, two pillars wound with small white flowers       |
| `guardian-shrine-forest`   | Forest    | a mossy stone dais under a low arch of roots, two bark-wrapped pillars, ferns at the base                       |
| `guardian-shrine-lake`     | Lake      | a stone dais half in the shallows with a ring of water around it, two pillars with reeds, a shell-like bowl      |
| `guardian-shrine-cave`     | Cave      | a rough dark stone dais with crystals growing at its edges, two stalagmite pillars, a crystal bowl              |
| `guardian-shrine-power`    | Power Garden | a steel and stone dais with a coil on each pillar, a small spark glowing in the bowl, a yellow cable underfoot |
| `guardian-shrine-cold`     | Cold Reserve | a dais of pale blue ice-stone with snow on its edge, two icicle pillars, a frosted bowl                      |
| `guardian-shrine-swamp`    | Swamp     | a dark wet stone dais ringed with cattails, two twisted mangrove-root pillars, a marsh-lantern glow            |
| `guardian-shrine-highland` | Highland  | a stack of weathered stone slabs like a cairn, two tall stone pillars with a pennant, a windswept bowl         |
| `guardian-shrine-coast`    | Coast     | a pale driftwood and stone dais with shells on it, two pillars of white coral stone, a tide-pool bowl          |
| `guardian-shrine-desert`   | Desert    | a sandstone dais with carved lines, two warm-orange pillars with a wide cap, a bowl of glowing sand            |

The shrine is drawn like any placed object (shadow under it, depth by its base); it must read at 48 x 48 against the biome's ground and stay inside the footprint (no overhang past 3 tiles).

### 17.3 Effect (32 x 32 per frame, frames side by side in one row, `fx/`)

Template of section 8: "{MASTER STYLE BLOCK} A 32x32 pixel animation frame strip of {N} frames side by side, left to right: {SUBJECT}, transparent background, centred in every frame, additive-friendly: bright warm-white and pale-gold colours only, no dark pixels, no outline."

| id                | Sheet size | Subject                                                                                                                                                         | Frames |
| ----------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `fx-guardian-aura` | 256 x 32  | a calm round glow with a faint ring: it breathes slowly from a soft dim disc to a brighter disc with a thin halo and back (a seamless loop), a few tiny motes drifting up | 8      |

The game draws it ADDITIVELY under the guardian on the walk and over a code-drawn glow in the trust scene's backdrop; with "less shaking and flashing" on it shows the first frame only.

### 17.4 Icons (`icons/`, 16 x 16, 8 assets)

Template of 6.1 ("A tiny 16x16 pixel icon of {SUBJECT}, bright fill on a transparent background, readable on a dark blue interface, bold simple shapes.").

| id                | Size    | Subject                                                                                                            |
| ----------------- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| `icon-legend`     | 16 x 16 | a small gold crown with three points and a pale glow behind it (the mark of a guardian and of the Legend trails)    |
| `clue-sighting`   | 16 x 16 | a torn corner of a map with a blue binocular symbol (a rare sighting)                                               |
| `clue-landmark`   | 16 x 16 | a torn corner of a map with a purple standing stone and a small flag (the landmark)                                 |
| `clue-rescue`     | 16 x 16 | a torn corner of a note with a red heart and a small bandage (a helped Pokémon)                                     |
| `clue-rare`       | 16 x 16 | a torn corner of a note with a gold star (a rare friend)                                                            |
| `clue-rough`      | 16 x 16 | a torn corner of a note with a small campfire under a grey rain cloud (a camp in rough weather)                     |
| `clue-haul`       | 16 x 16 | a torn corner of a note with a brown satchel full of berries (the full haul)                                        |
| `clue-new`        | 16 x 16 | a torn corner of a note with a book and a sparkle (a new face)                                                      |

The clue icons share one idea (a torn piece of paper, tilted a little, with its subject) so the collage of a trail looks like one board. The crown is shown at 12 to 18 pixels (it must read at 12); a clue at 16 to 22.

### 17.5 Integration status (what is delivered and what is missing)

| Group                                | Asked | Delivered | Missing                                                                  |
| ------------------------------------ | ----- | --------- | ------------------------------------------------------------------------ |
| `props/` `guardian-shrine-<biome>`   | 10    | 0         | all ten (the code-drawn dais and pillars of `js/park/decor-art.js` meanwhile) |
| `fx/` `fx-guardian-aura`             | 1     | 0         | it (the code-drawn glow meanwhile)                                        |
| `icons/` `icon-legend`, `clue-<kind>` | 8     | 0         | all eight (the crown and the glyphs of `js/park/art-ui.js` meanwhile)     |

`node tools/park_art_coverage.js` prints "step 6 art (legend trails) not delivered yet: 19 of 19 ids". Shipping with none, some or all of them is safe: nothing waits for these files.

## 18. The favourite partner (step 7: one optional icon)

The favourite partner (design doc 6.2) wears a small heart over its head in the park scene. It is **code-drawn** (`js/park/bubbles.js`, the game's own pixel heart, still with the calm setting) and the speech bubble and its tail are code-drawn too (they are text on a shape, no picture is needed). One picture can replace the heart; nothing waits for it.

### 18.1 Icon (`icons/`, 16 x 16, 1 asset)

Template of 6.1 ("A tiny 16x16 pixel icon of {SUBJECT}, bright fill on a transparent background, readable on a dark blue interface, bold simple shapes.").

| id             | Size    | Subject                                                                                                                  |
| -------------- | ------- | ------------------------------------------------------------------------------------------------------------------------ |
| `mark-partner` | 16 x 16 | a warm pink-red heart with a small white highlight and a thin dark outline, centred (the mark over the favourite partner) |

The scene draws it at 16 px over the head (or over the name plate while the Pokémon is picked), bobbing a little (still with calm); it must read on grass, sand and snow, so keep the outline.

### 18.2 Integration status (what is delivered and what is missing)

| Group                      | Asked | Delivered | Missing                                              |
| -------------------------- | ----- | --------- | ---------------------------------------------------- |
| `icons/` `mark-partner`    | 1     | 0         | it (the code-drawn heart of `bubbles.js` meanwhile)  |

`node tools/park_art_coverage.js` prints "step 7 art (favourite partner, optional) not delivered yet: 1 of 1 ids". After delivering, run `node tools/make_park_manifest.js` and `node tools/prepare_park_art.js`; the scene picks the picture up by itself (`G.Park.Art.image("icons", "mark-partner")`).
