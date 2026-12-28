"""Explicit, bounded retrieval of pinned PEAR RGB/mask benchmark frames."""
from pathlib import Path
import argparse, hashlib, json, urllib.request
p=argparse.ArgumentParser();p.add_argument('output',type=Path);p.add_argument('--specimen',choices=['banana2','banana3'],required=True);a=p.parse_args();a.output.mkdir(exist_ok=True,parents=True)
reg=json.loads((Path(__file__).resolve().parents[1]/'data/pear-benchmark.json').read_text())
for f in reg['sourceFrames'][a.specimen]:
 path=a.output/f['path'];data=path.read_bytes() if path.exists() else urllib.request.urlopen(f['url'],timeout=30).read(f['bytes']+1)
 if len(data)!=f['bytes'] or hashlib.sha256(data).hexdigest()!=f['sha256']:raise ValueError('Source file mismatch: '+f['path'])
 if not path.exists():path.write_bytes(data)
print('Verified',len(reg['sourceFrames'][a.specimen]),'source files')
