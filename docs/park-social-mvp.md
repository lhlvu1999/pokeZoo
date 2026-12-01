# Pokémon Park: social MVP (visits), plan only

Status: **Tier 0 (the read-only Visit screen), Tier 1 (signed codes) and Tier 2 (published parks) are built.** Tier 2 is code-complete and tested but **dormant until Bruce deploys its rules** (section 2, Tier 2: "What Bruce must do"); until then the client's server calls are refused and every screen says so, and codes work as always. Tiers 0 and 1 have **no social hooks that talk to any server**; `js/park/published.js` (Tier 2) is the only park module that does. What the park already has (offline trainer codes) is listed first, because the first tier of the MVP needs no server at all.

The rules of the project apply: Firebase project `pokesurvivor-free` only (normal authentication, **never** Identity Platform), Cloudflare only for the domain (no Worker, no TURN), nothing paid (see `CLAUDE.md`). A park visit is **read-only**: nobody can change, take from, or send anything to another player's park.

## 1. What exists today (design 16.2, `js/park/trainer.js`)

- A **trainer card** and a **park snapshot** (a small plain object: rank, counts, partner, up to three showcased Pokémon; or biome, size, buildings, decoration totals, residents, mood).
- A **share code** `PPK1-<base64url JSON>-<8 hex>` that anyone can paste into "Look at a code" and a **Trainer book** (up to 8 saved codes). Decoding rebuilds the view field by field from a whitelist (unknown keys, species, buildings are dropped; every text is escaped), so a pasted code can neither grow the save nor put markup on the page.
- A code is a **picture**: no coins, items, Pokémon or rewards, and importing one changes no number of the game.
- The 8 hex digits are a checksum that catches a mistyped or cut code. They are **not a signature**: anyone can write a code that says anything.

## 2. The MVP in three tiers

### Tier 0: the visit screen from a code (no server, no cost): BUILT

