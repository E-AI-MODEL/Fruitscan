import json,numpy as np,sys
from pathlib import Path
d=Path(sys.argv[1]);p=json.loads((d/'private-parameters.json').read_text());r=json.loads((d/'crops.json').read_text());x=np.fromfile(d/'features.f32',dtype='<f4').reshape(len(r),-1)
# Deterministic source rows, never used to tune thresholds.
ids=[0,len(r)//3,len(r)//2,len(r)-1]+[i for i in range(len(r)) if r[i]['split']=='test'][:25]
z=(x[ids]-np.array(p['mean']))/p['scale'];l=z@np.array(p['coef']).T+p['intercept'];l-=l.max(1,keepdims=True);q=np.exp(l);q/=q.sum(1,keepdims=True)
(d/'parity.json').write_text(json.dumps({'indices':ids,'scores':q.tolist()}))
