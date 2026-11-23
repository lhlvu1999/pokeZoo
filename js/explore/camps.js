/* ============ explore/camps.js — rest points ============
 * Design doc 5.6.8. A camp is a safe circle (aggressive and territorial Pokemon keep out, see wild.js)
 * where the team can rest: it takes a few seconds, cures every status, restores energy and a little
 * stamina, and uses one berry (no berry = half strength). Each camp has a limited number of uses.
 */
G.Explore = G.Explore || {};
G.Explore.Camps = (() => {
  const C = G.Explore.Config,
    Status = G.Explore.Status;
  const TS = C.TS;

  /** The camp whose circle contains this point (radius scaled by `k`), or null. */
  function near(sess, x, y, k = 1) {
    for (const c of sess.map.camps)
      if (
        Math.hypot(x - (c.tx + 0.5) * TS, y - (c.ty + 0.5) * TS) <=
        C.CAMP.radius * TS * k
      )
        return c;
    return null;
  }

  const usesLeft = (sess, c) => sess.campUses[c.id];

  /** Can the team rest here now? -> { ok, why } */
  function canRest(sess, c) {
    if (usesLeft(sess, c) < 1)
      return {
        ok: false,
        why: "The embers are cold: this camp has been used up.",
      };
    return { ok: true };
  }

  /** Called when the rest action completes. */
  function applyRest(sess, c) {
    sess.campUses[c.id]--;
    const healer = sess.members.some(
      (m) => m.role === "Healer" && m.stamina >= C.STAMINA.spentBelow,
    );
    const mul = healer ? C.CAMP.healer : 1;
    const full = sess.supplies.berries >= C.CAMP.berryCost;
    if (full) sess.useSupply("berries", C.CAMP.berryCost);
    const scale = full ? 1 : C.CAMP.bareScale;
    sess.gain(C.CAMP.energy * mul * scale);
    for (const m of sess.members) {
      Status.clearAll(m);
      m.wet = 0;
      m.stamina = Math.min(
        sess.staminaCap(m),
        m.stamina + C.CAMP.stamina * mul * scale * (m.restMul || 1), // optional: a trait that rests better at camps
      );
    }
    sess.stats.rests++;
    sess.say(
      `The team rests by the fire${healer ? " (the Healer tends everyone)" : ""}. ${full ? "" : "No berries: a lighter rest. "}Statuses cleared, +${Math.round(C.CAMP.energy * mul * scale)} energy.`,
      "good",
    );
    const c0 = sess.leader();
    sess.fx({ t: "ring", x: c0.x, y: c0.y, r: 90, color: "#ffd23f" });
  }

  return { near, usesLeft, canRest, applyRest };
})();
