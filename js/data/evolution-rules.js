/* ============ evolution-rules.js — hand-written helpers for G.EVOLUTIONS ============
 * Small pure functions over the generated data (js/data/evolutions.js). No dependency on park
 * code and no state of their own: the caller passes everything in `state`.
 *
 *   G.Evolution.optionsFor(dex)         the evolutions of a species: [{ to, name, when, triggers }]
 *   G.Evolution.canEvolve(dex, state)   which edges are met and what is missing (see below)
 *   G.Evolution.familyOf(dex)           { id, stage, members } or null
 *   G.Evolution.preEvolutionOf(dex)     dex of the species it evolves from, or null
 *
 * state = {
 *   level:        number                    current level
 *   friendship:   number                    0-100
 *   items:        Set | array | { id: n }   item ids the player can use (e.g. 'thunder_stone')
 *   time:         'day' | 'night' | 'dusk' | 'full_moon'   ('full_moon' also counts as 'night')
 *   weather:      'rain' | ...
 *   habitat:      { id, level } | [{ id, level }, ...]     habitat the Pokemon thrives in
 *   achievements: Set | array | { id: true }               expedition achievement ids it has earned
 * }
 * Every field is optional; a missing field simply means "not met".
 *
 * canEvolve returns:
 *   { dex, edges, ready, targets }
 *   edges    one entry per edge: { to, name, met, conditions, missing, reasons }
 *            conditions = every condition with { k, v, [lv], met, text, [reason] }
 *            missing    = the unmet conditions (a subset of `conditions`)
 *            reasons    = the English reasons of the unmet conditions, ready to show
 *   ready    the edges that are met
 *   targets  the distinct dex numbers that can be chosen right now
 * Evolution is ALWAYS optional: this module only reports what is possible; the player confirms.
 */
