// Headless tests of the DIALOGUE of the favourite partner feature (design doc 6.2): the tables (js/park/dialogue-config.js) and their self-check, the pure
// choice of a line (js/park/dialogue.js), the session side (js/park/talk.js: cooldowns, the per-minute cap, the memory, the queue), the speech bubbles
// (js/park/bubbles.js) and the wiring of the events the rules raise.
//   node --test tests/park-bond-dialogue.test.cjs
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');
const clone = fx.clone;

const G = fx.boot();
const P = G.Park,
  D = P.Dialogue,
  C = P.DialogueConfig,
  B = P.BondConfig,
  Tk = P.Talk;
const same = (a, b, m) => assert.deepStrictEqual(clone(a), clone(b), m);

let clockT = 1e6;
beforeEach(() => {
  Tk.reset();
  P.Bubbles && P.Bubbles.clear && P.Bubbles.clear();
  clockT = 1e6;
  Tk.setClock(() => clockT);
});

function game() {
  const p = P.create(7, 'Calm');
  Object.assign(p, { rep: 100, coins: 9000, berries: 300 });
  return p;
}
const rec = (o = {}) => Object.assign({ id: 3, dex: 25, pers: 'Shy', friend: 75, nick: 'Bolt' }, o);

// ---------------------------------------------------------------- the tables ----------------------------------------------------------------

test('the self-check of the tables passes: lengths, placeholders, forbidden words, duplicates, cell sizes, moment scripts, weather and types', () => {
  const r = D.check();
  same(r.errors, []);
  assert.equal(r.ok, true);
});

test('every (personality, tone group, event) cell has enough lines: 3 for the common events, 2 for the rare ones', () => {
  const { cells, voiceLines } = D.counts();
  same(Object.keys(cells).sort(), ['Calm', 'Curious', 'Energetic', 'Protective', 'Shy']);
  let common = 0,
    rare = 0;
  for (const [pers, evs] of Object.entries(cells)) {
    for (const [ev, groups] of Object.entries(evs)) {
      const isCommon = !!C.EVENTS[ev].common;
      same(Object.keys(groups), isCommon ? ['a', 'b', 'c'] : ['lo', 'hi'], `${pers}.${ev} groups`);
      for (const [g, n] of Object.entries(groups)) {
        assert.ok(n >= (isCommon ? 3 : 2), `${pers}.${ev}.${g}: ${n}`);
        isCommon ? common++ : rare++;
      }
    }
  }
  assert.equal(common, 5 * 6 * 3, 'six common events in three tone groups for each of five personalities');
  assert.equal(rare, 5 * 15 * 2, 'fifteen rare events in two tone groups');
  assert.ok(voiceLines >= 500, 'lines of the personality voices: ' + voiceLines);
});

test('the events asked for by the design are all there: tap, greet, work, rest, weather, return (complete / retreat / tired), rescue, catch, hatch, evolve, request, gift, upkeep, store, withdraw, release, shiny, legend', () => {
  for (const e of ['tap', 'greet', 'work', 'rest', 'weather', 'return', 'return_retreat', 'return_tired', 'rescue', 'catch', 'hatch', 'evolve_pre', 'evolve', 'request', 'gift', 'upkeep', 'store', 'withdraw', 'release', 'shiny', 'legend'])
    assert.ok(C.EVENTS[e], e);
  same(C.PERSONALITIES, ['Curious', 'Calm', 'Energetic', 'Shy', 'Protective']);
  same(C.PERSONALITIES, P.Species.PERSONALITIES, 'the same five personalities as the park');
});

test('flavour tables: eighteen types with two lines each, the weather kinds with three, a few species, and every weather id of every biome has a kind', () => {
  const types = [...new Set(G.DEX.flatMap(d => d.types))];
  assert.equal(types.length, 18);
  for (const t of types) assert.ok(C.TYPES[t] && C.TYPES[t].length >= 2, t);
  for (const k of Object.keys(C.WEATHER_WORD)) assert.ok(C.WEATHER[k].length >= 3, k);
  for (const b of P.Biomes.LIST) for (const w of b.weather) assert.ok(C.WEATHER_KIND[w.id], `${b.id} ${w.id}`);
  assert.ok(Object.keys(C.SPECIES).length >= 10);
  for (const dex of [1, 4, 7, 25, 133, 152, 155, 158, 252, 255, 258]) assert.ok(C.SPECIES[dex], 'dex ' + dex);
});

