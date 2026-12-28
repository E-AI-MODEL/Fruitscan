"""Actual full-frame proposal training inputs from the pre-existing identity training source universe.
No old diagnostic or fresh-test image is included. Matching labels are applied only after inference.
"""
import train as b,train_votes as v,torch,numpy as np,json,pathlib,hashlib,time
from PIL import Image,ImageOps
R=b.R;V=b.V;S=b.S;WORK=pathlib.Path('/tmp/eai-light-cache/proposal-train');WORK.mkdir(parents=True,exist_ok=True);(WORK/'rgb').mkdir(exist_ok=True);frames=[];torch.set_num_threads(5);model=v.VoteNet();model.load_state_dict(torch.load(R/'votes.pth',weights_only=True,map_location='cpu'));model.eval();gate=json.load(open(R/'votes-validation-selected.json'))['selected']
def add(path,group,scene,masks):
 im=ImageOps.exif_transpose(Image.open(path)).convert('RGB');W,H=im.size;targets=[]
 for l,p in masks:
  m=Image.open(p).convert('L').resize((W,H),Image.Resampling.NEAREST);bb=m.getbbox();
  if bb:targets.append({'label':l,'bbox':list(bb),'mask_sha256':b.sha(p)})
 id=f'train-{len(frames):04d}';(WORK/'rgb'/(id+'.rgb')).write_bytes(im.resize((480,480),Image.Resampling.BILINEAR).tobytes());x=torch.from_numpy(np.asarray(im.resize((256,256),Image.Resampling.BILINEAR)).copy().transpose(2,0,1)).float()[None]/255
 with torch.no_grad():z=model(x).numpy()[0]
 pp=v.proposals(z,gate['cut'],gate['cap']);votes=[dict(p,bbox=[n/b.GRID*(W if i%2==0 else H) for i,n in enumerate(p['bbox'])]) for p in pp];frames.append({'id':id,'scene':scene,'group':group,'path':str(path),'image_sha256':b.sha(path),'width':W,'height':H,'targets':targets,'votes':votes});
for r in json.load(open(S/'train-manifest.json')):
 if r['status']=='ok':add(S/'train'/r['file'],'PEAR:'+r['instance'],'PEAR:'+r['file'],[(r['category'],S/'train'/r['mask'])])
for source,manifest,root,split in [('OI',S/'openimages'/'validated.json',S/'openimages'/'selected','train'),('OI-extra',V/'oi-receipts.json',V/'oi','extra-train')]:
 for r in json.load(open(manifest)):
  if r['split']!=split or r.get('status')!='ok':continue
  q=root/r['image_id'];assert b.sha(q/'image.jpg')==r['image_sha256'];ms=[]
  for a in r['annotations']:
   m=q/a['MaskPath'];assert b.sha(m)==a['sha256'];ms.append((a['class_name'],m))
  add(q/'image.jpg','Open Images:'+r['image_id'],source+':'+r['image_id'],ms)
# The current frame corpus is asserted against the exact earlier split source hash list.
old=json.load(open(R/'train-receipt.json'))['records'];assert len(frames)==len(old)==235 and {r['image_sha256'] for r in frames}=={r['sha256'] for r in old};(WORK/'frames.json').write_text(json.dumps(frames,indent=2));print('actual training-source frames',len(frames))
