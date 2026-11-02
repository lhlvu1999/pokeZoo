# Pages for search engines (English).
#   node tools/export_data.js && python tools/make_seo_pages.py
# They are real text pages (the game is a canvas that Google can't read)
# built from the game's own data, and they link to the game. Generates:
#   guide/ pokedex/ legendaries/ shinies/ types/ moves/ items/ achievements/ news/ support/
#   404.html, robots.txt, sitemap.xml
# and small redirect pages from the old URLs (the former Spanish slugs and /en/...) to the new ones.
import json, os, re, datetime, html

ROOT = os.path.join(os.path.dirname(__file__), '..')
SITE = 'https://pokesurvivor.com/'
TODAY = datetime.date.today().isoformat()
D = json.load(open(os.path.join(ROOT, 'tools', 'cache', 'gamedata.json'), encoding='utf-8'))
DEX = D['dex']; BY = {p['dex']: p for p in DEX}
META = {}
for m in re.finditer(r'^\s*(\d+): (\{.*\}),?\s*$', open(os.path.join(ROOT, 'js/data/sprites-meta.js'), encoding='utf-8').read(), re.M):
    try: META[int(m.group(1))] = json.loads(m.group(2))
    except Exception: pass
esc = html.escape
N = len(DEX)

GEN = {1: 'Kanto', 2: 'Johto', 3: 'Hoenn', 4: 'Sinnoh', 5: 'Unova', 6: 'Kalos', 7: 'Alola', 8: 'Galar', 9: 'Paldea'}
TN = D['typeName']; TC = D['typeColor']; TYPES = D['typeOrder']
def tname(t): return TN.get(t, t)
def tbadge(t): return f'<i class="ty" style="background:{TC.get(t, "#888")}">{esc(tname(t))}</i>'
LEG = set(D['legends'])

# ---------------- paths ----------------
PAGES = ['home', 'guide', 'pokedex', 'legends', 'shinies', 'types', 'moves', 'items', 'achievements', 'news', 'support']
PATH = {'home': '', 'guide': 'guide/', 'pokedex': 'pokedex/', 'legends': 'legendaries/', 'shinies': 'shinies/', 'types': 'types/',
        'moves': 'moves/', 'items': 'items/', 'achievements': 'achievements/', 'news': 'news/', 'support': 'support/'}
# Old URLs (the site used to be in Spanish, with the English one under /en/) -> where they go now.
OLD = {'guia/': 'guide/', 'legendarios/': 'legendaries/', 'tipos/': 'types/', 'movimientos/': 'moves/', 'objetos/': 'items/',
       'logros/': 'achievements/', 'novedades/': 'news/', 'apoyar/': 'support/', 'contacto/': 'contact/', 'en/': ''}
for _p in ('guide', 'pokedex', 'legends', 'shinies', 'types', 'moves', 'items', 'achievements', 'news', 'support'):
    OLD['en/' + PATH[_p]] = PATH[_p]
NAV = [('guide', 'Guide'), ('pokedex', 'Pokédex'), ('legends', 'Legendaries'), ('moves', 'Moves'), ('types', 'Types')]
FOOT = [('guide', 'Guide'), ('pokedex', 'Pokédex'), ('legends', 'Legendaries & arenas'), ('shinies', 'Shinies'), ('types', 'Type chart'),
        ('moves', 'Moves'), ('items', 'Items'), ('achievements', 'Achievements'), ('news', 'News'), ('support', 'Support the project')]

def rel(frm, to):
    """Relative path between two pages (both are folders)."""
    up = '../' * frm.count('/')
    return up + to if (up + to) else './'

