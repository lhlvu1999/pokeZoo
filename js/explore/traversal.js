/* ============ explore/traversal.js — type matchups that change the route ============
 * Design doc 5.6.5. An obstacle (bramble, vines, boulder, heavy block, dirt wall, chasm, deep water,
 * powered gate) stays closed until the team opens it. If ANY healthy member has a matching type,
 * interacting next to the obstacle opens it for good ("method: type"). Soft obstacles can also be
 * opened with a Tool ("tool") or a Battler's Power Through ("force", see abilities.js). Hard ones
 * (chasm, deep water, powered gate) need the type.
 *
 * plan() explains in words what is possible and why something is blocked; apply() does it.
 * reachWith() lets tests (and the Scout's hints) ask "what could a team with these types reach?".
 */
G.Explore = G.Explore || {};
G.Explore.Traversal = (() => {
  const C = G.Explore.Config,
    MG = G.Explore.MapGen;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** Members that can open this kind by type: [{ m, type, verb }]. */
  function openers(members, kind) {
    const def = C.OBSTACLES[kind],
      out = [];
    for (const m of members) {
      if (m.stamina <= 0) continue; // a member at 0 stamina cannot work
      const type = m.types.find((t) => def.clear[t]);
      if (type) out.push({ m, type, verb: def.clear[type] });
    }
    return out;
  }

  /** Is this obstacle still closed? */
  const isClosed = (sess, o) => !sess.open.has(o.id);

  /**
   * What happens if the leader presses interact at this obstacle.
   * -> { ok, method: 'type'|'tool'|'force-hint'|null, by, verb, cost, label, why, def }
   */
  function plan(sess, o) {
    const def = C.OBSTACLES[o.kind];
    const by = openers(sess.members, o.kind);
    const nm = def.name.toLowerCase();
    if (by.length) {
      const b = by[0];
      return {
        ok: true,
        method: "type",
        by: b.m,
        type: b.type,
        verb: b.verb,
        cost: C.STAMINA.clearType,
        label: `${sess.nameOf(b.m)} ${b.verb} the ${nm}`,
        def,
      };
    }
    if (def.soft && sess.supplies.tools > 0)
      return {
        ok: true,
        method: "tool",
        cost: C.STAMINA.clearTool,
        label: `Use a Tool on the ${nm} (${sess.supplies.tools} left)`,
        def,
      };
    // Blocked: say why, and what would help.
    let why = `${def.name}: needs a ${def.short} Pokémon. Nobody on this team has one.`;
    if (def.soft)
      why += " A Tool or a Battler's Power Through would also clear it.";
    return {
      ok: false,
      method: null,
      cost: 0,
      label: `${def.name} blocks the way`,
      why,
      def,
    };
  }

  /** Opens an obstacle. method: 'type' | 'tool' | 'force'. Returns the log line. */
  function open(sess, o, method, by) {
    const def = C.OBSTACLES[o.kind],
      nm = def.name.toLowerCase();
    sess.open.add(o.id);
    const cost =
      method === "type"
        ? C.STAMINA.clearType
        : method === "tool"
          ? C.STAMINA.clearTool
          : C.STAMINA.clearForce;
    sess.spend(cost);
    if (method === "tool") sess.useSupply("tools", 1);
    const px = o.cx * C.TS,
      py = o.cy * C.TS;
    let line;
    if (method === "type") {
      const b =
        openers(sess.members, o.kind).find((x) => !by || x.m === by) ||
        openers(sess.members, o.kind)[0];
      line = `${sess.nameOf(b.m)} ${b.verb} the ${nm}.`;
      sess.fx({ t: "act", id: b.m.id, anim: "Attack" });
      sess.fx({
        t: "burst",
        x: px,
        y: py,
        color: G.U.TYPE_COLOR[b.type] || "#ffffff",
        n: 16,
      });
      sess.fx({
        t: "ring",
        x: px,
        y: py,
        r: 52,
        color: G.U.TYPE_COLOR[b.type] || "#ffffff",
      });
    } else if (method === "tool") {
      line = `You use a Tool and clear the ${nm}.`;
      sess.fx({ t: "burst", x: px, y: py, color: "#c9b28a", n: 12 });
    } else {
      line = `${sess.nameOf(by)} powers through the ${nm}!`;
      sess.fx({ t: "burst", x: px, y: py, color: "#ffb347", n: 18 });
      sess.fx({ t: "ring", x: px, y: py, r: 60, color: "#ffb347" });
    }
    sess.stats.cleared++;
    C.sound("obstacle", { kind: o.kind, method });
    sess.say(line, "good");
    return line;
  }

  /** Can a team with these capabilities open this obstacle kind? caps = { types:[], battler, tools } */
  function canOpenKind(kind, caps) {
    const def = C.OBSTACLES[kind];
    if ((caps.types || []).some((t) => def.clear[t])) return true;
    return def.soft && !!(caps.battler || caps.tools);
  }

  /** Obstacle ids a team with these capabilities could open. */
  const openable = (map, caps) =>
    map.obstacles.filter((o) => canOpenKind(o.kind, caps)).map((o) => o.id);

  /** Flood fill from the start with the obstacles this team could open already open. -> Int16Array */
  function reachWith(map, caps) {
    const sp = map.start.spawn;
    return MG.reach(map, sp.tx, sp.ty, new Set(openable(map, caps)));
  }

  /** Summary for the HUD / result: how many obstacles of the map this team can open. */
  function summary(map, caps) {
    const open = openable(map, caps);
    return {
      total: map.obstacles.length,
      open: open.length,
      blocked: map.obstacles.length - open.length,
    };
  }

  return {
    openers,
    plan,
    open,
    isClosed,
    canOpenKind,
    openable,
    reachWith,
    summary,
    cap,
  };
})();
