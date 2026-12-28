"""Offline replay of a deterministic one-extra-tile policy using observed current-frame coordinates.
The precomputed tile result is accessed only after selection; no labels or other tile results determine choice.
"""
import pathlib,json,collections,statistics,math
from score_strategies import R,V,T,merge,iou,coverage

def choose(full,votes,W,H):
 half=[(0,0,W,.62*H),(0,.38*H,W,H)] if H>=W else [(0,0,.62*W,H),(.38*W,0,W,H)]
 # Proposal-center information is not identity. Count uncovered independent votes in each tile.
 # Only a one-tile request is admitted when two or more distinct uncovered votes lie inside it.
 unmatched=[p for p in votes if not any(iou(p['bbox'],q['bbox'])>=.25 for q in full)]
 tally=[]
 for b in half:
  hits=[]
  for p in unmatched:
   x,y=(p['bbox'][0]+p['bbox'][2])/2,(p['bbox'][1]+p['bbox'][3])/2
   if b[0]<=x<=b[2] and b[1]<=y<=b[3]:hits.append(p)
  tally.append((len(hits),sum(float(p['score']) for p in hits)))
 best=max(range(2),key=lambda i:(tally[i][0],tally[i][1],-i));return (best if tally[best][0]>=2 else None),tally

def run(split):
 ann0=json.load(open(V/'phone-annotations.json' if split=='previous' else R/'phone-annotations.json'));ann={split+':'+a['file']:a for a in ann0 if a['points'] and not a.get('excluded')};raw=json.load(open(R/f'tile-{split}-raw.json'));full={r['scene']:r for r in raw if r['strategy']=='full480'};tiles={(r['scene'],r['tile']):r for r in raw if r['strategy']=='halves480'};own={r['scene']:r for r in json.load(open(R/'own-evaluation.json'))['votes']['rows'] if r['dataset']==split};rows=[];details=[]
 for scene,a in ann.items():
  f=full[scene];v=own[scene];wp=[dict(p,origin='own-votes',detector_score=p['score'],original_label='class-independent') for p in v['proposals']];fp=[dict(p,origin='dfine-full480') for p in f['proposals']];selection,tally=choose(fp,wp,a['width'],a['height']);lat=f['detector_ms']+v['inference_ms']+v['decode_ms'];tp=[]
  if selection is not None:
   t=tiles[(scene,selection)];tp=[dict(p,origin='dfine-adaptive480') for p in t['proposals']];lat+=t['detector_ms']
  ps=merge([fp,tp,wp]);rows.append((scene,ps,lat));details.append({'scene':scene,'selected_half':selection,'vote_tally':tally,'proposals':ps,'detector_ms':lat})
 result=coverage(rows,ann);result['tiles_requested']=sum(r['selected_half'] is not None for r in details);print(split,{k:v for k,v in result.items() if k!='details'});(R/f'adaptive-{split}-summary.json').write_text(json.dumps({k:v for k,v in result.items() if k!='details'},indent=2));(R/f'adaptive-{split}-proposals.json').write_text(json.dumps(details,indent=2))
if __name__=='__main__':
 import sys;run(sys.argv[1])
