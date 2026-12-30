#!/usr/bin/env python3
"""apply_form_labels.py <qualified.json> : add form_labels.json (image id, box index, state).
One reviewer, from source crops only, before any holdout inference. `unknown` is a real
answer (cannot be told from the crop), not a missing or a prepared one."""
import sys,json,pathlib,collections
F=json.loads(pathlib.Path(__file__).with_name('form_labels.json').read_text())['labels'];p=pathlib.Path(sys.argv[1]);R=json.loads(p.read_text());n=collections.Counter()
for r in R:
    for i,b in enumerate(r['boxes']):
        b.pop('form',None);f=F.get(r['id'],{}).get(str(i))
        if f:b['form']=f;n[r['split'],f]+=1
p.write_text(json.dumps(R));print(dict(n))
