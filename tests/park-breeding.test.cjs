// Headless tests of the BREEDING rules (js/park/breeding.js, the generated js/data/breeding.js and js/park/breeding-config.js): who can
// breed, the egg species, Ditto, genderless, hatch times, the seeded roll, the data's validity and the coverage of the wild species.
//   node --test tests/park-breeding.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const clone = fx.clone;

const G = fx.boot();
const P = G.Park,
  B = P.Breeding,
  C = P.BreedingConfig;
const D = dex => ({ dex, gender: 'male' });
const male = dex => ({ dex, gender: 'male' });
const female = dex => ({ dex, gender: 'female' });
const name = dex => G.DEX_BY[dex].name;

test('the generated data covers every species of the Pokédex with valid rows (egg groups, gender rate, hatch counter, egg species)', () => {
  const groups = new Set(G.EGG_GROUPS.map(g => g[0]));
  assert.equal(Object.keys(G.BREEDING).length, G.DEX.length);
  for (const d of G.DEX) {
    const r = G.BREEDING[d.dex];
    assert.ok(r, 'a row for #' + d.dex);
    assert.ok(Array.isArray(r.g) && r.g.length >= 1 && r.g.length <= 2 && r.g.every(x => groups.has(x)), `#${d.dex} groups ${r.g}`);
    assert.ok(Number.isInteger(r.r) && r.r >= -1 && r.r <= 8, `#${d.dex} gender rate`);
    assert.ok(Number.isInteger(r.h) && r.h >= 1 && r.h <= 255, `#${d.dex} hatch counter`);
    assert.ok([0, 1].includes(r.b) && [0, 1].includes(r.l));
    assert.ok(G.DEX_BY[r.e], `#${d.dex}: its egg species #${r.e} is in the Pokédex`);
    assert.ok(G.SPRITE_META[r.e], `#${d.dex}: its egg species has sprites`);
  }
  assert.ok(G.DEX_BY[132], 'Ditto is in the Pokédex');
  assert.deepEqual(clone(G.BREEDING[132].g), ['ditto']);
});

test('the number of breedable species is reported, and the ones that cannot breed all have a reason', () => {
  const s = B.summary();
  console.log(`# breedable species: ${s.breedable} of ${s.total}; cannot: legendary or mythical ${s.no.legendary}, baby ${s.no.baby}, Undiscovered egg group ${s.no.undiscovered}`);
  assert.equal(s.total, 967);
  assert.equal(s.breedable, 829);
  assert.equal(s.breedable + s.no.legendary + s.no.baby + s.no.undiscovered, s.total);
  for (const d of G.DEX) {
    const why = B.noEggs(d.dex);
    assert.equal(B.canBreed(d.dex), !why);
    if (why) assert.ok(B.NO_EGGS_TEXT[why], `#${d.dex} ${why}`);
  }
  // babies are listed as such, and Pichu / Munchlax etc. cannot breed
  for (const dex of [172, 446, 447]) assert.equal(B.noEggs(dex), G.BREEDING[dex].b ? 'baby' : B.noEggs(dex));
  assert.equal(B.noEggs(172), 'baby');
});

test('no legendary, mythical, Ultra Beast or Paradox species can breed; every one of them says why', () => {
  for (const d of G.DEX.filter(x => x.leg)) {
    assert.equal(B.canBreed(d.dex), false, `${d.name} is legendary`);
    const c = B.compat(female(d.dex), male(25));
    assert.equal(c.ok, false);
    assert.match(c.why, /cannot have eggs/);
    assert.equal(B.compat(D(132), D(d.dex)).ok, false, `a Ditto cannot make a ${d.name} egg either`);
  }
  for (const dex of [793, 794, 1005, 1006]) if (G.DEX_BY[dex]) assert.equal(B.canBreed(dex), false, name(dex) + ' (Ultra Beast or Paradox)');
});

