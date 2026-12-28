import os
"""Reproduce the exact previous crop universe, then append disjoint new training groups."""
import pathlib,json,hashlib,collections
import numpy as np
from PIL import Image,ImageOps
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));S=pathlib.Path(os.environ.get('EAI_CONTOUR_SOURCE','/tmp/eai-ownseg'));P=pathlib.Path(os.environ.get('EAI_DETECTOR_SOURCE','/tmp/3dscan-automatic'));B=pathlib.Path(os.environ.get('EAI_PRIOR_IDENTITY','/tmp/eai-recognition-broad'))
old=json.load(open(B/'calibrated-source-receipt.json'));train=old.copy()
pear={(r['instance']+'/'+r['file']):r for r in json.load(open(S/'train-manifest.json')) if r['status']=='ok'}
fruits={r['sha256']:r for r in json.load(open(P/'fruits-manifest.json')) if 'file'in r}
oi={r['image_id']:r for r in json.load(open(S/'openimages'/'validated.json')) if r['split']=='train'};extra={r['image_id']:r for r in json.load(open(R/'oi-receipts.json')) if r['split']=='extra-train' and r['status']=='ok'}
assert not set(oi)&set(extra)
for r in extra.values():
 for a in r['annotations']:train.append({'source':'Open Images New','key':r['image_id']+'/'+a['MaskPath'],'label':a['class_name'],'group':'Open Images:'+r['image_id']})
def crop(im,bb,pad=.12):
 w,h=im.size;x0,y0,x1,y1=bb;dx=(x1-x0)*pad;dy=(y1-y0)*pad;return im.crop((max(0,int(x0-dx)),max(0,int(y0-dy)),min(w,int(x1+dx+.5)),min(h,int(y1+dy+.5))))
def checked(p,h):assert hashlib.sha256(p.read_bytes()).hexdigest()==h
def get(r):
 if r['source'].startswith('PEAR'):
  p=pear[r['key']];im=Image.open(S/'train'/p['file']).convert('RGB');ma=Image.open(S/'train'/p['mask']).convert('L')
  if r['source']=='PEAR background':
   W,H=im.size
   for x,y in [(0,0),(W//2,0),(0,H//2),(W//2,H//2)]:
    b=x,y,x+W//2,y+H//2
    if not ma.crop(b).getbbox():return im.crop(b)
   raise RuntimeError('missing background')
  return crop(im,ma.getbbox())
 if r['source']=='Fruits360':
  p=fruits[r['key']];path=P/'fruits360'/p['file'];checked(path,p['sha256']);im=Image.open(path).convert('RGB');a=np.asarray(im,dtype=np.int16);mask=(a.min(2)<224)&((a.max(2)-a.min(2)>18)|(a.min(2)<160));ys,xs=np.where(mask);bb=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)] if len(xs) else [0,0,*im.size];return crop(im,bb)
 img,mask=r['key'].split('/');q=oi[img] if r['source']=='Open Images' else extra[img];d=(S/'openimages'/'selected' if r['source']=='Open Images' else R/'oi')/img;checked(d/'image.jpg',q['image_sha256']);a=next(v for v in q['annotations'] if v['MaskPath']==mask);checked(d/mask,a['sha256']);im=ImageOps.exif_transpose(Image.open(d/'image.jpg')).convert('RGB');ma=Image.open(d/mask).convert('L').resize(im.size,Image.Resampling.NEAREST);return crop(im,ma.getbbox())
def image_bins(rows,name,get):
 with open(R/(name+'-224.rgb'),'wb') as a,open(R/(name+'-160.rgb'),'wb') as b:
  for i,r in enumerate(rows):
   im=get(r);assert im.width>1 and im.height>1
   sq=ImageOps.contain(im.convert('RGB'),(224,224),Image.Resampling.BICUBIC);p=Image.new('RGB',(224,224),(123,117,104));ox=(224-sq.width)//2;oy=(224-sq.height)//2;p.paste(sq,(ox,oy));a.write(p.tobytes());b.write(im.resize((160,160),Image.Resampling.BILINEAR).tobytes());r.update(index=i,aspect=im.width/im.height,letterbox=[ox,oy,sq.width,sq.height])
 (R/(name+'-meta.json')).write_text(json.dumps(rows,indent=2))
if __name__=='__main__':
 assert len(old)==599 and list(np.load(B/'training-features-private.npz')['labels'])==[r['label'] for r in old]
 image_bins(train,'train',get);print('train',len(train),collections.Counter(r['source'] for r in train),collections.Counter(r['label'] for r in train))
