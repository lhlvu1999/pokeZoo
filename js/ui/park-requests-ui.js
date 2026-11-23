/* ============ park-requests-ui.js — the visitor board, the park's screens ============
 * Draws what js/park/requests.js decides (rules and numbers: requests.js, requests-config.js; design doc 8.2 and 10.4):
 *   - the "Visitors" card of the Park popup: each request of the active park with its progress bar, Claim and a new idea (reroll)
 *   - the stacked popup "Visitor requests" (opened from the card and from the alert badge): the same board with the details,
 *     the rewards and how it works
 *   - the alert badge of the bar ("request ready to claim", or "visitors waiting" for requests not looked at yet)
 * The page that routes clicks is park-ui.js (it calls init, act, parkCard, alertEntry); nothing here changes a rule.
 */
G.ParkRequestsUI = (() => {
  const P = G.Park;
  const R = () => P.Requests;
  const C = () => P.RequestsConfig;
  let u = null; // the helpers of park-ui.js (set by init)
  const esc = (s) => u.esc(s);
  const seen = new Set(); // "parkId:seed" of the requests that were on screen in this session (the "visitors waiting" badge)

  function init(helpers) {
    u = helpers;
  }

  /** "90 coins, 2 research, +1 reputation, 4 berries, Sun Stone" (plain text: HTML callers escape it) */
  function rewardText(rw) {
    return [
      `${rw.coins} coins`,
      rw.rp ? `${rw.rp} research` : "",
      rw.rep ? `+${rw.rep} reputation` : rw.repBase ? "no reputation today (daily limit reached)" : "",
      rw.berries ? `${rw.berries} berries` : "",
      rw.itemName || "",
    ]
      .filter(Boolean)
      .join(", ");
  }

  const key = (pk, req) => `${pk.id}:${req.seed}`;
  /** The requests of a park were on screen: they are no longer "waiting". */
  function markSeen(pk) {
    const b = R().board(pk);
    if (b) for (const req of b.slots) seen.add(key(pk, req));
  }
  const unseenIn = (pk) => {
    const b = R().board(pk);
    return b && R().hasWelcome(pk) ? b.slots.filter((req) => !seen.has(key(pk, req))).length : 0;
  };

  /** Ready requests of a park (met, waiting to be claimed). */
  const ready = (p, pk) => R().readyCount(p, pk);

  // ---------------- one request ----------------

  /** The progress bar of a request: a labelled progressbar (never only colour). */
  function barHtml(s) {
    const pct = Math.round(s.frac * 100);
    const label = s.state === "ready" ? "Done" : `${s.have} of ${s.need}`;
    return `<div class="pk-req-prog"><div class="pk-req-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Progress: ${esc(label)}"><i style="width:${pct}%"></i></div><b>${esc(label)}</b></div>`;
  }

  /** What the reroll button says and whether it can be pressed: { text, why, ok }. */
  function rerollView(sum, s) {
    const r = sum.reroll;
    if (!r) return { text: "New idea", ok: false, why: "" };
    const text = r.free ? "New idea (free)" : r.ok ? `New idea (${r.cost} coins)` : `New idea (${r.cost} coins)`;
    return { text, ok: r.ok && s.state !== "ready", why: s.state === "ready" ? "This one is done: claim it." : r.why };
  }

  /** One request as a list item. `full` adds the explanation and the reward line (the popup). */
  function rowHtml(sum, s, full) {
    const rr = rerollView(sum, s);
    const ready = s.state === "ready";
    return `<li class="pk-req ${ready ? "ready" : ""}" data-req="${s.i}" data-tpl="${s.tpl}" data-state="${s.state}">
        <div class="pk-req-head">${u.ico(s.icon, 18)}<b class="pk-req-title">${esc(s.title)}</b>
          <span class="pk-chip ${ready ? "ok" : ""}" data-req-state>${ready ? "Ready to claim" : "In progress"}</span></div>
        ${barHtml(s)}
        ${full ? `<p class="pk-muted pk-req-detail">${esc(s.detail)}</p>` : ""}
        <p class="pk-req-reward ${full ? "" : "pk-muted"}">${full ? "<b>Reward</b>: " : "Reward: "}${esc(rewardText(s.reward))}</p>
        <div class="pk-actions">
          <button type="button" class="btn small ${ready ? "gold" : ""}" data-act="req-claim" data-id="${s.i}" ${ready ? "" : "disabled"} ${ready ? "" : 'title="Not done yet."'}>Claim</button>
          <button type="button" class="btn small ghost" data-act="req-reroll" data-id="${s.i}" ${rr.ok ? "" : "disabled"} ${rr.ok ? "" : `title="${esc(rr.why)}"`}>${rr.text}</button></div>
      </li>`;
  }

  // ---------------- the card and the popup ----------------

  /** The state of the board when there is none to show (no Welcome Center, or not made yet). */
  function lockedHtml(sum, pk) {
    if (sum.locked)
      return `<p class="pk-muted" data-visitors-locked>${esc(sum.why)}</p>
        <div class="pk-actions"><button type="button" class="btn small" data-act="goto" data-arg="land">Land and buildings…</button></div>`;
    return '<p class="pk-muted">The visitors are arriving: their first requests appear in a moment.</p>';
  }

  /** The "Visitors" card of the Park popup. */
  function parkCard(p, pk) {
    const sum = R().summary(p, pk);
    markSeen(pk);
    const head = `<h3>Visitors <span class="pk-muted">${sum.locked ? "needs a Welcome Center" : `${sum.slots.length} request${sum.slots.length === 1 ? "" : "s"}`}</span>${sum.ready ? ` <span class="pk-chip ok" data-visitors-ready>${sum.ready} ready</span>` : ""}</h3>`;
    if (sum.locked || !sum.slots.length) return `<div class="pk-card" data-card="visitors">${head}${lockedHtml(sum, pk)}</div>`;
    return `<div class="pk-card" data-card="visitors">${head}
      <ul class="pk-req-list">${sum.slots.map((s) => rowHtml(sum, s, false)).join("")}</ul>
      <div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="requests">Visitor requests…</button></div></div>`;
  }

  /** The stacked popup: the board of the park on screen, with the details and how it works. */
  function popupBody(p, pk) {
    const sum = R().summary(p, pk);
    markSeen(pk);
    const RC = C();
    const how = `<details class="pk-why"><summary>How requests work</summary>
        <p class="pk-muted">The visitors of ${esc(pk.name)} leave up to ${sum.size} requests at your rank (${RC.BOARD_SIZE.join(", ")} at ranks 1 to 5). There are no timers and nothing fails: a request stays until you do it, claim it or ask for a new idea. Progress counts only from the moment a request appears, and a request that is met stays ready to claim.</p>
        <p class="pk-muted">A new idea is free once a day for each park, then ${RC.REROLL.costs.slice(0, 3).join(", ")}... coins (at most ${RC.REROLL.max} a day). Requests pay coins and research, a little reputation (${sum.rep.cap} a day at most for all requests together, so rank still follows how well the park runs: ${sum.rep.today} of ${sum.rep.cap} today) and, from rank 3, berries or an evolution item.</p></details>`;
    const info = sum.reroll
      ? `<p class="pk-muted" data-visitors-info>${sum.reroll.free ? "A free new idea is left today." : `Free new ideas today are used: the next costs ${sum.reroll.cost} coins.`} ${sum.done} requests done in ${esc(pk.name)}. Reputation from requests today: ${sum.rep.today} of ${sum.rep.cap}.</p>`
      : "";
    const body = sum.locked || !sum.slots.length ? lockedHtml(sum, pk) : `<ul class="pk-req-list full">${sum.slots.map((s) => rowHtml(sum, s, true)).join("")}</ul>${info}`;
    const stacked = u.popupIds().length > 1; // opened from the Park popup: Back closes it; from the bar's alert: it goes to Park
    const back = `<div class="pk-actions pk-back"><button type="button" class="btn small ghost" data-act="${stacked ? "popup-close" : "goto"}" data-arg="park">‹ ${stacked ? "Back" : "Park"}</button></div>`;
    return `${back}<div class="pk-card" data-card="visitors-popup"><h3>${esc(pk.name)}: visitors ${sum.ready ? `<span class="pk-chip ok">${sum.ready} ready</span>` : ""}</h3>${body}</div>${how}`;
  }

  // ---------------- the bar ----------------

  /** The park whose board needs a look: one with a request to claim first, then one with requests not looked at. */
  function alertPark(p) {
    const cur = u.cur();
    const list = [cur, ...p.parks.filter((x) => x.id !== cur.id)];
    return list.find((pk) => ready(p, pk) > 0) || list.find((pk) => unseenIn(pk) > 0) || null;
  }

  /** The bar's alert: requests to claim, else requests not looked at yet. null when neither. */
  function alertEntry(p) {
    const n = R().readyTotal(p);
    if (n)
      return {
        id: "requests",
        icon: "trophy",
        n,
        text: "request ready to claim",
        tip: `${n === 1 ? "A visitor request is" : n + " visitor requests are"} ready to claim`,
      };
    const w = p.parks.reduce((t, pk) => t + unseenIn(pk), 0);
    return w
      ? { id: "requests", icon: "trophy", n: w, text: "visitors waiting", tip: `${w === 1 ? "A visitor has" : "Visitors have"} left ${w === 1 ? "a request" : w + " requests"} you have not looked at` }
      : null;
  }

  // ---------------- clicks ----------------

  const ACTS = ["req-claim", "req-reroll"];
  const handles = (a) => ACTS.includes(a);

  function act(a, el) {
    const p = u.park(),
      pk = u.cur(),
      i = +el.dataset.id;
    if (a === "req-claim") {
      const r = R().claim(p, pk, i);
      if (!r.ok) return u.toast(r.why);
      u.toast(`Request done: ${rewardText(r.reward)}.`, 4500);
      u.changed();
    } else if (a === "req-reroll") {
      const r = R().reroll(p, pk, i);
      if (!r.ok) return u.toast(r.why);
      const d = R().describe(p, pk, r.next, i);
      u.toast(`${r.cost ? `New idea for ${r.cost} coins` : "New idea"}: ${d.title}.`, 4000);
      u.changed();
    }
  }

  const POPUPS = {
    requests: {
      title: "Visitor requests",
      icon: "trophy",
      dismissOutside: true,
      body: () => popupBody(u.park(), u.cur()),
    },
  };

  return { init, POPUPS, handles, act, parkCard, popupBody, alertEntry, alertPark, ready, unseenIn, markSeen, rewardText, seen };
})();
