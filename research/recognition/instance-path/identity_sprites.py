#!/usr/bin/env python3
"""identity_sprites.py <qualified.json> <image-dir> <split> <out-prefix> [most=160]
Cut-outs of single fruits for identity-runtime.mjs, from photos that are NOT in a classification
holdout. Output holds pixels of photos: keep it private, never in Git."""
import sys,json,hashlib,pathlib,numpy as np
from PIL import Image
OWN={'Apple':'apple','Banana':'banana','Orange':'orange','Carrot':'carrot'};S=96;BG=(256,192)
q,d,split,out=sys.argv[1:5];most=int(sys.argv[5]) if len(sys.argv)>5 else 160;assert split in('train','extra')
rows=sorted([r for r in json.load(open(q)) if r['split']==split],key=lambda r:hashlib.sha256(('looks:'+r['id']).encode()).hexdigest());items,px,bg,seen=[],[],[],set()
for r in rows:
    if len(items)>=most:break
    if r['author'] in seen or not r.get('boxes') or not r.get('width'):continue
    W,H=r['width'],r['height'];good=[]
    for b in r['boxes']:
        c=OWN.get(b['label']);x0,y0,x1,y1=b['box'][0]*W,b['box'][1]*H,b['box'][2]*W,b['box'][3]*H;w,h=x1-x0,y1-y0
        if c and not any(b[k] for k in('group','depiction','occluded','truncated','inside')) and min(w,h)>=90 and .5<w/h<2:good.append((w*h,c,(x0,y0,x1,y1)))
    if not good:continue
    p=pathlib.Path(d)/(r['id']+'.jpg')
    if not p.exists():continue
    im=Image.open(p).convert('RGB');fx,fy=im.width/W,im.height/H;seen.add(r['author'])
    for _,c,(x0,y0,x1,y1) in sorted(good,reverse=True)[:2]:
        items.append(dict(id=r['id'],author=r['author'],cls=c,aspect=(x1-x0)/(y1-y0)));px.append(np.asarray(im.resize((S,S),Image.BOX,box=(x0*fx,y0*fy,x1*fx,y1*fy))))
    bg.append(np.asarray(im.resize(BG,Image.BOX)))
b=np.concatenate([np.stack(px).ravel(),np.stack(bg).ravel()]).astype('u1').tobytes();pathlib.Path(out+'.bin').write_bytes(b)
json.dump(dict(split=split,side=S,background=BG,backgrounds=len(bg),sha256=hashlib.sha256(b).hexdigest(),items=items),open(out+'.json','w'));print(len(items),'items',len(bg),'photos')
