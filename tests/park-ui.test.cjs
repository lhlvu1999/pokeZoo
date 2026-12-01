// DOM tests of the park's bar and popups (js/ui/park-ui.js): each section is its own popup, opened from the bar.
// They load dev-park.html in jsdom through tests/park-dom.cjs (see there for where jsdom is found; the tests are
// skipped, with the reason, when it is not installed). Layout and looks are checked in a real browser.
//   node --test tests/park-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { jsdom, opts, wait, boot, bootClean, ids, live, backdrop, alerts, press, root } = require('./park-dom.cjs');

test(
  "a new game opens the partner profile popup; Esc returns to the live park view",
  opts,
  async () => {
    const t = await boot();
    assert.deepEqual(ids(t), ["profile"]);
    assert.match(live(t).querySelector("h2").textContent, /Squirtle/);
    assert.ok(
      t.d.getElementById("park-bar").hasAttribute("inert") &&
        t.d.getElementById("park-stage").hasAttribute("inert"),
      "scene and bar are inert behind a popup",
    );
    t.key("Escape");
    assert.deepEqual(ids(t), []);
    assert.equal(t.qa(".pk-pop").length, 0, "no popup element is left");
    assert.ok(
      !t.d.getElementById("park-bar").hasAttribute("inert"),
      "the bar is live again",
    );
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "each bar icon opens ONLY its own popup, as a dialog without section tabs (the Bag has its pockets), and Esc gives the focus back",
  opts,
  async () => {
    const t = await bootClean();
    assert.deepEqual(
      t.qa('#park-bar-tabs [data-act="open"]').map((b) => b.dataset.arg),
      ["park", "residents", "expedition", "evolve", "pokedex", "bag"],
    );
    assert.deepEqual(
      t.qa("#park-bar-tabs .pk-btab").map((b) => (b.dataset.arg || b.dataset.act)),
      ["park", "residents", "expedition", "evolve", "pokedex", "bag", "edit-toggle"],
      "the bar: Park, Residents, Expedition, Evolve, Pokédex, Bag, Edit",
    );
    assert.equal(t.q(".pk-sw-btn"), null, "the park name button is gone from the bar");
    assert.equal(t.q("#park-bar-sw"), null, "and so is its slot");
    assert.equal(t.q('#park-bar [data-arg="team"]'), null, "and the Team launcher");
    assert.ok(
      t.qa("#park-bar-tabs button").every((b) => b.getAttribute("aria-label")),
      "icon-only launchers keep an accessible name",
    );
    const launch = {
      '#park-bar [data-arg="park"]': ["park", /Park/],
      '#park-bar [data-arg="residents"]': ["residents", /Residents/],
      '#park-bar [data-arg="expedition"]': ["expedition", /Expedition/],
      '#park-bar [data-arg="evolve"]': ["evolve", /Evolve/],
      '#park-bar [data-arg="pokedex"]': ["pokedex", /Pokédex/],
      '#park-bar [data-arg="bag"]': ["bag", /Bag/],
      "#park-bar .pk-stats": ["status", /Account and resources/],
    };
    for (const [sel, [id, title]] of Object.entries(launch)) {
      const opener = t.q(sel);
      opener.focus();
      t.click(opener);
      assert.deepEqual(ids(t), [id], sel + " opens only " + id);
      const dlg = live(t);
      assert.equal(dlg.getAttribute("role"), "dialog");
      assert.equal(dlg.getAttribute("aria-modal"), "true");
      assert.match(
        t.q("#" + dlg.getAttribute("aria-labelledby")).textContent,
        title,
      );
      assert.ok(
        id === "bag" || !dlg.querySelector('[role="tab"], [role="tablist"]'),
        "no section tabs inside a popup (the Bag's pockets are the one tablist)",
      );
      assert.ok(
        t.d.activeElement === dlg || dlg.contains(t.d.activeElement),
        "the focus is in the dialog",
      );
      t.key("Escape");
      assert.deepEqual(ids(t), []);
      assert.equal(
        t.d.activeElement.dataset.arg,
        opener.dataset.arg,
        "focus is back on the launcher that opened " + id,
      );
    }
    assert.ok(
      !t.q("#park-detail") && !t.q("#park-tabs"),
      "the combined detail view is gone",
    );
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "closing: the close button, a click outside, Esc; a click inside does not close",
  opts,
  async () => {
    const t = await bootClean();
    t.click('#park-bar [data-arg="expedition"]');
    t.click(live(t)); // a click on the dialog itself
    t.click(live(t).querySelector(".pk-dlg-body"));
    assert.deepEqual(ids(t), ["expedition"], "clicks inside stay inside");
    t.click(backdrop(t)); // outside: the dimmed backdrop
    assert.deepEqual(ids(t), [], "a click on the backdrop closes it");
    t.click('#park-bar [data-arg="expedition"]');
    t.click(".pk-dialog .pk-close");
    assert.deepEqual(ids(t), [], "the close button closes it");
    t.click('#park-bar [data-arg="expedition"]');
    t.key("Escape");
    assert.deepEqual(ids(t), []);
    // a press that starts inside the dialog and ends on the backdrop (a text selection) does not close it
    t.click('#park-bar [data-arg="expedition"]');
    press(t, live(t).querySelector(".pk-dlg-body"));
    t.click(backdrop(t));
    assert.deepEqual(
      ids(t),
      ["expedition"],
      "a drag that began inside does not close",
    );
    t.close();
  },
);

test(
  "closing never changes anything permanent: the park is the same after opening and closing popups",
  opts,
  async () => {
    const t = await bootClean();
    const before = JSON.stringify(t.park());
    for (const id of [
      "park",
      "residents",
      "expedition",
      "evolve",
      "bag",
      "status",
    ]) {
      t.click(
        `#park-bar [data-arg="${id}"], #park-bar [data-act="open"][data-arg="${id}"]`,
      );
      t.click(backdrop(t));
    }
    t.ui.open("unlock");
    t.key("Escape");
    t.ui.open("storage");
    t.key("Escape");
    assert.equal(
      JSON.stringify(t.park()).replace(/"rev":\d+/, ""),
      before.replace(/"rev":\d+/, ""),
    );
    t.close();
  },
);

test(
  "dismissOutside is one explicit flag per popup; the ones that guard or announce ignore the backdrop",
  opts,
  async () => {
    const t = await bootClean();
    // An old popup id that now lives in another one is a redirect, not a popup: it has no flag of its own.
    const redirects = Object.entries(t.ui.POPUPS).filter(([, v]) => v.redirect);
    assert.deepEqual(
      redirects.map(([k, v]) => [k, v.redirect]).sort(),
      [["parks", "park"], ["team", "expedition"]],
    );
    assert.ok(redirects.every(([, v]) => t.ui.POPUPS[v.redirect] && !t.ui.POPUPS[v.redirect].redirect));
    const flags = Object.fromEntries(
      Object.entries(t.ui.POPUPS).filter(([, v]) => !v.redirect).map(([k, v]) => [k, v.dismissOutside]),
    );
    assert.ok(
      Object.values(flags).every((v) => typeof v === "boolean"),
      "every popup states the rule",
    );
    assert.deepEqual(
      Object.keys(flags)
        .filter((k) => !flags[k])
        .sort(),
      ["announce", "evolving", "hatching", "moment", "report"], // (the bond moment is a short scene that ends with Continue or Esc)
    );
    // the welcome-back announcement
    t.ui.open("announce", {
      back: {
        away: 3600000,
        applied: 6,
        coins: 12,
        berries: 3,
        rep: 1,
        upkeepCoins: 2,
        upkeepBerries: 0,
        pausedParks: 0,
      },
    });
    assert.deepEqual(ids(t), ["announce"]);
    assert.match(live(t).textContent, /You were away for 1 h/);
    t.click(backdrop(t));
    assert.deepEqual(
      ids(t),
      ["announce"],
      "the backdrop does not close an announcement",
    );
    t.click('[data-act="popup-close"]:not(.pk-close)');
    assert.deepEqual(ids(t), [], "its own button does");
    t.close();
  },
);

test(
  "Esc closes the innermost layer; stacked sub-flows return to the popup they came from, with the focus",
  opts,
  async () => {
    const t = await bootClean();
    t.click('#park-bar [data-arg="residents"]');
    const cell = t.q('.pk-cell[data-act="select"]');
    cell.focus();
    t.click(cell);
    const id = +cell.dataset.id;
    assert.deepEqual(ids(t), ["residents", "profile"]);
    assert.equal(t.G.Park.Residents.selected, id);
    // the popup below is kept but hidden and inert; only the top one takes focus
    assert.equal(t.qa(".pk-pop").length, 2);
    assert.ok(t.q(".pk-pop.under").hasAttribute("inert"));
    // a third level: the bond exchange of that resident
    t.click('[data-act="push"][data-arg="exchange"]');
    assert.deepEqual(ids(t), ["residents", "profile", "exchange"]);
    t.key("Escape");
    assert.deepEqual(
      ids(t),
      ["residents", "profile"],
      "Esc closes only the innermost",
    );
    assert.match(
      live(t).querySelector("h2").textContent,
      /Lv/,
      "the profile is back",
    );
    assert.equal(
      t.d.activeElement.dataset.arg,
      "exchange",
      "focus returns to the button that opened the sub-flow",
    );
    t.click(backdrop(t));
    assert.deepEqual(
      ids(t),
      ["residents"],
      "a click outside closes the top popup only",
    );
    assert.equal(
      t.d.activeElement,
      cell.isConnected ? t.q(`.pk-cell[data-id="${id}"]`) : null,
      "focus is on the resident that was picked",
    );
    t.key("Escape");
    assert.deepEqual(ids(t), []);
    assert.equal(
      t.G.Park.Residents.selected,
      id,
      "the selection is kept for the scene",
    );
    t.close();
  },
);

test(
  "cross-links replace the open popup; a way back is a plain button",
  opts,
  async () => {
    const t = await bootClean();
    t.click('#park-bar [data-arg="park"]');
    t.click('[data-act="goto"][data-arg="environment"]');
    assert.deepEqual(ids(t), ["environment"], "replaced, not stacked");
    assert.ok(t.q("#pk-name"), "the environment popup has the rename field");
    t.click('[data-act="goto"][data-arg="park"]');
    assert.deepEqual(ids(t), ["park"]);
    t.click('[data-act="goto"][data-arg="land"]');
    assert.deepEqual(ids(t), ["land"]);
    t.key("Escape");
    assert.deepEqual(
      ids(t),
      [],
      "closing the replacement returns to the live view",
    );
    assert.equal(
      t.d.activeElement.dataset.arg,
      "park",
      "focus goes back to the launcher that opened the first popup",
    );
    // Evolve links to its Workshop and achievements
    t.click('#park-bar [data-arg="evolve"]');
    t.click('[data-act="goto"][data-arg="workshop"]');
    assert.ok(
      t.q(".pk-dialog .pk-ach, .pk-dialog .pk-opt, .pk-dialog .pk-card h3"),
    );
    assert.match(live(t).querySelector("h2").textContent, /Workshop/);
    t.click('[data-act="goto"][data-arg="evolve"]');
    t.click('[data-act="goto"][data-arg="achievements"]');
    assert.ok(t.q(".pk-ach li"), "the achievements are listed");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "park popup: habitat with the reasons, the park switcher chips, + New park opens the unlock flow on top and returns to Park",
  opts,
  async () => {
    const t = await bootClean();
    const q = t.park();
    q.coins = 900;
    q.rep = 40;
    t.ui.render();
    t.click('#park-bar [data-arg="park"]');
    assert.ok(
      t.q(".pk-dialog .pk-why summary"),
      '"Why these values?" is in the Park popup',
    );
    assert.ok(t.q('.pk-dialog [data-act="repair"]'), "repair, supplies");
    assert.ok(t.q('.pk-dialog [data-act="goto"][data-arg="environment"]') && t.q('.pk-dialog [data-act="goto"][data-arg="land"]') && t.q('.pk-dialog [data-act="goto"][data-arg="residents"]'), "links to Environment, Land and buildings, Residents");
    assert.equal(t.q('[data-arg="parks"]'), null, "no Your parks link: the Park popup is their home");
    // The switcher: one chip per owned park (emblem, name, health dot) and + New park.
    let chips = t.qa(".pk-dialog .pk-chip-park");
    assert.equal(chips.length, 2);
    assert.match(chips[0].textContent, /Meadow Park/);
    assert.equal(chips[0].getAttribute("aria-pressed"), "true");
    assert.ok(chips[0].querySelector(".pk-dot[data-dot='health']"), "a health dot");
    assert.equal(chips[0].querySelector(".pk-dot.alert"), null, "no alert dot: nothing to do");
    assert.match(chips[0].getAttribute("aria-label"), /health \w+ \d+ percent/, "the health is words too, not only a colour");
    assert.match(chips[1].textContent, /\+ New park/);
    t.click('[data-act="push"][data-arg="unlock"]');
    assert.deepEqual(
      ids(t),
      ["park", "unlock"],
      "the unlock flow opens on top of the Park popup",
    );
    t.click(backdrop(t));
    assert.deepEqual(
      ids(t),
      ["park"],
      "a click outside cancels only the unlock flow",
    );
    t.click('[data-act="push"][data-arg="unlock"]');
    t.click('[data-act="unlock-pick"][data-arg="forest"]');
    assert.ok(t.q(".pk-dialog .pk-opt.sel"), "the picked biome is marked");
    t.click('[data-act="unlock-confirm"]');
    assert.equal(q.parks.length, 2);
    assert.equal(
      t.G.Park.currentPark(q).biome,
      "forest",
      "the new park is on screen",
    );
    assert.deepEqual(ids(t), ["park"], "after the flow the Park popup is back, showing the new park");
    const heads = () => t.qa(".pk-dialog .pk-card h3").map((h) => h.textContent);
    assert.ok(heads().some((h) => /Forest Park/.test(h)), "the habitat card is the new park's");
    chips = t.qa(".pk-dialog .pk-chip-park");
    assert.equal(chips.length, 3, "a chip for the new park");
    assert.equal(chips[1].getAttribute("aria-pressed"), "true", "the new park's chip is the current one");
    // A chip switches the park in place: the popup stays open and its content follows.
    t.click('.pk-dialog .pk-chip-park[data-park="p1"]');
    assert.equal(t.G.Park.currentPark(q).biome, "meadow");
    assert.deepEqual(ids(t), ["park"], "the popup stays open");
    assert.ok(heads().some((h) => /Meadow Park/.test(h)) && !heads().some((h) => /Forest Park/.test(h)), "and follows the park");
    assert.match(t.q("#park-hint").textContent, /Meadow Park/, "the scene footer shows the current park, its weather and the next park day");
    assert.match(t.q("#park-hint").textContent, /next park day in \d+ s/);
    // Old links open the Park popup (a redirect).
    t.ui.open("parks");
    assert.deepEqual(ids(t), ["park"], "the old Your parks id opens Park");
    t.ui.closeAll();
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "alerts of OTHER parks: the Park launcher counts them and the matching chip shows an alert dot; the current park's own show in the bar as before",
  opts,
  async () => {
    const t = await bootClean();
    const q = t.park();
    q.coins = 900;
    q.rep = 40;
    assert.ok(t.G.Park.unlockPark(q, "forest", { seed: 3 }).ok);
    // The new park is on screen (as the unlock flow does): make p1, an OTHER park now, short on upkeep.
    t.click('#park-bar [data-arg="park"]');
    t.click('.pk-dialog .pk-chip-park[data-park="p2"]');
    t.ui.closeAll();
    q.parks[0].upkeep.short = 2;
    t.ui.render();
    const launcher = () => t.q('#park-bar [data-arg="park"]');
    assert.equal(launcher().querySelector(".pk-count").textContent, "1");
    assert.match(launcher().getAttribute("aria-label"), /1 other park needs attention/);
    assert.deepEqual(alerts(t), ["upkeep"], "the bar's alert list still names it");
    t.click(launcher());
    const chip = (id) => t.q(`.pk-dialog .pk-chip-park[data-park="${id}"]`);
    assert.ok(chip("p1").querySelector(".pk-dot.alert"), "the matching chip has the alert dot");
    assert.match(chip("p1").getAttribute("aria-label"), /upkeep short/);
    assert.equal(chip("p2").querySelector(".pk-dot.alert"), null);
    // A newcomer that left from p1 and waits for a home is an alert of p1 as well.
    q.parks[0].upkeep.short = 0;
    q.pending.push({ id: q.nextId++, dex: 41, lvl: 4, seed: 1, from: "expedition", park: "p1" });
    t.ui.render();
    assert.equal(launcher().querySelector(".pk-count").textContent, "1");
    assert.match(chip("p1").getAttribute("aria-label"), /1 newcomer waiting for a home/);
    // Switching to p1 makes it the current park: its own alerts no longer count on the launcher.
    t.click('.pk-dialog .pk-chip-park[data-park="p1"]');
    assert.equal(launcher().querySelector(".pk-count"), null);
    assert.ok(chip("p1").querySelector(".pk-dot.alert"), "the chip still shows the dot");
    t.ui.closeAll();
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "expedition: the team is at the top; an empty slot opens the roster on top; a filled slot opens its profile; roles, coverage, pack, Start, then the region",
  opts,
  async () => {
    const t = await bootClean();
    t.click('#park-bar [data-arg="expedition"]');
    const q = t.park();
    assert.ok(
      !t.q(".pk-dialog .pk-cell"),
      "the roster is not in the Expedition popup",
    );
    assert.equal(t.q('#park-bar [data-arg="team"]'), null);
    // Order: team slots, roles and type coverage, pack, Start, region.
    const html = live(t).innerHTML;
    const at = (s) => html.indexOf(s);
    assert.ok(at("Expedition team") > 0 && at("Expedition team") < at("Team roles and type coverage"), "slots, then roles");
    assert.ok(at("Team roles and type coverage") < at(">Pack ") && at(">Pack ") < at('data-act="depart"') && at('data-act="depart"') < at("<h3>Region"), "roles, pack, Start, region");
    assert.match(live(t).textContent, /Type coverage/);
    assert.equal(t.qa(".pk-dialog .pk-slots > .pk-slot").length, 3, "three slots");
    t.click('[data-act="push"][data-arg="pick"]');
    assert.deepEqual(ids(t), ["expedition", "pick"]);
    t.click(`.pk-cell[data-act="team-add"][data-id="${q.residents[0].id}"]`);
    assert.deepEqual(ids(t), ["expedition"], "back in Expedition");
    assert.equal(q.team.length, 1);
    assert.equal(
      t.q(".pk-dialog .pk-slot.full b").textContent.trim() ===
        t.G.Park.nameOf(q.residents[0]),
      true,
    );
    assert.match(t.q(".pk-dialog .pk-slot.full").textContent, /Stamina \d+\/10/, "role, stamina and readiness are on the slot");
    assert.match(t.q(".pk-dialog .pk-slot.full").textContent, /Ready/);
    // A filled slot opens the profile on top; Esc comes back.
    t.click(".pk-dialog .pk-slot-open");
    assert.deepEqual(ids(t), ["expedition", "profile"]);
    t.key("Escape");
    assert.deepEqual(ids(t), ["expedition"]);
    // Remove empties the slot again.
    t.click(`.pk-dialog [data-act="team-del"][data-id="${q.residents[0].id}"]`);
    assert.equal(q.team.length, 0);
    t.close();
  },
);

test(
  "expedition: Start always says why it is off (team, tired, a newcomer without a home); the roster locks while a trip is out",
  opts,
  async () => {
    const t = await bootClean();
    const q = t.park();
    t.click('#park-bar [data-arg="expedition"]');
    const go = () => t.q('.pk-dialog [data-act="depart"]');
    const why = () => t.q("#pk-go-why").textContent;
    assert.ok(go().disabled);
    assert.match(why(), /three/, "an empty team");
    assert.equal(go().getAttribute("aria-describedby"), "pk-go-why", "the reason describes the button");
    const three = [q.residents[0], q.residents.find((r) => r.dex === 16), q.residents.find((r) => r.dex === 25)];
    q.team = three.map((r) => r.id);
    three[1].stamina = 1;
    t.ui.render();
    assert.ok(go().disabled);
    assert.match(why(), /too tired/);
    assert.match(t.q(".pk-dialog .pk-slot.full:nth-child(2)").textContent, /Too tired/);
    three[1].stamina = 10;
    q.pending.push({ id: q.nextId++, dex: 41, lvl: 4, seed: 1, from: "expedition", park: "p1" });
    t.ui.render();
    assert.ok(go().disabled);
    assert.match(why(), /waiting for a home/);
    assert.match(why(), /Storage/, "and says Storage is a way out");
    assert.ok(t.q('.pk-dialog [data-act="push"][data-arg="home"]'), "with the way to its popup");
    q.pending.length = 0;
    t.ui.render();
    assert.ok(!go().disabled, "ready");
    assert.match(why(), /Region/);
    // While a trip is out the roster is locked and the trip card is here.
    assert.ok(t.G.Park.Expedition.start(q, q.team, "p1", 5).ok);
    t.ui.render();
    assert.equal(t.q(".pk-dialog [data-act=\"team-del\"]"), null, "no Remove");
    assert.equal(t.q('.pk-dialog [data-act="push"][data-arg="pick"]'), null, "no Choose");
    assert.equal(t.q('.pk-dialog [data-act="depart"]'), null);
    assert.match(live(t).textContent, /roster is locked until it is back/);
    assert.ok(t.q('.pk-dialog [data-act="resume-trip"]') && t.q('.pk-dialog [data-act="recall"]'), "continue and call home");
    assert.ok(t.q(".pk-dialog .pk-slot-open"), "a slot still opens its profile");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "residents: jobs and roster; moving a resident is a popup on top of its profile",
  opts,
  async () => {
    const t = await bootClean();
    const q = t.park();
    q.coins = 900;
    q.rep = 40;
    assert.ok(t.G.Park.unlockPark(q, "forest", { seed: 3 }).ok);
    t.click('#park-bar [data-arg="residents"]');
    assert.ok(
      t.q(".pk-dialog .pk-slots") && t.q(".pk-dialog .pk-cell"),
      "jobs and the roster",
    );
    const r = q.residents[1];
    t.click(`.pk-cell[data-id="${r.id}"]`);
    t.click('[data-act="push"][data-arg="move"]');
    assert.deepEqual(ids(t), ["residents", "profile", "move"]);
    t.click(`[data-act="move"][data-id="${r.id}"]:not([disabled])`);
    assert.deepEqual(
      ids(t),
      ["residents", "profile"],
      "a successful move returns to the profile",
    );
    assert.notEqual(
      r.park,
      q.parks[0].id,
      "the resident lives in the other park now",
    );
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "alert badges follow the state and each opens the popup that deals with it",
  opts,
  async () => {
    const t = await bootClean();
    assert.deepEqual(alerts(t), ["requests"], "at the start only the visitors of the inherited Welcome Center are waiting (design 10.2)");
    const mine = () => alerts(t).filter((a) => a !== "requests"); // (the visitors of the inherited Welcome Center are another alert)
    const q = t.park();
    q.residents[0].lvl = 16; // Squirtle can become Wartortle
    q.pending.push({
      id: 9001,
      dex: 25,
      lvl: 6,
      seed: 7,
      from: "catch",
      park: q.parks[0].id,
    });
    q.parks[0].upkeep.short = true;
    t.ui.render();
    assert.deepEqual(mine().sort(), ["evolve", "home", "upkeep"]);
    assert.match(
      t.q('#park-bar [data-alert="evolve"]').getAttribute("aria-label"),
      /can evolve/,
    );
    assert.equal(
      t.q('#park-bar-tabs [data-arg="evolve"] .pk-count').textContent,
      "1",
    );
    t.click('#park-bar [data-alert="evolve"]');
    assert.deepEqual(ids(t), ["evolve"]);
    t.key("Escape");
    t.click('#park-bar [data-alert="home"]');
    assert.deepEqual(ids(t), ["home"]);
    assert.ok(
      t.q(".pk-dialog .pk-alert"),
      "the waiting resident is in its own popup",
    );
    t.key("Escape");
    t.click('#park-bar [data-alert="upkeep"]');
    assert.deepEqual(
      ids(t),
      ["park"],
      "upkeep short opens the Park popup (habitat and upkeep)",
    );
    assert.match(live(t).textContent, /Upkeep/);
    t.key("Escape");
    q.pending.length = 0;
    q.parks[0].upkeep.short = false;
    q.residents[0].lvl = 5;
    t.ui.render();
    assert.deepEqual(mine(), []);
    const team = [
      q.residents[0].id,
      q.residents.find((r) => r.dex === 16).id,
      q.residents.find((r) => r.dex === 25).id,
    ];
    assert.ok(t.G.Park.Expedition.start(q, team, q.parks[0].id, 5).ok);
    t.ui.render();
    assert.deepEqual(mine(), ["expedition"]);
    t.click('#park-bar [data-alert="expedition"]');
    assert.deepEqual(ids(t), ["expedition"]);
    t.close();
  },
);

test(
  "the scene opens a resident profile; closing keeps the selection",
  opts,
  async () => {
    const t = await bootClean();
    const r = t.park().residents[1];
    t.G.Park.Residents.pick = () => r.id;
    // A click is a press and a release in the same place (a drag pans the view instead).
    for (const type of ["pointerdown", "pointerup"])
      t.d.getElementById("park-cv").dispatchEvent(new t.w.Event(type, { bubbles: true }));
    assert.deepEqual(ids(t), ["profile"]);
    assert.equal(t.G.Park.Residents.selected, r.id);
    assert.match(live(t).textContent, new RegExp(t.G.Park.Species.name(r.dex)));
    t.click(backdrop(t));
    assert.deepEqual(ids(t), []);
    assert.equal(
      t.G.Park.Residents.selected,
      r.id,
      "the selection is kept for the scene",
    );
    t.close();
  },
);

test(
  "key stats follow the park, in the bar and in the open popup",
  opts,
  async () => {
    const t = await bootClean();
    const q = t.park();
    q.coins = 1234;
    t.ui.render();
    assert.match(t.q("#park-bar .pk-stats").textContent, /1234/);
    assert.match(
      t.q("#park-bar .pk-stats").getAttribute("aria-label"),
      /1234 coins, rank 1/,
    );
    assert.match(t.q("#park-bar .pk-stats").textContent, /\d+%/, "park health");
    q.coins = 77;
    q.rep = 40;
    t.ui.render();
    assert.match(t.q("#park-bar .pk-stats").textContent, /77/);
    t.click("#park-bar .pk-stats");
    assert.match(live(t).textContent, /77 coins/);
    q.coins = 5;
    t.ui.render();
    assert.match(live(t).textContent, /5 coins/, "the open popup redraws too");
    t.close();
  },
);

test(
  "keyboard: Tab is trapped in the live popup, arrows move along the bar",
  opts,
  async () => {
    const t = await bootClean();
    t.q('#park-bar [data-arg="park"]').focus();
    t.key("ArrowRight");
    assert.equal(t.d.activeElement.dataset.arg, "residents");
    t.key("End");
    assert.ok(t.d.activeElement.closest("#park-bar"));
    t.key("Home");
    assert.equal(t.d.activeElement.dataset.arg, "park");
    t.key("ArrowLeft");
    assert.ok(
      t.d.activeElement.closest("#park-bar"),
      "arrows wrap around the bar",
    );
    t.click('#park-bar [data-arg="park"]');
    const dlg = live(t);
    const f = [
      ...dlg.querySelectorAll("button:not([disabled]), summary, input"),
    ].filter(
      (e) => !e.closest("details:not([open])") || e.tagName === "SUMMARY",
    );
    f[f.length - 1].focus();
    let e = t.key("Tab");
    assert.ok(e.defaultPrevented, "Tab from the last control is handled");
    assert.equal(t.d.activeElement, f[0], "... and wraps to the first");
    e = t.key("Tab", { shiftKey: true });
    assert.ok(e.defaultPrevented);
    assert.equal(
      t.d.activeElement,
      f[f.length - 1],
      "Shift+Tab from the first wraps to the last",
    );
    t.close();
  },
);

test(
  "the evolution scene opens on top of the Evolution popup, ignores the backdrop, and returns to it",
  opts,
  async () => {
    const t = await bootClean();
    t.G.Sprites.preload = async () => {};
    const q = t.park();
    q.residents[0].lvl = 16;
    q.parks[0].habitats.meadow.fence = 1; // room for the bigger form
    t.ui.render();
    t.click('#park-bar [data-alert="evolve"]');
    t.click('.pk-row[data-act="evo-open"]');
    assert.deepEqual(
      ids(t),
      ["evolve", "evolution"],
      "a row of Evolve opens that resident's Evolution popup on top",
    );
    t.click('[data-act="evolve"]:not([disabled])');
    assert.deepEqual(
      ids(t),
      ["evolve", "evolution", "evolving"],
      "the scene is on top of the popup where it was confirmed",
    );
    assert.ok(
      !live(t).querySelector(".pk-close"),
      "the scene has no close button",
    );
    t.click(backdrop(t));
    assert.deepEqual(
      ids(t),
      ["evolve", "evolution", "evolving"],
      "the backdrop does not close the scene",
    );
    assert.ok(t.q("#evo-cv") && t.q("#evo-skip"));
    t.key("Escape"); // skips the scene
    await wait(700);
    assert.equal(
      t.q("#evo-skip").dataset.act,
      "evo-done",
      "the scene reached its end",
    );
    t.click(backdrop(t));
    assert.equal(ids(t).length, 3, "still no close from outside");
    t.click("#evo-skip"); // Continue
    assert.deepEqual(
      ids(t),
      ["evolve", "evolution"],
      "back to the popup it started from",
    );
    assert.equal(q.residents[0].dex, 8, "Squirtle is now Wartortle");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "an expedition: popups close and the bar steps aside for the walk; the report opens as a popup",
  opts,
  async () => {
    const t = await bootClean();
    const Host = t.G.Park.ExploreHost;
    t.G.Sprites.preload = async () => {}; // no sprite sheets in the simulation
    const q = t.park();
    q.berries = 20;
    q.balls = { poke: 8, great: 2, ultra: 0, master: 0 };
    t.click('#park-bar [data-arg="expedition"]');
    for (const dex of [7, 16, 25]) {
      t.click('[data-act="push"][data-arg="pick"]');
      t.click(
        `.pk-cell[data-act="team-add"][data-id="${q.residents.find((r) => r.dex === dex).id}"]`,
      );
    }
    assert.equal(q.team.length, 3);
    assert.deepEqual(ids(t), ["expedition"]);
    t.click('[data-act="depart"]');
    await wait(300);
    assert.ok(
      Host.active,
      "the walk is on screen (errors: " + t.errors.join(" | ") + ")",
    );
    assert.deepEqual(ids(t), [], "every popup closed for the walk");
    const app = t.d.getElementById("park-app");
    assert.ok(
      app.classList.contains("walking"),
      "walking mode: the bar is hidden by park.css (#park-app.walking #park-bar)",
    );
    assert.ok(t.d.getElementById("park-bar").hasAttribute("inert"));
    t.key("Escape"); // belongs to the walk
    assert.deepEqual(ids(t), []);
    // layering contract (see the header of css/park.css): walk < popups < screens (catch scene, pause) < toast
    const css = (f, sel) => {
      const m = fs
        .readFileSync(path.join(root, f), "utf8")
        .match(
          new RegExp(
            sel.replace(/[.#]/g, "\\$&") + "\\s*\\{[^}]*z-index:\\s*(\\d+)",
          ),
        );
      return m ? +m[1] : NaN;
    };
    const zWalk = css("css/park.css", "#pkx"),
      zPopups = css("css/park.css", "#park-popups"),
      zScr = css("css/style.css", ".scr"),
      zToast = css("css/style.css", ".toast");
    assert.ok(
      zWalk < zPopups && zPopups < zScr && zScr < zToast,
      `z-order ${zWalk} < ${zPopups} < ${zScr} < ${zToast}`,
    );
    for (const id of ["pkx-catch", "pkx-pause"]) {
      const el = t.d.getElementById(id);
      assert.ok(
        el.classList.contains("scr"),
        id + " is a screen above the popups",
      );
      assert.equal(el.getAttribute("role"), "dialog");
      assert.equal(el.getAttribute("aria-modal"), "true");
    }
    // the trip ends: the host concludes on its next frame and the report opens as a popup
    Host.session.retreat();
    for (let i = 0; i < 60 && Host.active; i++) await wait(50);
    assert.ok(!Host.active, "the walk is over");
    assert.ok(!app.classList.contains("walking"));
    assert.deepEqual(ids(t), ["report"], "the report opens as its own popup");
    assert.ok(t.ui.report && t.ui.report.html.length > 0);
    t.click(backdrop(t));
    assert.deepEqual(
      ids(t),
      ["report"],
      "a report is not dismissed by an outside click",
    );
    t.click(".pk-dialog .pk-close");
    assert.deepEqual(ids(t), [], "its close button closes it");
    t.click('#park-bar [data-arg="expedition"]');
    assert.ok(
      t.q(".pk-dialog .pk-report"),
      "the report is still reachable in Expedition",
    );
    t.click('[data-act="push"][data-arg="report"]');
    assert.deepEqual(ids(t), ["expedition", "report"]);
    t.click('[data-act="report-done"]');
    assert.deepEqual(
      ids(t),
      [],
      "the report button closes it and dismisses the report",
    );
    assert.equal(t.ui.report, null);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "layout contract: no old right column or combined view, popups are dialogs over a backdrop, safe areas and 44px targets are in the CSS",
  opts,
  () => {
    const css = fs.readFileSync(path.join(root, "css/park.css"), "utf8");
    assert.ok(
      !/#park-side|#park-head|390px|#park-detail|\.pk-sheet|pk-dtab/.test(css),
      "the side column and the combined detail view are gone",
    );
    assert.match(
      css,
      /#park-app\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)\s*auto/,
    );
    assert.match(css, /\.pk-pop\s*\{[^}]*background:\s*rgba/);
    assert.match(css, /width:\s*min\(680px,\s*100%\)/);
    assert.match(css, /env\(safe-area-inset-bottom/);
    assert.match(
      css,
      /prefers-reduced-motion:\s*reduce[\s\S]*\.pk-dialog[\s\S]*animation:\s*none/,
    );
    assert.match(css, /\.pk-btab,[\s\S]*min-height:\s*44px/);
    const html = fs.readFileSync(path.join(root, "dev-park.html"), "utf8");
    assert.ok(!/id="park-side"|id="park-detail"|scr-park-modal/.test(html));
    assert.match(html, /id="park-popups"/);
    assert.match(html, /viewport-fit=cover/);
  },
);

// ---------------- the catch scene: notes, guidance, balls, knock out ----------------

/** A page with a catch scene mounted in a plain box (the walk's host normally owns the overlay). */
async function catchScene(o = {}) {
  const t = await bootClean();
  const G = t.G,
    p = t.park();
  t.G.UI.toast = (m) => (t.toasts = (t.toasts || []).concat(String(m)));
  const ids3 = [p.residents[0], p.residents.find((r) => r.dex === 16), p.residents.find((r) => r.dex === 25)].map((r) => r.id);
  assert.ok(G.Park.Expedition.start(p, ids3, p.parks[0].id, 11).ok);
  const exp = p.expedition;
  const pool = G.Park.Biomes.REGIONS[exp.region].pool;
  const e = pool[o.i || 0];
  exp.enc = G.Park.Catch.createFrom(
    exp,
    { wildId: 0, dex: e.dex, temperament: o.temper || e.temper, ambushed: !!o.ambushed, approachOptions: ["observe", "offer", "calm"].map((id) => ({ id, ok: true, why: "" })), modifiers: { trust: 0, clues: 0 } },
    { berries: 3, tiers: o.tiers || { poke: 2 } },
    ids3.map((id) => ({ id, stamina: 10 })),
  );
  Object.assign(exp.enc, o.enc || {});
  const box = t.d.createElement("div");
  box.id = "test-catch";
  t.d.body.appendChild(box);
  t.ui.mountCatch(box);
  t.box = box;
  t.exp = exp;
  t.tip = () => t.d.getElementById("pk-tip");
  t.fire = (el, type) => el.dispatchEvent(new t.w.Event(type, { bubbles: true }));
  return t;
}

test(
  "catch scene: a short 'what to do' line, a Help button, and every action has a note wired for hover, focus and screen readers",
  opts,
  async () => {
    const t = await catchScene({ tiers: { poke: 2, great: 1 } });
    const guide = t.q("#pk-guide");
    assert.ok(guide && /What to do:/.test(guide.textContent) && guide.getAttribute("role") === "status", "the guidance line is a live region");
    // The set of actions: every pressable action of the scene has a note, an (i) button and a description that exists.
    const actions = t.qa("#test-catch [data-act]").filter((b) => !["actor", "help", "info", "continue", "ball-pick", "ko-do", "ko-cancel", "coach-off"].includes(b.dataset.act));
    const acts = new Set(actions.map((b) => b.dataset.act));
    for (const a of ["observe", "offer", "calm", "befriend", "attack", "ball", "ko-ask", "retreat-enc"]) assert.ok(acts.has(a), a + " is in the scene");
    for (const b of actions) {
      const key = b.dataset.note;
      assert.ok(key && t.ui.catchNotes[key], `${b.dataset.act} has a note (${key})`);
      const d = t.d.getElementById(b.getAttribute("aria-describedby"));
      assert.ok(d && d.textContent === t.ui.catchNotes[key].text, `${key}: aria-describedby points at the note's words`);
      assert.match(d.textContent, /Cost:.*Cooldown:/);
      assert.ok(t.q(`#test-catch .pk-info[data-arg="${key}"]`), `${key} has an (i) button`);
    }
    // Every ball tier has its note too.
    for (const tier of ["poke", "great", "ultra", "master"]) assert.ok(t.q(`#test-catch [data-act="ball-pick"][data-arg="${tier}"][data-note="ball:${tier}"]`), tier);
    // Help opens and closes, and says how odds, patience and turns work.
    assert.equal(t.q('[data-act="help"]').getAttribute("aria-expanded"), "false");
    t.click('#test-catch [data-act="help"]');
    const help = t.q("#pk-help");
    assert.ok(help);
    for (const w of ["Catch odds", "Balls", "Patience", "Turns", "Knock out"]) assert.match(help.textContent, new RegExp(w));
    assert.equal(t.q('[data-act="help"]').getAttribute("aria-expanded"), "true");
    t.click('#test-catch [data-act="help"]');
    assert.ok(!t.q("#pk-help"));
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "catch scene tooltips: hover shows the note, leaving hides it, keyboard focus shows it, Esc hides it, (i) pins it for touch",
  opts,
  async () => {
    const t = await catchScene({ tiers: { poke: 2, great: 1 } });
    const move = t.q('#test-catch [data-note="move:0"]');
    assert.ok(!t.tip() || t.tip().hidden, "nothing before the pointer arrives");
    t.fire(move, "pointerover");
    assert.ok(t.tip() && !t.tip().hidden, "hover shows it");
    assert.equal(t.tip().getAttribute("role"), "tooltip");
    for (const w of ["Cost", "Cooldown", "Works best", "Works worst", "Against this Pokémon", "Catch odds", "Expected"]) assert.match(t.tip().textContent, new RegExp(w));
    assert.match(t.tip().textContent, /x[0-9.]+/, "the type multiplier against this Pokémon");
    t.fire(move, "pointerout");
    assert.ok(t.tip().hidden, "leaving hides it");
    // Keyboard focus (no pointer used): the same note.
    t.key("Tab");
    t.q('#test-catch [data-note="ball:great"]').focus();
    assert.ok(!t.tip().hidden && /Great Ball/.test(t.tip().textContent), "focus shows the ball's note");
    assert.match(t.tip().textContent, /x1\.5/);
    t.key("Escape");
    assert.ok(t.tip().hidden, "Esc hides it");
    // Touch: the (i) button keeps it open; a second tap or a tap elsewhere closes it.
    const info = t.q('#test-catch .pk-info[data-arg="observe"]');
    assert.equal(info.getAttribute("aria-expanded"), "false");
    t.click(info);
    assert.ok(!t.tip().hidden && /Observe/.test(t.tip().textContent));
    assert.equal(t.q('#test-catch .pk-info[data-arg="observe"]').getAttribute("aria-expanded"), "true");
    t.fire(move, "pointerover");
    assert.ok(/Observe/.test(t.tip().textContent), "hovering another action does not replace a pinned note");
    t.click(t.q('#test-catch .pk-info[data-arg="observe"]'));
    assert.ok(t.tip().hidden, "a second tap closes it");
    t.click(t.q('#test-catch .pk-info[data-arg="befriend"]'));
    assert.ok(!t.tip().hidden);
    t.click(t.d.body);
    assert.ok(t.tip().hidden, "a tap elsewhere closes it");
    // A touch pointer over a button does not pop the note up (the tap would act at once).
    const ev = new t.w.Event("pointerover", { bubbles: true });
    ev.pointerType = "touch";
    t.q('#test-catch [data-note="befriend"]').dispatchEvent(ev);
    assert.ok(t.tip().hidden);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "catch scene: a closed action stays focusable, explains itself in its note and when pressed, and does nothing; with no balls the selector gives way to one line",
  opts,
  async () => {
    const t = await catchScene({ tiers: { poke: 1 } });
    const master = t.q('#test-catch [data-act="ball-pick"][data-arg="master"]');
    assert.equal(master.getAttribute("aria-disabled"), "true");
    assert.ok(!master.disabled, "not the disabled attribute: it can take focus and show its note");
    assert.match(t.ui.catchNotes["ball:master"].why, /no Master Balls left/i);
    t.click(master);
    assert.ok((t.toasts || []).some((m) => /no Master Balls left/i.test(m)), "pressing it says why");
    assert.equal(t.exp.enc.ball, "poke");
    assert.equal(t.q('#test-catch [data-note="calm"]').getAttribute("aria-disabled"), null, "an open action is not marked closed");
    const ko = t.q('#test-catch [data-act="ko-ask"]');
    assert.equal(ko.getAttribute("aria-disabled"), "true", "Knock out is closed while a ball is left and it is healthy");
    t.click(ko);
    assert.ok(!t.q("#test-catch .pk-confirm"));
    assert.deepEqual(t.errors, []);
    t.close();
    const e = await catchScene({ tiers: {} });
    assert.ok(!e.q("#test-catch .pk-balls") && !e.q('#test-catch [data-act="ball"]'), "no ball to pick or throw");
    assert.match(e.q("#test-catch .pk-card").textContent, /none left: Befriend and Knock out still work/);
    assert.equal(e.exp.enc.used.balls, 0);
    assert.deepEqual(e.errors, []);
    e.close();
  },
);

test(
  "catch scene: the ball selector shows every tier with its bonus and count, the bonus is an odds factor, a better ball is suggested when odds are Low",
  opts,
  async () => {
    const t = await catchScene({ tiers: { poke: 2, great: 2, ultra: 1 } });
    const G = t.G;
    const sel = () => t.qa("#test-catch .pk-ball").map((b) => [b.dataset.arg, b.getAttribute("aria-pressed"), b.textContent.replace(/\s+/g, " ").trim()]);
    const rows = sel();
    assert.deepEqual(rows.map((r) => r[0]), ["poke", "great", "ultra", "master"]);
    assert.ok(/Poké ×2/.test(rows[0][2]) && /Great ×2.*x1\.5/.test(rows[1][2]) && /Ultra ×1.*x2/.test(rows[2][2]) && /Master ×0.*never fails/.test(rows[3][2]));
    assert.equal(rows[0][1], "true", "the cheapest ball is chosen first");
    assert.ok(t.q('#test-catch [data-act="ball"]').textContent.includes("Poké Ball (2)"));
    // The odds list the ball bonus.
    t.click('#test-catch [data-act="ball-pick"][data-arg="great"]');
    assert.equal(t.exp.enc.ball, "great");
    assert.equal(sel()[1][1], "true");
    assert.ok(t.q('#test-catch [data-act="ball"]').textContent.includes("Great Ball (2)"));
    const factors = t.qa("#test-catch .pk-why li.pk-bonus").map((l) => l.textContent);
    assert.equal(factors.length, 1);
    assert.match(factors[0], /Great Ball: x1\.5/);
    assert.match(t.q("#test-catch .pk-conf").textContent, /Befriend \(no ball\)/);
    // Low odds: the scene suggests the better ball and a button takes it.
    t.exp.enc.trust = 0;
    t.exp.enc.ball = "poke";
    const sp = G.Park.Species.get(t.exp.enc.dex);
    sp.catchBase = 0.08;
    t.ui.mountCatch(t.box);
    const sug = t.q("#test-catch .pk-suggest");
    assert.ok(sug && /would lift the odds from Low/.test(sug.textContent));
    t.click(sug.querySelector("button"));
    assert.ok(["great", "ultra"].includes(t.exp.enc.ball), "the suggested ball is chosen");
    assert.ok(!t.q("#test-catch .pk-suggest") || t.exp.enc.ball !== "poke");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "catch scene: no balls → Knock out is the highlighted fallback, asks first, says there is no catch, then ends the scene with the reward",
  opts,
  async () => {
    const t = await catchScene({ tiers: { poke: 0 }, enc: { hp: 1 } });
    const exp = t.exp;
    const ko = t.q('#test-catch [data-act="ko-ask"]');
    assert.ok(ko && ko.classList.contains("pk-hl"), "highlighted when out of balls");
    assert.match(t.q("#pk-guide").textContent, /No balls left/);
    assert.match(t.q("#pk-guide").textContent, /Knock out/);
    t.click(ko);
    const ask = t.q("#test-catch .pk-confirm");
    assert.ok(ask, "a confirm step");
    assert.match(ask.textContent, /You will not catch it/);
    assert.match(ask.textContent, /\+3 research/);
    assert.equal(exp.enc.over, null, "nothing happened yet");
    assert.equal(t.d.activeElement.dataset.act, "ko-do", "the focus moves to the confirm button");
    t.click('#test-catch [data-act="ko-cancel"]');
    assert.ok(!t.q("#test-catch .pk-confirm") && exp.enc.over === null, "Not now changes nothing");
    t.click('#test-catch [data-act="ko-ask"]');
    t.click('#test-catch [data-act="ko-do"]');
    for (let i = 0; i < 40 && !t.q("#test-catch .pk-ko-got"); i++) await wait(50);
    assert.equal(exp.enc.over, "knocked");
    const over = t.q("#test-catch .pk-card").textContent;
    assert.match(over, /Knocked out/);
    assert.match(over, /no catch/i);
    assert.match(over, /\+3 research/);
    assert.ok(t.q('#test-catch [data-act="continue"]'));
    assert.equal(t.exp.caught, null);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "catch scene: Knock out is closed while balls remain and the wild one is healthy, and its note says when it opens",
  opts,
  async () => {
    const t = await catchScene({ tiers: { poke: 2 } });
    const ko = t.q('#test-catch [data-act="ko-ask"]');
    assert.equal(ko.getAttribute("aria-disabled"), "true");
    assert.ok(!ko.classList.contains("pk-hl"));
    assert.match(t.ui.catchNotes.ko.why, /25% or less/);
    t.click(ko);
    assert.ok(!t.q("#test-catch .pk-confirm"));
    t.exp.enc.hp = 2;
    t.ui.mountCatch(t.box);
    assert.equal(t.q('#test-catch [data-act="ko-ask"]').getAttribute("aria-disabled"), null, "open at 25% or less");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "catch scene CSS: 44px touch targets for the (i) and ball buttons, the readable font in tooltips, guidance and help",
  opts,
  () => {
    const css = fs.readFileSync(path.join(root, "css/park.css"), "utf8");
    assert.match(css, /@media \(pointer: coarse\), \(max-width: 640px\) \{\s*\.pk-info \{\s*width: 44px;\s*height: 44px;/);
    assert.match(css, /\.pk-ball,\s*\.pk-step \.btn,\s*#pkx-catch \.pk-head \.btn \{\s*min-height: 44px;/);
    for (const sel of [".pk-tip", ".pk-guide", ".pk-confirm,\\s*\\.pk-help"]) assert.match(css, new RegExp(sel + "\\s*\\{[^}]*font-family: var\\(--font-body\\)"), sel);
    assert.match(css, /\.pk-tip \{[^}]*z-index: 70/, "above the toast");
    assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.btn\.pk-hl \{\s*animation: none/);
  },
);

test(
  "balls in the park UI: pack steppers in Expedition (total cap, per tier), tier counts in Account, Great Ball crafting in the Workshop",
  opts,
  async () => {
    const t = await bootClean();
    t.G.UI.toast = (m) => (t.toasts = (t.toasts || []).concat(String(m)));
    const p = t.park();
    p.balls = { poke: 6, great: 4, ultra: 1, master: 0 };
    p.team = [p.residents[0].id, p.residents.find((r) => r.dex === 16).id, p.residents.find((r) => r.dex === 25).id];
    t.click('#park-bar [data-arg="expedition"]');
    const rows = () => t.qa(".pk-dialog .pk-packrow").map((r) => r.textContent.replace(/\s+/g, " ").trim());
    assert.equal(rows().length, 4 + 3, "four ball tiers and three supplies");
    assert.match(t.q(".pk-dialog").textContent, /Pack\s*8\/8 balls/, "the default pack: 6 Poké Balls, then 2 Great");
    // The default fills the total: 6 Poké + 2 Great = 8; more cannot be added.
    assert.ok(t.q('[data-act="pack"][data-arg="ultra:1"]').disabled, "the total cap is reached");
    t.click('[data-act="pack"][data-arg="poke:-1"]');
    t.click('[data-act="pack"][data-arg="poke:-1"]');
    t.click('[data-act="pack"][data-arg="ultra:1"]');
    t.click('[data-act="pack"][data-arg="great:1"]');
    const want = t.G.Park.Balls.cleanPack({ poke: 4, great: 3, ultra: 1, master: 0 }, p.balls);
    assert.match(rows()[0], /4/);
    assert.match(rows()[1], /3/);
    assert.match(t.q(".pk-dialog").textContent, /8\/8/);
    assert.deepEqual(Object.values(want), [4, 3, 1, 0]);
    assert.ok(t.q('[data-act="pack"][data-arg="master:1"]').disabled, "no Master Ball in the park");
    // Account: every tier.
    t.ui.close();
    t.click('#park-bar .pk-stats');
    assert.match(t.q(".pk-dialog").textContent, /6 Poké · .* 4 Great · .* 1 Ultra · .* 0 Master/);
    t.ui.close();
    // Workshop: Great Balls are crafted behind a rank.
    p.coins = 500;
    p.rp = 50;
    p.berries = 50;
    p.rep = 0;
    t.ui.open("workshop");
    const btn = (tier) => t.q(`.pk-dialog [data-act="craft-ball"][data-arg="${tier}"]`);
    assert.ok(btn("great").disabled && /rank 2/.test(btn("great").textContent), "rank-gated");
    p.rep = 25;
    t.ui.open("workshop");
    assert.ok(!btn("great").disabled && !btn("ultra").disabled && btn("master").disabled);
    assert.match(btn("master").textContent, /rank 5/);
    const g = t.G.Park.Balls.recipe("great");
    t.click(btn("great"));
    assert.equal(p.balls.great, 4 + g.gives);
    assert.equal(p.coins, 500 - g.coins);
    assert.ok((t.toasts || []).some((m) => /Crafted: 2 Great Balls/.test(m)));
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "the Park popup has a Next up card (expedition, visitor request): each line has its button, and Hide tips is saved and silences it",
  opts,
  async () => {
    const t = await bootClean();
    t.ui.open("park");
    const card = () => t.q('.pk-pop:not(.under) [data-card="next"]');
    assert.ok(card(), "a new game has a Next up card");
    assert.deepEqual(
      t.qa('.pk-pop:not(.under) [data-card="next"] [data-hint]').map((li) => li.dataset.hint),
      ["expedition", "request"],
    );
    assert.match(card().textContent, /Launch your first expedition/);
    assert.match(card().textContent, /Welcome Center/);
    t.click('.pk-pop:not(.under) [data-hint="request"] button');
    assert.deepEqual(ids(t), ["requests"], "the line's button opens the popup that deals with it");
    t.ui.closeAll();
    t.ui.open("park");
    t.click('.pk-pop:not(.under) [data-act="hints-off"]');
    assert.equal(t.park().flags.hints_off, 1, "the choice is in the save");
    assert.equal(card(), null, "the card is gone");
    t.ui.closeAll();
    t.ui.open("park");
    assert.equal(card(), null, "and stays gone");
    assert.ok(t.q('.pk-pop:not(.under) .pk-goals'), "the First steps list is a different card and stays");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "a done step leaves the card: with the first expedition and a claimed request there is no Next up card at all",
  opts,
  async () => {
    const t = await bootClean();
    const p = t.park();
    p.flags.first_expedition = 1;
    p.stats.requests = 1;
    p.trainer = { name: "Ash" };
    t.ui.open("park");
    assert.equal(t.q('.pk-pop:not(.under) [data-card="next"]'), null);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "the Account popup says how the Survivor loop works in one sentence",
  opts,
  async () => {
    const t = await bootClean();
    t.ui.open("status");
    const how = t.q('.pk-pop:not(.under) [data-link-how]');
    assert.ok(how, "the PokéSurvivor card of the Account popup carries the sentence");
    assert.match(how.textContent, /How it works: finish a PokéSurvivor run of 2 minutes or more while signed in/);
    assert.match(how.textContent, /supplies arrive here by themselves/);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "polish: the starter's profile closing points to the Park popup once (a toast), and never again",
  opts,
  async () => {
    const t = await boot();
    assert.deepEqual(ids(t), ["profile"]);
    assert.doesNotMatch((t.q(".toast") || { textContent: "" }).textContent, /Open Park/, "nothing is said while the profile is open");
    t.key("Escape");
    assert.deepEqual(ids(t), []);
    assert.match(t.q(".toast").textContent, /Open Park to see what to do next/);
    t.q(".toast").textContent = "";
    t.ui.open("park");
    t.ui.closeAll();
    assert.equal(t.q(".toast").textContent, "", "the nudge is a one-time thing");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "polish: the Account popup says research is spent in the Research Lab (rank 3, 240 coins); the Expedition popup says press I for the Pocket",
  opts,
  async () => {
    const t = await bootClean();
    t.ui.open("status");
    assert.match(t.q('.pk-pop:not(.under) [data-research-note]').textContent, /Research is spent in the Research Lab \(rank 3, 240 coins\)/);
    t.ui.closeAll();
    t.ui.open("expedition");
    const note = t.q('.pk-pop:not(.under) [data-pocket-note]');
    assert.ok(note, "the pack section carries the Pocket line");
    assert.match(note.textContent, /press I \(or tap the Pocket button\)/);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "polish: First steps folds under Next up (a closed details with its count), and is a plain card again when Next up is hidden",
  opts,
  async () => {
    const t = await bootClean();
    t.ui.open("park");
    const fold = t.q('.pk-pop:not(.under) details[data-card="steps"]');
    assert.ok(fold, "folded under Next up");
    assert.equal(fold.open, false);
    assert.match(fold.querySelector("summary").textContent, /First steps\s*\d\/5/);
    assert.ok(fold.querySelector(".pk-goals"), "the list is inside");
    assert.ok(t.q('.pk-pop:not(.under) [data-card="next"]'));
    t.click('.pk-pop:not(.under) [data-act="hints-off"]');
    assert.equal(t.q('.pk-pop:not(.under) details[data-card="steps"]'), null);
    assert.ok(t.q(".pk-pop:not(.under) .pk-goals"), "without Next up the First steps card is open and plain");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "first catch: a three-step guide sits above 'What to do', ticks follow the scene, Skip the guide is saved, and the next encounter has none",
  opts,
  async () => {
    const t = await catchScene({});
    const coach = () => t.q('#test-catch [data-coach="catch"]');
    assert.ok(coach(), "the first scene of a save has the guide");
    assert.deepEqual(t.qa('#test-catch [data-coach="catch"] li').map((li) => li.dataset.step), ["observe", "trust", "throw"]);
    assert.ok(coach().querySelector('li[data-step="observe"].done'), "the team has a Scout: its reactions are known, the first step is ticked");
    assert.ok(coach().querySelector('li[data-step="trust"].now'), "the first undone step is the current one");
    assert.match(coach().textContent, /Observe/);
    assert.ok(t.q("#test-catch #pk-guide"), "the live 'What to do' line is still there");
    t.click('#test-catch [data-act="coach-off"]');
    assert.equal(t.park().flags.catch_guide_done, 1, "skipping is saved");
    assert.equal(coach(), null, "the guide is gone");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "first research buy: the Research popup starts with four steps until a first node is bought; Next up explains where the research goes before rank 3",
  opts,
  async () => {
    const t = await bootClean();
    const p = t.park();
    t.ui.open("research");
    const card = () => t.q('.pk-pop:not(.under) [data-card="first-upgrade"]');
    assert.ok(card(), "the first upgrade card is on top");
    assert.deepEqual(t.qa('.pk-pop:not(.under) [data-card="first-upgrade"] li').map((li) => li.dataset.step), ["rank", "lab", "rp", "buy"]);
    assert.ok(card().querySelector('li[data-step="rank"].now'));
    t.ui.closeAll();
    // later in the game: rank 3, a Lab, 60 research
    p.rep = 25;
    p.rp = 60;
    p.parks[0].buildings.push("research_lab");
    p.parks[0].lab = 1;
    t.ui.open("research");
    assert.ok(card().querySelector('li[data-step="rank"].done') && card().querySelector('li[data-step="lab"].done') && card().querySelector('li[data-step="rp"].done'));
    assert.ok(card().querySelector('li[data-step="buy"].now'), "only the purchase is left");
    // a first node bought: the card goes
    p.research.bought.hab_space = 1;
    t.ui.closeAll();
    t.ui.open("research");
    assert.equal(card(), null);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "world projects: a locked line before rank 5; at rank 5 three projects with stages, and Fund asks twice before it pays",
  opts,
  async () => {
    const t = await bootClean();
    const p = t.park();
    t.ui.open("status");
    assert.match(t.q('.pk-pop:not(.under) [data-projects-locked]').textContent, /open at reputation rank 5/);
    t.ui.closeAll();
    p.rep = 70;
    p.coins = 20000;
    p.rp = 1000;
    t.ui.open("status");
    assert.deepEqual(t.qa('.pk-pop:not(.under) [data-project]').map((li) => li.dataset.project), ["observatory", "archive", "garden"]);
    const btn = () => t.q('.pk-pop:not(.under) [data-project="observatory"] [data-act="project-fund"]');
    assert.match(btn().textContent, /Fund stage 1 \(2,500 coins, 120 research\)/);
    t.click(btn());
    assert.equal(p.coins, 20000, "the first press only asks");
    assert.match(btn().textContent, /Press again to pay/);
    t.click(btn());
    assert.equal(p.coins, 17500, "the second press pays the stage");
    assert.equal(t.G.Park.Projects.stageOf(p, "observatory"), 1);
    assert.match(btn().textContent, /Fund stage 2 \(4,000 coins, 200 research\)/);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "rare lead: nothing before rank 3, a teaser at rank 3, a switch at rank 4 that changes the Start button and says what finding the lead pays",
  opts,
  async () => {
    const t = await bootClean();
    const p = t.park();
    t.ui.open("expedition");
    assert.equal(t.q('.pk-pop:not(.under) [data-lead-teaser]'), null);
    assert.equal(t.q('.pk-pop:not(.under) [data-act="lead-toggle"]'), null);
    t.ui.closeAll();
    p.rep = 25; // rank 3
    t.ui.open("expedition");
    assert.match(t.q('.pk-pop:not(.under) [data-lead-teaser]').textContent, /rank 4 a team can follow a rare lead/);
    assert.equal(t.q('.pk-pop:not(.under) [data-act="lead-toggle"]'), null);
    t.ui.closeAll();
    p.rep = 45; // rank 4
    p.team = p.residents.filter((r) => r.park === p.parks[0].id).slice(0, 3).map((r) => r.id); // a team of three: Start is on
    t.ui.open("expedition");
    const tog = () => t.q('.pk-pop:not(.under) [data-act="lead-toggle"]');
    assert.ok(tog());
    assert.equal(tog().getAttribute("aria-pressed"), "false");
    assert.match(t.q('.pk-pop:not(.under) [data-act="depart"]').textContent, /^Start expedition from/);
    assert.match(t.q('.pk-pop:not(.under) [data-lead-note]').textContent, /Finding it pays 6 research and 0\.5 reputation \(2 more today\)/);
    t.click(tog());
    assert.equal(tog().getAttribute("aria-pressed"), "true");
    assert.match(t.q('.pk-pop:not(.under) [data-act="depart"]').textContent, /^Start rare lead trip from/);
    t.click(tog());
    assert.match(t.q('.pk-pop:not(.under) [data-act="depart"]').textContent, /^Start expedition from/);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "Training Yard: the profile shows the role mastery (tier, what it gives, how far the next one is), and the Land card has the level and its upgrade",
  opts,
  async () => {
    const t = await bootClean();
    const p = t.park(),
      pk = p.parks[0],
      F = t.G.Park.Facilities;
    p.rep = 999;
    p.coins = 5000;
    p.rp = 500;
    pk.size = 7;
    t.G.Park.Habitats.build(p, pk, "training_yard");
    const r = p.residents[0];
    r.cnt["practice:" + r.role.toLowerCase()] = 8;
    t.ui.open("profile", r.id);
    const m = t.q('.pk-pop:not(.under) [data-mastery]');
    assert.ok(m, "the profile has the mastery line");
    assert.equal(m.dataset.tier, "2");
    assert.match(m.textContent, /Skilled/);
    assert.match(m.textContent, /ability cooldowns 6% shorter on a walk, park job \+10%/);
    assert.match(m.textContent, /12 more sessions as a .* to Master/);
    t.ui.closeAll();
    t.ui.open("land");
    const card = () => t.q('.pk-pop:not(.under) [data-yard-upgrade]');
    assert.ok(card(), "the Land card has the Yard's level");
    assert.match(card().textContent, /level 1\/3/);
    const coins = p.coins;
    t.click('.pk-pop:not(.under) [data-act="yard-upgrade"]');
    assert.equal(F.yardLevel(pk), 2, "the upgrade is bought from the card");
    assert.equal(coins - p.coins, 240);
    assert.match(card().textContent, /level 2\/3/);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "park goals: a card in the Park popup lists today's and this week's goals with bars; a done goal raises the bar's alert, and Claim pays it once",
  opts,
  async () => {
    const t = await bootClean();
    const p = t.park(),
      Go = t.G.Park.Goals;
    t.ui.open("park");
    const card = () => t.q('.pk-pop:not(.under) [data-card="goals"]');
    assert.ok(card(), "the card is there from the first look");
    assert.equal(t.qa('.pk-pop:not(.under) [data-card="goals"] [data-goal^="daily:"]').length, 3);
    assert.equal(t.qa('.pk-pop:not(.under) [data-card="goals"] [data-goal^="weekly:"]').length, 2);
    assert.ok(card().querySelector('[role="progressbar"]'));
    assert.equal(card().querySelector('[data-act="goal-claim"]'), null, "nothing to claim yet");
    t.ui.closeAll();
    assert.ok(!alerts(t).includes("goals"));
    const g = Go.view(p).daily[0];
    Go.note(p, g.kind, g.need);
    t.ui.render ? t.ui.render() : null;
    t.ui.open("park");
    const btn = t.q(`.pk-pop:not(.under) [data-card="goals"] [data-goal="daily:${g.id}"] [data-act="goal-claim"]`);
    assert.ok(btn, "a done goal has its Claim button");
    const coins = p.coins;
    t.click(btn);
    const def = t.G.Park.GoalsConfig.DAILY.find((d) => d.id === g.id);
    assert.equal(p.coins - coins, def.reward.coins, "paid the table's coins");
    assert.ok(t.q(`.pk-pop:not(.under) [data-goal="daily:${g.id}"].claimed`), "and marked claimed");
    assert.equal(t.q(`.pk-pop:not(.under) [data-goal="daily:${g.id}"] [data-act="goal-claim"]`), null);
    t.click(`.pk-pop:not(.under) [data-card="goals"]`); // (a click on the card changes nothing)
    assert.equal(p.coins - coins, def.reward.coins, "once");
    assert.deepEqual(t.errors, []);
    t.close();
  },
);

test(
  "calendar events: an open event shows on the card with its end date; the web clock (not the device date) opens it",
  opts,
  async () => {
    const t = await bootClean();
    const p = t.park(),
      Ck = t.G.Park.Clock;
    t.ui.open("park");
    assert.equal(t.qa('.pk-pop:not(.under) [data-card="goals"] [data-goal^="event:"]').length, 0, "no event on an ordinary day");
    t.ui.closeAll();
    Ck.setSkew(Date.UTC(2027, 2, 22, 12) - Date.now()); // the server says it is 22 March
    t.ui.open("park");
    const ev = t.q('.pk-pop:not(.under) [data-card="goals"] [data-goal="event:spring_eggs"]');
    assert.ok(ev, "the spring egg festival is open");
    assert.match(t.q('.pk-pop:not(.under) [data-card="goals"]').textContent, /Event until Mar 27/);
    assert.match(ev.textContent, /Spring egg festival/);
    Ck.setSkew(0);
    assert.equal(p.goals.events.spring_eggs.y, 2027);
    assert.deepEqual(t.errors, []);
    t.close();
  },
);
