# Pokémon Park: translations

The park page speaks the languages of PokéSurvivor (French, Italian, Brazilian Portuguese, simplified and traditional Chinese). It uses the **same mechanism as the game** (`js/core/locales.js`, `js/core/i18n.js`): the English texts of the page are the keys, a dictionary of the player's language is loaded before the scripts, and everything that appears is translated as it appears (the DOM with a MutationObserver, canvas texts, `confirm` and `alert`). Nothing in the park's code changes when a text is translated.

## How it is wired

| Piece | What it does |
| --- | --- |
| `dev-park.html` | `<html data-park>` and `<script src="js/core/locales.js" data-park>` in the head, `js/core/i18n.js` after `util.js`; `park.html` carries the same tag with a `?v=` fingerprint |
| `js/core/locales.js` | with `data-park` on its tag it loads **two** dictionaries: the game's `js/lang/<lang>.js` (names of Pokémon, moves and types, the shared words) and the park's `js/lang/park-<lang>.js` |
| `js/core/i18n.js` | `G.I18n.add`, `t`, `covers` (exact or slot-pattern translation, for tests), `startDom` (called by `park-ui.js`). The park keeps its own page title |
| `js/data/lang-park-*.js` | **the sources**: rows `[English, fr, it, pt-BR, zh-Hans, zh-Hant?]` in `G.ParkLang.rows([...])` |
| `tools/build_langs.js` | checks every row and writes `js/lang/park-<lang>.js` (the build runs it; `node tools/build_langs.js` alone does too) |
| `tools/zh_hant.js` | makes zh-Hant from zh-Hans (a character table and a few phrases) unless a row gives its own sixth value |
| `tools/park_strings.cjs` | harvests the English texts of the real page in jsdom into `tests/park-i18n-corpus.json` (the corpus the coverage test measures) |
| Account popup, **Language** card | the six language buttons (`data-act="lang"`); the choice is `ps.lang`, shared with PokéSurvivor; the page reloads |

English is the source and the fallback: a text with no translation stays in English (fragments of it that are known words are translated, as in the game).

## Writing rows

- **The key is the text exactly as the page shows it.** Numbers and names are slots: `{x}`. A translation must have the **same number of `{x}`, in the same order** (the build refuses a row that does not). A slot is translated too (a Pokémon, a park name, a biome), so `"Lv {x} · {x}"` is enough for every park.
- Prefer a **pattern** to many variants: `"Needs a {x} park: the trail belongs to its land."` covers every biome once `"Cave"`, `"Lake"`... are rows.
- A list of types (`"Electric, Steel, Ground"`) is covered by `"{x}, {x}, {x}"`.
- **French:** write `" :"`, `" !"`, `" ?"` and `"{x} %"` with a normal space; the build makes it a non-breaking space. The game's tone is informal (`tu`).
- **Vocabulary** (keep it the same everywhere): coins = pièces / monete / moedas / 金币; berries = baies / bacche / frutinhas / 树果; research = recherche / ricerca / pesquisa / 研究点; reputation = réputation / reputazione / reputação / 声望; expedition = expédition / spedizione / expedição / 探险; resident = résident / residente / residente / 居民; park = parc / parco / parque / 公园; rank = rang / rango / rank / 等级; bag = sac / zaino / mochila / 背包.
- No markup in a row (`<`, `>`): the dictionary is plain text. HTML pieces of a screen are separate text nodes and have their own rows.
- **zh-Hant:** the converter changes characters, not wording. When a Taiwanese wording differs (not only the letters), give the sixth value. A new simplified character that is neither in `PAIRS` nor in `KNOWN` of `tools/zh_hant.js` fails `tests/park-i18n.test.cjs`: decide it once there.

## Checking

```
JSDOM_PATH=<folder with node_modules/jsdom> node tools/park_strings.cjs --write   # only after the interface changed: refreshes the corpus
node tools/build_langs.js                                                         # writes js/lang/park-*.js
node --test tests/park-i18n.test.cjs                                              # rows, generated files, coverage, the page in French
```

