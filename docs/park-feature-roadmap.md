# Park feature program (“build all”)

**Intent (2026-12-01):** Bruce wants the full unshipped feature set, not polish-only. Work stays on **`cursor/park-social-trainer-card`**, hook-bypass commits, push to **lhlvu1999/pokeZoo**. Economy defaults stay locked unless a slice explicitly changes balance (then edit `park-decisions.test.cjs` + design §22.5).

**Sources:** design doc §6.1, §8.3, §9.1, §10–11, §12, §16, §22; worker feature scan 2026-12-01; [rebalance-vs-polish-backlog.md](./rebalance-vs-polish-backlog.md).

---

## Phase 1 — Ship and first-session (M, do first)

| ID | Feature | Acceptance (short) |
| --- | --- | --- |
| F-PUB | **Publish Park** | `build_park.js` output shippable; `assets/park/ready/` + manifest; `sw.js` caches park; `tools/build.js` exposes Sanctuary on live Survivor; [PUBLICAR.md](https://github.com/lhlvu1999/pokeZoo/blob/main/docs/PUBLICAR.md) updated; smoke for release bundle |
| F-ONB | **Guided first catch + first research buy** | §11.4: step-through without dev help; tests in `park-guide` / UI tests |
| F-SURV | **Survivor menu hooks** | Park rank and/or “supplies waiting” on Survivor shell (no run buffs) |
| F-OFF | **Offline catch-up** (if approved in slice) | Tune `MAX_CATCHUP` with cap + copy; decision test if value changes materially |

## Phase 2 — Retention (M)

| ID | Feature | Acceptance |
| --- | --- | --- |
| F-DAILY | **Daily or weekly park goals** | Config + UI + save flags; complements visitor requests / seasons |
| F-CAL | **Calendar events** | Real-date optional events (pattern from Survivor Halloween); park seasons unchanged |

## Phase 3 — Mid and endgame (M–L)

| ID | Feature | Acceptance |
| --- | --- | --- |
| F-RARE | **Rank-4 rare expeditions** | Distinct trip type / objectives vs generic rare sightings |
| F-R5 | **Rank-5 endgame projects** | “World Sanctuary” prestige sink after mythicals (design §8.3) |
| F-MAST | **Role / park-work mastery** | Training Yard counters drive bonuses or unlocks; design §6.1 numbers filled |
| F-BLD | **Building levels** | Beyond Research Lab: at least one more building with levels |

## Phase 4 — World and depth (M–L)

| ID | Feature | Acceptance |
| --- | --- | --- |
| F-TOD | **Walk time-of-day** | Expedition visuals/spawns tied to park clock |
| F-BIO | **More biomes** (optional) | Only if art + pools + trails scoped (Ember Mountain etc. §9.1) |
| F-CRY | **Recorded cries** (optional) | `assets/park/cries/<dex>.ogg` pipeline + fallback |
| F-GRP | **Group leaders in walk** | Bisharp-style leader behavior per §22.3 gap |

## Phase 5 — Language and social (L)

| ID | Feature | Acceptance |
| --- | --- | --- |
| F-I18N | **Park translations** | Match Survivor’s language set; English source frozen per slice |
| F-SOC | **Visits / friends / trade** | Server + trust model; signed trainer codes; **blocked until hosting story exists** |

## Explicitly out (unless Bruce reopens)

- Ultra Beasts / Paradox (§22.3 excluded)
- Companion re-invite (locked default)
- Analytics (intentionally none)
- Park buffs inside Survivor runs (`link-survivor.test.cjs`)

---

## Execution rules

1. One **feature PR narrative** on GitHub: many commits on one branch, or stacked only if Bruce asks.
2. Each phase ends with: `node --test tests/*.test.cjs`, park smokes, doc line in design §22 changelog if player-visible.
3. **Playtest gate** between Phase 2 and 3 if economy/levers moved in Phase 1.

## Current phase

**Phase 1 done (2026-12-01), gates green:** 1185/1185 tests, default and WALK smokes at 1440x900 and 390x844 (plus LINK and RESEARCH), `build_park.js` ok.

| ID | Result |
| --- | --- |
| F-PUB | `tools/build.js` builds `park.html`, `js/park.min.js` and `park-version.json` in the same run and points the Sanctuary button at `park.html` (`--no-park` = the game alone); `sw.js` caches the park page (one file at a time) and serves the park network first; `docs/PUBLICAR.md` has the section; `tests/park-publish.test.cjs` + `link-build.test.cjs`. Generated files are not committed (publishing is the owner's call). |
| F-ONB | First catch: `CatchHelp.firstCatch` (3 steps, skip, auto-off after the first encounter). First research buy: `Guide.firstUpgrade` (4 steps on top of the Research popup) and a Next up line before rank 3. |
| F-SURV | Survivor menu: Sanctuary button shows the park rank; a line says when supplies from runs are waiting in the park; read-only, translated, news entry. |
| F-OFF | Done, modest: `MAX_CATCHUP` 6 to 20 (3 to 10 minutes), welcome-back copy, pinned in `park-decisions.test.cjs`. |

**Phase 2 done (2026-12-01), gates green:** 1203/1203 tests, default, WALK, DEV, REQUESTS, SOCIAL and LINK smokes, `build_park.js` ok (134 scripts). Commit `a21dd33f`.

| ID | Result |
| --- | --- |
| F-DAILY | `goals-config.js` (8 daily and 6 weekly goals, rank-gated, 3 and 2 drawn per day and week from the day number), `goals.js` (pure rules: draw, count, claim, repair, merge), hooks next to the existing counters (trip, gather, catch, claim, feed, hatch, evolve, release), the **Park goals** card, the bar alert, a Next up one-tap Claim. Park save **version 22** (`p.goals`). Ceilings pinned: a day 90 coins and 8 research, a week 190 coins, 13 research and 1 reputation. |
| F-CAL | `clock.js` (the web server's date, never in Dev mode or from a file), five UTC date windows (New Year, spring eggs, midsummer, lantern nights, winter feast), one goal each, once a year; park seasons unchanged. |

**Phase 3 done (2026-12-01), gates green:** 1231/1231 tests, default, WALK (with the new rare lead step), DEV and PLOTS smokes at 1440x900 and 390x844, `build_park.js` ok (137 scripts). Park save version 23 (all unreleased). Commits `a52ddb37`, `a08fdb06`, `8392d6b1`.

| ID | Result |
| --- | --- |
| F-MAST | Role mastery from the existing `practice:<role>` counters (no new counter): tiers at 3, 8 and 20 Training Yard sessions give shorter ability cooldowns (x0.97, 0.94, 0.9) and a better park job (x1.05, 1.1, 1.15), read through `Facilities.masteryOf` and `masteryEffect`; pinned in `park-decisions.test.cjs`; design 6.1. |
| F-BLD | Training Yard levels 1 to 3 (sessions a day 3, 4, 5; level 2 at rank 3 for 240 coins and 40 research, level 3 at rank 4 for 480 and 90), `pk.yardLv`, upkeep 1, 1.5, 2; built like the Research Lab's levels. |
| F-RARE | Rank 4 rare lead trip: the walk's rare sighting becomes the required objective "Rare lead", the trail always has the rare tier, 2 paid a day (6 research, 0.5 reputation, 1 clue); `goals.lead` day cap; walk smoke step. |
| F-R5 | Rank 5 prestige projects (World Observatory, Living Archive, Great Garden; three stages each; 39,500 coins and 2,070 research in all), prestige only (half a reputation a stage, one more when finished, four trainer-card titles); `p.projects`; Account popup card; Fund asks twice. |

**Phase 4 done (2026-12-01), gates green:** 1247/1247 tests, default, WALK (with the new night and pack step), DEV, PLOTS and AUDIO smokes at 1440x900 and 390x844, `build_park.js` ok (137 scripts). No save change (park save version stays 23). Commit `01e87cdb`.

| ID | Result |
| --- | --- |
| F-TOD | `rules.tod` (`day`, `dusk`, `night`) from the clock hour the trip LEFT at (`Wild.todOf`; dusk from 18:00, night 20:00 to 06:00, none in the cave); the walk draws a tint, darker edge and glow after the weather, names it on the HUD and in the start message; the Expedition popup says Dusk or Night. Look only: no number, map or roll changed (species were already tied to the hour by their pool conditions). |
| F-GRP | Pack leaders: Bisharp with 2 Pawniard, Primeape with 2 Mankey, Houndoom with 2 Houndour, Fearow with 2 Spearow (`explore/config.js GROUPS`, `rules.groups` from the park). Followers keep formation, are never an encounter, scatter when the leader is caught or flees; the scene shows "Leads 2 Pawniard" and the odds lose 4 points per follower (`CatchConfig.GROUP`). `defeat_bisharp_leaders` text and design §22.3 updated. |
| F-CRY | Pipeline finished, no recording shipped: `make_park_manifest.js` lists `assets/park/cries/<dex>.ogg or .mp3` in a `cries` key (omitted when empty), `Cries.scanManifests` reads it, the synth stays the fallback. |
| F-BIO | Not started (needs art, pools and trails scoped first). |

The golden snapshot of `park-research.test.cjs` was re-recorded once (the walk's rules now carry `groups` and `tod`); the park's own numbers are unchanged.

**Phase 5 done (2026-12-01), except the blocked social features:** 1260/1260 tests, default, WALK, DEV and AUDIO smokes at 1440x900 and 390x844, a real-browser check of the park in French and traditional Chinese.

| ID | Result |
| --- | --- |
| F-I18N | The park page speaks fr, it, pt-BR, zh-Hans and zh-Hant with the game's own mechanism (`locales.js` loads `js/lang/<lang>.js` and `js/lang/park-<lang>.js`; `i18n.js` translates what appears). 991 rows in `js/data/lang-park-01..07.js`, built by `tools/build_langs.js` (zh-Hant from zh-Hans by `tools/zh_hant.js`), a Language card in the Account popup, `tools/park_strings.cjs` + `tests/park-i18n-corpus.json` (1538 harvested texts), `tests/park-i18n.test.cjs` (rows, generated files, 99 % of the core screens and 92 % of the whole page in every language, the page in French). Fragment lookup of `i18n.js` now uses a trie: the first translation of a page no longer freezes for seconds (same answers on 12,000 texts, 100x faster). `docs/park-i18n.md`. Still English: Pokédex lore, achievement texts, legend stories, the partner's dialogue tables, dev panels, walk messages built in code; the park changelog is English by rule. |
| F-SOC | **Blocked, as planned.** `docs/park-social-mvp.md`: Tier 0 read-only visit screen from codes and Tier 1 signed codes need no server and can be built whenever Bruce says; Tier 2 (published parks, visits by trainer id) needs his hosting decision (Firestore free plan, new rules, privacy line, who reads reports). No client hook calls any server. |

**Park full feature program: complete** except F-SOC Tier 2 (blocked on hosting), F-BIO (more biomes: needs art, pools and trails scoped), and the English-only texts listed above (the next translation slice).


## Open tasks (after the first release, 2026-12-01)

| Task | State |
| --- | --- |
| F-SOC Tier 0: the read-only Visit of a trainer code | **Done** (Visit on "Look at a code" and on every Trainer-book row; `trainer.visit`, `tests/park-trainer-ui.test.cjs`; no server, no write to the visitor's save) |
| F-I18N slice 2: achievements and the walk's own texts | **Done** (`lang-park-08.js` walk, `lang-park-09.js` achievements, `lang-park-10.js` Visit; `tests/park-i18n-walk.test.cjs` reads the game's own tables) |
| F-SOC Tier 1: signed codes (Ed25519 / ECDSA, `PPK2`, trainer id, no server) | **Done** (`js/park/signing.js`, `trainer.js`, `park-trainer-ui.js`; `tests/park-signing.test.cjs`; park save version 24; what shipped is in `docs/park-social-mvp.md`) |
| F-SOC Tier 2: published parks, visits by trainer id | **Built, dormant until Bruce deploys the rules** (`js/park/published.js`, the Publish card, `firestore.rules` blocks `parkVisits` / `parkClaims` / `parkReports` with a `parkOpen()` kill switch, 20-hour cap, privacy line, reports for the admin; `tests/park-published*.test.cjs`, and `tools/test_rules_emulator.js` against the real rules engine; defaults and Bruce's steps in `docs/park-social-mvp.md`) |
| Deploy: runbook and artifact check | **Done** (`docs/park-deploy-runbook.md`, `tools/deploy_check.js`, `tools/deploy_checklist.sh`, `tests/deploy-check.test.cjs`); the live upload itself needs Bruce's GitHub / Firebase access |
| F-I18N slice 3: the legend trails, the catch help panel, the guide lines | **Done** (`lang-park-11..14.js`, `tools/park_extract.cjs`, `tests/park-i18n-data.test.cjs`) |
| F-I18N slice 4: the partner's dialogue | **Done**: all 432 unique lines in `lang-park-15..18.js`, written per personality and bond tier; the bubble translates before it wraps and breaks Chinese by character; `tests/park-i18n-data.test.cjs` keeps the untranslated count at 0 |
| F-BIO: more biomes | Open; needs art, pools and trails scoped first |
| Playtest of Phases 1 to 5 (levers, night look, pack odds, languages on a phone) | Open; `docs/park-playtest-checklist.md` |
