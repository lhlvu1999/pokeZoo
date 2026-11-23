/* ============ dialogue.js — Pokemon Park: which line a resident says (design doc 6.2) ============
 * PURE: no save, no DOM, no clock. The words are in dialogue-config.js; the session (cooldowns, caps, the memory in the save, the queue the screens
 * read) is talk.js.
 *
 *   line(rec, event, o)   one line for a resident and an event, chosen only from (resident id, day, event, counter): the same inputs always give the
 *                         same line. `o.mem` (the ids of the last lines it said) keeps the same line from coming twice in a row; the line ids are short
 *                         hashes of the text, so adding or editing lines never needs an id.
 *                         → { id, text, event, group, tier, src: 'voice' | 'partner' | 'weather' | 'species' | 'type' } or null
 *   moment(rec, tier)     the bond moment script of a tier (1..3): { tier, title, lines: [{ narr, text }], words }
 *   check()               the self-check of the tables (a test and the dev Bond lab run it): { ok, errors, counts }
 *   simulate(rec, ev, n)  n selections in a row with the memory in use: how many lines came up and whether any came twice in a row
 */
G.Park = G.Park || {};
G.Park.Dialogue = (() => {
  const C = () => G.Park.DialogueConfig;
  const B = () => G.Park.BondConfig;
  const AMBIENT = ["tap", "greet", "work", "rest", "weather"]; // the events that may carry a flavour line of the species or the type
  const PARTNER_EVENTS = ["tap", "greet"]; // ...and a line about the favourite partner
  const PH_RE = /\{(\w+)\}/g;
  const DEFAULTS = { name: "me", park: "the park", weather: "weather", item: "treat", n: "1", partner: "my friend" };

  /** The id of a line: a 32-bit FNV-1a hash of its text in base 36 (stable, short, never stored with the words). */
  function idOf(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }
  const eventIx = (e) => Math.max(0, Object.keys(C().EVENTS).indexOf(e));
  const persOf = (rec) => (C().VOICES[rec && rec.pers] ? rec.pers : "Calm");
  const speciesName = (rec) => (G.DEX_BY && G.DEX_BY[rec.dex] ? G.DEX_BY[rec.dex].name : "me");
  const nameOf = (rec) => (rec && rec.nick) || speciesName(rec || {});

  /** The tone group (a/b/c or lo/hi) a tier speaks in for an event. */
  const groupFor = (event, tier) => C().groupOf(tier, !!(C().EVENTS[event] && C().EVENTS[event].common));
  /** The lines of one cell: VOICES[personality][event][group]. */
  const cellOf = (pers, event, group) => (((C().VOICES[pers] || {})[event] || {})[group] || []).slice();
  const weatherKind = (id) => C().WEATHER_KIND[id] || (C().WEATHER[id] ? id : "sun");

  function fill(text, vars) {
    return text.replace(PH_RE, (m, k) => (vars[k] != null && vars[k] !== "" ? String(vars[k]) : DEFAULTS[k] != null ? DEFAULTS[k] : ""));
  }

  /**
   * One line. `o` = { day, counter, mem: [line ids], tier (else read from rec.friend), partner: the partner's record (for a line about it), kind: the
   * weather kind, vars: { park, weather, item, n } }. Deterministic: only the arguments decide.
   */
  function line(rec, event, o = {}) {
    const ev = C().EVENTS[event];
    if (!ev || !rec) return null;
    const pers = persOf(rec),
      tier = o.tier != null ? Math.max(0, Math.min(B().MAX_TIER, o.tier | 0)) : B().tierOf(rec.friend),
      group = groupFor(event, tier),
      mem = Array.isArray(o.mem) ? o.mem : [];
    const evIx = eventIx(event),
      day = o.day | 0,
      counter = o.counter | 0;
    const rnd = (k) => G.U.hash((rec.id | 0) * 16 + k, evIx * 100003 + counter, day ^ 0x2f1b);
    const T = B().TALK;
    const asPool = (list, src) => list.map((text) => ({ id: idOf(text), text, src }));
    let pool = null;
    if (PARTNER_EVENTS.includes(event) && o.partner && o.partner.id !== rec.id && tier >= 1 && rnd(3) < 1 / T.partnerLineOneIn)
      pool = asPool(C().ABOUT_PARTNER[pers] || [], "partner");
    if (!pool && event === "weather" && rnd(4) < 0.5) {
      const kind = o.kind || weatherKind(o.vars && o.vars.weatherId);
      pool = asPool(C().WEATHER[kind] || [], "weather");
    }
    if (!pool && AMBIENT.includes(event) && rnd(1) < 1 / T.flavourOneIn) {
      const sp = C().SPECIES[rec.dex];
      if (sp) pool = asPool(sp, "species");
      else {
        const types = ((G.DEX_BY && G.DEX_BY[rec.dex] && G.DEX_BY[rec.dex].types) || []).filter((t) => C().TYPES[t]);
        if (types.length) pool = asPool(C().TYPES[types[Math.floor(rnd(2) * types.length)]], "type");
      }
    }
    if (!pool || !pool.length) pool = asPool(cellOf(pers, event, group), "voice");
    if (!pool.length) return null;
    const last = mem[mem.length - 1];
    const fresh = pool.filter((x) => !mem.includes(x.id));
    const use = fresh.length ? fresh : pool.filter((x) => x.id !== last);
    const from = use.length ? use : pool;
    const pick = from[Math.floor(rnd(5) * from.length)];
    const vars = Object.assign({}, o.vars || {}, { name: o.name || nameOf(rec) });
    if (o.partner) vars.partner = nameOf(o.partner);
    if (o.kind && !vars.weather) vars.weather = C().WEATHER_WORD[o.kind];
    return { id: pick.id, text: fill(pick.text, vars), event, group, tier, src: pick.src };
  }

  /** The memory after saying a line: the last `memory` ids, newest last, no duplicates of the newest. */
  function remember(mem, id) {
    const m = (Array.isArray(mem) ? mem : []).filter((x) => x !== id);
    m.push(id);
    return m.slice(-B().TALK.memory);
  }

  const wordsOf = (s) => s.trim().split(/\s+/).filter(Boolean).length;

  /** The bond moment of a tier for a resident: its personality's script, `{name}` filled. null for a tier without one. */
  function moment(rec, tier) {
    const script = (C().MOMENTS[persOf(rec)] || {})[tier];
    if (!script || !rec) return null;
    const name = nameOf(rec);
    const lines = script.map((t) => ({ narr: t.startsWith("~"), text: fill(t.replace(/^~/, ""), { name }) }));
    return { tier, title: `A moment with ${name}`, lines, words: lines.reduce((n, l) => n + wordsOf(l.text), 0), history: C().HISTORY[tier] };
  }

  /** The memories of a resident (its `memories`: { tier, day }), the texts regenerated from the table, oldest first. */
  function memories(rec) {
    return (Array.isArray(rec && rec.memories) ? rec.memories : [])
      .map((m) => ({ day: m.day, ...moment(rec, m.tier) }))
      .filter((m) => m.lines)
      .sort((a, b) => a.tier - b.tier);
  }

  // ---------------- the self-check ----------------

  /** How many lines each cell holds: { personality: { event: { group: n } } } and the totals. */
  function counts() {
    const out = {};
    let total = 0;
    for (const pers of C().PERSONALITIES) {
      out[pers] = {};
      for (const [event, ev] of Object.entries(C().EVENTS)) {
        out[pers][event] = {};
        for (const g of ev.common ? C().GROUPS.common : C().GROUPS.rare) {
          const n = cellOf(pers, event, g).length;
          out[pers][event][g] = n;
          total += n;
        }
      }
    }
    return { cells: out, voiceLines: total };
  }

  /** Checks one text against the rules of every line. Pushes the problems into `errs`. */
  function checkText(text, where, ph, errs, seen) {
    if (typeof text !== "string" || !text.trim()) return errs.push(`${where}: empty line`);
    if (text.length > B().LINE_MAX) errs.push(`${where}: ${text.length} characters (max ${B().LINE_MAX}): ${text}`);
    if (/\s{2,}/.test(text) || text !== text.trim()) errs.push(`${where}: stray white space: ${text}`);
    if (/^\{/.test(text) && !ph.partnerFirst) errs.push(`${where}: starts with a placeholder: ${text}`);
    const low = text.toLowerCase();
    for (const w of B().FORBIDDEN) if (low.includes(w)) errs.push(`${where}: forbidden word "${w}": ${text}`);
    for (const m of text.matchAll(PH_RE)) if (!ph.allowed.includes(m[1])) errs.push(`${where}: placeholder {${m[1]}} is not allowed here: ${text}`);
    if (/[{}]/.test(text.replace(PH_RE, ""))) errs.push(`${where}: a stray brace: ${text}`);
    const id = idOf(text.replace(/^~/, ""));
    if (seen) {
      if (seen.has(id)) errs.push(`${where}: duplicate line (same id as ${seen.get(id)}): ${text}`);
      else seen.set(id, where);
    }
  }

  /**
   * The self-check of the tables. → { ok, errors: [string], counts }. Every cell of every personality has enough lines (3 for the common events, 2
   * for the rare ones), every placeholder is allowed for its event, no line is over 90 characters, none starts with a placeholder, none names a
   * forbidden word, no two lines share an id, every moment script has 3 or 4 lines and 30 to 60 words, and every weather id and type is covered.
   */
  function check() {
    const errs = [],
      cfg = C(),
      seen = new Map();
    const EV = cfg.EVENTS;
    for (const pers of cfg.PERSONALITIES) {
      const v = cfg.VOICES[pers];
      if (!v) {
        errs.push(`missing voice ${pers}`);
        continue;
      }
      for (const k of Object.keys(v)) if (!EV[k]) errs.push(`${pers}: unknown event ${k}`);
      for (const [event, ev] of Object.entries(EV)) {
        const groups = ev.common ? cfg.GROUPS.common : cfg.GROUPS.rare,
          min = ev.common ? 3 : 2;
        const cellKeys = Object.keys(v[event] || {});
        for (const k of cellKeys) if (!groups.includes(k)) errs.push(`${pers}.${event}: unknown group ${k}`);
        for (const g of groups) {
          const lines = cellOf(pers, event, g);
          if (lines.length < min) errs.push(`${pers}.${event}.${g}: ${lines.length} lines (needs ${min})`);
          lines.forEach((t, i) => checkText(t, `${pers}.${event}.${g}[${i}]`, { allowed: ev.ph }, errs, seen));
        }
      }
      (cfg.ABOUT_PARTNER[pers] || []).forEach((t, i) => checkText(t, `ABOUT_PARTNER.${pers}[${i}]`, { allowed: ["name", "park", "partner"], partnerFirst: true }, errs, seen));
      if ((cfg.ABOUT_PARTNER[pers] || []).length < 2) errs.push(`ABOUT_PARTNER.${pers}: needs 2 lines`);
    }
    const kinds = Object.keys(cfg.WEATHER_WORD);
    for (const kind of kinds) {
      const l = cfg.WEATHER[kind] || [];
      if (l.length < 3) errs.push(`WEATHER.${kind}: ${l.length} lines (needs 3)`);
      l.forEach((t, i) => checkText(t, `WEATHER.${kind}[${i}]`, { allowed: ["name", "park"] }, errs, seen));
    }
    for (const [id, kind] of Object.entries(cfg.WEATHER_KIND)) if (!kinds.includes(kind)) errs.push(`WEATHER_KIND.${id}: unknown kind ${kind}`);
    if (G.Park.Biomes && G.Park.Biomes.LIST)
      for (const b of G.Park.Biomes.LIST) for (const w of b.weather) if (!cfg.WEATHER_KIND[w.id]) errs.push(`weather id ${w.id} of ${b.id} has no kind`);
    const types = G.DEX ? [...new Set(G.DEX.flatMap((d) => d.types))] : Object.keys(cfg.TYPES);
    for (const t of types) {
      const l = cfg.TYPES[t] || [];
      if (l.length < 2) errs.push(`TYPES.${t}: ${l.length} lines (needs 2)`);
      l.forEach((x, i) => checkText(x, `TYPES.${t}[${i}]`, { allowed: ["name", "park"] }, errs, seen));
    }
    for (const [dex, l] of Object.entries(cfg.SPECIES)) {
      if (G.DEX_BY && !G.DEX_BY[dex]) errs.push(`SPECIES.${dex}: unknown species`);
      if (l.length < 2) errs.push(`SPECIES.${dex}: needs 2 lines`);
      l.forEach((x, i) => checkText(x, `SPECIES.${dex}[${i}]`, { allowed: ["name", "park"] }, errs, seen));
    }
    for (const pers of cfg.PERSONALITIES)
      for (const tier of [1, 2, 3]) {
        const s = (cfg.MOMENTS[pers] || {})[tier];
        if (!s) {
          errs.push(`MOMENTS.${pers}.${tier}: missing`);
          continue;
        }
        const M = B().MOMENT;
        if (s.length < M.minLines || s.length > M.maxLines) errs.push(`MOMENTS.${pers}.${tier}: ${s.length} lines`);
        s.forEach((t, i) => checkText(t.replace(/^~/, ""), `MOMENTS.${pers}.${tier}[${i}]`, { allowed: ["name"], partnerFirst: true }, errs, seen));
        const words = s.reduce((n, t) => n + wordsOf(t.replace(/^~/, "").replace(PH_RE, "x")), 0);
        if (words < M.minWords || words > M.maxWords) errs.push(`MOMENTS.${pers}.${tier}: ${words} words (needs ${M.minWords} to ${M.maxWords})`);
        if (!s[0].startsWith("~")) errs.push(`MOMENTS.${pers}.${tier}: the first line should be narration (~)`);
      }
    for (const t of [1, 2, 3]) if (!cfg.HISTORY[t]) errs.push(`HISTORY.${t}: missing`);
    return { ok: !errs.length, errors: errs, counts: counts() };
  }

  /**
   * n selections in a row for one resident and event, the memory in use: { n, distinct, immediateRepeats, ids }. `o` as in line(); the counter runs 0..n-1.
   */
  function simulate(rec, event, n = 1000, o = {}) {
    let mem = (o.mem || []).slice(),
      prev = null,
      repeats = 0;
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      const l = line(rec, event, Object.assign({}, o, { counter: i, mem, day: (o.day | 0) + Math.floor(i / 7) }));
      if (!l) return { n: i, distinct: seen.size, immediateRepeats: repeats, ids: [...seen] };
      if (prev === l.id) repeats++;
      prev = l.id;
      seen.add(l.id);
      mem = remember(mem, l.id);
    }
    return { n, distinct: seen.size, immediateRepeats: repeats, ids: [...seen] };
  }

  return { idOf, line, remember, moment, memories, check, counts, simulate, groupFor, cellOf, weatherKind, fill, nameOf, wordsOf };
})();
