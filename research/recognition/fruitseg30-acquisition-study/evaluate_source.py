"""Frozen new acquisition-family holdout: paired baseline/candidate, no gate selection."""
import pathlib,json,collections,numpy as np,hashlib
from scipy.special import softmax
R=pathlib.Path('/tmp/eai-fruitseg-vnext');W=pathlib.Path('/tmp/eai-light-cache/fruitseg-vnext');rows=json.load(open(W/'validation-meta.json'));assert len(rows)==76;Y=np.array([r['label'] for r in rows]);X={k:np.fromfile(W/f'validation-{k}.f32',dtype='<f4').reshape(len(rows),d) for k,d in [('clip',512),('mobile',1280),('geom',39)]}
report={}
for key in ('previous_actual_aligned','new_actual_aligned'):
 z=np.load(R/'heads'/f'{key}-head.npz');v=str(z['variant']);s=[X['clip']/(np.sqrt(2) if v=='fusion-geometry' else 1)]
 if v=='fusion-geometry':s.append(X['mobile']/np.sqrt(2))
 s.append(np.clip((X['geom']-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(39)));p=softmax(np.concatenate(s,axis=1)@z['coef'].T+z['intercept'],axis=1);o=np.argsort(p,axis=1)[:,::-1];best=z['classes'][o[:,0]];a=p[np.arange(len(p)),o[:,0]];margin=a-p[np.arange(len(p)),o[:,1]];valid=X['geom'][:,0]==1;accept=(best!='negative')&(a>=float(z['cut']))&(margin>=float(z['margin']))&valid;good=accept&(best==Y)
 def score(ix):return {'rows':int(ix.sum()),'valid_foreground':int((valid&ix).sum()),'accepted':int((accept&ix).sum()),'correct_supported':int((good&ix).sum()),'wrong_accepted':int((accept&~good&ix).sum()),'negative_accepted':int((accept&(Y=='negative')&ix).sum()),'supported_unaccepted':int((~accept&(Y!='negative')&ix).sum())}
 groups={c:score(np.array([r['source_class']==c for r in rows])) for c in sorted(set(r['source_class'] for r in rows))}
 report[key]={'all':score(np.ones(len(rows),bool)),'groups':groups,'rows':[dict(source_index=r['source_index'],source_class=r['source_class'],truth=r['label'],label=str(b),score=float(v),margin=float(m),accepted=bool(ac),valid_foreground=bool(va)) for r,b,v,m,ac,va in zip(rows,best,a,margin,accept,valid)]};print(key,report[key]['all'],groups)
(R/'validation-results.json').write_text(json.dumps(report,indent=2))
