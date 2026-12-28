import os
"""Frozen diagnostics and fresh test inputs. Evaluation labels stay in a separate file."""
import json,pathlib,hashlib
from PIL import Image,ImageOps
import importlib.util
spec=importlib.util.spec_from_file_location('prepare_train','/tmp/eai-identity-vnext/prepare-train.py');mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);crop,image_bins,R,S,P,B=mod.crop,mod.image_bins,mod.R,mod.S,mod.P,mod.B
rows=[];gt={};original=json.load(open(B/'calibrated-results.json'))
def add(scene,dataset,impath,proposals,targets,oracle=False):
 sid=dataset+':'+scene; gt[sid]={'dataset':dataset,'scene':scene,'targets':targets}
 for i,p in enumerate(proposals):rows.append({'scene':scene,'sid':sid,'dataset':dataset,'impath':str(impath),'proposal_index':i,'bbox':p['bbox'],'original_label':p.get('original_label'),'detector_score':p.get('detector_score'),'oracle':oracle})
def open_img(path):return ImageOps.exif_transpose(Image.open(path)).convert('RGB')
# Prior diagnostic PEAR: single target per scene, actual previously frozen detector boxes.
for r in json.load(open(S/'pear-holdout-manifest.json')):
 d=P/'test'/r['scene'];path=d/r['records'][0]['file'];m=Image.open(d/r['records'][1]['file']).convert('L');rec=next(v for v in original['pear'] if v['scene']==r['scene']);bb=m.getbbox();add(r['scene'],'pear-diag',path,rec['proposals'],[{'bbox':bb,'label':r['category'],'id':0}])
# Prior sparse market diagnostics (no training on them).
for r in original['market']:
 path=S/'holdout'/r['file'];ar=json.load(open(S/'holdout-annotations.json'))['images'][r['file']];targets=[{'u':x,'v':y,'label':label,'id':i} for i,(x,y,label) in enumerate(ar)];add(r['file'],'market-diag',path,r['proposals'],targets)
# New real phone and new Open Images full frame proposals, frozen independently.
phone={x['file']:x for x in json.load(open(R/'phone-annotations.json'))};oi={x['image_id']:x for x in json.load(open(R/'oi-receipts.json')) if x['split']=='fresh-test' and x['status']=='ok'}
def oint(r,d):
 p=d/'image.jpg';im=open_img(p);W,H=im.size;assert hashlib.sha256(p.read_bytes()).hexdigest()==r['image_sha256'];targets=[]
 for a in r['annotations']:
  path=d/a['MaskPath'];assert hashlib.sha256(path.read_bytes()).hexdigest()==a['sha256'];b=Image.open(path).convert('L').resize((W,H),Image.Resampling.NEAREST).getbbox()
  if not b:continue
  targets.append({'bbox':b,'label':a['class_name'],'subtype':a['LabelName'],'id':a['MaskPath']})
 return p,targets
for r in json.load(open(R/'fresh-proposals.json')):
 if r['dataset']=='phone':
  a=phone[r['file']];path=R/'phone'/r['file'];assert hashlib.sha256(path.read_bytes()).hexdigest()==a['sha256'];add(r['file'],'phone-fresh',path,r['proposals'],a['points'])
 else:
  a=oi[r['file']];d=R/'oi'/r['file'];path,t=oint(a,d);add(r['file'],'oi-fresh',path,r['proposals'],t)
# Crop-only diagnostic, a separate denominator to measure classifier capability.
for tag,data,root in [('oi-oracle-fresh',list(oi.values()),R/'oi'),('oi-oracle-diag',[a for a in json.load(open(S/'openimages'/'validated.json')) if a['split']=='holdout'],S/'openimages'/'selected')]:
 for r in data:
  p,t=oint(r,root/r['image_id']);add(r['image_id'],tag,p,[{'bbox':x['bbox']} for x in t],t,True)
def get(r):return crop(open_img(r['impath']),r['bbox'])
image_bins(rows,'eval',get)
# Annotations never passed to feature extractor or learner.
(R/'eval-ground-truth.json').write_text(json.dumps(gt,indent=2));print('evaluation feature rows',len(rows),'groups',len(gt),{k:sum(r['dataset']==k for r in rows) for k in sorted({r['dataset'] for r in rows})})
