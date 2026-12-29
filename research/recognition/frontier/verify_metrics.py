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
# Additional learned-model and optical-flow reports. These contain only numeric
# measurements and ids, never the source image, mask or model weights.
for reportname in ('trained-phase1-results.json','additional-round-results.json'):
 r=json.loads((root/reportname).read_text())
 for name,v in r.items():
  if not isinstance(v,dict) or 'cases_sha256' not in v:continue
  filename=v.get('receipt') or 'trained-'+name.replace('.json','-cases.csv')
  p=root/filename;assert hashlib.sha256(p.read_bytes()).hexdigest()==v['cases_sha256'],filename
  a=list(csv.DictReader(p.open()));summary=v['summary']
  if 'all_frames' in summary:
   assert len(a)==summary['all_frames'];assert sum(x['valid']=='True' for x in a)==summary['correct_named_and_localized'];assert sum(x['supported']=='True' for x in a)==summary['supported_frames'];assert sum(x['valid']=='True' and x['supported']=='True' for x in a)==summary['correct_supported'];continue
  for group,s in summary.items():
   if 'n' in s and ('iou' in s or 'iou_all' in s):
    xx=[x for x in a if x.get('source')==group or x.get('test_kind')==group];assert len(xx)==s['n'],(filename,group,len(xx));assert math.isclose(mean([float(x['iou']) for x in xx]),s.get('iou',s.get('iou_all')),abs_tol=1e-8)
    if 'matched05' in s:assert sum(float(x['iou'])>=.5 for x in xx)==s['matched05']
    if 'accepted' in s:assert sum(x['valid']=='True' for x in xx)==s['accepted']
   else:
    for mode,t in s.items():
     xx=[x for x in a if x.get('test_kind')==group and x.get('mode')==mode];assert len(xx)==t['cases'],(filename,group,mode);assert sum(x['valid']=='True' for x in xx)==t['valid'];assert math.isclose(mean([float(x['iou']) for x in xx]),t['iouAll'],abs_tol=1e-8)
print('Verified learned-phase and optical-flow numeric receipts.')
r=json.loads((root/'region-proposal-results.json').read_text())
for mode in ('full','coarse'):
 v=r[mode];p=root/v['receipt'];assert hashlib.sha256(p.read_bytes()).hexdigest()==v['cases_sha256'];a=list(csv.DictReader(p.open()));s=v['summary'];assert len(a)==s['n'];assert sum(x['top_correct']=='True' for x in a)==s['top1_correct'];assert sum(float(x['top_iou'])>=.5 for x in a)==s['top1_location'];assert sum(x['any_location']=='True' for x in a)==s['any_location'];assert sum(x['any_correct']=='True' for x in a)==s['any_correct']
print('Verified full-frame proposal numeric receipts.')
r=json.loads((root/'foreground-identity-results.json').read_text())
for m in ('diagnostics','coarse'):
 v=r[m];p=root/v['receipt'];assert hashlib.sha256(p.read_bytes()).hexdigest()==v['cases_sha256'];a=list(csv.DictReader(p.open()));s=v['summary']
 if m=='diagnostics':
  for group,q in s.items():
   x=[r for r in a if r['source']==group];assert len(x)==q['n'];assert all(sum(r[k+'_correct']=='True' for r in x)==q[k] for k in ('phase1','phase2','foreground'))
 else:
  assert len(a)==s['n'];assert sum(x['top_correct']=='True' for x in a)==s['top1_correct'];assert sum(float(x['top_iou'])>=.5 for x in a)==s['top1_location'];assert sum(x['any_location']=='True' for x in a)==s['any_location'];assert sum(x['any_correct']=='True' for x in a)==s['any_correct']
