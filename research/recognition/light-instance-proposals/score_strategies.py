"""One-to-one sparse point coverage; unmatched proposals are UNKNOWN, not automatically false."""
import json,pathlib,collections,statistics,math
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');T={'apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin'}
def iou(a,b):
 h=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return h/max(.01,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-h)
def coverage(rows,ann):
 count=collections.Counter();details=[]
 for scene,ps,ms in rows:
  a=ann[scene];W,H=a['width'],a['height'];pairs=[];ts=a['points'];count['images']+=1;count['supported']+=sum(t['label'] in T for t in ts);count['negative']+=sum(t['label'] not in T for t in ts);count['proposals']+=len(ps)
  for i,t in enumerate(ts):
   x,y=t['u']*W,t['v']*H
   for j,p in enumerate(ps):
    z,c,w,h=p['bbox'];
    if z<=x<=w and c<=y<=h:pairs.append((((x-(z+w)/2)/max(1,w-z))**2+((y-(c+h)/2)/max(1,h-c))**2,i,j))
  u=set();v=set();matched=[]
  for cost,i,j in sorted(pairs):
   if i in u or j in v:continue
   u.add(i);v.add(j);count['supported_matched' if ts[i]['label'] in T else 'negative_matched']+=1;matched.append([ts[i]['id'],j])
  count['unknown_proposals']+=len(ps)-len(v);details.append({'scene':scene,'matched':matched,'proposals':len(ps),'ms':ms})
 return dict(count,median_ms=statistics.median(r[2] for r in rows),details=details)
def merge(lists,cap=40):
 out=[]
 for arr in lists:
  for p in sorted(arr,key=lambda p:p.get('detector_score',p.get('score',0)),reverse=True):
   if any(iou(p['bbox'],q['bbox'])>=.6 for q in out):continue
   out.append(p)
   if len(out)==cap:return out
 return out

def main(split):
 ann0=json.load(open(V/'phone-annotations.json' if split=='previous' else R/'phone-annotations.json'));ann={split+':'+a['file']:a for a in ann0 if a['points'] and not a.get('excluded')};raw=json.load(open(R/f'tile-{split}-raw.json'));d=collections.defaultdict(list);lat=collections.defaultdict(float)
 for r in raw:
  key=(r['scene'],r['strategy']);d[key]+=r['proposals'];lat[key]+=r['detector_ms']
 own={r['scene']:r for r in json.load(open(R/'own-evaluation.json'))['votes']['rows'] if r['dataset']==split};
 for key in d:d[key]=[dict(p,origin='dfine-'+key[1]) for p in merge([d[key]])]
 combos={k:[k] for k in ('full640','full480','halves480','quarters384')};combos.update({'full480+votes':['full480','votes'],'halves480+votes':['halves480','votes'],'full480+halves480':['full480','halves480'],'full480+quarters384':['full480','quarters384']});out={};allrows={}
 for name,keys in combos.items():
  rows=[];pr=[]
  for scene in ann:
   data=[];ms=0
   for k in keys:
    if k=='votes':
     q=own[scene];data.append([dict(p,origin='own-votes',detector_score=p['score'],original_label='class-independent') for p in q['proposals']]);ms+=q['inference_ms']+q['decode_ms']
    else:data.append(d[(scene,k)]);ms+=lat[(scene,k)]
   p=merge(data);rows.append((scene,p,ms));pr.append({'scene':scene,'proposals':p,'detector_ms':ms})
  out[name]=coverage(rows,ann);allrows[name]=pr;print(name,{k:v for k,v in out[name].items() if k!='details'},flush=True)
 (R/f'strategy-{split}-summary.json').write_text(json.dumps({k:{a:b for a,b in v.items() if a!='details'} for k,v in out.items()},indent=2));(R/f'strategy-{split}-details.json').write_text(json.dumps(out,indent=2));(R/f'strategy-{split}-proposals.json').write_text(json.dumps(allrows,indent=2))
if __name__=='__main__':
 import sys;main(sys.argv[1])
