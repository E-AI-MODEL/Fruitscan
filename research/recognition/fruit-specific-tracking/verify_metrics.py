"""Recompute published aggregate receipts without source images or models."""
import csv, json, hashlib, math
from pathlib import Path
p=Path(__file__).parent
m=json.loads((p/'metrics.json').read_text())
for name,digest in m['numeric_receipts'].items():
    assert hashlib.sha256((p/name).read_bytes()).hexdigest()==digest
a=list(csv.DictReader((p/'association-cases.csv').open()))
c=list(csv.DictReader((p/'contour-cases.csv').open()))
assert len(a)==550 and len(c)==536
for case,expected in m['association']['summary'].items():
    rows=[r for r in a if r['case']==case]
    assert len(rows)==expected['cases'] and len(rows)*2==expected['assignments']
    for method in ('baseline','handRule','candidate'):
        counts={k:sum(int(r[method+'_'+k]) for r in rows) for k in ('correct','wrong','withheld')}
        assert counts==expected[method] and sum(counts.values())==expected['assignments']
        for r in rows: assert sum(int(r[method+'_'+k]) for k in counts)==2
truth=lambda r,k:r[k]=='True'
avg=lambda rows,k:sum(float(r[k]) for r in rows)/len(rows) if rows else None
for ds,modes in m['contours']['results'].items():
    for mode,kinds in modes.items():
        for kind,expected in kinds.items():
            rows=[r for r in c if r['dataset']==ds and r['mode']==mode and r['test_kind']==kind]
            common=[r for r in rows if truth(r,'currentValid') and truth(r,'candidateValid')]
            recovered=[r for r in rows if not truth(r,'currentValid') and truth(r,'candidateValid')]
            assert len(rows)==expected['cases'] and len(common)==expected['common']
            for field in ('currentValid','candidateValid','stabilized','recovered'):
                assert sum(truth(r,field) for r in rows)==expected[field]
            assert sum(truth(r,'continuity_rejected') for r in rows)==expected['continuityRejected']
            assert sum(truth(r,'noContrast') for r in rows)==expected['noContrastRejected']
            assert sum(truth(r,'attempted') for r in rows)==expected['motionAttempts']
            for k,actual in [('rawIoU',avg(rows,'rawIoU')),('candidateIoU',avg(rows,'candidateIoU')),('commonRawIoU',avg(common,'rawIoU')),('commonCandidateIoU',avg(common,'candidateIoU')),('recoveredIoU',avg(recovered,'candidateIoU'))]:
                assert actual is expected[k] is None or actual is not None and math.isclose(actual,expected[k],abs_tol=5.1e-7)
print('Verified 550 association cases, 536 contour cases, all published aggregate totals and mean IoUs.')
