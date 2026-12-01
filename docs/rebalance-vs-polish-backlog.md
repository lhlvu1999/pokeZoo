# Rebalance vs polish backlog

Updated 2026-11-30 after Bruce chose **`defaults`** ([park-product-decisions.md](./park-product-decisions.md)) and **`polish top 3`**. Sources:
[park-midgame-economy-audit.md](./park-midgame-economy-audit.md), [park-first-hour-polish.md](./park-first-hour-polish.md), [park-playtest-session.md](./park-playtest-session.md).
Effort: **S** under an hour, **M** a few hours, **L** a day or more (art counts in files). "Ships before push" means it needs no playtest result.

## A. Rebalance: **deferred (defaults locked)**

Nothing here is scheduled. Each row is a lever the economy audit lists, kept only so a playtest note can turn into a one-line edit. **Status of every row: deferred, defaults in force.**

| ID | Possible change (lever, value today) | Trigger from the playtest | Effort | Status |
| --- | --- | --- | --- | --- |
| R1 | `RP_MUL` 9 to 5 to 7 (`research-config.js`) | "research is too slow" at hours 3 to 6 | S | deferred / defaults |
| R2 | Flatten tier 2 and 3 prices (6 / 12 / 24 base) | "tier 1 is fine, then a cliff" | S | deferred / defaults |
| R3 | Park slots 5 to 10 prices (`PARK_UNLOCKS`, 1,500 to 6,500) | "parks 5 and up are a coin wall" | S | deferred / defaults |
| R4 | Size-step prices (`size-config.js` ROWS) | "growing a park is too slow" | S | deferred / defaults |
| R5 | Legend gate `RESEARCH_SHARE` 0.4 (36 to 60 species per biome); shrine 400 coins | "I cannot start a legend" (estimated 7 to 14 h in the audit: the likeliest wall) | S | deferred / defaults |
| R6 | `MAX_CATCHUP` (offline pays up to 10 minutes: 6 to 20 park days on 2026-12-01, feature program F-OFF) | "idle should pay" (raise further, or cut it back to 6) | S | **done, modest** (`park-decisions.test.cjs` pins 20) |
| R7 | Survivor `PAY.perDay` (150 / 50 / 8) | "Survivor supplies feel pointless" | S | deferred / defaults |
| R8 | Companion re-invite after 7 days | not wanted: locked as once per species | M | deferred / defaults |
| R9 | `Economy.REP` rates (rank speed) | rank 4 in about 2 to 3 hours is an **estimate**: record the real hour | S | deferred / defaults |
| R10 | Role-practice and park-work mastery numbers (design 6.1, 22.3) | not part of the lock; low urgency | M | open, low |
| R11 | Fix the research simulator's rank schedule (2 / 6 / 14 / 30 h) to match the reputation rules | audit finding F1; the simulator is a dev tool, it changes no gameplay | S | open, optional (a dev-tool accuracy fix, not a rebalance) |

Guard: `tests/park-decisions.test.cjs` pins RP_MUL, the park prices and count, the legend table, land policy B. A change to any of them is deliberate and edits the test and design doc 22.5 together.

## B. Polish and attract

### Done

| ID | Item | Commit |
| --- | --- | --- |
| D1 | **Next up card** in the Park popup (first expedition, first visitor request, Survivor loop, first research upgrade or the Lab, trainer card), Hide tips | `068483fd` |
| D2 | **Survivor loop CTA**: Account popup "How it works", Claim now / Invite companion, Next up lines | `068483fd` |
| D3 | **First-walk strip** (once per park save, tap or 45 s) | `068483fd` |
| D5 | **Polish 1**: the five P0 rows below | `1abed87c` |
| D4 | Pocket panel (`7061230a`), gather feedback (`d1150807`), textured hazards (`a767473c`), product decisions locked (`d3807c4d`) | earlier commits |

### P0: **done** (`1abed87c`)

