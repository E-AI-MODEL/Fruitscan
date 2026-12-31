#!/usr/bin/env python3
"""Freeze train / development / fresh-holdout image lists BEFORE any inference.

  python3 -I plan_splits.py <oi-csv-dir> <coco_flickr_ids.json> <repo-research-dir> <out.json>

Official Open Images partitions keep their role: train -> fit, validation ->
development, test -> fresh holdout. On top of that:
  * a Flickr author occurs in one partition only (holdout wins, then development)
  * photos whose Flickr id occurs in COCO 2017 train/val are dropped everywhere,
    because every compared detector was trained on COCO
  * image ids mentioned in earlier research receipts are dropped everywhere
  * CC BY 2.0 only; at most 15 individual target boxes per scene
Selection order is a salted hash, never a model output.
"""
import csv,json,sys,re,hashlib,collections,pathlib
D,COCO,RES,OUT=map(pathlib.Path,sys.argv[1:5]);SALT='EAI-instance-path-20261230:'
TARGET=['Apple','Banana','Orange','Carrot']
CONF=['Lemon','Pear','Peach','Tomato','Potato','Cucumber','Grapefruit','Pumpkin','Strawberry','Bell pepper','Mango','Pomegranate','Zucchini','Squash (Plant)','Radish','Common fig','Cantaloupe','Mushroom','Tennis ball','Ball','Egg (Food)','Bread','Flower']
LIMIT={'train':dict(target=300,conf=45,none=250),'validation':dict(target=10**9,conf=8,none=60),'test':dict(target=10**9,conf=10,none=100)}
csv.field_size_limit(10**9)
names={r[0]:r[1].strip() for r in csv.reader(open(D/'class-descriptions-boxable.csv'))}
assert all(t in names.values() for t in TARGET+CONF)
h=lambda s:hashlib.sha256((SALT+s).encode()).hexdigest()
flickr=set(json.load(open(COCO)));prior=set()
for p in RES.rglob('*'):
    if p.is_file() and 'instance-path' not in p.parts and p.suffix in('.json','.md','.py'):prior|=set(re.findall(r'(?<![0-9a-f])[0-9a-f]{16}(?![0-9a-f])',p.read_text(errors='ignore')))
audit=collections.Counter();plan={};owner=set()
for s in('test','validation','train'):
    meta={}
    for r in csv.DictReader(open(D/f'{s}-images.csv')):
        if not r['License'].startswith('https://creativecommons.org/licenses/by/2.0'):continue
        meta[r['ImageID']]=(r['AuthorProfileURL'],r['OriginalLandingURL'],r['Author'],r['Rotation'],r['License'])
    boxes=collections.defaultdict(list)
    for r in csv.DictReader(open(D/f'{s}-boxes.csv')):
        boxes[r['ImageID']].append(dict(label=names[r['LabelName']],box=[float(r[k]) for k in('XMin','YMin','XMax','YMax')],group=r['IsGroupOf']=='1',depiction=r['IsDepiction']=='1',occluded=r['IsOccluded']=='1',truncated=r['IsTruncated']=='1',inside=r['IsInside']=='1'))
    groups=collections.defaultdict(list)
    for i,a in boxes.items():
        if i not in meta:continue
        m=meta[i];fid=re.search(r'/(\d+)/?$',m[1]);t=[b for b in a if b['label'] in TARGET]
        if i in prior:audit[s,'prior id']+=1;continue
        if fid and fid[1] in flickr:audit[s,'coco photo']+=1;continue
        if m[0] in owner:audit[s,'author in stricter split']+=1;continue
        if sum(not b['group'] for b in t)>15:audit[s,'more than 15 targets']+=1;continue
        if t:
            for l in {b['label'] for b in t}:groups[l].append(i)
        else:
            c={b['label'] for b in a}&set(CONF)
            for l in c:groups[l].append(i)
            if not c:groups['none'].append(i)
    L=LIMIT[s];chosen={}
    for g in TARGET+CONF+['none']:
        k=L['target'] if g in TARGET else L['none'] if g=='none' else L['conf'];n=0
        for i in sorted(groups[g],key=h):
            if n>=k:break
            n+=1;chosen.setdefault(i,g)
    # One scene per author and stratum keeps a single prolific uploader from dominating.
    seen=set();rows=[]
    for i in sorted(chosen,key=h):
        k=(meta[i][0],chosen[i])
        if k in seen:audit[s,'repeat author in stratum']+=1;continue
        seen.add(k);m=meta[i];rows.append(dict(id=i,split=s,stratum=chosen[i],author=m[0],author_name=m[2],landing=m[1],license=m[4],rotation=m[3],boxes=[b for b in boxes[i] if b['label'] in TARGET+CONF+['Fruit','Vegetable','Food']]))
    owner|={r['author'] for r in rows};plan[s]=rows
    print(s,len(rows),collections.Counter(r['stratum'] for r in rows).most_common(6),'individual targets',collections.Counter(b['label'] for r in rows for b in r['boxes'] if b['label'] in TARGET and not b['group'] and not b['depiction']))
A={s:{r['author'] for r in v} for s,v in plan.items()};assert not(A['test']&A['validation'] or A['test']&A['train'] or A['validation']&A['train'])
OUT.write_text(json.dumps(dict(salt=SALT,audit={' / '.join(k):v for k,v in sorted(audit.items())},prior_ids_excluded=len(prior),splits=plan)))
print(dict(audit));print('plan sha256',hashlib.sha256(OUT.read_bytes()).hexdigest())
