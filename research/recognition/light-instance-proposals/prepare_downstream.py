"""Frozen identities receive only actual proposal crops, never oracle boxes or class labels."""
import pathlib,json,importlib.util,collections,functools
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-light-proposals');V=pathlib.Path('/tmp/eai-identity-vnext');CACHE=pathlib.Path('/tmp/eai-light-cache/downstream');CACHE.mkdir(parents=True,exist_ok=True)
s=importlib.util.spec_from_file_location('prepare_train',V/'prepare-train.py');mod=importlib.util.module_from_spec(s);s.loader.exec_module(mod);mod.R=CACHE
STRATEGIES=('full640','full480','full480+votes','halves480+votes')
@functools.lru_cache(maxsize=3)
def load_image(path):return ImageOps.exif_transpose(Image.open(path)).convert('RGB')
def make(split):
 src=json.load(open(R/f'strategy-{split}-proposals.json'));root=V/'phone' if split=='previous' else R/'phone';rows=[];reg={};idx={};
 for strategy in (('full640','full480','full480+votes','votes') if split=='oi' else STRATEGIES):
  reg[strategy]={}
  for scene in src[strategy]:
   sid=scene['scene'];file=sid.split(':',1)[1];ids=[]
   for p in scene['proposals']:
    key=(sid,tuple(p['bbox']));
    if key not in idx:
     idx[key]=len(rows);rows.append({'sid':sid,'scene':file,'dataset':split,'impath':str(V/'oi'/file/'image.jpg' if split=='oi' else root/file),'bbox':p['bbox'],'original_label':p['original_label'],'detector_score':p['detector_score'],'origin':p.get('origin','unknown')})
    ids.append(idx[key])
   reg[strategy][sid]={'indices':ids,'detector_ms':scene['detector_ms']}
 # D-FINE and own votes can share exactly the same crops; do not score duplicate copies.
 (CACHE/f'{split}-strategy-index.json').write_text(json.dumps(reg,indent=2));mod.image_bins(rows,split,lambda r:mod.crop(load_image(r['impath']),r['bbox']));print(split,'unique crops',len(rows))
if __name__=='__main__':
 import sys;make(sys.argv[1])
