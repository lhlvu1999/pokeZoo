/* ============ dev-audio.js — Pokemon Park DEV MODE: the audio tools ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js; a no-op without `?dev`, stripped from the release by tools/build_park.js). Rules, no DOM: the
 * screen is the "Audio" section of js/ui/park-dev-ui.js. It extends G.ParkDev with G.ParkDev.audio:
 *
 *   tracks() / play(name) / release()   every score of music.js, played at once (the director keeps it until release())
 *   cry(dex)                            any species, even one the player has not met (the game never does that)
 *   sources / setSource('synth'|'file') the cry source: the synth, or a listed recording when there is one (none exist today)
 *   effects() / sfx(name)               every effect recipe; burst(n) fires n at once to see the voice limits
 *   scene(name), weather(id)            what the director believes is on screen, and a weather bed
 *   status()                            what is playing: track, beds, voices, ducks, mute, volumes, the last events
 */
(() => {
  if (!window.G || !G.ParkDev) return;
  const D = G.ParkDev;
  const P = G.Park;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const A = () => P.Audio;

  const audio = {
    tracks: () => P.Music.NAMES.slice(),
    play(name) {
      if (!P.Music.NAMES.includes(name)) return fail("No such track.");
      A().holdTrack(name);
      A().unlock();
      return ok();
    },
    release() {
      A().holdTrack(null);
      return ok();
    },
    cry(dex, why = "test") {
      const r = P.Cries.recipe(+dex);
      if (!r) return fail("Not a species.");
      A().unlock();
      return A().cry(+dex, why)
        ? ok({ recipe: r })
        : fail(
            "Nothing played (muted, blocked, or the voice slots were busy). See the event log.",
          );
    },
    recipe: (dex) => P.Cries.recipe(+dex),
    sources: () => ({
      current: A().state.source,
      files: Object.keys(P.Cries.files).length,
    }),
    setSource(s) {
      A().setCrySource(s);
      return ok();
    },
    effects: () =>
      Object.keys(P.Sfx.RECIPES).concat(Object.keys(P.Sfx.ALIAS)).sort(),
    sfx(name) {
      A().unlock();
      A().resetLimits();
      // "walk.step.grass" is the event "walk.step" with { surface: "grass" } (AudioConfig.SUBKEY)
      let ev = name,
        data = { force: true }; // a walk effect plays here even when the scene is the park
      for (const [base, key] of Object.entries(P.AudioConfig.SUBKEY)) if (name.startsWith(base + ".")) (ev = base), (data[key] = name.slice(base.length + 1));
      return A().onEvent(ev, data) ? ok() : fail("Nothing played (muted, blocked, or the context is not running yet: click first). See the event log.");
    },
    /** Fires n effects in a burst: the voice limits and the repeat limits decide how many sound. */
    burst(n = 40) {
      A().unlock();
      A().resetLimits();
      const stats0 = Object.assign({}, A().state.stats);
      // distinct events only (the repeat limit would otherwise answer): the voice budget is what decides how many sound
      const sub = Object.keys(P.AudioConfig.SUBKEY);
      const names = Object.keys(P.Sfx.RECIPES).filter((k) => !sub.some((b) => k.startsWith(b + ".")));
      const t0 = performance.now();
      for (let i = 0; i < n; i++) A().onEvent(names[i % names.length], { force: true });
      const s = A().state;
      return ok({
        asked: n,
        played: s.stats.played - stats0.played,
        dropped: s.stats.dropped - stats0.dropped,
        voices: s.voices,
        ms: Math.round((performance.now() - t0) * 100) / 100,
      });
    },
    scene(name) {
      A().setScene(name);
      return ok();
    },
    weather(id) {
      A().setWeather(id);
      return ok();
    },
    mute: () => ok({ muted: A().mute() }),
    status: () => A().state,
    log: () => A().log.slice(-14),
  };
  D.audio = audio;
})();
