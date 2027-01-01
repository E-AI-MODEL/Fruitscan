"""Reproduce the existing source-shift identity panel on two crop margins.
The prior source receipts and exact reviewed boxes are inputs; no photos are
distributed here. Source: Sultana, Jahan, Uddin 2022, CC BY 4.0.
"""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
p=json.load(open(root/'identity-panel.json'));r=[];b=[];sha=lambda x:hashlib.sha256(x).hexdigest()
for t in p['items']:
 n=int(t['id'].split(':')[1]);f=root/t['scope']/f'{n:04}.jpg';assert sha(f.read_bytes())==t['raw_sha256'];im=Image.open(f).convert('RGBA')
 x,y,z,d=t['body_box'];w=z-x;h=d-y
 for pad in [0,.08]:
  box=[max(0,x-pad*w),max(0,y-pad*h),min(im.width,z+pad*w),min(im.height,d+pad*h)]
  q=im.resize((64,64),Image.Resampling.BOX,box=tuple(box)).tobytes();b.append(q);r.append({'id':t['id'],'kind':t['cls'],'padding':pad,'raw_sha256':t['raw_sha256'],'box':box,'crop_sha256':sha(q)})
(out/'panel.rgba').write_bytes(b''.join(b));(out/'panel.json').write_text(json.dumps({'scope':'prior source-shift laboratory photo crop panel, not used to develop this threshold; single source group, two repeated crops of each photo, not camera/hand or independent model evaluation','license':p['license'],'source_revision':p['source_revision'],'rows':r},indent=2))
