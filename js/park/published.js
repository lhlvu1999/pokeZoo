/* ============ published.js — Pokemon Park: published parks and visits by trainer id (tier 2, docs/park-social-mvp.md) ============
 * THE ONLY PARK MODULE THAT TALKS TO A SERVER (a test reads the source of the others). It is opt-in and degrades by itself: with no account, no network, a
 * closed server or an empty quota, the player keeps sharing and reading codes (tiers 0 and 1), and every screen here says so in one line.
 *
 *   PUBLISH   `publish(p, parkId, { consent: true })` writes two documents in one batch (Firestore of the project pokesurvivor-free, free plan):
 *               parkClaims/{trainerId}  { uid, at }                    private: only its owner reads it; it binds the trainer id to the account
 *               parkVisits/{trainerId}  { v: 1, at, card, park }       public by id: the SIGNED card code and the SIGNED park code (PPK2, the same
 *                                                                      text "Share" shows), nothing else: no account id, no email, no free text
 *             Once per account and trainer id in `cooldownMs` (the rules also cap it, 20 hours). `unpublish` deletes the public document and keeps the claim
 *             (so "once a day" holds across publish / stop / publish). Nothing is ever published without `consent`.
 *   VISIT     `lookup(idOrText)` reads parkVisits/{id} with ONE plain HTTP read (no sign-in, no SDK, works in a guest or local session), keeps it a day on
 *             the device, shows an older copy offline, then DECODES and VERIFIES every code (the signature, and that it was signed by the very id asked for):
 *             a document that does not check out is not shown. It is read-only like every visit.
 *   REPORT    `report(id, reason)`: a fixed reason, one report per trainer per account (the rules), three a day per device; the site owner reads them.
 *   MUTE      `mute(id)`: hides a trainer id on this device (a lookup of it says so). Device-local; it is not part of the save.
 *   ERASE     deleting the account deletes the public document too (js/core/db.js onLeave('delete')).
 * `o` of every function lets a test inject { fetch, fb, now, serverTimestamp }; by default the page's own are used.
 */
