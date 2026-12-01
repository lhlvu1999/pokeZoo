/* ============ storage.js — Pokemon Park: the Storage (a box for Pokémon that live in no park) ============
 * A resident can be SENT TO STORAGE: it leaves its park (its space and its job slot are free again), the team and every
 * transient state, and costs no upkeep. Its record is kept exactly as it was (level, experience, friendship, stamina,
 * personality, achievements, history, evolution progress): stored Pokémon are frozen, no park day touches them. Nothing
 * ever moves a Pokémon into Storage on its own, with ONE exception: a catch that cannot be housed waits for a home, and when
 * even the waiting list is full the newcomer goes to Storage if it has room (expedition.js welcome says so in the report) and
 * only when Storage is full too is it released, as the last resort.
 *
 * Save (version 9): `box: [ resident record + { storedAt } ]` (its `park` is the park it last lived in) and
 * `boxBuys`, the number of expansions bought. A Pokémon is in exactly ONE of residents, pending and box (ids are unique
 * across the three); the park section is merged whole by its revision, so no merge can duplicate or drop one.
 *
 * Release into the wild is possible ONLY from here (releaseResident / releasePending refuse): a stored Pokémon pays the
 * conservation research as in Economy.RELEASE (park.js releaseReward / payRelease). The guard for the last Pokémon counts
 * everything the player owns: residents, Storage and newcomers waiting for a home.
 *
 * Capacity: Economy.STORAGE (base slots, +perRank per reputation rank above the first, expansions bought with coins up to
 * a maximum). Rules are pure functions of the park object; the UI is js/ui/park-store-ui.js.
 */
