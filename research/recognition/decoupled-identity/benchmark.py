"""Frozen broad recognition experiment: D-FINE box proposals + CLIP label evidence.
The oracle crop test is diagnostic only; full-frame proposals never use annotations.
"""
import collections,hashlib,json,pathlib,time,statistics,os
from PIL import Image,ImageOps
import numpy as np,onnxruntime as ort
from tokenizers import Tokenizer
R=pathlib.Path('.');P=pathlib.Path(os.environ.get('EAI_SOURCE_ROOT','./sources')).resolve();S=pathlib.Path(os.environ.get('EAI_RESEARCH_ROOT','./work')).resolve();
TARGET={'apple':'a fresh apple fruit','banana':'a banana fruit','orange':'an orange citrus fruit','pear':'a pear fruit','lemon':'a lemon citrus fruit','avocado':'an avocado fruit','carrot':'a carrot vegetable','longpepper':'a sweet or chili pepper vegetable','pumpkin':'a pumpkin or butternut squash'}
OTHER={'potato':'a potato vegetable','tomato':'a tomato fruit','cucumber':'a cucumber vegetable','cabbage':'a leafy cabbage','cauliflower':'a cauliflower','watermelon':'a watermelon','pomegranate':'a pomegranate','zucchini':'a zucchini vegetable','otherproduce':'another fruit or vegetable of a different kind','table':'a table or desk','background':'an empty background or wall','person':'a person or hand','device':'a computer, monitor or electronic device','container':'a plastic box, basket or container','furniture':'indoor furniture and household objects','bottle':'a bottle or fire extinguisher','ball':'a sports ball or toy','packaged':'packaged food with a label','prepared':'a prepared meal on a plate'}
MIN_SCORE=.25;MIN_MARGIN=.02;MAX_PROPOSALS=12;MIN_OBJECTNESS=.25
labels=json.load(open('dfine-config.json'))['id2label'];dmap={'Apple':'apple','Orange/Tangerine':'orange','Banana':'banana','Pumpkin':'pumpkin','Lemon':'lemon','Carrot':'carrot','Pepper':'longpepper','Pear':'pear','Avocado':'avocado'}
opts=ort.SessionOptions();opts.intra_op_num_threads=3;opts.inter_op_num_threads=1
vision=ort.InferenceSession(str(R/'vision_model_quantized.onnx'),sess_options=opts,providers=['CPUExecutionProvider']);text=ort.InferenceSession(str(R/'text_model_quantized.onnx'),sess_options=opts,providers=['CPUExecutionProvider']);det=ort.InferenceSession(str(P/'model.onnx'),sess_options=opts,providers=['CPUExecutionProvider']);tok=Tokenizer.from_file(str(R/'tokenizer.json'));tok.enable_padding(length=77,pad_id=49407,pad_token='<|endoftext|>');tok.enable_truncation(max_length=77)
classes=list(TARGET)+list(OTHER);phrases=[p for name in classes for p in (f'a close-up photograph of {dict(TARGET,**OTHER)[name]}.',f'a real photo of {dict(TARGET,**OTHER)[name]}.')];ids=np.array([v.ids for v in tok.encode_batch(phrases)],dtype=np.int64);assert ids.shape==(len(phrases),77);assert np.all(ids[:,0]==49406)
def norm(a):return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-8)
e=norm(text.run(None,{'input_ids':ids})[0]);te=norm(e.reshape(len(classes),2,-1).mean(1));pre=json.load(open(R/'preprocessor_config.json'));mean=np.asarray(pre['image_mean'],np.float32);std=np.asarray(pre['image_std'],np.float32)
def prep(im):
 im=ImageOps.contain(im.convert('RGB'),(224,224),Image.Resampling.BICUBIC);p=Image.new('RGB',(224,224),(123,117,104));p.paste(im,((224-im.width)//2,(224-im.height)//2));a=(np.asarray(p,np.float32)/255-mean)/std;return a.transpose(2,0,1)
def classify(images):
 if not images:return [],0
 t=time.perf_counter();v=[]
 for i in range(0,len(images),4):v.append(vision.run(None,{'pixel_values':np.stack([prep(x) for x in images[i:i+4]])})[0]);dt=time.perf_counter()-t
 logits=norm(np.concatenate(v))@te.T;out=[]
 for row in logits:
  rr=np.argsort(row)[::-1];best,ss=classes[int(rr[0])],float(row[rr[0]]);margin=ss-float(row[rr[1]]);out.append({'label':best,'cosine':ss,'margin':margin,'accepted':best in TARGET and ss>=MIN_SCORE and margin>=MIN_MARGIN,'top3':[(classes[int(x)],float(row[x])) for x in rr[:3]]})
 return out,dt*1000

def iou(a,b):
 inter=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return inter/max(1,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-inter)
def proposal(im):
 w,h=im.size;x=np.asarray(im.resize((640,640),Image.Resampling.BILINEAR),np.float32).transpose(2,0,1)[None]/255;t=time.perf_counter();l,b=det.run(None,{'pixel_values':x});dt=time.perf_counter()-t;l,b=l[0],b[0];ii=np.argmax(l,axis=1);ss=1/(1+np.exp(-np.max(l,axis=1)));rank=np.argsort(ss)[::-1];out=[]
 for i in rank:
  if ss[i]<MIN_OBJECTNESS:break
  cx,cy,bw,bh=b[i];bb=[max(0,float((cx-bw/2)*w)),max(0,float((cy-bh/2)*h)),min(w,float((cx+bw/2)*w)),min(h,float((cy+bh/2)*h))];area=(bb[2]-bb[0])*(bb[3]-bb[1])/(w*h)
  if not .003<=area<=.80 or any(iou(bb,v['bbox'])>.6 for v in out):continue
  out.append({'original_label':labels[str(ii[i])],'detector_score':float(ss[i]),'bbox':bb})
  if len(out)==MAX_PROPOSALS:break
 return out,dt*1000

def crop(im,bb,pad=.08):
 w,h=im.size;x0,y0,x1,y1=bb;dx=(x1-x0)*pad;dy=(y1-y0)*pad;return im.crop((max(0,int(x0-dx)),max(0,int(y0-dy)),min(w,int(x1+dx+.5)),min(h,int(y1+dy+.5))))
def eval_image(im):
 boxes,t=proposal(im);p,ct=classify([crop(im,x['bbox']) for x in boxes]);return [dict(x,**q) for x,q in zip(boxes,p)],t,ct

if __name__=='__main__':
 report={'threshold_cosine':MIN_SCORE,'threshold_margin':MIN_MARGIN,'minimum_objectness':MIN_OBJECTNESS,'max_proposals':MAX_PROPOSALS,'prompt_classes':dict(TARGET,**OTHER),'clip_receipt':json.load(open('receipt.json')),'dfine_sha256':hashlib.sha256((P/'model.onnx').read_bytes()).hexdigest(),'pear':[],'market':[]}
 for pair in json.load(open(S/'pear-holdout-manifest.json')):
  scene=pair['scene'];p=P/'test'/scene/pair['records'][0]['file'];im=Image.open(p).convert('RGB');proposals,dms,cms=eval_image(im)
  # Ground truth is loaded only after full image detection and label inference.
  g=Image.open(P/'test'/scene/pair['records'][1]['file']).convert('L');gt=g.getbbox();oracle,oms=classify([crop(im,gt)]);oracle=oracle[0];out={'scene':scene,'expected':pair['category'],'gt_box':gt,'oracle_diagnostic':oracle,'detector_ms':dms,'clip_batch_ms':cms,'oracle_ms':oms,'proposals':[dict(q,iou=iou(q['bbox'],gt)) for q in proposals]};report['pear'].append(out);print(scene,pair['category'],'oracle',oracle['label'],round(oracle['cosine'],2),oracle['accepted'],'accepted',[(q['label'],round(q['cosine'],2),round(q['iou'],2)) for q in out['proposals'] if q['accepted']],flush=True)
 # Existing market annotations were frozen before any own model experiment. This is diagnostic reused data, not a fresh validation set.
 for name,points in json.load(open(S/'holdout-annotations.json'))['images'].items():
  im=ImageOps.exif_transpose(Image.open(S/'holdout'/name)).convert('RGB');boxes,dms,cms=eval_image(im);w,h=im.size;pr=[]
  for x,y,expected in points:
   opts=[q for q in boxes if q['accepted'] and q['bbox'][0]<=x*w<=q['bbox'][2] and q['bbox'][1]<=y*h<=q['bbox'][3]];best=max(opts,key=lambda q:q['cosine'],default=None);pr.append({'target':expected,'predicted':best['label'] if best else None,'correct':bool(best and best['label']==expected),'accepted':bool(best)})
  report['market'].append({'file':name,'detector_ms':dms,'clip_batch_ms':cms,'proposals':boxes,'points':pr});print(name,'correct',sum(q['correct'] for q in pr),'wrong',sum(q['accepted'] and not q['correct'] for q in pr),'points',len(pr),flush=True)
 pear=report['pear'];pp=[q for scene in pear for q in scene['proposals'] if q['accepted']];oracle=[r['oracle_diagnostic'] for r in pear];market=[q for scene in report['market'] for q in scene['points']];support=[x for x in market if x['target'] in TARGET];summary={'pear_images':len(pear),'oracle_raw_correct':sum(o['label']==r['expected'] for o,r in zip(oracle,pear)),'oracle_correct_accepted':sum(o['label']==r['expected'] and o['accepted'] for o,r in zip(oracle,pear)),'proposal_coverage_iou05':sum(any(q['iou']>=.5 for q in r['proposals']) for r in pear),'raw_dfine_correct_iou05':sum(any(q['iou']>=.5 and dmap.get(q['original_label'])==r['expected'] and q['detector_score']>=.5 for q in r['proposals']) for r in pear),'new_correct_accepted_iou05':sum(any(q['iou']>=.5 and q['label']==r['expected'] and q['accepted'] for q in r['proposals']) for r in pear),'new_total_accepted_boxes':len(pp),'new_false_accepted_boxes':sum(q['accepted'] and not(q['iou']>=.5 and q['label']==r['expected']) for r in pear for q in r['proposals']),'market_supported_points':len(support),'market_correct_accepted':sum(x['correct'] for x in support),'market_wrong_accepted':sum(q['accepted'] and not q['correct'] for q in market),'market_total_accepted':sum(q['accepted'] for q in market),'median_detector_ms':statistics.median(r['detector_ms'] for r in pear),'median_classifier_batch_ms':statistics.median(r['clip_batch_ms'] for r in pear)};report['summary']=summary;(R/'benchmark-results.json').write_text(json.dumps(report,indent=2));print(json.dumps(summary,indent=2),flush=True)
