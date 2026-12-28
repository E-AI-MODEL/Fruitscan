import json,time,sys,pathlib,numpy as np,onnxruntime as ort
from PIL import Image
R=pathlib.Path(__import__('os').environ.get('FRUITSCAN_RESEARCH_DIR','/tmp/3dscan-automatic'));labels=json.load(open(R/'dfine-config.json'))['id2label'];s=ort.SessionOptions();s.intra_op_num_threads=2
classes={'Apple':'apple','Orange/Tangerine':'orange','Banana':'banana','Pumpkin':'pumpkin','Lemon':'lemon','Carrot':'carrot','Pepper':'longpepper','Pear':'pear','Avocado':'avocado'}
meta=json.loads((R/'pear-manifest.json').read_text());sc={r['scene']:r for r in meta['scenes']};out=[]
paths=sorted(R.glob('test/*/rgb_frame_00000.png'));paths += list((pathlib.Path(__file__).resolve().parents[2]/'tests/fixtures/isolated-fruits').glob('*.jpg'))
for model in ['model.onnx','model-fp32.onnx']:
 m=ort.InferenceSession(str(R/model),sess_options=s,providers=['CPUExecutionProvider']);
 for p in paths:
  im=Image.open(p).convert('RGB');w,h=im.size;truth=None;mask=p.parent/'masks_frame_00000.png'
  if mask.exists():
   a=np.array(Image.open(mask));a=a[:,:,0] if a.ndim==3 else a;ys,xs=np.where(a>0);truth=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]
  cat=sc.get(p.parent.name,{}).get('category',p.stem);candidates=[];total=0
  for scale in [1,.62]:
   cw,ch=round(w*scale),round(h*scale);cx,cy=(w-cw)//2,(h-ch)//2;x=np.asarray(im.crop((cx,cy,cx+cw,cy+ch)).resize((640,640),Image.Resampling.BILINEAR),np.float32).transpose(2,0,1)[None]/255;t=time.perf_counter();l,b=m.run(None,{'pixel_values':x});total+=time.perf_counter()-t;l=l[0];b=b[0];ii=np.argmax(l,axis=1);ss=1/(1+np.exp(-np.max(l,axis=1)));rank=np.argsort(ss)[::-1];
   for i in rank:
    lab=labels[str(ii[i])];
    if lab not in classes or ss[i]<.15:continue
    bx,by,bw,bh=b[i];bb=[float(cx+(bx-bw/2)*cw),float(cy+(by-bh/2)*ch),float(cx+(bx+bw/2)*cw),float(cy+(by+bh/2)*ch)];q={'label':classes[lab],'score':float(ss[i]),'bbox':bb,'scale':scale}
    if truth:
     inter=max(0,min(bb[2],truth[2])-max(bb[0],truth[0]))*max(0,min(bb[3],truth[3])-max(bb[1],truth[1]));q['iou']=inter/((bb[2]-bb[0])*(bb[3]-bb[1])+(truth[2]-truth[0])*(truth[3]-truth[1])-inter)
    candidates.append(q)
  candidates.sort(key=lambda q:-q['score']);print(model,p.parent.name,cat,round(total,2),[(q['label'],round(q['score'],2),round(q.get('iou',0),2)) for q in candidates[:3]],flush=True);out.append({'model':model,'scene':p.parent.name,'expected':cat,'runtime':total,'candidates':candidates[:5]})
(R/'compare.json').write_text(json.dumps(out,indent=2))
