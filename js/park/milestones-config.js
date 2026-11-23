/* ============ milestones-config.js — Pokemon Park: how the last twelve evolution achievements are earned (design doc 6.3, 22.3) ============
 * Data only. The rules are in milestones.js; the screens in js/ui/park-milestones-ui.js; move recoil and styles are fields of the lessons in
 * evolution-config.js (LESSONS) and their counting is in evolution.js. Until now these twelve ids of G.ACHIEVEMENT_DEFS were listed as "not available yet"
 * (EvoConfig.DEFERRED, now empty): each one gets a source the single-player park can give, close to what the achievement says.
 *
 *   id                      the park's version of it                                                            kind
 *   beauty_showcase         a Pokémon ON SHOW on the trainer card, living in a park with a Welcome Center and a   derived (nothing stored)
 *                           Thriving mood, happy and a friend: "shine at a park showcase and win over visitors"
 *   coop_session            a Survivor co-op run was finished on this account (save.stats.bestGroupTime)           derived (a read of the save)
 *   defeat_bisharp_leaders  three Bisharp knocked out in expedition battles (the park's own knock-out counter)     derived
 *   meltan_candies          a Meltan is shared candy (berries) CANDY.need times (400 candies in the main games)    counter r.cnt.candy, then r.ach
 *   recoil_damage:294       recoil moves cost the user stamina in expedition battles (Double-Edge, Head Smash)     counter r.cnt.recoil
 *   shed_shell              a Nincada evolves with room in its park: its shell becomes a Shedinja resident         derived (room), and the shell joins
 *   spin_treat              a Milcery is spun at the Care Center while the player holds a sweet                   r.ach
 *   trade_with:shelmet      a bond exchange with a Bug-type resident of the same park (Shelmet is not in the        the exchange (evolution.js)
 *                           Pokédex of the game: stand-in)
 *   style_move:agile        an agile-style lesson used STYLE.need times in expedition battles                      counter r.cnt['style:agile']
 *   tower_of_darkness       the Tower trips: TOWER.need expeditions finished from a Cave park with it on the team  counter r.cnt['tower:dark']
 *   tower_of_waters         the same from a Lake park                                                              counter r.cnt['tower:water']
 *   turn_upside_down        a Training Yard practice at night (the upside-down story: a night spent up)           r.ach
 */
G.Park = G.Park || {};
G.Park.MilestonesConfig = (() => {
  const SHOWCASE = { mood: 75, happy: 80, friend: 50 }; // the park's mood (Thriving), the Pokémon's happiness and friendship
  const BISHARP = { dex: 625, need: 3 };
  const CANDY = { species: 808, berries: 3, need: 40, friend: 0.5 }; // a candy costs berries; 40 here for the 400 of the main games
  const SHELL = { from: 290, shell: 292 }; // Nincada -> Ninjask also leaves a Shedinja when its park has room
  const SPIN = { species: 868, building: "care_center", item: "sweet", stamina: 1 };
  const TOWER = {
    need: 3,
    dark: { id: "tower_of_darkness", key: "tower:dark", biome: "cave", region: "echo_tunnels", name: "Tower of Darkness" },
    waters: { id: "tower_of_waters", key: "tower:water", biome: "lake", region: "lakeside_run", name: "Tower of Waters" },
  };
  const UPSIDE = { species: [686], from: 21, to: 5 }; // local hours: from 21:00 to 05:00 is night
  const BUG_PARTNER_TYPE = "bug"; // the stand-in for the Shelmet of trade_with:shelmet
  const SHELMET_EXCLUDE = 588; // a Karrablast does not count as its own partner

  return { SHOWCASE, BISHARP, CANDY, SHELL, SPIN, TOWER, UPSIDE, BUG_PARTNER_TYPE, SHELMET_EXCLUDE };
})();
