/* ============ park.js — Pokemon Park: parks, residents, tick, save ============
 * The park game lives in ONE namespaced section of the PokéSurvivor save: G.DB.save.park.
 * It is plain JSON, so the existing local/cloud save layer carries it unchanged
 * (G.DB.commit(), merge across devices, sanitize on load). Shape (version 18):
 *
 *   { v, rev, started, tickAt, coins, rp, rep, berries, balls, nextId, nextParkId, sel,
 *     balls: { poke, great, ultra, master },   // Poké Ball tiers (balls.js); before version 5 it was one number
 *     ko: { dex: n },             // knock outs per species: they pay less each time (catch-config.js KO)
 *     items: { itemId: n },       // evolution items (ids of G.ITEMS_NEEDED)
 *     ach: { achievementId: 1 },  // achievements of the whole park (the rest belong to a resident)
 *     evos: { dex: 1 },           // species already evolved into once (the first-time reward is paid once)
 *     parks: [ { id, biome, name, unlocked, seed, size, habitats, buildings, upkeep:{short},
 *                size: 0..7,         // expansion steps bought (size-config.js): the map, space, slots and upkeep grow with it
 *                decor: [ { id, kind, x, y, rot, variant, placedAt } ],  // objects placed in the edit mode (decor.js)
 *                removedBase: [ 'b<hash>' ], dseq,        // seeded props taken away (stable ids), next object id
 *                nursery: 0..3,           // the Nursery's level (0 = none built): its eggs are in `eggs` (nursery.js)
 *                lab: 0..3,               // the Research Lab's level (0 = none built): the tree it opens is `research` below (research.js)
 *                board: { day, gen, slots: [ { tpl, seed, params, base, rk, done? } ], rerolls: { day, n }, done, cnt, last } } ],   // the visitor board (requests.js): only once the Welcome Center stands
 *     partner: residentId | null,   // the favourite partner (partner.js): one resident of a park, account-wide
 *     settings: { moments: bool },  // the account switch "Dialogue moments" (default on)
 *     residents: [ { id, park, dex, nick, lvl, xp, friend, stamina, happy, pers, role, skill, job, from, at,
 *                    gender, fate,          // 'male'|'female' and 'a'|'b': decided once from the seed, never change
 *                    ach, cnt, learned,     // achievements it earned, its counters (steps, moves used...), lessons
 *                    trait, parent,         // its ONE inherited trait ('' = none, traits.js) and { until, n }: the day it can parent again, eggs parented
 *                    bond, mem, memories,   // the bond tiers whose moment it had: { seen: bits 1,2,4 }; the ids of its last 6 lines; [ { tier, day } ] (partner.js)
 *                    hist } ],              // [ { at, k:'evolve'|'bond'|'lesson'|'rescue'|'hatch'|'tier', from, to, lvl, park, m, t } ]
 *     pending: [ { id, dex, lvl, seed, from, park, b? } ],   // won (or hatched: b = the newborn's personality, trait, parents) but not housed yet: never lost
 *     eggs: [ { id, park, seed, dex, pa, pb, pers, trait, need, prog, warm, turn, at, day, from } ],   // eggs of the Nurseries (nursery.js)
 *     day: n,                     // park days elapsed (every tick day): the parents' cooldown is measured in it
 *     box: [ resident record + { storedAt } ],  // the Storage (storage.js): frozen Pokémon that live in no park; `park` = where it last lived
 *     boxBuys: n,                 // Storage expansions bought with coins (Economy.STORAGE)
 *     supplies: { medicine, bait, tools },   // crafted supplies (bag.js, bag-config.js); the free field kit of a trip is separate
 *     mats: { herbs, ore, wood },            // materials gathered on expeditions (they are stocked, not sold on the spot)
 *     team: [residentId x3], expedition: null | { v, seed, park, region, weather, team, run, enc, ... see expedition.js },
 *     seen: { dex: 1 }, caught: { dex: 1 }, clues: { dex: n }, flags, stats: { ... },
 *     released: [ { dex, name, at, parkId } ],   // the farewell log of conservation releases (newest last, at most 50)
 *     conserve: { day, rp, species: { dex: n } }, // release research paid today (local date) and releases per species
 *     research: { bought: { nodeId: parkDay }, spent },   // the research tree, shared by every park (research.js): permanent small bonuses
 *     reqs: { day, rep },           // the reputation the visitor requests paid on a local day (their daily cap, requests-config.js)
 *     legends: { trails: { <trail id>: { stage, started, day, base, clues, obj, tryDay, wait, done } }, done },   // the legend trails (legends.js): a guardian is a resident with `legend: true`
 *                yard: { day, ids: [residentId] },   // the Training Yard's sessions of the local day (facilities.js): only while the building stands
 *     trainer: { v, name, motto, title, showcase: [residentId], book: [ { code, day } ] },   // the trainer card (trainer.js): cosmetic and account-wide; the book keeps share codes of other trainers
 *     staff: { hired: { <id>: parkDay } },   // specialist staff (staff.js): account-wide, permanent
 *     seasons: { v, catchup: { dex: n }, spotlight: { id, base, prog, claimed } },   // calendar migrations and conservation spotlights (seasons.js)
 *     shiny: { v, meter, since, found, day: { d, pts }, last },   // the Shiny Sign (shiny.js): earned progress that raises the shiny rate
 *     dex: { dex: { seen, own, where, caught, evolved, hatched, bond, ms, shiny, shinyAt, shinySrc } } }  // the Pokédex records of every seen species (dex.js)
 *
 * Shared by every park: coins, rp, rep, berries, balls, team, expedition and statistics. Each
 * park owns its biome, habitats, buildings, upkeep state and map seed; each resident belongs to
 * exactly one park (`park`) and can be moved. Version 1 (a single Meadow park) is wrapped into
 * parks[0] by sanitize(), losing nothing. Version 2 -> 3 adds the evolution fields (level progress, traits,
 * items, achievements); version 3 -> 4 replaces the five-node expedition record by the real-time one (expedition.js turns an
 * old one in progress into a safe return); version 4 -> 5 turns the single `balls` number into the per-tier
 * inventory (the old count becomes Poké Balls) and adds the knock out counters; version 5 -> 6 adds the released log, the
 * conservation counters and stats.released (releasing a resident, section 4.3); version 6 -> 7 adds the Pokédex records `dex`
 * (first times, counters, best bond, milestones paid: section 9.4; what was already done is credited without a payout); version 7 -> 8 adds the edit mode's per-park `decor`, `removedBase` and `dseq` (an older park has none: it looks the same until the player edits); version 9 -> 10 adds each park's `size` (the expansion step: an older park is step 0, exactly the park it was); version 12 -> 13 adds the eggs: `eggs: []`, `day`, each park's `nursery` level, each resident's `trait` / `parent`, the hatched counters (stats.hatched, dex.hatched) and the newborn's `from: 'hatched'` (an older save has no eggs and no trait: nothing changes for it). version 14 -> 15 adds the visitor requests: each park's `board` (made on the next look once its Welcome Center stands; an older park has none), `reqs` and `stats.requests`. version 13 -> 14 adds the shiny encounters: the Shiny Sign `shiny`, the Pokédex shiny records, an egg's `shiny` flag and the expedition trail's version 3 (an older save has none: nothing changes for it). version 15 -> 16 adds the research tree: `research` and each park's `lab` level (an older save has none: nothing changes for it, and its revision goes up once). version 16 -> 17 adds the legend trails: `legends` (an older save has none: nothing changes for it, and its revision goes up once). version 17 -> 18 adds the favourite partner and the dialogue moments: `partner`, `settings.moments` and each resident's `bond` / `mem` / `memories` (an older save has none: the tiers its residents already reached are marked as seen, silently, so no moment replays; nothing else changes for it). version 18 -> 19 adds specialist staff and seasons: `staff` and `seasons` (an older save has none: nothing changes for it, and its revision goes up once). version 20 -> 21 adds the four last buildings (Training Yard, Workshop, Conservation Office, Trade Station): a park's `yard` (the day's practice sessions), their four map plots (a decoration that stood where a new plot is reserved is taken away and refunded at the price of a removal, once) and a board of five requests where a Trade Station stands (an older save has none of them: nothing else changes for it). version 19 -> 20 adds the trainer card: `trainer` (the profile, the showcase and the Trainer book; an older save has a blank one: nothing changes for it). An older save loads unchanged and its revision goes up once, so the upgraded copy wins a merge.
 *
 * Rules are pure functions of this object. Randomness is seeded (rand below) and the
 * seed is stored with whatever it decides, so reloading the page can never re-roll an outcome.
 * The save is client-authoritative and only sanitized on load: fine for a single-player
 * game with no shared economy (design doc, section 12.2).
 */
