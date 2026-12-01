/* ============ link-ui.js — the Survivor side of the Sanctuary link (menu, run summary) ============
 * The rules are in js/link/link.js; this file only draws:
 *   - the run summary line: "Supplies sent to your sanctuary: ..." (only for an account with a park; otherwise a short invite)
 *   - the Sanctuary button of the main menu (opens the park page) and the notices under it: the weekly "Sanctuary gift"
 *     (claimed when the menu opens, idempotent per ISO week) and the partners the park unlocked ("X can now join you!")
 * The park page is reached through <meta name="ps-park" content="dev-park.html"> (park.html in the published game, tools/build.js): without
 * that hint (a build made with --no-park) there is no button and no invite line, so nothing points at a page that does not exist.
 * NOTHING here runs inside a run: the summary line is drawn after the run, the menu is the menu.
 */
G.LinkUI = (() => {
  const $ = G.UI.$;
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  /** The page named by a <meta name="..."> hint ('' when absent or not a plain page name). */
  function hint(name) {
    const m =
      typeof document !== "undefined" &&
      document.querySelector(`meta[name="${name}"]`);
    const v = m && m.getAttribute("content");
    return /^[\w.-]+\.html$/.test(v || "") ? v : "";
  }
  const parkUrl = () => hint("ps-park");

  /** "12 coins · 4 berries · 1 research point" for a delivery's pay (only what is more than zero). */
  function payText(pay) {
    const f = G.I18n.f;
    return [
      pay.coins && f("{x} coins", pay.coins),
      pay.berries && f("{x} berries", pay.berries),
      pay.rp && f("{x} research", pay.rp),
    ]
      .filter(Boolean)
      .join(" · ");
  }

  /**
   * The line of the run summary. `res` is what G.Link.recordRun answered (or null when no link applies: a guest).
   * → html ('' when there is nothing to say)
   */
  function runLine(res) {
    if (!res) return "";
    const wrap = (html) =>
      `<div style="grid-column:1/-1" class="link-line">${html}</div>`;
    if (res.ok)
      return wrap(
        `<span>${G.Icons.html("heart", 14)} ${esc(G.I18n.f("Supplies sent to your sanctuary: {x}", payText(res.pay)))}</span>`,
      );
    if (res.why === "short")
      return wrap(
        `<span class="sub">${esc(G.T("Runs of 2 minutes or more send supplies to your sanctuary."))}</span>`,
      );
    if (res.why === "nopark" && parkUrl())
      return wrap(
        `<span class="sub">${esc(G.T("Build a sanctuary in Pokémon Park: your runs will send it supplies."))}</span>`,
      );
    return "";
  }

  /** Opens the park page (the local save is already written: every change commits). */
  function openPark() {
    const url = parkUrl();
    if (!url) return;
    G.DB.commit();
    location.href = url;
  }

  let giftNote = ""; // the notice of this session's gift (it stays on the menu until the page is left)

  /** Called when the main menu opens: the button, the weekly gift and the partner notices. */
  function menu() {
    const s = G.DB.save,
      btn = document.querySelector("#scr-menu [data-go=sanctuary]"),
      box = $("menu-link-note");
    if (!s || !btn || !box) return;
    const url = parkUrl(),
      hasPark = G.Link.hasPark(s);
    btn.classList.toggle("hidden", !url);
    const sub = btn.querySelector("small");
    const rank = G.Link.parkRank(s);
    // The button says which rank the park has reached (a fact the save already holds); a guest has no park to show.
    if (sub)
      sub.textContent =
        hasPark && !G.DB.guest && rank
          ? G.I18n.f("Your Pokémon Park · Rank {x}", rank)
          : G.T(hasPark ? "Your Pokémon Park" : "Start your own sanctuary");
    const notes = [];
    if (!G.DB.guest && hasPark) {
      const g = G.Link.claimGift(s);
      if (g.ok) {
        giftNote = G.I18n.f(
          g.n === 1
            ? "Sanctuary gift: {x} gacha ticket from your park"
            : "Sanctuary gift: {x} gacha tickets from your park",
          g.n,
        );
        G.DB.commit();
        G.UI.refreshCoins();
        G.Audio.sfx("confirm");
      }
      // Partners the park unlocked and nobody told you about yet (marked, so it is said once).
      const L = s.link,
        fresh = L
          ? Object.keys(L.partners).filter(
              (d) => !L.partners[d].told && G.DEX_BY[d],
            )
          : [];
      if (fresh.length) {
        for (const d of fresh) L.partners[d].told = 1;
        G.DB.commit();
        giftNote +=
          (giftNote ? "\n" : "") +
          fresh
            .map((d) =>
              G.I18n.f(
                "{x} can now join you in PokéSurvivor!",
                G.T(G.DEX_BY[d].name),
              ),
            )
            .join("\n");
      }
    }
    if (giftNote) notes.push(...giftNote.split("\n"));
    // Runs whose supplies the park has not taken yet: the park claims them when it opens (or after its daily limit), so say so here.
    if (!G.DB.guest && hasPark && url) {
      const w = G.Link.pending(s).length;
      if (w)
        notes.push(
          G.I18n.f(
            w === 1
              ? "Supplies from your last run are waiting in your park"
              : "Supplies from {x} runs are waiting in your park",
            w,
          ),
        );
    }
    box.innerHTML = notes
      .map(
        (n) =>
          `<div class="link-note">${G.Icons.html("heart", 16)} <span translate="no">${esc(n)}</span></div>`,
      )
      .join("");
    box.classList.toggle("hidden", !notes.length);
  }

  return { parkUrl, payText, runLine, openPark, menu };
})();
