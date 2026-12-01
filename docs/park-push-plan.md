# Park push plan (Phase 3)

Companion to [park-next-steps.md](./park-next-steps.md) (Phase 3 there points here).
**Nothing in this document has been run against a remote. No `git push` was made.** Facts below were read from the checkout at
`~/Repo/Mino/pokesurvivor` on 2026-11-30 and re-checked with the commands shown.

> **PUSHED 2026-12-01 to https://github.com/lhlvu1999/pokeZoo** (public, default branch `main`). Branches on GitHub: **`main`** and **`cursor/park-social-trainer-card`**, both at the same commit (`e122a747` when pushed, then the docs commit that records this). 32 commits since the fork (`11fe868c`), trailers stripped and author and committer rewritten to `Bruce Le <62731280+lhlvu1999@users.noreply.github.com>` (tree unchanged: `4c5bee509fc112fa8ea38dcdef41249a306a782d`), tests **1171/1171** before and after, smokes default 1440x900 (12) and WALK 390x844 (15) passed after. Safety branch (local only, not pushed): `backup/pre-strip-f5d21587`. No force push was needed. Base A (merge of the old `JPTER78/pokesurvivor` main) was **not** done: pokeZoo's `main` is the full park integration, the old upstream stays as the local remote `jpter78`.

> **Remote changed 2026-12-01 (Bruce): the park goes to `https://github.com/lhlvu1999/pokeZoo`** (personal project, `gh` active account `lhlvu1999`, `authors: personal`). The repo exists, is **empty**, public, and `lhlvu1999` has ADMIN. `origin` now points at it; the old upstream `https://github.com/JPTER78/pokesurvivor.git` (not visible to this account) is kept as the remote **`jpter78`** (never fetched or pushed) so the base-A merge can still be done later against it. For this push **base A is optional and was not done**: pokeZoo starts as the full park integration (the canonical branch pushed as `main`, and also under its own name). The 7-slice, slice-0 and `JPTER78` pre-flight parts of this plan are historical. Push result: see the line at the very top of this file once written.

> **Decision 2026-12-01 (Bruce, later): one integration branch and one PR.** The canonical branch is **`cursor/park-social-trainer-card`** (linear, 28 commits since `11fe868c`, tip `152db038` before this docs commit) and it goes out as **one draft PR** (base `main`). The 7-slice stack below is now only a **historical map of which commit does what** (section 4); `park/00` to `park/06` are **not created**, and there is no separate slice 0 branch: base A is done by `git merge origin/main` **on the canonical branch itself** (one merge commit). The redundant local branch pointers were deleted and the stale staff worktree removed: see `docs/park-branch-policy.md`. **Push is still blocked on repo access.** 2026-12-01 09:30: `gh` is now switched to the personal account **`lhlvu1999`** (active, `ble_axoncorp` kept but inactive), but `lhlvu1999` cannot see `JPTER78/pokesurvivor` ("Could not resolve to a Repository"; `git ls-remote origin` "Repository not found") and has **no pending invitation** (`gh api user/repository_invitations` returns `[]`). Nothing was pushed, no merge was started. The pre-flight of section 8.2 applies the moment Bruce says go.

> **Decisions locked 2026-12-01 (Bruce): `auth: personal`, `base: A`** (details in section 8). Push as the **personal** GitHub account (never `ble_axoncorp`, never `git.taservs.net`); slice 0 is **option A**: merge `origin/main` into `park/00-english-base` (section 3), then rebase the park stack onto it. **Status 2026-12-01: blocked at pre-flight.** `gh auth status -h github.com` still shows only `ble_axoncorp`, `gh repo view JPTER78/pokesurvivor` returns "Could not resolve to a Repository" and `git ls-remote origin` returns "Repository not found", so `git fetch origin` cannot refresh `origin/main` (last fetched 2026-10-26, `bed34edb`) and the merge was **not started** (a merge against a stale `origin/main` would have to be redone). Nothing was pushed. Tip `a3b19c90` (plus a docs commit for this note), 26 commits since `11fe868c`, tests 1171/1171. What Bruce runs: section 8.1.

> **Update 2026-11-30 (PPSL-13, push prep run):** the tip is now `968c2064` on `cursor/park-social-trainer-card`: **25 commits** since the merge base `11fe868c` (the 19 above plus `d3807c4d` product decisions locked, `068483fd` first hour: Next up, Survivor loop CTA, first-walk strip, `e336ee0d` backlog and polish docs, `1abed87c` polish 1, `bdbede11` backlog P0 done, `968c2064` the first-walk strip kept clear of the leader on phones). Tests **1171/1171**, 0 skipped. All 25 commits still carry `Co-authored-by:` (strip them as in 7.3). **Push attempt result: no write access, nothing was pushed** (`gh` is `ble_axoncorp`; `JPTER78/pokesurvivor` is not visible to it). Automation results: [park-playtest-automation.md](./park-playtest-automation.md). Slice mapping of the new commits: `d3807c4d` to slice 5; `068483fd`, `e336ee0d`, `1abed87c`, `bdbede11`, `968c2064` to slice 6.

