// The catch scene of a pack leader in the park page (jsdom through tests/park-dom.cjs, skipped when it is absent).
//   node --test tests/park-pack-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const dom = require('./park-dom.cjs');
const { opts, bootClean } = dom;

test('the catch scene of a pack leader: a "Leads 2 Pawniard" chip, the pack among the odds factors; a plain Pokémon has neither', opts, async () => {
  const t = await bootClean();
  const G = t.G,
    p = t.park();
  const team = [p.residents[0], p.residents.find(r => r.dex === 16), p.residents.find(r => r.dex === 25)].map(r => r.id);
  assert.ok(G.Park.Expedition.start(p, team, p.parks[0].id, 11).ok);
  const exp = p.expedition;
  const scene = group => {
    exp.enc = G.Park.Catch.createFrom(
      exp,
      { wildId: 0, dex: 625, temperament: 'aggressive', ambushed: false, approachOptions: ['observe', 'offer', 'calm'].map(id => ({ id, ok: true, why: '' })), modifiers: { trust: 0, clues: 0 }, ...(group ? { group } : {}) },
      { berries: 3, tiers: { poke: 2 } },
      team.map(id => ({ id, stamina: 10 }))
    );
    const box = t.d.createElement('div');
    t.d.body.appendChild(box);
    t.ui.mountCatch(box);
    return box;
  };
  const lead = scene({ dex: 624, name: 'Pawniard', n: 2 });
  assert.match(lead.querySelector('[data-pack]').textContent, /Leads 2 Pawniard/);
  assert.match(lead.textContent, /Its pack of 2 Pawniard stands behind it/, 'the odds say why');
  const plain = scene(null);
  assert.equal(plain.querySelector('[data-pack]'), null);
  assert.ok(!/pack of/.test(plain.textContent));
  assert.deepEqual(t.errors, []);
  t.close();
});
