"""Score current released COCO detector settings on newly fetched full frames.
Browser detections are collected without providing the masks. Source boxes used here only for scoring.
"""
import argparse,hashlib,json,pathlib
from PIL import Image
P=pathlib.Path;sha=lambda b:hashlib.sha256(b).hexdigest()
p=argparse.ArgumentParser();p.add_argument('--root',required=True);p.add_argument('--browser-result',required=True);p.add_argument('--out',required=True);a=p.parse_args();d=P(a.root);raw=P(a.browser_result).read_bytes();result=json.loads(raw);assert result['ok'] and not result.get('errors') and not result.get('outside')
source={(r['scene'],r['frame']):r for r in json.loads((d/'source-receipt.json').read_text())};cases=[]
for r in result['results']:
 s=source[r['scene'],r['frame_id']];m=d/s['files']['mask']['name'];assert sha(m.read_bytes())==s['files']['mask']['sha256'];x,y,u,v=Image.open(m).getbbox();best=max(r['predictions'],key=lambda p:p['score'],default=None)
 def iou(bb):
  a,b,w,h=bb;inter=max(0,min(a+w,u)-max(a,x))*max(0,min(b+h,v)-max(b,y));return inter/max(1,(u-x)*(v-y)+w*h-inter)
 overlap=iou(best['bbox']) if best else 0;good=bool(best and best['class']==s['class'] and overlap>=.5)
 cases.append({'scene':r['scene'],'frame':r['frame_id'],'class':s['class'],'supported':s['class'] in {'apple','banana','orange','carrot'},'prediction':best['class'] if best else None,'score':best['score'] if best else None,'box_iou':overlap,'valid':good,'detect_ms':r['detectMs']})
summary={ 'all_frames':len(cases),'correct_named_and_localized':sum(r['valid'] for r in cases),'supported_frames':sum(r['supported'] for r in cases),'correct_supported':sum(r['valid'] and r['supported'] for r in cases),'wrong_named':sum(r['prediction'] is not None and r['prediction']!=r['class'] for r in cases),'no_prediction':sum(r['prediction'] is None for r in cases)}
P(a.out).write_text(json.dumps({'method':'Existing COCO lite_mobilenet_v2 detector settings, full-frame 640px scale, optional central crop fallback; class + box IoU >=.5 required for highest-scored supported candidate; 16 fresh views, eight heldout instances. CPU or headless GPU not phone.', 'backend':result['backend'],'browser_result_sha256':sha(raw),'source_receipt_sha256':sha((d/'source-receipt.json').read_bytes()),'summary':summary,'cases':cases},indent=2));print(json.dumps(summary,indent=2))