test('the check really catches problems (a long line, a stray placeholder, a forbidden word, a duplicate, a short cell)', () => {
  const saved = clone(C.VOICES.Calm.tap.a);
  const savedMom = C.MOMENTS.Calm[1];
  try {
    C.VOICES.Calm.tap.a = ['x'.repeat(91), 'Hello {nope}.', 'You abandoned me.', 'Hello there.', 'Hello there.'];
    const errs = D.check().errors.join('\n');
    assert.match(errs, /91 characters/);
    assert.match(errs, /placeholder \{nope\}/);
    assert.match(errs, /forbidden word "abandon"/);
    assert.match(errs, /duplicate line/);
    C.VOICES.Calm.tap.a = ['One.', 'Two.'];
    assert.match(D.check().errors.join('\n'), /Calm\.tap\.a: 2 lines \(needs 3\)/);
    C.MOMENTS.Calm[1] = ['~Short.', 'Too short.', 'Yes.'];
    assert.match(D.check().errors.join('\n'), /MOMENTS\.Calm\.1: \d+ words/);
  } finally {
    C.VOICES.Calm.tap.a = saved;
    C.MOMENTS.Calm[1] = savedMom;
  }
  assert.equal(D.check().ok, true);
});

test('no line names another game, a brand, a real person or a harsh guilt trip, and every line is short and ends like a sentence', () => {
  const all = [];
  for (const pers of Object.values(C.VOICES)) for (const ev of Object.values(pers)) for (const g of Object.values(ev)) all.push(...g);
  for (const l of Object.values(C.ABOUT_PARTNER).flat()) all.push(l);
  for (const l of Object.values(C.WEATHER).flat()) all.push(l);
  for (const l of Object.values(C.TYPES).flat()) all.push(l);
  for (const l of Object.values(C.SPECIES).flat()) all.push(l);
  for (const l of Object.values(C.MOMENTS).flatMap(m => Object.values(m).flat())) all.push(l.replace(/^~/, ''));
  assert.ok(all.length >= 700, 'lines in all: ' + all.length);
  const bad = /pok[eé]mon|nintendo|trainer|mario|zelda|survivor|abandon|forsak|neglect|hate you|never come|you left me|punish|guilt/i;
  for (const l of all) {
    assert.ok(l.length <= 90, l);
    assert.ok(!bad.test(l), l);
    assert.ok(/[.!?]$/.test(l), 'ends like a sentence: ' + l);
  }
  assert.equal(new Set(all.map(D.idOf)).size, all.length, 'no two lines are the same');
});

// ---------------------------------------------------------------- the choice of a line ----------------------------------------------------------------

test('a line is a pure function of (resident id, day, event, counter): the same inputs always give the same line, and the inputs change it', () => {
  const r = rec();
  const a = D.line(r, 'tap', { day: 4, counter: 2 });
  same(D.line(r, 'tap', { day: 4, counter: 2 }), a);
  const seen = new Set();
  for (let n = 0; n < 40; n++) seen.add(D.line(r, 'tap', { day: 4, counter: n }).id);
  assert.ok(seen.size >= 4, 'the counter varies the line: ' + seen.size);
  const days = new Set();
  for (let d = 0; d < 40; d++) days.add(D.line(r, 'greet', { day: d, counter: 0 }).id);
  assert.ok(days.size >= 3, 'the day varies it: ' + days.size);
  const ids = new Set();
  for (let i = 1; i < 40; i++) ids.add(D.line(rec({ id: i }), 'tap', { day: 4, counter: 0 }).id);
  assert.ok(ids.size >= 4, 'so does the resident: ' + ids.size);
  assert.equal(D.line(r, 'nonsense'), null);
  assert.equal(D.line(null, 'tap'), null);
});

