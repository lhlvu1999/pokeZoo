/* ============ research.js — Pokemon Park: the Research Lab and the research tree ============
 * Design doc, sections 3.3 (the building) and 8.4 (the tree). Pure rules over the park object (numbers and the table of nodes:
 * js/park/research-config.js; screens: js/ui/park-research-ui.js).
 *
 *   THE LAB        habitats.js BUILDINGS.research_lab: one per park, one land slot, rank 3. `park.lab` is its level 1..3 (0 = none). The
 *                  tree itself is ACCOUNT-WIDE (shared by every park, stored once in the park save); the Lab must stand in at least one
 *                  park to buy research, and the best Lab of the account decides how deep: level 1 opens tier 1, level 2 tiers up to 2,
 *                  level 3 all of them. A node, once bought, works for good, wherever the Lab is.
 *   THE TREE       `p.research = { bought: { nodeId: parkDay }, spent }`: `spent` is always the research the bought nodes cost (it is
 *                  recomputed from the table, never trusted). A node asks its prerequisites, a Lab level, research points and sometimes
 *                  coins. Buying is permanent and never refundable; buying twice is refused without charging twice.
 *   THE EFFECTS    each node buys ONE small bonus under an effect key; Research.effect(p, key) is the one accessor every rule calls. With
 *                  nothing bought it returns the neutral value (0 for an additive key, 1 for a multiplier), and every hook leaves the plain
 *                  number alone, so a park without research plays exactly as before.
 *   THE SAVE       clean(p) repairs a save (unknown nodes dropped; a node whose prerequisites are missing is dropped and its research given
 *                  back ONCE: the repair); mergeInto(win, lose) is the union of the bought nodes of two copies and the highest Lab level
 *                  of each park, charging the winner the research the other copy had spent (a merge never creates research).
 */
