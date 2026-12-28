"""Frozen independent source evaluation for two own proposals. No test tuning."""
import train as b, train_votes as v
import torch, numpy as np, pathlib,json,time,statistics,collections,hashlib
from PIL import Image,ImageOps
R=b.R;V=b.V;S=b.S;G=b.GRID;torch.set_num_threads(5)
TARGET={'apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin'}
def get_frames():
 out=[]
 for subset,root,ann in [('previous',V/'phone',V/'phone-annotations.json'),('fresh',R/'phone',R/'phone-annotations.json')]:
  for a in json.load(open(ann)):
   if not a['points'] or a.get('excluded'):continue
   p=root/a['file'];assert b.sha(p)==a['sha256'];out.append({'scene':subset+':'+a['file'],'path':str(p),'targets':a['points'],'dataset':subset,'width':a['width'],'height':a['height']})
 for a in json.load(open(V/'oi-receipts.json')):
  if a['split']!='fresh-test' or a['status']!='ok':continue
  q=V/'oi'/a['image_id'];im=ImageOps.exif_transpose(Image.open(q/'image.jpg'));W,H=im.size;assert b.sha(q/'image.jpg')==a['image_sha256'];targets=[]
  for k in a['annotations']:
   m=q/k['MaskPath'];assert b.sha(m)==k['sha256'];bb=Image.open(m).convert('L').resize((W,H),Image.Resampling.NEAREST).getbbox();targets.append({'id':k['MaskPath'],'label':k['class_name'],'bbox':list(bb)})
  out.append({'scene':'oi:'+a['image_id'],'path':str(q/'image.jpg'),'targets':targets,'dataset':'oi','width':W,'height':H})
 return out

def score(rows):
 stats=collections.defaultdict(collections.Counter)
 for r in rows:
  st=stats[r['dataset']];ts=r['targets'];ps=r['proposals'];pairs=[];st['images']+=1;st['proposals']+=len(ps)
  for i,t in enumerate(ts):
   if t['label'] in TARGET:st['supported']+=1
   else:st['negative']+=1
   for j,p in enumerate(ps):
    box=p['bbox'];a,c,w,h=box
    if 'bbox' in t:
     v0=b.iou(t['bbox'],box)
     if v0>=.5:pairs.append((-v0,i,j))
    else:
     x,y=t['u']*r['width'],t['v']*r['height'];
     if a<=x<=w and c<=y<=h:pairs.append((((x-(a+w)/2)/max(1,w-a))**2+((y-(c+h)/2)/max(1,h-c))**2,i,j))
  used=set();done=set()
  for _,i,j in sorted(pairs):
   if i in used or j in done:continue
   used.add(i);done.add(j);st['supported_matched' if ts[i]['label'] in TARGET else 'negative_matched']+=1
  st['unknown_proposals']+=len(ps)-len(done)
  if r['dataset']=='oi':
   for i,t in enumerate(ts):
    if t['label'] in TARGET and (t['bbox'][2]-t['bbox'][0])*(t['bbox'][3]-t['bbox'][1])<.025*r['width']*r['height']:st['small_supported']+=1;st['small_matched']+=int(i in used)
 return {k:dict(v,median_inference_ms=statistics.median(r['inference_ms'] for r in rows if r['dataset']==k),median_decode_ms=statistics.median(r['decode_ms'] for r in rows if r['dataset']==k)) for k,v in stats.items()}

def main():
 frames=get_frames();report={};parity=[]
 for variant,C,decode,weight,config in [('center',b.CenterNet,b.proposals,'center.pth','validation-selected.json'),('votes',v.VoteNet,v.proposals,'votes.pth','votes-validation-selected.json')]:
  model=C();model.load_state_dict(torch.load(R/weight,weights_only=True,map_location='cpu'));model.eval();gate=json.load(open(R/config))['selected'];cut,cap=gate['cut'],gate['cap'];rows=[];model(torch.zeros(1,3,256,256));
  for r in frames:
   im=ImageOps.exif_transpose(Image.open(r['path'])).convert('RGB').resize((256,256),Image.Resampling.BILINEAR);inp=torch.from_numpy(np.asarray(im).copy().transpose(2,0,1)).float()[None]/255
   t=time.perf_counter();
   with torch.no_grad():z=model(inp).numpy()[0]
   ms=(time.perf_counter()-t)*1000;t=time.perf_counter();ps=decode(z,cut,cap);ds=(time.perf_counter()-t)*1000
   scaled=[dict(p,bbox=[x/G*(r['width'] if i%2==0 else r['height']) for i,x in enumerate(p['bbox'])]) for p in ps];rows.append(dict(r,proposals=scaled,inference_ms=ms,decode_ms=ds))
   if len(parity)<4 and variant=='votes':parity.append({'scene':r['scene'],'input':inp.numpy().flatten().tolist(),'output':z.flatten().tolist(),'boxes':ps})
  report[variant]={'selected_gate':gate,'score':score(rows),'rows':rows};print(variant,report[variant]['score'],flush=True)
  # Export exact local private weights. No model distribution.
  torch.onnx.export(model,torch.zeros(1,3,256,256),R/f'{variant}.onnx',opset_version=17,input_names=['rgb'],output_names=['predictions'],dynamo=False)
 (R/'own-evaluation.json').write_text(json.dumps(report,indent=2));(R/'own-summary.json').write_text(json.dumps({k:{'selected_gate':r['selected_gate'],'score':r['score']} for k,r in report.items()},indent=2));(R/'votes-parity-private.json').write_text(json.dumps(parity));print('models SHA',b.sha(R/'center.onnx'),b.sha(R/'votes.onnx'),flush=True)
if __name__=='__main__':main()
