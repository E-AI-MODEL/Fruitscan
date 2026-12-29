"""Pinned fresh PEAR frames across eight held-out objects, fixed oracle seed boxes.
This isolates contour/registration, not whole-frame automatic recognition. The second
frame's mask is used exclusively as scoring truth. No training on these crops.
"""
import argparse,base64,csv,hashlib,io,json,urllib.request,concurrent.futures
from pathlib import Path
from PIL import Image
import numpy as np
REV='40e34aa3bb680157a713c92da74d7f7a7b77fe55'
SCENES={'scene_042_0':'banana','scene_035_0':'apple','scene_052_0':'pumpkin','scene_048_0':'avocado','scene_044_0':'lemon','scene_036_0':'pear','scene_034_0':'longpepper','scene_047_0':'carrot'}
F=(17,18); N=160
sha=lambda x:hashlib.sha256(x).hexdigest()
b64=lambda x:base64.b64encode(x.tobytes()).decode()
def main():
 p=argparse.ArgumentParser();p.add_argument('--frame-index',required=True);p.add_argument('--out',required=True);a=p.parse_args();d=Path(a.out);d.mkdir(parents=True,exist_ok=True)
 rows=[r for r in csv.DictReader(open(a.frame_index)) if r['scene'] in SCENES and int(r['frame_id']) in F]; assert len(rows)==len(SCENES)*2
 def acquire(r):
  ret={'scene':r['scene'],'frame':int(r['frame_id']),'class':SCENES[r['scene']],'files':{}}
  for k in ('rgb','mask'):
   url=f'https://huggingface.co/datasets/enci2/PEAR/resolve/{REV}/scenes/{r[k]}'
   name=f"{r['scene']}-{r['frame_id']}-{k}.png"; path=d/name
   try:
    if path.exists(): data=path.read_bytes()
    else:
     with urllib.request.urlopen(url,timeout=25) as x: data=x.read(8000001)
    assert len(data)<=8000000;Image.open(io.BytesIO(data)).verify();path.write_bytes(data);ret['files'][k]={'url':url,'sha256':sha(data),'name':name}
   except Exception as e:ret['error']=str(e);break
  return ret
 with concurrent.futures.ThreadPoolExecutor(4) as ex: rec=list(ex.map(acquire,rows))
 (d/'source-receipt.json').write_text(json.dumps(rec,indent=2));pairs=[]
 for scene,kind in SCENES.items():
  rr=sorted([r for r in rec if r['scene']==scene],key=lambda r:r['frame'])
  if len(rr)!=2 or any('error' in r for r in rr):continue
  def imgs(r):
   ims=[Image.open(d/r['files'][k]['name']) for k in ('rgb','mask')];a=ims[0].convert('RGBA');m=ims[1].convert('L').point(lambda k:255 if k else 0);assert a.size==m.size;return a,m
  (a0,m0),(a1,m1)=map(imgs,rr);bbox=m0.getbbox()
  if not bbox:continue
  x,y,u,v=bbox;w,h=a0.size;dx=(u-x)*.12;dy=(v-y)*.12;bb=tuple(map(int,(max(0,x-dx),max(0,y-dy),min(w,u+dx),min(h,v+dy))))
  crop=lambda im,mask=False:np.array(im.crop(bb).resize((N,N),Image.Resampling.NEAREST if mask else Image.Resampling.BILINEAR))
  g=(crop(m1,True)>0).astype(np.uint8)
  pairs.append({'scene':scene,'class':kind,'a':F[0],'b':F[1],'box':bb,'width':w,'height':h,'a_rgba':b64(crop(a0)),'b_rgba':b64(crop(a1)),'current_gt':b64(g),'seed_oracle':b64((crop(m0,True)>0).astype(np.uint8)),'test_kind':'positive','current_gt_visible_fraction':np.sum(g)*(bb[2]-bb[0])*(bb[3]-bb[1])/N**2/max(1,np.count_nonzero(m1))})
 (d/'pairs-private.json').write_text(json.dumps(pairs,separators=(',',':')));print('fresh real fixed oracle crops',len(pairs),'of',len(SCENES),flush=True)
 # Isolate single-frame contour accuracy separately from stale fixed-box error.
 recentered=[]
 for r in rec:
  if 'error' in r:continue
  rgb=Image.open(d/r['files']['rgb']['name']).convert('RGBA');m=Image.open(d/r['files']['mask']['name']).convert('L').point(lambda k:255 if k else 0)
  if not m.getbbox():continue
  x,y,u,v=m.getbbox();w,h=rgb.size;dx=(u-x)*.12;dy=(v-y)*.12;bb=tuple(map(int,(max(0,x-dx),max(0,y-dy),min(w,u+dx),min(h,v+dy))))
  pix=np.array(rgb.crop(bb).resize((N,N),Image.Resampling.BILINEAR));g=(np.array(m.crop(bb).resize((N,N),Image.Resampling.NEAREST))>0).astype(np.uint8)
  recentered.append({'scene':r['scene'],'class':r['class'],'a':r['frame'],'b':r['frame'],'box':bb,'width':w,'height':h,'a_rgba':b64(pix),'b_rgba':b64(pix),'current_gt':b64(g),'test_kind':'positive'})
 (d/'recentered-private.json').write_text(json.dumps(recentered,separators=(',',':')))
if __name__=='__main__':main()
