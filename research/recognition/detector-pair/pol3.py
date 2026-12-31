from pol2 import *
def size(v,p):return p[4]*p[5]/(v['view'][2]*v['view'][3])
def rule(v,keep,both,weak,small,alone,big=9):
    """small: below this share of the picture the new detector may name by itself from `alone`; above it from `big`"""
    S=[p for p in v['ssd'] if p[1]>=.58];N=v['neu'];o=[];same=lambda p,Q:max((q[1] for q in Q if q[0]==p[0] and iou(xy(p),xy(q))>=.5),default=0)
    for p in S:
        n=same(p,N)
        if n>=keep:o.append([p[0],max(p[1],n)]+p[2:])
    for p in N:
        if (p[1]>=(alone if size(v,p)<small else big) or p[1]>=both and same(p,v['ssd'])>=weak) and all(iou(xy(p),xy(q))<.5 for q in o):o.append(p)
    return o
if __name__=='__main__':
    V=list(views('dev.json'));H=list(views('mhdev.json'));print('names of the new one alone (>=.58, shipped <.3 there), by size: right pile wrong')
    c=collections.Counter()
    for D,nm in((V,'fruit'),(H,'people')):
        for i,vw,kind,v,G in D:
            for p,j in judge([p for p in v['neu'] if p[1]>=.58],G)[0]:
                if max((q[1] for q in v['ssd'] if q[0]==p[0] and iou(xy(p),xy(q))>=.5),default=0)<.3:
                    a=size(v,p);c[nm,min(k for k in(.01,.02,.04,.08,.16,1.1) if a<k),j]+=1
    for nm in('fruit','people'):print(nm,{a:tuple(c[nm,a,j] for j in 'rpw') for a in(.01,.02,.04,.08,.16,1.1)})
    A=count(V,lambda v:fuse(v,0,9,9,9));R=[]
    for keep,weak,small,alone,big in itertools.product((.2,.3),(.4,.5),(0,.02,.04,.08),(.58,.66,.74),(9,.82)):
        if small==0 and alone!=.58:continue
        k=(keep,.5,weak,small,alone,big);a=count(V,lambda v:rule(v,*k));b=count(H,lambda v:rule(v,*k));R.append((a['whole','r']+a['filled','r']+b['whole','r'],k,a,b))
    print('shipped',line(A),'| people',line(count(H,lambda v:fuse(v,0,9,9,9))));print('new',line(count(V,lambda v:[p for p in v['neu'] if p[1]>=.58])))
    for r in sorted(R,key=lambda r:-r[0]):
        a,b=r[2],r[3]
        if a['w']+b['w']<=178 and a['filled','r']>=271:print(r[1],line(a),'| people',b['whole','r'],b['held'],b['w'])
