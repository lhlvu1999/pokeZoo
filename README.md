# PokéSurvivor · Mystery Dungeon

A Pokémon bullet-heaven in the style of Survivor.io and Megabonk, with
_Pokémon Mystery Dungeon_ sprites, a roguelike layer, **967 Pokémon from all 9 generations**,
shinies, and a gacha by region. Music and sound effects composed for the game.

Vanilla HTML + CSS + JavaScript on Canvas 2D. No build step, no dependencies, and
**fully local**: it does not need the internet to play.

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

## Play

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

## Structure

```
index.html              screens + load order
css/style.css           Mystery Dungeon style interface
assets/pokemon/{dex}/   PMD sprite sheets (Idle, Walk, Attack, Shoot, Charge, Hurt, Faint)
assets/pokemon/{dex}/s/ the same sheets, shiny
assets/fonts/           Pixelify Sans (OFL) and a version with redrawn digits (tools/make_font.py)
js/
  net/      social (nickname, friends, rooms), net (WebRTC + relay),
            coop (group run), ranking
  core/     util, db (save), audio (synth + effects), input,
            sprites (PMD animator), camera
  data/     pokedex*, sprites-meta*, moves, starters (+ quiz), enemies,
            upgrades, music (scores)
  world/    tiles (pixel art in code), world (terrain, objects, collisions)
  entities/ player, enemy, projectile, pickup, fx
  systems/  combat, spawner, levelup, gacha
  link/     the Sanctuary link with Pokémon Park: numbers, pure rules, the park's side
  ui/       icons (pixel art), ui, hud, login, test, menu, gacha-ui, run-ui,
            social-ui, ranking-ui
  game.js   flow and main loop
tools/      scripts that regenerate the files marked with *
```

