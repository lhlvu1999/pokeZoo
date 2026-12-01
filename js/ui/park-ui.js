/* ============ park-ui.js — Pokemon Park: the page's screens ============
 * Sign-in, starter choice, the park scene (canvas) and the management UI (design doc, section 10.4):
 *   THE BAR      a slim bar under the scene, the launcher: one button per popup (Park, Residents, Expedition, Evolve,
 *                Pokédex, Bag) and Edit, alert badges and the key stats (Account popup). The scene takes the whole screen
 *                above it and stays alive.
 *   THE POPUPS   every section is its own popup (see POPUPS): a centered dialog, a bottom sheet on phones, over a
 *                dimmed backdrop. Sub-flows stack on top of the popup they came from. Clicking outside closes the
 *                top popup (per-popup `dismissOutside`), as do Esc and the close button.
 * An expedition is the real-time walk of js/explore/, run by js/park/explore-host.js on a full-screen canvas
 * (the park scene is freed while it is on screen, every popup closes and the bar is hidden). This file gives the
 * host its hooks: the catch scene over the map (peaceful or battle, js/park/catch.js), the report (a popup), and
 * the way the park scene comes back.
 *
 * The player can run several parks (design doc, "Multiple parks"). The Park popup is their one home: its chips pick the
 * ACTIVE park in place (its map, residents, limits and expedition region are what every popup shows; the scene of the
 * previous park is freed on every switch, showPark) and "+ New park" opens the unlock flow on top of it. The Storage
 * (js/ui/park-store-ui.js) and the Bag (js/ui/park-bag-ui.js) are popups of their own.
 *
 * It only DRAWS and routes clicks: every rule lives in js/park/* and works on the park
 * object stored in G.DB.save.park. After each action the park is committed (local save
 * immediately, cloud on the Save button, as everywhere else) and the live popup re-renders.
 * The scene has a camera (js/park/view.js): drag to pan, wheel or pinch to zoom, the Fit button and the keys (arrows, + - 0) move it
 * and every pointer-to-tile conversion (picking residents, the edit mode, the expansion preview) goes through that one view.
 * The Land popup sells the EXPANSION of the park (size-config.js): its Preview button shows the new strip of land on the map
 * with Confirm and Cancel in a slim bar; only Confirm buys.
 * Reuses the shared kit: G.UI (toast, animated sprite canvases), G.Icons, G.Camera, G.DB.
 */
