import json,csv,urllib.request,pathlib,concurrent.futures,hashlib,time,io,numpy as np
from PIL import Image,ImageOps
R=pathlib.Path(__import__('os').environ.get('FRUITSCAN_RESEARCH_DIR','/tmp/3dscan-automatic'));root=R/'crops';root.mkdir(exist_ok=True)
base='https://huggingface.co/datasets/enci2/PEAR/resolve/40e34aa3bb680157a713c92da74d7f7a7b77fe55/scenes/'
scenes=json.loads((R/'pear-manifest.json').read_text())['scenes'];groups={};by={}
for s in scenes:
 if s['scene'].endswith('_0'):groups.setdefault(s['category'],[]).append(s)
 by[s['scene']]=s
frames={}
for row in csv.DictReader(open(R/'frames.csv')):
 if row['occluded']=='False':frames.setdefault(row['scene'],[]).append(row)
selection=[]
for cat,group in groups.items():
 for idx,s in enumerate(group):
  split='train' if idx<len(group)-2 else 'test';a=frames[s['scene']]; inds=[0,len(a)//2, max(0,len(a)-10)] if split=='train' else [0]
  for i in inds:selection.append((s,a[i],split))
def fetch(url):
 with urllib.request.urlopen(url,timeout=25) as r:b=r.read(8_000_001)
 assert len(b)<=8_000_000;return b
def get(job):
 s,f,split=job;prefix=s['instance']+'-'+f['frame_id'];out=root/(prefix+'.png');maskout=root/(prefix+'-mask.png');source=[]
 try:
  rb=fetch(base+f['rgb']);mb=fetch(base+f['mask']);source=[{'url':base+f['rgb'],'sha256':hashlib.sha256(rb).hexdigest(),'bytes':len(rb)},{'url':base+f['mask'],'sha256':hashlib.sha256(mb).hexdigest(),'bytes':len(mb)}]
  im=Image.open(io.BytesIO(rb)).convert('RGB');ma=Image.open(io.BytesIO(mb)).convert('L');assert im.size==ma.size;mask=np.asarray(ma)>0;ys,xs=np.where(mask);x0,y0,x1,y1=int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1);bbox=(x0,y0,x1,y1);w,h=im.size;border=int(max(x1-x0,y1-y0)*.10);box=(max(0,x0-border),max(0,y0-border),min(w,x1+border),min(h,y1+border))
  # Retain only tightly cropped object pixels; no background/person in source record.
  im=im.crop(box);ma=ma.crop(box);bg=Image.new('RGB',im.size,(224,224,224));bg.paste(im,mask=ma.point(lambda v:255 if v>0 else 0));bg.save(out);ma.save(maskout);r={'category':s['category'],'instance':s['instance'],'scene':s['scene'],'split':split,'file':out.name,'mask':maskout.name,'source':source,'bbox':bbox,'image_size':[w,h],'crop_sha256':hashlib.sha256(out.read_bytes()).hexdigest()};return r
 except Exception as e:return {'category':s['category'],'instance':s['instance'],'scene':s['scene'],'split':split,'error':str(e)}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as e:
 out=list(e.map(get,selection))
(R/'crop-manifest.json').write_text(json.dumps(out,indent=2));print('planned',len(out),'acquired',len([x for x in out if 'error' not in x]));print([(x['category'],x['instance'],x.get('error')) for x in out if 'error' in x])