def page(pid, title, desc, body, ld=None):
    me = PATH[pid]
    up = '../' * me.count('/')
    nav = ''.join(f'<a href="{rel(me, PATH[p])}">{esc(t)}</a>' for p, t in NAV)
    foot = ' · '.join(f'<a href="{rel(me, PATH[p])}">{esc(t)}</a>' for p, t in FOOT)
    legal = ('PokéSurvivor is a <b>free, non-profit</b> fan game with no ads or purchases (only voluntary donations for the servers). It is not affiliated with Nintendo, Creatures, GAME FREAK '
             'or The Pokémon Company; Pokémon and its characters are owned by their respective owners. Sprites from PMD SpriteCollab (CC BY-NC 4.0) '
             '· data from PokéAPI · original music and sounds. It has no official cryptocurrency or token: any using its name '
             'belongs to third parties and we take no responsibility for purchases or investments. '
             '<b>The only official website is pokesurvivor.com</b> and the game is and always will be free: if anyone asks you to pay, it isn\'t us. '
             'Code under PolyForm Noncommercial 1.0.0 (MIT up to 14-10-2026).')
    ldj = ('<script type="application/ld+json">\n' + json.dumps(ld, ensure_ascii=False) + '\n</script>') if ld else ''
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE}{me}">
<meta name="theme-color" content="#0a1430">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PokéSurvivor">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="{SITE}{me}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{SITE}assets/og-image.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{up}favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="48x48" href="{up}assets/icons/icon-48.png">
<link rel="icon" type="image/png" sizes="96x96" href="{up}assets/icons/icon-96.png">
<link rel="icon" type="image/png" sizes="144x144" href="{up}assets/icons/icon-144.png">
<link rel="apple-touch-icon" href="{up}assets/icons/icon-180.png">
<link rel="stylesheet" href="{up}css/pages.css">
<script src="{up}js/noframe.js"></script>
{ldj}
</head>
<body>
<header class="top">
  <a class="brand" href="{rel(me, PATH['home'])}">PokéSurvivor</a>
  <nav>{nav}<a class="play" href="{rel(me, PATH['home'])}">Play free</a></nav>
</header>
<main>
{body}
</main>
<footer>
  <p>{foot}</p>
  <p>{legal}</p>
  <p><a href="https://github.com/JPTER78/pokesurvivor">GitHub</a></p>
</footer>
</body>
</html>
'''

def write(pid, html_):
    p = os.path.join(ROOT, PATH[pid], 'index.html')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(html_)

def crumbs(pid, name):
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'PokéSurvivor', 'item': SITE + PATH['home']},
        {'@type': 'ListItem', 'position': 2, 'name': name, 'item': SITE + PATH[pid]}]}

def sprite(d, shiny=False, up='../', anim='Idle'):
    m = META.get(d, {}).get('a', {}).get(anim)
    if not m: return ''
    k = 2 if max(m['w'], m['h']) <= 48 else 1
    src = f'{up}assets/pokemon/{d}/{"s/" if shiny else ""}{anim}.png'
    return (f'<span class="spr" style="width:{m["w"] * k}px;height:{m["h"] * k}px"><img loading="lazy" decoding="async" src="{src}" '
            f'width="{m["w"]}" height="{m["h"]}" style="transform:scale({k})" alt="{esc(BY[d]["name"])}{" shiny" if shiny else ""}"></span>')

def upof(pid): return '../' * PATH[pid].count('/')
def cta(pid, text):
    return f'<p class="cta"><a class="btn" href="{rel(PATH[pid], PATH["home"])}">{esc(text)}</a></p>'

# ================= guide =================
FAQ = [
  ('Is PokéSurvivor free?', 'Yes, completely. It\'s a non-profit fan game with no ads or purchases. If you like, you can support it with a voluntary donation, which only pays for the servers and gives no advantages.'),
  ('Do I need to download anything?', 'No. You play in your browser on PC, tablet or phone. If you like, you can install it as an app with “Add to Home Screen”.'),
  ('Can I play on my phone?', 'Yes, in landscape. Put your finger anywhere on the screen and drag to move (the joystick appears where you touch), tap a move to switch to it and the top-right button to pause.'),
  ('Which languages is it available in?', 'English, French, Italian, Brazilian Portuguese, and Simplified and Traditional Chinese. The game picks your browser language and you can change it in Settings.'),
  ('Can I play with my friends?', 'Yes: online co-op supports up to 4 players. Add your friends by nickname, invite them to your room and start the game. Experience is shared and you can revive a fallen teammate by standing next to them.'),
  ('How many Pokémon are there?', f'{N} Pokémon from all 9 regions (Kanto to Paldea), all playable as your partner, with their shiny form when one exists.'),
  ('How do I get more Pokémon?', 'From the gacha, which uses tickets you earn by playing: regular Pokémon drop tickets now and then, and bosses and rift legendaries sometimes drop ×10 tickets. They can\'t be bought with real money.'),
  ('What are rifts?', 'Mysterious portals that open very rarely. If you go in, you fight a legendary Pokémon in an arena of its type (there are 18). Win and you get a reward; fall and you\'re sent back to the map.'),
  ('Is my progress saved?', 'With an account (name and password, or Google) your game is saved in the cloud and you can continue on any device. Guests can play right away, but nothing is saved.'),
  ('Is this an official Pokémon game?', 'No. It\'s a free, non-profit fan project, unrelated to Nintendo, GAME FREAK or The Pokémon Company.')]

def guide():
    pid = 'guide'; me = PATH[pid]
    lk = lambda p: rel(me, PATH[p])
    body = f'''<article class="doc">