test('the tone follows the bond tier: tier 0 is polite and unsure (group a / lo), tier 1-2 warm, tier 3 playful and trusting (group c / hi)', () => {
  same([0, 1, 2, 3].map(t => D.groupFor('tap', t)), ['a', 'b', 'b', 'c']);
  same([0, 1, 2, 3].map(t => D.groupFor('hatch', t)), ['lo', 'lo', 'hi', 'hi']);
  for (const pers of C.PERSONALITIES) {
    const r = rec({ pers });
    for (let tier = 0; tier <= 3; tier++) {
      const l = D.line(r, 'return', { tier, day: 1, counter: 0 });
      assert.equal(l.group, ['a', 'b', 'b', 'c'][tier]);
      assert.equal(l.tier, tier);
      assert.ok(C.VOICES[pers].return[l.group].some(t => D.idOf(t) === l.id) || l.src !== 'voice');
    }
  }
  // the tier is read from the friendship when it is not given
  assert.equal(D.line(rec({ friend: 10 }), 'return').tier, 0);
  assert.equal(D.line(rec({ friend: 40 }), 'return').tier, 1);
  assert.equal(D.line(rec({ friend: 70 }), 'return').tier, 2);
  assert.equal(D.line(rec({ friend: 100 }), 'return').tier, 3);
});

test('never the same line twice in a row: 1000 selections for every personality, tier and event show variety and no immediate repeat', () => {
  for (const pers of C.PERSONALITIES)
    for (const tier of [0, 1, 2, 3])
      for (const event of Object.keys(C.EVENTS)) {
        const s = D.simulate(rec({ pers, dex: 25 }), event, 200, { tier, partner: { id: 99, dex: 4 }, kind: 'rain', vars: { park: 'Meadow Park', item: 'berry', n: 3 } });
        assert.equal(s.immediateRepeats, 0, `${pers} tier ${tier} ${event}`);
        assert.ok(s.distinct >= (C.EVENTS[event].common ? 3 : 2), `${pers} tier ${tier} ${event}: ${s.distinct} different lines`);
      }
  const big = D.simulate(rec(), 'tap', 1000, { partner: { id: 9, dex: 4 } });
  assert.equal(big.n, 1000);
  assert.equal(big.immediateRepeats, 0);
  assert.ok(big.distinct >= 6, 'variety of a tap: ' + big.distinct);
  // a pool of two with a memory that holds both still never repeats the last one
  const r = rec({ pers: 'Calm', friend: 100 });
  let mem = [];
  let prev = null;
  for (let i = 0; i < 100; i++) {
    const l = D.line(r, 'store', { counter: i, mem });
    assert.notEqual(l.id, prev);
    prev = l.id;
    mem = D.remember(mem, l.id);
  }
});

test('the memory keeps the last six ids, newest last, with no duplicates', () => {
  let m = [];
  for (const id of 'abcdefgh'.split('')) m = D.remember(m, id);
  same(m, ['c', 'd', 'e', 'f', 'g', 'h']);
  same(D.remember(['a', 'b', 'c'], 'a'), ['b', 'c', 'a']);
  same(D.remember(undefined, 'x'), ['x']);
});

test('placeholders are filled: the name (nickname or species), the park, the weather, the item, the count and the partner; none is left over', () => {
  const r = rec({ nick: 'Zed' });
  for (const pers of C.PERSONALITIES)
    for (const event of Object.keys(C.EVENTS))
      for (let tier = 0; tier <= 3; tier++)
        for (let n = 0; n < 12; n++) {
          const l = D.line(Object.assign({}, r, { pers }), event, { tier, counter: n, day: n, partner: { id: 9, dex: 4, nick: 'Ember' }, kind: 'storm', vars: { park: 'Reed Park', item: 'Oran berry', n: 4 } });
          assert.ok(!/[{}]/.test(l.text), l.text);
          assert.ok(l.text.length <= 90 + 16 + 20 + 12, l.text);
        }
  // the weather word follows the kind, the park name is the park's own
  let sawWeather = false,
    sawPark = false;
  for (let n = 0; n < 200; n++) {
    const l = D.line(rec({ pers: 'Calm', dex: 143 }), 'weather', { tier: 1, counter: n, kind: 'rain', vars: { park: 'Reed Park' } });
    if (l.text.includes('rain')) sawWeather = true;
    if (l.text.includes('Reed Park')) sawPark = true;
  }
  assert.ok(sawWeather && sawPark);
  // without the data a sensible default is used (never an empty word or a brace)
  assert.ok(!/[{}]/.test(D.line(rec(), 'gift', { tier: 2 }).text));
  assert.equal(D.fill('Hi {name} in {park}', { name: 'A' }), 'Hi A in the park');
});