## 0. TL;DR

> **Superseded in part (2026-12-01):** the "7 stacked PRs" strategy below was replaced by **one integration branch and one PR** (see the decision at the top and section 8.2). Keep reading the rest for the facts (state, divergence, gates, PR body, auth).

- **Recommended strategy:** push a backup of the branch first (after stripping the `Co-authored-by` trailers), then open **7 stacked PRs**, not one
  integration PR. The first slice has to reconcile the English-source conversion with the 36 Spanish commits `origin/main` gained since the branch
  forked, so it needs its own review.
- **Blockers:**
  1. **Auth:** `gh` and ssh authenticate as `ble_axoncorp`, which cannot see `JPTER78/pokesurvivor` ("Repository not found").
  2. **Diverged base:** `origin/main` is 36 commits ahead of the merge base. A trial merge reports 75 conflicting paths.
  3. **Commit trailers:** all 25 commits carry `Co-authored-by:`, which `CLAUDE.md` forbids.
- **Dirty tree:** none. `git status --short` is empty at `968c2064`.

## 1. State of the checkout

| Check | Result |
| --- | --- |
| Branch | `cursor/park-social-trainer-card` @ `968c2064` (local only, no upstream) |
| Working tree | clean, no stashes |
| Remote | `origin` = `https://github.com/JPTER78/pokesurvivor.git` (fetch and push) |
| `git fetch --dry-run` / `git ls-remote origin` | `Repository not found` |
| `gh auth status` | github.com: logged in as **`ble_axoncorp`** (https). Also logged in to `git.taservs.net` as `ble` (Axon's own GitHub, not for this project). |
| `gh repo view JPTER78/pokesurvivor` | `Could not resolve to a Repository`. The repo is private or renamed, or this account has no access. |
| `ssh -T git@github.com` | authenticates as `ble_axoncorp`, same result for `git@github.com:JPTER78/pokesurvivor.git` |
| `origin/main` (last fetched 2026-10-26) | `bed34edb` "Ranking: cada partida lleva un sello del servidor del cooperativo...". The ref is stale: it can not be refreshed without access, so main may have moved further. |
| Local `main` | `11fe868c` (2026-10-20), the merge base. It is stale as well. |
| Local branches | `cursor/english-source-pokemon-park` (= `8619564a`), `park-snapshot-audio-biomes-nursery` (`d6833007`), `park-survivor-link-and-shiny` (`f1459ec0`), `park-audit-and-visitor-requests` (`23f9590d`), `park-research-tree` (`99e97fb1`), `park-legendary-quests` (`a1e72c35`), `park-partner-moments` (`01e5daaf`..`8d329b75`), `park-social-trainer-card` (HEAD). All are ancestors of HEAD. |
| Stale branch and worktree | `cursor/park-staff-seasons-events` @ `5ad44d24` is checked out in `../pokesurvivor-staff-events`. It is **not** an ancestor of HEAD and `git cherry` marks `5ad44d24` as not patch-equivalent. It is the pre-rebase version of `8d329b75`: compare `git diff 5ad44d24 8d329b75 --stat` before deleting. |
| Author on all 25 commits | `Bruce <ble@axon.com>` |
| `Co-authored-by:` trailers | **25 of 25** (24 `ble <ble@axon.com>`, 1 `Cursor <cursoragent@cursor.com>` on `8619564a`). `CLAUDE.md`: "no Co-Authored-By and no AI signature". A Cursor agent hook (`core.hooksPath`) adds them at commit time, so strip them as the last step before a push. |

## 2. Base ref and divergence

Base candidates:

- **`origin/main`** (`bed34edb`): the real target, but diverged.
- Local `main` (`11fe868c`): merge base, stale.
- `cursor/english-source-pokemon-park` (`8619564a`): the first commit of the branch, only useful as an interim base for review.

```
git merge-base HEAD origin/main                 -> 11fe868c   (2026-10-20)
git rev-list --count origin/main..HEAD          -> 25         commits only on the park branch
git rev-list --count HEAD..origin/main          -> 36         commits only on main (2026-10-20 .. 10-26, all Spanish-source)
git diff --stat 11fe868c origin/main            -> 173 files, +11741 / -5323
git diff --stat 11fe868c HEAD                   -> 1151 files, +135660 / -22783
git merge-tree --write-tree HEAD origin/main    -> 75 conflicting paths
```

What the 36 main commits are: Halloween event, ranking and Sentencia changes, co-op TURN and reconnect fixes, mobile fixes, Firestore read/write
cuts, YouTube live button, code clean-up. Main also **deleted** `firestore.rules`, `docs/FIREBASE.md`, `infra/coturn/*` ("server files out of the
repo"), which the park branch had edited.

Where the 75 conflicts come from:

- The English conversion in `8619564a` ("Convert source to English and add the Pokemon Park prototype") rewrites strings and file names that
  main kept editing in Spanish: `js/game.js`, `js/net/*`, `js/systems/*`, `js/ui/*`, `js/entities/*`, `js/lang/*`, `js/data/*`, `README.md`,
  `css/style.css`, `dev.html`.
- Generated or SEO files (`index.html`, `js/app.min.js`, `sw.js`, `sitemap.xml`, `version.json`, `en/*`, `guia/`, `legendarios/`, `novedades/`,
  ...). **Do not hand-merge these**: resolve the sources, then regenerate (`node tools/build.js && node tools/export_data.js && python
  tools/make_seo_pages.py`, per `CLAUDE.md`).
- 3 modify/delete conflicts (the server files above): keep main's deletion.
- `js/data/lang-en.js` is deleted on the park branch and modified on main: re-apply main's string edits to the new English source.

Size of `8619564a` by path: of 1034 files, **854 are park paths** (`js/park`, `js/explore`, `js/ui/park-*`, `dev-park.html`, `dev-explore.html`,
`assets/park`, park tests and docs) and **173 are the Survivor English conversion** (24 `js/data`, 21 `tools`, 17 `js/ui`, 13 `js/systems`,
13 `js/core`, `js/lang`, `js/net`, `css`, `docs`, ...). That commit has to be **split by path** into slice 0 and slice 1 below.

The park commits after `8619564a` do not touch `index.html`, `js/app.min.js` or `version.json`
(`git diff 8619564a HEAD -- index.html js/app.min.js version.json` is empty). **Only slice 0 changes the generated Survivor files.** Merging it
changes `version.json`, so every player's page reloads (`js/core/updater.js`). That is the intended behaviour, but it is a release decision for
Bruce, not a side effect of the park PRs.

## 3. Strategy

**One integration PR (rejected):** 1151 files and +135k lines, with Survivor-string churn mixed into park code. It can not be reviewed, bisected
or reverted per feature.

**Stacked PRs (recommended):** the history is already linear and one feature per commit, with a save-version bump per feature. Seven slices
below; each ends at a green test run.

**Slice 0 has two ways to get done. Bruce picks one:**

- **A. Merge main into the English branch** (`git merge origin/main` on `park/00-english-base`): 75 paths, about 45 real JS conflicts. Keep main's
  behaviour (Halloween, ranking, co-op fixes) and re-translate its new Spanish strings into English; regenerate every generated file;
  honour main's server-file deletions.
- **B. Redo the conversion on top of main** with the English-source flip that is already in the coordinator's todo list (`i18n`, `dicts`,
  `codestrings`, `html`, `seo`, `docs`, `verify`). Slice 0 is then that work and the park stack is rebased onto it. This is cleaner if that
  work lands first, because `8619564a`'s conversion would be superseded.

Either way slices 1 to 6 are mostly additive park files, so they carry only a few real conflicts in shared files (`js/game.js`, `js/core/db.js`,
`js/world/tiles.js`, `js/core/sprites.js`, `js/ui/menu.js`, `js/systems/progress.js`).

Shared Survivor files the park branch edits after the conversion (review aid):
`git diff --stat 8619564a HEAD -- js/core js/world js/data/breeding.js js/game.js js/systems js/ui/menu.js js/ui/run-ui.js js/link js/ui/link-ui.js firestore.rules`
(14 files, +2240 / -8; `js/data/breeding.js` is +981 of that: Nursery data).

## 4. Commit map (historical: the 7 slices are not branches any more; one branch, one PR)

Line counts are `git show --stat` of each commit at the current SHAs. SHAs change when the trailers are stripped, so the branch commands in
section 7 find each commit by its subject.

| # | Slice (PR title) | Commits | Save | Size |
| --- | --- | --- | --- | --- |
| 0 | **English source + reconcile with main** (prerequisite) | non-park half of `8619564a` (173 files) + the main merge or re-conversion | n/a | 173 files plus conflicts |
| 1 | **Pokémon Park: core, ten biomes, expedition walk, Nursery** | park half of `8619564a` (854 files), `d6833007` "WIP snapshot: park audio, ten biomes, bigger wild pools, expedition markers, Nursery and eggs" (108 files, +20.1k) | v11 -> v13 | about 960 files, mostly new |
| 2 | **Survivor link and park shiny encounters** | `f1459ec0` (84 files, +7.4k), `11d70cc8` "Desert gets its fifth land slot..." (6 files) | v14 | 90 files |
| 3 | **Audit, visitor requests, Research Lab** | `017af31d` design doc §22 audit, `23f9590d` visitor requests and nicknames (37 files, +3.9k), `99e97fb1` Research Lab and tree (46 files, +4.0k), `f7dff3f9` §22.5 decisions (`RP_MUL` = 9) | v15, v16 | 85 files |
| 4 | **Legendary quests, partner moments, specialist staff and seasons** | `a1e72c35` (67 files, +6.4k), `01e5daaf` partner and dialogue (49 files, +5.0k), `8d329b75` staff, seasons, spotlights (27 files, +0.9k) | v17, v18, v19 | 143 files |
| 5 | **Social, facilities and polish** | `d3807c4d` product decisions locked (a test, design 22.5), `36b5bf8c` trainer card, snapshot, Trainer book (22 files), `46a1c359` land policy A/B/C (B ships) and the four last buildings (39 files), `3c785f06` twelve evolution achievements, Welcome Center, dev land toggle, park changelog (47 files) | v20, v21 | 108 files |
| 6 | **Expedition UX: art wiring, hazard art, gather feedback, Pocket** | `e638e968` playtest checklist, `622ee502` walk art manifest versioning and SMOKE_WALK (11), `a767473c` textured hazard patches and no-cache dev server (13), `d1150807` gather feedback (8), `7061230a` Pocket panel replaces supply chips and haul card (10), `068483fd` first hour (Next up, Survivor loop CTA, first-walk strip), `e336ee0d` and `bdbede11` backlog and polish docs, `1abed87c` polish 1 (nudge, research and Pocket lines, First steps fold, Haul), `968c2064` strip clear of the leader | none (v21) | 43 files |

Order and dependencies: strictly 0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 6 (the history is linear and later commits edit earlier files). Slices 3 to 6 can
also be merged as one PR if Bruce wants fewer reviews: they are about 380 files of park code with no Survivor-engine edits beyond the link files.

## 5. Pre-push gates

Run on every slice branch, and at least once on the final tip.

```bash
cd ~/Repo/Mino/pokesurvivor
# jsdom and puppeteer-core live in a persistent folder (macOS purges /tmp: it deleted /tmp/parkdom and /tmp/es2en, which made 257 tests
# skip or fail with "Cannot read properties of null (reading 'VirtualConsole')" until reinstalled)
mkdir -p ~/.cache/parkdom && (cd ~/.cache/parkdom && npm init -y >/dev/null && npm i jsdom puppeteer-core)
export JSDOM_PATH=~/.cache/parkdom/node_modules NODE_PATH=~/.cache/parkdom/node_modules
export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" SMOKE_TIMEOUT=90000

node --test tests/*.test.cjs        # expect: tests 1171, pass 1171, fail 0, skipped 0  (at 968c2064)
node tools/build_park.js            # expect "ok: park: 129 scripts ..."; it writes park.html, js/park.min.js, park-version.json (untracked): delete them, do not commit
node tools/dev_server.js 8765 &     # only for manual playtest; the smokes start their own server

# smoke battery (each prints "smoke_park: all N checks passed"; env must be set per command, not through a variable)
SMOKE_VIEWPORT=1440x900 node tools/smoke_park.js                        # 12 checks
SMOKE_VIEWPORT=390x844  node tools/smoke_park.js                        # 12
SMOKE_WALK=http   SMOKE_VIEWPORT=1440x900 node tools/smoke_park.js      # 14 (every biome, swamp marsh, Pocket)
SMOKE_WALK=http   SMOKE_VIEWPORT=390x844  node tools/smoke_park.js      # 14
SMOKE_DEV=http    SMOKE_VIEWPORT=390x844  node tools/smoke_park.js      # 12
SMOKE_PLOTS=http  SMOKE_VIEWPORT=1440x900 node tools/smoke_park.js      # 16
SMOKE_LEGENDS=http SMOKE_VIEWPORT=1440x900 node tools/smoke_park.js     # 18
# also available: =file instead of =http for WALK/PLOTS, SMOKE_NURSERY, SMOKE_REQUESTS, SMOKE_RESEARCH, SMOKE_SOCIAL, SMOKE_FACILITIES,
# SMOKE_BOND, SMOKE_LINK, SMOKE_AUDIO, SMOKE_SHINY (SHINY and LEGENDS are timing-flaky on phone viewports, per park-next-steps.md)
```

Last verified on this checkout (2026-11-30, `968c2064`): the full suite 1171/1171 with 0 skipped; default 1440x900 and 390x844; WALK 1440x900, 390x844 and 844x390;
DEV 1440x900 and 390x844; PLOTS 1440x900, 390x844 and 844x390; LEGENDS 1440x900 and 390x844; SHINY and NURSERY 1440x900; LINK 1440x900 and 390x844. All passed (one real
finding fixed on the way: see park-playtest-automation.md). REQUESTS, RESEARCH, SOCIAL, FACILITIES, BOND and AUDIO were not run.

Slice 0 and any rebased tip additionally need, in this order (generated Survivor files, per `CLAUDE.md`):

```bash
node tools/build.js && node tools/export_data.js && python tools/make_seo_pages.py   # then commit the regenerated files, never hand-merged ones
```

Other gates:

- `git status --short` empty, and no `park.html`, `js/park.min.js` or `park-version.json` committed.
- `git log --format=%B <base>..HEAD | grep -ci co-authored` returns 0 (see section 7).
- Never `git push origin main`. `CLAUDE.md` allows it only when the owner asks, and `CNAME` = `pokesurvivor.com` suggests main is the published branch.
- The Survivor-fairness tests (`tests/link-survivor.test.cjs`, `FAIRNESS (run)` x3) need jsdom: if they show "skipped" or the `VirtualConsole`
  error, jsdom is missing and the gate is NOT green.

## 6. PR body (paste into slice 0 or the top PR; trim per slice)

```markdown
## Pokémon Park (separate page, `dev-park.html` -> `park.html`)

A tycoon-style companion game on its own page with its own save, bundle and version fingerprint (`park-version.json`), so publishing it never
reloads the Survivor page.

### What is in this stack
- **Core:** ten biomes, residents with roles, the real-time expedition walk, Nursery and eggs, audio, hand-made art with code-drawn fallbacks.
- **Survivor link:** a signed-in account's runs of 2+ minutes leave a delivery the park can claim, and park shinies and titles appear in Survivor.
- **Audit features:** visitor requests and nicknames, Research Lab and tree, legendary quests, favourite partner and dialogue moments,
  specialist staff, seasons and conservation spotlights.
- **Social, facilities and polish:** trainer card, park snapshot and Trainer book; Training Yard, Workshop, Conservation Office, Trade Station;
  twelve evolution achievements; Welcome Center; park changelog.
- **Expedition UX:** walk art wiring, textured hazard patches instead of flat rectangles, floating pickups and yield previews, and one
  **Pocket** panel (carried in + gathered this trip, tap to use berries, medicine and bait) replacing the supply chips and the haul card.

### Save versions
Park save **v11 -> v21**, each step migrates older saves forward and is covered by tests:
v15 visitor requests and nicknames, v16 Research Lab, v17 legendary quests, v18 partner moments, v19 staff and seasons, v20 trainer card
and book, v21 land policy and the Training Yard sessions (v13 core and Nursery, v14 Survivor link and shiny before them).

### Survivor fairness unchanged
- The park gives a Survivor run no extra life, healing, damage, drops or experience: three `FAIRNESS (run)` tests compare a seeded run with no
  park against one with a maxed park and link, at the start and 60 seconds in (`tests/link-survivor.test.cjs`).
- Survivor files touched after the English conversion are limited to the link, menu, run summary and save hooks and shared data
  (`git diff --stat 8619564a HEAD -- js/core js/world js/data/breeding.js js/game.js js/systems js/ui/menu.js js/ui/run-ui.js js/link js/ui/link-ui.js`).
- The Survivor ranking is untouched. No Firebase, Identity Platform or paid-service change (project stays `pokesurvivor-free`).

### Land policy
Land policy **B** ships (+1 land slot per park); A and C are in code behind one switch (`js/park/land-policy.js`) and a dev-only toggle.

### Tests
`node --test tests/*.test.cjs` -> **1171/1171** (0 skipped) at `968c2064`. Smokes (`tools/smoke_park.js`) pass for default, WALK, DEV, PLOTS and
LEGENDS at 1440x900 and/or 390x844. `node tools/build_park.js` succeeds (129 scripts) with the dev block stripped.

### Not in this PR
No public publish, no `make_seo_pages.py` production cutover, no server-side trainer codes or social visits.
```

(For slice 0 only: say that it **does** change generated Survivor files and `version.json`, so merging it triggers the in-game auto-update
reload.)

## 7. Auth and exact commands for Bruce

### 7.1 Auth, pick one

1. **You own or are a collaborator on `JPTER78/pokesurvivor` under another GitHub login:**
   ```bash
   gh auth login -h github.com            # log in as the account that has write access (JPTER78 or a collaborator)
   gh auth status -h github.com           # the active account must NOT be ble_axoncorp
   gh repo view JPTER78/pokesurvivor --json name,visibility,viewerPermission   # expect WRITE or ADMIN
   ```
2. **`ble_axoncorp` should push:** the repo owner invites it as a collaborator (Settings -> Collaborators, write), then accept the invite.
   `ble_axoncorp` is an Axon-linked account and `~/.gitconfig` also logs in to `git.taservs.net` (Axon's GitHub): this is a personal project, so
   prefer a personal account, and do not push it to `git.taservs.net`.
3. **Fork (only works if the upstream is visible to the account):**
   `gh repo fork JPTER78/pokesurvivor --clone=false` then `git remote add fork https://github.com/<you>/pokesurvivor.git`. If the upstream is
   private, ask the owner for access first: a fork of a private repo needs read access.
4. **Backup only, no PR yet:** `gh repo create <you>/pokesurvivor --private` and push there (`git remote add backup ...`). Slice PRs can be opened
   inside that repo against its own `park/00-english-base`.

### 7.2 Branch to push

`cursor/park-social-trainer-card` (the whole linear history, 25 commits). For the stack use `park/00-english-base` ... `park/06-expedition-ux`
(section 7.4). The PR head for review of everything at once is `cursor/park-social-trainer-card`.

### 7.3 Strip the `Co-authored-by` trailers and set the personal author (local, rewrites all commits since the fork, tree unchanged)

Checked on a throwaway branch: every commit rewritten, 0 trailers left, author and committer all `Bruce Le <62731280+lhlvu1999@users.noreply.github.com>`, identical tree hash, dates kept. Take a safety branch first.

```bash
cd ~/Repo/Mino/pokesurvivor
git status --short                                  # must be empty
git branch backup/pre-strip-$(git rev-parse --short HEAD)    # local safety copy (never deleted)
ID="Bruce Le"; MAIL="62731280+lhlvu1999@users.noreply.github.com"
FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch -f \
  --env-filter "export GIT_AUTHOR_NAME='$ID' GIT_AUTHOR_EMAIL='$MAIL' GIT_COMMITTER_NAME='$ID' GIT_COMMITTER_EMAIL='$MAIL'" \
  --msg-filter "perl -0pe 's/\n+Co-authored-by:[^\n]*\n?//gi; s/\s+\$/\n/'" 11fe868c..HEAD
git log --format=%B 11fe868c..HEAD | grep -ci 'co-authored'        # expect 0
git log --format='%an <%ae> | %cn <%ce>' 11fe868c..HEAD | sort | uniq -c   # expect one line, the personal identity twice
git rev-parse HEAD^{tree}                                          # must equal the tree hash printed before the rewrite
git update-ref -d refs/original/refs/heads/cursor/park-social-trainer-card
# a new commit made by the Cursor agent hook may add a Co-authored-by trailer again: strip once more right before pushing.
```

### 7.4 Cut the stack (**not used**: kept only in case a stacked PR is wanted later) (after the strip; and after slice 0 is decided)

```bash
cd ~/Repo/Mino/pokesurvivor
sha() { git log --format=%H -1 --grep="$1" HEAD; }   # finds a commit by subject, whatever its new SHA
# slice 0 first: park/00-english-base = origin/main + the English conversion reconciliation (option A or B in section 3). Until it exists,
# the slice branches below are cut from the linear history and can be pushed to a fork/backup for review.
git branch park/01-core               "$(sha '^WIP snapshot: park audio')"        # needs the park half of 8619564a to be split off first
git branch park/02-survivor-link      "$(sha '^Desert gets its fifth land slot')"
git branch park/03-requests-research  "$(sha '^Design doc 22.5: decisions in force')"
git branch park/04-legends-partner-staff "$(sha '^Park: specialist staff, seasons')"
git branch park/05-social-facilities  "$(sha '^Park: the twelve last evolution achievements')"
git branch park/06-expedition-ux      "$(sha '^Walk: one Pocket panel')"
git branch -vv | grep 'park/0'
```

Splitting `8619564a` by path (for slices 0 and 1), done on `park/00-english-base` and `park/01-core`:

```bash
# park half = the 854 park paths, English half = everything else in that commit
git show --name-only --format= "$(git log --format=%H -1 --grep='^Convert source to English')" \
 | grep -E '^(js/park|js/explore|js/ui/park|dev-park|dev-explore|assets/park|tests/park|tests/explore|docs/Pokemon_Park|docs/ART_PROMPTS)' > /tmp/park-paths.txt
wc -l /tmp/park-paths.txt     # expect about 854
```

### 7.5 Push and open PRs (run only when you decide)

> **Replaced by section 8.2** (one branch, one draft PR). The block below is the old 7-branch version, kept for reference only.

```bash
cd ~/Repo/Mino/pokesurvivor
git fetch origin                                     # first time it actually works: re-check the divergence numbers of section 2
git push -u origin cursor/park-social-trainer-card   # backup of the whole linear history (use `fork` or `backup` instead of `origin` per 7.1)
git push -u origin park/00-english-base park/01-core park/02-survivor-link park/03-requests-research \
                   park/04-legends-partner-staff park/05-social-facilities park/06-expedition-ux

# stacked PRs: each base is the previous slice's branch; retarget the first to main once slice 0 is merged
gh pr create --draft --base main                       --head park/00-english-base    --title "English source: reconcile with main" --body-file /tmp/pr-00.md
gh pr create --draft --base park/00-english-base       --head park/01-core            --title "Pokémon Park: core, ten biomes, expedition walk, Nursery" --body-file /tmp/pr-01.md
gh pr create --draft --base park/01-core               --head park/02-survivor-link   --title "Park: Survivor link and shiny encounters" --body-file /tmp/pr-02.md
gh pr create --draft --base park/02-survivor-link      --head park/03-requests-research --title "Park: audit, visitor requests, Research Lab" --body-file /tmp/pr-03.md
gh pr create --draft --base park/03-requests-research  --head park/04-legends-partner-staff --title "Park: legends, partner moments, staff and seasons" --body-file /tmp/pr-04.md
gh pr create --draft --base park/04-legends-partner-staff --head park/05-social-facilities --title "Park: trainer card, facilities, land policy, polish" --body-file /tmp/pr-05.md
gh pr create --draft --base park/05-social-facilities  --head park/06-expedition-ux   --title "Park: expedition UX, hazard art, Pocket" --body-file /tmp/pr-06.md
```

Notes:

- `--draft` keeps merging off until Bruce has read each one; drop it per PR.
- GitHub does not rebase a stack when its parent merges: after merging a slice, retarget the next PR's base (`gh pr edit <n> --base main`)
  and rebase it.
- No `git push --force` is needed unless the trailers are stripped after a first push (then the stack is re-pushed with
  `--force-with-lease` on branches nobody else uses).
- Tidy later: `git worktree remove ../pokesurvivor-staff-events` and `git branch -D cursor/park-staff-seasons-events` once
  `git diff 5ad44d24 8d329b75 --stat` shows nothing you need.

## 8. Decisions

### 8.0 Locked 2026-12-01

| Decision | Value | What it means |
| --- | --- | --- |
| Which account pushes | **`personal`**: the GitHub login that owns or collaborates on `JPTER78/pokesurvivor` (not `ble_axoncorp`, not `git.taservs.net`) | `gh auth status -h github.com` must show that login as active before any fetch or push |
| Slice 0 | **`base A`**: `git merge origin/main` on `park/00-english-base` (75 conflicting paths as of the last fetch). Keep main's behaviour (Halloween event, ranking, co-op, mobile, cloud-read cuts); English source wins for strings; honour main's deletions (`firestore.rules`, `docs/FIREBASE.md`, `infra/coturn/*`); regenerate the generated files, never hand-merge them | work order in 8.2 |
| Stack or fewer PRs | **decided 2026-12-01 (later): one integration branch, one PR** (override of the 7-stack default) | the slice table in section 4 is a commit map only |
| `version.json` reload | **accepted** as part of the slice 0 merge (base A): every player's page reloads once (`js/core/updater.js`) | draft PR 0 only; Bruce merges it |

### 8.1 Access (state 2026-12-01 09:30) and what Bruce must do

| Check | Result |
| --- | --- |
| Active `gh` account on github.com | **`lhlvu1999`** (personal; switched with `gh auth switch -h github.com -u lhlvu1999`). `ble_axoncorp` is still logged in but **inactive**, as is `git.taservs.net` (`ble`, not used for this project). |
| `gh repo view JPTER78/pokesurvivor --json viewerPermission,nameWithOwner` | `Could not resolve to a Repository`: **no access (blocked)** |
| `git ls-remote origin` / `git fetch origin` | `Repository not found`: fetch **not possible** |
| Pending invitation for `lhlvu1999` | **none** (`gh api user/repository_invitations` is `[]`) |
| Repo-local git identity (2026-12-01) | **`Bruce Le <62731280+lhlvu1999@users.noreply.github.com>`** (`git config --local`; the global config stays `Bruce <ble@axon.com>`, untouched). The noreply form (GitHub id 62731280) ties commits to `lhlvu1999` without publishing the gmail address; the GitHub profile name is "Vu Le", so the display name is one command if Bruce prefers it (`git config --local user.name "Vu Le"`). |
| What `JPTER78` shows publicly | a real user (Jonathan Piera Torregrosa) with only two public repos: `pokesurvivor-live` and `portfoliojonathanpieratorregrosa`. So `JPTER78/pokesurvivor` is **private** (or renamed or deleted): a private repo is invisible, not "denied", to a user without access. `pokesurvivor-live` is public and is probably the published-site repo (it matches the `live` branch seen on the remote), not the source. |

What unblocks it, in this order (nobody on this side can do step 1):

1. **The owner (`JPTER78`) invites `lhlvu1999` as a collaborator with Write access** (repo Settings, Collaborators, Add people), or, if the source repo has another name or owner, sends the right `owner/name`
   (then `git remote set-url origin https://github.com/<owner>/<name>.git`).
2. `lhlvu1999` accepts the invite (the e-mail to lhlvu.1999@gmail.com, or https://github.com/JPTER78/pokesurvivor/invitations, or `gh api -X PATCH user/repository_invitations/<id>`).
3. Check: `gh auth status -h github.com` (active `lhlvu1999`), then `gh repo view JPTER78/pokesurvivor --json viewerPermission,nameWithOwner` must show `WRITE` or `ADMIN`.
4. Say "go": the work order in 8.2 starts at the pre-flight.

If the owner will not grant access, the alternative is a **private backup repo under `lhlvu1999`** (`gh repo create lhlvu1999/pokesurvivor --private`), with the same one-branch, one-PR plan inside it; the slice-0 merge still needs a current `origin/main` from upstream, so that option cannot do base A on its own.

### 8.2 Work order once access works (one branch, one PR; each milestone reports auth, fetch, SHA, test count, push URL)

1. **Pre-flight:** `gh auth status -h github.com` (the personal account active, not `ble_axoncorp`), `gh repo view <upstream> --json viewerPermission` (WRITE or ADMIN), `git fetch origin`, refresh the divergence numbers against the tip, run the full test suite. If any of it fails, stop and report.
2. **Safety, trailers and authors:** `git branch backup/pre-strip-<short-sha>`, then the one pass of 7.3: strip `Co-authored-by` **and set author and committer to the personal identity** on every commit since `11fe868c` (tree unchanged), re-run the tests. Done **before** the merge, so the merge commit is the only commit that is not a rewrite.
3. **Base A, on the canonical branch:** `git merge origin/main` (about 75 conflicting paths as of the last fetch): main's behaviour kept (events, ranking, co-op, mobile, cloud-read cuts), English source wins for strings, main's deletions honoured (`firestore.rules`, `docs/FIREBASE.md`, `infra/coturn/*`); regenerate with `node tools/build.js && node tools/export_data.js && python tools/make_seo_pages.py` (never hand-merge generated files); `docs/park-slice0-merge-notes.md` (repo and parent store) records the conflict summary; full tests green, plus the default, WALK, DEV, PLOTS and LEGENDS smokes at the usual viewports.
4. **Push:** `git push -u origin cursor/park-social-trainer-card`, then **one draft PR** (base `main`, head the canonical branch, title and body from section 6). Rename the branch (for example `park/integration`) only if Bruce asks, before the push. `--force-with-lease` only on a branch Bruce owns after a later strip; never `--force`.
5. Nothing else is opened: no slice PRs.

### 8.3 Locked and still open

- **`authors: personal` (locked 2026-12-01, Bruce):** the trailer strip also rewrites the **author and committer** of every commit since the fork (`11fe868c`) to `Bruce Le <62731280+lhlvu1999@users.noreply.github.com>`: tree unchanged, dates kept, 30 commits at the time of writing. Nothing of the employer address `ble@axon.com` goes upstream.
  The repo-local git identity is already set to the same value, so every new commit on the canonical branch (and the merge commit of base A) uses it. The global git config was not changed.
  Checked on a throwaway branch (2026-12-01): 30 commits rewritten, 30 of 30 with the personal author and committer, 0 `Co-authored-by` left, identical tree hash, dates kept. The exact command is in 7.3.
- **`gh` account:** `lhlvu1999` active (locked: personal project, not Axon).
- **Access** (8.1): the only thing that blocks the push. Push stays blocked until `gh repo view JPTER78/pokesurvivor` works **or** Bruce says **`backup`** (a private `lhlvu1999/pokesurvivor`).
- Whether slices 3 to 6 stay one PR: decided (one PR).
