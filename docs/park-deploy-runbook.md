# Pokémon Park: deploy runbook

Written 2026-12-01 for Bruce. Read this once, then use section 9 (one checklist) when you deploy. It covers the **site** (PokéSurvivor and the Park page together) and the **Firestore rules** of published parks. It adds nothing paid and never touches Identity Platform (`CLAUDE.md`).

**State today.** Nothing has been uploaded to any live host by this work. Everything below the "Verified here" line of section 8 was run locally; what needs your accounts is listed as steps with the exact commands. The park branch is `cursor/park-social-trainer-card` (pushed to `lhlvu1999/pokeZoo`, public, same commit as its `main`).

## 1. How the site is served (the facts)

| Piece | What it is |
| --- | --- |
| Host | **GitHub Pages**, "Deploy from a branch", branch `main`, folder `/ (root)`: the **whole tree** is the site; there is no build step on the server and no upload list. What is in the repository is what players get (`docs/PUBLICAR.md`). |
| Domain | `pokesurvivor.com` through the `CNAME` file; DNS on Cloudflare, records **DNS only (grey cloud)** to GitHub Pages (`docs/DOMINIO.md`). Cloudflare is only the domain: no Worker, no TURN. |
| Repository that serves it today | The upstream `JPTER78/pokesurvivor` (private; there is also a public `JPTER78/pokesurvivor-live` that only holds the YouTube "live" flag). **`lhlvu1999` has no access to it** (`gh repo view JPTER78/pokesurvivor` says not found). |
| Back end | Firebase project **`pokesurvivor-free`**: Authentication (free, no Identity Platform), Firestore, Realtime Database. Its web config is in `js/core/firebase-config.js` (public by design). Rules are deployed by hand, never by the site. |
| What the park branch has not done | It is **not merged with upstream `main`**: 36 upstream commits since 2026-10-20, about 75 conflicting paths, and upstream deleted `firestore.rules`, `docs/FIREBASE.md` and `infra/coturn/*` from the repository on purpose. The merge plan is `docs/park-push-plan.md` section 8.2 (base A). |

## 2. The artifact set (what ships, and who makes it)

Everything under "generated" is made by `node tools/build.js && node tools/export_data.js && python3 tools/make_seo_pages.py` and committed. **Never edit a generated file by hand** (`CLAUDE.md`: edit `dev.html` / `dev-park.html`).

| Path | Role | Made by |
| --- | --- | --- |
| `index.html`, `js/app.min.js`, `version.json` | PokéSurvivor: page, bundle, fingerprint (`index.html` loads `app.min.js?v=<same hash as version.json>`) | `tools/build.js` from `dev.html` |
| `park.html`, `js/park.min.js`, `park-version.json` | The Park page (`noindex`), its bundle (no Dev mode in it), its own fingerprint (`park.html` loads `park.min.js?v=<park-version.json>`) | `tools/build_park.js` (run by `build.js`) from `dev-park.html` |
| `js/lang/<lang>.js`, `js/lang/park-<lang>.js` for fr, it, pt-BR, zh-Hans, zh-Hant, and `js/core/locales.js` | Translations; `park.html` and `index.html` load them with `locales.js?v=<hash>` (the hash is part of the version, so new text reaches players like new code) | `tools/build_langs.js` from `js/data/lang-*.js` (run by the build) |
| `assets/park/ready/` (+ `ready/1x/`), `assets/park/manifest.js`, `assets/park/manifest.json`, and the raw `assets/park/<group>/` files | The hand-made art. The build refuses a stale manifest | `node tools/prepare_park_art.js` when art changed |
| `sw.js`, `manifest.webmanifest`, `favicon.ico`, `css/`, `assets/` (Pokémon sprites, icons, fonts) | The installable app: network first for code and the park, sprites cached | hand-written |
| `js/core/updater.js`, `js/park/updater.js` | Move players to a new version by themselves (section 6) | hand-written; **never remove** (`CLAUDE.md`) |
| `404.html`, `robots.txt`, `sitemap.xml`, `CNAME`, `en/`, `guide/`, `items/`, `moves/`, `news/`, `pokedex/`, `shinies/`, `support/`, `types/`, `legendaries/`, `achievements/`, `contact/` and the old Spanish slugs (`guia/`, `legendarios/`, ... redirect stubs) | SEO pages and the redirects | `export_data.js`, `make_seo_pages.py` |
| `firestore.rules`, `firebase.json`, `firestore.indexes.json`, `database.rules.json` | **Not site files.** Deployed to Firebase by hand (section 7). They sit in the repository only so they are reviewed and tested | hand-written |
| `docs/`, `tests/`, `tools/`, `art-prompts/` | Never needed by a visitor (Pages serves them anyway; the preview workflow leaves them out) | |

