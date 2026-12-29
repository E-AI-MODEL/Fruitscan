"""Prepare authors' original smartphone grocery photographs only; no iconic images.
Primary source: https://github.com/marcusklasson/GroceryStoreDataset
Original authors' repository MIT license + README explicitly allows applying dataset to models.
Author paper https://arxiv.org/abs/1901.00711: class/store split for train vs test.
This program retains split ownership, rejects cross-split near duplicates, and emits private receipts.
"""
import argparse,base64,csv,hashlib,io,json,collections,zipfile
from pathlib import Path
import numpy as np
from PIL import Image,ImageOps
R='fc80ba90f803d79d0383df52c5a4ac5de99ff6fc';N=160
sha=lambda x:hashlib.sha256(x).hexdigest()
MAP={'Apple':'apple','Avocado':'avocado','Banana':'banana','Kiwi':'kiwi','Lemon':'lemon','Mango':'mango','Orange':'orange','Pear':'pear','Pineapple':'pineapple','Pomegranate':'pomegranate','Carrots':'carrot'}
# Watermelon is a fine-grained Melon subclass, not all melons.
def dh(im):
 a=np.asarray(im.convert('L').resize((9,8),Image.Resampling.BILINEAR));return int(''.join('1' if b else '0' for b in (a[:,1:]>a[:,:-1]).flatten()),2)
def main():
 p=argparse.ArgumentParser();p.add_argument('--archive',required=True);p.add_argument('--out',required=True);p.add_argument('--diagnostic',action='append',default=[]);a=p.parse_args();d=Path(a.out);d.mkdir(parents=True,exist_ok=True);z=zipfile.ZipFile(a.archive);pre='GroceryStoreDataset-'+R+'/';assert pre+'LICENSE' in z.namelist();license=z.read(pre+'LICENSE').decode();assert 'MIT License' in license and 'Marcus Klasson' in license
 classes={int(r['Class ID (int)']):r for r in csv.DictReader(z.read(pre+'dataset/classes.csv').decode().splitlines())};vocab=sorted(set(MAP.values())|{'watermelon','unknown'});diagH=[]
 for path in a.diagnostic:
  rows=json.loads(Path(path).read_text());
  for r in rows:
   for k in ('rgba','a_rgba','b_rgba'):
    if k in r:
     b=base64.b64decode(r[k]);n=int((len(b)//4)**.5)
     if n*n*4==len(b):diagH.append(dh(Image.frombytes('RGBA',(n,n),b)))
 records=[];pixels=[];original_counts=collections.Counter();known_counts=collections.Counter();seen={}
 for split in ('test','val','train'):
  lines=z.read(pre+'dataset/'+split+'.txt').decode().splitlines()
  for line in lines:
   path,fi,co=line.split(',');fi=int(fi);co=int(co);c=classes[fi];assert int(c['Coarse Class ID (int)'])==co and path.startswith(split+'/') and path.split('/')[1] in ('Fruit','Vegetables','Packages');cat='watermelon' if c['Class Name (str)']=='Watermelon' else MAP.get(c['Coarse Class Name (str)'],'unknown');original_counts[split]+=1
   # Packages and unrecognized produce are negative/unknown scene labels, not proof no fruit exists in the image.
   name=pre+'dataset/'+path;entry=z.getinfo(name);assert entry.file_size<8_000_000;raw=z.read(name);im=ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert('RGB');h=dh(im);digest=sha(raw);reason=None
   if im.width<80 or im.height<80:reason='small'
   elif any((h^q).bit_count()<=4 for q in diagH):reason='near_previous_diagnostic'
   elif digest in seen:reason='exact_duplicate'
   elif any(s!=split and (h^q).bit_count()<=5 for q,s in hashes):reason='cross_split_near_duplicate'
   seen[digest]=split
   if reason:records.append(dict(path=path,source_sha256=digest,split=split,category=cat,status=reason));continue
   # Keep test/validation priority; no exact duplicate in any split.
   hashes.append((h,split));rgb=np.array(im.resize((N,N),Image.Resampling.BILINEAR));pixels.append(rgb);records.append(dict(path=path,source_sha256=digest,split=split,category=cat,status='accepted',row=len(pixels)-1,width=im.width,height=im.height,dhash=f'{h:016x}'));known_counts[(split,cat)]+=1
 out=np.stack(pixels);acc=[r for r in records if r['status']=='accepted'];np.save(d/'rgb.npy',out);np.savez(d/'index.npz',split=np.array([r['split'] for r in acc]),category=np.array([r['category'] for r in acc]),source_id=np.array([r['source_sha256'] for r in acc]));(d/'source-manifest.json').write_text(json.dumps(records,indent=2));
 result={'source':'marcusklasson/GroceryStoreDataset', 'revision':R,'archive_sha256':sha(Path(a.archive).read_bytes()),'license_sha256':sha(z.read(pre+'LICENSE')),'paper':'https://arxiv.org/abs/1901.00711','scope':'authors natural smartphone photographs only; no iconic web images or descriptions; primary label not exclusive scene contents; no instance masks/boxes','split':'author class/store test-vs-train separation; val later supplied by author; no image-level camera or original store ID available; reject cross-split dHash <=5, old diagnostic crop dHash <=4, exact duplicates; no guarantee against all perceptual leakage','previous_diagnostic_hashes':len(diagH),'previous_diagnostic_files':{Path(x).name:sha(Path(x).read_bytes()) for x in a.diagnostic},'original_counts':dict(original_counts),'status_counts':dict(collections.Counter(r['status'] for r in records)),'vocabulary':vocab,'counts':{f'{s}/{c}':n for (s,c),n in sorted(known_counts.items())},'index_sha256':sha((d/'index.npz').read_bytes()),'source_manifest_sha256':sha((d/'source-manifest.json').read_bytes())};(d/'qualification.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
hashes=[]
if __name__=='__main__':main()
