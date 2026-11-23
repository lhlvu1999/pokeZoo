/* ============ dev-link.js — Pokemon Park DEV MODE: the Survivor link lab (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js): inside the `dev:begin` / `dev:end` block of dev-park.html, stripped by tools/build_park.js.
 *
 * The sandbox simulates the Survivor side of the link with a FAKE SURVIVOR SAVE (dev.js: freshSurvivor, kept in the sandbox meta and
 * readable on `sandbox.save` as owned / shiny / partner / tickets / stats / link). These actions edit it and call the SAME rules as the two
 * games (js/link/link.js, link-park.js): nothing here has a rule of its own. Exposed as G.ParkDev.link.
 */
(() => {
  if (!window.G || !G.ParkDev || !G.Link) return;
  const D = G.ParkDev,
    P = G.Park,
    L = G.Link,
    LP = () => G.Link.Park;
  const sbx = D.sandbox;
  const sv = () => sbx.save;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const park = () => sbx.park;
  /** Stores the sandbox and redraws (the park is committed through its own rule when it changed). */
  const done = (parkChanged) => {
    if (G.ParkLinkUI) G.ParkLinkUI.recheck(); // the page claims / unlocks at once, on the redraw below
    if (parkChanged) sbx.done(park());
    else {
      sbx.persist();
      sbx.afterChange();
    }
  };

  const link = {
    /** The fake Survivor save and the link section, as the screen shows them. */
    state() {
      const s = sv(),
        now = Date.now();
      return {
        owned: Object.keys(s.owned).map(Number),
        shiny: Object.keys(s.shiny).map(Number),
        partner: s.partner,
        tickets: s.tickets.t1,
        runs: s.stats.runs,
        link: s.link,
        pending: L.pending(s, now),
        supply: LP().supplyState(s, now),
        gift: L.giftInfo(s, now),
        week: L.isoWeek(now),
        day: L.dayKey(now),
        candidates: L.partnerCandidates(s),
        partnerRoom: L.partnerRoom(s, now),
      };
    },
    /** Owns (or stops owning) a species in the fake Survivor save. */
    own(dex, on = true) {
      dex = +dex;
      if (!G.DEX_BY[dex]) return fail("Unknown species.");
      if (on)
        sv().owned[dex] = sv().owned[dex] || { at: Date.now(), from: "gacha" };
      else {
        delete sv().owned[dex];
        delete sv().shiny[dex];
        if (sv().partner === dex) sv().partner = null;
      }
      done(false);
      return ok({ owned: Object.keys(sv().owned).length });
    },
    /** Every species of the Pokédex, or a small set ('starters', 'rarity<=2'), or nothing. */
    ownSet(kind) {
      const s = sv();
      if (kind === "none") s.owned = {};
      else
        for (const d of G.DEX) {
          const pick =
            kind === "all" ||
            (kind === "starters" && d.starter) ||
            (kind === "common" && d.rarity <= 2 && !d.leg);
          if (pick)
            s.owned[d.dex] = s.owned[d.dex] || {
              at: Date.now(),
              from: "gacha",
            };
        }
      if (kind === "none") ((s.shiny = {}), (s.partner = null));
      done(false);
      return ok({ owned: Object.keys(s.owned).length });
    },
    /** A shiny owned in Survivor (it also owns the normal form): the park shows the species as shiny. */
    shiny(dex, on = true) {
      dex = +dex;
      if (!G.DEX_BY[dex]) return fail("Unknown species.");
      if (on) {
        sv().owned[dex] = sv().owned[dex] || { at: Date.now(), from: "gacha" };
        sv().shiny[dex] = { at: Date.now(), from: "gacha" };
      } else delete sv().shiny[dex];
      done(false);
      return ok();
    },
    partner(dex) {
      dex = +dex;
      if (!sv().owned[dex])
        return fail("The fake Survivor save does not own it.");
      sv().partner = dex;
      done(false);
      return ok();
    },
    /**
     * A Survivor run ends: the real recorder (link.js recordRun) writes the delivery. `counts: false` plays a run that used the test
     * shortcuts. Also counts the run in the fake stats. → the recorder's answer (+ the nominal pay)
     */
    endRun({ sec = 900, bosses = 0, rifts = 0, counts = true } = {}) {
      const r = L.recordRun(sv(), { sec, bosses, rifts, counts }, Date.now());
      if (r.ok) sv().stats.runs++;
      done(false);
      return r.ok ? ok(r) : Object.assign(fail(r.why), r);
    },
    /** What the park does when it opens (and the "Claim now" button): pays the waiting deliveries. */
    claim() {
      const c = LP().claimSupplies(sv());
      done(true);
      return ok(c);
    },
    /** The Survivor menu opens: the weekly gift is claimed (idempotent per ISO week). */
    gift() {
      const r = L.claimGift(sv(), Date.now());
      done(false);
      return r.ok
        ? ok(r)
        : fail(
            r.why === "claimed"
              ? "Already claimed this week."
              : "The park rank gives no gift yet.",
          );
    },
    /** Moves the dev clock `n` weeks ahead (the week of the gift, the day of the supplies cap and the partner week all follow). */
    jumpWeek(n = 1) {
      D.clock.shiftDays(7 * (+n || 1));
      done(false);
      return ok({ week: L.isoWeek(Date.now()) });
    },
    jumpDay(n = 1) {
      D.clock.shiftDays(+n || 1);
      done(false);
      return ok({ day: L.dayKey(Date.now()) });
    },
    /**
     * Fast-grants friendship 100 to a resident (park or Storage). `caught` also makes it count as a Pokémon caught in the park (resident
     * `from: 'expedition'`: the starting roster and companions never open a partner), `normal` clears a shiny flag.
     */
    friend100(id, { caught = true, normal = false } = {}) {
      const r = [...park().residents, ...(park().box || [])].find(
        (x) => x.id === +id,
      );
      if (!r) return fail("Unknown resident.");
      r.friend = 100;
      if (caught) r.from = "expedition";
      if (normal) delete r.shiny;
      done(true);
      return ok({ dex: r.dex });
    },
    /** The park's check for Survivor partners (it also runs on every redraw of the page): unlocks what is ready. */
    unlock() {
      const won = LP().unlockPartners(sv(), Date.now());
      done(true);
      return ok({ unlocked: won });
    },
    /** Clears the link section of the fake save (a fresh link). */
    clearLink() {
      sv().link = null;
      done(false);
      return ok();
    },
    /** The ledgers as text: what the section holds. */
    ledgers() {
      return JSON.stringify(sv().link || null, null, 1);
    },
  };
  D.link = link;
})();
