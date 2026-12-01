/* ============ park-trainer-ui.js — Pokemon Park: the trainer card, the park snapshot and the Trainer book (design doc 16.2) ============
 * The screens of trainer.js (the rules, the codes and every limit are there). One popup, "trainer", reached from the Account popup
 * (the bar keeps its seven launchers). Its parts: your card, the profile (name, motto, title, the Pokémon to show), Share (a code and a
 * picture of your card or of one park), Look at a code (a stranger's code is only read and shown; it changes nothing) and the Trainer book.
 * VISIT: a stranger's card or park (from Look at a code or the book) opens a read-only "visit" popup on top: a stage with the Pokémon the owner shows, the
 * plate, the numbers and the park's buildings and mood, drawn from the code alone (trainer.js visit()). It has no button that changes anything, and it
 * never touches the visitor's save. No server is involved (docs/park-social-mvp.md, Tier 0).
 * SIGNED CODES (tier 1, signing.js): Share shows your code SIGNED (PPK2, with your trainer id; the key pair is made at the first one and saved with
 * the park); Look and Open check the signature before anything of a signed code is shown, Keep and Visit only work on a code that checked out, and a
 * code that fails the check is not shown at all. Unsigned PPK1 codes still read, marked as unsigned. No server is involved.
 * PUBLISHED PARKS (tier 2, js/park/published.js, the only module here that asks a server anything): "Publish my park" (opt-in, with the line about what becomes
 * public, one publish a day, Stop at any time) and "Look at a code" also takes a TRAINER ID (abcde-fghij): the published card and park are read, checked and
 * shown like any signed code, with Hide this trainer and Report. With no account, no network or a closed server every line says so and the codes keep working.
 * park-ui.js routes the clicks (`handles` / `act`). Every text that comes from a code is HTML-escaped before it is shown.
 */
