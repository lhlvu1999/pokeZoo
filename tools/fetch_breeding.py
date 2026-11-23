#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Downloads the PokeAPI breeding data once and writes js/data/breeding.js (G.BREEDING and G.EGG_GROUPS).
The game itself makes no internet requests: the output is a plain .js committed to the repository.

    python tools/fetch_breeding.py              # uses tools/cache/breeding/, downloads only what is missing
    python tools/fetch_breeding.py --offline    # never touches the network (fails if the cache is incomplete)
    python tools/fetch_breeding.py --refresh    # ignores the cache and downloads everything again

For every species of G.DEX (js/data/pokedex.js) it reads /pokemon-species/{id}: egg_groups, gender_rate,
hatch_counter, is_baby, is_legendary / is_mythical and evolves_from_species. The raw responses are cached under
tools/cache/breeding/species/ (gitignored), so the script can be re-run offline.

Output (one compact row per species, hand-read by js/park/breeding.js, which holds every rule):

    G.BREEDING = { [dex]: { g: [egg group ids], r: gender_rate, h: hatch_counter, b: 0|1 baby, l: 0|1 legendary or mythical,
                            e: egg species, m?: 1 } }

  g  PokeAPI egg group names ('monster', 'water1', 'ditto', 'no-eggs'...); 'no-eggs' is kept as it is
  r  gender_rate in eighths of FEMALE: -1 genderless, 0 always male, 8 always female, 1..7 both
  h  hatch_counter (cycles of 255 steps in the games): the park maps it to park days (js/park/breeding-config.js HATCH_DAYS)
  b  is_baby (Pichu, Munchlax...): a baby never breeds
  l  is_legendary or is_mythical (a leg flag of G.DEX counts too): never breeds
  e  the species its eggs hatch as: the species the lineage starts with INSIDE G.DEX. Walking up `evolves_from_species`
     from the species, the highest ancestor that is in G.DEX (Pikachu -> Pichu; Raichu -> Pichu; Pichu -> Pichu).
     If a link of the chain is missing from G.DEX the walk stops at the last one that exists (never jumps over a gap).
  m  1 when the real lineage starts with a baby that is NOT in G.DEX (the egg then hatches as the first stage that is)