(() => {
  const HABITAT_NAMES = {
    meadow: "Meadow",
    forest: "Forest",
    lake: "Lake",
    cave: "Cave",
    power_garden: "Power Garden",
    cold_reserve: "Cold Reserve",
  };
  const TIME_TEXT = {
    day: ["Only during the day", "Only evolves during the day"],
    night: ["Only at night", "Only evolves at night"],
    dusk: ["Only at dusk", "Only evolves at dusk"],
    full_moon: [
      "Only on a full-moon night",
      "Only evolves on a full-moon night",
    ],
  };

  const edgesOf = (dex) => (G.EVOLUTIONS && G.EVOLUTIONS[dex]) || [];
  const nameOf = (dex) =>
    (G.DEX_BY && G.DEX_BY[dex] && G.DEX_BY[dex].name) || "#" + dex;
  const habitatName = (id) => HABITAT_NAMES[id] || id;
  const itemName = (id) =>
    (G.ITEMS_NEEDED && G.ITEMS_NEEDED[id] && G.ITEMS_NEEDED[id].name) || id;

  // Set, array or { id: n/true } -> membership test.
  function has(collection, id) {
    if (!collection) return false;
    if (typeof collection.has === 'function') return collection.has(id); // Set (or Map)
    if (Array.isArray(collection)) return collection.includes(id);
    return typeof collection === "object" && !!collection[id];
  }

  function habitatsOf(state) {
    const h = state.habitat;
    return !h ? [] : Array.isArray(h) ? h : [h];
  }

  // One condition against one state -> { k, v, [lv], met, text, [reason] }.
  function check(c, state) {
    const out = { k: c.k, v: c.v };
    if (c.lv !== undefined) out.lv = c.lv;
    const fail = (text, reason) =>
      Object.assign(out, { met: false, text, reason });
    const pass = (text) => Object.assign(out, { met: true, text });
    switch (c.k) {
      case "level": {
        const text = "Reach level " + c.v,
          cur = state.level || 0;
        return cur >= c.v
          ? pass(text)
          : fail(text, `Needs level ${c.v} (currently ${cur})`);
      }
      case "friendship": {
        const text = `Friendship ${c.v} or more`,
          cur = state.friendship || 0;
        return cur >= c.v
          ? pass(text)
          : fail(text, `Needs friendship ${c.v} (currently ${cur})`);
      }
      case "item": {
        const text = "Item: " + itemName(c.v);
        return has(state.items, c.v)
          ? pass(text)
          : fail(text, `Needs item: ${itemName(c.v)}`);
      }
      case "time": {
        const [text, reason] = TIME_TEXT[c.v] || [
          "Only at " + c.v,
          "Only evolves at " + c.v,
        ];
        const ok =
          state.time === c.v || (c.v === "night" && state.time === "full_moon");
        return ok ? pass(text) : fail(text, reason);
      }
      case "weather": {
        const text =
          c.v === "rain"
            ? "Only while it is raining"
            : "Only in " + c.v + " weather";
        return state.weather === c.v
          ? pass(text)
          : fail(text, text.replace("Only", "Only evolves"));
      }
      case "habitat": {
        const name = habitatName(c.v),
          lv = c.lv || 1;
        const text = `Thrive in a ${name} (level ${lv} or higher)`;
        const here = habitatsOf(state).filter((h) => h && h.id === c.v);
        if (here.some((h) => (h.level || 0) >= lv)) return pass(text);
        if (here.length)
          return fail(
            text,
            `The ${name} is level ${Math.max(...here.map((h) => h.level || 0))}; it needs level ${lv}`,
          );
        const cur = habitatsOf(state).find((h) => h && h.id);
        return fail(
          text,
          cur
            ? `Lives in the ${habitatName(cur.id)}; it needs a ${name} (level ${lv}+)`
            : `Needs to live in a ${name} (level ${lv}+)`,
        );
      }
      case "ach": {
        const def = (G.ACHIEVEMENT_DEFS && G.ACHIEVEMENT_DEFS[c.v]) || {};
        const label = def.name || c.v,
          desc = def.desc ? ` (${def.desc})` : "";
        return has(state.achievements, c.v)
          ? pass("Achievement: " + label)
          : fail(
              "Achievement: " + label,
              `Achievement not earned yet: ${label}${desc}`,
            );
      }
      default:
        return fail("Unknown condition " + c.k, "Unknown condition: " + c.k);
    }
  }

  const triggersOf = (edge) => [
    ...new Set(edge.when.map((c) => (G.EVOLUTION_TRIGGER_OF || {})[c.k])),
  ];

  function optionsFor(dex) {
    return edgesOf(dex).map((e) => ({
      to: e.to,
      name: nameOf(e.to),
      when: e.when.map((c) => Object.assign({}, c)),
      triggers: triggersOf(e),
    }));
  }

  function canEvolve(dex, state) {
    const st = state || {};
    const edges = edgesOf(dex).map((e) => {
      const conditions = e.when.map((c) => check(c, st));
      const missing = conditions.filter((c) => !c.met);
      return {
        to: e.to,
        name: nameOf(e.to),
        met: missing.length === 0,
        conditions,
        missing,
        reasons: missing.map((c) => c.reason),
      };
    });
    const ready = edges.filter((e) => e.met);
    return { dex, edges, ready, targets: [...new Set(ready.map((e) => e.to))] };
  }

  // Reverse index (built on first use: the data is static).
  let parentOf = null;
  function parents() {
    if (parentOf) return parentOf;
    parentOf = {};
    for (const from of Object.keys(G.EVOLUTIONS || {}))
      for (const e of G.EVOLUTIONS[from]) parentOf[e.to] = Number(from);
    return parentOf;
  }

  function preEvolutionOf(dex) {
    const p = parents()[dex];
    return p === undefined ? null : p;
  }

  let membersOf = null;
  function familyOf(dex) {
    const f = G.EVOLUTION_FAMILIES && G.EVOLUTION_FAMILIES[dex];
    if (!f) return null;
    if (!membersOf) {
      membersOf = {};
      for (const d of Object.keys(G.EVOLUTION_FAMILIES)) {
        const [id, stage] = G.EVOLUTION_FAMILIES[d];
        (membersOf[id] = membersOf[id] || []).push({ dex: Number(d), stage });
      }
      for (const id of Object.keys(membersOf))
        membersOf[id].sort((a, b) => a.stage - b.stage || a.dex - b.dex);
    }
    return {
      id: f[0],
      stage: f[1],
      members: membersOf[f[0]].map((m) => m.dex),
    };
  }

  G.Evolution = { optionsFor, canEvolve, familyOf, preEvolutionOf, triggersOf };
})();
