"""Offline external yardstick using exact detector-derived crop and first box.
The external model is never included in the web build. No correction points,
ground-truth prompt, or later frame is used to initialize the predictor.
"""
import argparse,base64,hashlib,json,sys,tempfile,time, pathlib, os
import numpy as np
from PIL import Image
import torch
P=pathlib.Path
EXPECTED='7d4d652a465f0081391050932f45d8a66768ccc99c8ea393ce8a5927e83f3b9b'
def sha(p):return hashlib.sha256(P(p).read_bytes()).hexdigest()
def rgb(v):return np.frombuffer(base64.b64decode(v),np.uint8).reshape(160,160,4)[:,:,:3].copy()
def mask(v):return np.frombuffer(base64.b64decode(v),np.uint8).reshape(160,160)>0
def iou(p,g):return float((p&g).sum())/max(1,int((p|g).sum()))
def main():
 args=argparse.ArgumentParser();args.add_argument('--repo',required=True);args.add_argument('--checkpoint',required=True);args.add_argument('--fixture',required=True);args.add_argument('--detector-receipts',required=True);args.add_argument('--output',required=True);args.add_argument('--limit',type=int,default=0);a=args.parse_args();assert sha(a.checkpoint)==EXPECTED
 sys.path.insert(0,str(P(a.repo).resolve()));from efficient_track_anything.build_efficienttam import build_efficienttam_video_predictor
 torch.set_num_threads(4);torch.set_num_interop_threads(1);t=time.perf_counter();model=build_efficienttam_video_predictor('configs/efficienttam/efficienttam_ti_512x512.yaml',a.checkpoint,device='cpu',apply_postprocessing=False);load_ms=(time.perf_counter()-t)*1000
 rows=json.loads(P(a.fixture).read_text());rr=json.loads(P(a.detector_receipts).read_text())['results'];det={(x['scene'],x['frame_id']):x for x in rr};results=[];print('Loaded',torch.__version__,round(load_ms,1), flush=True)
 if a.limit:rows=rows[:a.limit]
 for r in rows:
  ds=det[(r['scene'],r['a'])]['predictions'];best=max(ds,key=lambda p:p['score']);assert best['class']==r['class'];x,y,w,h=best['bbox'];l,top,right,bottom=r['box'];assert right>l and bottom>top;box=np.array([(x-l)*160/(right-l),(y-top)*160/(bottom-top),(x+w-l)*160/(right-l),(y+h-top)*160/(bottom-top)],np.float32).clip(0,160)
  with tempfile.TemporaryDirectory(dir=P(a.output).parent) as tmp:
   for i,key in enumerate(('a_rgba','b_rgba')):
    data=rgb(r[key]);p=P(tmp)/f'{i:05d}.jpg';# The official directory loader selects by extension and decodes with PIL. PNG bytes are lossless and PIL verifies identical RGB.
    Image.fromarray(data).save(p,format='PNG');assert np.array_equal(np.asarray(Image.open(p).convert('RGB')),data)
   start=time.perf_counter()
   with torch.inference_mode():
    s=model.init_state(video_path=tmp,offload_video_to_cpu=True,offload_state_to_cpu=True);model.add_new_points_or_box(s,frame_idx=0,obj_id=1,box=box);init_ms=(time.perf_counter()-start)*1000
    start_track=time.perf_counter();init_pred=curr=None
    for idx,ids,pred in model.propagate_in_video(s,start_frame_idx=0,max_frame_num_to_track=1):
     assert ids==[1];m=(pred[0,0]>0).cpu().numpy();assert m.shape==(160,160)
     if idx==0:init_pred=m
     elif idx==1:curr=m
    track_ms=(time.perf_counter()-start_track)*1000
   assert curr is not None and init_pred is not None;g0=mask(r['seed_oracle']);g1=mask(r['current_gt']);rec={'scene':r['scene'],'class':r['class'],'a':r['a'],'b':r['b'],'initial_box':box.tolist(),'initial_iou':iou(init_pred,g0),'propagated_iou':iou(curr,g1),'init_ms':init_ms,'propagate_ms':track_ms,'predicted_pixels':int(curr.sum())};results.append(rec);print(rec,flush=True)
  n=len(results);out={'model_sha256':EXPECTED,'model_source':'yunyangx/efficient-track-anything@9bdd8ab585b19ef95f9c9ed847ac9478301890b4; efficienttam_ti_512x512.pt, Apache 2.0','source_code_commit':'abcd061ebd3cc6e7527d152d75b890126aaa53f6','torch':torch.__version__,'device':'cpu; four threads','fixture_sha256':sha(a.fixture),'detector_receipts_sha256':sha(a.detector_receipts),'method':'Same detector crops; prompt box from actual first-frame prediction transformed into crop. Lossless input loaded without new frames being used at initialization; chronological propagation only. No correction or ground-truth mask input. Mask-level IoU only, separate from final reference overlay or mobile latency.','load_ms':load_ms,'summary':{'pairs':n,'initial_iou':float(np.mean([x['initial_iou'] for x in results])),'propagated_iou':float(np.mean([x['propagated_iou'] for x in results])),'matched_at_05':sum(x['propagated_iou']>=.5 for x in results),'median_propagate_ms':float(np.median([x['propagate_ms'] for x in results]))},'cases':results};P(a.output).write_text(json.dumps(out,indent=2)+'\n')
 print(out['summary'],flush=True)
if __name__=='__main__':main()