<h1>PokéSurvivor guide</h1>
<p class="lead">PokéSurvivor is a free <b>Pokémon survival game</b> in the style of Survivor.io and Vampire Survivors that you play in your
browser: pick a partner, roam an endless map and your moves fire on their own while hordes of wild Pokémon try to surround you.
How long can you last?</p>
{cta(pid, 'Play free now')}
<h2>How to play</h2>
<ul>
<li><b>On PC:</b> move with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys. Switch moves with <kbd>1</kbd>–<kbd>4</kbd>, <kbd>Q</kbd>/<kbd>E</kbd> or by clicking their icon. Pause with <kbd>Esc</kbd>.</li>
<li><b>On phone or tablet (landscape):</b> drag your finger anywhere to move, tap a move to switch to it and the top-right button to pause.</li>
<li>Your Pokémon <b>attacks on its own</b> with the active move. Your job is to dodge and position yourself well.</li>
<li>Collect experience to <b>level up</b> and pick one of three cards: new <a href="{lk('moves')}">moves</a>, upgrades to the ones you have, or boosts for your Pokémon.</li>
</ul>
<h2>Features</h2>
<ul class="feat">
<li><b>{N} Pokémon from all 9 regions</b> (<a href="{lk('pokedex')}">see the Pokédex</a>), each with its own moves and permanent upgrades.</li>
<li><b>Moves evolve</b>: at max level with the right upgrade, Ember becomes Fire Blast, Bubble becomes Surf…</li>
<li><b>Enemies with personality</b>: some Pokémon heal, shield their allies, summon help, explode or fire telegraphed beams.</li>
<li><b>Bosses</b> and <a href="{lk('legends')}"><b>rifts</b> with 18 legendary arenas</a>, one per type.</li>
<li><a href="{lk('types')}"><b>Weather and type chart</b></a>: in the rain Water gets stronger and Fire weaker; plus sun, sand, snow and fog.</li>
<li>Wild <a href="{lk('shinies')}"><b>shinies</b></a> (1 in 4096) and in the gacha.</li>
<li>A <b>slot-machine gacha</b> for each region, with tickets you earn by playing.</li>
<li><a href="{lk('items')}"><b>Held items</b></a> such as Leftovers, Choice Band and Life Orb.</li>
<li><b>Online co-op for up to 4</b> with your friends list.</li>
<li>Daily and weekly <b>missions</b>, <a href="{lk('achievements')}"><b>{len(D['achievements'])} achievements</b></a> with medals and titles, a public profile and leaderboards.</li>
<li>In <b>English, French, Italian, Portuguese and Chinese</b>, on PC and mobile, and <b>installable as an app</b>.</li>
</ul>
<h2>Tips to survive longer</h2>
<ol>
<li>Don't stand still: move in wide circles so the hordes follow you in a line.</li>
<li>Use the type chart: switch to the move that's super effective against what's in front of you.</li>
<li>Markers on the ground (circles and lines filling up) are attacks about to land: step out of them.</li>
<li>Take out healers and shield-casters first.</li>
<li>Spend your coins on upgrades for your favorite partner.</li>
</ol>
<h2>Frequently asked questions</h2>
{''.join(f'<h3>{esc(q)}</h3><p>{esc(a)}</p>' for q, a in FAQ)}
{cta(pid, 'Play PokéSurvivor')}
</article>'''
    title = 'PokéSurvivor guide: how to play, tips and FAQ'
    desc = f'How to play PokéSurvivor on PC and mobile, its features ({N} Pokémon, online co-op, legendary rifts, gacha), tips and frequently asked questions.'
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'FAQPage', 'inLanguage': 'en', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FAQ]},
        crumbs(pid, 'Guide')]}
    write(pid, page(pid, title, desc, body, ld))

# ================= Pokédex =================
def dexcard(e, up):
    d = e['dex']
    tag = '<b class="leg">Legendary</b>' if d in LEG else ('<b class="st">Starter</b>' if e.get('starter') else '')
    return (f'<li id="p{d}">{sprite(d, up=up)}<span class="n">#{d:03d}</span><span class="nm">{esc(e["name"])}</span>'
            f'<span class="tys">{"".join(tbadge(t) for t in e.get("types", []))}</span>{tag}</li>')

def pokedex():
    pid = 'pokedex'; up = upof(pid)
    secs = []
    for g in range(1, 10):
        mons = [e for e in DEX if e.get('gen') == g]
        gn = GEN[g]
        secs.append(f'<section id="{gn.lower()}"><h2>{gn} <small>(generation {g} · {len(mons)} Pokémon)</small></h2><ul class="dexgrid">{"".join(dexcard(e, up) for e in mons)}</ul></section>')
    gens = ''.join(f'<a href="#{GEN[g].lower()}">{GEN[g]}</a>' for g in range(1, 10))
    h1 = f'PokéSurvivor Pokédex: all {N} playable Pokémon'
    lead = (f'Every one of these Pokémon can be your partner in PokéSurvivor, the free Pokémon survival game for your browser and phone. '
            f'There are {N} from all 9 regions; you get them as a starter or from the gacha (with tickets you earn by playing), and they also show up as wild '
            f'enemies, bosses and legendaries in rifts.')
    c = 'Pick your partner and play free'
    title, desc = f'PokéSurvivor Pokédex: all {N} playable Pokémon (9 regions)', f'The full list of the {N} Pokémon you can play in PokéSurvivor, from Kanto to Paldea, with their types. A free Pokémon game in your browser.'
    body = f'<article class="doc wide"><h1>{esc(h1)}</h1><p class="lead">{esc(lead)}</p><nav class="gens">{gens}</nav>{"".join(secs)}{cta(pid, c)}</article>'
    ld = {'@context': 'https://schema.org', '@graph': [{'@type': 'CollectionPage', 'name': h1, 'url': SITE + PATH[pid], 'inLanguage': 'en'}, crumbs(pid, 'Pokédex')]}
    write(pid, page(pid, title, desc, body, ld))

# ================= legendaries and arenas =================
def legends():
    pid = 'legends'; up = upof(pid)
    cards = ''.join(dexcard(BY[d], up) for d in sorted(LEG))
    ar = ''.join(f'<li>{tbadge(t)} <b>{esc(D["arenas"][t])}</b></li>' for t in TYPES if t in D['arenas'])
    h1 = 'Legendaries and rifts: PokéSurvivor\'s 18 arenas'
    intro = ('<p class="lead">Every now and then a <b>mysterious rift</b> opens on the map. Step inside and you face a <b>legendary Pokémon</b> in an arena '
             'of its type, with its own terrain and weather. Win and you get a <b>×10 ticket</b> for the gacha; fall and you\'re sent back to the map with no reward. '
             'In a group, you all go in together.</p>')
    h2a, h2b = '18 arenas, one per type', f'The {len(LEG)} legendaries'
    tip = '<p>Dual-type legendaries pick one of their types at random for the arena. Terrain matters: lava burns, ice is slippery, water slows you down…</p>'
    title, desc, c = 'PokéSurvivor legendaries and rifts: the 18 type arenas', f'How rifts work in PokéSurvivor, the 18 legendary arenas (one per type) and the {len(LEG)} legendary Pokémon you can battle.', 'Find a rift: play free'
    body = f'<article class="doc wide"><h1>{esc(h1)}</h1>{intro}<h2>{h2a}</h2><ul class="arenas">{ar}</ul>{tip}<h2>{h2b}</h2><ul class="dexgrid">{cards}</ul>{cta(pid, c)}</article>'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= shinies =================
SHOW = [1, 4, 7, 25, 133, 6, 150, 151, 152, 155, 158, 249, 250, 252, 255, 258, 384, 393, 448, 445, 495, 658, 722, 906]
def shinies():
    pid = 'shinies'; up = upof(pid)
    pairs = ''.join(f'<li><span class="pair">{sprite(d, up=up)}{sprite(d, True, up=up)}</span><span class="nm">{esc(BY[d]["name"])}</span></li>'
                    for d in SHOW if META.get(d, {}).get('sh'))
    h1 = 'Shinies in PokéSurvivor: how to get them'
    body = f'''<article class="doc wide"><h1>{h1}</h1>
