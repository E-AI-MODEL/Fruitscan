import os
"""Existing detector's high-confidence proposals as a separately audited candidate."""
import pathlib,json,importlib.util
from PIL import Image,ImageOps
s=importlib.util.spec_from_file_location('prepare_train','/tmp/eai-identity-vnext/prepare-train.py');mod=importlib.util.module_from_spec(s);s.loader.exec_module(mod);R,S,P=mod.R,mod.S,mod.P
out=[];g=json.load(open(R/'eval-ground-truth.json'))
for r in json.load(open(R/'coco-fresh/actual-results.json'))['results']:
 tag='phone-fresh' if r['dataset']=='phone' else 'oi-fresh';sid=tag+':'+r['file']
 if g.get(sid,{}).get('excluded'):continue
 path=R/'phone'/r['file'] if tag=='phone-fresh' else R/'oi'/r['file']/'image.jpg'
 for i,p in enumerate(r['predictions']):
  x,y,w,h=p['bbox'];out.append({'scene':r['file'],'sid':sid,'dataset':tag,'impath':str(path),'proposal_index':i,'bbox':[x,y,x+w,y+h],'original_label':p['class'],'detector_score':p['score'],'oracle':False})
for r in json.load(open('/tmp/eai-ownseg/browser/roi-pipeline-report.json'))['scenes']:
 path=P/'test'/r['scene']/'rgb_frame_00000.png'
 for i,p in enumerate(r['detections']):
  x,y,w,h=p['box'];out.append({'scene':r['scene'],'sid':'pear-diag:'+r['scene'],'dataset':'pear-diag','impath':str(path),'proposal_index':i,'bbox':[x,y,x+w,y+h],'original_label':p['class'],'detector_score':p['score'],'oracle':False})
mod.image_bins(out,'coco-eval',lambda r:mod.crop(ImageOps.exif_transpose(Image.open(r['impath'])).convert('RGB'),r['bbox']));print('COCO candidates',len(out))
