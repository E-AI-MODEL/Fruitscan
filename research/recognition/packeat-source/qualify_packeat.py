"""Separate source-only visual review. Never join classification and segmentation by filename."""
import json,hashlib,pathlib,collections
from PIL import Image,ImageOps
import numpy as np
R=pathlib.Path('.')
rows=json.load(open('packeat-acquisition-recovered.json'))
manifest=json.load(open(pathlib.Path(__file__).with_name('source-sample-manifest.json')))['rows']
assert [(str(x['id']),x['sourceSha'],x['annotationSha']) for x in rows]==[(x['id'],x['sourceSha'],x['annotationSha']) for x in manifest], 'source replay mismatch'
# Single review before inference. Unknown citrus/produce lookalikes are not exact class truth.
labels=['unknown','unknown','apple','apple','grape','pomegranate','unknown','onion','pumpkin','unknown','apple','unknown','pepper','apple','corn','tomato','apple','banana','tomato','banana','pepper','pepper','other-stonefruit','apple','unknown','unknown']
packed={0,1,4,8,9,10,11,12,17,19,21,22,24}
# The two bananas in bag and several apples are complete specimens but visibility is obscured by packaging.
# No whole-visible claim for packed images or touching ambiguous fruit.
whole={2,3,7,13,15,16,18,20,23,25}
assert len(rows)==len(labels)
def dh(p):
 a=np.array(ImageOps.grayscale(Image.open(p)).resize((9,8),Image.Resampling.BILINEAR));return (a[:,1:]>a[:,:-1]).flatten()
seen=[];review=[];rec=[];q=[]
for i,(r,label) in enumerate(zip(rows,labels)):
 if r['status']!='ok':continue
 k=str(r['id']);d=R/'packeat-source'/k;h=dh(d/'input.jpg');dist=min((int((h!=v).sum()) for v in seen),default=64);seen.append(h)
 ambiguity=label=='unknown';qualified=dist>5
 review.append({'id':k,'sourceSha':r['sourceSha'],'annotationSha':r['annotationSha'],'sourceNumericClass':r['numericClass'],'visualSpecies':label,'visualPacked':i in packed,'wrongJoinSpecies':r['species'],'wrongJoinCount':int(r['amount']),'sourceMaskCount':len(r['annotations']),'wrongJoinCountAgrees':r['classificationCountAgrees'],'visualSpeciesAgrees':None if ambiguity else label==r['species'],'nearDuplicateDistance':dist,'excluded':'perceptual-near-duplicate' if not qualified else None})
 if not qualified:continue
 anns=[]
 for a in r['annotations']:
  item={'MaskPath':a['mask'],'sha256':a['maskSha'],'kind':label,'sourceNumericClass':r['numericClass'],'LabelName':'manual:'+label}
  anns.append(item);q.append({'id':k,'mask':a['mask'],'label':label,'form':'whole-visible' if i in whole and not ambiguity else 'packed-partial-or-unknown','classAmbiguous':ambiguity})
 rec.append({'id':k,'status':'ok','mode':'packed' if i in packed else 'unpacked','split':'test','original_sha256':r['sourceSha'],'input_size':r['inputSize'],'annotations':anns})
(R/'source-qualification.json').write_text(json.dumps({'method':'Single source-only visual review of actual segmentation image and polygon. No official class mapping or physical capture group inferred from classification filename. Distinct test file IDs and perceptual-near-duplicate check only; class ambiguity kept. No inference yet.','rows':review},indent=2))
(R/'receipts.json').write_text(json.dumps(rec,indent=2));(R/'frozen-test.json').write_text(json.dumps({'rows':[dict(id=x['id'],excluded=x['excluded']) for x in review]},indent=2));(R/'test-instance-qualification.json').write_text(json.dumps({'rows':q},indent=2))
print('scene review',len(review),'class reviewed',sum(x['visualSpeciesAgrees'] is not None for x in review),'class mismatch',sum(x['visualSpeciesAgrees'] is False for x in review),'count mismatch',sum(not x['wrongJoinCountAgrees'] for x in review),'qualified',len(rec),'target masks',sum(a['kind'] in {'apple','banana','orange','carrot'} for r in rec for a in r['annotations']),'all masks',len(q),'unknown',sum(x['classAmbiguous'] for x in q))
