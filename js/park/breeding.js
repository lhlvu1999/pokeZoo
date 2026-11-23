/* ============ breeding.js — Pokemon Park: who can breed, what the egg is, what it inherits ============
 * Pure rules, no DOM and no save (the lifecycle of an egg is js/park/nursery.js). Design doc, section 7. The species data is
 * generated (js/data/breeding.js: egg groups, gender rate, hatch counter, baby / legendary flags, the egg species); the numbers
 * the park adds are js/park/breeding-config.js.
 *
 *   WHO CAN BREED     not a legendary or mythical, not a baby (a Pichu must grow up first), not the "Undiscovered" egg group
 *                     (Ultra Beasts, Paradox, Unown, Nidorina...). Ditto (#132) pairs with ANY breedable species (never another
 *                     Ditto) and a genderless species breeds only with a Ditto. Otherwise two species must share an egg group and
 *                     be one male and one female (a species that is always male or always female by its gender rate counts as
 *                     that gender, whatever the resident's stored coin flip says; the others use the `gender` the park stores).
 *   THE EGG SPECIES   the species the MOTHER's line starts with inside G.DEX (Raichu mother -> Pichu). With a Ditto the egg is the
 *                     other parent's line. Nidoran♀ and Illumise eggs can hatch as the male sibling (50%). The generator walks
 *                     `evolves_from_species` and stops at the last link that exists in G.DEX, so a baby missing from G.DEX makes the
 *                     first stage that exists the egg (none is missing today) and a line is never skipped over a gap. A line with
 *                     several branches (Eevee, Tyrogue) has ONE egg species (its start): the egg never picks the branch.
 *   HATCH TIME        the egg species' hatch counter through HATCH_DAYS, 6 to 40 park days.
 *   THE ROLL          the personality tendency and the one inherited trait, seeded: the seed is stored with the egg.
 * Symmetric: compat(a, b) and compat(b, a) always agree (the order of the parents never matters).
 */
