"""Evaluate frozen foreground-only classifier on actual previously acquired diagnostic crops.
Crop masks are PREDICTED by phase1 model; annotations only used for scoring.
"""
import argparse,base64,hashlib,importlib.util,json,time
from pathlib import Path
import numpy as np,torch
P=Path;sha=lambda p:hashlib.sha256(P(p).read_bytes()).hexdigest()
def mod(name):
 spec=importlib.util.spec_from_file_location(name,P(__file__).with_name(name+'.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
seg=mod('train-frontier');idm=mod('train-foreground-identity')
def main():
 p=argparse.ArgumentParser();p.add_argument('--identity',required=True);p.add_argument('--phase1',required=True);p.add_argument('--phase2',required=True);p.add_argument('--crop',required=True);p.add_argument('--fresh',required=True);p.add_argument('--pairs',required=True);p.add_argument('--out',required=True);a=p.parse_args();torch.set_num_threads(5);torch.set_num_interop_threads(1);m=[]
 for folder,cls in [(a.phase1,seg.EAIFrontier),(a.phase2,seg.EAIFrontier),(a.identity,idm.Identity)]:
  d=P(folder);j=json.loads((d/'training-contract.json').read_text());v=j.get('class_vocabulary',j.get('vocabulary'));assert sha(d/'best.pth')==json.loads((d/'best-epoch.json').read_text())['weight_sha256'] and len(json.loads((d/'history.json').read_text()))==j['epochs'];g=cls(len(v));g.load_state_dict(torch.load(d/'best.pth',map_location='cpu',weights_only=True));m.append(g.eval())
 rows=[]
 for source,f,field in [('Earlier crop diagnostic',a.crop,'rgba'),('Fresh oracle-centered crops',a.fresh,'b_rgba'),('Actual consecutive detector crop',a.pairs,'b_rgba')]:
  records=json.loads(P(f).read_text());
  for i in range(0,len(records),16):
   rr=records[i:i+16];im=np.stack([np.frombuffer(base64.b64decode(r[field]),np.uint8).reshape(160,160,4)[:,:,:3].copy() for r in rr]);x=(torch.from_numpy(im).permute(0,3,1,2).float()/255-seg.MEAN)/seg.STD
   with torch.inference_mode():z,e,c=m[0](x);_,_,c2=m[1](x);mask=z.argmax(1).numpy();identity=torch.from_numpy(np.stack([idm.foreground(p,q) for p,q in zip(im,mask)])).permute(0,3,1,2).float()/255;t=time.perf_counter();probs=m[2](identity).softmax(1).numpy();tm=(time.perf_counter()-t)*1000/len(rr);p1=c.softmax(1).numpy();p2=c2.softmax(1).numpy()
   for r,aa,bb,cc in zip(rr,p1,p2,probs):
    exp=seg.alias(r['class']);src=r.get('source') or source;row={'source':src,'class':exp,'scene':r.get('scene'),'a':r.get('a'),'b':r.get('b'),'identity_cpu_ms_per_crop':tm}
    for key,pr in [('phase1',aa),('phase2',bb),('foreground',cc)]:k=int(pr.argmax());row[key]=v[k];row[key+'_correct']=v[k]==exp;row[key+'_score']=float(pr[k])
    rows.append(row)
 summary={}
 for source in sorted({r['source'] for r in rows}):
  q=[r for r in rows if r['source']==source];summary[source]={'n':len(q),**{k:sum(r[k+'_correct'] for r in q) for k in ('phase1','phase2','foreground')}}
 P(a.out).write_text(json.dumps({'method':'Same raw current crops with predicted phase1 masks; standalone foreground head selected using source-only group-disjoint holdout; no camera labels used for training or selection. Known crop classification, not a whole-frame detector. Earlier evaluations are reused diagnostic tests.', 'source_sha256':{k:sha(f) for k,f in [('crop',a.crop),('fresh',a.fresh),('pairs',a.pairs)]},'summary':summary,'cases':rows},indent=2));print(summary)
if __name__=='__main__':main()
