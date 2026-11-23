/* ============ talk.js — Pokemon Park: the chatter of the residents, session side (design doc 6.2) ============
 * dialogue.js chooses WHAT a resident says (a pure function); this file decides WHETHER it says it now, remembers what it said, and keeps the
 * queues the screens read. Nothing here draws.
 *
 *   say(p, event, id, o)   one line for resident `id` (a resident of a park, or a stored one). The line is queued for the screens (take()).
 *                          → the entry { rid, dex, name, text, event, id, at, prio, shiny } or null (unknown resident, a tap inside its cooldown, or the
 *                          per-minute cap for chatter nobody asked for: `o.ambient`).
 *   MEMORY (saved)         resident.mem keeps the ids of the last 6 lines of its everyday chatter (tap, greet, work, rest, weather) in the SAVE, so the same
 *                          line never comes twice in a row even after a reload; the rare events (a goodbye, a hatch...) remember in the session only.
 *   COOLDOWNS (session)    a tap on the same resident is answered again only after BondConfig.TALK.tapCooldownMs; unasked chatter is capped at
 *                          BUBBLE.cap a minute for the whole park. The counters that make the choice deterministic per (resident, day, event, n) are
 *                          session-only: the day and the memory already change the choice after a reload.
 *   MOMENTS                queueMoment / nextMoment: the bond moments waiting to be shown (one at a time, shown by the screens when nothing blocks).
 *   WIRING                 the rules call note(p, event, id, o) at the few places where the event happens (a hatch, an evolution, a claimed request,
 *                          Storage...); the screens call take() each frame and show what they get as a bubble, a caption and a live-region line.
 */
