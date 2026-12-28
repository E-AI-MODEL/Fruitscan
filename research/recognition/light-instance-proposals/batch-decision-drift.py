"""Same exact crop bytes, compare identity admissions when only CLIP vector changes."""
import numpy as np,json,pathlib
from scipy.special import softmax
V=pathlib.Path('/tmp/eai-identity-vnext');R=pathlib.Path('/tmp/eai-light-proposals');C=pathlib.Path('/tmp/eai-light-cache/downstream');m=json.load(open(V/'eval-meta.json'));n=json.load(open(C/'previous-meta.json'));oldmask=json.load(open(V/'eval-mask-receipts.json'));newmask=json.load(open(C/'previous-mask-receipts.json'));idx={(r['scene'],tuple(r['bbox'])):r['index'] for r in m if r['dataset']=='phone-fresh'};ix=[(r['index'],idx[(r['scene'],tuple(r['bbox']))]) for r in n if (r['scene'],tuple(r['bbox']))in idx];D={'clip':512,'mobile':1280,'geom':39};old={k:np.fromfile(V/f'eval-{k}.f32',dtype='<f4').reshape(-1,d) for k,d in D.items()};new={k:np.fromfile(C/f'previous-{k}.f32',dtype='<f4').reshape(-1,d) for k,d in D.items()};out={}
for role in ('strongest','clip_geometry'):
 z=np.load(V/f'{role}-head.npz');variant=str(z['variant']);cl=z['classes'];cut=float(z['cut']);mg=float(z['margin']);rows=[]
 def predict(c,m,g):
  x=[c/(np.sqrt(2) if variant.startswith('fusion') else 1)]
  if variant.startswith('fusion'):x.append(m/np.sqrt(2))
  if variant.endswith('geometry'):x.append(np.clip((g-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(39)))
  p=softmax(np.concatenate(x)@z['coef'].T+z['intercept']);o=np.argsort(p)[::-1];best=str(cl[o[0]]);p1=float(p[o[0]]);margin=p1-float(p[o[1]]);return {'class':best,'prob':p1,'margin':margin,'accepted':best!='negative' and p1>=cut and margin>=mg}
 for i,j in ix:
  if not oldmask[j]['valid'] or not newmask[i]['valid']:continue
  a=predict(old['clip'][j],old['mobile'][j],old['geom'][j]);b=predict(new['clip'][i],old['mobile'][j],old['geom'][j]);c=predict(new['clip'][i],new['mobile'][i],new['geom'][i]);
  if (a['class'],a['accepted'])!=(b['class'],b['accepted']) or (a['class'],a['accepted'])!=(c['class'],c['accepted']):rows.append({'scene':n[i]['scene'],'same_bbox':n[i]['bbox'],'original':a,'clip_only_changed':b,'both_changed':c})
 out[role]={'same_crop_pairs':len(ix),'decision_changed_when_only_clip_changed':sum((r['original']['class'],r['original']['accepted'])!=(r['clip_only_changed']['class'],r['clip_only_changed']['accepted']) for r in rows),'decision_changed_with_both':sum((r['original']['class'],r['original']['accepted'])!=(r['both_changed']['class'],r['both_changed']['accepted']) for r in rows),'examples':rows}
(R/'batch-decision-drift.json').write_text(json.dumps(out,indent=2));print({k:{a:b for a,b in v.items() if a!='examples'} for k,v in out.items()})
