import json,statistics,hashlib,sys
from pathlib import Path
src=Path(sys.argv[1]);r=json.loads(src.read_text());plan={p['id']:p for p in json.load(open('/tmp/fruit-independent-jan1/plan.json'))};o={}
for v in ['old','new']:
 x=[t for t in r if t['version']==v and t.get('ready')];held=[t for t in x if plan[t['id']]['held'] and t.get('correct') is not None];neg=[t for t in x if not plan[t['id']]['targets']]
 def avg(k,rows):return statistics.mean(t[k] for t in rows if t.get(k) is not None) if any(t.get(k) is not None for t in rows) else None
 o[v]={'ready':len(x),'held_n':len(held),'correct':avg('correct',held),'condition':avg('condition',held),'wrong_all':avg('wrong',x),'wrong_negative':avg('wrong',neg),'wrong_cases':sum(t['wrong']>0 for t in x),'first_ms_among_hits':avg('first',held),'start_ms':avg('load',x),'sampled_ms':avg('duration',x),'stopped':sum(t.get('stopped',False) for t in x),'surface_worker_sessions':sum(any('surface-worker' in w for w in t.get('workers',[])) for t in x)}
out={'scope':'development only, previously inspected photos, simulated camera','input_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'summary':o,'cases':[{k:v for k,v in x.items() if k not in ('trace','workers')}|{'worker_types':sorted(set('surface-worker' if 'surface-worker' in w else 'mirror-detector-worker' if 'mirror-detector-worker' in w else 'host-worker' for w in x.get('workers',[]))),'samples':len(x.get('trace',[]))} for x in r]}
Path(sys.argv[2]).write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(o,indent=2))