G.ParkTrainerUI = (() => {
  const P = G.Park;
  const T = () => P.Trainer;
  let u = null;
  let sel = "card"; // what Share shows: 'card' or the id of a park
  let look = null; // { view, code } or { why }: the last code read in "Look at a code"
  let note = ""; // why the last profile edit was refused
  let copied = "";
  let visiting = null; // { view, sid } of the visit popup (a clean view of a code and the trainer id that signed it, or ''), or null
  let signedCodes = {}; // what Share shows by selection: { vjson, code, id, signed } (the code signed for exactly that view)
  let signingNow = {}; // selections being signed
  let lookToken = 0; // a newer look makes an older check's answer stale
  let pub = null; // the last read of Published.status (null: not read yet in this session of the popup)
  let pubLoading = false;
  let pubBusy = false; // a publish or a stop is on its way
  let pubMsg = ""; // what the last publish, stop or report said
  let pubConsent = false; // the box "I understand what becomes public"
  let remote = null; // { id, items: [{ kind, code, view, sid }], active, stale, at }: the published trainer that Look is showing

  function init(helpers) {
    u = helpers;
  }
  const esc = (s) => u.esc(s);
  const reset = () => {
    sel = "card";
    look = null;
    note = "";
    copied = "";
    visiting = null;
    signedCodes = {};
    signingNow = {};
    lookToken++;
    pub = null;
    pubLoading = pubBusy = pubConsent = false;
    pubMsg = "";
    remote = null;
  };

  // ---------------- views ----------------

  const monHtml = (m) => {
    const sp = P.Species.name(m.dex);
    const nm = m.nick || sp;
    return `<span class="pk-tmon" data-dex="${m.dex}">${u.spr(m.dex, 48, { shiny: !!m.shiny, scale: 1 })}
      <b>${esc(nm)}${m.shiny ? ' <span class="pk-chip shiny">Shiny</span>' : ""}</b>
      <small>Lv ${m.lvl}${m.tier ? ` · bond ${m.tier}` : ""}${m.nick ? ` · ${esc(sp)}` : ""}</small></span>`;
  };
  const stat = (k, v) => `<span><b>${esc(String(v))}</b> ${esc(k)}</span>`;

  function cardHtml(v) {
    const c = v.counts;
    const t = P.TrainerConfig.TITLE_BY_ID[v.title];
    return `<div class="pk-card pk-tcard" data-view="card">
      <h3>${esc(v.name)} <span class="pk-chip">${esc(t ? t.name : "Newcomer")}</span></h3>
      ${v.motto ? `<p class="pk-tmotto">“${esc(v.motto)}”</p>` : ""}
      <p class="pk-muted">Rank ${v.rank}: ${esc(P.Economy.rankName(v.rank))}${v.day ? ` · park day ${v.day}` : ""}</p>
      <div class="pk-res">${stat("species owned of " + c.total, c.owned)}${stat("seen", c.seen)}${stat(c.parks === 1 ? "park" : "parks", c.parks)}${stat(c.residents === 1 ? "resident" : "residents", c.residents)}</div>
      <div class="pk-res">${[
        c.shiny && stat("shiny species", c.shiny),
        c.legends && stat(c.legends === 1 ? "legend trail" : "legend trails", c.legends),
        c.research && stat("research nodes", c.research),
        c.staff && stat("staff", c.staff),
        c.hatched && stat("hatched", c.hatched),
        c.expeditions && stat("expeditions", c.expeditions),
        c.achievements && stat("achievements", c.achievements),
      ]
        .filter(Boolean)
        .join("")}</div>
      ${v.partner ? `<h4>Partner</h4><div class="pk-tmons">${monHtml(v.partner)}</div>` : ""}
      ${v.showcase.length ? `<h4>On show</h4><div class="pk-tmons">${v.showcase.map(monHtml).join("")}</div>` : ""}</div>`;
  }

  function parkHtml(v) {
    const b = P.Biomes.get(v.biome);
    const H = P.Habitats;
    const D = P.DecorConfig;
    const m = v.mood;
    return `<div class="pk-card pk-tcard" data-view="park">
      <h3>${esc(v.name)} <span class="pk-chip">${esc(b ? b.name : v.biome)}</span></h3>
      <p class="pk-muted">A park of ${esc(v.owner)} · size ${v.size.step}/${v.size.max} · ${v.residents.count} residents of ${v.residents.species} species</p>
      ${u.bar("Mood", m.overall, `${esc(P.Trainer.moodLabel(m.overall))}`)}
      <p class="pk-muted">Comfort ${m.comfort} · food ${m.food} · safety ${m.safety}</p>
      ${v.buildings.length || v.nursery || v.lab ? `<h4>Buildings</h4><p>${v.buildings.map((id) => `<span class="pk-chip">${esc(H.BUILDINGS[id].name)}</span>`).join(" ")}</p>` : ""}
      ${v.decor.total ? `<h4>Decoration</h4><p class="pk-muted">${v.decor.total} objects${v.decor.top.length ? ": " + v.decor.top.map((d) => `${esc(D.ITEMS[d.id].name)} ×${d.n}`).join(", ") : ""}</p>` : ""}
      ${v.residents.featured.length ? `<h4>Residents</h4><div class="pk-tmons">${v.residents.featured.map(monHtml).join("")}</div>` : ""}</div>`;
  }
  const viewHtml = (v) => (v.kind === "card" ? cardHtml(v) : parkHtml(v));

  // ---------------- the visit (read-only) ----------------

  /** The visit of a view: a stage with the shown Pokémon, the plate, the numbers. Everything comes from `T().visit(view)`; nothing here can change a save. */
  function visitHtml(vis) {
    const view = vis && vis.view;
    const m = T().visit(view);
    if (!m) return `<p class="pk-muted">There is nothing to visit.</p>`;
    const look = m.kind === "park" ? (P.Biomes.get(m.park.biome) || {}).look : null;
    const sky = look ? look.sky : ["#8fd0ff", "#e9f7ff"];
    const ground = look ? look.ground : "#3e7a39";
    const stage = `<div class="pk-vstage" role="img" aria-label="${esc(m.name)}" style="background:linear-gradient(180deg,${sky[0]} 0%,${sky[1]} 58%,${ground} 58%,${ground} 100%)">${
      m.highlights.length
        ? m.highlights
            .map((h) => `<span class="pk-vmon" data-dex="${h.mon.dex}" title="${esc(h.why)}">${u.spr(h.mon.dex, 64, { shiny: !!h.mon.shiny, scale: 1 })}<small>${esc(h.mon.nick || P.Species.name(h.mon.dex))}</small></span>`)
            .join("")
        : `<span class="pk-vempty">Nobody is out to meet you today.</span>`
    }</div>`;
    const who =
      m.kind === "card"
        ? `<h3>${esc(m.name)} <span class="pk-chip">${esc(m.titleName)}</span></h3>${m.motto ? `<p class="pk-tmotto">“${esc(m.motto)}”</p>` : ""}
           <p class="pk-muted">Rank ${m.rank}: ${esc(m.rankName)}${m.day ? ` · park day ${m.day}` : ""}</p>`
        : `<h3>${esc(m.name)} <span class="pk-chip">${esc((P.Biomes.get(m.park.biome) || {}).name || m.park.biome)}</span></h3>
           <p class="pk-muted">A park of ${esc(m.owner)} · size ${m.park.size.step}/${m.park.size.max}</p>`;
    const park = m.park
      ? `${u.bar("Mood", m.park.mood.overall, esc(m.park.moodLabel))}
         ${m.park.buildings.length || m.park.nursery || m.park.lab ? `<h4>Buildings</h4><p>${m.park.buildings.map((id) => `<span class="pk-chip">${esc(P.Habitats.BUILDINGS[id].name)}</span>`).join(" ")}</p>` : ""}
         ${m.park.decor.total ? `<h4>Decoration</h4><p class="pk-muted">${m.park.decor.total} objects${m.park.decor.top.length ? ": " + m.park.decor.top.map((d) => `${esc(P.DecorConfig.ITEMS[d.id].name)} ×${d.n}`).join(", ") : ""}</p>` : ""}`
      : "";
    const shown = m.highlights.length ? `<h4>${m.kind === "card" ? "Shown by " + esc(m.name) : "Residents you can meet"}</h4>` : "";
    return `<div class="pk-visit" data-visit="${m.kind}">
      <p class="pk-vro" role="note"><b>Read-only visit.</b> You can only look. Nothing here can be changed, taken or sent, and your own game is not touched.</p>
      <p class="pk-muted" data-visit-trust="${vis.sid ? "signed" : "unsigned"}">${vis.sid ? `<span class="pk-chip ok">Signed by trainer <span translate="no">${esc(P.Signing.showId(vis.sid))}</span></span>` : `<span class="pk-chip">Unsigned code</span> An older kind of code: anyone could have written it.`}</p>
      ${stage}
      <div class="pk-card pk-tcard">${who}
        <div class="pk-res">${m.stats.map(([k, n]) => stat(k, n)).join("")}</div>
        ${park}${shown}
        ${m.highlights.length ? `<div class="pk-tmons">${m.highlights.map((h) => monHtml(h.mon)).join("")}</div>` : ""}</div>
      <div class="pk-actions"><button type="button" class="btn gold" data-act="popup-close">Leave</button></div></div>`;
  }

  // ---------------- the popup ----------------

  function profileCard(p) {
    const pr = T().get(p);
    const titles = T().titles(p);
    const residents = p.residents
      .slice()
      .sort((a, b) => b.friend - a.friend || b.lvl - a.lvl || a.id - b.id)
      .slice(0, 24);
    const shown = new Set(pr.showcase);
    // The ones on show come first even when they are not among the 24 best friends.
    for (const id of pr.showcase) {
      const r = p.residents.find((x) => x.id === id);
      if (r && !residents.includes(r)) residents.unshift(r);
    }
    const L = P.TrainerConfig.LIMITS;
    return `<div class="pk-card" id="pk-tprofile"><h3>Your profile</h3>
      <div class="pk-nick"><label for="pk-tname" class="pk-nick-l">Name</label>
        <div class="pk-rename"><input id="pk-tname" class="field" data-keep maxlength="${L.name}" value="${esc(pr.name)}" placeholder="Trainer" autocomplete="off" spellcheck="false"></div>
        <label for="pk-tmotto" class="pk-nick-l">Motto</label>
        <div class="pk-rename"><input id="pk-tmotto" class="field" data-keep maxlength="${L.motto}" value="${esc(pr.motto)}" placeholder="A few words about you" autocomplete="off" spellcheck="false">
          <button type="button" class="btn small" data-act="trainer-save">Save</button></div>
        <p class="pk-muted" id="pk-tnote" ${note ? 'role="alert"' : ""}>${note ? `<span class="pk-nick-err">${esc(note)}</span>` : `Up to ${L.name} and ${L.motto} letters, numbers and spaces. It is only shown on the codes you share.`}</p></div>
      <h4>Title</h4>
      <div class="pk-ttitles" role="group" aria-label="Title">${titles
        .map((t) =>
          t.earned
            ? `<button type="button" class="btn small ${pr.title === t.id ? "gold" : "ghost"}" data-act="trainer-title" data-id="${t.id}" aria-pressed="${pr.title === t.id}" title="${esc(t.text)}">${esc(t.name)}</button>`
            : `<button type="button" class="btn small ghost" disabled title="${esc(t.text)}">${esc(t.name)} ${t.have}/${t.need}</button>`,
        )
        .join(" ")}</div>
      <h4>On show <span class="pk-muted">(${pr.showcase.length} of ${L.showcase})</span></h4>
      <div class="pk-ttitles" role="group" aria-label="Pokémon on show">${
        residents.length
          ? residents
              .map((r) => `<button type="button" class="btn small ${shown.has(r.id) ? "gold" : "ghost"}" data-act="trainer-show" data-id="${r.id}" aria-pressed="${shown.has(r.id)}">${esc(P.nameOf(r))}</button>`)
              .join(" ")
          : '<span class="pk-muted">No Pokémon live in your parks yet.</span>'
      }</div></div>`;
  }

  /**
   * The code Share shows for the selection: the SIGNED one made for exactly this view (it is made in the background the first time and after every
   * change of the view), else the unsigned older code while the browser cannot sign. → { r (the share result), code, signed, id, pending }
   */
  function sharing(p) {
    const r = T().share(p, sel === "card" ? "card" : "park", sel);
    if (!r.ok) return { r, code: "", signed: false, id: "", pending: false };
    if (!P.Signing || !P.Signing.available()) return { r, code: r.code, signed: false, id: "", pending: false };
    const vjson = JSON.stringify(r.view);
    const have = signedCodes[sel];
    if (have && have.vjson === vjson) return { r, code: have.code, signed: have.signed, id: have.id, pending: false };
    if (!signingNow[sel]) {
      const mine = sel;
      signingNow[mine] = true;
      T()
        .shareSigned(p, mine === "card" ? "card" : "park", mine)
        .then((res) => {
          delete signingNow[mine];
          if (!res.ok) return;
          signedCodes[mine] = { vjson: JSON.stringify(res.view), code: res.code, id: res.id || "", signed: !!res.signed };
          if (res.created) u.changed(); // a new key pair is part of the save
          else u.render();
        })
        .catch(() => delete signingNow[mine]);
    }
    return { r, code: "", signed: false, id: "", pending: true };
  }

  function shareCard(p) {
    if (sel !== "card" && !p.parks.some((k) => k.id === sel)) sel = "card";
    const sh = sharing(p);
    const r = sh.r;
    const chips = [`<button type="button" class="btn small ${sel === "card" ? "gold" : "ghost"}" data-act="trainer-sel" data-id="card" aria-pressed="${sel === "card"}">Trainer card</button>`]
      .concat(
        p.parks.map(
          (k) =>
            `<button type="button" class="btn small ${sel === k.id ? "gold" : "ghost"}" data-act="trainer-sel" data-id="${esc(k.id)}" aria-pressed="${sel === k.id}">${esc(k.name)}</button>`,
        ),
      )
      .join(" ");
    return `<div class="pk-card" id="pk-tshare"><h3>Share</h3>
      <p class="pk-muted">A code is a picture of your card or of one park at this moment. Anyone can read it in their own game; it holds no coins, items or Pokémon, and nobody gains anything from it.</p>
      <div class="pk-ttitles" role="group" aria-label="What to share">${chips}</div>
      ${r.ok ? viewHtml(r.view) : ""}
      ${
        r.ok && sh.pending
          ? `<p class="pk-muted" data-signing role="status">Making your signed code…</p>
        <div class="pk-actions"><button type="button" class="btn small ghost" data-act="trainer-image">Save picture</button></div>`
          : r.ok
            ? `<label for="pk-tcode" class="pk-nick-l">Code</label>
        <textarea id="pk-tcode" class="field pk-tcode" readonly rows="4" spellcheck="false" aria-describedby="pk-tcopied">${esc(sh.code)}</textarea>
        <p class="pk-muted" data-signed="${sh.signed ? "yes" : "no"}">${
          sh.signed
            ? `Signed with your trainer id <b translate="no">${esc(P.Signing.showId(sh.id))}</b>. The same id is on every code you share, and it changes only if you lose your save.`
            : "Signatures are not available in this browser: this code is unsigned."
        }</p>
        <div class="pk-actions"><button type="button" class="btn small" data-act="trainer-copy">Copy code</button>
          <button type="button" class="btn small ghost" data-act="trainer-image">Save picture</button></div>
        <p class="pk-muted" id="pk-tcopied" role="status">${esc(copied)}</p>`
            : `<p class="pk-muted">${esc(r.why || "")}</p>`
      }</div>`;
  }

  // ---------------- publish my park (tier 2) ----------------

  const when = (ms) => {
    try {
      return new Date(ms).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
    } catch (e) {
      return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
    }
  };
  const REASON_LABEL = { offensive: "Offensive", impersonation: "Impersonation", spam: "Spam", other: "Something else" };
  /** The park a publish shows with the card: the one chosen in Share, else the first. */
  const pubPark = (p) => (p.parks.some((k) => k.id === sel) ? sel : p.parks[0].id);

  function publishCard(p) {
    const PB = P.Published;
    if (!PB) return "";
    const a = PB.availability();
    const head = `<h3>Publish my park</h3>`;
    if (!a.ok) return `<div class="pk-card" id="pk-tpublish" data-publish="unavailable">${head}<p class="pk-muted">${esc(a.why)}</p></div>`;
    if (!pub && !pubLoading) {
      pubLoading = true;
      PB.status(p).then((st) => {
        pubLoading = false;
        pub = st;
        u.render();
      });
    }
    const id = T().ownId(p);
    const parkName = (p.parks.find((k) => k.id === pubPark(p)) || {}).name || "";
    const now = PB.nowMs();
    const wait = pub && pub.nextAt && now < pub.nextAt;
    const privacy = `<p class="pk-muted" data-publish-privacy>Publishing puts a signed copy of your trainer card (name, motto, title, rank, counts, your partner and the Pokémon you show) and of the park you choose (its name, biome, size, buildings, decoration totals, a few residents and the mood) where anyone who knows your trainer id can read it. There is no list and no search, and nobody can change it. Your email and your account name are not in it; your account id is kept in a private record that only you and the site owner can read, and it is never shown. You can stop at any time and the public copy is deleted at once (also when you delete your account). It is one update a day.</p>`;
    const state = !pub
      ? `<p class="pk-muted" role="status" data-publish-state="loading">Checking…</p>`
      : pub.ok === false
        ? `<p class="pk-muted" role="status" data-publish-state="error">${esc(pub.why || "")}</p>`
        : pub.published
          ? `<p class="pk-muted" data-publish-state="on"><span class="pk-chip ok">Published</span> ${pub.at ? `<span>Last update ${esc(when(pub.at))}.</span> ` : ""}<span>Others find you with the trainer id</span> <b translate="no">${esc(P.Signing.showId(pub.id))}</b>. ${wait ? `<span>The next update opens ${esc(when(pub.nextAt))}.</span>` : ""}</p>`
          : `<p class="pk-muted" data-publish-state="off"><span>Not published.</span> ${id ? "" : "<span>Your trainer id is made with your first signed code.</span> "}${wait ? `<span>You can publish again ${esc(when(pub.nextAt))}.</span>` : ""}</p>`;
    const can = pub && pub.ok !== false;
    return `<div class="pk-card" id="pk-tpublish" data-publish="${pub && pub.published ? "on" : "off"}">${head}
      <p class="pk-muted">Opt in to let other trainers visit your park by your trainer id, without a code. Nothing is published until you press the button.</p>
      ${privacy}
      ${state}
      <p class="pk-muted"><span>Shown with your card:</span> <b>${esc(parkName)}</b> <span>(choose another park with the buttons in Share)</span></p>
      <label class="pk-check"><input type="checkbox" id="pk-tpubok" data-act="trainer-pub-consent" ${pubConsent ? "checked" : ""}> I understand what becomes public.</label>
      <div class="pk-actions"><button type="button" class="btn small gold" data-act="trainer-publish" ${can && pubConsent && !pubBusy && !wait ? "" : "disabled"}>${pub && pub.published ? "Update my published park" : "Publish my park"}</button>
        ${pub && pub.published ? `<button type="button" class="btn small ghost" data-act="trainer-unpublish" ${pubBusy ? "disabled" : ""}>Stop publishing</button>` : ""}</div>
      <p class="pk-muted" id="pk-tpubmsg" role="status" data-publish-msg>${esc(pubMsg)}</p></div>`;
  }

  /** What Look shows under a published trainer: which of the two codes, the saved-copy note, Hide this trainer and Report. */
  function remoteHtml() {
    if (!remote || !look || !look.remote) return "";
    const tabs =
      remote.items.length > 1
        ? `<div class="pk-ttitles" role="group" aria-label="Card or park">${remote.items
            .map((it, i) => `<button type="button" class="btn small ${remote.active === i ? "gold" : "ghost"}" data-act="trainer-remote-tab" data-id="${i}" aria-pressed="${remote.active === i}">${it.kind === "card" ? "Trainer card" : "Park"}</button>`)
            .join(" ")}</div>`
        : "";
    const reasons = P.TrainerConfig.PUBLISH.reasons;
    return `<div data-remote="${esc(remote.id)}">
      <p class="pk-muted"><span>Published by trainer</span> <b translate="no">${esc(P.Signing.showId(remote.id))}</b>. ${remote.at ? `<span>Last update ${esc(when(remote.at))}.</span> ` : ""}${remote.stale ? `<b>This is a copy saved on this device: the server could not be reached.</b>` : ""}</p>
      ${tabs}
      <div class="pk-actions"><button type="button" class="btn small ghost" data-act="trainer-mute">Hide this trainer</button>
        <label for="pk-treason" class="pk-nick-l">Report</label>
        <select id="pk-treason" class="field" data-keep>${reasons.map((r) => `<option value="${r}">${REASON_LABEL[r] || r}</option>`).join("")}</select>
        <button type="button" class="btn small ghost" data-act="trainer-report">Send report</button></div></div>`;
  }

  /** Looks a trainer id up: one read, checked like any signed code. */
  function lookRemote(id) {
    const mine = ++lookToken;
    remote = null;
    look = { checking: true };
    u.render();
    return P.Published.lookup(id).then((r) => {
      if (mine !== lookToken) return; // another look came meanwhile
      if (!r.ok) {
        look = { why: r.why, mutedId: r.kind === "muted" ? r.id : "" };
        return u.render();
      }
      remote = { id: r.id, items: r.items, active: 0, stale: r.stale, at: r.at };
      showRemote();
    });
  }
  function showRemote() {
    const it = remote.items[remote.active];
    look = { view: it.view, code: it.code, trust: "ok", sid: it.sid, remote: true };
    u.render();
  }

  /** The chip that says what is known about the maker of a code. */
  const trustHtml = (l) =>
    l.trust === "checking"
      ? `<p class="pk-muted" data-trust="checking" role="status">Checking the signature…</p>`
      : l.trust === "ok"
        ? `<p class="pk-muted" data-trust="ok"><span class="pk-chip ok">Signed by trainer <span translate="no">${esc(P.Signing.showId(l.sid))}</span></span> The signature is good, so the code was made by this trainer and was not changed. It does not prove that the park is honest.</p>`
        : `<p class="pk-muted" data-trust="unsigned"><span class="pk-chip">Unsigned code</span> An older kind of code: anyone could have written it.</p>`;

  function lookCard() {
    const res = look
      ? look.checking
        ? `<p class="pk-muted" role="status" data-remote-checking>Looking for that trainer…</p>`
        : look.view
        ? `${look.trust === "checking" ? "" : viewHtml(look.view)}${trustHtml(look)}${
            look.trust === "checking"
              ? ""
              : `<div class="pk-actions"><button type="button" class="btn small gold" data-act="trainer-visit" data-id="look">Visit</button><button type="button" class="btn small" data-act="trainer-keep">Keep in my book</button></div>`
          }${remoteHtml()}`
        : `<p class="pk-nick-err" role="alert">${esc(look.why)}</p>${look.mutedId ? `<div class="pk-actions"><button type="button" class="btn small" data-act="trainer-unmute" data-id="${esc(look.mutedId)}">Show this trainer again</button></div>` : ""}`
      : "";
    return `<div class="pk-card" id="pk-tlook"><h3>Look at a code</h3>
 <p class="pk-muted">Paste the code of another trainer's card or park, or type a trainer id (like abcde-fghij) to visit a park its trainer published. Reading it only shows it: nothing in your game changes.</p>
      <label for="pk-timport" class="pk-nick-l">Code or trainer id</label>
      <textarea id="pk-timport" class="field pk-tcode" data-keep rows="3" spellcheck="false" placeholder="PPK2-… or abcde-fghij" maxlength="${P.TrainerConfig.LIMITS.code + 200}"></textarea>
      <div class="pk-actions"><button type="button" class="btn small" data-act="trainer-look">Look</button></div>
      ${res}</div>`;
  }

  function bookCard(p) {
    const list = T().book(p);
    const L = P.TrainerConfig.LIMITS;
    return `<div class="pk-card" id="pk-tbook"><h3>Trainer book <span class="pk-muted">${list.length} of ${L.book}</span></h3>
      ${
        list.length
          ? `<ul class="pk-list">${list
              .map((e) => {
                const v = e.view;
                const what = v.kind === "card" ? `${esc(v.name)} · rank ${v.rank}, ${v.counts.owned} species` : `${esc(v.name)} · ${esc(P.Biomes.get(v.biome).name)} park of ${esc(v.owner)}`;
                return `<li class="pk-tbook-row" data-index="${e.index}"><span class="grow">${what} <span class="pk-muted">kept on park day ${e.day}</span></span>
                  ${e.sid ? `<span class="pk-chip ok" title="Signed by trainer ${esc(P.Signing.showId(e.sid))}">Signed</span>` : ""}
                  <button type="button" class="btn small gold" data-act="trainer-visit" data-id="${e.index}">Visit</button>
                  <button type="button" class="btn small" data-act="trainer-open" data-id="${e.index}">Open</button>
                  <button type="button" class="btn small ghost" data-act="trainer-forget" data-id="${e.index}" aria-label="Remove ${what.replace(/<[^>]*>/g, "")} from the book">Remove</button></li>`;
              })
              .join("")}</ul>`
          : `<p class="pk-muted">Empty. Keep a code you looked at and it waits here, up to ${L.book} of them.</p>`
      }</div>`;
  }

  function body() {
    const p = u.park();
    return `<div class="pk-trainer">${cardHtml(T().card(p))}${profileCard(p)}${shareCard(p)}${publishCard(p)}${lookCard()}${bookCard(p)}</div>`;
  }

  const POPUPS = {
    trainer: { title: "Trainer card", icon: "account", dismissOutside: true, body: () => body() },
    visit: { title: "Visit", icon: "account", dismissOutside: true, body: () => visitHtml(visiting) },
  };

  /** The entry in the Account popup: the only way in, so the bar keeps its seven launchers. */
  function accountCard(p) {
    const pr = T().get(p);
    return `<div class="pk-card" data-trainer-card><h3>Trainer card</h3>
      <p class="pk-muted">${esc(pr.shown)} · your name, a title and the Pokémon you like to show, and a code to share a picture of your card or of a park. Nothing in a code is worth anything.</p>
      <div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="trainer">Open trainer card</button></div></div>`;
  }

  // ---------------- the picture ----------------

  /** The share view drawn as a picture (text and bars only: no Pokémon art, so a file:// page can still save it). → the canvas, or null. */
  function picture(view) {
    const lines = T().summary(view);
    const cv = document.createElement("canvas");
    const W = 720;
    const H = 150 + lines.length * 32 + (view.kind === "park" ? 70 : 0);
    cv.width = W;
    cv.height = H;
    const g = cv.getContext && cv.getContext("2d");
    if (!g) return null;
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#27483f");
    grad.addColorStop(1, "#14222a");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#d9b95b";
    g.lineWidth = 4;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = "#d9b95b";
    g.font = "bold 18px system-ui, sans-serif";
    g.fillText(view.kind === "card" ? "POKÉMON PARK · TRAINER CARD" : "POKÉMON PARK · PARK SNAPSHOT", 32, 46);
    g.fillStyle = "#ffffff";
    g.font = "bold 30px system-ui, sans-serif";
    g.fillText(lines[0] || "", 32, 92, W - 64);
    g.font = "20px system-ui, sans-serif";
    let y = 132;
    for (const line of lines.slice(1)) {
      g.fillStyle = "#e6efe9";
      g.fillText(line, 32, y, W - 64);
      y += 32;
    }
    if (view.kind === "park") {
      const m = view.mood;
      [["Comfort", m.comfort], ["Food", m.food], ["Safety", m.safety]].forEach(([k, v], i) => {
        const x = 32 + i * 220;
        g.fillStyle = "#e6efe9";
        g.font = "16px system-ui, sans-serif";
        g.fillText(`${k} ${v}`, x, y + 14);
        g.fillStyle = "#0b1318";
        g.fillRect(x, y + 22, 190, 12);
        g.fillStyle = v < 35 ? "#d86a6a" : v < 60 ? "#d9b95b" : "#6fcf8f";
        g.fillRect(x, y + 22, Math.round((190 * v) / 100), 12);
      });
    }
    return cv;
  }
  const fileName = (view) => "pokemon-park-" + (view.kind === "card" ? "card-" + view.name : "park-" + view.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".png";

  function savePicture(view) {
    let cv = null;
    try {
      cv = picture(view);
    } catch (e) {
      cv = null;
    }
    if (!cv || !cv.toBlob) return u.toast("Pictures cannot be made here. Copy the code instead.");
    cv.toBlob((blob) => {
      if (!blob) return u.toast("Pictures cannot be made here. Copy the code instead.");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName(view);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      u.toast("Picture saved.");
    }, "image/png");
  }

  function copyCode(code) {
    const done = () => {
      copied = "Code copied.";
      u.render();
    };
    const fail = () => {
      const ta = document.getElementById("pk-tcode");
      if (ta) {
        ta.focus();
        ta.select();
      }
      copied = "Select the code and copy it with Ctrl+C.";
      u.render();
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(code).then(done, fail);
    } catch (e) {
      /* fall through to the manual way */
    }
    fail();
  }

  // ---------------- clicks ----------------

  /**
   * Shows a decoded code in "Look at a code": an unsigned one at once; a SIGNED one only after its signature checked out (until then a
   * "Checking…" line, and a code that fails is never shown). `code` is the text to keep (null: the one that was pasted).
   */
  function openCode(d, code) {
    const mine = ++lookToken;
    if (!d.ok) {
      look = { why: d.why };
      return u.render();
    }
    if (!d.signed) {
      look = { view: d.view, code: code || T().encode(d.view), trust: "unsigned", sid: "" };
      return u.render();
    }
    const text = (code || value("pk-timport")).replace(/\s+/g, "");
    look = { view: d.view, code: text, trust: "checking", sid: d.signed.id };
    u.render();
    return T()
      .verify(d)
      .then((v) => {
        if (mine !== lookToken) return; // another code was looked at meanwhile
        look = v.ok ? { view: d.view, code: text, trust: "ok", sid: v.id } : { why: v.why };
        u.render();
      });
  }

  const ACTS = new Set(["trainer-pub-consent", "trainer-publish", "trainer-unpublish", "trainer-remote-tab", "trainer-mute", "trainer-unmute", "trainer-report", "trainer-visit", "trainer-save", "trainer-title", "trainer-show", "trainer-sel", "trainer-copy", "trainer-image", "trainer-look", "trainer-keep", "trainer-open", "trainer-forget"]);
  const handles = (a) => ACTS.has(a);
  const value = (id) => {
    const el = document.getElementById(id);
    return el ? el.value : "";
  };

  function act(a, el) {
    const p = u.park();
    const id = el && el.getAttribute ? el.getAttribute("data-id") : null;
    switch (a) {
      case "trainer-save": {
        const r = T().setProfile(p, { name: value("pk-tname"), motto: value("pk-tmotto") });
        note = r.ok ? "" : r.why;
        if (!r.ok) return u.render();
        u.toast("Profile saved.");
        return u.changed();
      }
      case "trainer-title": {
        const r = T().setProfile(p, { title: id });
        if (!r.ok) return u.toast(r.why);
        return u.changed();
      }
      case "trainer-show": {
        const r = T().toggleShowcase(p, id);
        if (!r.ok) return u.toast(r.why);
        return u.changed();
      }
      case "trainer-sel":
        sel = id || "card";
        copied = "";
        return u.render();
      case "trainer-copy": {
        const sh = sharing(p); // the signed code when it is ready, else the unsigned one
        return sh.r.ok && sh.code ? copyCode(sh.code) : u.toast(sh.r.why || "Your signed code is being made.");
      }
      case "trainer-image": {
        const r = T().share(p, sel === "card" ? "card" : "park", sel);
        return r.ok ? savePicture(r.view) : u.toast(r.why);
      }
      case "trainer-look": {
        const tid = P.Published ? P.Published.idFromInput(value("pk-timport")) : "";
        return tid ? lookRemote(tid) : openCode(T().decode(value("pk-timport")), null);
      }
      case "trainer-pub-consent":
        pubConsent = !pubConsent;
        return u.render();
      case "trainer-publish": {
        if (pubBusy || !P.Published) return;
        pubBusy = true;
        pubMsg = "Publishing…";
        u.render();
        return P.Published.publish(p, pubPark(p), { consent: pubConsent }).then((r) => {
          pubBusy = false;
          pub = null; // read again
          pubMsg = r.ok ? `Published. Others can visit you with the trainer id ${P.Signing.showId(r.id)}.` : r.why;
          if (r.ok) pubConsent = false;
          return r.created ? u.changed() : u.render(); // a new key pair is part of the save
        });
      }
      case "trainer-unpublish": {
        if (pubBusy || !P.Published) return;
        pubBusy = true;
        pubMsg = "Stopping…";
        u.render();
        return P.Published.unpublish(p).then((r) => {
          pubBusy = false;
          pub = null;
          pubMsg = r.ok ? "Stopped. Your public copy is deleted." : r.why;
          u.render();
        });
      }
      case "trainer-remote-tab":
        if (!remote || !remote.items[+id]) return;
        remote.active = +id;
        return showRemote();
      case "trainer-mute": {
        if (!remote) return;
        P.Published.mute(remote.id);
        remote = null;
        look = { why: "Hidden on this device. You will not see this trainer until you show them again.", mutedId: "" };
        return u.render();
      }
      case "trainer-unmute":
        if (id) P.Published.unmute(id);
        look = null;
        return u.render();
      case "trainer-report": {
        if (!remote) return;
        const rid = remote.id;
        return P.Published.report(rid, value("pk-treason")).then((r) => {
          u.toast(r.ok ? "Thank you. The report was sent." : r.why);
        });
      }
      case "trainer-keep": {
        if (!look || !look.view || look.trust === "checking") return;
        const r = T().keep(p, look.code, { verified: look.trust === "ok" });
        if (!r.ok) return u.toast(r.why);
        u.toast(r.replaced ? "Updated in your book." : "Kept in your book.");
        return u.changed();
      }
      case "trainer-visit": {
        // from the code just read ('look', already checked) or an entry of the book (a signed one is checked again now): the view is a clean copy of
        // what the code said, kept only while the popup is open
        if (id === "look") {
          if (!look || !look.view || look.trust === "checking") return;
          visiting = { view: JSON.parse(JSON.stringify(look.view)), sid: look.trust === "ok" ? look.sid : "" };
          return u.push("visit");
        }
        const e = T().book(p).find((x) => String(x.index) === String(id));
        if (!e) return;
        if (!e.sid) {
          visiting = { view: JSON.parse(JSON.stringify(e.view)), sid: "" };
          return u.push("visit");
        }
        return T()
          .verify(T().decode(e.code))
          .then((v) => {
            if (!v.ok) return u.toast(v.why);
            visiting = { view: JSON.parse(JSON.stringify(e.view)), sid: v.signed ? v.id : "" };
            u.push("visit");
          });
      }
      case "trainer-open": {
        const e = T().book(p).find((x) => String(x.index) === String(id));
        if (e) openCode(T().decode(e.code), e.code);
        return;
      }
      case "trainer-forget": {
        const r = T().forget(p, id);
        if (!r.ok) return u.toast(r.why);
        return u.changed();
      }
    }
  }

  return { init, POPUPS, accountCard, handles, act, reset };
})();
