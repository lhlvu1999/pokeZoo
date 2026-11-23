/* ============ park-nursery-ui.js — Pokemon Park: the Nursery, eggs, the pair-up flow and the hatch scene ============
 * The screens of design doc section 7 (rules: js/park/nursery.js and breeding.js; numbers: js/park/breeding-config.js; pictures:
 * js/park/egg-art.js). Three popups of the park registry (js/ui/park-ui.js):
 *
 *   nursery   the Nursery of the park on screen: its level and slots, every egg (picture, progress, care buttons, Hatch when ready),
 *             the "Pair up…" entry, the upgrade card and the rules in plain words. Reached from the Park popup's Nursery card, the bar's
 *             "egg ready" alert, the Residents popup and the profile of a resident that can breed.
 *   pairup    pick two residents of the park: the list says why each one is disabled; a preview explains the compatibility and shows the
 *             egg species ONLY when that species is already discovered (otherwise "a mystery egg"); the pair-up button needs every condition.
 *   hatching  the short, skippable hatch scene (a canvas): the egg wobbles, cracks three times, a flash, the newborn appears with its cry;
 *             then the newborn's card (personality, trait, where it lives). It ends with its own buttons (like the evolution scene).
 * The bar keeps its seven launchers: the Nursery lives under Park, and an egg ready to hatch shows on the Park launcher, in the bar's
 * alerts and on the Nursery card. This file only draws and routes presses (act); every rule lives in js/park/*.
 */
