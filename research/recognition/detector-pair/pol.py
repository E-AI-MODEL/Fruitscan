from an import *
import itertools
def fuse(v,keep,alone,both,weak,mid=False):
    """keep: a shipped name stays unless the new detector gives that name there less than this.
    alone: a name of the new detector by itself. both, weak: the new one from `both` where the shipped one has the same name from `weak`."""
    S=[p for p in v['ssd'] if p[1]>=.58] or ([p for p in v['mid'] if p[1]>=.58] if mid else []);N=v['neu'];o=[]
    same=lambda p,Q:max((q[1] for q in Q if q[0]==p[0] and iou(xy(p),xy(q))>=.5),default=0)
    for p in S:
        n=same(p,N)
        if n>=keep:o.append([p[0],max(p[1],n)]+p[2:])
    for p in N:
        if p[1]>=alone or p[1]>=both and same(p,v['ssd'])>=weak:
            if all(iou(xy(p),xy(q))<.5 for q in o):o.append(p)
    return o
def count(V,pol):
    c=collections.Counter()
    for i,vw,kind,v,G in V:
        J,u=judge(pol(v),G);S=[k for k,g in enumerate(G) if not g['group'] and g['part']>.9];c[vw,'n']+=len(S);c[vw,'r']+=len(u&set(S));c['held']+=sum(G[k]['held'] for k in u);c[vw,kind,'w']+=sum(j=='w' for _,j in J)
        for k in u&set(S):c[vw,G[k]['c']]+=1
        if vw=='filled' and kind=='solo':c['cat']+=max(G,key=lambda g:(g['b'][2]-g['b'][0])*(g['b'][3]-g['b'][1]))['c'] in {p[0] for p,_ in J}
    c['w']=sum(x for k,x in c.items() if k[-1]=='w');return c
line=lambda c:f"whole {c['whole','r']} filled {c['filled','r']} cat {c['cat']} held {c['held']} wrong {c['w']} (whole fruit/look/plain {c['whole','solo','w']}/{c['whole','look','w']}/{c['whole','plain','w']}, filled {c['filled','solo','w']}/{c['filled','look','w']})"
if __name__=='__main__':
    V=list(views('dev.json'));A=count(V,lambda v:fuse(v,0,9,9,9));M=count(V,lambda v:fuse(v,0,9,9,9,True));print('shipped      ',line(A));print('shipped page ',line(M));print('new          ',line(count(V,lambda v:[p for p in v['neu'] if p[1]>=.58])));print('union        ',line(count(V,lambda v:fuse(v,0,.58,9,9))))
    R=[]
    for keep,alone,both,weak in itertools.product((0,.1,.2,.3,.35),(9,.58,.66,.74,.82),(9,.3,.4,.5),(.2,.3,.4)):
        if both==9 and weak!=.2:continue
        c=count(V,lambda v:fuse(v,keep,alone,both,weak));R.append((c['whole','r']+c['filled','r'],c['w'],(keep,alone,both,weak),c))
    print('no bucket worse than shipped in right, not more wrong in total:')
    ok=[r for r in R if r[1]<=A['w'] and r[3]['filled','r']>=A['filled','r'] and r[3]['whole','r']>=A['whole','r']]
    for r in sorted(ok,key=lambda r:-r[0])[:14]:print(r[2],line(r[3]))
