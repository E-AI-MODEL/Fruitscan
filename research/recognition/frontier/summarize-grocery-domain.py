"""Combine only numeric comparison receipts across the exact author test rows."""
import argparse,csv,hashlib,json
from pathlib import Path
P=Path;sha=lambda b:hashlib.sha256(b).hexdigest()
p=argparse.ArgumentParser();p.add_argument('--root',required=True);p.add_argument('--out',required=True);a=p.parse_args();d=P(a.root);o=P(a.out);qual=json.loads((d/'qualified/qualification.json').read_text());v=qual['vocabulary'];m={k:j for j,k in enumerate(v)};results={};cases={}
for name in ['scene-prior','frozen-prior']:
 f=d/name/'test-results.json';raw=f.read_bytes();r=json.loads(raw);cases[name]={x['source_id']:x for x in r.pop('cases')};r['receipt_sha256']=sha(raw);r['training']={k:json.loads((d/name/k).read_text()) for k in ['history.json','best-epoch.json']};
 if (d/name/'training-contract.json').exists():r['training']['training-contract.json']=json.loads((d/name/'training-contract.json').read_text())
 results[name]=r
A,B=cases['scene-prior'],cases['frozen-prior'];assert len(A)==len(B)==2485 and set(A)==set(B);out=o/'grocery-domain-test-cases.csv';cols=['case_id','class','phase1','phase2','foreground','scene_pred','scene_conf','scene_accept','frozen_pred','frozen_conf','frozen_accept']
with out.open('w',newline='') as f:
 w=csv.writer(f);w.writerow(cols)
 for i,x in A.items():
  y=B[i];assert x['class']==y['class'];w.writerow([sha(i.encode())[:16],m[x['class']],m[x['phase1']],m[x['phase2']],m[x['foreground']],m[x['prediction']],round(x['confidence'],6),int(x['accepted']),m[y['prediction']],round(y['confidence'],6),int(y['accepted'])])
r={'qualification':qual,'models':results,'numeric_receipt':{'path':out.name,'sha256':sha(out.read_bytes()),'vocabulary':v},'decision':'Both own models improve known whole-scene class assignment versus crop-class heads applied outside intended crop use. Neither has a validation threshold satisfying the predeclared precision and unknown-acceptance requirements. Do not display these as instance identity or deploy. Retain all original live path and strongest contour.'};(o/'grocery-domain-results.json').write_text(json.dumps(r,indent=2)+'\n')
