#!/usr/bin/env python3
"""plan_round3_fit.py <oi-csv-dir> <coco_flickr_ids.json> <repo-research-dir> <plan.json> <plan2.json> <plan3.json> <out.json>
More fit photos for round 3, aimed at the look-alikes that development showed to be the real errors
(peach, grapefruit, lemon, radish, tomato, flowers ...). No photo and no author of any holdout or of
the final test. Photos with more than 15 single targets are allowed here."""
import csv,json,sys,re,hashlib,collections,pathlib
D,COCO,RES,P1,P2,P3,OUT=map(pathlib.Path,sys.argv[1:8]);SALT='EAI-instance-path-round3-fit-20261230:';csv.field_size_limit(10**9)
src=pathlib.Path(__file__).with_name('plan_splits.py').read_text();TARGET=['Apple','Banana','Orange','Carrot'];CONF=eval(re.search(r'^CONF=(\[.*?\])$',src,re.M)[1]);h=lambda s:hashlib.sha256((SALT+s).encode()).hexdigest()
S={k:v for p in(P1,P2,P3) for k,v in json.loads(p.read_text())['splits'].items()};known={r['id'] for v in S.values() for r in v};banned={r['author'] for k in('test','holdout2','final-oi','validation') for r in S[k]};flickr=set(json.load(open(COCO)));prior=set()
for p in RES.rglob('*'):
    if p.is_file() and 'instance-path' not in p.parts and p.suffix in('.json','.md','.py'):prior|=set(re.findall(r'(?<![0-9a-f])[0-9a-f]{16}(?![0-9a-f])',p.read_text(errors='ignore')))
N={r[0]:r[1].strip() for r in csv.reader(open(D/'class-descriptions-boxable.csv'))};want=set(TARGET+CONF);hit=set()
for r in csv.reader(open(D/'train-boxes.csv')):
    if N.get(r[2]) in want:hit.add(r[0])
meta={}
for r in csv.DictReader(open(D/'train-images.csv')):
    if r['ImageID'] in hit and r['ImageID'] not in known|prior and r['License'].startswith('https://creativecommons.org/licenses/by/2.0') and r['AuthorProfileURL'] not in banned:
        f=re.search(r'/(\d+)/?$',r['OriginalLandingURL'])
        if not(f and f[1] in flickr):meta[r['ImageID']]=r
B=collections.defaultdict(list)
for r in csv.DictReader(open(D/'train-boxes.csv')):
    if r['ImageID'] in meta:B[r['ImageID']].append(dict(label=N[r['LabelName']],box=[float(r[k]) for k in('XMin','YMin','XMax','YMax')],group=r['IsGroupOf']=='1',depiction=r['IsDepiction']=='1',occluded=r['IsOccluded']=='1',truncated=r['IsTruncated']=='1',inside=r['IsInside']=='1'))
LIMIT=dict(Peach=700,Grapefruit=700,Lemon=600,Radish=600,Tomato=600,Pear=500,Mango=500,Flower=400,**{'Bell pepper':500,'Pomegranate':400,'Pumpkin':400,'Potato':300})
G=collections.defaultdict(list)
for i,b in B.items():
    for l in ({x['label'] for x in b}&set(TARGET)) or ({x['label'] for x in b}&set(CONF)):G[l].append(i)
chosen={};seen=collections.Counter();rows=[]
for g in TARGET+CONF:
    for i in sorted(G[g],key=h)[:10**9 if g in TARGET else LIMIT.get(g,150)]:chosen.setdefault(i,g)
for i in sorted(chosen,key=h):
    m=meta[i];k=(m['AuthorProfileURL'],chosen[i]);seen[k]+=1
    if seen[k]<=5:rows.append(dict(id=i,split='extra3',partition='train',stratum=chosen[i],author=k[0],author_name=m['Author'],landing=m['OriginalLandingURL'],license=m['License'],rotation=m['Rotation'],boxes=[b for b in B[i] if b['label'] in TARGET+CONF+['Fruit','Vegetable','Food']]))
assert not {r['author'] for r in rows}&banned and not {r['id'] for r in rows}&known
OUT.write_text(json.dumps(dict(salt=SALT,splits=dict(extra3=rows))));print(len(rows),collections.Counter(r['stratum'] for r in rows).most_common());print('plan sha256',hashlib.sha256(OUT.read_bytes()).hexdigest())
