"""Own no-new-weights region proposal experiment; fixed scale/threshold before diagnostics.
No external detector model or annotation box is used to propose candidates.
Known fresh test fixtures are diagnostics only; not a new independent validation split.
"""
import argparse,hashlib,importlib.util,json,math,time
from pathlib import Path
import numpy as np,torch,cv2
from PIL import Image
P=Path;sha=lambda b:hashlib.sha256(b).hexdigest();spec=importlib.util.spec_from_file_location('train',P(__file__).with_name('train-frontier.py'));tm=importlib.util.module_from_spec(spec);spec.loader.exec_module(tm)
N=160
cv2.setNumThreads(1)
def load(d):
 c=json.loads((d/'training-contract.json').read_text());m=tm.EAIFrontier(len(c['class_vocabulary']));b=(d/'best.pth').read_bytes();assert sha(b)==json.loads((d/'best-epoch.json').read_text())['weight_sha256'];m.load_state_dict(torch.load(d/'best.pth',map_location='cpu',weights_only=True));return m.eval(),c['class_vocabulary'],sha(b)
def iou(a,b):
 x,y,u,v=a;j,k,s,t=b;inter=max(0,min(u,s)-max(x,j))*max(0,min(v,t)-max(y,k));return inter/max(1,(u-x)*(v-y)+(s-j)*(t-k)-inter)
def crop(im,box):return np.array(im.crop(tuple(map(int,box))).resize((N,N),Image.Resampling.BILINEAR))
def inference(m,images):
 x=(torch.from_numpy(np.stack(images)).permute(0,3,1,2).float()/255-tm.MEAN)/tm.STD
 with torch.inference_mode():z,e,c=m(x);return z.softmax(1)[:,1].numpy(),c.softmax(1).numpy()
