"""Match observed proposal boxes to original training masks only. Unknown regions stay unknown."""
import json,pathlib,collections,importlib.util,functools
from PIL import Image,ImageOps
from score_strategies import iou,R,V
W=pathlib.Path('/tmp/eai-light-cache/proposal-train');s=importlib.util.spec_from_file_location('prepare_train',V/'prepare-train.py');mod=importlib.util.module_from_spec(s);s.loader.exec_module(mod);mod.R=W
frames=json.load(open(W/'frames.json'));det={r['id']:r for r in json.load(open(W/'dfine-proposals.json'))};rows=[];counts=collections.Counter();
for f in frames:
 done=collections.defaultdict(list)
 for origin,ps in [('dfine480',det[f['id']]['proposals']),('own-votes',f['votes'])]:
  pairs=[]
  for p in ps:
   scores=sorted([(iou(t['bbox'],p['bbox']),i) for i,t in enumerate(f['targets'])],reverse=True)
   if not scores or scores[0][0]<.55:counts['unlabelled_or_low_overlap']+=1;continue
   best,i=scores[0]
   if len(scores)>1 and scores[1][0]>=.30:counts['ambiguous_multiple_instances']+=1;continue
   pairs.append((best,i,p))
  used=set()
  for score,i,p in sorted(pairs,key=lambda x:x[0],reverse=True):
   if i in used or any(iou(p['bbox'],b)>=.95 for b in done[i]):continue
   used.add(i);done[i].append(p['bbox']);t=f['targets'][i];rows.append({'source':'actual-proposal-training','group':f['group'],'scene':f['scene'],'image_sha256':f['image_sha256'],'mask_sha256':t['mask_sha256'],'label':t['label'],'origin':origin,'bbox':p['bbox'],'gt_iou':score,'impath':f['path']});counts[origin]+=1;counts['label:'+t['label']]+=1
# No target was silently inferred from detector class; all labels came from annotated matched masks.
@functools.lru_cache(maxsize=3)
def img(p):return ImageOps.exif_transpose(Image.open(p)).convert('RGB')
mod.image_bins(rows,'actual-train',lambda r:mod.crop(img(r['impath']),r['bbox']));(W/'actual-train-selection.json').write_text(json.dumps({'scope':'exact existing training-source masks only; no source holdout or unlabelled region used as negative','counts':dict(counts),'selected':len(rows),'groups':len({r['group'] for r in rows})},indent=2));print(counts,'selected',len(rows))
