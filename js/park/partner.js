/* ============ partner.js — Pokemon Park: the favourite partner, the bond tiers and the bond moments (design doc 6.2) ============
 * Friendship rises with care (park.js, evolution.js, expeditions); this file is what the friendship UNLOCKS. Pure rules over the park object; the
 * numbers are in bond-config.js, the words in dialogue-config.js, the session (bubbles, queue, cooldowns) in talk.js.
 *
 *   THE PARTNER   p.partner = a resident id or null (account-wide, stored once). Chosen from a profile ("Make partner"): only a resident that lives
 *                 in a park and is not away on an expedition can be chosen; changing it is free. It is NOT chosen for power: none of its bonuses reads a
 *                 stat or a species. A partner that is stored or released (it is no resident of a park any more) clears gracefully (reconcile).
 *   THE TIERS     BondConfig.TIERS: Acquaintance (< 40), Friend (40), Close friend (70), Best friend (100), read from `friend`. Any resident unlocks the
 *                 moments, the warmer lines and the animation variations by tier; only the partner gets the team bonuses below.
 *   THE BONUSES   Partner.effect(p, key, o) is the ONE accessor of every bonus (the pattern of Research.effect): with no partner, or while the partner
 *                 is not on the expedition team, it returns the neutral value (0, or 1 for a multiplier) and every hook leaves the plain number alone, so
 *                 the game plays exactly as before. Keys: lead (the partner is the team leader by default), cdMul (every ability cooldown), restMul (every
 *                 camp rest), energyCut (the partner's own ability costs this much less energy), parkHappy (the happiness its park settles at).
 *   THE MOMENTS   the first time a resident reaches tier 1, 2 or 3 (collect): a history line, a memory ({ tier, day }, the text is regenerated from the
 *                 table), the bit of the tier in resident.bond.seen, and (when the account switch is on) a moment queued for talk.js. A save from before
 *                 this feature marks the tiers its residents already reached as seen, silently (markAll): no burst.
 *   THE SAVE      p.partner, p.settings.moments, and per resident `bond: { seen }`, `mem` (the ids of the last lines), `memories` ([{ tier, day }]).
 *                 clean(p) / cleanRes(r) repair them; mergeInto(win, lose) keeps the winner's partner and settings and unions the seen tiers and the memories.
 */
