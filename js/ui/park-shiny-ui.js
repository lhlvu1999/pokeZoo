/* ============ park-shiny-ui.js — Pokemon Park: the Shiny Sign card and the shiny lines of the expedition report ============
 * Screens only (rules: js/park/shiny.js, numbers: js/park/shiny-config.js). Drawn inside the Expedition popup and the report; the
 * clicks it needs do not exist (it only informs). Everything it says is quoted from the rules, never typed here:
 *
 *   card(p)            the "Shiny Sign" card: the meter, its step and the rate in plain words, the next step, the trips since the
 *                      last shiny, the pity bound, today's room and the Pokédex boosts (visible, earned, never above x2)
 *   reportBlock(r)     the lines of the expedition report: a shiny that joined, one that got away, and what the sign did
 *   joinedLine(r)      one sentence for the toast / alerts
 */
G.ParkShinyUI = (() => {
  const P = G.Park;
  let u = null; // helpers of park-ui.js: esc, ico
  const init = (helpers) => (u = helpers);
  const esc = (s) => u.esc(s);
  const SH = () => P.Shiny;
  const C = () => P.ShinyConfig;
  const mult = (m) => `x${Math.round(m * 100) / 100}`;
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  /** The rate in plain words: "about 1 trip in 24 carries a shiny". */
  const rateWords = (s) =>
    `about 1 trip in ${s.oneIn} meets a shiny Pokémon (${mult(s.mult)})`;

  /** The Shiny Sign card of the Expedition popup. */
  function card(p) {
    const s = SH().summary(p);
    const b = s.boost;
    const next = s.next
      ? `Next step: <b>${esc(s.next.name)}</b> (${mult(s.next.mult * b.mult)}) in ${plural(Math.ceil(s.next.left), "more point", "more points")}.`
      : "The sign is full: the best step is shining.";
    const pts = C().METER.points;
    const boosts = C()
      .BOOSTS.steps.map((x) => {
        const on = b.active.includes(x.text);
        return `<li class="${on ? "on" : ""}">${on ? "✓" : "○"} ${esc(x.text)}: +${Math.round(x.add * 100)}% ${on ? "(earned)" : `(you have seen ${Math.round(b.seen * 100)}%)`}</li>`;
      })
      .join("");
    return `<div class="pk-card pk-sign" data-shiny-sign>
      <h3>${u.ico("shiny", 16)} Shiny Sign <span class="pk-muted">${esc(s.step)}</span></h3>
      <div class="pk-bar"><span>Sign</span><div class="bar" role="meter" aria-label="Shiny Sign" aria-valuemin="0" aria-valuemax="${s.max}" aria-valuenow="${Math.round(s.meter)}"><i class="hi" style="width:${s.pct}%"></i></div><b>${Math.round(s.meter)}/${s.max}</b></div>
      <p>Right now ${esc(rateWords(s))}. ${next}</p>
      <p class="pk-muted">Every trip that made a stop adds to the sign (${pts.complete} for a trail finished, ${pts.retreat} for a retreat, ${pts.sighting} for each new species seen, ${pts.rare} for the rare sighting), up to ${C().METER.daily} a day (${Math.floor(s.dailyLeft)} left today). It starts again only when a shiny appears. If one gets away, the sign grows by ${C().CONSOLE.points}.</p>
      <p class="pk-muted">Trips since the last shiny: <b>${s.since}</b>. After ${s.hard - 1} of them the next trip always carries a shiny, so nobody waits for ever.</p>
      <details class="pk-why"><summary>Pokédex boosts: ${mult(b.mult)} (never more than ${mult(C().BOOSTS.max)})</summary><ul class="pk-boosts">${boosts}</ul></details>
      ${s.found ? `<p class="pk-muted">Shinies found so far: ${s.found}.</p>` : ""}</div>`;
  }

  /** What the sign did on a trip: "+13 (45/100)", a step up, the reset of a shiny trip, or the consolation. */
  function signLine(r) {
    const g = r.sign;
    if (!g || !g.counted) return "";
    const st = C().METER.steps;
    const up =
      g.stepAfter > g.stepBefore
        ? ` It reached <b>${esc(st[g.stepAfter].name)}</b>: the rate is now ${mult(st[g.stepAfter].mult)}.`
        : "";
    if (g.reset)
      return g.consolation
        ? `${u.ico("shiny", 14)} The shiny of this trip got away, so the Shiny Sign restarts at ${Math.round(g.after)}: the next one will come sooner.`
        : `${u.ico("shiny", 14)} A shiny appeared on this trip, so the Shiny Sign starts again from the beginning.`;
    return g.gained
      ? `${u.ico("shiny", 14)} Shiny Sign +${Math.round(g.gained * 10) / 10} (${Math.round(g.after)}/${C().METER.max}).${g.capped ? " The day's limit was reached." : ""}${up}`
      : g.capped
        ? `${u.ico("shiny", 14)} Shiny Sign: today's limit is reached (${Math.round(g.after)}/${C().METER.max}).`
        : "";
  }

  /** The shiny lines of the expedition report. */
  function reportBlock(r) {
    let html = "";
    if (r.shiny)
      html += `<p class="center pk-shiny-got" data-shiny-got>${u.ico("shiny", 16)} <b>A shiny ${esc(r.shiny.name)} joined you!</b> It is yours for good: only its colours are special.</p>`;
    else if (r.shinyLost)
      html += `<p class="center">${u.ico("shiny", 14)} A shiny got away on this trip. It happens: the sign remembers.</p>`;
    const line = signLine(r);
    if (line)
      html += `<p class="center pk-muted" data-shiny-sign-line>${line}</p>`;
    return html;
  }

  const joinedLine = (r) =>
    r.shiny ? `A shiny ${r.shiny.name} joined you!` : "";

  return { init, card, reportBlock, joinedLine, signLine, rateWords };
})();
