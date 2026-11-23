/* ============ explore/status.js — burn, poison, slow, soaked, tired ============
 * Design doc 5.6.7. Statuses live on each member as m.st = { id: secondsLeft }. Sources are hazards,
 * weather, wild attacks; cures are time, Healer, medicine, camps (and Soaked douses Burn).
 * Tired is derived: it is on while the team's energy is low or the member's own stamina is low.
 * Immunity is decided by the SOURCE (hazards.js lists the spared types), not here.
 */
G.Explore = G.Explore || {};
G.Explore.Status = (() => {
  const C = G.Explore.Config;
  const ids = Object.keys(C.STATUS);

  const has = (m, id) => (m.st[id] || 0) > 0;
  const list = (m) => ids.filter((id) => has(m, id));

  /** Gives (or refreshes) a status. Soaked puts out a Burn. Returns false if it changed nothing. */
  function give(m, id, dur) {
    const def = C.STATUS[id];
    if (!def) return false;
    const d = dur || def.dur;
    if (id === "soaked") delete m.st.burn;
    if (id === "burn" && has(m, "soaked")) return false; // wet fur does not burn
    if ((m.st[id] || 0) >= d) return false;
    m.st[id] = d;
    if (id !== "tired") C.sound("status", { id });
    return true;
  }
  const clear = (m, id) => {
    delete m.st[id];
  };
  /** Removes every status except Tired (which follows energy, not a timer). */
  function clearAll(m) {
    for (const id of ids) if (id !== "tired") delete m.st[id];
  }

  /** Speed multiplier from this member's statuses. */
  function speed(m) {
    let k = 1;
    for (const id of list(m)) if (C.STATUS[id].speed) k *= C.STATUS[id].speed;
    return k;
  }
  /** Energy per second the member's statuses drain from the team pool. */
  function drain(m) {
    let d = 0;
    for (const id of list(m)) if (C.STATUS[id].drain) d += C.STATUS[id].drain;
    return d;
  }

  /** Ticks timers down. A Fire type on the team dries Soaked twice as fast. */
  function tick(sess, m, dt) {
    const dry = sess.members.some(
      (o) => o.stamina > 0 && o.types.includes("fire"),
    )
      ? 2
      : 1;
    for (const id of ids) {
      if (id === "tired" || !m.st[id]) continue;
      m.st[id] -= dt * (id === "soaked" ? dry : 1);
      if (m.st[id] <= 0) delete m.st[id];
    }
    // Tired follows the pool and the member's own stamina.
    const low =
      sess.pool <= sess.poolMax * C.STAMINA.lowFrac ||
      m.stamina < C.STAMINA.tiredBelow;
    if (low) m.st.tired = 1;
    else delete m.st.tired;
  }

  return { has, list, give, clear, clearAll, speed, drain, tick, ids };
})();
