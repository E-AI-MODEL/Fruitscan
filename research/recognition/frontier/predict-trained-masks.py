"""Private intermediate predictions for exactly the selected trained checkpoint.
Do not commit output masks or pixels. The deterministic JS geometry is scored separately.
"""
import argparse,base64,hashlib,importlib.util,json,pathlib,time,numpy as np,torch
P=pathlib.Path;N=160
sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest()
mod=P(__file__).with_name('train-frontier.py');spec=importlib.util.spec_from_file_location('train',mod);train=importlib.util.module_from_spec(spec);spec.loader.exec_module(train)
def rgb(s):return np.frombuffer(base64.b64decode(s),np.uint8).reshape(N,N,4)[:,:,:3].copy()
def run():
 ap=argparse.ArgumentParser();ap.add_argument('--trained',required=True);ap.add_argument('--fixture',required=True);ap.add_argument('--output',required=True);a=ap.parse_args();d=P(a.trained);contract=json.loads((d/'training-contract.json').read_text());best=json.loads((d/'best-epoch.json').read_text());assert len(json.loads((d/'history.json').read_text()))==contract['epochs'] and sha(d/'best.pth')==best['weight_sha256'];torch.set_num_threads(4);torch.set_num_interop_threads(1);m=train.EAIFrontier(len(contract['class_vocabulary']));m.load_state_dict(torch.load(d/'best.pth',map_location='cpu',weights_only=True));m.eval();rows=json.loads(P(a.fixture).read_text());cases=[]
 with torch.inference_mode():
  for i in range(0,len(rows),8):
   q=rows[i:i+8];x=np.stack([rgb(r[k]) for r in q for k in ('a_rgba','b_rgba')]);t=time.perf_counter();z,e,c=m((torch.from_numpy(x).permute(0,3,1,2).float()/255-train.MEAN)/train.STD);dt=(time.perf_counter()-t)*1000/len(x);pred=z.argmax(1).numpy().astype(np.uint8)
   for j,r in enumerate(q):cases.append({'scene':r['scene'],'class':r['class'],'a':r['a'],'b':r['b'],'test_kind':r.get('test_kind','positive'),'prior_mask':base64.b64encode(pred[2*j].tobytes()).decode(),'current_mask':base64.b64encode(pred[2*j+1].tobytes()).decode(),'ms_batch_crop':dt})
 result={'fixture_sha256':sha(a.fixture),'weight_sha256':best['weight_sha256'],'cases':cases};P(a.output).write_text(json.dumps(result,separators=(',',':')));print('private predictions',len(cases),result['fixture_sha256'],flush=True)
if __name__=='__main__':run()
