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
      title: "Return with resources",
      text: `Carry ${o.haul.need}+ resources out of the return gate (${Math.min(u, o.haul.need)}/${o.haul.need}).`,
      optional: false,
      done: u >= o.haul.need,
      progress: Math.min(1, u / o.haul.need),
    });
    if (o.sighting.present)
      out.push({
        id: "sighting",
        title: "Rare sighting",
        text: "Watch the shy Pokémon from a distance, unnoticed.",
        optional: true,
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
  };
})();
