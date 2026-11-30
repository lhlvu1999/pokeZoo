# Park first-hour polish review

Review of the first 30 to 60 minutes of `cursor/park-social-trainer-card`: Welcome Center, objectives and Pocket, expedition feedback, Survivor link, trainer card, and the "unfinished biome"
feel. Method: code read (`park-ui.js`, `explore/hud.js`, `park-link-ui.js`, `park.js`), a real run of the first screens in headless Chrome at 1440 x 900 and 390 x 844 (guest, new game), and
`tools/park_art_coverage.js`. Items that need a human playtest say so. **No big refactors; economy untouched.** The backlog with priorities and effort is
[rebalance-vs-polish-backlog.md](./rebalance-vs-polish-backlog.md); the session script is [park-playtest-session.md](./park-playtest-session.md).

## 1. What the first hour looks like today

1. Sign-in screen: Sign in, Create account, Google, **Play as guest (not saved)**. Fine; the guest wording is honest.
2. Pick a starter. The first popup is the starter's profile ("Assign job" is the first step). The partner says a line ("You're home. Good. I like it when everyone is here.").
3. Close it: the park scene with about eight residents, several building plots **under construction**, an alert bell with a number, a status line at the bottom left ("Meadow Park, size 0/7, Sunny, next park day in 27 s, click a Pokémon to inspect it, drag to pan, wheel to zoom"), and the bar: Park, Residents, Expedition, Evolve, Pokédex, Bag, Edit, then coins, berries, rank and health.
4. **Nothing on this screen says what to do next.** The only "what now" lives inside the Park popup (First steps, and since this work, Next up).
5. First expedition: the Expedition popup (team of three, pack, Start), the walk, a report.
6. Later: rank 3 for the Research Lab, rank 4 for legends, the Survivor link and the trainer card, each in a different popup.

## 2. Done (the three proactive wins)

| # | Item | Where | State |
| --- | --- | --- | --- |
| D1 | **Next up card**: first expedition, first visitor request at the inherited Welcome Center, Survivor loop lines, first research upgrade or the Lab that opens it, trainer card. Pure rules (`js/park/guide.js`), at most three lines, each with its button, gone when done, **Hide tips** saved in `flags.hints_off`. | Park popup, `park-ui.js nextUpCard` | **done** (tests: `park-guide.test.cjs`, `park-ui.test.cjs`) |
| D2 | **Survivor loop CTA**: Account popup says the loop in one sentence ("How it works: finish a PokéSurvivor run of 2 minutes or more while signed in, and its supplies arrive here by themselves"), shows Claim now and Invite companion when they apply; Next up lines for supplies waiting, the first run and the first companion. Rewards unchanged. | `park-link-ui.js accountCard`, Next up | **done** |
| D3 | **First-walk strip**: FIRST WALK with the controls (move, interact, abilities or Pocket, haul and gate, retreat; keyboard and touch wording), once per park save (`flags.walk_tips_seen`), hides on tap or after 45 s. | `explore/hud.js`, `session.setTips`, `explore-host.js` | **done** (tests: `explore.test.cjs`; `SMOKE_WALK` step) |

## 3. Polish items

**Done in `1abed87c` (polish 1): P1, P4, P5, C1, C2.** The rows stay below for the reasoning; the backlog has the state.

Effort: S under an hour, M a few hours, L a day or more. "Needs Bruce" = decide after the playtest; the others can ship before a push.

### Direction: "I do not know what is next"

| # | Item | Why | Fix | Effort | Needs Bruce |
| --- | --- | --- | --- | --- | --- |
| P1 | The first screen after the starter profile has no hint | the Park popup is where Next up lives and nothing sends a new player there | when the first popup closes, say once in a toast "Open Park to see what to do next" (or make the status line show the first Next up line while it is the first hour) | S | no |
| P2 | The bell shows a number at the start with no label | a new player cannot tell it from a notification they must act on | the tooltip exists; show the name next to the dot on the first look (or in the first Next up line); check what the two alerts are on a fresh game | S | playtest |
| P3 | Building plots under construction look like ruins | six plots with scaffolding on day 1: the right idea (things to build) but unlabeled | a tap on a plot opens Land and buildings with that building selected (check if already so); a small label on hover | M | playtest |
| P4 | Research points have no stated purpose before rank 3 | they accumulate (5 per catch) with no place to spend them until a Lab exists | one line under "Research" in the Account popup: "Spent in the Research Lab (rank 3)"; the Next up lab line already covers rank 3 with 54 research | S | no |
| P5 | The Pocket is not mentioned outside the walk | a player only learns of it from the strip (shown once) | one line in the Expedition popup's pack section: "In the walk, press I (or tap Pocket) to see what you carry and what you gathered" | S | no |
| P6 | The welcome-back already says "Your parks carried on for N min at most; the rest of the time was simply paused" | fine as is; only the Account popup could say once that the park earns while this page is open | S | playtest |
| P7 | A guest never hears about the Survivor link | guests have no link section so Next up says nothing | one Next up line for a guest: "Sign in to link your PokéSurvivor account (supplies, companions, a weekly gift)" with the sign-in button | S to M | no |
| P8 | The report after a walk may not say what to do next | not verified in code; the report lists catches, supplies, research | check the report popup: add one line that points to the next thing (a new resident waits for a home, a request is ready) | S | playtest |

