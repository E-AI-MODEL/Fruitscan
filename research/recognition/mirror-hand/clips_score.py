import json,sys,numpy as np
W='/tmp/claude-0/s/040202525778/scratchpad/';SET={r['id']:r for r in json.load(open(W+'mh/set.json'))};NL={'Apple':'Appel','Banana':'Banaan','Orange':'Sinaasappel','Carrot':'Wortel'}
def score(f):
    out={}
    for i,r in json.load(open(f)).items():
        if r.get('error') or r.get('state','ready')!='ready' or not r['log']: out[i]=None;continue
        held=[b for b in SET[i]['boxes'] if b.get('held') and b['label'] in NL];allb=[b for b in SET[i]['boxes'] if b['label'] in NL]
        inside=lambda b,x,y,m=.03:b['box'][0]-m<=x<=b['box'][2]+m and b['box'][1]-m<=y<=b['box'][3]+m
        L=r['log'];t=np.array([a for a,_ in L]);dt=np.diff(np.append(t,t[-1]+80));T=dt.sum();good=np.zeros(len(L));wrong=np.zeros(len(L));cond=np.zeros(len(L));ids=[];first=None;gaps=0;was=False
        for k,(a,it) in enumerate(L):
            g=[o for o in it if any(NL[b['label']]==o[1] and inside(b,o[2],o[3]) for b in held)]
            w=[o for o in it if not any(NL[b['label']]==o[1] and inside(b,o[2],o[3]) for b in allb)]
            good[k]=bool(g);wrong[k]=bool(w);cond[k]=any(o[4] for o in g)
            if g:
                first=a if first is None else first
                if not ids or g[0][0] not in ids:ids.append(g[0][0])
            if was and not g:gaps+=1
            was=bool(g)
        out[i]=dict(good=(good*dt).sum()/T,wrong=(wrong*dt).sum()/T,cond=(cond*dt).sum()/T,first=first,ids=len(ids),gaps=gaps,load=r.get('load',0),fit=sum(len(o)>5 and o[5] for _,it in L for o in it)/max(1,len(L)),long=max(r.get('long') or [0]),busy=sum(r.get('long') or [0])/max(1,t[-1]))
    return out
if __name__=='__main__':
    for f in sys.argv[1:]:
        o=score(f);v=[x for x in o.values() if x];m=lambda k:np.mean([x[k] for x in v]);F=[x['first'] for x in v if x['first'] is not None]
        print(f"{f:14} clips {len(v)}/{len(o)} right name {m('good'):.0%} of time, ever {len(F)}, first median {np.median(F) if F else None} ms, wrong {m('wrong'):.1%} (in {sum(x['wrong']>0 for x in v)}), colour part {m('cond'):.0%}, ids/named {np.mean([x['ids'] for x in v if x['ids']]) if F else 0:.2f}, gaps {sum(x['gaps'] for x in v)}, load {np.median([x['load'] for x in v]):.0f}, fit {m('fit'):.0%}, longest block median {np.median([x['long'] for x in v]):.0f} worst {max([x['long'] for x in v] or [0]):.0f}, busy {m('busy'):.0%}")