test('flavour: a starter has lines of its own, any other species its type lines, about one time in four; a line about the partner only for a friend of it', () => {
  const count = (r, o) => {
    const by = { voice: 0, species: 0, type: 0, partner: 0, weather: 0 };
    for (let n = 0; n < 800; n++) by[D.line(r, 'tap', Object.assign({ counter: n, day: 2 }, o)).src]++;
    return by;
  };
  const pika = count(rec({ dex: 25 }), { tier: 0 });
  assert.ok(pika.species > 800 * 0.15 && pika.species < 800 * 0.35, 'species flavour about 1 in 4: ' + pika.species);
  assert.equal(pika.type, 0);
  const snorlax = count(rec({ dex: 143 }), { tier: 0 });
  assert.ok(snorlax.type > 800 * 0.15 && snorlax.type < 800 * 0.35, 'type flavour about 1 in 4: ' + snorlax.type);
  assert.equal(snorlax.species, 0);
  assert.equal(count(rec({ dex: 143 }), { tier: 2 }).partner, 0, 'nobody to talk about');
  assert.equal(count(rec({ dex: 143 }), { tier: 0, partner: { id: 9, dex: 4 } }).partner, 0, 'a stranger does not talk about the partner');
  const friend = count(rec({ dex: 143 }), { tier: 2, partner: { id: 9, dex: 4, nick: 'Ember' } });
  assert.ok(friend.partner > 800 * 0.1 && friend.partner < 800 * 0.4, 'a friend mentions the partner: ' + friend.partner);
  assert.equal(count(rec({ id: 9, dex: 143 }), { tier: 2, partner: { id: 9, dex: 4 } }).partner, 0, 'the partner never talks about itself');
  // a weather line is a weather line
  let w = 0;
  for (let n = 0; n < 400; n++) if (D.line(rec(), 'weather', { counter: n, kind: 'fog', tier: 1 }).src === 'weather') w++;
  assert.ok(w > 100 && w < 300, 'about half of the weather lines are about the weather itself: ' + w);
});

test('bond moment scripts: three tiers for each personality, 3 or 4 lines, about 40 words, the first one narration, the name filled; the memories are regenerated from the table', () => {
  for (const pers of C.PERSONALITIES)
    for (const tier of [1, 2, 3]) {
      const m = D.moment(rec({ pers, nick: 'Pip' }), tier);
      assert.ok(m.lines.length >= 3 && m.lines.length <= 4, `${pers} ${tier}`);
      assert.ok(m.words >= 30 && m.words <= 60, `${pers} ${tier}: ${m.words} words`);
      assert.equal(m.lines[0].narr, true);
      assert.ok(m.lines.slice(1).every(l => !l.narr));
      assert.equal(m.title, 'A moment with Pip');
      assert.ok(m.lines.some(l => l.text.includes('Pip')));
      assert.equal(m.history, C.HISTORY[tier]);
    }
  assert.equal(D.moment(rec(), 0), null);
  assert.equal(D.moment(rec(), 4), null);
  assert.equal(C.HISTORY[2], 'Became close friends with the player');
  const mems = D.memories(rec({ memories: [{ tier: 2, day: 9 }, { tier: 1, day: 3 }, { tier: 9, day: 1 }] }));
  same(mems.map(m => [m.tier, m.day]), [[1, 3], [2, 9]], 'sorted, unknown tiers dropped, texts from the table');
  assert.ok(mems.every(m => m.lines.length >= 3));
});

// ---------------------------------------------------------------- the session ----------------------------------------------------------------

test('Talk.say: a line for a resident is queued for the screens; an unknown resident or event says nothing; take() empties the queue', () => {
  const p = game();
  const r = p.residents[0];
  const e = Tk.say(p, 'tap', r.id);
  assert.ok(e && e.text && e.rid === r.id && e.event === 'tap' && e.name);
  assert.equal(Tk.waiting(), 1);
  const got = Tk.take(clockT);
  assert.equal(got.length, 1);
  assert.equal(got[0].text, e.text);
  assert.equal(Tk.waiting(), 0);
  assert.equal(Tk.say(p, 'tap', 99999), null);
  assert.equal(Tk.say(p, 'nonsense', r.id), null);
  assert.equal(Tk.note(p, 'tap', 99999), null, 'note never throws');
  // a stale line is dropped
  Tk.say(p, 'rest', r.id);
  clockT += B.BUBBLE.staleMs + 1;
  assert.equal(Tk.take(clockT).length, 0);
});

