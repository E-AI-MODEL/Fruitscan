import json,base64,pathlib,numpy as np,torch
from PIL import Image
from train import EAIContour,CLASSES,ROOT,S,sha
from evaluate import eval_mask

def b64(a):return base64.b64encode(a.tobytes()).decode()
model=EAIContour(False);model.load_state_dict(torch.load(ROOT/'ownseg.pth',weights_only=True,map_location='cpu'));model.eval();torch.set_num_threads(4)
rs=[]
with torch.inference_mode():
 model(torch.zeros((1,3,S,S)))
 for rec in json.load(open(ROOT/'sequence-manifest.json')):
  if rec['status']!='ok':continue
  paths=[ROOT/'sequence'/rec['scene']/v['file'] for v in rec['source']];assert all(sha(p)==s['sha256'] for p,s in zip(paths,rec['source']));im=Image.open(paths[0]);ma=Image.open(paths[1]).convert('L');gt=np.asarray(ma.resize((S,S),Image.Resampling.NEAREST))>0;cls=CLASSES.index(rec['class']);ids,conf,dt=eval_mask(model,im);rs.append({**rec,'width':S,'height':S,'classId':cls,'ground_truth':b64(gt.astype(np.uint8)),'predictions':b64(ids.astype(np.uint8)),'confidence_f32le':b64(conf.astype('<f4')),'inference_ms':dt})
(ROOT/'sequence-predictions-private.json').write_text(json.dumps(rs,separators=(',',':')))
