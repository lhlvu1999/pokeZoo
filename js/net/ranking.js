/* ============ ranking.js — survival-time leaderboard ============
 * Firestore (designed to use as little of the free tier as possible):
 *
 *   lbs/{board}        SUMMARY: the board's top 50 in ONE document
 *                      { top: { id: { t, uids, names, dex, shiny, lv, kills } }, me, ev }
 *                      Viewing a leaderboard tab = 1 read (previously ~52).
 *   lb/{board}/e/{id}  each player's or team's record (used to compute
 *                      your rank if you're not in the top 50)
 *
 *   board = mode + period:
 *     s_d20261008   solo, today               g_...   group
 *     s_w2026-41    ISO week                  s_m202610  month
 *     s_all2        all-time    (the yearly board was removed on 2026-10-10)
 *     s_all2_p25    all-time with Pikachu only (the per-Pokémon filter only
 *                   exists for all-time: that way each game writes half as much)
 *                   (all2 since Arceus's Judgment: with the ending at
 *                    minute 30, all-time started from scratch; the old boards
 *                    s_all and s_all_pN stay on the server unused)
 *                   (all3 and all the others with an "r" since 18-10-2026:
 *                    no more outrunning Arceus with poison, and ALL
 *                    boards started from scratch)
 *   id = your uid (solo) or the team's uids sorted and joined with "_".
 *
 * Savings:
 *   - Reads are cached for 2 h in the browser (switching tabs and back: 0).
 *   - Your best records are remembered in the browser: when a game ends
 *     nothing needs to be read to know whether you improved, and writes only
 *     happen where you improve.
 *   - The summary is only touched if your record makes the top 50.
 *   - Daily, weekly and monthly boards only store top-50 records: if you
 *     don't make it nothing is written and your rank shows as "outside the top 50".
 *     Your exact rank, even if you're #3,000, only on all-time. With lots of
 *     people playing, this saves about 6 out of 10 leaderboard writes.
 *
 * Periods are counted in Spain time (Europe/Madrid).
 */
