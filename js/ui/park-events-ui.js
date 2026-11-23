/* Staff, seasons and conservation spotlights (design doc 8.3 and 14.1). Draws staff.js and seasons.js; park-ui.js routes clicks. */
G.ParkEventsUI = (() => {
  const P = G.Park;
  const St = () => P.Staff;
  const Se = () => P.Seasons;
  const E = () => P.Economy;
  let u = null;

  function init(helpers) {
    u = helpers;
  }

  const esc = (s) => u.esc(s);
  const chip = (ok, text) => `<span class="pk-chip ${ok ? "ok" : "no"}">${esc(text)}</span>`;

  function staffCard(p) {
    if (!St()) return "";
    const list = St().list(p);
    const upkeep = St().upkeepOf(p);
    const rows = list
      .map(
        (s) => `<li class="pk-staff-row" data-staff="${s.id}" data-hired="${s.hired ? 1 : 0}">
        <b>${esc(s.name)}</b> <span class="pk-muted">rank ${s.rank} · ${esc(s.upkeep)} coin/day upkeep</span>
        <p class="pk-muted">${esc(s.short)}</p>
        ${
          s.hired
            ? chip(true, "On the team")
            : s.canHire
              ? `<button type="button" class="btn small" data-act="staff-hire" data-id="${s.id}">Hire · ${s.cost} coins</button>`
              : `<span class="pk-muted">${esc(s.why)}</span>`
        }</li>`,
      )
      .join("");
    return `<div class="pk-card" id="pk-staff-card"><h3>Specialist staff</h3>
      <p class="pk-muted">Reputation rank unlocks people who help the whole sanctuary. Hiring is permanent; upkeep is paid from shared coins each park day.</p>
      <ul class="pk-list">${rows}</ul>
      ${upkeep > 0 ? `<p class="pk-muted">Team upkeep: ${upkeep} coins per park day.</p>` : ""}</div>`;
  }

  function seasonCard(p, now = Date.now()) {
    if (!Se()) return "";
    const v = Se().spotlightView(p, now);
    const migrants = Se().migrantsOf(p.parks[0] ? p.parks[0].biome : "meadow", now)
      .slice(0, 6)
      .map((d) => P.Species.name(d))
      .join(", ");
    const spot = v.spotlight;
    const prog =
      spot && !v.claimed
        ? `<div class="pk-req-prog"><div class="pk-req-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${v.need}" aria-valuenow="${v.prog}"><i style="width:${Math.round((v.prog / Math.max(1, v.need)) * 100)}%"></i></div>
        <b>${v.prog} of ${v.need}</b></div>`
        : "";
    const claim =
      spot && v.done && !v.claimed
        ? `<button type="button" class="btn small" data-act="season-claim">Claim spotlight reward</button>`
        : spot && v.claimed
          ? chip(true, "Spotlight claimed")
          : "";
    return `<div class="pk-card" id="pk-season-card"><h3>${esc(v.season.name)}</h3>
      <p class="pk-muted">${esc(v.season.detail)} Migrants are easier to meet on expeditions this month (not exclusive).</p>
      ${migrants ? `<p class="pk-muted">Examples in your first park's biome: ${esc(migrants)}…</p>` : ""}
      ${
        spot
          ? `<h4>${esc(spot.title)}</h4><p class="pk-muted">${esc(spot.text)}</p>${prog}${claim}
        <p class="pk-muted">Reward: ${spot.reward.coins} coins, ${spot.reward.rp} research${spot.reward.rep ? ", +" + spot.reward.rep + " reputation" : ""}. Claiming gives migrants lasting catch-up clues.</p>`
          : ""
      }</div>`;
  }

  function accountSection(p) {
    return staffCard(p) + seasonCard(p);
  }

  function handles(act) {
    return act === "staff-hire" || act === "season-claim";
  }

  function act(a, el, ctx) {
    const p = ctx.p;
    if (a === "staff-hire") {
      const id = el.getAttribute("data-id");
      const r = St().hire(p, id);
      if (!r.ok) {
        u.toast(r.why, "warn");
        return;
      }
      u.toast(`${r.staff.name} joined the team.`, "ok");
      u.changed();
      return;
    }
    if (a === "season-claim") {
      const r = Se().claim(p);
      if (!r.ok) {
        u.toast(r.why, "warn");
        return;
      }
      u.toast("Conservation spotlight complete.", "ok");
      u.changed();
    }
  }

  return { init, accountSection, staffCard, seasonCard, handles, act };
})();