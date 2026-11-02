/* ============ social.js — nickname, friends, online status, invites and rooms ============
 * Only works with a cloud account (G.DB.online). Uses:
 *
 *   Firestore
 *     names/{lowercase nickname}   { uid }               unique nicknames
 *     profiles/{uid}               { name, lower, at }   public nickname
 *     friendships/{uidA_uidB}      { users, from, to, status: 'pending'|'ok', names, at }
 *
 *     pres/{uid}                   { on, at, room, play } online (approximate)
 *     inv/{to_from}                { to, from, room, name, at } invites
 *
 *   Realtime Database: ONLY while you're in a room or a group game
 *     rooms/{id}          { host, open, at, m: { uid: { name, dex, shiny } }, q: ... }
 *                         the room; q/ holds the net.js messages
 *
 * Why this way: Firebase's free tier only allows 100 simultaneous connections
 * to the Realtime Database. If everyone were connected for "online" status,
 * that would be the player limit. Now only those in a room count; "online"
 * goes through Firestore with a heartbeat every 10 min and is only read when
 * opening Friends or the room (reads are valid for 1 min).
 *
 * The rest of the game listens for changes with G.Social.on(fn).
 */
G.Social = (() => {
  const VALID = /^[A-Za-z0-9_ñÑáéíóúÁÉÍÓÚ]{3,16}$/;
  const MAX_PLAYERS = 4;
  const INVITE_TTL = 3 * 60 * 1000;
  /*
   * Real time: the web server's (Date header of version.json, free).
   * If the device clock was ahead (e.g. a wrong time zone),
   * every invite looked expired and was deleted without being shown, and
   * friends always appeared offline (this happened in 2026-10).
   */
  let skew = 0;
  const now = () => Date.now() + skew;
  function measureSkew() {
    const t0 = Date.now();
    fetch('version.json?t=' + t0, { method: 'HEAD', cache: 'no-store' }).then(r => {
      const d = Date.parse(r.headers.get('date') || '');
      if (!d) return;
      const s = d + 500 - (t0 + Date.now()) / 2;          // (the header has second precision)
      skew = Math.abs(s) > 60000 ? s : 0;
      if (skew) console.warn('[Social] this device\'s clock is off by', Math.round(skew / 60000), 'min: corrected');
    }).catch(() => {});
  }
  // Presence heartbeat: every 30 min (was 15; before that 10). 57,000 players with
  // friends wrote it 4 times per hour (13-10-2026, lower Firestore usage).
  const BEAT = 30 * 60 * 1000;
  const ONLINE = 40 * 60 * 1000;        // "online" if the last heartbeat is more recent
  const PRES_TTL = 60 * 1000;           // friends' data read is valid for 1 min

  let fb = null, uid = null;
  let me = null;                    // { uid, name }
  let friends = new Map();          // otherUid -> { uid, name, pid, status: 'ok'|'in'|'out', online, play }
  let unFriends = null;
  let beatT = 0, presAt = 0, unInv = null;
  const pres = new Map();           // otherUid -> { online, play, room, seen } (last read)
  const sentInv = new Set();        // who you invited (to withdraw it when leaving)
  let room = null;                  // { id, host, isHost, members: [{ uid, name, dex, shiny }] }
  let roomRefs = [];
  const invites = new Map();        // fromUid -> { from, name, room, at }
  const listeners = new Set();
  let started = false;

  function emit(what) { listeners.forEach(fn => { try { fn(what); } catch (e) { console.warn(e); } }); }
  const ts = () => firebase.database.ServerValue.TIMESTAMP;
  const fts = () => firebase.firestore.FieldValue.serverTimestamp();
  const msOf = v => (v && v.toMillis ? v.toMillis() : +v || 0);
  const pidOf = (a, b) => (a < b ? a + '_' + b : b + '_' + a);

  // ---------------- startup ----------------

  /** After signing in. → 'ok' | 'need-nick' | 'off' (no cloud) */
  async function start() {
    if (!G.DB.online) return 'off';
    if (started) return me ? 'ok' : 'need-nick';
    fb = G.DB.fb; uid = fb.uid;
    started = true;
    measureSkew();
    // The nickname never changes: it's remembered in this browser so the profile
    // isn't read on every visit (one fewer read per player and session).
    const NICK = 'ps.nick.' + uid;
    let cachedNick = null;
    try { cachedNick = localStorage.getItem(NICK); } catch (e) { /* nothing */ }
    const prof = cachedNick ? { name: cachedNick }
      : await fb.fs.collection('profiles').doc(uid).get().then(s => s.exists ? s.data() : null).catch(() => null);
    if (prof) {
      me = { uid, name: prof.name };
      if (G.DB.user !== prof.name) G.DB.setName(prof.name);
      try { localStorage.setItem(NICK, prof.name); } catch (e) { /* nothing */ }
    }
    else if (G.DB.nameAccount) {
      // Username-and-password accounts: their name is already unique, so it's used as the nickname.
      const r = await claimNick(G.DB.save.name);
      if (!r.ok) return 'need-nick';
    } else return 'need-nick';
    online();
    return 'ok';
  }

  /** Reserves a unique nickname and creates the public profile. */
  async function claimNick(name) {
    name = (name || '').trim();
    if (!VALID.test(name)) return { ok: false, error: 'The nickname must be 3-16 letters, numbers or _.' };
    const lower = name.toLowerCase();
    try {
      await fb.fs.runTransaction(async tx => {
        const nref = fb.fs.collection('names').doc(lower);
        const n = await tx.get(nref);
        if (n.exists && n.data().uid !== uid) throw { code: 'taken' };
        if (!n.exists) tx.set(nref, { uid });
        tx.set(fb.fs.collection('profiles').doc(uid),
          { name, lower, at: firebase.firestore.FieldValue.serverTimestamp() });
      });
    } catch (e) {
      if (e && e.code === 'taken') return { ok: false, error: 'That nickname is already taken.' };
      return { ok: false, error: `Couldn't save the nickname (${(e && e.code) || 'error'}).` };
    }
    me = { uid, name };
    try { localStorage.setItem('ps.nick.' + uid, name); } catch (e) { /* nothing */ }
    G.DB.setName(name);
    if (started && !beatT) online();
    publishProfile(true);
    return { ok: true };
  }

  /*
   * Friends and invites. None of this uses the Realtime Database.
   * Since 20-10-2026 the friends list is NOT loaded on sign-in (1 read per
   * friend on every page load, for everyone): only when opening Friends, the room
   * or the friends leaderboard (ensureFriends). Invites, however, are listened to from
   * the start if this browser knows you have friends (hasFrKey); the server
   * already checks that they come from a friend.
   */
  const hasFrKey = () => 'ps.hasfr.' + uid;
  function online() {
    if (beatT) return;                        // already running
    beatT = 1;
    if (fb.rtdb) fb.rtdb.goOffline();         // only connects when entering a room
    let known = false;
    try { known = localStorage.getItem(hasFrKey()) === '1'; } catch (e) { /* nothing */ }
    if (known) listenInvites();
  }

  /** Loads the friends list (and keeps listening to it) the first time it's needed. */
  let friendsReady = null;
  function ensureFriends() {
    if (!fb || !me) return Promise.resolve();
    if (!friendsReady) friendsReady = new Promise(res => listenFriends(res));
    return friendsReady;
  }

  /** Room invites: they can only come from friends, so with no friends we don't listen (saves reads). */
  function listenInvites() {
    if (unInv || !fb) return;
    unInv = fb.fs.collection('inv').where('to', '==', uid).onSnapshot(snap => {
      snap.docChanges().forEach(ch => {
        const v = ch.doc.data();
        if (ch.type === 'removed') { invites.delete(v.from); emit('invites'); return; }
        onInvite(ch.doc.ref, v);
      });
    }, e => console.warn('[Social] invitations:', e.code || e.message));
  }

  let playing = false, lastBeat = 0;
  /** Is there anyone who can read your "online" status? (confirmed friends only) */
  const hasFriends = () => [...friends.values()].some(f => f.status === 'ok');
  // Friends' "online" status was removed on 20-10-2026: it was 1/4 of all
  // Firestore writes (about 2 million per day). pres/{uid} is no longer written or read;
  // any friend can be invited (the invite expires on its own).
  // writeStatus and refreshPresence are left empty so their callers don't need changes.
  const presKey = () => 'ps.pres.' + uid;
  function writeStatus() {}
  function setPlaying(p) { playing = !!p; }

  async function stop(why) {
    if (!started) return;
    await leaveRoom().catch(() => {});
    if (unFriends) { unFriends(); unFriends = null; }
    if (unInv) { unInv(); unInv = null; }
    clearInterval(beatT); beatT = 0; friendsReady = null;
    try { localStorage.removeItem(presKey()); } catch (e) { /* nothing */ }
    if (why === 'delete') {
      try { localStorage.removeItem('ps.nick.' + uid); } catch (e) { /* nothing */ }
      await deleteAll().catch(e => console.warn('[Social] delete:', e));
    }
    friends.clear(); invites.clear(); sentInv.clear(); pres.clear(); presAt = 0;
    me = null; started = false; fb = null; uid = null; playing = false;
    emit('stop');
  }

  /** On account deletion: friendships, leaderboard records, profile and nickname. */
  async function deleteAll() {
    // Each step separately: if one fails, the others are still deleted.
    const step = async (what, fn) => { try { await fn(); } catch (e) { console.warn('[Social] could not delete ' + what + ':', e.code || e.message); } };
    const del = async q => { const s = await q.get(); await Promise.all(s.docs.map(d => d.ref.delete().catch(() => {}))); };
    await step('friendships', () => del(fb.fs.collection('friendships').where('users', 'array-contains', uid)));
    await step('leaderboard rows', () => G.Ranking.removeMine());
    await step('invitations', () => del(fb.fs.collection('inv').where('to', '==', uid)));
    await step('records', () => del(fb.fs.collectionGroup('e').where('uids', 'array-contains', uid)));
    await step('run in progress', () => fb.fs.collection('runs').doc(uid).delete());
    await step('online', () => fb.fs.collection('pres').doc(uid).delete());
    await step('nickname', async () => {
      const prof = await fb.fs.collection('profiles').doc(uid).get();
      const lower = prof.exists ? prof.data().lower : me && me.name.toLowerCase();
      if (lower) await fb.fs.collection('names').doc(lower).delete().catch(() => {});
      if (prof.exists) await fb.fs.collection('profiles').doc(uid).delete();
    });
  }

  // ---------------- friends ----------------

  function listenFriends(ready) {
    unFriends = fb.fs.collection('friendships').where('users', 'array-contains', uid).onSnapshot(snap => {
      const next = new Map();
      snap.forEach(d => {
        const f = d.data();
        const other = f.users[0] === uid ? f.users[1] : f.users[0];
        next.set(other, Object.assign({
          uid: other, pid: d.id, name: (f.names && f.names[other]) || '???',
          status: f.status === 'ok' ? 'ok' : f.to === uid ? 'in' : 'out',
          online: false, play: false, room: '', seen: 0
        }, pres.get(other) || {}));
      });
      friends = next;
      emit('friends');
      // With friends you can now be invited (and this browser remembers it for next time).
      try { if (hasFriends()) localStorage.setItem(hasFrKey(), '1'); else localStorage.removeItem(hasFrKey()); } catch (e) { /* nothing */ }
      if (hasFriends()) listenInvites();
      if (ready) { ready(); ready = null; }
    }, e => { console.warn('[Social] friends:', e.code || e.message); if (ready) { ready(); ready = null; } });
  }

  /** (Removed on 20-10-2026 along with "online" status: no longer reads anything.) */
  async function refreshPresence() {}

  /** Sends a friend request (or accepts the one they had already sent you). */
  async function request(name) {
    name = (name || '').trim();
    if (!me) return { ok: false, error: 'Choose your nickname first.' };
    if (!VALID.test(name)) return { ok: false, error: 'Type your friend\'s exact nickname.' };
    const n = await fb.fs.collection('names').doc(name.toLowerCase()).get().catch(() => null);
    if (!n || !n.exists) return { ok: false, error: 'There\'s no player with that nickname.' };
    const other = n.data().uid;
    if (other === uid) return { ok: false, error: 'That\'s you.' };
    const f = friends.get(other);
    if (f && f.status === 'ok') return { ok: false, error: 'You\'re already friends.' };
    if (f && f.status === 'out') return { ok: false, error: 'You already sent them a request.' };
    if (f && f.status === 'in') return accept(other);
    const prof = await fb.fs.collection('profiles').doc(other).get().catch(() => null);
    const otherName = prof && prof.exists ? prof.data().name : name;
    const users = [uid, other].sort();
    try {
      await fb.fs.collection('friendships').doc(users[0] + '_' + users[1]).set({
        users, from: uid, to: other, status: 'pending',
        names: { [uid]: me.name, [other]: otherName },
        at: firebase.firestore.FieldValue.serverTimestamp()
      });
      return { ok: true, msg: 'Request sent to ' + otherName };
    } catch (e) { return { ok: false, error: `Couldn't send it (${e.code || 'error'}).` }; }
  }

  async function accept(other) {
    const f = friends.get(other);
    if (!f || f.status !== 'in') return { ok: false, error: 'There\'s no request.' };
    try {
      await fb.fs.collection('friendships').doc(f.pid).update({
        status: 'ok', at: firebase.firestore.FieldValue.serverTimestamp(), ['names.' + uid]: me.name
      });
      return { ok: true, msg: `You're now friends with ${f.name}` };
    } catch (e) { return { ok: false, error: `Couldn't accept it (${e.code || 'error'}).` }; }
  }

  async function remove(other) {
    const f = friends.get(other);
    if (!f) return { ok: false };
    try { await fb.fs.collection('friendships').doc(f.pid).delete(); return { ok: true }; }
    catch (e) { return { ok: false, error: `Couldn't remove it (${e.code || 'error'}).` }; }
  }

  // ---------------- rooms ----------------

  function memberInfo() {
    const s = G.DB.save;
    return { name: me.name, dex: s.partner, shiny: !!s.partnerShiny && G.DB.ownsShiny(s.partner), at: ts() };
  }

  /**
   * The Realtime Database only connects while you're in a room: every
   * open connection uses download bandwidth (billed beyond 360 MB per day).
   * (On 11-10-2026 there was an online-player counter that kept it always
   * connected; it was removed for that reason.)
   */
  function rtOn() { if (fb.rtdb) fb.rtdb.goOnline(); }
  function rtOff() { if (fb && fb.rtdb && !room) fb.rtdb.goOffline(); }

  async function createRoom() {
    if (room) return room;
    rtOn();
    const id = fb.rtdb.ref('rooms').push().key;
    await fb.rtdb.ref('rooms/' + id).set({ host: uid, open: true, at: ts(), m: { [uid]: memberInfo() } });
    enterRoom(id, uid);
    return room;
  }

  async function joinRoom(id) {
    if (room && room.id === id) return { ok: true };
    if (room) await leaveRoom();
    rtOn();
    let open = null, host = null;
    try {
      open = (await fb.rtdb.ref('rooms/' + id + '/open').get()).val();
      host = (await fb.rtdb.ref('rooms/' + id + '/host').get()).val();
    } catch (e) { /* room deleted */ }
    if (!host) { rtOff(); return { ok: false, error: 'That room no longer exists.' }; }
    if (open !== true) { rtOff(); return { ok: false, error: 'That room\'s game has already started.' }; }
    try { await fb.rtdb.ref('rooms/' + id + '/m/' + uid).set(memberInfo()); }
    catch (e) { rtOff(); return { ok: false, error: 'Couldn\'t join the room.' }; }
    const n = (await fb.rtdb.ref('rooms/' + id + '/m').get()).numChildren();
    if (n > MAX_PLAYERS) {
      await fb.rtdb.ref('rooms/' + id + '/m/' + uid).remove();
      rtOff();
      return { ok: false, error: `The room is full (max ${MAX_PLAYERS}).` };
    }
    enterRoom(id, host);
    return { ok: true };
  }

  function enterRoom(id, host) {
    room = { id, host, isHost: host === uid, members: [], open: true };
    watchRoomDisconnect();
    const mref = fb.rtdb.ref('rooms/' + id + '/m');
    mref.on('value', s => {
      if (!room || room.id !== id) return;
      const m = s.val() || {};
      // The host always first; the rest in order of arrival.
      room.members = Object.keys(m).map(k => Object.assign({ uid: k }, m[k]))
        .sort((a, b) => (a.uid === room.host ? -1 : b.uid === room.host ? 1 : (a.at || 0) - (b.at || 0)));
      emit('room');
    }, () => closedRoom());
    const href = fb.rtdb.ref('rooms/' + id + '/host');
    href.on('value', s => { if (room && room.id === id && !s.val()) closedRoom(); }, () => closedRoom());
    const oref = fb.rtdb.ref('rooms/' + id + '/open');
    oref.on('value', s => { if (room && room.id === id) { room.open = s.val() === true; emit('room'); } }, () => {});
    roomRefs = [mref, href, oref];
    writeStatus();
    emit('room');
  }

  /** If the browser closes, the room (host) or your slot (guest) is deleted automatically. */
  function watchRoomDisconnect() {
    if (!room) return;
    const ref = room.isHost ? fb.rtdb.ref('rooms/' + room.id) : fb.rtdb.ref('rooms/' + room.id + '/m/' + uid);
    ref.onDisconnect().remove();
  }

  function detachRoom() {
    for (const r of roomRefs) r.off();
    roomRefs = [];
  }

  function closedRoom() {
    if (!room) return;
    detachRoom();
    room = null;
    retractInvites();
    writeStatus();
    rtOff();
    emit('room-closed');
  }

  async function leaveRoom() {
    if (!room) return;
    const r = room;
    detachRoom();
    room = null;
    const ref = r.isHost ? fb.rtdb.ref('rooms/' + r.id) : fb.rtdb.ref('rooms/' + r.id + '/m/' + uid);
    ref.onDisconnect().cancel().catch(() => {});
    await ref.remove().catch(() => {});
    retractInvites();
    writeStatus();
    rtOff();
    emit('room');
  }

  /** The host closes the room to new players when the game starts. */
  function setOpen(open) {
    if (room && room.isHost) fb.rtdb.ref('rooms/' + room.id + '/open').set(!!open).catch(() => {});
  }

  /** Updates your Pokémon in the room (if you switch partner). */
  function refreshMember() {
    if (room && me) fb.rtdb.ref('rooms/' + room.id + '/m/' + uid).update(
      { dex: G.DB.save.partner, shiny: !!G.DB.save.partnerShiny && G.DB.ownsShiny(G.DB.save.partner) }).catch(() => {});
  }

  // ---------------- invites ----------------

  async function invite(other) {
    const f = friends.get(other);
    if (!f || f.status !== 'ok') return { ok: false, error: 'You can only invite your friends.' };
    if (room && room.members.length >= MAX_PLAYERS) return { ok: false, error: 'The room is full.' };
    if (room && !room.isHost) return { ok: false, error: 'Only the room host can invite.' };
    if (!room) await createRoom();
    try {
      await fb.fs.collection('inv').doc(other + '_' + uid).set({ to: other, from: uid, room: room.id, name: me.name, at: fts() });
    } catch (e) { return { ok: false, error: `Couldn't send the invite (${e.code || 'error'}).` }; }
    sentInv.add(other);
    return { ok: true, msg: `Invite sent to ${f.name}` };
  }

  /** Withdraws the invites you sent (when leaving the room). */
  function retractInvites() {
    if (!fb) return;
    for (const o of sentInv) fb.fs.collection('inv').doc(o + '_' + uid).delete().catch(() => {});
    sentInv.clear();
  }

  function onInvite(ref, v) {
    // Expired ones are deleted; only invites from confirmed friends are accepted.
    if (!v || (v.at && now() - msOf(v.at) > INVITE_TTL)) { ref.delete().catch(() => {}); return; }
    const f = friends.get(v.from);
    if (f && f.status !== 'ok') return;
    invites.set(v.from, { from: v.from, name: v.name, room: v.room, at: msOf(v.at) || now() });
    emit('invites');
  }

  const invDoc = from => fb.fs.collection('inv').doc(uid + '_' + from);

  async function acceptInvite(from) {
    const inv = invites.get(from);
    if (!inv || now() - inv.at > INVITE_TTL) { invites.delete(from); emit('invites'); return { ok: false, error: 'The invite has expired.' }; }
    invites.delete(from);
    invDoc(from).delete().catch(() => {});
    emit('invites');
    return joinRoom(inv.room);
  }

  function declineInvite(from) {
    invites.delete(from);
    invDoc(from).delete().catch(() => {});
    emit('invites');
  }

  // ---------------- public profile ----------------

  /** What is shown about you (also for your own preview, without uploading it). */
  function profileData() {
    const s = G.DB.save, st = s.stats, prof = s.profile || {};
    const unlocked = G.AchDefs.LIST.filter(a => s.ach && s.ach[a.id]);
    const medals = unlocked.slice().sort((a, b) => (b.tier - a.tier) || (s.ach[b.id] - s.ach[a.id])).slice(0, 8).map(a => a.id);
    return {
      name: me ? me.name : G.DB.user,
      favs: (prof.favs || []).slice(0, 3).map(f => ({ dex: f.dex | 0, shiny: !!f.shiny })),
      title: G.Progress.modernTitle(prof.title || ''),
      best: { solo: st.bestTime | 0, group: st.bestGroupTime | 0, level: st.bestLevel | 0, bosses: st.bossesTotal | 0,
              legends: Object.keys(s.legends || {}).length, kills: st.totalKills | 0, medals: unlocked.length },
      medals
    };
  }

  let pubT = 0, pubAt = 0, pubLast = '';
  /**
   * Uploads your profile (after a short delay, in case you change several things
   * in a row), but ONLY if something visible at a glance has changed:
   * time and level records, legendaries, badges, title or favorites.
   * Bosses and defeat counts (which change every game) are uploaded with the rest
   * when due, not on their own: the profile was being written 200,000 times a day
   * (13-10-2026). If you change favorites or title (force), immediately.
   */
  function publishProfile(force = false) {
    if (!me || !fb) return;
    if (!force && Date.now() - pubAt < 2 * 3600 * 1000) return;    // at most every 2 h (was 30 min)
    clearTimeout(pubT);
    pubT = setTimeout(() => {
      if (!me || !fb) return;
      const d = profileData();
      // To decide whether to upload (remembered across sessions): without bosses or defeat counts.
      const key = JSON.stringify(Object.assign({}, d, { best: Object.assign({}, d.best, { kills: 0, bosses: 0 }) }));
      const lsKey = 'ps.pub.' + uid;
      if (!pubLast) { try { pubLast = localStorage.getItem(lsKey) || ''; } catch (e) { /* nothing */ } }
      if (key === pubLast) return;
      pubLast = key; pubAt = Date.now();
      try { localStorage.setItem(lsKey, key); } catch (e) { /* nothing */ }
      fb.fs.collection('profiles').doc(uid).set(Object.assign(d, {
        name: me.name, lower: me.name.toLowerCase(), at: firebase.firestore.FieldValue.serverTimestamp()
      })).catch(e => { pubLast = ''; console.warn('[Social] profile:', e.code || e.message); });
    }, 800);
  }

  /** Another player's profile, sanitized (see G.U.int / str): only what the game knows how to render. */
  function cleanProfile(d) {
    const U = G.U, b = d.best || {};
    return {
      name: U.str(d.name, 24), title: G.Progress.modernTitle(U.str(d.title, 40)),
      favs: U.list(d.favs, 3).filter(f => f && G.DEX_BY[U.int(f.dex)]).map(f => ({ dex: U.int(f.dex), shiny: f.shiny === true })),
      best: { solo: U.int(b.solo, 86400), group: U.int(b.group, 86400), level: U.int(b.level, 999), bosses: U.int(b.bosses, 1e9),
              legends: U.int(b.legends, 999), kills: U.int(b.kills, 1e12), medals: U.int(b.medals, 999) },
      medals: U.list(d.medals, 8).map(x => U.str(x, 40))
    };
  }

  /** Another player's public profile. */
  const profCache = new Map();
  async function getProfile(other) {
    if (!fb) return null;
    // Yours comes from your own save (no reads and always up to date).
    if (other === uid && me) return Object.assign(profileData(), { name: me.name });
    const c = profCache.get(other);
    if (c && Date.now() - c.at < 10 * 60 * 1000) return c.v;     // reads are valid for 10 min
    const d = await fb.fs.collection('profiles').doc(other).get().catch(() => null);
    const v = d && d.exists ? cleanProfile(d.data()) : null;
    profCache.set(other, { at: Date.now(), v });
    return v;
  }

  // On sign-out or account deletion.
  G.DB.onLeave(why => stop(why));

  return {
    start, stop, claimNick, request, accept, remove, publishProfile, getProfile, profileData,
    createRoom, joinRoom, leaveRoom, setOpen, refreshMember, setPlaying, refreshPresence, ensureFriends,
    invite, acceptInvite, declineInvite,
    on(fn) { listeners.add(fn); }, off(fn) { listeners.delete(fn); },
    get me() { return me; },
    get started() { return started; },
    get friends() { return [...friends.values()]; },
    get invites() { return [...invites.values()]; },
    get room() { return room; },
    get uid() { return uid; },
    /** The real time (corrects the device clock if it's off). */
    now,
    VALID, MAX_PLAYERS
  };
})();