G.Park = G.Park || {};
G.Park.Breeding = (() => {
  const C = () => G.Park.BreedingConfig;
  const DITTO = 132;
  const nameOf = (dex) => (G.DEX_BY[dex] || { name: "#" + dex }).name;
  /** The generated row of a species (null for a number outside G.DEX). */
  const data = (dex) => (G.BREEDING && G.BREEDING[+dex]) || null;
  const rand = (seed, stream, i = 0) => G.U.hash(stream | 0, i | 0, seed | 0);
  const groupName = (id) => {
    const g = (G.EGG_GROUPS || []).find((x) => x[0] === id);
    return g ? g[1] : id;
  };

  // ---------------- who can breed ----------------

  /** Why a species never has eggs: '' (it can), or 'legendary' | 'baby' | 'undiscovered' | 'unknown'. */
  function noEggs(dex) {
    const d = data(dex);
    if (!d) return "unknown";
    if (d.l) return "legendary";
    if (d.b) return "baby";
    if (d.g.includes("no-eggs")) return "undiscovered";
    return "";
  }
  const canBreed = (dex) => !noEggs(dex);
  const NO_EGGS_TEXT = {
    legendary: "a legendary or mythical Pokémon never has eggs",
    baby: "a baby Pokémon has to grow up first",
    undiscovered:
      "it belongs to the Undiscovered egg group (no eggs in any game)",
    unknown: "it has no breeding data",
  };
  /** The names of the egg groups a species belongs to (the park's names: "Field", "Water 1"...). */
  const groupsOf = (dex) => (data(dex) ? data(dex).g.map(groupName) : []);
  /** The egg groups two species share (ids; the Ditto and Undiscovered groups never count). */
  const shared = (a, b) => {
    const A = data(a),
      B = data(b);
    if (!A || !B) return [];
    return A.g.filter(
      (g) => g !== "ditto" && g !== "no-eggs" && B.g.includes(g),
    );
  };

  /** 'male' | 'female' | 'none' (genderless): the species' fixed gender where it has one, else the resident's stored coin flip. */
  function genderOf(dex, stored) {
    const d = data(dex);
    if (!d || d.r < 0) return "none";
    if (d.r === 0) return "male";
    if (d.r === 8) return "female";
    return stored === "female" ? "female" : "male";
  }

  /** The gender a species ALWAYS has: 'male' | 'female' | 'none' (genderless), or '' when it has both. */
  function fixedGender(dex) {
    const d = data(dex);
    if (!d || d.r < 0) return "none";
    return d.r === 0 ? "male" : d.r === 8 ? "female" : "";
  }

  /**
   * May these two pair, and why not? `a` and `b` are { dex, gender } (a resident record works). Pure and symmetric.
   * → { ok, why (first reason when not), ditto: bool, groups: [shared egg group names] }
   */
  function compat(a, b) {
    const fail = (why) => ({ ok: false, why, ditto: false, groups: [] });
    for (const x of [a, b]) {
      const r = noEggs(x.dex);
      if (r)
        return fail(`${nameOf(x.dex)} cannot have eggs: ${NO_EGGS_TEXT[r]}.`);
    }
    const dA = a.dex === DITTO,
      dB = b.dex === DITTO;
    if (dA && dB)
      return fail(
        "Two Ditto cannot have an egg: a Ditto needs a partner of another species.",
      );
    if (dA || dB) return { ok: true, why: "", ditto: true, groups: [] };
    const gA = genderOf(a.dex, a.gender),
      gB = genderOf(b.dex, b.gender);
    for (const [x, g, o] of [
      [a, gA, b],
      [b, gB, a],
    ])
      if (g === "none")
        return fail(
          `${nameOf(x.dex)} is genderless: only a Ditto can pair with it (${nameOf(o.dex)} is not one).`,
        );
    const sh = shared(a.dex, b.dex);
    if (!sh.length)
      return fail(
        `${nameOf(a.dex)} (${groupsOf(a.dex).join(" / ")}) and ${nameOf(b.dex)} (${groupsOf(b.dex).join(" / ")}) share no egg group.`,
      );
    if (gA === gB)
      return fail(`A pair needs one male and one female: both are ${gA}.`);
    return { ok: true, why: "", ditto: false, groups: sh.map(groupName) };
  }

  // ---------------- the egg ----------------

  /** The mother of a pair: the female (or the non-Ditto partner of a Ditto). null when the pair cannot breed. */
  function mother(a, b) {
    if (!compat(a, b).ok) return null;
    if (a.dex === DITTO) return b;
    if (b.dex === DITTO) return a;
    return genderOf(a.dex, a.gender) === "female" ? a : b;
  }

  /** The species the egg of this pair hatches as, for a seed (the sibling roll uses it). null when they cannot breed. */
  function eggSpecies(a, b, seed = 1) {
    const m = mother(a, b);
    if (!m) return null;
    const base = data(m.dex).e;
    const sib = C().SIBLING[base];
    return sib && data(sib.dex) && rand(seed, 8103, base) < sib.chance
      ? sib.dex
      : base;
  }
  /** The egg species WITHOUT the sibling roll (what a hint can say before the seed exists). */
  const eggBase = (a, b) => {
    const m = mother(a, b);
    return m ? data(m.dex).e : null;
  };

  /** Park days an egg of this species needs: its hatch counter through HATCH_DAYS, bounded MIN_DAYS..MAX_DAYS. */
  function hatchDays(dex) {
    const d = data(dex);
    const h = d ? d.h : 20;
    const row =
      C().HATCH_DAYS.find((r) => h <= r[0]) ||
      C().HATCH_DAYS[C().HATCH_DAYS.length - 1];
    return Math.max(C().MIN_DAYS, Math.min(C().MAX_DAYS, row[1]));
  }

  /** The berries a pair eats to make an egg of that many days. */
  const berriesFor = (days) =>
    (C().PAIR.berries.find((r) => days <= r[0]) ||
      C().PAIR.berries[C().PAIR.berries.length - 1])[1];

  /**
   * The seeded rolls of an egg: { dex, pers, trait }. `a` and `b` are { dex, gender, pers, trait }: the personality tendency is
   * one parent's (or a neutral random one), the trait is a parent's, a fresh random one, or none (see BreedingConfig.ROLL).
   * Deterministic: the same parents and seed always give the same egg.
   */
  function roll(a, b, seed, personalities) {
    const R = C().ROLL;
    const dex = eggSpecies(a, b, seed);
    const r = rand(seed, 8101, 0);
    const pers =
      r < R.pers.a
        ? a.pers
        : r < R.pers.a + R.pers.b
          ? b.pers
          : personalities[
              Math.floor(rand(seed, 8101, 1) * personalities.length)
            ];
    const have = [a.trait, b.trait].filter((t) => C().TRAITS[t]);
    const ids = C().TRAIT_IDS;
    let trait = "";
    const t = rand(seed, 8102, 0);
    const fresh = () => ids[Math.floor(rand(seed, 8102, 1) * ids.length)];
    if (have.length) {
      if (t < R.trait.inherit)
        trait = have[Math.floor(rand(seed, 8102, 2) * have.length)];
      else if (t < R.trait.inherit + R.trait.fresh) trait = fresh();
    } else if (t < R.trait.freshAlone) trait = fresh();
    return {
      dex,
      pers: personalities.includes(pers) ? pers : personalities[0],
      trait,
    };
  }

  // ---------------- lists (for the Pokédex and the tests) ----------------

  /** Every species of G.DEX that can have eggs. */
  const breedable = () =>
    G.DEX.filter((d) => canBreed(d.dex)).map((d) => d.dex);
  let hatchSet = null;
  /** The species an egg can hatch as (the egg species of a breedable line, and the sibling species): the 'hatched' step applies to them. */
  function hatchable(dex) {
    if (!hatchSet) {
      hatchSet = new Set();
      for (const d of G.DEX)
        if (canBreed(d.dex)) {
          hatchSet.add(data(d.dex).e);
          const s = C().SIBLING[data(d.dex).e];
          if (s) hatchSet.add(s.dex);
        }
    }
    return hatchSet.has(+dex);
  }
  /** Every species that can pair with `dex` (symmetric lists for the Pokédex entry: the species it can have eggs with). */
  function partnersOf(dex) {
    if (!canBreed(dex)) return [];
    const out = [];
    for (const d of G.DEX) {
      if (d.dex === dex || !canBreed(d.dex)) continue;
      // Gender is a coin flip per resident for most species: a pair is possible if SOME genders make it work.
      const ok = ["male", "female"].some((ga) =>
        ["male", "female"].some(
          (gb) => compat({ dex, gender: ga }, { dex: d.dex, gender: gb }).ok,
        ),
      );
      if (ok) out.push(d.dex);
    }
    return out;
  }

  /** Counts for reports: { total, breedable, no: { legendary, baby, undiscovered } }. */
  function summary() {
    const no = { legendary: 0, baby: 0, undiscovered: 0 };
    let n = 0;
    for (const d of G.DEX) {
      const r = noEggs(d.dex);
      if (!r) n++;
      else no[r] = (no[r] || 0) + 1;
    }
    return { total: G.DEX.length, breedable: n, no };
  }

  return {
    DITTO,
    data,
    noEggs,
    canBreed,
    NO_EGGS_TEXT,
    groupsOf,
    shared,
    genderOf,
    fixedGender,
    compat,
    mother,
    eggSpecies,
    eggBase,
    hatchDays,
    berriesFor,
    roll,
    breedable,
    hatchable,
    partnersOf,
    summary,
  };
})();
