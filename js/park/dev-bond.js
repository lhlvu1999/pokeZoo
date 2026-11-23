/* ============ dev-bond.js — Pokemon Park DEV MODE: the Bond lab (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js): inside the `dev:begin` / `dev:end` block of dev-park.html, stripped by tools/build_park.js, and a
 * no-op without `?dev`. It adds G.ParkDev.bond, which the Tools tab of the DEV popup shows (js/ui/park-dev-ui.js, "Bond lab"). Everything works
 * on the SANDBOX park and calls the same rules as the game (js/park/partner.js, talk.js, dialogue.js); nothing here has a rule of its own.
 *
 *   state()                       the partner, the switch, the moments waiting and every resident with its personality, friendship, tier, seen bits and memories
 *   choose(id) / clear()          the partner, through the rule (the same refusals as the profile button)
 *   setFriend(id, v)              the friendship of a resident (the commit writes the tiers it reached: history, memory, moment)
 *   setTier(id, tier)             the lowest friendship of a tier (tier 0: 20)
 *   resetBond(id)                 forgets the tiers it reached (its bit, memories and tier history lines; friendship is held under the first tier) so a moment can come again
 *   queueMoment(id, tier)         puts a moment in the queue (the page plays it when nothing blocks)       momentScript(id, tier)  its text
 *   lines(pers, tier, event)      every line of a cell as a text list (the tone group the tier speaks in, and the flavour pools)
 *   say(pers, tier, event, n)     the line the choice would give for (a resident of that personality, tier, event, counter n)
 *   check()                       the self-check of the tables (Dialogue.check): errors, counts per cell
 *   simulate(n, pers, tier, ev)   n selections in a row with the memory in use: how many different lines, any immediate repeat
 *   selfCheck()                   the tables are valid and EVERY (personality, tier, event) cell gives variety and no immediate repeat in 1000 selections
 */
(() => {
  if (!window.G || !G.ParkDev || !G.Park.Partner) return;
  const D = G.ParkDev,
    P = G.Park,
    Pt = P.Partner,
    Dl = P.Dialogue,
    C = P.DialogueConfig,
    B = P.BondConfig,
    Tk = P.Talk;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const park = () => D.sandbox.park;
  const done = (p) => D.sandbox.done(p);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));
  const find = (id) => P.find(park(), +id) || (park().box || []).find((r) => r.id === +id) || null;
  /** A made-up resident for the line tables: the choice only reads its id, species, personality and friendship. */
  const dummy = (pers, tier, dex = 25) => ({ id: 1000 + (C.PERSONALITIES.indexOf(pers) + 1) * 10 + tier, dex, pers, friend: B.TIERS[tier].at, nick: "" });

  const bond = {
    state() {
      const p = park();
      return {
        partner: p.partner,
        moments: Pt.momentsOn(p),
        waiting: Tk.momentsWaiting(),
        residents: [...p.residents, ...(p.box || [])].map((r) => ({
          id: r.id,
          name: P.nameOf(r),
          dex: r.dex,
          pers: r.pers,
          friend: Math.floor(r.friend),
          tier: Pt.tierOf(r.friend),
          seen: Pt.seenOf(r),
          memories: (r.memories || []).map((m) => m.tier),
          stored: !p.residents.includes(r),
          partner: p.partner === r.id,
        })),
      };
    },
    choose(id) {
      const r = Pt.choose(park(), +id);
      if (r.ok) done(park());
      return r;
    },
    clear() {
      Pt.clear(park());
      done(park());
      return ok();
    },
    setFriend(id, v) {
      const r = find(id);
      if (!r) return fail("Unknown Pokémon.");
      r.friend = clamp(v, 0, 100);
      done(park());
      return ok({ friend: r.friend, tier: Pt.tierOf(r.friend) });
    },
    setTier(id, tier) {
      tier = clamp(tier, 0, B.MAX_TIER) | 0;
      return bond.setFriend(id, tier ? B.TIERS[tier].at : 20);
    },
    resetBond(id) {
      const r = find(id);
      if (!r) return fail("Unknown Pokémon.");
      delete r.bond;
      delete r.memories;
      delete r.mem;
      r.hist = (r.hist || []).filter((h) => h.k !== "tier");
      r.friend = Math.min(r.friend, B.TIERS[1].at - 1); // below the first tier, or the commit would write it down again at once
      done(park());
      return ok();
    },
    queueMoment(id, tier) {
      const r = find(id);
      if (!r) return fail("Unknown Pokémon.");
      if (!Dl.moment(r, tier)) return fail("There is no moment for that tier.");
      Tk.queueMoment(r.id, +tier);
      return ok({ waiting: Tk.momentsWaiting() });
    },
    momentScript(id, tier) {
      const r = find(id);
      return r ? Dl.moment(r, +tier) : null;
    },
    lines(pers, tier, event) {
      tier = clamp(tier, 0, B.MAX_TIER) | 0;
      if (!C.EVENTS[event] || !C.VOICES[pers]) return { ok: false, why: "Unknown personality or event.", lines: [] };
      const group = Dl.groupFor(event, tier);
      const out = [{ group, kind: "voice", text: Dl.cellOf(pers, event, group) }];
      if (["tap", "greet"].includes(event)) out.push({ group, kind: "about the partner", text: C.ABOUT_PARTNER[pers].slice() });
      if (event === "weather") for (const k of Object.keys(C.WEATHER)) out.push({ group, kind: "weather: " + k, text: C.WEATHER[k].slice() });
      return { ok: true, event, tier, group, ph: C.EVENTS[event].ph, who: C.EVENTS[event].who, lines: out };
    },
    say(pers, tier, event, n = 0) {
      tier = clamp(tier, 0, B.MAX_TIER) | 0;
      const l = Dl.line(dummy(pers, tier), event, { tier, counter: +n || 0, day: 1, partner: { id: 7, dex: 4, nick: "Ember" }, kind: "rain", vars: { park: "Meadow Park", item: "berry", n: 3 } });
      return l ? ok({ line: l }) : fail("No line.");
    },
    check() {
      return Dl.check();
    },
    simulate(n = 1000, pers = "Calm", tier = 1, event = "tap") {
      const s = Dl.simulate(dummy(pers, tier), event, clamp(n, 1, 20000), { tier, partner: { id: 7, dex: 4, nick: "Ember" }, kind: "rain", vars: { park: "Meadow Park", item: "berry", n: 3 } });
      return { personality: pers, tier, event, n: s.n, distinct: s.distinct, immediateRepeats: s.immediateRepeats };
    },
    selfCheck() {
      const chk = Dl.check(),
        problems = chk.errors.slice();
      let cells = 0;
      for (const pers of C.PERSONALITIES)
        for (let tier = 0; tier <= B.MAX_TIER; tier++)
          for (const event of Object.keys(C.EVENTS)) {
            const s = bond.simulate(1000, pers, tier, event);
            cells++;
            if (s.immediateRepeats) problems.push(`${pers} tier ${tier} ${event}: ${s.immediateRepeats} immediate repeats`);
            if (s.distinct < (C.EVENTS[event].common ? 3 : 2)) problems.push(`${pers} tier ${tier} ${event}: only ${s.distinct} different lines`);
          }
      return { ok: !problems.length, problems, cells, counts: chk.counts };
    },
  };

  D.bond = bond;
})();
