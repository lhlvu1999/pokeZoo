/* ============ park-projects-ui.js — the prestige projects card of the Account popup (feature program F-R5) ============
 * Draws js/park/projects.js: the three projects of rank 5 with their stages, what the next stage costs and a Fund button that asks twice (a stage
 * is large and is never refunded). park-ui.js routes the click (`project-fund`) and puts the card in the Account popup.
 */
G.ParkProjectsUI = (() => {
  const P = G.Park;
  const Pr = () => P.Projects;
  let u = null;
  let armed = ""; // the project whose Fund button was pressed once: the second press pays

  const init = (helpers) => {
    u = helpers;
  };
  const esc = (s) => u.esc(s);
  const money = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  /** The card of the Account popup: nothing without the rules; a short line before rank 5 (what opens it) and the three projects after. */
  function card(p) {
    if (!Pr()) return "";
    const v = Pr().view(p);
    if (!v.open) return `<div class="pk-card" data-card="projects"><h3>World projects</h3><p class="pk-muted" data-projects-locked>${esc(v.why)}</p></div>`;
    const rows = v.projects
      .map((x) => {
        const pips = Array.from({ length: x.max }, (_, i) => `<span class="pk-chip ${i < x.stage ? "ok" : "no"}">${i + 1}</span>`).join(" ");
        const act = x.done
          ? `<span class="pk-chip ok">Finished: title ${esc(x.title)}</span>`
          : `<button type="button" class="btn small ${x.can ? "gold" : ""}" data-act="project-fund" data-arg="${x.id}" ${x.can ? "" : `disabled title="${esc(x.why)}"`}>${armed === x.id ? "Press again to pay" : "Fund stage " + (x.stage + 1)} (${money(x.next.coins)} coins, ${money(x.next.rp)} research)</button>${x.can ? "" : `<p class="pk-muted" data-project-why>${esc(x.why)}</p>`}`;
        return `<li class="pk-project" data-project="${x.id}" data-stage="${x.stage}"><b>${esc(x.name)}</b> ${pips}<p class="pk-muted">${esc(x.text)}</p>${act}</li>`;
      })
      .join("");
    return `<div class="pk-card" data-card="projects"><h3>World projects <span class="pk-muted">${v.built} of ${v.total} stages</span></h3>
      <p class="pk-muted">Rank ${P.ProjectsConfig.RANK} is the end of the ranks: these long works are what is left to build. They are prestige only: a title at the end of each and half a reputation a stage, nothing gets stronger. Each stage is paid whole and is not refunded.</p>
      <ul class="pk-list">${rows}</ul></div>`;
  }

  const handles = (a) => a === "project-fund";
  function act(a, el) {
    const id = el.getAttribute("data-arg");
    if (armed !== id) {
      armed = id;
      return u.render();
    }
    armed = "";
    const r = Pr().fund(u.park(), id);
    if (!r.ok) {
      u.toast(r.why, 3500);
      return u.render();
    }
    u.toast(r.finished ? `${r.project.name} is finished: the title ${r.project.title} is yours.` : `${r.project.name}: stage ${r.stage} of ${P.ProjectsConfig.MAX_STAGE} built.`, 5000);
    u.changed();
  }

  return { init, card, handles, act };
})();
