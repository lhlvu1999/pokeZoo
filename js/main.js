/* ============ main.js — startup ============ */
(() => {
  // If a file fails to load (a flaky mobile connection), it's better to
  // warn than to start half-loaded.
  const NEED = ['U', 'I18n', 'Settings', 'DB', 'Audio', 'Input', 'Touch', 'Sprites', 'Camera', 'Moves', 'Enemies', 'Upgrades', 'Items',
                'World', 'FX', 'Projectiles', 'EnemyMgr', 'Pickups', 'Player', 'Combat', 'Spawner', 'LevelUp', 'Gacha',
                'Rift', 'Weather', 'Progress', 'Hazards', 'Social', 'NetCodec', 'Net', 'Coop', 'Ranking', 'Icons', 'UI', 'HUD',
                'MenuUI', 'RunUI', 'SettingsUI', 'Funding', 'SupportUI', 'Game', 'Flow'];
  function broken() {
    // (In the published build G is not on window: it's enclosed, see tools/build.js.)
    const miss = NEED.filter(k => typeof G !== 'object' || !G[k]);
    if (!miss.length) return false;
    const el = document.getElementById('boot');
    el.innerHTML = 'The game couldn\'t fully load (did the connection drop?).<br><button class="btn gold" style="margin-top:12px">Reload</button>';
    el.querySelector('button').onclick = () => location.reload();
    if (typeof G === 'object' && G.I18n) G.I18n.walk(el);
    console.warn('[Boot] missing:', miss.join(', '));
    return true;
  }

  // Maintenance (moving to new servers): no entry and no sign-in, so nothing
  // is written while accounts and saves are being copied.
  // To test locally: add ?dev to the URL.
  const MAINTENANCE = false;
  function maintenance() {
    if (!MAINTENANCE || /[?&]dev\b/.test(location.search)) return false;
    const el = document.getElementById('boot');
    el.innerHTML = '<div class="boot-in"><h1>PokéSurvivor</h1>' +
      '<p><b>We are under maintenance.</b></p><p>We are moving the game to new servers so it can stay free for everyone. ' +
      'Your account, your save and your Pokémon are safe. Please come back in a few hours!</p>' +
      '<button class="btn gold" style="margin-top:12px">Try again</button></div>';
    el.querySelector('button').onclick = () => location.reload();
    if (typeof G === 'object' && G.I18n) G.I18n.walk(el);
    return true;
  }

  function boot() {
    if (window.PS_FRAMED) return;            // inside another site: see noframe.js
    if (maintenance()) return;
    if (broken()) return;
    G.I18n.startDom();
    // Wait for the pixel font so the UI doesn't jump when it loads.
    const ready = document.fonts && document.fonts.load ? document.fonts.load('16px Pixelify') : Promise.resolve();
    ready.catch(() => {}).then(() => G.Flow.boot());
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot);
  else boot();

  // Installable as an app (PWA). Only over http(s): not needed when opened by double-click (file://).
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('[PWA]', e.message)));
  }
})();
