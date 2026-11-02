#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Downloads the PokeAPI evolution data once and writes js/data/evolutions.js
(G.EVOLUTIONS and its companion tables). The game itself makes no internet
requests: the output is a plain .js committed to the repository.

    python tools/fetch_evolutions.py              # uses tools/cache/evolutions/, downloads only what is missing
    python tools/fetch_evolutions.py --offline    # never touches the network (fails if the cache is incomplete)
    python tools/fetch_evolutions.py --refresh    # ignores the cache and downloads everything again

Raw PokeAPI responses (evolution-chain, evolution-trigger, item) are cached under
tools/cache/evolutions/ (gitignored), so the script can be re-run offline.

Every PokeAPI evolution condition is translated into one of the SIX park-playable
triggers (see docs/Pokemon_Park_Game_Design_Document.md, 6.3 "Evolution data"):

    level                 {k:'level', v:16}
    friendship            {k:'friendship', v:65}             (0-100 scale, see friendship())
    item                  {k:'item', v:'thunder_stone'}
    time_or_weather       {k:'time', v:'night'} · {k:'weather', v:'rain'}
    habitat_milestone     {k:'habitat', v:'cold_reserve', lv:2}   (see HABITAT_MAP)
    expedition_achievement{k:'ach', v:'bond_trade'}               (see ACHIEVEMENT_DEFS)

