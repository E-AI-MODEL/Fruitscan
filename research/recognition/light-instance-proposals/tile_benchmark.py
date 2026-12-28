"""Frozen frame partition strategies; all tiles are deterministic current-frame transforms."""
import json,pathlib,hashlib
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');A=json.load(open(V/'phone-annotations.json'));B=json.load(open(R/'phone-annotations.json'));E=set(json.load(open(R/'phone-overlap-audit.json'))['excluded']);rows=[];(R/'tile-rgb').mkdir(exist_ok=True)
for split,ann,root in [('previous',A,V/'phone'),('fresh',B,R/'phone')]:
 for a in ann:
  if not a['points'] or a.get('excluded') or split=='fresh' and a['file'] in E:continue
  q=root/a['file'];assert hashlib.sha256(q.read_bytes()).hexdigest()==a['sha256'];im=ImageOps.exif_transpose(Image.open(q)).convert('RGB');W,H=im.size
  scene=split+':'+a['file']
  # Three fixed layouts, all compared separately. Same-frame geometry is never inferred from labels.
  for strategy,N,tiles in [('full480',480,[(0,0,1,1)]),('full640',640,[(0,0,1,1)]),('halves480',480,[(0,0,1,.62),(0,.38,1,1)] if H>=W else [(0,0,.62,1),(.38,0,1,1)]),('quarters384',384,[(0,0,.62,.62),(.38,0,1,.62),(0,.38,.62,1),(.38,.38,1,1)])]:
   for j,uv in enumerate(tiles):
    box=[round(v*k) for v,k in zip(uv,(W,H,W,H))];crop=im.crop(box);i=f'frame-{len(rows):04d}';(R/'tile-rgb'/(i+'.rgb')).write_bytes(crop.resize((N,N),Image.Resampling.BILINEAR).tobytes());rows.append({'id':i,'scene':scene,'strategy':strategy,'n':N,'tile':j,'width':crop.width,'height':crop.height,'file':a['file'],'box':box,'full_width':W,'full_height':H})
(R/'tile-inputs.json').write_text(json.dumps(rows,indent=2));print('images',len({r['scene'] for r in rows}),'tiles',len(rows))
