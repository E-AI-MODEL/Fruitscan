import json,time,hashlib,platform,statistics
from pathlib import Path
import numpy as np
from PIL import Image,ImageOps,ImageDraw
import torch
import segmentation_models_pytorch as smp
from collections import Counter,defaultdict

# Standard dataset IDs, model card does not provide a separate idx map;
# conditional exploratory experiment, not evidence of checkpoint-specific mapping.
CLASS_ID={'background':0,'apple':25,'avocado':28,'banana':29,'lemon':37,'pear':38,'orange':44,'watermelon':45,'cauliflower':72,'tomato':73,'pumpkin':81,'carrot':84,'cabbage':91,'pepper':94}
SUPPORTED={CLASS_ID[k] for k in ('apple','avocado','banana','lemon','pear','orange','pumpkin','carrot','pepper')}
ID_CLASS={v:k for k,v in CLASS_ID.items()}
THRESHOLD=.60
EXPECTED_HASH='6ecc4da2210d8a2128f6a79670d40f25c8f5ffbf11b3358689669c431896600f'
assert hashlib.sha256(Path('best_model.pth').read_bytes()).hexdigest()==EXPECTED_HASH
annotations=json.load(open('annotations.json'))
torch.set_num_threads(4)
model=smp.DeepLabV3Plus(encoder_name='mobilenet_v2',encoder_weights=None,in_channels=3,classes=104)
state=torch.load('best_model.pth',map_location='cpu',weights_only=True)
assert isinstance(state,dict)
print('checkpoint keys',len(state),'strict',model.load_state_dict(state,strict=True),flush=True)
model.eval()
report={'checkpoint_sha256':EXPECTED_HASH,'checkpoint_revision':'93d8c84b121ecce76ed752be538e01d72df15825','annotations_sha256':hashlib.sha256(Path('annotations.json').read_bytes()).hexdigest(),'label_map_status':'standard FoodSeg103 IDs, model-specific mapping not supplied by publisher','threshold':THRESHOLD,'input':512,'torch':torch.__version__,'smp':smp.__version__,'torch_threads':torch.get_num_threads(),'platform':platform.platform(),'images':[]}
with torch.inference_mode():
 model(torch.zeros((1,3,512,512)))
 for name,a in annotations['images'].items():
  raw=ImageOps.exif_transpose(Image.open(name)).convert('RGB')
  rgb=np.asarray(raw.resize((512,512),Image.Resampling.BILINEAR),dtype=np.float32)/255
  x=torch.from_numpy(((rgb-np.array([.485,.456,.406],dtype=np.float32))/np.array([.229,.224,.225],dtype=np.float32)).transpose(2,0,1).copy()).unsqueeze(0)
  t=time.perf_counter(); logits=model(x); prob=logits.softmax(1); confidence,cls=prob.max(1); conf=confidence[0].numpy(); mask=cls[0].numpy(); elapsed=(time.perf_counter()-t)*1000
  results=[]
  for px,py,target in a['points']:
   v=int(mask[min(511,int(py*512)),min(511,int(px*512))]); c=float(conf[min(511,int(py*512)),min(511,int(px*512))]); accepted=v in SUPPORTED and c>=THRESHOLD
   results.append({'point':[px,py],'expected':target,'target_id':CLASS_ID[target],'predicted_id':v,'predicted_label':ID_CLASS.get(v,f'class_{v}'),'confidence':round(c,4),'accepted':accepted,'correct':v==CLASS_ID[target]})
  polygons=[]
  for p in a.get('polygons',[]):
   im=Image.new('1',(512,512)); ImageDraw.Draw(im).polygon([(round(px*511),round(py*511)) for px,py in p['points']],fill=1); gt=np.asarray(im,dtype=bool); pred=(mask==CLASS_ID[p['class']]) & (conf>=THRESHOLD)
   intersection=int((gt&pred).sum());union=int((gt|pred).sum());polygons.append({'class':p['class'],'approximate_iou':intersection/union if union else None,'intersection_pixels':intersection,'union_pixels':union,'expected_pixels':int(gt.sum()),'predicted_pixels':int(pred.sum())})
  row={'file':name,'sha256':hashlib.sha256(Path(name).read_bytes()).hexdigest(),'source_size':raw.size,'inference_ms':round(elapsed,2),'points':results,'polygon_metrics':polygons,'top_predicted_classes_by_pixel':Counter(mask.flatten().tolist()).most_common(8)}; report['images'].append(row)
  print(name,round(elapsed),'ms',[(r['expected'],r['predicted_label'],r['confidence'],r['accepted']) for r in results],polygons,flush=True)
rows=[p for r in report['images'] for p in r['points']]; counts=defaultdict(Counter)
for p in rows:
 c=counts[p['expected']]; c['sampled']+=1;c['correct_raw']+=int(p['correct']);c['correct_accepted']+=int(p['correct'] and p['accepted']);c['wrong_accepted']+=int(not p['correct'] and p['accepted']);c['abstention']+=int(not p['accepted'])
report['per_class']=dict(counts);report['summary']={'points':len(rows),'supported_points':sum(p['target_id'] in SUPPORTED for p in rows),'supported_correct_accepted':sum(p['target_id'] in SUPPORTED and p['correct'] and p['accepted'] for p in rows),'supported_raw_correct':sum(p['target_id'] in SUPPORTED and p['correct'] for p in rows),'accepted_total':sum(p['accepted'] for p in rows),'wrong_accepted_total':sum(p['accepted'] and not p['correct'] for p in rows),'other_or_background_points':sum(p['target_id'] not in SUPPORTED for p in rows),'false_accept_other_or_background':sum(p['target_id'] not in SUPPORTED and p['accepted'] for p in rows),'median_latency_ms':statistics.median(r['inference_ms'] for r in report['images'])}
print(json.dumps(report['summary'],indent=2));Path('benchmark-results.json').write_text(json.dumps(report,indent=2)+'\n')