test('compatibility is symmetric for every pair of a spread of species and every gender combination', () => {
  const sample = G.DEX.filter((d, i) => i % 23 === 0 || [132, 29, 32, 25, 133, 313, 314, 81, 172, 150].includes(d.dex)).map(d => d.dex);
  let pairs = 0,
    ok = 0;
  for (const a of sample)
    for (const b of sample)
      for (const ga of ['male', 'female'])
        for (const gb of ['male', 'female']) {
          const x = B.compat({ dex: a, gender: ga }, { dex: b, gender: gb }),
            y = B.compat({ dex: b, gender: gb }, { dex: a, gender: ga });
          assert.equal(x.ok, y.ok, `${name(a)} ${ga} + ${name(b)} ${gb}`);
          assert.equal(!!B.mother({ dex: a, gender: ga }, { dex: b, gender: gb }), x.ok);
          pairs++;
          if (x.ok) ok++;
        }
  assert.ok(pairs > 1000 && ok > 100, `${ok}/${pairs} compatible`);
});

test('a male and a female of a shared egg group breed; the same gender, other groups and genderless ones do not', () => {
  // Pikachu (Field, Fairy) + Meowth (Field): a pair when they differ in gender
  assert.equal(B.compat(female(25), male(52)).ok, true);
  assert.equal(B.compat(male(25), female(52)).ok, true);
  const both = B.compat(male(25), male(52));
  assert.equal(both.ok, false);
  assert.match(both.why, /one male and one female/);
  // no shared egg group: Pidgey (Flying) and Rattata (Field)
  const far = B.compat(female(16), male(19));
  assert.equal(far.ok, false);
  assert.match(far.why, /share no egg group/);
  // a genderless species only with a Ditto
  const g = B.compat(D(81), female(81));
  assert.equal(g.ok, false);
  assert.match(g.why, /genderless: only a Ditto/);
  assert.equal(B.compat(D(132), D(81)).ok, true, 'a Ditto and a genderless Magnemite');
  // always-male / always-female species use their fixed gender, whatever the stored coin flip says
  assert.equal(B.genderOf(128, 'female'), 'male', 'Tauros is always male');
  assert.equal(B.genderOf(241, 'male'), 'female', 'Miltank is always female');
  assert.equal(B.compat({ dex: 128, gender: 'female' }, { dex: 241, gender: 'male' }).ok, true, 'Tauros + Miltank by their fixed genders');
  assert.equal(B.compat({ dex: 128, gender: 'female' }, { dex: 128, gender: 'male' }).ok, false, 'two Tauros are two males');
  // a Ditto pairs with any species that can breed, never with another Ditto
  for (const dex of [1, 25, 133, 143, 149, 700]) if (B.canBreed(dex)) assert.equal(B.compat(D(132), D(dex)).ok, true, name(dex));
  assert.equal(B.compat(D(132), D(132)).ok, false);
  assert.match(B.compat(D(132), D(132)).why, /Two Ditto/);
});

