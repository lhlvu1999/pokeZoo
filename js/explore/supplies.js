/* ============ explore/supplies.js — berries, medicine, bait, tools, balls ============
 * Design doc 5.6.3. Supplies are passed in by the caller, consumed on use, and reported back
 * (suppliesUsed / suppliesLeft). Tools are spent by traversal.js; Poké Balls by the catch scene.
 */
G.Explore = G.Explore || {};
G.Explore.Supplies = (() => {
  const C = G.Explore.Config,
    Status = G.Explore.Status;

  /** Sanitised starting supplies: whole numbers, never negative. */
  function clean(s) {
    const out = {};
    for (const k of Object.keys(C.SUPPLIES))
      out[k] = Math.max(0, Math.min(999, Math.floor(+(s && s[k]) || 0)));
    return out;
  }

  /** Eats a berry: +energy. Refuses when the pool is already full. */
  function eatBerry(sess) {
    if (sess.supplies.berries < 1)
      return { ok: false, why: "No berries left." };
    if (sess.pool >= sess.poolMax - 1)
      return { ok: false, why: "Energy is already full." };
    sess.useSupply("berries", 1);
    sess.gain(C.STAMINA.berry);
    sess.say(`The team shares a berry. +${C.STAMINA.berry} energy.`, "good");
    return { ok: true };
  }

  /** Medicine: clears every status and gives a little energy. */
  function useMedicine(sess) {
    if (sess.supplies.medicine < 1)
      return { ok: false, why: "No medicine left." };
    if (
      !sess.members.some((m) => Status.list(m).some((s) => s !== "tired")) &&
      sess.pool >= sess.poolMax - 1
    )
      return { ok: false, why: "Nobody needs medicine right now." };
    sess.useSupply("medicine", 1);
    for (const m of sess.members) Status.clearAll(m);
    sess.gain(C.STAMINA.medicine);
    sess.say("Medicine cures everyone. Statuses cleared.", "good");
    sess.fx({
      t: "ring",
      x: sess.leader().x,
      y: sess.leader().y,
      r: 70,
      color: "#8bd94a",
    });
    return { ok: true };
  }

  /** Bait: dropped in front of the leader; wild.js lures Pokemon to it. */
  function dropBait(sess) {
    if (sess.supplies.bait < 1) return { ok: false, why: "No bait left." };
    const l = sess.leader();
    sess.useSupply("bait", 1);
    sess.baits.push({
      id: sess.nextBait++,
      x: l.x + Math.cos(l.face) * 40,
      y: l.y + Math.sin(l.face) * 40,
      until: sess.t + C.BAIT.life,
    });
    sess.say("You set out some bait.", "info");
    sess.fx({
      t: "burst",
      x: l.x + Math.cos(l.face) * 40,
      y: l.y + Math.sin(l.face) * 40,
      color: "#e8b04a",
      n: 8,
    });
    return { ok: true };
  }

  return { clean, eatBerry, useMedicine, dropBait };
})();
