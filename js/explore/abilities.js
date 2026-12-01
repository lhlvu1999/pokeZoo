/* ============ explore/abilities.js — one active ability per role, with cooldowns ============
 * Design doc 5.6.4. Each member uses the ability of its role (Scout Spot, Healer Soothe, Gatherer
 * Forage, Charmer Calm, Battler Power Through). They cost team energy and a short cooldown, and a
 * member that is spent (under 1 stamina) cannot use theirs. Friendship and level make them a bit
 * stronger. Everything is timed against the run clock (sess.t), so it serialises and replays.
 */
G.Explore = G.Explore || {};
G.Explore.Abilities = (() => {
  const C = G.Explore.Config,
    Status = G.Explore.Status;
  const TS = C.TS;

  const defOf = (m) => C.ABILITIES[m.role] || null;
  /** Effect strength: level and friendship help a little (5.6.4). */
  const power = (m) =>
    1 + m.level / C.POWER.level + m.friendship / C.POWER.friendship;
  const cooldownOf = (m) =>
    defOf(m).cd *
    (m.cdMul || 1) * // optional: a trait that cools abilities down faster (the host passes it; 1 = none)
    (1 - Math.min(0.5, m.friendship / C.POWER.friendship)) *
    (Status.has(m, "tired") ? C.TIRED_CD : 1);
  /** The team energy an ability costs this member: its own number less the optional `energyCut` the host passes (never below 0). */
  const costOf = (m, def) => Math.max(0, def.energy - (m.energyCut || 0));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  /** Can member i use its ability now? -> { ok, why, def } */
  function ready(sess, i) {
    const m = sess.members[i],
      def = m && defOf(m);
    if (!def) return { ok: false, why: "No ability." };
    if (sess.mode !== "explore")
      return { ok: false, why: "Not right now.", def };
    if (m.stamina < C.STAMINA.spentBelow)
      return { ok: false, why: `${sess.nameOf(m)} is too tired.`, def };
    const free = !!(sess.debug && sess.debug.freeAbilities); // debug hook: no cooldown, no energy cost
    if (m.cd > 0 && !free)
      return {
        ok: false,
        why: `${def.name} is cooling down (${Math.ceil(m.cd)}s).`,
        def,
      };
    if (sess.pool < costOf(m, def) && !free)
      return { ok: false, why: "Not enough energy.", def };
    return { ok: true, def };
  }

  /** The nearest closed SOFT obstacle within reach of the leader, or null. */
  function obstacleInReach(sess, reachTiles) {
    const l = sess.leader();
    let best = null,
      bd = Infinity;
    for (const o of sess.map.obstacles) {
      if (sess.open.has(o.id) || !C.OBSTACLES[o.kind].soft) continue;
      for (const [tx, ty] of o.tiles) {
        const d = Math.hypot((tx + 0.5) * TS - l.x, (ty + 0.5) * TS - l.y) / TS;
        if (d <= reachTiles && d < bd) {
          bd = d;
          best = o;
        }
      }
    }
    return best;
  }

  /** Wild Pokemon of the run that are active and within r tiles of a point. */
  const wildNear = (sess, x, y, r) =>
    sess.wild.filter((w) => !w.gone && !w.follow && Math.hypot(w.x - x, w.y - y) <= r * TS);

  /** Reveals hidden items within r tiles of the leader. */
  function revealItems(sess, r) {
    const l = sess.leader();
    let n = 0;
    for (const h of sess.map.hidden) {
      if (sess.found.has(h.id) || sess.revealed.has(h.id)) continue;
      if (
        Math.hypot((h.tx + 0.5) * TS - l.x, (h.ty + 0.5) * TS - l.y) <=
        r * TS
      ) {
        sess.revealed.add(h.id);
        sess.fx({ t: "twinkle", x: (h.tx + 0.5) * TS, y: (h.ty + 0.5) * TS });
        n++;
      }
    }
    return n;
  }

  /** Uses member i's ability. -> { ok, msg|why } */
  function use(sess, i) {
    const r = ready(sess, i);
    if (!r.ok) return r;
    const m = sess.members[i],
      def = r.def,
      pw = power(m),
      l = sess.leader();
    let msg = "",
      energy = costOf(m, def);
    switch (def.id) {
      case "spot": {
        const more = sess.field("spot", 2); // the host's extra range for Spot, in tiles (0 = the plain range)
        const ws = wildNear(sess, m.x, m.y, def.r * pw + more);
        for (const w of ws) w.rev = sess.t + def.reveal;
        const n = revealItems(sess, def.item * pw);
        sess.revealArea(m.x, m.y, (def.r + more) * 0.75);
        sess.fx({
          t: "ring",
          x: m.x,
          y: m.y,
          r: def.r * TS * 0.9,
          color: "#9bd0ff",
        });
        msg = `${sess.nameOf(m)} scouts ahead: ${ws.length} wild Pokémon${n ? `, ${n} hidden item${n > 1 ? "s" : ""}` : ""} spotted.`;
        break;
      }
      case "soothe": {
        sess.gain(def.heal * pw);
        let cured = 0;
        for (const o of sess.members) {
          if (
            dist(o, m) <= def.r * TS &&
            Status.list(o).some((s) => s !== "tired")
          )
            cured++;
          if (dist(o, m) <= def.r * TS) Status.clearAll(o);
        }
        sess.tendInjuredNear(m.x, m.y, def.r * TS);
        sess.fx({ t: "ring", x: m.x, y: m.y, r: def.r * TS, color: "#7ef0a0" });
        sess.fx({ t: "burst", x: m.x, y: m.y - 10, color: "#7ef0a0", n: 14 });
        msg = `${sess.nameOf(m)} soothes the team: +${Math.round(def.heal * pw)} energy${cured ? `, ${cured} cured` : ""}.`;
        break;
      }
      case "forage": {
        const n = revealItems(sess, def.r * pw);
        sess.boost = { until: sess.t + def.boostTime * pw, mult: def.boost };
        sess.fx({ t: "ring", x: m.x, y: m.y, r: def.r * TS, color: "#f4d65c" });
        msg = `${sess.nameOf(m)} forages: yields x${def.boost} for ${Math.round(def.boostTime * pw)}s${n ? `, ${n} hidden item${n > 1 ? "s" : ""} found` : ""}.`;
        break;
      }
      case "calm": {
        const ws = wildNear(sess, m.x, m.y, def.r * pw);
        for (const w of ws) {
          w.calm = sess.t + def.time * pw;
          w.trust = Math.min(100, w.trust + def.trust * pw);
          if (
            ["flee", "chase", "warn", "approach", "return", "retreat"].includes(
              w.state,
            )
          )
            w.state = "wander";
          w.st = 0;
        }
        sess.fx({ t: "ring", x: m.x, y: m.y, r: def.r * TS, color: "#ff9ed8" });
        sess.fx({ t: "burst", x: m.x, y: m.y - 10, color: "#ff9ed8", n: 12 });
        msg = ws.length
          ? `${sess.nameOf(m)} sings softly: ${ws.length} wild Pokémon calm down.`
          : `${sess.nameOf(m)} sings softly, but nobody is near.`;
        break;
      }
      case "power": {
        const o = obstacleInReach(sess, def.reach);
        if (o) {
          // The force price replaces the ability's own energy cost.
          energy = 0;
          G.Explore.Traversal.open(sess, o, "force", m);
          sess.fx({ t: "act", id: m.id, anim: "Attack" });
          msg = "";
        } else {
          const ws = wildNear(sess, l.x, l.y, def.r).filter((w) =>
            ["aggressive", "territorial"].includes(w.temper),
          );
          if (!ws.length)
            return {
              ok: false,
              why: "Nothing to push through or drive off nearby.",
            };
          for (const w of ws) {
            w.scared = sess.t + def.scare;
            w.state = "retreat";
            w.st = 0;
          }
          sess.fx({ t: "act", id: m.id, anim: "Attack" });
          sess.fx({
            t: "ring",
            x: m.x,
            y: m.y,
            r: def.r * TS,
            color: "#ffb347",
          });
          msg = `${sess.nameOf(m)} stands firm: ${ws.length} aggressive Pokémon back off.`;
        }
        break;
      }
    }
    const free = !!(sess.debug && sess.debug.freeAbilities);
    if (!free) {
      sess.spend(energy);
      m.stamina = Math.max(0, m.stamina - C.STAMINA.abilityInd);
    }
    m.cd = free ? 0 : cooldownOf(m);
    sess.stats.abilities++;
    C.sound("ability", { role: m.role });
    if (msg) sess.say(msg, "good");
    return { ok: true, msg };
  }

  /** Cooldowns tick down. */
  function update(sess, dt) {
    for (const m of sess.members) if (m.cd > 0) m.cd = Math.max(0, m.cd - dt);
  }

  return { defOf, power, ready, use, update, cooldownOf, obstacleInReach };
})();
