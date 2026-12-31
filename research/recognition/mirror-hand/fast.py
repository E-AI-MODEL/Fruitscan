import json,glob,numpy as np
from score import SET,O,judge,merge,FAM
J=json.load(open('ssd.json'))
def load():
    M={k:{i:J[i][k] for i in J} for k in('ssd','efficientdet_lite0','efficientdet_lite2')}
    for f in sorted({f[:-2] for f in glob.glob('d*.json.?')}):
        d={};[d.update(json.load(open(g))) for g in glob.glob(f+'.?')];M['dfine-n '+f[1:-5]]=d
    return M
KIND=('target','other-produce','no-produce')
def rows(P,view,split):
    """each proposal once: score, verdict (r right, h right and held, w wrong, p pile), kind, photo"""
    R=[]
    for i,r in SET.items():
        if r['split']!=split or i not in P:continue
        q=P[i].get(view,[]) if view!='all' else merge(P[i].values());q=sorted(q,key=lambda a:-a[1]);w,h=J[i]['w'],J[i]['h'];prev=(0,0,0,0)
        # Strongest first, so the verdict of one does not depend on the threshold below it.
        G=judge_each(r,w,h,q);R+=[(p[1],g,r['kind'],i,p) for p,g in zip(q,G)]
    return R
def judge_each(r,w,h,q):
    from score import iou,inside
    G=[dict(b,px=(b['box'][0]*w,b['box'][1]*h,b['box'][2]*w,b['box'][3]*h)) for b in r['boxes'] if b['label'] in O and not b['depiction']];used=set();out=[]
    for p in q:
        A=(p[2],p[3],p[2]+p[4],p[3]+p[5]);L=FAM[p[0]];c=[(iou(A,g['px']),k) for k,g in enumerate(G) if not g['group'] and g['label']==L and k not in used];m=max(c,default=(0,0))
        if m[0]>=.5:used.add(m[1]);out.append('h' if G[m[1]].get('held') else 'r')
        elif any(g['label']==L and (inside(A,g['px'])>.5 or inside(g['px'],A)>.5) for g in G):out.append('p')
        else:out.append('w')
    return out
def tot(split):
    g=[b for r in SET.values() if r['split']==split for b in r['boxes'] if b['label'] in O and not b['depiction'] and not b['group']];return len(g),sum(bool(b.get('held')) for b in g)
def at(R,t):
    k=[x for x in R if x[0]>=t];c=lambda v:sum(x[1]==v for x in k);w=[sum(x[1]=='w' and x[2]==q for x in k) for q in KIND];return dict(held=c('h'),right=c('h')+c('r'),wrong=w,photos=len({x[3] for x in k if x[1]=='w'}))
def show(n,v,t,a,N):return f"{n:19s} {v:5s}@{t:.2f}  held {a['held']:2d}/{N[1]}  all {a['right']:3d}/{N[0]}  wrong {'+'.join(map(str,a['wrong']))}={sum(a['wrong'])} in {a['photos']} photos"
def match(R,b):
    for t in np.arange(.15,.97,.01):
        a=at(R,t)
        if sum(a['wrong'])<=sum(b['wrong']) and a['wrong'][2]<=b['wrong'][2]:return round(float(t),2),a
    return .97,at(R,.97)
if __name__=='__main__':
    M=load();N=tot('dev')
    for v in('full','all'):
        B=at(rows(M['ssd'],v,'dev'),.58);print(show('ssd',v,.58,B,N))
        for n in M:
            R=rows(M[n],v,'dev');t,a=match(R,B);print('  ',show(n,v,t,a,N))
