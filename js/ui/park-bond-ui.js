/* ============ park-bond-ui.js — the favourite partner, the speech bubbles and the bond moments, the park's screens ============
 * Draws what js/park/partner.js, talk.js and dialogue.js decide (numbers: bond-config.js, words: dialogue-config.js; design doc 6.2 and 10.4):
 *   - "Your partner", the card at the top of the Park popup: its portrait, name, bond tier, next unlock and a Talk button
 *   - the Bond block of a profile: the tier and what it unlocks, Say hello, Make partner / Clear partner, and its Memories
 *   - the bond MOMENT popup ("A moment with X": 3 or 4 short lines, Continue or Esc skips) and its replay from the Memories
 *   - the Account switch "Dialogue moments"
 *   - the speech bubbles of the scene (js/park/bubbles.js), a caption above the popups for a line whose speaker is not on screen, and a polite
 *     live region that reads every line aloud for a screen reader
 * The page that routes clicks is park-ui.js (it calls init, handles/act, the cards, frame and draw); nothing here changes a rule except through the
 * rules' own functions (Partner.choose / clear, Talk.say, the Account switch).
 */
G.ParkBondUI = (() => {
  const P = G.Park;
  const Pt = () => P.Partner;
  const T = () => P.Talk;
  const D = () => P.Dialogue;
  const B = () => P.BondConfig;
  const Bu = () => P.Bubbles;
  let u = null; // the helpers of park-ui.js (set by init)
  const esc = (s) => u.esc(s);
  const said = {}; // resident id -> the last line it said this session (the cards show it)
  const ACTS = ["talk", "partner-talk", "partner-set", "partner-clear", "moments-toggle", "moment-go", "memory"];
  let live = null,
    voice = null,
    voiceUntil = 0,
    nextAmbient = 0,
    greetAt = 0,
    momentAt = 0;

  function init(helpers) {
    u = helpers;
  }

  /** The page's elements for the voice caption and the live region (made once, on first use). */
  function ensureDom() {
    if (live && voice && live.isConnected) return;
    live = document.createElement("div");
    live.id = "pk-live";
    live.className = "pk-sr";
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");
    live.setAttribute("aria-atomic", "true");
    document.body.appendChild(live);
    voice = document.createElement("div");
    voice.id = "pk-voice";
    voice.className = "pk-voice";
    voice.hidden = true;
    voice.setAttribute("aria-hidden", "true"); // the live region already reads it
    document.body.appendChild(voice);
  }

  const tierName = (r) => Pt().tierInfo(Pt().tierOf(r.friend)).name;
  const tierChip = (r) => {
    const t = Pt().tierOf(r.friend);
    return `<span class="pk-chip pk-tier" data-tier="${t}" title="Bond tier ${t} of ${B().MAX_TIER}">${u.ico("heart", 12)} ${esc(tierName(r))}</span>`;
  };
  const quote = (id) =>
    said[id]
      ? `<span class="pk-say-t">“${esc(said[id])}”</span>`
      : '<span class="pk-muted">It has not said anything yet. Try Talk.</span>';

  // ---------------- the partner card ----------------

  /** "Your partner": the card at the top of the Park popup. */
  function partnerCard(p) {
    const c = Pt().card(p);
    if (!c)
      return `<div class="pk-card pk-partner empty" data-partner-card="none"><h3>Your partner</h3>
        <p class="pk-muted">Nobody yet. Open a Pokémon's profile and press <b>Make partner</b>. A favourite is chosen for love, not for power: it helps on the trail whatever its role, and it can be changed for free.</p></div>`;
    const r = c.rec,
      nx = c.next;
    const park = P.parkOf(p, r.park);
    return `<div class="pk-card pk-partner" data-partner-card="${r.id}">
        <h3>Your partner <span class="pk-muted">${c.away ? "on the trail" : park ? "lives in " + esc(park.name) : ""}</span></h3>
        <div class="pk-profile">${u.spr(r.dex, 64, { scale: 2, h: 60, shiny: r.shiny })}
          <div class="grow"><p><b>${u.name(r)}</b> ${tierChip(r)}</p>
            ${u.bar("Friendship", r.friend, Math.floor(r.friend))}
            <p class="pk-muted" data-next>${nx ? `Next: <b>${esc(nx.name)}</b> at ${nx.at} friendship (${nx.left} to go). ${esc(nx.partner)}` : "Best friends: every bonus is open."}</p></div></div>
        <p class="pk-say" data-partner-say>${quote(r.id)}</p>
        <div class="pk-actions"><button type="button" class="btn small gold" data-act="partner-talk" data-id="${r.id}">Talk</button>
          <button type="button" class="btn small" data-act="select" data-id="${r.id}">Profile…</button></div></div>`;
  }

  // ---------------- the profile block ----------------

  /** The partner bonus lines unlocked at a friendship (tier 1 up to its tier). */
  const bonusList = (friend) => B().TIERS.filter((t) => t.id >= 1 && t.id <= Pt().tierOf(friend)).map((t) => `<li>${esc(t.name)}: ${esc(t.partner)}</li>`).join("");

  /** The Bond block of a profile: tier, unlocks, Say hello, Make partner / Clear partner and the Memories. */
  function profileBlock(p, r) {
    const t = Pt().tierOf(r.friend),
      info = Pt().tierInfo(t),
      nx = Pt().nextTier(r.friend),
      mine = Pt().isPartner(p, r.id);
    const can = Pt().canChoose(p, r.id);
    const mems = Pt().memoriesOf(r);
    const partnerBtn = mine
      ? `<button type="button" class="btn small ghost" data-act="partner-clear" data-id="${r.id}">Clear partner</button>`
      : can.ok
        ? `<button type="button" class="btn small gold" data-act="partner-set" data-id="${r.id}">Make partner</button>`
        : `<button type="button" class="btn small" data-act="partner-set" data-id="${r.id}" aria-disabled="true" data-why="${esc(can.why)}">Make partner</button>`;
    const list = mems.length
      ? `<ul class="pk-mem-list">${mems
          .map((m) => {
            const mo = D().moment(r, m.tier);
            return mo ? `<li><button type="button" class="btn small ghost" data-act="memory" data-id="${r.id}" data-arg="${m.tier}">${esc(B().TIERS[m.tier].name)}${m.day ? ` · park day ${m.day}` : ""}</button></li>` : "";
          })
          .join("")}</ul>`
      : '<p class="pk-muted">Memories appear the first time a friendship grows to Friend, Close friend and Best friend.</p>';
    return `<div class="pk-card pk-bond" data-bond-card="${r.id}">
        <h3>Bond ${tierChip(r)}${mine ? ' <span class="pk-chip ok" data-partner-chip>Your partner</span>' : ""}</h3>
        <p class="pk-muted">${esc(info.anyone)}</p>
        ${nx ? `<p class="pk-muted">Next: <b>${esc(nx.name)}</b> at ${nx.at} friendship (${nx.left} to go): ${esc(nx.anyone)}</p>` : ""}
        ${mine && t >= 1 ? `<ul class="pk-bonus" data-partner-bonus>${bonusList(r.friend)}</ul>` : ""}
        ${mine ? "" : `<p class="pk-muted">A partner is chosen for love, not for power. Its bonuses never depend on its stats or its species.</p>`}
        <p class="pk-say" data-say-box="${r.id}">${quote(r.id)}</p>
        <div class="pk-actions"><button type="button" class="btn small" data-act="talk" data-id="${r.id}">Say hello</button>${partnerBtn}</div>
        ${can.ok || mine ? "" : `<p class="pk-muted" data-partner-why>${esc(can.why)}</p>`}
        <details class="pk-why"><summary>Memories (${mems.length})</summary>${list}</details></div>`;
  }

  // ---------------- the moment popup ----------------

  /** The popup body of a bond moment (arg = { rid, tier, replay }). null when the resident is gone: the popup closes. */
  function momentBody(a) {
    const p = u.park();
    const r = p && p.residents.find((x) => x.id === a.rid);
    const m = r && D().moment(r, a.tier);
    if (!m) return null;
    return `<div class="pk-moment" data-moment="${a.tier}" data-replay="${a.replay ? 1 : 0}">
        <div class="pk-moment-pic">${u.spr(r.dex, 96, { scale: 3, h: 90, shiny: r.shiny })}</div>
        <p class="center">${tierChip(r)}</p>
        <div class="pk-moment-lines">${m.lines.map((l, i) => `<p class="${l.narr ? "narr" : "says"}" style="--i:${i}">${l.narr ? "" : "“"}${esc(l.text)}${l.narr ? "" : "”"}</p>`).join("")}</div>
        <p class="pk-muted center">${a.replay ? "A memory, kept in its profile." : esc(m.history) + ". It is kept in its Memories."}</p>
        <div class="pk-actions center"><button type="button" class="btn gold" data-act="moment-go">${a.replay ? "Close" : "Continue"}</button></div></div>`;
  }
  const momentTitle = (a) => {
    const r = u.park() && u.park().residents.find((x) => x.id === a.rid);
    return r ? `${a.replay ? "Memory: " : ""}A moment with ${P.nameOf(r)}` : "A moment";
  };
  const POPUPS = {
    // A short scene, drawn once; Esc (or the close button) skips it, Continue ends it. It never opens over anything else.
    moment: { title: (a) => momentTitle(a), icon: "residents", dismissOutside: false, once: true, focus: "body", body: (a) => momentBody(a) },
  };

  // ---------------- the Account switch ----------------

  function accountCard(p) {
    const on = Pt().momentsOn(p);
    return `<div class="pk-card" data-moments-card><h3>Dialogue moments</h3>
        <p class="pk-muted">A short scene the first time a friendship grows to a new bond tier. It never interrupts a walk or a popup, and Esc skips it. Speech bubbles stay on either way.</p>
        <div class="pk-actions"><button type="button" class="btn small ${on ? "gold" : ""}" data-act="moments-toggle" aria-pressed="${on}">Dialogue moments: ${on ? "on" : "off"}</button></div></div>`;
  }

  // ---------------------------------------------------------------- showing lines ----------------------------------------------------------------

  /** Announces a line to a screen reader (the polite live region). */
  function announce(e) {
    ensureDom();
    live.textContent = ""; // a new text node: the same words twice in a row are announced again
    live.textContent = `${e.name}: ${e.text}`;
  }
  /** A caption above everything for a line whose speaker is not on screen or while a popup covers the scene. */
  function caption(e, now) {
    ensureDom();
    voice.innerHTML = `<b>${esc(e.name)}</b> “${esc(e.text)}”`;
    voice.hidden = false;
    voiceUntil = now + B().BUBBLE.voiceMs;
  }

  /**
   * Takes the lines the rules queued and shows each one: the bubble of the scene (queued, one at a time), the caption when a popup covers the scene or
   * the speaker is elsewhere, the live region, and a soft sound with the cry. `filter` lets a caller keep some lines for itself (the report).
   */
  function pump(now = Date.now()) {
    if (!u) return 0;
    const lines = T().take(now);
    for (const e of lines) {
      said[e.rid] = e.text;
      announce(e);
      const inScene = !!P.Residents.positionOf(e.rid);
      if (inScene) Bu().show(e, now);
      if (!inScene || u.popupOpen()) caption(e, now);
      if (P.Audio) P.Audio.onEvent("park.talk", { dex: e.dex, shiny: e.shiny });
      if (B().ANIM.joyEvents.includes(e.event)) P.Residents.cheer(); // good news: the close friends of the scene may hop for joy (still with calm)
    }
    return lines.length;
  }

  /** A line (kept out of the bubbles) for the report of a trip: the partner's or the leader's words about the walk, when there are any. */
  function reportQuote() {
    const got = T().takeWhere((e) => e.event === "return" || e.event === "return_retreat" || e.event === "return_tired" || e.event === "rescue");
    for (const e of got) {
      said[e.rid] = e.text;
      announce(e);
    }
    if (!got.length) return "";
    return `<div class="pk-report-say" data-report-say>${got.map((e) => `<p class="pk-say"><b>${esc(e.name)}</b> “${esc(e.text)}”</p>`).join("")}</div>`;
  }

  // ---------------------------------------------------------------- the scene ----------------------------------------------------------------

  /** Keeps the scene's partner mark and follow rule in line with the save (after every change). */
  function sync(p) {
    const pr = Pt().get(p);
    P.Residents.setPartner(pr ? pr.id : 0, pr ? Pt().anim.follows(p, pr.id) : false);
  }

  /** Called every frame (park-ui parkClock): the lines, the quiet chatter of the scene and the moments. */
  function frame(p, now = Date.now()) {
    if (!u || !p) return;
    pump(now);
    if (voice && !voice.hidden && now >= voiceUntil) voice.hidden = true;
    if (!u.sceneOn()) return;
    if (greetAt && now >= greetAt) {
      greetAt = 0;
      T().greet(p, u.cur().id, { now });
    }
    if (!nextAmbient) nextAmbient = now + 20000;
    if (now >= nextAmbient && !u.popupOpen()) {
      const r = B().BUBBLE.ambientMs;
      nextAmbient = now + r[0] + Math.random() * (r[1] - r[0]);
      const pk = u.cur();
      T().ambient(p, pk.id, { now, weatherId: u.weatherId(), states: P.Residents.states() });
    }
    if (T().momentsWaiting() && now - momentAt > 1200 && u.canMoment()) {
      momentAt = now;
      const m = T().nextMoment(p);
      if (m) {
        u.push("moment", { rid: m.rid, tier: m.tier });
        if (P.Audio) P.Audio.onEvent("park.bond", { dex: m.rec.dex, shiny: !!m.rec.shiny });
      }
    }
  }
  /** The park scene opened: the partner (or the closest friend) says hello a moment later. */
  function onStart(now = Date.now()) {
    greetAt = now + 1600;
    nextAmbient = 0;
  }
  /** The speech bubble over its speaker, drawn in CSS pixels after the scene. */
  function draw(ctx, w, h, now = Date.now()) {
    if (!Bu().current() && !Bu().queued()) return;
    Bu().draw(ctx, { w, h }, (rid) => {
      const at = P.Residents.positionOf(rid);
      if (!at) return null;
      return u.screenAt(at.x, at.y - at.h - (at.marked ? 34 : 10)); // above the heart or the name plate it wears
    }, now);
  }

  // ---------------------------------------------------------------- the acts ----------------------------------------------------------------

  const handles = (a) => ACTS.includes(a);
  function act(a, el) {
    const p = u.park(),
      id = +el.dataset.id;
    const r = p.residents.find((x) => x.id === id);
    if (a === "talk" || a === "partner-talk") {
      if (!r) return;
      T().say(p, "tap", id, { force: false });
      pump();
      u.render();
    } else if (a === "partner-set") {
      const res = Pt().choose(p, id);
      if (!res.ok) return u.toast(res.why);
      if (P.Audio) P.Audio.onEvent("park.friend");
      u.toast(res.changed ? `${res.name} is now your partner.` : `${res.name} is already your partner.`);
      u.changed();
    } else if (a === "partner-clear") {
      Pt().clear(p);
      u.toast("Your partner slot is empty. Choose again any time.");
      u.changed();
    } else if (a === "moments-toggle") {
      Pt().setMoments(p, !Pt().momentsOn(p));
      if (!Pt().momentsOn(p)) T().clearMoments();
      u.changed();
    } else if (a === "moment-go") {
      u.closeTop();
    } else if (a === "memory") {
      if (r) u.push("moment", { rid: id, tier: +el.dataset.arg, replay: true });
    }
  }

  /** For tests and the dev tools: forget what the cards remember and the timers. */
  function reset() {
    for (const k of Object.keys(said)) delete said[k];
    nextAmbient = greetAt = momentAt = 0;
    if (voice) voice.hidden = true;
    Bu().clear();
  }

  return { init, POPUPS, handles, act, partnerCard, profileBlock, accountCard, momentBody, pump, reportQuote, frame, onStart, draw, sync, reset, said, tierChip };
})();
