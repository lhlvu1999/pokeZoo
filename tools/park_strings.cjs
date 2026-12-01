#!/usr/bin/env node
/* The English texts the park page shows, harvested from the real page (jsdom): the corpus the park's translations are measured against.
 *
 *   JSDOM_PATH=<folder with node_modules/jsdom> node tools/park_strings.cjs [--write]
 *
 * It boots dev-park.html as a guest, opens every popup in the new-game state and again in a late-game state (and the catch scene), collecting every text node and
 * every placeholder / title / alt / aria-label the page shows, exactly as js/core/i18n.js would meet them. Numbers become {x}, a Pokémon's
 * name becomes {x} (names are translated by the game's own dictionaries), so one entry is one sentence of the interface.
 * With --write it saves tests/park-i18n-corpus.json: [[english text with {x}, "where first seen"], ...] (sorted). The unit tests
 * (tests/park-i18n.test.cjs) read that file, so jsdom is only needed to refresh it after the interface changed.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const dom = require(path.join(ROOT, 'tests', 'park-dom.cjs'));

/** A text of the interface as a dictionary key: digits and Pokémon names are slots; whitespace is collapsed. */
function normalize(s, nameRe) {
  let k = s.replace(/\s+/g, ' ').trim();
  k = k.replace(nameRe, '{x}');
  k = k.replace(/\d[\d,.]*/g, '{x}');
  return k;
}

async function harvest() {
  const t = await dom.bootClean();
  const G = t.G, P = G.Park, p = t.park();
  const names = [...new Set(G.DEX.map(d => d.name))].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const nameRe = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const seen = new Map();
  const grab = tag => {
    const w = t.d.createTreeWalker(t.d.body, 5 | 1);
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) {
        const par = n.parentElement;
        if (!par || par.closest('script,style,[translate=no]')) continue;
        const s = n.nodeValue;
        if (/\p{L}/u.test(s)) add(s, tag);
      } else if (n.closest && !n.closest('[translate=no]')) {
        for (const a of ['placeholder', 'title', 'alt', 'aria-label']) {
          const v = n.getAttribute && n.getAttribute(a);
          if (v && /\p{L}/u.test(v)) add(v, tag);
        }
      }
    }
  };
  const add = (s, tag) => {
    const k = normalize(s, nameRe);
    if (!/\p{L}/u.test(k.replace(/\{x\}/g, ''))) return;
    if (!seen.has(k)) seen.set(k, tag);
  };
  const sweep = () => {
    t.ui.render();
    grab('park');
    const ids = Object.entries(t.ui.POPUPS).filter(([, d]) => !d.redirect).map(([id]) => id);
    for (const id of ids) {
      const arg = id === 'profile' || id === 'storedprofile' ? p.residents[0].id : id === 'dexentry' ? 25 : undefined;
      try {
        t.ui.closeAll();
        t.ui.open(id, arg);
        grab(id);
        for (const a of t.qa('[data-act="push"]').slice(0, 12)) {
          const to = a.dataset.arg;
          if (!to || !t.ui.POPUPS[to]) continue;
          try { t.ui.push(to, undefined); grab(id + '>' + to); t.ui.close(); } catch (e) { /* needs an argument */ }
        }
      } catch (e) { /* a popup of a scene (needs a running trip) */ }
    }
    t.ui.closeAll();
  };
  grab('boot');
  sweep(); // a new game first: the sentences of the first hour (before anything is built or unlocked)
  // a late-game park: every building, eggs, requests, research, many residents
  Object.assign(p, { rep: 95, coins: 90000, berries: 500, rp: 6000 });
  const pk = P.currentPark(p);
  pk.size = Math.max(pk.size, 3);
  for (const b of ['welcome', 'care', 'workshop', 'nursery', 'lab']) try { P.Habitats.build(p, pk, b); } catch (e) { /* not available */ }
  for (const dex of [19, 52, 50, 133, 54, 63, 92, 147, 215]) try { P.addResident(p, dex, { park: pk.id, seed: dex }); } catch (e) { /* full */ }
  try { P.Requests.collect(p); } catch (e) { /* none */ }
  try { P.Nursery.giveEgg(p, pk.id, { dex: 25, prog: 1 }); } catch (e) { /* none */ }
  sweep();
  // the catch scene
  try {
    const team = [p.residents[0], p.residents.find(r => r.dex === 16), p.residents.find(r => r.dex === 25)].filter(Boolean).map(r => r.id);
    t.ui.closeAll();
    if (P.Expedition.start(p, team, pk.id, 11).ok) {
      const exp = p.expedition;
      exp.enc = P.Catch.createFrom(exp, { wildId: 0, dex: 16, temperament: 'curious', ambushed: false, approachOptions: ['observe', 'offer', 'calm', 'battle', 'back'].map(id => ({ id, ok: true, why: '' })), modifiers: { trust: 0, clues: 0 } },
        { berries: 3, tiers: { poke: 2 } }, team.map(id => ({ id, stamina: 10 })));
      const box = t.d.createElement('div');
      t.d.body.appendChild(box);
      t.ui.mountCatch(box);
      grab('catch');
      for (const act of ['observe', 'help', 'ko-ask']) { const b = box.querySelector(`[data-act="${act}"]`); if (b) { b.click(); grab('catch'); } }
    }
  } catch (e) { /* the scene needs the walk host */ }
  t.close();
  return [...seen].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

module.exports = { normalize, harvest };
if (require.main === module)
  harvest().then(list => {
    console.log(list.length + ' texts');
    if (process.argv.includes('--write')) {
      fs.writeFileSync(path.join(ROOT, 'tests', 'park-i18n-corpus.json'), '[\n' + list.map(r => ' ' + JSON.stringify(r)).join(',\n') + '\n]\n');
      console.log('written tests/park-i18n-corpus.json');
    }
    process.exit(0);
  });
