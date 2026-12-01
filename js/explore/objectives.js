/* ============ explore/objectives.js — what the team is trying to do ============
 * Design doc 5.6.9. One main objective (come home with a decent haul) and up to three optional ones:
 * a rare sighting, a landmark to survey, and an injured Pokemon to rescue. Progress lives in
 * sess.obj (serialised); rewards are applied once, when the objective completes or the run ends.
 */
G.Explore = G.Explore || {};
G.Explore.Objectives = (() => {
  const C = G.Explore.Config,
    O = C.OBJECTIVES;
  const TS = C.TS;

  /** Fresh progress for a map. */
  function create(map) {
    return {
      haul: { need: O.returnNeed },
      sighting: { present: map.spawns.some((s) => s.rare), done: false },
      landmark: { present: !!map.landmark, done: false, prog: 0 },
      rescue: { present: !!map.injured, state: "none" }, // none | carrying | done
    };
  }

  // The things the team can carry home, in the order the screens show them. `units`: what one counts toward the haul (coins one per 10,
  // research none: it is paid on top). `art`: the picture of the pack, when it has one ([group, id]); berries have none.
  const HAUL_ROWS = [
    { key: "berries", label: "Berries", color: "#ff8fa3", per: 1 },
    { key: "herbs", label: "Herbs", color: "#b8f0a0", per: 1, art: ["icons", "res-herbs"] },
    { key: "ore", label: "Ore", color: "#cfd8e8", per: 1, art: ["icons", "res-ore"] },
    { key: "wood", label: "Wood", color: "#e6c18a", per: 1, art: ["icons", "res-wood"] },
    { key: "coins", label: "Coins", color: "#ffd23f", per: 0.1, art: ["icons", "res-coin"] },
    { key: "balls", label: "Poké Balls", color: "#ff7b7b", per: 1, art: ["items", "ball-poke"] },
    { key: "rp", label: "Research", color: "#9fd8ff", per: 0, art: ["icons", "res-research"] },
  ];
  const labelOf = (k) => (HAUL_ROWS.find((r) => r.key === k) || { label: k }).label;
  const colorOf = (k) => (HAUL_ROWS.find((r) => r.key === k) || { color: "#f4d65c" }).color;
  /** "3 berries, 2 Poké Balls": a yield in words (what a gather prompt promises). */
  const describe = (y) =>
    Object.keys(y)
      .filter((k) => y[k] > 0)
      .map((k) => `${y[k]} ${labelOf(k).toLowerCase()}`)
      .join(", ");

  /**
   * What the team carries and what it is worth, for the HUD: { units, need, done, rows: [{ key, label, color, art, n, units, counts }] (every
   * kind, zeros included), clues (fragments), clueSpecies, sightings, hidden (items found), sites (gathered), rareHint (evolution items are
   * rolled at the end of the trip, so none can be shown here) }. Pure.
   */
  function haul(sess) {
    const res = sess.res,
      rows = HAUL_ROWS.map((r) => {
        const n = res[r.key] || 0;
        return { key: r.key, label: r.label, color: r.color, art: r.art || null, n, units: Math.floor(n * r.per + 1e-9), counts: r.per > 0 };
      });
    const clues = Object.values(sess.clues || {}).reduce((t, v) => t + v, 0);
    return {
      units: haulUnits(res),
      need: sess.obj.haul.need,
      done: haulUnits(res) >= sess.obj.haul.need,
      rows,
      clues,
      clueSpecies: Object.keys(sess.clues || {}).length,
      sightings: (sess.sightings || []).length,
      hidden: sess.found ? sess.found.size : 0,
      sites: sess.taken ? sess.taken.size : 0,
    };
  }

  // What the team carries IN (supplies, config.js SUPPLIES): the picture of the pack when it has one ([group, id]), the colour of the dot otherwise,
  // and whether a tap uses it (the walk's `item` input: berries, medicine and bait; tools are spent by the obstacles, balls by the catch scene).
  const SUPPLY_ROWS = {
    berries: { color: "#ff8fa3", use: true },
    medicine: { color: "#b9a0ff", use: true, art: ["icons", "res-medicine"] },
    bait: { color: "#e8b04a", use: true, art: ["icons", "res-bait"] },
    tools: { color: "#cfd8e8", use: false, art: ["icons", "res-tool"] },
    balls: { color: "#ff7b7b", use: false, art: ["items", "ball-poke"] },
  };

  /**
   * The Pocket: everything the team has with it, in two parts for the HUD. `carried`: what it brought (supplies, with their hotkey, text and
   * whether a tap uses them), the team energy and what weighs on it (an injured Pokemon on its back, being tired or worn out), each with its
   * speed factor. `gathered`: what it picked up on this trip, exactly haul(). Pure: it reads the session and changes nothing.
   */
  function pocket(sess) {
    const S = C.STAMINA,
      supplies = Object.keys(C.SUPPLIES).map((k) => {
        const d = C.SUPPLIES[k],
          r = SUPPLY_ROWS[k] || {};
        return { key: k, label: d.label, hotkey: d.key || "", text: d.text, n: (sess.supplies && sess.supplies[k]) || 0, color: r.color || "#f4d65c", art: r.art || null, use: !!r.use };
      });
    const max = sess.poolMax || S.poolMax,
      load = [];
    if (sess.carrying())
      load.push({ id: "carry", text: `Carrying ${G.Explore.Wild.dexOf(sess.map.injured.dex).name}`, speed: C.MOVE.carry });
    if (sess.pool <= 0) load.push({ id: "worn", text: "Worn out", speed: C.MOVE.exhausted });
    else if (sess.pool < max * S.lowFrac) load.push({ id: "tired", text: "Tired", speed: C.MOVE.tired });
    return {
      carried: { supplies, energy: { n: Math.max(0, Math.round(sess.pool)), max: Math.round(max), low: sess.pool < max * S.lowFrac }, load },
      gathered: haul(sess),
    };
  }

  /** Resource units that count toward the haul: goods count one each, coins one per 10. */
  const haulUnits = (res) =>
    res.berries +
    res.herbs +
    res.ore +
    res.wood +
    res.balls +
    Math.floor(res.coins / 10);

  /** Objectives for the HUD: [{ id, title, text, optional, done, progress }]. */
  function list(sess) {
    const o = sess.obj,
      u = haulUnits(sess.res),
      out = [];
    out.push({
      id: "haul",
      title: "Haul",
      text: `Carry ${o.haul.need}+ resources out of the return gate (${Math.min(u, o.haul.need)}/${o.haul.need}).`,
      optional: false,
      done: u >= o.haul.need,
      progress: Math.min(1, u / o.haul.need),
    });
    const lead = !!(sess.rules && sess.rules.lead); // a rare lead trip (the host's rules.lead): the sighting is the trip's own objective
    if (o.sighting.present)
      out.push({
        id: "sighting",
        title: lead ? "Rare lead" : "Rare sighting",
        text: lead ? "Follow the lead: watch the rare Pokémon of the remote clearing from a distance, unnoticed." : "Watch the shy Pokémon from a distance, unnoticed.",
        optional: !lead,
        done: o.sighting.done,
        progress: o.sighting.done ? 1 : 0,
      });
    if (o.landmark.present)
      out.push({
        id: "landmark",
        title: sess.map.landmark.name,
        text: "Reach the landmark and survey it.",
        optional: true,
        done: o.landmark.done,
        progress: o.landmark.done ? 1 : o.landmark.prog / O.landmarkTime,
      });
    if (o.rescue.present)
      out.push({
        id: "rescue",
        title: "Injured Pokémon",
        text: "Heal it (medicine or a Healer) or carry it to a gate.",
        optional: true,
        done: o.rescue.state === "done",
        progress:
          o.rescue.state === "done"
            ? 1
            : o.rescue.state === "carrying"
              ? 0.5
              : 0,
      });
    return out;
  }

  /** Rescue by healing on the spot (medicine or the Healer's Soothe). */
  function heal(sess, how) {
    const o = sess.obj.rescue;
    if (!sess.map.injured || o.state !== "none") return false;
    o.state = "done";
    C.sound("rescue", { how });
    sess.rescued.push({ dex: sess.map.injured.dex, method: how });
    sess.say(
      `${G.Explore.Wild.dexOf(sess.map.injured.dex).name} is back on its feet and thanks you!`,
      "good",
    );
    const x = (sess.map.injured.tx + 0.5) * TS,
      y = (sess.map.injured.ty + 0.5) * TS;
    sess.fx({ t: "burst", x, y: y - 10, color: "#7ef0a0", n: 16 });
    sess.fx({ t: "ring", x, y, r: 60, color: "#7ef0a0" });
    return true;
  }

  /** Picks the injured Pokemon up (slows the team until a gate). */
  function carry(sess) {
    const o = sess.obj.rescue;
    if (!sess.map.injured || o.state !== "none") return false;
    o.state = "carrying";
    C.sound("carry");
    sess.say(
      `You carry ${G.Explore.Wild.dexOf(sess.map.injured.dex).name}. The team slows down: get it to a gate.`,
      "info",
    );
    return true;
  }

  /** At a gate: a carried Pokemon is handed over. */
  function arriveAtGate(sess) {
    const o = sess.obj.rescue;
    if (o.state === "carrying") {
      o.state = "done";
      C.sound("rescue", { how: "carried" });
      sess.rescued.push({ dex: sess.map.injured.dex, method: "carried" });
    }
  }

  /** Landmark survey completed. */
  function surveyDone(sess) {
    const o = sess.obj.landmark;
    if (o.done) return;
    o.done = true;
    sess.revealArea(
      (sess.map.landmark.tx + 0.5) * TS,
      (sess.map.landmark.ty + 0.5) * TS,
      O.landmarkReveal,
      true,
    );
    sess.say(
      `You survey the ${sess.map.landmark.name}. The surroundings come into view.`,
      "good",
    );
  }

  /**
   * Rewards of the completed objectives (banked even when the run ends badly), plus the trail bonus.
   * -> { rp, coins, rep, lines }
   */
  function rewards(sess, outcome, gate) {
    const o = sess.obj,
      R = C.REWARD,
      r = { rp: 0, coins: 0, rep: 0, lines: [] };
    if (o.sighting.done) {
      r.rp += R.rare.rp;
      r.rep += R.rare.rep;
      r.lines.push(`Rare sighting recorded (+${R.rare.rp} research).`);
    }
    if (o.landmark.done) {
      r.rp += R.landmark.rp;
      r.rep += R.landmark.rep;
      r.lines.push(
        `${sess.map.landmark.name} surveyed (+${R.landmark.rp} research).`,
      );
    }
    if (o.rescue.state === "done") {
      r.rp += R.rescue.rp;
      r.rep += R.rescue.rep;
      r.lines.push("Injured Pokémon rescued (+" + R.rescue.rp + " research).");
    }
    const sp =
      Math.min(C.WILD.sightingMaxCount, sess.sightings.length) * R.sighting.rp;
    if (sp) {
      r.rp += sp;
      r.lines.push(
        `${sess.sightings.length} species sighted (+${sp} research).`,
      );
    }
    if (
      outcome === "returned" &&
      gate === "return" &&
      haulUnits(sess.res) >= o.haul.need
    ) {
      r.coins += R.trail.coins;
      r.rp += R.trail.rp;
      r.rep += R.trail.rep;
      r.lines.push(
        `Trail complete with a good haul (+${R.trail.coins} coins, +${R.trail.rp} research).`,
      );
    }
    return r;
  }

  return {
    create,
    list,
    heal,
    carry,
    arriveAtGate,
    surveyDone,
    rewards,
    haulUnits,
    haul,
    pocket,
    HAUL_ROWS,
    labelOf,
    colorOf,
    describe,
  };
})();
