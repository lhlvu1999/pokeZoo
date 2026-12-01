/* ============ clock.js — Pokemon Park: the web's time for the things that open on a date ============
 * Calendar events (goals.js) must not open because the device's date was changed. Like Survivor's friends and invites (js/net/social.js),
 * the park reads the web server's clock (the Date header of version.json, free: no service, no write) and keeps the difference:
 *
 *   now()      Date.now() plus the difference (0 until it is measured, and 0 whenever the device is within a minute of the server)
 *   measure()  one HEAD request of version.json; only over http(s) and never in Dev mode (its clock moves Date.now on purpose, and a
 *              dev session must see the dates it asks for)
 *   skew       the difference in ms (a test sets it with setSkew)
 *
 * Offline or from a file there is no server to ask: the device's clock is used, as everything else of the park does.
 */
G.Park = G.Park || {};
G.Park.Clock = (() => {
  let skew = 0,
    asked = false;
  const now = () => Date.now() + skew;
  const dev = () => typeof location !== "undefined" && /[?&]dev\b/.test(location.search || ""); // (the address that opens Dev mode)

  function measure() {
    if (asked || typeof fetch !== "function" || typeof location === "undefined" || !/^https?:/.test(location.protocol) || dev()) return;
    asked = true;
    const t0 = Date.now();
    fetch("version.json?t=" + t0, { method: "HEAD", cache: "no-store" })
      .then((r) => {
        const d = Date.parse(r.headers.get("date") || "");
        if (!d) return;
        const s = d + 500 - (t0 + Date.now()) / 2; // (the header has second precision)
        skew = Math.abs(s) > 60000 ? s : 0;
      })
      .catch(() => {});
  }

  return {
    now,
    measure,
    get skew() {
      return skew;
    },
    setSkew(ms) {
      skew = Number.isFinite(+ms) ? +ms : 0;
    },
  };
})();
