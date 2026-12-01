# Park branch policy

Decided by Bruce on 2026-12-01: **one branch holds all the park work, and it goes out as one pull request.** No slice branches for day-to-day work.

## The rule

| | |
| --- | --- |
| **Canonical branch** | **`cursor/park-social-trainer-card`** (the name is historical; it is kept on purpose: a rename helps nobody until the push, and the plan says where to rename if wanted) |
| **Shape** | linear: every park commit since the fork from `main` (`11fe868c`) is on it, oldest first, no merges yet |
| **Remote (2026-12-01)** | `origin` = https://github.com/lhlvu1999/pokeZoo (public). GitHub has `main` and `cursor/park-social-trainer-card`, the same commit. The old upstream is the local remote `jpter78` (https://github.com/JPTER78/pokesurvivor.git, not visible to this account, never fetched) |
| **Tip when this was written** | `152db038` (28 commits since `11fe868c`) |
| **Other branches** | none for the park. `main` stays: it is the local copy of the fork point and tracks `origin/main` |
| **Slice branches `park/00`..`park/06`** | **not created.** The slice table in `docs/park-push-plan.md` is only a map of which commit does what (for reading and for a later stacked PR if ever wanted) |
| **Work from now on** | commit on the canonical branch; one commit per change; no side branches unless a change is risky enough to try apart (then merge it back fast-forward and delete the branch the same day) |
| **Identity** | repo-local `Bruce Le <62731280+lhlvu1999@users.noreply.github.com>` (personal project, GitHub account `lhlvu1999`); the global git config is never touched; every new commit uses it |
| **`backup/*`** | created only by the push prep (`backup/pre-strip-<short-sha>`); never deleted by clean-ups |

## What was removed on 2026-12-01

Local branch pointers that were **strict ancestors of HEAD** (every commit they point to is already in the canonical branch, so deleting the pointer loses nothing):

| Branch | SHA it pointed to | Why it existed |
| --- | --- | --- |
| `cursor/english-source-pokemon-park` | `8619564a` | English conversion plus the Park prototype (the first commit) |
| `cursor/park-snapshot-audio-biomes-nursery` | `d6833007` | WIP snapshot: audio, ten biomes, Nursery |
| `cursor/park-survivor-link-and-shiny` | `f1459ec0` | Survivor link and park shinies |
| `cursor/park-audit-and-visitor-requests` | `23f9590d` | visitor requests and nicknames |
| `cursor/park-research-tree` | `99e97fb1` | Research Lab and the tree |
| `cursor/park-legendary-quests` | `a1e72c35` | legend trails |
| `cursor/park-partner-moments` | `8d329b75` | partner moments, then staff and seasons |

Each SHA is still on the canonical branch: `git branch <name> <sha>` brings any of them back.

**Not an ancestor, removed because superseded:** `cursor/park-staff-seasons-events` (`5ad44d24`) and its worktree `../pokesurvivor-staff-events`.
Checked: `5ad44d24` is the same commit as `8d329b75` ("specialist staff, seasons and conservation spotlights") from before the partner-moments commit was rebased under it. Every file it touches
is in HEAD with the same content except (a) the save version numbers (18 there, 19 after partner moments in between), which the later commit moved on purpose, and (b) `js/park/dev-staff-events.js`, whose
HEAD version is the newer one (it guards itself with `if (!window.G || !G.ParkDev) return;` and sits inside the dev block). `staff.js`, `seasons.js`, `staff-config.js`, `seasons-config.js` and `park-events-ui.js`
are byte-identical. The worktree was clean and there were no stashes. `5ad44d24` stays in the reflog for about 90 days (`git branch <name> 5ad44d24`).

## What is kept

- `main` (`11fe868c`): the fork point, tracks `origin/main` (`bed34edb` as last fetched 2026-10-26, 36 commits ahead until a fetch works).
- `cursor/park-social-trainer-card`: the canonical branch.

## When the push is unblocked (write access to the upstream, `auth: personal`, `base: A`)

One branch, one PR; no slice 0 branch. In this order (details in `docs/park-push-plan.md` section 8.2):

1. pre-flight: `gh auth status` (the personal account), `gh repo view ... viewerPermission` (WRITE or ADMIN), `git fetch origin`, refresh the divergence numbers, full tests;
2. safety branch `backup/pre-strip-<short-sha>`, strip the `Co-authored-by` trailers (tree unchanged), tests again;
3. `git merge origin/main` **into the canonical branch** (one merge commit that resolves the roughly 75 conflicting paths: base A), regenerate the generated files, tests and the key smokes;
4. `git push -u origin cursor/park-social-trainer-card` and one **draft** PR (base `main`, head that branch). Rename the branch only then, if Bruce wants (for example `park/integration`).
