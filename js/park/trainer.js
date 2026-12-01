/* ============ trainer.js — Pokemon Park: the trainer card, the park snapshot and the Trainer book (design doc 16.2) ============
 * Pure rules, no DOM. Numbers and texts are in trainer-config.js; the screens are js/ui/park-trainer-ui.js.
 *
 *   THE SAVE   p.trainer = { v, name, motto, title, showcase: [residentId], book: [ { code, day } ] }   (park save version 20)
 *              the trainer's profile is account-wide and cosmetic; `book` keeps share codes of other trainers (at most LIMITS.book).
 *   VIEWS      card(p) and snapshot(p, parkId) turn the save into a small plain object (the same shape for your own and for a stranger's):
 *                card   { v, kind:'card', name, motto, title, rank, day, counts:{...}, partner, showcase:[mon] }
 *                park   { v, kind:'park', owner, name, biome, size:{step,max}, buildings:[id], nursery, lab, decor:{total,top:[{id,n}]},
 *                         residents:{count,species,featured:[mon]}, mood:{overall,comfort,food,safety} }
 *                mon    { dex, lvl, shiny, nick, tier }
 *   SIGNED CODES (tier 1, signing.js): `PPK2-<base64url payload>-<trainer id>-<base64url signature>`; the payload is the JSON
 *              { v:2, a:<'e'|'p'>, k:<public key>, w:<the view> }. decode() of a PPK2 code reads its SHAPE only (signed: { a, k, id, sig, payload }, never
 *              trusted); `await verify(decoded)` is what makes it trusted (the signature is good and the trainer id is the hash of the key).
 *              shareSigned(p, ...) makes your own (the key pair is made on the first one and kept in p.trainer.key). A tampered code, a wrong id,
 *              a cut signature or another algorithm's key all fail verify(); nothing signed is ever shown or kept without it. PPK1 codes still read
 *              (they are shown as unsigned).
 *   THE CODE   encode(view) -> "PPK1-<base64url of the JSON>-<8 hex>"; decode(text) -> { ok, view } | { ok:false, why }. The hash only catches a
 *              mistyped or cut code; it is not a signature. A code is a PICTURE of a moment, never a thing of value: it holds no coins, items,
 *              Pokémon or rewards, and importing one changes no number of the game. decode() rebuilds the view field by field from a whitelist
 *              (cleanView): unknown keys, unknown species, buildings or decorations, and everything beyond the limits are dropped, so a pasted
 *              code can neither grow the save nor put markup on the screen (the screens still HTML-escape every text).
 *   VISIT      visit(view) is the model of the read-only Visit screen (js/ui/park-trainer-ui.js): pure, from the view alone, so a visit changes nothing.
 *   NOT IN HERE  rewards, a server, live visits or trading (design doc 11.2, docs/park-social-mvp.md); nothing reaches PokéSurvivor.
 */
