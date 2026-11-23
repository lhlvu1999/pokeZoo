/* ============ bag.js — Pokemon Park: supplies, materials and the Bag's rules ============
 * Pure rules over the park state (tables: bag-config.js). The Bag popup (js/ui/park-bag-ui.js) only draws what this file
 * says and routes the clicks; every change it makes goes through a function here (or the existing rule it reuses:
 * Evolution.feed for a berry, Balls.craft / Evolution.craft for the Workshop).
 *
 *   stock         p.supplies { medicine, bait, tools } and p.mats { herbs, ore, wood } (save version 9)
 *   craft         a supply at the Workshop: materials and berries in, units out (canCraftSupply / craftSupply)
 *   medicine      restores stamina and ends Tired for one resident at home (canUseMedicine / useMedicine)
 *   convert       surplus materials into coins, always keeping the reserve of the recipes (canConvert / convert)
 *   usedFor       which residents an evolution item could help right now (G.Evolution data)
 *   pockets       the Bag's contents as plain data: tabs, rows (name, count, cap, effect, where to get it, actions)
 *
 * Nothing in the Bag destroys anything valuable: balls and evolution items are never convertible, and a conversion only
 * ever touches materials above their reserve.
 */
G.Park = G.Park || {};
G.Park.Bag = (() => {
  const P = () => G.Park;
  const E = () => G.Park.Economy;
  const BC = () => G.Park.BagConfig;
  const int = (v, max = 1e9) =>
    Math.floor(Math.max(0, Math.min(max, Number.isFinite(+v) ? +v : 0)));
  const plural = (n, one, many) => (n === 1 ? one : many);

  const isSupply = (k) => !!BC().SUPPLIES[k];
  const isMaterial = (k) => !!BC().MATERIALS[k];
  const defOf = (k) => BC().SUPPLIES[k] || BC().MATERIALS[k] || null;
  const nameOf = (k) => (defOf(k) || { name: k }).name;

  // ---------------- the stock ----------------

  /** A clean { kind: n } for a save field: only the known kinds, whole numbers, each under its cap. */
  function cleanStock(src, table) {
    const out = {};
    for (const k of Object.keys(table))
      out[k] = int(src && typeof src === "object" ? src[k] : 0, table[k].cap);
    return out;
  }
  const cleanSupplies = (src) => cleanStock(src, BC().SUPPLIES);
  const cleanMats = (src) => cleanStock(src, BC().MATERIALS);

  /** The park's supplies / materials objects, created in place when a test or an old object has none. */
  function supplies(p) {
    if (!p.supplies || typeof p.supplies !== "object")
      p.supplies = cleanSupplies(p.supplies);
    return p.supplies;
  }
  function mats(p) {
    if (!p.mats || typeof p.mats !== "object") p.mats = cleanMats(p.mats);
    return p.mats;
  }
  /** How many the park holds of a supply or a material. */
  const count = (p, k) =>
    isSupply(k) ? int(supplies(p)[k]) : isMaterial(k) ? int(mats(p)[k]) : 0;
  /** Adds (or takes, when negative) units of a supply or material, never below 0 nor above the cap. → units really added. */
  function add(p, k, n) {
    const def = defOf(k);
    if (!def) return 0;
    const box = isSupply(k) ? supplies(p) : mats(p);
    const before = int(box[k]);
    box[k] = int(before + Math.round(n), def.cap);
    return box[k] - before;
  }
  const room = (p, k) => (defOf(k) ? defOf(k).cap - count(p, k) : 0);

  // ---------------- recipes (supplies) ----------------

  /** The cost of one craft of a supply: { coins, berries, herbs, ore, wood } (zeros left out) and what it gives. */
  function recipeOf(k) {
    const d = BC().SUPPLIES[k];
    if (!d) return null;
    const cost = {};
    for (const key of ["coins", "berries", "herbs", "ore", "wood"])
      if (d.recipe[key]) cost[key] = d.recipe[key];
    return { cost, gives: d.recipe.gives || 1 };
  }
  /** "3 herbs + 2 berries" for a cost. */
  function costText(cost) {
    const nm = {
      coins: "coin",
      berries: "berry",
      herbs: "herb",
      ore: "ore",
      wood: "wood",
    };
    const many = {
      coins: "coins",
      berries: "berries",
      herbs: "herbs",
      ore: "ore",
      wood: "wood",
    };
    return (
      Object.keys(nm)
        .filter((key) => cost[key])
        .map((key) => `${cost[key]} ${cost[key] === 1 ? nm[key] : many[key]}`)
        .join(" + ") || "free"
    );
  }
  /** Can the Workshop craft one batch of this supply now? → { ok, why?, cost, gives } */
  function canCraftSupply(p, k) {
    const rc = recipeOf(k);
    if (!rc) return { ok: false, why: "This is not made at the Workshop." };
    // The Workshop building makes the coins and the berries of a craft cheaper (facilities.js); without one the cost is the plain recipe.
    rc.cost = G.Park.Facilities ? G.Park.Facilities.craftCost(p, rc.cost) : rc.cost;
    const base = { cost: rc.cost, gives: rc.gives };
    const r = room(p, k);
    if (r < rc.gives)
      return Object.assign(
        {
          ok: false,
          why: `You already carry the most ${nameOf(k).toLowerCase()} you can hold (${defOf(k).cap}).`,
        },
        base,
      );
    const lack = [];
    if (rc.cost.coins && p.coins < rc.cost.coins)
      lack.push(`${rc.cost.coins} coins`);
    if (rc.cost.berries && p.berries < rc.cost.berries)
      lack.push(`${rc.cost.berries} berries`);
    for (const m of Object.keys(BC().MATERIALS))
      if (rc.cost[m] && count(p, m) < rc.cost[m])
        lack.push(`${rc.cost[m]} ${m} (you have ${count(p, m)})`);
    if (lack.length)
      return Object.assign(
        { ok: false, why: `Needs ${lack.join(", ")}.` },
        base,
      );
    return Object.assign({ ok: true }, base);
  }
  /** Crafts one batch of a supply. → the canCraftSupply result (ok = false when nothing was made) */
  function craftSupply(p, k) {
    const c = canCraftSupply(p, k);
    if (!c.ok) return c;
    if (c.cost.coins) E().add(p, "coins", -c.cost.coins);
    if (c.cost.berries) E().add(p, "berries", -c.cost.berries);
    for (const m of Object.keys(BC().MATERIALS))
      if (c.cost[m]) add(p, m, -c.cost[m]);
    add(p, k, c.gives);
    return c;
  }

  // ---------------- medicine at home ----------------

  const away = (p, r) => !!(p.expedition && p.expedition.team.includes(r.id));
  /**
   * May this resident take medicine now? → { ok, why?, from, to, gain }. `from` / `to` are its stamina before and after,
   * `gain` the stamina restored (capped by the scale); Tired ends when `to` reaches Explore's tiredBelow.
   */
  function canUseMedicine(p, resId) {
    const r = P().find(p, resId);
    if (!r) return { ok: false, why: "Unknown Pokémon." };
    const M = BC().MEDICINE,
      max = P().MAX_STAMINA;
    const name = P().nameOf(r);
    if (count(p, "medicine") < 1)
      return {
        ok: false,
        why: "You have no medicine. Craft some at the Workshop.",
      };
    if (away(p, r))
      return { ok: false, why: `${name} is out on an expedition.` };
    if (max - r.stamina < M.minMissing)
      return {
        ok: false,
        why: `${name} does not need medicine (stamina ${Math.floor(r.stamina)}/${max}).`,
      };
    const more =
      (P().Research ? P().Research.effect(p, "medicine") : 0) +
      (P().Staff ? P().Staff.effect(p, "medic") : 0); // research + veterinarian (+1 at most)
    const to = Math.min(max, Math.round((r.stamina + M.stamina + more) * 10) / 10);
    const tiredBelow =
      (G.Explore && G.Explore.Config && G.Explore.Config.STAMINA.tiredBelow) ||
      2;
    return {
      ok: true,
      from: r.stamina,
      to,
      gain: Math.round((to - r.stamina) * 10) / 10,
      endsTired: r.stamina < tiredBelow && to >= tiredBelow,
    };
  }
  /** Gives medicine to a resident: one unit is spent, its stamina goes up. → the canUseMedicine result */
  function useMedicine(p, resId) {
    const c = canUseMedicine(p, resId);
    if (!c.ok) return c;
    const r = P().find(p, resId);
    add(p, "medicine", -1);
    r.stamina = c.to;
    if (P().Requests) P().Requests.note(p, null, "medicine"); // a visitor request that asks for medicine used
    return c;
  }

  // ---------------- converting materials ----------------

  /**
   * What the Workshop recipes need of a material: one craft of every supply that uses it, added up. That is the reserve
   * the Bag never converts away (0 when CONVERT.reserveRecipes is off).
   */
  function reserveOf(k) {
    if (!isMaterial(k) || !BC().CONVERT.reserveRecipes) return 0;
    let n = 0;
    for (const s of Object.keys(BC().SUPPLIES))
      n += BC().SUPPLIES[s].recipe[k] || 0;
    return n;
  }
  /** The supplies whose recipes use a material: ["Medicine", "Bait"]. */
  const recipesUsing = (k) =>
    Object.keys(BC().SUPPLIES)
      .filter((s) => BC().SUPPLIES[s].recipe[k])
      .map(nameOf);
  /** How many units of a material can be converted now: what is held above the reserve. */
  const surplus = (p, k) => Math.max(0, count(p, k) - reserveOf(k));
  /** Coins that `n` units of a material convert into. */
  const worth = (k, n) => (isMaterial(k) ? int(n) * BC().MATERIALS[k].rate : 0);

  /** Can `n` units of a material be converted into coins? → { ok, why?, n, coins, keep } */
  function canConvert(p, k, n) {
    if (!isMaterial(k))
      return { ok: false, why: "Only materials can be converted into coins." };
    const amount = int(n);
    const have = count(p, k),
      keep = reserveOf(k),
      free = surplus(p, k);
    const base = { n: amount, coins: worth(k, amount), keep };
    if (amount < 1)
      return Object.assign(
        { ok: false, why: "Choose how many to convert." },
        base,
      );
    if (amount > have)
      return Object.assign(
        { ok: false, why: `You only have ${have} ${nameOf(k).toLowerCase()}.` },
        base,
      );
    if (amount > free)
      return Object.assign(
        {
          ok: false,
          why: free
            ? `Only ${free} can be converted: ${keep} ${nameOf(k).toLowerCase()} stay for the ${recipesUsing(k).join(" and ")} ${plural(recipesUsing(k).length, "recipe", "recipes")}.`
            : `Nothing to convert: the ${keep} ${nameOf(k).toLowerCase()} you hold are the reserve for the ${recipesUsing(k).join(" and ")} ${plural(recipesUsing(k).length, "recipe", "recipes")}.`,
        },
        base,
      );
    return Object.assign({ ok: true }, base);
  }
  /** Converts `n` units of a material into coins. → the canConvert result */
  function convert(p, k, n) {
    const c = canConvert(p, k, n);
    if (!c.ok) return c;
    add(p, k, -c.n);
    E().add(p, "coins", c.coins);
    return c;
  }

  // ---------------- evolution items ----------------

  /**
   * The residents an evolution item could help, by how close they are: 'ready' (every condition of an evolution that
   * uses it is met and the item is held), 'needs' (the item is the only thing missing) or 'later' (other conditions are
   * missing too). Stored Pokémon are not listed: they cannot evolve until they live in a park.
   * → [{ r, state, to: [dex] }], ready first, then needs, then later.
   */
  function usedFor(p, itemId) {
    const have = P().Evolution.countOf(p, itemId) > 0;
    const rank = { ready: 0, needs: 1, later: 2 };
    const out = [];
    for (const r of p.residents) {
      const edges = G.Evolution.optionsFor(r.dex).filter((e) =>
        e.when.some((c) => c.k === "item" && c.v === itemId),
      );
      if (!edges.length) continue;
      const v = P().Evolution.view(p, r);
      let best = null,
        to = [];
      for (const g of v.groups)
        for (const e of g.edges) {
          if (!e.items.includes(itemId)) continue;
          const other = e.missing.filter(
            (c) => !(c.k === "item" && c.v === itemId),
          );
          const state = other.length ? "later" : have ? "ready" : "needs";
          if (!best || rank[state] < rank[best])
            ((best = state), (to = [g.to]));
          else if (state === best && !to.includes(g.to)) to.push(g.to);
        }
      if (best) out.push({ r, state: best, to });
    }
    return out.sort((a, b) => rank[a.state] - rank[b.state] || a.r.id - b.r.id);
  }
  /** Species an evolution item turns Pokémon into, by Pokédex number (from the generated evolution data). */
  const targetsOf = (itemId) =>
    (
      (G.ITEMS_NEEDED &&
        G.ITEMS_NEEDED[itemId] &&
        G.ITEMS_NEEDED[itemId].for) ||
      []
    ).slice();

  /** Where an evolution item comes from, in words: the Workshop recipe and the trails that turn it up. */
  function itemWhere(itemId) {
    const EC = P().EvoConfig;
    const tier = EC.TIERS[EC.ITEM_TIER[itemId]];
    const parts = [];
    if (tier) {
      const cost = [
        tier.coins && `${tier.coins} coins`,
        tier.rp && `${tier.rp} research`,
        tier.berries && `${tier.berries} berries`,
      ]
        .filter(Boolean)
        .join(" + ");
      parts.push(
        `Workshop: ${cost}${tier.rank > 1 ? `, rank ${tier.rank}` : ""}.`,
      );
    }
    const regions = Object.keys(EC.REGION_FINDS).filter((rg) =>
      EC.REGION_FINDS[rg].some(([id]) => id === itemId),
    );
    if (regions.length)
      parts.push(
        `Found at resource sites in ${regions.map((rg) => (P().Biomes.REGIONS[rg] || { name: rg }).name).join(", ")}.`,
      );
    else parts.push("A rare find at any resource site.");
    return parts.join(" ");
  }

  // ---------------- what a trip carries ----------------

  /**
   * The supplies a trip packs on top of the free field kit: { medicine, bait, tools }, whole numbers, at most the stock
   * and at most `packMax` of each. `want` = the wanted pack, `stockOf` = the park's stock (or null: a saved record is
   * checked without a stock, it was legal when it was packed).
   */
  function cleanPack(want, stockOf) {
    const out = {};
    for (const k of Object.keys(BC().SUPPLIES))
      out[k] = Math.min(
        int(want && want[k]),
        BC().SUPPLIES[k].packMax,
        stockOf ? int(stockOf[k]) : Infinity,
      );
    return out;
  }
  /** Nothing extra is packed unless the player chooses it. */
  const emptyPack = () => cleanPack(null, null);
  /**
   * What a finished trip spent of the packed supplies: the walk used `used[k]`; the free field kit covers the first of
   * them, the rest comes out of what was packed (never more than that). → { medicine, bait, tools }
   */
  function spentOf(used, packed, kit) {
    const out = {};
    for (const k of Object.keys(BC().SUPPLIES))
      out[k] = Math.min(
        int(packed && packed[k]),
        Math.max(0, int(used && used[k], 999) - int(kit && kit[k], 999)),
      );
    return out;
  }

  return {
    MATERIAL_IDS: Object.keys(BC().MATERIALS),
    SUPPLY_IDS: Object.keys(BC().SUPPLIES),
    isSupply,
    isMaterial,
    defOf,
    nameOf,
    cleanSupplies,
    cleanMats,
    supplies,
    mats,
    count,
    add,
    room,
    recipeOf,
    costText,
    canCraftSupply,
    craftSupply,
    canUseMedicine,
    useMedicine,
    reserveOf,
    recipesUsing,
    surplus,
    worth,
    canConvert,
    convert,
    usedFor,
    targetsOf,
    itemWhere,
    cleanPack,
    emptyPack,
    spentOf,
  };
})();
