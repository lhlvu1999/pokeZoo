/* ============ park-goals-ui.js — the park goals and calendar events card (feature program F-DAILY, F-CAL) ============
 * Draws js/park/goals.js: a card of the Park popup with today's goals, this week's goals and the calendar event that is open (if any), each with
 * its bar and, once done, a Claim button; plus the bar's alert when something can be claimed. park-ui.js routes the click (`goal-claim`).
 */
G.ParkGoalsUI = (() => {
  const P = G.Park;
  const Go = () => P.Goals;
  let u = null;

  const init = (helpers) => {
    u = helpers;
  };
  const esc = (s) => u.esc(s);
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const rewardText = (r) => [`${r.coins} coins`, `${r.rp} research`, r.rep ? `+${r.rep} reputation` : ""].filter(Boolean).join(", ");

  /** One goal: its words, a bar with the count, the reward, and the Claim button (or a tick) once it is done. */
  function row(g) {
    const pct = Math.round((g.prog / Math.max(1, g.need)) * 100);
    const act = g.claimed
      ? `<span class="pk-chip ok">Claimed</span>`
      : g.done
        ? `<button type="button" class="btn small gold" data-act="goal-claim" data-arg="${g.scope}:${g.id}">Claim</button>`
        : "";
    return `<li class="pk-goal${g.claimed ? " claimed" : g.done ? " ready" : ""}" data-goal="${g.scope}:${g.id}">
      <span class="pk-goal-text">${g.title ? `<b>${esc(g.title)}</b> ` : ""}${esc(g.text)}</span>
      <div class="pk-req-prog"><div class="pk-req-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${g.need}" aria-valuenow="${g.prog}"><i style="width:${pct}%"></i></div><b>${g.prog} of ${g.need}</b></div>
      <span class="pk-muted">${esc(rewardText(g.reward))}</span> ${act}</li>`;
  }

  /** The card of the Park popup: nothing at all when the rules are not loaded. */
  function card(p) {
    if (!Go()) return "";
    const v = Go().view(p);
    const list = (title, arr) => (arr.length ? `<h4>${title}</h4><ul class="pk-goal-list">${arr.map(row).join("")}</ul>` : "");
    const ev = v.events
      .map((e) => Object.assign({}, e, { text: e.text }))
      .map((e) => `<h4>Event until ${MONTHS[e.until[0] - 1]} ${e.until[1]}</h4><ul class="pk-goal-list">${row(e)}</ul>`)
      .join("");
    return `<div class="pk-card" data-card="goals"><h3>Park goals${v.ready ? ` <span class="pk-chip ok">${v.ready} ready</span>` : ""}</h3>
      ${ev}${list("Today", v.daily)}${list("This week", v.weekly)}
      <p class="pk-muted">New goals come every day (the weekly ones on Monday); what you did not claim is replaced. Small rewards, never a way past the park's own progress.</p></div>`;
  }

  /** The bar's alert: goals that wait to be claimed. null when none. */
  function alertEntry(p) {
    if (!Go()) return null;
    const n = Go().readyCount(p);
    return n
      ? { id: "goals", icon: "trophy", n, text: "park goal ready", tip: `${n === 1 ? "A park goal is" : n + " park goals are"} ready to claim` }
      : null;
  }

  const handles = (a) => a === "goal-claim";
  function act(a, el) {
    const [scope, id] = String(el.getAttribute("data-arg") || "").split(":");
    const r = Go().claim(u.park(), scope, id);
    if (!r.ok) return u.toast(r.why, 3000);
    u.toast(`Goal complete: ${rewardText(r.reward)}.`, 4000);
    u.changed();
  }

  return { init, card, alertEntry, handles, act };
})();
