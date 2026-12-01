# Pokémon Park: social MVP (visits), plan only

Status: **Tier 0 (the read-only Visit screen) and Tier 1 (signed codes) are built; Tier 2 is blocked on a hosting decision by Bruce.** There is no fake backend, and the client has **no social hooks that talk to any server**. What the park already has (offline trainer codes) is listed first, because the first tier of the MVP needs no server at all.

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

### Tier 2: published parks and visits by trainer id (needs a hosting "go")

Goal: share a **trainer id** instead of a long code, and keep a visitable park online (the trainer's latest signed snapshot).

- Storage: **Firestore** of the existing `pokesurvivor-free` project, one document per trainer in a new collection `parkVisits/{trainerId}` holding the signed snapshot (at most about 6 KB) and its time. No other data, no list endpoint, no search: a visit is a **single document read by id**.
- Writes: only by the signed-in owner, **at most once per park day** and only when the snapshot changed (the park already throttles its cloud writes; this adds one small write a day per active publisher). The rules check the owner (the document id must be derived from a key registered by that account), the size, and the time of the last write.
- Reads: public per document (no sign-in needed to visit), cached by the client for a day. A visit costs one read.
- Opt-in: nothing is published until the player presses "Publish my park"; "Unpublish" deletes the document. The trainer name, motto and title keep the existing text whitelist; no free text beyond that, no images, no chat.
- Quotas (Firestore free plan, as of this writing): 50,000 reads, 20,000 writes and 20,000 deletes a day. At one write a day per publisher and about five visits per publisher a day, the free plan holds roughly **4,000 publishers**; past that the project would need the paid plan, which `CLAUDE.md` forbids. The client must therefore **degrade to Tier 0/1 codes** when the quota is out (the Firestore error is expected, shown as "Visits are resting today, use a code").
- Moderation: a report button writes a small document to a `parkReports` collection (id, reason from a fixed list, at most 3 a day per account); Bruce reads them in the console. A local **block list** hides a trainer id on the device.

## 3. What would need Bruce's go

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
| 3 | Decision on Tier 2 (section 3) | | **yes** |
| 4 | Tier 2: `parkVisits` and `parkReports` rules and their tests (emulator), publish / unpublish, client cache, the quota fallback, the kill switch | Firestore (free plan) | deploy of the rules |

The first two steps are safe to build whenever Bruce wants them; they add no cost and no server call. Step 4 is the only one that touches a server and waits for the decision.
