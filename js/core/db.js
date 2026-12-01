/* ============ db.js — database: Firebase (cloud) or local ============
 * ALL access to persistent data goes through here. The rest of the game only
 * uses G.DB.*.
 *
 * Two modes (decided in ready()):
 *
 *   CLOUD (Firebase Authentication + Cloud Firestore)
 *     If there's a config in js/core/firebase-config.js and the game is opened
 *     from a website (http/https, localhost too). The save is stored in
 *     saves/{uid} and can be continued on any computer.
 *       - Username + password: Firebase requires an email, so the name is
 *         converted into an internal one (nothing is ever sent to it).
 *       - Google account.
 *     A local copy is also kept so you can play offline; when
 *     syncing it's MERGED (see merge): collections are combined and no
 *     Pokémon or shiny is ever lost.
 *
 *   LOCAL (localStorage)
 *     If there's no config or it's opened by double-click (file://). Same as
 *     before: accounts and saves only in this browser.
 *       ps.accounts      { clave: { name, salt, hash, created } }
 *       ps.save.<clave>  that account's save
 *       ps.session       last account with an active session
 *
 * Guest mode plays with an in-memory save that isn't stored.
 */
G.DB = (() => {
  const K_ACC = 'ps.accounts', K_SES = 'ps.session', K_SAVE = 'ps.save.';
  const K_CLOUD = 'ps.cloud.', K_MIGRATED = 'ps.migrated.';
  const VERSION = 3;
  const START_COINS = 500;
  // Local-only testing: every Pokémon (and its shiny) owned and every upgrade maxed
  // on sign-in. Never applies to cloud accounts, so the live site is unaffected.
  const UNLOCK_ALL_LOCAL = true;
  const SDK = 'https://www.gstatic.com/firebasejs/13.0.0/';
  const NAME_DOMAIN = 'jugadores.pokesurvivor.net';   // only for the internal email (existing accounts use it: do not change)

  let mode = 'local';       // 'cloud' | 'local'
  let localReason = '';     // why there's no cloud: 'file' | 'config' | 'host' | 'error'
  let user = null;          // display name
  let key = null;           // local key (lowercase) or Firebase uid
  let guest = false;
  let save = null;
  let storageOk = true;

  // ---------------- safe local storage ----------------

  function read(k) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }
    catch (e) { storageOk = false; return null; }
  }
  function write(k, v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem(k, s); return true; }
    catch (e) {
      // Browser storage full (mostly from what the ranking stores): free what's
      // expendable and retry. Previously the save copy silently stopped
      // being stored and, on reload, it went back to the cloud one.
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key && /^ps\.rk\.c\./.test(key)) localStorage.removeItem(key);
        }
        localStorage.setItem(k, s); return true;
      } catch (e2) { storageOk = false; return false; }
    }
  }
  function remove(k) { try { localStorage.removeItem(k); } catch (e) { /* nothing */ } }

  // ---------------- save ----------------

  function newSave(name) {
    return {
      v: VERSION,
      name,
      created: Date.now(),
      updated: Date.now(),    // last modification (for merging)
      coins: START_COINS,
      owned: {},              // dex -> { at, from: 'starter'|'gacha'|'wild' }
      shiny: {},              // dex -> { at, from } — shiny variants obtained
      partner: null,          // dex of the Pokémon you play with
      partnerShiny: false,    // play with its shiny version (if you have it)
      starter: null,          // dex you got from the quiz
      personality: null,      // { trait, scores }
      upgrades: {},           // (legacy) account upgrades; now they're per Pokémon
      pupg: {},               // dex -> { id -> level }: each Pokémon's upgrades
      dfav: {},               // dex -> date: collection favorite (negative = removed at that time)
      pused: {},              // dex -> runs played with it ("most used" sort)
      pstart: {},             // dex -> chosen starting move (Upgrades → Starting move)
      tickets: { t1: 0, t10: 0 },   // gacha tickets (x1 and x10)
      pity: {},               // banner generation -> pulls without a ★5
      legends: {},            // dex -> date: legendaries defeated in rifts
      arenas: {},             // type -> date: rift arenas won
      itemsFound: {},         // id -> date: equippable items found
      evoMoves: {},           // id -> date: moves ever evolved
      ach: {},                // id -> date: achievements earned
      missions: {},           // daily / weekly missions (systems/progress.js)
      profile: { favs: [], title: '' },   // public profile: 3 favorites and title
      park: null,             // Pokémon Park (js/park/*): its own section; null until the park is started
      link: null,             // Survivor <-> Park link (js/link/*): deliveries, companions, gifts, partners; null until used
      stats: { runs: 0, bestTime: 0, bestLevel: 0, totalKills: 0, pulls: 0, coinsEarned: 0, shinies: 0,
               bossesTotal: 0, riftWins: 0, evolutions: 0, missionsDone: 0, groupRuns: 0, bestGroupTime: 0 }
    };
  }

  /** Fills in missing fields in saves from older versions. */
  function migrate(s, name) {
    const base = newSave(name || s.name);
    for (const k in base) if (s[k] == null) s[k] = base[k];
    for (const k in base.stats) if (s.stats[k] == null) s.stats[k] = base.stats[k];
    // v1 -> v2: there was a single banner (Kanto) with pity as a number.
    if (typeof s.pity === 'number') s.pity = { 1: s.pity };
    // v2 -> v3: upgrades belonged to the account; they move to the partner at that time.
    if (!s.pupgDone) {
      if (s.partner && Object.values(s.upgrades || {}).some(v => v > 0)) {
        s.pupg[s.partner] = Object.assign({}, s.upgrades);
      }
      s.pupgDone = true;
    }
    // v4: the personality traits were saved in Spanish; they are now the English ones.
    if (s.personality && typeof s.personality === 'object') {
      const T = { valiente: 'brave', impulsivo: 'impulsive', prudente: 'cautious', leal: 'loyal', paciente: 'patient', dulce: 'sweet',
        tímido: 'shy', travieso: 'mischievous', sereno: 'serene', astuto: 'cunning', alegre: 'cheerful', tenaz: 'tenacious',
        orgulloso: 'proud', solitario: 'solitary', tranquilo: 'calm', caótico: 'chaotic' };
      if (T[s.personality.trait]) s.personality.trait = T[s.personality.trait];
      if (s.personality.scores && typeof s.personality.scores === 'object') {
        const sc = {};
        for (const k of Object.keys(s.personality.scores)) sc[T[k] || k] = s.personality.scores[k];
        s.personality.scores = sc;
      }
    }
    s.tickets = Object.assign({ t1: 0, t10: 0 }, s.tickets);
    sanitize(s);
    s.v = VERSION;
    return s;
  }

  /**
   * Removes impossible values from a hand-edited save (the browser copy
   * can be tampered with): negative or odd numbers, upgrades above the
   * maximum and Pokémon that don't exist. Whatever is possible is blocked by the
   * server (firestore.rules, saves).
   */
  function sanitize(s) {
    const n = v => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
    s.coins = n(s.coins);
    s.tickets.t1 = n(s.tickets.t1);
    s.tickets.t10 = n(s.tickets.t10);
    // Pokémon Park: its own rules clean the contents (G.Park.sanitize, only when that page is loaded).
    if (!isObj(s.park)) s.park = null;
    else if (G.Park && G.Park.sanitize) G.Park.sanitize(s.park);
    // Survivor link: its own rules clean it (G.Link.sanitize); a page without the link scripts leaves it untouched.
    if (!isObj(s.link)) s.link = null;
    else if (G.Link && G.Link.sanitize) s.link = G.Link.sanitize(s.link);
    if (isObj(s.led)) {
      for (const dev of Object.keys(s.led)) {
        const e = s.led[dev];
        if (!isObj(e)) { delete s.led[dev]; continue; }
        for (const k of Object.keys(e)) {
          if (!CUR[k] || !Array.isArray(e[k])) { delete e[k]; continue; }
          e[k] = [n(e[k][0]), n(e[k][1])];
        }
      }
    } else delete s.led;
    if (G.DEX_BY) for (const coll of ['owned', 'shiny', 'dfav', 'pused']) {
      for (const d of Object.keys(s[coll] || {})) if (!G.DEX_BY[d]) delete s[coll][d];
    }
    for (const coll of ['dfav', 'pused']) {
      if (!isObj(s[coll])) { s[coll] = {}; continue; }
      for (const d of Object.keys(s[coll])) if (!Number.isFinite(+s[coll][d])) delete s[coll][d];
    }
    if (!isObj(s.pstart)) s.pstart = {};
    for (const d of Object.keys(s.pstart)) {
      if (typeof s.pstart[d] !== 'string' || (G.DEX_BY && !G.DEX_BY[d]) || (G.Moves && !G.Moves.BY_ID[s.pstart[d]])) delete s.pstart[d];
    }
    // Shortcuts: 4 slots with an existing move (or null), no duplicates.
    if (s.pbind && typeof s.pbind === 'object') {
      for (const d of Object.keys(s.pbind)) {
        const l = Array.isArray(s.pbind[d]) ? s.pbind[d].slice(0, 4) : [];
        const seen = new Set();
        s.pbind[d] = [0, 1, 2, 3].map(i => {
          const id = l[i];
          if (typeof id !== 'string' || (G.Moves && !G.Moves.BY_ID[id]) || seen.has(id)) return null;
          seen.add(id); return id;
        });
      }
    } else s.pbind = {};
    // Ban: lists of existing moves, no duplicates, 3 at most.
    if (s.pban && typeof s.pban === 'object') {
      for (const d of Object.keys(s.pban)) {
        const l = Array.isArray(s.pban[d]) ? s.pban[d] : [];
        s.pban[d] = [...new Set(l.filter(id => typeof id === 'string' && (!G.Moves || G.Moves.BY_ID[id])))].slice(0, 3);
      }
    } else s.pban = {};
    if (G.Upgrades) for (const d of Object.keys(s.pupg || {})) {
      const u = s.pupg[d];
      if (!u || typeof u !== 'object') { delete s.pupg[d]; continue; }
      for (const id of Object.keys(u)) {
        if (!G.Upgrades.BY[id]) delete u[id];
        else u[id] = Math.min(G.Upgrades.BY[id].max, n(u[id]));
      }
    }
  }

  /**
   * Merges two versions of the same save (e.g. one played
   * offline and the cloud one). Nothing obtained is ever lost:
   *   - collections (owned, shiny): union
   *   - upgrades and stats: the max of each
   *   - coins, partner, pity...: those of the most recent version
   * It's idempotent: merging twice gives the same result.
   */
  /*
   * LEDGER for coins and tickets (14-10-2026). Previously coins and tickets
   * were "those of the most recent version": if a device with old data (the
   * phone with yesterday's tab still open) saved something, its number won and
   * what was earned on the other device was lost (a player went from 36 tickets to 3).
   * Now each device records in save.led[device] what it has earned and spent
   * of each item ([earned, spent], they only grow) and the balance is the sum of
   * all of them: when merging, the max of each entry is taken and nothing is lost.
   *   led.base: the balance there was before the ledger (or at the start).
   *   led.old:  changes from an older game version (tabs not yet updated).
   */
  const CUR = {
    c: [s => s.coins, (s, v) => { s.coins = v; }],
    t1: [s => s.tickets.t1, (s, v) => { s.tickets.t1 = v; }],
    t10: [s => s.tickets.t10, (s, v) => { s.tickets.t10 = v; }]
  };
  // This device (browser): a random name that stays stored.
  const DEV = (() => {
    let d = read('ps.dev');
    if (typeof d !== 'string' || !/^[a-z0-9]{6,12}$/.test(d)) { d = 'd' + Math.random().toString(36).slice(2, 10); write('ps.dev', d); }
    return d;
  })();
  const num = v => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
  const balOf = s => { const o = {}; for (const k in CUR) o[k] = num(CUR[k][0](s)); return o; };
  function ledSum(led, k) {
    let t = 0;
    for (const dev in led) { const e = led[dev] && led[dev][k]; if (e) t += num(e[0]) - num(e[1]); }
    return t;
  }
  function addTo(led, dev, k, d) {
    if (!d) return;
    const e = led[dev] = led[dev] || {};
    const p = e[k] = e[k] || [0, 0];
    if (d > 0) p[0] = num(p[0]) + d; else p[1] = num(p[1]) - d;
  }
  /** A save's ledger (without modifying it); any mismatch goes to `dev`. */
  function ledOf(s, dev) {
    if (!isObj(s.led)) {
      const b = balOf(s), base = {};
      for (const k in CUR) base[k] = [b[k], 0];
      return { base };
    }
    const led = JSON.parse(JSON.stringify(s.led)), b = balOf(s);
    // A negative balance (the same thing spent on two offline devices) shows as 0.
    for (const k in CUR) addTo(led, dev, k, b[k] - Math.max(0, ledSum(led, k)));
    return led;
  }
  /** Records in THIS device's ledger what has changed since last time. */
  function fold(s) {
    if (!s) return s;
    s.led = ledOf(s, DEV);
    return s;
  }

  function merge(a, b) {
    if (!a) return b;
    if (!b) return a;
    const newer = (a.updated || 0) >= (b.updated || 0) ? a : b;
    const older = newer === a ? b : a;
    const r = JSON.parse(JSON.stringify(newer));
    // Coins and tickets: the max of each entry for each device, and the balance is the sum.
    const la = ledOf(a, 'old'), lb = ledOf(b, 'old'), led = {};
    for (const src of [la, lb]) for (const dev in src) for (const k in src[dev]) {
      const p = ((led[dev] = led[dev] || {})[k] = led[dev][k] || [0, 0]), q = src[dev][k];
      p[0] = Math.max(p[0], num(q[0])); p[1] = Math.max(p[1], num(q[1]));
    }
    r.led = led;
    r.tickets = r.tickets || { t1: 0, t10: 0 };
    for (const k in CUR) CUR[k][1](r, Math.max(0, ledSum(led, k)));
    for (const coll of ['owned', 'shiny']) {
      r[coll] = r[coll] || {};
      for (const k in older[coll] || {}) {
        if (!r[coll][k] || (older[coll][k].at || 0) < (r[coll][k].at || 0)) r[coll][k] = older[coll][k];
      }
    }
    for (const k in older.upgrades || {}) r.upgrades[k] = Math.max(r.upgrades[k] || 0, older.upgrades[k]);
    r.pupg = r.pupg || {};
    for (const d in older.pupg || {}) {
      const mine = r.pupg[d] = r.pupg[d] || {};
      for (const k in older.pupg[d]) mine[k] = Math.max(mine[k] || 0, older.pupg[d][k]);
    }
    r.pupgDone = r.pupgDone || older.pupgDone;
    // Pokémon Park: not mergeable field by field, so the copy with the higher revision wins.
    // (The shiny records of the copy that loses are folded into the winner: a shiny is never lost or duplicated by a merge, see js/park/shiny.js.)
    if (older.park) {
      const older_wins = !r.park || (older.park.rev || 0) > (r.park.rev || 0);
      const loser = older_wins ? r.park : older.park;
      if (older_wins) r.park = JSON.parse(JSON.stringify(older.park));
      if (r.park && loser && G.Park && G.Park.Shiny && G.Park.Shiny.mergeInto) G.Park.Shiny.mergeInto(r.park, loser);
      // (The research tree of the copy that loses is folded in the same way: the union of the bought nodes and the highest Lab level, paid for with the winner's research, see js/park/research.js.)
      if (r.park && loser && G.Park && G.Park.Research && G.Park.Research.mergeInto) G.Park.Research.mergeInto(r.park, loser);
      // (The legend trails of the copy that loses are folded in too: the union of the finished trails and the best of every counter, a guardian never copied, see js/park/legends.js.)
      if (r.park && loser && G.Park && G.Park.Legends && G.Park.Legends.mergeInto) G.Park.Legends.mergeInto(r.park, loser);
      // (The bond tiers seen and the memories of a Pokémon both copies know are unioned; the winner's partner and settings stay, see js/park/partner.js.)
      if (r.park && loser && G.Park && G.Park.Partner && G.Park.Partner.mergeInto) G.Park.Partner.mergeInto(r.park, loser);
      if (r.park && loser && G.Park && G.Park.Staff && G.Park.Staff.mergeInto) G.Park.Staff.mergeInto(r.park, loser);
      if (r.park && loser && G.Park && G.Park.Seasons && G.Park.Seasons.mergeInto) G.Park.Seasons.mergeInto(r.park, loser);
      if (r.park && loser && G.Park && G.Park.Goals && G.Park.Goals.mergeInto) G.Park.Goals.mergeInto(r.park, loser);
      if (r.park && loser && G.Park && G.Park.Projects && G.Park.Projects.mergeInto) G.Park.Projects.mergeInto(r.park, loser); // the higher stages (charged in coins and research)
      if (r.park && loser && G.Park && G.Park.Facilities && G.Park.Facilities.mergeInto) G.Park.Facilities.mergeInto(r.park, loser); // the higher Training Yard levels (charged in research)
      if (r.park && loser && G.Park && G.Park.Trainer && G.Park.Trainer.mergeInto) G.Park.Trainer.mergeInto(r.park, loser);
    }
    // Survivor link: a union / max merge (G.Link.merge): no device can undo a claim, a companion or a partner unlock of another.
    if (G.Link && G.Link.merge) r.link = G.Link.merge(r.link, older.link);
    else if (!r.link && older.link) r.link = older.link;
    // Favorites: the last action on each one wins (add or remove), on
    // any device. Runs with each Pokémon: the larger of the two.
    r.dfav = r.dfav || {};
    for (const d in older.dfav || {}) if (Math.abs(+older.dfav[d] || 0) > Math.abs(+r.dfav[d] || 0)) r.dfav[d] = older.dfav[d];
    r.pused = r.pused || {};
    for (const d in older.pused || {}) r.pused[d] = Math.max(+r.pused[d] || 0, +older.pused[d] || 0);
    // Starting move: the one from the most recent version; if none was chosen, the other's.
    r.pstart = r.pstart || {};
    for (const d in older.pstart || {}) if (!(d in r.pstart)) r.pstart[d] = older.pstart[d];
    // What was obtained is never lost: union of legendaries, arenas, items, achievements...
    for (const coll of ['legends', 'arenas', 'itemsFound', 'evoMoves', 'ach']) {
      r[coll] = r[coll] || {};
      for (const k in older[coll] || {}) if (!r[coll][k]) r[coll][k] = older[coll][k];
    }
    // Missions from the same day/week: the highest progress and whatever was already claimed.
    const mo = older.missions || {}, mr = r.missions = r.missions || {};
    for (const [per, list] of [['day', 'daily'], ['week', 'weekly']]) {
      if (mr[per] !== mo[per] || !mr[list] || !mo[list]) continue;
      mr[list].forEach((m, i) => {
        const o = mo[list][i];
        if (!o || o.id !== m.id) return;
        m.prog = Math.max(m.prog || 0, o.prog || 0);
        m.claimed = m.claimed || o.claimed;
        m.told = m.told || o.told;
      });
    }
    for (const k in older.stats || {}) r.stats[k] = Math.max(r.stats[k] || 0, older.stats[k] || 0);
    if (r.starter == null) r.starter = older.starter;
    if (r.personality == null) r.personality = older.personality;
    if (r.partner == null || !r.owned[r.partner]) { r.partner = older.partner; r.partnerShiny = older.partnerShiny; }
    r.created = Math.min(a.created || Date.now(), b.created || Date.now());
    r.updated = Math.max(a.updated || 0, b.updated || 0);
    return r;
  }

  /** Replaces the contents of `save` without changing the object (other modules hold it). */
  // Copies `s` over the save WITHOUT replacing the inner objects (upgrades,
  // Pokémon...): open screens keep references to them. Previously they were
  // replaced, and a purchase made right after uploading the save was
  // recorded in the old copy: the coins were charged and the upgrade was lost.
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function assignDeep(dst, src) {
    for (const k of Object.keys(dst)) if (!(k in src)) delete dst[k];
    for (const k in src) {
      if (isObj(src[k]) && isObj(dst[k])) assignDeep(dst[k], src[k]);
      else dst[k] = src[k];
    }
  }
  function applyInPlace(s) { assignDeep(save, s); }

  const VALID = /^[A-Za-z0-9_ñÑáéíóúÁÉÍÓÚ]{3,16}$/;

  // =====================================================================
  //                               LOCAL MODE
  // =====================================================================

  async function hash(pass, salt) {
    const text = salt + ':' + pass;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    return 'f' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }

  function randomSalt() {
    const a = new Uint8Array(12);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (let i = 0; i < a.length; i++) a[i] = Math.random() * 256;
    return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function loadLocal(k, name) {
    const s = read(K_SAVE + k);
    return s ? migrate(s, name) : newSave(name);
  }

  function unlockAll(s) {
    const at = Date.now();
    for (const p of G.DEX || []) {
      if (!s.owned[p.dex]) s.owned[p.dex] = { at, from: 'gacha' };
      if (G.Sprites && G.Sprites.hasShiny(p.dex) && !s.shiny[p.dex]) s.shiny[p.dex] = { at, from: 'gacha' };
      const u = s.pupg[p.dex] = s.pupg[p.dex] || {};
      for (const up of G.Upgrades ? G.Upgrades.LIST : []) u[up.id] = up.max;
    }
  }

  function beginLocal(k, name) {
    key = k; user = name; guest = false;
    save = fold(loadLocal(k, name));
    if (UNLOCK_ALL_LOCAL && mode === 'local') { unlockAll(save); write(K_SAVE + k, save); }
    write(K_SES, k);
  }

  async function registerLocal(name, pass) {
    const accs = read(K_ACC) || {};
    const k = name.toLowerCase();
    if (accs[k]) return { ok: false, error: 'That name is already taken.' };
    const salt = randomSalt();
    accs[k] = { name, salt, hash: await hash(pass, salt), created: Date.now() };
    if (!write(K_ACC, accs)) return { ok: false, error: 'The browser won\'t let us save data (incognito mode?).' };
    beginLocal(k, name);
    write(K_SAVE + k, save);
    return { ok: true, isNew: true };
  }

  async function loginLocal(name, pass) {
    const accs = read(K_ACC) || {};
    const acc = accs[name.toLowerCase()];
    if (!acc || acc.hash !== await hash(pass || '', acc.salt)) {
      return { ok: false, error: 'Wrong username or password.' };
    }
    beginLocal(name.toLowerCase(), acc.name);
    return { ok: true, isNew: !save.partner };
  }

  function restoreLocal() {
    const k = read(K_SES);
    if (!k) return false;
    const accs = read(K_ACC) || {};
    if (!accs[k]) { remove(K_SES); return false; }
    beginLocal(k, accs[k].name);
    return true;
  }

  /** Save of an old local account, if the name and password match. */
  async function legacySave(name, pass) {
    const k = (name || '').toLowerCase();
    const acc = (read(K_ACC) || {})[k];
    if (!acc || read(K_MIGRATED + k)) return null;
    if (acc.hash !== await hash(pass || '', acc.salt)) return null;
    const s = read(K_SAVE + k);
    return s ? { key: k, save: migrate(s, acc.name) } : null;
  }

  // =====================================================================
  //                               CLOUD MODE
  // =====================================================================

  let auth = null, fs = null, rtdb = null, uid = null, unlisten = null;
  let pushT = 0, retryT = 0, pending = false, pushing = null, lastPush = 0;
  // At most one upload every 30 min (with thousands of players, every 5 min
  // meant tens of thousands of writes per hour); anything that costs something
  // (gacha, upgrades), after 30 s. The local copy is always saved immediately (and merged with the
  // cloud on the next sign-in), and pending changes are uploaded when the tab is hidden or closed.
  // After pulls and purchases it uploads after 3 min (it was 30 s: whoever did lots of pulls
  // saved twice a minute, adding up to millions of writes a day). What was done is still
  // in the browser copy immediately, and is uploaded when leaving the tab.
  // Since 13-10-2026, the normal interval is every 2 h (it was 30 min: 216,000 players a day
  // saved about 12 million times); on closing the tab, always; on
  // switching tabs, if more than 30 min have passed.
  // Anything valuable (pulls, purchases, new Pokémon, shinies, rewards,
  // records that make a top list) is uploaded right away, and at the end of each run
  // at most every 30 min:
  // with 2 h, whoever opened the game on another device (or in another
  // app's browser) saw the old cloud copy and thought they had lost it.
  // Since 18-10-2026, urgent uploads at most every 30 min (it was 15 s, and with the
  // 65 s minimum between uploads, whoever did pulls or upgrades saved almost
  // every minute). On closing the tab it tries to upload pending changes, and so as
  // not to depend on that there's the Save button in the top bar (saveNow).
  // Since 20-10-2026 (saves were ~1/4 of Firestore writes),
  // uploads to the cloud happen ONLY:
  //   - with the Save button (the player decides)
  //   - before reloading for an update (updater.js, G.DB.flush)
  //   - on sign-out
  // Nothing else: not on a timer, not on sign-in, not on closing the tab.
  // Everything is still saved immediately in this browser, and on sign-in it's merged
  // with the cloud data. And it writes without reading first (it was a transaction: 1
  // read + 1 write); if you play on two devices at once, the last one
  // to save wins.
  let syncState = 'local';           // 'ok' | 'syncing' | 'pending' | 'offline' | 'local'
  const listeners = new Set();

  function setSync(s) { syncState = s; listeners.forEach(fn => { try { fn(s); } catch (e) { /* nothing */ } }); }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const el = document.createElement('script');
      el.src = src; el.async = true;
      el.onload = res; el.onerror = () => rej(new Error('Could not load ' + src));
      document.head.appendChild(el);
    });
  }

  /*
   * The cloud (Firebase) only from the official site: the
   * code is on GitHub, and a copy published on another site without changing
   * firebase-config.js would store its accounts and saves in OUR project
   * (and we'd pay for it). There the game runs in local mode. What really
   * locks it down is the API key restricted to these domains in
   * Google Cloud; this stops copies that don't even look at it (14-10-2026).
   */
  const HOSTS = ['pokesurvivor.com', 'www.pokesurvivor.com', 'jpter78.github.io', 'localhost', '127.0.0.1'];

  async function initCloud() {
    const cfg = G.FIREBASE_CONFIG;
    if (!/^https?:$/.test(location.protocol)) { localReason = 'file'; return false; }
    if (cfg && !cfg.emulator && !HOSTS.includes(location.hostname)) { localReason = 'host'; return false; }
    if (!cfg || !cfg.apiKey || !cfg.projectId) { localReason = 'config'; return false; }
    await loadScript(SDK + 'firebase-app-compat.js');
    await loadScript(SDK + 'firebase-auth-compat.js');
    await loadScript(SDK + 'firebase-firestore-compat.js');
    // Realtime Database: online friends, invitations and rooms.
    if (cfg.databaseURL) await loadScript(SDK + 'firebase-database-compat.js');
    firebase.initializeApp(cfg);
    auth = firebase.auth();
    fs = firebase.firestore();
    // Some networks and antivirus software cut off live updates (friends,
    // invitations): Firebase tries another way to receive them if needed.
    try { fs.settings({ experimentalAutoDetectLongPolling: true }); } catch (e) { /* already set */ }
    rtdb = cfg.databaseURL ? firebase.database() : null;
    // Testing only: { ..., emulator: true } uses the local Firebase emulator.
    if (cfg.emulator) {
      auth.useEmulator('http://127.0.0.1:9099');
      fs.useEmulator('127.0.0.1', 8080);
      if (rtdb) rtdb.useEmulator('127.0.0.1', 9000);
    }
    await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    auth.languageCode = 'es';
    // (Nothing is uploaded on leaving the tab anymore: only with Save, see CLOUD MODE.
    // And since 20-10-2026 the cloud isn't read on return either: the other device's data
    // is fetched when the page reloads; pullSoon is left unused.)
    return true;
  }

  /*
   * When returning to the game after more than 30 min away (the phone with
   * yesterday's tab still open), the cloud save is downloaded and merged with the local one
   * (1 read): that way you see what was earned on the other device. In the middle of a run
   * it waits until you're back in the menu.
   */
  const PULL_GAP = 30 * 60 * 1000;
  let lastPull = 0, pullT = 0;
  function pullSoon() {
    clearTimeout(pullT);
    if (mode !== 'cloud' || guest || !save || !uid || Date.now() - lastPull < PULL_GAP) return;
    if (pushing || (G.Game && G.Game.state && G.Game.state !== 'ui')) { pullT = setTimeout(pullSoon, 20000); return; }
    lastPull = Date.now();
    const u = uid;
    docRef().get().then(snap => {
      if (!snap.exists || !save || uid !== u) return;
      applyInPlace(merge(plain(fold(save)), migrate(snap.data().save)));
      write(K_CLOUD + uid, save);
      if (G.UI && G.UI.refreshCoins) G.UI.refreshCoins();
    }).catch(e => console.warn('[DB] could not download the save:', e.code || e.message));
  }

  /** Firebase requires an email: the name is encoded into an internal, unique and valid one. */
  function nameToEmail(name) {
    const hex = [...new TextEncoder().encode(name.trim().toLowerCase())].map(b => b.toString(16).padStart(2, '0')).join('');
    return hex + '@' + NAME_DOMAIN;
  }

  function displayNameOf(u) {
    const n = ((u && u.displayName) || 'Trainer').trim().split(/\s+/)[0].replace(/[^A-Za-z0-9_ñÑáéíóúÁÉÍÓÚ]/g, '');
    return (n || 'Trainer').slice(0, 16);
  }

  const docRef = () => fs.collection('saves').doc(uid);
  const plain = s => JSON.parse(JSON.stringify(s));      // Firestore doesn't accept undefined

  /** Opens the cloud save of a freshly authenticated user. */
  async function openCloud(u, opts = {}) {
    uid = u.uid;
    const cached = read(K_CLOUD + uid);
    let remote = null, online = true;
    try {
      const snap = await docRef().get();
      remote = snap.exists ? snap.data().save : null;
    } catch (e) {
      if (!cached) throw e;                // offline and no copy: nothing to open
      online = false;
    }
    let s = merge(cached && fold(migrate(cached)), remote && migrate(remote));
    if (!s) s = newSave(opts.name || displayNameOf(u));
    if (opts.legacy) {
      s = merge(s, opts.legacy.save);
      write(K_MIGRATED + opts.legacy.key, uid);
    }
    save = fold(migrate(s, s.name));
    key = uid; user = save.name; guest = false;
    write(K_CLOUD + uid, save);
    lastPull = Date.now();
    // If this copy has something the cloud doesn't (new account, unuploaded progress),
    // it stays pending until you press Save (it no longer uploads on its own at sign-in).
    const same = remote && !opts.legacy && (!cached || (cached.updated || 0) <= (remote.updated || 0));
    lastPush = Date.now();
    if (!online) { pending = true; setSync('offline'); }
    else if (same) setSync('ok');
    else { pending = true; setSync('pending'); }
  }

  /*
   * The document is no longer listened to live (each change cost a read).
   * If you play on two computers, the saves are merged on sign-in and on
   * each upload (transaction with merge()).
   */
  function stopListening() { if (unlisten) { unlisten(); unlisten = null; } }

  /*
   * If the admin has banned the account from the ranking (ban = true in the cloud, see
   * firestore.rules), every save must preserve it: only
   * save, updatedAt and v are written (mergeFields) and the rest of the document (ban) stays.
   * Never uploads twice within 65 s; meanwhile, everything is in the browser.
   */
  const K_OK = 'ps.cloudok.', MIN_GAP = 65000;
  const sinceOk = () => Date.now() - (+read(K_OK + uid) || 0);

  /** Uploads the save as is (without reading the cloud first: cloud data was already merged at sign-in). */
  function pushNow() {
    if (mode !== 'cloud' || guest || !save || !uid) return Promise.resolve();
    // If an upload is already in progress, another runs right after (for whatever changed in the meantime).
    if (pushing) { pending = true; return pushing.then(() => (pending ? pushNow() : undefined)); }
    clearTimeout(pushT); pushT = 0; pushDue = 0;
    if (navigator.onLine === false) {
      pending = true; setSync('offline'); scheduleRetry();
      return Promise.resolve();
    }
    if (sinceOk() < MIN_GAP) {
      pending = true; setSync('pending');
      schedulePush(MIN_GAP - sinceOk() + 500);
      return Promise.resolve();
    }
    pending = false;
    lastPush = Date.now();
    setSync('syncing');
    const doc = { save: plain(fold(save)), updatedAt: firebase.firestore.FieldValue.serverTimestamp(), v: VERSION };
    const wr = docRef().set(doc, { mergeFields: ['save', 'updatedAt', 'v'] });
    // If the network drops midway, Firestore may hang waiting: 12 s cap.
    const timeout = new Promise((_, rej) => setTimeout(() => rej({ code: 'unavailable' }), 12000));
    pushing = Promise.race([wr, timeout]).then(() => {
      fails = 0;
      write(K_OK + uid, Date.now());
      // (Whatever changed during the upload stays pending for the next Save.)
      setSync(pending ? 'pending' : 'ok');
      if (G.UI && G.UI.refreshCoins) G.UI.refreshCoins();
    }).catch(e => {
      console.warn('[DB] could not sync:', e.code || e.message);
      pending = true;
      setSync(navigator.onLine === false || e.code === 'unavailable' ? 'offline' : 'pending');
      // You requested it (Save or an update): it retries on its own, with increasing backoff.
      scheduleRetry();
    }).finally(() => { pushing = null; });
    return pushing;
  }

  /**
   * Save button: uploads pending changes now. If nothing is pending it costs
   * nothing, and if it was uploaded less than 65 s ago (MIN_GAP) it uploads as
   * soon as possible. → { ok, why?: 'local'|'guest'|'done'|'wait'|'offline'|'fail', secs? }
   */
  async function saveNow() {
    if (guest || !save) return { ok: false, why: 'guest' };
    if (mode !== 'cloud') return { ok: true, why: 'local' };
    if (!pending && !pushing && syncState === 'ok') return { ok: true, why: 'done' };
    if (navigator.onLine === false) { pushNow(); return { ok: false, why: 'offline' }; }
    const wait = MIN_GAP - sinceOk();
    if (!pushing && wait > 0) { pending = true; setSync('pending'); schedulePush(wait + 500); return { ok: true, why: 'wait', secs: Math.ceil(wait / 1000) + 1 }; }
    await pushNow();
    if (pushing) await pushing;          // (if another upload was in progress, also the one queued behind it)
    if (syncState === 'ok') return { ok: true };
    // Whatever changed during the upload goes in the next one, which waits the 65 s.
    if (syncState === 'pending' && pushT) return { ok: true, why: 'wait', secs: Math.max(1, Math.ceil((pushDue - Date.now()) / 1000)) };
    return { ok: false, why: syncState === 'offline' ? 'offline' : 'fail' };
  }

  // If an earlier upload was already scheduled, it's kept (a purchase doesn't wait for the next run).
  let pushDue = 0;
  function schedulePush(ms) {
    const due = Date.now() + ms;
    if (pushT && pushDue && pushDue <= due) return;
    clearTimeout(pushT); pushDue = due;
    pushT = setTimeout(() => { pushT = 0; pushDue = 0; pushNow(); }, ms);
  }
  /**
   * Retry with increasing backoff: 15 s, 30 s, 1 min, 2 min... up to 10 min.
   * With many players, always retrying after 15 s when Firebase fails
   * (quota exhausted, outage) multiplied the reads (happened on 10-10-2026).
   */
  let fails = 0;
  function scheduleRetry() {
    const ms = Math.min(10 * 60e3, 15e3 * Math.pow(2, fails)) * (0.8 + Math.random() * 0.4);
    fails = Math.min(fails + 1, 8);
    clearTimeout(retryT);
    retryT = setTimeout(() => { if (pending) pushNow(); }, ms);
  }

  function authError(e) {
    const c = (e && e.code) || '';
    const M = {
      'auth/email-already-in-use': 'That name is already taken.',
      'auth/invalid-credential': 'Wrong username or password.',
      'auth/invalid-login-credentials': 'Wrong username or password.',
      'auth/wrong-password': 'Wrong username or password.',
      'auth/user-not-found': 'Wrong username or password.',
      'auth/weak-password': 'The password must be at least 6 characters long.',
      'auth/too-many-requests': 'Too many attempts in a row. Please wait a moment.',
      'auth/network-request-failed': 'No internet connection.',
      'auth/popup-blocked': 'The browser blocked the Google window. Please allow pop-ups.',
      'auth/unauthorized-domain': 'This domain is not authorized in Firebase (Authentication > Settings > Authorized domains).',
      'auth/operation-not-allowed': 'That sign-in method is not enabled in Firebase.',
      // New account sign-up disabled in Firebase (Authentication > Settings).
      'auth/admin-restricted-operation': 'New accounts cannot be created right now. If you already have an account, sign in as usual; otherwise, you can play as a guest.',
      'auth/requires-recent-login': 'For security, please log in again and repeat the action.',
      'permission-denied': 'The database denied access (check the Firestore rules).',
      'unavailable': 'No connection to the database.'
    };
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return '';
    return M[c] || ('Error: ' + (c || (e && e.message) || 'unknown'));
  }

  // =====================================================================
  //                           PUBLIC API
  // =====================================================================

  let readyP = null;

  /** Starts the database and restores the previous session. → true if there's a session. */
  function ready() {
    if (readyP) return readyP;
    readyP = (async () => {
      try { if (await initCloud()) mode = 'cloud'; }
      catch (e) { console.warn('[DB] no cloud:', e.message); localReason = 'error'; mode = 'local'; }
      if (mode === 'local') { setSync('local'); return restoreLocal(); }
      const u = await new Promise(res => { const off = auth.onAuthStateChanged(x => { off(); res(x); }); });
      if (!u) return false;
      try { await openCloud(u); return true; }
      catch (e) { console.warn('[DB] could not open the save:', e.code || e.message); return false; }
    })();
    return readyP;
  }

  async function register(name, pass) {
    name = (name || '').trim();
    if (!VALID.test(name)) return { ok: false, error: 'The name must be 3-16 letters, numbers or _.' };
    const min = mode === 'cloud' ? 6 : 4;
    if ((pass || '').length < min) return { ok: false, error: `The password must be at least ${min} characters long.` };
    if (mode === 'local') return registerLocal(name, pass);
    // Monthly account cap (Firebase charges beyond 50,000 per month).
    try {
      const legacy = await legacySave(name, pass);
      const cred = await auth.createUserWithEmailAndPassword(nameToEmail(name), pass);
      await openCloud(cred.user, { name, legacy });
      return { ok: true, isNew: !save.partner, imported: !!legacy };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  async function login(name, pass) {
    name = (name || '').trim();
    if (mode === 'local') return loginLocal(name, pass);
    try {
      const legacy = await legacySave(name, pass);
      const cred = await auth.signInWithEmailAndPassword(nameToEmail(name), pass || '');
      await openCloud(cred.user, { name, legacy });
      return { ok: true, isNew: !save.partner, imported: !!legacy };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  async function loginWithGoogle() {
    if (mode !== 'cloud') return { ok: false, error: 'Google sign-in needs the online version of the game.' };
    try {
      const cred = await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
      await openCloud(cred.user, { name: displayNameOf(cred.user) });
      return { ok: true, isNew: !save.partner };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  /** Changes the name shown in the save (when choosing a nickname). */
  function setName(n) {
    if (!save || guest) return;
    save.name = n; user = n;
    commit();
  }

  function playAsGuest() {
    user = 'Guest'; key = null; guest = true; uid = null;
    save = newSave('Guest');
    if (mode === 'local') remove(K_SES);
    return { ok: true, isNew: true };
  }

  /**
   * Saves the current game (does nothing in guest mode). In the browser,
   * immediately; in the cloud, when you press Save (it stays pending: see above,
   * CLOUD MODE). urgent no longer changes anything (kept in case it's needed again).
   */
  function commit(urgent = false) {
    if (guest || !key || !save) return false;
    save.updated = Date.now();
    fold(save);
    if (mode === 'local') return write(K_SAVE + key, save);
    write(K_CLOUD + uid, save);
    pending = true;
    setSync('pending');                // uploaded when Save is pressed
    return true;
  }

  /** Functions run on sign-out or account deletion (friends, rooms...). */
  const leaveHooks = [];

  async function logout() {
    for (const fn of leaveHooks) { try { await fn('logout'); } catch (e) { /* nothing */ } }
    if (mode === 'cloud' && !guest && save) {
      if (pending) { try { await pushNow(); } catch (e) { /* the local copy remains */ } }
      stopListening();
      try { await auth.signOut(); } catch (e) { /* nothing */ }
    } else if (mode === 'local' && !guest) {
      commit();
      remove(K_SES);
    }
    clearTimeout(pushT); clearTimeout(retryT);
    user = key = save = uid = null; guest = false; pending = false;
    setSync(mode === 'cloud' ? 'ok' : 'local');
  }

  function nameAccount() { return !!(auth && auth.currentUser && (auth.currentUser.email || '').endsWith('@' + NAME_DOMAIN)); }

  /*
   * Account recovery: username-and-password accounts have no real email
   * (no link can be sent to them), so they're offered to LINK their Gmail:
   * if they ever forget the password, they sign in with Google and it's the same account.
   * Firebase's account system handles it (free): not a single database read or
   * write.
   */
  function hasGoogle() {
    const u = auth && auth.currentUser;
    return !!(u && u.providerData.some(p => p.providerId === 'google.com'));
  }
  async function linkGoogle() {
    if (!auth || !auth.currentUser) return { ok: false, error: 'Sign in first.' };
    try {
      await auth.currentUser.linkWithPopup(new firebase.auth.GoogleAuthProvider());
      return { ok: true };
    } catch (e) {
      const c = (e && e.code) || '';
      if (c === 'auth/provider-already-linked') return { ok: true };
      if (c === 'auth/credential-already-in-use' || c === 'auth/email-already-in-use')
        return { ok: false, error: 'That Gmail already has its own game account. Use another Gmail.' };
      return { ok: false, error: authError(e) };
    }
  }

  /**
   * Deletes the account and the save (in the cloud or in this browser).
   * @param pass  password (username-and-password accounts)
   */
  async function deleteAccount(pass) {
    if (guest || !key) return { ok: false, error: 'There is no account to delete.' };
    if (mode === 'local') {
      const accs = read(K_ACC) || {};
      delete accs[key];
      write(K_ACC, accs);
      remove(K_SAVE + key); remove(K_SES);
      user = key = save = null;
      return { ok: true };
    }
    try {
      // First confirm who you are: Firebase only allows deleting the account if
      // you signed in recently. Previously the data was deleted and then that
      // last step failed: the account was left empty but still existed and its name
      // couldn't be reused.
      const cu = auth.currentUser;
      if (nameAccount()) {
        if (!pass) return { ok: false, error: 'Type your password.' };
        await cu.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(cu.email, pass));
      } else {
        await cu.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
      }
      clearTimeout(pushT); clearTimeout(retryT); pending = false;
      stopListening();
      for (const fn of leaveHooks) await fn('delete');
      // (A banned account can't delete its save, see firestore.rules: it stays.)
      await docRef().delete().catch(() => {});
      remove(K_CLOUD + uid);
      await auth.currentUser.delete();
      user = key = save = uid = null;
      return { ok: true };
    } catch (e) { return { ok: false, error: authError(e) }; }
  }

  // ---------------- save helpers ----------------

  function owns(dex) { return !!(save && save.owned[dex]); }

  function grant(dex, from) {
    if (!save.owned[dex]) save.owned[dex] = { at: Date.now(), from };
  }

  function ownsShiny(dex) { return !!(save && save.shiny && save.shiny[dex]); }

  /** Collection favorites. */
  function isFav(dex) { return !!(save && save.dfav && +save.dfav[dex] > 0); }
  function setFav(dex, on) {
    if (!save) return;
    save.dfav = save.dfav || {};
    save.dfav[dex] = on ? Date.now() : -Date.now();
    commit();
  }

  /** Upgrades bought for a Pokémon: { id -> level }. */
  function upgradesOf(dex) {
    if (!save) return {};
    save.pupg = save.pupg || {};
    return save.pupg[dex] || (save.pupg[dex] = {});
  }

  /**
   * Credits `n` of coins / t1 / t10 ONCE per `tag` (the weekly Sanctuary gift, js/link/link.js). The credit is a ledger entry
   * named by the tag, and merging takes the max of each entry: two devices that both credit the same tag offline
   * merge into ONE credit. The caller commits. -> true if it was credited now.
   */
  function creditOnce(tag, k, n) {
    if (!save || guest || !CUR[k] || !/^[A-Za-z0-9]{4,24}$/.test(tag) || !num(n)) return false;
    fold(save);
    const e = save.led[tag] = save.led[tag] || {};
    if (e[k]) return false;
    e[k] = [num(n), 0];
    CUR[k][1](save, num(CUR[k][0](save)) + num(n));
    return true;
  }

  /** Grants the shiny version (and the normal one, if missing). Returns true if it's new. */
  function grantShiny(dex, from) {
    grant(dex, from);
    if (save.shiny[dex]) return false;
    save.shiny[dex] = { at: Date.now(), from };
    return true;
  }

  return {
    ready, register, login, loginWithGoogle, playAsGuest, logout, commit, deleteAccount, flush: pushNow, saveNow,
    owns, grant, ownsShiny, grantShiny, creditOnce, merge, setName, upgradesOf, isFav, setFav,
    onSync(fn) { listeners.add(fn); },
    onLeave(fn) { leaveHooks.push(fn); },
    /** Low-level access for the network modules (cloud mode only). */
    get fb() { return mode === 'cloud' ? { auth, fs, rtdb, uid, emulator: !!(G.FIREBASE_CONFIG || {}).emulator } : null; },
    /** Are online features available (friends, ranking, multiplayer)? */
    get online() { return mode === 'cloud' && !guest && !!uid && !!save; },
    /** Is it a username-and-password account (not Google)? */
    get nameAccount() { return nameAccount(); },
    get hasGoogle() { return hasGoogle(); }, linkGoogle,
    get mode() { return mode; },
    get localReason() { return localReason; },
    get syncState() { return syncState; },
    get user() { return user; },
    get guest() { return guest; },
    get save() { return save; },
    get loggedIn() { return !!save; },
    get storageOk() { return storageOk; },
    START_COINS
  };
})();