`tests/park-i18n.test.cjs` pins: the rows (five languages, same slots, no markup), the generated files, the converter, the coverage (**99 % of the first-hour screens and 92 % of the whole harvested page in every language**), the way the page loads the dictionaries and the Language card. The park changelog (`js/park/changelog.js`) stays **English only** (`tests/park-changelog.test.cjs`): it is never a row of the dictionary.

## What is translated and what is not (phase 5)

Translated (slices 1 and 2): the whole interface chrome and the first-hour flow (bar, Park, Residents, Expedition and the catch scene, Evolve, Bag, Edit mode and the shop, the Pokédex screens, the Workshop and its items, the Account popup, the goals, requests, nursery, research, ranks, regions, legend-trail titles), **the evolution achievements** (every name and requirement text of `G.ACHIEVEMENT_DEFS` and the twelve ways the park earns them, `lang-park-09.js`) and **the walk's own texts that are built in code** (abilities, obstacles, hazards, statuses, weather, tempers, landmarks and sites, the HUD, the controls strip, the pocket panel, the objectives, the messages of the trail and the encounter choices, `lang-park-08.js`; the canvas wrapper of `i18n.js` translates them as they are drawn). `tests/park-i18n-walk.test.cjs` collects them from the game's own tables, so a new ability, hazard or achievement without a translation fails the build.

Slice 3 added **the legend trails** (every story, beat, note, trust choice, shrine and objective sentence, `lang-park-12.js` and `-14.js`), **the catch help panel and the guide lines** (`lang-park-13.js`) and **the signed-code texts** (`lang-park-11.js`). `tests/park-i18n-data.test.cjs` runs the extractor against all five languages, so a new legend or help sentence without a row fails.

**The mechanical extract** is `node tools/park_extract.cjs legends|help|dialogue` (add `--all` for every text, `--json` for an array): it lists the English texts of those tables that no language covers yet, with where they come from; paste them into a new `lang-park-NN.js` as rows.

Slice 4 added **the partner's dialogue**: all 432 unique lines of `js/park/dialogue-config.js` (334 in `VOICES`, five personalities x events x tones; `MOMENTS`, `TYPES`, `SPECIES`, `WEATHER`, `ABOUT_PARTNER` and `HISTORY`), in `lang-park-15` to `-18.js`. Each line was written in the voice of its personality and the tone of its bond tier (a: polite and unsure, b: warm, c: playful; Energetic = short and loud, Shy = hesitant, Calm = slow, Protective = steady, Curious = asking), not translated word by word. The player is "tu" (fr, it) and "você" (pt-BR), "你" in Chinese; the partner speaks in the masculine where a language needs a gender (the game gives its Pokémon no gender in a line).

How a line reaches the player: `dialogue.js` fills the placeholders (`{name}`, `{park}`, `{weather}`, `{item}`, `{n}`, `{partner}`) and the finished sentence is what the translator sees, so every row is a pattern with `{x}` in the same order (`Look at the {x}!`). The words that fill them are rows too (`lang-park-18.js`): the weather words come **with their article** in French, Italian and Portuguese (`la pluie`, `la pioggia`, `a chuva`) so a line can say `{x}` where English says `the {x}`; the gift is `berry` (feminine in all three). **The speech bubble** translates the whole sentence first and only then wraps it into rows (`js/park/bubbles.js`), draws the rows without a second translation (`I18n.rawCanvas`), and breaks Chinese between characters (a closing mark never starts a row). The captions, the live region and the bond moment popup are page text and are translated as they appear.

Tier 2's published parks (the Publish card, the lookup by trainer id, Hide, Report and every line `js/park/published.js` can say) are in `lang-park-19.js`; `tests/park-published.test.cjs` reads the module's own source and checks each line in the five languages, and the privacy paragraph is translated as one text on purpose.

**Still English, on purpose:** nothing of the dialogue. Left English in the park: the dev panels and the park changelog (by rule), and anything a player types (nicknames, names). `node tools/park_extract.cjs dialogue` lists 0 texts now; `tests/park-i18n-data.test.cjs` keeps it at 0.

Each slice is: add rows (`lang-park-10.js` and on), `node tools/park_strings.cjs --write` if the page changed, `node tools/build_langs.js`, and the coverage tests grow with them.
