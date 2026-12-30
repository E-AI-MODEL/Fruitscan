#!/usr/bin/env python3
"""Fit the two linear heads on the frozen fit split. Deterministic, CPU, seconds.

  fit_heads.py <out.json> <table.json> <query.f32> <crop-features-prefix> <qualified.json> [four more per extra source]

identity: apple / banana / orange / carrot / other   (lemons, tomatoes, ... are data)
form:     whole / prepared / unknown                 (reviewed target crops only)
Inputs: 5 detector logits, 128 detector query values, 192 crop features.
"""
import sys,json,glob,collections,hashlib,pathlib,numpy as np,torch
torch.manual_seed(0);torch.set_num_threads(1)
IDENTITY=['apple','banana','orange','carrot','other'];FORM=['whole','prepared','unknown'];Q=128;L2=dict(identity=1e-2,form=1e-1)
def logit(p):p=np.clip(p,1e-5,1-1e-5);return np.log(p/(1-p))
def crops(prefix):
    z=[np.load(f) for f in sorted(glob.glob(prefix+'.*.npz'))];i=np.concatenate([a['i'] for a in z]);x=np.concatenate([a['x'] for a in z]);o=i.argsort();return i[o],x[o]
def table(tab,query,prefix):
    m=json.load(open(tab));q=np.memmap(query,'<f4','r').reshape(len(m),-1);i,x=crops(prefix);m=[m[j] for j in i]
    return m,np.c_[logit(np.array([a['p']+[a['rival']] for a in m])),np.array(q[i][:,:Q]),x].astype(np.float64)
def forms(m,qualified):
    R={r['id']:r for r in json.load(open(qualified))};out=[]
    for a in m:
        v,best=-1,.5
        if a['kind']=='match' and a['label']!='other':
            r=R[a['id']];p=a['box']
            for b in r['boxes']:
                if 'form' not in b:continue
                t=[c*(r['height'] if k%2 else r['width']) for k,c in enumerate(b['box'])];n=max(0,min(t[2],p[2])-max(t[0],p[0]))*max(0,min(t[3],p[3])-max(t[1],p[1]));u=(t[2]-t[0])*(t[3]-t[1])+(p[2]-p[0])*(p[3]-p[1])-n
                if n/u>=best:best,v=n/u,FORM.index(b['form'])
        out.append(v)
    return np.array(out)
def weights(m):
    n=collections.Counter(a['id'] for a in m);return np.array([(1 if a['kind']=='match' else .4)/np.sqrt(n[a['id']]) for a in m])
def fit(X,y,w,l2,classes):
    mu,sd=X.mean(0),X.std(0)+1e-6;Z=torch.from_numpy((X-mu)/sd);Y=torch.from_numpy(y);w=torch.from_numpy(w/w.sum());W=torch.zeros(X.shape[1],classes,dtype=torch.float64,requires_grad=True);b=torch.zeros(classes,dtype=torch.float64,requires_grad=True)
    o=torch.optim.LBFGS([W,b],max_iter=200,history_size=10,line_search_fn='strong_wolfe')
    def f():o.zero_grad();l=(torch.nn.functional.cross_entropy(Z@W+b,Y,reduction='none')*w).sum()+l2*(W**2).sum();l.backward();return l
    o.step(f);W=W.detach().numpy()/sd[:,None];return W,b.detach().numpy()-mu@W
def predict(X,h):z=X@h[0]+h[1];z=np.exp(z-z.max(1,keepdims=True));return z/z.sum(1,keepdims=True)
def fit_both(m,X,f):
    y=np.array([IDENTITY.index(a['label']) for a in m]);k=f>=0;cw=np.array([1/(f==c).sum() for c in range(3)]);return fit(X,y,weights(m),L2['identity'],5),fit(X[k],f[k],cw[f[k]],L2['form'],3)
if __name__=='__main__':
    out,*rest=sys.argv[1:];m,X,f=[],[],[];assert rest and len(rest)%4==0,__doc__
    for k in range(0,len(rest),4):a,b=table(*rest[k:k+3]);m+=a;X.append(b);f.append(forms(a,rest[k+3]))
    X,f=np.concatenate(X),np.concatenate(f);i,g=fit_both(m,X,f)
    pack=lambda h,c:dict(classes=c,weight=[[float(f'{v:.6g}') for v in r] for r in h[0].T],bias=[float(f'{v:.6g}') for v in h[1]])
    d=dict(version=1,inputs=dict(detector=5,query=Q,crop=X.shape[1]-Q-5),fit=dict(rows=len(m),scenes=len({a['id'] for a in m}),formRows=int((f>=0).sum()),l2=L2),identity=pack(i,IDENTITY),form=pack(g,FORM))
    b=json.dumps(d,separators=(',',':')).encode();pathlib.Path(out).write_bytes(b);print(d['fit'],len(b),'bytes sha256',hashlib.sha256(b).hexdigest())