test('a tap on the same resident is answered again only after its cooldown (a few seconds); another resident is not held back', () => {
  const p = game();
  const [a, b] = p.residents;
  assert.ok(Tk.say(p, 'tap', a.id));
  assert.equal(Tk.say(p, 'tap', a.id), null, 'right away: no');
  assert.ok(Tk.tapWait(a.id) > 0 && Tk.tapWait(a.id) <= B.TALK.tapCooldownMs);
  assert.ok(Tk.say(p, 'tap', b.id), 'another resident answers');
  clockT += B.TALK.tapCooldownMs - 1;
  assert.equal(Tk.say(p, 'tap', a.id), null);
  clockT += 2;
  assert.ok(Tk.say(p, 'tap', a.id));
  assert.equal(Tk.tapWait(a.id), B.TALK.tapCooldownMs);
  assert.equal(B.TALK.tapCooldownMs >= 2000 && B.TALK.tapCooldownMs <= 6000, true, 'a few seconds');
});

test('unasked chatter is capped per minute for the whole park (the scene is never noisy); a tap and the player\'s own actions are always answered', () => {
  const p = game();
  const ids = p.residents.map(r => r.id);
  let said = 0;
  for (let i = 0; i < 12; i++) if (Tk.say(p, 'rest', ids[i % ids.length], { ambient: true })) said++;
  assert.equal(said, B.BUBBLE.cap, 'at most ' + B.BUBBLE.cap + ' a minute');
  assert.ok(Tk.windowCount(clockT) === B.BUBBLE.cap);
  assert.ok(Tk.say(p, 'tap', ids[0]), 'a tap is still answered');
  assert.ok(Tk.say(p, 'gift', ids[1], { item: 'berry' }), 'so is a gift');
  clockT += B.TALK.windowMs + 1;
  assert.equal(Tk.windowCount(clockT), 0, 'the window slides');
  assert.ok(Tk.say(p, 'rest', ids[0], { ambient: true }));
});

test('the memory of the everyday chatter lives in the save (resident.mem, at most six ids, never twice in a row); a goodbye leaves the record untouched', () => {
  const p = game();
  const r = p.residents[0];
  let prev = null;
  for (let i = 0; i < 120; i++) {
    clockT += B.TALK.tapCooldownMs + 1;
    const e = Tk.say(p, 'tap', r.id);
    assert.ok(e);
    assert.notEqual(e.id, prev, 'not the same line twice in a row');
    prev = e.id;
    assert.ok(r.mem.length <= B.TALK.memory);
    assert.equal(r.mem[r.mem.length - 1], e.id);
  }
  // after a "reload" (a fresh session) the saved memory still keeps the next line different
  const last = r.mem[r.mem.length - 1];
  Tk.reset();
  clockT += 10000;
  for (let i = 0; i < 30; i++) {
    Tk.reset();
    r.mem = [last];
    clockT += 5000;
    assert.notEqual(Tk.say(p, 'tap', r.id).id, last);
  }
  // a goodbye does not write anything into the record
  const before = clone(r);
  Tk.say(p, 'store', r.id);
  Tk.say(p, 'release', r.id);
  same(r, before);
});

test('deterministic per (resident, day, event, counter): two sessions with the same history say the same things', () => {
  const p0 = game();
  const session = at => {
    const q = clone(p0);
    Tk.reset();
    clockT = at;
    const out = [];
    for (let i = 0; i < 25; i++) {
      clockT += 4000;
      out.push(Tk.say(q, i % 3 ? 'tap' : 'rest', q.residents[i % 3].id).text);
    }
    return out;
  };
  same(session(5e6), session(9e6), 'the clock does not matter, only (resident, day, event, counter) and the memory');
  assert.equal(session(5e6).length, 25);
});

// ---------------------------------------------------------------- one bubble at a time ----------------------------------------------------------------

