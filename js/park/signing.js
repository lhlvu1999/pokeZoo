/* ============ signing.js — Pokemon Park: signed trainer codes (F-SOC tier 1, docs/park-social-mvp.md) ============
 * The cryptography of the PPK2 share code, and nothing else: key pairs, the trainer id, signing and verifying. No server, no network:
 * everything is the browser's own WebCrypto (`crypto.subtle`). Pure of the park's data; trainer.js builds and reads the codes with it.
 *
 *   KEYS     one key pair per account. Ed25519 where the browser has it, ECDSA P-256 (SHA-256) where it does not. A key is
 *            { a: 'e' | 'p', k: <public key, base64url of the raw bytes>, jwk: <the private key as a JWK>, id: <the trainer id> }.
 *            The private key lives in the park save (p.trainer.key) like the rest of the save and never leaves the account.
 *   ID       the trainer id: 10 characters (Crockford base32, lower case) of the SHA-256 of "ppk2|<a>|<raw public key>". The same key is
 *            always the same id, whatever the name or the park; a new key is a new id. It is shown as xxxxx-xxxxx.
 *   SIGN     the bytes signed are "PPK2\n" + the payload text of the code (domain separation: a signature made for something else is
 *            never a valid code). → base64url of the signature (64 bytes for both algorithms: ECDSA is the raw r||s form).
 *   VERIFY   verify(a, k, sig, payload) → true only for a well-formed key, the right signature length and a good signature.
 *
 * A signature proves that a code was made by the holder of that key and not changed afterwards. It does NOT prove that the park it
 * describes is honest (the game runs on the player's device): that is why a code is only ever a picture and never worth anything.
 */
