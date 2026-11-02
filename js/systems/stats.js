/* ============ stats.js — physical / special attack and defenses ============
 * As in the games: every attack is physical or special (G.Moves, m.cat).
 * Physical ones hit with your Pokémon's Attack (mon.pa) and special ones with its
 * Special Attack (mon.sa); 'atk' is still the higher of the two, so
 * with attacks on its strong side it hits the same as before 18-10-2026.
 *
 * Defenses (mon.df / mon.sd, the games' base stats), softened so that
 * none becomes impossible: at 75 (the average) no change; with a lot, up to
 * 22 % less damage; with little, up to 25 % more.
 *   - Enemies defend against your physical attacks with their Defense and against
 *     special ones with their Special Defense.
 *   - Each enemy hits with its strong side (physical if its Attack is higher than
 *     its Special Attack) and you defend with the matching defense.
 * Damage from Arceus (pure) and from traps ignores all of this.
 */
G.Stats = (() => {
  const REF = 75, EXP = 0.35, LO = 0.78, HI = 1.25;
  const NAME = { physical: 'Physical', special: 'Special' };

  /** Damage-taken multiplier for whoever has that base defense. */
  function guard(def) { return G.U.clamp(Math.pow(REF / Math.max(5, def || REF), EXP), LO, HI); }

  return {
    NAME,
    /**
     * Damage a Pokémon (mon with df/sd) takes from a hit of category cat.
     * No category or no data: ×1.
     */
    taken(mon, cat) {
      if (!mon || !cat) return 1;
      return guard(cat === 'special' ? mon.sd : mon.df);
    },
    /** A Pokémon's strong side: 'physical' | 'special' (tie: physical). */
    sideOf(mon) {
      if (!mon || mon.pa == null || mon.sa == null) return 'physical';
      return mon.sa > mon.pa ? 'special' : 'physical';
    },
    /** How well an attack performs with this Pokémon relative to its strong side (1 = same). */
    fit(mon, cat) {
      if (!mon || !cat || mon.pa == null) return 1;
      return (cat === 'special' ? mon.sa : mon.pa) / mon.atk;
    }
  };
})();
