"""Frozen new acquisition-family source holdout: actual D-FINE proposals, not label-derived boxes."""
import pathlib,json,hashlib,io,pyarrow.parquet as pq
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-fruitseg-vnext');W=pathlib.Path('/tmp/eai-light-cache/fruitseg-vnext');C=W/'actual';P=pathlib.Path('/tmp/eai-light-cache/source-qualification/fruitseg30.parquet')
plan=json.load(open(R/'frozen-source-plan.json'));source=pq.read_table(P).to_pylist();assert hashlib.sha256(P.read_bytes()).hexdigest()==plan['source_sha256'];C.mkdir(exist_ok=True);(C/'rgb').mkdir(exist_ok=True);frames=[];truth=[]
for row in [r for r in plan['selected'] if r['split']=='validation']:
 r=source[row['index']];assert hashlib.sha256(r['image']['bytes']).hexdigest()==row['image_sha256'];im=Image.open(io.BytesIO(r['image']['bytes'])).convert('RGB');ma=Image.open(io.BytesIO(r['mask']['bytes'])).convert('L');assert hashlib.sha256(r['mask']['bytes']).hexdigest()==row['mask_sha256'];W,H=im.size;assert ma.size==im.size;id='fruitseg-'+str(row['index']);(C/'rgb'/(id+'.rgb')).write_bytes(im.resize((480,480),Image.Resampling.BILINEAR).tobytes());frames.append({'id':id,'width':W,'height':H});truth.append(dict(id=id,label=row['label'],source_index=row['index'],source_class=row['source_class'],bbox=ma.getbbox(),group=row['group']))
(C/'frames.json').write_text(json.dumps(frames,indent=2));(C/'truth.json').write_text(json.dumps(truth,indent=2));print(len(frames),'native source frames, truth stored separately')