print('Verified foreground-only identity numeric receipts.')
r=json.loads((root/'grocery-domain-results.json').read_text());rec=r['numeric_receipt'];p=root/rec['path'];assert hashlib.sha256(p.read_bytes()).hexdigest()==rec['sha256'];a=list(csv.DictReader(p.open()));v=rec['vocabulary'];u=str(v.index('unknown'));assert len(a)==2485 and len({x['case_id'] for x in a})==len(a)
for name,pred,acc in [('scene-prior','scene_pred','scene_accept'),('frozen-prior','frozen_pred','frozen_accept')]:
 s=r['models'][name]['summary'];groups={'known':[x for x in a if x['class']!=u],'unknown':[x for x in a if x['class']==u],'all':a}
 for k,q in groups.items():
  t=s[k];assert len(q)==t['n'];assert sum(x[pred]==x['class'] for x in q)==t['prediction_correct' if name=='scene-prior' else 'correct'];assert sum(int(x[acc]) for x in q)==t['accepted'];assert sum(int(x[acc]) and x[pred]==x['class'] for x in q)==t['accepted_correct']
  if name=='scene-prior':
   for b in ('phase1','phase2','foreground'):assert sum(x[b]==x['class'] for x in q)==t[b+'_correct']
 for cls,t in s['by_class'].items():
  q=[x for x in a if x['class']==str(v.index(cls))];assert len(q)==t['n'];assert sum(x[pred]==x['class'] for x in q)==t['prediction_correct' if name=='scene-prior' else 'correct']
print('Verified independent grocery-domain numeric receipts.')
# Validation-only scene calibration. The previous test set is a repeat diagnostic.
r=json.loads((root/'grocery-consensus-results.json').read_text())
contract=root/'grocery-consensus-contract.json';assert hashlib.sha256(contract.read_bytes()).hexdigest()==r['contract_sha256']
cfg=json.loads(contract.read_text());gridfile=root/'grocery-consensus-val-grid.json';assert hashlib.sha256(gridfile.read_bytes()).hexdigest()==r['validation_grid_sha256'];grid=json.loads(gridfile.read_text())
assert len(grid)==len(cfg['candidate_modes'])*len(cfg['prior_exponents'])*len(cfg['thresholds'])==r['searched_candidates']
assert len({(x['mode'],x['exponent'],x['threshold']) for x in grid})==len(grid)
for x in grid:
 assert x['n']==296 and x['known']==76 and x['unknown']==220
 assert 0<=x['accepted_correct']<=min(x['accepted'],x['known'])
 assert 0<=x['accepted_unknown']<=min(x['accepted'],x['unknown'])
 assert x['accepted_correct']+x['accepted_unknown']<=x['accepted']
 assert x['precision']==(x['accepted_correct']/x['accepted'] if x['accepted'] else None)
 assert x['unknown_acceptance']==x['accepted_unknown']/x['unknown']
ok=[x for x in grid if x['accepted']>=cfg['minimum_accepted'] and x['precision']>=cfg['min_precision'] and x['unknown_acceptance']<=cfg['max_unknown_acceptance']]
assert len(ok)==r['eligible_candidates']
assert r['chosen']==(max(ok,key=lambda x:(x['accepted_correct'],x['precision'],-x['unknown_acceptance'],-x['accepted'])) if ok else None)
p=root/r['receipt'];assert hashlib.sha256(p.read_bytes()).hexdigest()==r['receipt_sha256']
rr=list(csv.DictReader(p.open()));assert len(rr)==2781 and len({x['case_id'] for x in rr})==len(rr)
u=str(r['vocabulary'].index('unknown'))
def recompute(q,pred,accept,t):
 assert len(q)==t['n'];assert sum(x['target']!=u for x in q)==t['known'];assert sum(x['target']==u for x in q)==t['unknown']
 accepted=[x for x in q if accept(x)];good=sum(x[pred]==x['target']!=u for x in accepted);bad=sum(x['target']==u for x in accepted)
 assert len(accepted)==t['accepted'] and good==t['accepted_correct'] and bad==t['accepted_unknown']
 assert (good/len(accepted) if accepted else None)==t['precision']
 assert math.isclose(good/max(1,t['known']),t['known_correct_coverage']) and math.isclose(bad/max(1,t['unknown']),t['unknown_acceptance'])
for split in ('validation','known_test_diagnostic'):
 q=[x for x in rr if x['split']==split];recompute(q,'prediction',lambda x:x['accepted']=='1',r[split])
q=[x for x in rr if x['split']=='known_test_diagnostic']
for name in ('scene','frozen'):recompute(q,name,lambda x:x[name]!=u,r['raw_baselines'][name])
print('Verified scene-confidence selection, 132-candidate validation grid and repeated test diagnostic receipts.')