G.Park = G.Park || {};
G.Park.Published = (() => {
  const C = () => G.Park.TrainerConfig.PUBLISH;
  const T = () => G.Park.Trainer;
  const SG = () => G.Park.Signing;
  const K_CACHE = "pk.visits.v1",
    K_MUTED = "pk.muted.v1",
    K_PUB = "pk.pub.v1",
    K_REPORTS = "pk.reports.v1";
  const ID = /^[0-9a-hjkmnp-tv-z]{10}$/;

  // ---------------- device storage (never throws) ----------------
  const load = (k, fallback) => {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return v && typeof v === "object" ? v : fallback;
    } catch (e) {
      return fallback;
    }
  };
  const save = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {
      /* a full or blocked storage only means less caching */
    }
  };
  const nowOf = (o) => (o && o.now != null ? o.now : Date.now());
  const fbOf = (o) => (o && o.fb !== undefined ? o.fb : (G.DB && G.DB.fb) || null);
  const fetchOf = (o) => (o && o.fetch) || (typeof fetch === "function" ? fetch : null);
  const stamp = (o) => (o && o.serverTimestamp ? o.serverTimestamp() : firebase.firestore.FieldValue.serverTimestamp());
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const fail = (kind, why) => ({ ok: false, kind, why });

  const REST = "Visits are resting today. Use a code instead.";
  const OFFLINE = "You seem to be offline. Codes still work.";

  /** The trainer id a text means ("abcde-fghij", spaces and dashes ignored, Crockford look-alikes fixed), or '' when it is not one. */
  function idFromInput(text) {
    const s = String(text == null ? "" : text)
      .trim()
      .toLowerCase()
      .replace(/[\s-]/g, "")
      .replace(/[il]/g, "1")
      .replace(/o/g, "0");
    return ID.test(s) ? s : "";
  }

  /** Can this page publish? → { ok } or { ok: false, kind, why } (the reason is for the player). */
  function availability(o = {}) {
    if (!C().enabled) return fail("off", "Publishing is switched off for now. Codes still work.");
    const fb = fbOf(o);
    if (!fb || !fb.fs || !fb.uid) return fail("signin", "Publishing needs an account that is signed in on this page (guests and offline play can still share codes).");
    if (!SG() || !SG().available()) return fail("crypto", "This browser cannot sign codes, so it cannot publish.");
    return { ok: true };
  }

  const mapError = (e) => {
    const code = String((e && e.code) || "").replace(/^firestore\//, "");
    if (code === "resource-exhausted") return fail("resting", REST);
    if (code === "permission-denied") return fail("denied", "The server did not accept it: publishing may be closed for now, or today's publish is already used. Your codes still work.");
    if (code === "unauthenticated") return fail("signin", "Sign in again to publish.");
    return fail("offline", OFFLINE);
  };

  // ---------------- the device cache and the mute list ----------------
  const cacheRead = () => load(K_CACHE, {});
  function cacheStore(id, doc, now) {
    const c = cacheRead();
    c[id] = { at: now, doc };
    const keep = Object.keys(c)
      .sort((a, b) => c[b].at - c[a].at)
      .slice(0, C().cacheMax);
    const out = {};
    for (const k of keep) out[k] = c[k];
    save(K_CACHE, out);
  }

  const muted = () => (Array.isArray(load(K_MUTED, [])) ? load(K_MUTED, []).filter((x) => ID.test(x)) : []);
  const isMuted = (id) => muted().includes(id);
  function mute(id) {
    id = idFromInput(id);
    if (!id) return { ok: false, why: "That is not a trainer id." };
    const m = muted().filter((x) => x !== id);
    m.unshift(id);
    save(K_MUTED, m.slice(0, C().mutedMax));
    return { ok: true };
  }
  function unmute(id) {
    id = idFromInput(id);
    save(K_MUTED, muted().filter((x) => x !== id));
    return { ok: true };
  }

  // ---------------- reading a published park (one plain read) ----------------
  const str = (f) => (f && typeof f.stringValue === "string" ? f.stringValue : "");

  /** → { ok, doc: { card, park, at } } or a failure (kind: off, offline, notfound, resting, closed, error). */
  async function fetchDoc(id, o = {}) {
    const F = fetchOf(o);
    const cfg = G.FIREBASE_CONFIG || {};
    if (!cfg.projectId || !cfg.apiKey) return fail("off", "Visits by trainer id are not set up on this page. Use a code.");
    if (!F) return fail("offline", OFFLINE);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/parkVisits/${id}?key=${encodeURIComponent(cfg.apiKey)}`;
    let res;
    try {
      res = await F(url);
    } catch (e) {
      return fail("offline", OFFLINE);
    }
    if (res.status === 404) return fail("notfound", "Nobody has published a park under that trainer id.");
    if (res.status === 429) return fail("resting", REST);
    if (res.status === 401 || res.status === 403) return fail("closed", "Published parks are closed for now. Use a code.");
    if (!res || !res.ok) return fail("error", "The park could not be read. Try again later, or use a code.");
    let j;
    try {
      j = await res.json();
    } catch (e) {
      return fail("error", "The park could not be read. Try again later, or use a code.");
    }
    const f = (j && j.fields) || {};
    const limit = G.Park.TrainerConfig.LIMITS.code;
    const card = str(f.card),
      park = str(f.park);
    if (!card || card.length > limit || park.length > limit) return fail("invalid", "This published copy is not valid, so it is not shown.");
    const at = f.at && f.at.timestampValue ? Date.parse(f.at.timestampValue) : 0;
    return { ok: true, doc: { card, park, at: Number.isFinite(at) ? at : 0 } };
  }

  /** Decodes and checks the codes of a document. → the items that are a signed card or park of exactly this trainer id. */
  async function itemsOf(id, doc) {
    const items = [];
    for (const [kind, code] of [["card", doc.card], ["park", doc.park]]) {
      if (!code) continue;
      const d = T().decode(code);
      if (!d.ok || !d.signed || d.signed.id !== id || d.view.kind !== kind) continue;
      const v = await T().verify(d);
      if (v.ok && v.signed && v.id === id) items.push({ kind, code: String(code).replace(/\s+/g, ""), view: d.view, sid: id });
    }
    return items;
  }

  /**
   * Visits a trainer by id (or by the text a player typed). A fresh copy on the device is used without asking the server again; a failed read falls
   * back to an older copy. → { ok: true, id, items: [{ kind, code, view, sid }], at, stale } or { ok: false, kind, why }
   */
  async function lookup(input, o = {}) {
    const id = idFromInput(input);
    if (!id) return fail("badid", "That is not a trainer id. A trainer id looks like abcde-fghij.");
    if (isMuted(id)) return Object.assign(fail("muted", "You hid this trainer on this device."), { id });
    if (!C().enabled) return fail("off", "Visits by trainer id are switched off for now. Use a code.");
    const now = nowOf(o);
    const have = cacheRead()[id];
    let doc = null,
      stale = false;
    if (have && have.doc && now - have.at < C().cacheMs && !o.refresh) doc = have.doc;
    else {
      const r = await fetchDoc(id, o);
      if (r.ok) doc = r.doc;
      else if (have && have.doc && (r.kind === "offline" || r.kind === "resting" || r.kind === "error")) {
        // only a trouble of the connection or the quota falls back to the copy: a closed server, a removed park or a document that does not check out shows nothing
        doc = have.doc;
        stale = true;
      } else return r;
    }
    const items = await itemsOf(id, doc);
    if (!items.length) return fail("invalid", "This published copy did not check out (it is not signed by that trainer), so it is not shown.");
    if (!stale && !(have && have.doc === doc)) cacheStore(id, doc, now);
    return { ok: true, id, items, at: doc.at || 0, stale, cachedAt: have ? have.at : now };
  }

  // ---------------- publishing ----------------
  const mine = () => load(K_PUB, null);

  /** What the Publish screen shows. → { ok, id, published, at, nextAt, why?, kind? } (`ok` = this page can publish at all) */
  async function status(p, o = {}) {
    const id = T().ownId(p);
    const local = mine();
    const a = availability(o);
    const base = { id, published: false, at: 0, nextAt: local && local.id === id ? local.at + C().cooldownMs : 0 };
    if (!a.ok) return Object.assign(base, a);
    if (!id) return Object.assign(base, { ok: true });
    try {
      const snap = await fbOf(o).fs.collection("parkVisits").doc(id).get();
      if (!snap.exists) return Object.assign(base, { ok: true });
      const at = Number(snap.data().at && snap.data().at.toMillis ? snap.data().at.toMillis() : 0);
      return Object.assign(base, { ok: true, published: true, at, nextAt: Math.max(base.nextAt, at + C().cooldownMs) });
    } catch (e) {
      return Object.assign(base, mapError(e), { ok: false });
    }
  }

  /**
   * Publishes the trainer card and the park `parkId` as signed codes. `o.consent` must be true (the screen shows the privacy line first).
   * → { ok, id, at, created } (`created`: a key pair was made, so the caller saves the park) or { ok: false, kind, why, nextAt? }
   */
  async function publish(p, parkId, o = {}) {
    if (o.consent !== true) return fail("consent", "Read the line about what becomes public and tick the box first.");
    const a = availability(o);
    if (!a.ok) return a;
    if (!p.parks.some((k) => k.id === parkId)) return fail("park", "Choose a park to publish.");
    const now = nowOf(o);
    const pre = await status(p, o);
    if (pre.nextAt && now < pre.nextAt) return Object.assign(fail("cooldown", "You already published today. The next update opens later."), { nextAt: pre.nextAt });
    let card, park;
    try {
      card = await T().shareSigned(p, "card");
      park = await T().shareSigned(p, "park", parkId);
    } catch (e) {
      return fail("crypto", "This browser could not sign your codes.");
    }
    if (!card.ok || !park.ok || !card.signed || !park.signed || !card.id || card.id !== park.id) return fail("crypto", "This browser could not sign your codes.");
    if (card.code.length + park.code.length > C().docChars) return fail("size", "Your card and park are too big to publish.");
    const fb = fbOf(o);
    try {
      const at = stamp(o);
      const batch = fb.fs.batch();
      batch.set(fb.fs.collection("parkClaims").doc(card.id), { uid: fb.uid, at });
      batch.set(fb.fs.collection("parkVisits").doc(card.id), { v: 1, at, card: card.code, park: park.code });
      await batch.commit();
    } catch (e) {
      return Object.assign(mapError(e), { created: !!card.created });
    }
    save(K_PUB, { id: card.id, at: now, park: parkId });
    return { ok: true, id: card.id, at: now, created: !!(card.created || park.created) };
  }

  /** Stops publishing: the public document is deleted at once; the claim stays so "once a day" holds. → { ok } or a failure */
  async function unpublish(p, o = {}) {
    const a = availability(o);
    if (!a.ok) return a;
    const id = T().ownId(p);
    if (!id) return { ok: true };
    try {
      await fbOf(o).fs.collection("parkVisits").doc(id).delete();
    } catch (e) {
      return mapError(e);
    }
    return { ok: true };
  }

  /** Account deletion: the public document goes with the account (the claim too when the rules allow it). Never throws. */
  async function erase(o = {}) {
    try {
      const fb = fbOf(o);
      const id = G.DB && G.DB.save && G.DB.save.park ? T().ownId(G.DB.save.park) : (o.id || "");
      if (!fb || !fb.fs || !id) return;
      await fb.fs.collection("parkVisits").doc(id).delete().catch(() => {});
      await fb.fs.collection("parkClaims").doc(id).delete().catch(() => {});
      save(K_PUB, null);
    } catch (e) {
      /* the account is being deleted anyway */
    }
  }

  // ---------------- reports ----------------
  /** A fixed reason; one report per trainer per account (the rules), `reportsPerDay` a day per device. → { ok } or a failure */
  async function report(id, reason, o = {}) {
    id = idFromInput(id);
    if (!id) return fail("badid", "That is not a trainer id.");
    if (!C().reasons.includes(reason)) return fail("reason", "Choose one of the reasons.");
    const a = availability(o);
    if (!a.ok) return fail(a.kind, "Reporting needs an account that is signed in on this page.");
    const now = nowOf(o);
    const rep = load(K_REPORTS, {});
    const today = rep.day === day(now) ? rep : { day: day(now), n: 0 };
    if (today.n >= C().reportsPerDay) return fail("limit", "You have sent enough reports for today. Thank you.");
    const fb = fbOf(o);
    try {
      await fb.fs.collection("parkReports").doc(`${id}__${fb.uid}`).set({ id, why: reason, by: fb.uid, at: stamp(o) });
    } catch (e) {
      const m = mapError(e);
      if (m.kind === "denied") return { ok: true, again: true }; // already reported by this account: nothing more to do
      return m;
    }
    today.n++;
    save(K_REPORTS, today);
    return { ok: true };
  }

  // The public document goes with the account.
  if (G.DB && typeof G.DB.onLeave === "function") G.DB.onLeave((why) => (why === "delete" ? erase() : undefined));

  return { nowMs: () => nowOf(), idFromInput, availability, lookup, fetchDoc, status, publish, unpublish, erase, report, mute, unmute, muted, isMuted };
})();
