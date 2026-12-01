# Pokémon Park: manual playtest checklist

Build under test: branch `cursor/park-social-trainer-card` (commit `3c785f06` and later). Push is deferred, everything is local.
The park page is English only. Each bullet says what to do and what you should see. Mark `[x]` when it matches, and write down what you saw when it does not.

## Open these first

| What | URL |
| --- | --- |
| The park (a real new game, no dev tools) | <http://127.0.0.1:8765/dev-park.html> |
| The park with Dev mode (sandbox save, DEV popup, scenarios) | <http://127.0.0.1:8765/dev-park.html?dev> |
| PokéSurvivor (to play a run and see the link) | <http://127.0.0.1:8765/dev.html> |

Server: `node tools/dev_server.js 8765` from the repository root (a tmux session called `park-static-server` is running it). It sends `Cache-Control: no-store`, so a normal reload always fetches the new code and art; `python3 -m http.server` does not, and a browser keeps old scripts for hours (that made the walk look art-less). The park also works by double-clicking `dev-park.html` (file://).
Viewports to try: a desktop window and a phone-sized one (390 x 844, browser devtools device mode).
Dev mode opens with the red DEV ribbon (or Ctrl+Shift+D). Its **Scenarios** tab loads ready-made saves (Fresh, Mid, Late, Nursery lab, Link lab, Shiny lab, Request lab, Research lab, Legend lab, Bond lab). Its sandbox never touches your real save.

## Without Dev mode: a new game

- [ ] **New game.** Open the park as a guest, pick a starter. The bar has seven launchers (Park, Residents, Expedition, Evolve, Pokédex, Bag, Edit) and no eighth.
- [ ] **Welcome Center inherited.** Open the resources strip at the right end of the bar (coins, rank), then Park: the Meadow already has a Welcome Center. Land shows 2 of 4 used; upkeep 2 coins a day. The Park launcher shows a "visitors waiting" badge.
- [ ] **Visitors.** In the Park popup the Visitors card lists 2 requests. Complete one (for example feed a berry), claim it: coins, research and reputation arrive and a new idea replaces it. The first reroll of the day is free, the next costs coins.
- [ ] **Land and buildings.** Open Land and buildings: eight buildings are offered (the Welcome Center is built). Build a Berry Garden and a Care Center; the next one is refused with "no free land (4/4 slots used)". Expand the park (size 1) and see the map grow without moving what was there.

## Dev mode scenarios (open `?dev`, DEV popup, Scenarios tab)

- [ ] **Nursery.** Load "Nursery lab". Pair two friendly residents in the Nursery card, see the egg, speed it up with care or the dev clock, hatch it: the newborn shows its inherited trait and a history line.
- [ ] **Link supplies.** Load "Link lab" (Tools tab, Survivor link section: it plays the Survivor side with a fake save). Record a 5-minute run: a delivery of coins, berries and research appears in the park and is claimed once. For the real thing: in `dev.html` sign in with a local account (not a guest, guests leave no delivery), finish a run of 2+ minutes, then open the park from the Sanctuary button.
- [ ] **Fairness.** In a Survivor run nothing from the park helps (no stats, items, coins or luck); the run summary only says what was sent.
- [ ] **Shinies.** Load "Shiny lab". Force a shiny trip, see the gold star in the catch scene, catch it: it keeps its star in the roster and the Pokédex records it. The Shiny Sign meter resets when a shiny appears.
- [ ] **Legends trust.** Load "Legend lab". Start a trail from the Legends card, finish its steps, play the three-round trust scene and place the Guardian shrine in the edit mode: the guardian moves in, never evolves, can rest in Storage but is never released.
- [ ] **Research node.** Load "Research lab". Open the Research Lab card, buy a tier 1 node: its effect shows in the numbers (for example comfort or cooldowns) and the price is `base x 9`.
- [ ] **Staff and season.** Resources tab: set the rank to 3. Open the resources strip (Account popup): hire a Specialist (coins leave once, upkeep a day afterwards). The season card names the month's migrants and a conservation spotlight; complete it and claim the reward.
- [ ] **Bond dialogue.** Load "Bond lab". In a resident's profile press Make partner (the heart appears on the card and in the scene), press Talk: a speech bubble appears over the Pokémon. Raise a friendship to the next tier: a short bond moment opens once, Esc skips it. The Account popup has the "Dialogue moments" switch.

## Trainer card and facilities

- [ ] **Trainer card.** Account popup, Trainer card, Open. Save a name and a motto (Enter works), put 2 Pokémon on show, pick the title "Newcomer" or any earned one. Under Share pick a park: a `PPK1-...` code and its snapshot appear; Copy code answers "Code copied" and Save picture downloads a PNG.
- [ ] **Read a code.** Paste your own code in Look at a code and press Look: the card appears and nothing in your game changed. Press Keep: it is in the Trainer book (8 at most). Paste `PPK1-abc`: a plain refusal.
- [ ] **Facilities.** Set rank 3 and plenty of coins, size 7. Build the Training Yard, Workshop, Conservation Office and Trade Station (the sixth land slot is the policy-B slot). Each has its own plot on the map. In a profile press Practise: +14 experience, stamina -3; pressing again says "has practised today". Open the Workshop popup: crafts cost 20% less. In Storage the release dialog names the Conservation Office (+25% research). The Welcome Center plus the Station gives a fifth request on the board.
- [ ] **Land switch.** DEV popup, Parks & time, Land policy: press A, then C, then B. The Land numbers change, a park over the limit is reported and not deleted, and a reload is back at B.

## Evolution achievements (spot-check any 3 of the last twelve)

Use the DEV popup, Pokémon tab, to create the species, and the Evolution tab to see what is missing.

- [ ] **Meltan (808).** Profile card "Evolution milestones": Share candy costs 3 berries each, the counter goes up to 40, then Melmetal is offered.
- [ ] **Milcery (868).** Needs a Care Center and a sweet (Resources tab, give items). Spin it: "spun a sweet swirl", then Alcremie is offered; the sweet is still in the bag.
- [ ] **Kubfu (891) or Inkay (686).** Kubfu shows "Tower of Darkness 0 of 3" and "Tower of Waters 0 of 3"; finish expeditions from a Cave or a Lake park to fill them. An Inkay practising at the Training Yard between 21:00 and 05:00 on your clock earns "Topsy-turvy" (to test by day, set the DEV clock).

## Always

- [ ] **Walk art.** Start an expedition from any park (Expedition, pick three, Start): the start gate is two wooden posts on a mound, the return gate a wooden arch with a flag, blocks, boulders, brambles, vines, chasms and deep water are the delivered tiles, berry bushes, herb patches, ore and caches change between ripe and picked, camps are lit or out. Hazard patches (the Swamp's Poison marsh, lava, thorns, wind, sand, surf...) are code-drawn textured pools with an outline and a motif (bubbles and reeds, cracks...), never a flat coloured rectangle. Only these are still drawn in code: tall grass, the landmark, the Scout's glint, mood bubbles, weather overlays, and the trees of the Swamp (mangrove), Coast (palm) and Desert (cactus) until their art arrives. If the gate or the blocks look code-drawn (flat coloured shapes), hard-reload the page (Cmd+Shift+R): an old cached `manifest.js` is the usual cause. `SMOKE_WALK=http node tools/smoke_park.js` checks all ten biomes.
- [ ] **Gather feedback in the walk.** Pick up a berry bush, an herb patch or a cache: a small "+3 berries" floats at the spot and the prompt before it said "Gather: Berry bush (3 berries)". The haul line of the objectives (top right) shows "n/6", a thin bar and a chip with a number for each kind gathered.
- [ ] **Next up (first hour).** A new game: close the starter's profile and a toast says to open Park (once; it disappears if you open a popup). Open Park: the **Next up** card is the first thing under the park chips, and **First steps** is folded under it (click to open; it shows n/5). Next up has "Launch your first expedition" and "Visitors leave requests at your Welcome Center", each with its button (Expedition, Visitor board). Do the thing and the line goes away on the next look; claim one request and its line is gone. After the first expedition (or rank 2) a "Make your trainer card" line appears once three residents live there; at rank 3 with 54 research and no Lab it says to build the Research Lab, with a Lab it says a node can be bought. **Hide tips** removes the card and it stays hidden after a reload. Signed in with PokéSurvivor: after a run of 2+ minutes the supplies arrive on their own (a toast); a first-run line and an "invite a companion" line show before that. The Account popup's PokéSurvivor card starts with "How it works: ...".
- [ ] **World projects.** Rank 5 only (Dev mode: scenario Late game): the Account popup has "World projects" with three projects and stage chips; before rank 5 a single line says what is needed. Press Fund once: the button reads "Press again to pay"; the second press pays the stage's coins and research and adds half a reputation. A finished project shows its title; the trainer card can wear it.
- [ ] **Rare lead.** At rank 3 the Expedition popup has a one-line teaser; at rank 4 a "Rare lead trip" switch above Start (the button reads "Start rare lead trip"). In the walk the objectives show a required **Rare lead** (not "Rare sighting"); the trail has more rare Pokémon. Finding it: the report says "Rare lead found" with +6 research, +0.5 reputation and a clue; a third find in the same day says it was paid already; not finding it says nothing is lost.
- [ ] **Role mastery and Yard levels.** Build a Training Yard (rank 2) and practise one resident daily (Dev clock): at 3 sessions its profile says "Apprentice <role>" with the cooldown and job bonus, at 8 "Skilled", at 20 "Master". Land and buildings shows the Yard's level with an upgrade card (rank 3: 240 coins and 40 research for 4 sessions a day; rank 4: 480 and 90 for 5).
- [ ] **Park goals.** Park popup, the **Park goals** card under Next up: three goals for today, two for this week, each with a bar and its reward. Do one (for example claim a visitor request): its bar fills, the bar of the screen shows a "park goal ready" alert and Next up offers a one-tap Claim; Claim pays the coins and research once and the row greys out. Come back the next day (Dev mode clock): a new set. With the Dev clock on 22 March the card shows "Spring egg festival" with "Event until Mar 27"; changing only the device date on a normal page opens nothing.
- [ ] **First catch guide.** The very first encounter of a save shows a gold "Your first catch" card above "What to do": Look first (ticked at once with a Scout), Win its trust, then throw a ball. Ticks follow the scene; **Skip the guide** hides it for good; the second encounter has none.
- [ ] **First research buy.** Open Research with nothing bought: a "Your first upgrade" card lists four steps (rank 3, a Lab, 54 research, buy a tier 1 node) with the first undone one in bold; it disappears with the first node. After the first expedition and before rank 3, Next up says where research goes.
- [ ] **Survivor menu.** In PokéSurvivor (signed in, with a park) the Sanctuary button says "Your Pokémon Park · Rank N". After a run of 2+ minutes that the park has not opened yet, a line says "Supplies from your last run are waiting in your park"; opening the park clears it. Nothing in a run changes.
- [ ] **Time away.** Leave the park tab hidden for 10+ minutes: the welcome-back says the parks carried on for up to 10 min.
- [ ] **Publish check.** `node tools/build.js` makes `park.html`, `js/park.min.js`, `park-version.json` and `index.html` points the Sanctuary button at `park.html` (`--no-park`: no button).
- [ ] **First-walk strip.** The very first walk of a new save shows a gold **FIRST WALK** strip (Move, Interact, Abilities or Pocket..., Haul, Retreat; desktop and touch versions). Tap/click hides it; if left alone it hides after 45 s. Start a second walk: no strip. 390 px wide: the strip sits under the Pause button, clear of the team cards.
- [ ] **The Pocket.** The bottom of the walk has one **Pocket** button (bag icon; "I" on a keyboard), not a row of supply chips. Open it (button, I, the haul line, or the Haul pill on a phone): **Carried in** lists Berries, Medicine, Bait, Tools, Poké Balls with counts, the team energy and, when it applies, "Carrying <name>" / "Tired" with the speed cost; **Gathered this trip** lists every kind picked up, clues, sightings, hidden items and sites, with the Haul n/6 bar. The rules sit under both (trail bonus, retreat keeps all, exhausted keeps 75%, evolution items in the report at home). Tap the Berries, Medicine or Bait row: one is used and the panel stays open; × (or the button again) closes it; it closes itself after 15 s and never pauses the walk. On 390 px wide it is one column and the Pocket button does not touch the thumb buttons; on a phone on its side it is two columns. With low energy and a berry in the bag the button pulses amber.
- [ ] **Phone width.** At 390 px wide no popup scrolls sideways and every button is at least 44 px tall.
- [ ] **No console errors** during any of the above (browser devtools, Console).
- [ ] **What's new.** The Account popup ends with "What's new in the park": the newest entry is open, the others are folded.