<p class="lead"><b>Shiny</b> Pokémon are rare, differently colored versions. In PokéSurvivor almost all {N} Pokémon have a shiny form, with real sprites.</p>
<h2>How to get them</h2>
<ul><li><b>In the wild:</b> every Pokémon that spawns has a <b>1 in 4096</b> chance of being shiny (just like the classic games). You'll see it sparkle and get an alert: defeat it and it's yours.</li>
<li><b>From the gacha:</b> every pull has a <b>1 in 100</b> chance of being shiny.</li>
<li>A duplicate shiny gives triple PokéCoins.</li>
<li>Once you own your partner's shiny form, you can play with it (pick it in your collection).</li></ul>
<h2>Normal and shiny</h2><ul class="dexgrid pairs">{pairs}</ul>{cta(pid, 'Go shiny hunting')}</article>'''
    title, desc = 'Shinies in PokéSurvivor: odds and how to get them', 'How to get shiny Pokémon in PokéSurvivor: 1 in 4096 in the wild and 1 in 100 from the gacha. A gallery of normal and shiny forms.'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= type chart =================
def types_page():
    pid = 'types'
    M = D['matrix']
    def cell(v):
        cls = 'x16' if v > 1.05 else ('x03' if v < 0.35 else ('x06' if v < 0.95 else ''))
        return f'<td class="{cls}">{"×" + f"{v:g}" if cls else ""}</td>'
    head = ''.join(f'<th class="vt" title="{esc(tname(t))}"><span style="background:{TC[t]}">{esc(tname(t)[:3])}</span></th>' for t in TYPES)
    rows = ''.join(f'<tr><th>{tbadge(a)}</th>{"".join(cell(M[a][d]) for d in TYPES)}</tr>' for a in TYPES)
    table = f'<div class="tablewrap"><table class="chart" id="chart"><thead><tr><th></th>{head}</tr></thead><tbody>{rows}</tbody></table></div>'
    script = '''<script>
