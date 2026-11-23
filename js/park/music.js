/* ============ music.js — Pokemon Park: the scores ============
 * Original little compositions for the park (nothing is taken from any game's themes), in the score format of the game's own
 * js/data/music.js and played by the same synthesizer (js/core/audio.js). The park adds its tracks to G.MUSIC at load, ADDITIVELY: the
 * game's file is not touched and none of its tracks is replaced (all names start with "pk_"). The sequencer reads G.MUSIC when a track
 * is asked for, so no registration call is needed.
 *
 *   melody  bars like "A4:4 C5:2 -:2": note:length in sixteenths, 16 per bar, "-" is a rest
 *   parts   generated from the chords with a 16-character pattern (R root, F fifth, O octave, T third, 0-5 chord notes, C chord, - hold)
 *   drums   X loud, x medium, o soft
 * Every track is 8 bars in a loop; the park themes are slow and soft (no snare), the walk tracks a little faster and more adventurous.
 *
 * WHERE EACH ONE PLAYS (audio-config.js TRACKS)
 *   pk_meadow, pk_forest, pk_lake, pk_cave   park themes of the four first biomes
 *   pk_power, pk_cold                        park themes of the Power Garden and Cold Reserve
 *   pk_swamp, pk_highland, pk_coast, pk_desert   park themes of the four newer biomes (written as "planned" data; those biomes are open now:
 *                                            a theme only plays in a park of its biome, so a closed biome's track is simply never heard)
 *   pk_x_meadow, pk_x_forest, pk_x_lake, pk_x_cave, pk_x_power, pk_x_cold, pk_x_swamp, pk_x_highland, pk_x_coast, pk_x_desert
 *                                            exploration tracks of the walk, one per biome
 *   pk_catch                                 the catch scene
 * The jingles (a catch, a rescue, an evolution) are short effects (sfx.js), not looping tracks.
 */
G.MUSIC = G.MUSIC || {};

