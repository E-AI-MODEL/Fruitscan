"""Pinned official OI V5 class identifiers. No filename/name guesses."""
from pathlib import Path
import csv,hashlib,io,json
REGISTRY_PATH=Path(__file__).with_name('official-label-registry.json')
def load_registry():
 r=json.loads(REGISTRY_PATH.read_text());rows=r['classes']
 if len(rows)!=len({a['mid'] for a in rows}) or len(rows)!=len({a['name'] for a in rows}):raise ValueError('duplicate label mapping')
 if any(not a['mid'].startswith('/m/') or not a['name'] for a in rows):raise ValueError('invalid label registry')
 return r
def resolve(mid):
 value=mid if mid.startswith('/m/') else '/m/'+mid[1:] if mid.startswith('m') else mid
 for a in load_registry()['classes']:
  if a['mid']==value:return a['name']
 raise KeyError(mid)
def selected(names,*,bare=False):
 names=set(names);r=load_registry();out={(a['mid'][1:].replace('/','') if bare else a['mid']):a['name'] for a in r['classes'] if a['name'] in names}
 if set(out.values())!=names:raise ValueError('unregistered class')
 return out
def verify_source(payload):
 r=load_registry()
 if hashlib.sha256(payload).hexdigest()!=r['source_sha256'] or len(payload)!=r['source_bytes']:raise ValueError('unrecognized source version')
 classes=dict(csv.reader(io.StringIO(payload.decode('utf-8-sig'))))
 for a in r['classes']:
  if classes.get(a['mid'])!=a['official_name']:raise ValueError('class mismatch '+a['mid'])
 return True
