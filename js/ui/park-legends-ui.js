/* ============ park-legends-ui.js — Pokemon Park: the legend trails and the trust scene, the park's screens ============
 * Draws what js/park/legends.js decides (rules and numbers: legends.js, legends-config.js; design doc 9.3 and 10.4):
 *   - the stacked popup "Legend trails": ten legend trails and the mythical ones as cards grouped by biome wave, each with its state (locked
 *     with the reason, available, in progress with the five steps and the clue collage, "the guardian answers", waiting at the edge of the park,
 *     done), reached from the Expedition popup, the Pokédex popup and the Park popup
 *   - the cards of those three popups, the bar's alert ("the guardian answers" / "a legend trail step is ready") and the guardian's tags
 *   - THE TRUST SCENE over the walk: a story panel, three round cards (each with its effect on Trust and why), Step back, the Trust meter and
 *     the reasons; it follows the catch scene's conventions (notes on hover and focus, keyboard, 44 px touch, reduced motion)
 * The page that routes clicks is park-ui.js (it calls init, act, sceneHtml, the cards and alertEntry); nothing here changes a rule.
 */
G.ParkLegendsUI = (() => {
  const P = G.Park;
  const L = () => P.Legends;
  const C = () => P.LegendsConfig;
  const S = () => P.Species;
  let u = null; // the helpers of park-ui.js (set by init)
  const esc = (s) => u.esc(s);
  const snd = (name, data) => P.Audio && P.Audio.onEvent(name, data);
  const seen = {}; // trail id -> the key of what the player last looked at in the popup (the bar's alert is for what changed since)

  function init(helpers) {
    u = helpers;
  }

  // ---------------- small pieces ----------------

  const crown = (s = 16) => u.ico("icon-legend", s, "", "crown");
  /** The picture of a clue fragment: its own art when delivered (icons/clue-<kind>), else the icon the table names. */
  const clueIco = (k, s = 20) => u.ico("clue-" + k.id, s, "", k.icon);
  const pct = (v) => Math.round(v * 100);
  const stateText = { locked: "Locked", available: "Ready to start", progress: "In progress", answers: "The guardian answers", waiting: "Waiting at the edge of the park", done: "Guardian of the park" };
  const stateCls = { locked: "", available: "gold", progress: "", answers: "gold", waiting: "ok", done: "ok" };

  /** A labelled progress bar (never colour alone: the numbers are in words). */
  function bar(frac, label, cls = "") {
    const v = pct(frac);
    return `<div class="pk-req-prog pk-lg-prog"><div class="pk-req-bar ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}" aria-label="${esc(label)}"><i style="width:${v}%"></i></div><b>${esc(label)}</b></div>`;
  }
  const chip = (ok, text) => `<span class="pk-chip ${ok ? "ok" : "no"}">${esc(text)}: ${ok ? "met" : "not yet"}</span>`;

  // ---------------- the clue collage ----------------

  /** The clue fragments of a trail as a collage: found ones are tilted pieces with a picture, the others dashed outlines that say how to get them. */
  function collage(cl) {
    return `<ul class="pk-lg-clues" role="list" aria-label="Clue fragments: ${cl.have} of ${cl.need} needed, ${cl.kinds.length} kinds exist">${cl.kinds
      .map(
        (k, i) =>
          `<li class="pk-lg-clue ${k.got ? "got" : ""}" data-clue="${k.id}" data-got="${k.got ? 1 : 0}" style="--tilt:${((i * 37) % 9) - 4}deg" title="${esc(k.got ? k.title : k.get)}"><span class="pk-lg-clue-i" aria-hidden="true">${k.got ? clueIco(k, 22) : "?"}</span><b>${esc(k.title)}</b><small>${esc(k.got ? "Found" : k.get)}</small></li>`,
      )
      .join("")}</ul>`;
  }

  // ---------------- one step, one card ----------------

  function objectivesHtml(c) {
    return `<ul class="pk-lg-objs">${c.objectives
      .map((o) => `<li class="${o.done ? "done" : ""}" data-obj="${o.id}" data-done="${o.done ? 1 : 0}"><span class="pk-lg-obj-t">${o.done ? u.ico("check", 14, "Done") : ""} ${esc(o.title)}</span>${bar(o.frac, o.done ? "Done" : `${o.have} of ${o.need}`)}${o.note ? `<small class="pk-muted">${esc(o.note)}</small>` : ""}</li>`)
      .join("")}</ul>`;
  }

  function stepsHtml(c) {
    return `<ol class="pk-lg-steps">${c.steps
      .map((s) => {
        const extra = s.id === "restore" && c.stage >= 1 ? objectivesHtml(c) : s.id === "clues" && c.stage >= 1 ? collage(c.clues) : "";
        const live = s.id === "gate" && c.state === "locked" ? gateHtml(c) : "";
        return `<li class="pk-lg-step ${s.done ? "done" : ""}" data-step="${s.id}" data-done="${s.done ? 1 : 0}"><div class="pk-lg-step-h"><span class="pk-lg-n" aria-hidden="true">${s.done ? "✓" : s.n}</span><b>${esc(s.title)}</b><span class="pk-chip ${s.done ? "ok" : ""}">${s.done ? "Done" : "To do"}</span></div>
          <p class="pk-muted pk-lg-step-d">${esc(s.detail)}</p>${s.done || s.id === "gate" || s.id === "answer" ? "" : bar(s.frac, `${pct(s.frac)}%`)}${live}${extra}</li>`;
      })
      .join("")}</ol>`;
  }

  /** The gate of a locked trail: the three conditions and the live regional research. */
  function gateHtml(c) {
    const g = c.gate;
    return `<div class="pk-lg-gate"><div class="pk-size-steps">${chip(g.rank.ok, `Rank ${g.rank.need}, ${g.rank.name}`)}${chip(g.park.ok, `A ${g.park.name} park`)}${chip(g.research.ok, `${g.research.need}% of the region studied`)}</div>
      ${bar(Math.min(1, g.research.pct / Math.max(1, g.research.need)), `Regional research ${g.research.pct}% (${g.research.seen} of ${g.research.total} species seen or owned)`)}</div>`;
  }

  /** What waits at the edge of the park: the three things the habitat needs, each as a line with its words. */
  function habitatHtml(c) {
    const h = c.habitat;
    const line = (x, k) => `<li class="${x.ok ? "done" : ""}" data-hab="${k}" data-done="${x.ok ? 1 : 0}">${x.ok ? u.ico("check", 14, "Done") : u.ico("lock", 14, "Missing")} ${esc(x.text)}</li>`;
    return `<ul class="pk-lg-hab">${line(h.shrine, "shrine")}${line(h.space, "space")}${line(h.health, "health")}</ul>`;
  }

  // ---------------- one trail ----------------

  function cardHtml(c, p) {
    const gd = S().get(c.dex);
    const locked = c.state === "locked";
    const sil = locked ? " silhouette" : "";
    const known = P.Dex.stateOf(p, c.dex) !== "unknown";
    const sprite = `<span class="pk-lg-sprite${sil}" aria-hidden="true">${u.spr(c.dex, 64, { scale: 2, h: 60, dir: 6 })}</span>`;
    const head = `<div class="pk-lg-head">${sprite}<div class="grow"><h4>${crown(16)} ${esc(c.name)}</h4>
        <p class="pk-muted">${esc(c.tierName)} · guardian ${esc(c.guardian)} ${G.UI.typeChips(c.types)}</p></div>
        <span class="pk-chip ${stateCls[c.state]}" data-trail-state>${esc(stateText[c.state])}</span></div>`;
    let body = "";
    if (c.state === "locked") body = `<p class="pk-lg-why" data-why-locked>${u.ico("lock", 14, "Locked")} ${esc(c.why)}</p>${gateHtml(c)}`;
    else if (c.state === "available")
      body = `<p>${esc(c.story[2])}</p><div class="pk-lg-gate"><div class="pk-size-steps">${chip(true, `Rank ${c.rank}`)}${chip(true, `A ${c.biomeName} park`)}${chip(true, `${c.gate.research.need}% studied`)}</div></div>
        <div class="pk-actions"><button type="button" class="btn gold" data-act="legend-start" data-arg="${c.id}">Start the trail</button></div>
        <p class="pk-muted">Starting writes down where you are: only what you do from now on counts.</p>`;
    else if (c.state === "progress") body = stepsHtml(c);
    else if (c.state === "answers")
      body = `${stepsHtml(c)}<div class="pk-lg-answer" data-answer><p><b>${esc(c.guardian)} answers.</b> Steps 1 to 3 are done. Set out from your ${esc(c.biomeName)} park: the walk places ${esc(c.guardian)} at the landmark of the trail and touching it opens the trust scene (three rounds; it needs about ${c.threshold} trust). Nothing is lost if it goes badly: it will answer again tomorrow.</p>
        ${c.answerWhy ? `<p class="pk-why-off" data-answer-why role="status">${esc(c.answerWhy)}</p>` : ""}
        <div class="pk-actions"><button type="button" class="btn ${c.canAnswer ? "gold" : ""}" data-act="legend-answer" data-arg="${c.id}" ${c.parkId ? "" : "disabled"}>Prepare the guardian expedition…</button></div></div>`;
    else if (c.state === "waiting")
      body = `${stepsHtml(c)}<div class="pk-lg-answer" data-waiting><p><b>${esc(c.guardian)} trusts you.</b> It waits at the edge of the park until its home is ready (${c.waitLeft} park days left; then it goes back to the quiet places and can be called again, with every step kept).</p>${habitatHtml(c)}
        <div class="pk-actions"><button type="button" class="btn small" data-act="legend-shrine" data-arg="${c.id}">${c.habitat.shrine.ok ? "Edit the park…" : "Place the shrine…"}</button><button type="button" class="btn small ghost" data-act="legend-park" data-arg="${c.id}">Open ${esc(c.biomeName)} park</button></div></div>`;
    else
      body = `<p data-done-line>${esc(c.stays)}</p><p class="pk-muted">${esc(C().PRESENCE.text)}</p>
        <div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="dexentry" data-id="${c.dex}">See in Pokédex</button><button type="button" class="btn small ghost" data-act="legend-park" data-arg="${c.id}">Open ${esc(c.biomeName)} park</button></div>
        <p class="pk-muted">${esc(c.guardian)} stays by its own choice. It can rest in Storage, but it is never released.</p>`;
    const story =
      c.state === "available"
        ? ""
        : `<details class="pk-why"><summary>The story</summary>${c.story.map((s) => `<p>${esc(s)}</p>`).join("")}${known ? "" : `<p class="pk-muted">You have not met ${esc(c.guardian)} yet.</p>`}</details>`;
    void gd;
    return `<article class="pk-card pk-lg" data-trail="${c.id}" data-state="${c.state}" data-biome="${c.biome}" aria-label="${esc(c.name)}: ${esc(stateText[c.state])}">${head}${body}${story}</article>`;
  }

  // ---------------- the popup ----------------

  function waveHtml(w, p, sum) {
    const biomes = w.biomes
      .map((b) => `<section class="pk-lg-biome" data-biome="${b.biome}"><h4 class="pk-lg-bh">${u.emb(P.Biomes.get(b.biome), 18)} ${esc(b.name)}</h4>${b.cards.map((c) => cardHtml(c, p)).join("")}</section>`)
      .join("");
    return `<section class="pk-lg-wave" data-wave="${w.group}"><h3>${esc(w.title)}</h3>${biomes}</section>`;
  }

  /** What the player looked at (the fingerprint of each trail): so the alert only speaks about what is new. */
  function markSeen(p) {
    for (const t of L().trails()) seen[t.id] = L().signature(p, t);
  }

  function popupBody() {
    const p = u.park();
    const sum = L().summary(p);
    markSeen(p);
    const stacked = u.popupIds().length > 1;
    const back = `<div class="pk-actions pk-back"><button type="button" class="btn small ghost" data-act="${stacked ? "popup-close" : "goto"}" data-arg="park">‹ ${stacked ? "Back" : "Park"}</button></div>`;
    const strip = u.strip(u.stat("Guardians", `${sum.done}/${sum.total}`), u.stat("Waiting", sum.waiting), u.stat("Answering", sum.answers), u.stat("Rank", `${E_().rank(p.rep)} of 5`));
    const how = `<details class="pk-why" data-legends-help><summary>How a legend trail works</summary><ul>
        <li><b>A guardian is never won by luck.</b> Legendary and mythical Pokémon are not in any wild pool and no ball can catch them. Each trail ends with one of them choosing to stay.</li>
        <li><b>Five steps.</b> 1) Reach the rank and study ${pct(C().RESEARCH_SHARE)}% of the region. 2) Restore the habitat: three objectives. 3) Find ${C().CLUES.need} clue fragments of different kinds on expeditions from the park. 4) When the guardian answers, win its trust in a scene of ${C().TRUST.rounds} rounds. 5) Give it a protected home: a Guardian shrine, room and a healthy park.</li>
        <li><b>Nothing is ever lost.</b> A scene that goes badly waits one day and tries again; a guardian that waited too long goes back to the quiet places and can be called again; clues and objectives are kept.</li>
        <li><b>The reward.</b> The guardian lives in the park (it is never a guest and never released, it can rest in Storage), reputation +${C().REWARD.rep}, research and a title. It makes its park calmer and safer: no Survivor power comes with it.</li></ul></details>`;
    return `${back}${strip}${sum.waves.map((w) => waveHtml(w, p, sum)).join("")}${how}`;
  }

  // ---------------- cards of the other popups ----------------

  /** The "Legend trails" card of the Park popup. */
  function parkCard(p) {
    const sum = L().summary(p);
    const n = sum.answers;
    return `<div class="pk-card pk-lg-card-park ${n ? "ready" : ""}" data-card="legends"><h3><span>${crown(18)} Legend trails</span> <span class="pk-muted">${sum.done}/${sum.total} guardians</span>${n ? ` <span class="pk-chip ok" data-legends-ready>${n} ${n === 1 ? "answers" : "answer"}</span>` : ""}</h3>
      <p class="pk-muted">${sum.available ? `${sum.available} ${sum.available === 1 ? "trail is" : "trails are"} ready to start. ` : ""}${sum.waiting ? `${sum.waiting} ${sum.waiting === 1 ? "guardian waits" : "guardians wait"} for a home. ` : ""}A legendary Pokémon is the end of a story, never a prize.</p>
      <div class="pk-actions"><button type="button" class="btn small ${n || sum.available ? "gold" : ""}" data-act="push" data-arg="legends">Legend trails…</button></div></div>`;
  }

  /** The "Legend trails" card of the Expedition popup: the guardians of this park's biome that can be answered, and the way to the popup. */
  function expeditionCard(p, pk, check) {
    const sum = L().summary(p);
    const mine = sum.cards.filter((c) => c.biome === pk.biome && ["answers", "waiting", "progress", "available"].includes(c.state));
    const rows = mine
      .map((c) => {
        if (c.state === "answers") {
          const ok = check.ok && c.canAnswer;
          const why = !c.canAnswer ? c.answerWhy : !check.ok ? check.why : "";
          return `<li data-trail="${c.id}" data-state="answers"><b>${esc(c.guardian)}</b> answers at the landmark. <button type="button" class="btn small ${ok ? "gold" : ""}" data-act="depart" data-arg="${c.id}" ${ok ? "" : "disabled"}>Set out to answer ${esc(c.guardian)}</button>${why ? `<span class="pk-why-off" role="status"> ${esc(why)}</span>` : ""}</li>`;
        }
        return `<li data-trail="${c.id}" data-state="${c.state}"><b>${esc(c.guardian)}</b> <span class="pk-muted">${esc(stateText[c.state])}${c.state === "progress" ? `: ${c.steps.filter((s) => s.done).length} of 5 steps` : ""}</span></li>`;
      })
      .join("");
    return `<div class="pk-card pk-lg-card-exp" data-card="legends-exp"><h3><span>${crown(18)} Legend trails</span> <span class="pk-muted">${esc(pk.name)}</span></h3>
      ${rows ? `<ul class="pk-limits">${rows}</ul>` : `<p class="pk-muted">No legend trail is under way in ${esc(pk.name)}. Clues come from expeditions that leave from the park of their biome.</p>`}
      <div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="legends">Legend trails…</button></div></div>`;
  }

  /** The button of the Pokédex header: the trails, with how many guardians were befriended. */
  function dexButton(p) {
    const sum = L().summary(p);
    return `<div class="pk-actions pk-dex-legends"><button type="button" class="btn small ${sum.answers ? "gold" : ""}" data-act="push" data-arg="legends">${crown(14)} Legend trails (${sum.done}/${sum.total})</button></div>`;
  }
  /** The card of a guardian species in a Pokédex entry ('' for any other species). */
  function dexSection(p, dex) {
    const t = L().byDex(dex);
    if (!t) return "";
    const done = L().befriended(p, dex);
    return `<div class="pk-card" data-dex-guardian><h3>${crown(16)} Guardian of the ${esc(P.Biomes.get(t.biome).name)} ${done ? '<span class="pk-chip ok" data-befriended>Befriended</span>' : ""}</h3>
      <p>${done ? esc(t.stays) : `${esc(S().name(dex))} is the end of a legend trail: it cannot be found in the wild and no ball catches it. ${esc(t.name)} tells how to earn its trust.`}</p>
      <div class="pk-actions"><button type="button" class="btn small" data-act="push" data-arg="legends">Legend trails…</button></div></div>`;
  }
  /** The marker of a befriended guardian on a Pokédex cell ('' for any other species). */
  const dexMark = (p, dex) => (L().byDex(dex) && L().befriended(p, dex) ? `<span class="pk-dex-guardian" title="Befriended guardian" role="img" aria-label="Befriended guardian">${crown(12)}</span>` : "");

  // ---------------- the bar ----------------

  /** The bar's alert: a guardian that answers, or a trail whose state changed since the last look. null when neither. */
  function alertEntry(p) {
    const answers = L().answersReady(p);
    if (answers)
      return { id: "legends", icon: "icon-legend", fb: "crown", n: answers, text: "the guardian answers", tip: `${answers === 1 ? "A guardian is" : answers + " guardians are"} waiting to be answered: its trail is ready` };
    // new since the last look: a trail that can be started, or one whose state changed (a step done); a trail that was already under way when the game loaded is not news
    const fresh = L()
      .trails()
      .filter((t) => {
        const now = L().signature(p, t),
          was = seen[t.id];
        return now !== "locked" && now !== was && (was !== undefined || now === "available");
      });
    if (!fresh.length) return null;
    return { id: "legends", icon: "icon-legend", fb: "crown", n: fresh.length, text: "a legend trail step is ready", tip: `${fresh.length === 1 ? "A legend trail has" : fresh.length + " legend trails have"} something new: a step is done or the trail can start` };
  }
  /** How many guardians of the biome of a park can be answered now (the Park launcher's and the park chip's alert). */
  const answersIn = (p, pk) => L().trails().filter((t) => t.biome === pk.biome && L().stageOf(p, t.id) === C().STAGE.answers && L().canAnswer(p, t.id, pk.id).ok).length;
  const readyCount = (p) => L().answersReady(p);

  // ---------------- the report of a trip ----------------

  /** The legend lines of an expedition report (clues found, the guardian's answer): '' when the trip had nothing to say. */
  function reportBlock(r) {
    const l = r && r.legend;
    if (!l) return "";
    const lines = [];
    for (const c of l.clues) {
      const t = L().trailOf(c.trail),
        k = C().CLUES.kinds.find((x) => x.id === c.kind);
      if (t && k) lines.push(`<li data-legend-clue="${c.kind}">${clueIco(k, 16)} A clue for "${esc(t.name)}": ${esc(k.title.toLowerCase())}.</li>`);
    }
    const t = l.trail && L().trailOf(l.trail);
    if (t && l.met) lines.push(`<li data-legend-answer>${crown(14)} ${esc(S().name(t.dex))} ${l.won ? "trusts you. It waits for its home to be ready." : "watched you leave. It will answer again tomorrow; nothing was lost."}</li>`);
    return lines.length ? `<p class="center">${crown(16)} <b>Legend trails</b></p><ul class="pk-limits" data-legend-report>${lines.join("")}</ul>` : "";
  }
  const E_ = () => P.Economy;

  // ---------------- the trust scene ----------------

  /** A note of the scene (the same fields the catch scene's notes have: catch-help.js), for the tooltip and the screen readers. */
  function noteOf(c, enc) {
    const t = L().trailOf(enc.trail);
    const lines = c.reasons.map((r) => `${r.v > 0 ? "+" : ""}${r.v} ${r.text}`);
    return {
      key: c.id,
      title: c.name,
      what: c.text,
      cost: [c.cost.sta ? `${c.cost.sta} stamina of ${c.actorName || "the acting Pokémon"}` : "", c.cost.berry ? "one berry from the pack" : "", c.cost.item ? `one ${(G.ITEMS_NEEDED[c.cost.item] || { name: c.cost.item }).name} (only if it trusts you in the end)` : ""].filter(Boolean).join(", ") || "nothing",
      cooldown: "",
      best: c.ok ? `Right now it feels ${C().TRUST.toneNames[L().toneOf(t, enc.round)]}.` : "",
      worst: c.role ? `Needs a ${c.role} with stamina left.` : "",
      type: c.id === "strength" && c.ok ? `${S().name(enc.dex)}: ${S().types(enc.dex).join(" / ")}` : "",
      oddsLabel: "Trust",
      odds: c.ok ? `+${c.value} trust` : "",
      preview: lines,
      ok: c.ok,
      why: c.why,
      text: `${c.name}. ${c.ok ? `Gives ${c.value} trust. ${lines.join(". ")}.` : c.why}`,
      short: c.ok ? `+${c.value} trust` : "",
    };
  }
  /** The notes of the scene on screen, keyed like its buttons (park-ui keeps them for the tooltips). */
  function notes(p, exp) {
    const out = {};
    for (const c of L().allChoices(p, exp)) out[c.id] = noteOf(c, exp.enc);
    return out;
  }
  /** The "what to do" line: aim for the threshold with the best card. */
  function guide(p, exp) {
    const enc = exp.enc,
      v = L().view(p, exp),
      best = v.cards[0];
    const need = Math.max(0, enc.thresh - enc.trust);
    return {
      primary: best ? best.id : "back",
      keys: [],
      text: best ? `It needs about ${enc.thresh} trust to stay; it has ${enc.trust}. The marked card is the strongest now (+${best.value}).${need ? "" : " Any choice keeps it."}` : `It needs about ${enc.thresh} trust; it has ${enc.trust}. Nothing else is open: Step back still counts.`,
    };
  }

  /** The meter: trust now, the threshold marked, as an element a screen reader can read. */
  function meter(enc) {
    const t = Math.max(0, Math.min(100, enc.trust));
    return `<div class="pk-lg-meter-w"><div class="pk-lg-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${t}" aria-label="Trust ${t} of 100. It needs ${enc.thresh} to stay." data-trust="${t}"><i class="pk-lg-fill" style="width:${t}%"></i><u class="pk-lg-mark" style="left:${enc.thresh}%" aria-hidden="true"></u></div>
      <div class="pk-lg-meter-t"><span>Trust <b data-trust-v>${t}</b></span><span>It needs ${enc.thresh}</span></div></div>`;
  }

  /** The cards of the round: buttons with their effect and why; Step back; what is closed and why. */
  function cardsHtml(p, exp, h) {
    const v = L().view(p, exp);
    const cards = v.cards
      .map((c, i) => {
        const why = c.reasons.map((r) => `<span class="pk-lg-r ${r.v < 0 ? "neg" : "pos"}">${r.v > 0 ? "+" : ""}${r.v} ${esc(r.text)}</span>`).join("");
        const ic = c.id === "calm" ? "role-charmer" : c.id === "read" ? "role-scout" : c.id === "soothe" ? "role-healer" : c.id === "strength" ? "role-battler" : c.id === "offer" ? "berry" : "";
        return h.actBtn(c.id, `<span class="pk-lg-card-h">${ic ? u.ico(ic, 18) : ""}<b>${esc(c.name)}</b><span class="pk-lg-v">+${c.value}</span></span><span class="pk-lg-card-w">${why}</span>`, {
          act: "legend-pick",
          cls: "pk-lg-card",
          attrs: ` data-arg="${c.id}" data-n="${i + 1}"`,
        });
      })
      .join("");
    const back = h.actBtn("back", `<span class="pk-lg-card-h"><b>${esc(v.back.name)}</b><span class="pk-lg-v">+${v.back.value}</span></span>`, { act: "legend-pick", cls: "ghost pk-lg-back", attrs: ' data-arg="back"' });
    const closed = v.closed.length
      ? `<ul class="pk-lg-closed pk-muted" aria-label="Not open this round">${v.closed.map((c) => `<li data-closed="${c.id}"><b>${esc(c.name)}</b>: ${esc(c.why)}</li>`).join("")}</ul>`
      : "";
    return `<div class="pk-lg-cards" role="group" aria-label="Round ${v.round + 1} of ${v.rounds}: choose how to answer">${cards || '<p class="pk-muted">No card fits right now: only Step back is open.</p>'}</div><div class="pk-actions">${back}</div>${closed}`;
  }

  /** The end of the scene: what happened and what comes next (nothing is lost on a failure). */
  function overHtml(p, exp, head) {
    const enc = exp.enc,
      t = L().trailOf(enc.trail),
      won = enc.over === "won";
    const hb = L().habitat(p, t);
    const next = won
      ? hb.ok
        ? `<p>The shrine is ready: <b>${esc(S().name(enc.dex))} will move in when you get home.</b></p>`
        : `<p><b>${esc(S().name(enc.dex))} will wait at the edge of the park</b> until its home is ready:</p>${habitatHtml({ habitat: hb })}`
      : `<p class="pk-muted">Every step is kept. ${esc(S().name(enc.dex))} answers again tomorrow, and you can try again then. Nothing was spent: the berries and the items you offered are yours.</p>`;
    return `<div class="pk-card pk-lg-scene" data-legend-scene data-over="${enc.over}">${head}
      <p><b>${won ? "It trusts you." : "It watches you leave."}</b> ${esc(enc.msg || (won ? C().TRUST.winLine : C().TRUST.failLine))}</p>
      ${meter(enc)}${next}
      <div class="pk-actions"><button type="button" class="btn gold" data-act="continue">Continue the walk</button></div></div>`;
  }

  /** The header: the guardian, the team and the aura (code-drawn; a calm glow, still for reduced motion). */
  function headHtml(p, exp, h) {
    const enc = exp.enc,
      t = L().trailOf(enc.trail);
    const team = exp.team.map((id) => P.find(p, id)).filter(Boolean);
    const allies = team.map((r) => `<span class="pk-ally pk-lg-ally ${enc.sta[r.id] < 1 ? "tired" : ""}" aria-label="${esc(P.nameOf(r))}, ${esc(r.role)}">${h.sprR(r, 64, { scale: 2, dir: 2, key: "ally-" + r.id })}<div>${h.name(r)}</div>${h.pips(r, 5, enc.sta[r.id])}</span>`).join("");
    return `<div class="pk-head"><h3>${crown(18)} The guardian answers <span class="pk-muted">${enc.over ? "The end" : `Round ${enc.round + 1} of ${C().TRUST.rounds}`}</span></h3></div>
      <div class="pk-scene pk-lg-stage" id="pk-scene" data-scene="${P.parkOf(p, exp.park).biome}"><div class="pk-team">${allies}</div>
        <div class="pk-foe pk-lg-foe" id="pk-foe"><div class="pk-lg-aura" aria-hidden="true"></div>${u.spr(enc.dex, 128, { scale: 3, dir: 6, h: 120, key: "foe" })}</div></div>
      <p class="pk-lg-name"><b>${esc(S().name(enc.dex))}</b> ${G.UI.typeChips(S().types(enc.dex))} <span class="pk-muted">${esc(t.name)}</span></p>`;
  }

  /** The whole trust scene as html. `h` = park-ui's helpers for action buttons (actBtn, sprR, name, pips). */
  function sceneHtml(p, exp, h) {
    const enc = exp.enc,
      t = L().trailOf(enc.trail);
    const head = headHtml(p, exp, h);
    if (enc.over) return overHtml(p, exp, head);
    const v = L().view(p, exp);
    return `<div class="pk-card pk-lg-scene" data-legend-scene data-round="${enc.round}" data-tone="${v.tone}">${head}
      <p class="pk-lg-beat" id="pk-lg-beat" role="status" aria-live="polite"><span class="pk-chip" data-tone-chip>It feels ${esc(C().TRUST.toneNames[v.tone])}</span> ${esc(v.beat)}</p>
      ${enc.msg && enc.round ? `<p class="pk-lg-msg">${esc(enc.msg)}</p>` : ""}
      <p class="pk-guide" id="pk-guide" role="status" aria-live="polite"><b>What to do:</b> ${esc(h.guide.text)}</p>
      ${meter(enc)}${cardsHtml(p, exp, h)}
      <p class="pk-muted pk-lg-foot">${esc(t.name)}: ${enc.clues} ${enc.clues === 1 ? "clue" : "clues"} found. Nothing here is a roll: every card does what its reasons say. A scene that goes badly takes nothing.</p></div>`;
  }

  // ---------------- clicks ----------------

  const ACTS = ["legend-start", "legend-answer", "legend-pick", "legend-shrine", "legend-park"];
  const handles = (a) => ACTS.includes(a);

  function act(a, el) {
    const p = u.park(),
      arg = el.dataset.arg;
    if (a === "legend-start") {
      const r = L().start(p, arg);
      if (!r.ok) return u.toast(r.why);
      snd("legend.start");
      u.toast(`The trail begins: ${L().trailOf(arg).name}. Only what you do from now on counts.`, 4500);
      u.changed();
    } else if (a === "legend-answer") {
      const t = L().trailOf(arg),
        pk = t && L().parkFor(p, t);
      if (!pk) return;
      u.showPark(pk.id);
      u.goto("expedition");
    } else if (a === "legend-park" || a === "legend-shrine") {
      const t = L().trailOf(arg),
        pk = t && L().parkFor(p, t);
      if (!pk) return;
      u.showPark(pk.id);
      if (a === "legend-park") u.goto("park");
      else {
        u.closeAll();
        u.edit();
      }
    } else if (a === "legend-pick") {
      const exp = p.expedition;
      if (!exp || !exp.enc || exp.enc.kind !== "legend") return;
      const r = L().choose(p, exp, arg);
      if (!r.ok) return u.toast(r.msg);
      snd(r.gained >= 0 ? "legend.trust" : "legend.trustdown", { v: r.gained });
      u.commit(); // the scene is in the record: a reload comes back to exactly this point
      u.renderCatch();
      u.floatTrust(r.gained);
      if (exp.enc.over) snd(exp.enc.over === "won" ? "legend.stays" : "legend.rest", { dex: exp.enc.dex });
    }
  }

  const POPUPS = {
    legends: {
      title: "Legend trails",
      icon: "icon-legend",
      iconFb: "crown",
      dismissOutside: true,
      body: () => popupBody(),
    },
  };

  return { init, POPUPS, handles, act, popupBody, cardHtml, reportBlock, answersIn, parkCard, expeditionCard, dexButton, dexSection, dexMark, alertEntry, readyCount, sceneHtml, notes, guide, noteOf, meter, seen, collage, stepsHtml, markSeen };
})();
