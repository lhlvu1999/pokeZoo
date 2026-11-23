/* Specialist staff (design doc 8.3). Pure rules; numbers in staff-config.js; screens in park-events-ui.js. */
G.Park = G.Park || {};
G.Park.Staff = (() => {
  const C = () => G.Park.StaffConfig;
  const E = () => G.Park.Economy;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d = 0, max = 1e9) => (Number.isFinite(+v) ? clamp(+v, 0, max) : d);
  const round6 = (v) => Math.round(v * 1e6) / 1e6;

  const blank = () => ({ hired: {} });
  const state = (p) => {
    if (!p.staff || typeof p.staff !== "object" || !p.staff.hired || typeof p.staff.hired !== "object") p.staff = blank();
    return p.staff;
  };
  const isHired = (p, id) => !!(p && p.staff && p.staff.hired && Object.prototype.hasOwnProperty.call(p.staff.hired, id));

  function effect(p, key) {
    const k = C().KEYS[key];
    if (!k) return 0;
    let v = k.kind === "mul" ? 1 : 0;
    for (const s of C().STAFF) {
      if (!isHired(p, s.id) || s.fx[key] == null) continue;
      v = k.kind === "mul" ? v * s.fx[key] : v + s.fx[key];
    }
    return round6(clamp(v, k.min, k.max));
  }
  const neutral = (p, key) => effect(p, key) === (C().KEYS[key] && C().KEYS[key].kind === "mul" ? 1 : 0);

  function check(p, id) {
    const s = C().BY_ID[id];
    if (!s) return { ok: false, why: "Unknown staff role.", staff: null };
    if (isHired(p, id)) return { ok: false, why: `${s.name} is already on the team.`, staff: s, same: true };
    const rk = E().rank(p.rep);
    if (rk < s.rank)
      return {
        ok: false,
        why: `Needs reputation rank ${s.rank} (${E().rankName(s.rank)}); you are ${rk}.`,
        staff: s,
      };
    if (p.coins < s.cost.coins)
      return { ok: false, why: `Needs ${s.cost.coins} coins; you have ${Math.floor(p.coins)}.`, staff: s };
    return { ok: true, staff: s, cost: s.cost };
  }

  /** Hires one specialist permanently. → the check result with hired=true when paid. */
  function hire(p, id) {
    const c = check(p, id);
    if (!c.ok) return c;
    E().add(p, "coins", -c.cost.coins);
    state(p).hired[id] = Math.floor(num(p.day));
    return Object.assign({}, c, { hired: true });
  }

  /** Coins of upkeep for every hired specialist, per park day. */
  function upkeepOf(p) {
    return C().STAFF.reduce((t, s) => t + (isHired(p, s.id) ? s.upkeep : 0), 0);
  }

  /** Pays staff upkeep from shared coins (called from the park tick). */
  function payUpkeep(p) {
    const cost = Math.round(upkeepOf(p) * 100) / 100;
    if (cost <= 0) return 0;
    const pay = Math.min(cost, p.coins);
    E().add(p, "coins", -pay);
    return pay;
  }

  function list(p) {
    const rk = E().rank(p.rep);
    return C().STAFF.map((s) => {
      const c = check(p, s.id);
      return {
        id: s.id,
        name: s.name,
        short: s.short,
        rank: s.rank,
        rankName: E().rankName(s.rank),
        cost: s.cost.coins,
        upkeep: s.upkeep,
        hired: isHired(p, s.id),
        hiredDay: isHired(p, s.id) ? state(p).hired[s.id] : 0,
        locked: rk < s.rank,
        canHire: c.ok,
        why: c.ok ? "" : c.why,
      };
    });
  }

  function clean(p) {
    const src = p.staff && typeof p.staff === "object" && p.staff.hired && typeof p.staff.hired === "object" ? p.staff.hired : {};
    const kept = {};
    for (const s of C().STAFF) if (Object.prototype.hasOwnProperty.call(src, s.id)) kept[s.id] = Math.floor(num(src[s.id], 0, 1e9));
    p.staff = { hired: kept };
    return p.staff;
  }

  /** Union of hired roles: the earlier park day wins (same pattern as research nodes). */
  function mergeInto(win, lose) {
    if (!lose.staff || !lose.staff.hired) return;
    const w = state(win).hired;
    const l = lose.staff.hired;
    for (const id of Object.keys(l)) {
      if (!C().BY_ID[id]) continue;
      if (!Object.prototype.hasOwnProperty.call(w, id)) w[id] = Math.floor(num(l[id], 0, 1e9));
      else w[id] = Math.min(w[id], Math.floor(num(l[id], 0, 1e9)));
    }
  }

  return {
    effect,
    neutral,
    check,
    hire,
    upkeepOf,
    payUpkeep,
    list,
    isHired,
    clean,
    mergeInto,
  };
})();