G.Park = G.Park || {};
G.Park.Storage = (() => {
  const P = () => G.Park;
  const S = () => G.Park.Species;
  const E = () => G.Park.Economy;
  const T = () => G.Park.Economy.STORAGE;
  const num = (v, d = 0, max = 1e9) =>
    Number.isFinite(+v) ? Math.max(0, Math.min(max, +v)) : d;
  const nameOf = (r) => r.nick || S().name(r.dex);
  const away = (p, id) => !!(p.expedition && p.expedition.team.includes(id));

  /** The box of the park, created in place when an old object (or a test) has none. */
  const box = (p) => (Array.isArray(p.box) ? p.box : (p.box = []));
  const find = (p, id) => box(p).find((r) => r.id === id) || null;
  /** Everything the player owns that is not a resident: stored Pokémon and newcomers waiting for a home do not count as residents. */
  const total = (p) =>
    p.residents.length + box(p).length + (p.pending || []).length;

  // ---------------- capacity ----------------

  /**
   * The slots of the box now: { base, rank, rankBonus, buys, bought, total, max, used, free }.
   * total = min(max, base + perRank x (rank - 1) + step x buys).
   */
  function capacity(p) {
    const rank = E().rank(p.rep),
      buys = Math.floor(num(p.boxBuys, 0, T().prices.length));
    const rankBonus = T().perRank * (rank - 1),
      bought = T().step * buys;
    const research = P().Research ? P().Research.effect(p, "storage") : 0; // research: storage logistics (+6; 0 without it), still inside the maximum
    const slots = Math.min(T().max, T().base + rankBonus + bought + research);
    const used = box(p).length;
    return {
      base: T().base,
      rank,
      rankBonus,
      buys,
      bought,
      research,
      total: slots,
      max: T().max,
      used,
      free: Math.max(0, slots - used),
    };
  }

  /** The next expansion: { ok, why?, cost, slots } (cost null when there is none left). */
  function nextExpansion(p) {
    const c = capacity(p);
    if (c.buys >= T().prices.length || c.total >= T().max)
      return {
        ok: false,
        why: `Storage already has the most slots it can hold (${T().max}).`,
        cost: null,
        slots: 0,
      };
    const cost = T().prices[c.buys];
    const slots = Math.min(T().step, T().max - c.total);
    if (p.coins < cost)
      return {
        ok: false,
        why: `Needs ${cost} coins; you have ${Math.floor(p.coins)}.`,
        cost,
        slots,
      };
    return { ok: true, cost, slots };
  }
  /** Buys one expansion. → the nextExpansion result (ok = false when nothing was bought) */
  function expand(p) {
    const n = nextExpansion(p);
    if (!n.ok) return n;
    E().add(p, "coins", -n.cost);
    p.boxBuys = capacity(p).buys + 1;
    return n;
  }

  /** "The box is full (12/12)..." with the way out. */
  const fullWhy = (p) => {
    const c = capacity(p);
    return `Storage is full (${c.used}/${c.total}). Open Storage to release a Pokémon, send one to a park, or buy more slots.`;
  };

  // ---------------- storing and withdrawing ----------------

  /** Can this resident be sent to storage? → { ok, why?, full } (`full`: the reason is the box being full) */
  function canStore(p, resId) {
    const r = P().find(p, resId);
    if (!r) return { ok: false, why: "Unknown Pokémon." };
    if (away(p, r.id))
      return {
        ok: false,
        why: `${nameOf(r)} is out on an expedition. It can go to storage once it is back.`,
      };
    if (!capacity(p).free) return { ok: false, full: true, why: fullWhy(p) };
    return { ok: true };
  }

  /**
   * Sends a resident to storage. It leaves its park, its job slot and the team; its record is kept as it is, frozen, and
   * the date is written down. → { ok, why?, name, dex, parkId, id }
   */
  function store(p, resId, now = Date.now()) {
    const c = canStore(p, resId);
    if (!c.ok) return c;
    const r = P().find(p, resId);
    if (P().Talk) P().Talk.note(p, "store", r.id); // a gentle goodbye for now (talk.js)
    const rec = JSON.parse(JSON.stringify(r));
    rec.job = null;
    rec.storedAt = now;
    p.residents.splice(p.residents.indexOf(r), 1);
    p.team = p.team.filter((id) => id !== r.id);
    box(p).push(rec);
    if (P().Partner) P().Partner.reconcile(p); // the favourite partner that goes to Storage leaves the slot
    return {
      ok: true,
      name: nameOf(rec),
      dex: rec.dex,
      parkId: rec.park,
      id: rec.id,
    };
  }

  /** Can a newcomer waiting for a home go to storage? → { ok, why?, full } */
  function canStorePending(p, pendingId) {
    const w = p.pending.find((x) => x.id === pendingId);
    if (!w) return { ok: false, why: "Nobody is waiting." };
    if (!capacity(p).free) return { ok: false, full: true, why: fullWhy(p) };
    return { ok: true };
  }
  /**
   * Puts a newcomer ({ dex, lvl, seed, from, park }) into the box as a full record, at friendship 30 as when a park welcomes it
   * (no reputation: it is not welcomed to a park). The caller has checked there is room. → { ok, name, dex, parkId, id }
   */
  function putNewcomer(p, w, now = Date.now()) {
    const rec = P().makeResident(p, w.dex, {
      seed: w.seed,
      lvl: w.lvl,
      from: w.from,
      friend: w.friend != null ? w.friend : 30,
      park: w.park,
      shiny: w.shiny, // a companion of a shiny species keeps its flag
      ...(w.legend ? { legend: true } : {}), // a guardian keeps its flag
      ...(w.b ? { pers: w.b.pers } : {}), // a newborn keeps its personality, trait and history (nursery.js)
    });
    if (w.b) P().Nursery.applyBorn(rec, w.b);
    rec.job = null;
    rec.storedAt = now;
    box(p).push(rec);
    return {
      ok: true,
      name: nameOf(rec),
      dex: rec.dex,
      parkId: rec.park,
      id: rec.id,
    };
  }
  /** Sends a waiting newcomer to storage: it becomes a full record there. */
  function storePending(p, pendingId, now = Date.now()) {
    const c = canStorePending(p, pendingId);
    if (!c.ok) return c;
    const i = p.pending.findIndex((x) => x.id === pendingId);
    return putNewcomer(p, p.pending.splice(i, 1)[0], now);
  }

  /**
   * Can this stored Pokémon go to a park, and what does it cost? The same room, species and travel rules as moving a
   * resident between parks (park.js canHouse / travelCost): the cost is 2 stamina, or 8 coins when it is too tired to walk.
   * → { ok, why?, cost: { stamina | coins }, fit, warn, to }
   */
  function canWithdraw(p, boxId, parkId) {
    const rec = find(p, boxId);
    if (!rec) return { ok: false, why: "Unknown Pokémon." };
    const to = P().parkOf(p, parkId);
    if (!to) return { ok: false, why: "That park does not exist." };
    if (p.residents.length >= P().MAX_RESIDENTS)
      return { ok: false, why: "The parks are at the resident limit." };
    if (rec.legend) {
      // A guardian only lives in the park of its own biome, beside the shrine, with the park healthy enough (legends.js).
      const LG = P().Legends,
        tr = LG && LG.byDex(rec.dex);
      if (!tr || to.biome !== tr.biome) return { ok: false, why: `${nameOf(rec)} only lives in the ${tr ? P().Biomes.get(tr.biome).name : "home"} park, beside its shrine.` };
      const hb = LG.habitat(p, tr);
      if (!hb.shrine.ok) return { ok: false, why: hb.shrine.text };
      if (!hb.health.ok) return { ok: false, why: hb.health.text };
    }
    const room = P().canHouse(p, rec.dex, parkId);
    if (!room.ok) return room;
    const t = P().travelCost(p, rec);
    if (!t.ok) return t;
    return { ok: true, cost: t.cost, fit: room.fit, warn: room.warn, to };
  }
  /** Sends a stored Pokémon to a park: it appears there as a resident with every bit of its record, off duty. → { ok, why?, cost, resident } */
  function withdraw(p, boxId, parkId) {
    const c = canWithdraw(p, boxId, parkId);
    if (!c.ok) return c;
    const rec = find(p, boxId);
    box(p).splice(box(p).indexOf(rec), 1);
    delete rec.storedAt;
    rec.park = parkId;
    rec.job = null;
    if (c.cost.stamina)
      rec.stamina = Math.max(
        0,
        Math.round((rec.stamina - c.cost.stamina) * 10) / 10,
      );
    else E().add(p, "coins", -c.cost.coins);
    p.residents.push(rec);
    if (P().Talk) P().Talk.note(p, "withdraw", rec.id);
    return { ok: true, cost: c.cost, warn: c.warn, resident: rec };
  }

  // ---------------- releasing (the only way) ----------------

  /**
   * May this stored Pokémon be released, and what would it pay? The very last Pokémon the player owns (residents, Storage
   * and newcomers waiting together) is allowed but needs the extra confirmation: `last` is true then. A SHINY is allowed too (it pays the
   * normal reward, nothing changes) but needs its own extra confirmation: `shiny` is true then.
   * → { ok, why?, last, shiny, reward }
   */
  function canRelease(p, boxId, now) {
    const rec = find(p, boxId);
    if (!rec)
      return { ok: false, why: "Unknown Pokémon.", last: false, reward: null };
    if (rec.legend)
      return { ok: false, guardian: true, why: `${nameOf(rec)} stays by its own choice and cannot be released. It can rest in Storage.`, last: false, reward: null };
    return {
      ok: true,
      last: total(p) <= 1,
      shiny: !!rec.shiny,
      reward: P().releaseReward(p, rec, now),
    };
  }
  /**
   * Releases a stored Pokémon into the wild for good. Refused for the last Pokémon of all unless `o.confirmLast` says the
   * player confirmed that too, and for a shiny unless `o.confirmShiny` says they did. `o.now` is for tests.
   * → { ok, why?, needsLast?, needsShiny?, reward, name, dex, parkId }
   */
  function release(p, boxId, o = {}) {
    const c = canRelease(p, boxId, o.now);
    if (!c.ok) return c;
    const rec = find(p, boxId);
    if (c.last && !o.confirmLast)
      return {
        ok: false,
        needsLast: true,
        why: `${nameOf(rec)} is the last Pokémon you own. Confirm once more to leave your parks and Storage empty.`,
        reward: c.reward,
      };
    if (c.shiny && !o.confirmShiny)
      return {
        ok: false,
        needsShiny: true,
        why: `${nameOf(rec)} is a SHINY. Confirm once more: it will return to the wild for good.`,
        reward: c.reward,
      };
    const name = nameOf(rec);
    if (P().Talk) P().Talk.note(p, "release", rec.id); // a farewell (talk.js)
    box(p).splice(box(p).indexOf(rec), 1);
    const reward = P().payRelease(p, rec, {
      parkId: rec.park,
      name,
      now: o.now,
    });
    if (P().Requests) P().Requests.note(p, null, "release"); // a visitor request that asks for a release from Storage
    if (G.Park.Seasons) G.Park.Seasons.note(p, "release");
    if (G.Park.Goals) G.Park.Goals.note(p, "release");
    return { ok: true, reward, name, dex: rec.dex, parkId: rec.park };
  }

  // ---------------- listing: search, filter, sort ----------------

  const SORTS = [
    { id: "recent", label: "Newest stored" },
    { id: "name", label: "Name" },
    { id: "level", label: "Level" },
    { id: "friend", label: "Friendship" },
    { id: "dex", label: "Pokédex number" },
  ];
  /** A blank filter: { q, type, sort, desc }. */
  const blankFilter = () => ({ q: "", type: "", sort: "recent", desc: false });
  /** The stored Pokémon that match the filter, in order (a new array; the box itself is never reordered). */
  function list(p, f = blankFilter()) {
    const q = String(f.q || "")
      .trim()
      .toLowerCase();
    let out = box(p).filter((r) => {
      if (f.type && !S().types(r.dex).includes(f.type)) return false;
      if (!q) return true;
      return (
        nameOf(r).toLowerCase().includes(q) ||
        S().name(r.dex).toLowerCase().includes(q) ||
        String(r.dex) === q
      );
    });
    const key = {
      recent: (r) => -r.storedAt,
      name: (r) => nameOf(r).toLowerCase(),
      level: (r) => -r.lvl,
      friend: (r) => -r.friend,
      dex: (r) => r.dex,
    }[SORTS.some((s) => s.id === f.sort) ? f.sort : "recent"];
    out = out.sort((a, b) => {
      const x = key(a),
        y = key(b);
      return (x < y ? -1 : x > y ? 1 : 0) || a.id - b.id;
    });
    return f.desc ? out.reverse() : out;
  }

  // ---------------- the save ----------------

  /**
   * Cleans the box of a park read from storage, IN PLACE (park.js sanitize calls it after the residents and the waiting
   * list). `seen` = the ids taken so far (unique across residents, pending and box), `parkIds` the parks that exist.
   * Unknown species are dropped; duplicate or invalid ids get a fresh one; the size is capped (what does not fit goes to
   * the waiting list while that has room: a repair never deletes a Pokémon that can be kept).
   */
  function clean(p, seen, parkIds) {
    p.boxBuys = Math.floor(num(p.boxBuys, 0, T().prices.length));
    const src = (Array.isArray(p.box) ? p.box : []).filter(
      (r) => r && typeof r === "object" && S().has(+r.dex),
    );
    const keep = src.slice(0, T().max);
    for (const r of src.slice(T().max)) {
      if (p.pending.length >= P().MAX_PENDING + (r.shiny ? P().SHINY_PENDING : 0)) break;
      let id = Math.floor(num(r.id, 0, 1e6));
      while (!id || seen.has(id)) id = Math.floor(Math.random() * 1e6) + 1;
      seen.add(id);
      p.pending.push({
        id,
        dex: +r.dex,
        lvl: Math.floor(Math.min(100, Math.max(1, num(r.lvl, 3)))),
        seed: id,
        from: ["starter", "start", "expedition", "hatched", "survivor", "legend"].includes(r.from)
          ? r.from
          : "expedition",
        park: parkIds.has(r.park) ? r.park : p.parks[0].id,
        ...(r.shiny ? { shiny: true } : {}),
        ...(r.legend && P().Legends.isGuardian(+r.dex) ? { legend: true } : {}),
      });
    }
    p.box = keep.map((r) => {
      r.dex = +r.dex;
      r.id = Math.floor(num(r.id, 0, 1e6));
      while (!r.id || seen.has(r.id))
        r.id = Math.floor(Math.random() * 1e6) + 1;
      seen.add(r.id);
      P().cleanResident(r);
      r.park = parkIds.has(r.park) ? r.park : p.parks[0].id;
      r.job = null;
      r.storedAt = num(r.storedAt, num(r.at, 0, 4e12), 4e12);
      return r;
    });
  }

  return {
    SORTS,
    box,
    find,
    total,
    capacity,
    nextExpansion,
    expand,
    canStore,
    store,
    canStorePending,
    storePending,
    putNewcomer,
    canWithdraw,
    withdraw,
    canRelease,
    release,
    blankFilter,
    list,
    clean,
  };
})();
