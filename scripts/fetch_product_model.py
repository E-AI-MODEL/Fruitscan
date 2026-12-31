#!/usr/bin/env python3
"""Put the files of one engine, "contour" (H0) or "combined" (H1), in public/produce-model: the models from this repository, their
runtime from the npm package named in the lock. What belongs to the other engine is taken away. Every file must have the size and SHA-256 of the lock, or nothing is built."""
import hashlib,io,json,pathlib,sys,tarfile,urllib.request
R=pathlib.Path(__file__).resolve().parents[1];lock=json.loads((R/'data/produce-model-lock.json').read_bytes());out=R/'public/produce-model';engine=sys.argv[1];names=lock['engines'][engine]
def valid(name,b):f=lock['files'][name];return len(b)==f['bytes'] and hashlib.sha256(b).hexdigest()==f['sha256']
package=None
def source(name):
    global package
    local=R/'models'/name
    if local.exists():return local.read_bytes()
    if package is None:
        with urllib.request.urlopen(lock['runtime']['source'],timeout=120) as r:package=tarfile.open(fileobj=io.BytesIO(r.read()),mode='r:gz')
    return package.extractfile('package/dist/'+name).read(lock['files'][name]['bytes']+1)
out.mkdir(parents=True,exist_ok=True)
for name in set(lock['files'])-set(names):(out/name).unlink(missing_ok=True)
for name in names:
    p=out/name
    if p.exists() and valid(name,p.read_bytes()):continue
    b=source(name)
    if not valid(name,b):raise SystemExit('Unexpected bytes: '+name)
    p.write_bytes(b)
print('Verified',len(names),'files of the engine',engine)
