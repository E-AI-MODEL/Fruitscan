#!/usr/bin/env python3
"""prepare_masks.py <qualified.json> <split> <segmentation.csv> <zip-dir> <mask-dir> <masks.json>
Link published Open Images masks (<split>-<0..f>.zip) to the scored boxes. Evaluation only."""
import sys,csv,json,re,zipfile,collections,pathlib
qualified,split,table,zips,out,index=sys.argv[1:7];T={'/m/014j1m':'Apple','/m/09qck':'Banana','/m/0cyhj_':'Orange','/m/0fj52s':'Carrot'};R={r['id']:r for r in json.load(open(qualified)) if r['status']=='ok' and r['split']==split}
Z={c:zipfile.ZipFile(f'{zips}/{split}-{c}.zip') for c in '0123456789abcdef'};p=pathlib.Path(index);M=collections.defaultdict(list,json.loads(p.read_text()) if p.exists() else {});[M.pop(i,0) for i in R];pathlib.Path(out).mkdir(parents=True,exist_ok=True)
for r in csv.DictReader(open(table)):
    if r['ImageID'] not in R or r['LabelName'] not in T:continue
    m=r['MaskPath'];assert re.fullmatch(r'[0-9a-z_]+\.png',m);b=[float(r[k]) for k in('BoxXMin','BoxYMin','BoxXMax','BoxYMax')]
    k=[i for i,a in enumerate(R[r['ImageID']]['boxes']) if a['label']==T[r['LabelName']] and max(abs(u-v) for u,v in zip(a['box'],b))<.002]
    if k:(pathlib.Path(out)/m).write_bytes(Z[r['ImageID'][0]].read(m));M[r['ImageID']].append(dict(box=k[-1],path=m))
p.write_text(json.dumps(M));print(split,sum(len(M[i]) for i in R if i in M),'masks')
