import os
"""Pre-evaluation exact and perceptual duplicate audit; not tuned against predictions."""
import pathlib,json,hashlib,collections
from PIL import Image,ImageOps
from scipy.fft import dctn
import numpy as np
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));S=pathlib.Path(os.environ.get('EAI_CONTOUR_SOURCE','/tmp/eai-ownseg'));P=pathlib.Path(os.environ.get('EAI_DETECTOR_SOURCE','/tmp/3dscan-automatic'))
def p_hash(p):
 im=ImageOps.exif_transpose(Image.open(p)).convert('L').resize((32,32),Image.Resampling.LANCZOS);a=dctn(np.asarray(im,dtype=float),norm='ortho')[:8,:8].reshape(-1);return a>np.median(a[1:])
def record(path,group,kind):return (path,group,kind,p_hash(path),hashlib.sha256(path.read_bytes()).hexdigest())
train=[]
for a in json.load(open(S/'train-manifest.json')):
 if a['status']=='ok':train.append(record(S/'train'/a['file'],'PEAR:'+a['instance'],'old-train'))
for a in json.load(open(P/'fruits-manifest.json')):
 if 'file'in a:train.append(record(P/'fruits360'/a['file'],'Fruits360:'+a['instance'],'old-train'))
for a in json.load(open(S/'openimages'/'validated.json')):
 if a['split']=='train':train.append(record(S/'openimages'/'selected'/a['image_id']/'image.jpg','Open Images:'+a['image_id'],'old-train'))
for a in json.load(open(R/'oi-receipts.json')):
 if a['split']=='extra-train' and a['status']=='ok':train.append(record(R/'oi'/a['image_id']/'image.jpg','Open Images:'+a['image_id'],'extra-train'))
prior=[]
for a in json.load(open(S/'holdout-manifest.json')):
 if a.get('status')=='ok':prior.append(record(S/'holdout'/a['file'],a['file'],'old-phone'))
fresh=[]
for a in json.load(open(R/'phone-annotations.json')):
 if a['points']:fresh.append(record(R/'phone'/a['file'],'phone-fresh:'+a['file'],'fresh-phone'))
for a in json.load(open(R/'oi-receipts.json')):
 if a['split']=='fresh-test' and a['status']=='ok':fresh.append(record(R/'oi'/a['image_id']/'image.jpg','oi-fresh:'+a['image_id'],'fresh-oi'))
suspects=[]
for p,g,k,h,sha in fresh:
 for q,gg,kk,hh,ss in train+prior:
  dist=int(np.sum(h!=hh));
  if sha==ss or dist<=4:suspects.append({'fresh':g,'prior_group':gg,'prior_kind':kk,'distance':dist,'exact':sha==ss})
# Exact or strong perceptual duplicates are excluded from new score, retained in receipts;
# similar scenes (same source series) are separately reported instead of pretending i.i.d.
fresh_pairs=[]
for i,(p,g,k,h,sha) in enumerate(fresh):
 for q,gg,kk,hh,ss in fresh[i+1:]:
  dist=int(np.sum(h!=hh));
  if sha==ss or dist<=4:fresh_pairs.append({'a':g,'b':gg,'distance':dist,'exact':sha==ss})
out={'training_source_images':len(train),'prior_phone_images':len(prior),'fresh_source_images':len(fresh),'near_duplicate_threshold':4,'cross_suspects':suspects,'within_fresh_pairs':fresh_pairs,'excluded_fresh_groups':sorted({x['fresh'] for x in suspects})}
(R/'overlap-audit.json').write_text(json.dumps(out,indent=2));print(out)