def proposals(im,m,mode):
 w,h=im.size;s=min(w,h);windows=[]
 for scale in ((.42,.66) if mode=="coarse" else (.26,.42,.66)):
  k=round(s*scale);xs=sorted(set(list(range(0,max(1,w-k),max(1,round(k*(.75 if mode=="coarse" else .50)))))+[w-k]));ys=sorted(set(list(range(0,max(1,h-k),max(1,round(k*(.75 if mode=="coarse" else .50)))))+[h-k]));windows.extend((x,y,x+k,y+k) for y in ys for x in xs)
 windows.append((0,0,w,h));cand=[]
 for begin in range(0,len(windows),24):
  batch=windows[begin:begin+24];probs,_=inference(m,[crop(im,b) for b in batch]);
  for b,p in zip(batch,probs):
   cc,labels,st,cent=cv2.connectedComponentsWithStats((p>.65).astype(np.uint8));
   for q in range(1,cc):
    xx,yy,ww,hh,area=st[q];cx,cy=cent[q];frac=area/(N*N)
    if not .035<=frac<=.80 or min(ww,hh)<16 or min(xx,yy,N-xx-ww,N-yy-hh)<2:continue
    mask=labels==q;conf=float(p[mask].mean());cx,cy=(cx-N/2)/N,(cy-N/2)/N;central=math.exp(-2*(cx*cx+cy*cy));bw,bh=b[2]-b[0],b[3]-b[1]
    box=[b[0]+xx*bw/N,b[1]+yy*bh/N,b[0]+(xx+ww)*bw/N,b[1]+(yy+hh)*bh/N]
    cand.append({'box':box,'mask_confidence':conf,'score':conf*central*min(1,area/2000)})
 cand.sort(key=lambda c:-c['score']);out=[]
 for c in cand:
  if all(iou(c['box'],p['box'])<.35 for p in out):out.append(c)
  if len(out)==12:break
 return out,len(windows)
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',required=True);p.add_argument('--phase1',required=True);p.add_argument('--phase2',required=True);p.add_argument('--out',required=True);p.add_argument('--mode',choices=['full','coarse'],default='full');p.add_argument('--identity');a=p.parse_args();d=P(a.root);torch.set_num_threads(5);torch.set_num_interop_threads(1);m1,v1,s1=load(P(a.phase1));m2,v2,s2=load(P(a.phase2));assert v1==v2;identity=None;identity_sha=None
 if a.identity:
  spec=importlib.util.spec_from_file_location('identity',P(__file__).with_name('train-foreground-identity.py'));idmod=importlib.util.module_from_spec(spec);spec.loader.exec_module(idmod);di=P(a.identity);ct=json.loads((di/'training-contract.json').read_text());assert ct['vocabulary']==v1 and len(json.loads((di/'history.json').read_text()))==ct['epochs'];identity_sha=sha((di/'best.pth').read_bytes());assert identity_sha==json.loads((di/'best-epoch.json').read_text())['weight_sha256'];identity=idmod.Identity(len(v1));identity.load_state_dict(torch.load(di/'best.pth',map_location='cpu',weights_only=True));identity.eval()
 records=json.loads((d/'source-receipt.json').read_text());rows=[]
 for r in records:
  if 'error' in r:continue
  q=d/r['files']['rgb']['name'];assert sha(q.read_bytes())==r['files']['rgb']['sha256'];im=Image.open(q).convert('RGB');start=time.perf_counter();cand,n=proposals(im,m1,a.mode);w,h=im.size
  if cand:
   def pad(c):
    x,y,u,v=c['box'];dx=(u-x)*.12;dy=(v-y)*.12;return (max(0,x-dx),max(0,y-dy),min(w,u+dx),min(h,v+dy))
   ims=[crop(im,pad(c)) for c in cand];mp,p1=inference(m1,ims);_,p2=inference(m2,ims)
   if identity is not None:
    ix=torch.from_numpy(np.stack([idmod.foreground(img,p>.5) for img,p in zip(ims,mp)])).permute(0,3,1,2).float()/255
    with torch.inference_mode(): ip=identity(ix).softmax(1).numpy()
   for i,c in enumerate(cand):
    probs=ip[i] if identity is not None else (p1[i]+p2[i])/2;label=int(probs.argmax());c['class']=v1[label];c['class_confidence']=float(probs[label]);c['rank_score']=c['score']*c['class_confidence']
   cand.sort(key=lambda c:-c['rank_score'])
  elapsed=(time.perf_counter()-start)*1000
  # Only now access ground truth separately from proposal/ranking.
  mp=d/r['files']['mask']['name'];assert sha(mp.read_bytes())==r['files']['mask']['sha256'];gt=Image.open(mp).getbbox();best=cand[0] if cand else None
  for c in cand:c['box_iou']=iou(c['box'],gt)
  found=[c for c in cand if c['box_iou']>=.5];correct=[c for c in found if c['class']==r['class']];top=bool(best and best['class']==r['class'] and best['box_iou']>=.5)
  rows.append({'scene':r['scene'],'frame':r['frame'],'class':r['class'],'windows':n,'proposals':len(cand),'top_class':best['class'] if best else None,'top_iou':best['box_iou'] if best else 0,'top_correct':top,'any_location':bool(found),'any_correct':bool(correct),'best_iou':max([c['box_iou'] for c in cand],default=0),'cpu_ms':elapsed});print(rows[-1],flush=True)
 summary={'n':len(rows),'top1_correct':sum(x['top_correct'] for x in rows),'top1_location':int(sum(x['top_iou']>=.5 for x in rows)),'any_location':sum(x['any_location'] for x in rows),'any_correct':sum(x['any_correct'] for x in rows),'median_cpu_ms':float(np.median([x['cpu_ms'] for x in rows]))};P(a.out).write_text(json.dumps({'method':'Phase1 mask proposals over fixed multiscale overlapping windows. Recenter and classify by '+('standalone foreground identity head' if identity is not None else 'average phase1/phase2 crop-class predictions')+' before ranking. No class or box annotation inputs; ground truth joins after inference. Offline CPU, not browser; fresh fixture now diagnostic.', 'mode':a.mode,'weights':[s1,s2],'separate_identity_weight_sha256':identity_sha,'source_receipt_sha256':sha((d/'source-receipt.json').read_bytes()),'summary':summary,'cases':rows},indent=2));print(summary,flush=True)
if __name__=='__main__':main()
