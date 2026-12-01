/* ============ guide.js — Pokemon Park: "Next up", the few things worth doing now (design doc 10.4, first hour) ============
 * Pure rules, no DOM and no numbers of the economy: it only READS the state of the park and the shared save and says what to do next, so the
 * Park popup (js/ui/park-ui.js nextUpCard) never shows a goal that is already done and never nags. Every line goes away by itself when the state it
 * checks changes (an expedition launched, a request claimed, a node bought, a card named...). The only thing saved is the player's own choice to
 * hide the tips: `p.flags.hints_off` (the flags of the park save are free-form `[a-z_]{1,24}` keys, so no version change).
 *
 *   hints(p, o) -> [ { id, text, go?, label?, href? } ]   at most MAX, the most useful first
 *     o.save      the shared save document (G.DB.save): the Survivor link lives in it (`save.link`, js/link/link.js)
 *     o.survivor  the page of PokéSurvivor ('' when unknown): without it the "play a run" line has nowhere to send the player
 *   `go` is the popup that deals with the line (the Park popup's `goto`), `href` the page of the game for the one line that leaves the park.
 */
G.Park = G.Park || {};
G.Park.Guide = (() => {
  const MAX = 3;
  const P = () => G.Park;
  const plural = (n, one, many) => (n === 1 ? one : many);

  /** The cheapest tier-1 node of the research tree (the first one worth saving for). */
  const firstNodePrice = () => Math.min(...P().ResearchConfig.NODES.filter((n) => n.tier === 1).map((n) => n.price.rp));

  /** Hints of the Survivor link (a signed-in account with a link section only). */
  function linkHints(p, o) {
    const s = o.save,
      L = s && s.link;
    if (!L || !G.Link || !G.Link.Park) return [];
    const out = [];
    const waiting = G.Link.Park.supplyState(s).waiting.length;
    if (waiting)
      out.push({
        id: "supplies",
        text: `${waiting} PokéSurvivor ${plural(waiting, "run is", "runs are")} waiting to send supplies here.`,
        go: "supplies",
        label: "Supplies",
      });
    else if (!L.tot.runs && o.survivor)
      out.push({
        id: "runs",
        text: "Finish a PokéSurvivor run of 2 minutes or more while signed in: its berries, coins and a little research arrive here by themselves.",
        href: o.survivor,
        label: "Open PokéSurvivor",
      });
    const invitable = G.Link.Park.inviteList(s).filter((r) => r.ok).length;
    if (invitable && !Object.keys(L.companions || {}).length)
      out.push({
        id: "companion",
        text: `${invitable === 1 ? "A Pokémon" : invitable + " Pokémon"} from your PokéSurvivor collection can move in as ${plural(invitable, "a companion", "companions")} (once per species).`,
        go: "invite",
        push: true,
        label: "Invite companion",
      });
    return out;
  }

  /**
   * The step-through of the FIRST research buy (design 11.4): four steps, each ticked from the state, shown on top of the Research popup until a
   * first node is bought. → { on, steps: [{ id, text, done }], current }
   */
  function firstUpgrade(p) {
    const Rs = P().Research,
      E = P().Economy,
      RC = P().ResearchConfig;
    if (!p || !Rs || (p.flags && p.flags.hints_off)) return { on: false, steps: [], current: "" };
    const s = Rs.summary(p);
    if (s.done > 0) return { on: false, steps: [], current: "" };
    const price = firstNodePrice(),
      at = E.RANKS[RC.LAB.rank - 1][0];
    const steps = [
      { id: "rank", done: E.rank(p.rep) >= RC.LAB.rank, text: `Reach reputation rank ${RC.LAB.rank}, ${E.rankName(RC.LAB.rank)} (${Math.floor(p.rep)}/${at}): catches, new residents and finished walks all count.` },
      { id: "lab", done: !!s.lab.level, text: `Build a Research Lab (${RC.LAB.cost} coins, one land slot) in Land and buildings.` },
      { id: "rp", done: p.rp >= price, text: `Collect ${price} research for the first upgrade (${Math.floor(p.rp)}/${price}): every Pokémon you win pays 5.` },
      { id: "buy", done: false, text: "Pick a tier 1 node below, read its effect in the confirm step, and press Research it. It is permanent." },
    ];
    return { on: true, steps, current: (steps.find((x) => !x.done) || {}).id || "" };
  }

  /** The next things to do, in the order a first hour needs them. */
  function hints(p, o = {}) {
    if (!p || !p.flags || p.flags.hints_off) return [];
    const out = [];
    const R = P().Requests,
      Rs = P().Research,
      E = P().Economy;
    // 1. the first expedition
    if (!p.flags.first_expedition && !p.expedition)
      out.push({
        id: "expedition",
        text: p.team.length === 3 ? "Launch your first expedition: your team of three is ready, press Start." : "Launch your first expedition: pick three residents for the team and press Start.",
        go: "expedition",
        label: "Expedition",
      });
    // 2. the inherited Welcome Center: the first visitor request
    if (R && !(p.stats && p.stats.requests > 0) && p.parks.some((pk) => R.hasWelcome(pk))) {
      const ready = R.readyTotal(p);
      out.push({
        id: "request",
        text: ready ? `${ready === 1 ? "A visitor request is" : ready + " visitor requests are"} ready: claim the reward at the Welcome Center.` : "Visitors leave requests at your Welcome Center: finish one for coins, research and reputation.",
        go: "requests",
        label: "Visitor board",
      });
    }
    // 3. a park goal or an event that is done: one tap claims it (the card of the Park popup lists them all)
    if (P().Goals) {
      const g = P().Goals.firstReady(p);
      if (g) {
        const n = P().Goals.readyCount(p);
        out.push({ id: "goals", text: n > 1 ? `${n} park goals are ready to claim.` : `A park goal is ready to claim: ${g.title || g.text}`, act: "goal-claim", arg: `${g.scope}:${g.id}`, label: "Claim" });
      }
    }
    // 4. the Survivor loop (supplies waiting, the first run, the first companion)
    out.push(...linkHints(p, o));
    // 4. research: a node that can be bought now, or the Lab that opens the tree once there is research to spend
    if (Rs) {
      const now = Rs.summary(p);
      if (!now.done && !now.lab.level && p.flags.first_expedition && E.rank(p.rep) < P().ResearchConfig.LAB.rank && p.rp >= 5)
        out.push({
          id: "research_intro",
          text: `You have ${Math.floor(p.rp)} research. It is spent in the Research Lab (rank ${P().ResearchConfig.LAB.rank}): the Research popup shows the steps to your first upgrade.`,
          go: "research",
          label: "Research",
        });
      if (now.buyable)
        out.push({ id: "research", text: `You can buy ${now.buyable === 1 ? "a research upgrade" : now.buyable + " research upgrades"} now.`, go: "research", label: "Research" });
      else if (!now.lab.level && E.rank(p.rep) >= P().ResearchConfig.LAB.rank && p.rp >= firstNodePrice())
        out.push({
          id: "lab",
          text: `You have ${Math.floor(p.rp)} research to spend: build a Research Lab (${P().ResearchConfig.LAB.cost} coins, one land slot) to open the tree.`,
          go: "land",
          label: "Land and buildings",
        });
    }
    // 4b. the prestige projects open at rank 5 (World Sanctuary): one line until the first stage is built
    if (P().Projects && P().Projects.isOpen(p) && !P().Projects.stagesBuilt(p))
      out.push({ id: "projects", text: "World Sanctuary: the world projects are open, long works for coins and research that end in a title (Account popup).", go: "status", label: "Account" });
    // 5. the trainer card, once the first expedition is done (or the park reached the second rank): there is something to show on it
    if (p.residents.length >= 3 && (p.flags.first_expedition || E.rank(p.rep) >= 2) && !(p.trainer && p.trainer.name))
      out.push({ id: "trainer", text: "Make your trainer card: a name, a motto and up to three Pokémon on show, to share as a code.", go: "trainer", label: "Trainer card" });
    return out.slice(0, MAX);
  }

  return { MAX, hints, firstUpgrade };
})();