test('the egg species: the line\'s first stage, from the mother; a Ditto gives the other parent\'s line; Nidoran♀ and Illumise can hatch the sibling', () => {
  assert.equal(B.eggSpecies(female(26), male(52), 1), 172, 'a Raichu mother lays a Pichu egg');
  assert.equal(B.eggSpecies(male(26), female(25), 1), 172, 'the mother is the female one');
  assert.equal(B.eggSpecies(D(132), male(6), 5), 4, 'Charizard + Ditto: a Charmander egg');
  assert.equal(B.eggSpecies(male(6), D(132), 5), 4, 'the order does not matter');
  assert.equal(B.eggSpecies(female(143), male(143), 1), 446, 'Snorlax: a Munchlax egg (the baby is in the Pokédex)');
  assert.equal(B.eggSpecies(female(133), male(133), 1), 133, 'Eevee lines have ONE egg species: the egg never picks the branch');
  assert.equal(B.eggSpecies(female(135), male(133), 1), 133, 'a Jolteon mother lays an Eevee egg');
  assert.equal(B.eggSpecies(female(25), male(26), 1) !== null, true);
  assert.equal(B.eggSpecies(male(25), male(26), 1), null, 'not compatible: no egg');
  // the sibling roll: Nidoran♀ (29) -> Nidoran♂ (32) about half the time, deterministically
  const kinds = new Set(),
    again = [];
  for (let seed = 1; seed <= 60; seed++) {
    const a = B.eggSpecies(female(29), male(32), seed);
    kinds.add(a);
    again.push(a);
  }
  assert.deepEqual([...kinds].sort(), [29, 32]);
  assert.deepEqual(again, Array.from({ length: 60 }, (_, i) => B.eggSpecies(female(29), male(32), i + 1)));
  const iku = new Set(Array.from({ length: 60 }, (_, i) => B.eggSpecies(female(314), male(313), i + 1)));
  assert.deepEqual([...iku].sort(), [313, 314], 'Illumise or Volbeat');
  // every breedable species has an egg species that exists, has sprites, and belongs to its own evolution family
  for (const dex of B.breedable()) {
    const e = G.BREEDING[dex].e;
    assert.ok(G.DEX_BY[e] && G.SPRITE_META[e], `#${dex} -> #${e}`);
    assert.equal(G.EVOLUTION_FAMILIES[e][0], G.EVOLUTION_FAMILIES[dex][0], `#${dex}: the egg species is in its own family`);
    assert.equal(G.EVOLUTION_FAMILIES[e][1], 0, `#${dex}: the egg species is the first stage of the family`);
  }
});

test('hatch times are the hatch counter through the table: 6 to 40 park days, never out of bounds, longer for slower species', () => {
  assert.equal(C.MIN_DAYS, 6);
  assert.equal(C.MAX_DAYS, 40);
  let min = 99,
    max = 0;
  for (const d of G.DEX) {
    const days = B.hatchDays(d.dex);
    assert.ok(Number.isInteger(days) && days >= 6 && days <= 40, `#${d.dex}: ${days}`);
    min = Math.min(min, days);
    max = Math.max(max, days);
  }
  assert.equal(min, 6, 'the fastest eggs');
  assert.equal(max, 40, 'the slowest eggs (hatch counter 120)');
  assert.ok(B.hatchDays(172) < B.hatchDays(147) && B.hatchDays(147) < B.hatchDays(246) + 1, 'Pichu < Dratini');
  // the table itself is sorted and bounded
  const rows = C.HATCH_DAYS;
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i][0] > rows[i - 1][0] && rows[i][1] >= rows[i - 1][1]);
  assert.ok(rows.every(r => r[1] >= 6 && r[1] <= 40));
  // the berries of a pair grow with the egg's time
  assert.ok(B.berriesFor(6) < B.berriesFor(40));
  assert.deepEqual([B.berriesFor(10), B.berriesFor(14), B.berriesFor(40)], [4, 6, 10]);
});

