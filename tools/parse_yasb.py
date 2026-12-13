import re, json, sys
C='/home/claude/yasb/coffeescripts/content/'
man=open(C+'manifest.coffee',encoding='utf8').read()
start=man.index('exportObj.manifestByExpansion')
end=man.index('\nexportObj.',start+10) if '\nexportObj.' in man[start+10:] else len(man)
body=man[start:end]
sets={}; cur=None
for line in body.split('\n'):
    m=re.match(r"^\s{4}['\"]([^'\"]+)['\"]\s*:\s*\[",line)
    if m: cur=m.group(1); sets[cur]=[]; item={}; continue
    if cur is None: continue
    m=re.match(r"^\s+(name|type|count):\s*(.+?)\s*$",line)
    if m:
        k,v=m.groups(); v=v.strip()
        if len(v)>1 and v[0]==v[-1] and v[0] in "'\"": v=v[1:-1]
        v=v.replace('\\"','"').replace("\\'","'")
        item[k]=int(v) if k=='count' else v
        if k=='count' and 'name' in item: sets[cur].append(item); item={}
cards=open(C+'cards-common.coffee',encoding='utf8').read()
def blocks(section):
    i=cards.index(section); j=cards.index('\n    ]',i)
    seg=cards[i:j]
    out=[]
    for b in re.split(r'\n        \{',seg)[1:]:
        d={}
        for k in ['name','xws','faction','ship','canonical_name','slot']:
            m=re.search(r'^\s{12}'+k+r':\s*"((?:[^"\\]|\\.)*)"',b,re.M) or re.search(r"^\s{12}"+k+r":\s*'([^']*)'",b,re.M)
            if m: d[k]=m.group(1).replace('\\"','"').replace("\\'","'")
        if 'name' in d: out.append(d)
    return out
ships={}
i=cards.index('    ships:'); j=cards.index('\n    pilotsById',i)
for m in re.finditer(r'^\s{8}"([^"]+)":\s*\n\s{12}name:\s*"([^"]+)"(.*?)(?=^\s{8}"|\Z)',cards[i:j],re.M|re.S):
    xws=re.search(r'xws:\s*"([^"]+)"',m.group(3)); fac=re.findall(r'factions?:\s*\[?([^\n]+)',m.group(3))
    ships[m.group(2)]={'xws':xws.group(1) if xws else None,'f':fac}
pil=blocks('    pilotsById:'); upg=blocks('    upgradesById:')
json.dump({'sets':sets,'pilots':pil,'upgrades':upg,'ships':ships},open('yasb.json','w'),indent=0,ensure_ascii=False)
print(len(sets),len(pil),len(upg),len(ships)); print(sum(1 for p in pil if 'xws' in p), sum(1 for u in upg if 'xws' in u))
print(list(ships.items())[:3]); print(pil[0],upg[0])