document.querySelectorAll('#chart td').forEach(td => {
  td.onmouseenter = () => { const r = td.parentElement, i = [...r.children].indexOf(td);
    document.querySelectorAll('#chart tr').forEach(tr => tr.children[i] && tr.children[i].classList.add('hl')); r.classList.add('hl'); };
  td.onmouseleave = () => document.querySelectorAll('#chart .hl').forEach(e => e.classList.remove('hl'));
});
</script>'''
    h1 = 'PokéSurvivor type chart'
    intro = ('<p class="lead">The type chart from the main games, but <b>softened</b> for a survivor game (you only have one active move and can\'t swap Pokémon): '
             'super effective deals <b>×1.6</b>, not very effective <b>×0.6</b>, and immunities become <b>×0.3</b>. Two types multiply (capped at ×2.4). '
             'It works both ways: your attacks against enemies and theirs against you.</p><p>Rows: attacking type · columns: type of the Pokémon being hit.</p>')
    wx = ('<h2>Weather matters too</h2><ul><li><b>Rain:</b> Water is boosted and Fire is weakened.</li><li><b>Harsh sunlight:</b> Fire is boosted and Water is weakened.</li>'
          '<li><b>Sandstorm:</b> Rock, Ground and Steel are boosted; the rest suffer.</li><li><b>Snowfall:</b> Ice is boosted; the rest suffer and slow down.</li>'
          '<li><b>Fog:</b> Ghost, Fairy and Psychic are boosted.</li></ul>')
    title, desc, c = 'PokéSurvivor type chart (interactive) and weather effects', 'Interactive PokéSurvivor type chart: ×1.6 / ×0.6 / ×0.3 multipliers for all 18 types, plus how rain, sun, sand, snow and fog change the fight.', 'Put it into practice: play free'
    body = f'<article class="doc wide"><h1>{h1}</h1>{intro}{table}{wx}{cta(pid, c)}</article>{script}'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= moves =================
KIND = {'projectile': 'Projectile', 'melee': 'Melee', 'beam': 'Beam', 'orbit': 'Orbit', 'nova': 'Burst', 'aura': 'Aura', 'buff': 'Buff',
        'boomerang': 'Boomerang', 'chain': 'Chain', 'mine': 'Mines', 'meteor': 'Meteors', 'turret': 'Turret', 'dash': 'Dash',
        'trail': 'Trail', 'cone': 'Spray'}
def moves_page():
    pid = 'moves'
    rows = []
    for t in TYPES:
        for m in [x for x in D['moves'] if x['type'] == t]:
            evo = m['evo']
            evo_txt = (f'<b>{esc(evo["name"])}</b><small>with {esc(evo["needs"])} · {esc(evo["text"])}</small>' if evo else '—')
            rows.append(f'<tr><td><b>{esc(m["name"])}</b></td><td>{tbadge(t)}</td><td>{KIND.get(m["kind"], m["kind"])}</td>'
                        f'<td>{esc(m["desc"])}</td><td class="evo">{evo_txt}</td></tr>')
    th = '<th>Move</th><th>Type</th><th>Kind</th><th>What it does</th><th>Evolves into</th>'
    nevo = sum(1 for m in D['moves'] if m['evo'])
    nm = len(D['moves'])
    h1 = 'PokéSurvivor moves and their evolutions'
    intro = (f'<p class="lead">There are <b>{nm} moves</b> across all 18 types. Your Pokémon attacks on its own with the active one, and when you level up '
             f'you pick cards to learn new moves or upgrade them up to level 5. <b>{nevo} of them can evolve</b>: max them out, get the upgrade card they ask for '
             f'(Power, Vigor, Reflexes…) and a golden evolution card will appear.</p>')
    title, desc, c = f'PokéSurvivor moves: all {nm} attacks and their evolutions', f'All {nm} PokéSurvivor moves by type, what each one does and what it evolves into (Ember → Fire Blast, Bubble → Surf…).', 'Try them: play free'
    body = f'<article class="doc wide"><h1>{h1}</h1>{intro}<div class="tablewrap"><table class="list"><thead><tr>{th}</tr></thead><tbody>{"".join(rows)}</tbody></table></div>{cta(pid, c)}</article>'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= items =================
def items_page():
    pid = 'items'
    rows = ''.join(f'<li><b>{esc(i["name"])}</b><span>{esc(i["desc"])}</span></li>' for i in D['items'])
    ni = len(D['items'])
    h1 = 'PokéSurvivor held items'
    intro = ('<p class="lead">During a run you can find <b>held items</b> in chests and by defeating bosses. You can only hold <b>one</b> at a time: '
             'if you find another, you choose which one to keep. They last for the whole run.</p>')
    title, desc, c = f'PokéSurvivor items: all {ni} held items', f'The {ni} held items in PokéSurvivor (Leftovers, Choice Band, Focus Sash, Life Orb…) and what each one does.', 'Find them: play free'
    body = f'<article class="doc"><h1>{h1}</h1>{intro}<ul class="items">{rows}</ul>{cta(pid, c)}</article>'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= achievements =================
def ach_page():
    pid = 'achievements'
    cats = D['achCats'] or []
    secs = []
    for cid, cname in cats:
        items = [a for a in D['achievements'] if a['cat'] == cid]
        if not items: continue
        li = ''.join('<li><b>' + esc(a['name']) + '</b><span>' + esc(a['desc']) + '</span>'
                     + ('<em>' + esc(a['title']) + '</em>' if a['title'] else '') + '</li>' for a in items)
        secs.append(f'<h2>{esc(cname)} <small>({len(items)})</small></h2><ul class="items ach">{li}</ul>')
    na = len(D['achievements'])
    h1 = f'All {na} PokéSurvivor achievements'
    intro = ('<p class="lead">Every achievement gives you a <b>medal</b>, a <b>reward</b> (tickets and coins) and, for the hardest ones, a <b>title</b> for your public profile. '
             'There\'s one for each legendary, for collecting Pokémon, surviving, defeating bosses, evolving moves…</p><p>In italics, the title it unlocks.</p>')
    title, desc, c = f'PokéSurvivor achievements: all {na} achievements, medals and titles', f'The full list of the {na} PokéSurvivor achievements with their medals and titles: collection, survival, combat, rifts and legendaries.', 'Start unlocking them'
    body = f'<article class="doc wide"><h1>{h1}</h1>{intro}{"".join(secs)}{cta(pid, c)}</article>'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= news =================
NEWS = [
 ('2026-10-14', 'Place the buttons your way on mobile',
  'In Settings > Controls > Place the buttons you can drag the attacks, the pause button and the joystick wherever you want, and choose a fixed joystick.'),
 ('2026-10-14', 'The only official website is pokesurvivor.com',
  'PokéSurvivor is and always will be free. If any other website asks you to pay for tickets, coins or anything else, it isn’t us: it is a copy. From today the game’s code is under a non-commercial license (PolyForm Noncommercial 1.0.0).'),
 ('2026-10-14', 'Recover your account with Gmail',
  'If you play with a name and password, you can now link your Gmail: if you forget your password, sign in with Google and it is the same account.'),
 ('2026-10-13', 'The Judgment of Arceus',
  'At minute 30, Arceus descends from the sky and takes you to the Ruins of Judgment: it is invincible, chases you faster and faster, and every 5 seconds a legendary joins with twice the HP and damage of the previous one. Three new achievements, new music, and the all-time leaderboard starts from scratch.'),
 ('2026-10-12', 'Endless runs, less random rifts and a "What\'s new" screen',
  'Fixed the bug that turned the screen black or levelled you up forever after 84 minutes; if something fails, the run saves itself. Rifts show up at least every 2.5 minutes and the legendaries you are missing appear more often. Healers heal based on how hard you hit, with a cap. In co-op, if the host switches tabs the run pauses for everyone. iPhone fixes, a shiny toggle in the menu, stronger melee attacks and a "What\'s new" button inside the game.'),
 ('2026-10-11', 'Bonds: fuse moves by defeating legendaries',
  'Every legendary you defeat in a rift gives you a bond: link two moves so they fire at the same time from a single slot, and each further legendary adds another one, up to 4 at once. That frees slots to learn more moves. Rifts also show up more often.'),
 ('2026-10-10', 'Bosses with several attacks, 8 new move kinds and a tougher game',
  'Bosses and legendaries have 4 telegraphed attacks, close in or fight from range and get enraged at half health. 12 new moves and 8 new ways to attack: boomerang, chain, mines, meteors, turret, dash, trail and spray. Fewer but tougher enemies, mid-run events (single-type hordes, golden hour, lost Pokémon), Meowth running away loaded with coins, Water types swim at full speed and the leaderboard has anti-cheat.'),
 ('2026-10-09', 'Mobile, English and settings',
  'You can now play on phones and tablets with a touch joystick, in English and Spanish, and install it as an app. New settings screen with automatic graphics quality, and fewer but stronger enemies on screen.'),
 ('2026-10-08', 'Missions, achievements and enemies with personality',
  'Daily and weekly missions, 127 achievements with medals and titles, a public profile, held items, move evolutions and enemies that heal, shield, summon or explode.'),
 ('2026-10-08', 'Legendary rifts and weather',
  'Rifts leading to 18 legendary arenas, one per type; weather that changes the fight; a type chart and a slot-machine gacha with tickets.'),
 ('2026-10-08', 'Co-op and leaderboards',
  'Online co-op for up to 4 with your friends list, plus daily, weekly, monthly, yearly and all-time leaderboards.'),
]
def news():
    pid = 'news'
    items = ''.join(f'<article class="news"><time datetime="{d}">{d}</time><h2>{esc(t)}</h2><p>{esc(x)}</p></article>' for d, t, x in NEWS)
    h1 = 'PokéSurvivor news'
    title = h1 + ' · game updates'
    desc = 'The latest PokéSurvivor updates: new features, improvements and fixes.'
    body = f'<div class="doc"><h1>{h1}</h1>{items}{cta(pid, "Play free")}</div>'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= support the project =================
def support():
    pid = 'support'
    F = D['funding']
    val = lambda v: f'€{v}/month' if isinstance(v, (int, float)) else esc(v)
    rows = ''.join(f'<tr><td>{esc(c)}</td><td class="num">{val(v)}</td></tr>' for c, v in F['costs'])
    kofi = f'https://ko-fi.com/{F["kofi"]}' if F['kofi'] else ''
    spons = f'https://github.com/sponsors/{F["sponsors"]}' if F['sponsors'] else ''
    h1 = 'Support PokéSurvivor'
    btns = ''.join(x for x in [f'<a class="btn" href="{kofi}" rel="noopener">Donate on Ko-fi</a>' if kofi else '',
                               f'<a class="btn ghost" href="{spons}" rel="noopener">GitHub Sponsors</a>' if spons else ''])
    body = f"""<article class="doc"><h1>{h1}</h1>
<p class="lead">PokéSurvivor is and will stay <b>free</b>: no ads, no purchases and no pay-to-win. If you enjoy it and want to help keep it online,
you can make a <b>voluntary donation</b>. <b>All the money goes to the servers and the domain</b>; anything left over is saved for the following months.</p>
<p>Donating gives no advantage in the game: everyone plays on equal terms.</p>
<h2>What it costs to run</h2>
<table class="list"><tbody>{rows}</tbody></table>
<p>The servers store saves and accounts, the leaderboards and group games: the more people play, the more they cost.</p>
<h2>How to support</h2>
<p>{btns or 'You\'ll be able to donate from here very soon.'}</p>
<p>Sharing the game with your friends, recommending it and reporting bugs helps a lot too, and it\'s free.</p>
{cta(pid, 'Back to the game')}</article>"""
    title, desc = 'Support PokéSurvivor: donations for the servers', 'PokéSurvivor is free and ad-free. Voluntary donations only pay for the servers and the domain.'
    write(pid, page(pid, title, desc, body, {'@context': 'https://schema.org', '@graph': [crumbs(pid, h1)]}))

# ================= redirects from the old URLs =================
def redirect(old, new):
    """A small page at the old URL that sends visitors (and search engines) to the new one."""
    to = rel(old, new)
    html_ = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>PokéSurvivor</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{SITE}{new}">
<meta http-equiv="refresh" content="0; url={to}">
<script>location.replace('{to}' + location.search + location.hash)</script>
</head><body><p>This page has moved: <a href="{to}">{SITE}{new}</a></p></body></html>
'''
    p = os.path.join(ROOT, old, 'index.html')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(html_)

