# PokéSurvivor — how work gets done and published

Fixed rules from the project owner. They ALWAYS apply.

## Publishing a version

1. Edit `dev.html` (never `index.html`, which is generated).
2. `node tools/build.js && node tools/export_data.js && python tools/make_seo_pages.py`
   - `build.js` generates `index.html`, `js/app.min.js`, and **`version.json`** (this version's fingerprint).
3. Commit (no "Co-Authored-By" and no AI signature) and `git push origin main` only when the owner asks.

## Automatic player updates (required)

When a version is published, every player must move to the new version without losing anything
(`js/core/updater.js` checks `version.json` every 5 minutes):

- **Outside a run** (menu, including the co-op room): a 5-second notice, then the page reloads.
  If they are in the gacha, the upgrade shop, settings, or typing in a field, wait until they finish.
- **During a run**: leave it alone. When it ends, the run is saved as usual and, on returning to the menu, the page reloads.
- Pending cloud data is uploaded before the reload.
  Do not remove `updater.js` or the writing of `version.json` in `tools/build.js`.

## News (changelog)

Every gameplay change or bug fix also goes in `js/data/changelog.js`
(in English, under `new` / `chg` / `fix` for today's date). Server,
database, or cost changes do NOT go there.

## Servers

- Firebase: project **pokesurvivor-free** (normal authentication: free accounts with no limit).
  **Never** enable "Identity Platform" or anything that turns it on (blocking functions, MFA,
  "Upgrade to enable"): it charges per user. The old project pokesurvivor-jpter was deleted on 13-10-2026 (along with its billing).
- Cloudflare: ONLY the pokesurvivor.com domain (bought there, free DNS). The Worker and TURN
  (Cloudflare Realtime) were removed on 15-10-2026: co-op uses only a direct connection
  (Google's free STUN). Do not add anything paid again.
- Maintenance: `MAINTENANCE` in `js/main.js` (with `?dev` you can get in to test).
