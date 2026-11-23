// The evolution milestones in a profile (js/ui/park-milestones-ui.js): the Meltan's candy, the Milcery's spin, the Kubfu's towers, the Nincada's shell, the
// Feebas' showcase, the Bisharp's knock outs and the Inkay's night. jsdom through tests/park-dom.cjs (skipped when absent).
//   node --test tests/park-milestones-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, bootClean, live } = require('./park-dom.cjs');

async function game() {
  const t = await bootClean();
  t.toasts = [];
  t.G.UI.toast = m => t.toasts.push(String(m));
  t.P = t.G.Park;
  t.p = t.park();
  t.pk = t.p.parks[0];
  t.p.rep = 999;
  t.p.coins = 99999;
  t.p.berries = 500;
  t.pk.size = 7;
  t.ui.rescene();
  return t;
}
const add = (t, dex, o = {}) => t.P.addResident(t.p, dex, Object.assign({ park: t.pk.id, seed: 40 + dex, noRep: true, noDuty: true }, o));
const profile = (t, r) => (t.ui.closeAll(), t.ui.open('profile', r.id), live(t));

test('a resident none of this is about has no milestone card', opts, async () => {
  const t = await game();
  const d = profile(t, add(t, 25));
  assert.equal(d.querySelector('[data-milestone-card]'), null);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('Meltan: the candy card shows the hoard, Share candy spends berries and counts, the last one finishes it, and the button says why when it cannot', opts, async () => {
  const t = await game();
  const m = add(t, 808);
  let d = profile(t, m);
  const card = d.querySelector('[data-milestone-card]');
  assert.ok(card);
  assert.match(card.textContent, /Candy hoard: 0 of 40/);
  const b0 = t.p.berries;
  t.click(card.querySelector('[data-act="candy-share"]'));
  assert.equal(m.cnt.candy, 1);
  assert.equal(t.p.berries, b0 - 3);
  assert.ok(t.toasts.some(x => /enjoyed the candy \(1 of 40\)/.test(x)), t.toasts.join(' | '));
  d = live(t);
  assert.match(d.querySelector('[data-milestone-card]').textContent, /1 of 40/);
  m.cnt.candy = 39;
  t.ui.render();
  t.click(live(t).querySelector('[data-act="candy-share"]'));
  assert.ok(m.ach.meltan_candies);
  assert.ok(t.toasts.some(x => /finished the candy hoard/.test(x)));
  d = live(t);
  assert.equal(d.querySelector('[data-act="candy-share"]').disabled, true);
  t.p.berries = 0;
  const w = add(t, 808);
  d = profile(t, w);
  assert.match(d.querySelector('[data-ms-why]').textContent, /takes 3 berries/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});

test('Milcery: Spin needs a Care Center and a sweet; then it twirls once and the card says it knows its swirl', opts, async () => {
  const t = await game();
  const m = add(t, 868);
  t.p.items = {};
  let d = profile(t, m);
  assert.match(d.querySelector('[data-ms-why]').textContent, /no Care Center/);
  assert.equal(d.querySelector('[data-act="spin-treat"]').disabled, true);
  t.P.Habitats.build(t.p, t.pk, 'care_center');
  t.p.items.sweet = 1;
  d = profile(t, m);
  const btn = d.querySelector('[data-act="spin-treat"]');
  assert.equal(btn.disabled, false);
  t.click(btn);
  assert.ok(m.ach.spin_treat);
  assert.ok(t.toasts.some(x => /spun a sweet swirl/.test(x)));
  assert.match(live(t).querySelector('[data-milestone-card]').textContent, /Sweet swirl: yes/);
  t.close();
});

test('Kubfu shows both towers with their trips; Nincada, Feebas, Bisharp and Inkay show their own line', opts, async () => {
  const t = await game();
  const k = add(t, 891);
  k.cnt['tower:dark'] = 2;
  let d = profile(t, k);
  let txt = d.querySelector('[data-milestone-card]').textContent;
  assert.match(txt, /Tower of Darkness: 2 of 3 expeditions from a Cave park/);
  assert.match(txt, /Tower of Waters: 0 of 3 expeditions from a Lake park/);
  d = profile(t, add(t, 290));
  assert.match(d.querySelector('[data-milestone-card]').textContent, /Room for its shell: yes/);
  d = profile(t, add(t, 349));
  assert.match(d.querySelector('[data-milestone-card]').textContent, /Showcase: not yet/);
  t.p.ko = { 625: 2 };
  d = profile(t, add(t, 625));
  assert.match(d.querySelector('[data-milestone-card]').textContent, /Bisharp knocked out: 2 of 3/);
  d = profile(t, add(t, 686));
  assert.match(d.querySelector('[data-milestone-card]').textContent, /Topsy-turvy: not yet/);
  assert.equal(t.errors.length, 0, t.errors.join('\n'));
  t.close();
});