| ID | Item | Where | Effort | State |
| --- | --- | --- | --- | --- |
| P1 | After the starter profile closes, point to the Park popup once (a toast; not saved, follows a fresh start only; hides itself when a popup opens). Next up now sits at the top of the Park popup | `park-ui.js` | S | **done** |
| P4 | One line under Resources in the Account popup: research is spent in the Research Lab (rank 3, 240 coins) | `park-ui.js` | S | **done** |
| P5 | One line in the Expedition popup's pack section: press I (or tap Pocket) in the walk | `park-ui.js` | S | **done** |
| C2 | First steps folded under Next up (`<details>` with its n/5 count, remembers open/closed; a plain card when Next up is empty or hidden) | `park-ui.js`, `park.css` | S | **done** |
| C1 | The main walk objective is called "Haul" (objective list, desktop row; the pill and the Pocket already said Haul); design doc table renamed | `explore/objectives.js`, design 5.6 | S | **done** |

### P1: before or just after push

| ID | Item | Where | Effort | Depends on playtest |
| --- | --- | --- | --- | --- |
| P7 | Guest Next up line: sign in to link PokéSurvivor | `guide.js`, `park-ui.js` | S to M | no |
| C3 | Hint buttons say the action ("Open the board", "Build it") | `guide.js` | S | no |
| C4 | First-walk strip says what counts toward the haul | `explore/hud.js` | S | no |
| P2 | Name the bell's first alerts on a fresh game | `park-ui.js` | S | yes |
| P3 | Building plots: label what a plot will be; tap goes to Land and buildings | `park-ui.js`, `view.js` | M | yes |
| P8 | Walk report points to the next thing | `park-ui.js` report | S | yes |
| A1 + A2 | Art tier 1: four biome emblems and four scene backdrops (Swamp, Highland, Coast, Desert) | `assets/park/biomes`, `scenes` | 8 files (art) | no |
| A4 | Art: `tree-mangrove`, `tree-palm`, `tree-cactus`, `rock-pillar`, `rock-sandstone` | `assets/park/props` | 5 files (art) | no |

### P2: after the playtest

| ID | Item | Effort | Depends on |
| --- | --- | --- | --- |
| A3 | Six landmarks (12 files) | art, medium | no, but after A1 to A4 |
| A5 | Eggs (30 ids) so the Nursery stops looking like a placeholder | art, medium | no |
| A6 | Legend trail art (19 ids) and `icon-legend` | art, medium | R5 outcome |
| A7 | Hazard strips, `hidden-glint`, shiny fx | art, small each | no |
| P6 | Account popup: the park earns while this page is open | S | playtest (the welcome-back already explains the cap) |
| R-obs | Record rank hours, research hours and the first legend hour during the playtest | S (notes) | playtest |

## C. Release and hygiene (not rebalance, not polish)

| ID | Item | Effort | Depends |
| --- | --- | --- | --- |
| H1 | Strip `Co-authored-by` trailers, push plan section 7.3 | S | Bruce |
| H2 | Reconcile the English-source conversion with `origin/main` (slice 0 of the push plan) | L | Bruce picks A or B |
| H3 | Remove the stale worktree `../pokesurvivor-staff-events` after `git diff 5ad44d24 8d329b75 --stat` | S | no |
| H4 | Stabilize SMOKE_SHINY and SMOKE_LEGENDS on phone viewports | M | no |

## D. Bruce playtest notes (fill in)

Date: ______  Device and viewport: ______  Save: new game / scenario: ______

| Min | Where (screen) | Bored / Stuck / Confused / Delight | What happened (one line) | Wanted | Becomes (R# / P# / new) |
| --- | --- | --- | --- | --- | --- |
| | | | | | |
| | | | | | |
| | | | | | |
| | | | | | |

Hour log (the numbers the audit could only estimate):

| Event | Hour it happened | Felt |
| --- | --- | --- |
| first research node bought | | |
| rank 2 / 3 / 4 / 5 reached | | |
| 2nd / 3rd / 4th / 5th park bought | | |
| first legend trail started | | |
| first guardian answered | | |
| first Survivor supplies claimed | | |

Ratings (1 to 5): clarity ___  pace ___  walk ___  pull ___  look ___

Decision after the playtest: keep defaults / pull lever(s) ______ (then edit the value, `tests/park-decisions.test.cjs` and design doc 22.5 together).
