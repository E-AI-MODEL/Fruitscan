"""Conservative source-class grouping: related views in same group, no specimen count inferred."""
import pathlib,json,hashlib,io,collections,numpy as np,pyarrow.parquet as pq
from PIL import Image,ImageOps,ImageDraw
from scipy.fft import dctn
from scipy.ndimage import binary_erosion
R=pathlib.Path('/tmp/eai-fruitseg-vnext');P=pathlib.Path('/tmp/eai-light-cache/source-qualification/fruitseg30.parquet')
assert hashlib.sha256(P.read_bytes()).hexdigest()=='90bd3326fc461e6d892a70c66e85e2dcb51be64daf1505b5cdb3c10a14b5e211'
rows=pq.read_table(P).to_pylist();records=json.load(open('/tmp/eai-light-proposals/source-qualification/fruitseg30-row-receipts.json'));assert len(rows)==len(records)==1969
selected={'Apple_Golden Delicious':('train','apple',25),'Avocado':('train','avocado',30),'Banana':('train','banana',35),
 'Mango_Alphonso':('train','negative',14),'Mango_Bari':('train','negative',14),'Mango_Himsagar':('train','negative',14),'Kiwi':('train','negative',18),'Palm':('train','negative',14),'Hog Plum':('train','negative',18),'Dragon':('train','negative',10),'Persimmon':('train','negative',12),'Grape':('train','negative',12),
 'Apple_Gala':('validation','apple',32),'Mango Golden Queen':('validation','negative',16),'Pomegranate':('validation','negative',24),'Carambola':('validation','negative',20)}
# Related mango cultivar views may share setting but distinct named varieties. Entire variety grouped.
# To avoid any same taxonomic acquisition group overlap, move all mango varieties to training,
# and reserve pomegranate and carambola as physically unresolved validation groups.
selected.pop('Mango Golden Queen')
def sig(im):
 a=dctn(np.asarray(im.convert('L').resize((32,32),Image.Resampling.LANCZOS),dtype=float),norm='ortho')[:8,:8].reshape(-1);return a>np.median(a[1:])
X=np.stack([sig(ImageOps.exif_transpose(Image.open(io.BytesIO(r['image']['bytes'])))) for r in rows]);parents=list(range(len(rows)));pairs=[]
def find(i):
 while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
 return i
def union(a,b):parents[find(a)]=find(b)
for i,r in enumerate(rows):
 assert records[i]['image_sha256']==hashlib.sha256(r['image']['bytes']).hexdigest()
 for j in np.flatnonzero((X[:i]!=X[i]).sum(1)<=4):
  pairs.append((i,int(j),int((X[i]!=X[j]).sum())));union(i,int(j))
near=[find(i) for i in range(len(rows))]
# Whole variety ID groups conservatively unite all numbered source views. All mango varieties
# are one group, kiwi and palm share near-duplicate clusters: unite them for OOF grouping.
cg={}
for i,r in enumerate(rows):
 c=r['crop_type'];g='Mango-all' if c.startswith('Mango') else c
 if g in cg:union(i,cg[g])
 else:cg[g]=i
groups=[find(i) for i in range(len(rows))]
assert len(pairs)==266 and len(set(near))==1828
groups_split=collections.defaultdict(set)
eligible=[]
for c,(split,label,cap) in selected.items():
 ids=sorted((i for i,r in enumerate(rows) if r['crop_type']==c and records[i]['geometry_screen']),key=lambda i:int(pathlib.Path(rows[i]['image']['path']).stem))
 # select evenly across numbered acquisition sequence, one row per near-duplicate cluster
 ids=list(dict.fromkeys(near[i] for i in ids));ordered=[]
 for cl in ids:
  ix=next(i for i,r in enumerate(rows) if near[i]==cl and r['crop_type']==c and records[i]['geometry_screen']);ordered.append(ix)
 chosen=[ordered[i] for i in np.linspace(0,len(ordered)-1,min(cap,len(ordered)),dtype=int)]
 for i in chosen:
  r=rows[i];groups_split[groups[i]].add(split);eligible.append(dict(index=i,label=label,split=split,source_class=c,source_file=r['image']['path'],near_cluster=near[i],group='FruitSeg30:acquisition:'+str(groups[i]),image_sha256=records[i]['image_sha256'],mask_sha256=records[i]['mask_sha256']))
assert all(len(s)==1 for s in groups_split.values())
# QA contact sheets: full photograph with green boundary, not a pure mask-only inspection.
for sheet,start in enumerate(range(0,len(eligible),48)):
 batch=eligible[start:start+48];w,h=145,122;im=Image.new('RGB',(w*8,h*((len(batch)+7)//8)),(245,245,245));d=ImageDraw.Draw(im)
 for k,q in enumerate(batch):
  r=rows[q['index']];raw=Image.open(io.BytesIO(r['image']['bytes'])).convert('RGB');ma=Image.open(io.BytesIO(r['mask']['bytes'])).convert('L');a=np.array(raw);m=np.array(ma)>0;edge=m&~binary_erosion(m,iterations=3);a[edge]=[20,255,90];thumb=ImageOps.contain(Image.fromarray(a),(141,100));x=k%8*w;y=k//8*h;im.paste(thumb,(x,y+20));d.text((x+1,y+1),f"{q['index']} {q['source_class'][:15]}",fill='black')
 im.save(R/f'qa-{sheet}.jpg',quality=90)
out={'source_sha256':hashlib.sha256(P.read_bytes()).hexdigest(),'source_rows':len(rows),'within_near_pairs':pairs,'near_groups':len(set(near)),'all_source_group_count':len(set(groups)),'selected':eligible,'excluded_taxonomy':{'Orange':'source-labeled Orange but images flattened and mandarin-like; no verified mapping to existing sweet-orange reference','Malta':'unresolved cultivar/source mapping','White Pear':'round Asian pear appearance, existing pear geometry not verified'},'grouping':'All numbered photos of a variety are treated as one acquisition family, all mango classes united, pHash <=4 links across classes united. No physical independence claims. Holdout entire Gala variety and non-target carambola/pomegranate groups. No new-source holdout for banana or avocado; evaluate existing independent diagnostics separately.','counts':dict(collections.Counter((q['split']+' '+q['source_class']) for q in eligible))}
(R/'source-plan-before-visual-audit.json').write_text(json.dumps(out,indent=2));print(out['counts'], 'rows',len(eligible),'sheets',sheet+1,'groups',len(groups_split))