Size: about 123 MB served (110 MB is `assets/`), 14.7 thousand files; GitHub Pages allows 1 GB per site, so there is room.

## 3. Pre-flight (local, safe: no network, nothing changes)

```
node --test tests/*.test.cjs                 # all green (1,320+ tests)
node tools/build.js && node tools/export_data.js && python3 tools/make_seo_pages.py
git status --short                           # only the generated files above may differ; commit them
bash tools/deploy_checklist.sh               # = node tools/deploy_check.js: the artifact set holds together
```

`tools/deploy_check.js` fails (exit 1, "do not upload") if: a required file is missing; a page does not load the bundle of its `version.json` / `park-version.json`; the two pages disagree on the translation version; the art manifest is stale or a listed file is missing; the park page or bundle has Dev mode; the game bundle has park code; `MAINTENANCE` is not `false`; a private key, token or service-account file is tracked; a file is over 50 MB; `firestore.rules` lost the saves rules or the closed default, has published-parks rules without the `parkOpen()` switch, or anything mentions Identity Platform. An uncommitted change is only a warning. The smokes are `SMOKE_X=1`, `SMOKE_WALK=http`, `SMOKE_DEV=1 node tools/smoke_park.js` at 1440x900 and 390x844 (`docs/park-playtest-automation.md`).

## 4. Where to deploy: choose one path

| Path | Result | Needs |
| --- | --- | --- |
| **A. The live site (`pokesurvivor.com`)** | Players get the park. The only way to reach the real domain today | The owner of `JPTER78/pokesurvivor` gives `lhlvu1999` **Write** access (or does steps A3 to A6 himself); the slice-0 merge with upstream |
| **B. A preview** on `https://lhlvu1999.github.io/pokeZoo/` | Test the real thing online before A, or keep a public demo. Does **not** touch `pokesurvivor.com` | Two clicks in repository Settings (B1), one workflow run |
| C. Move the domain to `lhlvu1999/pokeZoo` | Not recommended: it takes the domain away from the repository that owns it | Owner's consent, DNS and Pages changes |

### Path B: the preview (do this first if you only want to see it online)

`.github/workflows/pages-preview.yml` is started by hand only (`workflow_dispatch`), uses no secrets, runs `tools/deploy_check.js` first, leaves out `CNAME` (so it never claims `pokesurvivor.com`), the sources, the tests and the rules files, and publishes the rest.

1. B1. GitHub > `lhlvu1999/pokeZoo` > **Settings > Pages > Build and deployment > Source: GitHub Actions**. (Command line instead: `gh auth switch -h github.com -u lhlvu1999 && gh api -X POST repos/lhlvu1999/pokeZoo/pages -f build_type=workflow`.)
2. B2. **Actions > pages-preview > Run workflow** (branch `main`). When it is green it prints the address: `https://lhlvu1999.github.io/pokeZoo/` (the game) and `/park.html` (the park).
3. B3. To sign in there: Firebase console > project **pokesurvivor-free** > **Authentication > Settings > Authorized domains > Add domain** `lhlvu1999.github.io`. **The preview uses the real project and real accounts**: use a test account, and remember a publish from the preview is a real publish once the rules are deployed.
4. B4. Check it from your machine: `node tools/deploy_check.js --remote https://lhlvu1999.github.io/pokeZoo/` (it compares the live files with this folder; the preview has no `CNAME`, which the check does not ask of a remote). The Search Console and share-image URLs in the SEO pages point at `pokesurvivor.com`: the preview is not for Google.