Pokémon Park test pages: `dev-park.html` (the park; add `?dev` for **Dev mode**, a sandbox save with a DEV popup, never shipped in `park.html`: see section 18 of `docs/Pokemon_Park_Game_Design_Document.md`) and `dev-explore.html` (the expedition walk). The two games share one save and are linked (supply deliveries from runs, companions from your collection, a weekly gift and titles, park partners, shared shinies) with the hard rule that **no park advantage ever applies inside a run**: see section 20 of `docs/Pokemon_Park_Game_Design_Document.md`, `js/link/` and `tests/link-*.test.cjs` (the browser run is `SMOKE_LINK=http node tools/smoke_park.js`, see its header). Wild **shiny Pokémon** on expeditions and in eggs (the Shiny Sign meter, the pity, the catch rules, what a shiny keeps, the Pokédex records, the Shiny lab of Dev mode) are section 21 of the same document, `js/park/shiny*.js`, `tests/park-shiny*.test.cjs` and `SMOKE_SHINY=http node tools/smoke_park.js`; the art to generate for them is section 15 of `docs/ART_PROMPTS.md`. **Visitor requests** (each park's board of goals, rewards, rerolls, the Request lab of Dev mode) and **resident nicknames** are sections 8.2 and 4.2 of the same document, `js/park/requests*.js`, `js/ui/park-requests-ui.js`, `tests/park-requests*.test.cjs`, `tests/park-nick.test.cjs` and `SMOKE_REQUESTS=http node tools/smoke_park.js`. The **Research Lab** and the **research tree** (19 small permanent bonuses in four branches, bought with research in a rank 3 building whose level opens the deeper tiers, priced by one scale constant, `RP_MUL` in `js/park/research-config.js` (about 42 hours of play for everything), shared by every park, with its own save merge, the Research lab of Dev mode and a model of how much research a player earns) are sections 3.3, 8.4 and 18 of the same document, `js/park/research*.js`, `js/ui/park-research-ui.js`, `tests/park-research*.test.cjs` and `SMOKE_RESEARCH=http node tools/smoke_park.js`; the four branch icons to generate are section 16 of `docs/ART_PROMPTS.md`. The **legend trails** (fifteen five-step stories that end with a legendary or mythical guardian choosing to stay: regional research, restoration objectives, clue fragments from expeditions, a trust scene of three rounds, a Guardian shrine and a protected home; never a gacha prize, a Survivor partner or a shiny; the Legends lab of Dev mode) are sections 9.3, 3.5 and 10.4 of the same document, `js/park/legends*.js`, `js/ui/park-legends-ui.js`, `tests/park-legends*.test.cjs` and `SMOKE_LEGENDS=http node tools/smoke_park.js`; the art to generate for them is section 17 of `docs/ART_PROMPTS.md`. The **favourite partner** (one account-wide favourite chosen for love, not power; four bond tiers that unlock small bounded team bonuses, a few short lines for every personality and event in speech bubbles, a bond moment the first time a friendship reaches a new tier, the animation variations; park save version 18; the Bond lab of Dev mode) is sections 4.2, 6.2 and 10.4 of the same document, `js/park/bond-config.js`, `dialogue-config.js`, `dialogue.js`, `partner.js`, `talk.js`, `bubbles.js`, `js/ui/park-bond-ui.js`, `tests/park-bond*.test.cjs` and `SMOKE_BOND=http node tools/smoke_park.js`; its one optional icon is section 18 of `docs/ART_PROMPTS.md`. The **trainer card and park snapshot** (the social layer before visits or trading: a profile with a name, a motto, an earned title and up to three Pokémon on show, a share code and a picture of the card or of one park, a box to look at another trainer's code that only reads it, and a book of up to eight kept cards; nothing of value in a code, no server, no reward, nothing inside Survivor; park save version 20) is section 16.2 of the same document, `js/park/trainer-config.js`, `js/park/trainer.js`, `js/ui/park-trainer-ui.js`, `tests/park-trainer*.test.cjs` and `SMOKE_SOCIAL=http node tools/smoke_park.js`. The **last four buildings** (Training Yard: limited practice sessions; Workshop: crafts 20% cheaper; Conservation Office: releases pay 25% more research with a higher daily limit; Trade Station: one more visitor request and free reroll; each changes one existing system and is neutral without it, with a map plot each; park save version 21) are section 3.3.1 of the same document, `js/park/facilities*.js`, `js/ui/park-facilities-ui.js`, `tests/park-facilities*.test.cjs` and `SMOKE_FACILITIES=http node tools/smoke_park.js`; **how many buildings a park can hold** is one switch, `ACTIVE` in `js/park/land-policy.js` (A accept, **B** one more land slot at the last size step where five buildings do not fit, the default, or C the habitat is free), explained with the tables and what a flip does to a save in section 22.5, `tests/park-land-policy.test.cjs`. The **walk's hand-made art** (tiles, gates, camps, sites, scenery) is checked in every biome by `SMOKE_WALK=http|file node tools/smoke_park.js`; the dev pages load `assets/park/manifest.js?v=<fingerprint>`, rewritten by `node tools/make_park_manifest.js` (and `prepare_park_art.js`), so a browser that cached an older art list cannot keep drawing newer art in code. `node tools/dev_server.js [port]` is a static server with no caching for trying the pages (the Python one lets a browser keep old scripts for hours). The walk's **hazard patches** are code-drawn pools (`js/explore/hazard-art.js`, `tests/explore-hazard-art.test.cjs`) until the `haz-*` strips of `docs/ART_PROMPTS.md` 7.2 and 13.6 are delivered. The **twelve last evolution achievements** (the ones once listed as not available: towers, candy, showcase, recoil moves, a Nincada's shell, a Milcery's spin, agile styles, a night at the Training Yard, a co-op run, Bisharp, a Shelmet stand-in) are in section 6.3, `js/park/milestones*.js`, `js/ui/park-milestones-ui.js` and `tests/park-milestones*.test.cjs`; a new game starts with a **Welcome Center** (10.2, `tests/park-new-game.test.cjs`); the park has its own **changelog** (`js/park/changelog.js`, the "What's new in the park" card of the Account popup, `tests/park-changelog.test.cjs`) and its DEV popup has a **land policy switch** (18.3).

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