Built in `js/park/trainer.js` (`visit(view)`, pure) and `js/ui/park-trainer-ui.js` (the `visit` popup): **Visit** next to Keep in "Look at a code" and on every Trainer-book row opens the read-only screen on top of the trainer popup; its only button is Leave. Tests: `tests/park-trainer-ui.test.cjs` (the game state is identical before and after, no `fetch`, no markup from a stranger's text). What follows is the plan it implements.

- "Visit" opens a **read-only view of a snapshot** in the same style as the park scene: the biome ground, the listed buildings and decoration totals, and the featured residents standing in it, with the owner's name, motto, title and rank on a plate. No walking in it, no buttons that change state, no residents' profiles beyond what the code holds.
- Entry points: a Visit button on every Trainer-book entry and on the result of "Look at a code".
- All work is local: decode, render, close. **Zero network calls**, so it can ship without any hosting decision.
- Risks to cover with tests: the same whitelist as today, size limits (the code length, residents shown), no `innerHTML` of code content, no change of the viewer's save.

### Tier 1: signed codes (no server, no cost): BUILT

**What shipped** (`js/park/signing.js`, `js/park/trainer.js`, `js/ui/park-trainer-ui.js`; tests `tests/park-signing.test.cjs` and the signed-code tests of `tests/park-trainer-ui.test.cjs`):

- **Code format** `PPK2-<base64url payload>-<trainer id>-<base64url signature>`. The payload is the JSON `{ "v": 2, "a": "e" | "p", "k": <public key>, "w": <the card or park view> }`; the signature (64 bytes, 86 characters, for both algorithms) is over `"PPK2\n" + payload`, so a signature made for anything else is never a valid code. The code limit went from 3,000 to 3,400 characters. `PPK1` codes still read and are shown as **unsigned**.
- **Algorithms:** Ed25519 where the browser has it, ECDSA P-256 (SHA-256, the raw r||s form) where it does not, through `crypto.subtle` only. A page without WebCrypto still shares the unsigned code and says so.
- **Key pair:** one per account, made the first time a signed code is shared and kept in the park save as `p.trainer.key = { a, k, jwk, id }` (the private key as a JWK with only the fields of its curve). The save is version 24; sanitize drops a key that is not whole (wrong lengths, markup, another curve, a bad id), and a key whose id does not match its public key is replaced when it is used. In a merge the winner keeps its key and a winner without one takes the other's.
- **Trainer id:** 10 characters of Crockford base32 (no i, l, o, u) of the SHA-256 of `"ppk2|<a>|<raw public key>"`, shown as `xxxxx-xxxxx`. The same key is always the same id, whatever the name or the park; the card and every park of an account share it.
- **Verification** (`Trainer.verify`): `decode()` of a PPK2 code reads its shape only (it is never trusted by itself); `verify` recomputes the id from the key and checks the signature. It runs on **Look at a code**, on **Open** and **Visit** of a book entry (again every time), and before **Keep** (Keep refuses a signed code that was not verified). A code that fails is **not shown at all**: no view, no Keep, no Visit. A browser that cannot check signatures refuses a signed code with that reason rather than showing it unchecked.
- **The Trainer book** keeps a signed entry by its trainer id: a newer signed code of the same id replaces the older whatever the name, a different trainer with the same name is a separate entry (a name proves nothing), and a signed code also replaces an older unsigned code of that name; an unsigned code never replaces a signed entry. Book rows say "Signed"; the Visit screen says "Signed by trainer xxxxx-xxxxx" or "Unsigned code".
- **Screens:** Share shows the signed code (made in the background, "Making your signed code…") with your trainer id and the sentence that it only changes if you lose your save; Look shows "Checking the signature…" and then the id and what a signature does and does not prove.
- **No server:** the three modules contain no network call (a test reads their source), and a visit still makes none.

What it does not do, as planned: it does not make a park honest (a player can sign a flattering snapshot), there is no revocation (a lost key is a new id and old codes stay valid), and there is no mute list yet (that belongs with Tier 2's moderation).

The text below is the plan it implements.

Goal: a code that cannot be altered after it was made, and a **trainer id** that stays the same for the same player, so a book entry can be updated ("the newer code of the same trainer") and a trainer can be muted.

- Format `PPK2-<payload>-<trainer id>-<signature>`; the checksum of `PPK1` is replaced, and `PPK1` codes still read (shown as "unsigned").
- Keys: one **Ed25519** key pair per account made with WebCrypto (`crypto.subtle`), the private key stored in the park save (device and cloud, like the rest of the save; it never leaves the account), the public key inside the code. Browsers without Ed25519 use **ECDSA P-256** (same API, a longer signature). The trainer id is the first 10 base32 characters of the SHA-256 of the public key.
- What a signature proves: the code was made by the holder of that key and was not changed afterwards. It does **not** prove the park is honest: the game runs on the player's device, so a player can still sign a flattering snapshot. That is acceptable because a visit is read-only and worth nothing; it is also why there is **no ranking, no reward and no trade** attached to a code (section 5).
- A lost key is a new trainer id (the old codes stay valid and show the old id). Nothing can be recovered by a server because there is none.
- The save format gets one new field (`p.trainer.key`), repaired and merged like the others (park save version bump), the book entries get the id.

### Tier 2: published parks and visits by trainer id: BUILT (the rules are Bruce's to deploy)

**What shipped** (`js/park/published.js`, the Publish card and the trainer-id lookup in `js/ui/park-trainer-ui.js`, the `parkVisits` / `parkClaims` / `parkReports` blocks of `firestore.rules`, the numbers in `TrainerConfig.PUBLISH`; tests `tests/park-published.test.cjs`, `tests/park-published-ui.test.cjs`, and `tools/test_rules_emulator.js` against the real rules engine):

- **Opt-in "Publish my park"** in the Trainer card (below Share). It shows the privacy paragraph first and the button stays off until the box "I understand what becomes public" is ticked, every time. One press writes **two documents in one batch**: the private `parkClaims/{trainerId}` `{ uid, at }` (binds the trainer id to the account; readable only by its owner and the admin) and the public `parkVisits/{trainerId}` `{ v: 1, at, card, park }` holding the **signed card code and the signed code of the chosen park** (the same PPK2 text Share shows; at most 3,400 characters each). No account id, email, IP or free text is in the public document. The save is not changed by publishing, except the key pair when it is the first signed code. **Update** is the same button; **Stop publishing** deletes the public document at once.
- **Visit by trainer id:** "Look at a code" also takes `abcde-fghij` (any case, dashes and spaces ignored, `i l o` read as `1 1 0`). It is **one plain HTTP read** of `parkVisits/<id>` (Firestore REST with the project's public web key: no sign-in, no SDK, works for guests), cached on the device for a day (a visit costs one read a day), with the older copy shown when the connection or the quota fails. Both codes are **decoded and verified** (the signature, the kind, and that they were signed by exactly the id that was asked): a document that does not check out is never shown. Then it is the same read-only visit as for a code (Card / Park tabs, Visit, Keep in my book).
- **Report** (fixed reasons: offensive, impersonation, spam, other) writes `parkReports/<id>__<uid>`: one per trainer per account (the document id), three a day per device. **Hide this trainer** is a device-local list (`pk.muted.v1`, up to 50) and a lookup of a hidden id says so and asks nothing.
- **Account deletion** removes the public document and tries the claim (`js/core/db.js` `onLeave('delete')`).
- **Degrades by itself:** no account, a guest, no WebCrypto, `PUBLISH.enabled = false`, no network, a closed server (HTTP 401/403), an empty quota (429 / `resource-exhausted`) or a 404 each give one line ("Visits are resting today. Use a code instead.", ...) and codes keep working. Nothing in the dev sandbox can publish (its `G.DB.fb` is null).

**Defaults I assumed (Bruce can override each one):**

| Choice | Default | Where to change it |
| --- | --- | --- |
| Free-plan Firestore of `pokesurvivor-free` | allowed | not applicable: it is the existing project |
| Writes | **one publish per account and trainer id per 20 hours** (the client waits 22); a stop never reopens it the same day (the claim stays) | `TrainerConfig.PUBLISH.cooldownMs` and the two `every(..., 72000)` in the rules |
| What is published | the card and **one** park (the one chosen in Share), signed | `published.js` `publish` |
| Reads | public per document by id, **no list, no query, no search**; no sign-in needed | `allow get` / `allow list: if false` |
| Who owns an id | the first account that publishes it (the claim); a squatter holding a copied code cannot show a flattering fake (the reader verifies the signature) but could block the real owner, so **the admin deletes the claim in the console** and the owner publishes again | rules `parkClaims` |
| Reports | stored for the admin only (account `rshaa5gKD3fXw6lE4PPXITbowaG2`, the same as the moderation screen); **Bruce reads them in the console** (Firestore > `parkReports`); nobody is notified | `parkReports` rules |
| Kill switch | `function parkOpen() { return true; }` in `firestore.rules`: change to `false` and deploy the rules: no read, publish or report works at once, with no rebuild; owners can still delete their copy. A slower switch: `PUBLISH.enabled = false` (needs a release) | `firestore.rules` |
| Quota | about 4,000 publishers on the free plan (50,000 reads, 20,000 writes a day), see below; at 429 the client shows "Visits are resting" and codes work | none needed |
| Privacy line | shown before the first publish; also in the table above | `publishCard` in the UI, and the site's privacy page (Bruce confirms the wording) |
| Mute | device-local, not in the save | `published.js` |

**What Bruce must do for Tier 2 to go live** (nothing here is a secret, nothing needs Identity Platform):

1. Add the rules to Firebase: the **Firestore** database of `pokesurvivor-free` already exists. **Do not replace the live rules with this repository's `firestore.rules`** (the console's rules may be newer): copy the live rules from Firebase console > Firestore Database > Rules into `live-rules.txt`, run `node tools/park_rules_block.js live-rules.txt > merged-rules.txt` (it adds only the published-parks block, before the closed default, and refuses if a helper is missing), and paste `merged-rules.txt` back > Publish; or save it as `firestore.rules` and `npx firebase-tools@13 deploy --only firestore:rules --project pokesurvivor-free`. **Never** deploy anything but `--only firestore:rules`, and never click anything that says Identity Platform. The whole procedure, the alarms, the kill switch and the rollback are in `docs/park-deploy-runbook.md` section 7.
2. Optional but wise: run the merged rules against the real engine first (needs Java 11-17 and npm, sends nothing to Firebase): see the header of `tools/test_rules_emulator.js` (10 checks, also run on rules merged into an older file).
3. The web API key is already in `js/core/firebase-config.js`. If you ever restrict that key by HTTP referrer in Google Cloud console > APIs & Services > Credentials, allow `https://pokesurvivor.com/*` (and the preview address), or visits by id will answer 403.
4. Set a **budget alert at 0 USD** (Billing > Budgets) and Firestore **usage alerts** (Firebase console > Usage) so a runaway is seen the same day; the free plan has no way to spend money by itself.
5. Tell the players: update the privacy page of the site with the privacy paragraph (it is in `docs/park-social-mvp.md` above and in the Publish card). Decide who reads `parkReports` and how often.
6. Deploy the new release of the site (docs/park-deploy-runbook.md): the park page only shows the Publish card to a signed-in account, and before the rules are deployed a publish is answered "The server did not accept it" and a lookup "Published parks are closed for now".

**Known limits, on purpose:** the rules cannot check a signature (the reader does, so a bad document is never shown, but it can exist); a hacked client can create documents for ids it made up, at one write per 20 hours per id and refused writes cost nothing, so the realistic risk is wasted quota, watched by step 4 and stopped by the kill switch; an account can hold more than one claim if its client is hacked; deleting an account within 20 hours of a publish leaves the (private, `{ uid, at }`) claim behind for the admin to clean up.

The text below is the plan it implements.

Goal: share a **trainer id** instead of a long code, and keep a visitable park online (the trainer's latest signed snapshot).

- Storage: **Firestore** of the existing `pokesurvivor-free` project, one document per trainer in a new collection `parkVisits/{trainerId}` holding the signed snapshot (at most about 6 KB) and its time. No other data, no list endpoint, no search: a visit is a **single document read by id**.
- Writes: only by the signed-in owner, **at most once per park day** and only when the snapshot changed (the park already throttles its cloud writes; this adds one small write a day per active publisher). The rules check the owner (the document id must be derived from a key registered by that account), the size, and the time of the last write.
- Reads: public per document (no sign-in needed to visit), cached by the client for a day. A visit costs one read.
- Opt-in: nothing is published until the player presses "Publish my park"; "Unpublish" deletes the document. The trainer name, motto and title keep the existing text whitelist; no free text beyond that, no images, no chat.
- Quotas (Firestore free plan, as of this writing): 50,000 reads, 20,000 writes and 20,000 deletes a day. At one write a day per publisher and about five visits per publisher a day, the free plan holds roughly **4,000 publishers**; past that the project would need the paid plan, which `CLAUDE.md` forbids. The client must therefore **degrade to Tier 0/1 codes** when the quota is out (the Firestore error is expected, shown as "Visits are resting today, use a code").
- Moderation: a report button writes a small document to a `parkReports` collection (id, reason from a fixed list, at most 3 a day per account); Bruce reads them in the console. A local **block list** hides a trainer id on the device.

## 3. What needed Bruce's go (built with the defaults above; he can still change them)

1. **Is Firestore on the free plan allowed for this?** Tier 2 adds two collections and a daily write per publisher to a project that has been cutting writes. Decision: allow with the quota above, or keep the park to codes forever.
2. **New security rules** for `parkVisits` and `parkReports` (written and tested by us in `firestore.rules`, deployed by Bruce: `firebase deploy --only firestore:rules`, never `--only` anything that touches Identity Platform).
3. **Privacy line:** only the fields of the snapshot whitelist are published, with the trainer's own chosen name; no email, no account id, no IP. Bruce confirms this (and a short text for the privacy page of the site).
4. **Who reads the reports** (Bruce, or nobody and the report button is left out of the first release).
5. A **kill switch**: a `MAINTENANCE`-style flag for visits only (like the `MAINTENANCE` constant in `js/main.js`), so a problem never needs a rebuild of the whole park.

## 4. The visit flow (all tiers)

1. The player taps **Look at a code** or a name in the Trainer book (Tier 2: types a trainer id).
2. The client reads the code (Tier 0/1) or fetches `parkVisits/<id>` (Tier 2), then **verifies** the signature (Tier 1/2), rebuilds the view from the whitelist, and shows the plate and the scene read-only.
3. Buttons: Close, **Keep in book**, **Mute this trainer**, Report (Tier 2). Nothing else. No gift, no message, no "ask to trade".
4. Closing returns to where the player was; the visit changed nothing in the save except the book if "Keep" was pressed.

## 5. Deliberately out of the MVP

- **Trading and gifts** of Pokémon, items or coins: anything of value needs a trusted server (the game's save is client-side), so it stays out unless a server-side authority is ever approved.
- **Rankings and leaderboards** of parks (they would be forgeable).
- **Live co-op in the park** (PokéSurvivor's co-op uses direct peer connections; the park has nothing like that planned).
- **Chat or comments** on a visited park.
- **Anything inside PokéSurvivor runs** (the link rule: no park advantage applies inside a run).

## 6. Order of work once decided

| Step | Content | Server | Needs Bruce |
| --- | --- | --- | --- |
| 1 | Tier 0: the read-only visit screen from a code, tests (whitelist, no state change), checklist items | none | no |
| 2 | Tier 1: key pair, `PPK2` codes, trainer id, book updates, migration of `PPK1`, tests with fixed keys | none | no |
| 3 | Decision on Tier 2 (section 3) | | taken as the documented defaults |
| 4 | Tier 2: `parkVisits`, `parkClaims` and `parkReports` rules and their tests (a text mirror in the suite, the real engine in `tools/test_rules_emulator.js`), publish / stop, client cache, the quota fallback, the kill switch: **built** | Firestore (free plan) | **deploy of the rules** (Tier 2 "What Bruce must do") |

The first two steps are safe to build whenever Bruce wants them; they add no cost and no server call. Step 4 is the only one that touches a server and waits for the decision.
