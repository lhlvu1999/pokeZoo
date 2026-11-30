# Park playtest automation report (PPSL-13, Phase A)

Run on 2026-11-30 on `~/Repo/Mino/pokesurvivor`, branch `cursor/park-social-trainer-card`. Companion to [park-playtest-session.md](./park-playtest-session.md) (the manual script)
and [park-push-plan.md](./park-push-plan.md). **Nothing was pushed.**

## 1. Tip and tree

| Check | Result |
| --- | --- |
| Branch | `cursor/park-social-trainer-card` |
| Tip | **`968c2064`**. The expected `bdbede11` was the tip when the task was written; this run found a real defect (section 4) and added one commit on top of it. |
| Tree at the start | clean (`git status --short` empty at `bdbede11`) |
| Commits since the merge base `11fe868c` | **25** (24 at `bdbede11`, plus `968c2064`) |
| `Co-authored-by:` trailers | 25 of 25 (not stripped yet: push plan section 7.3) |
| Tree hash of the tip | `38e2459f31c5a0774df1350d7a071be5c1f46b25` |

## 2. Unit and DOM tests

`node --test tests/*.test.cjs` (jsdom and puppeteer-core installed in `~/.cache/parkdom`, `JSDOM_PATH` set):

| When | tests | pass | fail | skipped |
| --- | --- | --- | --- | --- |
| at `bdbede11` | 1171 | 1171 | 0 | 0 |
| at `968c2064` (after the fix) | 1171 | 1171 | 0 | 0 |

## 3. Smoke battery (`tools/smoke_park.js`, headless Chrome, `=http`)

Every cell is "all N checks passed". WALK and PLOTS (all three viewports) were run or re-run at the final tip `968c2064`; default, DEV, LEGENDS, SHINY, NURSERY and LINK were run at `bdbede11`, and the one commit after it only moves the first-walk strip on a phone and changes the marker smoke, so none of those paths changed.

| Smoke | 1440 x 900 | 390 x 844 | 844 x 390 |
| --- | --- | --- | --- |
| default | 12 | 12 | - |
| `SMOKE_WALK` | 15 | 15 | 15 |
| `SMOKE_DEV` | 12 | 12 | - |
| `SMOKE_PLOTS` | 16 | 16 | 16 |
| `SMOKE_LEGENDS` | 18 | 18 | - |
| `SMOKE_SHINY` | 15 | - | - |
| `SMOKE_NURSERY` | 13 | - | - |
| `SMOKE_LINK` | 10 | 10 | - |

Not run: `SMOKE_REQUESTS`, `SMOKE_RESEARCH`, `SMOKE_SOCIAL`, `SMOKE_FACILITIES`, `SMOKE_BOND`, `SMOKE_AUDIO` (they were not touched by the work since the last full run).

**Flakes: none seen.** SHINY and LEGENDS (known timing-flaky on phone viewports) passed on the first run; LEGENDS passed at 390 x 844 too.

## 4. The one failure, and what it was (not a flake)

First run at `bdbede11`: `SMOKE_PLOTS` at 390 x 844 failed deterministically (three runs): "the walk's markers ... leader: the marker changes only 0.0% of the pixels where it should be".
Cause: the **first-walk strip** (added in `068483fd`) sat in the middle of a portrait phone and covered the leader's marker; the same strip covered the landmark compass marker on a phone
on its side (844 x 390). The default and WALK smokes did not see it because they measure the strip, not the markers. Confirmed by switching the strip off (all 16 passed).

Fix in `968c2064`:

- the strip never sits on the leader any more: on a phone upright it is under the leader and above the Pocket button; on a phone on its side it is a narrow card left of the minimap column;
  desktop is unchanged (top centre);
- the marker smoke dismisses the strip first (it has its own `SMOKE_WALK` step), so the markers are measured on their own.

Eye check of the new layout: 390 x 844 and 844 x 390 (`/tmp/haul/tips-phone.png`, `tips-land.png`): the leader and the start gate are clear in both.

## 5. Release build

`node tools/build_park.js` -> `ok: park: 130 scripts · 3162 KB -> 3164 KB (park.min.js?v=26b5d75d77)`; the dev block is stripped (the build refuses otherwise).
It writes `park.html`, `js/park.min.js` and `park-version.json` as untracked files: **removed afterwards**, `git status --short` is clean.

## 6. Environment notes

- macOS clears `/tmp` after a few days: `/tmp/parkdom` and `/tmp/es2en` were purged once already. Keep `JSDOM_PATH=~/.cache/parkdom/node_modules` and `NODE_PATH` the same, or the DOM tests skip (247 skipped, 10 failed with
  "Cannot read properties of null (reading 'VirtualConsole')" before the reinstall) and the smokes cannot find puppeteer-core.
- Smoke environment used: `CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" SMOKE_TIMEOUT=90000`.
- Run time: tests about 70 s; smokes 14 to 55 s each.

## 7. Push prep (Phase B) in one line

`gh` is logged in as `ble_axoncorp`; `JPTER78/pokesurvivor` is "not found" for it: **no write access, no push**. Details and the steps for Bruce: [park-push-plan.md](./park-push-plan.md), section 7.1 and the update note at the top.

## 8. Manual notes (Bruce fills in)

Date: ______  Device and viewport: ______

| Min | Where | Bored / Stuck / Confused / Delight | Note |
| --- | --- | --- | --- |
| | | | |
| | | | |
| | | | |

Bugs found by hand (biome, screen, what you pressed): ______
