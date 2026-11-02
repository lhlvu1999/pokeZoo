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

Scene backdrops for the catch scene (256 x 96, one per biome, ground row at the bottom 30 pixels, soft distant shapes at the top): `scenes/meadow.png`, `scenes/forest.png`, `scenes/lake.png`, `scenes/cave.png`, `scenes/power.png`, `scenes/cold.png`. Prompt:

```
{MASTER STYLE BLOCK} A wide 256x96 pixel art battle backdrop for the {BIOME} biome seen from the side: distant hills or trees or rocks in two layers of parallax, a flat walkable ground strip in the bottom third, calm colors so characters stand out, no characters.
```

## 9. Priority

1. **Now (blocks clarity in play):** balls (6.9), resources and statuses (6.5, 6.7), navigation icons (6.1), roles (6.3), obstacles (7.1) and resource sites (7.3).
2. **Next:** evolution items (6.10), biome emblems (6.2), weather (6.6), abilities (6.8), hazards (7.2), buildings (7.5).
3. **Edit mode and polish:** park decoration and furniture (7.4), effects (8), scene backdrops, optional terrain sets (7.6).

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
| `props/` decoration and furniture (7.4)                                                                                                                                | 70 (every catalog item)                                                   | the edit mode and the seeded scenery of the park maps; the walk's trees (`tree-oak`, `rock-crystal` or `tree-dead` by biome) and rocks (`rock-large`)                                                                                                                                                                                  |

**Delivered but not used yet:** the `workshop`, `research-lab`, `nursery`, `training-yard`, `conservation-office` and `trade-station` buildings and their `-construction` art (12 files: the park only has three buildings, and the Workshop is a popup, not a plot); the icons listed above as "not shown anywhere yet"; `fence-corner` and the turned fences (only the straight rail, the gate and the post use the art); the `path-*` tiles have a transparent margin, so a run of them shows the ground between the tiles.

**Missing (not delivered):**

- `fx/hidden-glint` (animated sparkle, 4 frames of 16 x 16 side by side: a 64 x 16 sheet; sections 7.3 and 12.3 both place it in `fx/`, not in `props/`). The walk keeps its code-drawn marker. It is the one `fx/` id the coverage tool asks for by name (257 ids in all: 256 delivered, 1 missing; the nine icons `bag`, `storage` and `mark-*` delivered later are part of it now), and it is part of the `fx/` group below.
- the rest of the `fx/` group (section 8: evolution, knock-out, ability effects, rain and snow, heart, ball throw / open / shake / caught) and `haz-*` hazard animations (7.2 and 12.1): hazards stay code-drawn; the throw of the ball has no animation art.
- everything of section 12 (landmarks, pickups, markers, mood bubbles, status effects, weather overlays, ground markers, terrain sets) and the optional biome terrain pieces of 7.6.
- `grass-tuft` (the seeded tall grass, 20x17; an extra id with no art in the pack).

**Things to regenerate or fix** (found while wiring; none blocks the game): the `-construction` buildings keep a thin magenta fringe at some edges (chroma key not fully removed); the walk's obstacle tiles are 16x16 objects with a margin, so a row of `gap` or `deepwater` tiles shows square frames instead of one connected shape; the trees fill only the lower 55 to 70 percent of their 32x48 cell (the rest is empty); the buildings are about 80 px wide on a 64 px plot, so seeded trees next to a plot overlap their roofs.

Without a manifest entry, a missing file or an empty manifest the game is exactly as before (code-drawn art, no request, no error). A page opened from `file:` (double-click) uses the prepared files; if it also lacks `manifest.js` it has no art and draws everything in code. `tools/smoke_park.js` checks all of this in a real browser (`SMOKE_PLOTS=file|http`, see its header).

**Icons for the Bag and the Storage** (16 x 16, same template and style block as 6.1; `icons/bag.png` and `icons/storage.png` are delivered and in `pack()` of `tools/park_art_coverage.js`; run the two commands above after changing them). The park keeps two 12 x 12 code-drawn stand-ins (`js/park/art-ui.js`, `OWN_ICONS`) for pages without the art:

| id        | Subject                                                                             | Used by                                             |
| --------- | ----------------------------------------------------------------------------------- | --------------------------------------------------- |
| `bag`     | a small brown satchel with a flap, a round golden buckle and a short carrying strap | the Bag launcher of the bar, the Bag popup header   |
| `storage` | a steel-blue storage crate with a lid line and a small golden latch on the front    | the Storage button of Residents, the Storage popups |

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
| `lm-pylon` / `lm-pylon-done`                   | 32x48 | (Power Garden, later) a metal pylon with coils; done: lit yellow                                                     |
| `lm-obelisk` / `lm-obelisk-done`               | 32x48 | (Cold Reserve, later) a frosted ice obelisk; done: pale blue glow                                                    |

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
