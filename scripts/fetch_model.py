#!/usr/bin/env python3
import hashlib,json,pathlib,urllib.request
R=pathlib.Path(__file__).resolve().parents[1];m=json.loads((R/'data/model-lock.json').read_bytes());out=R/'public/model';out.mkdir(parents=True,exist_ok=True)
for r in m['files']:
 p=out/r['path']; assert p.parent==out
 def valid(b):return len(b)==r['size'] and hashlib.sha256(b).hexdigest()==r['sha256']
 if p.exists() and valid(p.read_bytes()):continue
 with urllib.request.urlopen(m['source']+r['path'],timeout=90) as res:b=res.read(r['size']+1)
 if not valid(b):raise ValueError(f'Unexpected model bytes: {r["path"]}')
 p.write_bytes(b)
print('Verified',len(m['files']),'model files,',sum(x['size'] for x in m['files']),'bytes')