G.ParkUI = (() => {
  const P = G.Park,
    S = P.Species,
    H = P.Habitats,
    X = P.Expedition,
    Host = P.ExploreHost,
    C = P.Catch,
    E = P.Economy,
    R = P.Residents,
    M = P.Map,
    B = P.Biomes,
    Ev = P.Evolution,
    St = P.Storage,
    Bg = P.Bag,
    EvUI = G.ParkEvoUI,
    DexUI = G.ParkDexUI,
    StoreUI = G.ParkStoreUI,
    BagUI = G.ParkBagUI,
    NurseryUI = G.ParkNurseryUI, // the Nursery, eggs, the pair-up flow and the hatch scene (js/ui/park-nursery-ui.js)
    ShinyUI = G.ParkShinyUI, // the Shiny Sign card and the shiny lines of the report (js/ui/park-shiny-ui.js)
    LinkUI = G.ParkLinkUI, // the Survivor link: supplies, companions, partner toasts (js/ui/park-link-ui.js)
    RequestsUI = G.ParkRequestsUI, // the visitor board: the Visitors card, its popup and the alert (js/ui/park-requests-ui.js)
    LegendsUI = G.ParkLegendsUI, // the legend trails: the Legends popup, the trust scene, the cards and the alert (js/ui/park-legends-ui.js)
    BondUI = G.ParkBondUI, // the favourite partner, the speech bubbles and the bond moments (js/ui/park-bond-ui.js)
    ResearchUI = G.ParkResearchUI, // the Research Lab and the research tree: its cards, the tree popup, its confirm step and the alert (js/ui/park-research-ui.js)
    EventsUI = G.ParkEventsUI, // specialist staff, seasons and conservation spotlights (js/ui/park-events-ui.js)
    GoalsUI = G.ParkGoalsUI, // the park goals and the calendar events (js/ui/park-goals-ui.js)
    ProjectsUI = G.ParkProjectsUI, // the prestige projects of rank 5 (js/ui/park-projects-ui.js)
    MsUI = G.ParkMilestonesUI, // the evolution milestones of a profile: candy, spin, towers, shell, showcase (js/ui/park-milestones-ui.js)
    FacUI = G.ParkFacilitiesUI, // the Training Yard block, the Workshop card and the notes of the last four buildings (js/ui/park-facilities-ui.js)
    TrainerUI = G.ParkTrainerUI, // the trainer card, the park snapshot and the Trainer book (js/ui/park-trainer-ui.js)
    Edit = G.ParkEditUI;
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  // Sound (js/park/audio.js, optional and never throwing): `snd` plays an effect by name; a message during a press tells the director
  // the press may have been refused (an error chime, not the usual one).
  const snd = (name, data) => P.Audio && P.Audio.onEvent(name, data);
  const toast = (m, ms) => {
    if (P.Audio) P.Audio.actToast();
    return G.UI.toast(m, ms);
  };
  // Pictures: the park's hand-made art when it was delivered, else the code-drawn icon (js/park/art-ui.js). `ico` takes the
  // old code-drawn names too, so every call keeps working; `label` is the alt text of an icon that carries meaning.
  const AUI = P.ArtUI;
  const ico = (n, s = 16, label, fb) =>
    AUI ? AUI.ico(n, s, label, fb) : G.Icons.html(n, s);
  const emb = (b, s = 16, label) =>
    AUI ? AUI.emblem(b, s, label) : G.Icons.html(b.icon, s); // a biome's medal
  const itm = (id, s = 20, label) =>
    AUI ? AUI.item(id, s, label) : G.Icons.html("star", s); // an item or a ball tier
  const roleIco = (role, s = 14) =>
    (AUI ? AUI.ico(AUI.role(role), s) : "") + " "; // role chips: nothing without the art
  const persIco = (pers, s = 14) =>
    (AUI ? AUI.ico(AUI.pers(pers), s) : "") + " ";

  let p = null; // the park game (G.DB.save.park)
  let lastReport = null; // the last expedition report { title, html }, kept (in Expedition) until dismissed
  let readyCount = 0; // residents that could evolve now (badge of the Evolve launcher and the bar)
  let busy = false; // an encounter animation is playing: ignore clicks, do not reload
  let encDone = null; // the host's callback when the player leaves the catch scene
  let actorId = 0; // team member chosen for the next battle move
  let encMsg = ""; // last line of the encounter, shown on top of its card
  let loginMode = "login";
  let unlockPick = ""; // biome chosen in the "open a new park" popup
  let unlockName = ""; // the park name typed there (kept while the biome choice redraws)
  let relAck = false; // the extra box of releasing the last Pokémon of all is ticked
  let relShinyAck = false; // the extra box of releasing a shiny is ticked
  let workshopPick = ""; // the item the Bag sent the player to the Workshop to craft (its button is marked and focused)
  let supplyWant = null; // the extra medicine, bait and tools chosen for the next trip ({ kind: n }), null = none
  let storeErr = ""; // why the last try to send a stored Pokémon to a park failed, shown in that popup
  let sceneId = ""; // park shown in the canvas
  const view = P.View.create(); // the camera of the scene (pan and zoom); a park keeps its own for the session:
  const viewKept = {}; // park id -> view state
  let preview = null; // { parkId, saved, rect, plan } while the new land of an expansion is shown, before Confirm or Cancel
  const arrivals = new Set(); // residents that just moved or were placed: they walk in through the gate
  const sp = {}; // animated sprites of the encounter by key ('foe', 'ally-<id>')
  let cv,
    ctx,
    dpr = 1,
    w = 0,
    h = 0,
    started = false;

  // ---------------- small view helpers ----------------

  /** Level class of a 0..100 value for bars and badges. */
  const lvl = (v) => (v < 35 ? "lo" : v < 60 ? "mid" : "hi");
  function bar(label, pct, text, cls) {
    pct = Math.max(0, Math.min(100, pct));
    return `<div class="pk-bar"><span>${label}</span><div class="bar"><i class="${cls || lvl(pct)}" style="width:${pct}%"></i></div><b>${text}</b></div>`;
  }
  /** Placeholder for an animated sprite; hydrate() turns it into a live canvas. */
  const spr = (dex, size, o = {}) =>
    `<canvas width="${size}" height="${o.h || size}" data-dex="${dex}" data-scale="${o.scale || 2}" data-dir="${o.dir || 0}"${o.key ? ` data-key="${o.key}"` : ""}${o.shiny ? ' data-shiny="1"' : ""}></canvas>`;
  /** A resident's sprite: the shiny sheets when its `shiny` flag is set (a shiny caught or hatched in a park, or a companion of a species Survivor owns shiny; cosmetic only). */
  const sprR = (r, size, o = {}) => spr(r.dex, size, { ...o, shiny: !!r.shiny });
  /** The shiny star of a Pokémon that IS shiny ('' otherwise): a small gold star with the word for screen readers. Cosmetic only. */
  const shinyBadge = (r, size = 14) =>
    r && r.shiny ? ` <span class="pk-shiny" title="Shiny" role="img" aria-label="Shiny">${ico("shiny", size)}</span>` : "";
  /** "Shiny" as a chip (profiles, reports): the word and the star. */
  const shinyChip = (r) => (r && r.shiny ? ` <span class="pk-chip shiny">${ico("shiny", 12)} Shiny</span>` : "");
  /** The catch scene's backdrop (scenes/<biome>.png) when it was delivered; until then the code-drawn one (art-ui.js sceneFallback). */
  function paintScenes(root) {
    root.querySelectorAll("[data-scene]:not(.art), [data-scene].fallback").forEach((el) => {
      const u = AUI && AUI.sceneUrl(el.dataset.scene);
      if (u) {
        el.style.backgroundImage = `url("${u}")`;
        el.classList.remove("fallback");
        el.classList.add("art");
      } else if (AUI && AUI.sceneFallback && !el.classList.contains("fallback")) {
        // No delivered backdrop: the code-drawn one (a gradient, the silhouette of the distance and a ground strip)
        const f = AUI.sceneFallback(el.dataset.scene);
        if (f) {
          el.style.backgroundImage = f;
          el.classList.add("art", "fallback");
        }
      }
    });
  }
  function hydrate(root) {
    root.querySelectorAll("canvas[data-dex]").forEach((c) => {
      const s = G.UI.sprite(c, +c.dataset.dex, {
        scale: +c.dataset.scale,
        dir: +c.dataset.dir,
        shiny: c.dataset.shiny === "1",
      });
      if (c.dataset.key) sp[c.dataset.key] = s;
      if (c.dataset.shiny === "1") c.classList.add("pk-spark"); // a soft golden glow (CSS; still for calm / reduced motion)
    });
    paintScenes(root);
    DexUI.paintStills(root); // the Pokédex's still sprites and silhouettes
    Edit.paintThumbs(root); // the sprites of the shop's cards
  }
  const pips = (r, n = 5, stamina = r.stamina) => {
    const on = Math.round((stamina / P.MAX_STAMINA) * n);
    return `<div class="pk-pips">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? (on <= 1 ? "low" : "on") : ""}"></i>`).join("")}</div>`;
  };
  const name = (r) => esc(P.nameOf(r));
  /** The park the player is looking at. */
  const cur = () => P.currentPark(p);
  const parkName = (id) => esc((P.parkOf(p, id) || { name: "?" }).name);
  const here = () => P.residentsIn(p, cur().id);
  const fmt = (n) => (Math.round(n * 100) / 100).toString();
  /** "2 coins + 0.5 berries" for a cost; a free one reads "free". */
  const costText = (c) =>
    [
      c.coins ? `${fmt(c.coins)} ${c.coins === 1 ? "coin" : "coins"}` : "",
      c.berries
        ? `${fmt(c.berries)} ${c.berries === 1 ? "berry" : "berries"}`
        : "",
    ]
      .filter(Boolean)
      .join(" + ") || "free";
  /** "Wild: 77 species, such as Pidgey, Rattata, Spearow..." for the biome's pools (wild.js); what shows depends on rank, weather and time. */
  const wildLine = (biomeId) => {
    const w = P.Wild.summary(biomeId);
    return w.total
      ? `Wild: ${w.total} species, such as ${w.names.join(", ")}. Rarer ones need a higher rank, some a weather or the time of day.`
      : "";
  };
  /** " · Night" / " · Dusk" for a trip that left in the evening (the walk looks that way: F-TOD); nothing by day or indoors. */
  const todWord = (exp) => {
    const td = exp.wild && P.Wild.todOf(exp.wild.hour, P.parkOf(p, exp.park).biome);
    return td === "night" ? " · Night" : td === "dusk" ? " · Dusk" : "";
  };
  const away = (r) => !!(p.expedition && p.expedition.team.includes(r.id));
  const onTeam = (r) => p.team.includes(r.id);
  const tired = (r) => r.stamina < X.MIN_STAMINA;

  // ---------------- "evolution ready" ----------------

  let readyKnown = null; // residents that could evolve at the last look (null before the first one)
  /** Tells the scene which residents wear the badge, counts them for the tabs and announces new ones once. */
  function refreshReady() {
    const list = Ev.readyList(p);
    const ids = new Set(list.map((x) => x.r.id));
    R.setReady(ids);
    readyCount = ids.size;
    if (readyKnown) {
      const fresh = list.filter((x) => !readyKnown.has(x.r.id));
      if (fresh.length)
        toast(
          fresh.length === 1
            ? `${P.nameOf(fresh[0].r)} can evolve! It is up to you.`
            : `${fresh.length} Pokémon can evolve! It is up to you.`,
          4000,
        );
    }
    readyKnown = ids;
  }

  // ---------------- small view helpers shared by the bar and the popups ----------------

  /** One cell of a summary strip. */
  const stat = (k, v) =>
    `<div class="pk-stat"><span class="pk-stat-k">${k}</span><b class="pk-stat-v">${v}</b></div>`;
  const strip = (...cells) => `<div class="pk-strip">${cells.join("")}</div>`;
  /** A plain button that goes back to the popup this one was reached from (replacing the current one). */
  const backLink = (id, label) =>
    `<div class="pk-actions pk-back"><button type="button" class="btn small ghost" data-act="goto" data-arg="${id}">‹ ${label}</button></div>`;

  /** A selector for a control that survives a redraw: what gets the focus back afterwards. */
  function focusKey(el) {
    if (!el || !el.hasAttribute) return "";
    if (el.id) return `[id="${el.id}"]`;
    const attrs = ["data-act", "data-id", "data-arg"]
      .filter((n) => el.hasAttribute(n))
      .map((n) => `[${n}="${el.getAttribute(n)}"]`);
    return attrs.length ? el.tagName.toLowerCase() + attrs.join("") : "";
  }
  /** Sets the html of `el` only when it changed, and keeps the focus on the same control across the redraw. */
  function put(el, html) {
    if (el._html === html) return false;
    const key = el.contains(document.activeElement)
      ? focusKey(document.activeElement)
      : "";
    // A text field marked data-keep keeps what the player typed (and the caret) when the popup around it is redrawn.
    const typed = [...el.querySelectorAll("input[data-keep][id], textarea[data-keep][id]")].map((i) => [i.id, i.value, i.selectionStart, i.selectionEnd]);
    el.innerHTML = html;
    el._html = html;
    for (const [id, v, a, b] of typed) {
      const n = el.querySelector(`[id="${id}"]`);
      if (!n || n.value === v) continue;
      n.value = v;
      if (a != null && n === document.activeElement) n.setSelectionRange(a, b);
    }
    const again = key && el.querySelector(key);
    if (again) {
      again.focus({ preventScroll: true });
      const t = typed.find((x) => x[0] === again.id);
      if (t && t[2] != null) again.setSelectionRange(t[2], t[3]);
    }
    return true;
  }
  const focusIn = (sel, root = document) => {
    const el = root.querySelector(sel);
    if (el) el.focus({ preventScroll: true });
    return !!el;
  };

  // ---------------- the minimal bar ----------------

  /** The launchers of the bar: each one opens ONLY its own popup. */
  const LAUNCHERS = [
    { id: "park", label: "Park", icon: "park" },
    { id: "residents", label: "Residents", icon: "residents" },
    { id: "expedition", label: "Expedition", icon: "expedition" },
    { id: "evolve", label: "Evolve", icon: "evolve" },
    { id: "pokedex", label: "Pokédex", icon: "pokedex" },
    { id: "bag", label: "Bag", icon: "bag" },
    { id: "edit", label: "Edit", icon: "edit", act: "edit-toggle" }, // not a popup: it toggles the edit mode (js/ui/park-edit-ui.js)
  ];

  /**
   * What a park has for the player to do: upkeep short, and newcomers that left from it and wait for a home. The chip of
   * that park in the Park popup shows a dot for it; the Park launcher counts the OTHER parks that have one.
   * → { upkeep: bool, waiting: n, any: bool }
   */
  function parkAlert(pk) {
    const waiting = p.pending.filter((w) => w.park === pk.id).length;
    const eggs = NurseryUI.readyEggs(p, pk).length; // eggs ready to hatch in its Nursery
    const req = RequestsUI.ready(p, pk); // visitor requests that are done and wait to be claimed
    const leg = LegendsUI.answersIn(p, pk); // a guardian of this park's biome that waits to be answered
    return {
      upkeep: !!pk.upkeep.short,
      waiting,
      eggs,
      req,
      leg,
      any: !!pk.upkeep.short || waiting > 0 || eggs > 0 || req > 0 || leg > 0,
    };
  }
  /** The parks other than the one on screen that need attention. */
  const otherAlerts = () =>
    p.parks.filter((x) => x.id !== cur().id && parkAlert(x).any);

  /** What needs the player's attention, each with the popup that deals with it. */
  function alertList() {
    const out = [];
    if (readyCount)
      out.push({
        id: "evolve",
        icon: "evolve",
        n: readyCount,
        text: "evolution ready",
        tip: `${readyCount === 1 ? "A Pokémon" : readyCount + " Pokémon"} can evolve now`,
      });
    const egg = NurseryUI.alertEntry(p);
    if (egg) out.push(egg);
    const gl = GoalsUI && GoalsUI.alertEntry(p); // park goals (daily, weekly, the open event) that are done and not claimed yet
    if (gl) out.push(gl);
    const sup = LinkUI.alertEntry(); // supplies from Survivor runs: arrived, or waiting for the day limit
    if (sup) out.push(sup);
    const vis = RequestsUI.alertEntry(p); // visitor requests: ready to claim, or not looked at yet
    if (vis) out.push(vis);
    const rsr = ResearchUI.alertEntry(p); // research nodes that can be bought now and were not there at the last look at the tree
    if (rsr) out.push(rsr);
    const lgd = LegendsUI.alertEntry(p); // a guardian that answers, or a legend trail step that is ready
    if (lgd) out.push(lgd);
    if (p.pending.length)
      out.push({
        id: "home",
        icon: "ball",
        n: p.pending.length,
        text: "waiting for a home",
        tip: `${p.pending.length === 1 ? "A resident is" : p.pending.length + " residents are"} waiting for a home`,
      });
    const short = p.parks.filter((x) => x.upkeep.short);
    if (short.length)
      out.push({
        id: "upkeep",
        icon: "alert",
        fb: "coin", // the code-drawn coin it had
        n: short.length,
        text: "upkeep short",
        tip: `Upkeep is short in ${short.map((x) => x.name).join(", ")}`,
      });
    if (p.expedition)
      out.push({
        id: "expedition",
        icon: "expedition",
        n: 0,
        text: "expedition in progress",
        tip: "An expedition is in progress",
      });
    return out;
  }
  const alertHtml = (a) =>
    `<button type="button" class="pk-alert-b" data-act="alert" data-arg="${a.id}" data-alert="${a.id}" title="${esc(a.tip)}" aria-label="${esc(a.tip)}. Open it">${ico(a.icon, 16, "", a.fb)}${a.n ? `<b>${a.n}</b>` : ""}<span class="pk-lbl">${a.text}</span></button>`;

  /** The key stats as one button: it opens the account and resources popup. */
  function statsHtml() {
    const rk = E.rankInfo(p.rep),
      hl = H.health(p, cur());
    const label = `${Math.floor(p.coins)} coins, rank ${rk.n} ${rk.name}, ${cur().name} health ${hl.label} ${hl.overall} percent`;
    return `<button type="button" class="pk-stats" data-act="open" data-arg="status" aria-haspopup="dialog" title="Coins, reputation rank and park health. Open the account and resources." aria-label="${esc(label)}. Open the account and resources">
        <span class="pk-st">${ico("coin", 16)}<b>${Math.floor(p.coins)}</b></span>
        <span class="pk-st opt">${ico("berry", 16)}<b>${Math.floor(p.berries)}</b></span>
        <span class="pk-st">${ico("crown", 16)}<b>${rk.n}</b><span class="pk-lbl">${esc(rk.name)}</span></span>
        <span class="pk-st"><span class="pk-badge ${lvl(hl.overall)}">${hl.overall}%</span><span class="pk-lbl">${esc(hl.label)}</span></span></button>`;
  }

  /** Redraws the bar (only the parts that changed, so a focused control keeps its focus). */
  function renderBar() {
    put(
      $("park-bar-tabs"),
      LAUNCHERS.map((s) => {
        const n =
          s.id === "evolve"
            ? readyCount
            : s.id === "park"
              ? otherAlerts().length +
                (NurseryUI.readyEggs(p, cur()).length ? 1 : 0) + // an egg ready here counts too: the Nursery card is in the Park popup
                (RequestsUI.ready(p, cur()) ? 1 : 0) + // and so does a visitor request to claim: the Visitors card is there too
                (LegendsUI.answersIn(p, cur()) ? 1 : 0) // and a guardian that answers: the Legend trails card is there too
              : 0;
        if (s.act) {
          // The Edit launcher: off (with the reason) during an expedition; pressing it anyway says why.
          const can = Edit.canEnter();
          return `<button type="button" class="pk-btab ${can.ok ? "" : "off"}" data-act="${s.act}" ${can.ok ? "" : `aria-disabled="true" data-why="${esc(can.why)}" title="${esc(can.why)}"`} aria-label="${s.label}${can.ok ? ": edit the park" : ": not available, " + esc(can.why)}">${ico(s.icon, 20)}<span class="pk-lbl">${s.label}</span></button>`;
        }
        const eggsHere = NurseryUI.readyEggs(p, cur()).length,
          reqHere = RequestsUI.ready(p, cur()),
          legHere = LegendsUI.answersIn(p, cur()),
          others = otherAlerts().length;
        const note =
          s.id === "park"
            ? `, ${[
                others ? `${others} other ${others === 1 ? "park needs" : "parks need"} attention` : "",
                eggsHere ? `${eggsHere} ${eggsHere === 1 ? "egg is" : "eggs are"} ready to hatch` : "",
                reqHere ? `${reqHere} visitor ${reqHere === 1 ? "request is" : "requests are"} ready to claim` : "",
                legHere ? `${legHere === 1 ? "a guardian answers" : legHere + " guardians answer"}` : "",
              ]
                .filter(Boolean)
                .join(", ")}`
            : `, ${n} ready`;
        return `<button type="button" class="pk-btab" data-act="open" data-arg="${s.id}" aria-haspopup="dialog" aria-label="${s.label}${n ? note : ""}">${ico(s.icon, 20)}<span class="pk-lbl">${s.label}</span>${n ? `<span class="pk-count">${n}</span>` : ""}</button>`;
      }).join(""),
    );
    const alerts = alertList();
    put($("park-bar-alerts"), alerts.map(alertHtml).join(""));
    snd("ui.alerts", { ids: alerts.map((a) => a.id) }); // a chime when a new alert appears
    put($("park-bar-stats"), statsHtml());
  }

  // ---------------- popups ----------------

  /**
   * THE POPUP REGISTRY. Every section of the park UI is its own popup with one clear purpose: a centered dialog
   * (a bottom sheet on phones) over a dimmed backdrop, with a header (title, close button) and no tabs. Popups stack:
   * a sub-flow (a resident's profile, choosing a resident, moving it, unlocking a park, an evolution) opens ON TOP of
   * the popup it came from, which stays as it was underneath and comes back when the top one closes.
   * Plain cross-links between popups replace the current one.
   *
   *   redirect        an old popup id that now lives in another one: opening it opens that one ("parks" -> park, "team" -> expedition)
   *   title           text, or (arg) => text
   *   icon            interface icon in the header
   *   body(arg)       html of the content; redrawn with the park's numbers while the popup is on top
   *                   (returns null when there is nothing to show any more: the popup closes)
   *   once            drawn once, when it opens (a scene, or an announcement): never redrawn under the player
   *   dismissOutside  CLICKING OUTSIDE (on the dimmed backdrop) CLOSES IT. This is the one place of that rule: false
   *                   for popups that play a scene or announce something, which close with their own buttons
   *   closable        header close button and Esc close it (default true)
   *   onEsc(entry)    what Esc does instead of closing
   *   focus           'body': the focus starts on the first button of the content (default: the dialog itself)
   *   mount(entry)    runs once, right after the first draw (a popup that owns live elements, like the Pokédex grid);
   *   resume(entry)   runs on every redraw of the park while it is the live popup (a `once` popup is not redrawn, so this
   *                   is where it follows the numbers); unmount(entry) runs when it is removed, however it closes
   * Closing never commits or cancels anything permanent: every change is made by a button inside a popup.
   */
  const POPUPS = {
    park: {
      title: "Park",
      icon: "park",
      dismissOutside: true,
      body: () => parkBody(),
    },
    environment: {
      title: "Environment",
      icon: "info",
      iconFb: "wsun", // the code-drawn sun it always had, until the picture is delivered
      dismissOutside: true,
      body: () => environmentBody(),
    },
    land: {
      title: "Land and buildings",
      icon: "park",
      dismissOutside: true,
      body: () => landBody(),
    },
    // The old "Your parks" popup is folded into Park (its chips): an old link or alert that asks for it opens Park.
    parks: { redirect: "park" },
    residents: {
      title: "Residents",
      icon: "residents",
      dismissOutside: true,
      body: () => residentsBody(),
    },
    profile: {
      title: (id) => profileTitle(id),
      icon: "residents",
      dismissOutside: true,
      body: (id) => profileBody(id),
    },
    // The Pokédex: the grid of every species (drawn once, then it lives by itself: a virtual list with its own filters),
    // and an entry on top of it or of a profile. Both close outside, with Esc and with the close button.
    pokedex: {
      title: "Pokédex",
      icon: "pokedex",
      dismissOutside: true,
      once: true,
      body: () => DexUI.shellHtml(p),
      mount: (e) => DexUI.mount(e),
      resume: (e) => DexUI.resume(e),
      unmount: (e) => DexUI.unmount(e),
    },
    dexentry: {
      title: (dex) => DexUI.entryTitle(dex),
      icon: "pokedex",
      dismissOutside: true,
      body: (dex) => DexUI.entryHtml(dex),
    },
    // The Storage: the box of Pokémon that live in no park (drawn once, then it lives by itself like the Pokédex), a read-only
    // profile of a stored Pokémon, the parks it can go to, and the release confirmation (the only way to release a Pokémon).
    storage: {
      title: "Storage",
      icon: "storage",
      dismissOutside: true,
      once: true,
      body: () => StoreUI.shellHtml(p),
      mount: (e) => StoreUI.mount(e),
      resume: (e) => StoreUI.resume(e),
      unmount: (e) => StoreUI.unmount(e),
    },
    storedprofile: {
      title: (id) => StoreUI.titleOf(id),
      icon: "storage",
      dismissOutside: true,
      body: (id) => StoreUI.profileHtml(p, id),
    },
    storepark: {
      title: (id) => "Send " + StoreUI.titleOf(id, true) + " to a park",
      icon: "park",
      dismissOutside: true,
      body: (id) => StoreUI.parkHtml(p, id, storeErr),
    },
    // Conservation release of a stored Pokémon: a confirmation on top of Storage. Closing it (outside, Esc, Keep) keeps the Pokémon.
    release: {
      title: (id) => "Release " + StoreUI.titleOf(id, true) + "?",
      icon: "ball",
      dismissOutside: true,
      focus: "body", // the first button is "Keep": the safe answer has the focus
      body: (id) => StoreUI.releaseHtml(p, id, relAck, relShinyAck),
    },
    // The Bag: everything the park owns, in pockets; an action previews its effect and asks before it spends anything.
    bag: {
      title: "Bag",
      icon: "bag",
      dismissOutside: true,
      body: () => BagUI.bagHtml(p),
    },
    bagact: {
      title: (a) => BagUI.actTitle(a),
      icon: "bag",
      dismissOutside: true,
      focus: "body",
      body: (a) => BagUI.actHtml(p, a),
    },
    evolution: {
      title: (id) => "Evolution: " + profileTitle(id, true),
      icon: "evolve",
      dismissOutside: true,
      body: (id) => evolutionBody(id),
    },
    home: {
      title: "Waiting for a home",
      icon: "ball",
      dismissOutside: true,
      body: () => homeBody(),
    },
    // The team lives in Expedition now: an old link to "Team" opens Expedition.
    team: { redirect: "expedition" },
    pick: {
      title: "Choose a Pokémon",
      icon: "team",
      dismissOutside: true,
      body: () => pickBody(),
    },
    expedition: {
      title: "Expedition",
      icon: "expedition",
      dismissOutside: true,
      body: () => expeditionBody(),
    },
    report: {
      title: () => (lastReport ? lastReport.title : "Expedition report"),
      icon: "expedition",
      dismissOutside: false,
      once: true,
      focus: "body",
      body: () => (lastReport ? lastReport.html : null),
    },
    evolve: {
      title: "Evolve",
      icon: "evolve",
      dismissOutside: true,
      body: () => evolveBody(),
    },
    workshop: {
      title: "Workshop and items",
      icon: "workshop",
      dismissOutside: true,
      body: () => workshopBody(),
    },
    achievements: {
      title: "Achievements",
      icon: "achievements",
      dismissOutside: true,
      body: () => achievementsBody(),
    },
    status: {
      title: "Account and resources",
      icon: "account",
      dismissOutside: true,
      body: () => statusBody(),
    },
    unlock: {
      title: "Open a new park",
      icon: "parks",
      dismissOutside: true,
      body: () => unlockHtml(),
    },
    move: {
      title: (id) => "Move " + profileTitle(id, true),
      icon: "expedition",
      dismissOutside: true,
      body: (id) => moveHtml(id),
    },
    exchange: {
      title: "Bond exchange",
      icon: "residents",
      dismissOutside: true,
      body: (id) => exchangeBody(id),
    },
    // The evolution scene is playing: it ends with its own buttons (Skip, then Continue); Esc skips it.
    evolving: {
      title: (a) => `${a.label} is evolving!`,
      icon: "evolve",
      dismissOutside: false,
      closable: false,
      once: true,
      focus: "body",
      onEsc: () => {
        const b = $("evo-skip");
        if (b) b.click(); // skips the scene, or finishes it once it is over
      },
      body: (a) => EvUI.sceneHtml(a.label, a.from, a.to),
    },
    // Welcome back and the note after an unreadable expedition: announcements with their own button.
    announce: {
      title: (a) => (a.back ? "Welcome back!" : "Back at the park"),
      icon: "residents",
      dismissOutside: false,
      once: true,
      focus: "body",
      body: (a) => announceBody(a),
    },
  };
  Object.assign(POPUPS, Edit.POPUPS); // the shop, the summary of Done and the discard confirmation of the edit mode
  Object.assign(POPUPS, NurseryUI.POPUPS); // the Nursery, the pair-up flow and the hatch scene
  Object.assign(POPUPS, LinkUI.POPUPS); // the supplies popup and the Invite companion flow
  Object.assign(POPUPS, RequestsUI.POPUPS); // the visitor requests popup
  Object.assign(POPUPS, ResearchUI.POPUPS); // the research tree and its confirm step
  Object.assign(POPUPS, LegendsUI.POPUPS); // the legend trails
  Object.assign(POPUPS, BondUI.POPUPS); // the bond moment popup
  Object.assign(POPUPS, TrainerUI.POPUPS); // the trainer card (reached from the Account popup: the bar keeps its seven launchers)

  const stack = []; // the open popups; the last one is the live one
  let popupSeq = 0;
  const popupOpen = () => stack.length > 0;
  const topPopup = () => stack[stack.length - 1];
  const isOpen = (id) => stack.some((e) => e.id === id);
  const titleOf = (e) => {
    const t = POPUPS[e.id].title;
    return typeof t === "function" ? t(e.arg) : t;
  };

  /** The scene and the bar are inert while any popup is open (the backdrop covers them), and while the walk owns the screen. */
  // A new game opens the starter's profile; when everything is closed for the first time the player is pointed at the Park popup (once, never saved:
  // it only follows a fresh start, so a reload or an old save never gets it).
  let nudgePark = false,
    nudgeShown = false;
  function syncPopups() {
    const walking = Host.active;
    if (nudgePark && !stack.length && !walking) {
      nudgePark = false;
      nudgeShown = true;
      toast("Open Park to see what to do next: your first steps and tips are there.", 6500);
    } else if (nudgeShown && stack.length) {
      nudgeShown = false; // the player followed it (or opened something else): the toast must not sit on the popup
      const el = document.querySelector(".toast");
      if (el) el.style.display = "none";
    }
    $("park-app").classList.toggle("walking", walking);
    $("park-stage").toggleAttribute("inert", popupOpen() || walking);
    $("park-bar").toggleAttribute("inert", popupOpen() || walking);
    $("park-edit-bar").toggleAttribute("inert", popupOpen() || walking);
    $("park-preview-bar").toggleAttribute("inert", popupOpen() || walking);
    $("park-zoom").toggleAttribute("inert", popupOpen() || walking);
    stack.forEach((e, i) => {
      const under = i < stack.length - 1;
      e.el.classList.toggle("under", under); // a popup below the live one is kept, but hidden and inert
      e.el.toggleAttribute("inert", under);
      e.el.setAttribute("aria-hidden", String(under));
    });
  }

  /** Takes a popup out of the page; one that owns live elements (the Pokédex grid) lets them go first. */
  function dispose(e) {
    const d = POPUPS[e.id];
    if (e.id === "workshop") workshopPick = ""; // the item the Bag sent the player to craft is forgotten
    if (d.unmount && e.mounted) d.unmount(e);
    e.el.remove();
  }

  /** Draws the title and (unless it is a one-time popup that was drawn) the content of a popup. */
  function renderPopup(e) {
    const d = POPUPS[e.id];
    const x = e.el.querySelector(".pk-close"); // the close button wears the delivered X (its name stays "Close")
    if (x) {
      const g = (AUI && AUI.only("close", 18)) || "×";
      if (x._g !== g) {
        x.innerHTML = g;
        x._g = g;
      }
    }
    const h = e.el.querySelector("h2");
    const head = `${d.icon ? ico(d.icon, 22, "", d.iconFb) : ""} ${esc(titleOf(e))}`;
    if (h._html !== head) {
      h.innerHTML = head;
      h._html = head;
    }
    if (d.once && e.drawn) {
      if (d.resume) d.resume(e);
      return;
    }
    const html = d.body(e.arg, e);
    if (html === null) return closeEntry(e); // nothing to show any more
    e.drawn = true;
    const body = e.body;
    if (body._html === html) return;
    // The scroll position and the open <details> survive a redraw of the same popup.
    const top = body.scrollTop,
      open = [...body.querySelectorAll("details")].map((x) => x.open);
    put(body, html);
    hydrate(body);
    const all = body.querySelectorAll("details");
    if (all.length === open.length) all.forEach((x, i) => (x.open = open[i]));
    body.scrollTop = top;
    if (d.mount && !e.mounted) {
      e.mounted = true;
      d.mount(e);
    }
  }

  /** What the Pokédex research paid since the last look, as a sentence ('' when nothing): see dex.js collect. */
  function dexNews() {
    const news = P.Dex.takeNews();
    if (!news.length) return "";
    snd("park.research");
    const rp = news.reduce((t, x) => t + x.rp, 0),
      rep = news.reduce((t, x) => t + x.rep, 0);
    const gain = [
      rp ? `+${rp} research` : "",
      rep ? `+${fmt(rep)} reputation` : "",
    ]
      .filter(Boolean)
      .join(", ");
    return news.length === 1
      ? `Pokédex: ${news[0].name}, ${news[0].text.toLowerCase()} (${gain})`
      : `Pokédex: ${news.length} research steps done (${gain})`;
  }

  /** What happened to the legend trails since the last look (legends.js takeNews): a sentence each, announced once. */
  function legendNews() {
    for (const n of P.Legends.takeNews()) {
      const t = P.Legends.trailOf(n.trail);
      if (!t) continue;
      const g = S.name(t.dex);
      if (n.k === "arrived" || n.k === "unlocked") P.Talk.remark(p, "legend", cur().id, { exclude: p.residents.filter((r) => r.legend).map((r) => r.id) }); // the partner (or the closest friend) is moved (talk.js)
      if (n.k === "unlocked") toast(`${g} answers: the steps of "${t.name}" are done. Set out from the ${P.Biomes.get(t.biome).name} park to meet it.`, 4500);
      else if (n.k === "arrived") {
        snd("legend.stays", { dex: t.dex });
        toast(`${g} has moved in. ${t.stays}`, 7000);
      } else if (n.k === "back") toast(`${g} went back to the quiet places. It can be called again from "${t.name}".`, 6000);
    }
  }

  /** Everything on screen that depends on the park's numbers: the bar, and the live popup. */
  function render() {
    if (!p) return;
    if (!Host.active && !busy) LinkUI.onRender(p); // supplies of finished runs and Survivor partner unlocks (rate limited; never during a walk or a catch animation)
    refreshReady();
    const eggNews = NurseryUI.readyNews(p);
    if (eggNews) toast(eggNews, 4500);
    const news = dexNews();
    if (news) toast(news, 4500);
    legendNews();
    BondUI.sync(p); // the partner's heart and its follow rule in the scene
    renderBar();
    renderPreviewBar(); // the slim bar of an expansion preview, when one is on (its Confirm follows the coins)
    Edit.refresh(); // the toolbar and the selection panel of the edit mode, when it is on
    const e = topPopup();
    if (e) renderPopup(e);
  }

  /** Pushes a popup on top of the others. `o.replace` swaps the live one (a cross-link), `o.returnKey` is where the focus goes back. */
  function pushPopup(id, arg, o = {}) {
    if (POPUPS[id] && POPUPS[id].redirect)
      return pushPopup(POPUPS[id].redirect, arg, o);
    if (!p || Host.active || !POPUPS[id]) return null;
    let returnKey =
      o.returnKey != null ? o.returnKey : focusKey(document.activeElement);
    if (o.replace && stack.length) {
      const old = stack.pop();
      returnKey = old.returnKey; // the replacement gives the focus back to what opened the first one
      dispose(old);
    }
    const e = {
      id,
      arg,
      n: ++popupSeq,
      returnKey,
      drawn: false,
      el: document.createElement("div"),
    };
    const closable = POPUPS[id].closable !== false;
    e.el.className = "pk-pop";
    e.el.dataset.popup = id;
    e.el.innerHTML = `<section class="pk-dialog" role="dialog" aria-modal="true" aria-labelledby="pp-title-${e.n}" tabindex="-1">
        <header class="pk-dlg-head"><h2 id="pp-title-${e.n}"></h2>${closable ? '<button type="button" class="btn pk-close" data-act="popup-close" aria-label="Close">×</button>' : ""}</header>
        <div class="pk-dlg-body"></div></section>`;
    e.body = e.el.querySelector(".pk-dlg-body");
    $("park-popups").appendChild(e.el);
    stack.push(e);
    syncPopups();
    renderPopup(e);
    snd("ui.popup", { id, arg, replace: !!o.replace }); // the soft open, and the cry of a profile or a Pokédex entry
    if (e.el.isConnected && stack.includes(e)) {
      const dlg = e.el.querySelector(".pk-dialog");
      if (!(
        POPUPS[id].focus === "body" && focusIn("button:not([disabled])", e.body)
      ))
        dlg.focus({ preventScroll: true });
    }
    return e;
  }
  /** Opens a popup from the bar, an alert or the scene: whatever was open is replaced (the bar is covered while a popup is open). */
  function openPopup(id, arg, o = {}) {
    if (stack.length) closeAll(false);
    return pushPopup(id, arg, o);
  }
  const gotoPopup = (id, arg) => pushPopup(id, arg, { replace: true });

  /** Removes one popup from the stack; returns the focus to what opened it, and redraws the one underneath. */
  function closeEntry(e, restore = true) {
    const i = stack.indexOf(e);
    if (i < 0) return;
    const wasTop = i === stack.length - 1;
    stack.splice(i, 1);
    dispose(e);
    syncPopups();
    if (!wasTop) return;
    if (e.id !== "evolving") snd("ui.close"); // (the evolution scene has its own sounds)
    const t = topPopup();
    render(); // the numbers may have changed while the popup was open
    if (!restore) return;
    const scope = t ? t.el : $("park-bar");
    if (e.returnKey && focusIn(e.returnKey, scope)) return;
    if (t) t.el.querySelector(".pk-dialog").focus({ preventScroll: true });
    else focusIn(".pk-btab");
  }
  /** Closes the live popup (the one on top): the one below comes back, or the live park view when it was the last. */
  const closePopup = () => stack.length && closeEntry(topPopup());
  /** Closes every popup. `restore` puts the focus back where the first one was opened from. */
  function closeAll(restore = true) {
    if (!stack.length) return;
    const first = stack[0];
    stack.splice(0).forEach(dispose);
    syncPopups();
    render();
    if (
      restore &&
      !(first.returnKey && focusIn(first.returnKey, $("park-bar")))
    )
      focusIn(".pk-btab");
  }

  /** Clicking outside a dialog (on the dimmed backdrop) closes the live popup when its `dismissOutside` allows it. */
  let pressInside = false; // a press that started inside the dialog (a text selection dragged outside) must not close it
  function onBackdrop(ev) {
    if (ev.type === "pointerdown") {
      pressInside = !!ev.target.closest(".pk-dialog");
      return;
    }
    const inside = pressInside;
    pressInside = false;
    const e = topPopup();
    if (inside || !e || ev.target !== e.el) return;
    if (POPUPS[e.id].dismissOutside) closeEntry(e);
  }

  /** A bar alert was pressed: it opens the popup that deals with it. */
  function openAlert(kind, returnKey) {
    if (kind === "goals") kind = "park"; // the goals are a card of the Park popup
    if (kind === "upkeep") {
      // Show the park that is short, when the one on screen is fine.
      const short = p.parks.find((x) => x.upkeep.short);
      if (short && !cur().upkeep.short) showPark(short.id);
      return openPopup("park", undefined, { returnKey });
    }
    if (kind === "requests") {
      // Show the park whose board needs the look, when the one on screen has nothing.
      const pk = RequestsUI.alertPark(p);
      if (pk && pk.id !== cur().id) showPark(pk.id);
    }
    if (kind === "nursery") {
      // Show the park whose egg is ready, when the one on screen has none.
      const pk = NurseryUI.readyPark(p);
      if (pk && pk.id !== cur().id) showPark(pk.id);
    }
    openPopup(kind, undefined, { returnKey });
  }

  // ---------------- keyboard: Esc, Tab trap, arrows ----------------

  const FOCUSABLE =
    'a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  /** Reachable by Tab: not under a hidden element and not inside a closed <details> (other than its summary). */
  function reachable(el) {
    if (el.closest("[hidden], .hidden, [inert]")) return false;
    // Hidden by a stylesheet (display: none): only where the page has a layout at all (not in a DOM simulation).
    if (document.body.getClientRects().length && !el.getClientRects().length)
      return false;
    for (
      let d = el.closest("details");
      d;
      d = d.parentElement && d.parentElement.closest("details")
    )
      if (!d.open && !(el.tagName === "SUMMARY" && el.parentElement === d))
        return false;
    return true;
  }
  /**
   * preventDefault that still works here: explore-host.js switches the event's own preventDefault off for every key
   * outside the walk (so Space, Tab and the arrows behave normally on the page); the prototype's one is untouched.
   */
  const stop = (e) => Event.prototype.preventDefault.call(e);
  /** Keeps Tab inside the live popup. */
  function trapTab(e) {
    const t = topPopup();
    if (!t) return;
    const root = t.el;
    const list = [...root.querySelectorAll(FOCUSABLE)].filter(reachable);
    if (!list.length) return stop(e);
    const a = document.activeElement;
    if (!root.contains(a)) {
      stop(e);
      list[0].focus();
    } else if (
      e.shiftKey &&
      (a === list[0] || a.classList.contains("pk-dialog"))
    ) {
      stop(e);
      list[list.length - 1].focus();
    } else if (!e.shiftKey && a === list[list.length - 1]) {
      stop(e);
      list[0].focus();
    }
  }
  /** Esc acts on the innermost layer: the live popup closes (or does what its `onEsc` says). */
  function onEscape(e) {
    const t = topPopup();
    if (!t) return;
    const d = POPUPS[t.id];
    if (d.onEsc) d.onEsc(t);
    else if (d.closable !== false) closeEntry(t);
    else return;
    stop(e);
  }
  /** Left/Right/Home/End move the focus along a row of controls. */
  function stepIndex(key, i, n) {
    if (key === "ArrowRight") return (i + 1) % n;
    if (key === "ArrowLeft") return (i + n - 1) % n;
    if (key === "Home") return 0;
    if (key === "End") return n - 1;
    return -1;
  }
  function onKey(e) {
    if (!p || Host.active) return;
    const t = e.target;
    if (e.key === "Enter" && t && t.id === "pk-name")
      return act({ dataset: { act: "rename" } });
    if (e.key === "Enter" && t && (t.id === "pk-tname" || t.id === "pk-tmotto")) {
      stop(e);
      return TrainerUI.act("trainer-save", t);
    }
    // The nickname field: Enter saves, Esc leaves the field (the saved nickname is put back; a second Esc closes the profile).
    if (t && t.id === "pk-nick" && e.key === "Enter") {
      const b = t.closest("[data-nick]").querySelector('[data-act="nick-save"]');
      stop(e);
      return b && act(b);
    }
    if (t && t.id === "pk-nick" && e.key === "Escape") {
      const r = P.find(p, +t.dataset.id);
      t.value = r ? r.nick || "" : "";
      nickNote = "";
      stop(e);
      render();
      const d = topPopup();
      return d && d.el.querySelector(".pk-dialog").focus({ preventScroll: true });
    }
    // The preview of an expansion: Esc leaves it (nothing was bought); the view keys work while it is on.
    if (preview && !popupOpen() && e.key === "Escape")
      return (cancelPreview(), stop(e));
    // The view keys (arrows pan, + - zoom, 0 fits) act when no popup is open and the player is not typing; Shift + arrows in the edit mode.
    if (
      !popupOpen() &&
      !/^(INPUT|TEXTAREA|SELECT)$/.test((t && t.tagName) || "") &&
      !(
        t &&
        t.tagName === "BUTTON" &&
        e.key.startsWith("Arrow") &&
        t.closest("#park-bar, #park-edit-bar, #park-preview-bar")
      )
    ) {
      if (
        !(Edit.active && !e.shiftKey && e.key.startsWith("Arrow")) &&
        viewKey(e)
      )
        return stop(e);
    }
    // The edit mode's keys (arrows, Enter, R, Delete, undo/redo, Esc) act when no popup is open.
    if (Edit.active && !popupOpen() && Edit.key(e)) return stop(e);
    if (e.key === "Escape") return onEscape(e);
    if (e.key === "Tab") return trapTab(e);
    // A tablist (the Bag's pockets): Left/Right/Home/End move to another tab and show it.
    if (t && t.getAttribute && t.getAttribute("role") === "tab") {
      const list = [...t.parentElement.querySelectorAll('[role="tab"]')];
      const to = stepIndex(e.key, list.indexOf(t), list.length);
      if (to >= 0) {
        stop(e);
        BagUI.setTab(list[to].dataset.arg);
        render();
        focusIn(`#bag-tab-${list[to].dataset.arg}`);
      }
      return;
    }
    if (!t || !t.closest || !t.closest("#park-bar")) return;
    // Arrows along the bar (launchers, alerts, stats).
    const all = [...document.querySelectorAll("#park-bar button")].filter(
      (b) =>
        b.getClientRects().length || !document.body.getClientRects().length,
    );
    const n = stepIndex(e.key, all.indexOf(t), all.length);
    if (n < 0) return;
    stop(e);
    all[n].focus();
  }

  /** Persists and redraws after any change. */
  function changed() {
    P.commit(p);
    render();
  }

  // ---------------- popup contents: the park ----------------

  /**
   * "Next up": the few things worth doing now (js/park/guide.js decides; a line is gone as soon as its state is). Each has the button
   * that deals with it; "Hide tips" is the player's own choice and is saved (`flags.hints_off`).
   */
  function nextUpCard() {
    const list = G.Park.Guide.hints(p, { save: G.DB && G.DB.save, survivor: LinkUI.hint("ps-survivor") });
    if (!list.length) return "";
    const btn = (h) =>
      h.href
        ? `<a class="btn small gold" href="${esc(h.href)}" data-link="survivor">${esc(h.label)}</a>`
        : h.act
          ? `<button type="button" class="btn small gold" data-act="${esc(h.act)}" data-arg="${esc(h.arg)}">${esc(h.label)}</button>`
          : `<button type="button" class="btn small gold" data-act="${h.push ? "push" : "goto"}" data-arg="${esc(h.go)}">${esc(h.label)}</button>`;
    return `<div class="pk-card" data-card="next"><h3>Next up</h3><ul class="pk-next">${list
      .map((h) => `<li data-hint="${h.id}"><span>${esc(h.text)}</span> ${btn(h)}</li>`)
      .join("")}</ul><div class="pk-actions"><button type="button" class="btn small ghost" data-act="hints-off">Hide tips</button></div></div>`;
  }

  /** Is there a Next up card on the Park popup (the First steps list then folds under it)? */
  const nextUpOn = () => G.Park.Guide.hints(p, { save: G.DB && G.DB.save, survivor: LinkUI.hint("ps-survivor") }).length;
  let stepsOpen = false; // the folded First steps list keeps its state across redraws
  function goalsCard(fold) {
    const goals = [
      ["Put a resident on a park job", p.residents.some((r) => r.job)],
      [
        "Build a team of three",
        p.team.length === 3 || !!p.expedition || !!p.flags.first_expedition,
      ],
      ["Complete an expedition", !!p.flags.first_expedition],
      ["Welcome a new resident", p.stats.catches > 0],
      ["Open a second park", p.parks.length > 1],
    ];
    if (goals.every((g) => g[1])) return "";
    const list = `<ul class="pk-goals">${goals.map((g) => `<li class="${g[1] ? "done" : ""}">${g[0]}</li>`).join("")}</ul>`;
    if (!fold) return `<div class="pk-card"><h3>First steps</h3>${list}</div>`;
    const n = goals.filter((g) => g[1]).length;
    return `<details class="pk-card pk-fold" data-card="steps" ${stepsOpen ? "open" : ""}><summary><h3>First steps <span class="pk-muted">${n}/${goals.length}</span></h3></summary>${list}</details>`;
  }

  /** "Send to storage" with its reason when it is off (a disabled button says why), and the way to make room. */
  const storeCta = (act, id, c) =>
    `<button type="button" class="btn small ${c.ok ? "" : "ghost"}" data-act="${act}" data-id="${id}" ${c.ok ? "" : `disabled title="${esc(c.why)}"`}>${ico("storage", 14)} Send to storage</button>`;
  /** The note under a disabled "Send to storage": why, and (box full) the button to Storage where room can be made. */
  const storeFullNote = (c) =>
    c.ok
      ? ""
      : `<p class="pk-muted" data-why-store>${esc(c.why)}</p>${c.full ? `<div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="storage">${ico("storage", 14)} Open Storage…</button></div>` : ""}`;

  /** Newcomers that have no home yet: the player picks a park (with the reasons shown) or sends them to Storage. */
  function pendingCard() {
    return p.pending
      .map((w) => {
        const opts = p.parks
          .map((pk) => {
            const c = P.canHouse(p, w.dex, pk.id),
              s = P.summary(p, pk);
            const hint = c.ok
              ? c.warn || `Has room (${s.used}/${s.max} space used).`
              : c.why;
            return `<button class="btn pk-opt" data-act="place" data-id="${w.id}" data-arg="${pk.id}" ${c.ok ? "" : "disabled"}>${emb(s.biome, 14)} Welcome to ${esc(pk.name)}<small>${esc(hint)}</small></button>`;
          })
          .join("");
        return `<div class="pk-card pk-alert"><h3>Waiting for a home</h3>
        <div class="pk-profile">${sprR(w, 64, { scale: 2 })}<div class="grow"><b>${S.name(w.dex)}</b> <span class="pk-muted">Lv ${w.lvl}</span><br>${G.UI.typeChips(S.types(w.dex))}
          <p class="pk-muted">${w.from === "survivor" ? "A companion from your PokéSurvivor collection, invited from" : w.from === "legend" ? "A guardian that trusts you, waiting for the home it chose in" : "Won on an expedition from"} ${parkName(w.park)}. It waits safely: nothing is lost until you decide. Storage keeps it as it is until a park has room.</p></div></div>
        ${opts}
        <div class="pk-actions">${storeCta("store-pending", w.id, St.canStorePending(p, w.id))}</div>${storeFullNote(St.canStorePending(p, w.id))}</div>`;
      })
      .join("");
  }

  function habitatCard(hl) {
    const pk = cur(),
      D = H.defOf(pk),
      st = pk.habitats[pk.biome],
      c = hl.capacity;
    const capCls = c.over ? "lo" : c.used === c.max ? "mid" : "hi";
    const why = (stat) =>
      hl.reasons[stat]
        .map(
          (r) =>
            `<li class="${r.v > 0 ? "pos" : r.v < 0 ? "neg" : ""}">${r.v ? (r.v > 0 ? "+" : "") + r.v + " " : ""}${esc(r.text)}</li>`,
        )
        .join("");
    const berryNet = D.forage + hl.fx.berries - D.eats * here().length;
    const cost = E.repairCost(hl.fx.discount);
    return `<div class="pk-card"><h3>${esc(pk.name)} <span class="pk-badge ${lvl(hl.overall)}">${hl.label}</span></h3>
      ${bar("Space", (c.used / c.max) * 100, `${c.used}/${c.max}`, capCls)}
      ${bar("Comfort", hl.comfort, hl.comfort)}${bar("Food", hl.food, hl.food)}${bar("Safety", hl.safety, hl.safety)}
      <p class="pk-muted">Each park day (30 s): visitors leave ~${E.incomePerTick(hl.overall, hl.fx.coins, here().length)} coins, berries ${berryNet >= 0 ? "+" : ""}${berryNet.toFixed(2)}, pond cleanliness ${Math.round(st.clean)}%. Upkeep: ${costText(hl.upkeep.cost)} a day.</p>
      <details class="pk-why"><summary>Why these values?</summary>
        <b>Space</b><ul>${why("space")}</ul><b>Comfort</b><ul>${why("comfort")}</ul><b>Food</b><ul>${why("food")}</ul><b>Safety</b><ul>${why("safety")}</ul></details>
      <div class="pk-actions">
        <button class="btn small ${st.fence ? "" : "gold"}" data-act="repair" ${st.fence ? "disabled" : ""}>${st.fence ? "Fence repaired" : `Repair fence (${cost} coins)`}</button>
        <button class="btn small" data-act="buy" data-arg="berries">${E.SHOP.berries.label} (${E.SHOP.berries.cost})</button>
        <button class="btn small" data-act="buy" data-arg="ball">${E.SHOP.ball.label} (${E.SHOP.ball.cost})</button>
      </div></div>`;
  }

  /** Limits and environment of the active park, with the reason behind every bonus and penalty. */
  function environmentCard(hl) {
    const pk = cur(),
      bio = H.biomeOf(pk),
      def = H.defOf(pk);
    const g = H.guests(p, pk),
      sz = P.sizeInfo(p, pk.id),
      wx = hl.weather,
      reg = B.region(pk.biome),
      up = hl.upkeep;
    const sign = (v) => (v > 0 ? "+" : "") + v;
    const wxFx =
      [
        wx.comfort ? `${sign(wx.comfort)} comfort` : "",
        wx.catch
          ? `${sign(Math.round(wx.catch * 100))}% catch odds on expeditions`
          : "",
      ]
        .filter(Boolean)
        .join(", ") || "no effect today";
    const homes = H.homeTypes(pk)
      .map((t) => B.get(t).name)
      .join(" / ");
    const fits = hl.fit.list
      .map(
        (f) =>
          `<li class="${f.level === "home" ? "pos" : f.level === "away" ? "neg" : ""}">${name(f.r)}: ${esc(f.text)}</li>`,
      )
      .join("");
    return `<div class="pk-card"><h3>Environment <span class="pk-badge hi">${emb(bio, 14)} ${esc(bio.name)}</span></h3>
      <div class="pk-rename"><input id="pk-name" class="field" maxlength="${P.NAME_MAX}" value="${esc(pk.name)}" aria-label="Park name" spellcheck="false">
        <button class="btn small" data-act="rename">Rename</button></div>
      <p class="pk-muted">${esc(bio.blurb)}</p>
      <ul class="pk-limits pk-brief">
        <li><b>Species</b> <span class="pk-muted">${esc(bio.brief.species)}</span></li>
        <li><b>Climate</b> <span class="pk-muted">${esc(bio.brief.weather)}</span></li>
        <li><b>Challenge</b> <span class="pk-muted">${esc(bio.brief.challenge)} ${(G.Explore.Config.BIOMES[bio.id] || {}).landmark ? ` Landmark: ${esc(G.Explore.Config.BIOMES[bio.id].landmark)}.` : ""}</span></li>
      </ul>
      <ul class="pk-limits">
        <li><b>Size</b> ${sz.step}/${sz.max} <span class="pk-muted">${sz.w} x ${sz.h} tiles${sz.atMax ? "; the largest this park can be" : `; next: ${sz.next.w} x ${sz.next.h} tiles, +${sz.next.space} space for ${sz.next.price} coins (rank ${sz.next.rank}), in Land and buildings`}</span></li>
        <li><b>Space</b> ${hl.capacity.used}/${hl.capacity.max} <span class="pk-muted">size units; base ${def.capacity}${sz.space.size ? `, +${sz.space.size} from park size` : ""}${pk.habitats[pk.biome].fence ? `, +${def.fenceCapacity} fence` : `, +${def.fenceCapacity} when the fence is repaired`}; up to ${sz.space.cap} from the habitat and its size alone</span></li>
        <li><b>Land</b> ${hl.land.used}/${hl.land.total} <span class="pk-muted">slots: ${P.LandPolicy.habitatCost() ? "the habitat, " : ""}extra zones and buildings</span></li>
        <li><b>Guests</b> ${g.n}/${g.max} <span class="pk-muted">species that prefer another habitat; once full, no more can move in (residents already here stay)</span></li>
        <li><b>Upkeep</b> ${costText(up.cost)} a day <span class="pk-chip ${up.short ? "no" : "ok"}">${esc(up.label)}</span>
          <span class="pk-muted">${up.short ? "Visitors tip half and comfort drops until it is paid. Nothing else is harmed." : "Taken from the shared coins and berries."}</span></li>
        <li><b>Home for</b> ${esc(homes)} <span class="pk-muted">species; at ease: ${esc(bio.likes.join(", "))} types</span></li>
        <li><b>Weather</b> ${AUI ? AUI.only(AUI.weather(wx.id), 18) : ""} ${esc(wx.name)}: ${esc(wx.note)} <span class="pk-muted">(${esc(wxFx)})</span></li>
        <li><b>Expeditions</b> ${esc(reg.name)} <span class="pk-muted">${esc(wildLine(bio.id))}</span></li>
      </ul>
      <details class="pk-why"><summary>Who fits here? (${hl.fit.home} home, ${hl.fit.fine} at ease, ${hl.fit.away} out of place)</summary><ul>${fits || "<li>Nobody lives here yet.</li>"}</ul></details></div>`;
  }

  /** The picture of a building (assets/park/buildings/<art>.png) for the Land popup; nothing until it is delivered. */
  const bldIco = (id) =>
    AUI && H.BUILDINGS[id].art
      ? AUI.html(
          "buildings",
          H.BUILDINGS[id].art,
          44,
          H.BUILDINGS[id].name,
          "pk-bld-ico",
        )
      : "";

  /** Land slots: extra habitat zones and buildings, with their costs and why a button is off. */
  function landCard(hl) {
    const pk = cur(),
      bio = H.biomeOf(pk);
    const built = [
      ...H.zonesOf(pk).map(
        (z) =>
          `<li><b>${esc(B.get(z).name)} zone</b> <span class="pk-muted">+${B.get(z).habitat.zone.capacity} space; ${esc(B.get(z).name)} species feel at home.</span></li>`,
      ),
      ...pk.buildings.map(
        (b) =>
          `<li class="pk-bld">${bldIco(b)}<span><b>${esc(H.BUILDINGS[b].name)}</b> <span class="pk-muted">${esc(H.BUILDINGS[b].text + FacUI.landNote(p, pk, b))}</span></span></li>`,
      ),
    ].join("");
    const btn = (act, arg, label, c, pic = "") =>
      `<button class="btn pk-opt" data-act="${act}" data-arg="${arg}" ${c.ok ? "" : "disabled"}>${pic}${esc(label)} (${c.cost == null ? "-" : c.cost} coins)<small>${esc(c.ok ? "Takes one land slot." : c.why)}</small></button>`;
    const buildBtns = Object.keys(H.BUILDINGS)
      .filter((id) => !pk.buildings.includes(id))
      .map((id) =>
        btn(
          "build",
          id,
          H.BUILDINGS[id].name,
          Object.assign({ cost: H.buildCost(p, id) }, H.canBuild(p, pk, id)),
          bldIco(id),
        ),
      );
    const zoneBtns = bio.zones
      .filter((z) => !pk.habitats[z])
      .map((z) =>
        btn(
          "zone",
          z,
          `Add a ${B.get(z).name} zone`,
          Object.assign(
            { cost: B.get(z).habitat.zone.cost },
            H.canAddZone(p, pk, z),
          ),
        ),
      );
    return `<div class="pk-card"><h3>Land <span class="pk-muted">${hl.land.used}/${hl.land.total} slots</span></h3>
      <ul class="pk-limits"><li><b>${esc(bio.habitat.name)} habitat</b> <span class="pk-muted">${P.LandPolicy.habitatCost() ? "The main habitat takes one slot." : "The main habitat takes no slot: all the land is for zones and buildings."}</span></li>${built}</ul>
      ${buildBtns.concat(zoneBtns).join("") || '<p class="pk-muted">Everything this park allows is built.</p>'}</div>`;
  }

  const money = (v) => (Math.round(v * 100) / 100).toString();
  /** What a step gives besides space, as short phrases. */
  const stepGains = (n) =>
    [
      n.land ? `+${n.land} land slot${n.land === 1 ? "" : "s"}` : "",
      n.duty ? `+${n.duty} job slot${n.duty === 1 ? "" : "s"}` : "",
      n.guests ? `+${n.guests} guest place${n.guests === 1 ? "" : "s"}` : "",
      n.decor ? `+${n.decor} decoration slots` : "",
    ].filter(Boolean);
  const upkeepPlus = (u) =>
    `+${money(u.coins)} coins${u.berries ? ` and +${money(u.berries)} berries` : ""} a day`;

  /** The Expand park card of the Land popup: the size now, the next step (size, space, price, rank, upkeep), why it is locked, and Preview. */
  function expandCard() {
    const pk = cur(),
      c = P.canExpand(p, pk.id),
      s = c.info,
      n = s.next;
    const now = `<li><b>Size now</b> ${s.step}/${s.max} <span class="pk-muted">${s.w} x ${s.h} tiles. Resident space ${s.space.base}${s.space.size ? ` + ${s.space.size} from size` : ""}; up to ${s.space.cap} at the largest size.</span></li>`;
    if (!n)
      return `<div class="pk-card" data-expand><h3>Expand park <span class="pk-muted">Size ${s.step}/${s.max}</span></h3>
        <ul class="pk-limits">${now}</ul><p class="pk-muted" data-why-expand>${esc(c.why)}</p>
        <div class="pk-actions"><button type="button" class="btn" disabled title="${esc(c.why)}">Preview the new land</button></div></div>`;
    const gains = stepGains(n);
    const chip = (ok, text) =>
      `<span class="pk-chip ${ok ? "ok" : "no"}">${esc(text)}: ${ok ? "met" : "not yet"}</span>`;
    return `<div class="pk-card" data-expand><h3>Expand park <span class="pk-muted">Size ${s.step}/${s.max}</span></h3>
      <ul class="pk-limits">${now}
        <li><b>Next: size ${n.step}/${s.max}</b> <span class="pk-muted">${n.w} x ${n.h} tiles (${n.addTiles} more tiles of land), +${n.space} resident space${gains.length ? ", " + gains.join(", ") : ""}.</span></li>
        <li><b>Price</b> <span class="pk-muted">${n.price} coins, once. Upkeep ${upkeepPlus(n.upkeep)}.</span></li></ul>
      <div class="pk-size-steps">${chip(c.haveCoins, `${n.price} coins`)}${chip(c.haveRank, `Rank ${n.rank}, ${n.rankName}`)}</div>
      ${c.ok ? "" : `<p class="pk-muted" data-why-expand>Locked for now. ${esc(c.reasons.join(" "))} You can still preview the new land.</p>`}
      <div class="pk-actions"><button type="button" class="btn ${c.ok ? "gold" : ""}" data-act="expand-preview">Preview the new land</button></div></div>`;
  }

  function jobsCard() {
    const pk = cur(),
      count = H.defOf(pk).dutySlots;
    const duty = H.onDuty(p, pk);
    const slots = Array.from({ length: count }, (_, i) => {
      const r = duty[i];
      if (!r)
        return '<div class="pk-slot"><span class="pk-muted">Free slot. Select a resident and press “Assign job”.</span></div>';
      const sk = S.skill(r.dex);
      return `<div class="pk-slot full">${sprR(r, 44, { scale: 1 })}<div class="grow"><b>${name(r)}${shinyBadge(r, 12)}</b> · ${sk.name}<br><span class="pk-muted">${sk.text}</span></div>
        <button class="btn small ghost" data-act="duty" data-id="${r.id}" data-arg="0">Stand down</button></div>`;
    });
    return `<div class="pk-card"><h3>Park jobs <span class="pk-muted">${duty.length}/${count}</span></h3><div class="pk-slots">${slots.join("")}</div></div>`;
  }

  // ---------------- popup contents: residents and their profile ----------------

  /** The title of a resident's popups: its name and level (plain: just the name). */
  function profileTitle(id, plain) {
    const r = P.find(p, id);
    return r
      ? plain
        ? P.nameOf(r)
        : `${P.nameOf(r)} · Lv ${r.lvl}${r.shiny ? " · Shiny" : ""}`
      : "Resident";
  }

  let nickNote = ""; // why the last nickname was refused (shown under the field)
  /** The Nickname field of a profile: Save (or Enter) and Clear; the species name stays visible when there is a nickname. */
  function nickBlock(r) {
    const sp = S.name(r.dex);
    const note = nickNote
      ? `<span class="pk-nick-err" data-nick-why role="alert">${esc(nickNote)}</span>`
      : r.nick
        ? `<span class="pk-muted" data-nick-why>It is a ${esc(sp)}. The Pokédex always shows the species name.</span>`
        : `<span class="pk-muted" data-nick-why>Up to ${P.NICK_MAX} letters, numbers and spaces. Enter saves, Esc leaves the field.</span>`;
    return `<div class="pk-nick" data-nick="${r.id}">
        <label for="pk-nick" class="pk-nick-l">Nickname</label>
        <div class="pk-rename"><input id="pk-nick" class="field" data-keep data-id="${r.id}" maxlength="${P.NICK_MAX}" value="${esc(r.nick || "")}" placeholder="${esc(sp)}" autocomplete="off" spellcheck="false" aria-describedby="pk-nick-note">
          <button type="button" class="btn small" data-act="nick-save" data-id="${r.id}">Save</button>
          <button type="button" class="btn small ghost" data-act="nick-clear" data-id="${r.id}" ${r.nick ? "" : "disabled"}>Clear</button></div>
        <p id="pk-nick-note">${note}</p></div>`;
  }

  /** Profile popup: identity, stamina, happiness, friendship, park skill, actions, and Bonding. Evolution has its own popup. */
  function profileBody(id) {
    const r = P.find(p, id);
    if (!r) return null; // it is not here any more (moved or evolved away): the popup closes
    const sk = S.skill(r.dex),
      pk = P.parkOf(p, r.park),
      hl = H.health(p, pk),
      fit = H.fitOf(pk, r.dex, r);
    const status = away(r)
      ? "On an expedition"
      : r.job
        ? `On duty at ${esc(pk.name)}`
        : "Resting";
    const dutyBtn = r.job
      ? `<button class="btn small ghost" data-act="duty" data-id="${r.id}" data-arg="0">Stand down</button>`
      : `<button class="btn small gold" data-act="duty" data-id="${r.id}" data-arg="1">Assign job</button>`;
    const teamBtn = onTeam(r)
      ? `<button class="btn small ghost" data-act="team-del" data-id="${r.id}">Remove from team</button>`
      : `<button class="btn small" data-act="team-add" data-id="${r.id}">Add to team</button>`;
    const moveBtn =
      p.parks.length > 1
        ? `<button class="btn small" data-act="push" data-arg="move" data-id="${r.id}">Move to another park…</button>`
        : "";
    const sto = St.canStore(p, r.id);
    const storeBtn = storeCta("store", r.id, sto);
    const storeWhy = storeFullNote(sto);
    const dexBtn = `<button class="btn small ghost" data-act="push" data-arg="dexentry" data-id="${r.dex}">See in Pokédex</button>`;
    const v = Ev.view(p, r);
    const evo = v.groups.length
      ? `<p>${v.ready ? `<span class="pk-chip ok">${ico("sparkle", 14, "", "up")} Evolution ready</span> ` : ""}<button class="btn small ${v.ready ? "gold" : ""}" data-act="push" data-arg="evolution" data-id="${r.id}">Evolution…</button></p>`
      : `<p class="pk-muted">${name(r)} has no further evolution. It stays a valued resident.</p>`;
    return `<div class="pk-card">
        <div class="pk-profile">${sprR(r, 96, { scale: 3 })}
          <div class="grow">${G.UI.typeChips(S.types(r.dex))}${shinyChip(r)}${r.legend ? ` <span class="pk-chip ok" data-guardian-chip>${ico("icon-legend", 12, "", "crown")} Guardian</span>` : ""}<p class="pk-muted">${persIco(r.pers)}${r.pers} · ${roleIco(r.role)}${r.role} · ${status}</p>
            ${r.shiny ? `<p class="pk-muted">${r.shinyKept ? `A shiny, but ${esc(S.name(r.dex))} has no shiny sheets yet: it shows in normal colours and keeps its shine for a later form.` : "A shiny: only its colours are special. Friendship and park skill are the same as any other."}</p>` : ""}
            ${bar("Stamina", r.stamina * 10, `${Math.floor(r.stamina)}/${P.MAX_STAMINA}`)}${bar("Happiness", r.happy, r.happy)}${bar("Friendship", r.friend, Math.floor(r.friend))}</div></div>
        ${nickBlock(r)}
        ${BondUI.profileBlock(p, r)}
        ${FacUI.profileBlock(p, r)}
        ${MsUI.profileBlock(p, r)}
        <p><b>${sk.name}</b>: ${sk.text}</p>
        ${r.legend ? `<p class="pk-muted" data-guardian-note>${name(r)} stays by its own choice and guards ${esc(pk.name)}: it does not work, go on expeditions, move to another park, evolve or have eggs, and it is never released. It can rest in Storage.</p>` : ""}
        <p class="pk-muted">Lives in ${esc(pk.name)}. ${esc(fit.text)}</p>
        <p class="pk-muted">Happiness follows the park's health (${hl.label}, ${hl.overall}%). On duty it recovers stamina at half speed.</p>
        <div class="pk-actions">${away(r) ? "" : r.legend ? "" : dutyBtn + (p.expedition ? "" : teamBtn) + moveBtn}${storeBtn}${dexBtn}</div>${storeWhy}
        ${NurseryUI.profileBlock(p, r)}${evo}${EvUI.bonding(p, r)}</div>`;
  }
  /** One line on what a release pays and why it may pay less (the repeat row and the daily limit of Economy.RELEASE). */
  function rewardNote(rw, speciesName) {
    const R = E.RELEASE;
    const parts = [];
    if (rw.first)
      parts.push(`first release of ${speciesName}: +${rw.first} bonus`);
    else if (rw.mul < 1)
      parts.push(
        rw.mul === 0
          ? `${speciesName} has been released ${rw.prior} times: no more research from this species`
          : `${speciesName} has been released ${rw.prior} ${rw.prior === 1 ? "time" : "times"} before: it pays x${rw.mul}`,
      );
    const cap = Math.round(R.dailyCap * P.Facilities.releaseMods(p).capMul); // the Conservation Office raises it (1 without one)
    if (rw.capped || (rw.left <= 0 && rw.scaled > 0))
      parts.push(
        `the daily limit of ${cap} research from releases is reached today, so it pays ${rw.rp}`,
      );
    else if (rw.left < cap)
      parts.push(
        `${rw.left} of today's ${cap} release research is still open`,
      );
    if (P.Facilities.releaseMods(p).rpMul > 1 && rw.scaled > 0) parts.push(FacUI.officeNote(p).replace(/\.$/, ""));
    return parts.length
      ? `<p class="pk-muted">${esc(parts.join("; "))}.</p>`
      : "";
  }

  /** Evolution popup of one resident: its branches, conditions and the way to meet them. */
  function evolutionBody(id) {
    const r = P.find(p, id);
    return r ? `<div class="pk-card">${EvUI.panel(p, r)}</div>` : null;
  }

  function rosterCells(act, pick) {
    return `<div class="pk-grid">${here()
      .map((r) => {
        const dis = pick ? !pick(r) : false;
        return `<button class="pk-cell ${R.selected === r.id && act === "select" ? "on" : ""} ${tired(r) || away(r) ? "tired" : ""}" data-act="${act}" data-id="${r.id}" ${dis ? "disabled" : ""}>
          ${r.job ? '<span class="dot" title="On duty"></span>' : ""}${sprR(r, 56, { scale: 2, h: 52 })}<div>${name(r)}${shinyBadge(r, 12)}</div>${pips(r)}
          <div class="pk-muted">${away(r) ? "away" : roleIco(r.role, 12) + esc(r.role)}</div></button>`;
      })
      .join("")}</div>`;
  }

  /** The farewell log: the Pokémon released into the wild, newest first (kept by the park, at most Economy.RELEASE.logMax). */
  function releasedCard() {
    if (!p.released.length) return "";
    const items = p.released
      .slice()
      .reverse()
      .map((e) => {
        const pk = e.parkId ? P.parkOf(p, e.parkId) : null;
        return `<li>${esc(e.name)}${e.name === S.name(e.dex) ? "" : ` <span class="pk-muted">(${esc(S.name(e.dex))})</span>`} <span class="pk-muted">${e.at ? new Date(e.at).toLocaleDateString() : ""}${pk ? " · " + esc(pk.name) : ""}</span></li>`;
      })
      .join("");
    return `<details class="pk-why"><summary>Released into the wild (${p.stats.released})</summary><ul>${items}</ul></details>`;
  }

  /** Residents popup: the jobs and the roster of the park on screen; a resident opens its profile on top. */
  function residentsBody() {
    const c = St.capacity(p);
    return `<div class="pk-actions pk-links"><button type="button" class="btn small" data-act="push" data-arg="storage" aria-label="Storage, ${c.used} of ${c.total} slots used">${ico("storage", 16)} Storage <span class="pk-chip">${c.used}/${c.total}</span></button>${NurseryUI.residentsLink(p, cur())}${LinkUI.residentsLink()}</div>${jobsCard()}<div class="pk-card"><h3>Residents <span class="pk-muted">${here().length} in ${esc(cur().name)}</span></h3>${
      here().length
        ? `<p class="pk-muted">Select a Pokémon to see its profile.</p>${rosterCells("select")}`
        : '<p class="pk-muted">Nobody lives here yet. Move residents in from another park or lead an expedition from here.</p>'
    }${releasedCard()}</div>`;
  }

  /** Waiting for a home popup: the newcomers that have no park yet. */
  function homeBody() {
    return p.pending.length
      ? pendingCard()
      : '<p class="pk-muted">Nobody is waiting for a home right now.</p>';
  }

  // ---------------- popup contents: the park ----------------

  /**
   * Park popup: the park switcher (one chip per park), the numbers at a glance, first steps, habitat health with the
   * reasons, and the way to the other park popups. The popup is the single home of the parks: a chip switches the park in
   * place and the content below follows.
   */
  function parkBody() {
    const pk = cur(),
      s = P.summary(p, pk),
      hl = H.health(p, pk),
      rk = E.rankInfo(p.rep);
    return (
      switcherHtml() +
      nextUpCard() + // what to do now comes first: on a phone everything below is a scroll away
      goalsCard(!!nextUpOn()) +
      (GoalsUI ? GoalsUI.card(p) : "") +
      BondUI.partnerCard(p) +
      strip(
        stat(
          "Health",
          `<span class="pk-badge ${lvl(s.overall)}">${esc(s.label)}</span> ${s.overall}%`,
        ),
        stat("Size", `${s.size.step}/${s.size.max}`),
        stat("Space", `${s.used}/${s.max}`),
        stat("Land", `${s.land.used}/${s.land.total}`),
        stat(
          "Upkeep",
          `<span class="pk-chip ${s.upkeep.short ? "no" : "ok"}">${esc(s.upkeep.label)}</span>`,
        ),
        stat("Residents", here().length),
        stat(
          "Reputation",
          `${Math.floor(p.rep)}${rk.next ? ` <small class="pk-muted">/ ${rk.next.at}</small>` : ""}`,
        ),
      ) +
      habitatCard(hl) +
      RequestsUI.parkCard(p, pk) +
      NurseryUI.parkCard(p, pk) +
      ResearchUI.parkCard(p, pk) +
      LegendsUI.parkCard(p) +
      LinkUI.parkCard() +
      `<div class="pk-actions pk-links">
          <button type="button" class="btn small" data-act="goto" data-arg="environment">Environment…</button>
          <button type="button" class="btn small" data-act="goto" data-arg="land">Land and buildings…</button>
          <button type="button" class="btn small" data-act="goto" data-arg="residents">Residents…</button></div>`
    );
  }
  const environmentBody = () =>
    backLink("park", "Park") + environmentCard(H.health(p, cur()));
  const landBody = () =>
    backLink("park", "Park") + expandCard() + landCard(H.health(p, cur())) + ResearchUI.landCard(p, cur()) + FacUI.landCard(p, cur());

  /**
   * The park switcher at the top of the Park popup: one chip per park (biome emblem, name, a health dot and, when that park
   * has something to do, an alert dot) and "+ New park". Colour is never the only signal: the dots have text for a screen
   * reader and the chip's label says the health and what is waiting. A chip switches the park in place.
   */
  function switcherHtml() {
    const chips = p.parks.map((pk) => {
      const s = P.summary(p, pk),
        on = pk.id === cur().id,
        al = parkAlert(pk);
      const todo = [
        al.upkeep ? "upkeep short" : "",
        al.waiting
          ? `${al.waiting} ${al.waiting === 1 ? "newcomer" : "newcomers"} waiting for a home`
          : "",
        al.req ? `${al.req} visitor ${al.req === 1 ? "request" : "requests"} to claim` : "",
      ].filter(Boolean);
      const label = `${pk.name}, ${s.biome.name}, health ${s.label} ${s.overall} percent${todo.length ? ", " + todo.join(", ") : ""}${on ? ", showing now" : ""}`;
      return `<button type="button" class="pk-chip-park ${on ? "on" : ""}" data-act="park-switch" data-arg="${pk.id}" data-park="${pk.id}" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(`${s.biome.name} · health ${s.label}${todo.length ? " · " + todo.join(", ") : ""}`)}">
          ${emb(s.biome, 20)}<span class="pk-cp-name">${esc(pk.name)}</span>
          <i class="pk-dot ${lvl(s.overall)}" data-dot="health" aria-hidden="true"></i>${al.any ? '<i class="pk-dot alert" data-dot="alert" aria-hidden="true"></i>' : ""}</button>`;
    });
    if (p.parks.length < E.MAX_PARKS) {
      const need = E.nextPark(p);
      chips.push(
        `<button type="button" class="pk-chip-park add ${need.ok ? "" : "locked"}" data-act="push" data-arg="unlock" aria-label="New park: needs rank ${need.rank} and ${need.cost} coins. ${need.ok ? "Available" : "Locked"}" title="Rank ${need.rank} · ${need.cost} coins">+ New park</button>`,
      );
    }
    return `<div class="pk-switcher" role="group" aria-label="Your parks (${p.parks.length} of ${E.MAX_PARKS}). Coins, berries and the team are shared.">${chips.join("")}</div>`;
  }

  /** The park's news (js/park/changelog.js): the newest entry open, the others folded; English only, like the rest of the park page. */
  function newsCard() {
    const list = (P.Changelog || []).slice(0, 12);
    if (!list.length) return "";
    const sec = (label, lines) => (lines && lines.length ? `<h4>${label}</h4><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "");
    const entry = (e, i) =>
      `<details class="pk-why" ${i === 0 ? "open" : ""}><summary>${esc(e.d)} · ${esc(e.title)}</summary>${sec("New", e.new)}${sec("Changed", e.chg)}${sec("Fixed", e.fix)}</details>`;
    return `<div class="pk-card" data-park-news><h3>What's new in the park</h3>${list.map(entry).join("")}</div>`;
  }

  /** Account and resources popup: the shared resources, reputation rank, and the account actions. */
  function statusBody() {
    const rk = E.rankInfo(p.rep);
    const acct = G.DB.guest ? "Guest (not saved)" : esc(G.DB.user || "");
    const toNext = rk.next
      ? `${Math.floor(p.rep)}/${rk.next.at} to ${esc(rk.next.name)}`
      : "top rank";
    return `<div class="pk-card"><h3>Resources <span class="pk-muted">shared by all parks</span></h3>
        <div class="pk-res">
          <span>${ico("coin")} ${Math.floor(p.coins)} coins</span><span>${ico("berry")} ${Math.floor(p.berries)} berries</span>
          <span>${ico("ball")} ${BL.total(p)} balls</span><span>${ico("book")} ${Math.floor(p.rp)} research</span></div>
          <p class="pk-muted">${BL.TIERS.map((t) => `${ico(BL.BALLS[t].icon, 14)} ${BL.stock(p)[t]} ${BL.BALLS[t].short}`).join(" · ")}. Better balls raise the catch odds; Great and Ultra Balls are made at the Workshop.</p>
          <p class="pk-muted" data-research-note>Research is spent in the Research Lab (rank ${P.ResearchConfig.LAB.rank}, ${P.ResearchConfig.LAB.cost} coins), which opens the research tree of permanent bonuses.</p></div>
        <div class="pk-card"><h3>Reputation <span class="pk-muted">rank ${rk.n}</span></h3>
          <p><b>${esc(rk.name)}</b></p>
          <div class="pk-rep wide"><span class="bar"><i style="width:${rk.pct}%"></i></span></div>
          <p class="pk-muted">Reputation ${Math.floor(p.rep)} · ${toNext}. Rank unlocks more parks, specialist staff and seasonal events. It is earned from new residents, catches, expedition returns and thriving parks.</p></div>
        ${EventsUI ? EventsUI.accountSection(p) : ""}
        ${ProjectsUI ? ProjectsUI.card(p) : ""}
        ${P.Audio ? P.Audio.settingsHtml() : ""}
        ${TrainerUI.accountCard(p)}
        ${newsCard()}
        ${BondUI.accountCard(p)}
        ${LinkUI.accountCard()}
        ${languageCard()}
        <div class="pk-card"><h3>Account</h3><p class="pk-muted" translate="no">${acct}</p>
          <div class="pk-actions">${G.DB.mode === "cloud" && !G.DB.guest ? '<button type="button" class="btn small" data-act="save">Save</button>' : ""}
            <button type="button" class="btn small ghost" data-act="logout">Log out</button></div></div>`;
  }

  /** The language of the page (js/core/i18n.js, the same ps.lang choice as PokéSurvivor): the names of the languages are never translated. */
  function languageCard() {
    if (!G.I18n || !G.I18n.choices) return "";
    return `<div class="pk-card" data-lang-card><h3>Language</h3>
      <div class="chips set-chips" translate="no">${G.I18n.choices.map(([v, l]) => `<button type="button" class="chip ${G.I18n.lang === v ? "on" : ""}" data-act="lang" data-arg="${v}" aria-pressed="${G.I18n.lang === v}">${esc(l)}</button>`).join("")}</div>
      <p class="pk-muted">Saved on this device and shared with PokéSurvivor. The page reloads; a text that is not translated yet stays in English.</p></div>`;
  }

  // ---------------- popup contents: the expedition (team, pack, departure, trip, report, region) ----------------

  /** The three slots of the team: a filled one opens the profile of its Pokémon, an empty one opens the roster on top. */
  function teamSlots(team, locked) {
    return [0, 1, 2]
      .map((i) => {
        const r = team[i];
        if (!r)
          return `<div class="pk-slot"><span class="grow pk-muted">Empty slot ${i + 1}.</span>${locked ? "" : '<button type="button" class="btn small" data-act="push" data-arg="pick">Choose a Pokémon…</button>'}</div>`;
        const ready = r.stamina >= X.MIN_STAMINA;
        const elsewhere =
          r.park !== cur().id
            ? ` · lives in ${parkName(r.park)}: move it to ${esc(cur().name)} first`
            : "";
        const state = locked
          ? '<span class="pk-chip">On the trail</span>'
          : `<span class="pk-chip ${ready ? "ok" : "no"}">${ready ? "Ready" : "Too tired"}</span>`;
        return `<div class="pk-slot full"><button type="button" class="pk-slot-open" data-act="select" data-id="${r.id}" aria-label="Open the profile of ${esc(P.nameOf(r))}">${sprR(r, 48, { scale: 1 })}
            <span class="grow"><b>${name(r)}</b>${shinyBadge(r, 12)} <span class="pk-chip">${roleIco(r.role, 12)}${esc(r.role)}</span> ${state}<br>
            <span class="pk-muted">Stamina ${Math.floor(r.stamina)}/${P.MAX_STAMINA}${ready || locked ? "" : ` (needs ${X.MIN_STAMINA} to depart)`}${elsewhere}</span></span></button>
          ${locked ? "" : `<button type="button" class="btn small ghost" data-act="team-del" data-id="${r.id}" aria-label="Remove ${esc(P.nameOf(r))} from the team">Remove</button>`}</div>`;
      })
      .join("");
  }

  /** Roles the team covers, and which of the walk's obstacles its types can open (with the types that would). */
  function rolesCard(team) {
    const roles = Object.keys(S.ROLES)
      .map((k) => {
        const has = team.some((r) => r.role === k);
        return `<p><span class="pk-chip ${has ? "ok" : "no"}">${has ? "Ready" : "Missing"}</span>${roleIco(k, 16)}<b>${k}</b> <span class="pk-muted">${S.ROLES[k]}</span></p>`;
      })
      .join("");
    const types = new Set(team.flatMap((r) => S.types(r.dex)));
    const obstacles = Object.values(G.Explore.Config.OBSTACLES)
      .map((o) => {
        const by = Object.keys(o.clear).filter((t) => types.has(t));
        const how = by.length
          ? `opened by ${by.map((t) => G.U.TYPE_NAME[t]).join(", ")}`
          : `needs ${o.short}${o.soft ? " (a Tool also works)" : ""}`;
        return `<li><span class="pk-chip ${by.length ? "ok" : o.soft ? "" : "no"}">${by.length ? "Open" : "Closed"}</span> ${esc(o.name)} <span class="pk-muted">${esc(how)}</span></li>`;
      })
      .join("");
    return `<div class="pk-card"><h3>Team roles and type coverage</h3>${roles}
      <p class="pk-muted">A balanced team is reliable; a specialised one is riskier. Nothing here is required.</p>
      <details class="pk-why"><summary>Type coverage: ${types.size ? [...types].map((t) => G.U.TYPE_NAME[t]).join(", ") : "no types yet"}</summary>
        <p class="pk-muted">Obstacles on the trail open when a healthy member has a matching type.</p><ul class="pk-limits">${obstacles}</ul></details></div>`;
  }

  /** The balls the next trip packs: the player's choice, cut down to what the park holds and to the pack limits. */
  const packChoice = () =>
    BL.cleanPack(packWant || BL.defaultPack(p), BL.stock(p));
  /** The extra supplies the next trip packs on top of the free field kit (bag.js). */
  const supplyChoice = () =>
    Bg.cleanPack(supplyWant || Bg.emptyPack(), Bg.supplies(p));
  /** "Poké Balls to pack" and "Supplies to pack": steppers up to the limits, and the way to the Bag. */
  function packCard() {
    const want = packChoice(),
      st = BL.stock(p),
      left = BL.PACK.total - BL.sum(want);
    const rows = BL.TIERS.map((t) => {
      const bl = BL.BALLS[t],
        max = Math.min(st[t], BL.PACK.perTier[t], want[t] + left);
      return `<div class="pk-packrow"><span class="grow">${ico(bl.icon, 24)} <b>${esc(bl.name)}</b> <span class="pk-muted">${esc(BL.bonusText(t))} · you have ${st[t]}</span></span>
        <span class="pk-step"><button type="button" class="btn small" data-act="pack" data-arg="${t}:-1" aria-label="Pack one fewer ${esc(bl.name)}" ${want[t] < 1 ? "disabled" : ""}>−</button><b aria-live="polite" aria-label="${want[t]} ${esc(bl.name)}s packed">${want[t]}</b><button type="button" class="btn small" data-act="pack" data-arg="${t}:1" aria-label="Pack one more ${esc(bl.name)}" ${want[t] >= max ? "disabled" : ""}>+</button></span></div>`;
    }).join("");
    const sup = supplyChoice();
    const supRows = Bg.SUPPLY_IDS.map((k) => {
      const d = Bg.defOf(k),
        n = Bg.count(p, k),
        max = Math.min(n, d.packMax);
      return `<div class="pk-packrow"><span class="grow">${ico(d.icon, 24, d.name, d.fb)} <b>${esc(d.name)}</b> <span class="pk-muted">${esc(d.walk.replace("On the trail: ", ""))} · you have ${n}</span></span>
        <span class="pk-step"><button type="button" class="btn small" data-act="pack-sup" data-arg="${k}:-1" aria-label="Pack one fewer ${esc(d.name)}" ${sup[k] < 1 ? "disabled" : ""}>−</button><b aria-live="polite" aria-label="${sup[k]} ${esc(d.name)} packed">${sup[k]}</b><button type="button" class="btn small" data-act="pack-sup" data-arg="${k}:1" aria-label="Pack one more ${esc(d.name)}" ${sup[k] >= max ? "disabled" : ""}>+</button></span></div>`;
    }).join("");
    const food = Math.min(X.PACK.berries, Math.floor(p.berries));
    return `<div class="pk-card" id="pk-pack"><h3>Pack <span class="pk-muted">${BL.sum(want)}/${BL.PACK.total} balls</span></h3>
      <p class="pk-muted">${food} ${food === 1 ? "berry is" : "berries are"} packed from the shared stock (up to ${X.PACK.berries}), plus a free field kit. What you throw or use is spent; the rest stays in the park.</p>
      <h4>Balls to pack</h4>
      <p class="pk-muted">Bring up to ${BL.PACK.total} balls in all, any mix of tiers (one Master Ball at most). Better balls raise the catch odds.</p>${rows}
      <h4>Supplies to pack</h4>
      <p class="pk-muted">Up to ${BC_PACKMAX()} of each on top of the free kit (${Object.entries(
        X.FIELD_KIT,
      )
        .map(([k, n]) => `${n} ${k}`)
        .join(", ")}). Only what the walk uses is spent.</p>${supRows}
      <p class="pk-muted" data-pocket-note>In the walk, press <b>I</b> (or tap the Pocket button) to see what you carry in and what you gathered; tap a berry, medicine or bait row there to use it.</p>
      <div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="bag">${ico("bag", 14)} Bag…</button></div></div>`;
  }
  const BC_PACKMAX = () => P.BagConfig.SUPPLIES.medicine.packMax;

  /** The packed pack of a trip in progress, read-only. */
  function packedCard(exp) {
    const t = exp.pack.tiers,
      sp = exp.pack.supplies || {};
    const bits = [
      `${exp.pack.berries} ${exp.pack.berries === 1 ? "berry" : "berries"}`,
      ...BL.TIERS.filter((k) => t[k]).map(
        (k) => `${t[k]} ${BL.BALLS[k].name}${t[k] > 1 ? "s" : ""}`,
      ),
      ...Bg.SUPPLY_IDS.filter((k) => sp[k]).map(
        (k) => `${sp[k]} ${Bg.nameOf(k).toLowerCase()}`,
      ),
    ];
    return `<div class="pk-card"><h3>Pack</h3><p>${esc(bits.join(", ") || "Nothing but the free field kit")}.</p>
      <p class="pk-muted">The pack was fixed when the team set out. The Bag shows what is left at home.</p>
      <div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="bag">${ico("bag", 14)} Bag…</button></div></div>`;
  }

  /**
   * The departure: the button, and the reason right under it whenever it is off (low stamina, a newcomer without a home, a
   * team that is not three...). The reason is also the button's description, and a waiting newcomer links to its popup.
   */
  let leadWant = false; // the Rare lead switch of the Expedition popup (rank 4): this trip is built around one rare Pokémon
  /** The Rare lead choice above the Start button: a switch at rank 4 (with what is left to earn today), a one-line promise at rank 3. */
  function leadChoice(check) {
    const L = G.Park.GoalsConfig.LEAD,
      rk = E.rank(p.rep);
    if (rk < L.minRank - 1) return "";
    if (rk < L.minRank) return `<p class="pk-muted" data-lead-teaser>At reputation rank ${L.minRank} a team can follow a <b>rare lead</b>: a trail built around one rare Pokémon.</p>`;
    const left = P.Goals ? P.Goals.leadToday(p).left : 0;
    return `<div class="pk-actions"><button type="button" class="btn small ${leadWant ? "gold" : ""}" data-act="lead-toggle" aria-pressed="${leadWant}" ${check.ok ? "" : "disabled"}>Rare lead trip: ${leadWant ? "on" : "off"}</button></div>
      <p class="pk-muted" data-lead-note>${leadWant ? "Every rare Pokémon slot of the trail is open and finding the rare one is the trip's objective (Rare lead)." : "A trail built around one rare Pokémon, finding it is the objective."} ${left ? `Finding it pays ${L.rp} research and ${L.rep} reputation (${left} more today).` : "Today's leads are paid already; a lead is still a good trail."}</p>`;
  }

  function departCard(locked, check) {
    const region = B.region(cur().biome);
    if (locked)
      return `<div class="pk-card"><p class="pk-muted" id="pk-go-why">Your team is out on an expedition: the roster is locked until it is back.</p></div>`;
    const why = check.ok
      ? `You walk the trail yourself. Packed from the shared stock: up to ${X.PACK.berries} berries and ${X.PACK.balls} balls (you choose the tiers above), plus a free field kit and what you pack from the Bag. Region: ${region.name}.`
      : check.why;
    return `<div class="pk-card">${leadChoice(check)}<button type="button" class="btn gold" data-act="depart" aria-describedby="pk-go-why" ${check.ok ? "" : "disabled"}>${leadWant && X.canLead(p).ok ? "Start rare lead trip" : "Start expedition"} from ${esc(cur().name)}</button>
      <p class="${check.ok ? "pk-muted" : "pk-why-off"}" id="pk-go-why" ${check.ok ? "" : 'role="status"'}>${esc(why)}</p>
      ${!check.ok && p.pending.length ? '<div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="home">Waiting for a home…</button></div>' : ""}</div>`;
  }

  /** Roster popup (on top of Expedition): picking a Pokémon adds it and returns to Expedition. */
  function pickBody() {
    return here().length
      ? `<p class="pk-muted">Pick a Pokémon from ${esc(cur().name)} for the team. Tired Pokémon cannot depart.</p>${rosterCells("team-add", (r) => !onTeam(r) && p.team.length < 3 && !tired(r))}`
      : '<p class="pk-muted">Nobody lives here yet.</p>';
  }

  // ---------------- popup contents: expedition ----------------

  /** "3 berries · 10 coins": what a trip brought home. */
  function gotHtml(g) {
    const bits = [
      g.berries ? `<span>${ico("berry")} ${g.berries}</span>` : "",
      g.coins + g.sold ? `<span>${ico("coin")} ${g.coins + g.sold}</span>` : "",
      g.rp ? `<span>${ico("book")} ${g.rp}</span>` : "",
      // Herbs, ore and wood went into the Bag (the part that did not fit was sold: it is in the coins above).
      ...Object.keys(g.mats || {})
        .filter((k) => g.mats[k])
        .map(
          (k) =>
            `<span title="${esc(Bg.nameOf(k))}">${ico(Bg.defOf(k).icon, 16, Bg.nameOf(k), Bg.defOf(k).fb)} ${g.mats[k]}</span>`,
        ),
      g.balls
        ? `<span>${ico("ball")} ${g.balls}${g.ballTiers && g.ballTiers.great ? ` (${g.ballTiers.great} Great)` : ""}</span>`
        : "",
    ].filter(Boolean);
    return bits.join(" ") || '<span class="pk-muted">nothing this time</span>';
  }
  const itemsHtml = (items) =>
    Object.keys(items || {})
      .map(
        (id) =>
          ` <span>${itm(id, 20)} ${esc(Ev.itemName(id))}${items[id] > 1 ? " ×" + items[id] : ""}</span>`,
      )
      .join("");

  // ---------------- the catch scene ----------------
  // The scene is part of the walk (not a popup) but follows the popups' conventions: real buttons, text alternatives,
  // 44px targets on touch (css/park.css) and the readable font for sentences. Every action has a NOTE (catch-help.js): a
  // tooltip on hover or keyboard focus (aria-describedby points at the same words), and an (i) button for touch.

  const BL = P.Balls,
    CH = P.CatchHelp;
  let koAsk = 0; // the confirm step of Knock out is showing (1); a SHINY has a second, stronger step (2)
  let helpOpen = false; // the Help panel of the scene is open
  let tipPinned = ""; // the note an (i) tap keeps open
  let packWant = null; // the balls chosen for the next trip ({ tier: n }), null = the default pack
  let notes = {}; // the notes of the scene on screen (key -> note): the tooltip reads them
  let guide = { primary: "", keys: [] }; // the "what to do" line of the scene on screen
  let uidN = 0;
  let lastInput = "key"; // 'pointer' | 'key': a focus that comes from a click does not pop a tooltip up
  const noteId = (key) => `pk-n-${key.replace(/[^a-z0-9]+/gi, "-")}-${uidN++}`;
  const pct = (v) => Math.round(v * 100);

  /** One action button: the button, its (i) button and the words a screen reader hears. A closed action stays focusable (aria-disabled) so its note can say why. */
  function actBtn(key, html, o = {}) {
    const n = notes[key];
    if (!n) return "";
    const id = noteId(key);
    const pri = key === guide.primary;
    const cls = [
      "btn",
      "small",
      o.cls || "",
      n.ok ? "" : "is-off",
      pri ? "pk-pri" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const chip =
      pri && n.ok ? ' <span class="pk-chip ok">suggested</span>' : "";
    return `<span class="pk-act"><button type="button" class="${cls}" data-act="${o.act}"${o.attrs || ""} data-note="${key}" aria-describedby="${id}"${n.ok ? "" : ` aria-disabled="true" data-why="${esc(n.why)}"`}>${html}${chip}</button><button type="button" class="pk-info" data-act="info" data-arg="${key}" aria-label="About ${esc(n.title)}" aria-expanded="${tipPinned === key}">i</button><span id="${id}" class="pk-sr">${esc(n.text)}</span></span>`;
  }

  /** The tooltip's content: the note of one action. */
  function tipHtml(n) {
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : "");
    return `<div class="pk-tip-h"><b>${esc(n.title)}</b>${n.ok ? "" : ' <span class="pk-chip no">Not now</span>'}</div><p>${esc(n.what)}</p>
        <dl>${row("Cost", n.cost)}${row("Cooldown", n.cooldown)}${row("Works best", n.best)}${row("Works worst", n.worst)}${row("Against this Pokémon", n.type)}${row(n.oddsLabel || "Catch odds", n.odds)}${n.preview.length ? `<dt>Expected</dt><dd>${n.preview.map(esc).join("<br>")}</dd>` : ""}</dl>${n.ok ? "" : `<p class="pk-tip-why">${esc(n.why)}</p>`}`;
  }

  /** The tooltip element: one, on the body (above the catch scene, never clipped by its scrolling box). */
  function tipBox() {
    let t = $("pk-tip");
    if (!t) {
      t = document.createElement("div");
      t.id = "pk-tip";
      t.className = "pk-tip";
      t.setAttribute("role", "tooltip");
      t.hidden = true;
      document.body.appendChild(t);
    }
    return t;
  }
  const tipVisible = () => !!$("pk-tip") && !$("pk-tip").hidden;
  function hideTip() {
    tipPinned = "";
    const t = $("pk-tip");
    if (t) t.hidden = true;
    document
      .querySelectorAll(".pk-info[aria-expanded='true']")
      .forEach((b) => b.setAttribute("aria-expanded", "false"));
  }
  /** Shows the note `key` next to the action that `el` belongs to: above it, or below when there is no room. */
  function showTip(el, key) {
    const n = notes[key];
    if (!n) return;
    const t = tipBox();
    t.innerHTML = tipHtml(n);
    t.dataset.key = key;
    t.hidden = false;
    const a = (el.closest && el.closest(".pk-act")) || el,
      r = a.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth || 360,
      vh = window.innerHeight || 640;
    const tw = Math.min(340, vw - 16);
    t.style.width = tw + "px";
    t.style.left =
      Math.round(
        Math.max(8, Math.min(vw - tw - 8, r.left + r.width / 2 - tw / 2)),
      ) + "px";
    const th = t.offsetHeight;
    let top = r.top - th - 8;
    if (top < 8) top = r.bottom + 8;
    t.style.top = Math.round(Math.max(8, Math.min(top, vh - th - 8))) + "px";
  }
  /** The (i) button: a tap keeps the note open (touch has no hover); a second tap closes it. */
  function toggleInfo(el) {
    const key = el.dataset.arg;
    if (tipPinned === key) return hideTip();
    hideTip();
    tipPinned = key;
    showTip(el, key);
    el.setAttribute("aria-expanded", "true");
  }
  /** Hover and keyboard focus show the note, leaving hides it (delegated: the scene is redrawn after every action). */
  function installTips() {
    const noteEl = (t) => (t && t.closest ? t.closest("[data-note]") : null);
    document.addEventListener(
      "pointerdown",
      () => (lastInput = "pointer"),
      true,
    );
    document.addEventListener("keydown", () => (lastInput = "key"), true);
    document.addEventListener("pointerover", (e) => {
      const el = noteEl(e.target);
      // A phone has no hover: a stray mouse event after a tap or a scroll must not pop a note up (the (i) buttons are for touch).
      const noHover =
        window.matchMedia && window.matchMedia("(hover: none)").matches;
      if (el && e.pointerType !== "touch" && !tipPinned && !noHover)
        showTip(el, el.dataset.note);
    });
    document.addEventListener("pointerout", (e) => {
      const el = noteEl(e.target);
      if (
        el &&
        !tipPinned &&
        !el.contains(e.relatedTarget) &&
        document.activeElement !== el
      )
        hideTip();
    });
    document.addEventListener("focusin", (e) => {
      const el = noteEl(e.target);
      if (el && lastInput === "key" && !tipPinned) showTip(el, el.dataset.note);
    });
    document.addEventListener("focusout", (e) => {
      if (noteEl(e.target) && !tipPinned) hideTip();
    });
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && tipVisible()) hideTip();
      },
      true,
    );
    document.addEventListener("scroll", () => tipVisible() && hideTip(), true);
  }

  /** The scene's header and the temper chip, as before: an unknown temper stays unknown until it is observed or a Scout is along. */
  function encounterHead(exp, known) {
    const enc = exp.enc,
      tm = S.TEMPERS[enc.temper];
    const team = exp.team.map((id) => P.find(p, id)).filter(Boolean);
    const allies = team
      .map(
        (
          r,
        ) => `<button type="button" class="pk-ally ${r.id === actorId ? "on" : ""} ${C.staOf(exp, r) < 1 ? "tired" : ""}" data-act="actor" data-id="${r.id}" aria-pressed="${r.id === actorId}">
          ${sprR(r, 64, { scale: 2, dir: 2, key: "ally-" + r.id })}<div>${name(r)}</div>${pips(r, 5, C.staOf(exp, r))}</button>`,
      )
      .join("");
    return `<div class="pk-head"><h3>${enc.ambushed ? "Ambush! " : ""}Wild ${enc.shiny ? "shiny " : ""}${S.name(enc.dex)} ${enc.shiny ? `<span class="pk-chip shiny" role="status">${ico("shiny", 14)} Shiny</span> ` : ""}<span class="pk-muted">Lv ${enc.lvl}</span></h3>${enc.over ? "" : `<button type="button" class="btn small ghost" data-act="help" aria-expanded="${helpOpen}" aria-controls="pk-help">${AUI ? AUI.only("help", 14) : ""} Help</button>`}</div>
        <div class="pk-scene${enc.shiny ? " shiny" : ""}" id="pk-scene" data-scene="${P.parkOf(p, exp.park).biome}"><div class="pk-team">${allies}</div>
          <div class="pk-foe" id="pk-foe">${spr(enc.dex, 128, { scale: 3, dir: 6, h: 120, key: "foe", shiny: !!enc.shiny })}${enc.shiny ? '<div class="pk-sparkle" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ""}</div>${enc.shiny ? `<span class="pk-badge-shiny" aria-hidden="true">${ico("badge-shiny", 28)}</span>` : ""}</div>
        ${G.UI.typeChips(S.types(enc.dex))} <span class="pk-chip">${known && AUI ? AUI.ico(AUI.temper(enc.temper), 14) + " " : ""}${known ? tm.label : "Unknown temper"}</span>${enc.group ? ` <span class="pk-chip" data-pack>Leads ${enc.group.n} ${esc(S.name(enc.group.dex))}</span>` : ""}${enc.ambushed ? ' <span class="pk-chip no">Ambushed</span>' : ""}${enc.calmed ? ' <span class="pk-chip ok">Calmed</span>' : ""}`;
  }

  /** The end of the scene: what happened, and (for a knock out) that it is NOT a catch and what the team got. */
  function encounterOver(exp, head) {
    const enc = exp.enc;
    const text = {
      caught: `${enc.shiny ? "The shiny " : ""}${S.name(enc.dex)} decided to follow you home!`,
      fled: enc.shiny ? "It was a shiny, and it got away. You learned something about it, and the Shiny Sign grows a little: the next one will come sooner." : "It got away, but you learned something about it.",
      left: "You backed away. You noted some clues for next time.",
      calmed: "It stays calm. You noted some details.",
      observed: "You noted some details and left it in peace.",
      knocked: `${enc.shiny ? "The shiny " : ""}${S.name(enc.dex)} fainted, woke up and ran off${enc.shiny ? " for good. The Shiny Sign grows a little for next time" : ""}. It was not caught.`,
    }[enc.over];
    const k = enc.ko;
    const koLine = k
      ? `<p class="pk-ko-got"><b>Knocked out: no catch.</b> The team got ${ico("book", 14)} +${k.rp} research, ${ico("berry", 14)} +${k.berries} berries and ${ico("up", 14)} +${k.xp} experience each. They are paid when the trip ends.${k.prior ? ` It pays less each time: ${S.name(enc.dex)} was knocked out ${k.prior} ${k.prior === 1 ? "time" : "times"} before.` : ""}</p>`
      : "";
    return `<div class="pk-card">${head}<p><b>${enc.over === "caught" ? "Caught!" : enc.over === "knocked" ? "Knocked out" : "Encounter over"}</b> ${esc(encMsg || text)}</p>${koLine}
          <p class="pk-muted">${enc.over === "caught" ? `${S.name(enc.dex)} will move into ${parkName(exp.park)} when you get home, if there is room.` : "Nothing is lost: the walk notes a clue and the sighting."}</p>
          <div class="pk-actions"><button type="button" class="btn gold" data-act="continue">Continue the walk</button></div></div>`;
  }

  /** The Knock out block: the button (highlighted when there are no balls) or, after pressing it, the confirm step. */
  function knockoutBlock(exp, ko) {
    const enc = exp.enc,
      r = ko.reward;
    if (koAsk && ko.ok) {
      const reward = `<p>The team gets ${ico("book", 14)} +${r.rp} research, ${ico("berry", 14)} +${r.berries} berries and ${ico("up", 14)} +${r.xp} experience each${r.prior ? ` (less: it was knocked out ${r.prior} ${r.prior === 1 ? "time" : "times"} before)` : ""}.${ko.mode === "attrition" ? ` It is still strong, so every member who acts loses ${P.CatchConfig.KO.attritionStamina} stamina.` : ""}</p>`;
      if (enc.shiny) {
        // A SHINY gets a stronger confirmation, in two steps: it says plainly that it will leave and will not be caught, and the
        // safe choice is the first button (focused).
        return `<div class="pk-confirm shiny" role="alertdialog" aria-labelledby="pk-ko-h" aria-describedby="pk-ko-d"><h4 id="pk-ko-h">${ico("shiny", 16)} Knock out the SHINY ${S.name(enc.dex)}?</h4>
          <p id="pk-ko-d"><b>It is a shiny. If you knock it out it will leave for good and you will NOT catch it.</b> It will not come back on this trip, and you can never undo this.</p>
          ${koAsk === 2 ? `<p><b>Last check:</b> you will lose the shiny. A normal Pokémon could be knocked out and met again; this one cannot.</p>` : "<p>Throw your best ball instead, or keep building trust: it is the same odds as for any other Pokémon.</p>"}
          ${reward}
          <div class="pk-actions"><button type="button" class="btn gold" data-act="ko-cancel">Keep trying to catch it</button>${koAsk === 2 ? '<button type="button" class="btn ghost danger" data-act="ko-do">Yes, let the shiny go</button>' : '<button type="button" class="btn ghost" data-act="ko-more">Knock it out anyway…</button>'}</div></div>`;
      }
      return `<div class="pk-confirm" role="group" aria-labelledby="pk-ko-h"><h4 id="pk-ko-h">Knock out the wild ${S.name(enc.dex)}?</h4>
          <p>It faints, wakes up and runs off. <b>You will not catch it.</b> Nobody is hurt for good.</p>
          ${reward}
          <div class="pk-actions"><button type="button" class="btn gold" data-act="ko-do">Yes, knock it out</button><button type="button" class="btn ghost" data-act="ko-cancel">Not now</button></div></div>`;
    }
    const fallback = ko.ok && ko.noBalls;
    return `<p></p><b>Knock out</b> <span class="pk-muted">${ko.ok ? (enc.shiny ? "ends the fight with no catch: a shiny would leave for good" : "ends the fight with no catch and a small reward") : esc(ko.why)}</span>
        <div class="pk-actions">${actBtn("ko", "Knock out", { act: "ko-ask", cls: fallback && !enc.shiny ? "gold pk-hl" : "" })}</div>`;
  }

  /** The balls: every tier with its bonus and count, the suggestion, and the throw. With no ball left there is only a line saying so. */
  function ballsBlock(enc, balls, sug, sel, selBall) {
    if (enc.bag.balls < 1)
      return `<p></p><b>Balls</b> <span class="pk-muted">none left: Befriend and Knock out still work</span>`;
    return `<p></p><b>Balls</b> <span class="pk-muted">${enc.bag.balls} in the bag. Pick one, then throw.</span>
      <div class="pk-balls" role="group" aria-label="Choose a ball">${balls}</div>
      ${sug ? `<p class="pk-suggest" role="status"><b>Better ball:</b> ${esc(sug.text)} <button type="button" class="btn small gold" data-act="ball-pick" data-arg="${sug.tier}">Use ${esc(sug.name)}</button></p>` : ""}
      <div class="pk-actions">${actBtn("ball:" + sel, `${ico(selBall.icon, 20)} Throw ${esc(selBall.name)} (${enc.bag.tiers[sel]})`, { act: "ball" })}</div>`;
  }

  /** The first-catch step-through (catch-help.js firstCatch): three ticked steps and a way to skip it; nothing once it is done. */
  function coachCard(exp) {
    const c = CH.firstCatch(p, exp);
    if (!c.on) return "";
    return `<section class="pk-coach" data-coach="catch" aria-label="Your first catch"><h4>Your first catch</h4>
      <ol>${c.steps.map((s) => `<li class="${s.done ? "done" : ""}${s.id === c.current ? " now" : ""}" data-step="${s.id}">${esc(s.text)}</li>`).join("")}</ol>
      <div class="pk-actions"><button type="button" class="btn small ghost" data-act="coach-off">Skip the guide</button></div></section>`;
  }

  /** The catch scene over the map: the walk's encounter, played with catch.js (peaceful, a light battle, a ball or a knock out). */
  function encounterCard(exp) {
    const enc = exp.enc;
    if (enc.kind === "legend") {
      // The trust scene of a guardian (legends.js): not a catch, but the same conventions (notes on hover and focus, buttons, 44 px).
      uidN = 0;
      notes = enc.over ? {} : LegendsUI.notes(p, exp);
      guide = enc.over ? { primary: "", keys: [] } : LegendsUI.guide(p, exp);
      return LegendsUI.sceneHtml(p, exp, { actBtn, sprR, name, pips, guide });
    }
    const team = exp.team.map((id) => P.find(p, id)).filter(Boolean);
    const known = CH.isKnown(p, exp);
    const crew = C.alive(p, exp);
    if (!crew.find((r) => r.id === actorId))
      actorId = crew.length ? crew[0].id : 0;
    const actor = P.find(p, actorId);
    uidN = 0;
    notes = enc.over ? {} : CH.notes(p, exp, actorId);
    guide = enc.over ? { primary: "", keys: [] } : CH.guidance(p, exp, actorId);
    const head = encounterHead(exp, known);
    if (enc.over) return encounterOver(exp, head);

    const sel = enc.ball,
      selBall = BL.BALLS[sel];
    const peace = C.confidence(p, exp);
    const conf =
      enc.bag.balls > 0 ? C.confidence(p, exp, { ball: sel }) : peace;
    const sug = CH.suggestBall(p, exp);
    const moves = actor
      ? Ev.movesOf(actor)
          .map((mv, i) =>
            actBtn(
              "move:" + i,
              `${esc(mv.name)} <small class="pk-muted">${esc(notes["move:" + i].short || "")}</small>`,
              {
                act: "attack",
                attrs: ` data-id="${actor.id}" data-arg="${i}"`,
              },
            ),
          )
          .join("")
      : "";
    const balls = BL.TIERS.map((t) => {
      const bl = BL.BALLS[t],
        n = enc.bag.tiers[t],
        key = "ball:" + t,
        nt = notes[key],
        id = noteId(key),
        on = t === sel,
        pri = key === guide.primary;
      return `<span class="pk-act"><button type="button" class="pk-ball ${on ? "on" : ""} ${nt.ok ? "" : "is-off"} ${pri ? "pk-pri" : ""}" data-act="ball-pick" data-arg="${t}" data-note="${key}" aria-pressed="${on}" aria-describedby="${id}"${nt.ok ? "" : ` aria-disabled="true" data-why="${esc(nt.why)}"`}>${ico(bl.icon, 20)}<span class="pk-ball-t"><b>${esc(bl.short)}</b> ×${n}<small>${esc(BL.bonusText(t))}${nt.ok ? " · " + esc(nt.short || "") : ""}</small></span></button><button type="button" class="pk-info" data-act="info" data-arg="${key}" aria-label="About ${esc(bl.name)}" aria-expanded="${tipPinned === key}">i</button><span id="${id}" class="pk-sr">${esc(nt.text)}</span></span>`;
    }).join("");
    const ko = C.knockoutCheck(p, exp);
    const help = helpOpen
      ? `<section class="pk-help" id="pk-help" aria-label="How catching works"><h4>How catching works</h4>${CH.help()
          .map(([t, x]) => `<p><b>${esc(t)}.</b> ${esc(x)}</p>`)
          .join(
            "",
          )}<div class="pk-actions"><button type="button" class="btn small" data-act="help">Close help</button></div></section>`
      : "";
    const factor = (f) =>
      `<li class="${f.v < 0 ? "neg" : "pos"}${f.ball ? " pk-bonus" : ""}">${f.v === 0 ? "±0" : (f.v > 0 ? "+" : "") + f.v}% ${esc(f.text)}</li>`;
    return `<div class="pk-card">${head}${help}${coachCard(exp)}
        <p class="pk-guide" id="pk-guide" role="status" aria-live="polite"><b>What to do:</b> ${esc(guide.text)}</p>
        ${encMsg ? `<p>${esc(encMsg)}</p>` : ""}
        ${bar("Health", (enc.hp / enc.maxHp) * 100, `${enc.hp}/${enc.maxHp}`)}${bar("Trust", enc.trust, enc.trust + "%")}
        <p class="pk-muted">Patience: ${"●".repeat(Math.max(0, enc.patience))}${"○".repeat(Math.max(0, 4 - Math.max(0, enc.patience)))}${known ? "" : " (observe to learn how it reacts)"}</p>
        <div class="pk-conf">${bar("Catch odds", conf.value * 100, conf.label, conf.value < 0.3 ? "lo" : conf.value < 0.5 ? "mid" : "hi")}
          <p class="pk-muted">${enc.bag.balls > 0 ? `Throwing a ${esc(selBall.name)}.` : "No balls: only Befriend and Knock out are left."} Befriend (no ball): ${peace.label} ${pct(peace.value)}%.</p>
          <details class="pk-why"><summary>What affects the odds?</summary><ul>${conf.factors.map(factor).join("")}</ul></details></div>
        <b>Peaceful</b><div class="pk-actions">
          ${actBtn("observe", "Observe", { act: "observe" })}${actBtn("offer", `Offer berry (${enc.bag.berries})`, { act: "offer" })}${actBtn("calm", "Calm", { act: "calm" })}${actBtn("befriend", "Befriend", { act: "befriend", cls: "gold" })}</div>
        <p></p><b>Battle</b> <span class="pk-muted">${actor ? `${name(actor)} acts` : "Everyone is exhausted"}</span><div class="pk-actions">${moves}</div>
        ${ballsBlock(enc, balls, sug, sel, selBall)}
      ${knockoutBlock(exp, ko)}
        <p></p><div class="pk-actions">${actBtn("retreat", "Back away", { act: "retreat-enc", cls: "ghost" })}</div></div>`;
  }

  /** Where the scene is drawn: the host's overlay (a test can mount it anywhere with mountCatch). */
  let mounted = null;
  const catchBox = () => (Host.dom && Host.dom.box) || mounted;
  /** Draws the catch scene into the host's overlay. */
  function renderCatch() {
    const box = catchBox();
    if (!box || !p || !p.expedition || !p.expedition.enc) return;
    hideTip();
    if (put(box, encounterCard(p.expedition))) hydrate(box);
    else paintScenes(box); // unchanged markup: the backdrop may still have arrived since
  }
  /**
   * Expedition popup, top to bottom: the team (three slots, roles, type coverage), the pack, Start expedition (with the
   * reason when it is off), then the trip in progress (continue or call home) and/or the last report, and the region.
   * While a trip is out the roster is locked and the pack is shown as it was fixed.
   */
  function expeditionBody() {
    const exp = p.expedition,
      locked = !!exp;
    const team = p.team.map((id) => P.find(p, id)).filter(Boolean);
    const check = X.canStart(p, p.team, cur().id);
    const covered = Object.keys(S.ROLES).filter((k) =>
      team.some((r) => r.role === k),
    ).length;
    const report = lastReport
      ? `<div class="pk-card pk-report"><h3>Last report</h3><p class="pk-muted">${esc(lastReport.title)}</p>
        <div class="pk-actions"><button type="button" class="btn small gold" data-act="push" data-arg="report">Open the report</button>
          <button type="button" class="btn small ghost" data-act="report-dismiss">Dismiss</button></div></div>`
      : "";
    const reg = B.region(cur().biome);
    const regionCard = `<div class="pk-card"><h3>Region <span class="pk-muted">${esc(cur().name)}</span></h3>
      <p><b>${esc(reg.name)}</b></p>
      <p class="pk-muted">Expeditions leave from the park you are viewing and travel its region. The team must live there. ${esc(wildLine(cur().biome))}</p>
      <p class="pk-muted">Expeditions so far: ${p.stats.expeditions} · Species caught: ${Object.keys(p.caught).length}</p></div>`;
    return (
      strip(
        stat("Status", exp ? "Underway" : "None"),
        stat("Team", `${team.length}/3`),
        stat("Roles covered", `${covered}/${Object.keys(S.ROLES).length}`),
        stat("Departure", locked ? "Underway" : check.ok ? "Ready" : "Not yet"),
      ) +
      `<div class="pk-card"><h3>Expedition team <span class="pk-muted">${team.length}/3</span></h3>
        <div class="pk-slots">${teamSlots(team, locked)}</div></div>` +
      rolesCard(team) +
      (locked ? packedCard(exp) : packCard()) +
      departCard(locked, check) +
      (locked ? "" : LegendsUI.expeditionCard(p, cur(), check)) +
      ShinyUI.card(p) +
      (exp ? tripCard() : "") +
      report +
      regionCard
    );
  }
  /** The trip in progress: continue it or call the team home. */
  function tripCard() {
    const exp = p.expedition;
    const team = exp.team.map((id) => P.find(p, id)).filter(Boolean);
    const where = Host.active
      ? "The walk is on screen."
      : exp.run
        ? "The trip is saved. Pick it up where you left it."
        : "The team is about to set out.";
    return `<div class="pk-card"><h3>Expedition underway</h3>
      <p class="pk-muted">From ${parkName(exp.park)} · ${esc(B.REGIONS[exp.region].name)} · ${AUI ? AUI.only(AUI.weather(exp.weather), 16) + " " : ""}${esc(B.weatherById(P.parkOf(p, exp.park).biome, exp.weather).name)}${todWord(exp)}</p>
      <div class="pk-grid">${team.map((r) => `<div class="pk-cell">${sprR(r, 56, { scale: 2, h: 52 })}<div>${name(r)}${shinyBadge(r, 12)}</div>${pips(r)}<div class="pk-muted">${roleIco(r.role, 12)}${esc(r.role)}</div></div>`).join("")}</div>
      <p>${where}</p>
      <div class="pk-actions"><button class="btn gold" data-act="resume-trip" ${Host.active ? "disabled" : ""}>Continue the expedition</button>
        <button class="btn ghost" data-act="recall" ${Host.active ? "disabled" : ""}>Call the team home</button></div>
      <p class="pk-muted">Calling the team home ends the trip at once: everything gathered so far comes with them.</p></div>`;
  }

  // ---------------- encounter animation ----------------

  /** Floats a short text over a sprite of the scene. */
  function floatText(key, html, color) {
    const scene = $("pk-scene"),
      el = document.querySelector(`[data-key="${key}"]`);
    if (!scene || !el) return;
    const a = scene.getBoundingClientRect(),
      b = el.getBoundingClientRect();
    const f = document.createElement("div");
    f.className = "pk-float";
    f.style.color = color || "#fff";
    f.innerHTML = html;
    f.style.left = b.left - a.left + b.width / 2 - 14 + "px";
    f.style.top = b.top - a.top + 10 + "px";
    scene.appendChild(f);
    setTimeout(() => f.remove(), 1000);
  }

  /** Plays the events of a rule result one after another (Attack / Hurt sheets), then calls done. */
  function play(events, done) {
    busy = true;
    const foe = $("pk-foe");
    let i = 0;
    const step = () => {
      const e = events[i++];
      if (!e) {
        busy = false;
        done();
        return;
      }
      // the sound of each event: a hit, a ball shaking, caught, escaped, knocked out (its cry joins the caught one)
      snd("catch." + e.t, {
        dex: p.expedition && p.expedition.enc ? p.expedition.enc.dex : 0,
        ok: e.ok,
        tier: e.tier,
      });
      let wait = 450;
      if (e.t === "ally-attack") {
        const s = sp["ally-" + e.id];
        if (s) s.a.play("Attack");
      } else if (e.t === "foe-hurt") {
        if (sp.foe) sp.foe.a.play("Hurt");
        floatText("foe", "-" + e.dmg, "#ffd23f");
      } else if (e.t === "foe-attack") {
        if (sp.foe) sp.foe.a.play("Attack");
      } else if (e.t === "ally-hurt") {
        const s = sp["ally-" + e.id];
        if (s) s.a.play("Hurt");
        floatText("ally-" + e.id, "-" + e.dmg + " stamina", "#ff9aa4");
      } else if (e.t === "ball") {
        floatText(
          "foe",
          ico((BL.BALLS[e.tier] || BL.BALLS.poke).icon, 22) +
            (e.ok ? " ✓" : " ✗"),
          e.ok ? "#b6f5c8" : "#ff9aa4",
        );
        wait = 650;
      } else if (e.t === "caught") {
        if (foe) foe.classList.add("caught");
        wait = 700;
      } else if (e.t === "foe-flee") {
        if (foe) foe.classList.add("flee");
        wait = 700;
      } else if (e.t === "foe-ko") {
        if (foe) foe.classList.add("ko");
        wait = 800;
      }
      setTimeout(step, wait);
    };
    step();
  }

  /** Runs one encounter action: apply the rule, animate its events, then redraw. */
  function encounterAction(fn) {
    if (busy || !p.expedition || !p.expedition.enc) return;
    koAsk = 0;
    hideTip();
    const res = fn(p.expedition);
    encMsg = res.msg || encMsg;
    if (!res.ok) {
      toast(res.msg);
      return;
    }
    P.commit(p); // the scene is in the record, so a reload comes back to exactly this point
    play(res.events, renderCatch);
  }

  // ---------------- clicks ----------------

  /**
   * Every press comes through here. The sound buttons are the audio director's own; any other press plays its sound when it ENDS (a rule
   * that was refused plays the error chime, see js/park/audio.js), and a press that is ignored or only explains itself is quiet.
   */
  function act(el) {
    if (P.Audio && P.Audio.handleAct(el)) return;
    if (busy && el.dataset.act !== "logout") return;
    if (el.getAttribute && el.getAttribute("aria-disabled") === "true") {
      snd("ui.error");
      return actInner(el);
    }
    const end = P.Audio ? P.Audio.actBegin(el) : null;
    try {
      actInner(el);
    } finally {
      if (end) end();
    }
  }
  function actInner(el) {
    const a = el.dataset.act,
      id = +el.dataset.id,
      arg = el.dataset.arg;
    // A closed action of the catch scene stays focusable (so its note can say why): pressing it only explains.
    if (el.getAttribute && el.getAttribute("aria-disabled") === "true") {
      toast(el.dataset.why || "Not available right now.");
      return;
    }
    if (busy && a !== "logout") return;
    switch (a) {
      // The opener is the pressed button itself (Safari does not focus a button on click), so closing can give it the focus back.
      case "open": // a launcher of the bar (or the stats): its own popup, nothing else
        openPopup(arg, undefined, { returnKey: focusKey(el) });
        break;
      case "push": // a sub-flow: opens on top of the popup it came from and returns to it
        if (arg === "unlock") initUnlock();
        if (arg === "move") moveErr = "";
        if (arg === "release") relAck = relShinyAck = false;
        if (arg === "storepark") storeErr = "";
        if (arg === "pairup") NurseryUI.pairStart(id); // the flow starts with this resident picked (from a profile) or empty
        if (arg === "storage" && isOpen("storage")) return showStorage(0); // one Storage at a time
        pushPopup(arg, id || undefined, { returnKey: focusKey(el) });
        break;
      case "goto": // a cross-link: replaces the popup that is open
        gotoPopup(arg, id || undefined);
        break;
      case "popup-close":
        closePopup();
        break;
      case "alert":
        openAlert(arg, focusKey(el));
        break;
      case "coach-off": // the first-catch guide is skipped (the save remembers it, like finishing the first encounter)
        p.flags.catch_guide_done = 1;
        P.commit(p);
        renderCatch();
        break;
      case "hints-off": // the player hides the "Next up" tips for good (the save keeps it)
        p.flags.hints_off = 1;
        changed();
        break;
      case "report-dismiss":
        lastReport = null;
        render();
        break;
      case "report-done":
        lastReport = null;
        if (arg === "home") openPopup("home");
        else closeAll();
        break;
      case "select":
        R.select(id);
        pushPopup("profile", id, { returnKey: focusKey(el) });
        break;
      case "pick-open":
        pushPopup("pick", undefined, { returnKey: focusKey(el) });
        break;
      case "duty": {
        const r = H.setDuty(p, id, arg === "1");
        if (!r.ok) toast(r.why);
        else {
          P.Talk.note(p, arg === "1" ? "work" : "rest", id); // a word about the new job, or the rest (talk.js)
          BondUI.pump();
          changed();
        }
        break;
      }
      case "team-add":
        if (p.team.length < 3 && !p.team.includes(id)) {
          p.team.push(id);
          if (topPopup() && topPopup().id === "pick") closePopup(); // back to Team
          changed();
        }
        break;
      case "team-del":
        p.team = p.team.filter((x) => x !== id);
        changed();
        break;
      case "repair": {
        const r = H.repair(p);
        if (!r.ok) toast(r.why);
        else {
          toast("The fence is as good as new!");
          changed();
        }
        break;
      }
      case "buy": {
        const r = E.buy(p, arg);
        if (!r.ok) toast(r.why);
        else changed();
        break;
      }
      case "depart": {
        const r = X.start(p, p.team, cur().id, undefined, {
          balls: packChoice(),
          supplies: supplyChoice(),
          legend: arg || undefined, // a guardian trip: the trail whose guardian answers (legends.js)
          lead: leadWant && !arg && X.canLead(p).ok, // a rare lead trip (rank 4)
        });
        if (!r.ok) {
          toast(r.why);
          break;
        }
        packWant = null;
        supplyWant = null;
        leadWant = false;
        R.setAway(p.expedition.team);
        lastReport = null;
        changed();
        Host.begin(); // the walk takes the screen: every popup closes (suspendScene)
        break;
      }
      case "lead-toggle":
        leadWant = !leadWant;
        render();
        break;
      case "resume-trip":
        Host.begin();
        break;
      case "recall":
        Host.recall();
        break;
      case "actor":
        actorId = id;
        renderCatch();
        break;
      case "observe":
        encounterAction((e) => C.observe(p, e));
        break;
      case "offer":
        encounterAction((e) => C.offer(p, e));
        break;
      case "calm":
        encounterAction((e) => C.calm(p, e));
        break;
      case "befriend":
        encounterAction((e) => C.befriend(p, e));
        break;
      case "attack":
        encounterAction((e) => C.attack(p, e, id, +arg));
        break;
      case "ball":
        encounterAction((e) => C.throwBall(p, e));
        break;
      case "ball-pick":
        encounterAction((e) => C.selectBall(p, e, arg));
        break;
      case "ko-ask": // the first step of a knock out: say what it does and what it pays, then ask
        koAsk = 1;
        renderCatch();
        focusIn(p.expedition && p.expedition.enc && p.expedition.enc.shiny ? '[data-act="ko-cancel"]' : '[data-act="ko-do"]', catchBox()); // a shiny's safe button comes first
        break;
      case "ko-more": // a shiny's second, stronger step
        koAsk = 2;
        renderCatch();
        focusIn('[data-act="ko-cancel"]', catchBox());
        break;
      case "ko-cancel":
        koAsk = 0;
        renderCatch();
        focusIn('[data-act="ko-ask"]', catchBox());
        break;
      case "ko-do":
        // a shiny is only ever knocked out after BOTH confirmation steps (a stray press or a stale button does nothing)
        if (p.expedition && p.expedition.enc && p.expedition.enc.shiny && koAsk !== 2) break;
        encounterAction((e) => C.knockOut(p, e, actorId));
        break;
      case "help":
        helpOpen = !helpOpen;
        renderCatch();
        break;
      case "info":
        toggleInfo(el);
        break;
      case "pack": {
        const [tier, d] = arg.split(":");
        const want = packChoice();
        want[tier] = Math.max(0, (want[tier] || 0) + (+d || 0));
        packWant = BL.cleanPack(want, BL.stock(p));
        render();
        break;
      }
      case "pack-sup": {
        const [kind, d] = arg.split(":");
        const want = supplyChoice();
        want[kind] = Math.max(0, (want[kind] || 0) + (+d || 0));
        supplyWant = Bg.cleanPack(want, Bg.supplies(p));
        render();
        break;
      }
      case "craft-supply": {
        const r = Bg.craftSupply(p, arg);
        if (!r.ok) toast(r.why);
        else {
          toast(`Crafted: ${r.gives} ${Bg.nameOf(arg).toLowerCase()}.`, 2500);
          changed();
        }
        break;
      }
      case "craft-ball": {
        const r = BL.craft(p, arg);
        if (!r.ok) toast(r.why);
        else {
          toast(
            `Crafted: ${r.gives} ${BL.nameOf(arg)}${r.gives > 1 ? "s" : ""}.`,
            2500,
          );
          changed();
        }
        break;
      }
      case "retreat-enc":
        encounterAction((e) => C.retreat(p, e));
        break;
      case "continue":
        if (encDone) encDone();
        break;
      case "park-switch": // the chosen park is on screen from now on; the Park popup stays open and follows it
        switchPark(arg);
        focusIn(`[data-park="${arg}"]`, topPopup() ? topPopup().el : document);
        break;
      case "unlock-pick":
        unlockName = ($("pk-new-name") || {}).value || "";
        unlockPick = arg;
        render();
        break;
      case "unlock-confirm":
        confirmUnlock();
        break;
      case "rename": {
        const r = P.renamePark(p, cur().id, $("pk-name").value);
        if (!r.ok) toast(r.why);
        else changed();
        break;
      }
      case "build":
      case "zone": {
        const r =
          a === "build" ? H.build(p, cur(), arg) : H.addZone(p, cur(), arg);
        if (!r.ok) toast(r.why);
        else {
          toast(
            a === "build"
              ? `${H.BUILDINGS[arg].name} built.`
              : `A ${B.get(arg).name} zone is ready.`,
          );
          changed();
        }
        break;
      }
      case "expand-preview":
        startPreview();
        break;
      case "expand-confirm":
        confirmPreview();
        break;
      case "expand-cancel":
        cancelPreview();
        break;
      case "view-in":
        view.zoom(1);
        break;
      case "view-out":
        view.zoom(-1);
        break;
      case "view-fit":
        view.fit();
        break;
      case "move":
        doMove(id, arg);
        break;
      case "place":
        doPlace(id, arg);
        break;
      case "store": // a resident goes to Storage (its profile closes: it is not in the park any more)
        doStore(id);
        break;
      case "store-pending": // a newcomer without a home goes to Storage
        doStorePending(id);
        break;
      case "store-send": // a stored Pokémon goes to the chosen park
        doSend(id, arg);
        break;
      case "store-expand": {
        const r = St.expand(p);
        if (!r.ok) toast(r.why);
        else {
          toast(`Storage grew by ${r.slots} slots (-${r.cost} coins).`, 3000);
          changed();
        }
        break;
      }
      case "store-open": // from the Pokédex or Evolve: Storage opens on top with that Pokémon marked
        showStorage(id, focusKey(el));
        break;
      case "bag-tab":
        BagUI.setTab(arg);
        render();
        break;
      case "bag-use": // medicine or a berry for a resident: pick, preview, confirm
        pushPopup("bagact", { kind: arg, res: 0 }, { returnKey: focusKey(el) });
        break;
      case "bag-convert": {
        const n = Bg.surplus(p, arg);
        if (n < 1) toast(Bg.canConvert(p, arg, 1).why);
        else
          pushPopup(
            "bagact",
            { kind: "convert", mat: arg, n },
            { returnKey: focusKey(el) },
          );
        break;
      }
      case "bag-pick": {
        const a = topPopup().arg;
        a.res = id;
        render();
        focusIn('[data-act="bag-do"]', topPopup().el);
        break;
      }
      case "bag-back": {
        topPopup().arg.res = 0;
        render();
        focusIn('[data-act="bag-pick"]:not([disabled])', topPopup().el);
        break;
      }
      case "bag-amt": {
        const a = topPopup().arg,
          max = Math.max(1, Bg.surplus(p, a.mat));
        a.n =
          arg === "max" ? max : Math.max(1, Math.min(max, a.n + (+arg || 0)));
        render();
        break;
      }
      case "bag-do":
        doBagAction(topPopup().arg);
        break;
      case "bag-craft": // the Workshop opens on top of the Bag with that item marked
        workshopPick = arg;
        pushPopup("workshop", undefined, { returnKey: focusKey(el) });
        markCraft(arg);
        break;
      case "bag-pack":
        showPack();
        break;
      case "dex-open": // a cell of the Pokédex grid: its entry opens on top, the grid keeps its place
        if (P.Dex.stateOf(p, id) !== "unknown") G.Sprites.preload([id], 3000); // an unknown species fetches nothing
        pushPopup("dexentry", id, { returnKey: focusKey(el) });
        break;
      case "dex-shiny": // the switch of an entry between its normal and its shiny colours
        DexUI.toggleShiny(id);
        render();
        break;
      case "dex-resident": {
        // from an entry: the resident's profile, on top
        const r = P.find(p, id);
        if (!r) break;
        if (r.park !== cur().id) showPark(r.park);
        R.select(id);
        pushPopup("profile", id, { returnKey: focusKey(el) });
        break;
      }
      case "release-ack": // the extra box for the last Pokémon of all
        relAck = !!el.checked;
        render();
        break;
      case "release-ack-shiny": // the extra box of a shiny
        relShinyAck = !!el.checked;
        render();
        break;
      case "release-do":
        doRelease(id);
        break;
      case "evolve":
        doEvolve(id, arg);
        break;
      case "evo-later":
        toast(
          "No problem: nothing changed. It can evolve whenever you like.",
          3000,
        );
        break;
      case "evo-filter":
        EvUI.setFilter(arg);
        render();
        break;
      case "evo-open": {
        const r = P.find(p, id);
        if (!r) break;
        if (r.park !== cur().id) showPark(r.park);
        R.select(id);
        pushPopup("evolution", id, { returnKey: focusKey(el) });
        break;
      }
      case "evo-skip":
      case "evo-skip-pic":
        EvUI.sceneSkip();
        break;
      case "evo-done":
        EvUI.sceneEnd();
        break;
      case "feed": {
        const r = Ev.feed(p, id);
        if (!r.ok) toast(r.why);
        else changed();
        break;
      }
      case "drill": {
        const r = Ev.drill(p, id, arg);
        if (!r.ok) toast(r.why);
        else {
          if (r.up)
            toast(
              `${P.nameOf(P.find(p, id))} grew to level ${P.find(p, id).lvl}!`,
              3000,
            );
          changed();
        }
        break;
      }
      case "learn": {
        const r = Ev.learn(p, id, arg);
        if (!r.ok) toast(r.why);
        else {
          toast(
            `${P.nameOf(P.find(p, id))} learned ${P.EvoConfig.LESSONS[arg].name}.`,
            3000,
          );
          changed();
        }
        break;
      }
      case "craft": {
        const r = Ev.craft(p, arg);
        if (!r.ok) toast(r.why);
        else {
          toast(`Crafted: ${Ev.itemName(arg)}.`, 2500);
          changed();
        }
        break;
      }
      case "exchange": {
        const r = Ev.exchange(p, id, +arg);
        if (!r.ok) {
          toast(r.why);
          break;
        }
        closePopup(); // back to the profile
        toast(
          `${P.nameOf(P.find(p, id))} and ${P.nameOf(P.find(p, +arg))} swapped keepsakes. Their bond grows!`,
          3500,
        );
        changed();
        break;
      }
      case "nick-save": {
        const inp = document.getElementById("pk-nick");
        const r = P.setNick(p, id, inp ? inp.value : "");
        if (!r.ok) {
          nickNote = r.why;
          render();
          if (inp) focusIn("#pk-nick", topPopup().el);
          break;
        }
        nickNote = "";
        if (inp) inp.value = r.nick;
        if (!r.same) toast(r.first ? `Named ${r.nick}.` : `Now called ${r.nick}.`);
        changed();
        break;
      }
      case "nick-clear": {
        const r = P.clearNick(p, id);
        if (!r.ok) {
          toast(r.why);
          break;
        }
        nickNote = "";
        const inp = document.getElementById("pk-nick");
        if (inp) inp.value = "";
        changed();
        break;
      }
      case "save":
        G.DB.saveNow().then((r) =>
          toast(r.ok ? "Game saved." : "Could not save right now."),
        );
        break;
      case "logout":
        G.DB.logout().then(() => location.reload());
        break;
      case "lang": // the language of the page: what is pending is uploaded, then the page reloads in it
        if (G.I18n && G.I18n.choices.some(([v]) => v === arg) && arg !== G.I18n.lang)
          Promise.race([G.DB.flush(), new Promise((r) => setTimeout(r, 4000))])
            .catch(() => {})
            .then(() => G.I18n.set(arg));
        break;
      default:
        if (Edit.handles(a)) Edit.act(a, el); // the edit mode: toolbar, selection panel, shop, summary
        else if (NurseryUI.handles(a)) NurseryUI.act(a, el); // the Nursery: pairing, care, hatching, upgrade
        else if (LinkUI.handles(a)) LinkUI.act(a, el); // the Survivor link: claim, invite
        else if (RequestsUI.handles(a)) RequestsUI.act(a, el); // the visitor board: claim, new idea
        else if (ResearchUI.handles(a)) ResearchUI.act(a, el); // the research tree: pick a node, confirm it, upgrade the Lab
        else if (LegendsUI.handles(a)) LegendsUI.act(a, el); // the legend trails: start, answer, a card of the trust scene
        else if (BondUI.handles(a)) BondUI.act(a, el); // the partner, Talk, the bond moments and the Account switch
        else if (EventsUI && EventsUI.handles(a)) EventsUI.act(a, el, { p }); // staff hire, conservation spotlight
        else if (GoalsUI && GoalsUI.handles(a)) GoalsUI.act(a, el); // a park goal claimed
        else if (ProjectsUI && ProjectsUI.handles(a)) ProjectsUI.act(a, el); // a prestige project stage funded (asks twice)
        else if (FacUI.handles(a)) FacUI.act(a, el); // the Training Yard: practise
        else if (MsUI.handles(a)) MsUI.act(a, el); // the evolution milestones: candy, spin
        else if (TrainerUI.handles(a)) TrainerUI.act(a, el); // the trainer card: profile, share, look at a code, the book
        break;
    }
  }

  /** The player confirmed an evolution (`arg` = "species:edge"): the rule runs, then the scene plays over the updated park. */
  function doEvolve(id, arg) {
    const [to, edge] = arg.split(":").map(Number);
    const r = P.find(p, id);
    if (!r) return;
    const from = r.dex,
      label = P.nameOf(r);
    P.Talk.note(p, "evolve_pre", id); // "something is changing": shown as a caption over the scene (talk.js)
    BondUI.pump();
    const res = Ev.evolve(p, id, to, { edge });
    if (!res.ok) {
      toast(res.why, 4000);
      return;
    }
    const wasShiny = !!r.shiny;
    G.Sprites.preload([to], 3000, wasShiny);
    syncScene();
    P.commit(p);
    render();
    // The scene opens on top of the popup the evolution was confirmed in, and returns to it when it ends.
    const scene = pushPopup("evolving", { label, from, to });
    if (P.Audio) P.Audio.setScene("evolution"); // the music fades out for the charge; the park theme comes back after
    EvUI.playScene(scene.body, from, to, () => {
      closeEntry(scene);
      if (P.Audio) P.Audio.setScene("park");
      const bits = [];
      if (res.consumed.length)
        bits.push(`used ${res.consumed.map(Ev.itemName).join(", ")}`);
      if (res.first)
        bits.push(
          `first ${S.name(to)}: +${res.reward.rp} research, +${res.reward.rep} reputation`,
        );
      toast(
        `${label} evolved into ${S.name(to)}!${bits.length ? " (" + bits.join("; ") + ")" : ""}${res.shinyNote ? " " + res.shinyNote : ""}`,
        5000,
      );
      render();
    }, wasShiny, label);
  }

  // ---------------- the walk's hooks: leaving the park scene, the catch scene, the report ----------------

  /** The walk starts: the park scene frees its map, actors and baked canvas (one scene at a time). */
  function suspendScene() {
    if (Edit.active) Edit.exit(false); // never during a walk: a draft is rolled back
    if (preview) endPreview(); // nothing was bought
    if (sceneId) viewKept[sceneId] = view.state(); // the park's camera is kept: the walk borrows the shared one and gives it back
    R.clear();
    M.dispose();
    sceneId = "";
    closeAll(false); // the walk owns the screen: no popup, no bar
    syncPopups();
  }
  /** The walk is off the screen: the park scene is rebuilt clean and the panel redrawn. */
  function resumeScene() {
    showPark(p.sel); // frames the park with the camera it had before the walk (viewKept)
    resize();
    R.setAway(X.awayIds(p));
    syncScene();
    syncPopups();
    render();
  }
  function openCatch(box, done) {
    encDone = done;
    actorId = 0;
    encMsg = "";
    koAsk = 0;
    helpOpen = false;
    catchBox()._html = null; // the host cleared the box: draw even when the words are the same as before
    renderCatch();
  }
  function closeCatch() {
    encDone = null;
    for (const k of Object.keys(sp)) delete sp[k];
  }

  /** The walk ended (`report`) or was dropped (`notice`): the team is home, the park shows what happened. */
  function tripEnded(report, notice) {
    R.setAway([]);
    if (report) {
      for (const c of report.caught) arrivals.add(c.id);
      const first = report.caught.find((c) => c.park === cur().id);
      if (first) R.select(first.id);
    }
    syncScene();
    P.commit(p);
    if (report) {
      // The report opens as a popup; it stays reachable in Expedition until dismissed.
      lastReport = { title: reportTitle(report), html: BondUI.reportQuote() + reportHtml(report) }; // the partner's (or the leader's) words about the walk come first
      if (report.shiny) snd("shiny.join", { dex: report.shiny.dex }); // the shiny jingle, once, when it joins
      openPopup("report");
    } else {
      render();
      openPopup("announce", { note: notice });
    }
  }
  /** "Save and continue later": the team stays on the trail, the park carries on. */
  function tripSaved() {
    render();
    toast("Expedition saved. Continue it from Expedition.", 3500);
  }

  const reportTitle = (r) =>
    ({
      returned: "Back home safely",
      retreated: "Retreated: the team is home",
      exhausted: "Worn out: the team limped home",
    })[r.how] || "Expedition report";

  function reportHtml(r) {
    let html = `<ul class="pk-limits">${r.summary.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
      <p class="center">${gotHtml(r.got)}${itemsHtml(r.items)}</p>`;
    for (const c of r.caught) {
      const sk = S.skill(c.dex);
      html += `<div class="pk-profile">${sprR(c, 96, { scale: 3 })}<div class="grow"><h3>${name(c)}${shinyBadge(c, 18)} joined ${esc(r.park.name)}!</h3>
        ${G.UI.typeChips(S.types(c.dex))}${shinyChip(c)}<p class="pk-muted">${persIco(c.pers)}${c.pers} · ${roleIco(c.role)}${c.role}</p>
        <p><b>Park skill: ${sk.name}</b><br>${sk.text}</p>
        <p class="pk-muted">${c.job ? `It already started working in ${esc(r.park.name)}.` : "All job slots are taken: free one to put it to work."}</p></div></div>`;
    }
    for (const { w, why } of r.waiting) {
      html += `<div class="pk-profile">${sprR(w, 96, { scale: 3 })}<div class="grow"><h3>${S.name(w.dex)}${shinyBadge(w, 18)} is waiting for a home</h3>
        ${G.UI.typeChips(S.types(w.dex))}${shinyChip(w)}<p>${esc(why)}</p>
        <p class="pk-muted">It is safe. In Waiting for a home you can choose another park, or send it to Storage. Nothing is lost.</p></div></div>`;
    }
    for (const x of r.stored || [])
      html += `<div class="pk-profile">${sprR(x, 96, { scale: 3 })}<div class="grow"><h3>${S.name(x.dex)}${shinyBadge(x, 18)} went to Storage</h3>
        ${G.UI.typeChips(S.types(x.dex))}${shinyChip(x)}<p>${esc(x.why)}</p>
        <p class="pk-muted">It is safe and keeps everything it has. Open Storage from Residents to send it to a park when there is room.</p></div></div>`;
    for (const x of r.released)
      html += `<p class="center">${esc(S.name(x.dex))}: ${esc(x.why)}</p>`;
    if (r.knockouts)
      html += `<p class="center">${ico("up")} ${r.knockouts} Pokémon ${r.knockouts === 1 ? "was" : "were"} knocked out and ran off (no catch): the research, berries and experience are in the totals above.</p>`;
    html += ShinyUI.reportBlock(r);
    html += LegendsUI.reportBlock(r);
    if (r.lead)
      html += `<p class="center" data-trip-lead>${ico("star")} ${
        r.lead.found
          ? `Rare lead found: ${esc(S.name(r.lead.dex))}.${r.lead.paid ? ` +${r.lead.reward.rp} research, +${r.lead.reward.rep} reputation and a clue.` : " Today's leads were paid already, so there is no extra reward."}`
          : `The rare lead (${esc(S.name(r.lead.dex))}) was not found this time. Nothing is lost.`
      }</p>`;
    if (r.egg) html += `<p class="center" data-trip-egg>${ico("icon-egg")} ${esc(r.egg.line)}</p>`;
    if (r.rescued.length)
      html += `<p class="center">${ico("heart")} The team helped a hurt ${r.rescued.map((x) => esc(S.name(+x.dex))).join(", ")}: a new bond.</p>`;
    // Achievements the team earned (some evolutions ask for them).
    const earned = (r.earned || [])
      .map((e) => {
        const m = P.find(p, e.id);
        return m
          ? `<li>${name(m)}: ${e.ach.map((a) => esc(G.ACHIEVEMENT_DEFS[a].name)).join(", ")}</li>`
          : "";
      })
      .join("");
    if (earned)
      html += `<p class="center">${ico("trophy")} <b>Achievements earned</b></p><ul class="pk-limits">${earned}</ul>`;
    return (
      html +
      `<div class="row" style="justify-content:center;margin-top:12px"><button class="btn gold" data-act="report-done" data-arg="${r.waiting.length ? "home" : ""}">${r.waiting.length ? "Choose a home" : "Back to the park"}</button></div>`
    );
  }

  // ---------------- popup contents: unlock a park, move a resident, welcome back ----------------

  const popupClose =
    '<div class="row" style="justify-content:center;margin-top:12px"><button class="btn ghost" data-act="popup-close">Close</button></div>';

  /** The three groups of the unlock flow, in the order of biomes.js `group`: [id, title, one line]. */
  const BIOME_GROUPS = [
    [
      "starter",
      "Starter biomes",
      "The four classic habitats: open from the first ranks.",
    ],
    [
      "advanced",
      "Advanced biomes",
      "Power and cold climates for Electric, Steel and Ice species.",
    ],
    [
      "new",
      "New biomes",
      "Species that live nowhere else, with their own weather and terrain.",
    ],
  ];

  /** "Open a new park": the ten biomes in three groups (each with its rank, fee and a short description), requirements, a name. */
  function unlockHtml() {
    const slot = E.nextPark(p);
    if (slot.max)
      return `<p class="center">${esc(slot.reasons[0])}</p>${popupClose}`;
    const chip = (ok) =>
      `<span class="pk-chip ${ok ? "ok" : "no"}">${ok ? "Met" : "Not yet"}</span>`;
    const owned = new Set(p.parks.map((x) => x.biome));
    const button = (b) => {
      const need = E.nextPark(p, b.id);
      const state = owned.has(b.id)
        ? "You already run a park in this biome."
        : !b.enabled
          ? "Not open yet: planned for a later update."
          : "";
      const price = `${chip(need.haveRank)} Rank ${need.rank} (${esc(need.rankName)}) · ${chip(need.haveCoins)} ${need.cost} coins`;
      const facts = `Space ${b.habitat.capacity} · Land ${b.land} slots · Upkeep ${costText(b.upkeep)} a day · ${B.REGIONS[b.region].name}`;
      const br = b.brief;
      return `<button class="btn pk-opt ${unlockPick === b.id ? "sel" : ""}" data-act="unlock-pick" data-arg="${b.id}" data-biome="${b.id}" ${state ? "disabled" : ""}>${emb(b, 24)} ${esc(b.name)}
        <small>${esc(state || b.blurb)}</small>
        <small><b>Species</b> ${esc(br.species)}</small><small><b>Weather</b> ${esc(br.weather)}</small><small><b>Challenge</b> ${esc(br.challenge)}</small>
        <small>${esc(facts)}</small>${state ? "" : `<small class="pk-need">${price}</small>`}</button>`;
    };
    const groups = BIOME_GROUPS.map(([id, title, line]) => {
      const list = B.LIST.filter((b) => b.group === id);
      return list.length
        ? `<h4 class="pk-biome-group" data-group="${id}">${title} <span class="pk-muted">${esc(line)}</span></h4><div class="pk-biomes">${list.map(button).join("")}</div>`
        : "";
    }).join("");
    const pick = unlockPick && P.canUnlock(p, unlockPick);
    const need = E.nextPark(p, unlockPick || null); // the chosen biome's own rank and fee are part of the price
    const label = unlockPick
      ? `Open the ${B.get(unlockPick).name} park for ${need.cost} coins`
      : "Choose a biome first";
    const part =
      need.biome && (need.biome.rank > need.slot.rank || need.biome.fee)
        ? ` <span class="pk-muted">(park slot ${need.slot.cost} + ${B.get(unlockPick).name} ${need.biome.fee})</span>`
        : "";
    return `<p>${chip(need.haveRank)}<b>Reputation rank ${need.rank}</b>: ${esc(need.rankName)} <span class="pk-muted">(you are ${esc(E.rankOf(p.rep))})</span></p>
      <p>${chip(need.haveCoins)}<b>${need.cost} coins</b>${part} <span class="pk-muted">(you have ${Math.floor(p.coins)})</span></p>
      ${need.reasons.length ? `<p class="pk-muted">Locked for now. ${esc(need.reasons.join(" "))} Rank grows with new residents, catches, expedition returns and thriving parks.</p>` : ""}
      <p class="pk-muted">One park per biome, up to ${E.MAX_PARKS} parks (you run ${p.parks.length}). Each park has its own biome, space, land, upkeep and expedition region. Coins, berries and your team are shared. Each next park costs more; some biomes ask for a higher rank and a fee of their own.</p>
      ${groups}
      <input id="pk-new-name" class="field" maxlength="${P.NAME_MAX}" placeholder="Park name (optional)" spellcheck="false" aria-label="Park name" value="${esc(unlockName)}">
      <div class="row" style="justify-content:center;margin-top:12px;gap:8px"><button class="btn gold" data-act="unlock-confirm" ${pick && pick.ok ? "" : "disabled"}>${esc(label)}</button>
        <button class="btn ghost" data-act="popup-close">Cancel</button></div>`;
  }

  /** The unlock flow starts with the first open biome picked and no name. */
  function initUnlock() {
    const owned = new Set(p.parks.map((x) => x.biome));
    const first = B.open().find((b) => !owned.has(b.id));
    unlockPick = first ? first.id : "";
    unlockName = "";
  }

  function confirmUnlock() {
    const r = P.unlockPark(p, unlockPick, {
      name: ($("pk-new-name") || {}).value,
    });
    if (!r.ok) {
      toast(r.why);
      return;
    }
    P.commit(p);
    showPark(r.park.id);
    closePopup(); // the new park is on screen: back to the Park popup, which shows it
    toast(
      `${r.park.name} is open! Move residents in or lead an expedition from here.`,
      4000,
    );
  }

  /** "Move <resident>": every other park with the validation result (cost, or why it cannot) beside it. */
  let moveErr = ""; // why the last try failed, shown in the move popup
  function moveHtml(id) {
    const r = P.find(p, id);
    if (!r) return null;
    const parks = p.parks
      .filter((pk) => pk.id !== r.park)
      .map((pk) => {
        const c = P.canMove(p, id, pk.id),
          s = P.summary(p, pk);
        const price = c.ok
          ? c.cost.stamina
            ? `${c.cost.stamina} stamina`
            : `${c.cost.coins} coins (too tired to walk)`
          : "";
        const hint = c.ok
          ? `Costs ${price}. Space ${s.used}/${s.max}.${c.warn ? " " + c.warn : ""}`
          : c.why;
        return `<button class="btn pk-opt" data-act="move" data-id="${id}" data-arg="${pk.id}" ${c.ok ? "" : "disabled"}>${emb(s.biome, 20)} ${esc(pk.name)} <span class="pk-muted">${esc(s.biome.name)}</span><small>${esc(hint)}</small></button>`;
      })
      .join("");
    return `<p class="pk-muted">${name(r)} lives in ${parkName(r.park)}. Moving stops its park job and removes it from the expedition team. The destination's space and species rules are checked first.</p>
      ${moveErr ? `<p class="err">${esc(moveErr)}</p>` : ""}${parks}${popupClose}`;
  }

  function doMove(id, toId) {
    const r = P.find(p, id);
    const res = P.moveResident(p, id, toId);
    if (!res.ok) {
      toast(res.why);
      moveErr = res.why;
      render();
      return;
    }
    moveErr = "";
    arrivals.add(id);
    syncScene();
    P.commit(p);
    closePopup(); // back to the profile
    toast(
      `${P.nameOf(r)} moved to ${P.parkOf(p, toId).name} (-${res.cost.stamina ? res.cost.stamina + " stamina" : res.cost.coins + " coins"}).`,
      3500,
    );
  }

  /** The player confirmed a release (from Storage, the only place): the rule runs, a farewell says what it gave. */
  function doRelease(id) {
    const res = St.release(p, id, { confirmLast: relAck, confirmShiny: relShinyAck });
    if (!res.ok) {
      toast(res.why, 4000);
      render();
      return;
    }
    relAck = relShinyAck = false;
    P.commit(p);
    const news = dexNews(); // a Pokédex step this release completed goes in the farewell, not over it
    closePopup(); // the confirmation; a stored profile below closes itself next (the Pokémon is gone)
    render();
    toast(
      `${res.name} returned to the wild. Thank you for the conservation research${res.reward.rp ? ` (+${res.reward.rp} research)` : ""}.${news ? " " + news + "." : ""}`,
      5000,
    );
  }

  /** A resident goes to Storage: it leaves the park, the team and its job; its record is kept as it is. */
  function doStore(id) {
    const res = St.store(p, id);
    if (!res.ok) {
      toast(res.why, 4000);
      render();
      return;
    }
    if (R.selected === id) R.select(0);
    arrivals.delete(id);
    syncScene();
    P.commit(p);
    render();
    toast(
      `${res.name} is in Storage. Its level, friendship and history are kept exactly as they were.`,
      4500,
    );
  }
  /** A newcomer without a home goes to Storage (never automatic: this is the player's choice). */
  function doStorePending(wid) {
    const res = St.storePending(p, wid);
    if (!res.ok) {
      toast(res.why, 4000);
      render();
      return;
    }
    P.commit(p);
    render();
    toast(
      `${res.name} is in Storage. It waits there until a park has room.`,
      4000,
    );
  }
  /** A stored Pokémon goes to a park as a resident, with every bit of its record. */
  function doSend(boxId, parkId) {
    const res = St.withdraw(p, boxId, parkId);
    if (!res.ok) {
      storeErr = res.why;
      toast(res.why, 4000);
      render();
      return;
    }
    storeErr = "";
    arrivals.add(res.resident.id);
    syncScene();
    P.commit(p);
    closePopup(); // the park picker; a stored profile below closes itself, the Storage list follows
    render();
    toast(
      `${P.nameOf(res.resident)} joined ${P.parkOf(p, parkId).name} (-${res.cost.stamina ? res.cost.stamina + " stamina" : res.cost.coins + " coins"}).${res.warn ? " " + res.warn : ""}`,
      4500,
    );
  }
  /** Opens Storage (on top of what is open) with a Pokémon marked; when Storage is already open the popups above it close. */
  function showStorage(boxId, returnKey) {
    StoreUI.reveal(boxId);
    if (isOpen("storage")) {
      while (topPopup() && topPopup().id !== "storage") closePopup();
      return render();
    }
    pushPopup("storage", undefined, { returnKey });
  }
  /** The Workshop popup was opened for an item: scroll to its button and focus it when it can be pressed. */
  function markCraft(id) {
    const t = topPopup();
    const b = t && t.el.querySelector(`[data-craft="${id}"]`);
    if (!b) return;
    if (b.scrollIntoView) b.scrollIntoView({ block: "center" });
    if (!b.disabled) b.focus({ preventScroll: true });
  }
  /** "Pack for expedition": the Expedition popup at its pack section (closing the Bag when it was opened from there). */
  function showPack() {
    if (isOpen("expedition"))
      while (topPopup() && topPopup().id !== "expedition") closePopup();
    else gotoPopup("expedition");
    const el = $("pk-pack");
    if (!el) return;
    if (el.scrollIntoView) el.scrollIntoView({ block: "start" });
    focusIn(".pk-step button:not([disabled])", el);
  }
  /** The player confirmed a Bag action (medicine, a berry, converting materials): the rule runs, then the preview closes. */
  function doBagAction(a) {
    let res, msg;
    if (a.kind === "medicine") {
      res = Bg.useMedicine(p, a.res);
      if (res.ok)
        msg = `${P.nameOf(P.find(p, a.res))}: stamina ${res.from} → ${res.to}.${res.endsTired ? " It is no longer Tired." : ""}`;
    } else if (a.kind === "berry") {
      const r = P.find(p, a.res),
        from = r ? Math.floor(r.friend) : 0;
      res = Ev.feed(p, a.res);
      if (res.ok)
        msg = `${P.nameOf(P.find(p, a.res))} enjoyed the berry: friendship ${from} → ${Math.floor(P.find(p, a.res).friend)}.`;
    } else {
      res = Bg.convert(p, a.mat, a.n);
      if (res.ok)
        msg = `Converted ${res.n} ${Bg.nameOf(a.mat).toLowerCase()} into ${res.coins} coins.`;
    }
    if (!res.ok) {
      toast(res.why, 4000);
      render();
      return;
    }
    closePopup();
    changed();
    toast(msg, 3500);
  }

  /** A newcomer without a home joins the chosen park. */
  function doPlace(wid, parkId) {
    const res = P.placePending(p, wid, parkId);
    if (!res.ok) {
      toast(res.why);
      return;
    }
    arrivals.add(res.resident.id);
    syncScene();
    P.commit(p);
    render();
    toast(
      `${P.nameOf(res.resident)} joined ${P.parkOf(p, parkId).name}.${res.warn ? " " + res.warn : ""}`,
      4000,
    );
  }

  const fmtAway = (ms) => {
    const m = Math.max(1, Math.round(ms / 60000));
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  };
  const signed = (n) => (n > 0 ? "+" : "") + fmt(n);

  /** Welcome back: what happened while the player was away. Offline time is capped and only ever pauses things. */
  function returnHtml(b) {
    const paused = b.pausedParks
      ? `<p class="pk-muted">${b.pausedParks} park${b.pausedParks === 1 ? " was" : "s were"} paused because the upkeep could not be paid yet. That never counts against you.</p>`
      : "";
    return `<p class="center">You were away for ${fmtAway(b.away)}.</p>
      <p>Your parks carried on for ${Math.round((b.applied * P.TICK_MS) / 60000)} min (a break pays up to ${Math.round((P.MAX_CATCHUP * P.TICK_MS) / 60000)} min, and they earn while this page is open); the rest of the time was simply paused. Every Pokémon is safe and rested.</p>
      <p class="center"><span>${ico("coin")} ${signed(b.coins)}</span> <span>${ico("berry")} ${signed(b.berries)}</span> <span>${ico("crown")} ${signed(b.rep)} reputation</span></p>
      <p class="pk-muted center">Upkeep paid meanwhile: ${costText({ coins: b.upkeepCoins, berries: b.upkeepBerries })}.</p>${paused}`;
  }
  /** Announcement popup: a note about an expedition that could not be restored and/or the welcome-back summary. */
  function announceBody(a) {
    return `${a.note ? `<p class="center">${esc(a.note)}</p>` : ""}${a.back ? returnHtml(a.back) : ""}
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn gold" data-act="popup-close">${a.back ? "Back to the parks" : "Back to the park"}</button></div>`;
  }

  // ---------------- popup contents: evolve, workshop, achievements, bond exchange ----------------

  /** Evolve popup: who can evolve; the Workshop and the achievements are one button away. */
  function evolveBody() {
    return (
      strip(
        stat("Can evolve now", readyCount),
        stat(
          "Items",
          Object.values(p.items).reduce((a, b) => a + b, 0),
        ),
        stat("Research", Math.floor(p.rp)),
      ) +
      EvUI.list(p) +
      `<div class="pk-actions pk-links"><button type="button" class="btn small" data-act="goto" data-arg="workshop">Workshop and items…</button>
        <button type="button" class="btn small" data-act="goto" data-arg="bag">${ico("bag", 14)} Bag…</button>
        <button type="button" class="btn small" data-act="goto" data-arg="achievements">Achievements…</button>
        <button type="button" class="btn small" data-act="push" data-arg="research">${ico("book", 14)} Research tree…</button></div>`
    );
  }
  /** The Workshop: from Evolve it has a way back; opened from the Bag (on top of it) the close button returns there. */
  const workshopBody = () =>
    (stack.length > 1 ? "" : backLink("evolve", "Evolve")) +
    FacUI.workshopCard(p) +
    EvUI.workshop(p, workshopPick) +
    `<div class="pk-actions pk-links"><button type="button" class="btn small" data-act="${isOpen("bag") ? "popup-close" : "goto"}" data-arg="bag">${ico("bag", 14)} Bag…</button>
      <button type="button" class="btn small" data-act="push" data-arg="research">${ico("book", 14)} Research tree…</button></div>`;
  const achievementsBody = () =>
    backLink("evolve", "Evolve") + EvUI.achievements();
  function exchangeBody(id) {
    const r = P.find(p, id);
    return r ? EvUI.exchangeHtml(p, r) : null;
  }

  // ---------------- park scene (canvas) ----------------

  function resize() {
    if (Host.active) return; // the walk owns the shared camera for now (the scene is framed again when it comes back)
    const stage = $("park-stage");
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = stage.clientWidth;
    h = stage.clientHeight;
    if (!w || !h) return;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    // The view: a park nobody moved the camera of is framed whole (largest crisp level that fits), a moved one keeps its place.
    view.resize(w, h, dpr);
    if (M.active) view.setMap(M.active.world);
    view.sync(G.Camera);
    if (Edit.active) Edit.refresh(); // the selection panel follows its object
  }

  /** Brings the actors of the active park in line with its residents (arrivals walk in through the gate). */
  function syncScene() {
    const fresh = [...arrivals];
    R.sync(p, cur().id, fresh);
    for (const id of fresh) {
      const r = P.find(p, id);
      if (!r || r.park === cur().id) arrivals.delete(id);
    }
  }

  /**
   * Makes a park the one on screen. Only this park's map and residents exist: the previous scene
   * (actors, particles, baked map) is freed first, and only this park's sprite sheets are loaded
   * (G.Sprites.preload; the shared loader keeps its own cache limit). No timers belong to a park:
   * the single frame loop below draws whichever park is active.
   */
  function showPark(id) {
    const pk = P.parkOf(p, id) || p.parks[0];
    if (sceneId) viewKept[sceneId] = view.state(); // the park that goes off screen keeps its camera for the session
    p.sel = pk.id;
    if (P.Art) P.Art.image("scenes", pk.biome); // starts loading the catch-scene backdrop of this park (nothing is drawn)
    R.clear();
    M.use(pk.biome, pk.seed, pk.size);
    P.Decor.apply(pk, M.active); // the park's own edits: removed scenery gone, placed objects in, sites recomputed
    G.Sprites.preload(
      [...new Set(P.residentsIn(p, pk.id).map((r) => r.dex))],
      4000,
    );
    R.setAway(X.awayIds(p));
    syncScene();
    sceneId = pk.id;
    view.setMap(M.active.world);
    if (viewKept[pk.id]) view.restore(viewKept[pk.id]);
    else view.fit();
    view.sync(G.Camera);
  }

  function switchPark(id) {
    if (!P.parkOf(p, id) || id === sceneId) return;
    showPark(id);
    render();
  }

  const frameStats = { n: 0, total: 0, max: 0, last: 0 }; // CPU ms of the scene's update + draw per frame (tools/smoke_park.js reports it)
  let t = 0,
    last = 0,
    idle = 0; // time since the scene last drew while a popup covers it
  const drawState = { fence: 0, buildings: [], extra: null, overlay: null }; // what the scene is told about each frame (map.js draw)
  const DIMMED_STEP = 0.2; // seconds between two scene frames under a popup (about 5 per second)
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    t += dt;
    G.UI.tick(dt); // also animates the starter cards before the park exists
    if (p && Host.active) {
      // The walk owns the screen (one scene at a time): the park's own clock keeps running underneath.
      parkClock();
      Host.frame(dt);
      return;
    }
    G.Input.endFrame(); // key presses meant for the page must not wait for the walk
    if (!p || !w || !M.active) return;
    let step = dt;
    if (popupOpen()) {
      // The scene is dimmed behind a popup: it only ticks a few times a second, to save the CPU.
      // The park clock (coins, upkeep) keeps its real pace.
      idle += dt;
      if (idle < DIMMED_STEP) return parkClock();
      step = Math.min(idle, 0.05);
    }
    idle = 0;
    const t0 = performance.now();
    R.update(step);
    parkClock();
    moveView(step);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    view.sync(G.Camera);
    ctx.scale(G.Camera.scale, G.Camera.scale);
    G.Camera.apply(ctx);
    const pk = cur();
    const vis = view.visible(40); // only what is on screen is drawn (ground chunks, objects, residents, water)
    drawState.view = vis;
    // The edit mode adds its ghost (Y-sorted with everything) and its grid, plots and selection on top.
    drawState.fence = pk.habitats[pk.biome].fence;
    drawState.buildings = pk.buildings; // built ones show the building, the rest their construction site (map.js)
    drawState.extra = Edit.active ? Edit.drawables(t) : null;
    drawState.overlay = Edit.active
      ? Edit.overlay
      : preview
        ? previewOverlay
        : null;
    M.draw(ctx, t, R.drawables(vis), drawState);
    R.drawFx(ctx);
    M.drawSky(ctx, t, B.weatherNow(pk.biome, pk.seed).id, vis);
    ctx.restore();
    BondUI.draw(ctx, w, h); // the speech bubble over its speaker (CSS pixels)
    const ms = performance.now() - t0;
    frameStats.n++;
    frameStats.total += ms;
    frameStats.last = ms;
    frameStats.max = Math.max(frameStats.max, ms);
  }

  /** The park "day": every 30 s the habitats, upkeep, income, stamina and happiness of ALL parks advance. */
  function parkClock() {
    const due = Math.floor((Date.now() - p.tickAt) / P.TICK_MS);
    if (due > 0) {
      const wasShort = new Set(
        p.parks.filter((x) => x.upkeep.short).map((x) => x.id),
      );
      let back = null;
      if (due > 2)
        back = P.catchUp(p); // a sleeping tab is time away: capped, and it only pauses (never punishes)
      else {
        P.tick(p, due);
        p.tickAt = Date.now();
      }
      for (const pk of p.parks)
        if (pk.upkeep.short && !wasShort.has(pk.id)) {
          toast(
            `${pk.name}: upkeep is overdue. Visitors tip less until you can pay it.`,
            4000,
          );
          P.Talk.remark(p, "upkeep", pk.id); // the partner (or the closest friend) says it gently (talk.js)
        }
      P.commit(p);
      if (back && back.away >= 60000 && !isOpen("announce") && !Host.active)
        pushPopup("announce", { back });
      // A redraw of a popup would rebuild it under the player's hands: only the bar is refreshed then.
      if (
        !busy &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(
          (document.activeElement || {}).tagName || "",
        )
      )
        render();
      else renderBar();
    }
    const left = Math.max(
      0,
      Math.ceil((P.TICK_MS - (Date.now() - p.tickAt)) / 1000),
    );
    const sz = P.sizeInfo(p, cur().id);
    if (P.Audio)
      P.Audio.syncPark(cur().biome, B.weatherNow(cur().biome, cur().seed).id); // the theme and weather beds follow the park on screen
    R.setQuiet(Edit.active || !!preview); // no joy flourishes while the park is being edited or an expansion previewed
    if (!Host.active) {
      const f = view.worldAt(w / 2, h / 2);
      R.setFocus(f.x, f.y); // the partner at best-friend tier stays near the middle of what the player looks at
    }
    BondUI.frame(p);
    $("park-hint").textContent = Edit.active
      ? editHint
      : preview
        ? `${cur().name} · previewing size ${sz.next ? sz.next.step : sz.step}/${sz.max}: the new land is outlined in gold · Confirm to buy, Cancel to leave it`
        : `${cur().name} · size ${sz.step}/${sz.max} · ${B.weatherNow(cur().biome, cur().seed).name} · next park day in ${left} s · click a Pokémon to inspect it · drag to pan, wheel to zoom`;
  }

  let editHint = ""; // the hint line while the edit mode is on (set by the edit UI)
  /** A click or tap on the scene (not a drag): picks the resident under it. */
  function pickAt(e) {
    const rect = cv.getBoundingClientRect();
    const at = view.worldAt(e.clientX - rect.left, e.clientY - rect.top); // the same transform as the edit mode and the preview
    const id = R.pick(at.x, at.y);
    R.select(id);
    if (id) {
      P.Talk.say(p, "tap", id); // a tap is answered (a bubble over it, within its cooldown), whatever else opens
      BondUI.pump();
    }
    // A resident opens its profile popup; closing it returns to the scene with the selection kept.
    if (id) openPopup("profile", id);
    else render();
  }

  // ---------------- moving the view: drag, pinch, wheel, keys ----------------

  const pointers = new Map(); // the presses on the scene: pointer id -> { x, y } (CSS pixels inside the canvas)
  let press = null; // the one-finger press in progress: { x0, y0, lx, ly, moved, panning }
  let pinch = null; // two fingers: { dist }
  let wheelAcc = 0; // the wheel delta not yet worth a zoom level
  const held = new Set(); // arrow keys held down (the view pans while they are)
  let edgeAt = null; // where the pointer is while an item is carried or armed (the view follows it to the edge)
  let lastView = ""; // what the view looked like at the last frame (the edit panel follows an object that moved on screen)

  const local = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const idOf = (e) => (e.pointerId == null ? 0 : e.pointerId);
  const KEYS = P.View.KEYS;

  function onPointerDown(e) {
    if (
      e.pointerType === "mouse" &&
      e.button !== 0 &&
      !(Edit.active && e.button === 2)
    ) {
      pointers.clear();
      return; // a middle or right press does nothing here (the edit mode's right click cancels)
    }
    pointers.set(idOf(e), local(e));
    if (pointers.size === 2) {
      // Two fingers: pinch to zoom and pan with the midpoint. A press that was going to be a click is not one any more.
      press = null;
      Edit.pointerCancel();
      const [a, b] = [...pointers.values()];
      pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
      };
      return;
    }
    if (pointers.size > 2) return;
    const l = local(e);
    press = {
      x0: l.x,
      y0: l.y,
      lx: l.x,
      ly: l.y,
      moved: false,
      panning: false,
    };
    if (Edit.active) Edit.pointerDown(e);
  }
  function onPointerMove(e) {
    const l = local(e);
    if (pointers.has(idOf(e))) pointers.set(idOf(e), l);
    if (pinch) {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      view.pan(mx - pinch.mx, my - pinch.my);
      pinch.mx = mx;
      pinch.my = my;
      // One level per ratio step, so the art always sits on a crisp zoom level.
      const ratio = dist / pinch.dist;
      if (ratio >= KEYS.pinchStep || ratio <= 1 / KEYS.pinchStep) {
        view.zoom(ratio > 1 ? 1 : -1, mx, my);
        pinch.dist = dist;
      }
      return;
    }
    edgeAt = l;
    if (press && pointers.has(idOf(e))) {
      if (
        !press.moved &&
        Math.hypot(l.x - press.x0, l.y - press.y0) > KEYS.dragStart
      ) {
        press.moved = true;
        // A drag that starts on an object (or carries one) belongs to the edit mode; any other drag pans the view.
        press.panning = !(Edit.active && Edit.holding());
        if (press.panning) {
          Edit.pointerCancel();
          $("park-stage").classList.add("panning");
        }
      }
      if (press.panning) view.pan(l.x - press.lx, l.y - press.ly);
      press.lx = l.x;
      press.ly = l.y;
      if (press.panning) return;
    }
    if (Edit.active) Edit.pointerMove(e);
  }
  function onPointerUp(e) {
    pointers.delete(idOf(e));
    $("park-stage").classList.remove("panning");
    if (pinch) {
      if (!pointers.size) pinch = null; // the fingers of a pinch never click
      return;
    }
    const pr = press;
    press = null;
    if (pr && pr.panning) return; // a drag that moved the view is not a click
    if (Edit.active) return Edit.pointerUp(e);
    if (pr && !pr.moved) pickAt(e); // a click or a tap
  }
  function onPointerCancel() {
    pointers.clear();
    press = null;
    pinch = null;
    $("park-stage").classList.remove("panning");
    Edit.pointerCancel();
  }
  /** The wheel zooms around the pointer, one level per notch (a trackpad's small deltas add up first). */
  function onWheel(e) {
    e.preventDefault();
    wheelAcc += e.ctrlKey
      ? e.deltaY * 6
      : e.deltaMode === 1
        ? e.deltaY * 40
        : e.deltaY; // a trackpad pinch arrives as a ctrl wheel
    if (Math.abs(wheelAcc) < KEYS.wheelStep) return;
    const l = local(e);
    view.zoom(wheelAcc < 0 ? 1 : -1, l.x, l.y);
    wheelAcc = 0;
  }
  /** The arrows held down pan the view; with an item being carried or placed, the view follows the pointer at the edge. */
  function moveView(dt) {
    let dx = 0,
      dy = 0;
    if (held.has("ArrowLeft")) dx += 1;
    if (held.has("ArrowRight")) dx -= 1;
    if (held.has("ArrowUp")) dy += 1;
    if (held.has("ArrowDown")) dy -= 1;
    if (
      Edit.active &&
      edgeAt &&
      !press &&
      ["place", "move"].includes(Edit.state.tool)
    ) {
      const m = 28;
      if (edgeAt.x < m) dx += 1;
      if (edgeAt.x > w - m) dx -= 1;
      if (edgeAt.y < m) dy += 1;
      if (edgeAt.y > h - m) dy -= 1;
    }
    if (dx || dy) view.pan(dx * KEYS.panSpeed * dt, dy * KEYS.panSpeed * dt);
    const st = view.state();
    const sig = `${Math.round(st.cx)},${Math.round(st.cy)},${st.level}`;
    if (sig !== lastView) {
      lastView = sig;
      if (Edit.active) Edit.follow(); // the panel beside the selected object stays with it
    }
  }
  /** + - 0 and the arrows, when nothing else wants them. Returns true when the key was used. */
  function viewKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const k = e.key;
    if (k === "+" || k === "=" || k === "Add") view.zoom(1);
    else if (k === "-" || k === "_" || k === "Subtract") view.zoom(-1);
    else if (k === "0") view.fit();
    else if (k.startsWith("Arrow") && (!Edit.active || e.shiftKey)) {
      // The edit mode keeps the plain arrows for its ghost; Shift + arrows pan there.
      const d = {
        ArrowLeft: [24, 0],
        ArrowRight: [-24, 0],
        ArrowUp: [0, 24],
        ArrowDown: [0, -24],
      }[k];
      if (!d) return false;
      if (!e.repeat) view.pan(d[0], d[1]); // a tap moves a little at once; holding it keeps panning (moveView), repeats add nothing
      held.add(k);
    } else return false;
    return true;
  }

  // ---------------- expanding the park: the preview of the new land ----------------

  /** Swaps the scene on screen for another step of the same park; the residents stay where they stand. */
  function swapScene(pk, step) {
    M.use(pk.biome, pk.seed, step);
    P.Decor.apply(pk, M.active);
    view.setMap(M.active.world);
    R.revalidate();
  }

  /** Draws the new land: its tiles tinted and its edge outlined in gold, with a label (only what is on screen). */
  function previewOverlay(ctx, t, v) {
    const sc = M.active,
      ts = M.TS;
    if (!preview || !sc) return;
    const x0 = Math.max(0, Math.floor(v.x0 / ts)),
      x1 = Math.min(sc.W - 1, Math.ceil(v.x1 / ts)),
      y0 = Math.max(sc.minTy, Math.floor(v.y0 / ts)),
      y1 = Math.min(sc.H - 1, Math.ceil(v.y1 / ts));
    ctx.save();
    ctx.fillStyle = "rgba(255,210,63,.2)";
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 6]);
    ctx.lineDashOffset = -t * 18;
    ctx.beginPath();
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        if (!sc.isNewTile(tx, ty)) continue;
        ctx.fillRect(tx * ts, ty * ts, ts, ts);
        // an edge between a new tile and an old one is part of the outline
        if (!sc.isNewTile(tx - 1, ty) && tx > 0)
          (ctx.moveTo(tx * ts, ty * ts), ctx.lineTo(tx * ts, ty * ts + ts));
        if (!sc.isNewTile(tx, ty + 1) && ty < sc.H - 1)
          (ctx.moveTo(tx * ts, ty * ts + ts),
            ctx.lineTo(tx * ts + ts, ty * ts + ts));
        if (!sc.isNewTile(tx, ty - 1) && ty > sc.minTy)
          (ctx.moveTo(tx * ts, ty * ts), ctx.lineTo(tx * ts + ts, ty * ts));
      }
    ctx.stroke();
    ctx.setLineDash([]);
    const r = preview.rect,
      label = `New land: +${preview.plan.addTiles} tiles`;
    ctx.font = "bold 15px " + G.FONT.sans;
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#0a1430";
    ctx.strokeText(label, r.x + r.w / 2, r.y + r.h / 2);
    ctx.fillStyle = "#ffd23f";
    ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
    ctx.restore();
  }

  /** The slim bar of the preview: what is being bought, Confirm (or why it is off) and Cancel. */
  function renderPreviewBar() {
    if (!preview) return;
    const pk = P.parkOf(p, preview.parkId),
      c = P.canExpand(p, pk.id),
      n = c.info && c.info.next;
    if (!n) return cancelPreview(); // there is nothing left to buy
    preview.plan = n;
    put(
      $("park-preview-bar"),
      `<div class="pk-pv-main"><b>${esc(pk.name)}: size ${n.step}/${c.info.max}</b> · ${n.w} x ${n.h} tiles · +${n.space} space${stepGains(
        n,
      )
        .map((g) => " · " + g)
        .join("")} · ${n.price} coins · upkeep ${upkeepPlus(n.upkeep)}
        ${c.ok ? "" : `<p class="pk-pv-why" data-why-expand>${esc(c.reasons.join(" "))}</p>`}</div>
      <div class="pk-pv-btns"><button type="button" class="btn gold" data-act="expand-confirm" ${c.ok ? "" : `aria-disabled="true" data-why="${esc(c.why)}" title="${esc(c.why)}"`}>Confirm (${n.price} coins)</button>
        <button type="button" class="btn ghost" data-act="expand-cancel">Cancel</button></div>`,
    );
  }

  /** The Preview button of the Expand card: closes the popups and shows the new land, the camera on it, with Confirm and Cancel. */
  function startPreview() {
    const pk = cur(),
      info = P.sizeInfo(p, pk.id);
    if (!info || info.atMax) return toast(`${pk.name} is at its largest size.`);
    closeAll(false);
    const saved = view.state();
    swapScene(pk, info.next.step);
    // the world rectangle of the new land: where the camera goes
    const sc = M.active,
      ts = M.TS;
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (let ty = sc.minTy; ty < sc.H; ty++)
      for (let tx = 0; tx < sc.W; tx++)
        if (sc.isNewTile(tx, ty)) {
          x0 = Math.min(x0, tx);
          x1 = Math.max(x1, tx);
          y0 = Math.min(y0, ty);
          y1 = Math.max(y1, ty);
        }
    preview = {
      parkId: pk.id,
      saved,
      plan: info.next,
      rect: {
        x: x0 * ts,
        y: y0 * ts,
        w: (x1 - x0 + 1) * ts,
        h: (y1 - y0 + 1) * ts,
      },
    };
    $("park-app").classList.add("previewing");
    syncPopups();
    view.frame(preview.rect, 80);
    view.sync(G.Camera);
    renderPreviewBar();
    focusIn('[data-act="expand-cancel"]', $("park-preview-bar"));
  }

  /** Ends the preview state (the bar goes away); the scene and the camera are the caller's business. */
  function endPreview() {
    preview = null;
    $("park-app").classList.remove("previewing");
    $("park-preview-bar")._html = null;
  }
  /** Leaves the preview: the scene is the park as it is (nothing was bought) and the camera goes back to where it was. */
  function cancelPreview() {
    if (!preview) return;
    const pk = P.parkOf(p, preview.parkId) || cur(),
      saved = preview.saved;
    endPreview();
    swapScene(pk, pk.size);
    view.restore(saved);
    view.sync(G.Camera);
    syncPopups();
    render();
    focusIn('.pk-btab[data-arg="park"]', $("park-bar"));
  }

  /** Confirm: the coins are paid and the park grows; the scene is already the bigger one, with its residents where they were. */
  function confirmPreview() {
    if (!preview) return;
    const pk = P.parkOf(p, preview.parkId),
      r = P.expand(p, pk.id);
    if (!r.ok) return toast(r.why);
    const wasFitted = preview.saved.fitted;
    endPreview();
    swapScene(pk, pk.size);
    if (wasFitted) view.fit(); // a park that was looked at whole keeps being looked at whole
    view.sync(G.Camera);
    P.commit(p);
    syncPopups();
    toast(
      `${pk.name} grew to size ${r.step}/${r.info.max}: ${r.info.w} x ${r.info.h} tiles, +${r.bought.space} resident space.`,
      5000,
    );
    render();
    focusIn('.pk-btab[data-arg="park"]', $("park-bar"));
  }

  // ---------------- sign-in and starter ----------------

  function showLogin() {
    $("scr-park-login").classList.remove("hidden");
    $("park-google").classList.toggle("hidden", G.DB.mode !== "cloud");
    const why = {
      file: "Opened from a file: accounts and saves stay in this browser.",
      config: "No cloud configured: saves stay in this browser.",
      host: "Cloud saves only work on the official site.",
      error: "The cloud is unavailable: saves stay in this browser.",
    };
    $("park-login-mode").textContent =
      G.DB.mode === "cloud"
        ? "Your park is saved to your PokéSurvivor account."
        : why[G.DB.localReason] || "";
  }

  async function submitLogin(ev) {
    ev.preventDefault();
    const err = $("park-login-err"),
      btn = $("park-auth");
    err.textContent = "";
    btn.disabled = true;
    const name1 = $("park-user").value,
      pass = $("park-pass").value;
    const r =
      loginMode === "register"
        ? await G.DB.register(name1, pass)
        : await G.DB.login(name1, pass);
    btn.disabled = false;
    if (!r.ok) {
      err.textContent = r.error;
      return;
    }
    enter();
  }

  function enter() {
    $("scr-park-login").classList.add("hidden");
    p = P.load();
    if (p) return startPark(false);
    const el = $("park-starters");
    el.innerHTML = S.starters()
      .map((s) => {
        const sk = S.skill(s.dex),
          pers = S.personalityFromTraits(s.traits);
        return `<button class="pk-card" style="cursor:pointer;text-align:center;color:inherit;font-family:inherit" data-start="${s.dex}">
        ${spr(s.dex, 112, { scale: 3, h: 100 })}<h3 style="justify-content:center">${S.name(s.dex)}</h3>${G.UI.typeChips(S.types(s.dex))}
        <p class="pk-muted">${pers} · ${S.get(s.dex).roles[0]}</p><p class="pk-muted">${esc(G.TRAIT_TEXT[s.traits[0]] || "")}</p><p><b>${sk.name}</b></p></button>`;
      })
      .join("");
    hydrate(el);
    $("scr-park-starter").classList.remove("hidden");
  }

  function chooseStarter(dex) {
    p = P.create(dex, S.personalityFromTraits(G.STARTER_BY[dex].traits));
    P.start(p);
    $("scr-park-starter").classList.add("hidden");
    startPark(true);
  }

  function startPark(fresh) {
    $("park-app").classList.remove("hidden");
    cv = $("park-cv");
    ctx = cv.getContext("2d");
    resize();
    showPark(P.currentPark(p).id);
    P.Talk.reset(); // another account's session must not leave lines or moments behind
    BondUI.reset();
    TrainerUI.reset(); // a code looked at in another account's session is not shown here
    BondUI.onStart(); // the partner (or the closest friend) says hello in a moment
    const starter = p.residents.find((r) => r.from === "starter");
    if (fresh && starter) {
      R.select(starter.id);
      toast(`${P.nameOf(starter)} is ready to help. Put it to work!`, 3500);
    }
    render();
    // A new player starts with the profile of the partner open: "Assign job" is the first step.
    if (fresh && starter) {
      openPopup("profile", starter.id);
      nudgePark = true;
    }
    // Welcome back: a short summary when the player has been away for a while (nothing is lost, nothing is punished).
    const back = P.returnSummary();
    P.clearReturn();
    // An expedition wrapped up on load (an older version's, or an unreadable one): the team is home, with a clear note.
    const note = X.notice();
    X.clearNotice();
    if (note)
      openPopup("announce", {
        note,
        back: back && back.away >= 60000 ? back : null,
      });
    else if (back && back.away >= 60000 && !fresh)
      openPopup("announce", { back });
    if (!started) {
      started = true;
      installOnce();
    }
    // A trip that was underway when the page closed comes back exactly where it was (on the pause menu).
    if (p.expedition) Host.begin({ paused: true });
  }

  /** Listeners and hooks that must exist exactly once. */
  function installOnce() {
    new ResizeObserver(resize).observe($("park-stage"));
    // The folded First steps list (details) remembers whether the player opened it: `toggle` does not bubble, so it is caught on the way down.
    document.addEventListener(
      "toggle",
      (e) => {
        if (e.target && e.target.matches && e.target.matches('details[data-card="steps"]')) stepsOpen = e.target.open;
      },
      true,
    );
    // One layer for every press on the scene: a drag pans, two fingers pinch, the wheel zooms, a click picks (or, in the edit mode,
    // selects, places and drags objects: the edit mode gets the presses that start on an object).
    cv.addEventListener("pointerdown", (e) => {
      try {
        if (e.pointerId != null) cv.setPointerCapture(e.pointerId);
      } catch (err) {
        /* a synthetic event has no active pointer */
      }
      onPointerDown(e);
    });
    cv.addEventListener("pointermove", onPointerMove);
    cv.addEventListener("pointerup", onPointerUp);
    cv.addEventListener("pointercancel", onPointerCancel);
    cv.addEventListener("pointerleave", () => {
      edgeAt = null;
      Edit.pointerLeave();
    });
    cv.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("keyup", (e) => held.delete(e.key));
    window.addEventListener("blur", () => held.clear());
    cv.addEventListener(
      "contextmenu",
      (e) => Edit.active && e.preventDefault(),
    ); // right click cancels the armed item
    P.Updater.init(
      () =>
        busy ||
        Host.active ||
        Edit.active || // an update waits until the player is done editing
        !!preview || // ...and until an expansion preview is confirmed or cancelled
        popupOpen() ||
        !$("scr-park-login").classList.contains("hidden"),
    );
  }

  // ---------------- boot ----------------

  /**
   * Hand-made art loads lazily, so the first draw of a screen may show the code-drawn fallback: when a picture arrives
   * the bar, the live popup, the edit toolbar and the catch scene are drawn again (a few at a time, not once per file).
   */
  function watchArt() {
    if (!P.Art) return;
    let timer = 0;
    P.Art.onLoad(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!p) return;
        renderBar();
        Edit.refresh();
        const e = topPopup();
        if (e) renderPopup(e);
        renderCatch();
      }, 80);
    });
    // The interface icons are small: ask for them all as soon as the list is known, so they are ready when screens open.
    P.Art.ready.then(() => P.Art.preload(["icons", "biomes"]));
  }

  async function init() {
    if (G.I18n) G.I18n.startDom(); // the player's language (English: nothing changes); the page's texts are translated as they appear
    G.Icons.installCss();
    watchArt();
    EvUI.init({ esc, spr, ico, itm, emb, bar, name });
    BondUI.init({
      park: () => p,
      cur,
      esc,
      spr,
      ico,
      bar,
      name,
      toast,
      render,
      changed,
      push: (id, arg) => pushPopup(id, arg),
      closeTop: () => closePopup(),
      popupOpen,
      sceneOn: () => !Host.active && !!M.active && !!sceneId,
      canMoment: () => !popupOpen() && !Host.active && !busy && !Edit.active && !preview && !!sceneId,
      weatherId: () => B.weatherNow(cur().biome, cur().seed).id,
      screenAt: (x, y) => view.screenAt(x, y),
    });
    NurseryUI.init({
      park: () => p,
      cur,
      esc,
      spr,
      ico,
      bar,
      strip,
      stat,
      name,
      toast,
      render,
      changed,
      commit: () => P.commit(p),
      push: (id, arg) => pushPopup(id, arg),
      goto: (id, arg) => gotoPopup(id, arg),
      close: () => closePopup(),
      popupIds: () => stack.map((e) => e.id),
      closeEntry: (e) => closeEntry(e),
      showPark,
      select: (id) => R.select(id),
      arrive: (id) => arrivals.add(id),
      sync: syncScene,
    });
    DexUI.init({ esc, spr, ico, itm, emb, bar, strip, stat, park: () => p });
    ShinyUI.init({ esc, ico });
    RequestsUI.init({ park: () => p, cur, esc, ico, toast, changed, popupIds: () => stack.map((e) => e.id) });
    ResearchUI.init({ park: () => p, cur, esc, ico, strip, stat, toast, changed, push: (id, arg) => pushPopup(id, arg), closeTop: () => closePopup(), popupIds: () => stack.map((e) => e.id) });
    if (EventsUI) EventsUI.init({ esc, toast, changed });
    if (GoalsUI) GoalsUI.init({ esc, toast, changed, park: () => p });
    if (ProjectsUI) ProjectsUI.init({ esc, toast, changed, render, park: () => p });
    if (P.Clock) P.Clock.measure(); // the web's date for the calendar events (never in Dev mode)
    FacUI.init({ park: () => p, esc, toast, changed });
    MsUI.init({ park: () => p, esc, toast, changed });
    TrainerUI.init({ park: () => p, esc, spr, bar, toast, changed, render, push: (id, arg) => pushPopup(id, arg) });
    LegendsUI.init({
      park: () => p,
      cur,
      esc,
      ico,
      emb,
      spr,
      strip,
      stat,
      toast,
      changed,
      commit: () => P.commit(p),
      showPark,
      goto: (id, arg) => gotoPopup(id, arg),
      closeAll: () => closeAll(),
      edit: () => {
        const c = Edit.canEnter();
        if (!c.ok) return toast(c.why);
        Edit.enter();
      },
      renderCatch,
      floatTrust: (v) => floatText("foe", `${v >= 0 ? "+" : ""}${v} trust`, v >= 0 ? "#b6f5c8" : "#ff9aa4"),
      popupIds: () => stack.map((e) => e.id),
    });
    // The game's "calm" setting (less shaking and flashing) also stills the sparkles of the shinies (css/park.css body.calm).
    const applyCalm = () => document.body.classList.toggle("calm", !!(G.Settings && G.Settings.get("calm")));
    applyCalm();
    if (G.Settings && G.Settings.on) G.Settings.on(applyCalm);
    LinkUI.init({
      park: () => p,
      esc,
      spr,
      ico,
      toast,
      render,
      hydrate,
      backLink,
      commit: () => P.commit(p),
    });
    StoreUI.init({
      esc,
      spr,
      ico,
      emb,
      bar,
      strip,
      stat,
      name,
      hydrate,
      persIco,
      roleIco,
      rewardNote,
      park: () => p,
      evoPanel: (pk, r) => EvUI.panel(pk, r, { readonly: true }),
    });
    BagUI.init({
      esc,
      spr,
      ico,
      itm,
      strip,
      stat,
      name,
      park: () => p,
      packedBalls: () =>
        p.expedition ? p.expedition.pack.tiers : packChoice(),
      packedSupplies: () =>
        p.expedition
          ? p.expedition.pack.supplies || Bg.emptyPack()
          : supplyChoice(),
      packNote: () =>
        p.expedition
          ? "A trip is out: what it carries was fixed when it set out."
          : "The packed numbers are for the next trip.",
      packedBerries: () =>
        p.expedition
          ? `${p.expedition.pack.berries} packed on the trip that is out now.`
          : `Up to ${X.PACK.berries} are packed automatically on a trip.`,
    });
    Edit.init({
      park: () => p,
      cur,
      esc,
      ico,
      toast,
      strip,
      stat,
      host: Host,
      canvas: () => cv,
      view, // the camera of the scene: pointer to tile, tile to screen
      render,
      commit: () => P.commit(p), // the one write of an edit session (Done)
      hint: (t) => (editHint = t),
      popups: {
        push: (id, arg) => pushPopup(id, arg),
        closeAll: () => closeAll(),
        close: closePopup,
      },
    });
    Host.init({
      park: () => p,
      suspend: suspendScene,
      resume: resumeScene,
      openCatch,
      closeCatch,
      ended: tripEnded,
      saved: tripSaved,
    });
    requestAnimationFrame(frame);
    // Clicking outside a popup (on its dimmed backdrop) closes it, unless the popup says otherwise (POPUPS.dismissOutside).
    for (const ev of ["pointerdown", "click"])
      $("park-popups").addEventListener(ev, onBackdrop);
    installTips(); // the notes of the catch scene: hover, focus and the (i) buttons
    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-act]");
      // A tap anywhere but on a note's own (i) button or on the note closes a note that was kept open.
      if (tipPinned && !e.target.closest(".pk-info, #pk-tip")) hideTip();
      if (el && !el.disabled) act(el);
      const st = e.target.closest("[data-start]");
      if (st) chooseStarter(+st.dataset.start);
      const pt = e.target.closest("[data-ptab]");
      if (pt) {
        loginMode = pt.dataset.ptab;
        document
          .querySelectorAll("[data-ptab]")
          .forEach((x) => x.classList.toggle("on", x === pt));
        $("park-auth").textContent =
          loginMode === "register" ? "Create account" : "Sign in";
      }
    });
    $("park-login-form").addEventListener("submit", submitLogin);
    // Keyboard: Enter renames the park, Esc closes the innermost layer, Tab stays inside the open dialog, arrows move
    // between tabs and in the switcher (see onKey).
    document.addEventListener("keydown", onKey);
    $("park-guest").onclick = () => {
      G.DB.playAsGuest();
      enter();
    };
    $("park-google").onclick = async () => {
      const r = await G.DB.loginWithGoogle();
      if (r.ok) enter();
      else if (r.error) $("park-login-err").textContent = r.error;
    };
    if (await G.DB.ready()) enter();
    else showLogin();
  }

  // Scripts are deferred, so the DOM is normally parsed already when this file runs.
  if (document.readyState === "loading")
    window.addEventListener("DOMContentLoaded", init);
  else init();

  return {
    get park() {
      return p;
    },
    /** The camera of the scene (js/park/view.js): level, center, worldAt, tileAt, pan, zoom, fit. */
    view,
    /** Update + draw time of the scene per frame, in ms: { n, total, max, last }; reset it with resetFrameStats(). */
    frameStats,
    resetFrameStats: () =>
      Object.assign(frameStats, { n: 0, total: 0, max: 0, last: 0 }),
    /** The expansion preview: null, or { parkId, plan, rect }. */
    get preview() {
      return preview;
    },
    render,
    /** Popups: open one (replacing what is open), stack one, close the live one, list what is open (bottom to top). */
    open: (id, arg) => openPopup(id, arg),
    push: (id, arg) => pushPopup(id, arg),
    close: () => closePopup(),
    closeAll: () => closeAll(),
    get popups() {
      return stack.map((e) => e.id);
    },
    POPUPS,
    /** The edit mode (js/ui/park-edit-ui.js): enter(), exit(commit), active, session, state, ghost(). */
    edit: Edit,
    /** The Nursery screens (js/ui/park-nursery-ui.js). */
    nursery: NurseryUI,
    /** The visitor board screens (js/ui/park-requests-ui.js). */
    requests: RequestsUI,
    /** The research screens (js/ui/park-research-ui.js). */
    research: ResearchUI,
    /** The legend trails and the trust scene (js/ui/park-legends-ui.js). */
    legends: LegendsUI,
    /** The favourite partner, the speech bubbles and the bond moments (js/ui/park-bond-ui.js). */
    bond: BondUI,
    /** The trainer card, the park snapshot and the Trainer book (js/ui/park-trainer-ui.js). */
    trainer: TrainerUI,
    get report() {
      return lastReport;
    },
    /** The html of an expedition report (what the report popup shows), for tests. */
    reportHtml: (r) => reportHtml(r),
    /** The catch scene as html (and its notes), for tests: the scene is normally drawn by the walk's host. */
    catchHtml: () =>
      p && p.expedition && p.expedition.enc ? encounterCard(p.expedition) : "",
    get catchNotes() {
      return notes;
    },
    /** Tests mount the scene in any element (it normally lives in the walk host's overlay); `done` is what Continue calls. */
    mountCatch: (box, done) => {
      mounted = box;
      if (done) encDone = done;
      box._html = null;
      renderCatch();
    },
    /** Lets the catch scene go again (the opposite of mountCatch). */
    unmountCatch: () => {
      mounted = null;
      closeCatch();
    },
    /** Rebuilds the scene and the screens after the park object was changed behind the UI's back (a page that loads another save). */
    rescene: () => {
      if (!p || Host.active) return;
      if (Edit.active) Edit.exit(false);
      if (preview) endPreview();
      showPark(cur().id);
      resize();
      syncScene();
      render();
    },
  };
})();