### Copy and clarity

| # | Item | Fix | Effort |
| --- | --- | --- | --- |
| C1 | Walk objective "Return with resources" and the HUD word "Haul" are two names for one thing | name it once ("Haul") in the objective title; the strip and the Pocket already say Haul | S |
| C2 | "First steps" and "Next up" are two cards | when Next up exists, fold First steps under it (`<details>`) so the Park popup does not open on two checklists | S |
| C3 | Hint buttons say a popup name ("Visitor board", "Land and buildings") | rename to the action ("Open the board", "Build it") | S |
| C4 | The first-walk strip says "gather 6 things" | say what counts ("berries, herbs, ore, wood, Poké Balls, coins"); the Pocket card already does | S |

### Looks: the "unfinished biome" feel (`docs/ART_PROMPTS.md`, `tools/park_art_coverage.js`)

Coverage run today: 256 of 257 pack ids delivered (only `fx/hidden-glint` missing), but whole groups are still code-drawn:
step 2 (new biomes: **78 ids**), eggs (**30**), legend trails (**19**), shiny (**4**), research tree (**4**), favourite partner (**1**), plus walk hazard strips and the
legend icon (`icons/icon-legend`) and the trees of the Swamp, Coast and Desert.

Tier-1 art (what a first-hour player meets, in the order of `ART_PROMPTS.md` 13.1 and 9):

| # | Art | Count | Why first | Effort (art, not code) |
| --- | --- | --- | --- | --- |
| A1 | **Biome emblems** `swamp`, `highland`, `coast`, `desert` (24 x 24) | 4 | on screen in the unlock flow, the park chips and the catch scene | small |
| A2 | **Scene backdrops** the same four (256 x 96) | 4 | the catch scene of every encounter in those biomes | small |
| A3 | **Landmarks** (six, two states: 12 files) | 12 | the biggest visible gain in the walk (the objective you walk to) | medium |
| A4 | **Trees and rocks the generator places by itself**: `tree-mangrove`, `tree-palm`, `tree-cactus`, `rock-pillar`, `rock-sandstone` | 5 | the Swamp, Coast and Desert walks and parks look bare without them | small |
| A5 | **Eggs** (section 14, 30 ids) | 30 | the Nursery is a first-day building; code-drawn eggs read as placeholders | medium |
| A6 | **Legend trail art** (section 17, 19 ids), `icon-legend` | 20 | rank-4 content; can follow the playtest | medium |
| A7 | Hazard strips (7.2, 13.6), `hidden-glint`, shiny fx | about 10 | polish; the code-drawn hazard patches already avoid flat rectangles | small each |

Until the art arrives the code-drawn fallbacks ship (walk and park). A1 to A4 are 25 files and remove most of the "this biome is a stub" look in the four advanced biomes; the first four
parks (Meadow, Forest, Lake, Cave) have all their art.

## 4. Checked and fine

- The walk HUD reads on 390 x 844 and 844 x 390 (Pocket button, strip, haul pill do not touch the thumb buttons).
- The starter profile as the first popup is a clear first step ("Assign job").
- Floating "+N resource" at a pickup and the gather prompt's yield tell the player what a site gives.
- Visitor requests, research and legends already raise alerts in the bar when something can be claimed.

## 5. Needs a human

- Whether P2, P3 and P8 are real problems (they depend on how a first-time player reads the screen).
- Whether the Next up card is opened at all without P1 (watch the minute of the first Park popup in the session).
- Whether two checklists (C2) confuse.