test('the scene shows one bubble at a time: a new line waits (a tap takes the place), a stale one is dropped, the queue is short', () => {
  const Bu = P.Bubbles;
  const e = (rid, text, prio, at) => ({ rid, text, prio, at, event: 'x', name: 'N' });
  assert.equal(Bu.current(), null);
  Bu.show(e(1, 'First line.', 1, 1000), 1000);
  assert.equal(Bu.current().text, 'First line.');
  Bu.show(e(2, 'Second line.', 1, 1000), 1000);
  assert.equal(Bu.current().text, 'First line.', 'one at a time');
  assert.equal(Bu.queued(), 1);
  Bu.show(e(3, 'A tap.', 3, 1100), 1100);
  assert.equal(Bu.current().text, 'A tap.', 'a tap takes the place at once');
  // the queue is bounded
  for (let i = 0; i < 10; i++) Bu.show(e(4, 'Spam ' + i + '.', 1, 1100), 1100);
  assert.ok(Bu.queued() <= B.BUBBLE.queueMax);
  // the bubble ends, the next fresh one starts
  Bu.update(1100 + B.BUBBLE.showMs + 1);
  assert.ok(Bu.current() && /^Spam/.test(Bu.current().text) && Bu.current().start >= 1100 + B.BUBBLE.showMs);
  // stale lines never start
  Bu.clear();
  Bu.show(e(1, 'Now.', 1, 5000), 5000);
  Bu.show(e(2, 'Old.', 1, 5000), 5000);
  Bu.update(5000 + B.BUBBLE.showMs + B.BUBBLE.staleMs + 5);
  assert.equal(Bu.current(), null);
  assert.equal(Bu.show({ rid: 1, text: '' }), false);
});

test('a bubble draws on a canvas: wrapped text with a tail, over the speaker; nothing when the speaker is off screen; still with calm', () => {
  const Bu = P.Bubbles;
  const calls = [];
  const ctx = new Proxy({}, { get: (t, k) => (k === 'measureText' ? s => ({ width: String(s).length * 6 }) : (...a) => (calls.push([k, ...a]), undefined)), set: (t, k, v) => (calls.push(['set', k, v]), true) });
  Bu.show({ rid: 7, text: 'This is a rather long line that has to wrap across several rows of the bubble.', prio: 2, at: 100 }, 100);
  assert.equal(Bu.draw(ctx, { w: 800, h: 600 }, () => null, 200), false, 'the speaker is not in the scene');
  assert.equal(Bu.draw(ctx, { w: 800, h: 600 }, () => ({ x: 300, y: 300 }), 300), true);
  const texts = calls.filter(c => c[0] === 'fillText').map(c => c[1]);
  assert.ok(texts.length >= 2, 'wrapped into rows: ' + texts.length);
  assert.equal(texts.join(' '), 'This is a rather long line that has to wrap across several rows of the bubble.');
  assert.ok(calls.some(c => c[0] === 'set' && c[1] === 'font' && String(c[2]).includes('13px')), 'the readable font of the game');
  assert.ok(calls.some(c => c[0] === 'quadraticCurveTo'), 'rounded');
  assert.ok(calls.some(c => c[0] === 'lineTo'), 'with a tail');
  // calm: no float (the same place at any age), full opacity
  const ys = [];
  const mk = () => new Proxy({}, { get: (t, k) => (k === 'measureText' ? s => ({ width: String(s).length * 6 }) : k === 'fillText' ? (s, x, y) => ys.push(y) : () => {}), set: () => true });
  const had = G.Settings;
  G.Settings = { get: k => k === 'calm' };
  try {
    Bu.clear();
    Bu.show({ rid: 7, text: 'Short.', prio: 2, at: 1000 }, 1000);
    Bu.draw(mk(), { w: 800, h: 600 }, () => ({ x: 300, y: 300 }), 1100);
    Bu.draw(mk(), { w: 800, h: 600 }, () => ({ x: 300, y: 300 }), 3500);
    assert.equal(ys[0], ys[1], 'with calm the bubble does not float');
  } finally {
    G.Settings = had;
  }
});

