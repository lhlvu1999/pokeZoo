/* ============ park/updater.js — automatic updates for the Pokémon Park page ============
 * The same promise as js/core/updater.js (players move to a new version without losing
 * anything), for the park page, which ships its own bundle and fingerprint:
 *
 *   tools/build_park.js writes park-version.json with the hash of js/park.min.js and puts
 *   that hash in the page's <script src="js/park.min.js?v=HASH">.
 *
 *   - Every 5 min (and when the tab becomes visible) park-version.json is checked.
 *   - If it differs, a 5 second notice appears and the page reloads, but only while nothing
 *     is in the middle of happening (typing, a battle animation, a message open).
 *   - An expedition in progress is safe to interrupt: its state, seed and every roll counter
 *     are already in the save, so the page comes back exactly where it was.
 *   - Pending cloud data is uploaded before the reload.
 * Does nothing in dev-park.html (no hashed bundle) or when opened by double-click (file://).
 */
G.Park = G.Park || {};
G.Park.Updater = (() => {
  const EVERY = 5 * 60 * 1000,
    COUNTDOWN = 5;
  const tag = document.querySelector('script[src*="park.min.js?v="]');
  const mine = tag ? (tag.getAttribute('src').match(/v=([0-9a-f]+)/) || [])[1] : null;
  let pending = false,
    counting = false,
    lastCheck = 0,
    timer = 0;

  async function check() {
    if (!mine || pending) return;
    lastCheck = Date.now();
    try {
      const r = await fetch('park-version.json?t=' + Date.now(), {
        cache: 'no-store'
      });
      if (!r.ok) return;
      const j = await r.json();
      if (j && j.v && j.v !== mine) pending = true;
    } catch (e) {
      /* no network: check again later */
    }
  }

  /** Can the page reload now without interrupting anything? `busy` is provided by the UI. */
  function safe(busy) {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    return !(busy && busy());
  }

  async function reload() {
    const dirty = G.DB.syncState && G.DB.syncState !== 'ok' && G.DB.syncState !== 'local';
    if (dirty) {
      try {
        await Promise.race([G.DB.flush(), new Promise(r => setTimeout(r, 6000))]);
      } catch (e) {
        /* stays in this browser */
      }
    }
    location.reload();
  }

  function countdown(busy) {
    counting = true;
    let n = COUNTDOWN;
    const tick = () => {
      if (!safe(busy)) {
        counting = false;
        return;
      }
      if (n <= 0) {
        reload();
        return;
      }
      G.UI.toast('A new version of the park is out: updating in ' + n + ' s…', 1500);
      n--;
      setTimeout(tick, 1000);
    };
    tick();
  }

  /** `busy()` returns true while a reload would interrupt something. */
  function init(busy) {
    if (!mine || !location.protocol.startsWith('http')) return;
    clearInterval(timer);
    timer = setInterval(() => {
      if (pending && !counting && safe(busy)) countdown(busy);
      else if (!pending && Date.now() - lastCheck > EVERY) check();
    }, 2000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60000) check();
    });
    setTimeout(check, 30000);
  }

  return {
    init,
    check,
    get pending() {
      return pending;
    },
    get version() {
      return mine;
    }
  };
})();
