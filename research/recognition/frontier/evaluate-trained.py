"""Evaluate the selected source-holdout checkpoint once; no test-time tuning."""
import argparse,base64,hashlib,importlib.util,json,pathlib,time
import numpy as np
import torch
P=pathlib.Path;N=160
sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest()
mod=P(__file__).with_name('train-frontier.py');spec=importlib.util.spec_from_file_location('eai_frontier_train',mod);train=importlib.util.module_from_spec(spec);spec.loader.exec_module(train)
def rgb(s):return np.frombuffer(base64.b64decode(s),np.uint8).reshape(N,N,4)[:,:,:3].copy()
def gt(s):return np.frombuffer(base64.b64decode(s),np.uint8).reshape(N,N)>0
def iou(a,b):return float((a&b).sum())/max(1,int((a|b).sum()))
def eval_rows(model,rows,kind,vocab,batch=10):
 cases=[]
 with torch.inference_mode():
  for i in range(0,len(rows),batch):
   chunk=rows[i:i+batch];x=np.stack([rgb(r['rgba'] if kind=='crop' else r['b_rgba']) for r in chunk]);t=time.perf_counter();z,e,c=model((torch.from_numpy(x).permute(0,3,1,2).float()/255-train.MEAN)/train.STD);dt=(time.perf_counter()-t)*1000/len(chunk);pred=z.argmax(1).numpy()>0;probs=c.softmax(1).numpy()
   for r,p,pr in zip(chunk,pred,probs):
    g=gt(r['ground_truth'] if kind=='crop' else r['current_gt']);k=int(pr.argmax());label=vocab[k];expected=train.alias(r['class']);record={'source':r['source'] if kind=='crop' else 'PEAR actual consecutive detector crops','class':expected,'instance':r.get('instance'),'scene':r.get('scene'),'a':r.get('a'),'b':r.get('b'),'iou':iou(p,g),'ms_per_crop_batch':dt,'class_prediction':label,'class_probability':float(pr[k]),'class_correct':label==expected,'mask_pixels':int(p.sum()),'prior_private_iou':r.get('roi_iou')};cases.append(record)
 return cases

def main():
 a=argparse.ArgumentParser();a.add_argument('--trained',required=True);a.add_argument('--crop',required=True);a.add_argument('--pairs',required=True);a.add_argument('--output',required=True);p=a.parse_args();d=P(p.trained);contract=json.loads((d/'training-contract.json').read_text());best=json.loads((d/'best-epoch.json').read_text());hist=json.loads((d/'history.json').read_text());assert len(hist)==contract['epochs'] and sha(d/'best.pth')==best['weight_sha256'];vocab=contract['class_vocabulary'];torch.set_num_threads(4);torch.set_num_interop_threads(1);m=train.EAIFrontier(len(vocab));m.load_state_dict(torch.load(d/'best.pth',map_location='cpu',weights_only=True));m.eval();a=json.loads(P(p.crop).read_text());b=json.loads(P(p.pairs).read_text());assert len(a)==78 and len(b)==20
 with torch.inference_mode():m(torch.zeros(1,3,N,N))
 rows=eval_rows(m,a,'crop',vocab)+eval_rows(m,b,'pairs',vocab);summary={}
 for source in sorted({r['source'] for r in rows}):
  v=[r for r in rows if r['source']==source];q={'n':len(v),'iou':float(np.mean([r['iou'] for r in v])),'matched05':sum(r['iou']>=.5 for r in v),'class_accuracy':float(np.mean([r['class_correct'] for r in v])),'mean_batch_ms_per_crop':float(np.mean([r['ms_per_crop_batch'] for r in v]))};
  if v[0]['prior_private_iou'] is not None:q['prior_private_iou']=float(np.mean([r['prior_private_iou'] for r in v]));
  summary[source]=q
 result={'training_complete':True,'best_epoch':best,'training_contract':contract,'input_sha256':{'crop':sha(p.crop),'pairs':sha(p.pairs)},'source_role':'Earlier diagnostic crops and known-class real detector pairs. The model was selected by disjoint source pseudo-mask holdout, not these diagnostics. Crop-class accuracy is not whole-frame product detection. No live claim.','summary':summary,'cases':rows};P(p.output).write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(summary,indent=2))
if __name__=='__main__':main()
