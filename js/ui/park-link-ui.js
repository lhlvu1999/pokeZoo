/* ============ park-link-ui.js — the Survivor link, the park's screens ============
 * Draws what js/link/link-park.js decides (rules and numbers: js/link/link.js, link-config.js; design doc, "Survivor link"):
 *   - the "Supplies from your runs" card (Park popup) and its popup + the alert badge of the bar
 *   - the "Invite companion" flow (a stacked popup from Residents and from a Pokédex entry)
 *   - the partner-unlock toasts ("X can now join you in PokéSurvivor"), the shiny star helpers and the Account card
 * The page that routes clicks is park-ui.js (it calls init, onRender, act); nothing here talks to a Survivor run.
 */
G.ParkLinkUI = (() => {
  const P = G.Park;
  let u = null; // the helpers of park-ui.js (set by init)
  const LP = () => G.Link.Park;
  const save = () => G.DB.save;
  const esc = (s) => u.esc(s);
  const mmss = (s) =>
    `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  let unseen = 0; // deliveries claimed in this session that the card has not been looked at since (the bar keeps its badge)
  let invQ = "",
    invShow = 30; // the search text and how many rows of the Invite list are drawn
  let lastCheck = 0,
    busy = false;

  function init(helpers) {
    u = helpers;
  }

  /** A page hint (<meta name="ps-survivor">): the page of the game, or '' (then no link is shown). */
  function hint(name) {
    const m = document.querySelector(`meta[name="${name}"]`);
    const v = m && m.getAttribute("content");
    return /^[\w.-]+\.html$/.test(v || "") ? v : "";
  }

  // ---------------- shared shinies ----------------

  const shinyOwned = (dex) => !!(G.Link && G.Link.shinyOwned(save(), dex));
  /** The shiny star of a species Survivor owns shiny ('' otherwise): a sprite-only mark, no effect. */
  const star = (dex, size = 14) =>
    shinyOwned(dex)
      ? `<span class="pk-shiny" title="You own its shiny in PokéSurvivor" aria-label="shiny">${u.ico("shiny", size)}</span>`
      : "";

  // ---------------- supplies ----------------

  const payTxt = (x) =>
    [
      x.coins && `${x.coins} coins`,
      x.berries && `${x.berries} berries`,
      x.rp && `${x.rp} research`,
    ]
      .filter(Boolean)
      .join(" · ") || "nothing";

  /** The card: what the runs sent, what is waiting and why, and how it works. */
  function suppliesCard() {
    const st = LP().supplyState(save()),
      C = G.LinkConfig,
      surv = hint("ps-survivor");
    const rows = st.log
      .slice(0, 4)
      .map(
        (e) =>
          `<li>${mmss(e.runSec)} run <span class="pk-muted">${new Date(e.at).toLocaleDateString()}</span> · ${esc(payTxt(e))}</li>`,
      )
      .join("");
    const room = Object.values(st.left).some((v) => v > 0);
    const waiting = st.waiting.length
      ? `<p class="pk-alert-line" data-supplies-waiting>${st.waiting.length === 1 ? "A run is" : st.waiting.length + " runs are"} waiting: ${room ? "press Claim" : "today's limit is reached, they are paid tomorrow"}.</p>
         ${room ? '<div class="pk-actions"><button type="button" class="btn small gold" data-act="supplies-claim">Claim now</button></div>' : ""}`
      : "";
    const empty =
      !rows && !st.waiting.length
        ? `<p class="pk-muted">Finish a PokéSurvivor run of ${Math.round(C.RUN.minSec / 60)} minutes or more and it sends supplies here: berries, coins and a little research, more for a longer run, bosses and rifts.${surv ? ` <a href="${esc(surv)}" data-link="survivor">Open PokéSurvivor</a>.` : ""}</p>`
        : "";
    const P_ = C.PAY;
    return `<div class="pk-card" data-card="supplies"><h3>Supplies from your runs ${unseen ? '<span class="pk-chip ok">new</span>' : ""}</h3>
      ${waiting}${rows ? `<ul class="pk-supplies">${rows}</ul>` : ""}${empty}
      <p class="pk-muted">Today the park can still take ${esc(payTxt(st.left))}. Runs sent: ${st.tot.runs}.</p>
      <details class="pk-why"><summary>How supplies are counted</summary>
        <p class="pk-muted">Each minute of a run pays ${P_.perMin.coins} coin and ${P_.perMin.berries} berries, and about one research point every ${Math.round(1 / P_.perMin.rp)} minutes (after ${P_.fullMin} minutes half as much, up to ${P_.maxMin} minutes); every boss (up to ${P_.boss.max}) and rift won (up to ${P_.rift.max}) adds more. One run pays at most ${esc(payTxt(P_.perDelivery))}, and the park takes at most ${esc(payTxt(P_.perDay))} a day.</p></details></div>`;
  }

  /** Marks what was shown as seen (the card was drawn). */
  const seen = () => {
    unseen = 0;
  };
  function suppliesBody() {
    seen();
    return u.backLink("park", "Park") + suppliesCard();
  }
  /** The Park popup's card; looking at it clears the "new" mark on the next redraw. */
  function parkCard() {
    const html = suppliesCard();
    if (unseen) setTimeout(seen, 0);
    return html;
  }
  /** The bar's alert: runs waiting (a day limit holds them) or supplies that just arrived. null when neither. */
  function alertEntry() {
    if (!save() || !save().link) return null;
    const waiting = LP().supplyState(save()).waiting.length;
    const n = waiting + unseen;
    return n
      ? {
          id: "supplies",
          icon: "coin",
          fb: "coin",
          n,
          text: unseen && !waiting ? "supplies from your runs" : "runs waiting",
          tip:
            unseen && !waiting
              ? "Supplies from your PokéSurvivor runs arrived"
              : `${waiting} PokéSurvivor ${waiting === 1 ? "run is" : "runs are"} waiting to send supplies`,
        }
      : null;
  }

  // ---------------- companions ----------------

  /** The rows of the Invite list: every owned species not yet invited that matches the search, `invShow` of them. */
  function inviteRows(only) {
    const all = LP()
      .inviteList(save())
      .filter((r) => (only ? r.dex === only : true));
    const q = invQ.trim().toLowerCase();
    const list = only
      ? all
      : all.filter(
          (r) =>
            !q ||
            String(r.dex) === q.replace("#", "") ||
            P.Species.name(r.dex).toLowerCase().includes(q),
        );
    const rows = list.slice(0, only ? 1 : invShow).map((r) => {
      const lvl = G.Link.companionLevel(r.dex);
      return `<div class="pk-slot full" data-invite="${r.dex}">${u.spr(r.dex, 44, { scale: 1, h: 40, shiny: r.shiny })}
        <div class="grow"><b>${esc(P.Species.name(r.dex))}</b> ${star(r.dex, 12)} <span class="pk-muted">#${String(r.dex).padStart(3, "0")} · arrives at Lv ${lvl}, friendship ${G.LinkConfig.COMPANION.friend}</span><br>
          <span class="pk-muted" data-invite-why>${r.ok ? `Will live in ${esc(r.where)}.` : esc(r.why)}</span></div>
        <button type="button" class="btn small ${r.ok ? "gold" : "ghost"}" data-act="invite-do" data-id="${r.dex}" ${r.ok ? "" : "disabled"}>Invite</button></div>`;
    });
    const more =
      !only && list.length > invShow
        ? `<div class="pk-actions"><button type="button" class="btn small" data-act="invite-more">Show more (${list.length - invShow} left)</button></div>`
        : "";
    return { list, html: rows.join("") + more };
  }
  const inviteIntro = () =>
    `<p class="pk-muted">A companion is a <b>copy</b> of a Pokémon you own in PokéSurvivor: your collection there is never changed. Each species can be invited <b>once</b>. It moves in like a newcomer (a park, the waiting list or Storage: never lost), brings no reputation, research or coins, and pays nothing if released. A shiny in PokéSurvivor makes its companion shiny (looks only).</p>`;
  function inviteShell(e) {
    const only = +e.arg || 0;
    return `${inviteIntro()}${only ? "" : `<input id="pk-inv-q" class="field" type="search" maxlength="24" placeholder="Name or #" aria-label="Search your PokéSurvivor collection" spellcheck="false" autocomplete="off" value="${esc(invQ)}">`}
      <div id="pk-inv-list">${inviteRows(only).html || '<p class="pk-muted" data-invite-none>Nothing to invite: every species you own in PokéSurvivor is already here, or none matches.</p>'}</div>`;
  }
  function drawInvite(e) {
    const box = e.body.querySelector("#pk-inv-list");
    if (!box) return;
    const r = inviteRows(+e.arg || 0);
    const html =
      r.html ||
      '<p class="pk-muted" data-invite-none>Nothing to invite: every species you own in PokéSurvivor is already here, or none matches.</p>';
    if (box._html === html) return;
    box.innerHTML = html;
    box._html = html;
    u.hydrate(box);
  }
  function mountInvite(e) {
    invShow = 30;
    const q = e.body.querySelector("#pk-inv-q");
    if (q)
      q.addEventListener("input", () => {
        invQ = q.value;
        invShow = 30;
        drawInvite(e);
      });
    drawInvite(e);
  }

  // ---------------- the park's side hooks ----------------

  /**
   * Called on every redraw of the page (rate limited): pays the supplies of finished runs, and unlocks the Survivor partners that
   * reached friendship 100. Announces both. Never inside the walk or while a catch animation plays.
   */
  function onRender(p) {
    const s = save();
    if (busy || !s || s.park !== p || !G.Link || Date.now() - lastCheck < 1000)
      return;
    lastCheck = Date.now();
    busy = true;
    try {
      let changed = false;
      const c = LP().claimSupplies(s);
      if (c.n) {
        unseen += c.n;
        changed = true;
        u.toast(
          `Supplies from your PokéSurvivor runs: ${payTxt(c.paid)}${c.cut ? " (the daily limit cut the rest)" : ""}`,
          5000,
        );
      }
      const won = LP().unlockPartners(s);
      if (won.length) {
        changed = true;
        for (const d of won)
          u.toast(
            `${P.Species.name(d)} can now join you in PokéSurvivor!`,
            6000,
          );
      }
      if (changed) P.commit(p);
    } finally {
      busy = false;
    }
  }
  /** Forces the next onRender to check (a dev action or a button just changed the save). */
  const recheck = () => {
    lastCheck = 0;
  };

  /** The Account popup's card: the way to the game and a summary of the link. */
  function accountCard() {
    const s = save(),
      L = s.link || G.Link.blank(),
      surv = hint("ps-survivor");
    const gi = G.Link.giftInfo(s),
      titles = G.Link.titles(s);
    const gift = gi.n
      ? `${gi.n} gacha ${gi.n === 1 ? "ticket" : "tickets"} a week at your rank`
      : "no weekly gift yet (it starts at rank 2)";
    const st = LP().supplyState(s),
      invitable = LP()
        .inviteList(s)
        .filter((r) => r.ok).length,
      room = Object.values(st.left).some((v) => v > 0);
    const mins = Math.round(G.LinkConfig.RUN.minSec / 60);
    // The loop in one sentence, then what can be done about it right now (the same lines as "Next up" in the Park popup).
    const todo = [
      st.waiting.length
        ? `<p class="pk-alert-line" data-link-todo="supplies">${st.waiting.length === 1 ? "A run is" : st.waiting.length + " runs are"} waiting to send supplies${room ? "." : ": today's limit is reached, they are paid tomorrow."} ${room ? '<button type="button" class="btn small gold" data-act="supplies-claim">Claim now</button>' : ""}</p>`
        : "",
      invitable
        ? `<p class="pk-muted" data-link-todo="invite">${invitable === 1 ? "1 Pokémon" : invitable + " Pokémon"} from your collection can move in as ${invitable === 1 ? "a companion" : "companions"}. <button type="button" class="btn small" data-act="push" data-arg="invite">Invite companion</button></p>`
        : "",
    ].join("");
    return `<div class="pk-card" data-card="link"><h3>PokéSurvivor</h3>
      <p data-link-how><b>How it works:</b> finish a PokéSurvivor run of ${mins} minutes or more while signed in, and its supplies arrive here by themselves; claim them here when the day's limit held some back.</p>
      <p class="pk-muted">Your runs send supplies here, the sanctuary sends a weekly gift and titles back, and nothing from the park ever helps inside a run.</p>
      ${todo}
      <p class="pk-muted">Runs sent ${L.tot.runs} · companions invited ${Object.keys(L.companions).length} · partners unlocked ${Object.keys(L.partners).length} · ${esc(gift)}.</p>
      ${titles.length ? `<p>${titles.map((t) => `<span class="pk-chip">${esc(t.title)}</span>`).join(" ")}</p>` : ""}
      ${surv ? `<div class="pk-actions"><a class="btn small gold" href="${esc(surv)}" data-link="survivor">Open PokéSurvivor</a></div>` : ""}</div>`;
  }

  /** The "From PokéSurvivor" card of a Pokédex entry: ownership there, the shiny, and the Invite button. */
  function dexSection(p, dex) {
    const s = save();
    if (!s || !s.owned || !s.owned[dex]) return "";
    const L = s.link,
      invited = L && L.companions[dex];
    const c = invited ? null : LP().canInvite(s, dex);
    const line = invited
      ? `Invited as a companion on ${new Date(invited.at).toLocaleDateString()}.`
      : c.ok
        ? `You can invite a copy: it would live in ${esc(c.where)}.`
        : esc(c.why);
    return `<div class="pk-card" data-card="from-survivor"><h3>From PokéSurvivor ${star(dex)}</h3>
      <p class="pk-muted">You own it in PokéSurvivor${shinyOwned(dex) ? " and its shiny too: it shows as shiny here" : ""}. ${line}</p>
      ${invited ? "" : `<div class="pk-actions"><button type="button" class="btn small ${c.ok ? "gold" : "ghost"}" data-act="push" data-arg="invite" data-id="${dex}" ${c.ok ? "" : `disabled title="${esc(c.why)}"`}>Invite companion…</button></div>`}</div>`;
  }
  /** The button of the Residents popup. */
  const residentsLink = () => {
    const n = save()
      ? LP()
          .inviteList(save())
          .filter((r) => r.ok).length
      : 0;
    return `<button type="button" class="btn small" data-act="push" data-arg="invite" aria-label="Invite companion, ${n} can be invited">${u.ico("residents", 16)} Invite companion <span class="pk-chip">${n}</span></button>`;
  };

  // ---------------- clicks and popups ----------------

  const ACTS = ["invite-do", "invite-more", "supplies-claim"];
  const handles = (a) => ACTS.includes(a);
  function act(a, el) {
    const p = u.park(),
      dex = +el.dataset.id;
    if (a === "invite-more") {
      invShow += 30;
      u.render();
    } else if (a === "invite-do") {
      const r = LP().invite(save(), dex);
      if (!r.ok) return u.toast(r.why, 4000);
      u.commit();
      u.render();
      u.toast(
        `${r.name}${r.shiny ? " (shiny)" : ""} joined as a companion: ${r.kind === "park" ? "living in " + r.where : r.kind === "pending" ? "waiting for a home" : "in Storage"}.`,
        4500,
      );
    } else if (a === "supplies-claim") {
      recheck();
      const c = LP().claimSupplies(save());
      if (c.n) {
        unseen += c.n;
        P.commit(p);
        u.toast(`Supplies: ${payTxt(c.paid)}`, 4000);
      } else u.toast("Nothing can be claimed right now.");
      u.render();
    }
  }

  const POPUPS = {
    supplies: {
      title: "Supplies from your runs",
      icon: "coin",
      iconFb: "coin",
      dismissOutside: true,
      body: () => suppliesBody(),
    },
    invite: {
      title: (dex) =>
        dex ? "Invite " + P.Species.name(dex) : "Invite companion",
      icon: "residents",
      dismissOutside: true,
      once: true,
      body: (arg, e) => inviteShell(e),
      mount: (e) => mountInvite(e),
      resume: (e) => drawInvite(e),
    },
  };

  return {
    init,
    POPUPS,
    handles,
    act,
    parkCard,
    alertEntry,
    onRender,
    recheck,
    accountCard,
    dexSection,
    residentsLink,
    star,
    shinyOwned,
    suppliesCard,
    payTxt,
    hint,
  };
})();