G.Ranking = (() => {
  const TZ = 'Europe/Madrid';
  const PERIODS = [['d', 'Daily'], ['w', 'Weekly'], ['m', 'Monthly'], ['a', 'All-time']];
  // Periods where only the top 50 is stored (see above).
  // ('p' = per-Pokémon all-time: almost every game made it onto its
  //  Pokémon's board and wrote; now it's also top 50 only.)
  const TOP_ONLY = new Set(['d', 'w', 'm', 'p']);
  const TOP = 50;
  // Runs shorter than 2 minutes aren't uploaded (they never make a top that
  // matters and were lots of reads and writes for nothing: beginners often
  // die in the first minute; it was 1 min until 14-10-2026).
  const MIN_T = 120;
  // For each Pokémon's all-time board, 5 min: with almost a thousand boards, most
  // don't reach 50 records and accepted any game (2 writes each time; the
  // leaderboard was ~1/5 of Firestore writes on 20-10-2026).
  const MIN_T_MON = 300;
  // Read cache: 2 h (it was 30 min until 20-10-2026). Your new record still
  // shows immediately (on upload, what was written is stored in the cache).
  const TTL = 2 * 3600 * 1000;

  const fbx = () => G.DB.online ? G.DB.fb : null;

  // ---------------- periods ----------------

  function madridDate(date) {
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)) p[x.type] = x.value;
    return { y: +p.year, m: +p.month, d: +p.day };
  }

  /** ISO week (Monday to Sunday) of a y-m-d date. */
  function isoWeek(y, m, d) {
    const t = new Date(Date.UTC(y, m - 1, d));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return { year: t.getUTCFullYear(), week: Math.ceil(((t - y0) / 86400000 + 1) / 7) };
  }

  const ALL = 'all3';                     // all-time (see above)
  function periodIds(date = new Date()) {
    const { y, m, d } = madridDate(date);
    const w = isoWeek(y, m, d);
    const p2 = n => String(n).padStart(2, '0');
    return { d: 'd' + y + p2(m) + p2(d), w: 'w' + w.year + '-' + p2(w.week), m: 'm' + y + p2(m), y: 'y' + y, a: ALL };
  }

  /*
   * Board names: those from periodIds() with an "r" appended (18-10-2026:
   * all reset after the Judgment fix; before that, week and month
   * had a "j", from 14-10). periodIds() stays the same because missions
   * also use it (progress.js). The all-time board is renamed separately (ALL).
   */
  const GEN = 'r';
  function boardIds(date) {
    const p = periodIds(date);
    return Object.assign({}, p, { d: p.d + GEN, w: p.w + GEN, m: p.m + GEN, y: p.y + GEN });
  }

  /** The per-Pokémon filter only exists for all-time. */
  function board(mode, period, dex) {
    return mode + '_' + boardIds()[period] + (dex && period === 'a' ? '_p' + dex : '');
  }

  const col = b => fbx().fs.collection('lb').doc(b).collection('e');
  const sumRef = b => fbx().fs.collection('lbs').doc(b);

  // ---------------- browser cache ----------------

  const mem = new Map();                 // key -> { at, v }
  // Your exact rank (outside the top 50) costs 1 read per 1,000 records
  // ahead of you: it's cached for 6 h, and rechecked sooner if you improve.
  const RANK_TTL = 6 * 3600 * 1000;
  const ttlOf = k => (k.startsWith('r:') ? RANK_TTL : TTL);
  function cacheGet(k) {
    let c = mem.get(k);
    if (!c) { try { c = JSON.parse(localStorage.getItem('ps.rk.c.' + k) || 'null'); } catch (e) { c = null; } if (c) mem.set(k, c); }
    return c && Date.now() - c.at < ttlOf(k) ? c.v : undefined;
  }
  function cacheSet(k, v) {
    const c = { at: Date.now(), v };
    mem.set(k, c);
    try { localStorage.setItem('ps.rk.c.' + k, JSON.stringify(c)); } catch (e) { /* full */ }
  }
  /** Deletes expired entries (so the browser cache doesn't grow without limit). */
  function cachePrune() {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('ps.rk.c.')) continue;
        const c = JSON.parse(localStorage.getItem(k) || 'null');
        if (!c || Date.now() - c.at > ttlOf(k.slice(8))) localStorage.removeItem(k);
      }
    } catch (e) { /* nothing */ }
  }
  cachePrune();

  // Your best records per board (so we don't read before writing).
  // (best2 since 2026-10-12: broken records were removed from the leaderboard; this way
  //  anyone who had one rechecks their real record and can get back on.)
  const bestKey = () => 'ps.rk.best2.' + (fbx() ? fbx().uid : '');
  function bests() { try { return JSON.parse(localStorage.getItem(bestKey()) || '{}'); } catch (e) { return {}; } }
  function saveBests(b) {
    // Only boards for the current periods and the all-time ones are kept.
    const cur = Object.values(boardIds());
    for (const k of Object.keys(b)) if (!cur.some(p => k.split(':')[0].split('_')[1] === p)) delete b[k];
    try { localStorage.setItem(bestKey(), JSON.stringify(b)); } catch (e) { /* full */ }
  }

  // ---------------- per-board threshold ----------------
  /*
   * The lowest top-50 record of each board, once it's full. It can only
   * go up over time, so a stale value is still valid: if your record
   * doesn't beat it, it certainly won't make it and nothing needs to be read (each summary
   * weighs ~30 KB and up to 5 were checked when a game ended; 13-10-2026).
   */
  const THR = 'ps.rk.thr';
  function thresholds() { try { return JSON.parse(localStorage.getItem(THR) || '{}'); } catch (e) { return {}; } }
  function noteTop(b, top) {
    const vals = Object.values(top || {});
    if (vals.length < TOP) return;
    const low = Math.min(...vals.map(v => v.t));
    const t = thresholds();
    if ((t[b] || 0) >= low) return;
    t[b] = low;
    // Only boards for the current periods (and the all-time ones).
    const cur = Object.values(boardIds());
    for (const k of Object.keys(t)) if (!cur.some(p => k.split('_')[1] === p)) delete t[k];
    try { localStorage.setItem(THR, JSON.stringify(t)); } catch (e) { /* full */ }
  }

  // ---------------- saving ----------------

  // Another player's row: fully sanitized (see G.U.int / str), whatever is in the database.
  const rowOf = (id, v) => {
    const U = G.U; v = v || {};
    return { id: U.str(String(id), 200), t: U.int(v.t, 86400), uids: U.list(v.uids, 4).map(x => U.str(x, 128)),
             names: U.list(v.names, 4).map(x => U.str(x, 24)), dex: U.list(v.dex, 4).map(x => U.int(x, 2000)),
             shiny: U.list(v.shiny, 4).map(x => x === true), lv: U.int(v.lv, 999) || 1, kills: U.int(v.kills, 1e9) };
  };
  const sorted = top => Object.entries(top || {}).map(([id, v]) => rowOf(id, v)).sort((a, b) => b.t - a.t);
  const now = () => firebase.firestore.FieldValue.serverTimestamp();

  // ---------------- anti-cheat ----------------

  /*
   * Until 20-10-2026, the start time was recorded in runs/{uid} when a game began,
   * and no record could exceed the real time elapsed since then. It was the
   * biggest source of Firestore writes (1/3) and the rule read it for every record, for
   * protection that could be bypassed by waiting once: it was removed. What remains is the
   * 45 min cap, sensible level and defeat counts, and bans (firestore.rules).
   */
  let busy = Promise.resolve();
  /** When a game starts: uploads pending all-time records (see DEFER). */
  function runStarted() { flushDeferred(); }

  /*
   * Your all-time record OUTSIDE the top 50 (20-10-2026): nobody sees it, it's only
   * used for your exact rank, which is already checked every 6 h (RANK_TTL). So it's
   * uploaded at most once per DEFER; meanwhile, the best one waits in the browser and
   * goes out when another game ends or starts after that time. If you make the
   * top 50 it's uploaded immediately, as always.
   */
  const DEFER = 6 * 3600 * 1000, DEF = 'ps.rk.def';
  const defKey = () => DEF + '.' + (fbx() ? fbx().uid : '');
  function deferred() { try { return JSON.parse(localStorage.getItem(defKey()) || '{}'); } catch (e) { return {}; } }
  function saveDeferred(d) { try { localStorage.setItem(defKey(), JSON.stringify(d)); } catch (e) { /* full */ } }
  /** Is it time to upload it (DEFER has passed) or should it keep waiting? → true if it should be uploaded. */
  function dueOrDefer(b, id, entry) {
    const d = deferred(), k = b + ':' + id, up = (d[k] && d[k].up) || 0;
    if (Date.now() - up >= DEFER) { d[k] = { up: Date.now() }; saveDeferred(d); return true; }
    d[k] = { up, e: entry }; saveDeferred(d);
    return false;
  }
  function flushDeferred() {
    const fb = fbx();
    if (!fb) return;
    const d = deferred();
    let changed = false;
    for (const [k, v] of Object.entries(d)) {
      if (!v || !v.e) { if (v && Date.now() - (v.up || 0) > DEFER) { delete d[k]; changed = true; } continue; }
      if (Date.now() - (v.up || 0) < DEFER) continue;
      const i = k.indexOf(':'), b = k.slice(0, i), id = k.slice(i + 1);
      d[k] = { up: Date.now() }; changed = true;
      // (If there's already a better one in the cloud, the rules reject it: no harm done.)
      col(b).doc(id).set(Object.assign({}, v.e, { at: now() })).catch(() => {});
      mem.delete('r:' + b); try { localStorage.removeItem('ps.rk.c.r:' + b); } catch (e) { /* nothing */ }
    }
    if (changed) saveDeferred(d);
  }
  /** Already uploaded another way (it made the top): nothing to wait for. */
  function clearDeferred(b, id) {
    const d = deferred(), k = b + ':' + id;
    if (d[k] && d[k].e) { d[k] = { up: Date.now() }; saveDeferred(d); }
  }
  /** A record upload in progress (so the next game waits for it to finish). */
  function track(p) { busy = p.catch(() => {}); return p; }

  /** Saves the entry on every board where it improves. → improved periods */
  async function store(boards, id, entry) {
    const fb = fbx();
    const better = [];
    const known = bests();
    await Promise.all(boards.map(async ([b, period]) => {
      const key = b + ':' + id;
      try {
        const topOnly = TOP_ONLY.has(period);
        // If you don't beat the 50th record this browser knows of, you're out: on
        // daily, weekly, monthly and per-Pokémon boards there's nothing to do (not even read).
        const thr = thresholds()[b] || 0;
        if (topOnly && thr && entry.t <= thr) return;
        // Did you already have a better record? On all-time, if this browser doesn't
        // know, your record (small) is read once. On the others the summary says so,
        // and it's read anyway inside the transaction below.
        if (known[key] === undefined && !topOnly) {
          const old = await col(b).doc(id).get();
          known[key] = old.exists ? old.data().t : 0;
        }
        if ((known[key] || 0) >= entry.t) return;
        const data = Object.assign({}, entry, { at: firebase.firestore.FieldValue.serverTimestamp() });
        // If the board is already full and you don't make the top 50, the summary needn't be touched
        // (and on daily, weekly and monthly boards, the record isn't even stored).
        const cached = cacheGet('s:' + b);
        let waiting = false;
        if (thr && entry.t <= thr && !(cached && id in cached)) {
          if (topOnly) { known[key] = entry.t; return; }
          // All-time outside the top 50: at most once per DEFER (see above).
          if (dueOrDefer(b, id, entry)) await col(b).doc(id).set(data);
          else waiting = true;
        } else {
          let entered = true;
          let newTop = null;
          await fb.fs.runTransaction(async tx => {
            const s = await tx.get(sumRef(b));
            const top = Object.assign({}, s.exists ? s.data().top : {});
            // (No "shiny" if there are none: the summary weighs less.)
            const mine = { t: entry.t, uids: entry.uids, names: entry.names, dex: entry.dex, shiny: entry.shiny, lv: entry.lv, kills: entry.kills };
            if (entry.shiny.some(Boolean)) mine.shiny = entry.shiny;
            let ev = '';
            // You already had a better record (another computer): nothing to write.
            if (id in top && top[id].t >= entry.t) { entered = false; newTop = top; return; }
            if (!(id in top) && Object.keys(top).length >= TOP) {
              const low = sorted(top).pop();
              if (low.t >= entry.t) {                                // doesn't make the top
                if (!topOnly) tx.set(col(b).doc(id), data);
                entered = false; newTop = top; return;
              }
              ev = low.id; delete top[ev];
            }
            tx.set(col(b).doc(id), data);
            top[id] = mine;
            tx.set(sumRef(b), { top, me: id, ev });
            newTop = top;
          });
          if (newTop) { cacheSet('s:' + b, newTop); noteTop(b, newTop); }
          if (topOnly && !entered) { known[key] = entry.t; return; }
          if (!topOnly) clearDeferred(b, id);
        }
        known[key] = entry.t;
        if (b.startsWith('g_')) known[b + ':*'] = Math.max(known[b + ':*'] || 0, entry.t);
        // (If the record is waiting to be uploaded, your rank in the cloud hasn't changed yet.)
        if (!waiting) { mem.delete('r:' + b); try { localStorage.removeItem('ps.rk.c.r:' + b); } catch (e) { /* nothing */ } }
        if (period && period !== 'p' && !better.includes(period)) better.push(period);
      } catch (e) { console.warn('[Ranking] could not save to', b, e.code || e.message); }
    }));
    saveBests(known);
    return better;
  }

  function announce(better) {
    if (!better.length) return;
    const names = { d: 'today', w: 'of the week', m: 'of the month', a: 'all-time' };
    const best = PERIODS.map(p => p[0]).filter(p => better.includes(p)).pop();
    G.UI.toast(`New best record ${names[best]} on the leaderboard!`, 3400);
  }

  function submitSolo(r) { return track(submitSoloNow(r)); }
  async function submitSoloNow(r) {
    const fb = fbx();
    if (!fb || !G.Social.me || r.t < MIN_T) return [];
    flushDeferred();
    const ids = boardIds();
    const entry = { t: r.t, uids: [fb.uid], names: [G.Social.me.name], dex: [r.dex], shiny: [!!r.shiny], lv: r.lv, kills: r.kills };
    const boards = PERIODS.map(([p]) => ['s_' + ids[p], p]);
    if (r.t >= MIN_T_MON) boards.push(['s_' + ALL + '_p' + r.dex, 'p']);
    const better = await store(boards, fb.uid, entry);
    announce(better);
    return better;
  }

  /** Uploaded by the host, with the whole team. */
  function submitGroup(r) { return track(submitGroupNow(r)); }
  async function submitGroupNow(r) {
    const fb = fbx();
    if (!fb || r.t < MIN_T || !r.members || r.members.length < 2) return [];
    const ms = r.members.slice().sort((a, b) => (a.uid < b.uid ? -1 : 1));
    const id = ms.map(m => m.uid).join('_');
    const entry = { t: r.t, uids: ms.map(m => m.uid), names: ms.map(m => m.name), dex: ms.map(m => m.dex),
                    shiny: ms.map(m => !!m.shiny), lv: r.lv, kills: r.kills };
    const ids = boardIds();
    const boards = PERIODS.map(([p]) => ['g_' + ids[p], p]);
    if (r.t >= MIN_T_MON) for (const d of new Set(entry.dex)) boards.push(['g_' + ALL + '_p' + d, 'p']);
    const better = await store(boards, id, entry);
    announce(better);
    return better;
  }

  // ---------------- reading ----------------

  /** A board's top 50 (1 read, or 0 if it was read less than 2 h ago). */
  const inflight = new Map();             // board -> read in progress (shared by the list and your rank)
  async function summary(b) {
    const c = cacheGet('s:' + b);
    if (c !== undefined) return c;
    if (!inflight.has(b)) {
      inflight.set(b, sumRef(b).get().then(s => {
        const top = s.exists ? (s.data().top || {}) : {};
        cacheSet('s:' + b, top);
        noteTop(b, top);
        return top;
      }).finally(() => inflight.delete(b)));
    }
    return inflight.get(b);
  }

  /**
   * Best records on a board.
   * @param friendsOnly  only you and your friends
   */
  async function top(mode, period, dex, friendsOnly) {
    const fb = fbx();
    if (!fb) return [];
    const b = board(mode, period, dex);
    const rows = sorted(await summary(b));
    if (!friendsOnly) return rows.slice(0, TOP);
    await G.Social.ensureFriends();          // (the friends list is no longer loaded on sign-in)
    const circle = [fb.uid, ...G.Social.friends.filter(f => f.status === 'ok').map(f => f.uid)].slice(0, 30);
    const inTop = rows.filter(r => r.uids.some(u => circle.includes(u)));
    // Daily, weekly, monthly and per-Pokémon boards have no records outside the top 50.
    if (TOP_ONLY.has(period) || dex) return inTop;
    // Friends not in the top 50: fetched separately (and cached for 2 h).
    const ck = 'f:' + b + ':' + circle.slice().sort().join(',');
    let extra = cacheGet(ck);
    if (extra === undefined) {
      if (mode === 's') {
        const missing = circle.filter(u => !inTop.some(r => r.id === u));
        const docs = await Promise.all(missing.map(u => col(b).doc(u).get().catch(() => null)));
        extra = docs.filter(d => d && d.exists).map(d => rowOf(d.id, d.data()));
      } else {
        const s = await col(b).where('uids', 'array-contains-any', circle).get();
        extra = s.docs.map(d => rowOf(d.id, d.data()));
      }
      cacheSet(ck, extra);
    }
    const all = new Map();
    for (const r of [...inTop, ...extra]) all.set(r.id, r);
    return [...all.values()].sort((a, c) => c.t - a.t).slice(0, TOP);
  }

  /** Your rank on the board (even if you're not in the top). → { pos, t, row } | null */
  async function myRank(mode, period, dex) {
    const fb = fbx();
    if (!fb) return null;
    const b = board(mode, period, dex);
    // Are you in the top 50? Then the rank comes from the summary, at no cost.
    const rows = sorted(await summary(b));
    const i = rows.findIndex(r => r.uids.includes(fb.uid));
    if (i >= 0) return { pos: i + 1, t: rows[i].t, row: rows[i] };
    if (TOP_ONLY.has(period) || dex) return { out: true };
    const ck = 'r:' + b;
    const c = cacheGet(ck);
    if (c !== undefined) return c;
    // If this browser already knows you have no record on this board, don't check.
    const kb = bests(), mk = b + ':' + (mode === 's' ? fb.uid : '*');
    if (kb[mk] === 0) { cacheSet(ck, null); return null; }
    let mine = null;
    if (mode === 's') {
      const d = await col(b).doc(fb.uid).get();
      if (d.exists) mine = rowOf(d.id, d.data());
    } else {
      const s = await col(b).where('uids', 'array-contains', fb.uid).get();
      for (const d of s.docs) { const r = rowOf(d.id, d.data()); if (!mine || r.t > mine.t) mine = r; }
    }
    kb[mk] = mine ? mine.t : 0;
    saveBests(kb);
    let res = null;
    if (mine) { const above = await countAbove(b, mine.t); res = { pos: above + 1, capped: above >= RANK_CAP, t: mine.t, row: mine }; }
    cacheSet(ck, res);
    return res;
  }

  // Count cap: a count() is billed 1 read per 1,000 records counted
  // (on all-time it was ~40 per query). Beyond the cap "#1000+" is shown.
  const RANK_CAP = 1000;
  /**
   * How many entries have a longer time. The SDK's "compat" build doesn't include
   * count(), so the REST aggregation API is used (1 read per
   * 1,000 entries, instead of reading them all). Only used if you're not in the top 50.
   */
  async function countAbove(b, t) {
    const fb = fbx();
    const cfg = G.FIREBASE_CONFIG;
    const base = fb.emulator ? 'http://127.0.0.1:8080/v1' : 'https://firestore.googleapis.com/v1';
    const url = `${base}/projects/${cfg.projectId}/databases/(default)/documents/lb/${encodeURIComponent(b)}:runAggregationQuery`;
    const token = await fb.auth.currentUser.getIdToken();
    const body = { structuredAggregationQuery: {
      structuredQuery: { from: [{ collectionId: 'e' }],
        where: { fieldFilter: { field: { fieldPath: 't' }, op: 'GREATER_THAN', value: { integerValue: String(t) } } } },
      aggregations: [{ alias: 'n', count: { upTo: String(RANK_CAP) } }] } };
    try {
      const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      const n = j && j[0] && j[0].result && j[0].result.aggregateFields && j[0].result.aggregateFields.n;
      return n ? +n.integerValue : 0;
    } catch (e) {
      console.warn('[Ranking] rank:', e.message);
      return 0;
    }
  }

  /** On account deletion: removes your rows from the summaries this browser knows of. */
  async function removeMine() {
    const fb = fbx();
    if (!fb) return;
    const ids = boardIds();
    const boards = new Set();
    for (const m of ['s', 'g']) for (const [p] of PERIODS) boards.add(m + '_' + ids[p]);
    for (const k of Object.keys(bests())) boards.add(k.split(':')[0]);
    await Promise.all([...boards].map(b => fb.fs.runTransaction(async tx => {
      const s = await tx.get(sumRef(b));
      if (!s.exists) return;
      const top = s.data().top || {};
      for (const [id, v] of Object.entries(top)) {
        if (!(v.uids || []).includes(fb.uid)) continue;
        // One row per write (the rules only allow removing one at a time).
        const next = Object.assign({}, top); delete next[id];
        tx.set(sumRef(b), { top: next, me: '', ev: id });
        return;
      }
    }).catch(() => {})));
    try { localStorage.removeItem(bestKey()); } catch (e) { /* nothing */ }
  }

  // ---------------- reports and moderation ----------------

  /** Reports a suspicious record (once per record and player). → true if it was sent */
  const repKey = () => 'ps.rk.rep.' + (fbx() ? fbx().uid : '');
  function reported() { try { return new Set(JSON.parse(localStorage.getItem(repKey()) || '[]')); } catch (e) { return new Set(); } }
  async function report(b, row) {
    const fb = fbx();
    if (!fb) return false;
    const key = b + '__' + row.id;
    const done = reported();
    if (!done.has(key)) {
      // (If you'd already reported it from another computer, the server won't allow a repeat: that's fine.)
      await fb.fs.collection('reports').doc(key + '__' + fb.uid)
        .set({ board: b, e: row.id, names: row.names.slice(0, 4), t: row.t | 0, by: fb.uid, at: now() }).catch(() => {});
      done.add(key);
      try { localStorage.setItem(repKey(), JSON.stringify([...done].slice(-300))); } catch (e) { /* full */ }
    }
    return true;
  }

  // Moderation account (firestore.rules, admin()): the hidden screen in js/ui/mod-ui.js.
  const ADMINS = ['rshaa5gKD3fXw6lE4PPXITbowaG2'];
  const isAdmin = () => !!fbx() && ADMINS.includes(fbx().uid);

  /** Admin: reports, grouped by record (most reported first). */
  async function reports() {
    const s = await fbx().fs.collection('reports').orderBy('at', 'desc').limit(400).get();
    const by = new Map();
    for (const d of s.docs) {
      const v = d.data(), k = v.board + '__' + v.e;
      if (!by.has(k)) by.set(k, { board: G.U.str(v.board, 40), e: G.U.str(v.e, 160), names: G.U.list(v.names, 4).map(x => G.U.str(x, 24)),
                                  t: G.U.int(v.t, 86400), n: 0, ids: [], at: v.at && v.at.toMillis ? v.at.toMillis() : 0 });
      const g = by.get(k); g.n++; g.ids.push(d.id);
    }
    return [...by.values()].sort((a, b) => b.n - a.n || b.at - a.at);
  }

  /** Admin: a record's row in its board's top 50 (or null if it's no longer there). */
  async function entryInfo(b, e) {
    const top = await summary(b);
    return top[e] ? rowOf(e, top[e]) : null;
  }

  /** Admin: removes a record from a board (the record and its top-50 row). */
  async function removeEntry(b, e) {
    const fb = fbx();
    await col(b).doc(e).delete().catch(() => {});
    await fb.fs.runTransaction(async tx => {
      const s = await tx.get(sumRef(b));
      const top = Object.assign({}, s.exists ? s.data().top : {});
      if (!(e in top)) return;
      delete top[e];
      tx.set(sumRef(b), { top, me: '', ev: e });
    }).catch(err => console.warn('[Ranking] remove', b, err.code || err.message));
    cacheSet('s:' + b, undefined);
  }

  /** Admin: removes a player's or team's record from all current boards (and from `also`). */
  async function removeEverywhere(e, mode, dexes = [], also = null) {
    const ids = boardIds();
    const boards = new Set(PERIODS.map(([p]) => mode + '_' + ids[p]));
    for (const d of dexes) boards.add(mode + '_' + ALL + '_p' + d);
    if (also) boards.add(also);
    await Promise.all([...boards].map(b => removeEntry(b, e)));
  }

  /**
   * Admin: removes from ALL boards the records over `maxT` seconds (the
   * rows of each top 50 and the standalone all-time records). With Arceus's
   * Judgment no legitimate player goes past ~32 min. → { rows, boards }
   */
  async function purgeAbove(maxT, onProgress) {
    const fs = fbx().fs;
    const all = await fs.collection('lbs').get();
    let rows = 0, boards = 0, n = 0;
    for (const d of all.docs) {
      n++;
      if (onProgress && n % 50 === 0) onProgress(n, all.size);
      const top = d.data().top || {};
      const bad = Object.keys(top).filter(id => (top[id].t || 0) > maxT);
      if (!bad.length) continue;
      await fs.runTransaction(async tx => {
        const s = await tx.get(d.ref);
        const cur = Object.assign({}, (s.exists && s.data().top) || {});
        const gone = Object.keys(cur).filter(id => (cur[id].t || 0) > maxT);
        if (!gone.length) return;
        for (const id of gone) delete cur[id];
        tx.set(d.ref, { top: cur, me: '', ev: gone[0] });
      });
      await Promise.all(bad.map(id => fs.collection('lb').doc(d.id).collection('e').doc(id).delete().catch(() => {})));
      rows += bad.length; boards++;
      mem.delete('s:' + d.id); try { localStorage.removeItem('ps.rk.c.s:' + d.id); } catch (e) { /* nothing */ }
    }
    // All-time records not in the top 50 (used for the exact rank).
    for (const b of ['s_' + ALL, 'g_' + ALL]) {
      const q = await col(b).where('t', '>', maxT).get();
      await Promise.all(q.docs.map(e => e.ref.delete().catch(() => {})));
      rows += q.size;
    }
    return { rows, boards };
  }

  /** Admin: bans or unbans an account from the leaderboard (banned = can't upload records). */
  function setMarked(uid, on) { return fbx().fs.collection('saves').doc(uid).update({ ban: !!on }); }
  /** Admin: deletes already-reviewed reports. */
  function dismiss(ids) { return Promise.all(ids.map(id => fbx().fs.collection('reports').doc(id).delete().catch(() => {}))); }
  /** Admin: accounts banned from the leaderboard. */
  async function markedAccounts() {
    const s = await fbx().fs.collection('saves').where('ban', '==', true).limit(100).get();
    return s.docs.map(d => { const v = d.data().save || {}; return { uid: d.id, name: v.name || '?', coins: v.coins || 0,
      t1: (v.tickets || {}).t1 || 0, t10: (v.tickets || {}).t10 || 0, owned: Object.keys(v.owned || {}).length }; });
  }

  return { PERIODS, periodIds, board, runStarted, submitSolo, submitGroup, top, myRank, removeMine,
           report, reported, isAdmin, reports, entryInfo, removeEntry, purgeAbove, removeEverywhere, setMarked, dismiss, markedAccounts };
})();
