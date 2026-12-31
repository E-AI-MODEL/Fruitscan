# Chosen from published metadata only, before any inference on these sets.
import json,csv,hashlib,collections,os,zipfile
O=('Apple','Banana','Orange','Carrot');P={'Person','Man','Woman','Boy','Girl','Human face','Human hand','Human head','Human arm','Human body'}
SALT='EAI-mirror-hand-20261231:';h=lambda s:hashlib.sha256((SALT+s).encode()).hexdigest();rows=[]
used={f[:-4] for f in os.listdir('images')}
for s in('validation','test','train'):
    meta={}
    d=json.load(open(f'mh/{s}.json'));need=set(d['both'])|set(d['neg'])
    for r in csv.DictReader(open(f'oi/{s}-images.csv')):
        if r['ImageID'] in need and r['License'].startswith('https://creativecommons.org/licenses/by/2.0') and r['Rotation'] in('','0.0'):meta[r['ImageID']]=r
    def add(i,b,kind):
        m=meta[i];rows.append(dict(id=i,part=s,kind=kind,author=m['AuthorProfileURL'],by=m['Author'],landing=m['OriginalLandingURL'],license=m['License'],before=i in used,boxes=[dict(label=x[0],box=[x[1],x[3],x[2],x[4]],occluded=x[5],truncated=x[6],group=x[7],depiction=x[8]) for x in b]))
    oth=[]
    for i,b in d['both'].items():
        if i not in meta:continue
        t=[x for x in b if x[0] in O and x[8]==0]
        if any(x[7]==0 for x in t):add(i,b,'target')
        elif not t:oth.append(i)
    for i in sorted(oth,key=h)[:{'train':260,'test':60,'validation':20}[s]]:add(i,d['both'][i],'other-produce')
    for i in sorted([i for i in d['neg'] if i in meta],key=h)[:{'train':450,'test':250,'validation':100}[s]]:add(i,d['neg'][i],'no-produce')
for r in rows:r['split']='dev' if int(h(r['author'])[:8],16)%5<2 else 'test'
json.dump(rows,open('mh/plan.json','w'));print(collections.Counter((r['split'],r['kind']) for r in rows));print('targets',collections.Counter((r['split'],b['label']) for r in rows if r['kind']=='target' for b in r['boxes'] if b['label'] in O and not b['group'] and not b['depiction']));print('plan',hashlib.sha256(open('mh/plan.json','rb').read()).hexdigest())
open('mh/urls.txt','w').write(''.join(f"{r['part']}/{r['id']}\n" for r in rows))
