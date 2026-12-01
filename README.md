# Pokémon Park · Sanctuary Builder

A web game where you restore and run a **Pokémon sanctuary**. The park funds exploration, exploration
brings home new Pokémon, and every resident can help: in a habitat, on a park job, in the research
lab, in the nursery, or on an expedition team. Cozy park management, creature collection and a
real-time expedition walk, with _Pokémon Mystery Dungeon_ sprites and music and sound effects
composed for the game.

It lives in the same repository, and shares one save, with **PokéSurvivor**, the Pokémon bullet-heaven
roguelike the project started from (see [PokéSurvivor, the linked game](#pokesurvivor-the-linked-game)).

Vanilla HTML + CSS + JavaScript on Canvas 2D. No dependencies for the game itself, and it works
when opened as a file: no server is needed to play.

> **Status.** A fan-made prototype under active development. The park's test pages are
> `dev-park.html` and `dev-explore.html`; the park is not published as a site page yet. The design
> document is [docs/Pokemon_Park_Game_Design_Document.md](docs/Pokemon_Park_Game_Design_Document.md).

## What you do in the park

- **Run a sanctuary.** Start with a starter partner and a small Meadow park with a **Welcome Center**.
  Habitats have space, comfort, food and safety; residents live there, work **park jobs** and
  have a personality, a role and a bond with you (a favourite **partner**, dialogue and bond moments).
  Park reputation grows through five **ranks** (Small Sanctuary to World Sanctuary) and unlocks more
  parks, buildings, staff and content.
- **Ten biomes, ten parks.** Meadow, Forest, Lake, Cave, Power Garden, Cold Reserve, Swamp,
  Highland, Coast and Desert. You can run one park per biome, each with its own wild Pokémon, weather,
  upkeep, land and music, and grow each through seven size steps.
- **Build.** Nine buildings (Welcome Center, Berry Garden, Care Center, Nursery, Research Lab, Training Yard,
  Workshop, Conservation Office, Trade Station), an **edit mode** with decoration, and a Bag and Storage for
  everything the park owns.
- **Lead expeditions.** Pick a team of three (Battler, Scout, Healer, Gatherer, Charmer), pack berries,
  Poké Balls and supplies, and walk a **real-time top-down map** with fog of war, weather, hazards, obstacles
  that need the right type or a tool, camps, resource sites, hidden items and rescues. A **Pocket**
  shows what the team carries and what it gathered. Wild Pokémon are won in several ways, not only by
  battle: observe, offer food, calm them, or a safe knock out.
- **Research.** Visitor requests, discoveries and conservation releases earn research points. The **Research
  Lab** opens a tree of 19 small permanent bonuses in four branches (habitat science, field research,
  care and medicine, park operations).
- **Eggs and evolution.** A **Nursery** hatches eggs with inherited traits; residents evolve by level,
  friendship, items, time or weather, habitat and park achievements.
- **Legends.** Ten legendary and five mythical **trails** (rank 4 and 5): restore the habitat, gather clues
  on expeditions, win the guardian's trust in a story scene, and give it a shrine.
- **Shinies.** Wild shiny Pokémon on expeditions and in eggs, with a Shiny Sign meter.
- **A living calendar.** Four seasons with migrating species, specialist staff and conservation spotlights.
- **Show it.** A trainer card, a park snapshot and a book of cards you can share as a code (no server involved).
- **Pokédex** of the roster (every species with Mystery Dungeon sprites), with research milestones.

The park has its own section in the shared save, and its own music and sound effects (original scores per
biome, weather beds and synthesised cries).

## Run it

You need a recent browser. For development, serve the folder with the small static server (it sends no-cache
headers, so a reload always shows the latest code):

```
node tools/dev_server.js 8765        # serves the repository root on http://127.0.0.1:8765
```

| Page | URL | What it is |
| --- | --- | --- |
| The park | `http://127.0.0.1:8765/dev-park.html` | Sign in or play as a guest (not saved), choose a starter |
| The park, Dev mode | `http://127.0.0.1:8765/dev-park.html?dev` | A sandbox save with a DEV popup (scenarios, a clock, labs); never shipped in `park.html` |
| One expedition walk | `http://127.0.0.1:8765/dev-explore.html?biome=forest&seed=7` | The walk on its own (add `&auto=1&reveal=1` to skip the setup) |
| PokéSurvivor | `http://127.0.0.1:8765/dev.html` (source) or `index.html` (built) | The linked roguelike |

You can also double-click `dev-park.html`: everything works from `file://` (metadata is in `.js`, not `.json`).

Park controls: click or tap a Pokémon to inspect it, drag to pan, wheel or pinch to zoom, and use the bar at the bottom
(Park, Residents, Expedition, Evolve, Pokédex, Bag, Edit). In a walk: `W` `A` `S` `D` or arrows to move, `E` to interact,
`1` `2` `3` for abilities, `B` `M` `T` for berries, medicine and bait, `I` for the Pocket, `R` twice to retreat; on a phone a
floating joystick, a prompt to tap and on-screen buttons. A **Next up** card in the Park popup tells a new player what to do first.

### Tests

```
node --test tests/*.test.cjs         # 1171 tests: rules, saves, link, UI (jsdom) and the walk
```

The DOM tests need [jsdom](https://github.com/jsdom/jsdom), which is not a dependency of the repository: put it in `node_modules`, or
set `JSDOM_PATH` to a folder that contains it (without it those tests are skipped). The browser smoke runs use headless Chrome
through `puppeteer-core` (`tools/smoke_park.js`; its header lists every mode, for example `SMOKE_WALK=http`, `SMOKE_DEV=http`,
`SMOKE_LINK=http`, with `SMOKE_VIEWPORT=390x844`).

### Release build of the park

`node tools/build_park.js` bundles `dev-park.html` into `park.html`, `js/park.min.js` and `park-version.json` (the dev block is
stripped, and the build refuses to go on if anything dev is left in). Those files are generated: edit `dev-park.html`, never `park.html`.

### Where to read more

All of it is in [docs/Pokemon_Park_Game_Design_Document.md](docs/Pokemon_Park_Game_Design_Document.md): the real-time walk (section 5.6),
the Nursery (7.3), the economy and the research tree (8), legend trails (9.3), the trainer card (16.2), parks and ranks (17.2), **Dev mode**
(18), audio (19), the Survivor link (20), shiny encounters (21) and what is implemented (22). The playtest, economy and branch notes are in
`docs/park-*.md`.

## PokéSurvivor, the linked game

PokéSurvivor is a Pokémon bullet-heaven in the style of Survivor.io and Megabonk, with a roguelike layer, **967 Pokémon from all
9 generations**, shinies and a gacha by region. The park and PokéSurvivor are **linked** through one account and one save:

- **Supplies from your runs.** A signed-in PokéSurvivor run of 2 minutes or more sends berries, coins and a little research to the park.
- **Companions.** A species you own in PokéSurvivor can be invited into the park once (a copy: your collection is never changed).
- **Back to PokéSurvivor.** A weekly gacha ticket by park rank, titles earned in the park, park **partners** that can join you in
  PokéSurvivor, and shinies shared between the two.

**The hard rule: nothing the park owns ever applies inside a PokéSurvivor run** (no stats, no starting items, no extra life): it is
tested in `tests/link-survivor.test.cjs`. See section 20 of the design document and `js/link/`.

## Playing PokéSurvivor

Double-click `index.html`. Create an account or enter as a guest, take the
personality quiz, and head into the dungeon.

| Key                      | Action                 |
| ------------------------ | ---------------------- |
| `W` `A` `S` `D` / arrows | Move                   |
| `1` `2` `3` `4`          | Choose the active move |
| `Q` / `E`                | Cycle moves            |
| `Esc` / `P`              | Pause                  |

**On a phone or tablet** (in landscape): put your finger anywhere and drag
to move (the joystick appears where you touch), tap an attack at the bottom to
switch it, and use the button at the top right to pause. It can be installed as
an app ("Add to Home Screen"). **Settings** has sound, graphics quality
(including an automatic mode), damage numbers, less screen shake, FPS, and the account.

The Pokémon attacks on its own with the active move (or with every move in a
**link**: each legendary you defeat lets you fuse moves so they fire
together from a single slot, up to 4). Rocks, chests, and tall
grass break; walls and trees block enemy shots; water slows you and lava burns
(enemies too).

The map has **power altars**, **springs** that heal, **locked chests** (stand
beside one for a few seconds), and **traps** that also damage enemies. Sometimes
a **rift** opens: go in and you fight a **legendary** in a separate arena.

There is a **type chart** (Bubble Beam hits a Charmander harder) and,
now and then, **weather** (sun, rain, sand, snow, fog) that boosts some types
and weakens others.

Each day there are **missions** (and weekly ones) that give tickets and coins;
**achievements** give medals and titles, and your **profile** shows your 3 favorite
Pokémon, your records, and your medals. During runs you find **items** (Leftovers,
Choice Scarf...) and your moves **evolve** at max level. Enemies have personalities:
they heal, put up shields, call their pack, or attack with a warning on the ground.

**Upgrades** belong to each Pokémon. The **gacha** uses **tickets** earned by
playing (×1 from some Pokémon, ×10 from bosses and legendaries), and you pull
on a pixel-art slot machine.

Each enemy has a 1/4096 chance to be **shiny**: it sparkles, an arrow at the edge
of the screen tells you where it is, and if you defeat it you keep it. In the gacha
a shiny appears once every 100 pulls. In the collection you choose your partner in
its normal or shiny form.

Music starts after the first click (browsers will not play sound before that).
Volume and mute: the speaker button at the top right, or in the pause menu.

The save lives in the browser's `localStorage`: if you clear the site's data,
it is gone.

`videos/` has recordings of the game (with its music): a boss fight, catching a
wild shiny, and a shiny in the gacha.

## Cloud save and publishing

- **Database (Firebase):** accounts with a name + password or Google, and the
  save follows you to any computer. Steps in [docs/FIREBASE.md](docs/FIREBASE.md).
  If it is not configured, the game saves only in the browser, as before.
- **Play with friends (up to 4) and ranking:** with a cloud account, the
  **Friends** menu (add by nickname, invite them to your room) and **Ranking**
  (time survived: solo or group, from today to all-time, friends, by Pokémon).
- **Publish for free on GitHub Pages:** [docs/PUBLICAR.md](docs/PUBLICAR.md).
- If you play on two computers at once, or offline, the saves **merge**:
  collections combine (a Pokémon or a shiny is never lost), upgrades and stats
  keep the maximum, and coins and partner keep the most recent version. Changes
  from another computer arrive live.

## License

Code under [PolyForm Noncommercial 1.0.0](LICENSE-NONCOMMERCIAL.md) since
14-10-2026: you may use, study, and modify it, but **not for commercial
purposes** (neither sell the game nor charge for anything inside it). Versions
up to commit `b297089` were published under MIT. The sprites (CC BY-NC 4.0),
the font (OFL), and the Pokémon trademarks have their own terms: see
[LICENSE](LICENSE) and [CREDITS.md](CREDITS.md). A non-profit fan project.

**The only official website is [pokesurvivor.com](https://pokesurvivor.com).**
The game is and will stay free: if someone asks you to pay, it isn't us.

## Notices

> **Authorship**
>
> The source code and original music of PokéSurvivor are written and owned by
> **Jonathan Piera Torregrosa**, owner of this GitHub account (JPTER78) and of
> pokesurvivor.com. Google copyright removal request **4-2352000042234**
> (against pokesurvivor.co) was submitted by me.

> **Crypto disclaimer**
>
> PokéSurvivor has **no official cryptocurrency, token or NFT**, and I have not
> created any. Any token using the game's name was created by third parties.
> **I take no responsibility for any purchase, sale or investment** you make
> with them, and nothing here is investment advice. The game is free and will
> stay free.

## Structure

```
dev-park.html           the park page (loads each script; park.html is generated from it)
dev-explore.html        the expedition walk on its own
index.html, dev.html    PokéSurvivor (index.html is generated from dev.html: edit dev.html)
css/                    style.css (PokéSurvivor), park.css, park-dev.css
assets/pokemon/{dex}/   PMD sprite sheets (Idle, Walk, Attack, Shoot, Charge, Hurt, Faint)
assets/pokemon/{dex}/s/ the same sheets, shiny
assets/park/            the park's hand-made art (props, tiles, icons, buildings, biomes...), with code-drawn fallbacks
assets/fonts/           Pixelify Sans (OFL) and a version with redrawn digits (tools/make_font.py)
js/
  park/     the park: rules and numbers (park, habitats, economy, research, legends, breeding, wild, expedition...)
  explore/  the real-time expedition walk (map generation, session, team, HUD, render)
  ui/park-*.js   the park's screens (the scene, the popups, the Pokédex, the Next up and trainer cards)
  link/     the link between the two games: numbers, pure rules, the park's side
  core/     util, db (save), audio, input, sprites (PMD animator), camera
  data/     pokedex*, sprites-meta*, moves, starters, enemies, upgrades, music
  net/, world/, entities/, systems/, ui/, game.js   PokéSurvivor (social, co-op, ranking, world, combat, gacha, menus)
docs/       the park design document and the playtest, economy and push notes
tests/      node:test suites (rules, saves, link, jsdom UI) and tools/smoke_park.js (browser)
tools/      scripts that regenerate the files marked with *, the builds, the dev server and the smoke runs
```

`*` = generated. To rebuild them (needs Python 3 + Pillow and the internet, only that once):

```
python tools/fetch_sprites.py    # normal and shiny sprites + js/data/sprites-meta.js
                                 # (~20 min; you can stop and resume: it uses tools/cache/)
python tools/fetch_pokedex.py    # js/data/pokedex.js
python tools/fetch_credits.py    # CREDITS.md
python tools/fetch_breeding.py   # js/data/breeding.js: egg groups, gender rates, hatch counters (Pokemon Park breeding;
                                 # cached in tools/cache/breeding/, --offline re-runs from the cache, --refresh downloads again)
```

## Implementation notes

- **PMD sprites.** Columns = frames, rows = 8 directions (Down, DownRight,
  Right, UpRight, Up, UpLeft, Left, DownLeft — checked against the `-Offsets.png` files).
  Each animation has its own frame size, so they are aligned by the
  **ground anchor** taken from the `-Shadow.png`; without that the sprite would jump when attacking.
- **Coordinates.** An entity's `(x, y)` is its **feet**. Collisions happen on the
  ground plane; projectiles fly on that plane and are drawn raised, with their shadow underneath.
- **World.** Chunks of 16×16 tiles: the _data_ (terrain, objects) is cheap and
  always generated; the _image_ is baked at art resolution by writing into an
  `ImageData` (~4 ms per chunk in Chrome) and only for the visible ones.
- **Performance.** A spatial grid of enemies rebuilt every frame. With 420
  enemies, full simulation + render ≈ 3 ms per frame in Chrome.
- **Metadata in `.js`, not `.json`**, because `fetch()` is blocked on `file://`.
- **Shiny.** SpriteCollab shinies are the same drawing with another palette; they live
  in `s/` and only 30 have different geometry (`sa` field in the metadata).
  Sheets are stored as palette PNGs: the same image, half the weight.
- **Audio.** A Web Audio synth with a lookahead scheduler (notes are queued
  150 ms ahead) and convolution reverb from a generated impulse.
  Scores live in `js/data/music.js` in a custom text format.
  Effects have a minimum gap between repeats and a voice cap,
  so 400 enemies hit at once do not overload it.
- **Park audio.** The park (`js/park/audio*.js`, `music.js`, `cries.js`, `sfx.js`) reuses that engine: original scores per biome, weather
  beds, synthesized species cries (deterministic from the species' numbers, never the recordings) and effects. Optional real recordings would go in
  `assets/park/cries/<dex>.ogg` or `.mp3` and only play when listed; none exist. See section 19 of `docs/Pokemon_Park_Game_Design_Document.md`.
- **Park eggs and the Nursery.** Every number is data in `js/park/breeding-config.js` (hatch times, slots, costs, cooldown, care, traits, the mystery-egg
  flag `SOURCES.enabled`); the species data is generated by `python tools/fetch_breeding.py`. Section 7.3 of `docs/Pokemon_Park_Game_Design_Document.md` has the
  ship notes: tuning knobs and which tests pin them, the flag, the plot constraint (a Desert park holds all four buildings only at its last size step)
  and the 30 optional art ids (`node tools/park_art_coverage.js` counts them; the code-drawn eggs ship complete).
- **Icons.** Character maps turned into canvases and data URLs; always at
  integer multiples of their size so the pixels stay clean.

## Credits and license

Sprites from [SpriteCollab](https://github.com/PMDCollab/SpriteCollab) under
**CC BY-NC 4.0** — **non-commercial** use, with attribution; the artist list
is in [`CREDITS.md`](CREDITS.md). Pokémon is owned by Nintendo, Creatures
Inc., and GAME FREAK. A non-profit fan project.