G.Park = G.Park || {};
G.Park.Music = (() => {
  const T = {};

  // ---------------- park themes (menu and park scene) ----------------

  // Meadow: C major, open and sunny.
  T.pk_meadow = {
    bpm: 92,
    swing: 0.12,
    chords: ["C", "G", "Am", "Em", "F", "C", "Dm", "G"],
    melody: [
      {
        inst: "flute",
        vel: 0.9,
        bars: [
          "E5:4 G5:2 E5:2 D5:4 C5:4",
          "D5:6 E5:2 G5:4 -:4",
          "A5:4 G5:2 E5:2 C5:4 E5:4",
          "D5:4 B4:4 G4:8",
          "A4:4 C5:2 F5:2 E5:4 C5:4",
          "G5:6 E5:2 C5:4 D5:4",
          "F5:4 D5:2 A5:2 G5:4 F5:4",
          "E5:4 D5:4 B4:4 -:4",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R-------F-------" },
      { inst: "pluck", octave: 4, vel: 0.45, pattern: "0.2.1.2.0.2.1.2." },
      { inst: "pad", octave: 3, vel: 0.7, pattern: "C---------------" },
    ],
    drums: { kick: "o.......o.......", shaker: "o...o...o...o..." },
  };

  // Forest: A minor, shady and a little mysterious.
  T.pk_forest = {
    bpm: 84,
    chords: ["Am", "G", "F", "Em", "Am", "G", "F", "E"],
    melody: [
      {
        inst: "flute",
        vel: 0.85,
        bars: [
          "A4:6 C5:2 E5:4 D5:4",
          "B4:4 D5:4 G5:8",
          "A5:6 G5:2 F5:4 C5:4",
          "E5:12 -:4",
          "C5:4 E5:4 A5:4 G5:2 E5:2",
          "D5:4 G5:4 B5:4 A5:4",
          "F5:6 E5:2 D5:4 C5:4",
          "B4:4 G#4:4 E5:8",
        ],
      },
    ],
    parts: [
      { inst: "bell", octave: 4, vel: 0.5, pattern: "0.2.1.2.0.2.1.2." },
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R-------F-------" },
      { inst: "pad", octave: 3, vel: 0.8, pattern: "C---------------" },
    ],
    drums: {},
  };

  // Lake: F major with a raised fourth, floating and bright.
  T.pk_lake = {
    bpm: 76,
    chords: ["F", "Bb", "Gm", "C", "F", "Bb", "Dm", "C"],
    melody: [
      {
        inst: "flute",
        vel: 0.85,
        bars: [
          "C5:8 A5:4 G5:4",
          "F5:6 D5:2 Bb4:8",
          "G5:4 Bb5:4 A5:4 F5:4",
          "E5:8 G5:4 C5:4",
          "A5:6 C6:2 A5:4 F5:4",
          "D6:4 C6:4 Bb5:4 F5:4",
          "A5:4 F5:4 D5:4 F5:4",
          "G5:8 E5:8",
        ],
      },
    ],
    parts: [
      { inst: "bell", octave: 4, vel: 0.5, pattern: "0.1.2.3.2.1.0.1." },
      { inst: "pad", octave: 3, vel: 0.9, pattern: "C---------------" },
      { inst: "bass", octave: 2, vel: 0.7, pattern: "R-------R-------" },
    ],
    drums: { shaker: "o...o...o...o..." },
  };

  // Cave: E minor, sparse, bells that echo.
  T.pk_cave = {
    bpm: 70,
    chords: ["Em", "C", "Am", "B", "Em", "C", "D", "B"],
    melody: [
      {
        inst: "flute",
        vel: 0.75,
        bars: [
          "E5:8 -:4 G5:4",
          "G5:6 E5:2 C5:8",
          "A5:4 -:4 E5:8",
          "D#5:8 F#5:8",
          "B5:6 G5:2 E5:8",
          "E5:4 G5:4 C6:8",
          "A5:4 F#5:4 D5:8",
          "D#5:12 -:4",
        ],
      },
    ],
    parts: [
      { inst: "bell", octave: 4, vel: 0.6, pattern: "0.......2......." },
      { inst: "pluck", octave: 5, vel: 0.3, pattern: "..0...........2." },
      { inst: "bass", octave: 2, vel: 0.7, pattern: "R-----------F---" },
      { inst: "pad", octave: 3, vel: 1, pattern: "C---------------" },
    ],
    drums: {},
  };

  // Power Garden (not open yet): D major, bright and humming.
  T.pk_power = {
    bpm: 118,
    chords: ["D", "A", "Bm", "G", "D", "A", "G", "A"],
    melody: [
      {
        inst: "lead",
        vel: 0.7,
        bars: [
          "F#5:2 A5:2 D6:4 A5:4 F#5:4",
          "E5:2 A5:2 C#6:4 A5:4 E5:4",
          "D5:2 F#5:2 B5:4 F#5:4 D5:4",
          "B5:4 G5:4 D5:8",
          "A5:2 D6:2 F#6:4 D6:4 A5:4",
          "E6:4 C#6:4 A5:4 E5:4",
          "D6:2 B5:2 G5:4 B5:4 D6:4",
          "C#6:8 E6:4 A5:4",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R.R.R.R.F.F.O.F." },
      { inst: "pluck", octave: 4, vel: 0.45, pattern: "0.2.1.2.3.2.1.2." },
      { inst: "pad", octave: 3, vel: 0.5, pattern: "C-------C-------" },
    ],
    drums: { kick: "x.......x.......", hat: "o.x.o.x.o.x.o.x." },
  };

  // Cold Reserve (not open yet): F# minor, slow glassy bells.
  T.pk_cold = {
    bpm: 66,
    chords: ["F#m", "D", "A", "E", "F#m", "D", "Bm", "C#"],
    melody: [
      {
        inst: "bell",
        vel: 0.8,
        bars: [
          "C#6:6 A5:2 F#5:8",
          "D6:4 A5:4 F#5:8",
          "E6:6 C#6:2 A5:8",
          "B5:8 G#5:8",
          "F#6:4 C#6:4 A5:4 C#6:4",
          "A5:6 F#5:2 D5:8",
          "D6:4 B5:4 F#5:8",
          "G#5:8 C#6:8",
        ],
      },
    ],
    parts: [
      { inst: "pad", octave: 3, vel: 0.9, pattern: "C---------------" },
      { inst: "bass", octave: 2, vel: 0.6, pattern: "R---------------" },
      { inst: "pluck", octave: 5, vel: 0.25, pattern: "0.....2.....1..." },
    ],
    drums: {},
  };

  // Swamp (planned): D minor, low and murky.
  T.pk_swamp = {
    bpm: 72,
    swing: 0.2,
    chords: ["Dm", "A", "Bb", "A", "Dm", "Gm", "A", "Dm"],
    melody: [
      {
        inst: "flute",
        vel: 0.8,
        shift: -12,
        bars: [
          "D5:6 F5:2 A4:8",
          "E5:4 C#5:4 A4:8",
          "F5:6 D5:2 Bb4:8",
          "C#5:4 E5:4 A5:8",
          "A5:4 F5:4 D5:4 F5:4",
          "G5:6 Bb5:2 D5:8",
          "E5:8 C#5:8",
          "D5:12 -:4",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R-----R-R-----F-" },
      { inst: "bell", octave: 4, vel: 0.4, pattern: "0...2...1...2..." },
      { inst: "pad", octave: 3, vel: 0.8, pattern: "C---------------" },
    ],
    drums: { shaker: "o.o.o.o.o.o.o.o." },
  };

  // Highland (planned): G major, breezy and wide.
  T.pk_highland = {
    bpm: 100,
    chords: ["G", "D", "Em", "C", "G", "D", "C", "D"],
    melody: [
      {
        inst: "flute",
        vel: 0.85,
        bars: [
          "D5:4 G5:4 B5:4 A5:4",
          "F#5:6 A5:2 D6:8",
          "E5:4 G5:4 B5:4 G5:4",
          "C6:6 G5:2 E5:8",
          "B5:4 D6:4 G6:8",
          "A5:4 F#5:4 D5:8",
          "E5:4 G5:4 C6:4 B5:2 A5:2",
          "G5:8 F#5:8",
        ],
      },
    ],
    parts: [
      { inst: "pluck", octave: 4, vel: 0.45, pattern: "0.2.1.2.0.2.1.2." },
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R-------F-------" },
      { inst: "pad", octave: 3, vel: 0.6, pattern: "C---------------" },
    ],
    drums: { kick: "x.......x.......", snare: "....o.......o..." },
  };

  // Coast (planned): C mixolydian, a rolling sea breeze.
  T.pk_coast = {
    bpm: 88,
    swing: 0.15,
    chords: ["C", "Bb", "F", "C", "C", "Bb", "F", "G"],
    melody: [
      {
        inst: "flute",
        vel: 0.85,
        bars: [
          "G5:4 E5:4 C5:4 E5:4",
          "D5:4 F5:4 Bb5:8",
          "A5:6 F5:2 C5:8",
          "E5:8 G5:8",
          "C6:4 G5:4 E5:4 G5:4",
          "D6:6 Bb5:2 F5:8",
          "A5:4 C6:4 F6:8",
          "D6:4 B5:4 G5:8",
        ],
      },
    ],
    parts: [
      { inst: "bell", octave: 4, vel: 0.45, pattern: "0.1.2.1.0.1.2.1." },
      { inst: "bass", octave: 2, vel: 0.75, pattern: "R-----F-R-----F-" },
      { inst: "pad", octave: 3, vel: 0.7, pattern: "C---------------" },
    ],
    drums: { kick: "o.......o.......", shaker: "o.o.o.o.o.o.o.o." },
  };

  // Desert (planned): A with a flat second, warm and dry.
  T.pk_desert = {
    bpm: 80,
    chords: ["Am", "Bb", "Am", "E", "Am", "Dm", "E", "Am"],
    melody: [
      {
        inst: "flute",
        vel: 0.85,
        bars: [
          "A5:4 B5:2 C6:2 B5:4 A5:4",
          "Bb5:6 A5:2 F5:8",
          "E5:4 A5:4 C6:8",
          "B5:4 G#5:4 E5:8",
          "C6:4 B5:2 A5:2 G#5:4 A5:4",
          "D6:6 C6:2 A5:8",
          "G#5:4 B5:4 E6:8",
          "A5:12 -:4",
        ],
      },
    ],
    parts: [
      { inst: "pluck", octave: 4, vel: 0.4, pattern: "0.2.0.1.0.2.0.1." },
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R--R--F-R--R--F-" },
      { inst: "pad", octave: 3, vel: 0.6, pattern: "C---------------" },
    ],
    drums: { kick: "x.......x.......", shaker: "o.o.o.o.o.o.o.o." },
  };

  // ---------------- expedition tracks: a little faster and more adventurous ----------------

  T.pk_x_meadow = {
    bpm: 112,
    chords: ["C", "F", "G", "Am", "C", "F", "G", "C"],
    melody: [
      {
        inst: "flute",
        vel: 0.95,
        bars: [
          "E5:2 G5:2 C6:4 G5:2 E5:2 D5:4",
          "F5:2 A5:2 C6:4 A5:2 F5:2 E5:4",
          "D5:2 G5:2 B5:4 G5:2 D5:2 F5:4",
          "E5:4 A5:4 C6:8",
          "G5:2 C6:2 E6:4 C6:2 G5:2 A5:4",
          "A5:2 C6:2 F6:4 C6:2 A5:2 G5:4",
          "B5:4 D6:4 G5:4 B5:4",
          "C6:12 -:4",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R.R.R.R.F.F.O.F." },
      { inst: "pluck", octave: 4, vel: 0.5, pattern: "0.2.1.2.3.2.1.2." },
      { inst: "pad", octave: 3, vel: 0.5, pattern: "C-------C-------" },
    ],
    drums: {
      kick: "x.....x.x.......",
      snare: "....o.......o...",
      hat: "o.o.o.o.o.o.o.o.",
    },
  };

  T.pk_x_forest = {
    bpm: 104,
    chords: ["Dm", "Bb", "C", "A", "Dm", "Bb", "C", "A"],
    melody: [
      {
        inst: "flute",
        vel: 0.95,
        bars: [
          "D5:2 F5:2 A5:4 F5:2 D5:2 E5:4",
          "D5:2 F5:2 Bb5:4 F5:2 D5:2 C5:4",
          "E5:2 G5:2 C6:4 G5:2 E5:2 D5:4",
          "C#5:4 E5:4 A5:8",
          "A5:2 D6:2 F6:4 D6:2 A5:2 G5:4",
          "F5:2 Bb5:2 D6:4 Bb5:2 F5:2 A5:4",
          "G5:4 C6:4 E6:4 D6:4",
          "C#6:8 E6:4 A5:4",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R.R.R.R.R.R.R.F." },
      { inst: "pluck", octave: 4, vel: 0.5, pattern: "0.2.1.2.0.2.1.2." },
      { inst: "pad", octave: 3, vel: 0.5, pattern: "C-------C-------" },
    ],
    drums: {
      kick: "x.....x.x.......",
      snare: "....o.......o...",
      hat: "o.o.o.o.o.o.o.o.",
    },
  };

  T.pk_x_lake = {
    bpm: 100,
    swing: 0.1,
    chords: ["F", "Dm", "Bb", "C", "F", "Dm", "Bb", "C"],
    melody: [
      {
        inst: "flute",
        vel: 0.9,
        bars: [
          "F5:2 A5:2 C6:4 A5:2 F5:2 G5:4",
          "A5:2 D6:2 F6:4 D6:2 A5:2 F5:4",
          "Bb5:2 D6:2 F6:4 D6:2 Bb5:2 C6:4",
          "G5:4 C6:4 E6:8",
          "C6:2 F6:2 A6:4 F6:2 C6:2 D6:4",
          "D6:4 A5:4 F5:4 A5:4",
          "F5:4 Bb5:4 D6:4 F6:4",
          "E6:8 C6:8",
        ],
      },
    ],
    parts: [
      { inst: "bell", octave: 4, vel: 0.5, pattern: "0.1.2.3.2.1.0.1." },
      { inst: "bass", octave: 2, vel: 0.75, pattern: "R-----F-R-----F-" },
      { inst: "pad", octave: 3, vel: 0.6, pattern: "C---------------" },
    ],
    drums: { kick: "x.......x.......", shaker: "o.o.o.o.o.o.o.o." },
  };

  T.pk_x_cave = {
    bpm: 88,
    swing: 0.08,
    chords: ["Am", "F", "Dm", "E", "Am", "F", "G", "E"],
    melody: [
      {
        inst: "flute",
        vel: 0.85,
        bars: [
          "A5:2 C6:2 E6:4 C6:2 A5:2 B5:4",
          "A5:2 C6:2 F6:4 C6:2 A5:2 G5:4",
          "D6:2 F6:2 A6:4 F6:2 D6:2 E6:4",
          "G#5:4 B5:4 E6:8",
          "E6:4 C6:4 A5:4 C6:4",
          "C6:4 A5:4 F5:8",
          "B5:2 D6:2 G6:4 D6:2 B5:2 A5:4",
          "G#5:6 B5:2 E6:8",
        ],
      },
    ],
    parts: [
      { inst: "bell", octave: 4, vel: 0.5, pattern: "0.......2......." },
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R.R.....R.R....." },
      { inst: "pad", octave: 3, vel: 0.9, pattern: "C---------------" },
    ],
    drums: { kick: "x.......x.......", hat: "..o...o...o...o." },
  };

  // The other six biomes (opened since): each walk track has its own key and colour.
  T.pk_x_power = {
    bpm: 124,
    chords: ["D", "A", "Bm", "G", "D", "A", "G", "A"],
    melody: [
      {
        inst: "lead",
        vel: 0.6,
        bars: [
          "D5:2 F#5:2 A5:2 D6:2 C#6:4 A5:4",
          "E5:2 A5:2 C#6:2 E6:2 D6:4 C#6:4",
          "F#5:2 B5:2 D6:2 F#6:2 E6:4 D6:4",
          "D6:4 B5:4 G5:8",
          "A5:2 D6:2 F#6:2 A6:2 F#6:4 D6:4",
          "E6:2 C#6:2 A5:2 C#6:2 E6:8",
          "B5:2 D6:2 G6:2 D6:2 B5:4 G5:4",
          "C#6:6 E6:2 A5:8",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.9, pattern: "R.RRR.RRF.FFO.OF" },
      { inst: "pluck", octave: 4, vel: 0.45, pattern: "0.2.3.2.1.2.3.4." },
      { inst: "pad", octave: 3, vel: 0.5, pattern: "C-------C-------" },
    ],
    drums: { kick: "x.....x.x.......", snare: "....o.......o...", hat: "x.o.x.o.x.o.x.o." },
  };

  T.pk_x_cold = {
    bpm: 80,
    chords: ["Bm", "G", "D", "A", "Bm", "G", "F#m", "A"],
    melody: [
      {
        inst: "bell",
        vel: 0.8,
        bars: [
          "B5:4 D6:2 F#6:2 E6:4 D6:4",
          "D6:4 B5:4 G5:8",
          "F#5:2 A5:2 D6:4 C#6:4 A5:4",
          "E6:4 C#6:4 A5:8",
          "D6:2 F#6:2 B6:4 A6:4 F#6:4",
          "G6:4 D6:4 B5:8",
          "C#6:4 F#6:4 A5:4 C#6:4",
          "E6:8 A5:4 C#6:4",
        ],
      },
    ],
    parts: [
      { inst: "pad", octave: 3, vel: 0.9, pattern: "C---------------" },
      { inst: "bass", octave: 2, vel: 0.7, pattern: "R-------F-------" },
      { inst: "pluck", octave: 5, vel: 0.25, pattern: "0.....2.....1..." },
    ],
    drums: { hat: "o...o...o...o..." },
  };

  T.pk_x_swamp = {
    bpm: 92,
    swing: 0.22,
    chords: ["Dm", "Gm", "A", "Dm", "Bb", "Gm", "A", "Dm"],
    melody: [
      {
        inst: "flute",
        vel: 0.9,
        shift: -12,
        bars: [
          "D5:4 F5:2 A5:2 G5:4 F5:4",
          "G5:4 Bb5:4 D6:8",
          "C#6:4 A5:4 E5:8",
          "D6:6 A5:2 F5:8",
          "Bb5:4 D6:4 F6:4 D6:4",
          "G5:4 Bb5:4 A5:4 G5:4",
          "E5:4 G5:4 A5:4 C#6:4",
          "D6:12 -:4",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.85, pattern: "R--R--R-R--R--F-" },
      { inst: "bell", octave: 4, vel: 0.4, pattern: "0...2...1...2..." },
      { inst: "pad", octave: 3, vel: 0.7, pattern: "C---------------" },
    ],
    drums: { kick: "x.....x.........", shaker: "o.o.o.o.o.o.o.o." },
  };

  T.pk_x_highland = {
    bpm: 108,
    chords: ["G", "Em", "C", "D", "G", "Em", "C", "D"],
    melody: [
      {
        inst: "flute",
        vel: 0.95,
        bars: [
          "G5:2 B5:2 D6:4 B5:2 G5:2 A5:4",
          "G5:2 B5:2 E6:4 B5:2 G5:2 F#5:4",
          "E5:2 G5:2 C6:4 G5:2 E5:2 G5:4",
          "F#5:4 A5:4 D6:8",
          "D6:2 G6:2 B6:4 G6:2 D6:2 E6:4",
          "E6:2 B5:2 G5:2 B5:2 E6:8",
          "C6:4 E6:4 G6:4 E6:4",
          "D6:6 A5:2 F#5:8",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R.R.R.R.F.F.O.F." },
      { inst: "pluck", octave: 4, vel: 0.5, pattern: "0.2.1.2.3.2.1.2." },
      { inst: "pad", octave: 3, vel: 0.5, pattern: "C-------C-------" },
    ],
    drums: { kick: "x.....x.x.......", snare: "....o.......o...", hat: "o.o.o.o.o.o.o.o." },
  };

  T.pk_x_coast = {
    bpm: 106,
    swing: 0.12,
    chords: ["C", "Bb", "F", "G", "C", "Bb", "F", "G"],
    melody: [
      {
        inst: "flute",
        vel: 0.9,
        bars: [
          "C6:2 G5:2 E5:2 G5:2 C6:4 D6:4",
          "D6:2 Bb5:2 F5:2 Bb5:2 D6:4 C6:4",
          "A5:2 C6:2 F6:4 C6:2 A5:2 G5:4",
          "B5:4 D6:4 G6:8",
          "E6:2 C6:2 G5:2 C6:2 E6:4 D6:4",
          "F6:2 D6:2 Bb5:2 D6:2 F6:4 E6:4",
          "C6:4 A5:4 F5:4 A5:4",
          "D6:8 B5:4 G5:4",
        ],
      },
    ],
    parts: [
      { inst: "bell", octave: 4, vel: 0.5, pattern: "0.1.2.1.0.1.2.1." },
      { inst: "bass", octave: 2, vel: 0.75, pattern: "R-----F-R-----F-" },
      { inst: "pad", octave: 3, vel: 0.6, pattern: "C---------------" },
    ],
    drums: { kick: "x.......x.......", shaker: "o.o.o.o.o.o.o.o." },
  };

  T.pk_x_desert = {
    bpm: 96,
    chords: ["Am", "Bb", "Am", "E", "Am", "Dm", "E", "Am"],
    melody: [
      {
        inst: "flute",
        vel: 0.9,
        bars: [
          "A5:2 C6:2 E6:4 D6:2 C6:2 B5:4",
          "Bb5:2 D6:2 F6:4 D6:2 Bb5:2 A5:4",
          "C6:2 E6:2 A6:4 E6:2 C6:2 B5:4",
          "G#5:4 B5:4 E6:8",
          "A5:4 C6:4 E6:4 C6:4",
          "D6:2 F6:2 A6:4 F6:2 D6:2 E6:4",
          "G#5:2 B5:2 E6:4 D6:2 B5:2 G#5:4",
          "A5:8 E5:8",
        ],
      },
    ],
    parts: [
      { inst: "pluck", octave: 4, vel: 0.45, pattern: "0.2.0.1.0.2.0.1." },
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R--R--F-R--R--F-" },
      { inst: "pad", octave: 3, vel: 0.6, pattern: "C---------------" },
    ],
    drums: { kick: "x.......x.......", hat: "o.o.o.o.o.o.o.o." },
  };

  // ---------------- the catch scene ----------------

  T.pk_catch = {
    bpm: 116,
    chords: ["Em", "C", "D", "Em", "Em", "C", "B", "B"],
    melody: [
      {
        inst: "flute",
        vel: 0.85,
        bars: [
          "B5:2 E6:2 B5:2 G5:2 E5:4 G5:4",
          "C6:2 G5:2 E5:2 G5:2 C6:4 B5:4",
          "D6:2 A5:2 F#5:2 A5:2 D6:4 C#6:4",
          "B5:6 G5:2 E5:8",
          "E6:2 G6:2 E6:2 B5:2 G5:4 B5:4",
          "C6:2 E6:2 G6:2 E6:2 C6:4 G5:4",
          "D#6:2 F#6:2 B5:2 D#6:2 F#6:4 D#6:4",
          "B5:8 -:8",
        ],
      },
    ],
    parts: [
      { inst: "bass", octave: 2, vel: 0.8, pattern: "R.R.R.R.R.R.R.F." },
      { inst: "pluck", octave: 4, vel: 0.45, pattern: "0.2.1.2.0.2.1.2." },
      { inst: "pad", octave: 3, vel: 0.55, pattern: "C-------C-------" },
    ],
    drums: {
      kick: "x.....x.x.......",
      snare: "....o.......o...",
      hat: "o.o.o.o.o.o.o.o.",
    },
  };

  // Registered additively: a name that already exists is never replaced.
  for (const [name, song] of Object.entries(T))
    if (!G.MUSIC[name]) G.MUSIC[name] = song;

  return { NAMES: Object.keys(T), SCORES: T };
})();
