"""Decode five licensed original JPEGs; exercise the identical browser geometry.
Requires Pillow; no network or new model. A source-image fit is not a camera
detection, motion, generalization, or hidden-tissue accuracy measurement.
"""
import json, subprocess, hashlib, tempfile
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]
folder=root/'tests/fixtures/isolated-fruits'
manifest=json.loads((folder/'manifest.json').read_text())
with tempfile.TemporaryDirectory() as td:
 for row in manifest:
  p=folder/row['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==row['sha256']
  (Path(td)/(row['class']+'.raw')).write_bytes(Image.open(p).convert('RGBA').resize((128,128)).tobytes())
 code="""import fs from 'node:fs';import{surfaceMask}from './src/engine.js';import{maskGeometry}from './src/xray.js';import{registerSurface}from './src/registration.js';for(const kind of ['apple','orange','avocado','pear','lemon']){const p=fs.readFileSync(process.argv[1]+'/'+kind+'.raw'),m=surfaceMask(p,128,128,kind),g=maskGeometry(m,1),r=registerSurface(m,g,1,kind);if(!r.valid)throw Error(kind+': '+r.reason);for(const q of [...r.ring,...r.boundary])if(!m.mask[Math.floor(q[1]*128)*128+Math.floor(q[0]*128)])throw Error(kind+' outside mask');console.log(kind, r.points.length*3,'landmarks; all sampled boundary and ring points in mask')}"""
 subprocess.run(['node','--input-type=module','-e',code,td],cwd=root,check=True)
