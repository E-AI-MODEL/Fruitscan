"""Small fixed numerical descriptors of isolated proposal crops.
The same operation runs in JS; no frame-level class, crop position, filename or reference class."""
import numpy as np
from PIL import Image
def softmax(z):
 e=np.exp(z-z.max(axis=0,keepdims=True));return e/e.sum(axis=0,keepdims=True)
def features(z,rgb,aspect):
 g=64;y,x=np.mgrid[:g,:g];d=((x+0.5-32)/32)**2+((y+0.5-32)/32)**2
 occ=1/(1+np.exp(-np.clip(z[0],-30,30)));sem=softmax(z[5:15]);whole=softmax(z[15:17])[1]
 features=[]
 for mask in [np.ones((g,g),bool),d<.5,(d>=.5)]:
  w=(.05+occ)*mask;total=w.sum()
  features.extend((sem*w).sum((1,2))/total);features.extend([(occ*mask).sum()/mask.sum(),(whole*w).sum()/total])
 for y0,x0 in [(0,0),(0,32),(32,0),(32,32)]:
  sl=np.s_[y0:y0+32,x0:x0+32];w=.05+occ[sl];features.extend((sem[:,sl[0],sl[1]]*w).sum((1,2))/w.sum())
 # Color does not decide the species by itself; includes low-order shape and context texture.
 a=rgb.astype(np.float32)/255
 for c in range(3):
  v=a[:,:,c];features.extend([v.mean(),v.std()]);features.extend(np.histogram(v,bins=[0,.125,.25,.375,.5,.625,.75,.875,1.00001])[0]/v.size)
 features.extend([np.abs(np.diff(a,axis=0)).mean(),np.abs(np.diff(a,axis=1)).mean(),np.log(np.clip(aspect,.1,10))])
 return np.asarray(features,np.float64)