G.Park = G.Park || {};
G.Park.Research = (() => {
  const C = () => G.Park.ResearchConfig;
  const E = () => G.Park.Economy;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) => (Number.isFinite(+v) ? clamp(+v, 0, max) : d);
  const round6 = (v) => Math.round(v * 1e6) / 1e6;
  const round2 = (v) => Math.round(v * 100) / 100;
  const LAB_ID = () => C().LAB.id;

  // ---------------- the saved state ----------------

  /** The research record of a park save (made on first use): { bought: { id: parkDay }, spent }. */
  function state(p) {
    if (!p.research || typeof p.research !== "object" || !p.research.bought || typeof p.research.bought !== "object")
      p.research = { bought: {}, spent: 0 };
    return p.research;
  }
  /** A blank record (a new game, a repaired save). */
  const blank = () => ({ bought: {}, spent: 0 });
  const isBought = (p, id) => !!(p && p.research && p.research.bought && Object.prototype.hasOwnProperty.call(p.research.bought, id));
  /** The ids of the nodes bought, in the order of the table. */
  const boughtIds = (p) => C().NODES.filter((n) => isBought(p, n.id)).map((n) => n.id);
  /** The research the bought nodes cost (derived from the table). */
  const spentOf = (p) => C().NODES.reduce((t, n) => t + (isBought(p, n.id) ? n.price.rp : 0), 0);

  // ---------------- the effects ----------------

  /**
   * The total of one effect key over the bought nodes, clamped into the bounds of the key. An additive key (kind 'add') is 0 with
   * nothing bought, a multiplier (kind 'mul') 1: the neutral value every hook treats as "no research". An unknown key is neutral too.
   */
  function effect(p, key) {
    const k = C().KEYS[key];
    if (!k) return 0;
    let v = k.kind === "mul" ? 1 : 0;
    if (p && p.research && p.research.bought) {
      for (const n of C().NODES) {
        if (!Object.prototype.hasOwnProperty.call(p.research.bought, n.id) || n.fx[key] == null) continue;
        v = k.kind === "mul" ? v * n.fx[key] : v + n.fx[key];
      }
    }
    return round6(clamp(v, k.min, k.max));
  }
  /** Is the key at its neutral value (nothing of it bought)? Hooks use it to skip their work, so an unresearched park is untouched. */
  const neutral = (p, key) => effect(p, key) === (C().KEYS[key] && C().KEYS[key].kind === "mul" ? 1 : 0);
  /** A price or a number scaled by a multiplier key: the plain number while the key is neutral, else rounded (never below 1 for a price above 0). */
  function scale(p, key, n) {
    const m = effect(p, key);
    if (m === 1 || !n) return n;
    return Math.max(1, Math.round(n * m));
  }
  /** The effects bought, as { key: total } for the keys that are not neutral. */
  function totals(p) {
    const out = {};
    for (const key of Object.keys(C().KEYS)) if (!neutral(p, key)) out[key] = effect(p, key);
    return out;
  }
  /** "+2 stamina" / "x1.15 weight" for a total of a key (what the cards and the preview show). */
  function fmt(key, v) {
    const k = C().KEYS[key];
    if (!k) return String(v);
    if (k.kind === "mul") return `x${round6(v)} ${k.unit.replace(/^x /, "")}`.trim();
    if (key === "weatherCut") return `${Math.round(v * 100)}% less`;
    if (key === "mapReveal") return `${Math.round(v * 100)}% of the map`;
    if (!v) return "none";
    return `${v > 0 ? "+" : ""}${round6(v)} ${k.unit}`;
  }

  // ---------------- the Lab (the building) ----------------

  /** The level of a park's Research Lab: 0 without one. */
  const labLevel = (pk) =>
    pk && Array.isArray(pk.buildings) && pk.buildings.includes(LAB_ID())
      ? clamp(Math.floor(num(pk.lab, 1)) || 1, 1, C().LAB.MAX_LEVEL)
      : 0;
  const hasLab = (pk) => labLevel(pk) > 0;
  /** The best Lab of the account: { level, park } (level 0 and null when none stands). */
  function bestLab(p) {
    let best = { level: 0, park: null };
    for (const pk of (p && p.parks) || []) {
      const lv = labLevel(pk);
      if (lv > best.level) best = { level: lv, park: pk };
    }
    return best;
  }
  /** The deepest tier of the tree that can be bought now (0 without a Lab). */
  const openTier = (p) => {
    const lv = bestLab(p).level;
    return lv ? C().LAB.levels[lv].tier : 0;
  };
  /** The Lab level a tier needs (the least level whose tier reaches it). */
  const levelForTier = (tier) => {
    for (let l = 1; l <= C().LAB.MAX_LEVEL; l++) if (C().LAB.levels[l].tier >= tier) return l;
    return C().LAB.MAX_LEVEL;
  };
  /** The upkeep a Lab adds to its park a day (habitats.js upkeepOf asks for it instead of the building's flat value). */
  const labUpkeep = (pk) => {
    const lv = labLevel(pk);
    return lv ? C().LAB.levels[lv].upkeep : 0;
  };

  /** What the next Lab level would cost and whether it can be bought: { ok, why, reasons, level, next, atMax, cost: { coins, rp }, rank } */
  function upgradeInfo(p, pk) {
    const lv = labLevel(pk);
    if (!lv) return { ok: false, why: `${pk.name} has no Research Lab yet.`, reasons: [], level: 0, next: 0, atMax: false };
    if (lv >= C().LAB.MAX_LEVEL)
      return { ok: false, why: "The Research Lab is at its highest level.", reasons: [], level: lv, next: 0, atMax: true };
    const up = C().LAB.levels[lv + 1].up;
    const reasons = [];
    if (E().rank(p.rep) < up.rank)
      reasons.push(`Needs reputation rank ${up.rank} (${E().rankName(up.rank)}); you are ${E().rankOf(p.rep)}.`);
    if (p.coins < up.coins) reasons.push(`Needs ${up.coins} coins; you have ${Math.floor(p.coins)}.`);
    if (p.rp < up.rp) reasons.push(`Needs ${up.rp} research; you have ${Math.floor(p.rp)}.`);
    return {
      ok: !reasons.length,
      why: reasons[0] || "",
      reasons,
      level: lv,
      next: lv + 1,
      atMax: false,
      cost: { coins: up.coins, rp: up.rp },
      rank: up.rank,
      opens: C().LAB.levels[lv + 1].tier,
    };
  }
  /** Buys the next Lab level (coins and research). → the upgradeInfo (ok = false when nothing was bought) */
  function upgrade(p, pk) {
    const u = upgradeInfo(p, pk);
    if (!u.ok) return u;
    E().add(p, "coins", -u.cost.coins);
    E().add(p, "rp", -u.cost.rp);
    pk.lab = u.next;
    return u;
  }

  // ---------------- the tree: states and buying ----------------

  const nodeOf = (id) => C().BY_ID[id] || null;
  /** The nodes of a branch, in tier order. */
  const nodesOf = (branch) => C().NODES.filter((n) => n.branch === branch);

  /**
   * Everything about one node for the screens and for buying: { node, status, ok, why, reasons, missing: [ids], cost, preview }.
   * status: 'bought', 'locked' (a Lab level or a prerequisite is missing: `why` says which) or 'open' (it can be bought once the
   * research and coins are there: `ok` is true when they are).
   */
  function check(p, id) {
    const n = nodeOf(id);
    if (!n) return { node: null, status: "locked", ok: false, why: "Unknown research.", reasons: ["Unknown research."], missing: [] };
    const cost = { rp: n.price.rp, coins: n.price.coins };
    if (isBought(p, id))
      return { node: n, status: "bought", ok: false, same: true, why: "Already researched.", reasons: ["Already researched."], missing: [], cost, preview: previewOf(p, n) };
    const reasons = [],
      lock = [];
    const lab = bestLab(p);
    if (!lab.level) lock.push("Build a Research Lab first (rank 3, in Land and buildings).");
    else if (C().LAB.levels[lab.level].tier < n.tier)
      lock.push(`Needs Research Lab level ${levelForTier(n.tier)} (yours is level ${lab.level}); upgrade it in ${lab.park.name}.`);
    const missing = n.req.filter((r) => !isBought(p, r));
    if (missing.length) lock.push(`Needs ${missing.map((r) => nodeOf(r).name).join(" and ")} first.`);
    reasons.push(...lock);
    const short = [];
    if (p.rp < cost.rp) short.push(`Needs ${cost.rp} research; you have ${Math.floor(p.rp)}.`);
    if (p.coins < cost.coins) short.push(`Needs ${cost.coins} coins; you have ${Math.floor(p.coins)}.`);
    reasons.push(...short);
    return {
      node: n,
      status: lock.length ? "locked" : "open",
      ok: !reasons.length,
      why: reasons[0] || "",
      reasons,
      missing,
      cost,
      affordable: !short.length,
      preview: previewOf(p, n),
    };
  }
  /** The effect preview of a node: { key, from, to, text } (what the confirm step shows: the total of its key now and after). */
  function previewOf(p, n) {
    const key = Object.keys(n.fx)[0];
    const k = C().KEYS[key];
    const from = effect(p, key);
    const bought = isBought(p, n.id);
    let to = from;
    if (!bought) {
      const v = k.kind === "mul" ? from * n.fx[key] : from + n.fx[key];
      to = round6(clamp(v, k.min, k.max));
    }
    return { key, from, to, text: bought ? `${n.short} (active)` : `${n.short}: ${fmt(key, from)} now, ${fmt(key, to)} after` };
  }
  const canBuy = (p, id) => check(p, id);

  /**
   * Buys a node: research and coins are paid, the node is written down with the park day. Permanent: nothing is refunded. Safe to call
   * twice (the second call is refused with `same: true` and charges nothing). → the check (ok = false when nothing was bought)
   */
  function buy(p, id) {
    const c = check(p, id);
    if (!c.ok) return c;
    E().add(p, "rp", -c.cost.rp);
    if (c.cost.coins) E().add(p, "coins", -c.cost.coins);
    const s = state(p);
    s.bought[id] = Math.floor(num(p.day));
    s.spent = spentOf(p);
    return Object.assign({}, c, { bought: true });
  }

  /** How the tree stands: counts per branch and tier, the research still to spend, and whether a node can be bought now. */
  function summary(p) {
    const nodes = C().NODES.map((n) => check(p, n.id));
    const n = nodes.length,
      done = nodes.filter((c) => c.status === "bought").length;
    const buyable = nodes.filter((c) => c.ok);
    const branches = C().BRANCHES.map((b) => {
      const list = nodes.filter((c) => c.node.branch === b.id);
      return { id: b.id, name: b.name, done: list.filter((c) => c.status === "bought").length, total: list.length };
    });
    const lab = bestLab(p);
    return {
      total: n,
      done,
      branches,
      buyable: buyable.length,
      canBuyNow: buyable.map((c) => c.node.id),
      lab: { level: lab.level, parkId: lab.park ? lab.park.id : null, tier: lab.level ? C().LAB.levels[lab.level].tier : 0 },
      spent: spentOf(p),
      rpLeft: C().TOTAL.rp - spentOf(p),
    };
  }
  /** Can the player buy at least one new node right now? (the bar's "research available" alert) */
  const available = (p) => !!(p && p.parks && C().NODES.some((n) => check(p, n.id).ok));

  // ---------------- the save ----------------

  /**
   * Repairs the research record of a save, IN PLACE: unknown nodes are dropped; a node whose prerequisites are not all bought is
   * dropped too and its research is given back once (the repair: the next call finds nothing to drop); the days are whole numbers.
   * `spent` is recomputed from the table. → the research handed back
   */
  function clean(p) {
    const src = p.research && typeof p.research === "object" && p.research.bought && typeof p.research.bought === "object" ? p.research.bought : {};
    const kept = {};
    let back = 0;
    const order = C().NODES.slice().sort((a, b) => a.tier - b.tier);
    for (const n of order) {
      if (!Object.prototype.hasOwnProperty.call(src, n.id)) continue;
      if (n.req.every((r) => Object.prototype.hasOwnProperty.call(kept, r))) kept[n.id] = Math.floor(num(src[n.id], 0, 1e9));
      else back += n.price.rp;
    }
    p.research = { bought: {}, spent: 0 };
    for (const n of C().NODES) if (Object.prototype.hasOwnProperty.call(kept, n.id)) p.research.bought[n.id] = kept[n.id];
    p.research.spent = spentOf(p);
    if (back) E().add(p, "rp", back);
    return back;
  }

  /**
   * The park section is merged whole by its revision (db.js: the copy with the higher `rev` wins). So that no device can UNDO a purchase,
   * the winner takes from the loser what only grows: the union of the bought nodes (the earlier day of a node both have) and, for every
   * park both copies have with a Research Lab, the higher Lab level. The research the loser had spent on what the winner lacks is charged
   * to the winner (never below 0), so a merge never creates research: the nodes and levels come over, the points they cost go out.
   * Both copies must be plain data; the winner is changed in place. Unknown or repeated ids are ignored.
   * → { nodes: n, levels: n, charged: research taken from the winner }
   */
  function mergeInto(win, lose) {
    const out = { nodes: 0, levels: 0, charged: 0 };
    if (!win || !lose || typeof win !== "object" || typeof lose !== "object") return out;
    const ws = win.research && typeof win.research === "object" && win.research.bought && typeof win.research.bought === "object" ? win.research : (win.research = blank());
    const lb = lose.research && typeof lose.research === "object" && lose.research.bought && typeof lose.research.bought === "object" ? lose.research.bought : {};
    let cost = 0;
    for (const n of C().NODES) {
      if (!Object.prototype.hasOwnProperty.call(lb, n.id)) continue;
      const day = Math.floor(num(lb[n.id], 0, 1e9));
      if (Object.prototype.hasOwnProperty.call(ws.bought, n.id)) ws.bought[n.id] = Math.min(Math.floor(num(ws.bought[n.id], 0, 1e9)), day);
      else {
        ws.bought[n.id] = day;
        cost += n.price.rp;
        out.nodes++;
      }
    }
    const wp = Array.isArray(win.parks) ? win.parks : [],
      lp = Array.isArray(lose.parks) ? lose.parks : [];
    for (const pk of wp) {
      const other = lp.find((q) => q && q.id === pk.id && q.biome === pk.biome);
      if (!other) continue;
      const a = labLevel(pk),
        b = labLevel(other);
      if (!a || b <= a) continue;
      for (let l = a + 1; l <= b; l++) cost += C().LAB.levels[l].up.rp;
      pk.lab = b;
      out.levels += b - a;
    }
    ws.spent = spentOf(win);
    if (cost) {
      const before = num(win.rp);
      win.rp = Math.max(0, round2(before - cost));
      out.charged = round2(before - win.rp);
    }
    return out;
  }

  return {
    blank,
    state,
    isBought,
    boughtIds,
    spentOf,
    effect,
    neutral,
    scale,
    totals,
    fmt,
    labLevel,
    hasLab,
    bestLab,
    openTier,
    levelForTier,
    labUpkeep,
    upgradeInfo,
    upgrade,
    nodeOf,
    nodesOf,
    check,
    canBuy,
    buy,
    summary,
    available,
    clean,
    mergeInto,
  };
})();
