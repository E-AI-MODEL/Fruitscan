"""Diagnostic recovery using the preceding *actual* COCO detector box, current own proposals.
Selection is image-only. Truth masks are scored only after selection; no manual class correction.
"""
import pathlib,json,hashlib,importlib.util,collections
from PIL import Image,ImageOps
from score_strategies import iou,R,V
S=pathlib.Path('/tmp/eai-ownseg');D=pathlib.Path('/tmp/eai-motion-tracking');C=pathlib.Path('/tmp/eai-light-cache/downstream');modspec=importlib.util.spec_from_file_location('prepare_train',V/'prepare-train.py');mod=importlib.util.module_from_spec(modspec);modspec.loader.exec_module(mod);mod.R=C
own={(r['scene'],r['frame']):r for r in json.load(open(R/'sequence-diagnostic.json'))['rows']};det={(r['scene'],r['frame_id']):r for r in json.load(open(D/'actual-browser/actual-results.json'))['results']};rows=[];cases=[]
for seed in json.load(open(D/'detected-sequence-receipts.json')):
 if not seed['eligible']:continue
 a,b=seed['a'],seed['b'];scene=seed['scene'];prior=max(det[scene,a]['predictions'],key=lambda x:x['score']);x,y,w,h=prior['bbox'];box=[x,y,x+w,y+h];current=own[scene,b];candidates=sorted(current['proposals'],key=lambda p:(iou(box,p['bbox']),p['score']),reverse=True);p=candidates[0] if candidates and iou(box,candidates[0]['bbox'])>=.30 else None
 photo=S/'sequence'/scene/current['source'][0]['file'];mask=S/'sequence'/scene/current['source'][1]['file'];assert hashlib.sha256(photo.read_bytes()).hexdigest()==current['source'][0]['sha256'];assert hashlib.sha256(mask.read_bytes()).hexdigest()==current['source'][1]['sha256'];r={'sid':f'{scene}:{a}:{b}','scene':scene,'frame':b,'width':current['width'],'height':current['height'],'expected':current['class'],'impath':str(photo),'maskpath':str(mask),'prior_detector_box':box,'candidate_iou_to_prior':iou(box,p['bbox']) if p else None,'candidate_bbox':p['bbox'] if p else None,'prior_label':prior['class'],'indices':{}};
 for role,bb in [('previous-current-crop',box),('vote-current-crop',p['bbox'] if p else None)]:
  if bb is None:continue
  r['indices'][role]=len(rows);rows.append({'sid':r['sid'],'scene':scene,'dataset':'recovery','impath':str(photo),'bbox':bb,'role':role,'origin':role})
 cases.append(r)
(C/'recovery-cases.json').write_text(json.dumps(cases,indent=2));mod.image_bins(rows,'recovery',lambda r:mod.crop(Image.open(r['impath']).convert('RGB'),r['bbox']));print('recovery pairs',len(cases),'new candidate selected',sum('vote-current-crop'in r['indices'] for r in cases),'crops',len(rows))