G.ParkNurseryUI = (() => {
  const P = G.Park,
    N = P.Nursery,
    B = P.Breeding,
    CF = P.BreedingConfig,
    S = P.Species,
    H = P.Habitats,
    E = P.Economy,
    EA = P.EggArt,
    D = P.Dex,
    Tr = P.Traits;
  let u = null; // the helpers of park-ui.js (set by init)
  const park = () => u.park();
  const esc = (s) => u.esc(s);
  const snd = (name, data) => P.Audio && P.Audio.onEvent(name, data);
  const AUI = () => P.ArtUI;
  const reducedMotion = () =>
    !!(
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches
    );

  let pair = { a: 0, b: 0 }; // the two residents picked in the pair-up flow
  const lastScene = { n: 0, total: 0, max: 0 }; // CPU ms of the hatch scene's frames (tools/smoke_park.js reports it)

  function init(helpers) {
    u = helpers;
  }

  // ---------------- small pieces ----------------

  const eggIco = (size = 16) => u.ico("icon-egg", size);
  /** The icon and the name of a trait (a chip); '' for none. */
  const traitChip = (id, size = 14) =>
    CF.TRAITS[id]
      ? `<span class="pk-chip pk-trait" data-trait="${id}">${u.ico("trait-" + id, size)} ${esc(CF.TRAITS[id].name)}</span>`
      : "";
  const traitLine = (r) =>
    Tr.of(r)
      ? `${traitChip(r.trait)} <span class="pk-muted">${esc(Tr.of(r).text)}</span>`
      : '<span class="pk-muted">no special trait</span>';
  const money = (n) => (Math.round(n * 100) / 100).toString();
  const gender = (dex, g) =>
    ({ male: "♂", female: "♀", none: "–" })[B.genderOf(dex, g)];

  /** Is the species of an egg shown? A bred egg shows it once the species is discovered; a mystery egg from a trip never does. */
  const known = (e) =>
    e.from !== "mystery" && D.stateOf(park(), e.dex) !== "unknown";
  const eggTitle = (e) => (known(e) ? `${S.name(e.dex)} egg` : "Mystery egg");
  /** The picture of an egg at a CSS size: the species' egg when it is known, else the cream mystery egg; `frame` = the crack stage. */
  const eggImg = (e, size = 56, frame = 0) =>
    EA.html(e.dex, size, { mystery: !known(e), frame, label: eggTitle(e) });
  /** "Pidgey" / "Pidgey or Nidoran♂" / "a mystery egg": the species hint of a pair, only for discovered species. */
  function eggHint(base) {
    const p = park(),
      sib = CF.SIBLING[base];
    if (D.stateOf(p, base) === "unknown") return "a mystery egg";
    return `a ${S.name(base)}${sib ? ` (or its ${S.name(sib.dex)} sibling)` : ""} egg`;
  }

  /** The eggs ready to hatch, in all parks (or in one). */
  const readyEggs = (p, pk) =>
    N.eggs(p).filter((e) => (!pk || e.park === pk.id) && N.isReady(e));
  /** The park that holds a ready egg: the one on screen first, then the others. */
  function readyPark(p) {
    const list = readyEggs(p);
    if (!list.length) return null;
    const here = list.find((e) => e.park === u.cur().id);
    return P.parkOf(p, (here || list[0]).park);
  }

  let readyKnown = null; // ids of the eggs that were ready at the last look (null before the first)
  /** A sentence for eggs that became ready since the last call ('' when none): the bar announces them once. */
  function readyNews(p) {
    const ids = new Set(readyEggs(p).map((e) => e.id));
    const fresh = readyKnown ? [...ids].filter((i) => !readyKnown.has(i)) : [];
    readyKnown = ids;
    return fresh.length ? (fresh.length === 1 ? "An egg is ready to hatch! Open the Nursery to watch it." : `${fresh.length} eggs are ready to hatch! Open the Nursery.`) : "";
  }

  // ---------------- the Park popup's card, the alert, the links ----------------

  /** The Nursery card of the Park popup: eggs, the next hatch and a ready badge; or how to build one. */
  function parkCard(p, pk) {
    const lv = N.levelOf(pk);
    if (!lv) {
      const b = H.canBuild(p, pk, "nursery");
      return `<div class="pk-card pk-nursery-card" data-nursery-card="none"><h3><span>${eggIco(18)} Nursery</span> <span class="pk-chip">not built</span></h3>
        <p class="pk-muted">Optional: raise eggs from two friendly residents. It takes one land slot (rank ${CF.NURSERY.rank}, ${CF.NURSERY.cost} coins).</p>
        <div class="pk-actions"><button type="button" class="btn small ${b.ok ? "gold" : ""}" data-act="goto" data-arg="land">Land and buildings…</button></div>${b.ok ? "" : `<p class="pk-muted">${esc(b.why)}</p>`}</div>`;
    }
    const sl = N.slots(p, pk),
      list = N.eggsIn(p, pk),
      ready = readyEggs(p, pk).length;
    const next = list
      .filter((e) => !N.isReady(e))
      .sort((a, b) => N.etaSeconds(p, a) - N.etaSeconds(p, b))[0];
    const when = ready
      ? `${ready} ready to hatch`
      : next
        ? `next hatch in ${N.etaText(N.etaSeconds(p, next))}`
        : "no eggs yet";
    return `<div class="pk-card pk-nursery-card ${ready ? "ready" : ""}" data-nursery-card="${ready ? "ready" : "built"}"><h3><span>${eggIco(18)} Nursery <span class="pk-muted">level ${lv}</span></span>${ready ? ` <span class="pk-chip ok" data-egg-ready>${ready} ready!</span>` : ""}</h3>
      <p>Eggs ${sl.used}/${sl.total} · ${esc(when)}</p>
      <div class="pk-actions"><button type="button" class="btn small ${ready ? "gold" : ""}" data-act="goto" data-arg="nursery">Open the Nursery…</button></div></div>`;
  }
  /** The bar's alert for eggs ready to hatch (null when none). */
  function alertEntry(p) {
    const n = readyEggs(p).length;
    return n
      ? {
          id: "nursery",
          icon: "icon-egg",
          n,
          text: "egg ready to hatch",
          tip: `${n === 1 ? "An egg is" : n + " eggs are"} ready to hatch`,
        }
      : null;
  }
  /** The link to the Nursery in the Residents popup (the park on screen). */
  function residentsLink(p, pk) {
    const sl = N.slots(p, pk);
    const n = readyEggs(p, pk).length;
    return `<button type="button" class="btn small" data-act="push" data-arg="nursery" aria-label="Nursery, ${N.hasNursery(pk) ? `${sl.used} of ${sl.total} egg slots used${n ? `, ${n} ready to hatch` : ""}` : "not built"}">${eggIco(16)} Nursery ${N.hasNursery(pk) ? `<span class="pk-chip ${n ? "ok" : ""}">${sl.used}/${sl.total}</span>` : ""}</button>`;
  }
  /** What the profile of a resident adds: its inherited trait, and "Pair up…" when its species can breed. */
  function profileBlock(p, r) {
    const pk = P.parkOf(p, r.park);
    let pairBtn = "";
    if (B.canBreed(r.dex)) {
      const issues = N.parentIssues(p, r);
      const why = !N.hasNursery(pk)
        ? `${pk.name} has no Nursery yet (Land and buildings).`
        : issues[0] || "";
      pairBtn = `<button type="button" class="btn small ${why ? "ghost" : ""}" data-act="push" data-arg="pairup" data-id="${r.id}" ${why ? `data-why="${esc(why)}" title="${esc(why)}"` : ""}>${eggIco(14)} Pair up…</button>`;
      if (why) pairBtn += `<p class="pk-muted" data-why-pair>${esc(why)}</p>`;
    } else
      pairBtn = `<p class="pk-muted">${esc(r.nick || S.name(r.dex))} cannot have eggs: ${esc(B.NO_EGGS_TEXT[B.noEggs(r.dex)])}. It is just as valuable.</p>`;
    const born =
      r.from === "hatched" ? ' <span class="pk-chip">hatched</span>' : "";
    return `<div class="pk-trait-box" data-trait-box><p><b>Trait</b>${born} ${traitLine(r)}</p>${pairBtn}</div>`;
  }

  // ---------------- the Nursery popup ----------------

  /** One egg: picture, name, progress with the estimated time, where it comes from, the care buttons or Hatch. */
  function eggCard(p, e) {
    const ready = N.isReady(e),
      pct = Math.round(N.fraction(e) * 100);
    const sec = N.etaSeconds(p, e);
    const from =
      e.from === "mystery"
        ? "A mystery egg from an expedition."
        : e.pa && e.pb
          ? `Parents: ${esc(S.name(e.pa))} and ${esc(S.name(e.pb))}.`
          : "Its parents are unknown.";
    const w = N.canWarm(p, e.id),
      t = N.canTurn(p, e.id);
    const wLabel = w.ok
      ? `Warm it (${w.berries} berry, +${Math.round(w.gain * CF.DAY_SECONDS)} s)`
      : "Warm it";
    const tLabel = t.ok
      ? `Turn it (${t.left} left today, +${Math.round(t.gain * CF.DAY_SECONDS)} s)`
      : "Turn it";
    let actions;
    if (ready) {
      const h = N.canHatch(p, e.id);
      actions = `<button type="button" class="btn gold" data-act="egg-hatch" data-id="${e.id}" ${h.ok ? "" : `disabled title="${esc(h.why)}"`}>Hatch it!</button>${h.ok ? "" : `<p class="pk-muted" data-why-hatch>${esc(h.why)}</p>`}`;
    } else
      actions = `<button type="button" class="btn small" data-act="egg-warm" data-id="${e.id}" ${w.ok ? "" : `disabled title="${esc(w.why)}"`}>${esc(wLabel)}</button>
        <button type="button" class="btn small" data-act="egg-turn" data-id="${e.id}" ${t.ok ? "" : `disabled title="${esc(t.why)}"`}>${esc(tLabel)}</button>`;
    const warmth = Math.round((e.warm / CF.CARE.warm.max) * 100);
    return `<div class="pk-card pk-egg-card ${ready ? "ready" : ""}" data-egg="${e.id}" data-egg-state="${ready ? "ready" : "growing"}">
      <div class="pk-egg-row"><div class="pk-egg-pic">${eggImg(e, 56)}</div>
        <div class="grow"><h3>${esc(eggTitle(e))} ${ready ? '<span class="pk-chip ok">Ready to hatch</span>' : `<span class="pk-muted">${esc(N.etaText(sec))}</span>`}</h3>
          ${u.bar("Development", pct, ready ? "ready" : `${pct}%`, ready ? "hi" : "mid")}
          ${u.bar("Warmth", warmth, `${e.warm}/${CF.CARE.warm.max}`, "mid")}
          <p class="pk-muted">${from} Its temperament and trait are a surprise until it hatches.</p></div></div>
      <div class="pk-actions">${actions}</div>
      ${ready ? "" : `<p class="pk-muted">Warming costs a berry and helps less each time; turning is free, ${CF.CARE.turn.perDay} times a day. Nothing can harm an egg.</p>`}</div>`;
  }

  /** The upgrade card: what the next level gives, what it costs and why it is locked. */
  function upgradeCard(p, pk) {
    const up = N.upgradeInfo(p, pk),
      lv = up.level;
    const L = CF.NURSERY.levels[lv];
    const now = `<li><b>Now</b> level ${lv}: ${L.slots} egg slots, hatch speed x${L.speed}, upkeep ${money(L.upkeep)} coins a day.</li>`;
    if (up.atMax)
      return `<div class="pk-card" data-upgrade><h3><span>Nursery level</span> <span class="pk-muted">${lv}/${CF.NURSERY.MAX_LEVEL}</span></h3><ul class="pk-limits">${now}</ul><p class="pk-muted">${esc(up.why)}</p></div>`;
    const n = up.row;
    const chip = (ok, text) =>
      `<span class="pk-chip ${ok ? "ok" : "no"}">${esc(text)}: ${ok ? "met" : "not yet"}</span>`;
    return `<div class="pk-card" data-upgrade><h3><span>Upgrade the Nursery</span> <span class="pk-muted">level ${lv}/${CF.NURSERY.MAX_LEVEL}</span></h3>
      <ul class="pk-limits">${now}<li><b>Level ${up.next}</b> ${n.slots} egg slots, hatch speed x${n.speed}, warming x${n.warm}, upkeep ${money(n.upkeep)} coins a day.</li></ul>
      <div class="pk-size-steps">${chip(p.coins >= up.cost.coins, `${up.cost.coins} coins`)}${chip(p.rp >= up.cost.rp, `${up.cost.rp} research`)}${chip(E.rank(p.rep) >= up.rank, `Rank ${up.rank}, ${E.rankName(up.rank)}`)}</div>
      <div class="pk-actions"><button type="button" class="btn ${up.ok ? "gold" : ""}" data-act="nursery-upgrade" ${up.ok ? "" : `disabled title="${esc(up.why)}"`}>Upgrade to level ${up.next}</button></div>${up.ok ? "" : `<p class="pk-muted" data-why-upgrade>${esc(up.reasons.join(" "))}</p>`}</div>`;
  }

  /** The rules in plain words (a closed details). */
  const helpCard =
    () => `<details class="pk-why" data-nursery-help><summary>How breeding works</summary><ul>
      <li><b>It is optional.</b> Breeding adds variety and bonds; it is never the only way to a strong team. Wild-caught and rescued Pokémon are just as valuable.</li>
      <li><b>Pairs.</b> Two residents of the same park, friendly (${CF.PAIR.friend}+) and happy (${CF.PAIR.happy}+), one male and one female of a shared egg group, or a Ditto with anyone. Legendary, baby and Undiscovered Pokémon never have eggs.</li>
      <li><b>The egg</b> hatches as the first stage of the mother's line. It takes ${CF.MIN_DAYS}-${CF.MAX_DAYS} park days (${CF.MIN_DAYS / 2}-${CF.MAX_DAYS / 2} minutes) by species, faster in a Good or Thriving park and in a higher-level Nursery.</li>
      <li><b>Inheritance.</b> One personality tendency from a parent (or a random one) and, sometimes, ONE small trait. No hidden stats.</li>
      <li><b>No grind.</b> A parent rests ${CF.PAIR.cooldown} park days (${CF.PAIR.cooldown / 2} minutes) between eggs. Nothing here can be bought or sped up with money; offline time only pauses an egg a little.</li></ul></details>`;

  function nurseryBody() {
    const p = park(),
      pk = u.cur(),
      lv = N.levelOf(pk);
    const back = `<div class="pk-actions pk-back"><button type="button" class="btn small ghost" data-act="${u.popupIds().length > 1 ? "popup-close" : "goto"}" data-arg="park">‹ ${u.popupIds().length > 1 ? "Back" : "Park"}</button></div>`;
    // the other parks' Nurseries (only when there are several parks)
    const others = p.parks.filter((x) => x.id !== pk.id && N.hasNursery(x));
    const switcher = others.length
      ? `<div class="pk-actions pk-links">${others.map((x) => `<button type="button" class="btn small ghost" data-act="nursery-park" data-arg="${x.id}">${esc(x.name)} <span class="pk-chip ${readyEggs(p, x).length ? "ok" : ""}">${N.eggsIn(p, x).length}/${N.slots(p, x).total}</span></button>`).join("")}</div>`
      : "";
    if (!lv) {
      const b = H.canBuild(p, pk, "nursery");
      return `${back}${switcher}<div class="pk-card" data-nursery-none><h3><span>${eggIco(18)} No Nursery in ${esc(pk.name)}</span></h3>
        <p>A Nursery holds eggs. Two friendly residents can make one; it hatches after a few minutes of park time and the newborn starts with a strong bond.</p>
        <p class="pk-muted">Needs reputation rank ${CF.NURSERY.rank}, ${CF.NURSERY.cost} coins and a free land slot. Upkeep ${CF.NURSERY.upkeep} coin a day.</p>
        <div class="pk-actions"><button type="button" class="btn ${b.ok ? "gold" : ""}" data-act="build" data-arg="nursery" ${b.ok ? "" : `disabled title="${esc(b.why)}"`}>Build the Nursery (${CF.NURSERY.cost} coins)</button></div>${b.ok ? "" : `<p class="pk-muted" data-why-build>${esc(b.why)}</p>`}</div>${helpCard()}`;
    }
    const sl = N.slots(p, pk),
      list = N.eggsIn(p, pk),
      hl = H.health(p, pk);
    const rate = N.rateOf(p, pk, hl);
    const eggs = list.length
      ? list
          .slice()
          .sort((a, b) => N.fraction(b) - N.fraction(a))
          .map((e) => eggCard(p, e))
          .join("")
      : `<div class="pk-card"><p class="pk-muted">No eggs yet. Pair two friendly residents to start one.</p></div>`;
    const free = sl.free
      ? `<p class="pk-muted" data-free-slots>${sl.free} free ${sl.free === 1 ? "slot" : "slots"}.</p>`
      : `<p class="pk-muted" data-free-slots>All ${sl.total} slots are in use. Hatch an egg or upgrade the Nursery.</p>`;
    const strip = u.strip(
      u.stat("Level", `${lv}/${CF.NURSERY.MAX_LEVEL}`),
      u.stat("Eggs", `${sl.used}/${sl.total}`),
      u.stat(
        "Speed",
        `x${rate} <small class="pk-muted">${esc(hl.label)} park</small>`,
      ),
      u.stat("Upkeep", `${money(N.upkeepOf(pk))}/day`),
    );
    return `${back}${switcher}${strip}${eggs}${free}
      <div class="pk-card"><h3>Pair up</h3><p>Choose two residents of ${esc(pk.name)} to make an egg (${CF.PAIR.berries[0][1]}-${CF.PAIR.berries[CF.PAIR.berries.length - 1][1]} berries as food).</p>
        <div class="pk-actions"><button type="button" class="btn ${sl.free ? "gold" : ""}" data-act="push" data-arg="pairup" ${sl.free ? "" : 'disabled title="The Nursery is full."'}>${eggIco(16)} Pair up…</button></div></div>
      ${upgradeCard(p, pk)}${helpCard()}`;
  }

  // ---------------- the pair-up popup ----------------

  /** Is the popup under the pair-up flow the Nursery itself? (Then closing the flow comes back to it; from a profile it opens the Nursery instead.) */
  const cameFromNursery = () => {
    const s = u.popupIds();
    return s.length > 1 && s[s.length - 2] === "nursery";
  };

  /** Starts the flow, optionally with the first parent picked (from a profile). */
  function pairStart(id = 0) {
    const r = id && P.find(park(), id);
    pair = { a: r ? r.id : 0, b: 0 };
  }

  /** One resident of the pick list. */
  function pairRow(r, why, selected) {
    const groups = B.groupsOf(r.dex).join(" / ") || "no egg group";
    return `<button type="button" class="btn pk-opt ${selected ? "sel" : ""}" data-act="pair-pick" data-id="${r.id}" ${why && !selected ? "disabled" : ""} aria-pressed="${!!selected}">${u.spr(r.dex, 36, { scale: 1, h: 32, shiny: !!r.shiny })} ${u.name(r)}${r.shiny ? ` <span class="pk-shiny" title="Shiny" role="img" aria-label="Shiny">${u.ico("shiny", 12)}</span>` : ""} <span class="pk-muted">${gender(r.dex, r.gender)} · Lv ${r.lvl} · friendship ${Math.floor(r.friend)} · ${esc(groups)}</span> ${r.trait ? traitChip(r.trait, 12) : ""}
      <small>${esc(why || "Can be a parent.")}</small></button>`;
  }

  /** What the pair would make: compatibility, the egg (species only when discovered), the time, the cost, the traits and every unmet condition. */
  function previewCard(p, c) {
    const { a, b } = c;
    const sec = c.days
      ? Math.ceil(
          (c.days / Math.max(0.05, N.rateOf(p, c.park))) * CF.DAY_SECONDS,
        )
      : 0;
    const compat =
      c.compat && c.compat.ok
        ? c.compat.ditto
          ? "Compatible: a Ditto pairs with any Pokémon that can have eggs."
          : `Compatible: they share the ${esc(c.compat.groups.join(" and "))} egg group.`
        : esc((c.compat && c.compat.why) || c.why);
    const unmet = c.reasons.filter((x) => x !== (c.compat && c.compat.why));
    const R = CF.ROLL.trait;
    return `<div class="pk-card" data-pair-preview><h3>The egg</h3>
      <p>${u.spr(a.dex, 36, { scale: 1, h: 32, shiny: !!a.shiny })} ${u.name(a)} ${gender(a.dex, a.gender)} + ${u.spr(b.dex, 36, { scale: 1, h: 32, shiny: !!b.shiny })} ${u.name(b)} ${gender(b.dex, b.gender)}</p>
      <ul class="pk-limits">
        <li class="${c.compat && c.compat.ok ? "pos" : "neg"}">${compat}</li>
        ${c.eggBase ? `<li><b>It will be</b> ${esc(eggHint(c.eggBase))}, ready in ${esc(N.etaText(sec))}. Costs ${c.berries} berries as food.</li>` : ""}
        <li class="pk-muted" data-pair-shiny>${P.Shiny.eggChance(a, b) > P.ShinyConfig.EGG.base ? `A shiny parent: the egg has a 1 in ${Math.round(1 / P.Shiny.eggChance(a, b))} chance to be shiny (1 in ${Math.round(1 / P.ShinyConfig.EGG.base)} otherwise). It stays a surprise until it hatches.` : `Any egg has a 1 in ${Math.round(1 / P.ShinyConfig.EGG.base)} chance to be shiny (more with a shiny parent). It stays a surprise until it hatches.`}</li>
        <li><b>Parents' traits</b> ${a.trait ? traitChip(a.trait) : '<span class="pk-muted">none</span>'} ${b.trait ? traitChip(b.trait) : '<span class="pk-muted">none</span>'}</li>
        <li class="pk-muted">The egg gets one personality tendency from a parent (or a random one) and, with a parent's trait, a ${Math.round(R.inherit * 100)}% chance to inherit it. Both parents gain ${CF.PAIR.bond} friendship and rest ${CF.PAIR.cooldown} park days.</li></ul>
      ${unmet.length ? `<ul class="pk-limits" data-pair-unmet>${unmet.map((x) => `<li class="neg">${esc(x)}</li>`).join("")}</ul>` : '<p class="pk-chip ok" data-pair-ok>All conditions are met.</p>'}
      <div class="pk-actions"><button type="button" class="btn gold" data-act="pair-do" data-id="${a.id}" data-arg="${b.id}" ${c.ok ? "" : `disabled title="${esc(c.why)}"`}>Make an egg</button>
        <button type="button" class="btn small ghost" data-act="pair-clear" data-arg="b">Change the second parent</button></div></div>`;
  }

  function pairBody() {
    const p = park(),
      pk = u.cur();
    const back = `<div class="pk-actions pk-back"><button type="button" class="btn small ghost" data-act="${cameFromNursery() ? "popup-close" : "goto"}" data-arg="nursery">‹ Nursery</button></div>`;
    if (!N.hasNursery(pk))
      return `${back}<p class="pk-muted">${esc(pk.name)} has no Nursery.</p>`;
    // a pick that left the park (moved, evolved away, sent to Storage) is dropped
    if (pair.a && !P.find(p, pair.a)) pair = { a: 0, b: 0 };
    if (pair.b && !P.find(p, pair.b)) pair.b = 0;
    const A = pair.a && P.find(p, pair.a),
      Bm = pair.b && P.find(p, pair.b);
    const sl = N.slots(p, pk),
      hl = H.health(p, pk);
    const status = `<p class="pk-muted" data-pair-status>Nursery ${sl.used}/${sl.total} eggs · comfort ${hl.comfort} (needs ${CF.PAIR.comfort}) · ${Math.floor(p.berries)} berries</p>`;
    const slot = (r, which, label) =>
      r
        ? `<div class="pk-slot full">${u.spr(r.dex, 44, { scale: 1, shiny: !!r.shiny })}<div class="grow"><b>${u.name(r)}</b> <span class="pk-muted">${gender(r.dex, r.gender)} · ${esc(B.groupsOf(r.dex).join(" / "))}</span></div><button type="button" class="btn small ghost" data-act="pair-clear" data-arg="${which}">Change</button></div>`
        : `<div class="pk-slot"><span class="grow pk-muted">${label}</span></div>`;
    const here = P.residentsIn(p, pk.id);
    let list = "";
    if (!A || !Bm) {
      const picking = !A ? "first" : "second";
      list = here
        .filter((r) => r.id !== pair.a)
        .map((r) => {
          const issues = N.parentIssues(p, r);
          let why = issues[0] || "";
          if (!why && A) {
            const cm = B.compat(A, r);
            why = cm.ok ? "" : cm.why;
          }
          return { r, why };
        })
        .sort((x, y) => !!x.why - !!y.why || x.r.id - y.r.id)
        .map((x) => pairRow(x.r, x.why, false))
        .join("");
      list = `<div class="pk-card"><h3>Choose the ${picking} parent</h3>${list || '<p class="pk-muted">Nobody else lives here.</p>'}</div>`;
    }
    const preview = A && Bm ? previewCard(p, N.canPair(p, A.id, Bm.id)) : "";
    return `${back}<div class="pk-card"><h3>Pair up <span class="pk-muted">${esc(pk.name)}</span></h3>${status}
      <div class="pk-slots">${slot(A, "a", "First parent: not chosen yet.")}${slot(Bm, "b", "Second parent: not chosen yet.")}</div></div>${list}${preview}`;
  }

  // ---------------- the hatch scene ----------------

  const canvasCache = new Map();
  /** A drawable of an egg picture: the delivered art when it is there, else the code-drawn pixels on a small canvas. */
  function drawable(dex, frame, mystery) {
    const [g, id] = EA.artId(dex, frame, mystery);
    const art = P.Art && (frame === 0 || mystery) ? P.Art.image(g, id) : null;
    if (art) return art;
    const key = (mystery ? "m" : EA.spec(dex).type + ":" + dex) + ":" + frame;
    if (canvasCache.has(key)) return canvasCache.get(key);
    const pic = mystery ? EA.mystery(frame) : EA.egg(dex, frame);
    const c = document.createElement("canvas");
    c.width = pic.w;
    c.height = pic.h;
    const x = c.getContext("2d"),
      img = x.createImageData(pic.w, pic.h);
    img.data.set(pic.data);
    x.putImageData(img, 0, 0);
    canvasCache.set(key, c);
    return c;
  }
  function flashDrawable(frame) {
    const key = "f" + frame;
    if (canvasCache.has(key)) return canvasCache.get(key);
    const pic = EA.flash(frame),
      c = document.createElement("canvas");
    c.width = pic.w;
    c.height = pic.h;
    const x = c.getContext("2d"),
      img = x.createImageData(pic.w, pic.h);
    img.data.set(pic.data);
    x.putImageData(img, 0, 0);
    canvasCache.set(key, c);
    return c;
  }

  /** The popup's content: the canvas, the line under it and the button (Skip, then Continue). */
  const sceneHtml =
    () => `<div class="pk-hatch-scene"><canvas id="hatch-cv" width="260" height="220" data-act="hatch-skip" aria-label="An egg is hatching"></canvas></div>
    <p id="hatch-msg" class="center" role="status" aria-live="polite"> </p><div id="hatch-info"></div>
    <div class="row" id="hatch-actions" style="justify-content:center;margin-top:8px"><button id="hatch-btn" type="button" class="btn" data-act="hatch-skip">Skip</button></div>`;

  let scene = null; // { raf, skip, done }
  /**
   * Plays the scene for a hatched egg. `res` = what Nursery.hatch returned (the change is already made: this is only the show).
   * The egg wobbles, cracks three times, flashes and the newborn appears; a click on the picture or Skip jumps to the end.
   * With "reduce motion" there is no wobble or flash: the stages simply follow each other.
   */
  function playScene(box, res, done) {
    const cv = box.querySelector("#hatch-cv"),
      msg = box.querySelector("#hatch-msg"),
      info = box.querySelector("#hatch-info"),
      actions = box.querySelector("#hatch-actions");
    const ctx = cv.getContext("2d");
    const mystery = !!res.hideEgg; // an egg whose species was not discovered yet keeps the cream mystery egg until the flash
    const dex = res.dex;
    const sprite = new G.Sprites.Animator(dex, 1, !!res.shiny); // a shiny newborn has its shiny sheets from the first frame
    sprite.dir = 0;
    const calm = reducedMotion();
    const T = calm
      ? { c1: 0.4, c2: 0.8, c3: 1.2, flash: 1.6, reveal: 1.9 }
      : { c1: 1.1, c2: 1.8, c3: 2.4, flash: 3, reveal: 3.55 };
    const cx = cv.width / 2,
      base = cv.height - 28,
      px = 5; // screen pixels per art pixel of the egg
    let t = 0,
      last = performance.now(),
      stage = 0,
      hatched = false;
    msg.textContent = "Something is moving inside the egg…";
    const finish = () => {
      res.revealed = true;
      u.render(); // the title names the newborn now
      msg.textContent = res.shiny ? `A SHINY ${res.name} hatched!` : `${res.name} hatched!`;
      const where =
        res.where === "park"
          ? `It lives in ${P.parkOf(park(), res.parkId).name}.`
          : res.where === "pending"
            ? "It is waiting for a home (Park, Waiting for a home)."
            : "It is safe in Storage: a park had no room.";
      const tr = CF.TRAITS[res.trait];
      info.innerHTML = `<div class="pk-card" data-hatch-card><p><b>${esc(res.name)}</b>${res.shiny ? ` <span class="pk-chip shiny" data-hatch-shiny>${u.ico("shiny", 12)} Shiny</span>` : ""} ${esc(S.types(res.dex).join(" / "))} · ${esc(res.pers)}${res.resident ? ` · ${res.resident.gender === "male" ? "male" : "female"}` : ""}</p>
        <p>Trait: ${tr ? `${traitChip(res.trait)} <span class="pk-muted">${esc(tr.text)}</span>` : '<span class="pk-muted">none: that is fine, it is just as good</span>'}</p>
        <p class="pk-muted">Level 1 · friendship ${CF.HATCH.friend}, a strong start. ${esc(where)}</p>${res.warn ? `<p class="pk-muted">${esc(res.warn)}</p>` : ""}</div>`;
      actions.innerHTML = `${res.resident ? `<button type="button" class="btn gold" data-act="hatch-done" data-arg="profile" data-id="${res.resident.id}">Meet ${esc(res.name)}</button><button type="button" class="btn small ghost" data-act="hatch-done" data-arg="name" data-id="${res.resident.id}">Give it a name</button>` : ""}<button id="hatch-btn" type="button" class="btn ${res.resident ? "" : "gold"}" data-act="hatch-done">Continue</button>`;
      const b = actions.querySelector("button");
      if (b) b.focus({ preventScroll: true });
    };
    const kb = () => {
      /* sprite size: as tall as about 60% of the canvas */
      const m = G.Sprites.animMeta(dex, "Idle");
      return Math.max(
        1,
        Math.min(4, Math.floor((cv.height * 0.6) / (m ? m.ay : 24))),
      );
    };
    function frame(now) {
      const t0 = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (scene.skip && t < T.reveal) t = T.reveal;
      t += dt;
      sprite.update(dt);
      sprite.loop("Idle");
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = false;
      // the shadow under the egg
      ctx.fillStyle = "rgba(0,0,0,.32)";
      ctx.beginPath();
      ctx.ellipse(cx, base, 46, 12, 0, 0, 6.2832);
      ctx.fill();
      const cracks = t >= T.c3 ? 3 : t >= T.c2 ? 2 : t >= T.c1 ? 1 : 0;
      while (stage < cracks) {
        stage++;
        snd("egg.crack", { n: stage });
        msg.textContent = stage === 3 ? "It is breaking out!" : "Crack…";
      }
      if (t < T.flash) {
        // the egg, wobbling harder with every crack; the bottom centre stays on the ground
        const amp = calm ? 0 : 0.06 + cracks * 0.05;
        const rot = Math.sin(t * (9 + cracks * 3)) * amp * Math.min(1, t / 0.4);
        ctx.save();
        ctx.translate(cx, base);
        ctx.rotate(rot);
        const img = drawable(mystery ? 0 : dex, cracks, mystery);
        ctx.drawImage(img, -12 * px, -23 * px, 24 * px, 24 * px);
        ctx.restore();
      } else {
        if (!hatched) {
          hatched = true;
          if (stage < 3) stage = 3;
          snd("egg.hatch", { dex, shiny: !!res.shiny }); // the hatch hit, the jingle, then the newborn's cry (audio-config EVENT_CRY; a shiny's cry shimmers)
          if (res.shiny) snd("shiny.join", { dex }); // and the shiny jingle, once
        }
        const u1 = Math.min(1, (t - T.flash) / (T.reveal - T.flash));
        if (!calm && u1 < 1) {
          const fr = flashDrawable(Math.min(7, Math.floor(u1 * 8)));
          ctx.drawImage(fr, cx - 16 * 7, base - 90 - 16 * 7, 32 * 7, 32 * 7);
        }
        ctx.globalAlpha = Math.min(1, u1 * 1.4);
        sprite.scale = (kb() * (1.1 - 0.1 * u1)) / G.Sprites.PX;
        sprite.draw(ctx, cx, base);
        ctx.globalAlpha = 1;
        // The shiny reveal: a sparkle burst over the newborn (code-drawn; still with "calm"), then a steady glint beside it.
        if (res.shiny && G.Park.ShinyFx) {
          const sv = (t - T.flash) / 1.5;
          if (sv < 1 && !calm) G.Park.ShinyFx.reveal(ctx, cv.width, cv.height, Math.max(0, sv));
          G.Park.ShinyFx.mark(ctx, cx, base - cv.height * 0.3, t, 3, cv.height * 0.55);
        }
      }
      if (t >= T.reveal && !info.firstChild) finish();
      const ms = performance.now() - t0;
      lastScene.n++;
      lastScene.total += ms;
      lastScene.max = Math.max(lastScene.max, ms);
      if (box.isConnected && cv.isConnected && scene)
        scene.raf = requestAnimationFrame(frame);
    }
    Object.assign(lastScene, { n: 0, total: 0, max: 0 });
    scene = { skip: false, raf: requestAnimationFrame(frame), done };
  }
  const sceneSkip = () => scene && (scene.skip = true);
  function sceneEnd() {
    if (scene) cancelAnimationFrame(scene.raf);
    const d = scene && scene.done;
    scene = null;
    if (d) d();
  }

  // ---------------- the Pokédex entry ----------------

  /**
   * The breeding part of an OWNED entry: the egg group, who it can pair with (only species already seen or owned: an unknown name never
   * leaks), the species its eggs hatch as and the hatch time. `p` = the park, `dex` = the species.
   */
  function dexSection(p, dex) {
    const groups = B.groupsOf(dex);
    const no = B.noEggs(dex);
    if (no)
      return `<div class="pk-card" data-dex-breeding><h3><span>${eggIco(18)} Breeding</span></h3><p><span class="pk-muted">Egg group:</span> ${esc(groups.join(" / ") || "none")}</p>
        <p class="pk-muted">${esc(S.name(dex))} cannot have eggs: ${esc(B.NO_EGGS_TEXT[no])}. It is just as valuable a resident.</p></div>`;
    const live = D.liveSet(p);
    const partners = B.partnersOf(dex).filter(
      (x) => D.stateOf(p, x, live) !== "unknown",
    );
    const shown = partners.slice(0, 14);
    const egg = B.data(dex).e;
    const eggName = D.labelOf(D.stateOf(p, egg, live), egg);
    const days = B.hatchDays(egg);
    return `<div class="pk-card" data-dex-breeding><h3><span>${eggIco(18)} Breeding</span></h3>
      <p><span class="pk-muted">Egg group:</span> ${groups.map((g) => `<span class="pk-chip">${esc(g)}</span>`).join(" ")}</p>
      <p><span class="pk-muted">Can breed with:</span> ${shown.length ? shown.map((x) => esc(S.name(x))).join(", ") + (partners.length > shown.length ? ` and ${partners.length - shown.length} more you have met` : "") : "nobody you have met yet"}${partners.length === 0 ? "" : ". More species you have not discovered yet may share its group."}</p>
      <p><span class="pk-muted">Its eggs hatch as:</span> ${esc(eggName)} <span class="pk-muted">in about ${esc(N.etaText(days * CF.DAY_SECONDS).replace("about ", ""))} at the base speed</span></p>
      <p class="pk-muted">${B.fixedGender(dex) === "none" ? "Genderless: only a Ditto can pair with it." : B.fixedGender(dex) === "male" ? "Always male: it needs a female partner." : B.fixedGender(dex) === "female" ? "Always female: it needs a male partner." : "A male and a female of a shared egg group, or a Ditto."}</p></div>`;
  }
  /** A resident's trait in the entry's "your Pokémon" list ('' without one). */
  const dexTrait = (r) => (r.trait ? ` ${traitChip(r.trait, 12)}` : "");

  // ---------------- clicks ----------------

  const ACTS = [
    "pair-pick",
    "pair-clear",
    "pair-do",
    "egg-warm",
    "egg-turn",
    "egg-hatch",
    "hatch-skip",
    "hatch-done",
    "nursery-upgrade",
    "nursery-park",
  ];
  const handles = (a) => ACTS.includes(a);
  /** Every press of this file. `el.dataset` carries id (number) and arg. */
  function act(a, el) {
    const p = park(),
      id = +el.dataset.id,
      arg = el.dataset.arg;
    switch (a) {
      case "pair-pick":
        if (!pair.a) pair.a = id;
        else if (id !== pair.a) pair.b = id;
        u.render();
        break;
      case "pair-clear":
        if (arg === "a") pair = { a: pair.b, b: 0 };
        else pair.b = 0;
        u.render();
        break;
      case "pair-do": {
        const r = N.pair(p, id, +arg);
        if (!r.ok) {
          u.toast(r.why, 4000);
          break;
        }
        pair = { a: 0, b: 0 };
        u.commit();
        if (cameFromNursery()) u.close();
        else u.goto("nursery"); // back to the Nursery, where the new egg is
        // (after the redraw: the Pokédex news of the commit would replace it)
        u.toast(
          `${P.nameOf(r.a)} and ${P.nameOf(r.b)} made an egg! It will hatch in about ${N.etaText(N.etaSeconds(p, r.egg)).replace("about ", "")}.`,
          4000,
        );
        break;
      }
      case "egg-warm": {
        const r = N.warm(p, id);
        if (!r.ok) u.toast(r.why);
        else u.changed();
        break;
      }
      case "egg-turn": {
        const r = N.turn(p, id);
        if (!r.ok) u.toast(r.why);
        else u.changed();
        break;
      }
      case "egg-hatch":
        hatchEgg(id);
        break;
      case "hatch-skip":
        sceneSkip();
        break;
      case "hatch-done": {
        const rid = id;
        sceneEnd();
        if ((arg === "profile" || arg === "name") && rid && P.find(p, rid)) {
          const r = P.find(p, rid);
          if (r.park !== u.cur().id) u.showPark(r.park);
          u.select(rid);
          u.push("profile", rid);
          const f = arg === "name" && document.getElementById("pk-nick"); // the optional one-tap naming: the field is ready to type in
          if (f) f.focus({ preventScroll: true });
        }
        break;
      }
      case "nursery-upgrade": {
        const r = N.upgrade(p, u.cur());
        if (!r.ok) u.toast(r.why);
        else {
          u.toast(`The Nursery is now level ${r.next}.`, 3000);
          u.changed();
        }
        break;
      }
      case "nursery-park":
        u.showPark(arg);
        u.render();
        break;
    }
  }

  /** Hatches an egg with the rule, then plays the scene over the updated park (a refusal is a message). */
  function hatchEgg(id) {
    const p = park();
    const egg = N.eggs(p).find((x) => x.id === id);
    const shown = !!egg && known(egg); // before hatching: the species becomes discovered by it
    const res = N.hatch(p, id);
    if (!res.ok) return u.toast(res.why, 4500);
    res.hideEgg = !shown;
    if (res.resident) u.arrive(res.resident.id);
    G.Sprites.preload([res.dex], 3000, !!res.shiny);
    u.sync();
    u.commit();
    u.render();
    const e = u.push("hatching", { label: res.name, res });
    if (P.Audio) P.Audio.setScene("evolution"); // the music fades for the scene (the park theme comes back after)
    playScene(e.body, res, () => {
      u.closeEntry(e);
      if (P.Audio) P.Audio.setScene("park");
    });
  }

  // ---------------- the registry entries ----------------

  const POPUPS = {
    nursery: {
      title: () => `Nursery · ${u.cur().name}`,
      icon: "icon-egg",
      dismissOutside: true,
      body: () => nurseryBody(),
    },
    pairup: {
      title: "Pair up",
      icon: "icon-egg",
      dismissOutside: true,
      body: () => pairBody(),
    },
    // The hatch scene is playing: it ends with its own buttons (Skip, then Continue); Esc skips it.
    hatching: {
      title: (a) => (a.res.hideEgg && !a.res.revealed ? "An egg is hatching!" : `${a.label} is hatching!`), // (an undiscovered species is not named before the flash)
      icon: "icon-egg",
      dismissOutside: false,
      closable: false,
      once: true,
      focus: "body",
      onEsc: () => {
        const b = document.getElementById("hatch-btn");
        if (b) b.click();
      },
      body: () => sceneHtml(),
    },
  };

  return {
    init,
    POPUPS,
    handles,
    act,
    pairStart,
    parkCard,
    alertEntry,
    residentsLink,
    profileBlock,
    nurseryBody,
    pairBody,
    sceneHtml,
    playScene,
    sceneSkip,
    sceneEnd,
    dexSection,
    dexTrait,
    traitChip,
    hatch: hatchEgg,
    readyEggs,
    readyNews,
    readyPark,
    eggImg,
    eggHint,
    lastScene,
    get pair() {
      return pair;
    },
  };
})();
