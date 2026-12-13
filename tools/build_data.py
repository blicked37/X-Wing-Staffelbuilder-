"""Baut data/cards.json und data/sets.json für den X-Wing-Staffelbuilder.
Quellen: SogeMoge/xwing-data2-legacy (Karten + XWA-Punkte), sets_raw.json (aus YASB-Manifest, siehe match.py)."""
import json, glob, os, re, sys

L = '/home/claude/legacy/data/'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/x-wing-staffelbuilder-/data'
os.makedirs(OUT, exist_ok=True)
man = json.load(open(L + 'manifest.json'))

GH = 'https://raw.githubusercontent.com/SogeMoge/x-wing2.0-project-goldenrod/2.0-legacy/src/images/'

def img(u):
    if not u: return None
    return u.replace(GH, '~') if u.startswith(GH) else u

def stats(lst):
    o = {}
    for s in lst or []:
        t = s['type']
        if t == 'attack':
            o.setdefault('atk', []).append([s.get('arc', 'Front Arc'), s['value']])
        else:
            o[t] = s['value']
    return o

def acts(lst):
    out = []
    for a in lst or []:
        x = [a['type'], a.get('difficulty', 'White')[0]]
        if a.get('linked'):
            x += [a['linked']['type'], a['linked'].get('difficulty', 'White')[0]]
        out.append(x)
    return out

def chg(c):
    if not c: return None
    return [c.get('value', 0), c.get('recovers', 0)] + ([c['side']] if c.get('side') else [])

factions = {f['xws']: f['name'] for f in json.load(open(L + 'factions/factions.json'))}
ships, pilots = {}, {}
for grp in man['pilots']:
    for path in grp['ships']:
        s = json.load(open(L + path.replace('data/', '')))
        sid = s['xws'] + '@' + s['faction']
        ships[sid] = {
            'x': s['xws'], 'n': s['name'], 'f': s['faction'], 'sz': s.get('size', 'Small'),
            'st': stats(s.get('stats')), 'a': acts(s.get('actions')), 'd': s.get('dial', []),
        }
        for p in s['pilots']:
            q = {'s': sid, 'n': p['name'], 'i': p['initiative'], 'l': p.get('limited', 0), 'c': p.get('cost', 0),
                 'sl': p.get('slots', []), 'img': img(p.get('image')),
                 'leg': ''.join(k[0] for k in ('standard', 'wildspace', 'epic') if p.get(k))}
            for k, kk in (('caption', 'cap'), ('ability', 'ab'), ('text', 'tx'), ('keywords', 'kw'), ('standardLoadout', 'sld')):
                if p.get(k): q[kk] = p[k]
            if p.get('shipAbility'): q['sa'] = [p['shipAbility']['name'], p['shipAbility']['text']]
            if p.get('charges'): q['ch'] = chg(p['charges'])
            if p.get('force'): q['fo'] = chg(p['force'])
            if p.get('shipStats'): q['st'] = stats(p['shipStats'])
            if p.get('shipActions'): q['a'] = acts(p['shipActions'])
            if p.get('engagement') is not None: q['eng'] = p['engagement']
            pilots[p['xws']] = q

upgrades = {}
for path in man['upgrades']:
    for u in json.load(open(L + path.replace('data/', ''))):
        sides = []
        for sd in u['sides']:
            d = {'t': sd.get('title', u['name']), 'ty': sd.get('type'), 'sl': sd.get('slots', []), 'img': img(sd.get('image'))}
            if sd.get('ability'): d['ab'] = sd['ability']
            if sd.get('text'): d['tx'] = sd['text']
            if sd.get('charges'): d['ch'] = chg(sd['charges'])
            if sd.get('force'): d['fo'] = chg(sd['force'])
            if sd.get('attack'): d['atk'] = sd['attack']
            if sd.get('grants'): d['gr'] = sd['grants']
            if sd.get('device'): d['dev'] = {'n': sd['device'].get('name'), 'ty': sd['device'].get('type'), 'e': sd['device'].get('effect')}
            if sd.get('shipAbility'): d['sa'] = [sd['shipAbility']['name'], sd['shipAbility']['text']]
            sides.append(d)
        c = u.get('cost', {})
        q = {'n': u['name'], 'l': u.get('limited', 0), 'sd': sides,
             'c': c.get('value') if 'variable' not in c else {'v': c['variable'], 'm': c['values']},
             'leg': ''.join(k[0] for k in ('standard', 'wildspace', 'epic') if u.get(k))}
        if u.get('restrictions'): q['r'] = u['restrictions']
        if u.get('standardLoadoutOnly'): q['slo'] = 1
        upgrades[u['xws']] = q

conds = {}
for c in json.load(open(L + 'conditions/conditions.json')):
    conds[c['xws']] = {'n': c['name'], 'ab': c.get('ability', ''), 'img': img(c.get('image'))}

cards = {'v': man['version'], 'gh': GH, 'factions': factions, 'ships': ships, 'pilots': pilots,
         'upgrades': upgrades, 'conditions': conds}
json.dump(cards, open(OUT + '/cards.json', 'w'), ensure_ascii=False, separators=(',', ':'))

# --- Sets ---
raw = json.load(open('/home/claude/build/sets_raw.json'))
Y = json.load(open('/home/claude/build/yasb.json'))
obst = {}
for name, items in Y['sets'].items():
    for it in items:
        if it['type'] == 'obstacle':
            obst.setdefault(name, {})
            obst[name][it['name']] = obst[name].get(it['name'], 0) + it['count']
# Schiff-IDs im Set: xws -> faction-unabhängig (Modell)
sets = []
for name, o in raw.items():
    if name == 'Print and Play':
        continue
    group = 'Erste Edition' if name.startswith('First Edition') else ('Einzelmodelle' if name == 'Loose Ships' else
            ('Konvertierungssets' if 'Conversion Kit' in name else
             ('Grundspiel & Battle Packs' if ('Core Set' in name or 'Battle Pack' in name or 'Starter' in name or 'Epic Battles' in name) else 'Erweiterungen')))
    sets.append({'n': name, 'g': group, 'ship': o['ship'], 'pilot': o['pilot'], 'upgrade': o['upgrade'], 'obst': obst.get(name, {})})
json.dump(sets, open(OUT + '/sets.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('cards.json', os.path.getsize(OUT + '/cards.json') // 1024, 'KB;', len(ships), 'Schiffe', len(pilots), 'Piloten', len(upgrades), 'Aufwertungen;', len(sets), 'Sets')
