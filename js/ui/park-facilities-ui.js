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

  /** What a tier of role mastery gives, in words (cooldowns of the walk, the output of the park job). */
  function masteryGives(tier) {
    const M = C().MASTERY;
    return `ability cooldowns ${Math.round((1 - M.cdMul[tier - 1]) * 100)}% shorter on a walk, park job +${Math.round((M.jobMul[tier - 1] - 1) * 100)}%`;
  }
  /** The mastery line of a profile: the tier it holds as its role and what it gives, or how far the first (next) tier is. */
  function masteryLine(r) {
    const m = F().masteryOf(r);
    const role = esc(r.role || "");
    const now = m.tier ? `<b>${esc(m.name)} ${role}</b> (${m.count} sessions): ${masteryGives(m.tier)}.` : `No mastery as a ${role} yet (${m.count} sessions).`;
    const next = m.next ? ` ${m.left} more ${m.left === 1 ? "session" : "sessions"} as a ${role} to ${esc(m.next.name)}.` : " The top tier.";
    return `<p class="pk-muted" data-mastery data-tier="${m.tier}">${now}${next}</p>`;
  }

  /** The Land card of a park with a Yard: its level, what it hosts, and the upgrade (coins, research and a rank), like the Research Lab. */
  function landCard(p, pk) {
    const lv = F().yardLevel(pk);
    if (!lv) return "";
    const Y = C().YARD,
      row = F().yardRow(pk),
      up = F().upgradeInfo(p, pk);
    const now = `<li><b>Now</b> level ${lv}: ${row.perDay} sessions a day, ${row.xp} experience (${row.xpLate} from level ${Y.xpLate.from}), upkeep ${row.upkeep} coin${row.upkeep === 1 ? "" : "s"} a day.</li>`;
    if (up.atMax) return `<div class="pk-card" data-yard-upgrade><h3>${esc(Y.name)} <span class="pk-muted">level ${lv}/${Y.MAX_LEVEL}</span></h3><ul class="pk-limits">${now}</ul><p class="pk-muted">${esc(up.why)}</p></div>`;
    const nx = up.row;
    const chip = (ok, text) => `<span class="pk-chip ${ok ? "ok" : "no"}">${esc(text)}: ${ok ? "met" : "not yet"}</span>`;
    return `<div class="pk-card" data-yard-upgrade><h3>Upgrade the ${esc(Y.name)} <span class="pk-muted">${esc(pk.name)} · level ${lv}/${Y.MAX_LEVEL}</span></h3>
      <ul class="pk-limits">${now}<li><b>Level ${up.next}</b> ${nx.perDay} sessions a day, ${nx.xp} experience, upkeep ${nx.upkeep} coins a day.</li></ul>
      <div class="pk-size-steps">${chip(p.coins >= up.cost.coins, `${up.cost.coins} coins`)}${chip(p.rp >= up.cost.rp, `${up.cost.rp} research`)}${chip(P.Economy.rank(p.rep) >= up.rank, `Rank ${up.rank}, ${P.Economy.rankName(up.rank)}`)}</div>
      <div class="pk-actions"><button type="button" class="btn ${up.ok ? "gold" : ""}" data-act="yard-upgrade" data-arg="${pk.id}" ${up.ok ? "" : `disabled title="${esc(up.why)}"`}>Upgrade to level ${up.next}</button></div></div>`;
  }

  /** The Yard block of a profile: for a resident of a park that has the Training Yard (nothing for the others). */
  function profileBlock(p, r) {
    const pk = P.parkOf(p, r.park);
    const Y = C().YARD;
    if (!F().has(pk, Y.id)) return "";
    const c = F().canPractice(p, r.id);
    const perDay = F().perDayOf(pk),
      used = perDay - F().sessionsLeft(pk);
    const role = String(r.role || "").toLowerCase().replace(/[^a-z_]/g, "");
    const total = (r.cnt && r.cnt[Y.count]) || 0;
    const asRole = (r.cnt && r.cnt["practice:" + role]) || 0;
    return `<div class="pk-card" data-yard-card>
      <h3>${esc(Y.name)} <span class="pk-muted">level ${F().yardLevel(pk)} · ${used} of ${perDay} sessions today</span></h3>
      <p class="pk-muted">${Y.stamina} stamina for ${c.xp} experience and ${Y.friend} friendship. Each resident practises once a day and the Yard hosts ${perDay} sessions a day.</p>
      ${masteryLine(r)}
      <p class="pk-muted" data-yard-record>${total ? `Practised <b>${total}</b> time${total === 1 ? "" : "s"}${asRole ? `, ${asRole} as a ${esc(r.role)}` : ""}.` : "Has not practised yet."}</p>
      <div class="pk-actions"><button type="button" class="btn small ${c.ok ? "gold" : ""}" data-act="yard-practice" data-id="${r.id}" ${c.ok ? "" : "disabled"}>Practise</button></div>
      ${c.ok ? "" : `<p class="pk-muted" data-yard-why>${esc(c.why)}</p>`}</div>`;
  }

  /** A line under a finished building in the Land card, where the building has something to say about today (else ""). */
  function landNote(p, pk, id) {
    if (id === C().YARD.id) return ` Level ${F().yardLevel(pk)}. Sessions today: ${F().perDayOf(pk) - F().sessionsLeft(pk)} of ${F().perDayOf(pk)}.`;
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

  const handles = (a) => a === "yard-practice" || a === "yard-upgrade";

  function act(a, el) {
    const p = u.park();
    if (a === "yard-upgrade") {
      const pk = P.parkOf(p, el.getAttribute("data-arg"));
      if (!pk) return;
      const r = F().upgrade(p, pk);
      if (!r.ok) return u.toast(r.why);
      u.toast(`The ${C().YARD.name} in ${pk.name} is now level ${r.next}: ${r.row.perDay} sessions a day.`, 4000);
      return u.changed();
    }
    if (a !== "yard-practice") return;
    const id = +el.getAttribute("data-id");
    const r = F().practice(p, id);
    if (!r.ok) return u.toast(r.why);
    const who = P.nameOf(P.find(p, id));
    u.toast(`${who} practised: +${r.xp} experience${r.up ? `, level ${P.find(p, id).lvl}` : ""}${r.gain ? `, friendship +${r.gain}` : ""}${r.upside ? ". The world turned upside down" : ""}.`);
    u.changed();
  }

  return { init, profileBlock, landCard, landNote, workshopCard, officeNote, masteryLine, handles, act };
})();
