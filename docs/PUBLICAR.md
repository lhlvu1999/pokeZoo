# Publish the game for free on GitHub Pages

The game is a static site: GitHub Pages serves it for free at
`https://jpter78.github.io/pokesurvivor/`.

## 1. Create the repository (once)

1. Go to <https://github.com/new> with the **JPTER78** account.
2. Name: `pokesurvivor` · **Public** · **without** a README, .gitignore, or license
   (they already come with the project).
3. Create the repository.

## 2. Upload the project

From the project folder (the local repository is already created and the
first commit is done):

```
git remote add origin https://github.com/JPTER78/pokesurvivor.git
git push -u origin main
```

The first time a window opens to sign in to GitHub.
It is about 75 MB and can take a few minutes.

## 3. Turn on GitHub Pages

In the repository: **Settings → Pages** →
_Source_: **Deploy from a branch** → _Branch_: **main**, folder **/ (root)** → **Save**.

In a minute or two it will be at <https://jpter78.github.io/pokesurvivor/>.

## 4. Connect it to Firebase

If you already followed [FIREBASE.md](FIREBASE.md), add `jpter78.github.io` to
Authentication's **authorized domains** (step 5) and upload the
filled-in `firebase-config.js`:

```
git add js/core/firebase-config.js
git commit -m "Connect to Firebase"
git push
```

## 5. Show up on Google

1. <https://search.google.com/search-console> → **Add property** →
   _URL prefix_ → `https://jpter78.github.io/pokesurvivor/`.
2. Verification: the **HTML tag** method gives you a `<meta ...>` line;
   paste it inside `<head>` in `index.html`, `git push`, and click Verify.
3. **URL inspection** → paste the address → **Request indexing**.

Google takes days to weeks to show it, and at first it only appears if you
search for the exact name.

## Updating the game later

Every time you change something:

```
git add -A
git commit -m "What you changed"
git push
```

GitHub Pages updates on its own in a minute or two.

## Publishing the Pokémon Park page with the game

The park is a second page of the same site (`park.html`, with its own bundle and its own version), published by the **same build** as the game:

```
node tools/build.js && node tools/export_data.js && python tools/make_seo_pages.py
```

`tools/build.js` also runs `tools/build_park.js` (unless you pass `--no-park`) and points the Sanctuary button of the game at `park.html`. What the build writes
and what to commit and upload (nothing else is needed):

| File | What it is |
| --- | --- |
| `park.html` | generated from `dev-park.html` (never edit it): the bundle tag and the style tags carry a hash, `ps-survivor` points at `index.html` |
| `js/park.min.js` | the park bundle (wrapped, minified, obfuscated; no dev mode in it: the build refuses to go on if any is left) |
| `park-version.json` | the park's own fingerprint: `js/park/updater.js` checks it every 5 minutes and moves players to the new version with the same rules as `version.json` (never during a walk) |
| `assets/park/ready/` (and `ready/1x/`), `assets/park/manifest.js`, `assets/park/manifest.json`, and the raw `assets/park/<group>/` files | the hand-made art; the build refuses a stale manifest (`node tools/prepare_park_art.js` fixes it) |
| `index.html`, `js/app.min.js`, `version.json` | the game, as always (its Sanctuary button now leads to `park.html`) |

Rules that stay true (they are tested in `tests/park-publish.test.cjs` and `tests/link-build.test.cjs`):

- the park page and its bundle never contain Dev mode (`G.ParkDev`, `?dev`), and `park.html` keeps `<meta name="robots" content="noindex">` until you decide to index it;
- the game's bundle never contains park code, and nothing the park owns applies inside a run;
- publishing one page does not reload the players of the other: the two versions are separate files;
- `sw.js` caches `park.html` and its styles when the site is first opened and serves the park network first, so a new version or a new art file always arrives; offline it serves the last copy;
- `node tools/build.js --no-park` publishes the game alone: no `park.html`, and the Sanctuary button and the invite line do not show.

A release check before you push (all are quick): `node --test tests/*.test.cjs`, `node tools/build.js && git status --short` (the changed generated files are the ones above), and open `park.html` and `index.html` over HTTP
(`node tools/dev_server.js 8765`).

## Reminders

- **No money**: no ads, no donations in exchange for anything, no payments.
  The sprite license (CC BY-NC) requires it, and it is what most reduces the
  risk that Nintendo asks for it to be taken down.
- If a rights complaint arrives at the legal-notice email, deal with it
  quickly: removing what they ask for usually closes the matter.
