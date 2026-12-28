"""Reproduce the original BananaID whole-frame colour audit, no network by default.
Usage: python scripts/audit_ripeness.py /path/to/bananaid.parquet /tmp/audit.json
Requires pyarrow, Pillow, Node. Original mirror revision and SHA in data/ripeness-audit.json.
"""
import json, sys, tempfile, hashlib, subprocess, io
from pathlib import Path
from PIL import Image
import pyarrow.parquet as pq
p=Path(sys.argv[1]); target=Path(sys.argv[2])
root=Path(__file__).resolve().parents[1]
record=json.loads((root/'data/ripeness-audit.json').read_text())
assert hashlib.sha256(p.read_bytes()).hexdigest()==record['parquetSHA256']
t=pq.read_table(p);assert t.num_rows==1960
with tempfile.TemporaryDirectory() as td:
 path=Path(td)
 with (path/'rgba').open('wb') as f:
  for row in t.column('image'):
   f.write(Image.open(io.BytesIO(row.as_py()['bytes'])).convert('RGBA').resize((128,128)).tobytes())
 (path/'labels.json').write_text(json.dumps(t.column('label').to_pylist()))
 code="""import fs from 'node:fs'; import {surfaceMask,visibleSurface} from './src/engine.js';import {peelMeter} from './src/xray.js';const dir=process.argv[1],labels=JSON.parse(fs.readFileSync(dir+'/labels.json')),b=fs.readFileSync(dir+'/rgba'),counts=Array.from({length:4},()=>[0,0,0,0]),N=128*128*4;for(let i=0;i<labels.length;i++){const pixels=b.subarray(N*i,N*(i+1)),mask=surfaceMask(pixels,128,128,'banana'),c=peelMeter(visibleSurface(pixels,128,128,'banana',mask),'banana');counts[labels[i]][c.stage??3]++}console.log(JSON.stringify(counts))"""
 counts=json.loads(subprocess.check_output(['node','--input-type=module','-e',code,str(path)],cwd=root,text=True))
 assert counts==record['counts'], 'Colour method changed; review and issue a new audit rather than overwrite.'
 target.write_text(json.dumps(record,indent=2,ensure_ascii=False)+'\n')
 print('Verified',t.num_rows,'original images, exact audit table.')
