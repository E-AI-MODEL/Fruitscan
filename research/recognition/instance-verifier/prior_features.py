import json,pathlib,sys,numpy as np
from PIL import Image
from make_crops import R,sha,ort
m=R/'prior'/'fast-identity.onnx';assert sha(m)=='4786c8032c3e7c198b5be372313db4dda59bd5f2cd2519a91868e5088e543166'
op=ort.SessionOptions();op.intra_op_num_threads=2;op.inter_op_num_threads=1
session=ort.InferenceSession(str(m),sess_options=op,providers=['CPUExecutionProvider'])
names=['apple','avocado','banana','carrot','lemon','longpepper','negative','orange','pear','pumpkin']
def logits(img,aspect):
 # Reproduce 160px crop + bilinear 128px resampling of prior adapter.
 a=np.asarray(img.resize((160,160),Image.Resampling.BILINEAR),np.float32)/255
 t=(np.arange(128)+.5)*160/128-.5;p=np.floor(t).astype(int);f=t-p
 p1=np.clip(p+1,0,159);p=np.clip(p,0,159)
 x=(a[p[:,None],p[None,:]]*(1-f[:,None,None])*(1-f[None,:,None])+a[p1[:,None],p[None,:]]*f[:,None,None]*(1-f[None,:,None])+a[p[:,None],p1[None,:]]*(1-f[:,None,None])*f[None,:,None]+a[p1[:,None],p1[None,:]]*f[:,None,None]*f[None,:,None])
 return session.run(None,{'rgb':x.transpose(2,0,1)[None].astype('float32'),'aspect':np.array([[aspect]],np.float32)})[0][0]
def extract_prior(rows,mode):
 path=R/(mode+'-prior-features.npz')
 if path.exists():
  a=np.load(path);assert list(a['names'])==[r['name'] for r in rows];return a['X']
 values=[]
 for r in rows:
  im=Image.open(R/(mode+'-crops')/(r['name']+'.jpg')).convert('RGB');values.append(logits(im,r['aspect']))
 X=np.asarray(values);np.savez(path,X=X,names=[r['name'] for r in rows]);return X
