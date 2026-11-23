/* ============ link-park.js — the Survivor link, the park's side (no DOM) ============
 * Loaded by the park page only, after js/park/park.js and storage.js. It uses the pure rules of js/link/link.js and the park's
 * own rules, and it is the ONLY place where the link changes the park:
 *
 *   claimSupplies  pays the deliveries of finished Survivor runs into the park (coins, berries, research), once each
 *   canInvite / invite / inviteList   the companions: a COPY of a species owned in Survivor, housed like a newcomer
 *   unlockPartners  a resident that reached friendship 100 opens a Survivor partner (the unlock itself: link.js)
 *   shinyOf        whether Survivor owns the shiny of a species (the park shows it as shiny: a sprite only)
 *
 * Every function takes the save (G.DB.save) and does NOT commit: the caller commits (G.Park.commit(p) then it rides the normal save).
 * Nothing here ever writes anything to a Survivor run, and nothing is minted: see docs "Survivor link", "No loops".
 */
G.Link.Park = (() => {
  const C = () => G.LinkConfig;
  const P = () => G.Park;
  const L = () => G.Link;

  // ---------------- 1. supplies from runs ----------------

  /**
   * Pays every delivery that is waiting, oldest first, under the per-day cap. A delivery that the cap would leave with nothing
   * to pay waits for the next day (it is NOT lost); one that is partly cut by the cap pays what is left and is closed.
   * → { n (deliveries closed), paid: { coins, berries, rp }, cut (anything left out by the day cap), waiting (deliveries still waiting),
   *     items: [ { id, runSec, coins, berries, rp } ] }
   */
  function claimSupplies(save, now = Date.now()) {
    const out = {
      n: 0,
      paid: { coins: 0, berries: 0, rp: 0 },
      cut: false,
      waiting: 0,
      items: [],
    };
    const p = save && save.park;
    if (!p || !p.started || !save.link || !P() || !P().Economy) return out;
    const E = P().Economy,
      PAY = C().PAY,
      Q = C().QUEUE,
      Lk = save.link;
    const day = L().dayKey(now);
    if (Lk.day.d < day) Lk.day = { d: day, coins: 0, berries: 0, rp: 0 }; // a new local day (a clock set back keeps the old, tighter ledger)
    for (const d of L().pending(save, now)) {
      const want = L().payOf(d.runSec, d.bosses, d.rifts),
        pay = {};
      let any = false;
      for (const k of C().RES) {
        pay[k] = Math.min(want[k], Math.max(0, PAY.perDay[k] - Lk.day[k]));
        if (pay[k] > 0) any = true;
        if (pay[k] < want[k]) out.cut = true;
      }
      if (!any) {
        out.waiting++;
        continue;
      } // the day cap is spent: it waits for tomorrow
      for (const k of C().RES) {
        E.add(p, k, pay[k]);
        Lk.day[k] += pay[k];
        out.paid[k] += pay[k];
        Lk.tot[k] = (Lk.tot[k] || 0) + pay[k];
      }
      // Closed: out of the queue, into the claimed ids and the card's log.
      Lk.deliveries = Lk.deliveries.filter((x) => x.id !== d.id);
      Lk.claimed.push(d.id);
      Lk.log.unshift({
        id: d.id,
        at: now,
        runSec: d.runSec,
        coins: pay.coins,
        berries: pay.berries,
        rp: pay.rp,
      });
      out.items.push({
        id: d.id,
        runSec: d.runSec,
        coins: pay.coins,
        berries: pay.berries,
        rp: pay.rp,
      });
      out.n++;
    }
    if (out.n) {
      Lk.claimed = [...new Set(Lk.claimed)].sort();
      if (Lk.claimed.length > Q.claimedMax) {
        Lk.floor = [
          Lk.floor,
          Lk.claimed[Lk.claimed.length - Q.claimedMax - 1],
        ].reduce((m, x) => (x > m ? x : m), "");
        Lk.claimed = Lk.claimed.slice(-Q.claimedMax);
      }
      Lk.log = Lk.log.slice(0, Q.logMax);
    }
    return out;
  }

  /** What the "Supplies from your runs" card shows: waiting deliveries, the day ledger, the recent payments. */
  function supplyState(save, now = Date.now()) {
    const Lk = save && save.link;
    const day =
      Lk && Lk.day.d === L().dayKey(now)
        ? Lk.day
        : { coins: 0, berries: 0, rp: 0 };
    const waiting = L().pending(save, now);
    return {
      has: !!Lk,
      waiting,
      left: Object.fromEntries(
        C().RES.map((k) => [k, Math.max(0, C().PAY.perDay[k] - (day[k] || 0))]),
      ),
      day,
      log: Lk ? Lk.log : [],
      tot: Lk ? Lk.tot : L().blank().tot,
    };
  }

  // ---------------- 2. companions ----------------

  /**
   * Where a companion would live: the shown park, another park with room, the waiting list or Storage (it is never lost).
   * → { ok, kind: 'park'|'pending'|'storage', parkId?, why? }
   */
  function housePlan(p, dex) {
    const Pk = P(),
      St = Pk.Storage;
    if (p.residents.length < Pk.MAX_RESIDENTS) {
      const order = [p.sel, ...p.parks.map((x) => x.id)].filter(
        (id, i, a) => a.indexOf(id) === i,
      );
      for (const id of order)
        if (Pk.canHouse(p, dex, id).ok)
          return { ok: true, kind: "park", parkId: id };
    }
    if (p.pending.length < Pk.MAX_PENDING)
      return { ok: true, kind: "pending", parkId: p.sel };
    if (St.capacity(p).free > 0)
      return { ok: true, kind: "storage", parkId: p.sel };
    return {
      ok: false,
      why: `No room anywhere: the parks are full, ${Pk.MAX_PENDING} newcomers already wait for a home and Storage is full. Free some space first.`,
    };
  }
  const WHERE_TEXT = {
    park: "a park",
    pending: "the waiting list (no room in a park)",
    storage: "Storage (the waiting list is full)",
  };

  /** May this species be invited now? → { ok, why?, plan?, where? } (the save's reasons first, then the park's). */
  function canInvite(save, dex) {
    const c = L().companionCheck(save, dex);
    if (!c.ok) return c;
    const p = save.park;
    if (!p || !p.started)
      return { ok: false, why: "The park has not started yet." };
    if (!P().Species.has(dex))
      return { ok: false, why: "The park does not know this species yet." };
    const plan = housePlan(p, dex);
    if (!plan.ok) return plan;
    const where =
      plan.kind === "park"
        ? (P().parkOf(p, plan.parkId) || { name: "a park" }).name
        : WHERE_TEXT[plan.kind];
    return { ok: true, plan, where };
  }

  /**
   * Every species owned in Survivor that is NOT invited yet, with whether it can be invited now and why not: the list of the
   * Invite flow. → [ { dex, ok, why?, where?, shiny } ] in Pokédex order.
   */
  function inviteList(save) {
    const out = [];
    for (const d of Object.keys(save.owned || {})
      .map(Number)
      .sort((a, b) => a - b)) {
      if (!G.DEX_BY[d] || (save.link && save.link.companions[d])) continue;
      out.push(
        Object.assign(
          { dex: d, shiny: L().shinyOwned(save, d) },
          canInvite(save, d),
        ),
      );
    }
    return out;
  }

  /**
   * Invites a species as a companion: a COPY (save.owned is never touched), housed like a newcomer. Nothing is paid: no reputation,
   * no research (the Pokédex steps of the species are marked done without a payout, `credit`), no coins. The record in
   * link.companions is permanent, so the same species can never be invited twice. `o.seed` is for tests.
   * → { ok, why?, kind, where, name, id }
   */
  function invite(save, dex, o = {}) {
    dex = +dex;
    const c = canInvite(save, dex);
    if (!c.ok) return c;
    const Pk = P(),
      p = save.park,
      now = o.now || Date.now();
    const seed = o.seed || Pk.newSeed();
    const w = {
      dex,
      lvl: L().companionLevel(dex),
      seed,
      from: "survivor",
      park: c.plan.parkId,
      shiny: L().shinyOwned(save, dex),
    };
    let id;
    if (c.plan.kind === "park") {
      const r = Pk.addResident(p, dex, {
        seed,
        lvl: w.lvl,
        friend: C().COMPANION.friend,
        from: "survivor",
        park: w.park,
        shiny: w.shiny,
        noRep: true,
      });
      id = r.id;
    } else if (c.plan.kind === "pending") {
      id = p.nextId++;
      const entry = { id, dex, lvl: w.lvl, seed, from: "survivor", park: w.park };
      if (w.shiny) entry.shiny = true;
      p.pending.push(entry);
    } else {
      id = Pk.Storage.putNewcomer(p, w, now).id;
    }
    // Owned in the Pokédex (the entry opens), but the first-time research of the species is NOT paid: nothing was discovered here.
    Pk.Dex.own(p, dex, now, Pk.DexConfig.WHERE_PARK);
    for (const step of ["seen", "caught"])
      if (!p.dex[dex].ms.includes(step)) p.dex[dex].ms.push(step);
    const Lk = L().ensure(save);
    Lk.companions[dex] = { at: now };
    Lk.tot.companions = (Lk.tot.companions || 0) + 1;
    return {
      ok: true,
      kind: c.plan.kind,
      where: c.where,
      name: Pk.Species.name(dex),
      id,
      shiny: w.shiny,
    };
  }

  // ---------------- 4. partners ----------------

  /** Unlocks the Survivor partners that are ready (link.js). → [dex, ...] unlocked now; the caller commits and announces them. */
  const unlockPartners = (save, now) => L().unlockPartners(save, now);

  // ---------------- 5. shared shinies ----------------

  /** Does Survivor own the shiny of this species? (The park shows its Pokédex entry with the star, and a companion with the shiny sheets.) */
  const shinyOf = (save, dex) => L().shinyOwned(save, dex);

  return {
    claimSupplies,
    supplyState,
    housePlan,
    canInvite,
    inviteList,
    invite,
    unlockPartners,
    shinyOf,
  };
})();
