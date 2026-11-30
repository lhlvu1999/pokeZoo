# Park product decisions (locked 2026-11-30)

Bruce chose **`defaults`** for the Phase 2 product tuning: nothing in the economy changes. The five decisions below are closed; the design doc
records them in **§22.5** (and §8.4, §17.2, §20.11 already describe the values). A later change is one deliberate edit of the value, of
`tests/park-decisions.test.cjs` and of the §22.5 table together.

| Decision | Locked value | Where it lives | Pinned by |
| --- | --- | --- | --- |
| Research pace | `RP_MUL` = **9** (whole tree 2,268 research + 1,560 coins; Lab upgrades 135 and 315 research) | `js/park/research-config.js` | `tests/park-decisions.test.cjs`; the research tests follow the constant |
| Parks 5 to 10, park limit | **10** biomes, one park each; the 5th to 10th park cost **1,500 / 2,200 / 3,000 / 4,000 / 5,200 / 6,500** coins at ranks 4, 4, 5, 5, 5, 5, plus the biome fee (0, 150 or 250) | `js/park/economy.js` `PARK_UNLOCKS`, `BIOME_UNLOCKS`, `MAX_PARKS` | `tests/park-decisions.test.cjs`, `tests/park.test.cjs`, `tests/park-biomes.test.cjs` |
| Companions from Survivor | **Invite once per species**, ever (no 7-day re-invite) | `js/link/link.js` (`link.companions`), `js/link/link-config.js` | `tests/link-rules.test.cjs` ("NO EXPLOIT"), `tests/link-survivor.test.cjs`, `tests/park-decisions.test.cjs` |
| Legend guardians | the **current species table**: ten legends (rank 4) and five mythicals (rank 5), fifteen trails | `js/park/legends-config.js` `TRAILS` | `tests/park-decisions.test.cjs`, the legends tests |
| Land policy | **B** (one more land slot at the biome's last size step where five buildings do not fit) | `js/park/land-policy.js` `ACTIVE` | `tests/park-land-policy.test.cjs`, `tests/park-decisions.test.cjs` |

Still open and **not** part of this lock: the role-practice and park-work mastery numbers (design doc 6.1, 22.3). They are low urgency.

## Doc and code check made for this lock

Every locked value was read from the running code (`G.Park.ResearchConfig`, `Economy`, `LegendsConfig`, `LandPolicy`, `G.LinkConfig`) and compared
with the design doc: **no mismatch**. Only the status column of §22.5 changed (the four "Open, owner" rows became "Closed 2026-11-30 (defaults)").
No code constant was edited.

## What the playtest may still say (and the one value to move)

The loop is "play, note, decide": nothing here is changed without a playtest note. If a note says "stuck", this is the single lever per symptom
(the full list with today's numbers is in the parent store's `park-midgame-economy-audit.md`):

| Symptom | One value to move | Value today |
| --- | --- | --- |
| Research feels too slow (tier jumps) | `RP_MUL` (`research-config.js`) | 9 (5 would be about 22 h for the whole tree) |
| The 5th to 10th park feels like a coin wall | `PARK_UNLOCKS[4..9].cost` (`economy.js`) or `MAX_PARKS` | 1,500 to 6,500 |
| The first legend feels far away | `RESEARCH_SHARE` (`legends-config.js`; per trail `research`) | 0.4 of the biome's wild pool seen or owned |
| A companion should be invited again | a new rule in `link.js` (not one number) | none (permanent record) |
| A biome feels short of buildings | `ACTIVE` (`land-policy.js`) | `"B"` (`"C"` frees the habitat's slot) |