G.Park = G.Park || {};
G.Park.Talk = (() => {
  const B = () => G.Park.BondConfig;
  const D = () => G.Park.Dialogue;
  const Pt = () => G.Park.Partner;
  const PRIO = { tap: 3, return: 2, return_retreat: 2, return_tired: 2, rescue: 2, evolve_pre: 2, evolve: 2, hatch: 2, catch: 2, shiny: 2, request: 2, gift: 2, store: 2, withdraw: 2, release: 2, legend: 2, upkeep: 2, work: 2, rest: 2, greet: 1, weather: 1 };

  let out = []; // lines waiting for the screens
  let moments = []; // [{ rid, tier }]
  let lastTap = {}; // resident id -> ms of its last answered tap
  let recent = []; // ms of the last unasked bubbles (the cap's window)
  let counters = {}; // "id:event" -> how many lines it said this session
  let weatherSeen = {}; // park id -> the weather id last remarked on
  let sessMem = {}; // resident id -> the last line ids of the rare events (session only: a rule's record is never touched by a goodbye)
  const SAVED = ["tap", "greet", "work", "rest", "weather"]; // the chatter whose memory lives in the save (resident.mem)
  let clock = () => Date.now();

  const now = (o) => (o && o.now != null ? o.now : clock());
  const rec = (p, id) => (p.residents || []).find((r) => r.id === id) || (p.box || []).find((r) => r.id === id) || null;

  /** Milliseconds until a tap on this resident is answered again (0 = now). */
  function tapWait(id, t = clock()) {
    return Math.max(0, B().TALK.tapCooldownMs - (t - (lastTap[id] == null ? -1e12 : lastTap[id])));
  }
  /** Unasked bubbles in the last minute. */
  function windowCount(t = clock()) {
    recent = recent.filter((x) => t - x < B().TALK.windowMs);
    return recent.length;
  }

  /** A line for a resident and an event: see the header. */
  function say(p, event, id, o = {}) {
    const r = p && rec(p, id);
    if (!r || !G.Park.DialogueConfig.EVENTS[event]) return null;
    const t = now(o);
    if (event === "tap" && !o.force && tapWait(id, t) > 0) return null;
    if (o.ambient && windowCount(t) >= B().BUBBLE.cap) return null;
    const saved = SAVED.includes(event);
    const key = id + ":" + event;
    const counter = counters[key] || 0;
    const partner = Pt().get(p);
    const pk = (p.parks || []).find((x) => x.id === r.park);
    const kind = o.kind || (o.weatherId ? D().weatherKind(o.weatherId) : undefined);
    const l = D().line(r, event, {
      day: p.day | 0,
      counter,
      mem: saved ? r.mem : sessMem[id],
      partner: partner && partner.id !== r.id ? partner : null,
      kind,
      tier: o.tier,
      vars: { park: pk ? pk.name : "", item: o.item, n: o.n, weatherId: o.weatherId },
    });
    if (!l) return null;
    counters[key] = counter + 1;
    if (saved) r.mem = D().remember(r.mem, l.id);
    else sessMem[id] = D().remember(sessMem[id], l.id);
    if (event === "tap") lastTap[id] = t;
    if (o.ambient) recent.push(t);
    const e = { rid: id, dex: r.dex, name: Pt().nameOf(r), text: l.text, event, id: l.id, at: t, prio: PRIO[event] || 1, shiny: !!r.shiny, src: l.src, tier: l.tier };
    out.push(e);
    if (out.length > B().BUBBLE.queueMax * 2) out = out.slice(-B().BUBBLE.queueMax * 2);
    return e;
  }
  /** The rules' door: like say(), and never throws (a line must not break a rule). */
  function note(p, event, id, o) {
    try {
      return say(p, event, id, o || {});
    } catch (err) {
      return null;
    }
  }

  /** The lines waiting for the screens, oldest first (the stale ones are dropped); the queue is emptied. */
  function take(t = clock()) {
    const list = out.filter((e) => t - e.at <= B().BUBBLE.staleMs);
    out = [];
    return list;
  }
  /** The waiting lines for which `fn(entry)` is true, taken out of the queue (a caller that shows them itself, like the report of a trip). */
  function takeWhere(fn) {
    const got = out.filter(fn);
    out = out.filter((e) => !fn(e));
    return got;
  }
  const waiting = () => out.length;

  // ---------------- events with a speaker to find ----------------

  /** The park wakes up (it opens, or the player is back): the partner (or the closest friend there) says hello. */
  function greet(p, parkId, o = {}) {
    const who = Pt().voiceFor(p, parkId);
    return who ? say(p, "greet", who.id, Object.assign({ ambient: true }, o)) : null;
  }
  /** Who speaks for a trip: the partner when it was on the team, else the first of the team (0 when there is none). */
  function speakerOf(p, exp) {
    if (!exp || !Array.isArray(exp.team) || !exp.team.length) return 0;
    const pr = Pt().get(p);
    return pr && exp.team.includes(pr.id) ? pr.id : exp.team[0];
  }
  /** An expedition ended (`how`: complete | retreat | exhausted): the partner if it was on the team, else the leader. */
  function returned(p, exp, how, o = {}) {
    const id = speakerOf(p, exp);
    if (!id) return null;
    const event = how === "retreat" ? "return_retreat" : how === "exhausted" ? "return_tired" : "return";
    return say(p, event, id, o);
  }
  /** Something for the park to remark on (a request claimed, upkeep short, a legend): the partner or the closest friend of that park. */
  function remark(p, event, parkId, o = {}) {
    const who = Pt().voiceFor(p, parkId, { exclude: o.exclude });
    return who ? say(p, event, who.id, o) : null;
  }
  /**
   * The quiet chatter of the scene: when the weather of the park changed since the last remark, a resident of it says so; else a resident that is
   * resting or working in the scene mutters (`o.states`: { id: 'rest' | 'work' | ... }). Always capped (ambient). → the entry or null
   */
  function ambient(p, parkId, o = {}) {
    const here = (p.residents || []).filter((r) => r.park === parkId && !Pt().away(p, r.id));
    if (!here.length) return null;
    const rnd = o.rnd || Math.random;
    if (o.weatherId && weatherSeen[parkId] !== o.weatherId) {
      const first = weatherSeen[parkId] === undefined;
      weatherSeen[parkId] = o.weatherId;
      if (!first) {
        const who = Pt().voiceFor(p, parkId);
        const e = who && say(p, "weather", who.id, Object.assign({}, o, { ambient: true }));
        if (e) return e;
      }
    }
    const states = o.states || {};
    const doing = here.filter((r) => states[r.id] === "rest" || states[r.id] === "work");
    const pr = Pt().get(p);
    const pool = doing.length ? doing : [];
    if (!pool.length) return null;
    const pick = pr && pool.includes(pr) && rnd() < 0.5 ? pr : pool[Math.floor(rnd() * pool.length)];
    return say(p, states[pick.id] === "work" ? "work" : "rest", pick.id, Object.assign({}, o, { ambient: true }));
  }

  // ---------------- the moments ----------------

  function queueMoment(id, tier) {
    if (!moments.some((m) => m.rid === id && m.tier === tier)) moments.push({ rid: id, tier });
  }
  const momentsWaiting = () => moments.length;
  /**
   * The next moment to show: { rid, tier, rec, script } (the resident still lives in a park and the table has its script), or null. The queue loses
   * the ones it passes over. The screens call it only when nothing blocks (no scene, no popup, no walk).
   */
  function nextMoment(p) {
    while (moments.length) {
      const m = moments.shift();
      const r = p && (p.residents || []).find((x) => x.id === m.rid);
      const script = r && D().moment(r, m.tier);
      if (r && script) return { rid: m.rid, tier: m.tier, rec: r, script };
    }
    return null;
  }
  const clearMoments = () => {
    moments = [];
  };

  function reset() {
    out = [];
    moments = [];
    lastTap = {};
    recent = [];
    counters = {};
    weatherSeen = {};
    sessMem = {};
  }
  /** For tests: a fake clock (null puts the real one back). */
  function setClock(fn) {
    clock = fn || (() => Date.now());
  }

  return { say, note, take, takeWhere, waiting, tapWait, windowCount, greet, speakerOf, returned, remark, ambient, queueMoment, momentsWaiting, nextMoment, clearMoments, reset, setClock, PRIO };
})();