test('a bubble in another language: the sentence is translated BEFORE it is wrapped, Chinese breaks between characters (a closing mark never starts a row), and no row is translated again', () => {
  const Bu = P.Bubbles;
  const had = G.I18n;
  const seen = [];
  const raw = [];
  // a translator that only knows this sentence, and a canvas that records what is drawn through rawCanvas
  const tr = { 'Hello there, friend. This is a rather long line.': '你好呀，朋友。这是一句相当长的话，需要换成好几行来显示才行。' };
  G.I18n = {
    lang: 'zh-Hans',
    t: s => (seen.push(s), tr[s] || s),
    rawCanvas: (ctx, method, s, ...a) => (raw.push([method, s]), method === 'measureText' ? { width: String(s).length * 12 } : undefined)
  };
  try {
    const ctx = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => { throw new Error('a row must be measured without a second translation'); } : k === 'fillText' ? () => { throw new Error('a row must be drawn without a second translation'); } : () => {}), set: () => true });
    Bu.clear();
    Bu.show({ rid: 3, text: 'Hello there, friend. This is a rather long line.', prio: 2, at: 100 }, 100);
    assert.equal(Bu.draw(ctx, { w: 800, h: 600 }, () => ({ x: 300, y: 300 }), 300), true);
    assert.deepEqual(seen, ['Hello there, friend. This is a rather long line.'], 'the whole sentence is asked once');
    const rows = raw.filter(c => c[0] === 'fillText').map(c => c[1]);
    assert.ok(rows.length >= 2, 'wrapped into rows: ' + rows.length);
    assert.equal(rows.join(''), tr['Hello there, friend. This is a rather long line.'], 'the rows are the translated sentence, with no space invented');
    for (const r of rows.slice(1)) assert.doesNotMatch(r, /^[，。！？、：；）”]/, 'a closing mark does not start a row: ' + r);
    for (const r of rows) assert.ok(r.length * 12 <= P.BondConfig.BUBBLE.maxWidth + 12, 'a row fits the bubble: ' + r);
    // English: untouched, the context's own measure and draw are used
    G.I18n = { lang: 'en', t: () => { throw new Error('English is never translated'); } };
    const calls = [];
    const ctx2 = new Proxy({}, { get: (t, k) => (k === 'measureText' ? s => ({ width: String(s).length * 6 }) : (...a) => (calls.push([k, ...a]), undefined)), set: () => true });
    Bu.clear();
    Bu.show({ rid: 3, text: 'Short and sweet.', prio: 2, at: 100 }, 100);
    assert.equal(Bu.draw(ctx2, { w: 800, h: 600 }, () => ({ x: 300, y: 300 }), 300), true);
    assert.deepEqual(calls.filter(c => c[0] === 'fillText').map(c => c[1]), ['Short and sweet.']);
  } finally {
    G.I18n = had;
    Bu.clear();
  }
  // the wrap itself: Latin words as before, CJK between characters
  assert.deepEqual(Array.from(Bu.wrap({ measureText: s => ({ width: s.length * 10 }) }, 'aa bb cc dd', 50)), ['aa bb', 'cc dd']);
  assert.deepEqual(Array.from(Bu.wrap({ measureText: s => ({ width: s.length * 10 }) }, '你好吗，朋友。', 40)), ['你好吗，', '朋友。']);
});

// ---------------------------------------------------------------- the events the rules raise ----------------------------------------------------------------

test('wiring: a tap, a return, a hatch, a catch, a gift, Storage (store, withdraw, release) and a request each produce a line', () => {
  const p = game();
  const [a, b, c] = p.residents;
  // tap
  assert.equal(Tk.say(p, 'tap', a.id).event, 'tap');
  Tk.take(clockT);
  // a hatchling and a catch
  const born = P.addResident(p, 133, { from: 'hatched', park: 'p1', friend: 30 });
  const caught = P.addResident(p, 16, { from: 'expedition', park: 'p1' });
  const lines = Tk.take(clockT);
  same(lines.map(l => [l.event, l.rid]), [['hatch', born.id], ['catch', caught.id]]);
  assert.ok(lines.every(l => l.text.length > 0));
  // a shiny newcomer
  const sh = P.addResident(p, 25, { from: 'expedition', park: 'p1', shiny: true });
  same(Tk.take(clockT).map(l => [l.event, l.rid]), [['shiny', sh.id]]);
  // a companion invited from Survivor or the first roster says nothing (no news)
  const comp = P.addResident(p, 19, { from: 'survivor', park: 'p1' });
  assert.equal(Tk.waiting(), 0);
  p.residents = p.residents.filter(r => ![born, caught, sh, comp].includes(r)); // room again for the Storage steps
  // a berry
  assert.equal(P.Evolution.feed(p, a.id).ok, true);
  same(Tk.take(clockT).map(l => [l.event, l.rid]), [['gift', a.id]]);
  // Storage
  const s = P.Storage.store(p, b.id);
  assert.ok(s.ok);
  same(Tk.take(clockT).map(l => [l.event, l.rid]), [['store', b.id]]);
  const w = P.Storage.withdraw(p, s.id, 'p1');
  assert.ok(w.ok, w.why);
  same(Tk.take(clockT).map(l => [l.event, l.rid]), [['withdraw', b.id]]);
  const s2 = P.Storage.store(p, c.id);
  Tk.take(clockT);
  const rel = P.Storage.release(p, s2.id, { confirmLast: true });
  assert.ok(rel.ok);
  same(Tk.take(clockT).map(l => [l.event, l.rid]), [['release', c.id]]);
  // the partner (or the closest friend) remarks on a request and on upkeep
  P.find(p, b.id).friend = 90; // (Storage keeps a copy of the record)
  const r1 = Tk.remark(p, 'request', 'p1', { n: 3 });
  assert.equal(r1.rid, b.id, 'the closest friend of the park speaks');
  P.Partner.choose(p, a.id);
  assert.equal(Tk.remark(p, 'upkeep', 'p1').rid, a.id, 'the partner speaks when it lives there');
});