G.Park = G.Park || {};
G.Park.Signing = (() => {
  const ALGS = { e: { name: "Ed25519", keyLen: 32 }, p: { name: "ECDSA", curve: "P-256", keyLen: 65 } };
  const SIG_LEN = 64;
  const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz"; // Crockford base32: no i, l, o, u
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const subtle = () => (typeof crypto !== "undefined" && crypto && crypto.subtle) || null;
  /** Can this page sign and verify at all? */
  const available = () => !!subtle() && typeof TextEncoder === "function";

  const utf8 = (s) => new TextEncoder().encode(String(s));
  function toB64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
      if (i + 2 < bytes.length) out += B64[n & 63];
    }
    return out;
  }
  /** → a Uint8Array, or null for anything that is not base64url. */
  function fromB64(s) {
    if (typeof s !== "string" || !/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
    const out = [];
    for (let i = 0; i < s.length; i += 4) {
      const c = [0, 1, 2, 3].map((k) => (i + k < s.length ? B64.indexOf(s[i + k]) : -1));
      const n = (c[0] << 18) | (c[1] << 12) | ((c[2] < 0 ? 0 : c[2]) << 6) | (c[3] < 0 ? 0 : c[3]);
      out.push((n >> 16) & 255);
      if (c[2] >= 0) out.push((n >> 8) & 255);
      if (c[3] >= 0) out.push(n & 255);
    }
    return Uint8Array.from(out);
  }
  /** The length of a public key in bytes, or 0 when the algorithm is not one of ours. */
  const keyLen = (a) => (ALGS[a] ? ALGS[a].keyLen : 0);
  /** Is this text a public key of that algorithm (right characters, right length)? */
  function wellFormedKey(a, k) {
    const b = fromB64(k);
    return !!b && b.length === keyLen(a) && (a !== "p" || b[0] === 4); // an uncompressed P-256 point starts with 4
  }

  /** The trainer id of a public key. */
  async function idOf(a, k) {
    const raw = fromB64(k);
    if (!raw || !keyLen(a)) throw new Error("not a public key");
    const head = utf8("ppk2|" + a + "|");
    const msg = new Uint8Array(head.length + raw.length);
    msg.set(head, 0);
    msg.set(raw, head.length);
    const h = new Uint8Array(await subtle().digest("SHA-256", msg));
    let bits = 0,
      acc = 0,
      out = "";
    for (let i = 0; i < h.length && out.length < 10; i++) {
      acc = (acc << 8) | h[i];
      bits += 8;
      while (bits >= 5 && out.length < 10) {
        out += ALPHABET[(acc >> (bits - 5)) & 31];
        bits -= 5;
      }
      acc &= (1 << bits) - 1;
    }
    return out;
  }
  /** "abcde-fghij" for the screens. */
  const showId = (id) => (/^[0-9a-hjkmnp-tv-z]{10}$/.test(String(id)) ? id.slice(0, 5) + "-" + id.slice(5) : "");
  const isId = (id) => /^[0-9a-hjkmnp-tv-z]{10}$/.test(String(id));

  /** A new key pair: Ed25519 when the browser can, else P-256. `only` ('e' or 'p') forces one (the tests). → { a, k, jwk, id } */
  async function generate(only) {
    const s = subtle();
    if (!s) throw new Error("no WebCrypto");
    const tries = only ? [only] : ["e", "p"];
    let lastError = null;
    for (const a of tries) {
      try {
        const alg = a === "e" ? { name: "Ed25519" } : { name: "ECDSA", namedCurve: "P-256" };
        const pair = await s.generateKey(alg, true, ["sign", "verify"]);
        const jwk = await s.exportKey("jwk", pair.privateKey);
        const raw = new Uint8Array(await s.exportKey("raw", pair.publicKey));
        const k = toB64(raw);
        return { a, k, jwk: cleanJwk(a, jwk), id: await idOf(a, k) };
      } catch (e) {
        lastError = e; // this browser has no Ed25519: the next algorithm is tried
      }
    }
    throw lastError || new Error("no algorithm");
  }

  /** The fields of a private JWK this module writes and reads (nothing else is kept in the save). → the clean JWK, or null */
  function cleanJwk(a, j) {
    if (!j || typeof j !== "object") return null;
    const text = (v) => (typeof v === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(v) ? v : null);
    if (a === "e") {
      if (j.kty !== "OKP" || j.crv !== "Ed25519" || !text(j.x) || !text(j.d)) return null;
      return { kty: "OKP", crv: "Ed25519", x: j.x, d: j.d };
    }
    if (a === "p") {
      if (j.kty !== "EC" || j.crv !== "P-256" || !text(j.x) || !text(j.y) || !text(j.d)) return null;
      return { kty: "EC", crv: "P-256", x: j.x, y: j.y, d: j.d };
    }
    return null;
  }

  /** Is a stored key well formed and does its id match its public key? (a save is never trusted) → the clean key, or null */
  async function cleanKey(raw) {
    if (!raw || typeof raw !== "object" || !ALGS[raw.a] || !wellFormedKey(raw.a, raw.k)) return null;
    const jwk = cleanJwk(raw.a, raw.jwk);
    if (!jwk) return null;
    if (available() && (await idOf(raw.a, raw.k)) !== raw.id) return null;
    return { a: raw.a, k: raw.k, jwk, id: raw.id };
  }
  /** The same check without the id (a sync check of the shape: the save sanitizer uses it; the id is checked when the key is used). */
  function shapeOfKey(raw) {
    if (!raw || typeof raw !== "object" || !ALGS[raw.a] || !wellFormedKey(raw.a, raw.k) || !isId(raw.id)) return null;
    const jwk = cleanJwk(raw.a, raw.jwk);
    return jwk ? { a: raw.a, k: raw.k, jwk, id: raw.id } : null;
  }

  const message = (payload) => utf8("PPK2\n" + payload);

  /** Signs the payload text of a code with a key of ours. → base64url of the 64-byte signature */
  async function sign(key, payload) {
    const s = subtle();
    const c = await cleanKey(key);
    if (!s || !c) throw new Error("no usable key");
    const alg = c.a === "e" ? { name: "Ed25519" } : { name: "ECDSA", hash: "SHA-256" };
    const priv = await s.importKey("jwk", c.jwk, c.a === "e" ? { name: "Ed25519" } : { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    return toB64(new Uint8Array(await s.sign(alg, priv, message(payload))));
  }

  /** Is `sig` a good signature of `payload` by the public key `k`? Never throws: anything wrong is false. */
  async function verify(a, k, sig, payload) {
    try {
      const s = subtle();
      if (!s || !wellFormedKey(a, k)) return false;
      const sb = fromB64(sig);
      if (!sb || sb.length !== SIG_LEN) return false;
      const alg = a === "e" ? { name: "Ed25519" } : { name: "ECDSA", hash: "SHA-256" };
      const pub = await s.importKey("raw", fromB64(k), a === "e" ? { name: "Ed25519" } : { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      return !!(await s.verify(alg, pub, sb, message(payload)));
    } catch (e) {
      return false;
    }
  }

  return { available, generate, idOf, showId, isId, sign, verify, cleanKey, shapeOfKey, cleanJwk, wellFormedKey, keyLen, toB64, fromB64, SIG_LEN };
})();
