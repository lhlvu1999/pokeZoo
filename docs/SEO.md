# SEO and the pokesurvivor.com domain

Everything technical is already prepared in the code. What remains is what only you
can do (buy the domain, configure DNS, and submit the site to Google).

## What is already prepared

| File                          | What it is for                                                                                                                                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                  | Title and description written for search ("free Pokémon game online", "Survivor.io style"), canonical URL, social cards (Open Graph / Twitter), `VideoGame` structured data (free, 1–4 players, browser/Android/iOS), and real text while it loads (with an `<h1>`). |
| `guide/`                      | A guide with how to play, features, tips, and an **FAQ** (with `FAQPage` data, which Google can show as expandable results).                                                                                                                                         |
| `pokedex/`                    | All 967 playable Pokémon with their types and sprites: it attracts searches like "free game with Pikachu".                                                                                                                                                           |
| `404.html`                    | A "does not exist" page with links to the game (GitHub Pages uses it on its own).                                                                                                                                                                                    |
| `robots.txt`                  | Allows crawling everything except `tools/` and `docs/`, and points at the sitemap.                                                                                                                                                                                   |
| `sitemap.xml`                 | The pages that should be indexed.                                                                                                                                                                                                                                    |
| `assets/og-image.jpg`         | The image shown when the link is shared (1200×630).                                                                                                                                                                                                                  |
| `manifest.webmanifest`, icons | Installable app, icon in the browser and on the phone.                                                                                                                                                                                                               |

Pages are regenerated with `python tools/make_seo_pages.py` (for example, if
the Pokémon or the features change).

> **Important:** the canonical URLs already point at `https://pokesurvivor.com/`.
> Do not publish these changes until the domain works, or Google will try to
> index a domain that does not exist yet.

## 1. Domain

The steps to bring pokesurvivor.com online (DNS on Cloudflare, GitHub Pages,
Firebase, and the final step) are in [DOMINIO.md](DOMINIO.md).

## 2. Google Search Console (the most important part)

1. Go to <https://search.google.com/search-console> with your Google account.
2. **Add property → Domain** → `pokesurvivor.com`.
3. Google gives you a **TXT** record: add it in DNS (name `@`) and click Verify
   (it can take a few minutes).
4. **Sitemaps** → submit `sitemap.xml`.
5. **URL inspection** → `https://pokesurvivor.com/` → **Request indexing**.
   Repeat for `/guide/` and `/pokedex/`.

Bing (and with it DuckDuckGo and Ecosia): <https://www.bing.com/webmasters> → "Import
from Google Search Console".

## 3. What ranks the most (outside the site)

Google ranks sites that other sites link to and that people search for by name:

- A **YouTube trailer** with the link on the first line of the description and the
  title "PokéSurvivor – Free Pokémon game in the browser".
- **itch.io**: create a game page (free, in the HTML5 category) with a link.
- **Reddit**: r/PokemonROMhacks, r/incremental_games, r/WebGames, r/survivorslikes
  (read their rules; many of them like free fan games with no ads).
- **Discord**: Pokémon fan-game servers and "survivors-like" servers.
- **TikTok / Shorts** with 15 s clips (shinies, legendaries, co-op).
- Ask people who play it to link or share it: every link counts.

## 4. Over time

- In Search Console, check the **queries** that bring visits and add answers
  to those questions in the guide.
- Every big update: a new entry (for example `news/`) and add it to the sitemap.
- The pages load quickly (Lighthouse: guide and Pokédex 100/100/100/100).

## Notice

"Pokémon" is a registered trademark. The name PokéSurvivor and the domain can
draw notices from The Pokémon Company; the legal notice and the free,
non-profit nature help, but they do not remove that risk.

## How work is done now (important)

- **Edit `dev.html`** (and the `js/` files), not `index.html`. `dev.html` loads each script
  separately for development; `index.html` is the version to publish, with everything in
  a single `js/app.min.js` (the front page loads much faster).
- Before trying the final version or publishing:

```
node tools/build.js            # dev.html -> index.html + js/app.min.js
node tools/export_data.js      # game data for the pages
python tools/make_seo_pages.py # pages, redirects from the old URLs, 404, robots, sitemap
```

## Languages and URLs

- The site is in **English**. The game itself is also available in French, Italian, Brazilian
  Portuguese and Simplified/Traditional Chinese (see [LOCALIZATION.md](LOCALIZATION.md)); the
  language follows the browser and is changed in Settings → Graphics → Language.
- Game strings are written in English in the code; the other languages are dictionaries keyed
  by that English text (`js/data/lang-*.js`). If you add a new string to the game, add its
  translation to `js/data/lang-updates.js`.
- Pages: `guide/`, `pokedex/`, `legendaries/`, `shinies/`, `types/`, `moves/`, `items/`,
  `achievements/`, `news/`, `support/` and `contact/`.
- The site used to be in Spanish (`guia/`, `legendarios/`, `tipos/`, `movimientos/`,
  `objetos/`, `logros/`, `novedades/`, `apoyar/`, `contacto/`) with the English version under
  `/en/`. Those URLs now hold small redirect pages (`noindex`, with a canonical link and a
  refresh to the new URL), generated by `tools/make_seo_pages.py`. Keep them: old links and
  search results keep working.
