"""Frozen before inference; never train on this capture group."""
import json, pathlib, hashlib, collections
import numpy as np
from PIL import Image,ImageOps
R=pathlib.Path(__file__).resolve().parent;P=R.parent

def dh(p):
 a=np.array(ImageOps.grayscale(Image.open(p)).resize((9,8),Image.Resampling.BILINEAR));return (a[:,1:]>a[:,:-1]).flatten()
prior=[]
for d in [P/'source',P/'prospective'/'source',P.parent/'instance-study'/'source',P/'instance-verifier'/'source',P/'instance-verifier'/'extra'/'source',P/'source-cohort'/'packeat-source']:
 for p in d.glob('*/input.jpg'):prior.append(dh(p))
seen=[];rows=[];counts=collections.Counter();
for r in json.load(open('kitchen-receipts.json')):
 if r['status']!='ok':continue
 id=r['photo_id'];p=R/'kitchen-source'/id/'input.jpg';h=dh(p);dist=min((int((h!=v).sum()) for v in prior),default=64);same=min((int((h!=v).sum()) for v in seen),default=64)
 # Contact sheets reviewed: no visible people; all source label boxes usable as boxes.
 ex='perceptual-near-prior-image' if dist<=5 else 'perceptual-near-current-image' if same<=5 else None
 rows.append(dict(id=id,sha256=r['sha256'],priorDistance=dist,withinDistance=same,excluded=ex))
 if not ex:seen.append(h);counts.update(a['kind'] for a in r['annotations'])
q={'method':'Source-only contact sheet review and grayscale 64-bit dHash distance <=5 excluded versus prior and earlier retained images. Same photographer/home/device/day = one whole capture group; no specimen independence asserted. Source boxes only. Test exclusively; never training.','priorCount':len(prior),'rows':rows,'qualifiedBoxes':dict(counts)}
(R/'kitchen-qualified.json').write_text(json.dumps(q,indent=2));print(json.dumps(q,indent=2))
