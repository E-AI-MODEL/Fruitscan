import os
"""Use deterministic image-only tile proposal selection. Existing full-frame proposals remain."""
import pathlib,json,importlib.util,collections,math
from PIL import Image,ImageOps
s=importlib.util.spec_from_file_location('prepare_train','/tmp/eai-identity-vnext/prepare-train.py');mod=importlib.util.module_from_spec(s);s.loader.exec_module(mod);R=mod.R
raw=json.load(open(R/'tile-proposals.json'));full={r['file']:r for r in json.load(open(R/'fresh-proposals.json')) if r['dataset']=='phone'};groups=collections.defaultdict(list);lat=collections.defaultdict(float)
def iou(a,b):
 z=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return z/max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-z)
for r in raw:
 f=r['file'];lat[f]+=r['detector_ms'];tx,ty,tx1,ty1=r['tile_box'];W,H=r['full_width'],r['full_height'];tw,th=r['width'],r['height']
 for p in r['proposals']:
  a=p['bbox'];# Reject proposals intersecting an artificial internal crop edge.
  if (tx>0 and a[0]<tw*.015) or (ty>0 and a[1]<th*.015) or (tx1<W and a[2]>tw*.985) or (ty1<H and a[3]>th*.985):continue
  box=[tx+a[0],ty+a[1],tx+a[2],ty+a[3]];area=(box[2]-box[0])*(box[3]-box[1])/(W*H)
  if area<.001 or area>.80:continue
  groups[f].append(dict(p,bbox=box,tile=r['id']))
out=[];provenance=[]
for f,ps in groups.items():
 existing=[p['bbox'] for p in full[f]['proposals']];kept=[]
 for p in sorted(ps,key=lambda q:q['detector_score'],reverse=True):
  if any(iou(p['bbox'],b)>=.6 for b in existing) or any(iou(p['bbox'],q['bbox'])>=.6 for q in kept):continue
  kept.append(p)
  if len(kept)+len(existing)>=40:break
 provenance.append({'file':f,'full_proposals':len(existing),'new_unique_tiles':len(kept),'detector_ms':lat[f]})
 for i,p in enumerate(kept):out.append({'scene':f,'sid':'phone-fresh:'+f,'dataset':'phone-fresh','impath':str(R/'phone'/f),'proposal_index':i,'bbox':p['bbox'],'original_label':p['original_label'],'detector_score':p['detector_score'],'tile':p['tile'],'oracle':False})
(R/'tile-receipt.json').write_text(json.dumps(provenance,indent=2));mod.image_bins(out,'tile-eval',lambda r:mod.crop(ImageOps.exif_transpose(Image.open(r['impath'])).convert('RGB'),r['bbox']));print('new tile proposals',len(out),'scenes',len(groups),'total tile detector ms',sum(lat.values()))
