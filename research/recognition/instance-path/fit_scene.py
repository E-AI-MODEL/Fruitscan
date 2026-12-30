#!/usr/bin/env python3
"""Fit the scene identity head of round 3 (heads version 2). CPU, about a minute.

  fit_scene.py <out.json> <round-2 heads.json> <table.json> <query.f32> <candidate-features-prefix> [three more per extra source]
  fit_scene.py --folds <out.json> ...      out-of-fold probabilities instead (5 folds by author), for development

One small network judges an item from 5 detector logits, 128 detector query values and 192 crop
features (all as in round 2) plus the crop features of the other items in the photo, weighted by
detector score and likeness, and a flag that there are any. During fitting a random part of the other
items is left out, because live video looks at only four crops per analysis. Products other than ours
keep their published names as classes and are added up to `other` afterwards. Items inside a pile
annotation have no box of their own, so they weigh 0.4. The form head is the round-2 head, unchanged,
written on the standardised inputs. No new network, no new crops."""
import os;os.environ.setdefault('OMP_NUM_THREADS','1')
import sys,json,glob,hashlib,pathlib,collections,multiprocessing as mp,numpy as np,torch
from concurrent.futures import ProcessPoolExecutor
OWN=['apple','banana','orange','carrot'];RULE=dict(hidden=128,temperature=2.,keep=.7,members=4,epochs=12,batch=256,rate=2e-3,decay=.05,pile=.4)
logit=lambda p:(lambda q:np.log(q/(1-q)))(np.clip(p,1e-5,1-1e-5));fold=lambda a:int(hashlib.sha256(('r3:'+a).encode()).hexdigest(),16)%5
def load(rest):
    M,X=[],[]
    for t,q,c in zip(*[iter(rest)]*3):
        m=json.load(open(t));Q=np.memmap(q,'<f4','r').reshape(len(m),-1);z=[np.load(f) for f in sorted(glob.glob(c+'.*.npz'))];i=np.concatenate([a['i'] for a in z]);x=np.concatenate([a['x'] for a in z]);o=i.argsort();i,x=i[o],x[o];r=[m[k] for k in i];M+=r
        X.append(np.c_[logit(np.array([a['p']+[a['rival']] for a in r])),np.array(Q[i]),x])
    return M,np.concatenate(X).astype('f4')
def around(x,score,groups,mean,sd,rng=None):
    """Likeness-weighted mean of the crop features of the other items; and whether there are any."""
    z=(x-mean)/sd;u=z/np.linalg.norm(z,axis=1,keepdims=True);out=np.zeros_like(x);has=np.zeros((len(x),1),'f4')
    for i in groups:
        if len(i)<2:continue
        s=np.exp(RULE['temperature']*(u[i]@u[i].T))*score[i][None]
        if rng is not None:s=s*(rng.random(s.shape)<(RULE['keep'] if rng.random()<.5 else rng.random()))
        np.fill_diagonal(s,0);t=s.sum(1,keepdims=True);ok=t[:,0]>0;out[i[ok]]=(s[ok]@z[i])/t[ok];has[i[ok]]=1
    return np.c_[out,has]
