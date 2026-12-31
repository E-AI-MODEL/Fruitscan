# Seen by eye on the photos with their published boxes, before any inference: which target is held in a hand or against the face.
import json,hashlib,collections
O=('Apple','Banana','Orange','Carrot')
at={4:[(.30,.51)],50:[(.76,.48)],54:[(.50,.66)],157:[(.475,.69),(.386,.82)],178:[(.36,.83),(.42,.83),(.50,.80)],216:[(.46,.51)],222:[(.38,.54)],92:[(.54,.74),(.10,.26)],246:[(.17,.72)],106:[(.87,.49)],258:[(.71,.46)],244:[(.41,.57),(.61,.47)]}
held=[0,4,7,9,12,15,17,21,26,30,31,33,36,39,43,45,47,50,53,54,65,67,71,77,79,82,84,86,87,90,92,101,103,105,106,107,109, 112,114,115,116,119,121,122,125,139,144,145,155,157,161,168,169,170,173,177,178,180,183,184,187,191,194,203,210,213,216,221,222,233,236,244,246,249,255,257,258,259]
rows=json.load(open('mh/plan.json'));t=sorted([r for r in rows if r['kind']=='target'],key=lambda r:(r['split'],r['id']))
for k,r in enumerate(t):
    r['sheet']=k;r['held']=k in held
    if k in held:
        c=[b for b in r['boxes'] if b['label'] in O and not b['group'] and not b['depiction']]
        if k in at:
            for x,y in at[k]:
                m=min(c,key=lambda b:((b['box'][0]+b['box'][2])/2-x)**2+((b['box'][1]+b['box'][3])/2-y)**2);m['held']=True;d=(((m['box'][0]+m['box'][2])/2-x)**2+((m['box'][1]+m['box'][3])/2-y)**2)**.5
                if d>.06:print('far',k,x,y,round(d,2),m['label'])
        else:
            for b in c:b['held']=True
            if len(c)>2:print('many',k,len(c))
json.dump(rows,open('mh/set.json','w'));H=[(r['split'],b['label']) for r in t for b in r['boxes'] if b.get('held')];print(sorted(collections.Counter(H).items()),collections.Counter((r['split'],r['held']) for r in t));print(hashlib.sha256(open('mh/set.json','rb').read()).hexdigest())