test('wiring: Expedition.finish makes the partner (or the leader) say how the trip went, by outcome', () => {
  const p = game();
  const team = p.residents.slice(0, 3).map(r => r.id);
  for (const [outcome, event] of [['returned', 'return'], ['retreated', 'return_retreat'], ['exhausted', 'return_tired']]) {
    P.setTeam(p, team);
    assert.equal(P.Expedition.start(p, team, 'p1', 11).ok, true);
    const res = fx.result(G, p, { outcome, stats: { dist: 40, gathers: 2, cleared: 1, rests: 0, encounters: 1 } });
    P.Expedition.finish(p, res);
    const got = Tk.take(clockT).filter(l => l.event.startsWith('return'));
    assert.equal(got.length, 1, outcome);
    assert.equal(got[0].event, event);
    assert.equal(got[0].rid, team[0], 'the leader speaks when there is no partner');
    p.residents.forEach(r => (r.stamina = 10));
  }
  // with a partner on the team it speaks
  P.Partner.choose(p, team[2]);
  assert.equal(P.Expedition.start(p, team, 'p1', 12).ok, true);
  P.Expedition.finish(p, fx.result(G, p, {}));
  assert.equal(Tk.take(clockT).find(l => l.event === 'return').rid, team[2]);
  // a rescue is remarked on too
  p.residents.forEach(r => (r.stamina = 10));
  assert.equal(P.Expedition.start(p, team, 'p1', 13).ok, true);
  P.Expedition.finish(p, fx.result(G, p, { rescued: [{ dex: 133 }] }));
  const ev = Tk.take(clockT).map(l => l.event);
  assert.ok(ev.includes('rescue') && ev.includes('return'), ev.join());
});

test('wiring: the weather remark comes only when the weather CHANGED, from a resident of that park, and quiet chatter comes from a resident that rests or works', () => {
  const p = game();
  const rnd = () => 0;
  // the first look at the weather only remembers it
  assert.equal(Tk.ambient(p, 'p1', { weatherId: 'sun', states: {}, rnd }), null);
  const e = Tk.ambient(p, 'p1', { weatherId: 'drizzle', states: {}, rnd });
  assert.equal(e.event, 'weather');
  assert.ok(e.text.length > 0);
  assert.equal(Tk.ambient(p, 'p1', { weatherId: 'drizzle', states: {}, rnd }), null, 'the same weather is not remarked on twice');
  const r = p.residents[1];
  const rest = Tk.ambient(p, 'p1', { weatherId: 'drizzle', states: { [r.id]: 'rest' }, rnd });
  assert.equal(rest.event, 'rest');
  assert.equal(rest.rid, r.id);
  const work = Tk.ambient(p, 'p1', { weatherId: 'drizzle', states: { [r.id]: 'work' }, rnd });
  assert.equal(work.event, 'work');
  // a resident that is away says nothing
  p.expedition = { team: [r.id] };
  assert.equal(Tk.ambient(p, 'p1', { weatherId: 'drizzle', states: { [r.id]: 'rest' }, rnd }), null);
  p.expedition = null;
  // the park greets
  assert.equal(Tk.greet(p, 'p1').event, 'greet');
  assert.equal(Tk.greet(p, 'nowhere'), null);
});
