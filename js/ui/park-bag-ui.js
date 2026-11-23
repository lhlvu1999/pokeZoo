/* ============ park-bag-ui.js — Pokemon Park: the Bag screens ============
 * Two popups (js/ui/park-ui.js POPUPS): "bag", everything the park owns in pockets (a tablist: Balls, Food, Evolution items,
 * Supplies, Materials; one popup, so tabs are fine here), and "bagact", the preview-and-confirm step of an action (medicine or
 * a berry for a resident, converting materials into coins). Every action previews its effect and confirms before anything is
 * spent; closing the confirmation (outside, Esc, Cancel) spends nothing. It only draws: the rules are js/park/bag.js (supplies,
 * medicine, conversion), js/park/balls.js and js/park/evolution.js (feed, craft); the tables are js/park/bag-config.js; the
 * clicks are routed by park-ui.js. The pack steppers stay in Expedition: the Bag shows what is packed and links there.
 * Nothing here destroys a valuable item: balls and evolution items are never convertible.
 */
G.ParkBagUI = (() => {
  const P = G.Park,
    S = P.Species,
    Bg = P.Bag,
    BC = P.BagConfig,
    BL = P.Balls,
    Ev = P.Evolution,
    EC = P.EvoConfig,
    E = P.Economy;
  let u = null; // helpers of park-ui.js: esc, spr, ico, itm, strip, stat, name, park(), packedBalls(), packedSupplies(), packNote()
  const state = { tab: "balls" };

  const esc = (s) => u.esc(s);
  const cur = () => u.park();
  const num = (n) => Math.floor(n).toLocaleString("en-US");
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function init(helpers) {
    u = helpers;
  }
  const setTab = (id) => {
    if (BC.POCKETS.some((t) => t.id === id)) state.tab = id;
  };
  const tabs = () => BC.POCKETS.map((t) => t.id);

  // ---------------- rows ----------------

  /** One item of a pocket: icon, name, count / cap, a one-line effect, where it comes from, and its actions. */
  function row(o) {
    return `<div class="pk-bag-row" data-item="${esc(o.id)}">
      <div class="pk-bag-ico">${o.icon}</div>
      <div class="pk-bag-main"><div class="pk-bag-name"><b>${esc(o.name)}</b> <span class="pk-chip pk-bag-n" aria-label="${esc(o.count)} of ${esc(o.cap)}">${esc(o.count)} <span class="pk-muted">/ ${esc(o.cap)}</span></span></div>
        <p class="pk-bag-fx">${esc(o.effect)}</p>
        <p class="pk-muted pk-bag-where"><b>Where from:</b> ${esc(o.where)}</p>
        ${o.extra || ""}
        ${o.actions ? `<div class="pk-actions">${o.actions}</div>` : ""}${o.note ? `<p class="pk-muted">${esc(o.note)}</p>` : ""}</div></div>`;
  }
  const btn = (act, arg, label, o = {}) =>
    `<button type="button" class="btn small ${o.cls || ""}" data-act="${act}" data-arg="${esc(arg)}" ${o.off ? "disabled" : ""}${o.title ? ` title="${esc(o.title)}"` : ""}>${label}</button>`;

  // ---------------- the pockets ----------------

  function ballsPocket(p) {
    const packed = u.packedBalls();
    return `<p class="pk-muted">Balls raise the catch odds. They are never sold or converted. ${esc(u.packNote())}</p>${BL.TIERS.map(
      (t) => {
        const bl = BL.BALLS[t],
          rc = BL.recipe(t);
        const where =
          t === "poke"
            ? `The shop in the Park popup (${E.SHOP.ball.cost} coins) and the resource sites of expeditions.`
            : `Workshop: ${[rc.coins && rc.coins + " coins", rc.rp && rc.rp + " research", rc.berries && rc.berries + " berries"].filter(Boolean).join(" + ")} for ${rc.gives}, reputation rank ${rc.rank} (${E.rankName(rc.rank)}).`;
        return row({
          id: t,
          icon: u.itm(t, 32, bl.name),
          name: bl.name,
          count: BL.count(p, t),
          cap: bl.cap,
          effect: cap1(BL.bonusText(t)) + ". " + bl.blurb,
          where,
          extra: `<p class="pk-muted">${esc(packed[t] ? `Packed: ${packed[t]}.` : "None packed.")}</p>`,
          actions:
            (rc ? btn("bag-craft", t, "Craft…") : "") +
            btn("bag-pack", "", "Pack for expedition…"),
        });
      },
    ).join("")}`;
  }

  function foodPocket(p) {
    const B = EC.BOND.berry;
    const effect = `Share one with a resident: +${B[0][1]} friendship under ${B[0][0]}, +${B[1][1]} under ${B[1][0]}, +${B[2][1]} above (it shrinks as the bond grows). A training drill uses ${EC.DRILL.berries}; on the trail a berry gives +${G.Explore.Config.STAMINA.berry} energy.`;
    return `<p class="pk-muted">Berries are the park's food. They are charged to the upkeep of your parks every day.</p>${row(
      {
        id: "berries",
        icon: u.ico("berry", 32, "Berries"),
        name: "Berries",
        count: num(p.berries),
        cap: num(E.MAX),
        effect,
        where: `Berry Garden (+1 a day), residents that forage, bushes on expeditions, and the shop in the Park popup (${E.SHOP.berries.label}, ${E.SHOP.berries.cost} coins).`,
        extra: `<p class="pk-muted">${esc(u.packedBerries())}</p>`,
        actions:
          btn("bag-use", "berry", "Share a berry…", {
            cls: "gold",
            off: p.berries < 1,
            title: p.berries < 1 ? "You have no berries to share." : "",
          }) +
          btn(
            "buy",
            "berries",
            `Buy ${E.SHOP.berries.label} (${E.SHOP.berries.cost})`,
            {
              off: p.coins < E.SHOP.berries.cost,
              title:
                p.coins < E.SHOP.berries.cost
                  ? `Needs ${E.SHOP.berries.cost} coins.`
                  : "",
            },
          ) +
          btn("bag-pack", "", "Pack for expedition…"),
      },
    )}`;
  }

  /** "Ninetales, Vaporeon and 2 more" for the species an item makes. */
  function targetsText(id) {
    const names = Bg.targetsOf(id).map((d) => S.name(d));
    if (!names.length) return "";
    const shown = names.slice(0, 3).join(", ");
    return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
  }

  function itemRow(p, id) {
    const n = Ev.countOf(p, id),
      users = Bg.usedFor(p, id);
    const now = users.filter((x) => x.state !== "later"),
      later = users.length - now.length;
    const chips = now
      .map(
        (x) =>
          `<span class="pk-chip ${x.state === "ready" ? "ok" : ""}">${esc(P.nameOf(x.r))} ${x.state === "ready" ? "can evolve now" : "needs only this"}</span>`,
      )
      .join(" ");
    const help = users.length
      ? `<p class="pk-bag-help"><b>Could help now:</b> ${chips || '<span class="pk-muted">nobody yet</span>'}${later ? ` <span class="pk-muted">${later} more ${later === 1 ? "resident needs" : "residents need"} other things first</span>` : ""}</p>`
      : '<p class="pk-muted">None of your residents can use it.</p>';
    return row({
      id,
      icon: u.itm(id, 32, Ev.itemName(id)),
      name: Ev.itemName(id),
      count: n,
      cap: 99,
      effect: targetsText(id)
        ? `Evolves into ${targetsText(id)}. Never converted or sold.`
        : "An evolution item. Never converted or sold.",
      where: Bg.itemWhere(id),
      extra: help,
      actions: btn("bag-craft", id, "Craft…"),
    });
  }

  function itemsPocket(p) {
    const ids = Object.keys(EC.ITEM_TIER).sort(
      (a, b) =>
        Ev.countOf(p, b) - Ev.countOf(p, a) ||
        Ev.itemName(a).localeCompare(Ev.itemName(b)),
    );
    const own = ids.filter((id) => Ev.countOf(p, id) > 0),
      rest = ids.filter((id) => !Ev.countOf(p, id));
    const stored = (p.box || []).length;
    return `<p class="pk-muted">Items a Pokémon needs to evolve. They are used up by the evolution and are never converted or sold.${stored ? ` ${stored} stored ${stored === 1 ? "Pokémon is" : "Pokémon are"} not listed under "Could help": ${stored === 1 ? "it" : "they"} cannot evolve in Storage.` : ""}</p>
      ${own.map((id) => itemRow(p, id)).join("") || '<p class="pk-muted">No evolution items yet. Turn one up on an expedition or craft it at the Workshop.</p>'}
      <details class="pk-why" ${own.length ? "" : "open"}><summary>Not owned yet (${rest.length})</summary>${rest.map((id) => itemRow(p, id)).join("")}</details>`;
  }

  function suppliesPocket(p) {
    const packed = u.packedSupplies();
    return `<p class="pk-muted">Every trip carries a free field kit (${Object.entries(
      P.Expedition.FIELD_KIT,
    )
      .map(([k, n]) => `${n} ${k}`)
      .join(
        ", ",
      )}). What you craft is packed on top of it, up to ${BC.SUPPLIES.medicine.packMax} of each, and only what the walk uses is spent.</p>${Bg.SUPPLY_IDS.map(
      (k) => {
        const d = Bg.defOf(k),
          rc = Bg.recipeOf(k),
          n = Bg.count(p, k);
        return row({
          id: k,
          icon: u.ico(d.icon, 32, d.name, d.fb),
          name: d.name,
          count: n,
          cap: d.cap,
          effect: `${d.walk}${d.home ? " " + d.home : ""}`,
          where: `Workshop: ${Bg.costText(rc.cost)} for ${rc.gives}.`,
          extra: `<p class="pk-muted">${esc(packed[k] ? `Packed on top of the kit: ${packed[k]}.` : "Nothing extra packed.")}</p>`,
          actions:
            (k === "medicine"
              ? btn("bag-use", "medicine", "Use on a resident…", {
                  cls: "gold",
                  off: n < 1,
                  title:
                    n < 1
                      ? "You have no medicine. Craft some at the Workshop."
                      : "",
                })
              : "") +
            btn("bag-craft", k, "Craft…") +
            btn("bag-pack", "", "Pack for expedition…"),
          note: k === "medicine" && n < 1 ? "No medicine to use yet." : "",
        });
      },
    ).join("")}`;
  }

  function materialsPocket(p) {
    return `<p class="pk-muted">Gathered on expeditions and kept here (up to ${BC.MATERIALS.herbs.cap} of each; what a trip brings beyond that is sold at the gate). Surplus can be converted into coins; the Workshop reserve is never touched.</p>${Bg.MATERIAL_IDS.map(
      (k) => {
        const d = Bg.defOf(k),
          keep = Bg.reserveOf(k),
          free = Bg.surplus(p, k),
          n = Bg.count(p, k);
        const uses = Bg.recipesUsing(k);
        const hint = keep
          ? `Keeps ${keep} for the ${uses.join(" and ")} ${uses.length === 1 ? "recipe" : "recipes"}.${free ? ` ${free} can be converted.` : " Nothing above the reserve yet."}`
          : `${free} can be converted.`;
        return row({
          id: k,
          icon: u.ico(d.icon, 32, d.name, d.fb),
          name: d.name,
          count: n,
          cap: d.cap,
          effect: `${d.text} Worth ${d.rate} ${d.rate === 1 ? "coin" : "coins"} each.`,
          where: d.where,
          extra: `<p class="pk-muted">${esc(hint)}</p>`,
          actions: btn("bag-convert", k, `Convert surplus (${free})…`, {
            off: free < 1,
            title: free < 1 ? Bg.canConvert(p, k, 1).why : "",
          }),
        });
      },
    ).join("")}`;
  }

  const POCKET = {
    balls: ballsPocket,
    food: foodPocket,
    items: itemsPocket,
    supplies: suppliesPocket,
    materials: materialsPocket,
  };

  // ---------------- the Bag popup ----------------

  /** The tablist and the pocket on view. Left/Right/Home/End on a tab move to another one (park-ui.js onKey). */
  function bagHtml(p) {
    const items = Object.values(p.items).reduce((a, b) => a + b, 0);
    const sup = Bg.SUPPLY_IDS.reduce((t, k) => t + Bg.count(p, k), 0);
    const mat = Bg.MATERIAL_IDS.reduce((t, k) => t + Bg.count(p, k), 0);
    const tablist = `<div class="pk-tabs" role="tablist" aria-label="Bag pockets">${BC.POCKETS.map(
      (t) =>
        `<button type="button" class="pk-tab ${state.tab === t.id ? "on" : ""}" role="tab" id="bag-tab-${t.id}" aria-selected="${state.tab === t.id}" aria-controls="bag-panel" tabindex="${state.tab === t.id ? 0 : -1}" data-act="bag-tab" data-arg="${t.id}">${esc(t.label)}</button>`,
    ).join("")}</div>`;
    return `${u.strip(u.stat("Balls", BL.total(p)), u.stat("Berries", num(p.berries)), u.stat("Items", items), u.stat("Supplies", sup), u.stat("Materials", mat))}
      ${tablist}<div role="tabpanel" id="bag-panel" aria-labelledby="bag-tab-${state.tab}" tabindex="0" class="pk-tabpanel">${POCKET[state.tab](p)}</div>`;
  }

  // ---------------- previews and confirmations ----------------

  /** The title of the confirmation popup. */
  const actTitle = (a) =>
    a.kind === "medicine"
      ? "Use medicine"
      : a.kind === "berry"
        ? "Share a berry"
        : `Convert ${BC.MATERIALS[a.mat].name.toLowerCase()} into coins`;

  const peopleRows = (p, kind) =>
    p.residents
      .map((r) => {
        const c =
          kind === "medicine" ? Bg.canUseMedicine(p, r.id) : berryCheck(p, r);
        const pk = P.parkOf(p, r.park);
        const detail =
          kind === "medicine"
            ? `Stamina ${Math.floor(r.stamina)}/${P.MAX_STAMINA}`
            : `Friendship ${Math.floor(r.friend)}`;
        return `<button type="button" class="btn pk-opt" data-act="bag-pick" data-id="${r.id}" ${c.ok ? "" : "disabled"}>${u.spr(r.dex, 36, { scale: 1, h: 32, shiny: !!r.shiny })} ${u.name(r)} <span class="pk-muted">Lv ${r.lvl} · ${esc(detail)} · ${esc(pk ? pk.name : "?")}</span>
          <small>${esc(c.ok ? (kind === "medicine" ? `Would restore up to ${c.gain} stamina.` : `+${c.gain} friendship.`) : c.why)}</small></button>`;
      })
      .join("");

  /** The existing "Share a berry" rule, read without changing anything: gain, or why not (Evolution.feed). */
  function berryCheck(p, r) {
    if (r.friend >= 100)
      return {
        ok: false,
        why: `${P.nameOf(r)} already trusts you completely.`,
      };
    if (p.berries < 1)
      return { ok: false, why: "You have no berries to share." };
    const gain = EC.BOND.berry.find(([below]) => r.friend < below)[1];
    return {
      ok: true,
      gain,
      from: Math.floor(r.friend),
      to: Math.min(100, Math.floor(r.friend) + gain),
    };
  }

  /** The preview of one action, as lines: what changes, what is spent, what is left. */
  function preview(p, a) {
    if (a.kind === "convert") {
      const c = Bg.canConvert(p, a.mat, a.n),
        d = Bg.defOf(a.mat);
      const left = Bg.count(p, a.mat) - c.n;
      return {
        ok: c.ok,
        why: c.why || "",
        lines: [
          `Converts ${c.n} ${d.name.toLowerCase()} into ${c.coins} coins (${d.rate} each).`,
          `${d.name}: ${Bg.count(p, a.mat)} → ${Math.max(0, left)}. Coins: ${Math.floor(p.coins)} → ${Math.floor(p.coins) + c.coins}.`,
          c.keep
            ? `You keep at least ${c.keep} for the ${Bg.recipesUsing(a.mat).join(" and ")} ${Bg.recipesUsing(a.mat).length === 1 ? "recipe" : "recipes"}.`
            : "",
        ].filter(Boolean),
        go: `Convert for ${c.coins} coins`,
      };
    }
    const r = P.find(p, a.res);
    if (!r)
      return { ok: false, why: "Pick a Pokémon first.", lines: [], go: "" };
    if (a.kind === "medicine") {
      const c = Bg.canUseMedicine(p, r.id);
      return {
        ok: c.ok,
        why: c.why || "",
        lines: c.ok
          ? [
              `${P.nameOf(r)}: stamina ${c.from} → ${c.to} of ${P.MAX_STAMINA} (+${c.gain}).`,
              c.endsTired ? "It is no longer Tired." : "",
              `Uses 1 medicine: ${Bg.count(p, "medicine")} → ${Bg.count(p, "medicine") - 1}.`,
            ].filter(Boolean)
          : [],
        go: "Use medicine",
      };
    }
    const c = berryCheck(p, r);
    return {
      ok: c.ok,
      why: c.why || "",
      lines: c.ok
        ? [
            `${P.nameOf(r)}: friendship ${c.from} → ${c.to} (+${c.gain}; it shrinks as the bond grows).`,
            `Uses 1 berry: ${Math.floor(p.berries)} → ${Math.floor(p.berries) - 1}.`,
          ]
        : [],
      go: "Share the berry",
    };
  }

  /**
   * The body of the confirmation popup: a list of residents to pick (medicine, berry), then the preview with Confirm and Back;
   * converting materials goes straight to the preview, with a stepper for the amount.
   */
  function actHtml(p, a) {
    if (a.kind !== "convert" && !a.res) {
      const list = peopleRows(p, a.kind);
      return `<p class="pk-muted">${a.kind === "medicine" ? "Choose who takes the medicine. Nothing is spent until you confirm on the next step." : "Choose who gets the berry. Nothing is spent until you confirm on the next step."}</p>
        ${list || '<p class="pk-muted">Nobody lives in your parks right now.</p>'}
        <div class="row" style="justify-content:center;margin-top:12px"><button type="button" class="btn ghost" data-act="popup-close">Cancel</button></div>`;
    }
    const pv = preview(p, a);
    const who =
      a.kind === "convert"
        ? ""
        : (() => {
            const r = P.find(p, a.res);
            return r
              ? `<div class="pk-profile">${u.spr(r.dex, 64, { scale: 2, shiny: !!r.shiny })}<div class="grow"><h3>${u.name(r)}</h3>${G.UI.typeChips(S.types(r.dex))}<p class="pk-muted">Lv ${r.lvl} · ${esc((P.parkOf(p, r.park) || { name: "" }).name)}</p></div></div>`
              : "";
          })();
    const stepper =
      a.kind === "convert"
        ? `<div class="pk-packrow"><span class="grow"><b>How many</b> <span class="pk-muted">${Bg.surplus(p, a.mat)} above the reserve</span></span>
          <span class="pk-step"><button type="button" class="btn small" data-act="bag-amt" data-arg="-1" aria-label="Convert one fewer" ${a.n <= 1 ? "disabled" : ""}>−</button><b aria-live="polite" aria-label="${a.n} to convert">${a.n}</b><button type="button" class="btn small" data-act="bag-amt" data-arg="1" aria-label="Convert one more" ${a.n >= Bg.surplus(p, a.mat) ? "disabled" : ""}>+</button>
          <button type="button" class="btn small" data-act="bag-amt" data-arg="max">All surplus</button></span></div>`
        : "";
    return `${who}${stepper}<div class="pk-confirm" role="group" aria-label="Preview"><h4>What will happen</h4>
        ${pv.lines.map((l) => `<p>${esc(l)}</p>`).join("")}${pv.ok ? "" : `<p class="err">${esc(pv.why)}</p>`}</div>
      <div class="pk-actions"><button type="button" class="btn gold" data-act="bag-do" ${pv.ok ? "" : "disabled"}>${esc(pv.go || "Confirm")}</button>
        ${a.kind !== "convert" ? '<button type="button" class="btn ghost" data-act="bag-back">Choose another</button>' : ""}
        <button type="button" class="btn ghost" data-act="popup-close">Cancel</button></div>`;
  }

  return {
    init,
    setTab,
    tabs,
    state,
    bagHtml,
    actHtml,
    actTitle,
    preview,
    berryCheck,
  };
})();
