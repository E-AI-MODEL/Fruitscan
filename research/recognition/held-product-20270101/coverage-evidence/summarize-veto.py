import collections,hashlib,json,statistics,sys
from pathlib import Path
import numpy as np
p=Path(sys.argv[1]);params=json.loads(Path(sys.argv[2]).read_text());output=Path(sys.argv[3]);raw=json.loads(p.read_text())
assert len(raw)==84 and len(set(r['id'] for r in raw))==20
def counts(rows):
 return {truth:{'kept':sum(q['truth']==truth and not q['veto'] for _,q in rows),'vetoed':sum(q['truth']==truth and bool(q['veto']) for _,q in rows)} for truth in ['correct','wrong','unmatched']}
summary={}
for k in ['shipped','other']:
 rows=[(r['id'],q) for r in raw for q in r[k] if q.get('eligible')]
 summary[k]={'eligible':len(rows),'counts':counts(rows),'by_class':{c:counts([(i,q) for i,q in rows if q['class']==c]) for c in ['apple','banana','orange']},'veto_by_case':[{'case':i,'predicted':q['class'],'truth':q['truth'],'contradiction':q['veto']['label'],'score':q['veto']['score'],'targetScore':q['veto']['targetScore']} for i,q in rows if q['veto']],'calculation_ms_median':statistics.median(q['calcMs'] for _,q in rows),'calculation_ms_p95':float(np.quantile([q['calcMs'] for _,q in rows],.95))}
 # Clearly retrospective threshold, no new independent test and no runtime installation.
 a=[(i,q) for i,q in rows if q['class']=='apple'];v=[(i,{**q,'veto':q['veto'] if q['veto'] and q['veto']['score']>=.8 else None}) for i,q in a]
 summary[k]['retrospective_apple_only_score_0_8']=counts(v)
parity=[q['parity'] for r in raw for k in ['shipped','other'] for q in r[k] if 'parity' in q];z=(np.array([i['features'] for i in parity],dtype='float32')-params['mean'])/params['scale'];l=z@np.array(params['coef']).T+params['intercept'];l-=l.max(1,keepdims=True);s=np.exp(l);s/=s.sum(1,keepdims=True)
delta=float(np.max(np.abs(s-np.array([[i['scores'][c] for c in params['classes']] for i in parity]))));assert delta<=1e-10
output.write_text(json.dumps({'scope':'development only, 20 reused photos; repeated whole and hand crops at 0/4 seconds; detector workers evaluated separately, views are not independent; wrong on negative photos or different target bbox IoU>=.5; correct requires same-name box IoU>=.5, unmatched retained separately; carrot has no trained veto; eligible scores >=.58, internal crop-edge truncations excluded','raw_sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'params_sha256':hashlib.sha256(Path(sys.argv[2]).read_bytes()).hexdigest(),'views':len(raw),'photos':len(set(r['id'] for r in raw)),'browser_python_parity':{'cases':len(parity),'max_abs_score_difference':delta},'summary':summary},indent=2)+'\n')
