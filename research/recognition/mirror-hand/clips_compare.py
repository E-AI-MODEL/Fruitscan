import sys,json;from clips_score import *
def cmp(a,b):
    A,B=score(a),score(b);I=[i for i in A if A[i] and B.get(i)];au=sorted({SET[i]['author'] for i in I});ix={x:k for k,x in enumerate(au)};W_=np.random.default_rng(5).multinomial(len(au),np.ones(len(au))/len(au),10000)
    n=np.zeros(len(au));print(a,b,len(I),'clips',len(au),'authors')
    for i in I:n[ix[SET[i]['author']]]+=1
    for k in('good','cond','fit'):
        d=np.zeros(len(au))
        for i in I:d[ix[SET[i]['author']]]+=B[i][k]-A[i][k]
        s=(W_@d)/(W_@n);print(f"  {k}: {np.mean([A[i][k] for i in I]):.3f} -> {np.mean([B[i][k] for i in I]):.3f}  {d.sum()/n.sum():+.3f} [{np.percentile(s,2.5):+.3f}, {np.percentile(s,97.5):+.3f}]")
    for K in('Apple','Banana','Orange','Carrot'):
        J=[i for i in I if any(b_.get('held') and b_['label']==K for b_ in SET[i]['boxes'])];print('  ',K,len(J),*(f"{np.mean([S[i]['good'] for i in J]):.2f}" for S in(A,B)) if J else '')
for x in('testA.json testH0.json','sHW.json sHH0.json'):cmp(*x.split())
