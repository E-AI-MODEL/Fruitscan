import json,sys,glob,numpy as np,collections
def load(f):return [r for g in sorted(glob.glob(f+'.?')) for r in json.load(open(g))]
def show(R,ks=None):
    for nm,sel in(('banana',lambda r:r['kind']=='banana'),('banana by body',lambda r:r['kind']=='banana' and r['near']),('other',lambda r:r['kind']!='banana'),('other by body',lambda r:r['kind']!='banana' and r['near'])):
        Q=[r for r in R if sel(r)];print(f'{nm}: {len(Q)}')
        for k in ks or [k for k in R[0] if isinstance(R[0][k],dict)]:
            v=[r[k] for r in Q];V=[x for x in v if x['valid']];g=sum(x['iou']>=.7 for x in V);b=sum(x['iou']<.5 for x in V);O=[x['off'] for x in V if 'off' in x]
            print(f"  {k:9} fit {len(V)/len(Q):4.0%} good(>=.7) {g/len(Q):4.0%} bad(<.5) {b/len(Q):4.0%} | mean IoU {np.mean([x['iou'] for x in V]) if V else 0:.2f} mask {np.mean([x.get('miou',0) for x in v]):.2f} colour off {np.mean(O) if O else 0:.3f} ms {np.median([x['ms'] for x in v]):.1f}/{np.percentile([x['ms'] for x in v],95):.1f}")
if __name__=='__main__':
    R=load(sys.argv[1]);show(R);Q=[r for r in R if r['kind']=='banana'];print(collections.Counter(r['now'].get('reason') for r in Q) if 'now' in Q[0] else '')