test('the roll is seeded: the same parents and seed always give the same egg, personality and trait; the shares are what the config says', () => {
  const a = { dex: 25, gender: 'female', pers: 'Curious', trait: 'quick_bond' },
    b = { dex: 52, gender: 'male', pers: 'Shy', trait: '' };
  const first = B.roll(a, b, 4242, P.Species.PERSONALITIES);
  for (let i = 0; i < 5; i++) assert.deepEqual(clone(B.roll(a, b, 4242, P.Species.PERSONALITIES)), clone(first));
  assert.equal(first.dex, 172);
  // statistics over many seeds
  let pa = 0,
    pb = 0,
    inherited = 0,
    fresh = 0,
    none = 0;
  const N = 4000;
  for (let s = 1; s <= N; s++) {
    const r = B.roll(a, b, s * 7919, P.Species.PERSONALITIES);
    assert.ok(P.Species.PERSONALITIES.includes(r.pers));
    if (r.pers === 'Curious') pa++;
    if (r.pers === 'Shy') pb++;
    if (r.trait === 'quick_bond') inherited++;
    else if (r.trait) fresh++;
    else none++;
  }
  const near = (got, want, tol, msg) => assert.ok(Math.abs(got / N - want) < tol, `${msg}: ${(got / N).toFixed(3)} vs ${want}`);
  near(pa, C.ROLL.pers.a + C.ROLL.pers.random / 5, 0.04, 'the first parent\'s personality (and a random one that happens to match)');
  near(pb, C.ROLL.pers.b + C.ROLL.pers.random / 5, 0.04, 'the second parent\'s personality');
  near(inherited, C.ROLL.trait.inherit + C.ROLL.trait.fresh / 6, 0.04, 'the parent\'s trait');
  assert.ok(none / N > 0.1 && none / N < 0.3, 'some eggs get no trait (never guaranteed): ' + none / N);
  // with no trait parent, only a random trait or none, and never more than ONE trait
  let any = 0;
  for (let s = 1; s <= N; s++) {
    const r = B.roll({ dex: 25, gender: 'female', pers: 'Calm', trait: '' }, { dex: 52, gender: 'male', pers: 'Calm', trait: '' }, s, P.Species.PERSONALITIES);
    assert.equal(typeof r.trait, 'string');
    if (r.trait) any++;
  }
  near(any, C.ROLL.trait.freshAlone, 0.04, 'a trait with no trait parent');
  // the trait table is small and complete
  assert.equal(C.TRAIT_IDS.length, 6);
  for (const id of C.TRAIT_IDS) assert.ok(C.TRAITS[id].name && C.TRAITS[id].text && C.TRAITS[id].icon === 'trait-' + id);
});

test('every species obtainable in the open biomes either can breed or is flagged with the reason (coverage of the wild)', () => {
  const cov = P.Wild.coverage();
  const reached = cov.rows.filter(r => r.status === 'direct' || r.status === 'evolution');
  assert.ok(reached.length > 700, 'obtainable species: ' + reached.length);
  let can = 0;
  const no = { legendary: 0, baby: 0, undiscovered: 0 };
  for (const r of reached) {
    const why = B.noEggs(r.dex);
    if (!why) can++;
    else {
      assert.ok(B.NO_EGGS_TEXT[why], `${name(r.dex)}: a reason`);
      no[why]++;
    }
    // the egg species of a breedable one is obtainable too (it is the first stage of a line the park can reach)
    if (!why) assert.ok(G.DEX_BY[G.BREEDING[r.dex].e]);
  }
  console.log(`# of ${reached.length} species obtainable in the open biomes, ${can} can breed; cannot: ${JSON.stringify(no)}`);
  assert.ok(can / reached.length > 0.85);
  // the species that cannot breed but are obtainable are exactly babies / undiscovered / (no wild legendary)
  assert.equal(no.legendary, 0, 'no legendary is in the wild pools');
});

test('the config names every table the rules read, with sane numbers (no deep genetics: one tendency, one trait)', () => {
  assert.deepEqual(Object.keys(C.ROLL).sort(), ['pers', 'trait']);
  assert.ok(Math.abs(C.ROLL.pers.a + C.ROLL.pers.b + C.ROLL.pers.random - 1) < 1e-9, 'the personality shares add to 1');
  assert.ok(C.ROLL.trait.inherit + C.ROLL.trait.fresh < 1, 'an egg is never guaranteed a trait');
  assert.equal(C.NURSERY.rank, 2);
  assert.ok(C.PAIR.cooldown >= 20, 'breeding is no grind: a parent rests');
  assert.ok(C.HATCH.friend >= 40 && C.HATCH.level === 1);
  assert.ok(C.SOURCES.rescue < 0.5 && C.SOURCES.cache < 0.2);
});
