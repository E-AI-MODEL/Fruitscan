"""Recompute singleton features for the original previously inspected 16 PEAR frames.
Frozen prior D-FINE proposal boxes; current heads are not selected on these data."""
import pathlib,json,hashlib
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-fruitseg-vnext');C=pathlib.Path('/tmp/eai-light-cache/fruitseg-vnext/pear-diagnostic');O=pathlib.Path('/tmp/eai-ownseg');B=pathlib.Path('/tmp/eai-recognition-broad');P=pathlib.Path('/tmp/3dscan-automatic/test');S=json.load(open(O/'pear-holdout-manifest.json'));D={r['scene']:r for r in json.load(open(B/'benchmark-results.json'))['pear']};assert len(S)==len(D)==16;M=[];index={};truth=[]
with open(C/'source-224.rgb','wb') as a,open(C/'source-160.rgb','wb') as b:
 for r in S:
  sid=r['scene'];d=D[sid];assert d['expected']==r['category'];ip=P/sid/r['records'][0]['file'];mp=P/sid/r['records'][1]['file'];assert hashlib.sha256(ip.read_bytes()).hexdigest()==r['records'][0]['sha256'] and hashlib.sha256(mp.read_bytes()).hexdigest()==r['records'][1]['sha256'];im=Image.open(ip).convert('RGB');ma=Image.open(mp).convert('L');W,H=im.size;assert ma.size==im.size;ids=[]
  for p in d['proposals']:
   x0,y0,x1,y1=p['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;cb=(max(0,int(x0-dx)),max(0,int(y0-dy)),min(W,int(x1+dx+.5)),min(H,int(y1+dy+.5)));crop=im.crop(cb);sq=ImageOps.contain(crop,(224,224),Image.Resampling.BICUBIC);q=Image.new('RGB',(224,224),(123,117,104));ox=(224-sq.width)//2;oy=(224-sq.height)//2;q.paste(sq,(ox,oy));a.write(q.tobytes());b.write(crop.resize((160,160),Image.Resampling.BILINEAR).tobytes());ids.append(len(M));M.append(dict(index=len(M),sid=sid,origin='prior-dfine-640',bbox=p['bbox'],crop_box=cb,aspect=crop.width/crop.height,letterbox=[ox,oy,sq.width,sq.height],detector_score=p['detector_score']))
  index[sid]={'indices':ids,'detector_ms':d['detector_ms']};truth.append(dict(id=sid,label=r['category'],source_index=sid,source_class=r['category'],bbox=d['gt_box'],maskpath=str(mp)))
(C/'source-meta.json').write_text(json.dumps(M,indent=2));(C/'source-strategy-index.json').write_text(json.dumps(index,indent=2));(C/'truth.json').write_text(json.dumps(truth,indent=2));print('original 16 PEAR, actual proposals',len(M))
