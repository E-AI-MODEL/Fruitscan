# wrong.py: per clip every stretch of a wrong label: kind, item number, begin, duration (ms), from the raw logs.
import json,sys,numpy as np;from clips_score import SET,NL
def runs(f):
    out={}
    for i,r in json.load(open(f)).items():
        if r.get('error') or not r['log']:continue
        allb=[b for b in SET[i]['boxes'] if b['label'] in NL];ins=lambda b,x,y,m=.03:b['box'][0]-m<=x<=b['box'][2]+m and b['box'][1]-m<=y<=b['box'][3]+m
        L=r['log'];t=[a for a,_ in L]+[L[-1][0]+80];ep=[];op={}
        for k,(a,it) in enumerate(L):
            now={(o[0],o[1]) for o in it if not any(NL[b['label']]==o[1] and ins(b,o[2],o[3]) for b in allb)}
            for q in now:op.setdefault(q,a)
            for q in [q for q in op if q not in now]:ep.append((q[0],q[1],op.pop(q),a))
        for q,s in op.items():ep.append((q[0],q[1],s,t[-1]))
        out[i]=[dict(id=a,label=b,begin=round(s),ms=round(e-s)) for a,b,s,e in ep]
    return out
if __name__=='__main__':
    for f in sys.argv[1:]:
        o=runs(f);e=[x for v in o.values() for x in v];d=[x['ms'] for x in e];tot=sum(json.load(open(f))[i]['log'][-1][0]-json.load(open(f))[i]['log'][0][0] for i in o)
        print(f"{f:12} clips {len(o)}, with wrong {sum(bool(v) for v in o.values())}, wrong items {len({(i,x['id']) for i,v in o.items() for x in v})}, stretches {len(e)}, total {sum(d)/1000:.1f} s of {tot/1000:.0f}, median {np.median(d) if d else 0:.0f} longest {max(d or [0])} ms")
        for i,v in o.items():
            if v:print('    ',i,SET[i]['kind'],[(x['id'],x['label'],x['begin'],x['ms']) for x in v])
