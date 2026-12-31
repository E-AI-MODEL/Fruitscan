# score.py: per detector and view, what is named right and what is named wrong. Matching per photo, strongest first, IoU >= .5.
import json,sys,collections
O=('Apple','Banana','Orange','Carrot');SET={r['id']:r for r in json.load(open('set.json'))}
FAM={'apple':'Apple','banana':'Banana','orange':'Orange','carrot':'Carrot'}
def iou(a,b):
    u=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return u/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-u+1e-9)
def inside(a,b):
    u=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return u/((a[2]-a[0])*(a[3]-a[1])+1e-9)
def merge(views):
    d=sorted([p for v in views for p in v],key=lambda a:-a[1]);k=[]
    for a in d:
        A=(a[2],a[3],a[2]+a[4],a[3]+a[5])
        if all(iou(A,(b[2],b[3],b[2]+b[4],b[3]+b[5]))<.5 for b in k):k.append(a)
    return k
def judge(r,w,h,pred,thr):
    """right (all / held), wrong: names on a known other thing or on nothing annotated, unknown: in a pile"""
    G=[dict(b,px=(b['box'][0]*w,b['box'][1]*h,b['box'][2]*w,b['box'][3]*h)) for b in r['boxes'] if b['label'] in O and not b['depiction']];used=set();right=held=wrong=pile=0;W=[]
    for p in pred:
        if p[1]<thr:continue
        A=(p[2],p[3],p[2]+p[4],p[3]+p[5]);L=FAM[p[0]];c=[(iou(A,g['px']),k) for k,g in enumerate(G) if not g['group'] and g['label']==L and k not in used];m=max(c,default=(0,0))
        if m[0]>=.5:used.add(m[1]);right+=1;held+=bool(G[m[1]].get('held'));continue
        # In or on an annotated item or pile of that same product: not counted either way.
        if any(g['label']==L and (inside(A,g['px'])>.5 or inside(g['px'],A)>.5) for g in G):pile+=1;continue
        wrong+=1;W.append(p)
    return right,held,wrong,pile,W
def totals(P,view,thr,split,kinds=('target','other-produce','no-produce'),J=None):
    T=collections.Counter();W=[]
    for i,r in SET.items():
        if r['split']!=split or i not in P:continue
        w,h=J[i]['w'],J[i]['h'];v=P[i];q=v.get(view,[]) if view!='all' else merge(v.values());a,b,c,d,x=judge(r,w,h,q,thr);k=r['kind'];T[k+' photos']+=1;T['right']+=a;T['held']+=b;T['pile']+=d;T['wrong '+k]+=c;T['wrong photos '+k]+=c>0;W+=[(i,*p) for p in x]
        for g in r['boxes']:
            if g['label'] in O and not g['depiction'] and not g['group']:T['targets']+=1;T['held targets']+=bool(g.get('held'))
    return T,W
