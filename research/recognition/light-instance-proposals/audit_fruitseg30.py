"""Source qualification only: no training or inference. Binary foreground masks are not instance masks."""
import pathlib,json,hashlib,io,collections,numpy as np,pyarrow.parquet as pq
from PIL import Image,ImageDraw,ImageOps
from scipy.fft import dctn
from scipy.ndimage import label
R=pathlib.Path('/tmp/eai-light-proposals');W=pathlib.Path('/tmp/eai-light-cache/source-qualification');p=W/'fruitseg30.parquet';meta=json.load(open(R/'source-qualification/fruitseg30-pin.json'));assert meta['sha']=='df9686aa504b6509ccc8365c4ffe8f4f9eb01668' and meta['cardData']['license']=='cc-by-4.0';rec=next(x for x in meta['siblings'] if x['rfilename']=='data/train-00000-of-00001.parquet');h=hashlib.sha256(p.read_bytes()).hexdigest();assert rec['lfs']['sha256']==h and p.stat().st_size==rec['size'];t=pq.read_table(p);assert len(t)==1969;rows=t.to_pylist();counts=collections.Counter();quality=collections.defaultdict(collections.Counter);examples=[];seen={};dupes=[];records=[]
for i,r in enumerate(rows):
 c=r['crop_type'];counts[c]+=1;rgb=r['image']['bytes'];mask=r['mask']['bytes'];assert rgb and mask;im=Image.open(io.BytesIO(rgb)).convert('RGB');ma=Image.open(io.BytesIO(mask)).convert('L');dim=im.size;maskdim=ma.size;a=np.asarray(ma);m=a>0;area=float(m.mean());l,n=label(m);z=np.bincount(l.ravel());z[0]=0;largest=float(z.max()/max(1,m.sum())) if n else 0;h0=hashlib.sha256(rgb).hexdigest();hm=hashlib.sha256(mask).hexdigest();ifok=dim==maskdim and .005<=area<=.995 and largest>=.7
 quality[c]['rows']+=1;quality[c]['dimension_mismatch']+=int(dim!=maskdim);quality[c]['usable_geometry_screen']+=int(ifok);quality[c]['empty_or_nearly_full']+=int(not .005<=area<=.995);quality[c]['fragmented']+=int(largest<.7);quality[c]['mask_nonbinary']+=int(not np.all(np.isin(a,[0,255])))
 if h0 in seen:dupes.append((seen[h0],i,c))
 else:seen[h0]=i
 records.append({'index':i,'class':c,'image_sha256':h0,'mask_sha256':hm,'width':dim[0],'height':dim[1],'mask_width':maskdim[0],'mask_height':maskdim[1],'foreground_fraction':area,'largest_component_fraction':largest,'geometry_screen':ifok})
 if c not in {x[0] for x in examples}:examples.append((c,im.copy(),ma.copy()))
# Small visual QC across classes (not per-image manual validation).
cw,ch=192,134;sheet=Image.new('RGB',(cw*5,ch*((len(examples)+4)//5)),(245,245,245));draw=ImageDraw.Draw(sheet)
for i,(c,im,m) in enumerate(examples):
 x=i%5*cw;y=i//5*ch;im.thumbnail((90,102));m.thumbnail((90,102));sheet.paste(im,(x,y+20));sheet.paste(m.convert('RGB'),(x+96,y+20));draw.text((x+3,y+3),c,fill='black')
sheet.save(R/'source-qualification/fruitseg30-contact.jpg',quality=90);(R/'source-qualification/fruitseg30-row-receipts.json').write_text(json.dumps(records,indent=2));report={'dataset':'Project-AgML/fruitseg30_segmentation','source_doi':'10.17632/vkht8pfsp3.3','pin':meta['sha'],'licence':'CC BY 4.0','parquet_sha256':h,'bytes':p.stat().st_size,'rows':len(rows),'class_counts':dict(counts),'class_geometry_screen':{k:dict(v) for k,v in quality.items()},'exact_duplicate_pairs':len(dupes),'scope':'Geometry screen only; binary masks generated via rembg plus author manual verification, not individually verified instance masks. No training, no distribution of images.'};(R/'source-qualification/fruitseg30-audit.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