def member(A,y,w,names,seed,fresh):
    torch.manual_seed(seed);R=RULE;m=torch.nn.Sequential(torch.nn.Dropout(.2),torch.nn.Linear(A.shape[1],R['hidden']),torch.nn.GELU(),torch.nn.Dropout(.5),torch.nn.Linear(R['hidden'],names));o=torch.optim.AdamW(m.parameters(),lr=1e-3,weight_decay=R['decay']);n=len(A);b=R['batch'];h=torch.optim.lr_scheduler.OneCycleLR(o,R['rate'],total_steps=R['epochs']*(n//b)+1)
    for e in range(R['epochs']):
        A=fresh();p=torch.randperm(n)
        for k in range(0,n-b+1,b):j=p[k:k+b];l=(torch.nn.functional.cross_entropy(m(A[j]),y[j],reduction='none')*w[j]).sum()/w[j].sum();o.zero_grad();l.backward();o.step();h.step()
    return m.eval()
def fit(k):
    """k: fold left out, -1 for none."""
    torch.set_num_threads(1);M,X,G,score=fit.data;name=np.array([a['name'] or '' for a in M]);use=(name!='')&np.array([fold(a['author'])!=k for a in M]);tr=np.nonzero(use)[0];names=OWN+sorted(set(name[name!=''])-set(OWN));y=torch.tensor([names.index(c) for c in name[tr]]);n=collections.Counter(M[i]['id'] for i in np.nonzero(name!='')[0]);w=torch.tensor([(1 if M[i]['kind']=='match' else RULE['pile'])/np.sqrt(n[M[i]['id']]) for i in tr],dtype=torch.float32)
    x=X[:,133:];mx,sx=x[tr].mean(0),x[tr].std(0)+1e-6;full=np.c_[X,around(x,score,G,mx,sx)];mean,sd=full[tr].mean(0),full[tr].std(0)+1e-6;Z=lambda f:torch.from_numpy(((f-mean)/sd).astype('f4'));rng=np.random.default_rng(k+1)
    nets=[member(Z(full[tr]),y,w,len(names),100*(k+1)+s,lambda:Z(np.c_[X,around(x,score,G,mx,sx,rng)][tr])) for s in range(RULE['members'])]
    with torch.no_grad():p=sum(m(Z(full)).softmax(1) for m in nets).numpy()/len(nets)
    return dict(names=names,mean=mean,sd=sd,mx=mx,sx=sx,nets=[[t.numpy() for t in (m[1].weight.detach(),m[1].bias.detach(),m[4].weight.detach(),m[4].bias.detach())] for m in nets],p=np.c_[p[:,:4],p[:,4:].sum(1)],rows=len(tr),scenes=len({M[i]['id'] for i in tr}))
def pack(r,old):
    """The browser standardises every input once with the crop scale also used for likeness, so the
    scale of the neighbour part moves into the weights. Same function, other bookkeeping."""
    mean,sd=np.r_[r['mean'][:133],r['mx']],np.r_[r['sd'][:133],r['sx']];num=lambda a:json.loads(json.dumps(a.tolist()),parse_float=lambda v:float(f'{float(v):.6g}'));members=[]
    a=np.r_[sd/r['sd'][:325],1/r['sd'][325:]];b=np.r_[(mean-r['mean'][:325])/r['sd'][:325],-r['mean'][325:]/r['sd'][325:]]
    for W,B,V,C in r['nets']:members.append({'in':num(W*a),'inBias':num(B+W@b),'out':num(V),'outBias':num(C)})
    F,f=np.array(old['form']['weight']),np.array(old['form']['bias']);names=[n.replace('absent:','no ') for n in r['names']]
    return dict(version=2,inputs=dict(detector=5,query=128,crop=192),fit=dict(rows=r['rows'],scenes=r['scenes'],**RULE),scale=dict(mean=num(mean),inverse=num(1/sd)),scene=dict(temperature=RULE['temperature'],hidden=RULE['hidden'],names=names,members=members),form=dict(classes=old['form']['classes'],weight=num(F*sd),bias=num(f+F@mean)))
if __name__=='__main__':
    folds=sys.argv[1]=='--folds';out,old,*rest=sys.argv[2 if folds else 1:];assert rest and len(rest)%3==0,__doc__;M,X=load(rest);G=collections.defaultdict(list)
    for i,a in enumerate(M):G[a['id']].append(i)
    fit.data=(M,X,[np.array(v) for v in G.values()],np.array([max(a['p']) for a in M],'f4'))
    if folds:
        with ProcessPoolExecutor(4,mp_context=mp.get_context('fork')) as e:R=list(e.map(fit,range(5)))
        g=np.array([fold(a['author']) for a in M]);json.dump([dict(id=a['id'],i=a['i'],box=a['box'],p=a['p'],rival=a['rival'],identity=[round(float(v),5) for v in R[g[i]]['p'][i]]) for i,a in enumerate(M)],open(out,'w'));print(len(M),'candidates out of fold')
    else:
        r=fit(-1);b=json.dumps(pack(r,json.load(open(old))),separators=(',',':')).encode();pathlib.Path(out).write_bytes(b);np.savez(out+'.check.npz',p=r['p'],x=X);print(r['rows'],'rows',r['scenes'],'scenes',len(b),'bytes sha256',hashlib.sha256(b).hexdigest())
