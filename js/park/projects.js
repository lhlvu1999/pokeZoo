/* ============ projects.js — Pokemon Park: the prestige projects of rank 5 (feature program F-R5) ============
 * Pure rules, no DOM; numbers and the three projects: projects-config.js; the card: js/ui/park-projects-ui.js.
 *
 *   THE SAVE   p.projects = { v, stage: { <project id>: 0..3 } }   (park save version 23), account-wide like research and staff.
 *   OPENING    reputation rank 5 (World Sanctuary). Before it the card says what is needed and nothing can be paid.
 *   FUNDING    fund(p, id) pays the NEXT stage whole (coins and research, no discount, no refund) and moves the project one stage on. A finished
 *              stage pays half a reputation, a finished project one more. The titles of the trainer card read the stages (trainer.js facts).
 *   REPAIR     clean(p): unknown projects dropped, stages whole numbers 0..3. A save of before rank 5 holds nothing.
 *   MERGE      mergeInto(win, lose): the higher stage of every project, charged to the winner (coins and research of the stages it takes over, never
 *              below 0), like the Research Lab's levels: a merge creates no coins, and merging again charges nothing.
 */
G.Park = G.Park || {};
G.Park.Projects = (() => {
  const C = () => G.Park.ProjectsConfig;
  const E = () => G.Park.Economy;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const int = (v, a = 0, b = 1e9) => (Number.isFinite(+v) ? Math.floor(clamp(+v, a, b)) : a);
  const round2 = (v) => Math.round(v * 100) / 100;

  const blank = () => ({ v: 1, stage: {} });
  const state = (p) => {
    const s = p.projects && typeof p.projects === "object" ? p.projects : (p.projects = blank());
    if (!s.stage || typeof s.stage !== "object") s.stage = {};
    return s;
  };
  /** The stage a project is at (0..3). */
  const stageOf = (p, id) => (C().BY_ID[id] ? int(state(p).stage[id], 0, C().MAX_STAGE) : 0);
  const isOpen = (p) => E().rank(p.rep) >= C().RANK;
  /** Projects finished (stage 3) and stages built in all. */
  const doneCount = (p) => C().PROJECTS.filter((x) => stageOf(p, x.id) >= C().MAX_STAGE).length;
  const stagesBuilt = (p) => C().PROJECTS.reduce((t, x) => t + stageOf(p, x.id), 0);

  /** What the card shows: { open, why, projects: [{ id, name, title, text, stage, max, done, next: { coins, rp } | null, can, why }], done, built, total } */
  function view(p) {
    const open = isOpen(p);
    const why = open ? "" : `Prestige projects open at reputation rank ${C().RANK} (${E().rankName(C().RANK)}); you are ${E().rankOf(p.rep)}.`;
    const projects = C().PROJECTS.map((x) => {
      const stage = stageOf(p, x.id),
        next = stage < C().MAX_STAGE ? x.stages[stage] : null;
      const reasons = [];
      if (!open) reasons.push(why);
      else if (next) {
        if (p.coins < next.coins) reasons.push(`Needs ${next.coins} coins; you have ${Math.floor(p.coins)}.`);
        if (p.rp < next.rp) reasons.push(`Needs ${next.rp} research; you have ${Math.floor(p.rp)}.`);
      }
      return { id: x.id, name: x.name, title: x.title, text: x.text, stage, max: C().MAX_STAGE, done: stage >= C().MAX_STAGE, next, can: !!next && !reasons.length, why: reasons[0] || (next ? "" : "Finished.") };
    });
    return { open, why, projects, done: doneCount(p), built: stagesBuilt(p), total: C().PROJECTS.length * C().MAX_STAGE };
  }

  /** Pays the next stage of a project. → { ok, why?, stage, finished, reward } */
  function fund(p, id) {
    const x = C().BY_ID[id];
    if (!x) return { ok: false, why: "That project does not exist." };
    const v = view(p).projects.find((q) => q.id === id);
    if (v.done) return { ok: false, why: `${x.name} is finished.` };
    if (!v.can) return { ok: false, why: v.why };
    const cost = v.next;
    E().add(p, "coins", -cost.coins);
    E().add(p, "rp", -cost.rp);
    const stage = v.stage + 1;
    state(p).stage[id] = stage;
    const finished = stage >= C().MAX_STAGE;
    const rep = C().REWARD.stage.rep + (finished ? C().REWARD.done.rep : 0);
    E().add(p, "rep", rep);
    return { ok: true, stage, finished, cost, reward: { rep }, project: x };
  }

  /** Repairs p.projects in place: unknown projects dropped, stages whole numbers 0..3. */
  function clean(p) {
    const src = p.projects && typeof p.projects === "object" && p.projects.stage && typeof p.projects.stage === "object" ? p.projects.stage : {};
    const stage = {};
    for (const x of C().PROJECTS) {
      const n = int(src[x.id], 0, C().MAX_STAGE);
      if (n > 0) stage[x.id] = n;
    }
    p.projects = { v: 1, stage };
    return p.projects;
  }

  /** The park section is merged whole by its revision (db.js): the higher stage of every project, charged to the winner. */
  function mergeInto(win, lose) {
    if (!lose || !lose.projects || typeof lose.projects !== "object" || !lose.projects.stage) return;
    const w = state(win);
    let coins = 0,
      rp = 0;
    for (const x of C().PROJECTS) {
      const a = int(w.stage[x.id], 0, C().MAX_STAGE),
        b = int(lose.projects.stage[x.id], 0, C().MAX_STAGE);
      if (b <= a) continue;
      for (let s = a; s < b; s++) {
        coins += x.stages[s].coins;
        rp += x.stages[s].rp;
      }
      w.stage[x.id] = b;
    }
    if (coins || rp) {
      win.coins = Math.max(0, round2(Number(win.coins) - coins));
      win.rp = Math.max(0, round2(Number(win.rp) - rp));
    }
  }

  return { isOpen, stageOf, doneCount, stagesBuilt, view, fund, clean, mergeInto, blank };
})();
