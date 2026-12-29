"""Generate exact runtime proposal crops; source truth is never used for cropping."""
import pathlib,json,io,pyarrow.parquet as pq,numpy as np,hashlib
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-fruitseg-vnext');W=pathlib.Path('/tmp/eai-light-cache/fruitseg-vnext');C=W/'actual';P=pathlib.Path('/tmp/eai-light-cache/source-qualification/fruitseg30.parquet');source=pq.read_table(P).to_pylist();proposals=json.load(open(C/'dfine-proposals.json'));frames=json.load(open(C/'frames.json'));assert {r['id'] for r in proposals}=={r['id'] for r in frames};meta=[];index={}
with open(C/'source-224.rgb','wb') as a,open(C/'source-160.rgb','wb') as b:
 for scene in proposals:
  sid=scene['id'];r=source[int(sid.split('-')[-1])];im=Image.open(io.BytesIO(r['image']['bytes'])).convert('RGB');W,H=im.size;ids=[]
  for p in scene['proposals']:
   x0,y0,x1,y1=p['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;cb=(max(0,int(x0-dx)),max(0,int(y0-dy)),min(W,int(x1+dx+.5)),min(H,int(y1+dy+.5)));crop=im.crop(cb);sq=ImageOps.contain(crop,(224,224),Image.Resampling.BICUBIC);q=Image.new('RGB',(224,224),(123,117,104));ox=(224-sq.width)//2;oy=(224-sq.height)//2;q.paste(sq,(ox,oy));a.write(q.tobytes());b.write(crop.resize((160,160),Image.Resampling.BILINEAR).tobytes());ids.append(len(meta));meta.append(dict(index=len(meta),sid=sid,origin='dfine-full480',bbox=p['bbox'],crop_box=cb,aspect=crop.width/crop.height,letterbox=[ox,oy,sq.width,sq.height],detector_score=p['score']))
  index[sid]={'indices':ids,'detector_ms':scene['ms']}
(C/'source-meta.json').write_text(json.dumps(meta,indent=2));(C/'source-strategy-index.json').write_text(json.dumps(index,indent=2));print('actual unique proposal crops',len(meta))
