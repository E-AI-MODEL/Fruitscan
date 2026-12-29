"""Convert measured private evaluation reports to numeric, non-image receipts."""
import argparse,csv,hashlib,json,pathlib
P=pathlib.Path;sha=lambda b:hashlib.sha256(b).hexdigest()
def emit(src,out,name):
 raw=src.read_bytes();data=json.loads(raw);rows=[]
 for i,r in enumerate(data['cases']):
  row={k:v for k,v in r.items() if not isinstance(v,(dict,list)) and k not in ('scene','instance','source_url','url')};row['row']=i;row['case_id']=sha(json.dumps([r.get('scene'),r.get('instance'),r.get('case'),r.get('a'),r.get('b'),i]).encode())[:16];rows.append(row)
 keys=sorted(set().union(*(r.keys() for r in rows)));path=out/(name+'-cases.csv')
 with path.open('w',newline='') as f:w=csv.DictWriter(f,keys);w.writeheader();w.writerows(rows)
 return dict(report_sha256=sha(raw),cases_sha256=sha(path.read_bytes()),summary=data['summary'],fixture_sha256=data.get('fixture_sha256'),method=data.get('method'),weight_sha256=data.get('weight_sha256'),receipt=path.name)
def main():
 p=argparse.ArgumentParser();p.add_argument('--root',required=True);p.add_argument('--out',required=True);a=p.parse_args();d=P(a.root);o=P(a.out);mix=d/'domain-mix';r={}
 for name,src in [('domain-evaluation',mix/'evaluation.json'),('domain-pear-pipeline',mix/'pear-pipeline-fusion.json'),('domain-oi-pipeline',mix/'oi-pipeline-fusion.json'),('lk-pear',d/'lk-pear.json'),('lk-oi',d/'lk-oi.json'),('fresh-fixed-raw',d/'fresh-camera/raw.json'),('fresh-recentered-raw',d/'fresh-camera/recentered-raw.json'),('fresh-phase1-geometry',d/'fresh-camera/trained-geometry.json'),('fresh-phase2-geometry',d/'fresh-camera/domain-mix-geometry.json'),('fresh-lk',d/'fresh-camera/lk.json')]:r[name]=emit(src,o,name)
 r['fresh-detection']=emit(d/'fresh-camera/detection-scored.json',o,'fresh-detection')
 r['fresh_source']={'revision':'40e34aa3bb680157a713c92da74d7f7a7b77fe55','source_receipt_sha256':sha((d/'fresh-camera/source-receipt.json').read_bytes()),'objects':8,'frames':16,'views':[17,18],'fixed_box_visible_fraction':[x['current_gt_visible_fraction'] for x in json.loads((d/'fresh-camera/pairs-private.json').read_text())],'note':'New views of holdout instances, not new independent objects; indexed camera viewpoints are not verified real-time cadence. The old box lost most of the new object in all eight cases.'}
 r['training']={p:json.loads((mix/p).read_text()) for p in ['training-contract.json','parent-before.json','best-epoch.json','history.json']}
 r['release_decision']={'authorized_for_publication':False,'reason':'Domain training improved clutter adaptation and synthetic fusion coverage but regressed actual moving-frame raw overlap; real broad-photo raw overlap remains below private comparator; identity and physical mobile performance unproven. LK synthetic performance does not generalize to real rapid motion. Keep phase 1 and phase 2 separate; no shipped model.'}
 (o/'additional-round-results.json').write_text(json.dumps(r,indent=2)+'\n')
if __name__=='__main__':main()
