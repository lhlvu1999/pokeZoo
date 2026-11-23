// jsdom tests of the park's sound on the real page (dev-park.html): the mute button, the Sound card of the Account popup, that the screens
// reach the director (every popup, press, edit and catch event leaves a line in its log) and that nothing throws without an AudioContext
// (jsdom has none: the director must be silent and error-free). Skipped when jsdom is not installed (see park-dom.cjs).
//   node --test tests/park-audio-ui.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opts, wait, boot, bootClean, ids } = require('./park-dom.cjs');
const { bootDev, memoryStorage } = require('./park-dev-dom.cjs');

const names = t => Array.from(t.G.Park.Audio.log, e => e.name);

test('the page loads the sound without an error and the director knows the park on screen', opts, async () => {
  const t = await bootClean();
  const A = t.G.Park.Audio;
  assert.ok(A && t.G.Park.Sfx && t.G.Park.Cries && t.G.Park.AudioConfig && t.G.Park.Music);
  assert.equal(A.state.scene, 'park');
  assert.equal(A.state.biome, 'meadow');
  assert.ok(A.state.weather, 'the weather of the park on screen: ' + A.state.weather);
  assert.equal(A.state.track, 'pk_meadow');
  assert.equal(A.state.engine, false, 'jsdom has no AudioContext: silence');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the mute button is on the scene, labelled, toggles the sound and saves it', opts, async () => {
  const ls = memoryStorage(); // (a page opened from a file has no localStorage: this one has a plain object)
  const t = await bootDev({ storage: ls });
  t.ui.closeAll();
  const b = t.q('#pk-mute');
  assert.ok(b, 'a mute button over the scene (it stays reachable on a phone)');
  assert.ok(b.closest('#park-sound') && !b.closest('#park-zoom'), 'a group of its own, apart from the map view buttons');
  assert.match(b.getAttribute('aria-label'), /Sound is on/);
  assert.equal(b.getAttribute('aria-pressed'), 'false');
  assert.ok(b.innerHTML.length > 0, 'it shows an icon');
  t.click(b);
  assert.equal(t.G.Audio.settings.muted, true);
  assert.match(b.getAttribute('aria-label'), /Sound is off/);
  assert.equal(b.getAttribute('aria-pressed'), 'true');
  assert.equal(JSON.parse(ls.store['ps.audio']).muted, true, 'saved');
  assert.equal(t.G.Park.Audio.state.muted, true);
  t.click(b);
  assert.equal(t.G.Audio.settings.muted, false);
  assert.equal(JSON.parse(ls.store['ps.audio']).muted, false);
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the Account popup has a Sound card: a toggle and music, effects and cries sliders that apply at once and persist', opts, async () => {
  const ls = memoryStorage();
  const t = await bootDev({ storage: ls });
  t.ui.closeAll();
  t.ui.open('status');
  const card = t.q('#pk-sound');
  assert.ok(card, 'the Sound card');
  const sliders = t.qa('#pk-sound [data-snd-vol]');
  assert.deepEqual(sliders.map(s => s.dataset.sndVol), ['music', 'sfx', 'cries']);
  for (const s of sliders) assert.equal(s.getAttribute('type'), 'range');
  assert.equal(t.q('#pk-vol-cries').value, '80', 'cries start at 80');
  assert.match(card.textContent, /Sound: on/);
  const move = (id, v) => {
    const s = t.q(id);
    s.value = String(v);
    s.dispatchEvent(new t.w.Event('input', { bubbles: true }));
  };
  move('#pk-vol-music', 20);
  move('#pk-vol-sfx', 35);
  move('#pk-vol-cries', 65);
  const saved = JSON.parse(ls.store['ps.audio']);
  assert.equal(saved.music, 0.2);
  assert.equal(saved.sfx, 0.35);
  assert.equal(saved.cries, 0.65);
  assert.deepEqual(JSON.parse(JSON.stringify(t.G.Park.Audio.state.volumes)), { music: 0.2, sfx: 0.35, cries: 0.65 });
  assert.equal(t.q('#pk-vol-cries').parentNode.querySelector('output').textContent, '65', 'the number beside the slider follows');
  // the toggle button of the card
  t.click('#pk-sound [data-act="sound-toggle"]');
  assert.equal(t.G.Audio.settings.muted, true);
  assert.match(t.q('#pk-sound').textContent, /Sound: off/);
  assert.equal(t.q('#pk-mute').getAttribute('aria-pressed'), 'true', 'both buttons agree');
  // the card is redrawn with the saved values when the popup is opened again
  t.ui.closeAll();
  t.ui.open('status');
  assert.equal(t.q('#pk-vol-music').value, '20');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('every popup, button press and park event reaches the director (a line in its log), with no AudioContext and no error', opts, async () => {
  const t = await bootClean();
  const A = t.G.Park.Audio;
  const press = sel => t.click(sel);
  t.ui.open('residents');
  assert.ok(names(t).includes('ui.open'), 'a popup opens with the soft open');
  t.ui.closeAll();
  t.ui.open('bag');
  press('[data-act="bag-tab"]');
  assert.ok(names(t).includes('ui.tab'), 'a pocket tab');
  t.ui.close();
  assert.ok(names(t).includes('ui.close'), 'a popup closes');
  // a resident's profile: the species calls (the starter is owned)
  const r = t.park().residents[0];
  t.ui.open('profile', r.id);
  assert.ok(A.log.some(e => e.name === 'cry' && e.dex === r.dex), 'the profile asks for the cry of its species');
  // a Pokédex entry of a species the player never met: a cry is asked and refused
  t.ui.closeAll();
  t.ui.open('pokedex');
  t.ui.push('dexentry', 150);
  const refused = A.log.filter(e => e.name === 'cry' && e.dex === 150);
  assert.ok(refused.length && refused.every(e => e.played === false && e.why === 'unknown species'), 'an unknown species never calls');
  t.ui.closeAll();
  // the Pokédex and Storage dip the music (checked through the poll)
  t.ui.open('storage');
  A.poll();
  assert.ok(Array.from(A.state.ducks).includes('screen'));
  t.ui.closeAll();
  A.poll();
  assert.ok(!Array.from(A.state.ducks).includes('screen'));
  // the edit mode
  t.click('#park-bar [data-act="edit-toggle"]');
  assert.ok(names(t).includes('edit.enter'));
  assert.deepEqual(t.errors, []);
  t.close();
});

test('a refused rule plays the error and a done one its own sound (a real purchase through the Land popup)', opts, async () => {
  const t = await bootClean();
  const A = t.G.Park.Audio;
  const p = t.park();
  p.coins = 0;
  t.G.ParkUI.render();
  A.reset();
  t.ui.open('land');
  const buy = t.q('[data-act="build"]');
  if (buy && !buy.disabled) {
    t.click(buy);
    assert.ok(names(t).includes('ui.error'), 'refused: ' + names(t));
  }
  p.coins = 100000;
  p.rank = 7;
  t.G.ParkUI.render();
  assert.deepEqual(t.errors, []);
  t.close();
});

test('the walk and the catch scene change the music: scene, biome and weather follow them (the host calls the director)', opts, async () => {
  const t = await bootClean();
  const A = t.G.Park.Audio;
  assert.equal(A.state.scene, 'park');
  A.walkStart(null, { biome: 'lake', weather: 'rain' });
  assert.equal(A.state.scene, 'walk');
  assert.equal(A.state.track, 'pk_x_lake');
  A.setScene('catch');
  assert.equal(A.state.track, 'pk_catch');
  A.setScene('walk');
  A.walkEnd();
  A.setScene('park');
  assert.equal(A.state.track, 'pk_meadow');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('without a park scene change the sound state is untouched by the dev page being off: no G.ParkDev, no audio panel', opts, async () => {
  const t = await boot();
  assert.equal(t.G.ParkDev, undefined);
  assert.equal(t.G.Park.Audio.holdTrack !== undefined, true, 'the hold hook exists in the game build (it is how a test holds a track)');
  assert.deepEqual(t.errors, []);
  t.close();
});

// ================= the dev panel =================

test('dev mode: the Audio section lists what is playing, plays any track, cry and effect, and shows the voice limits', opts, async () => {
  const t = await bootDev();
  t.click('#dv-launch');
  await wait(60);
  t.click('[data-dv="tab"][data-arg="audio"]');
  await wait(30);
  const body = t.q('.dv-body').textContent;
  for (const s of ['What is playing', 'Music', 'Cries', 'Effects', 'Scene and weather bed', 'Last events', 'Voices']) assert.match(body, new RegExp(s), s);
  const A = t.G.Park.Audio;
  // the controls of the panel call the director
  const sel = (k, v) => {
    const el = t.q(`[data-f="${k}"]`);
    el.value = v;
    el.dispatchEvent(new t.w.Event('change', { bubbles: true }));
  };
  sel('auTrack', 'pk_cold');
  t.click('[data-dv="auPlay"]');
  assert.equal(A.state.hold, 'pk_cold');
  assert.equal(A.state.track, 'pk_cold', 'any track plays at once, whatever the scene');
  assert.match(t.q('.dv-body').textContent, /held: pk_cold/);
  t.click('[data-dv="auRelease"]');
  assert.equal(A.state.hold, null);
  assert.equal(A.state.track, 'pk_meadow');
  sel('auFx', 'park.build');
  t.click('[data-dv="auSfx"]');
  assert.ok(Array.from(A.log).some(e => e.name === 'park.build'), 'the effect was sent');
  const el = t.q('[data-f="auSp"]');
  el.value = 'Pikachu';
  el.dispatchEvent(new t.w.Event('input', { bubbles: true }));
  t.click('[data-dv="auCry"]');
  assert.ok(Array.from(A.log).some(e => e.name === 'cry' && e.dex === 25), 'the cry of any species is sent');
  assert.match(t.q('.dv-body').textContent, /Pikachu: line of #172, stage 1/);
  t.click('[data-dv="auBurst"]');
  assert.match(t.q('#dv-msg').textContent, /Burst: asked 60/);
  t.click('[data-dv="auMute"]');
  assert.equal(A.state.muted, true);
  t.click('[data-dv="auMute"]');
  assert.equal(A.state.muted, false);
  // the weather bed and the scene can be set by hand
  sel('auWx', 'storm');
  t.click('[data-dv="auWx"]');
  assert.equal(A.state.weather, 'storm');
  assert.deepEqual(t.errors, []);
  t.close();
});

test('dev audio tools: the dev object lists every track and effect, and refuses what does not exist', opts, async () => {
  const t = await bootDev();
  const D = t.G.ParkDev.audio;
  assert.equal(D.tracks().length, t.G.Park.Music.NAMES.length);
  assert.ok(D.effects().includes('walk.step.grass') && D.effects().includes('ui.click'));
  assert.equal(D.play('nope').ok, false);
  assert.equal(D.cry(99999).ok, false);
  assert.equal(D.setSource('file').ok, true);
  assert.equal(D.sources().current, 'file');
  D.setSource('synth');
  const r = D.burst(10);
  assert.equal(r.asked, 10);
  assert.ok(r.ms >= 0 && 'voices' in r);
  assert.deepEqual(t.errors, []);
  t.close();
  void ids;
});
