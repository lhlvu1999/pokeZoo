/* ============ park-store-ui.js — Pokemon Park: the Storage screens ============
 * Popups (js/ui/park-ui.js POPUPS) for the box of Pokémon that live in no park (rules: js/park/storage.js):
 *   "storage"        the box: used/total slots, expansion, search, type filter, sort, and one card per stored Pokémon
 *                    (sprite, name, level, friendship, types, date stored) with Send to a park, Open profile, Release
 *   "storedprofile"  a read-only profile of a stored Pokémon: the same facts as a resident's, frozen, with the evolution
 *                    panel switched off and a clear note
 *   "storepark"      the parks a stored Pokémon can go to, each with its cost or the reason it cannot (the move rules)
 *   "release"        the confirmation of a release (the only one: Pokémon are released from here), Keep is the default
 * It only draws; the clicks that change the park (store, send, release, expand) are routed by park-ui.js. The box has at
 * most Economy.STORAGE.max cards, so the list is a plain redraw; the "storage" popup is drawn once and then lives by itself
 * (like the Pokédex grid) so typing in the search box is never interrupted by a redraw of the park.
 */
G.ParkStoreUI = (() => {
  const P = G.Park,
    S = P.Species,
    St = P.Storage,
    Ev = P.Evolution,
    EC = P.EvoConfig,
    E = P.Economy;
  let u = null; // helpers of park-ui.js: esc, spr, ico, emb, bar, strip, stat, hydrate, park(), parkName, rewardNote
  const state = { f: null, focus: 0, scroll: 0 };
  let view = null; // the open storage popup: { e, root }

  const esc = (s) => u.esc(s);
  const cur = () => u.park();
  const nm = (r) => esc(P.nameOf(r));
  /** The shiny star of a stored Pokémon ('' when it is not one). */
  const shinyStar = (r) => (r.shiny ? ` <span class="pk-shiny" title="Shiny" role="img" aria-label="Shiny">${u.ico("shiny", 14)}</span>` : "");
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString() : "");

  function init(helpers) {
    u = helpers;
    state.f = St.blankFilter();
  }

  // ---------------- the storage popup ----------------

  /** The summary of the box: slots used, where the slots come from, and the expansion (with the reason when it is off). */
  function headHtml(p) {
    const c = St.capacity(p),
      nx = St.nextExpansion(p);
    const parts = [`${c.base} base`];
    if (c.rankBonus)
      parts.push(`${c.rankBonus} from reputation rank ${c.rank}`);
    if (c.bought) parts.push(`${c.bought} bought`);
    if (c.research) parts.push(`${c.research} from research`);
    const buy =
      nx.cost == null
        ? `<button type="button" class="btn small" data-act="store-expand" disabled>More slots</button>`
        : `<button type="button" class="btn small ${nx.ok ? "gold" : ""}" data-act="store-expand" ${nx.ok ? "" : "disabled"}>${u.ico("coin", 14)} +${nx.slots} slots (${nx.cost} coins)</button>`;
    return `${u.strip(
      u.stat("Stored", `${c.used}/${c.total}`),
      u.stat("Free", c.free),
    )}
      <p class="pk-muted">Storage holds Pokémon that live in no park: they cost no upkeep and stay exactly as they are (level, friendship, history, evolution progress). Slots: ${esc(parts.join(" + "))}. Each reputation rank adds ${E.STORAGE.perRank} slots.</p>
      <div class="pk-actions">${buy}<span class="pk-muted">${esc(nx.ok ? "Slots can be bought up to " + c.max + "." : nx.why)}</span></div>`;
  }

  /** The cards of the stored Pokémon that match the filter. */
  function listHtml(p) {
    const all = St.box(p);
    if (!all.length)
      return '<p class="pk-muted">Nothing is in Storage yet. Open a resident\'s profile and press Send to storage, or send a newcomer that has no home here from Waiting for a home.</p>';
    const items = St.list(p, state.f);
    if (!items.length)
      return '<p class="pk-muted">No stored Pokémon match these filters.</p>';
    return items
      .map((r) => {
        const home = P.parkOf(p, r.park);
        return `<div class="pk-store-item ${state.focus === r.id ? "on" : ""}" data-box="${r.id}">
          <div class="pk-store-top">${u.spr(r.dex, 56, { scale: 2, h: 52, shiny: !!r.shiny })}<div class="grow"><b>${nm(r)}</b>${shinyStar(r)}${r.nick ? ` <span class="pk-muted">${esc(S.name(r.dex))}</span>` : ""}
            <div class="pk-muted">Lv ${r.lvl} · friendship ${Math.floor(r.friend)}</div>${G.UI.typeChips(S.types(r.dex))}
            <div class="pk-muted">Stored ${esc(fmtDate(r.storedAt))}${home ? " · from " + esc(home.name) : ""}</div></div></div>
          <div class="pk-actions"><button type="button" class="btn small gold" data-act="push" data-arg="storepark" data-id="${r.id}">Send to a park…</button>
            <button type="button" class="btn small" data-act="push" data-arg="storedprofile" data-id="${r.id}">Open profile</button>
            ${r.legend ? `<span class="pk-chip" data-guardian-stays title="A guardian stays by its own choice. It can rest in Storage.">${u.ico("crown", 12)} Stays by its own choice</span>` : `<button type="button" class="btn small ghost" data-act="push" data-arg="release" data-id="${r.id}">Release into the wild</button>`}</div></div>`;
      })
      .join("");
  }

  const typeOptions = () =>
    `<option value="">All types</option>${Object.keys(G.U.TYPE_NAME)
      .map((t) => `<option value="${t}">${esc(G.U.TYPE_NAME[t])}</option>`)
      .join("")}`;

  /** The shell of the Storage popup, drawn once: the controls keep their own state from then on. */
  function shellHtml(p) {
    const f = state.f;
    const sorts = St.SORTS.map(
      (s) => `<option value="${s.id}">${esc(s.label)}</option>`,
    ).join("");
    return `<div class="pk-store">
      <div id="st-head">${headHtml(p)}</div>
      <div class="pk-store-tools" id="st-tools">
        <input id="st-q" class="field" type="search" maxlength="24" placeholder="Name or #" aria-label="Search stored Pokémon by name or number" spellcheck="false" autocomplete="off" value="${esc(f.q)}">
        <select id="st-type" class="field" aria-label="Filter by type">${typeOptions()}</select>
        <select id="st-sort" class="field" aria-label="Sort by">${sorts}</select>
        <button type="button" class="btn small" id="st-desc" aria-pressed="${f.desc}" aria-label="Reverse the order" title="Reverse the order">⇅</button>
      </div>
      <p class="pk-muted" id="st-count" aria-live="polite"></p>
      <div class="pk-store-grid" id="st-list"></div></div>`;
  }

  /** Redraws the numbers and the cards (the controls are left alone). */
  function paint() {
    if (!view) return;
    const p = cur();
    const set = (id, html) => {
      const el = view.root.querySelector(id);
      if (el && el._html !== html) {
        el.innerHTML = html;
        el._html = html;
        return true;
      }
      return false;
    };
    set("#st-head", headHtml(p));
    const n = St.list(p, state.f).length,
      all = St.box(p).length;
    const tools = view.root.querySelector("#st-tools");
    tools.hidden = !all;
    view.root.querySelector("#st-count").textContent = all
      ? n === all
        ? `${all} stored`
        : `${n} of ${all} stored match`
      : "";
    if (set("#st-list", listHtml(p))) {
      u.hydrate(view.root.querySelector("#st-list"));
      if (state.focus) {
        const el = view.root.querySelector(`[data-box="${state.focus}"]`);
        if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
      }
    }
  }

  function onField(ev) {
    const t = ev.target;
    if (t.id === "st-q") state.f.q = t.value;
    else if (t.id === "st-type") state.f.type = t.value;
    else if (t.id === "st-sort") state.f.sort = t.value;
    else return;
    state.focus = 0;
    paint();
  }
  function onClick(ev) {
    const b = ev.target.closest("#st-desc");
    if (!b) return;
    state.f.desc = !state.f.desc;
    b.setAttribute("aria-pressed", String(state.f.desc));
    paint();
  }

  function mount(e) {
    const root = e.body.querySelector(".pk-store");
    view = { e, root };
    root.querySelector("#st-type").value = state.f.type;
    root.querySelector("#st-sort").value = state.f.sort;
    root.addEventListener("input", onField);
    root.addEventListener("change", onField);
    root.addEventListener("click", onClick);
    paint();
  }
  const resume = () => paint();
  function unmount() {
    view = null;
    state.focus = 0; // the mark of "Open in Storage" lasts for one visit
  }
  /** Opens the box on a Pokémon (from the Pokédex entry): no filter hides it, and its card is marked and scrolled into view. */
  function reveal(boxId) {
    state.f = St.blankFilter();
    state.focus = boxId || 0;
  }

  // ---------------- the read-only profile ----------------

  const titleOf = (id, plain) => {
    const r = St.find(cur(), id);
    return r
      ? plain
        ? P.nameOf(r)
        : `${P.nameOf(r)} · Lv ${r.lvl}`
      : "Stored Pokémon";
  };

  /** What a stored Pokémon would need to evolve, without a single button: it cannot evolve until it lives in a park. */
  function profileHtml(p, id) {
    const r = St.find(p, id);
    if (!r) return null;
    const sk = S.skill(r.dex),
      home = P.parkOf(p, r.park);
    const need = EC.xpToNext(r.lvl);
    const xp =
      r.lvl >= EC.MAX_LEVEL
        ? ""
        : u.bar(
            "Experience",
            Math.max(0, Math.min(100, (r.xp / need) * 100)),
            `${r.xp}/${need}`,
            "mid",
          );
    const hist = r.hist
      .slice()
      .reverse()
      .map((h) => {
        const txt =
          h.k === "name"
            ? `Named ${h.n || "it"}`
            : h.k === "evolve"
            ? `Evolved from ${S.name(h.from)} into ${S.name(h.to)} at level ${h.lvl}`
            : h.k === "bond"
              ? `Bond exchange with ${S.name(h.to)}`
              : h.k === "invite"
                ? "Invited from your PokéSurvivor collection"
                : h.k === "rescue"
                ? `Helped a hurt ${S.name(h.to)} on an expedition`
                : `Learned ${h.m && EC.LESSONS[h.m] ? EC.LESSONS[h.m].name : "a move"}`;
        return `<li>${esc(txt)} <span class="pk-muted">${new Date(h.at).toLocaleDateString()}</span></li>`;
      })
      .join("");
    const lessons = r.learned
      .map((l) => `<span class="pk-chip">${esc(EC.LESSONS[l].name)}</span>`)
      .join(" ");
    return `<div class="pk-card">
        <div class="pk-profile">${u.spr(r.dex, 96, { scale: 3, shiny: !!r.shiny })}
          <div class="grow">${G.UI.typeChips(S.types(r.dex))}${r.shiny ? ` <span class="pk-chip shiny">${u.ico("shiny", 12)} Shiny</span>` : ""}<p class="pk-muted">${u.persIco(r.pers)}${esc(r.pers)} · ${u.roleIco(r.role)}${esc(r.role)} · <span class="pk-chip">${u.ico("storage", 12)} In Storage</span></p>
            ${u.bar("Stamina", r.stamina * 10, `${Math.floor(r.stamina)}/${P.MAX_STAMINA}`)}${u.bar("Happiness", r.happy, r.happy)}${u.bar("Friendship", r.friend, Math.floor(r.friend))}${xp}</div></div>
        ${sk ? `<p><b>${esc(sk.name)}</b>: ${esc(sk.text)}</p>` : ""}
        <p class="pk-muted">Stored ${esc(fmtDate(r.storedAt))}${home ? `. Last lived in ${esc(home.name)}` : ""}. It is frozen: no upkeep, no training and no change until it goes to a park.</p>
        ${lessons ? `<p>Lessons: ${lessons}</p>` : ""}
        ${hist ? `<details class="pk-why"><summary>History (${r.hist.length})</summary><ul>${hist}</ul></details>` : ""}
        <div class="pk-actions"><button type="button" class="btn small gold" data-act="push" data-arg="storepark" data-id="${r.id}">Send to a park…</button>
          ${r.legend ? `<span class="pk-chip" data-guardian-stays>${u.ico("crown", 12)} A guardian stays by its own choice. It can rest in Storage.</span>` : `<button type="button" class="btn small ghost" data-act="push" data-arg="release" data-id="${r.id}">Release into the wild</button>`}
          <button type="button" class="btn small ghost" data-act="push" data-arg="dexentry" data-id="${r.dex}">See in Pokédex</button></div></div>
      <div class="pk-card" data-evo-off>${u.evoPanel(p, r)}</div>`;
  }

  // ---------------- send to a park ----------------

  /** Every park with what it would cost or why the Pokémon cannot live there (the rules of moving a resident). */
  function parkHtml(p, id, err) {
    const r = St.find(p, id);
    if (!r) return null;
    const opts = p.parks
      .map((pk) => {
        const c = St.canWithdraw(p, id, pk.id),
          s = P.summary(p, pk);
        const price = c.ok
          ? c.cost.stamina
            ? `${c.cost.stamina} stamina`
            : `${c.cost.coins} coins (too tired to walk)`
          : "";
        const hint = c.ok
          ? `Costs ${price}. Space ${s.used}/${s.max}.${c.warn ? " " + c.warn : ""}`
          : c.why;
        return `<button type="button" class="btn pk-opt" data-act="store-send" data-id="${id}" data-arg="${pk.id}" ${c.ok ? "" : "disabled"}>${u.emb(s.biome, 20)} ${esc(pk.name)} <span class="pk-muted">${esc(s.biome.name)}</span><small>${esc(hint)}</small></button>`;
      })
      .join("");
    return `<p class="pk-muted">${nm(r)} leaves Storage and joins the park you choose as a resident, with its level, friendship, history and evolution progress exactly as they are. It arrives off duty. The park's space and species rules are checked first, and the trip costs 2 stamina (or 8 coins when it is too tired to walk).</p>
      ${err ? `<p class="err">${esc(err)}</p>` : ""}${opts}
      <div class="row" style="justify-content:center;margin-top:12px"><button type="button" class="btn ghost" data-act="popup-close">Close</button></div>`;
  }

  // ---------------- release (from here only) ----------------

  /**
   * The confirmation of a release, on top of the Storage popup or a stored profile: it names the Pokémon, shows what is
   * given up and the research, says it is permanent, and Keep is the first button (it takes the focus). The last Pokémon
   * the player owns (parks, Storage and newcomers together) needs one more tick.
   */
  function releaseHtml(p, id, ack, shinyAck) {
    const r = St.find(p, id);
    if (!r) return null;
    const c = St.canRelease(p, id);
    const sname = S.name(r.dex),
      rw = c.reward;
    const last = c.ok && c.last;
    const shiny = c.ok && c.shiny;
    const can = c.ok && (!last || ack) && (!shiny || shinyAck);
    const ask = last
      ? `<div class="pk-confirm" role="group" aria-labelledby="pk-rel-last"><h4 id="pk-rel-last">This is the last Pokémon you own</h4>
          <p>${nm(r)} is the only Pokémon you have: none lives in your parks, none waits for a home and none is in Storage. If it leaves, you are left with nobody.</p>
          <label class="pk-check"><input type="checkbox" data-act="release-ack" ${ack ? "checked" : ""}> I understand: leave my parks and Storage empty.</label></div>`
      : "";
    const askShiny = shiny
      ? `<div class="pk-confirm shiny" role="group" aria-labelledby="pk-rel-shiny"><h4 id="pk-rel-shiny">${u.ico("shiny", 16)} ${nm(r)} is a SHINY</h4>
          <p>A shiny is rare: it comes from a lucky trip or a lucky egg. If it goes back to the wild you will not get this one back, and nothing can undo it. It pays the normal research, no more.</p>
          <label class="pk-check"><input type="checkbox" data-act="release-ack-shiny" ${shinyAck ? "checked" : ""}> I understand: release this shiny.</label></div>`
      : "";
    return `<div class="pk-profile">${u.spr(r.dex, 96, { scale: 3, shiny: !!r.shiny })}<div class="grow"><h3>${nm(r)}${shinyStar(r)}</h3>${G.UI.typeChips(S.types(r.dex))}
        <p class="pk-muted">${esc(sname)} · in Storage${r.shiny ? " · Shiny" : ""}</p></div></div>
      ${u.strip(u.stat("Friendship", Math.floor(r.friend)), u.stat("Level", r.lvl), u.stat("History", `${r.hist.length} ${r.hist.length === 1 ? "entry" : "entries"}`), u.stat("Research", rw ? "+" + rw.rp : "-"))}
      <p><b>This is permanent.</b> ${nm(r)} returns to the wild for good and cannot be brought back. Its place in Storage is freed. ${esc(sname)} stays in your Pokédex.</p>
      ${rw ? u.rewardNote(rw, sname) : ""}${askShiny}${ask}
      ${c.ok ? "" : `<p class="err">${esc(c.why)}</p>`}
      <div class="pk-actions"><button type="button" class="btn gold" data-act="popup-close">Keep ${nm(r)}</button>
        <button type="button" class="btn ghost" data-act="release-do" data-id="${r.id}" ${can ? "" : "disabled"}>Release ${nm(r)} for good</button></div>`;
  }

  return {
    init,
    shellHtml,
    mount,
    resume,
    unmount,
    reveal,
    titleOf,
    profileHtml,
    parkHtml,
    releaseHtml,
  };
})();
