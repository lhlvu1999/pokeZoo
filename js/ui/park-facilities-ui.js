/* ============ park-facilities-ui.js — Pokemon Park: the Training Yard, Workshop, Conservation Office and Trade Station (design doc 3.3, 6.1) ============
 * The screens of facilities.js (the rules and every number are there and in facilities-config.js). The four buildings are built from the Land card like
 * the others; what they add to the screens is small: the Training Yard's practice block in a resident's profile, a note under each of the four in the
 * Land card, and a card in the Workshop popup. park-ui.js routes the click (`handles` / `act`).
 */
G.ParkFacilitiesUI = (() => {
  const P = G.Park;
  const F = () => P.Facilities;
  const C = () => P.FacilitiesConfig;
  let u = null;

  function init(helpers) {
    u = helpers;
  }
  const esc = (s) => u.esc(s);
  const pct = (n) => Math.round(n * 100);

  /** The Yard block of a profile: for a resident of a park that has the Training Yard (nothing for the others). */
  function profileBlock(p, r) {
    const pk = P.parkOf(p, r.park);
    const Y = C().YARD;
    if (!F().has(pk, Y.id)) return "";
    const c = F().canPractice(p, r.id);
    const used = Y.perDay - F().sessionsLeft(pk);
    const role = String(r.role || "").toLowerCase().replace(/[^a-z_]/g, "");
    const total = (r.cnt && r.cnt[Y.count]) || 0;
    const asRole = (r.cnt && r.cnt["practice:" + role]) || 0;
    return `<div class="pk-card" data-yard-card>
      <h3>${esc(Y.name)} <span class="pk-muted">${used} of ${Y.perDay} sessions today</span></h3>
      <p class="pk-muted">${Y.stamina} stamina for ${c.xp} experience and ${Y.friend} friendship. Each resident practises once a day and the Yard hosts ${Y.perDay} sessions a day.</p>
      <p class="pk-muted" data-yard-record>${total ? `Practised <b>${total}</b> time${total === 1 ? "" : "s"}${asRole ? `, ${asRole} as a ${esc(r.role)}` : ""}.` : "Has not practised yet."}</p>
      <div class="pk-actions"><button type="button" class="btn small ${c.ok ? "gold" : ""}" data-act="yard-practice" data-id="${r.id}" ${c.ok ? "" : "disabled"}>Practise</button></div>
      ${c.ok ? "" : `<p class="pk-muted" data-yard-why>${esc(c.why)}</p>`}</div>`;
  }

  /** A line under a finished building in the Land card, where the building has something to say about today (else ""). */
  function landNote(p, pk, id) {
    if (id === C().YARD.id) return ` Sessions today: ${C().YARD.perDay - F().sessionsLeft(pk)} of ${C().YARD.perDay}.`;
    if (id === C().STATION.id && !pk.buildings.includes("welcome")) return " It has no board to help until this park has a Welcome Center.";
    if (id === C().WORKSHOP.id && F().anywhere(p, id)) return " Active.";
    return "";
  }

  /** The card of the Workshop popup about the building: what it saves, or how to get it. */
  function workshopCard(p) {
    const W = C().WORKSHOP;
    const rate = F().workshopRate(p);
    return `<div class="pk-card" data-workshop-building><h3>${esc(W.name)} building</h3>
      <p class="pk-muted">${
        rate
          ? `You have one: every craft here costs ${pct(rate)}% less in coins and berries (research is not discounted).`
          : `Build a ${esc(W.name)} in any park (rank ${W.rank}, ${W.cost} coins, one land slot) and every craft here costs ${pct(W.discount)}% less in coins and berries. The Workshop popup works without it.`
      }</p></div>`;
  }

  /** A line for the Conservation Office in the release dialogs and the park card (what it changes today). */
  function officeNote(p) {
    const m = F().releaseMods(p);
    return m.rpMul > 1 ? `Conservation Office: +${pct(m.rpMul - 1)}% research a release, daily limit +${pct(m.capMul - 1)}%.` : "";
  }

  const handles = (a) => a === "yard-practice";

  function act(a, el) {
    const p = u.park();
    if (a !== "yard-practice") return;
    const id = +el.getAttribute("data-id");
    const r = F().practice(p, id);
    if (!r.ok) return u.toast(r.why);
    const who = P.nameOf(P.find(p, id));
    u.toast(`${who} practised: +${r.xp} experience${r.up ? `, level ${P.find(p, id).lvl}` : ""}${r.gain ? `, friendship +${r.gain}` : ""}${r.upside ? ". The world turned upside down" : ""}.`);
    u.changed();
  }

  return { init, profileBlock, landNote, workshopCard, officeNote, handles, act };
})();
