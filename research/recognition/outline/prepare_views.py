import json,sys,os,numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor as P
C=json.load(open('cand.json'));os.makedirs('raw',exist_ok=True);split=sys.argv[1]
def one(i):
    if not os.path.exists(f'img/{i}.jpg') or not os.path.getsize(f'img/{i}.jpg'):return None
    im=Image.open(f'img/{i}.jpg').convert('RGB');k=640/max(im.size);w,h=round(im.width*k),round(im.height*k);np.asarray(im.resize((w,h),2)).tofile(f'raw/{i}.rgb');return i,(w,h)
def m(r):
    s=S.get(r['id'])
    if not s or not os.path.exists('mask/'+r['mask']):return None
    a=np.asarray(Image.open('mask/'+r['mask']).convert('L').resize(s,2))>127;a.astype(np.uint8).tofile('raw/'+r['mask'][:-4]+'.m');return True
if __name__=='__main__':
    R=[r for r in C if r['split']==split]
    with P(4) as p:S=dict(filter(None,p.map(one,sorted({r['id'] for r in R}),chunksize=8)))
    with P(4) as p:ok=list(p.map(m,R,chunksize=16))
    g=np.random.default_rng(11);out=[]
    for r,k in zip(R,ok):
        if not k:continue
        w,h=S[r['id']];x0,x1,y0,y1=r['box'];bw,bh=(x1-x0)*w,(y1-y0)*h;j=g.normal(0,.035,4).clip(-.08,.08)
        a,b,c,d=max(0,x0*w+j[0]*bw),max(0,y0*h+j[1]*bh),min(w,x1*w+j[2]*bw),min(h,y1*h+j[3]*bh)
        out.append(dict(id=r['id'],mask=r['mask'][:-4],kind=r['kind'],near=bool(r['near']),w=w,h=h,box=[a,b,c-a,d-b],author=r['author']))
    json.dump(out,open(f'items-{split}.json','w'));print(split,len(out))
