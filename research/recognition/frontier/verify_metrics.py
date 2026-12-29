"""Verify numeric CSV receipts and recalculate headline metrics; no model access."""
import csv,hashlib,json,math,pathlib
root=pathlib.Path(__file__).parent;m=json.loads((root/'metrics.json').read_text());rows={}
for key,v in m.items():
 if not key.endswith('.json'):continue
 p=root/key.replace('.json','-cases.csv');assert hashlib.sha256(p.read_bytes()).hexdigest()==v['public_cases_sha256'],key;rows[key]=list(csv.DictReader(p.open()))
mean=lambda a:sum(a)/len(a)
for source,expected in m['contour-regression.json']['summary'].items():
 a=[r for r in rows['contour-regression.json'] if r['source']==source];assert len(a)==expected['n'];
 for k in ('baseline','candidate','privateReference'):assert math.isclose(mean([float(x[k]) for x in a]),expected[k],abs_tol=1e-8),(source,k)
 for k in ('baseline','candidate'):assert sum(float(x[k])>=.5 for x in a)==expected[k+'Matched']
for dataset,d in m['pipeline-regression.json']['summary'].items():
 for kind,ks in d.items():
  for mode,v in ks.items():
   a=[r for r in rows['pipeline-regression.json'] if r['dataset']==dataset and r['test_kind']==kind and r['mode']==mode];assert len(a)==v['cases'];assert sum(r['valid']=='True' for r in a)==v['valid'];assert math.isclose(mean([float(x['iou']) for x in a]),v['iouAll'],abs_tol=1e-8)
raw=rows['raw-mask-comparison.json'];summary=m['raw-mask-comparison.json']['summary'];assert len(raw)==summary['n']
for k in ('baseline','adaptive','privateROI','efficientTAM'):
 assert math.isclose(mean([float(r[k]) for r in raw]),summary[k]['meanIoU'],abs_tol=1e-8);assert sum(float(r[k])>=.5 for r in raw)==summary[k]['matchedAt05']
for dataset,d in m['memory-regression.json']['summary'].items():
 for mode,v in d.items():
  a=[r for r in rows['memory-regression.json'] if r['dataset']==dataset and r['mode']==mode];assert len(a)==v['cases'];assert sum(r['valid']=='True' for r in a)==v['accepted'];assert math.isclose(mean([float(x['iou']) for x in a]),v['iouAll'],abs_tol=1e-8)
print('Verified six numeric receipts and all headline raw-mask, overlay and memory aggregates.')