G.Park = G.Park || {};
Object.assign(
  G.Park,
  (() => {
    const S = () => G.Park.Species;
    const E = () => G.Park.Economy;
    const H = () => G.Park.Habitats;
    const Bi = () => G.Park.Biomes;
    const Rs_ = () => G.Park.Research;
    const SZ = () => G.Park.SizeConfig;
    const D = () => G.Park.Dex;
    let sanitizeFrom = 99; // the version of the save being repaired (set by sanitize): only a repair of an older save pays back what the new plots covered
    const VERSION = 24; // 24: the account's signing key pair for signed trainer codes (p.trainer.key: signing.js, trainer.js); 23: the Training Yard's levels (a park's `yardLv`), role mastery (a read of the practice counters), the rare-lead expeditions and the prestige projects (p.projects); 22: the park goals and the calendar events (p.goals: goals.js, goals-config.js; the web clock: clock.js); 21: the Training Yard's sessions (a park's `yard`: facilities.js) and the four last buildings' plots on the map; 20: the trainer card, the park snapshot and the Trainer book (p.trainer: trainer.js);  19: specialist staff, seasons and conservation spotlights (p.staff, p.seasons: staff.js, seasons.js);  18: the favourite partner, the bond tiers and the dialogue moments (p.partner, p.settings, a resident's bond / mem / memories: partner.js, talk.js);  17: the legend trails and the guardians (p.legends, a resident's `legend` flag: legends.js);  16: the Research Lab and the research tree (p.research, each park's `lab`: research.js);  15: visitor requests (each park's `board`, p.reqs, stats.requests: requests.js);  14: shiny encounters (the Shiny Sign `shiny`, the Pokédex shiny records, an egg's `shiny`, the expedition trail's version 3); 13: eggs, the Nursery and inherited traits (nursery.js); 11: the expedition record keeps the trip's wild Pokémon (`wild`, see wild.js); 12: that record is version 2 (the walk spreads the species, wild.js)
    const EC = () => G.Park.EvoConfig;
    const MAX_STAMINA = 10,
      MAX_RESIDENTS = 60,
      MAX_PENDING = 10,
      SHINY_PENDING = 3, // extra places of the waiting list that only a shiny can take (a shiny is never turned away or released)
      TICK_MS = 30000,
      MAX_CATCHUP = 20; // park days applied after being away (20 x 30 s = 10 minutes; it was 6, 3 minutes): offline time only pauses the rest
    const MOVE_STAMINA = 2, // moving a resident costs stamina...
      MOVE_COINS = 8; // ...or, when it is too tired to walk, coins
    const OVERFLOW_TOLERANCE = 8; // size units above capacity that sanitize leaves alone (older crowded saves)
    const NAME_MAX = 20;
    const NICK_MAX = 16; // characters of a resident's nickname
    const LEGACY_SEED = 7; // the map seed of the one Meadow park before there were several
    const ID_RE = /^p\d{1,3}$/;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const num = (v, d = 0, max = 1e9) =>
      Number.isFinite(+v) ? clamp(+v, 0, max) : d;

    /**
     * Seeded random number in [0,1): the same (seed, stream, index) always gives the same value.
     * `stream` names what is being decided (a node, a battle turn...), `index` the n-th roll in it.
     */
    const rand = (seed, stream, index = 0) =>
      G.U.hash(stream | 0, index | 0, seed | 0);
    /** The hidden per-individual traits evolution can ask for, fixed forever by (seed, id). */
    const traitsOf = (seed, id) => ({
      gender: rand(seed, 510, id) < 0.5 ? "male" : "female",
      fate: rand(seed, 511, id) < 0.5 ? "a" : "b", // Wurmple's hidden roll
    });
    const randInt = (seed, stream, index, n) =>
      Math.floor(rand(seed, stream, index) * n);
    const newSeed = () => Math.floor(Math.random() * 2147483646) + 1;

    // ---------------- parks ----------------

    /** A player-editable name: letters, digits, spaces and a few marks only; falls back to `fallback`. */
    function cleanName(v, fallback) {
      const s =
        typeof v === "string"
          ? v
              .normalize("NFKC")
              .replace(/<[^>]*>/g, "") // a pasted tag is dropped whole, not left as stray letters
              .replace(/[^\p{L}\p{N} '\-.]/gu, "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, NAME_MAX)
          : "";
      return s || fallback;
    }
    const defaultName = (biomeId) => `${Bi().get(biomeId).name} Park`;

    // ---------------- nicknames (design doc 4.2) ----------------

    /**
     * A nickname as it is stored and shown: letters of any script, digits, single spaces and the marks ' - . ! ? only, at most
     * NICK_MAX characters, with at least one letter or digit ('' when nothing is left). Emoji, control and bidi characters, symbols
     * and a pasted tag (<b>...</b>, dropped whole) are removed, runs of white space become one space and a pile of combining marks is
     * cut to two per letter. Pure; the screens still HTML-escape whatever they show.
     */
    function cleanNick(v) {
      if (typeof v !== "string") return "";
      let s = v
        .normalize("NFKC")
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .replace(/[^\p{L}\p{M}\p{N} '\-.!?]/gu, "")
        .replace(/^[\p{M} ]+/u, "")
        .replace(/(\p{M}{2})\p{M}+/gu, "$1")
        .replace(/ {2,}/g, " ");
      s = Array.from(s.trim()).slice(0, NICK_MAX).join("").trim();
      return /[\p{L}\p{N}]/u.test(s) ? s : "";
    }

    /**
     * Gives a resident a nickname. The first time a Pokémon is named, its history gets a "Named X" line.
     * → { ok, nick, why?, first?, same? } (a rejected text changes nothing)
     */
    function setNick(p, id, text) {
      const r = find(p, id);
      if (!r) return { ok: false, nick: "", why: "Unknown Pokémon." };
      const raw = typeof text === "string" ? text : "";
      const nick = cleanNick(raw);
      if (!nick)
        return {
          ok: false,
          nick: "",
          why: raw.trim()
            ? `A nickname needs at least one letter or number (${NICK_MAX} characters at most).`
            : "Type a nickname first, or use Clear to remove it.",
        };
      if (nick === r.nick) return { ok: true, nick, same: true };
      const first = !r.nick && !r.hist.some((h) => h.k === "name");
      r.nick = nick;
      if (first) r.hist = r.hist.concat({ at: Date.now(), k: "name", from: 0, to: 0, lvl: r.lvl, park: r.park, n: nick }).slice(-24);
      return { ok: true, nick, first };
    }

    /** Takes the nickname away (its species name shows again). → { ok, why? } */
    function clearNick(p, id) {
      const r = find(p, id);
      if (!r) return { ok: false, why: "Unknown Pokémon." };
      if (!r.nick) return { ok: false, why: `${S().name(r.dex)} has no nickname.` };
      r.nick = "";
      return { ok: true };
    }

    /** A new park in a biome. `id` is assigned by the caller (unique inside the save). */
    function makePark(biomeId, o = {}) {
      return {
        id: o.id,
        biome: biomeId,
        name: cleanName(o.name, defaultName(biomeId)),
        unlocked: o.unlocked || Date.now(),
        seed: o.seed || newSeed(),
        size: 0, // expansion steps bought (size-config.js)
        nursery: 0, // the Nursery's level once built (nursery.js)
        lab: 0, // the Research Lab's level once built (research.js)
        habitats: { [biomeId]: H().initState() },
        buildings: [],
        upkeep: { short: 0 },
        decor: [], // edit mode (decor.js): objects the player placed...
        removedBase: [], // ...seeded props the player took away...
        dseq: 1, // ...and the next object id
      };
    }
    const parkOf = (p, id) => p.parks.find((x) => x.id === id) || null;
    /** The park the player is looking at (falls back to the first one). */
    const currentPark = (p) => parkOf(p, p.sel) || p.parks[0];
    const residentsIn = (p, id) => p.residents.filter((r) => r.park === id);
    const nextParkId = (p) => {
      const id = "p" + p.nextParkId++;
      return id;
    };

    // ---------------- creation ----------------

    /** Builds a resident record. `seed` makes level/personality reproducible. `opts.park` is its park id. */
    function makeResident(p, dex, opts = {}) {
      const sp = S().get(dex),
        seed = opts.seed || 1;
      const id = p.nextId++;
      return {
        id,
        park: opts.park || p.parks[0].id,
        dex,
        nick: "",
        lvl: opts.lvl || 3 + randInt(seed, 500, dex, 4),
        xp: 0,
        friend: opts.friend != null ? opts.friend : 20,
        stamina: MAX_STAMINA,
        happy: 60,
        pers:
          opts.pers ||
          S().PERSONALITIES[randInt(seed, 501, dex, S().PERSONALITIES.length)],
        role: sp.roles[0],
        skill: sp.skill,
        job: null,
        from: opts.from || "start",
        at: Date.now(),
        ...traitsOf(seed, id),
        trait: opts.trait || "", // the ONE inherited trait (traits.js), only a hatched Pokémon has one
        ach: {},
        cnt: {},
        learned: [],
        // A companion invited from the Survivor collection starts with its history line (js/link/link-park.js).
        hist:
          opts.from === "survivor"
            ? [{ at: Date.now(), k: "invite", from: 0, to: 0, lvl: opts.lvl || 1, ...(opts.park ? { park: opts.park } : {}) }]
            : [],
        // The shiny flag (shared shinies, js/link/link.js): cosmetic only, set for a companion whose species is shiny in
        // Survivor; the hook for the shiny encounters of a later job. Present only when true.
        ...(opts.shiny ? { shiny: true } : {}),
        // A guardian of a legend trail (legends.js): it stays by its own choice, rests in Storage but is never released, never evolves or breeds.
        ...(opts.legend ? { legend: true } : {}),
      };
    }

    /** A brand new game around the chosen starter (design doc 10.2: a damaged Meadow and a partner). */
    function create(starterDex, pers) {
      const p = Object.assign(
        {
          v: VERSION,
          rev: 0,
          started: true,
          tickAt: Date.now(),
          nextId: 1,
          nextParkId: 2,
          sel: "p1",
          parks: [makePark("meadow", { id: "p1", seed: LEGACY_SEED })],
          items: {},
          ach: {},
          evos: {},
          residents: [],
          pending: [],
          eggs: [],
          day: 0,
          box: [],
          boxBuys: 0,
          supplies: G.Park.Bag.cleanSupplies(null),
          mats: G.Park.Bag.cleanMats(null),
          team: [],
          expedition: null,
          ko: {},
          seen: {},
          caught: {},
          clues: {},
          flags: {},
          released: [],
          conserve: { day: "", rp: 0, species: {} },
          dex: {},
          shiny: G.Park.Shiny.blank(),
          stats: {
            expeditions: 0,
            catches: 0,
            battles: 0,
            evolutions: 0,
            released: 0,
            hatched: 0,
            requests: 0,
          },
          reqs: { day: 0, rep: 0 },
          research: G.Park.Research.blank(),
          legends: G.Park.Legends.blank(),
          trainer: G.Park.Trainer.blank(),
          partner: null,
          settings: { moments: true },
        },
        E().START,
      );
      p.balls = G.Park.Balls.fresh(E().START.balls);
      p.parks[0].buildings.push("welcome"); // design 10.2: the player inherits a small sanctuary with a basic Welcome Center (one land slot)
      if (G.Park.Staff) G.Park.Staff.clean(p); // a new game already holds what sanitize would add (staff, seasons)
      if (G.Park.Seasons) G.Park.Seasons.clean(p);
      if (G.Park.Goals) G.Park.Goals.clean(p);
      if (G.Park.Projects) G.Park.Projects.clean(p);
      const starter = makeResident(p, starterDex, {
        from: "starter",
        lvl: 5,
        friend: 40,
        pers,
      });
      p.residents.push(starter);
      // The meadow already shelters a few species (design doc, Appendix B roster).
      for (const dex of [19, 183, 25, 50, 52, 16, 66])
        p.residents.push(makeResident(p, dex, { seed: dex }));
      const now = Date.now();
      for (const r of p.residents) D().caught(p, r.dex, now, G.Park.DexConfig.WHERE_PARK);
      D().credit(p); // the first roster is no Pokédex achievement: its steps start as done, with no payout
      G.Park.Partner.markAll(p); // nor a bond moment: the starter's first friendship is no news
      H().setDuty(p, starter.id, true);
      return p;
    }

    // ---------------- save / load ----------------

    /**
     * Version 1 had one Meadow park (`habitats.meadow`, residents with job 'meadow'). Wraps it into
     * parks[0] in place, keeping every resident, job, balance and an expedition in progress.
     * The revision goes up so the migrated copy wins a merge against an older device's copy.
     */
    function migrate(p) {
      if (Array.isArray(p.parks)) {
        if (num(p.v, 1) < VERSION) p.rev = num(p.rev) + 1; // 2 -> 3: evolution fields, 3 -> 4: the real-time expedition record, 4 -> 5: ball tiers, 5 -> 6: released log and conservation counters, 10 -> 11: the expedition's `wild` trail, 11 -> 12: its record version 2 (all filled in by sanitize; an older trip simply has none, or keeps its version-1 trail as it was)
        return;
      }
      const m = (p.habitats && p.habitats.meadow) || {};
      const residents = Array.isArray(p.residents) ? p.residents : [];
      const first = residents.reduce(
        (t, r) => Math.min(t, num(r && r.at, t, 4e12)),
        num(p.tickAt, Date.now(), 4e12),
      );
      const pk = makePark("meadow", {
        id: "p1",
        seed: LEGACY_SEED,
        unlocked: first,
      });
      pk.habitats.meadow = { clean: m.clean, fence: m.fence };
      p.parks = [pk];
      p.sel = "p1";
      p.nextParkId = 2;
      p.pending = [];
      for (const r of residents) if (r && typeof r === "object") r.park = "p1";
      if (p.expedition && typeof p.expedition === "object")
        p.expedition.park = "p1";
      delete p.habitats;
      p.rev = num(p.rev) + 1;
    }

    /** Cleans one resident record in place (numbers clamped, role/skill from the species). */
    function cleanResident(r) {
      const sp = S().get(r.dex);
      r.nick = cleanNick(r.nick);
      r.lvl = Math.floor(clamp(num(r.lvl, 3), 1, 100));
      r.friend = Math.floor(clamp(num(r.friend, 20), 0, 100));
      r.stamina =
        Math.round(clamp(num(r.stamina, MAX_STAMINA), 0, MAX_STAMINA) * 10) /
        10;
      r.happy = Math.floor(clamp(num(r.happy, 60), 0, 100));
      if (!S().PERSONALITIES.includes(r.pers)) r.pers = "Calm";
      // Role and skill always come from the species definition (data-driven), not from the save.
      r.role = sp.roles.includes(r.role) ? r.role : sp.roles[0];
      r.skill = sp.skill;
      r.from = ["starter", "start", "expedition", "hatched", "survivor", "legend"].includes(r.from)
        ? r.from
        : "start";
      // Only the guardian of a trail can be a guardian (legends.js); any other `legend` flag is dropped.
      if (G.Park.Legends && G.Park.Legends.isGuardian(r.dex) && (r.legend || r.from === "legend")) {
        r.legend = true;
        r.from = "legend";
      } else {
        delete r.legend;
        if (r.from === "legend") r.from = "start";
      }
      // The shiny flag survives a repair. A species with no shiny sheets can only carry it after evolving out of one that had them
      // (`shinyKept`: the flag stays and the new form is drawn normal until a later form has sheets); anywhere else it is dropped.
      if (r.shiny && (G.Park.Shiny.hasSheets(r.dex) || r.shinyKept)) r.shiny = true;
      else delete r.shiny;
      if (r.shiny && !G.Park.Shiny.hasSheets(r.dex)) r.shinyKept = true;
      else delete r.shinyKept;
      r.at = num(r.at, Date.now(), 4e12);
      r.trait = G.Park.Traits.valid(r.trait) ? r.trait : "";
      const par = G.Park.Nursery.cleanParent(r.parent);
      if (par) r.parent = par;
      else delete r.parent;
      cleanEvolution(r);
      G.Park.Partner.cleanRes(r); // the bond tiers seen, the memory of its lines, its memories (version 18)
    }

    /** A plain { key: value } map with only the keys `ok` accepts, values from `val`. */
    function cleanMap(src, ok, val) {
      const out = {};
      if (src && typeof src === "object" && !Array.isArray(src))
        for (const k of Object.keys(src).slice(0, 200))
          if (ok(k) && val(src[k]) != null) out[k] = val(src[k]);
      return out;
    }
    const isAch = (k) => !!(G.ACHIEVEMENT_DEFS && G.ACHIEVEMENT_DEFS[k]);
    const cleanAch = (src) => cleanMap(src, isAch, () => 1);
    const cleanItems = (src) =>
      cleanMap(
        src,
        (k) => !!(G.ITEMS_NEEDED && G.ITEMS_NEEDED[k]),
        (v) => (num(v) >= 1 ? Math.min(99, Math.floor(num(v))) : null),
      );

    /** The evolution fields of one resident: progress, traits (missing ones are derived from its id), counters, history. */
    function cleanEvolution(r) {
      const ec = EC();
      r.xp =
        r.lvl >= ec.MAX_LEVEL
          ? 0
          : Math.min(Math.floor(num(r.xp, 0, 1e6)), ec.xpToNext(r.lvl) - 1);
      const t = traitsOf(1, r.id); // saves from before evolution: stable, since it only depends on the id
      if (!["male", "female"].includes(r.gender)) r.gender = t.gender;
      if (!["a", "b"].includes(r.fate)) r.fate = t.fate;
      r.ach = cleanAch(r.ach);
      r.cnt = cleanMap(
        r.cnt,
        (k) => /^[a-z_]{1,12}(:[a-z_]{1,24})?$/.test(k),
        (v) => (num(v) > 0 ? Math.floor(num(v, 0, 1e6)) : null),
      );
      r.learned = (Array.isArray(r.learned) ? r.learned : [])
        .filter((m, i, a) => ec.LESSONS[m] && a.indexOf(m) === i)
        .slice(0, ec.LESSON_LIMIT);
      r.hist = (Array.isArray(r.hist) ? r.hist : [])
        .filter(
          (h) =>
            h &&
            typeof h === "object" &&
            ["evolve", "bond", "lesson", "rescue", "hatch", "invite", "name", "tier"].includes(h.k),
        )
        .slice(-24)
        .map((h) => {
          const e = {
            at: num(h.at, 0, 4e12),
            k: h.k,
            from: S().has(+h.from) ? +h.from : 0,
            to: S().has(+h.to) ? +h.to : 0,
            lvl: Math.floor(clamp(num(h.lvl, 1), 1, 100)),
          };
          if (ID_RE.test(h.park)) e.park = h.park;
          if (ec.LESSONS[h.m]) e.m = h.m;
          if (h.k === "name") e.n = cleanNick(h.n); // "Named Bolt": the nickname it was first given
          if (h.k === "tier") e.t = Math.floor(clamp(num(h.t, 1), 1, 3)); // "Became friends with the player": the bond tier it reached
          return e;
        });
    }

    /** The released log and the conservation counters (version 6): species known, names cleaned, caps applied. */
    function cleanRelease(p) {
      const log = Array.isArray(p.released) ? p.released : [];
      p.released = log
        .filter((e) => e && typeof e === "object" && S().has(+e.dex))
        .slice(-E().RELEASE.logMax)
        .map((e) => ({
          dex: +e.dex,
          name:
            e.name === S().name(+e.dex)
              ? e.name
              : cleanNick(e.name) || S().name(+e.dex), // a species name (Nidoran♀...) is kept as is; a nickname is cleaned like a nickname
          at: num(e.at, 0, 4e12),
          parkId: ID_RE.test(e.parkId) ? e.parkId : "",
        }));
      const c = p.conserve && typeof p.conserve === "object" ? p.conserve : {};
      p.conserve = {
        day: /^\d{4}-\d{2}-\d{2}$/.test(c.day) ? c.day : "",
        rp: num(c.rp, 0, 1e4),
        species: cleanMap(
          c.species,
          (k) => S().has(+k),
          (v) => (num(v) >= 1 ? Math.min(999, Math.floor(num(v))) : null),
        ),
      };
    }

    /** Cleans the parks list in place: known open biomes, one park per biome, unique ids, a maximum. */
    function cleanParks(p) {
      const src = Array.isArray(p.parks)
        ? p.parks.filter((x) => x && typeof x === "object")
        : [];
      const ids = new Set(),
        biomes = new Set(),
        out = [];
      let maxN = 1;
      for (const raw of src) {
        if (out.length >= E().MAX_PARKS) break;
        // Unknown, closed or repeated biome: take the first open biome that is still free.
        let biome =
          Bi().isOpen(raw.biome) && !biomes.has(raw.biome) ? raw.biome : null;
        if (!biome) {
          const free = Bi()
            .open()
            .find((b) => !biomes.has(b.id));
          if (!free) continue;
          biome = free.id;
        }
        let id = ID_RE.test(raw.id) && !ids.has(raw.id) ? raw.id : null;
        if (!id) {
          let n = 1;
          while (ids.has("p" + n)) n++;
          id = "p" + n;
        }
        ids.add(id);
        biomes.add(biome);
        maxN = Math.max(maxN, +id.slice(1));
        out.push(cleanPark(raw, id, biome, p));
      }
      if (!out.length) {
        out.push(makePark("meadow", { id: "p1", seed: LEGACY_SEED }));
        maxN = Math.max(maxN, 1);
      }
      p.parks = out;
      p.nextParkId = Math.max(Math.floor(num(p.nextParkId, 2, 1e4)), maxN + 1);
    }

    /**
     * Version 21 reserved a map plot for each of the last four buildings. An object the player had placed on tiles of those plots can no
     * longer stand there, so the repair took it away (decor.js clean): it is paid back once, at the price of a removal (REFUND.placed), and only
     * when the save is older than version 21. Pure money back: the object is not restored.
     */
    function refundCoveredByPlots(p, raw, pk) {
      if (sanitizeFrom >= 21 || !G.Park.Map || !Array.isArray(raw.decor)) return;
      const D = G.Park.Decor;
      const scene = G.Park.Map.build(pk.biome, pk.seed, pk.size);
      const lastPlots = scene.plots.slice(5).filter(Boolean);
      if (!lastPlots.length) return;
      const covered = new Set(lastPlots.flatMap((pl) => pl.tiles.map(([x, y]) => x + "," + y)));
      const kept = new Set(pk.decor.map((d) => d.id));
      const paid = { coins: 0, rp: 0 };
      for (const d of raw.decor.slice(0, G.Park.DecorConfig.MAX_OBJECTS * 2)) {
        if (!d || typeof d !== "object" || typeof d.id !== "string" || !/^d\d{1,6}$/.test(d.id) || kept.has(d.id)) continue;
        const it = D.item(d.kind);
        if (!it || !it.biomes.includes(pk.biome)) continue;
        const rot = Math.max(0, Math.min(3, Math.floor(+d.rot) || 0));
        const tiles = D.tilesOf(it, Math.floor(+d.x), Math.floor(+d.y), rot);
        if (!tiles.some(([x, y]) => covered.has(x + "," + y))) continue;
        for (const k of ["coins", "rp"]) paid[k] += Math.floor((it.price[k] || 0) * G.Park.DecorConfig.REFUND.placed + 1e-9);
      }
      if (paid.coins) E().add(p, "coins", paid.coins);
      if (paid.rp) E().add(p, "rp", paid.rp);
    }

    /** One park, repaired: land is never over-used, habitats and buildings must exist in the data. */
    function cleanPark(raw, id, biome, p) {
      const bio = Bi().get(biome);
      const h =
        (raw.habitats && typeof raw.habitats === "object" ? raw.habitats : {})[
          biome
        ] || {};
      const pk = {
        id,
        biome,
        name: cleanName(raw.name, defaultName(biome)),
        unlocked: num(raw.unlocked, Date.now(), 4e12),
        seed: Math.floor(num(raw.seed, 0, 2147483646)) || newSeed(),
        size: SZ().at(biome, raw.size).step, // a missing, unknown or over-maximum step is cleaned (a version 9 park is step 0)
        habitats: {
          [biome]: {
            clean: clamp(num(h.clean, 35), 0, 100),
            fence: h.fence ? 1 : 0,
          },
        },
        buildings: [],
        nursery: 0,
        lab: 0,
        upkeep: {
          short: Math.floor(num(raw.upkeep && raw.upkeep.short, 0, 10)),
        },
        decor: [],
        removedBase: [],
        dseq: 1,
      };
      if (raw.board && typeof raw.board === "object") pk.board = raw.board; // repaired at the end of sanitize (requests.js clean)
      if (raw.yardLv != null) pk.yardLv = raw.yardLv; // the Training Yard's level: repaired with it (facilities.js clean)
      if (raw.yard && typeof raw.yard === "object") pk.yard = raw.yard; // repaired at the end of sanitize (facilities.js clean), and only while the Training Yard stands
      // The edit mode's objects: validated against the map and the rank's decoration capacity (decor.js).
      if (G.Park.Decor) {
        Object.assign(pk, G.Park.Decor.clean(raw, pk, E().rank(p.rep)));
        refundCoveredByPlots(p, raw, pk);
      }
      // Land slots: the main habitat takes one (none under land policy C); zones and buildings share the rest (a bigger park has more).
      let free = G.Park.LandPolicy.things(bio.land + SZ().at(biome, pk.size).land);
      const srcH =
        raw.habitats && typeof raw.habitats === "object" ? raw.habitats : {};
      for (const z of bio.zones)
        if (srcH[z] && free > 0 && Bi().isOpen(z))
          ((pk.habitats[z] = { zone: 1 }), free--);
      const srcB = Array.isArray(raw.buildings) ? raw.buildings : [];
      for (const b of srcB)
        if (H().BUILDINGS[b] && !pk.buildings.includes(b) && free > 0)
          (pk.buildings.push(b), free--);
      // The Nursery's level (1..3) exists only while the building does (a missing one is level 1).
      if (pk.buildings.includes("nursery"))
        pk.nursery = Math.floor(clamp(num(raw.nursery, 1), 1, G.Park.BreedingConfig.NURSERY.MAX_LEVEL)) || 1;
      // The Research Lab's level (1..3) exists only while the building does (a missing one is level 1).
      if (pk.buildings.includes("research_lab"))
        pk.lab = Math.floor(clamp(num(raw.lab, 1), 1, G.Park.ResearchConfig.LAB.MAX_LEVEL)) || 1;
      return pk;
    }

    /** Moves a resident into the waiting list (a Pokémon is never deleted by a repair). → true if it fit. */
    function shelve(p, r) {
      if (p.pending.length >= MAX_PENDING + (r.shiny ? SHINY_PENDING : 0)) return false;
      p.pending.push({
        id: r.id,
        dex: r.dex,
        lvl: r.lvl,
        seed: r.id,
        from: r.from,
        park: r.park,
        ...(r.shiny ? { shiny: true } : {}), // a repair never drops a shiny
        ...(r.legend ? { legend: true } : {}), // nor a guardian
      });
      p.residents.splice(p.residents.indexOf(r), 1);
      return true;
    }

    /**
     * A tampered park can hold far more than its land fits. The newest arrivals beyond the
     * tolerance go to another park with room, else to the waiting list: nobody is deleted.
     */
    function relocateOverflow(p) {
      for (const pk of p.parks) {
        for (let guard = 0; guard < MAX_RESIDENTS; guard++) {
          const hl = H().health(p, pk);
          if (hl.capacity.used <= hl.capacity.max + OVERFLOW_TOLERANCE) break;
          const mine = residentsIn(p, pk.id).sort(
            (a, b) => (a.legend ? 1 : 0) - (b.legend ? 1 : 0) || b.at - a.at || b.id - a.id, // the guardian is the last one to be asked to move
          );
          const r = mine[0];
          const dest = p.parks.find(
            (o) =>
              o !== pk &&
              canHouse(p, r.dex, o.id, { ignoreId: r.id, skipGuests: true }).ok,
          );
          r.job = null;
          if (dest) r.park = dest.id;
          else if (!shelve(p, r)) break;
        }
      }
    }

    /**
     * Cleans a park read from storage, IN PLACE (hand-edited or older saves): numbers are
     * clamped, unknown species dropped, references repaired, version 1 migrated to parks.
     * Called by G.DB on load and merge.
     */
    function sanitize(p) {
      if (!p || typeof p !== "object") return null;
      const fromV = num(p.v, 1); // before migrate(): a save from before the Pokédex is credited, not paid (dex.js)
      sanitizeFrom = fromV;
      migrate(p);
      p.v = VERSION;
      p.rev = num(p.rev);
      p.started = !!p.started;
      p.tickAt = num(p.tickAt, Date.now(), 4e12);
      for (const k of ["coins", "rp", "rep", "berries"])
        p[k] = clamp(num(p[k], E().START[k], E().MAX), 0, E().MAX);
      // Poké Ball tiers: an older save's number becomes Poké Balls; every count is capped per tier.
      p.balls = G.Park.Balls.clean(p.balls, E().START.balls);
      const KO = G.Park.CatchConfig.KO;
      p.ko = cleanMap(
        p.ko,
        (k) => S().has(+k),
        (v) => (num(v) >= 1 ? Math.min(KO.cap, Math.floor(num(v))) : null),
      );
      p.items = cleanItems(p.items);
      // The Bag's stock (version 9): whole numbers, each under its cap; an older save has none.
      p.supplies = G.Park.Bag.cleanSupplies(p.supplies);
      p.mats = G.Park.Bag.cleanMats(p.mats);
      p.ach = cleanAch(p.ach);
      G.Park.Research.clean(p); // the research tree (version 16; an older save has none: nothing is bought; a node with a missing prerequisite is dropped and its research given back once)
      cleanParks(p);
      p.residents = (Array.isArray(p.residents) ? p.residents : [])
        .filter((r) => r && S().has(+r.dex))
        .slice(0, MAX_RESIDENTS);
      const seen = new Set();
      const parkIds = new Set(p.parks.map((x) => x.id));
      for (const r of p.residents) {
        r.dex = +r.dex;
        r.id = Math.floor(num(r.id, 0, 1e6));
        while (!r.id || seen.has(r.id))
          r.id = Math.floor(Math.random() * 1e6) + 1;
        seen.add(r.id);
        cleanResident(r);
        r.park = parkIds.has(r.park) ? r.park : p.parks[0].id;
        // A job is only valid in the park the resident lives in (its main habitat id).
        r.job = r.job && r.job === parkOf(p, r.park).biome ? r.job : null;
      }
      // Never more on duty than the habitat has slots.
      for (const pk of p.parks) {
        let duty = 0;
        for (const r of residentsIn(p, pk.id))
          if (r.job && ++duty > H().defOf(pk).dutySlots) r.job = null;
      }
      // Pokémon waiting for a home.
      let plain = 0,
        extra = 0;
      const waiting = (Array.isArray(p.pending) ? p.pending : [])
        .filter((w) => w && S().has(+w.dex))
        // A shiny may use the extra places of the list (SHINY_PENDING), so no repair ever drops it.
        .filter((w) => (w.shiny && plain >= MAX_PENDING ? ++extra <= SHINY_PENDING : ++plain <= MAX_PENDING));
      p.pending = waiting.map((w) => {
        let id = Math.floor(num(w.id, 0, 1e6));
        while (!id || seen.has(id)) id = Math.floor(Math.random() * 1e6) + 1;
        seen.add(id);
        return {
          id,
          dex: +w.dex,
          lvl: Math.floor(clamp(num(w.lvl, 3), 1, 100)),
          seed: Math.floor(num(w.seed, 1, 2147483646)) || 1,
          from: ["starter", "start", "expedition", "hatched", "survivor", "legend"].includes(w.from)
            ? w.from
            : "expedition",
          ...(w.legend && G.Park.Legends.isGuardian(w.dex) ? { legend: true } : {}), // a guardian waiting for a home stays a guardian
          ...(w.shiny ? { shiny: true } : {}), // the shiny flag of a newcomer waiting for a home (a companion, a catch or a hatchling)
          park: parkIds.has(w.park) ? w.park : p.parks[0].id,
          ...(w.b ? { b: G.Park.Nursery.cleanBorn(w.b) } : {}), // a hatched newcomer keeps its personality, trait and parents
        };
      });
      // The Storage (version 9): ids stay unique across residents, waiting newcomers and the box.
      G.Park.Storage.clean(p, seen, parkIds);
      // The eggs (version 13): their ids are in `seen` too, so no id is used twice across residents, waiting, box and eggs.
      p.day = Math.floor(num(p.day, 0, 1e9));
      G.Park.Nursery.clean(p, seen, parkIds);
      p.nextId = Math.max(
        num(p.nextId, 1),
        ...p.residents.map((r) => r.id + 1),
        ...p.pending.map((w) => w.id + 1),
        ...p.box.map((r) => r.id + 1),
        ...p.eggs.map((e) => e.id + 1),
        1,
      );
      G.Park.Legends.clean(p); // the legend trails (version 17): stages held to the tables, a finished trail's guardian kept, never copied
      if (fromV < 18) G.Park.Partner.markAll(p); // a save from before the bond moments: the tiers its residents reached are seen, silently (no burst of moments)
      if (G.Park.Staff) G.Park.Staff.clean(p); // specialist staff (version 19)
      if (G.Park.Seasons) G.Park.Seasons.clean(p); // seasons, migrations and conservation spotlights (version 19)
      if (G.Park.Goals) G.Park.Goals.clean(p); // the daily and weekly goals and the calendar events (version 22)
      if (G.Park.Projects) G.Park.Projects.clean(p); // the prestige projects of rank 5 (version 23)
      p.nextId = Math.max(
        num(p.nextId, 1),
        ...p.residents.map((r) => r.id + 1),
        ...p.pending.map((w) => w.id + 1),
        ...p.box.map((r) => r.id + 1),
        ...p.eggs.map((e) => e.id + 1),
        1,
      );
      relocateOverflow(p);
      p.sel = parkOf(p, p.sel) ? p.sel : p.parks[0].id;
      const ids = new Set(p.residents.map((r) => r.id));
      p.team = (Array.isArray(p.team) ? p.team : [])
        .map(Number)
        .filter((id, i, a) => ids.has(id) && a.indexOf(id) === i)
        .slice(0, 3);
      G.Park.Partner.clean(p); // the favourite partner (version 18): a resident of a park, else none; the account switch of the moments
      p.evos = cleanMap(
        p.evos,
        (k) => S().has(+k),
        () => 1,
      );
      for (const k of ["seen", "caught", "clues", "flags"]) {
        const src = p[k] && typeof p[k] === "object" ? p[k] : {};
        p[k] = {};
        for (const d of Object.keys(src))
          if (k === "flags" ? /^[a-z_]{1,24}$/.test(d) : S().has(+d))
            p[k][d] = k === "clues" ? Math.min(3, num(src[d])) : 1;
      }
      p.stats = {
        expeditions: num(p.stats && p.stats.expeditions),
        catches: num(p.stats && p.stats.catches),
        battles: num(p.stats && p.stats.battles),
        evolutions: num(p.stats && p.stats.evolutions),
        released: num(p.stats && p.stats.released),
        hatched: num(p.stats && p.stats.hatched),
        requests: num(p.stats && p.stats.requests),
      };
      cleanRelease(p);
      D().clean(p, fromV < 7);
      G.Park.Shiny.clean(p); // the Shiny Sign (version 14; an older save starts with an empty meter)
      if (G.Park.Requests) G.Park.Requests.clean(p); // the visitor boards (version 15; an older park has none: it makes one on the next look)
      if (G.Park.Facilities) G.Park.Facilities.clean(p); // the Training Yard's sessions (version 21): only while the Yard stands
      G.Park.Trainer.clean(p); // the trainer card and the Trainer book (version 20): after everything its titles and showcase read
      p.expedition = G.Park.Expedition
        ? G.Park.Expedition.sanitize(p.expedition, p)
        : null;
      return p;
    }

    /** The park of the signed-in account, sanitized and caught up with elapsed time; null if not started. */
    function load() {
      const save = G.DB.save;
      lastReturn = null;
      if (!save || !save.park || !save.park.started) return null;
      const p = sanitize(save.park);
      if (!p) return null;
      save.park = p;
      lastReturn = catchUp(p);
      if (G.Park.Requests) G.Park.Requests.collect(p); // a park whose Welcome Center stands has its visitor board from the first look
      if (G.Park.Legends) G.Park.Legends.collect(p); // a trail whose steps are done unlocks, and a waiting guardian whose habitat is ready moves in
      if (G.Park.Seasons) G.Park.Seasons.sync(p); // align the conservation spotlight with the calendar season
      return p;
    }

    /**
     * Catch-up for time away: a few park days at most, and nothing harsh happens offline (unpayable
     * upkeep just pauses a park). → the summary the UI shows as a welcome back, or null if hardly any time passed.
     */
    function catchUp(p, now = Date.now()) {
      const away = Math.max(0, now - p.tickAt);
      const due = Math.floor(away / TICK_MS);
      if (due <= 0) return null;
      const applied = Math.min(MAX_CATCHUP, due);
      const before = { coins: p.coins, berries: p.berries, rep: p.rep };
      const sum = tick(p, applied, { offline: true });
      p.tickAt = now;
      return {
        away,
        days: due,
        applied,
        paused: due - applied, // days that were NOT simulated (the cap): nothing is lost, nothing is punished
        coins: Math.round((p.coins - before.coins) * 100) / 100,
        berries: Math.round((p.berries - before.berries) * 100) / 100,
        rep: Math.round((p.rep - before.rep) * 100) / 100,
        upkeepCoins: sum.upkeepCoins,
        upkeepBerries: sum.upkeepBerries,
        pausedParks: sum.pausedParks,
      };
    }
    let lastReturn = null;

    /** Stores a brand new game in the save. */
    function start(p) {
      G.DB.save.park = p;
      commit(p);
      return p;
    }

    /** Persists locally (and marks the cloud copy pending, as everything else in G.DB). */
    function commit(p) {
      p.rev++;
      G.Park.Partner.reconcile(p); // a partner that was stored or released leaves the slot
      G.Park.Partner.collect(p); // a friendship that reached a new tier: its history line, its memory and its moment (partner.js)
      D().collect(p); // Pokédex milestones met by what just happened are paid, once (dex.js)
      if (G.Park.Requests) G.Park.Requests.collect(p); // the visitor boards: made, filled and latched when a request is met (requests.js)
      if (G.Park.Legends) G.Park.Legends.collect(p); // the legend trails: objectives latched, "the guardian answers" unlocked, a guardian moved in (legends.js)
      G.DB.commit();
    }

    // ---------------- time ----------------

    /**
     * `n` park "days" (30 s each): for every park habitat upkeep, income, stamina and happiness.
     * `o.offline` is the catch-up after being away (see Habitats.advance). The caller advances
     * `tickAt` (load() after catching up, the UI loop while playing).
     * → { coins, berries, upkeepCoins, upkeepBerries, pausedParks }
     */
    function tick(p, n = 1, o = {}) {
      const sum = {
        coins: 0,
        berries: 0,
        upkeepCoins: 0,
        upkeepBerries: 0,
        pausedParks: 0,
      };
      const paused = new Set();
      const away = new Set(
        G.Park.Expedition ? G.Park.Expedition.awayIds(p) : [],
      );
      const Tr = G.Park.Traits;
      const Rs = G.Park.Research; // small permanent bonuses (research.js): 0 when nothing is bought, so the plain numbers stay exactly as they were
      const Stf = G.Park.Staff;
      for (let i = 0; i < n; i++) {
        const rStam = Rs.effect(p, "stamina"),
          rHappy = Rs.effect(p, "happy");
        p.day = Math.min(1e9, num(p.day) + 1); // the park-day counter: the parents' cooldown is measured in it
        if (Stf) sum.upkeepCoins += Stf.payUpkeep(p);
        for (const pk of p.parks) {
          const h = H().health(p, pk);
          const pHappy = G.Park.Partner.effect(p, "parkHappy", { park: pk.id }); // the partner's company: a little more happiness in its park (0 without one)
          const r = H().advance(p, pk, { h, offline: o.offline });
          if (G.Park.Legends) G.Park.Legends.onDay(p, pk, h); // a Thriving day counts for the legend trails that ask for it
          G.Park.Nursery.tickPark(p, pk, h); // the eggs of its Nursery develop (nursery.js)
          sum.coins += r.coins;
          sum.berries += r.berries;
          sum.upkeepCoins += r.upkeep.coins;
          sum.upkeepBerries += r.upkeep.berries;
          if (r.paused) paused.add(pk.id);
          for (const res of residentsIn(p, pk.id)) {
            // Residents on duty rest at half speed (overwork slows recovery, it never hurts).
            const regen =
              (res.job ? 0.5 : 1) + h.fx.rest + (h.overall >= 75 ? 0.5 : 0) + Tr.homeRegen(res) + rStam;
            // A team on the trail does not rest at home: its stamina is whatever the walk leaves it with.
            if (!away.has(res.id))
              res.stamina = Math.min(MAX_STAMINA, res.stamina + regen);
            res.happy = Math.round(
              res.happy + clamp(Math.min(100, h.overall + Tr.happyAdd(res) + rHappy + pHappy) - res.happy, -6, 6),
            );
            if (h.overall >= 55) res.friend = Math.min(100, res.friend + 0.1 * Tr.friendMul(res));
            if (res.job) gainXp(res, EC().XP.duty); // park work is slow, steady training
          }
        }
      }
      sum.pausedParks = paused.size;
      if (G.Park.Requests) G.Park.Requests.collect(p);
      if (G.Park.Legends) G.Park.Legends.collect(p);
      for (const res of p.residents)
        res.stamina = Math.round(res.stamina * 10) / 10;
      return sum;
    }

    // ---------------- actions ----------------

    const find = (p, id) => p.residents.find((r) => r.id === id) || null;

    /** Adds experience; carries over into the next level(s). → levels gained. */
    function gainXp(r, n) {
      const ec = EC();
      let up = 0;
      if (r.lvl >= ec.MAX_LEVEL) return 0;
      const mul = G.Park.Traits.xpMul(r); // bright_mind: +15% (rounded half up; no trait = the plain number)
      r.xp += Math.max(0, Math.floor(n * mul + (mul > 1 ? 0.5 : 0)));
      while (r.lvl < ec.MAX_LEVEL && r.xp >= ec.xpToNext(r.lvl)) {
        r.xp -= ec.xpToNext(r.lvl);
        r.lvl++;
        up++;
      }
      if (r.lvl >= ec.MAX_LEVEL) r.xp = 0;
      return up;
    }

    /** Welcomes a new resident: record, discovery, reputation, and an automatic park job if a slot is free. */
    function addResident(p, dex, opts) {
      const r = makeResident(p, dex, opts);
      p.residents.push(r);
      D().own(p, dex);
      if (!(opts && opts.noRep)) {
        E().add(p, "rep", E().REP.resident); // a companion from Survivor gives no reputation
        if (G.Park.Requests) G.Park.Requests.note(p, r.park, "welcome"); // and it is no newcomer for a visitor request either
      }
      if (!(opts && opts.noDuty)) H().setDuty(p, r.id, true); // quietly fails when all duty slots are taken (a guardian never takes a duty slot)
      // A newcomer says hello (a shiny, a hatchling or a catch): a line for the screens, nothing for the rules (talk.js).
      if (G.Park.Talk && opts && (opts.from === "expedition" || opts.from === "hatched"))
        G.Park.Talk.note(p, r.shiny ? "shiny" : opts.from === "hatched" ? "hatch" : "catch", r.id, { n: residentsIn(p, r.park).length });
      return r;
    }

    /** Puts the team's first three picks in order (ids must be residents that are not already away). */
    function setTeam(p, ids) {
      p.team = ids.filter((id) => find(p, id)).slice(0, 3);
    }

    /** Resident names for messages. */
    const nameOf = (r) => r.nick || S().name(r.dex);

    /**
     * May this species live in that park? Capacity (size units) and the species rule (guests that
     * are out of place) are checked; a mismatch is allowed up to the guest limit, with a warning.
     * `o.ignoreId` is a resident that is about to leave (a move), `o.skipGuests` skips the rule
     * (repairs). → { ok, why?, fit, warn? }
     */
    function canHouse(p, dex, parkId, o = {}) {
      const pk = parkOf(p, parkId);
      if (!pk) return { ok: false, why: "That park does not exist." };
      const used = H()
        .residentsOf(p, pk)
        .filter((r) => r.id !== o.ignoreId)
        .reduce((t, r) => t + H().sizeOf(r), 0);
      const size = S().get(dex).size;
      const max = H().health(p, pk).capacity.max;
      if (used + size > max)
        return {
          ok: false,
          why: `${pk.name} is full (${used}/${max} space used, ${S().name(dex)} needs ${size}). Free some space first.`,
        };
      const fit = H().fitOf(pk, dex);
      if (fit.level === "away" && !o.skipGuests) {
        const g = H().guests(p, pk, o.ignoreId || 0);
        if (g.n >= g.max) {
          return {
            ok: false,
            fit,
            why: `${pk.name} already hosts ${g.n} guest${g.n === 1 ? "" : "s"} that do not belong in the ${H().biomeOf(pk).name} (limit ${g.max}). ${fit.text}`,
          };
        }
      }
      return { ok: true, fit, warn: fit.level === "away" ? fit.text : "" };
    }

    /**
     * What a trip between parks (or out of Storage into a park) costs a Pokémon: 2 stamina, or 8 coins when it is too
     * tired to walk. → { ok, cost: { stamina } | { coins } } or { ok: false, why }
     */
    function travelCost(p, r) {
      if (r.stamina >= MOVE_STAMINA) return { ok: true, cost: { stamina: MOVE_STAMINA } };
      if (E().can(p, MOVE_COINS)) return { ok: true, cost: { coins: MOVE_COINS } };
      return {
        ok: false,
        why: `${nameOf(r)} is too tired to travel (needs ${MOVE_STAMINA} stamina, or ${MOVE_COINS} coins to be carried).`,
      };
    }

    /**
     * Can this resident move to another park, and what will it cost? The cost is stamina; a Pokémon
     * that is too tired to walk can be carried for coins instead. → { ok, why?, cost:{stamina|coins}, fit, warn }
     */
    function canMove(p, resId, toId) {
      const r = find(p, resId);
      if (!r) return { ok: false, why: "Unknown Pokémon." };
      const to = parkOf(p, toId),
        from = parkOf(p, r.park);
      if (!to) return { ok: false, why: "That park does not exist." };
      if (p.expedition && p.expedition.team.includes(r.id))
        return { ok: false, why: `${nameOf(r)} is out on an expedition.` };
      if (r.legend)
        return { ok: false, why: `${nameOf(r)} stays in the park it chose. It can rest in Storage.` };
      if (to.id === r.park)
        return { ok: false, why: `${nameOf(r)} already lives in ${to.name}.` };
      const room = canHouse(p, r.dex, toId, { ignoreId: r.id });
      if (!room.ok) return room;
      const t = travelCost(p, r);
      if (!t.ok) return t;
      return { ok: true, cost: t.cost, fit: room.fit, warn: room.warn, from, to };
    }

    /** Moves a resident to another park. It stops working, leaves the team and arrives at the gate. → { ok, why?, cost } */
    function moveResident(p, resId, toId) {
      const c = canMove(p, resId, toId);
      if (!c.ok) return c;
      const r = find(p, resId);
      if (c.cost.stamina)
        r.stamina = Math.max(
          0,
          Math.round((r.stamina - c.cost.stamina) * 10) / 10,
        );
      else E().add(p, "coins", -c.cost.coins);
      r.park = toId;
      r.job = null;
      p.team = p.team.filter((id) => id !== r.id); // expeditions leave from one park: the team is rebuilt there
      return { ok: true, cost: c.cost, warn: c.warn };
    }

    /** The next park's requirements and why it may be locked: see Economy.nextPark. */
    function canUnlock(p, biomeId) {
      const b = Bi().get(biomeId);
      const need = E().nextPark(p, b ? biomeId : null); // the biome's own rank and fee are part of the price
      if (need.max) return { ok: false, why: need.reasons[0] };
      if (!b) return { ok: false, why: "Unknown biome." };
      if (!b.enabled)
        return { ok: false, why: `The ${b.name} is not open yet.` };
      if (p.parks.some((x) => x.biome === biomeId))
        return { ok: false, why: `You already run a ${b.name} park.` };
      if (!need.ok) return { ok: false, why: need.reasons.join(" ") };
      return { ok: true, cost: need.cost };
    }

    /** Opens a new park in a biome: pays the fee. `o.seed` / `o.name` are for tests and renaming. → { ok, why?, park } */
    function unlockPark(p, biomeId, o = {}) {
      const c = canUnlock(p, biomeId);
      if (!c.ok) return c;
      E().add(p, "coins", -c.cost);
      const pk = makePark(biomeId, {
        id: nextParkId(p),
        seed: o.seed,
        name: o.name,
      });
      p.parks.push(pk);
      p.flags.second_park = 1;
      return { ok: true, park: pk, cost: c.cost };
    }

    /** Renames a park; the name is sanitized (an empty result falls back to the default). */
    function renamePark(p, id, name) {
      const pk = parkOf(p, id);
      if (!pk) return { ok: false, why: "That park does not exist." };
      pk.name = cleanName(name, defaultName(pk.biome));
      return { ok: true, name: pk.name };
    }

    /** A newcomer waiting for a home becomes a resident of the chosen park. → { ok, why?, resident } */
    function placePending(p, pendingId, parkId) {
      const w = p.pending.find((x) => x.id === pendingId);
      if (!w) return { ok: false, why: "Nobody is waiting." };
      if (p.residents.length >= MAX_RESIDENTS)
        return { ok: false, why: "The parks are at the resident limit." };
      const c = canHouse(p, w.dex, parkId);
      if (!c.ok) return c;
      p.pending.splice(p.pending.indexOf(w), 1);
      const r = addResident(p, w.dex, {
        seed: w.seed,
        lvl: w.lvl,
        from: w.from,
        friend: 30,
        park: parkId,
        shiny: w.shiny,
        noRep: w.from === "survivor" || w.from === "legend",
        ...(w.legend ? { legend: true, noDuty: true } : {}), // a guardian that was waiting for a home is still a guardian
        ...(w.b ? { pers: w.b.pers } : {}), // a hatched newcomer keeps its personality...
      });
      if (w.b) G.Park.Nursery.applyBorn(r, w.b); // ...its trait, its strong bond and its history line
      return { ok: true, resident: r, warn: c.warn };
    }

    // ---------------- conservation release ----------------

    /** The local calendar day of a moment: the key of the daily research cap. */
    const dayKey = (now) => {
      const d = new Date(now);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };

    /**
     * What releasing `who` ({ dex, lvl, friend }) pays now, with the numbers behind it (table: Economy.RELEASE).
     * Pure: nothing is changed. → { rp, raw, base, levelBonus, friendBonus, first, prior, mul, scaled, left, capped }
     *   raw = base + levelBonus + friendBonus + first; scaled = raw after the repeat row of the species;
     *   left = what the daily cap still allows today; rp = min(scaled, left).
     */
    function releaseReward(p, who, now = Date.now()) {
      const R = E().RELEASE,
        d = G.DEX_BY[who.dex] || { rarity: 1 };
      // A companion invited from Survivor pays nothing when released (js/link/link-config.js COMPANION): nothing can be farmed.
      if (who.from === "survivor")
        return { rp: 0, raw: 0, base: 0, levelBonus: 0, friendBonus: 0, first: 0, prior: 0, mul: 0, scaled: 0, left: 0, capped: false, companion: true };
      const base =
        R.base[clamp(Math.floor(d.rarity || 1), 1, R.base.length) - 1];
      const levelBonus = Math.min(
        R.level.max,
        Math.floor(clamp(+who.lvl || 1, 1, 100) / R.level.per),
      );
      const friendBonus = Math.min(
        R.friend.max,
        Math.floor(clamp(+who.friend || 0, 0, 100) / R.friend.per),
      );
      const prior = p.conserve.species[who.dex] || 0;
      const first = prior === 0 ? R.first : 0;
      const raw = base + levelBonus + friendBonus + first;
      const row = R.repeat[Math.min(prior, R.repeat.length - 1)];
      let scaled =
        row.mul === 0 ? 0 : Math.max(row.min, Math.round(raw * row.mul));
      // The Conservation Office (facilities.js): more research a release after the repeat row, and a higher daily limit (1 and 1 without one).
      const office = G.Park.Facilities ? G.Park.Facilities.releaseMods(p) : { rpMul: 1, capMul: 1 };
      if (scaled > 0 && office.rpMul !== 1) scaled = Math.max(scaled, Math.round(scaled * office.rpMul));
      const spent = p.conserve.day === dayKey(now) ? p.conserve.rp : 0;
      const left = Math.max(0, Math.round(R.dailyCap * office.capMul) - spent);
      const rp = Math.min(scaled, left);
      return {
        rp,
        raw,
        base,
        levelBonus,
        friendBonus,
        first,
        prior,
        mul: row.mul,
        scaled,
        left,
        capped: rp < scaled,
      };
    }

    /**
     * Pays a release and writes it down (counters, the farewell log, stats): the one place every path uses
     * (Storage's Release, and the last resort: a catch with no room in the parks, the waiting list or Storage). `o` = { parkId, name, now }.
     * → the reward (see releaseReward).
     */
    function payRelease(p, who, o = {}) {
      const now = o.now || Date.now();
      const rw = releaseReward(p, who, now);
      if (rw.companion) {
        // Only the farewell: no research, and no release counter moves (it would cheapen a later real release of the species).
        p.released.push({ dex: who.dex, name: o.name || S().name(who.dex), at: now, parkId: ID_RE.test(o.parkId) ? o.parkId : "" });
        p.released = p.released.slice(-E().RELEASE.logMax);
        return rw;
      }
      E().add(p, "rp", rw.rp);
      if (p.conserve.day !== dayKey(now))
        Object.assign(p.conserve, { day: dayKey(now), rp: 0 });
      p.conserve.rp += rw.rp;
      p.conserve.species[who.dex] = Math.min(999, rw.prior + 1);
      p.released.push({
        dex: who.dex,
        name: o.name || S().name(who.dex),
        at: now,
        parkId: ID_RE.test(o.parkId) ? o.parkId : "",
      });
      p.released = p.released.slice(-E().RELEASE.logMax);
      p.stats.released++;
      return rw;
    }

    /**
     * Release into the wild is possible ONLY from Storage (storage.js): a resident or a newcomer waiting for a home goes
     * to Storage first (a deliberate step) and is released from there. These three keep their old names and refuse, with
     * the way to do it, so no path can release a Pokémon around the Storage.
     */
    const STORAGE_FIRST =
      "Pokémon are released from Storage: send it to Storage first, then release it there.";
    function releasePending(p, pendingId) {
      return { ok: false, why: STORAGE_FIRST };
    }
    function canRelease(p, resId, now) {
      const r = find(p, resId);
      return {
        ok: false,
        why: STORAGE_FIRST,
        last: false,
        reward: r ? releaseReward(p, r, now) : null,
      };
    }
    function releaseResident(p, resId) {
      return { ok: false, why: STORAGE_FIRST };
    }

    // ---------------- park size ----------------

    /**
     * The size of a park and what its next expansion would be (size-config.js). Pure.
     * → { step, max, atMax, w, h, tiles, space: { base, size, cap }, next: null | { step, w, h, tiles, addTiles, space, land, duty,
     *     guests, decor, price, rank, rankName, upkeep: { coins, berries } }, upkeep: { coins, berries } (what the steps add a day) }
     */
    function sizeInfo(p, parkId) {
      const pk = parkOf(p, parkId);
      if (!pk) return null;
      const now = SZ().at(pk.biome, pk.size),
        row = SZ().next(pk.biome, now.step),
        base = Bi().get(pk.biome).habitat.capacity;
      const after = row && SZ().at(pk.biome, now.step + 1);
      return {
        step: now.step,
        max: now.max,
        atMax: !row,
        w: now.w,
        h: now.h,
        tiles: now.w * now.h,
        space: { base, size: now.space, cap: base + SZ().at(pk.biome, now.max).space },
        upkeep: now.upkeep,
        next: row && {
          step: now.step + 1,
          w: after.w,
          h: after.h,
          tiles: after.w * after.h,
          addTiles: after.w * after.h - now.w * now.h,
          space: row.space,
          land: SZ().at(pk.biome, now.step + 1).land - now.land, // the rows' land plus what the land policy adds at the last step
          duty: row.duty,
          guests: row.guests,
          decor: row.decor,
          price: Rs_().scale(p, "build", row.price), // research "construction crew": x0.9 (the plain price without it)
          rank: row.rank,
          rankName: E().rankName(row.rank),
          upkeep: { coins: row.coins, berries: row.berries },
        },
      };
    }

    /**
     * May this park grow one step now? Every reason it may not, in the order the card lists them (an expedition in progress is
     * fine). → { ok, why (the first reason), reasons, cost, rank, haveRank, haveCoins, atMax, info }
     */
    function canExpand(p, parkId) {
      const info = sizeInfo(p, parkId);
      if (!info) return { ok: false, why: "That park does not exist.", reasons: ["That park does not exist."], atMax: false, info: null };
      if (info.atMax) {
        const why = `${parkOf(p, parkId).name} is at its largest size (${info.max}/${info.max}).`;
        return { ok: false, why, reasons: [why], atMax: true, info };
      }
      const n = info.next,
        haveRank = E().rank(p.rep) >= n.rank,
        haveCoins = p.coins >= n.price;
      const reasons = [];
      if (!haveRank) reasons.push(`Needs reputation rank ${n.rank} (${n.rankName}); you are ${E().rankOf(p.rep)}.`);
      if (!haveCoins) reasons.push(`Needs ${n.price} coins; you have ${Math.floor(p.coins)}.`);
      return { ok: !reasons.length, why: reasons[0] || "", reasons, cost: n.price, rank: n.rank, haveRank, haveCoins, atMax: false, info };
    }

    /**
     * Buys the next step: charges the coins and raises the park's size. What depends on it (resident space, land and duty slots,
     * guests, decoration capacity, upkeep, the map) is read from the step, so nothing else has to be recomputed. A purchase: it
     * is not undone. → { ok, why?, step, cost, info }
     */
    function expand(p, parkId) {
      const c = canExpand(p, parkId);
      if (!c.ok) return c;
      E().add(p, "coins", -c.cost);
      parkOf(p, parkId).size = c.info.next.step;
      return { ok: true, step: c.info.next.step, cost: c.cost, info: sizeInfo(p, parkId), bought: c.info.next };
    }

    /** What the UI shows about one park at a glance (switcher chips). */
    function summary(p, pk) {
      const h = H().health(p, pk);
      return {
        park: pk,
        biome: H().biomeOf(pk),
        used: h.capacity.used,
        max: h.capacity.max,
        land: h.land,
        size: { step: SZ().at(pk.biome, pk.size).step, max: SZ().at(pk.biome, pk.size).max },
        upkeep: h.upkeep,
        label: h.label,
        overall: h.overall,
      };
    }

    return {
      VERSION,
      MAX_STAMINA,
      MAX_RESIDENTS,
      MAX_PENDING,
      SHINY_PENDING,
      MAX_CATCHUP,
      MOVE_STAMINA,
      MOVE_COINS,
      TICK_MS,
      NAME_MAX,
      rand,
      randInt,
      newSeed,
      makeParkRecord: makePark,
      makeResident,
      traitsOf,
      gainXp,
      create,
      sanitize,
      load,
      catchUp,
      /** The welcome-back summary of the last load() (null when hardly any time had passed). */
      returnSummary: () => lastReturn,
      clearReturn() {
        lastReturn = null;
      },
      start,
      commit,
      tick,
      find,
      parkOf,
      currentPark,
      residentsIn,
      addResident,
      setTeam,
      nameOf,
      NICK_MAX,
      cleanNick,
      setNick,
      clearNick,
      canHouse,
      canMove,
      travelCost,
      cleanResident,
      moveResident,
      canUnlock,
      unlockPark,
      renamePark,
      placePending,
      releasePending,
      releaseReward,
      payRelease,
      canRelease,
      releaseResident,
      dayKey,
      summary,
      sizeInfo,
      canExpand,
      expand,
    };
  })(),
);