G.Park = G.Park || {};
G.Park.Partner = (() => {
  const B = () => G.Park.BondConfig;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const int = (v, d = 0, max = 1e9) => (Number.isFinite(+v) ? Math.floor(clamp(+v, 0, max)) : d);
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const bit = (tier) => 1 << (tier - 1);
  const ALL_BITS = 7;

  const find = (p, id) => (p && Array.isArray(p.residents) ? p.residents.find((r) => r.id === id) || null : null);
  const away = (p, id) => !!(p && p.expedition && Array.isArray(p.expedition.team) && p.expedition.team.includes(id));
  const nameOf = (r) => (r && (r.nick || (G.DEX_BY && G.DEX_BY[r.dex] ? G.DEX_BY[r.dex].name : "?"))) || "?";

  // ---------------- tiers ----------------

  const tierOf = (friend) => B().tierOf(friend);
  const tierInfo = (t) => B().TIERS[clamp(t | 0, 0, B().MAX_TIER)];
  /** The next tier of a friendship value: { tier, name, at, left } or null at the top. */
  function nextTier(friend) {
    const t = tierOf(friend);
    if (t >= B().MAX_TIER) return null;
    const n = B().TIERS[t + 1];
    return { tier: n.id, name: n.name, at: n.at, left: Math.max(0, Math.ceil(n.at - friend)), anyone: n.anyone, partner: n.partner };
  }

  // ---------------- the partner ----------------

  /** The partner's record (a resident of a park), or null. */
  function get(p) {
    return p && p.partner != null ? find(p, p.partner) : null;
  }
  const isPartner = (p, id) => !!p && p.partner != null && p.partner === id;

  /** May this resident be chosen? It must live in a park and not be away on an expedition. → { ok, why? } */
  function canChoose(p, id) {
    const r = find(p, id);
    if (!r) return { ok: false, why: "Only a Pokémon that lives in a park can be your partner. Bring it out of Storage first." };
    if (away(p, id)) return { ok: false, why: `${nameOf(r)} is out on an expedition. Choose it once it is back.` };
    return { ok: true };
  }
  /** Makes a resident the partner (free to change). → { ok, why?, changed, name } */
  function choose(p, id) {
    const c = canChoose(p, id);
    if (!c.ok) return c;
    const changed = p.partner !== id;
    p.partner = id;
    return { ok: true, changed, name: nameOf(find(p, id)) };
  }
  /** Clears the partner. → { ok, changed } */
  function clear(p) {
    const changed = p.partner != null;
    p.partner = null;
    return { ok: true, changed };
  }
  /** The slot clears when its resident is no longer a resident of a park (stored, released, gone). → true when it changed. */
  function reconcile(p) {
    if (!p) return false;
    if (p.partner == null) return false;
    if (!find(p, p.partner)) {
      p.partner = null;
      return true;
    }
    return false;
  }

  // ---------------- the settings ----------------

  /** Are the bond moments on? (the account switch; on when nothing was saved) */
  const momentsOn = (p) => !(p && isObj(p.settings) && p.settings.moments === false);
  function setMoments(p, on) {
    p.settings = isObj(p.settings) ? p.settings : {};
    p.settings.moments = !!on;
    return !!on;
  }

  // ---------------- the bonuses ----------------

  /**
   * The ONE accessor of the partner's bonuses. `o.team` = the expedition team (ids) a team key is asked for; `o.park` = the park id a park key is asked
   * for. Neutral (KEYS) when there is no partner, the partner is not on that team / not in that park, or its tier is too low.
   */
  function effect(p, key, o = {}) {
    const neutral = B().KEYS[key];
    if (neutral === undefined) return 0;
    const r = get(p);
    if (!r) return neutral;
    const tier = tierOf(r.friend),
      C = B().PARTNER;
    if (key === "parkHappy")
      return tier >= C.parkTier && o.park && r.park === o.park && !away(p, r.id) ? C.parkHappy : neutral;
    if (!o.team || !Array.isArray(o.team) || !o.team.includes(r.id)) return neutral;
    if (key === "lead") return tier >= C.leadTier ? 1 : neutral;
    if (key === "cdMul") return tier >= C.cdTier ? C.cd : neutral;
    if (key === "restMul") return tier >= C.restTier ? C.rest : neutral;
    if (key === "energyCut") return tier >= C.costTier ? C.energyCut : neutral;
    return neutral;
  }

  /** The team in the order the walk starts with: the partner first when it leads (the rest keep their order); any other team comes back as it was. */
  function leadOrder(p, ids) {
    const list = (ids || []).slice();
    const r = get(p);
    if (!r || effect(p, "lead", { team: list }) !== 1) return list;
    return [r.id, ...list.filter((x) => x !== r.id)];
  }

  /**
   * An ability cooldown multiplier of a member: its trait's (1 = none) times the partner's, never below the floor and never worse than the trait alone.
   * With the neutral partner value the trait's number is returned untouched.
   */
  function combineCd(trait, partnerMul) {
    if (partnerMul >= 1) return trait;
    return Math.min(trait, Math.max(B().PARTNER.cdFloor, trait * partnerMul));
  }
  /** A camp rest multiplier of a member: its trait's times the partner's (the walk clamps it to 1..2); the trait's own number when the partner's is neutral. */
  function combineRest(trait, partnerMul) {
    return partnerMul <= 1 ? trait : Math.min(2, trait * partnerMul);
  }
  /**
   * What the partner adds to ONE member of the expedition team `team` (ids), for the host's input builder: { cd, rest, cut, lead } — neutral values
   * (1, 1, 0, false) for a member the partner gives nothing to.
   */
  function memberFx(p, team, id) {
    const t = { team },
      r = get(p),
      me = !!r && r.id === id;
    return {
      cd: effect(p, "cdMul", t),
      rest: effect(p, "restMul", t),
      cut: me ? effect(p, "energyCut", t) : 0,
      lead: me && effect(p, "lead", t) === 1,
    };
  }

  /**
   * Who speaks for the park in a moment that is nobody's own (a request, upkeep, a legend, a return...): the partner when it lives in that park and is
   * home, else the closest friend there (highest friendship, then the lowest id), never a guardian or a resident that is away. null for an empty park.
   */
  function voiceFor(p, parkId, o = {}) {
    const here = (p.residents || []).filter((r) => r.park === parkId && !r.legend && !away(p, r.id) && !(o.exclude || []).includes(r.id));
    const r = get(p);
    if (r && here.includes(r)) return r;
    here.sort((a, b) => b.friend - a.friend || a.id - b.id);
    return here[0] || null;
  }

  /** What the partner card shows: null without a partner. */
  function card(p) {
    const r = get(p);
    if (!r) return null;
    const tier = tierOf(r.friend);
    return { rec: r, tier, info: tierInfo(tier), next: nextTier(r.friend), park: r.park, away: away(p, r.id) };
  }

  // ---------------- the moments ----------------

  const seenOf = (r) => (r && isObj(r.bond) ? int(r.bond.seen, 0, ALL_BITS) : 0);
  const hasSeen = (r, tier) => (seenOf(r) & bit(tier)) !== 0;
  /** The memories of a resident (tiers, ascending). */
  const memoriesOf = (r) => (Array.isArray(r && r.memories) ? r.memories.slice() : []);

  /** Marks every tier a resident has already reached as seen (no history, no memory, no moment): the migration, and the new game's first roster. */
  function markAll(p) {
    let n = 0;
    for (const r of [...(p.residents || []), ...(p.box || [])]) {
      const reached = tierOf(r.friend);
      let bits = seenOf(r);
      for (let t = 1; t <= reached; t++) if (!(bits & bit(t))) (bits |= bit(t), n++);
      if (bits) r.bond = { seen: bits };
    }
    return n;
  }

  /**
   * The first time a resident reaches a tier (any resident of a park, any way friendship rose): the bit is set, a history line and a memory are
   * written, and the highest tier crossed is handed to talk.js as a moment (when the account switch is on). → [{ id, tier, crossed: [tiers] }]
   * The tiers crossed at once (a big jump) are all written down, but only the highest plays.
   */
  function collect(p, o = {}) {
    const out = [];
    const day = int(p.day);
    for (const r of p.residents || []) {
      const reached = tierOf(r.friend);
      if (reached < 1) continue;
      let bits = seenOf(r);
      const full = (1 << reached) - 1;
      if ((bits & full) === full) continue; // every tier it has reached is already written down
      const crossed = [];
      for (let t = 1; t <= reached; t++) if (!(bits & bit(t))) (crossed.push(t), (bits |= bit(t)));
      if (!crossed.length) continue;
      r.bond = { seen: bits };
      r.hist = (Array.isArray(r.hist) ? r.hist : [])
        .concat(crossed.map((t) => ({ at: o.now || Date.now(), k: "tier", from: 0, to: 0, lvl: r.lvl, park: r.park, t })))
        .slice(-24);
      const mem = memoriesOf(r).filter((m) => !crossed.includes(m.tier));
      for (const t of crossed) mem.push({ tier: t, day });
      r.memories = mem.sort((a, b) => a.tier - b.tier).slice(-B().MOMENT.keep);
      out.push({ id: r.id, tier: crossed[crossed.length - 1], crossed });
    }
    if (out.length && momentsOn(p) && G.Park.Talk) for (const m of out) G.Park.Talk.queueMoment(m.id, m.tier);
    return out;
  }

  // ---------------- animation variations ----------------

  const anim = {
    /** Does a resident of this tier turn to face the camera when it is picked? (`rnd` in [0,1)) */
    face: (tier, rnd) => tier >= B().ANIM.faceTier && rnd < B().ANIM.faceChance,
    /** May a resident play a joy flourish now? Never in the edit mode, never past the cap of simultaneous ones, never below tier 2 or without happiness. */
    joyReady: (tier, happy, ctx = {}) => tier >= B().ANIM.joyTier && (ctx.force || happy >= B().ANIM.joyHappy) && !ctx.edit && (ctx.active | 0) < B().ANIM.maxJoy,
    /** The animation of a flourish with the sheets a species has: the first of Charge / Attack / Shoot it owns, else null (a plain hop with Idle). `has` = name => bool. */
    joyAnim(has) {
      return B().ANIM.joyAnims.find((a) => has(a)) || null;
    },
    /** Does the partner stay near the player's focus instead of wandering far? Tier 3 only, and only the partner. */
    follows: (p, id) => {
      const r = get(p);
      return !!r && r.id === id && tierOf(r.friend) >= B().ANIM.followTier;
    },
  };

  // ---------------- the save ----------------

  /** Repairs one resident record's bond fields in place (a resident or a stored one). */
  function cleanRes(r) {
    let bits = seenOf(r);
    const mem = (Array.isArray(r.memories) ? r.memories : [])
      .filter((m) => isObj(m) && [1, 2, 3].includes(+m.tier))
      .map((m) => ({ tier: +m.tier, day: int(m.day) }))
      .filter((m, i, a) => a.findIndex((x) => x.tier === m.tier) === i)
      .sort((a, b) => a.tier - b.tier)
      .slice(0, B().MOMENT.keep);
    for (const m of mem) bits |= bit(m.tier);
    if (bits) r.bond = { seen: bits };
    else delete r.bond;
    if (mem.length) r.memories = mem;
    else delete r.memories;
    const ids = (Array.isArray(r.mem) ? r.mem : []).filter((x) => typeof x === "string" && /^[a-z0-9]{1,8}$/.test(x)).slice(-B().TALK.memory);
    if (ids.length) r.mem = ids;
    else delete r.mem;
  }

  /** Repairs the account-wide fields in place: the settings and the partner (unknown, stored or invalid -> null). Called by sanitize after the residents. */
  function clean(p) {
    const s = isObj(p.settings) ? p.settings : {};
    p.settings = { moments: s.moments === false ? false : B().SETTINGS.moments };
    const id = p.partner != null && Number.isInteger(+p.partner) ? +p.partner : null;
    p.partner = id != null && find(p, id) ? id : null;
  }

  /**
   * Folds the copy of a park save that LOST a merge into the winner: the winner's partner and settings stay; the seen tiers of a Pokémon both copies
   * know (same id and same arrival time) are unioned and its memories are joined without duplicates. → the number of residents changed
   */
  function mergeInto(win, lose) {
    if (!isObj(win) || !isObj(lose)) return 0;
    const key = (r) => `${r.id}:${r.at}`;
    const mine = new Map();
    for (const r of [...(win.residents || []), ...(win.box || [])]) if (isObj(r)) mine.set(key(r), r);
    let n = 0;
    for (const l of [...(lose.residents || []), ...(lose.box || [])]) {
      const w = isObj(l) && mine.get(key(l));
      if (!w) continue;
      const bits = seenOf(w) | seenOf(l);
      const mem = [...memoriesOf(w), ...memoriesOf(l).filter((m) => !memoriesOf(w).some((x) => x.tier === m.tier))];
      const changed = bits !== seenOf(w) || mem.length !== memoriesOf(w).length;
      if (bits) w.bond = { seen: bits };
      if (mem.length) w.memories = mem.sort((a, b) => a.tier - b.tier).slice(0, B().MOMENT.keep);
      if (changed) n++;
    }
    return n;
  }

  return {
    tierOf,
    tierInfo,
    nextTier,
    get,
    isPartner,
    canChoose,
    choose,
    clear,
    reconcile,
    momentsOn,
    setMoments,
    effect,
    leadOrder,
    combineCd,
    combineRest,
    memberFx,
    voiceFor,
    card,
    seenOf,
    hasSeen,
    memoriesOf,
    markAll,
    collect,
    anim,
    cleanRes,
    clean,
    mergeInto,
    away,
    nameOf,
  };
})();
