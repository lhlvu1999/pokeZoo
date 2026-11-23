/* ============ park-milestones-ui.js — Pokemon Park: the evolution milestones in a profile (design doc 6.3) ============
 * The screens of milestones.js (rules and numbers there and in milestones-config.js). Only the residents an evolution milestone is about get a card in their
 * profile: the Meltan's candy, the Milcery's spin, the Kubfu's towers, the Nincada's shell, the Feebas' showcase, the Bisharp's knock outs, the Inkay's night.
 * park-ui.js routes the clicks (`handles` / `act`).
 */
G.ParkMilestonesUI = (() => {
  const P = G.Park;
  const M = () => P.Milestones;
  const C = () => P.MilestonesConfig;
  let u = null;

  function init(helpers) {
    u = helpers;
  }
  const esc = (s) => u.esc(s);
  const yes = (ok) => `<span class="pk-chip ${ok ? "ok" : "no"}">${ok ? "yes" : "not yet"}</span>`;

  /** The lines and buttons of a resident's milestone card: { lines: [html], buttons: [html] }, or null for a resident none is about. */
  function parts(p, r) {
    const K = C();
    const lines = [];
    const buttons = [];
    const name = esc(P.nameOf(r));
    if (r.dex === K.CANDY.species) {
      const c = M().canCandy(p, r.id);
      lines.push(`Candy hoard: <b>${c.have} of ${c.need}</b> ${r.ach.meltan_candies ? yes(true) : ""}`);
      buttons.push(`<button type="button" class="btn small ${c.ok ? "gold" : ""}" data-act="candy-share" data-id="${r.id}" ${c.ok ? "" : "disabled"}>Share candy (${K.CANDY.berries} berries)</button>`);
      if (!c.ok && !r.ach.meltan_candies) lines.push(`<span class="pk-muted" data-ms-why>${esc(c.why)}</span>`);
    }
    if (r.dex === K.SPIN.species) {
      const c = M().canSpin(p, r.id);
      lines.push(`Sweet swirl: ${yes(!!r.ach.spin_treat)}`);
      buttons.push(`<button type="button" class="btn small ${c.ok ? "gold" : ""}" data-act="spin-treat" data-id="${r.id}" ${c.ok ? "" : "disabled"}>Spin it at the Care Center</button>`);
      if (!c.ok && !r.ach.spin_treat) lines.push(`<span class="pk-muted" data-ms-why>${esc(c.why)}</span>`);
    }
    if (r.dex === 891) {
      for (const t of M().towers(r)) lines.push(`${esc(t.name)}: <b>${t.have} of ${t.need}</b> expeditions from a ${esc(P.Biomes.get(t.biome).name)} park ${t.done ? yes(true) : ""}`);
    }
    if (r.dex === K.SHELL.from) lines.push(`Room for its shell: ${yes(M().shellRoom(p, r))} <span class="pk-muted">a Shedinja joins when it evolves into Ninjask</span>`);
    if (r.dex === 349) lines.push(`Showcase: ${yes(M().showcased(p, r))} <span class="pk-muted">on show on your trainer card, in a Thriving park with a Welcome Center, happy and a friend</span>`);
    if (r.dex === K.BISHARP.dex) lines.push(`Bisharp knocked out: <b>${Math.min(K.BISHARP.need, (p.ko && p.ko[K.BISHARP.dex]) || 0)} of ${K.BISHARP.need}</b>`);
    if (K.UPSIDE.species.includes(r.dex)) lines.push(`Topsy-turvy: ${yes(!!r.ach.turn_upside_down)} <span class="pk-muted">practise at a Training Yard at night (21:00 to 05:00)</span>`);
    return lines.length ? { lines, buttons, name } : null;
  }

  /** The milestone card of a profile ("" for most residents). */
  function profileBlock(p, r) {
    const x = parts(p, r);
    if (!x) return "";
    return `<div class="pk-card" data-milestone-card><h3>Evolution milestones</h3>
      <ul class="pk-limits">${x.lines.map((l) => `<li>${l}</li>`).join("")}</ul>
      ${x.buttons.length ? `<div class="pk-actions">${x.buttons.join("")}</div>` : ""}</div>`;
  }

  const handles = (a) => a === "candy-share" || a === "spin-treat";

  function act(a, el) {
    const p = u.park();
    const id = +el.getAttribute("data-id");
    const r = P.find(p, id);
    if (a === "candy-share") {
      const c = M().candy(p, id);
      if (!c.ok) return u.toast(c.why);
      u.toast(c.earned ? `${P.nameOf(r)} finished the candy hoard.` : `${P.nameOf(r)} enjoyed the candy (${c.have} of ${c.need}).`);
      return u.changed();
    }
    const s = M().spin(p, id);
    if (!s.ok) return u.toast(s.why);
    u.toast(s.earned ? `${P.nameOf(r)} spun a sweet swirl!` : `${P.nameOf(r)} twirled.`);
    u.changed();
  }

  return { init, parts, profileBlock, handles, act };
})();
