import json,re,glob,unicodedata
Y=json.load(open('yasb.json'))
L='/home/claude/legacy/data/'
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    return re.sub(r'[^a-z0-9]','',s)
def base(s): return norm(re.sub(r'\s*\([^)]*\)\s*$','',s))
FAC={'Rebel Alliance':'rebelalliance','Galactic Empire':'galacticempire','Scum and Villainy':'scumandvillainy','Resistance':'resistance','First Order':'firstorder','Separatist Alliance':'separatistalliance','Galactic Republic':'galacticrepublic'}
ships={};pilots=[]
for f in glob.glob(L+'pilots/*/*.json'):
    s=json.load(open(f)); ships.setdefault(norm(s['name']),[]).append(s)
    for p in s['pilots']: pilots.append((s['faction'],norm(s['name']),p))
upg=[]
for f in glob.glob(L+'upgrades/*.json'):
    for u in json.load(open(f)): upg.append(u)
yp={p['name']:p for p in Y['pilots']}; yu={u['name']:u for u in Y['upgrades']}
def mp(n):
    p=yp.get(n)
    if p:
        fac=FAC.get(p.get('faction')); sh=norm(p.get('ship',''))
        c=[x for x in pilots if x[0]==fac and x[1]==sh and norm(x[2]['name'])==base(p['name'])]
    else:
        p={'name':n}; sh=''
        c=[]
    if not c: c=[x for x in pilots if norm(x[2]['name'])==base(p['name'])]
    if p.get('xws'):
        c2=[x for x in c if x[2]['xws']==p['xws']] or [x for x in pilots if x[2]['xws']==p['xws']]
        if c2: c=c2
    if len(c)>1:
        m=re.search(r'\(([^)]*)\)',p['name'])
        if m:
            suf=norm(m.group(1)); AL={'boy':'battleofyavin','soc':'siegeofcoruscant','tbe':'battleoverendor','ssp':'swz','ssl':'swz'}
            c2=[x for x in c if suf in x[2]['xws'] or (AL.get(suf,'@') in x[2]['xws']) or suf in x[1]]
            if c2: c=c2
        else:
            c2=[x for x in c if '-' not in x[2]['xws'] or x[2]['xws'].endswith(sh)]
            if c2: c=c2
    return c[0][2]['xws'] if c else None
def mu(n):
    u=yu.get(n)
    cands=[x for x in upg if norm(x['name'])==base(n)]
    if u and u.get('xws'):
        c2=[x for x in upg if x['xws']==u['xws']]
        if c2: cands=c2
    if len(cands)>1 and u:
        sl=norm(u.get('slot','')); c2=[x for x in cands if norm(x['sides'][0]['type'])==sl]
        if c2: cands=c2
        if len(cands)>1:
            c2=[x for x in cands if '-' not in x['xws']]
            if c2: cands=c2
    return cands[0]['xws'] if cands else None
def ms(n):
    k=norm(n)
    if k not in ships: k=next((s for s in ships if s.startswith(k[:8]) and k[-6:] in s),k)
    return ships[k][0]['xws'] if k in ships else None
miss={'pilot':set(),'upgrade':set(),'ship':set()}
out={}
for sname,items in Y['sets'].items():
    o={'ship':{},'pilot':{},'upgrade':{}}
    for it in items:
        t=it['type']
        if t not in o: continue
        x={'pilot':mp,'upgrade':mu,'ship':ms}[t](it['name'])
        if x: o[t][x]=o[t].get(x,0)+it['count']
        else: miss[t].add(it['name'])
    out[sname]=o
for k,v in miss.items(): print(k,len(v),sorted(v)[:40])
json.dump(out,open('sets_raw.json','w'))
