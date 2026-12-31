# gen.py <fit|val> <n> <lane>: 64x64 views as the scanner cuts them, with the visible outline of the one item the box is about.
import json,sys,os,numpy as np,cv2
cv2.setNumThreads(1);split,n,lane=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);g=np.random.default_rng(100+lane+(0 if split=='fit' else 50));K=['apple','banana','orange','carrot']
R=[r for r in json.load(open('train.json')) if r['split']==split and os.path.exists('mask/'+r['mask']) and os.path.exists(f"img/{r['id']}.jpg")];H=[h for h in json.load(open('hands.json')) if os.path.exists(f"img/{h['id']}.jpg") and os.path.getsize(f"img/{h['id']}.jpg")>1000]
w=np.array([{'banana':3.2,'apple':1,'orange':.7,'carrot':1.3}[r['kind']] for r in R]);w/=w.sum()
def wide(r):
    a=cv2.imread(f"img/{r['id']}.jpg");m=cv2.imread('mask/'+r['mask'],0)
    if a is None or m is None:return None
    h,W=a.shape[:2];m=cv2.resize(m,(W,h),interpolation=cv2.INTER_LINEAR);x0,x1,y0,y1=[v*s for v,s in zip(r['box'],(W,W,h,h))];s=max(x1-x0,y1-y0)*2;cx,cy=(x0+x1)/2,(y0+y1)/2;k=224/s;M=np.float32([[k,0,112-k*cx],[0,k,112-k*cy]]);small=cv2.INTER_AREA if k<1 else cv2.INTER_LINEAR
    if k<.5:q=max(k,.02);a=cv2.resize(a,None,fx=q,fy=q,interpolation=cv2.INTER_AREA);m=cv2.resize(m,(a.shape[1],a.shape[0]),interpolation=cv2.INTER_AREA);M=np.float32([[k/q,0,112-k*cx],[0,k/q,112-k*cy]])
    seen=cv2.warpAffine(np.full(a.shape[:2],255,np.uint8),M,(224,224));return cv2.warpAffine(a,M,(224,224),flags=cv2.INTER_LINEAR),cv2.warpAffine(m,M,(224,224)),seen,K.index(r['kind'])
B=[x for x in map(wide,[r for i,r in enumerate(R)]) if x is not None] if True else [];w=np.array([{1:3.2,0:1,2:.7,3:1.3}[b[3]] for b in B]);w/=w.sum()
P=[]
for h in H:
    a=cv2.imread(f"img/{h['id']}.jpg")
    if a is None:continue
    for k,b in h['boxes'][:2]:
        y0,y1,x0,x1=int(b[2]*a.shape[0]),int(b[3]*a.shape[0]),int(b[0]*a.shape[1]),int(b[1]*a.shape[1]);c=a[y0:y1,x0:x1]
        if min(c.shape[:2])>30:P.append((k,cv2.resize(c,(160,160),interpolation=cv2.INTER_AREA)))
P=P[lane::4]
def cover(a,m):
    # Fingers across it, or a palm or face against or behind one side.
    _,p=P[g.integers(len(P))];s=g.uniform(.7,1.6);t=cv2.warpAffine(p,cv2.getRotationMatrix2D((80,80),g.uniform(0,360),s)+np.float32([[0,0,32],[0,0,32]]),(224,224),borderMode=cv2.BORDER_REFLECT);z=np.zeros((224,224),np.uint8);ys,xs=np.nonzero(m)
    j=g.integers(len(ys));c=np.array([xs[j],ys[j]],float);ang=g.uniform(0,np.pi);d=np.array([np.cos(ang),np.sin(ang)]);size=np.sqrt(len(ys))
    if g.random()<.6:
        th=size*g.uniform(.13,.3);q=np.array([-d[1],d[0]])
        for f in range(g.integers(1,5)):
            e=c+q*th*1.15*f;l=size*g.uniform(.5,1.4);cv2.line(z,tuple(int(v) for v in e-d*l*g.uniform(0,.4)),tuple(int(v) for v in e+d*l),255,max(3,int(th)))
        if g.random()<.6:cv2.ellipse(z,tuple(int(v) for v in c+d*size),(int(size*g.uniform(.4,.9)),int(size*g.uniform(.3,.7))),np.degrees(ang),0,360,255,-1)
    else:cv2.ellipse(z,tuple(int(v) for v in c+d*size*g.uniform(.5,1)),(int(size*g.uniform(.5,1.4)),int(size*g.uniform(.4,1))),g.uniform(0,180),0,360,255,-1)
    z=cv2.GaussianBlur(z,(0,0),1.2);f=z[...,None]/255.
    if g.random()<.45:f=f*(1-(m[...,None]>127)) # behind the fruit
    vis=m*(1-f[...,0]);
    if (vis>127).sum()<.35*(m>127).sum():return a,m
    return (a*(1-f)+t*f).astype(np.uint8),vis.astype(np.uint8)
X=np.zeros((n,64,64,3),np.uint8);Y=np.zeros((n,64,64),np.uint8);T=np.zeros(n,np.uint8);i=0
while i<n:
    a,m,seen,k=B[g.choice(len(B),p=w)]
    if g.random()<.5:a,m,seen=a[:,::-1].copy(),m[:,::-1].copy(),seen[:,::-1].copy()
    if (m>127).sum()<150:continue
    M=cv2.getRotationMatrix2D((112,112),g.uniform(-180,180) if g.random()<.6 else g.uniform(-15,15),g.uniform(.75,1.05));a=cv2.warpAffine(a,M,(224,224),borderMode=cv2.BORDER_REFLECT);m=cv2.warpAffine(m,M,(224,224))
    if g.random()<.5:a,m=cover(a,m)
    ys,xs=np.nonzero(m>127)
    if len(ys)<150:continue
    x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1;bw,bh=x1-x0,y1-y0;j=g.normal(0,.05,4).clip(-.13,.13);x0,x1,y0,y1=x0+j[0]*bw,x1+j[1]*bw,y0+j[2]*bh,y1+j[3]*bh;bw,bh=x1-x0,y1-y0
    x0,x1,y0,y1=x0-.13*bw,x1+.13*bw,y0-.13*bh,y1+.13*bh
    if min(x1-x0,y1-y0)<12:continue
    A=np.float32([[64/(x1-x0),0,-x0*64/(x1-x0)],[0,64/(y1-y0),-y0*64/(y1-y0)]]);sm=cv2.GaussianBlur(a,(0,0),max(.01,(x1-x0)/64*.45),sigmaY=max(.01,(y1-y0)/64*.45));c=cv2.warpAffine(sm,A,(64,64),borderMode=cv2.BORDER_REFLECT).astype(np.float32);q=cv2.warpAffine(m,A,(64,64))
    if g.random()<.35:kz=int(g.integers(2,7));r=np.zeros((kz,kz),np.float32);cv2.line(r,(0,int(g.integers(kz))),(kz-1,int(g.integers(kz))),1);c=cv2.filter2D(c,-1,r/r.sum(),borderType=cv2.BORDER_REFLECT)
    c=255*(c/255).clip(0,1)**np.exp(g.normal(0,.3));c=c*np.exp(g.normal(0,.1,3))*np.exp(g.normal(0,.15));y=c.mean(2,keepdims=True);c=y+(c-y)*np.exp(g.normal(0,.22));c+=g.normal(0,g.uniform(0,7),c.shape)
    X[i]=c.clip(0,255)[...,::-1];Y[i]=q;T[i]=k;i+=1
np.savez(f'gen-{split}-{lane}.npz',X=X,Y=Y,T=T);print(split,lane,len(B),len(P))
