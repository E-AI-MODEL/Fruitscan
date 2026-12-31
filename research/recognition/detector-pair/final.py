from pol import *
def report(f):
    V=list(views(f));P={'H0 shipped':lambda v:[p for p in v['ssd'] if p[1]>=.58],'new alone':lambda v:[p for p in v['neu'] if p[1]>=.58],'H1 joined':lambda v:v['pair']}
    for n,q in P.items():print(f"{n:12}",line(count(V,q)))
    return V,P
def full(f):
    V,P=report(f);table_=collections.defaultdict(dict);au=sorted({SET[x[0]]['author'] for x in V});ix={a:k for k,a in enumerate(au)};rng=np.random.default_rng(7);W=rng.multinomial(len(au),np.ones(len(au))/len(au),10000)
    per={}
    for n,q in P.items():
        m=collections.defaultdict(lambda:np.zeros(len(au)))
        for i,vw,kind,v,G in V:
            a=ix[SET[i]['author']];J,u=judge(q(v),G);S=[k for k,g in enumerate(G) if not g['group'] and g['part']>.9];m['right '+vw][a]+=len(u&set(S));m['items '+vw][a]+=len(S);m['wrong'][a]+=sum(j=='w' for _,j in J)
            for k in S:m[f"{vw} {G[k]['c']}"][a]+=k in u
            if vw=='filled' and kind=='solo':
                c=max(G,key=lambda g:(g['b'][2]-g['b'][0])*(g['b'][3]-g['b'][1]))['c'];m['name seen '+c][a]+=c in {p[0] for p,_ in J}
        per[n]=m
    for k in per['H0 shipped']:
        row=f"{k:22}"+' '.join(f"{n.split()[0]} {int(per[n][k].sum()):4}" for n in per)
        for n in('new alone','H1 joined'):d=per[n][k]-per['H0 shipped'][k];lo,hi=np.percentile(W@d,[2.5,97.5]);row+=f" | {n.split()[0]}-H0 {int(d.sum()):+4} [{lo:+.0f}, {hi:+.0f}]"
        print(row)
if __name__=='__main__':full(sys.argv[1])
