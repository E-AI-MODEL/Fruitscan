"""Recompute published numeric receipts, no raw source image or worker required."""
import hashlib,json,math
from pathlib import Path
r=Path(__file__).parent
manifest=json.loads((r/'receipt-hashes.json').read_text())
for filename,sha in manifest.items():assert hashlib.sha256((r/filename).read_bytes()).hexdigest()==sha,filename
def same(a,b):return math.isclose(a,b,abs_tol=1e-10)
j=json.loads((r/'known-diagnostics.json').read_text());a=j['cases']
for d,kinds in j['summary'].items():
 for kind,s in kinds.items():
  q=[v for v in a if v['dataset']==d and v['test_kind']==kind]
  assert len(q)==s['cases']
  assert sum(v['offered'] for v in q)==s['offered'] and sum(v['accepted'] for v in q)==s['accepted']
  for m in ['baseline','adaptive']:
   assert sum(v[m+'_valid'] for v in q)==s[m+'_valid']
   assert same(sum(v[m+'_iou'] for v in q)/len(q),s[m+'_iou_all'])
   assert (sum(v[m+'_valid'] for v in q) if kind=='negative' else 0)==s[m+'_incorrect_continuations']
  assert all(not v['accepted'] or v['baseline_valid'] for v in q)
j=json.loads((r/'new-photo-diagnostic.json').read_text())
for m,s in j['summary'].items():
 q=[v for v in j['rows'] if v['mode']==m];assert len(q)==s['selected_points']
 for k in ['any_box','correct_box','correct_overlay','wrong_overlay','adaptive_correct_overlay']:assert sum(v[k] for v in q)==s[k]
b=json.loads((r/'browser-diagnostic.json').read_text())
for m,d in b['modes'].items():
 q=d['samples'];s=d['summary'];assert len(q)==s['sampleCount'];rr=[x for x in q if x['registered']]
 assert len(rr)==s['registered'];assert sum(x['onColour'] is True for x in rr)==s['onColour']
 assert sum(x['source']=='adaptive-observed' for x in rr)==s['adaptiveVisible']
 assert s['homeCleared'] and not d['errors'] and not d['weights']
 assert sum(x['source']=='adaptive-observed' and x['onColour'] is True for x in rr)==s['adaptiveOnColour']
assert b['modes']['adaptive']['summary']['photo']['source']=='adaptive-observed'
print('Verified known diagnostics, new selected-point observations, and browser receipt; no claim of release readiness.')