G.Park = G.Park || {};
G.Park.Trainer = (() => {
  const C = () => G.Park.TrainerConfig;
  const L = () => C().LIMITS;
  const S = () => G.Park.Species;
  const B = () => G.Park.Biomes;
  const H = () => G.Park.Habitats;
  const E = () => G.Park.Economy;
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** Own keys only: a pasted id such as "__proto__" or "constructor" must not find anything on a plain table. */
  const own = (o, k) => typeof k === "string" && !!o && Object.prototype.hasOwnProperty.call(o, k);
  const titleOf = (id) => (own(C().TITLE_BY_ID, id) ? C().TITLE_BY_ID[id] : null);
  const int = (v, a = 0, b = 1e9) => (Number.isFinite(+v) ? Math.floor(clamp(+v, a, b)) : a);

  /**
   * A text as it is stored and shown: letters of any script, digits, single spaces and the marks ' - . ! ? , only, at most `max`
   * characters, with at least one letter or digit ('' when nothing is left). Tags, emoji, control and bidi characters are removed.
   */
  function text(v, max) {
    if (typeof v !== "string") return "";
    let s = v
      .normalize("NFKC")
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .replace(/[^\p{L}\p{M}\p{N} '\-.!?,]/gu, "")
      .replace(/^[\p{M} ]+/u, "")
      .replace(/(\p{M}{2})\p{M}+/gu, "$1")
      .replace(/ {2,}/g, " ");
    s = Array.from(s.trim()).slice(0, max).join("").trim();
    return /[\p{L}\p{N}]/u.test(s) ? s : "";
  }

  // ---------------- the facts of a save ----------------

  /** The species the player owns, and those it has seen (an owned species is a seen one). */
  function species(p) {
    const live = G.Park.Dex.liveSet(p);
    const own = new Set();
    for (const k of Object.keys(p.caught || {})) if (S().has(+k)) own.add(+k);
    for (const d of live) if (S().has(+d)) own.add(+d);
    const seen = new Set(own);
    for (const k of Object.keys(p.seen || {})) if (S().has(+k)) seen.add(+k);
    return { own, seen };
  }
  /** How many species a shiny was found for (the record stays after a release; a shiny that lives in a park counts). */
  function shinySpecies(p) {
    const out = new Set();
    for (const [k, r] of Object.entries(p.dex || {})) if (r && r.shiny > 0 && S().has(+k)) out.add(+k);
    for (const r of [...p.residents, ...(p.box || []), ...p.pending]) if (r.shiny && S().has(r.dex)) out.add(r.dex);
    return out.size;
  }
  /** The numbers the titles and the card read. */
  function facts(p) {
    const sp = species(p);
    const R = G.Park.Research,
      LG = G.Park.Legends,
      ST = G.Park.Staff;
    return {
      owned: sp.own.size,
      seen: sp.seen.size,
      expeditions: int(p.stats && p.stats.expeditions),
      hatched: int(p.stats && p.stats.hatched),
      released: int(p.stats && p.stats.released),
      legends: LG ? int(LG.doneCount(p)) : 0,
      shiny: shinySpecies(p),
      parks: p.parks.length,
      research: R ? R.boughtIds(p).length : 0,
      projects: G.Park.Projects ? int(G.Park.Projects.doneCount(p)) : 0,
      observatory: G.Park.Projects ? int(G.Park.Projects.stageOf(p, "observatory")) : 0,
      archive: G.Park.Projects ? int(G.Park.Projects.stageOf(p, "archive")) : 0,
      garden: G.Park.Projects ? int(G.Park.Projects.stageOf(p, "garden")) : 0,
      staff: ST && p.staff && p.staff.hired ? Object.keys(p.staff.hired).length : 0,
      achievements: Object.keys(p.ach || {}).length,
      residents: p.residents.length,
    };
  }

  // ---------------- titles ----------------

  /** Every title with whether it is earned and how far the player is. */
  function titles(p) {
    const f = facts(p);
    return C().TITLES.map((t) => {
      const have = f[t.need[0]] || 0;
      return { id: t.id, name: t.name, text: t.text, need: t.need[1], have: Math.min(have, t.need[1]), earned: have >= t.need[1] };
    });
  }
  const earned = (p, id) => titles(p).some((t) => t.id === id && t.earned);

  // ---------------- the profile ----------------

  const blank = () => ({ v: C().VERSION, name: "", motto: "", title: "newcomer", showcase: [], book: [], key: null });
  function state(p) {
    if (!isObj(p.trainer)) p.trainer = blank();
    const t = p.trainer;
    if (!Array.isArray(t.showcase)) t.showcase = [];
    if (!Array.isArray(t.book)) t.book = [];
    if (!("key" in t)) t.key = null;
    return t;
  }
  /** The trainer's name as shown: what the player typed, else "Trainer". */
  const nameOf = (p) => (isObj(p.trainer) && p.trainer.name) || "Trainer";

  /** The profile for the screens (always valid). */
  function get(p) {
    const t = state(p);
    return {
      name: t.name,
      shown: nameOf(p),
      motto: t.motto,
      title: titleOf(t.title) ? t.title : "newcomer",
      showcase: t.showcase.filter((id) => p.residents.some((r) => r.id === id)).slice(0, L().showcase),
    };
  }

  /**
   * Edits the profile: any of name, motto, title and showcase (a list of resident ids). A refused field changes nothing at all.
   * → { ok, why?, profile }
   */
  function setProfile(p, patch) {
    patch = isObj(patch) ? patch : {};
    const next = {};
    if ("name" in patch) {
      const raw = typeof patch.name === "string" ? patch.name : "";
      const v = text(raw, L().name);
      if (raw.trim() && !v) return { ok: false, why: `A name needs at least one letter or number (${L().name} characters at most).`, profile: get(p) };
      next.name = v;
    }
    if ("motto" in patch) {
      const raw = typeof patch.motto === "string" ? patch.motto : "";
      const v = text(raw, L().motto);
      if (raw.trim() && !v) return { ok: false, why: `A motto needs at least one letter or number (${L().motto} characters at most).`, profile: get(p) };
      next.motto = v;
    }
    if ("title" in patch) {
      const t = titleOf(patch.title);
      if (!t) return { ok: false, why: "Unknown title.", profile: get(p) };
      if (!earned(p, t.id)) return { ok: false, why: `Not earned yet: ${t.text}`, profile: get(p) };
      next.title = t.id;
    }
    if ("showcase" in patch) {
      const ids = Array.isArray(patch.showcase) ? patch.showcase.map(Number) : [];
      const uniq = ids.filter((id, i) => ids.indexOf(id) === i);
      if (uniq.some((id) => !p.residents.some((r) => r.id === id))) return { ok: false, why: "Only Pokémon that live in a park can be shown.", profile: get(p) };
      if (uniq.length > L().showcase) return { ok: false, why: `At most ${L().showcase} Pokémon can be shown.`, profile: get(p) };
      next.showcase = uniq;
    }
    Object.assign(state(p), next);
    return { ok: true, profile: get(p) };
  }
  /** Adds a resident to the showcase, or takes it out when it is there. → { ok, why?, on } */
  function toggleShowcase(p, id) {
    id = +id;
    const cur = get(p).showcase;
    if (cur.includes(id)) {
      state(p).showcase = cur.filter((x) => x !== id);
      return { ok: true, on: false };
    }
    const r = setProfile(p, { showcase: [...cur, id] });
    return r.ok ? { ok: true, on: true } : { ok: false, why: r.why, on: false };
  }

  // ---------------- views ----------------

  const monOf = (r) => ({
    dex: r.dex,
    lvl: int(r.lvl, 1, L().level),
    shiny: r.shiny ? 1 : 0,
    nick: text(r.nick, L().name),
    tier: G.Park.Partner ? int(G.Park.Partner.tierOf(r.friend), 0, 3) : 0,
  });
  function cleanMon(m) {
    if (!isObj(m) || !S().has(+m.dex)) return null;
    return { dex: +m.dex, lvl: int(m.lvl, 1, L().level), shiny: m.shiny ? 1 : 0, nick: text(m.nick, L().name), tier: int(m.tier, 0, 3) };
  }
  const moodLabel = (v) => (v < 35 ? "Poor" : v < 55 ? "Fair" : v < 75 ? "Good" : "Thriving");

  /** The trainer card of the save. */
  function card(p) {
    const f = facts(p);
    const pr = get(p);
    const partner = G.Park.Partner && p.partner != null ? p.residents.find((r) => r.id === p.partner) : null;
    return cleanView({
      v: C().VERSION,
      kind: "card",
      name: pr.shown,
      motto: pr.motto,
      title: pr.title,
      rank: E().rankInfo(p.rep).n,
      day: p.day,
      counts: {
        parks: f.parks,
        residents: f.residents,
        seen: f.seen,
        owned: f.owned,
        total: G.DEX.length,
        shiny: f.shiny,
        legends: f.legends,
        research: f.research,
        staff: f.staff,
        achievements: f.achievements,
        hatched: f.hatched,
        expeditions: f.expeditions,
      },
      partner: partner ? monOf(partner) : null,
      showcase: pr.showcase.map((id) => monOf(p.residents.find((r) => r.id === id))),
    });
  }

  /** The snapshot of one park (null when the park does not exist). */
  function snapshot(p, parkId) {
    const pk = p.parks.find((x) => x.id === parkId);
    if (!pk) return null;
    const rs = H().residentsOf(p, pk);
    const hl = H().health(p, pk);
    const decor = {};
    for (const d of pk.decor || []) if (d && typeof d.kind === "string") decor[d.kind] = (decor[d.kind] || 0) + 1;
    const top = Object.keys(decor)
      .map((id) => ({ id, n: decor[id] }))
      .sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
    const best = rs
      .slice()
      .sort((a, b) => (b.shiny ? 1 : 0) - (a.shiny ? 1 : 0) || b.friend - a.friend || b.lvl - a.lvl || a.id - b.id)
      .slice(0, L().featured);
    return cleanView({
      v: C().VERSION,
      kind: "park",
      owner: nameOf(p),
      name: pk.name,
      biome: pk.biome,
      size: { step: pk.size, max: G.Park.SizeConfig.at(pk.biome, pk.size).max },
      buildings: pk.buildings,
      nursery: pk.nursery || 0,
      lab: pk.lab || 0,
      decor: { total: (pk.decor || []).length, top },
      residents: { count: rs.length, species: new Set(rs.map((r) => r.dex)).size, featured: best.map(monOf) },
      mood: { overall: hl.overall, comfort: hl.comfort, food: hl.food, safety: hl.safety },
    });
  }

  /**
   * Rebuilds a view from anything (a save's own data or a stranger's decoded code), keeping only what the game knows and only up to the
   * limits. → the clean view, or null when it is not a card or a snapshot of this game.
   */
  function cleanView(raw) {
    if (!isObj(raw) || raw.v !== C().VERSION) return null;
    if (raw.kind === "card") {
      const c = isObj(raw.counts) ? raw.counts : {};
      const counts = {};
      for (const k of ["parks", "residents", "seen", "owned", "total", "shiny", "legends", "research", "staff", "achievements", "hatched", "expeditions"])
        counts[k] = int(c[k], 0, 99999);
      return {
        v: C().VERSION,
        kind: "card",
        name: text(raw.name, L().name) || "Trainer",
        motto: text(raw.motto, L().motto),
        title: titleOf(raw.title) ? raw.title : "newcomer",
        rank: int(raw.rank, 1, 50),
        day: int(raw.day, 0, 1e7),
        counts,
        partner: cleanMon(raw.partner),
        showcase: (Array.isArray(raw.showcase) ? raw.showcase : [])
          .slice(0, L().showcase)
          .map(cleanMon)
          .filter(Boolean),
      };
    }
    if (raw.kind === "park") {
      if (!own(B().LIST.reduce((m, b) => ((m[b.id] = 1), m), {}), raw.biome)) return null;
      const sz = isObj(raw.size) ? raw.size : {};
      const max = int(sz.max, 0, 50);
      const rs = isObj(raw.residents) ? raw.residents : {};
      const dc = isObj(raw.decor) ? raw.decor : {};
      const md = isObj(raw.mood) ? raw.mood : {};
      const D = G.Park.DecorConfig;
      const known = [];
      for (const id of Array.isArray(raw.buildings) ? raw.buildings : [])
        if (own(H().BUILDINGS, id) && !known.includes(id)) known.push(id);
      const seenIds = [];
      const top = [];
      for (const t of Array.isArray(dc.top) ? dc.top : []) {
        if (!isObj(t) || !D || !own(D.ITEMS, t.id) || seenIds.includes(t.id)) continue;
        seenIds.push(t.id);
        top.push({ id: t.id, n: int(t.n, 1, 9999) });
      }
      return {
        v: C().VERSION,
        kind: "park",
        owner: text(raw.owner, L().name) || "Trainer",
        name: text(raw.name, 24) || "Park",
        biome: raw.biome,
        size: { step: int(sz.step, 0, max), max },
        buildings: known.slice(0, L().buildings),
        nursery: int(raw.nursery, 0, 3),
        lab: int(raw.lab, 0, 3),
        decor: { total: int(dc.total, 0, 9999), top: top.slice(0, L().decorTop) },
        residents: {
          count: int(rs.count, 0, 999),
          species: int(rs.species, 0, 999),
          featured: (Array.isArray(rs.featured) ? rs.featured : [])
            .slice(0, L().featured)
            .map(cleanMon)
            .filter(Boolean),
        },
        mood: { overall: int(md.overall, 0, 100), comfort: int(md.comfort, 0, 100), food: int(md.food, 0, 100), safety: int(md.safety, 0, 100) },
      };
    }
    return null;
  }

  /**
   * The VISIT of a view (a stranger's card or park snapshot): what the read-only Visit screen shows, as plain data. Pure: it reads the view
   * and nothing else (never the visitor's save), so a visit can change nothing. → null for anything that is not a clean view.
   *   { kind, name, owner, titleName, motto, rank, rankName, day, highlights: [{ why, mon }], stats: [[label, number]], park? }
   *   highlights   the Pokémon the owner chose to show: the partner first, then those on show (a card), or the featured residents (a park)
   *   park         { biome, size: {step,max}, buildings: [id], nursery, lab, decor: {total, top}, mood: {overall,...}, moodLabel } (parks only)
   */
  function visit(view) {
    const v = cleanView(view);
    if (!v) return null;
    if (v.kind === "card") {
      const c = v.counts;
      const t = titleOf(v.title);
      const stats = [["species owned", c.owned], ["species seen", c.seen], [c.parks === 1 ? "park" : "parks", c.parks], [c.residents === 1 ? "resident" : "residents", c.residents]];
      for (const [n, k] of [["shiny species", "shiny"], ["legend trails", "legends"], ["research nodes", "research"], ["staff", "staff"], ["hatched", "hatched"], ["expeditions", "expeditions"], ["achievements", "achievements"]])
        if (c[k]) stats.push([n, c[k]]);
      return {
        kind: "card",
        name: v.name,
        owner: v.name,
        titleName: t ? t.name : "Newcomer",
        motto: v.motto,
        rank: v.rank,
        rankName: E().rankName(v.rank),
        day: v.day,
        total: c.total,
        highlights: (v.partner ? [{ why: "Partner", mon: v.partner }] : []).concat(v.showcase.map((mon) => ({ why: "On show", mon }))),
        stats,
      };
    }
    return {
      kind: "park",
      name: v.name,
      owner: v.owner,
      titleName: "",
      motto: "",
      rank: 0,
      rankName: "",
      day: 0,
      highlights: v.residents.featured.map((mon) => ({ why: "Resident", mon })),
      stats: [["residents", v.residents.count], ["species", v.residents.species]],
      park: { biome: v.biome, size: v.size, buildings: v.buildings, nursery: v.nursery, lab: v.lab, decor: v.decor, mood: v.mood, moodLabel: moodLabel(v.mood.overall) },
    };
  }

  /** Plain words for a view: the lines the text copy and the image use. */
  function summary(view) {
    if (!view) return [];
    const nm = (m) => `${m.nick || S().name(m.dex)}${m.shiny ? " ★" : ""} Lv ${m.lvl}`;
    if (view.kind === "card") {
      const c = view.counts;
      const t = titleOf(view.title);
      const lines = [`${view.name}, ${t ? t.name : "Newcomer"}`];
      if (view.motto) lines.push(`“${view.motto}”`);
      lines.push(`Rank ${view.rank}: ${E().rankName(view.rank)}`);
      lines.push(`${c.owned} of ${c.total} species owned, ${c.seen} seen`);
      lines.push(`${c.parks} park${c.parks === 1 ? "" : "s"}, ${c.residents} resident${c.residents === 1 ? "" : "s"}`);
      const more = [];
      if (c.shiny) more.push(`${c.shiny} shiny species`);
      if (c.legends) more.push(`${c.legends} legend trail${c.legends === 1 ? "" : "s"}`);
      if (c.hatched) more.push(`${c.hatched} hatched`);
      if (c.expeditions) more.push(`${c.expeditions} expeditions`);
      if (more.length) lines.push(more.join(", "));
      if (view.partner) lines.push(`Partner: ${nm(view.partner)}`);
      if (view.showcase.length) lines.push(`Showing: ${view.showcase.map(nm).join(", ")}`);
      return lines;
    }
    const b = B().get(view.biome);
    const lines = [`${view.name}, a ${b ? b.name : view.biome} park of ${view.owner}`];
    lines.push(`Size ${view.size.step}/${view.size.max}, ${view.residents.count} residents of ${view.residents.species} species`);
    lines.push(`Mood: ${moodLabel(view.mood.overall)} (comfort ${view.mood.comfort}, food ${view.mood.food}, safety ${view.mood.safety})`);
    if (view.buildings.length) lines.push(`Buildings: ${view.buildings.map((id) => H().BUILDINGS[id].name).join(", ")}`);
    if (view.decor.total) lines.push(`${view.decor.total} decorations`);
    if (view.residents.featured.length) lines.push(`Residents: ${view.residents.featured.map(nm).join(", ")}`);
    return lines;
  }

  // ---------------- the share code ----------------

  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  function toBase64Url(str) {
    const bytes = encodeURIComponent(str)
      .replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .split("")
      .map((c) => c.charCodeAt(0));
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
      if (i + 2 < bytes.length) out += B64[n & 63];
    }
    return out;
  }
  /** → the text, or null when the characters are not base64url or the bytes are not UTF-8. */
  function fromBase64Url(s) {
    if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
    const bytes = [];
    for (let i = 0; i < s.length; i += 4) {
      const c = [0, 1, 2, 3].map((k) => (i + k < s.length ? B64.indexOf(s[i + k]) : -1));
      const n = (c[0] << 18) | (c[1] << 12) | ((c[2] < 0 ? 0 : c[2]) << 6) | (c[3] < 0 ? 0 : c[3]);
      bytes.push((n >> 16) & 255);
      if (c[2] >= 0) bytes.push((n >> 8) & 255);
      if (c[3] >= 0) bytes.push(n & 255);
    }
    try {
      return decodeURIComponent(bytes.map((b) => "%" + b.toString(16).padStart(2, "0")).join(""));
    } catch (e) {
      return null;
    }
  }
  /** FNV-1a, 32 bits, as 8 hex digits: it catches a mistyped or cut code, nothing more. */
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  }

  /** The share code of a view (null when it is not a valid view). */
  function encode(view) {
    const v = cleanView(view);
    if (!v) return null;
    const json = JSON.stringify(v);
    const code = `${C().PREFIX}-${toBase64Url(json)}-${hash(json)}`;
    return code.length <= L().code ? code : null;
  }

  /** Reads a code a player pasted. → { ok:true, view } or { ok:false, why }. Pure: it changes nothing. */
  function decode(input) {
    const code = typeof input === "string" ? input.replace(/\s+/g, "") : "";
    if (!code) return { ok: false, why: "Paste a code first." };
    if (code.length > L().code) return { ok: false, why: "That text is too long to be a code of this game." };
    if (code.startsWith(C().PREFIX2 + "-")) return decodeSigned(code);
    if (/^PPK\d+-/.test(code) && !code.startsWith(C().PREFIX + "-"))
      return { ok: false, why: "This code was made by a different version of the game." };
    const m = /^PPK1-([A-Za-z0-9_-]+)-([0-9a-f]{8})$/.exec(code);
    if (!m) return { ok: false, why: "This does not look like a Pokémon Park code." };
    const json = fromBase64Url(m[1]);
    if (json == null || hash(json) !== m[2]) return { ok: false, why: "The code looks damaged or cut short. Copy it again." };
    let raw;
    try {
      raw = JSON.parse(json);
    } catch (e) {
      return { ok: false, why: "The code looks damaged or cut short. Copy it again." };
    }
    const view = cleanView(raw);
    if (!view) return { ok: false, why: "This is not a trainer card or a park snapshot of this game." };
    return { ok: true, view };
  }

  // ---------------- signed codes (PPK2) ----------------

  const SG = () => G.Park.Signing;
  const BAD = "The code looks damaged or cut short. Copy it again.";

  /** The SHAPE of a PPK2 code: → { ok, view, signed: { a, k, id, sig, payload } } (NOT trusted until verify()), or { ok: false, why }. Pure and sync. */
  function decodeSigned(code) {
    const m = /^PPK2-([A-Za-z0-9_-]+)-([0-9a-hjkmnp-tv-z]{10})-([A-Za-z0-9_-]{80,100})$/.exec(code);
    if (!m) return { ok: false, why: "This does not look like a Pokémon Park code." };
    const payload = fromBase64Url(m[1]);
    if (payload == null) return { ok: false, why: BAD };
    let raw;
    try {
      raw = JSON.parse(payload);
    } catch (e) {
      return { ok: false, why: BAD };
    }
    if (!isObj(raw) || raw.v !== 2 || !SG().wellFormedKey(raw.a, raw.k) || !SG().fromB64(m[3]) || SG().fromB64(m[3]).length !== SG().SIG_LEN) return { ok: false, why: BAD };
    const view = cleanView(raw.w);
    if (!view) return { ok: false, why: "This is not a trainer card or a park snapshot of this game." };
    return { ok: true, view, signed: { a: raw.a, k: raw.k, id: m[2], sig: m[3], payload } };
  }

  /**
   * Makes a decoded code TRUSTED, or says why not. → { ok: true, signed: false } for an unsigned PPK1 code,
   * { ok: true, signed: true, id } when the signature is good and the id is the hash of the key, { ok: false, why, unavailable? } otherwise.
   */
  async function verify(decoded) {
    if (!decoded || !decoded.ok) return { ok: false, why: (decoded && decoded.why) || BAD };
    if (!decoded.signed) return { ok: true, signed: false };
    const s = decoded.signed;
    if (!SG().available()) return { ok: false, unavailable: true, why: "This browser cannot check signatures, so this signed code is not shown." };
    let id = "";
    try {
      id = await SG().idOf(s.a, s.k);
    } catch (e) {
      return { ok: false, why: BAD };
    }
    if (id !== s.id || !(await SG().verify(s.a, s.k, s.sig, s.payload)))
      return { ok: false, why: "This code was changed after it was made, or its signature does not match. It is not shown." };
    return { ok: true, signed: true, id };
  }

  /** The key pair of the account: the one in the save when it is whole, else a new one (kept in p.trainer.key). → { key, created } */
  async function ensureKey(p) {
    const t = state(p);
    const have = await SG().cleanKey(t.key);
    if (have) {
      t.key = have;
      return { key: have, created: false };
    }
    t.key = await SG().generate();
    return { key: t.key, created: true };
  }

  /** The signed code of a view with a key. → the code, or null when it does not fit the limit */
  async function encodeSigned(view, key) {
    const v = cleanView(view);
    if (!v || !key) return null;
    const payload = JSON.stringify({ v: 2, a: key.a, k: key.k, w: v });
    const sig = await SG().sign(key, payload);
    const code = `${C().PREFIX2}-${toBase64Url(payload)}-${key.id}-${sig}`;
    return code.length <= L().code ? code : null;
  }

  /**
   * Your own SIGNED share code (kind 'card', or 'park' with the park id). The first one makes the key pair (`created`: the caller saves).
   * Where the browser cannot sign it falls back to the unsigned PPK1 code and says so. → { ok, view, code, lines, signed, id?, created? }
   */
  async function shareSigned(p, kind, parkId) {
    const base = share(p, kind, parkId);
    if (!base.ok || !SG().available()) return Object.assign(base, { signed: false });
    try {
      const { key, created } = await ensureKey(p);
      const code = await encodeSigned(base.view, key);
      if (!code) return Object.assign(base, { signed: false });
      return { ok: true, view: base.view, code, lines: base.lines, signed: true, id: key.id, created };
    } catch (e) {
      return Object.assign(base, { signed: false }); // a browser without the algorithms: the older code still works
    }
  }
  /** The trainer id of this account's key ('' before the first signed code). */
  const ownId = (p) => (isObj(p.trainer) && isObj(p.trainer.key) && SG().isId(p.trainer.key.id) ? p.trainer.key.id : "");

  /** Your own share code: kind 'card', or 'park' with the id of the park. → { ok, view, code, lines } */
  function share(p, kind, parkId) {
    const view = kind === "park" ? snapshot(p, parkId) : card(p);
    if (!view) return { ok: false, why: "That park does not exist." };
    const code = encode(view);
    if (!code) return { ok: false, why: "That could not be made into a code." };
    return { ok: true, view, code, lines: summary(view) };
  }

  // ---------------- the Trainer book ----------------

  /** Who an entry is about: an unsigned code by the name it says; a signed one by the trainer id (the name may change, the key does not). */
  const nameKey = (v) => (v.kind === "card" ? `card|${v.name}` : `park|${v.owner}|${v.name}`);
  const idKey = (id, v) => (v.kind === "card" ? `id|${id}|card` : `id|${id}|park|${v.name}`);
  const keysOf = (d) => (d.signed ? [idKey(d.signed.id, d.view)] : [nameKey(d.view)]); // a signed entry is only ever the same as another of its own trainer id (a name proves nothing)

  /**
   * Keeps a pasted code in the book (a newer one of the same trainer or park replaces the older: by trainer id for a signed code, which also
   * replaces an older unsigned code of the same name). A SIGNED code is only kept once verify() said yes: `o.verified` is that answer.
   * → { ok, why?, view, replaced, signed }
   */
  function keep(p, input, o = {}) {
    const r = decode(input);
    if (!r.ok) return r;
    if (r.signed && !o.verified) return { ok: false, why: "Check the signature first." };
    const t = state(p);
    const code = r.signed ? String(input).replace(/\s+/g, "") : encode(r.view);
    const mine = new Set(r.signed ? [idKey(r.signed.id, r.view), nameKey(r.view)] : [nameKey(r.view)]);
    let replaced = false;
    t.book = t.book.filter((e) => {
      const d = decode(e.code);
      const same = d.ok && keysOf(d).some((k) => mine.has(k));
      if (same) replaced = true;
      return !same;
    });
    t.book.unshift(r.signed ? { code, day: int(p.day, 0, 1e7), sid: r.signed.id } : { code, day: int(p.day, 0, 1e7) });
    t.book = t.book.slice(0, L().book);
    return { ok: true, view: r.view, replaced, signed: !!r.signed };
  }
  /** Takes the entry at `index` out of the book. */
  function forget(p, index) {
    const t = state(p);
    if (!Number.isInteger(+index) || +index < 0 || +index >= t.book.length) return { ok: false, why: "That entry is not in the book." };
    t.book.splice(+index, 1);
    return { ok: true };
  }
  /** The book with every code read again: [ { index, day, view, code, sid } ] (sid: the trainer id of a signed code, '' for an unsigned one; it is checked when the entry is visited). */
  function book(p) {
    return state(p)
      .book.map((e, index) => {
        const d = decode(e.code);
        return { index, day: e.day, view: d.view, code: e.code, sid: d.signed ? d.signed.id : "" };
      })
      .filter((e) => e.view);
  }

  // ---------------- repair and merge ----------------

  function cleanBook(list) {
    const out = [];
    const keys = new Set();
    for (const e of Array.isArray(list) ? list : []) {
      if (!isObj(e)) continue;
      const d = decode(e.code);
      if (!d.ok) continue;
      const ks = keysOf(d);
      if (ks.some((k) => keys.has(k))) continue;
      ks.forEach((k) => keys.add(k));
      out.push(d.signed ? { code: String(e.code).replace(/\s+/g, ""), day: int(e.day, 0, 1e7), sid: d.signed.id } : { code: encode(d.view), day: int(e.day, 0, 1e7) });
      if (out.length >= L().book) break;
    }
    return out;
  }

  /** Repairs p.trainer in place: texts cleaned, an unearned title back to "newcomer", a showcase of Pokémon that live in a park, a book of valid codes. */
  function clean(p) {
    const t = isObj(p.trainer) ? p.trainer : {};
    const ids = (Array.isArray(t.showcase) ? t.showcase : []).map(Number);
    const showcase = ids.filter((id, i) => ids.indexOf(id) === i && p.residents.some((r) => r.id === id)).slice(0, L().showcase);
    p.trainer = {
      v: C().VERSION,
      name: text(t.name, L().name),
      motto: text(t.motto, L().motto),
      title: titleOf(t.title) ? t.title : "newcomer",
      showcase,
      book: cleanBook(t.book),
      key: SG().shapeOfKey(t.key), // the account's signing key pair (signing.js), or null; its id is checked when it is used
    };
    if (p.trainer.title !== "newcomer" && !earned(p, p.trainer.title)) p.trainer.title = "newcomer";
    return p.trainer;
  }

  /** Folds the copy that LOST a merge into the winner: the winner's profile stays (a blank name or motto takes the other's) and the books are joined. */
  function mergeInto(win, lose) {
    if (!isObj(lose.trainer)) return;
    const w = state(win);
    const l = lose.trainer;
    if (!w.name) w.name = text(l.name, L().name);
    if (!w.motto) w.motto = text(l.motto, L().motto);
    w.book = cleanBook([...w.book, ...(Array.isArray(l.book) ? l.book : [])]);
    if (!SG().shapeOfKey(w.key)) w.key = SG().shapeOfKey(l.key); // the winner keeps its key; a winner with none takes the other's (one trainer id for the account)
  }

  return {
    facts,
    titles,
    earned,
    blank,
    get,
    nameOf,
    setProfile,
    toggleShowcase,
    card,
    snapshot,
    cleanView,
    summary,
    visit,
    moodLabel,
    encode,
    decode,
    verify,
    ensureKey,
    encodeSigned,
    shareSigned,
    ownId,
    share,
    keep,
    forget,
    book,
    clean,
    mergeInto,
    text,
    codec: { toBase64Url, fromBase64Url, hash },
  };
})();