To take the preview down: Settings > Pages > Unpublish site.

### Path A: the live site

A1. **Access.** The owner of `JPTER78` invites `lhlvu1999` (repository Settings > Collaborators > Add people, **Write**), you accept (e-mail, or <https://github.com/JPTER78/pokesurvivor/invitations>). Check: `gh repo view JPTER78/pokesurvivor --json viewerPermission,nameWithOwner` must say `WRITE` or `ADMIN`. If the repository has another name, `git remote set-url origin https://github.com/<owner>/<name>.git`.

A2. **The merge** (done once, by a person with a green light): follow `docs/park-push-plan.md` section 8.2 (pre-flight, safety branch `backup/pre-strip-<sha>`, merge upstream `main` into the park branch resolving the roughly 75 paths with base A, **regenerate** the generated files, tests, smokes). Two things to decide while merging:
   - **The rules file.** Upstream deleted `firestore.rules` from the repository ("server files out of the repo"). Keep that choice (resolve the modify/delete as a deletion in the public repository and **keep your private copy** of the file for section 7), or keep the file in the repository. The published-parks block is also available alone with `node tools/park_rules_block.js --print`, so no copy of the whole file is needed. Do not leave the admin account id in a public file if upstream removed it for that reason.
   - **The `CNAME`** must stay `pokesurvivor.com`.

A3. **Check the merged tree:** `node --test tests/*.test.cjs`, the build trio of section 3, `bash tools/deploy_checklist.sh` (must end `ready to upload`), `git status` clean.

A4. **Record the way back** before pushing: `git tag deployed-$(date +%Y%m%d)-before <the SHA the live site serves now>` and `git rev-parse origin/main` in your notes (section 6, rollback).

A5. **Push** (commits without a "Co-Authored-By" line or an AI signature, `CLAUDE.md`; only when you decide): `gh auth switch -h github.com -u lhlvu1999 && git push origin <branch>:main` (a fast-forward; never `--force` unless you are rolling back).

A6. **Wait 1 to 2 minutes** (Pages builds), then verify (section 5).

## 5. Verify the live site

```
node tools/deploy_check.js --remote https://pokesurvivor.com/
```

It reads the live `version.json`, `park-version.json`, both pages, `sw.js`, the two bundles, the five park language bundles and one prepared art file, and says whether they are the release in this folder. By hand:

```
curl -s https://pokesurvivor.com/version.json ; cat version.json             # the same "v"
curl -s https://pokesurvivor.com/park-version.json ; cat park-version.json   # the same "v"
curl -sI https://pokesurvivor.com/park.html | head -1                        # 200
```

Then open `https://pokesurvivor.com/park.html` in a private window: the login screen loads, a guest game starts, the first walk works, Account > Language switches the whole page, and (after section 7) a signed-in account sees "Publish my park". `docs/park-playtest-checklist.md` lists the rest. If the page is the old one, it is almost always the browser or the service worker: hard-reload once (the updater also does it within 5 minutes).

## 6. How players move to the new version, and the way back

- **The updater** (`js/core/updater.js` for the game, `js/park/updater.js` for the park) checks `version.json` / `park-version.json` every 5 minutes. Outside a run (menu, co-op room) players get a 5-second notice and a reload; if they are in the gacha, the upgrade shop, settings or a text field it waits; **during a run it never interrupts**: the run is saved as usual and the page reloads on return to the menu; pending cloud data is uploaded before the reload. The two versions are separate files: publishing the park does not reload Survivor players and the other way round.
- **`sw.js`** serves code and the park page network first, so a new file always arrives; offline it serves the last copy.
- **Rollback of the site (Path A):** `git revert <bad commit>` (several commits: `git revert <old>..<new>`) and push a normal commit, so history stays and the updater moves everyone back within five minutes. Only if a normal revert is impossible: `git push --force-with-lease origin <known good SHA>:main` (it rewrites history; note the SHA first, section A4). **Path B:** run the workflow again from the older commit, or Unpublish.
- **Rollback limits:** the park save is version 24 since `55a2fd58` (it holds the account's signing key `p.trainer.key`). A build older than that can drop the key on its next save (a new trainer id; old signed codes stay valid but show the old id). So prefer **roll forward** (a fix on top) over going back past the signed-codes release. The published-parks rules are separate from the site: roll them back in the console (section 7) or flip the kill switch, no site rollback needed.

## 7. Firestore rules for published parks (Tier 2)

Published parks need new rules (`parkVisits`, `parkClaims`, `parkReports`, with the `parkOpen()` kill switch). **Until you deploy them, the Publish button is answered "The server did not accept it" and a lookup by id "Published parks are closed for now"; the codes keep working and nothing breaks.**

**Do not replace the live rules with this repository's file blindly.** The rules in the console may have moved on since the file was written (upstream changed Firestore rules after the fork). Add only the block:

1. Firebase console (<https://console.firebase.google.com>) > project **pokesurvivor-free** > **Firestore Database > Rules**. Copy everything into a file, e.g. `live-rules.txt`. (Also useful: the **Rules history** menu there lets you restore any earlier release.)
2. In this repository: `node tools/park_rules_block.js --check live-rules.txt` (says whether it can be merged and which helper is missing, if any), then `node tools/park_rules_block.js live-rules.txt > merged-rules.txt`. It inserts only the published-parks block, just before the closed default, and refuses if the live rules already have it or lack `signedIn()`, `me()`, `admin()` or `every()` (then paste `--print` by hand and adapt).
3. Optional, recommended (needs Java 11 to 17 and npm; nothing is sent to Firebase): run the block against the real rules engine: `mkdir -p ~/.cache/rulestest && cd ~/.cache/rulestest && npm init -y && npm i firebase-tools@13 @firebase/rules-unit-testing firebase`, put `merged-rules.txt` as `firestore.rules` in a folder `X`, then `RULES_ROOT=X npx firebase emulators:exec --only firestore --project demo-park --config <repo>/firebase.json "node <repo>/tools/test_rules_emulator.js"`: 10 of 10 must pass (the last one checks that the saves are still owner-only).
4. Paste `merged-rules.txt` in the console's Rules tab > **Publish**. Or, from a terminal that is signed in (`npx firebase-tools@13 login`): save it as `firestore.rules` and `npx firebase-tools@13 deploy --only firestore:rules --project pokesurvivor-free`. **Always `--only firestore:rules`**: anything else (`--only auth`, blocking functions, MFA, "Upgrade to Identity Platform") is forbidden (`CLAUDE.md`).
5. Check: sign in on the park page, Account > Trainer card > Publish my park (tick the box, press); then in another browser or as a guest type the trainer id in Look at a code. In the console, **Firestore Database > Data** now has `parkClaims`, `parkVisits`.
6. **Alarms** (so a runaway is seen the same day; the free plan cannot spend money by itself): Billing > Budgets and alerts > a budget of 0 USD with e-mail alerts; Firebase console > Usage and billing > Firestore usage.
7. **Kill switch**, when anything goes wrong (abuse, quota, a bad report): in the Rules tab change `function parkOpen() { return true; }` to `return false;` and Publish. Reads, publishes and reports stop at once with no site rebuild; owners can still delete their own copy. Change it back to reopen. The slower, per-release switch is `PUBLISH.enabled` in `js/park/trainer-config.js`.
8. **Reports** are read by you in the console (Firestore Database > `parkReports`, one document per reporter and trainer: `id`, `why`, `by`, `at`). To remove a published park: delete `parkVisits/<id>`; to free a squatted trainer id also delete `parkClaims/<id>` (the owner can then publish again). The admin account id in the rules is the same one as the hidden moderation screen.
9. **If you restrict the web API key** (Google Cloud console > APIs & Services > Credentials), allow `https://pokesurvivor.com/*` and the preview address, or visits by id answer 403.
10. **Privacy page:** add the privacy paragraph of the Publish card (it is in `docs/park-social-mvp.md`) to the site's privacy text.

**Rollback of the rules:** Rules tab > Rules history > the earlier release > Restore (or the kill switch above). Nothing in the site depends on the new rules being present.

## 8. What was checked here, and what was not

**Verified here (2026-12-01, on the commit that adds this file):** the full test suite and the three smokes; the build trio runs clean and the checker accepts its output; `tools/deploy_check.js` passes on this repository and fails on each of 14 deliberate faults (`tests/deploy-check.test.cjs`); `--remote` against a local server; the published-parks rules against the real Firestore rules engine (emulator, 10 of 10, also after merging the block into an older rules file with `park_rules_block.js`); `git push` access to `lhlvu1999/pokeZoo` (the branch is there). A dry-run of a push to the upstream is **impossible** from here: it answers "Repository not found" (no access).

**Not done, because it needs your accounts or a decision:** any push to `JPTER78/*`; enabling GitHub Pages anywhere; the merge with upstream; deploying the rules to `pokesurvivor-free`; the Firebase authorized domain for the preview; the budget alerts; the privacy page.

## 9. Bruce's checklist (one list)

Pick path **B** to look at it online first, path **A** for the real site. Tick in order.

- [ ] **Decide the target.** B (preview, nothing risky) or A (live). If A: ask the owner of `JPTER78/pokesurvivor` for Write access for `lhlvu1999`, or for the right repository name.
- [ ] **B only:** <https://github.com/lhlvu1999/pokeZoo/settings/pages> > Source: **GitHub Actions**; <https://github.com/lhlvu1999/pokeZoo/actions/workflows/pages-preview.yml> > **Run workflow**; open `https://lhlvu1999.github.io/pokeZoo/park.html`.
- [ ] **B only, to sign in:** <https://console.firebase.google.com/project/pokesurvivor-free/authentication/settings> > Authorized domains > add `lhlvu1999.github.io`.
- [ ] **A only:** accept the invitation (<https://github.com/JPTER78/pokesurvivor/invitations>); run the merge of `docs/park-push-plan.md` 8.2 (ask for it when you are ready: it is one session); then, in this folder: `node --test tests/*.test.cjs && bash tools/deploy_checklist.sh`.
- [ ] **A only:** `gh auth switch -h github.com -u lhlvu1999` then `git push origin <branch>:main`; wait two minutes; `node tools/deploy_check.js --remote https://pokesurvivor.com/` must end `ready to upload` with every `live:` line ok.
- [ ] **Rules (when you want Publish live):** <https://console.firebase.google.com/project/pokesurvivor-free/firestore/rules> > copy the live rules to `live-rules.txt`; `node tools/park_rules_block.js live-rules.txt > merged-rules.txt`; paste it back and **Publish** (section 7). Not `Upgrade to Identity Platform`, ever.
- [ ] **Alarms:** <https://console.cloud.google.com/billing> > Budgets and alerts > a 0 USD budget with e-mail; <https://console.firebase.google.com/project/pokesurvivor-free/usage> bookmarked.
- [ ] **Words:** put the Publish privacy paragraph on the site's privacy page; decide who reads `parkReports` (<https://console.firebase.google.com/project/pokesurvivor-free/firestore/data>) and how often.
- [ ] **After it is live:** play `docs/park-playtest-checklist.md` once on a phone, in one other language, and publish from a test account.
- [ ] **If anything is wrong:** the kill switch (section 7, step 7) for published parks; `git revert` for the site (section 6).
