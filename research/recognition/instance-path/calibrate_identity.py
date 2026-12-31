#!/usr/bin/env python3
"""calibrate_identity.py <weights> <qualified.json> <images> [shard/of] : same-item colour
rule, fit split only. One photo is moved (shift, 4% scale, 12 degrees, brightness, 5% white
balance) and items are compared with themselves and with others of the same product in
that photo. Simulated motion of still photos; not evidence about real video."""
import sys,json,math,hashlib,pathlib,numpy as np,onnxruntime as ort
from PIL import Image
sys.path.insert(0,str(pathlib.Path(__file__).parent));from sampling import resample
weights,rows,images=sys.argv[1:4];k,n=map(int,(sys.argv[4] if len(sys.argv)>4 else '0/1').split('/'));o=ort.SessionOptions();o.intra_op_num_threads=2;D=ort.InferenceSession(weights+'/detector.onnx',o);T=['Apple','Banana','Orange','Carrot'];h=lambda s:int(hashlib.sha256(s.encode()).hexdigest(),16)
Q=sorted([r for r in json.load(open(rows)) if r['status']=='ok' and r['split']=='train' and sum(b['label'] in T and not b['group'] for b in r['boxes'])>=2],key=lambda r:h('reid'+r['id']))[:160][k::n]
yy,xx=np.mgrid[:32,:32];M=np.hypot(xx-15.5,yy-15.5)<13
def colour(im,b):  # as itemColour in src/instance-input.mjs
    a=resample(im,(b[0],b[1],b[2]-b[0],b[3]-b[1]),32).astype(float)[M];c=a/(a.sum(-1,keepdims=True)+30);u=np.clip((c[:,:2]-(.2,0))/(.7,.5),0,1)*11;i=np.minimum(u.astype(int),10);f=u-i;H=np.zeros((12,12))
    for x in(0,1):
        for y in(0,1):np.add.at(H,(i[:,0]+x,i[:,1]+y),abs(1-x-f[:,0])*abs(1-y-f[:,1]))
    return H/len(a)
def iou(a,b):
    n=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return n/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-n)
def look(im,truth):
    l,b,_=D.run(None,{'images':resample(im,(0,0,*im.size),640).transpose(2,0,1)[None].astype(np.float32)/255});p=1/(1+np.exp(-l[0][:,[47,46,49,51]].max(1)));c=b[0]*np.array([*im.size]*2);c=np.c_[c[:,:2]-c[:,2:]/2,c[:,:2]+c[:,2:]/2]
    return [colour(im,c[max(q,key=lambda i:p[i])]) if (q:=[i for i in np.nonzero(p>=.3)[0] if iou(c[i],t)>=.5]) else None for t in truth]
S=[];N=[]
for r in Q:
    im=Image.open(f"{images}/{r['id']}.jpg").convert('RGB');w,H=im.size;t=[(b['label'],[v*(H if i%2 else w) for i,v in enumerate(b['box'])]) for b in r['boxes'] if b['label'] in T and not b['group'] and b['box'][2]>b['box'][0]][:5]
    g=1 if h(r['id'])%2 else -1;a=math.radians(12*g);ca,sa,s,dx,dy=math.cos(a),math.sin(a),1.04,w*.03,H*.02
    J=im.transform((w,H),Image.Transform.AFFINE,(ca/s,sa/s,w/2-(ca*(w/2+dx)+sa*(H/2+dy))/s,-sa/s,ca/s,H/2-(-sa*(w/2+dx)+ca*(H/2+dy))/s),Image.Resampling.BILINEAR,fillcolor=(114,)*3);J=Image.fromarray(np.clip(np.asarray(J)*.9*np.array([1+.05*g,1,1-.05*g]),0,255).astype(np.uint8));U=[]
    for _,b in t:
        X,Y=(b[0]+b[2])/2-w/2,(b[1]+b[3])/2-H/2;x,y=(ca*X-sa*Y)*s+w/2+dx,(sa*X+ca*Y)*s+H/2+dy;p,q=(b[2]-b[0])*s/2,(b[3]-b[1])*s/2;U.append([x-p,y-q,x+p,y+q])
    A,B=look(im,[b for _,b in t]),look(J,U)
    for i in range(len(t)):
        for j in range(len(t)):
            if A[i] is not None and B[j] is not None and t[i][0]==t[j][0]:(S if i==j else N).append(abs(A[i]-B[j]).sum()/2)
S,N=np.array(S),np.array(N);print(len(S),'same,',len(N),'different')
for t in(.2,.25,.3,.35,.4):print(f'distance <= {t}: same item kept {(S<=t).mean():.3f}, different item rejected {(N>t).mean():.3f}')