An edge `{to, when:[...]}` needs ALL of its conditions; alternatives are separate
edges of the same species. Evolution is always optional and player-confirmed.
"""
import json
import os
import re
import sys
import urllib.request
from collections import Counter, OrderedDict
from concurrent.futures import ThreadPoolExecutor

API = 'https://pokeapi.co/api/v2'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEX = os.path.join(ROOT, 'js', 'data', 'pokedex.js')
OUT = os.path.join(ROOT, 'js', 'data', 'evolutions.js')
CACHE = os.path.join(ROOT, 'tools', 'cache', 'evolutions')

OFFLINE = '--offline' in sys.argv
REFRESH = '--refresh' in sys.argv

# ---------------------------------------------------------------------------
# Mapping tables (the design decisions; documented in the GDD, section 6.3)
# ---------------------------------------------------------------------------

# The six park triggers, and which condition kind belongs to which.
TRIGGER_OF = OrderedDict([
    ('level', 'level'),
    ('friendship', 'friendship'),
    ('item', 'item'),
    ('time', 'time_or_weather'),
    ('weather', 'time_or_weather'),
    ('habitat', 'habitat_milestone'),
    ('ach', 'expedition_achievement'),
])
TRIGGERS = ['level', 'friendship', 'item', 'time_or_weather', 'habitat_milestone', 'expedition_achievement']
KIND_ORDER = list(TRIGGER_OF)  # canonical order of conditions inside an edge

# PokeAPI `location` -> park habitat. These are the "special rock / magnetic field"
# places: Magnetic Field -> power_garden, Mossy Rock -> forest (or meadow for open
# routes), Icy Rock -> cold_reserve. `lv` is the habitat level the resident must
# thrive in. `lake` and `cave` are valid park habitats, kept as targets for new
# locations (only Dusty Bowl needs `cave` today).
HABITAT_LV = 2
HABITAT_MAP = OrderedDict([
    # Magnetic fields
    ('mt-coronet', ('power_garden', 'magnetic')),
    ('chargestone-cave', ('power_garden', 'magnetic')),
    ('kalos-route-13', ('power_garden', 'magnetic')),
    ('new-mauville', ('power_garden', 'magnetic')),
    ('vast-poni-canyon', ('power_garden', 'magnetic')),
    ('blush-mountain', ('power_garden', 'magnetic')),
    # Mossy rocks
    ('eterna-forest', ('forest', 'mossy')),
    ('pinwheel-forest', ('forest', 'mossy')),
    ('petalburg-woods', ('forest', 'mossy')),
    ('lush-jungle', ('forest', 'mossy')),
    ('kalos-route-20', ('meadow', 'mossy')),
    # Icy rocks
    ('sinnoh-route-217', ('cold_reserve', 'icy')),
    ('twist-mountain', ('cold_reserve', 'icy')),
    ('frost-cavern', ('cold_reserve', 'icy')),
    ('shoal-cave', ('cold_reserve', 'icy')),
    ('mount-lanakila', ('cold_reserve', 'icy')),
    # Ruins
    ('dusty-bowl', ('cave', 'ruins')),
])
PARK_HABITATS = ['meadow', 'forest', 'lake', 'cave', 'power_garden', 'cold_reserve']

# Time of day. `full-moon` becomes the park's special night `full_moon`
# (a full_moon state also satisfies a plain `night` requirement).
TIME_MAP = {'day': 'day', 'night': 'night', 'dusk': 'dusk', 'full-moon': 'full_moon'}

# Item aliases: several PokeAPI items that are the same thing in the park.
ITEM_ALIAS = {sweet: 'sweet' for sweet in (
    'strawberry-sweet', 'berry-sweet', 'love-sweet', 'star-sweet', 'clover-sweet',
    'flower-sweet', 'ribbon-sweet')}
ALIAS_NAMES = {'sweet': 'Sweet (any flavor)'}

# Evolution trigger -> achievement for triggers with no park equivalent.
# `level-up`, `use-item`, `use-move`, `take-damage` and `in-battle-level-up` add nothing by themselves
# (their parameters min_level / item / used_move / min_damage_taken carry the condition; a battle
# level-up is just a level-up in the park, where levels come from expeditions).
PLAIN_TRIGGERS = {'level-up', 'use-item', 'use-move', 'take-damage', 'in-battle-level-up'}
TRIGGER_ACH = {
    'spin': 'spin_treat',
    'shed': 'shed_shell',
    'three-critical-hits': 'critical_hits:3',
    'strong-style-move': 'style_move:strong',
    'agile-style-move': 'style_move:agile',
    'three-defeated-bisharp': 'defeat_bisharp_leaders',
    'meltan-candies': 'meltan_candies',
    'tower-of-darkness': 'tower_of_darkness',
    'tower-of-waters': 'tower_of_waters',
    'gimmighoul-coins': 'gimmighoul_coins',
}
# 'trade' and 'recoil-damage' / 'take-damage' are handled in map_detail (they take parameters).

# PokeAPI detail fields that are consumed by map_detail. Anything else is reported as unmapped.
HANDLED_FIELDS = {
    'trigger', 'min_level', 'min_happiness', 'min_affection', 'min_beauty', 'item', 'held_item',
    'time_of_day', 'needs_overworld_rain', 'location', 'near_special_rock', 'gender',
    'known_move', 'known_move_type', 'used_move', 'min_move_count', 'min_damage_taken',
    'min_steps', 'relative_physical_stats', 'party_species', 'party_type', 'trade_species',
    'turn_upside_down', 'needs_multiplayer', 'condition_expression',
}
# Fields that only select a visual form / game version: species-level data ignores them.
FORM_ONLY_FIELDS = {'version_group', 'is_default', 'region', 'required_pokemon_form',
                    'evolved_pokemon_form', 'allowed_natures'}


def friendship(happiness=None, affection=None):
    """PokeAPI friendship (0-255) or Pokemon-Amie affection (0-5 hearts) -> game friendship 0-100,
    rounded to the nearest 5 so thresholds read cleanly (160 -> 65, 220 -> 85, 2 hearts -> 40)."""
    pct = happiness / 255 * 100 if happiness is not None else affection / 5 * 100
    return int(round(pct / 5.0)) * 5


# condition_expression (EC/PID based random picks) -> achievement. These are not skills
# the player can train: they pick a form/branch from a hidden per-individual roll.
FATE_EXPRESSIONS = {
    'PID 16 >> 10 % 4 <=': 'fate_a', 'EC 16 >> 10 % 4 <=': 'fate_a',   # Wurmple -> Silcoon
    'PID 16 >> 10 % 5 >=': 'fate_b', 'EC 16 >> 10 % 5 >=': 'fate_b',   # Wurmple -> Cascoon
    'EC 100 % 0 !=': 'fate_common',                                     # 99% form (Maushold, Dudunsparce)
    'EC 100 % 0 ==': 'fate_rare',                                       # 1% form
}
SPIN_EXPRESSION = re.compile(r'^SPIN_')
COLLAPSED = []  # groups of sibling edges merged by collapse_variants (reported in the summary)


# ---------------------------------------------------------------------------
# PokeAPI access with an on-disk cache
# ---------------------------------------------------------------------------

def http_get(url, retries=4):
    for _ in range(retries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'pokesurvivor/1.0'})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception:
            pass
    return None


def cached(rel, url):
    """Returns the JSON at `url`, from tools/cache/evolutions/<rel> when present."""
    path = os.path.join(CACHE, rel)
    if not REFRESH and os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    if OFFLINE:
        raise SystemExit(f'--offline: {rel} is not in the cache (run once with network access)')
    data = http_get(url)
    if data is None:
        raise SystemExit(f'Could not download {url}')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False)
    return data


def pmap(fn, items):
    with ThreadPoolExecutor(max_workers=8) as ex:
        return list(ex.map(fn, items))


def load_dex():
    src = open(DEX, encoding='utf-8').read()
    rows = [json.loads(r) for r in re.findall(r'^  (\{"dex":.*\}),?$', src, re.M)]
    return {r['dex']: r['name'] for r in rows}


def sid(ref):
    return int(ref['url'].rstrip('/').split('/')[-1])


def title(slug):
    return ' '.join(w.capitalize() for w in re.split(r'[-_]', slug))


def idn(slug):
    """PokeAPI slug -> game id (snake_case)."""
    return slug.replace('-', '_')


def english(names, fallback):
    for n in names:
        if n['language']['name'] == 'en':
            return n['name']
    return fallback


# ---------------------------------------------------------------------------
# Translating one PokeAPI evolution_details entry into park conditions
# ---------------------------------------------------------------------------

def map_detail(d, unmapped):
    """Returns the list of conditions (all must hold) for one PokeAPI detail."""
    when = []
    trig = d['trigger']['name']
    val = lambda k: d.get(k) not in (None, '', False, [])

    for k in d:
        if k not in HANDLED_FIELDS and k not in FORM_ONLY_FIELDS and val(k):
            unmapped[f'field:{k}'] += 1

    if val('min_level'):
        when.append({'k': 'level', 'v': int(d['min_level'])})
    if val('min_happiness'):
        when.append({'k': 'friendship', 'v': friendship(happiness=d['min_happiness'])})
    if val('min_affection'):
        when.append({'k': 'friendship', 'v': friendship(affection=d['min_affection'])})
    for key in ('item', 'held_item'):
        if val(key):
            slug = d[key]['name']
            when.append({'k': 'item', 'v': ITEM_ALIAS.get(slug, idn(slug)), '_slug': slug, '_role': key})
    if val('time_of_day'):
        t = TIME_MAP.get(d['time_of_day'])
        if t is None:
            unmapped[f'time_of_day:{d["time_of_day"]}'] += 1
        else:
            when.append({'k': 'time', 'v': t})
    if d.get('needs_overworld_rain'):
        when.append({'k': 'weather', 'v': 'rain'})
    if val('location'):
        loc = d['location']['name']
        if loc not in HABITAT_MAP:
            unmapped[f'location:{loc}'] += 1
        else:
            when.append({'k': 'habitat', 'v': HABITAT_MAP[loc][0], 'lv': HABITAT_LV})

    # ---- everything below has no direct park equivalent: expedition achievements ----
    def ach(a):
        when.append({'k': 'ach', 'v': a})

    if trig == 'trade':
        ach('trade_with:' + idn(d['trade_species']['name']) if val('trade_species') else 'bond_trade')
    elif trig in TRIGGER_ACH:
        ach(TRIGGER_ACH[trig])
    elif trig == 'recoil-damage':
        ach(f'recoil_damage:{d["min_damage_taken"]}' if val('min_damage_taken') else 'recoil_damage')
    elif trig not in PLAIN_TRIGGERS:
        unmapped[f'trigger:{trig}'] += 1
    if val('min_damage_taken') and trig != 'recoil-damage':
        ach(f'damage_taken:{d["min_damage_taken"]}')
    if val('gender'):
        g = {1: 'female', 2: 'male'}.get(d['gender'])
        if g is None:
            unmapped[f'gender:{d["gender"]}'] += 1
        else:
            ach('gender:' + g)
    if val('known_move'):
        ach('learn_move:' + idn(d['known_move']['name']))
    if val('known_move_type'):
        ach('learn_move_type:' + d['known_move_type']['name'])
    if val('used_move'):
        ach(f'use_move:{idn(d["used_move"]["name"])}:{d.get("min_move_count") or 1}')
    elif val('min_move_count'):
        unmapped['field:min_move_count(no used_move)'] += 1
    if val('min_steps'):
        ach(f'walk_steps:{d["min_steps"]}')
    if d.get('relative_physical_stats') is not None:
        ach({1: 'stats_atk_gt_def', -1: 'stats_def_gt_atk', 0: 'stats_balanced'}[d['relative_physical_stats']])
    if val('min_beauty'):
        ach('beauty_showcase')
    if val('party_species'):
        ach('party_with:' + idn(d['party_species']['name']))
    if val('party_type'):
        ach('party_with_type:' + d['party_type']['name'])
    if d.get('turn_upside_down'):
        ach('turn_upside_down')
    if d.get('needs_multiplayer'):
        ach('coop_session')
    ce = d.get('condition_expression')
    if ce:
        expr = ce['expression']
        if expr in FATE_EXPRESSIONS:
            ach(FATE_EXPRESSIONS[expr])
        elif SPIN_EXPRESSION.match(expr):
            pass  # direction/duration of the spin only selects the Alcremie form: `spin_treat` covers it
        else:
            unmapped[f'condition_expression:{expr}'] += 1
    return when


# ---------------------------------------------------------------------------
# Edge normalisation
# ---------------------------------------------------------------------------

def canon(when):
    """Canonical, hashable form of a condition list."""
    def key(c):
        return (KIND_ORDER.index(c['k']), str(c['v']))
    out, seen = [], set()
    for c in sorted(when, key=key):
        c = {k: v for k, v in c.items() if not k.startswith('_')}
        t = json.dumps(c, sort_keys=True)
        if t not in seen:
            seen.add(t)
            out.append(c)
    return out


def sig(when, skip=None):
    return json.dumps([c for c in when if not (skip and skip(c))], sort_keys=True)


def collapse_variants(edges):
    """Sibling alternatives that differ ONLY in a form selector are the same species-level
    evolution (the selector just picks the form): keep one edge without the selector.
      - gender / hidden fate roll: Meowstic male/female -> level 25; Maushold 99%/1% -> level 25
      - time of day: Lycanroc day/night/dusk -> level 25; Alcremie day/night/dusk -> sweet + spin
    A lone requirement (Salazzle: female only; Eevee -> Umbreon: night only) is a real
    restriction and is kept."""
    selectors = [
        lambda c: c['k'] == 'ach' and c['v'].startswith('gender:'),
        lambda c: c['k'] == 'ach' and c['v'].startswith('fate_'),
        lambda c: c['k'] == 'time',
    ]
    for sel in selectors:
        groups = OrderedDict()
        for e in edges:
            groups.setdefault(sig(e, sel), []).append(e)
        out = []
        for g in groups.values():
            values = {json.dumps([c for c in e if sel(c)]) for e in g}
            if len(g) > 1 and len(values) > 1:
                out.append([c for c in g[0] if not sel(c)])
                COLLAPSED.append(g)
            else:
                out.extend(g)
        edges = out
    return edges


def dedupe(edges):
    seen, out = set(), []
    for e in edges:
        s = sig(e)
        if s not in seen:
            seen.add(s)
            out.append(e)
    return out


def merge_friendship(edges):
    """Edges identical except for the friendship threshold: keep the lowest (the most lenient)."""
    sel = lambda c: c['k'] == 'friendship'
    best = OrderedDict()
    for e in edges:
        k = sig(e, sel)
        f = [c['v'] for c in e if sel(c)]
        if k not in best or (f and f[0] < [c['v'] for c in best[k] if sel(c)][0]):
            if k in best and not f:
                continue
            best[k] = e
    return list(best.values())


def absorb(edges):
    """Drops an edge whose conditions are a superset of another edge's: the smaller edge
    already covers it (alternatives are OR, so the stricter edge adds nothing)."""
    sets = [{json.dumps(c, sort_keys=True) for c in e} for e in edges]
    keep = []
    for i, e in enumerate(edges):
        if any(j != i and sets[j] < sets[i] for j in range(len(edges))):
            continue
        keep.append(e)
    return keep


def normalise(edges):
    edges = dedupe([canon(e) for e in edges])
    edges = collapse_variants(edges)
    edges = dedupe(edges)
    edges = merge_friendship(edges)
    edges = absorb(edges)
    return edges


# ---------------------------------------------------------------------------
# Achievement catalogue (names/descriptions the game can show; implement gradually)
# ---------------------------------------------------------------------------

def move_name(slug):
    return title(slug)


def ach_def(a):
    """Returns (name, description, category, source) for an achievement id."""
    base, *p = a.split(':')
    if a == 'bond_trade':
        return ('Bond Exchange', 'Trade this Pokemon with another ranger or sanctuary to deepen its bond.', 'bond', 'trigger trade')
    if base == 'trade_with':
        n = title(p[0])
        return (f'Trade With {n}', f'Complete a bond exchange with a {n}.', 'bond', 'trade_species')
    if base == 'learn_move':
        n = move_name(p[0])
        return (f'Learn {n}', f'Teach it {n} through training or an expedition reward.', 'training', 'known_move')
    if base == 'learn_move_type':
        n = title(p[0])
        return (f'Learn a {n}-type Move', f'Have it know any {n}-type move.', 'training', 'known_move_type')
    if base == 'use_move':
        n = move_name(p[0])
        return (f'Master {n}', f'Use {n} {p[1]} times on expeditions.', 'training', 'used_move')
    if base == 'style_move':
        return (f'{title(p[0])} Style Mastery', f'Master a {p[0]}-style move in expedition battles.', 'training', 'trigger *-style-move')
    if base == 'walk_steps':
        return (f'Walk {p[0]} Steps', f'Walk {p[0]} steps with it as the lead partner on expeditions.', 'training', 'min_steps')
    if base == 'damage_taken':
        return ('Endure the Hit', f'Take {p[0]} damage in one expedition battle and keep going.', 'challenge', 'min_damage_taken')
    if base == 'recoil_damage':
        return ('Recoil Veteran', f'Suffer {p[0]} recoil damage in expedition battles.' if p else 'Suffer recoil damage in expedition battles.', 'challenge', 'trigger recoil-damage')
    if base == 'critical_hits':
        return ('Critical Streak', f'Land {p[0]} critical hits in a single expedition battle.', 'challenge', 'trigger three-critical-hits')
    if base == 'stats_atk_gt_def':
        return ('Power Trainee', 'Train it until its Attack outgrows its Defense.', 'trait', 'relative_physical_stats=1')
    if base == 'stats_def_gt_atk':
        return ('Guard Trainee', 'Train it until its Defense outgrows its Attack.', 'trait', 'relative_physical_stats=-1')
    if base == 'stats_balanced':
        return ('Balanced Trainee', 'Train it until its Attack and Defense are equal.', 'trait', 'relative_physical_stats=0')
    if base == 'beauty_showcase':
        return ('Beauty Showcase', 'Shine at a park showcase and win over the visitors.', 'challenge', 'min_beauty')
    if base == 'party_with':
        n = title(p[0])
        return (f'Team With {n}', f'Bring a {n} on the same expedition team.', 'bond', 'party_species')
    if base == 'party_with_type':
        n = title(p[0])
        return (f'Team With {n}-type', f'Bring a {n}-type partner on the same expedition team.', 'bond', 'party_type')
    if base == 'turn_upside_down':
        return ('Topsy-Turvy', 'Complete the upside-down story event with this Pokemon.', 'challenge', 'turn_upside_down')
    if base == 'coop_session':
        return ('Co-op Partner', 'Play a co-op session with another player.', 'bond', 'needs_multiplayer')
    if base == 'spin_treat':
        return ('Sweet Swirl', 'Spin it around while it holds a sweet at the Care Center.', 'challenge', 'trigger spin')
    if base == 'shed_shell':
        return ('Empty Shell', 'Leave a spare roster slot open when it evolves: its shell becomes a new resident.', 'challenge', 'trigger shed')
    if base == 'defeat_bisharp_leaders':
        return ('Leader Takedown', 'Defeat three Bisharp that lead their groups on expeditions.', 'challenge', 'trigger three-defeated-bisharp')
    if base == 'meltan_candies':
        return ('Candy Hoard', 'Feed it a large stock of Meltan Candy (400 in the main games).', 'challenge', 'trigger meltan-candies')
    if base == 'tower_of_darkness':
        return ('Tower of Darkness', 'Complete the Tower of Darkness story event.', 'challenge', 'trigger tower-of-darkness')
    if base == 'tower_of_waters':
        return ('Tower of Waters', 'Complete the Tower of Waters story event.', 'challenge', 'trigger tower-of-waters')
    if base == 'gimmighoul_coins':
        return ('Coin Collection', 'Collect 999 Gimmighoul Coins on expeditions.', 'challenge', 'trigger gimmighoul-coins')
    if base == 'gender':
        return (f'{title(p[0])} Individual', f'This evolution is only available to {p[0]} individuals.', 'trait', 'gender')
    if a == 'fate_a':
        return ('Fate A', 'Hidden fate roll of this individual lands on branch A (decided once, when it is caught or hatched).', 'trait', 'condition_expression')
    if a == 'fate_b':
        return ('Fate B', 'Hidden fate roll of this individual lands on branch B (decided once, when it is caught or hatched).', 'trait', 'condition_expression')
    if a == 'fate_common':
        return ('Common Fate', 'Hidden fate roll: the common (99%) form.', 'trait', 'condition_expression')
    if a == 'fate_rare':
        return ('Rare Fate', 'Hidden fate roll: the rare (1%) form.', 'trait', 'condition_expression')
    raise SystemExit(f'No definition for achievement {a}')


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    dex_names = load_dex()
    dex = set(dex_names)
    print(f'Pokedex: {len(dex)} species')

    index = cached('chain-index.json', f'{API}/evolution-chain?limit=2000')
    chains = pmap(lambda r: cached(f'chain/{r["url"].rstrip("/").split("/")[-1]}.json', r['url']), index['results'])
    print(f'Evolution chains: {len(chains)}')

    triggers_idx = cached('trigger-index.json', f'{API}/evolution-trigger?limit=100')
    triggers = pmap(lambda r: cached(f'trigger/{r["name"]}.json', r['url']), triggers_idx['results'])
    trigger_names = {t['name']: english(t['names'], title(t['name'])) for t in triggers}

    # Walk every chain: raw edges (from, to, detail) over all species.
    raw, babies = [], set()
    unmapped = Counter()

    def walk(node, parent):
        s = sid(node['species'])
        if node.get('is_baby'):
            babies.add(s)
        for d in node['evolution_details']:
            if d['trigger']['name'] not in trigger_names:
                unmapped[f'trigger(unknown to PokeAPI):{d["trigger"]["name"]}'] += 1
            raw.append((parent, s, d))
        if parent is not None and not node['evolution_details']:
            raw.append((parent, s, None))
        for e in node['evolves_to']:
            walk(e, s)

    roots = []
    for c in chains:
        roots.append(sid(c['chain']['species']))
        walk(c['chain'], None)

    # Map every detail (also those of species outside the park Pokedex: the report must be complete).
    grouped = OrderedDict()
    missing_details = []
    for parent, child, d in raw:
        if parent is None:
            continue
        if d is None:
            missing_details.append((parent, child))
            continue
        grouped.setdefault((parent, child), []).append(map_detail(d, unmapped))

    # Normalise each (from, to) group, then keep the ones inside the park Pokedex.
    edges, dropped = {}, []
    for (a, b), whens in grouped.items():
        norm = normalise(whens)
        if a not in dex or b not in dex:
            dropped.append((a, b))
            continue
        edges.setdefault(a, []).extend({'to': b, 'when': w} for w in norm)

    # Validation: every kept edge needs at least one condition, all of a known kind.
    bad = []
    for a, es in edges.items():
        for e in es:
            if not e['when'] or any(c['k'] not in TRIGGER_OF for c in e['when']):
                bad.append((a, e))
    # A chain link with no details is a breeding relation (Phione/Manaphy), not an evolution.
    breeding_links = sorted((a, b) for a, b in missing_details if a in dex and b in dex)

    # Items needed by the kept edges.
    item_roles, item_slugs = {}, {}
    for a, es in edges.items():
        for e in es:
            for c in e['when']:
                if c['k'] == 'item':
                    item_roles.setdefault(c['v'], set()).add(e['to'])
    # canon() drops the private _slug/_role keys: recompute them from the raw details for naming.
    used_item_ids = set(item_roles)
    slug_by_id = {}
    for parent, child, d in raw:
        if d is None:
            continue
        for key in ('item', 'held_item'):
            if d.get(key):
                slug = d[key]['name']
                slug_by_id.setdefault(ITEM_ALIAS.get(slug, idn(slug)), set()).add((slug, key))
    fetch = sorted({slug for i in used_item_ids if i not in ALIAS_NAMES for slug, _ in slug_by_id[i]})
    item_data = dict(zip(fetch, pmap(lambda s: cached(f'item/{s}.json', f'{API}/item/{s}'), fetch)))
    items_needed = OrderedDict()
    for i in sorted(used_item_ids):
        roles = {r for _, r in slug_by_id[i]}
        slugs = sorted({s for s, _ in slug_by_id[i]})
        if i in ALIAS_NAMES:
            ent = OrderedDict([('name', ALIAS_NAMES[i]), ('cat', 'alias'), ('role', 'held'), ('alias_of', [idn(s) for s in slugs])])
        else:
            it = item_data[slugs[0]]
            ent = OrderedDict([('name', english(it['names'], title(slugs[0]))), ('cat', it['category']['name']),
                               ('role', 'use' if roles == {'item'} else 'held' if roles == {'held_item'} else 'use+held')])
        ent['for'] = sorted(item_roles[i])
        items_needed[i] = ent

    # Achievement catalogue (only the ones that kept edges use).
    ach_edges = Counter()
    for es in edges.values():
        for e in es:
            for c in e['when']:
                if c['k'] == 'ach':
                    ach_edges[c['v']] += 1
    ach_defs = OrderedDict()
    for a in sorted(ach_edges):
        name, desc, cat, src = ach_def(a)
        ach_defs[a] = OrderedDict([('name', name), ('desc', desc), ('cat', cat), ('src', src), ('edges', ach_edges[a])])

    # Habitat table: only the locations that appear in kept edges are interesting, but the
    # whole mapping is exported so new locations are a one-line change.
    habitat_map = OrderedDict((loc, OrderedDict([('habitat', h), ('lv', HABITAT_LV), ('rock', rock)]))
                              for loc, (h, rock) in HABITAT_MAP.items())

    # Families: root of the chain (inside the park Pokedex) and the stage index.
    child_of = {a: sorted({e['to'] for e in es}) for a, es in edges.items()}
    parents = {}
    for a, kids in child_of.items():
        for k in kids:
            parents.setdefault(k, []).append(a)
    multi = {k: v for k, v in parents.items() if len(v) > 1}
    families = {}
    for d in sorted(dex):
        if d in parents:
            continue
        stack = [(d, 0)]
        while stack:
            cur, st = stack.pop()
            if cur not in families or st < families[cur][1]:
                families[cur] = (d, st)
            for k in child_of.get(cur, []):
                stack.append((k, st + 1))
    assert set(families) == dex, 'every species must belong to a family'

    # Cycle check (the game relies on a DAG).
    state = {}

    def visit(n):
        if state.get(n) == 1:
            raise SystemExit(f'Cycle in evolutions at {n}')
        if state.get(n) == 2:
            return
        state[n] = 1
        for k in child_of.get(n, []):
            visit(k)
        state[n] = 2
    for n in dex:
        visit(n)

    # ------------------------------------------------------------------ write
    def J(o):
        return json.dumps(o, ensure_ascii=False, separators=(',', ':'))

    lines = []
    lines.append('/* ============ evolutions.js — GENERATED, do not edit by hand ============')
    lines.append(' * Produced by tools/fetch_evolutions.py from the PokeAPI evolution-chain,')
    lines.append(' * evolution-trigger and item endpoints (cached in tools/cache/evolutions/).')
    lines.append(' * The game makes no internet requests: this file is the data.')
    lines.append(' *')
    lines.append(' * G.EVOLUTIONS         { [fromDex]: [ { to: dex, when: [ {k, v[, lv]}, ... ] }, ... ] }')
    lines.append(' *                      `when` = ALL conditions must hold; several edges = ALTERNATIVES (any one).')
    lines.append(' *                      Evolution is always optional and confirmed by the player.')
    lines.append(' * Condition kinds (k) -> park trigger (G.EVOLUTION_TRIGGER_OF):')
    lines.append(' *   level        v = minimum level')
    lines.append(' *   friendship   v = minimum friendship on the game 0-100 scale (PokeAPI 0-255 / 5 Amie hearts, rounded to 5)')
    lines.append(' *   item         v = item id (see G.ITEMS_NEEDED)')
    lines.append(' *   time         v = day | night | dusk | full_moon (full_moon also counts as night)')
    lines.append(' *   weather      v = rain')
    lines.append(' *   habitat      v = park habitat id, lv = habitat level to thrive in (see G.HABITAT_MAP)')
    lines.append(' *   ach          v = expedition achievement id (see G.ACHIEVEMENT_DEFS)')
    lines.append(' * G.EVOLUTION_FAMILIES { [dex]: [familyRootDex, stageIndex] } for every species in G.DEX')
    lines.append(' * Species outside G.DEX are dropped; their evolutions are not in the data.')
    lines.append(' */')
    lines.append('G.EVOLUTIONS = {')
    keys = sorted(edges)
    for i, a in enumerate(keys):
        lines.append(f'  {a}: {J(edges[a])}' + (',' if i < len(keys) - 1 else ''))
    lines.append('};')
    lines.append('')
    lines.append('G.EVOLUTION_TRIGGERS = ' + J(TRIGGERS) + ';')
    lines.append('G.EVOLUTION_TRIGGER_OF = ' + J(TRIGGER_OF) + ';')
    lines.append('G.EVOLUTION_HABITATS = ' + J(PARK_HABITATS) + ';')
    lines.append('')
    lines.append('/* PokeAPI `location` -> park habitat (and the level it needs): Magnetic Field -> power_garden,')
    lines.append(' * Mossy Rock -> forest (meadow on open routes), Icy Rock -> cold_reserve. */')
    lines.append('G.HABITAT_MAP = {')
    ks = list(habitat_map)
    for i, k in enumerate(ks):
        lines.append(f'  {J(k)}: {J(habitat_map[k])}' + (',' if i < len(ks) - 1 else ''))
    lines.append('};')
    lines.append('')
    lines.append('/* Everything PokeAPI expresses that has no direct park equivalent. `edges` = how many')
    lines.append(' * evolution edges use it. cat: bond | training | challenge | trait. Implement gradually. */')
    lines.append('G.ACHIEVEMENT_DEFS = {')
    ks = list(ach_defs)
    for i, k in enumerate(ks):
        lines.append(f'  {J(k)}: {J(ach_defs[k])}' + (',' if i < len(ks) - 1 else ''))
    lines.append('};')
    lines.append('')
    lines.append('/* Item ids the park must be able to provide (drops / crafts). for = species they evolve into. */')
    lines.append('G.ITEMS_NEEDED = {')
    ks = list(items_needed)
    for i, k in enumerate(ks):
        lines.append(f'  {J(k)}: {J(items_needed[k])}' + (',' if i < len(ks) - 1 else ''))
    lines.append('};')
    lines.append('')
    lines.append('G.EVOLUTION_FAMILIES = {')
    ks = sorted(families)
    for i, k in enumerate(ks):
        lines.append(f'  {k}: {J(list(families[k]))}' + (',' if i < len(ks) - 1 else ''))
    lines.append('};')
    lines.append('')
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines))

    # ---------------------------------------------------------------- summary
    all_edges = [e for es in edges.values() for e in es]
    per_trigger, per_kind = Counter(), Counter()
    only = Counter()
    for e in all_edges:
        trs = {TRIGGER_OF[c['k']] for c in e['when']}
        for t in trs:
            per_trigger[t] += 1
        if len(trs) == 1:
            only[next(iter(trs))] += 1
        for c in e['when']:
            per_kind[c['k']] += 1
    print(f'\nWrote {os.path.relpath(OUT, ROOT)}: {len(edges)} species evolve, {len(all_edges)} edges '
          f'({len({(a, e["to"]) for a, es in edges.items() for e in es})} species pairs), {len(families)} species in families.')
    print('\nEdges using each trigger (an edge counts once per trigger it uses / edges that use ONLY that trigger):')
    for t in TRIGGERS:
        print(f'  {t:24} {per_trigger[t]:4}   only: {only[t]:4}')
    print('\nConditions by kind: ' + ', '.join(f'{k}={per_kind[k]}' for k in TRIGGER_OF))
    print(f'Items needed: {len(items_needed)}   Achievements used: {len(ach_defs)}   Habitat locations mapped: {len(habitat_map)}')
    print(f'Edges dropped (species outside the Pokedex): {len(dropped)}')
    orphaned = sorted({b for a, b in dropped if b in dex and a not in dex})
    print('Species whose pre-evolution is outside the Pokedex (kept as stage 0): '
          + (', '.join(f'{dex_names[d]} ({d})' for d in orphaned) or 'none'))
    if multi:
        print('Species with several pre-evolutions:', multi)
    if breeding_links:
        print('Chain links without evolution details (breeding only, not evolutions): '
              + ', '.join(f'{dex_names[a]}->{dex_names[b]}' for a, b in breeding_links))
    print(f'Form-selector groups collapsed into one edge: {len(COLLAPSED)}')
    print('\nUnmapped condition types: ' + (json.dumps(dict(unmapped)) if unmapped else '[]'))
    if bad:
        print('Edges without a valid condition:', bad[:10])
    if unmapped or bad:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
