import json,hashlib
from pathlib import Path
from PIL import Image,ImageOps
import numpy as np
R=Path(__file__).parent;P=R.parent
a=json.load(open(R/'test-source-qualification.json'));q={r['id']:r for r in a['rows']}
sources={}
def dh(p):
 im=np.array(ImageOps.grayscale(Image.open(p)).resize((9,8),Image.Resampling.BILINEAR));return (im[:,1:]>im[:,:-1]).flatten()
for d in [P/'source',P/'prospective'/'source',P.parent/'instance-study'/'source']:
 for p in d.glob('*/input.jpg'):sources[str(p)]=dh(p)
rows=[]
for r in json.load(open(R/'receipts.json')):
 if r['status']!='ok':continue
 src=R/'source'/r['id']/'input.jpg';h=dh(src);dist,key=min((int((h!=v).sum()),k) for k,v in sources.items())
 reason='exclude-person' if q[r['id']]['form']=='exclude-person' else 'near-prior-image' if dist<=5 else None
 rows.append(dict(id=r['id'],sourceSha=r['original_sha256'],form=q[r['id']]['form'],minDHashDistance=dist,excluded=reason))
# Freeze exact qualified ids BEFORE inference on test.
(Path(R/'frozen-test.json')).write_text(json.dumps({'method':'dHash distance <=5 excluded versus previously viewed OI photos; source-only visual qualification; no new model inference yet. Author and ID groups disjoint in acquisition selection.','rows':rows},indent=2))
print('test',len(rows),'excluded',[(x['id'],x['excluded']) for x in rows if x['excluded']])
