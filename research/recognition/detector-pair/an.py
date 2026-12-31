import json,sys,numpy as np,collections
W='/tmp/claude-0/s/040202525778/scratchpad/so/';SET={r['id']:r for f in('mhset.json','set.json') for r in json.load(open(W+f))};F=('Apple','Banana','Orange','Carrot')
def iou(a,b):
    w=min(a[2],b[2])-max(a[0],b[0]);h=min(a[3],b[3])-max(a[1],b[1])
    return w*h/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-w*h) if w>0 and h>0 else 0
xy=lambda p:(p[2],p[3],p[2]+p[4],p[3]+p[5])
def cover(a,b):
    w=min(a[2],b[2])-max(a[0],b[0]);h=min(a[3],b[3])-max(a[1],b[1]);return w*h/((a[2]-a[0])*(a[3]-a[1])) if w>0 and h>0 else 0
def views(f):
    for i,r in json.load(open(W+f)).items():
        if r.get('error'):continue
        for k,v in enumerate(r['views']):
            x,y,w,h=v['view'];G=[]
            for b in SET[i]['boxes']:
                if b[0] not in F or b[8]:continue
                q=(b[1]*r['w'],b[2]*r['h'],b[3]*r['w'],b[4]*r['h']);c=(max(q[0],x),max(q[1],y),min(q[2],x+w),min(q[3],y+h))
                if c[2]>c[0] and c[3]>c[1]:G.append(dict(c=b[0].lower(),b=c,part=cover(q,(x,y,x+w,y+h)),group=b[7],held=len(b)>9 and b[9]))
            yield i,('whole' if k==0 else 'filled'),SET[i]['kind'],v,G
def judge(P,G):
    """right / pile / wrong per proposal, strongest first"""
    used=set();o=[]
    for p in sorted(P,key=lambda p:-p[1]):
        A=xy(p);m=max(((iou(A,g['b']),k) for k,g in enumerate(G) if g['c']==p[0] and not g['group'] and k not in used),default=(0,0))
        if m[0]>=.5:used.add(m[1]);o.append((p,'r'))
        elif any(g['c']==p[0] and (cover(A,g['b'])>.5 or cover(g['b'],A)>.5) for g in G):o.append((p,'p'))
        else:o.append((p,'w'))
    return o,used
def table(f,policies):
    V=list(views(f));out={}
    for n,pol in policies.items():
        c=collections.Counter()
        for i,vw,kind,v,G in V:
            J,u=judge(pol(v),G);S=[k for k,g in enumerate(G) if not g['group'] and g['part']>.9];c[vw,kind,'n']+=1;c[vw,kind,'items']+=len(S);c[vw,kind,'right']+=len(u&set(S));c[vw,kind,'wrong']+=sum(j=='w' for _,j in J);c[vw,kind,'wrongviews']+=any(j=='w' for _,j in J)
            for k in S:c[vw,'k',G[k]['c'],'n']+=1;c[vw,'k',G[k]['c'],'r']+=k in u
            want={g['c'] for g in G};got={p[0] for p,_ in J}
            if vw=='filled' and kind=='solo':
                main=max(G,key=lambda g:(g['b'][2]-g['b'][0])*(g['b'][3]-g['b'][1]))['c'];c['cat',main,'n']+=1;c['cat',main,'r']+=main in got
        out[n]=c
    for n,c in out.items():
        print(f"{n:34}",' | '.join(f"{vw} {k}: "+(f"{c[vw,k,'right']}/{c[vw,k,'items']} " if k=='solo' else '')+f"wrong {c[vw,k,'wrong']} in {c[vw,k,'wrongviews']}/{c[vw,k,'n']}" for vw in('whole','filled') for k in('solo','look','plain') if c[vw,k,'n']))
        print(' '*10,'whole',{k:f"{c['whole','k',k,'r']}/{c['whole','k',k,'n']}" for k in('apple','banana','orange','carrot')},'filled, category seen',{k:f"{c['cat',k,'r']}/{c['cat',k,'n']}" for k in('apple','banana','orange','carrot')})
    return out,V
