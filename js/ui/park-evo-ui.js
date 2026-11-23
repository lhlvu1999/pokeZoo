/* ============ park-evo-ui.js — Pokemon Park: the evolution screens ============
 * HTML for the "Evolution" and "Bonding" sections of the Pokémon profile, the Evolve tab (who can evolve,
 * items and Workshop, achievements), the bond-exchange message and the evolution scene (a skippable canvas
 * animation). It only draws: every rule is in js/park/evolution.js and the clicks are routed by park-ui.js.
 *
 * Evolution is ALWAYS optional: "Not now" does nothing, and a missing or blocked evolution never
 * stops anyone from being cared for. Conditions are shown with icons AND words (never colour alone).
 */
G.ParkEvoUI = (() => {
  const P = G.Park,
    S = P.Species,
    Ev = P.Evolution,
    EC = P.EvoConfig;
  let u = null; // helpers shared by park-ui.js: esc, spr, ico, bar, name
  let filter = "ready"; // Evolve tab: 'ready' | 'all'
  const openGroups = new Set(); // `${resident}:${species}` branches the player expanded

  function init(helpers) {
    u = helpers;
    // <details> remember what the player opened, across the redraws of the panel.
    document.addEventListener(
      "toggle",
      (e) => {
        const d = e.target;
        if (!d.dataset || !d.dataset.grp) return;
        if (d.open) openGroups.add(d.dataset.grp);
        else openGroups.delete(d.dataset.grp);
      },
      true,
    );
  }

  // ---------------- small helpers ----------------

  const ICON = {
    level: "up",
    friendship: "heart",
    item: "star",
    time: "clock",
    weather: "wrain",
    habitat: "sprout",
    ach: "trophy",
  };
  const condIcon = (c) =>
    c.k === "time" && c.v === "day" ? "wsun" : ICON[c.k] || "star";
  /**
   * The picture of an evolution condition: the item's art, the biome's medal, the weather, the heart of friendship, the
   * achievement badge (each falls back to the code-drawn icon of ICON when the art is not delivered).
   */
  function condPic(c, size = 16) {
    const A = P.ArtUI;
    if (!A) return u.ico(condIcon(c), size);
    if (c.k === "item") return u.itm(c.v, size);
    if (c.k === "habitat") {
      const id = Object.keys(EC.HABITAT_ID).find((k) => EC.HABITAT_ID[k] === c.v),
        b = id && P.Biomes.get(id);
      if (b) return u.emb(b, size);
    }
    const art = { friendship: "res-friendship", ach: "achievements" }[c.k] || (c.k === "weather" ? A.weather(c.v) : c.k === "time" && c.v === "day" ? "w-clear" : "");
    return art ? u.ico(art, size, "", condIcon(c)) : u.ico(condIcon(c), size);
  }
  const itemChip = (p, id) =>
    `<span class="pk-chip">${u.itm(id, 16)} ${u.esc(Ev.itemName(id))} ×${Ev.countOf(p, id)}</span>`;
  const cost = (c) =>
    [
      c.coins && `${c.coins} coins`,
      c.rp && `${c.rp} research`,
      c.berries && `${c.berries} berries`,
    ]
      .filter(Boolean)
      .join(" + ");
  const title = (a) => (a ? ` title="${u.esc(a)}"` : "");
  const pct = (n, d) => Math.max(0, Math.min(100, (n / d) * 100));

  /** Progress text of a counter-based achievement ("120/1000 steps"), or ''. */
  function progress(r, id) {
    const [a, b, c] = id.split(":");
    if (a === "walk_steps") return `${r.cnt.steps || 0}/${b} steps`;
    if (a === "use_move") return `${r.cnt["use:" + b] || 0}/${c} uses`;
    if (a === "damage_taken")
      return `best battle so far: ${(r.cnt.battle || 0) * EC.COUNT.damagePerStamina}/${b}`;
    return "";
  }

  /** What the player can DO about one missing achievement: a lesson button, the exchange, or just how it is earned. */
  function achHelp(p, r, c) {
    const src = Ev.sourceOf(c.v);
    if (!src) return `<span class="pk-muted">${u.esc(c.reason)}</span>`;
    const [a, b] = c.v.split(":");
    let btn = "";
    if (a === "learn_move" || a === "learn_move_type") {
      const lid =
        a === "learn_move"
          ? b
          : Object.keys(EC.LESSONS).find((k) => EC.LESSONS[k].type === b);
      const can = Ev.canLearn(p, r.id, lid);
      btn = `<button class="btn small" data-act="learn" data-id="${r.id}" data-arg="${lid}" ${can.ok ? "" : "disabled"}${title(can.ok ? "" : can.why)}>Learn ${u.esc(EC.LESSONS[lid].name)} (${EC.LESSONS[lid].rp} research)</button>${can.ok ? "" : `<br><span class="pk-muted">${u.esc(can.why)}</span>`}`;
    } else if (src.kind === "exchange")
      btn = `<button class="btn small" data-act="push" data-arg="exchange" data-id="${r.id}">Bond exchange…</button>`;
    const prog = progress(r, c.v);
    return `<span class="pk-muted">${u.esc(src.text)}${prog ? ` (${prog})` : ""}</span> ${btn}`;
  }

  /** What the player can do about a missing item: how many they have and the Workshop recipe. */
  function itemHelp(p, c) {
    const can = Ev.canCraft(p, c.v);
    const rc = Ev.recipe(c.v);
    return `${itemChip(p, c.v)} <button class="btn small" data-act="craft" data-arg="${c.v}" ${can.ok ? "" : "disabled"}${title(can.ok ? "" : can.why)}>Craft (${u.esc(cost(can.cost || rc))})</button>${can.ok ? "" : `<br><span class="pk-muted">${u.esc(can.why)}</span>`}`;
  }

  /** One condition of an edge: icon, words, Met/Missing, and help when it is missing. */
  function condRow(p, r, c, ro) {
    let help = "";
    if (!c.met && ro)
      // A stored Pokémon only reads what it needs: no craft, learn or exchange button.
      help = `<span class="pk-muted">${u.esc(c.deferred ? c.deferred : c.reason || c.text)}</span>`;
    else if (!c.met) {
      if (c.deferred)
        help = `<span class="pk-chip no">Not available yet</span> <span class="pk-muted">${u.esc(c.deferred)}</span>`;
      else if (c.k === "item") help = itemHelp(p, c);
      else if (c.k === "ach") help = achHelp(p, r, c);
      else {
        help = `<span class="pk-muted">${u.esc(c.reason)}</span>`;
        const biome = P.Biomes.get(
          Object.keys(EC.HABITAT_ID).find((k) => EC.HABITAT_ID[k] === c.v),
        );
        if (c.k === "habitat" && biome && !biome.enabled)
          help += ' <span class="pk-chip">Opens in a later update</span>';
      }
    }
    return `<li class="pk-cond ${c.met ? "met" : "miss"}">${condPic(c, 20)}<div class="grow"><span>${u.esc(c.text)}</span>${c.met ? "" : `<div>${help}</div>`}</div>
      <span class="pk-chip ${c.met ? "ok" : "no"}">${c.met ? "Met" : "Missing"}</span></li>`;
  }

  // ---------------- the Evolution section of a profile ----------------

  function branchHtml(p, r, g, many, ro) {
    const key = `${r.id}:${g.to}`;
    const open = openGroups.has(key) || g.ready || !many;
    const alts = g.edges.length > 1;
    const edges = g.edges
      .map((e, i) => {
        const use = e.items.length
          ? ` using ${e.items.map(Ev.itemName).join(" + ")}`
          : "";
        const go = e.met && !ro
          ? `<button class="btn gold" data-act="evolve" data-id="${r.id}" data-arg="${g.to}:${e.index}" ${g.cap.ok ? "" : "disabled"}>Evolve into ${u.esc(g.name)}${u.esc(use)}</button>`
          : "";
        return `<div class="pk-edge ${e.met ? "met" : ""}">${alts ? `<b>${i ? "Or" : "Either"}:</b>` : ""}<ul class="pk-conds">${e.conditions.map((c) => condRow(p, r, c, ro)).join("")}</ul>${go}</div>`;
      })
      .join("");
    let capNote = "";
    if (ro) capNote = "";
    else if (g.ready && !g.cap.ok) {
      const rooms = g.cap.rooms.length
        ? `<p class="pk-muted">Room for it in: ${g.cap.rooms.map((o) => u.esc(o.name)).join(", ")}.</p>
           <button class="btn small" data-act="push" data-arg="move" data-id="${r.id}">Move ${u.name(r)} to another park…</button>`
        : '<p class="pk-muted">No other park has room right now either.</p>';
      capNote = `<div class="pk-alert-note"><b>Not enough space.</b> ${u.esc(g.cap.why)}${rooms}</div>`;
    } else if (g.ready && g.cap.size > g.cap.now)
      capNote = `<p class="pk-muted">${u.esc(g.name)} takes ${g.cap.size} space (now ${g.cap.now}); ${u.esc(P.parkOf(p, r.park).name)} has room.</p>`;
    return `<details class="pk-evo-g ${g.ready ? "ready" : ""}" data-grp="${key}" ${open ? "open" : ""}>
      <summary>${u.spr(g.to, 40, { scale: 1, h: 36 })}<b>${u.esc(g.name)}</b>
        <span class="pk-chip ${g.ready ? "ok" : "no"}">${g.ready ? "Possible now" : "Not yet"}</span></summary>${edges}${capNote}</details>`;
  }

  /**
   * "Evolution" card section for the resident `r`. `o.readonly` is the section of a Pokémon in Storage: the same branches
   * and conditions, no buttons, and a note that it cannot evolve until it lives in a park.
   */
  function panel(p, r, o = {}) {
    const ro = !!o.readonly;
    const v = Ev.view(p, r);
    const fam = G.Evolution.familyOf(r.dex);
    const line =
      fam && fam.members.length > 1
        ? `<p class="pk-muted">Evolution line: ${fam.members.map((d) => (d === r.dex ? `<b>${S.name(d)}</b>` : S.name(d))).join(" · ")}</p>`
        : "";
    if (!v.groups.length)
      return `<div class="pk-evo"><h4>Evolution</h4>${line}<p class="pk-muted">${u.name(r)} has no further evolution. It stays a valued resident: its park skill and expedition role are unchanged.</p></div>`;
    const lead = v.ready
      ? `<p><span class="pk-chip ok">${u.ico("sparkle", 14, "", "up")} Evolution ready</span> <span class="pk-muted">Optional: nothing changes unless you confirm, and it can wait as long as you like.</span></p>`
      : "";
    const hint = v.hint
      ? `<p class="pk-hint"><b>Research note:</b> ${u.esc(v.hint.name)}: ${u.esc(v.hint.text)}.<br><span class="pk-muted">${u.esc(v.hint.how || "")}</span></p>`
      : "";
    const notNow = v.ready && !ro
      ? '<div class="pk-actions"><button class="btn small ghost" data-act="evo-later">Not now</button></div>'
      : "";
    const many = v.groups.length > 2;
    const stored = ro
      ? `<p class="pk-alert-note" role="note"><b>In Storage: it cannot evolve.</b> ${v.ready ? "Its conditions are met, but it " : "It "}can only evolve while it lives in a park. Send it to a park first; its progress is kept exactly as it is.</p>`
      : "";
    return `<div class="pk-evo"><h4>Evolution ${v.groups.length > 1 ? `<span class="pk-muted">${v.groups.length} branches</span>` : ""}</h4>${stored}${line}${ro ? "" : lead}${ro ? "" : hint}
      ${v.groups.map((g) => branchHtml(p, r, g, many, ro)).join("")}${notNow}
      <p class="pk-muted">Level and friendship stay as they are; its job, name, park and history carry over.</p></div>`;
  }

  /** "Bonding & training" section: level progress, berry, drills, bond exchange, lessons, history. */
  function bonding(p, r) {
    const need = EC.xpToNext(r.lvl),
      D = EC.DRILL;
    const full = r.lvl >= EC.MAX_LEVEL;
    const gain =
      r.friend >= 100 ? 0 : EC.BOND.berry.find(([b]) => r.friend < b)[1];
    const away = p.expedition && p.expedition.team.includes(r.id);
    const drillOff = away || r.stamina < D.stamina || p.berries < D.berries;
    const drillWhy = away
      ? "Out on an expedition."
      : r.stamina < D.stamina
        ? "Too tired."
        : p.berries < D.berries
          ? "Needs a berry."
          : "";
    const lessons = r.learned
      .map((id) => `<span class="pk-chip">${u.esc(EC.LESSONS[id].name)}</span>`)
      .join(" ");
    const hist = r.hist
      .slice()
      .reverse()
      .map((h) => {
        const when = new Date(h.at).toLocaleDateString();
        const txt =
          h.k === "name"
            ? `Named ${h.n || "it"}`
            : h.k === "evolve"
            ? `Evolved from ${S.name(h.from)} into ${S.name(h.to)} at level ${h.lvl}`
            : h.k === "bond"
              ? `Bond exchange with ${S.name(h.to)}`
              : h.k === "invite" ? "Invited from your PokéSurvivor collection" : h.k === "hatch" ? P.Nursery.historyLine(h, (P.parkOf(p, h.park) || {}).name) : h.k === "rescue"
                ? `Helped a hurt ${S.name(h.to)} on an expedition`
                : `Learned ${h.m ? EC.LESSONS[h.m].name : "a move"}`;
        return `<li>${u.esc(txt)} <span class="pk-muted">${when}</span></li>`;
      })
      .join("");
    return `<div class="pk-evo"><h4>Bonding &amp; training <span class="pk-muted">${r.gender === "male" ? "Male" : "Female"}</span></h4>
      ${full ? "" : u.bar("Experience", pct(r.xp, need), `${r.xp}/${need}`, "mid")}
      <div class="pk-actions">
        <button class="btn small" data-act="feed" data-id="${r.id}" ${gain && p.berries >= 1 ? "" : "disabled"}${title(gain ? "" : "Already a perfect bond.")}>Share a berry (+${gain} friendship)</button>
        <button class="btn small" data-act="drill" data-id="${r.id}" data-arg="atk" ${drillOff ? "disabled" : ""}${title(drillWhy)}>Strength drill</button>
        <button class="btn small" data-act="drill" data-id="${r.id}" data-arg="def" ${drillOff ? "disabled" : ""}${title(drillWhy)}>Guard drill</button>
        <button class="btn small" data-act="push" data-arg="exchange" data-id="${r.id}">Bond exchange…</button></div>
      <p class="pk-muted">A drill costs ${D.stamina} stamina and ${D.berries} berry for ${EC.XP.drill} experience (Strength: ${r.cnt.train_atk || 0}, Guard: ${r.cnt.train_def || 0}). Park jobs and expeditions train too.</p>
      ${lessons ? `<p>Lessons: ${lessons}</p>` : ""}
      ${hist ? `<details class="pk-why"><summary>History (${r.hist.length})</summary><ul>${hist}</ul></details>` : ""}</div>`;
  }

  // ---------------- the Evolve tab ----------------

  const setFilter = (f) => (filter = f);

  function row(p, r, targets) {
    const pk = P.parkOf(p, r.park);
    const v = Ev.view(p, r);
    const what = v.ready
      ? `<span class="pk-chip ok">${u.ico("sparkle", 14, "", "up")} Ready</span> to become ${targets.map(S.name).map(u.esc).join(" / ")}${v.canConfirm ? "" : ' <span class="pk-muted">(needs space)</span>'}`
      : v.hint
        ? `<span class="pk-muted">${u.esc(v.hint.name)}: ${u.esc(v.hint.text)}</span>`
        : '<span class="pk-muted">Fully evolved.</span>';
    return `<button class="pk-row" data-act="evo-open" data-id="${r.id}">${u.spr(r.dex, 44, { scale: 1, h: 40, shiny: !!r.shiny })}
      <div class="grow"><b>${u.name(r)}</b> <span class="pk-muted">Lv ${r.lvl} · ${u.esc(pk.name)}</span><br>${what}</div></button>`;
  }

  function recipeRow(p, id, sel) {
    const can = Ev.canCraft(p, id);
    const rc = Ev.recipe(id);
    return `<button class="btn pk-opt ${sel === id ? "sel" : ""}" data-craft="${id}" data-act="craft" data-arg="${id}" ${can.ok ? "" : "disabled"}>${u.itm(id, 24)} ${u.esc(Ev.itemName(id))} <span class="pk-muted">you have ${Ev.countOf(p, id)}</span>
      <small>${u.esc(cost(rc))}${rc.rank > 1 ? ` · rank ${rc.rank}` : ""}${can.ok ? "" : " · " + u.esc(can.why)}</small></button>`;
  }

  function achRows() {
    const defs = G.ACHIEVEMENT_DEFS;
    return Object.keys(defs)
      .sort()
      .map((id) => {
        const src = Ev.sourceOf(id);
        const state =
          src.kind === "deferred"
            ? `<span class="pk-chip no">Not available yet</span> ${u.esc(src.reason)}`
            : `<span class="pk-chip ok">Available</span> ${u.esc(src.text)}`;
        return `<li>${P.ArtUI ? P.ArtUI.only(P.ArtUI.achCat(id), 16) : ""} <b>${u.esc(defs[id].name)}</b><br><span class="pk-muted">${u.esc(defs[id].desc)}</span><br>${state}</li>`;
      })
      .join("");
  }

  /** Evolve popup: who can evolve (ready now, or everyone with an evolution); a row opens that resident's Evolution popup. */
  function list(p) {
    const ready = Ev.readyList(p);
    const readyIds = new Set(ready.map((x) => x.r.id));
    const withEvo = p.residents.filter(
      (r) => G.Evolution.optionsFor(r.dex).length,
    );
    const rows =
      filter === "ready"
        ? ready.map((x) => row(p, x.r, x.targets)).join("") ||
          '<p class="pk-muted">Nobody is ready to evolve right now. That is fine: evolution is optional. The research note of each resident says what it still needs.</p>'
        : withEvo
            .map((r) =>
              row(
                p,
                r,
                readyIds.has(r.id) ? ready.find((x) => x.r === r).targets : [],
              ),
            )
            .join("") ||
          '<p class="pk-muted">Nobody here has an evolution.</p>';
    // Pokémon in Storage cannot evolve: they are listed apart, with the way to make it possible.
    const stored = (p.box || []).filter((r) => G.Evolution.optionsFor(r.dex).length);
    const storedHtml = stored.length
      ? `<details class="pk-why"><summary>In Storage (${stored.length})</summary>${stored
          .map(
            (r) => `<div class="pk-slot full">${u.spr(r.dex, 40, { scale: 1, h: 36, shiny: !!r.shiny })}<div class="grow"><b>${u.name(r)}</b> <span class="pk-muted">Lv ${r.lvl}</span><br>
              <span class="pk-chip">In storage: withdraw to evolve</span></div>
              <button type="button" class="btn small" data-act="store-open" data-id="${r.id}">${u.ico("storage", 14)} Open in Storage</button></div>`,
          )
          .join("")}</details>`
      : "";
    return `<div class="pk-card"><h3>Evolution <span class="pk-muted">optional, always your choice</span></h3>
        <div class="pk-actions"><button class="btn small ${filter === "ready" ? "gold" : ""}" data-act="evo-filter" data-arg="ready" aria-pressed="${filter === "ready"}">Can evolve now (${ready.length})</button>
          <button class="btn small ${filter === "all" ? "gold" : ""}" data-act="evo-filter" data-arg="all" aria-pressed="${filter === "all"}">All with an evolution (${withEvo.length})</button></div>
        <div class="pk-rows">${rows}</div>${storedHtml}</div>`;
  }

  /** The Workshop's balls: Great and Ultra Balls (and the one Master Ball), with their cost, rank and what they add to the odds. */
  function ballRows(p, sel) {
    const BL = P.Balls;
    return BL.TIERS.filter((t) => BL.recipe(t))
      .map((t) => {
        const bl = BL.BALLS[t],
          rc = BL.recipe(t),
          can = BL.canCraft(p, t);
        return `<button type="button" class="btn pk-opt ${sel === t ? "sel" : ""}" data-craft="${t}" data-act="craft-ball" data-arg="${t}" ${can.ok ? "" : "disabled"}>${u.ico(bl.icon, 24)} ${u.esc(bl.name)} ×${rc.gives} <span class="pk-muted">you have ${BL.count(p, t)} · ${u.esc(BL.bonusText(t))}</span>
          <small>${u.esc(cost(rc))}${rc.rank > 1 ? ` · rank ${rc.rank}` : ""}${can.ok ? "" : " · " + u.esc(can.why)}</small></button>`;
      })
      .join("");
  }

  /** Workshop and items popup: what the player carries, and what the Workshop can craft. */
  /** The Workshop's supplies: medicine, bait and tools (bag.js), made from materials and berries. */
  function supplyRows(p, sel) {
    const Bg = P.Bag;
    return Bg.SUPPLY_IDS.map((k) => {
      const d = Bg.defOf(k),
        can = Bg.canCraftSupply(p, k);
      return `<button type="button" class="btn pk-opt ${sel === k ? "sel" : ""}" data-craft="${k}" data-act="craft-supply" data-arg="${k}" ${can.ok ? "" : "disabled"}>${u.ico(d.icon, 24, d.name, d.fb)} ${u.esc(d.name)} ×${can.gives} <span class="pk-muted">you have ${Bg.count(p, k)}/${d.cap}</span>
        <small>${u.esc(Bg.costText(can.cost))}${can.ok ? "" : " · " + u.esc(can.why)}</small></button>`;
    }).join("");
  }

  /** `sel` = the item the Bag sent the player here to craft: its button is marked (the page focuses it). */
  function workshop(p, sel = "") {
    const bag = Object.keys(p.items);
    const wanted = Ev.wantedItems(p);
    const ids = Object.keys(EC.ITEM_TIER);
    const useful = ids.filter((id) => wanted.has(id)),
      rest = ids.filter((id) => !wanted.has(id));
    const rk = P.Economy.rank(p.rep);
    return `<div class="pk-card"><h3>Poké Balls <span class="pk-muted">a better ball raises the catch odds</span></h3>
        <p class="pk-muted">Poké Balls are sold in the shop. The Workshop makes Great Balls (x1.5 catch chance) and Ultra Balls (x2), and, at the top reputation rank, one Master Ball that never fails. You choose which tiers to pack for a trip in Expedition.</p>
        ${ballRows(p, sel)}</div>
      <div class="pk-card"><h3>Supplies <span class="pk-muted">medicine, bait and tools</span></h3>
        <p class="pk-muted">Made from herbs, ore and wood gathered on expeditions, and berries. Every trip also carries a free field kit; what you craft here is packed on top of it from the Bag.</p>
        ${supplyRows(p, sel)}</div>
      <div class="pk-card"><h3>Items</h3>${bag.length ? bag.map((id) => itemChip(p, id)).join(" ") : '<p class="pk-muted">No evolution items yet. Stones turn up at expedition resource sites; the Workshop below makes them for coins, research and berries.</p>'}</div>
      <div class="pk-card"><h3>Workshop <span class="pk-muted">reputation rank ${rk}</span></h3>
        <p class="pk-muted">Craft items your residents need. Exotic items need a higher reputation rank.</p>
        ${useful.map((id) => recipeRow(p, id, sel)).join("") || '<p class="pk-muted">None of your residents needs an item right now.</p>'}
        <details class="pk-why" ${rest.includes(sel) ? "open" : ""}><summary>Every recipe (${rest.length} more)</summary>${rest.map((id) => recipeRow(p, id, sel)).join("")}</details></div>`;
  }

  /** Achievements popup: the ones some evolutions ask for, and how each is earned. */
  function achievements() {
    return `<div class="pk-card"><h3>Achievements</h3><p class="pk-muted">Some evolutions ask for an achievement. Each one says how it is earned, or that it is not available yet.</p>
        <ul class="pk-ach">${achRows()}</ul></div>`;
  }

  // ---------------- bond exchange message ----------------

  /** Partners for `r`: every other resident of its park, with the reason when the exchange is not possible. */
  function exchangeHtml(p, r) {
    const X = EC.EXCHANGE;
    // Friends that can take part come first.
    const mates = p.residents
      .filter((o) => o.park === r.park && o.id !== r.id)
      .sort((a, b) => !!Ev.exchangeProblem(p, r, a) - !!Ev.exchangeProblem(p, r, b));
    const opts = mates
      .map((o) => {
        const why = Ev.exchangeProblem(p, r, o);
        return `<button class="btn pk-opt" data-act="exchange" data-id="${r.id}" data-arg="${o.id}" ${why ? "disabled" : ""}>${u.spr(o.dex, 36, { scale: 1, h: 32 })} ${u.name(o)} <span class="pk-muted">Lv ${o.lvl} · friendship ${Math.floor(o.friend)}</span>
          <small>${u.esc(why || "Both swap keepsakes: +" + EC.BOND.exchange + " friendship each.")}</small></button>`;
      })
      .join("");
    return `<p>${u.name(r)} swaps keepsakes with a friend in ${u.esc(P.parkOf(p, r.park).name)}. It is the park's version of a trade: nobody leaves, and both earn <b>Bond Exchange</b>.</p>
      <p class="pk-muted">Both need friendship ${X.minFriend}+ and ${X.stamina} stamina, and must live in the same park and not be away.</p>
      ${opts || '<p class="pk-muted">Nobody else lives here. Move a friend in first.</p>'}
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn ghost" data-act="popup-close">Close</button></div>`;
  }

  // ---------------- evolution scene ----------------

  let scene = null; // { raf, skip }
  /**
   * The evolution scene: the old sprite glows, the two silhouettes flash faster and faster, and the new
   * form appears with a ring of light. A click on Skip (or anywhere on the picture) jumps to the end.
   * The change itself has already been made by the rule: this is only the show.
   */
  function playScene(box, from, to, done, shiny = false, label = "") {
    const cv = box.querySelector("#evo-cv"),
      msg = box.querySelector("#evo-msg"),
      btn = box.querySelector("#evo-skip");
    const ctx = cv.getContext("2d");
    const A = new G.Sprites.Animator(from, 1, shiny), // a shiny stays a shiny through the evolution (a form with no shiny sheets falls back to normal)
      Bn = new G.Sprites.Animator(to, 1, shiny);
    A.dir = Bn.dir = 0; // facing the viewer
    const off = document.createElement("canvas");
    off.width = cv.width;
    off.height = cv.height;
    const octx = off.getContext("2d");
    const T = { glow: 1.3, flash: 2.7, reveal: 3.3 };
    let t = 0,
      last = performance.now(),
      sounded = false;
    if (G.Park && G.Park.Audio) G.Park.Audio.onEvent("evo.charge", { dex: from }); // the old form calls, then the glow and flash build up
    const fx = cv.width / 2,
      fy = cv.height * 0.82;
    const k = (a) => {
      const m = G.Sprites.animMeta(a.dex, "Idle");
      return Math.max(1, Math.min(4, Math.floor((cv.height * 0.6) / (m ? m.ay : 24))));
    };
    /** Draws an animator tinted `white` (0..1) at scale `z`. */
    function draw(a, white, z, alpha = 1) {
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, off.width, off.height);
      octx.imageSmoothingEnabled = false;
      a.scale = (k(a) * z) / G.Sprites.PX;
      a.draw(octx, fx, fy);
      if (white > 0) {
        octx.globalCompositeOperation = "source-atop";
        octx.fillStyle = `rgba(255,255,255,${white})`;
        octx.fillRect(0, 0, off.width, off.height);
        octx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = alpha;
      ctx.drawImage(off, 0, 0);
      ctx.globalAlpha = 1;
    }
    const finish = () => {
      msg.textContent = `${label || S.name(from)} evolved into ${S.name(to)}!`; // the nickname when it has one
      btn.textContent = "Continue";
      btn.dataset.act = "evo-done";
      btn.classList.add("gold");
    };
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (scene.skip && t < T.reveal) t = T.reveal;
      t += dt;
      A.update(dt);
      Bn.update(dt);
      A.loop("Idle");
      Bn.loop("Idle");
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.beginPath();
      ctx.ellipse(fx, fy, 46, 14, 0, 0, 6.2832);
      ctx.fill();
      if (t < T.glow) draw(A, (t / T.glow) * 0.6, 1 + Math.sin(t * 9) * 0.03);
      else if (t < T.flash) {
        // Alternating white silhouettes, faster and faster.
        const u0 = (t - T.glow) / (T.flash - T.glow);
        const period = 0.32 - 0.26 * u0;
        const showNew = Math.floor((t - T.glow) / period) % 2 === 1;
        draw(showNew ? Bn : A, 1, 1 + u0 * 0.18);
      } else {
        const u1 = Math.min(1, (t - T.flash) / (T.reveal - T.flash));
        if (!sounded) {
          sounded = true;
          try {
            // the park's evolution sounds (js/park/audio.js): the reveal hit, the fanfare and the new form's cry; the game's own chime without it
            if (G.Park && G.Park.Audio) G.Park.Audio.onEvent("evo.reveal", { dex: to });
            else if (G.Audio) G.Audio.sfx("levelup");
          } catch (e) {
            /* sound is optional */
          }
        }
        draw(Bn, 1 - u1, 1.15 - 0.15 * u1);
        if (u1 < 1) {
          ctx.strokeStyle = `rgba(255,255,255,${1 - u1})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(fx, fy - 40, 20 + u1 * 110, 0, 6.2832);
          ctx.stroke();
        }
      }
      if (t >= T.reveal && btn.dataset.act !== "evo-done") finish();
      if (box.isConnected && cv.isConnected && scene)
        scene.raf = requestAnimationFrame(frame);
    }
    scene = { skip: false, raf: requestAnimationFrame(frame), done };
  }
  const sceneSkip = () => scene && (scene.skip = true);
  function sceneEnd() {
    if (scene) cancelAnimationFrame(scene.raf);
    const d = scene && scene.done;
    scene = null;
    if (d) d();
  }
  const sceneHtml = (
    name,
    from,
    to,
  ) => `<div class="pk-evo-scene"><canvas id="evo-cv" width="260" height="220" data-act="evo-skip-pic"></canvas></div>
    <p id="evo-msg" class="center"> </p>
    <div class="row" style="justify-content:center;margin-top:8px"><button id="evo-skip" class="btn" data-act="evo-skip">Skip</button></div>`;

  return {
    init,
    panel,
    bonding,
    list,
    workshop,
    achievements,
    exchangeHtml,
    sceneHtml,
    playScene,
    sceneSkip,
    sceneEnd,
    setFilter,
    condPic,
  };
})();