# ================= 404, robots and sitemap =================
def extra():
    nf = '''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>404 · PokéSurvivor</title><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="48x48" href="/assets/icons/icon-48.png"><link rel="stylesheet" href="/css/pages.css"></head>
<body><header class="top"><a class="brand" href="/">PokéSurvivor</a><nav><a href="/guide/">Guide</a><a class="play" href="/">Play free</a></nav></header>
<main><article class="doc center"><h1>404 · You got lost in the dungeon</h1><p class="lead">This page doesn't exist. But the hordes are still waiting…</p>
<p class="cta"><a class="btn" href="/">Back to the game</a></p></article></main></body></html>
'''
    open(os.path.join(ROOT, '404.html'), 'w', encoding='utf-8').write(nf)
    open(os.path.join(ROOT, 'robots.txt'), 'w', encoding='utf-8').write(f'# PokéSurvivor\nUser-agent: *\nAllow: /\nDisallow: /tools/\nDisallow: /docs/\nDisallow: /dev.html\n\nSitemap: {SITE}sitemap.xml\n')
    PRI = {'home': '1.0', 'guide': '0.8', 'pokedex': '0.7', 'legends': '0.7', 'moves': '0.6', 'types': '0.6', 'shinies': '0.6', 'achievements': '0.5', 'items': '0.5', 'news': '0.5', 'support': '0.4'}
    urls = [f'  <url><loc>{SITE}{PATH[pid]}</loc><lastmod>{TODAY}</lastmod><priority>{PRI[pid]}</priority></url>\n' for pid in PAGES]
    urls.append(f'  <url><loc>{SITE}contact/</loc><lastmod>{TODAY}</lastmod><priority>0.3</priority></url>\n')
    open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8').write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(urls) + '</urlset>\n')

guide(); pokedex(); legends(); shinies(); types_page(); moves_page(); items_page(); ach_page(); news(); support()
for old, new in OLD.items(): redirect(old, new)
extra()
print('ok:', len(PAGES) - 1, 'pages + 404, robots, sitemap and', len(OLD), 'redirects from the old URLs')
