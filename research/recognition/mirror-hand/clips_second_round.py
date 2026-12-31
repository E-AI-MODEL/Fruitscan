import json,numpy as np;from clips_wrong import runs;from clips_score import score,SET
def boot(I,d):
    au=sorted({SET[i]['author'] for i in I});ix={a:k for k,a in enumerate(au)};x=np.zeros(len(au));n=np.zeros(len(au))
    for i,v in zip(I,d):x[ix[SET[i]['author']]]+=v;n[ix[SET[i]['author']]]+=1
    W=np.random.default_rng(5).multinomial(len(au),np.ones(len(au))/len(au),10000);return np.percentile((W@x)/(W@n),[2.5,97.5])
for e,a,b in(('mirror','A','F'),('page','W','F')):
    p='m' if e=='mirror' else 's';X,Y=runs(f'n2{p}{a}.json'),runs(f'n2{p}{b}.json');I=[i for i in X if i in Y];print(e,'new negatives',len(I))
    for n,Q in((a,X),(b,Y)):
        z=[x for i in I for x in Q[i]];print('  ',n,f"wrong {sum(x['ms'] for x in z)/1000:.1f} s, clips {sum(bool(Q[i]) for i in I)}, items {len({(i,x['id']) for i in I for x in Q[i]})}, stretches {len(z)}, median {np.median([x['ms'] for x in z]) if z else 0:.0f}, longest {max([x['ms'] for x in z] or [0])}")
    d=[(sum(x['ms'] for x in Y[i])-sum(x['ms'] for x in X[i]))/1000 for i in I];lo,hi=boot(I,d);print(f"   difference per clip {np.mean(d):+.2f} s [{lo:+.2f}, {hi:+.2f}]")
    A,B=score(f't2{p}{a}.json'),score(f't2{p}{b}.json');I=[i for i in A if A[i] and B.get(i)];wa,wb=runs(f't2{p}{a}.json'),runs(f't2{p}{b}.json');print(e,'held',len(I),'wrong s',sum(x['ms'] for q in wa.values() for x in q)/1000,'->',sum(x['ms'] for q in wb.values() for x in q)/1000,'gaps',sum(A[i]['gaps'] for i in I),'->',sum(B[i]['gaps'] for i in I),'more than one number',sum(A[i]['ids']>1 for i in I),'->',sum(B[i]['ids']>1 for i in I))
    for k in('good','cond','fit'):d=[B[i][k]-A[i][k] for i in I];lo,hi=boot(I,d);print(f"   {k} {np.mean([A[i][k] for i in I]):.3f} -> {np.mean([B[i][k] for i in I]):.3f}  {np.mean(d):+.3f} [{lo:+.3f}, {hi:+.3f}]")
    J=[i for i in I if any(q.get('held') and q['label']=='Banana' for q in SET[i]['boxes'])];print('   bananas',len(J),f"{np.mean([A[i]['good'] for i in J]):.2f} -> {np.mean([B[i]['good'] for i in J]):.2f}")
    f=[(A[i]['first'],B[i]['first']) for i in I if A[i]['first'] is not None and B[i]['first'] is not None];fa=[A[i]['first'] for i in I if A[i]['first'] is not None];fb=[B[i]['first'] for i in I if B[i]['first'] is not None];print(f"   first name: median {np.median(fa):.0f} -> {np.median(fb):.0f}, p95 {np.percentile(fa,95):.0f} -> {np.percentile(fb,95):.0f}, paired median {np.median([y-x for x,y in f]):+.0f} (n {len(f)}), longest block {max(x['long'] for x in A.values() if x)} -> {max(x['long'] for x in B.values() if x)}")
