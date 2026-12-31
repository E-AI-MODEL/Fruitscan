#!/usr/bin/env python3
"""plan_round2.py <oi-csv-dir> <coco_flickr_ids.json> <repo-research-dir> <plan.json> <out.json>
Second round, frozen BEFORE any inference on it. Both parts come from Open Images train:
  holdout2  only authors that occur nowhere in round 1 (same strata and limits as holdout 1)
  extra     more fit photos: round-1 fit authors, or new authors not in holdout2
Round-1 rows stay as they are. The used holdout (`test`) is never a source for fitting."""
import csv,json,sys,re,hashlib,collections,pathlib
D,COCO,RES,PLAN,OUT=map(pathlib.Path,sys.argv[1:6]);SALT='EAI-instance-path-round2-20261230:';csv.field_size_limit(10**9)
src=pathlib.Path(__file__).with_name('plan_splits.py').read_text();TARGET=['Apple','Banana','Orange','Carrot'];CONF=eval(re.search(r'^CONF=(\[.*?\])$',src,re.M)[1])
N={r[0]:r[1].strip() for r in csv.reader(open(D/'class-descriptions-boxable.csv'))};h=lambda s:hashlib.sha256((SALT+s).encode()).hexdigest();first=json.loads(PLAN.read_text())['splits']
known={r['id'] for v in first.values() for r in v};author={s:{r['author'] for r in v} for s,v in first.items()};every=set().union(*author.values());flickr=set(json.load(open(COCO)));prior=set()
for p in RES.rglob('*'):
    if p.is_file() and 'instance-path' not in p.parts and p.suffix in('.json','.md','.py'):prior|=set(re.findall(r'(?<![0-9a-f])[0-9a-f]{16}(?![0-9a-f])',p.read_text(errors='ignore')))
meta={}
for r in csv.DictReader(open(D/'train-images.csv')):
    f=re.search(r'/(\d+)/?$',r['OriginalLandingURL'])
    if r['License'].startswith('https://creativecommons.org/licenses/by/2.0') and r['ImageID'] not in known and r['ImageID'] not in prior and not(f and f[1] in flickr):meta[r['ImageID']]=r
B=collections.defaultdict(list)
for r in csv.DictReader(open(D/'train-boxes.csv')):
    if r['ImageID'] in meta:B[r['ImageID']].append(dict(label=N[r['LabelName']],box=[float(r[k]) for k in('XMin','YMin','XMax','YMax')],group=r['IsGroupOf']=='1',depiction=r['IsDepiction']=='1',occluded=r['IsOccluded']=='1',truncated=r['IsTruncated']=='1',inside=r['IsInside']=='1'))
def build(split,allowed,limit,per_author):
    G=collections.defaultdict(list)
    for i,b in B.items():
        if not allowed(meta[i]['AuthorProfileURL']) or sum(x['label'] in TARGET and not x['group'] for x in b)>15:continue
        t={x['label'] for x in b}&set(TARGET);c={x['label'] for x in b}&set(CONF)
        for l in t or c or {'none'}:G[l].append(i)
    chosen={};seen=collections.Counter();rows=[]
    for g in TARGET+CONF+['none']:
        for i in sorted(G[g],key=h)[:limit['target' if g in TARGET else 'none' if g=='none' else 'conf']]:chosen.setdefault(i,g)
    for i in sorted(chosen,key=h):
        m=meta[i];k=(m['AuthorProfileURL'],chosen[i]);seen[k]+=1
        if seen[k]<=per_author:rows.append(dict(id=i,split=split,partition='train',stratum=chosen[i],author=k[0],author_name=m['Author'],landing=m['OriginalLandingURL'],license=m['License'],rotation=m['Rotation'],boxes=[b for b in B[i] if b['label'] in TARGET+CONF+['Fruit','Vegetable','Food']]))
    print(split,len(rows),collections.Counter(r['stratum'] for r in rows).most_common(6),'individual targets',collections.Counter(b['label'] for r in rows for b in r['boxes'] if b['label'] in TARGET and not b['group'] and not b['depiction']));return rows
H=build('holdout2',lambda a:a not in every,dict(target=10**9,conf=10,none=100),1);own={r['author'] for r in H}
X=build('extra',lambda a:a not in own and a not in author['test'] and a not in author['validation'],dict(target=10**9,conf=150,none=300),4);assert not own&({r['author'] for r in X}|every)
OUT.write_text(json.dumps(dict(salt=SALT,splits=dict(holdout2=H,extra=X))));print('plan sha256',hashlib.sha256(OUT.read_bytes()).hexdigest())
