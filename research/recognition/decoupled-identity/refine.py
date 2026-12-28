"""Frozen accepted proposals -> learned class-independent contour. No source truth used before refinement."""
import json,pathlib,base64,hashlib,time,os
from PIL import Image,ImageOps
import numpy as np,onnxruntime as ort
R=pathlib.Path('.');P=pathlib.Path(os.environ.get('EAI_SOURCE_ROOT','./sources')).resolve();S=pathlib.Path(os.environ.get('EAI_RESEARCH_ROOT','./work')).resolve();model=S/'browser'/'roi.onnx';assert hashlib.sha256(model.read_bytes()).hexdigest()=='f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72';opts=ort.SessionOptions();opts.intra_op_num_threads=3;session=ort.InferenceSession(str(model),sess_options=opts,providers=['CPUExecutionProvider']);r=json.load(open('calibrated-results.json'));out=[]
def run(im,proposals):
 w,h=im.size;rows=[]
 for q in proposals:
  if not q['accepted']:continue
  x0,y0,x1,y1=q['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;box=[max(0,int(x0-dx)),max(0,int(y0-dy)),min(w,int(x1+dx+.5)),min(h,int(y1+dy+.5))];crop=im.crop(box).resize((160,160),Image.Resampling.BILINEAR);a=np.asarray(crop,dtype=np.float32)/255;a=(a-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32);x=a.transpose(2,0,1)[None].copy();t=time.perf_counter();z=session.run(None,{'rgb':x})[0][0];dt=(time.perf_counter()-t)*1000;binary=(z[1]>=z[0]).astype(np.uint8);rows.append({'label':q['label'],'score':q['score'],'detector_score':q['detector_score'],'initial_bbox':q['bbox'],'crop_box':box,'mask_b64':base64.b64encode(binary.tobytes()).decode(),'inference_ms':dt})
 return rows
for r0 in r['pear']:
 scene=r0['scene'];im=Image.open(P/'test'/scene/'rgb_frame_00000.png').convert('RGB');out.append({'dataset':'PEAR','scene':scene,'expected':r0['expected'],'size':im.size,'proposals':run(im,r0['proposals'])})
for r0 in r['market']:
 im=ImageOps.exif_transpose(Image.open(S/'holdout'/r0['file'])).convert('RGB');out.append({'dataset':'market','scene':r0['file'],'size':im.size,'proposals':run(im,r0['proposals'])})
(R/'refine-private.json').write_text(json.dumps(out,separators=(',',':')));print('refined crops',sum(len(r['proposals']) for r in out))
