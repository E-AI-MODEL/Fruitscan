import json,pathlib,collections,statistics
from score_strategies import R,V,T,merge,iou
own={r['scene']:r for r in json.load(open(R/'own-evaluation.json'))['votes']['rows'] if r['dataset']=='oi'};raw=json.load(open(R/'tile-oi-raw.json'));d={(r['scene'],r['strategy']):r for r in raw};strategies={};summary={}
for role in ('full640','full480','votes','full480+votes'):
 rows=[];st=collections.Counter();lat=[]
 for scene,g in own.items():
  ps=[];ms=0
  if role!='votes':
   key='full640' if role=='full640' else 'full480';r=d[(scene,key)];ps=[dict(p,origin='dfine-'+key) for p in r['proposals']];ms+=r['detector_ms']
  if 'votes' in role:
   ps=merge([ps,[dict(p,origin='own-votes',detector_score=p['score'],original_label='class-independent') for p in g['proposals']]]);ms+=g['inference_ms']+g['decode_ms']
  pos=[t for t in g['targets'] if t['label'] in T];negative=[t for t in g['targets'] if t['label'] not in T];lat.append(ms);st['images']+=1;st['supported']+=len(pos);st['negative']+=len(negative);st['proposals']+=len(ps)
  pairs=sorted([(iou(t['bbox'],p['bbox']),i,j) for i,t in enumerate(g['targets']) for j,p in enumerate(ps) if iou(t['bbox'],p['bbox'])>=.5],reverse=True);u=set();v=set()
  for _,i,j in pairs:
   if i in u or j in v:continue
   u.add(i);v.add(j);st['supported_matched' if g['targets'][i]['label'] in T else 'negative_matched']+=1
  st['unknown_proposals']+=len(ps)-len(v)
  for i,t in enumerate(g['targets']):
   bb=t['bbox'];small=(bb[2]-bb[0])*(bb[3]-bb[1])<.025*g['width']*g['height'];
   if small and t['label'] in T:st['small_supported']+=1;st['small_matched']+=int(i in u)
  rows.append({'scene':scene,'proposals':ps,'detector_ms':ms})
 strategies[role]=rows;summary[role]=dict(st,median_ms=statistics.median(lat));print(role,summary[role])
(R/'strategy-oi-proposals.json').write_text(json.dumps(strategies,indent=2));(R/'strategy-oi-summary.json').write_text(json.dumps(summary,indent=2))