"""
import json
import os
import re
import sys
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

API = 'https://pokeapi.co/api/v2'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEX = os.path.join(ROOT, 'js', 'data', 'pokedex.js')
OUT = os.path.join(ROOT, 'js', 'data', 'breeding.js')
CACHE = os.path.join(ROOT, 'tools', 'cache', 'breeding')

OFFLINE = '--offline' in sys.argv
REFRESH = '--refresh' in sys.argv

# The egg groups the games have, with the name the park shows ('no-eggs' is the "cannot breed" group).
EGG_GROUPS = [
    ('monster', 'Monster'), ('water1', 'Water 1'), ('bug', 'Bug'), ('flying', 'Flying'), ('ground', 'Field'),
    ('fairy', 'Fairy'), ('plant', 'Grass'), ('humanshape', 'Human-Like'), ('water3', 'Water 3'),
    ('mineral', 'Mineral'), ('indeterminate', 'Amorphous'), ('water2', 'Water 2'), ('ditto', 'Ditto'),
    ('dragon', 'Dragon'), ('no-eggs', 'Undiscovered'),
]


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
    """The JSON at `url`, from tools/cache/breeding/<rel> when present."""
    path = os.path.join(CACHE, rel)
    if not REFRESH and os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    if OFFLINE:
        return None
    data = http_get(url)
    if data is None:
        return None
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False)
    return data


def pmap(fn, items):
    with ThreadPoolExecutor(max_workers=8) as ex:
        return list(ex.map(fn, items))


def load_dex():
    """{dex: {name, leg}} from the generated pokedex.js (one JSON row per line)."""
    src = open(DEX, encoding='utf-8').read()
    rows = [json.loads(r) for r in re.findall(r'^  (\{"dex":.*\}),?$', src, re.M)]
    return {r['dex']: r for r in rows}


def sid(ref):
    return int(ref['url'].rstrip('/').split('/')[-1])


def main():
    dex = load_dex()
    print(f'Pokedex: {len(dex)} species')
    ids = sorted(dex)

    def fetch(i):
        return i, cached(f'species/{i}.json', f'{API}/pokemon-species/{i}')

    species = dict(pmap(fetch, ids))
    missing = [i for i in ids if species[i] is None]
    if missing:
        print('Species with no PokeAPI data (the cache is incomplete or the download failed):', missing)
        raise SystemExit(1)

    # The ancestors of a species outside G.DEX are read from the cache too (a baby is its own record).
    extra = {}

    def raw(i):
        if i in species:
            return species[i]
        if i not in extra:
            extra[i] = cached(f'species/{i}.json', f'{API}/pokemon-species/{i}')
        return extra[i]

    rows, babies_missing, no_eggs_reasons = {}, [], Counter()
    for i in ids:
        s = species[i]
        groups = [g['name'] for g in s['egg_groups']]
        # Walk up the lineage: the chain of evolves_from_species, remembering the root (the real baby, in or out of G.DEX).
        chain, cur = [i], s
        while cur.get('evolves_from_species'):
            p = sid(cur['evolves_from_species'])
            chain.append(p)
            cur = raw(p)
            if cur is None:
                raise SystemExit(f'--offline: species {p} (an ancestor of {i}) is not in the cache')
        egg, gap = i, False
        for a in chain[1:]:  # chain[0] is the species itself, then its parent, grand-parent...
            if a in dex and not gap:
                egg = a
            else:
                gap = True
        root = chain[-1]
        row = {'g': groups, 'r': s['gender_rate'], 'h': s['hatch_counter'], 'b': int(bool(s['is_baby'])),
               'l': int(bool(s['is_legendary'] or s['is_mythical'] or dex[i].get('leg'))), 'e': egg}
        if root not in dex and (raw(root) or {}).get('is_baby'):
            row['m'] = 1
            babies_missing.append(root)
        rows[i] = row
        if 'no-eggs' in groups or row['l'] or row['b']:
            no_eggs_reasons['legendary/mythical' if row['l'] else 'baby' if row['b'] else 'no-eggs group'] += 1

    # ---- the file ----
    J = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    lines = [
        '/* ============ breeding.js — GENERATED, do not edit by hand ============',
        ' * Produced by tools/fetch_breeding.py from the PokeAPI pokemon-species endpoint (cached in tools/cache/breeding/).',
        ' * The game makes no internet requests: this file is the data. Every RULE lives in js/park/breeding.js; the numbers',
        ' * the park adds (hatch days, cooldowns, traits) live in js/park/breeding-config.js.',
        ' *',
        ' * G.BREEDING[dex] = { g: egg groups, r: gender_rate (eighths female, -1 genderless), h: hatch_counter,',
        ' *                     b: 1 for a baby, l: 1 for a legendary or mythical, e: the species its eggs hatch as (in G.DEX),',
        ' *                     m: 1 when the real baby of the line is not in G.DEX }',
        ' * G.EGG_GROUPS = [ [id, name], ... ]',
        ' */',
        'G.EGG_GROUPS = ' + J([list(g) for g in EGG_GROUPS]) + ';',
        '',
        'G.BREEDING = {',
    ]
    for n, i in enumerate(ids):
        lines.append(f'  {i}: {J(rows[i])}' + (',' if n < len(ids) - 1 else ''))
    lines.append('};')
    lines.append('')
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines))

    # ---- coverage ----
    groups = Counter(g for r in rows.values() for g in r['g'])
    unknown = sorted(g for g in groups if g not in dict(EGG_GROUPS))
    breedable = [i for i in ids if not rows[i]['l'] and not rows[i]['b'] and 'no-eggs' not in rows[i]['g']]
    bad_egg = [i for i in ids if rows[i]['e'] not in dex]
    print(f'\nWrote {os.path.relpath(OUT, ROOT)}: {len(rows)} species.')
    print(f'Species that can have eggs: {len(breedable)} of {len(ids)}; cannot: {len(ids) - len(breedable)} '
          + json.dumps(dict(no_eggs_reasons)))
    print('Egg groups: ' + ', '.join(f'{g}={n}' for g, n in groups.most_common()))
    print('Hatch counters: ' + ', '.join(f'{h}={n}' for h, n in sorted(Counter(r['h'] for r in rows.values()).items())))
    print('Gender rates: ' + ', '.join(f'{r}={n}' for r, n in sorted(Counter(r['r'] for r in rows.values()).items())))
    print(f'Species whose real baby is not in the Pokedex (their eggs hatch as the first stage that is): {len(set(babies_missing))} '
          + ', '.join(f'{b}' for b in sorted(set(babies_missing))))
    print(f'Species whose egg species differs from themselves: {sum(1 for i in ids if rows[i]["e"] != i)}')
    if unknown:
        print('Egg groups the game does not know:', unknown)
    if bad_egg or unknown:
        print('Egg species outside the Pokedex:', bad_egg)
        raise SystemExit(1)


if __name__ == '__main__':
    main()
