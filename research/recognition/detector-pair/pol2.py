from pol import *
import math,os
lg=lambda s:math.log(max(s,.02)/(1-min(max(s,.02),.98)))
def mix(v,w,t,floor=.05):
    A=v['ssd'];N=v['neu'];o=[];used=set();C=[]
    for p in N:
        m=max(((q[1],k) for k,q in enumerate(A) if q[0]==p[0] and iou(xy(p),xy(q))>=.5),default=(floor,None));used.add(m[1]);C.append([p[0],w*lg(p[1])+(1-w)*lg(m[0])]+(p[2:]))
    for k,q in enumerate(A):
        if k not in used:C.append([q[0],w*lg(.03)+(1-w)*lg(q[1])]+q[2:])
    for p in sorted(C,key=lambda p:-p[1]):
        if p[1]>=t and all(iou(xy(p),xy(q))<.5 for q in o):o.append(p)
    return o
if __name__=='__main__':
    V=list(views('dev.json'));A=count(V,lambda v:fuse(v,0,9,9,9));H=list(views('mhdev.json')) if os.path.exists('/tmp/claude-0/s/040202525778/scratchpad/so/mhdev.json') else None
    if H:B=count(H,lambda v:fuse(v,0,9,9,9));print('people: shipped',line(B));print('people: new    ',line(count(H,lambda v:[p for p in v['neu'] if p[1]>=.58])))
    for k in((.3,.82,.5,.4),(.2,9,.5,.4),(.2,9,.5,.3),(.3,9,.5,.3)):print(k,line(count(V,lambda v:fuse(v,*k))),'| people',line(count(H,lambda v:fuse(v,*k))) if H else '')
    for w in(.3,.4,.5,.6,.7):
        best=None
        for t in np.arange(-1.6,1.2,.05):
            c=count(V,lambda v:mix(v,w,t))
            if c['w']<=A['w']:best=(round(float(t),2),c);break
        print('mix',w,best[0],line(best[1]),'| people',line(count(H,lambda v:mix(v,w,best[0]))) if H else '')
