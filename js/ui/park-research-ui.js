/* ============ park-research-ui.js — Pokemon Park: the Research Lab and the research tree, the park's screens ============
 * The screens of design doc sections 3.3 and 8.4 (rules: js/park/research.js; the table and numbers: js/park/research-config.js).
 * Two popups of the park registry (js/ui/park-ui.js):
 *
 *   research      the tree: what the player has (research points, the Lab level and the tier it opens), the Lab's upgrade, and the four
 *                 branches, each with its nodes (name, effect, price and a state: researched / available / locked with the reason).
 *                 Reached from the Research Lab card of the Park popup and of Land and buildings, from Evolve and the Workshop (where
 *                 research is spent too) and from the bar's "research available" alert. Stacked on the popup it came from.
 *   researchbuy   the confirm step of one node: the effect before and after, the price, what is left, and that it is permanent.
 * The bar keeps its seven launchers: the tree lives under Park. This file only draws and routes presses (act); every rule is in research.js.
 */
G.ParkResearchUI = (() => {
  const P = G.Park,
    R = P.Research,
    RC = P.ResearchConfig,
    H = P.Habitats,
    E = P.Economy;
  let u = null; // the helpers of park-ui.js (set by init)
  const esc = (s) => u.esc(s);
  const AUI = () => P.ArtUI;
  const snd = (name, data) => P.Audio && P.Audio.onEvent(name, data);
  const seenOpen = new Set(); // nodes that could be bought at the last look at the tree and still can (the bar's alert is for the others)

  function init(helpers) {
    u = helpers;
  }

  // ---------------- small pieces ----------------

  const labIco = (size = 44) =>
    AUI() && H.BUILDINGS.research_lab.art ? AUI().html("buildings", H.BUILDINGS.research_lab.art, size, "Research Lab", "pk-bld-ico") : "";
  const money = (n) => (Math.round(n * 100) / 100).toString();
  /** "1 coin" / "1.5 coins" */
  const coins = (n) => `${money(n)} coin${n === 1 ? "" : "s"}`;
  /** "6 research" / "12 research and 60 coins" */
  const costText = (c) => [`${c.rp} research`, c.coins ? `${c.coins} coins` : ""].filter(Boolean).join(" and ");
  const branchOf = (id) => RC.BRANCHES.find((b) => b.id === id);
  const stateText = { bought: "Researched", open: "Available", locked: "Locked" };

  /** A tier chip: "Tier 2". */
  const tierChip = (n) => `<span class="pk-chip" data-tier-chip>Tier ${n}</span>`;

  // ---------------- one node ----------------

  /** One node: name, tier, state, effect, price and its button or the reason it is locked. */
  function nodeCard(p, id) {
    const c = R.check(p, id),
      n = c.node;
    const st = c.status;
    const price = costText(c.cost);
    let tail;
    if (st === "bought") tail = `<p class="pk-rnode-fx"><b>${esc(n.short)}</b> <span class="pk-muted">(active)</span></p>`;
    else if (st === "locked") tail = `<p class="pk-rnode-why pk-muted" data-why-locked>${ico("lock", 14)} ${esc(c.reasons.join(" "))}</p>`;
    else
      tail = `<p class="pk-rnode-fx"><b>${esc(n.short)}</b></p>
        <div class="pk-actions"><button type="button" class="btn small ${c.ok ? "gold" : ""}" data-act="research-pick" data-arg="${n.id}" ${c.ok ? "" : `disabled title="${esc(c.why)}"`}>Research… (${esc(price)})</button></div>
        ${c.ok ? "" : `<p class="pk-rnode-why pk-muted" data-why-short>${esc(c.reasons.join(" "))}</p>`}`;
    return `<li class="pk-rnode ${st}" data-node="${n.id}" data-state="${st}" data-tier="${n.tier}">
        <div class="pk-rnode-head"><b class="pk-rnode-name">${esc(n.name)}</b> ${tierChip(n.tier)}<span class="pk-chip ${st === "bought" ? "ok" : st === "locked" ? "" : "gold"}" data-node-state>${stateText[st]}</span></div>
        <p class="pk-rnode-text pk-muted">${esc(n.text)}</p>
        ${st === "bought" ? "" : `<p class="pk-rnode-cost"><span class="pk-muted">Price</span> ${ico("book", 14)} ${esc(price)}</p>`}
        ${tail}</li>`;
  }
  const ico = (n, s = 14) => u.ico(n, s);

  /** One branch: its icon, how many nodes are researched and the nodes by tier. */
  function branchCard(p, b) {
    const list = RC.NODES.filter((n) => n.branch === b.id).sort((x, y) => x.tier - y.tier);
    const done = list.filter((n) => R.isBought(p, n.id)).length;
    return `<div class="pk-card pk-rbranch" data-branch="${b.id}"><h3><span>${ico(b.icon, 18)} ${esc(b.name)}</span> <span class="pk-chip ${done === list.length ? "ok" : ""}" data-branch-count>${done}/${list.length}</span></h3>
      <p class="pk-muted">${esc(b.text)}</p>
      <ul class="pk-rnodes">${list.map((n) => nodeCard(p, n.id)).join("")}</ul></div>`;
  }

  // ---------------- the Lab ----------------

  /** The upgrade card of one park's Lab: what the next level opens, what it costs, and why it is locked. */
  function upgradeCard(p, pk) {
    const up = R.upgradeInfo(p, pk),
      lv = up.level;
    const now = `<li><b>Now</b> level ${lv}: opens tier ${RC.LAB.levels[lv].tier} of the tree, upkeep ${coins(RC.LAB.levels[lv].upkeep)} a day.</li>`;
    if (up.atMax)
      return `<div class="pk-card" data-lab-upgrade><h3><span>${ico("book", 16)} Research Lab level</span> <span class="pk-muted">${lv}/${RC.LAB.MAX_LEVEL}</span></h3><ul class="pk-limits">${now}</ul><p class="pk-muted">${esc(up.why)}</p></div>`;
    const row = RC.LAB.levels[up.next];
    const chip = (ok, text) => `<span class="pk-chip ${ok ? "ok" : "no"}">${esc(text)}: ${ok ? "met" : "not yet"}</span>`;
    return `<div class="pk-card" data-lab-upgrade><h3><span>Upgrade the Research Lab</span> <span class="pk-muted">${esc(pk.name)} · level ${lv}/${RC.LAB.MAX_LEVEL}</span></h3>
      <ul class="pk-limits">${now}<li><b>Level ${up.next}</b> opens tier ${row.tier}, upkeep ${coins(row.upkeep)} a day.</li></ul>
      <div class="pk-size-steps">${chip(p.coins >= up.cost.coins, `${up.cost.coins} coins`)}${chip(p.rp >= up.cost.rp, `${up.cost.rp} research`)}${chip(E.rank(p.rep) >= up.rank, `Rank ${up.rank}, ${E.rankName(up.rank)}`)}</div>
      <div class="pk-actions"><button type="button" class="btn ${up.ok ? "gold" : ""}" data-act="lab-upgrade" data-arg="${pk.id}" ${up.ok ? "" : `disabled title="${esc(up.why)}"`}>Upgrade to level ${up.next}</button></div>${up.ok ? "" : `<p class="pk-muted" data-why-upgrade>${esc(up.reasons.join(" "))}</p>`}</div>`;
  }

  /** The Research Lab card of the Park popup: its level and what it opens, or how to build one. */
  function parkCard(p, pk) {
    const lv = R.labLevel(pk),
      s = R.summary(p);
    if (!lv) {
      const b = H.canBuild(p, pk, "research_lab"),
        best = R.bestLab(p);
      return `<div class="pk-card pk-lab-card" data-lab-card="none"><h3><span>${ico("book", 18)} Research Lab</span> <span class="pk-chip">not built here</span></h3>
        <p class="pk-muted">${best.level ? `Your Lab is in ${esc(best.park.name)} (level ${best.level}). The tree is shared by every park; a second Lab adds nothing but a higher level.` : `Study the park for permanent upgrades. It takes one land slot (rank ${RC.LAB.rank}, ${H.buildCost(p, "research_lab")} coins).`}</p>
        <div class="pk-actions">${best.level ? `<button type="button" class="btn small ${s.buyable ? "gold" : ""}" data-act="push" data-arg="research">Open research…</button>` : ""}<button type="button" class="btn small ${!best.level && b.ok ? "gold" : "ghost"}" data-act="goto" data-arg="land">Land and buildings…</button></div>${best.level || b.ok ? "" : `<p class="pk-muted" data-why-lab>${esc(b.why)}</p>`}</div>`;
    }
    return `<div class="pk-card pk-lab-card ${s.buyable ? "ready" : ""}" data-lab-card="built"><h3><span>${ico("book", 18)} Research Lab <span class="pk-muted">level ${lv}</span></span>${s.buyable ? ` <span class="pk-chip ok" data-research-ready>${s.buyable} available</span>` : ""}</h3>
      <p>${s.done}/${s.total} researched · opens tier ${RC.LAB.levels[lv].tier} of 3 · ${esc(Math.floor(p.rp))} research</p>
      <div class="pk-actions"><button type="button" class="btn small ${s.buyable ? "gold" : ""}" data-act="push" data-arg="research">Open research…</button></div></div>`;
  }

  /** The Research Lab card of Land and buildings: the level, the upkeep and the way to the tree (only where a Lab stands). */
  function landCard(p, pk) {
    const lv = R.labLevel(pk);
    if (!lv) return "";
    const s = R.summary(p);
    return `<div class="pk-card pk-lab-card" data-lab-land>${`<h3><span>${labIco(28)} Research Lab <span class="pk-muted">level ${lv}/${RC.LAB.MAX_LEVEL}</span></span></h3>`}
      <ul class="pk-limits"><li><b>Opens</b> <span class="pk-muted">tier ${RC.LAB.levels[lv].tier} of the tree. The tree is shared by every park: ${s.done} of ${s.total} researched.</span></li>
        <li><b>Upkeep</b> <span class="pk-muted">${coins(R.labUpkeep(pk))} a day</span></li></ul>
      <div class="pk-actions"><button type="button" class="btn small ${s.buyable ? "gold" : ""}" data-act="push" data-arg="research">Open research…</button></div>
      ${R.upgradeInfo(p, pk).atMax ? "" : `<p class="pk-muted">Upgrades are in the Research popup.</p>`}</div>`;
  }

  // ---------------- the popups ----------------

  /** How the tree works, in plain words (a closed details). */
  const helpCard = () => `<details class="pk-why" data-research-help><summary>How research works</summary><ul>
      <li><b>One tree for the whole sanctuary.</b> What you research works in every park. The Research Lab (rank ${RC.LAB.rank}, ${RC.LAB.cost} coins, one land slot) is where you spend it; your best Lab decides how deep you can go: level 1 opens tier 1, level 2 tiers up to 2, level 3 all of them.</li>
      <li><b>Small and permanent.</b> Every node buys one small bonus for good. It cannot be undone and nothing is refunded, so read the effect first: the confirm step shows it before and after.</li>
      <li><b>Where research comes from.</b> New species, evolution, Pokédex steps, expeditions, hatching, requests and conservation releases. Research also pays for Workshop recipes, Nursery upgrades and move lessons, so spend it as you like.</li>
      <li><b>Never required.</b> Nothing in the game waits for a node; the bonuses are small on purpose.</li></ul></details>`;

  /** The first research buy, step by step (guide.js firstUpgrade): on top of the popup until a first node is bought. */
  function firstUpgradeCard(p) {
    const g = P.Guide.firstUpgrade(p);
    if (!g.on) return "";
    return `<div class="pk-card pk-coach" data-card="first-upgrade"><h3>Your first upgrade</h3>
      <ol>${g.steps.map((s) => `<li class="${s.done ? "done" : ""}${s.id === g.current ? " now" : ""}" data-step="${s.id}">${esc(s.text)}</li>`).join("")}</ol></div>`;
  }

  function popupBody() {
    const p = u.park(),
      pk = u.cur();
    const s = R.summary(p);
    for (const id of s.canBuyNow) seenOpen.add(id);
    const stacked = u.popupIds().length > 1;
    const back = `<div class="pk-actions pk-back"><button type="button" class="btn small ghost" data-act="${stacked ? "popup-close" : "goto"}" data-arg="park">‹ ${stacked ? "Back" : "Park"}</button></div>`;
    const best = R.bestLab(p);
    const strip = u.strip(
      u.stat("Research", Math.floor(p.rp)),
      u.stat("Researched", `${s.done}/${s.total}`),
      u.stat("Lab", best.level ? `level ${best.level}` : "none"),
      u.stat("Opens", best.level ? `tier ${s.lab.tier}` : "-"),
    );
    let lab;
    if (!best.level) {
      const b = H.canBuild(p, pk, "research_lab");
      lab = `<div class="pk-card" data-lab-none><h3><span>${labIco(28) || ico("book", 18)} No Research Lab yet</span></h3>
        <p>The tree is shared by every park, but you buy it in a Research Lab: one land slot, reputation rank ${RC.LAB.rank}, ${H.buildCost(p, "research_lab")} coins, ${coins(RC.LAB.upkeep)} a day. Its level decides how deep the tree goes.</p>
        <div class="pk-actions"><button type="button" class="btn ${b.ok ? "gold" : ""}" data-act="goto" data-arg="land">Land and buildings…</button></div>${b.ok ? "" : `<p class="pk-muted" data-why-build>${esc(b.why)}</p>`}</div>`;
    } else lab = upgradeCard(p, best.park);
    const note = Object.keys(R.totals(p)).length
      ? `<p class="pk-muted" data-research-totals>Active now: ${Object.entries(R.totals(p))
          .map(([k, v]) => R.fmt(k, v))
          .join(" · ")}</p>`
      : `<p class="pk-muted">Nothing researched yet. Each node below is one small, permanent bonus.</p>`;
    return `${back}${strip}${firstUpgradeCard(p)}${note}${lab}${RC.BRANCHES.map((b) => branchCard(p, b)).join("")}${helpCard()}`;
  }

  /** The confirm step: the effect before and after, the price, what is left, and the reminder that it is permanent. */
  function buyBody(id) {
    const p = u.park();
    const c = R.check(p, id);
    if (!c.node || c.status === "bought") return null; // it is done: the popup closes
    const n = c.node,
      b = branchOf(n.branch);
    const left = Math.floor(p.rp) - c.cost.rp,
      coinsLeft = Math.floor(p.coins) - c.cost.coins;
    const after = `<li><b>Afterwards</b> <span class="pk-muted">${Math.max(0, left)} research${c.cost.coins ? ` and ${Math.max(0, coinsLeft)} coins` : ""} left.</span></li>`;
    const btns = c.ok
      ? `<button type="button" class="btn gold" data-act="research-buy" data-arg="${n.id}">Research it (${esc(costText(c.cost))})</button>
         <button type="button" class="btn ghost" data-act="popup-close">Cancel</button>`
      : `<button type="button" class="btn ghost" data-act="popup-close">Back</button>`;
    return `<div class="pk-card" data-research-buy="${n.id}"><h3><span>${ico(b.icon, 18)} ${esc(n.name)}</span> ${tierChip(n.tier)}</h3>
      <p>${esc(n.text)}</p>
      <ul class="pk-limits"><li><b>Effect</b> <span class="pk-muted" data-preview>${esc(c.preview.text)}</span></li>
        <li><b>Price</b> <span class="pk-muted">${esc(costText(c.cost))}</span></li>${after}</ul>
      <p class="pk-muted">Permanent: it works in every park and it cannot be undone or refunded.</p>
      ${c.ok ? "" : `<p class="pk-muted" data-why-short>${esc(c.reasons.join(" "))}</p>`}
      <div class="pk-actions">${btns}</div></div>`;
  }

  // ---------------- the bar ----------------

  /** The bar's alert: nodes that can be bought now and were not there at the last look. null when none. */
  function alertEntry(p) {
    const now = R.summary(p).canBuyNow;
    for (const id of [...seenOpen]) if (!now.includes(id)) seenOpen.delete(id); // a node that cannot be bought any more is announced again when it can
    const fresh = now.filter((id) => !seenOpen.has(id));
    if (!fresh.length) return null;
    return {
      id: "research",
      icon: "book",
      n: fresh.length,
      text: "research available",
      tip: `${fresh.length === 1 ? "A research node" : fresh.length + " research nodes"} can be bought now`,
    };
  }

  // ---------------- clicks ----------------

  const ACTS = ["research-pick", "research-buy", "lab-upgrade"];
  const handles = (a) => ACTS.includes(a);

  function act(a, el) {
    const p = u.park(),
      arg = el.dataset.arg;
    if (a === "research-pick") {
      const c = R.check(p, arg);
      if (!c.ok) return u.toast(c.why);
      u.push("researchbuy", arg);
    } else if (a === "research-buy") {
      const r = R.buy(p, arg);
      if (!r.ok) {
        if (r.same) u.closeTop();
        else u.toast(r.why);
        return;
      }
      snd("park.research");
      u.closeTop(); // the confirm step is done: back to the tree
      u.toast(`Researched ${r.node.name}: ${r.node.short}.`, 4500);
      u.changed();
    } else if (a === "lab-upgrade") {
      const pk = P.parkOf(p, arg);
      if (!pk) return;
      const r = R.upgrade(p, pk);
      if (!r.ok) return u.toast(r.why);
      u.toast(`The Research Lab in ${pk.name} is now level ${r.next}: tier ${r.opens} is open.`, 4000);
      u.changed();
    }
  }

  const POPUPS = {
    research: {
      title: "Research",
      icon: "book",
      dismissOutside: true,
      body: () => popupBody(),
    },
    researchbuy: {
      title: (id) => (RC.BY_ID[id] ? `Research: ${RC.BY_ID[id].name}` : "Research"),
      icon: "book",
      dismissOutside: true,
      focus: "body",
      body: (id) => buyBody(id),
    },
  };

  return { init, POPUPS, handles, act, parkCard, landCard, alertEntry, popupBody, buyBody, nodeCard, seenOpen };
})();
