#!/usr/bin/env python3
"""plan_round3.py <oi-csv-dir> <coco annotations_trainval2017.zip> <coco_flickr_ids.json> <repo-research-dir> <plan.json> <plan2.json> <out.json>
Final test of round 3, chosen from published metadata only, BEFORE any inference on it.
  final-oi    Open Images photos (CC BY 2.0) by authors who occur in no fit or development split
              and photos that occur in no earlier split. Authors of the two used holdouts may
              recur (they were never fitted or tuned on); the report separates them.
  final-coco  every COCO val2017 photo under CC BY, CC BY-SA, no known restrictions or US government
              work, with or without fruit. Another source, exhaustively annotated per class, and
              kept out of the training set of both detectors (they were trained on train2017)."""
import csv,json,sys,re,hashlib,collections,pathlib,zipfile
D,ANN,COCO,RES,P1,P2,OUT=map(pathlib.Path,sys.argv[1:8]);SALT='EAI-instance-path-round3-20261230:';csv.field_size_limit(10**9)
src=pathlib.Path(__file__).with_name('plan_splits.py').read_text();TARGET=['Apple','Banana','Orange','Carrot'];CONF=eval(re.search(r'^CONF=(\[.*?\])$',src,re.M)[1]);h=lambda s:hashlib.sha256((SALT+s).encode()).hexdigest()
old={**json.loads(P1.read_text())['splits'],**json.loads(P2.read_text())['splits']};known={r['id'] for v in old.values() for r in v};au=lambda *s:{r['author'] for k in s for r in old[k]};fit=au('train','extra','validation');used=au('test','holdout2')-fit
flickr=set(json.load(open(COCO)));text=''.join(p.read_text(errors='ignore') for p in RES.rglob('*') if p.is_file() and p.suffix in('.json','.md','.py','.mjs') and p.name not in('form_labels.json',));prior=set(re.findall(r'(?<![0-9a-f])[0-9a-f]{16}(?![0-9a-f])',text));rows=[]
N={r[0]:r[1].strip() for r in csv.reader(open(D/'class-descriptions-boxable.csv'))}
for part in('train','validation','test'):
    meta={}
    for r in csv.DictReader(open(D/f'{part}-images.csv')):
        f=re.search(r'/(\d+)/?$',r['OriginalLandingURL'])
        if r['License'].startswith('https://creativecommons.org/licenses/by/2.0') and r['ImageID'] not in known|prior and r['AuthorProfileURL'] not in fit and not(f and f[1] in flickr):meta[r['ImageID']]=r
    B=collections.defaultdict(list)
    for r in csv.DictReader(open(D/f'{part}-boxes.csv')):
        if r['ImageID'] in meta:B[r['ImageID']].append(dict(label=N[r['LabelName']],box=[float(r[k]) for k in('XMin','YMin','XMax','YMax')],group=r['IsGroupOf']=='1',depiction=r['IsDepiction']=='1',occluded=r['IsOccluded']=='1',truncated=r['IsTruncated']=='1',inside=r['IsInside']=='1'))
    G=collections.defaultdict(list)
    for i,b in B.items():
        if sum(x['label'] in TARGET and not x['group'] for x in b)>15:continue
        t={x['label'] for x in b}&set(TARGET);c={x['label'] for x in b}&set(CONF)
        for l in t or c or {'none'}:G[l].append(i)
    chosen={}
    for g in TARGET+CONF+['none']:
        for i in sorted(G[g],key=h)[:10**9 if g in TARGET else 100 if g=='none' else 8]:chosen.setdefault(i,g)
    seen=collections.Counter()
    for i in sorted(chosen,key=h):
        m=meta[i];k=(m['AuthorProfileURL'],chosen[i]);seen[k]+=1
        if seen[k]<=3:rows.append(dict(id=i,split='final-oi',partition=part,stratum=chosen[i],author=k[0],usedHoldoutAuthor=k[0] in used,author_name=m['Author'],landing=m['OriginalLandingURL'],license=m['License'],rotation=m['Rotation'],boxes=[b for b in B[i] if b['label'] in TARGET+CONF+['Fruit','Vegetable','Food']]))
d=json.load(zipfile.ZipFile(ANN).open('annotations/instances_val2017.json'));L={l['id']:l for l in d['licenses']};C={c['id']:c['name'] for c in d['categories']};by=collections.defaultdict(list)
for a in d['annotations']:by[a['image_id']].append(a)
for im in sorted(d['images'],key=lambda i:i['id']):
    name=f"{im['id']:012d}"
    if im['license'] not in(4,5,7,8) or name in text:continue
    b=[dict(label=C[a['category_id']].capitalize(),box=[a['bbox'][0]/im['width'],a['bbox'][1]/im['height'],(a['bbox'][0]+a['bbox'][2])/im['width'],(a['bbox'][1]+a['bbox'][3])/im['height']],group=bool(a['iscrowd']),depiction=False) for a in by[im['id']]];t=[x['label'] for x in b if x['label'] in TARGET]
    rows.append(dict(id=name,split='final-coco',partition='val2017',stratum=t[0] if t else 'none',author=None,landing=im['flickr_url'],license=L[im['license']]['url'],rotation=None,boxes=b,absent=[x.lower() for x in TARGET if x not in t]))
OUT.write_text(json.dumps(dict(salt=SALT,splits={s:[r for r in rows if r['split']==s] for s in('final-oi','final-coco')})))
for s in('final-oi','final-coco'):
    v=[r for r in rows if r['split']==s];print(s,len(v),'photos',sum(r['stratum'] in TARGET for r in v),'with a target; targets',dict(collections.Counter(b['label'] for r in v for b in r['boxes'] if b['label'] in TARGET and not b['group'] and not b['depiction'])),'photos by authors of a used holdout',sum(r.get('usedHoldoutAuthor',False) for r in v))
print('plan sha256',hashlib.sha256(OUT.read_bytes()).hexdigest())
