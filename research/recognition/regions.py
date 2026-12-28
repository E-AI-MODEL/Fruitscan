# Deterministic region generation for chromatic objects, not a classifier.
import numpy as np
from scipy import ndimage as ndi
from PIL import Image

def proposals(im):
 iw,ih=im.size;s=min(1,256/max(iw,ih));w,h=round(iw*s),round(ih*s);a=np.array(im.resize((w,h),Image.Resampling.BILINEAR),dtype=np.int16);mx=a.max(axis=2);mn=a.min(axis=2);d=mx-mn
 # Multiple thresholds; components are independent of any proposed produce identity.
 out=[]
 for threshold in [18,35,60]:
  m=(mx>32)&(d>=threshold)&(d/np.maximum(mx,1)>.16);m=ndi.binary_closing(m,iterations=1);m=ndi.binary_fill_holes(m);lab,n=ndi.label(m)
  for i,sl in enumerate(ndi.find_objects(lab),1):
   if sl is None:continue
   y,x=sl;bw,bh=x.stop-x.start,y.stop-y.start;count=np.sum(lab[sl]==i)
   if count<max(30,w*h*.0015) or count>w*h*.70 or min(bw,bh)<6 or count/(bw*bh)<.3:continue
   bb=[int(x.start/s),int(y.start/s),int(x.stop/s),int(y.stop/s)];m1=Image.fromarray(((lab==i)*255).astype('uint8')).resize((iw,ih),Image.Resampling.NEAREST).crop(bb)
   if any(iou(bb,v[0])>.72 for v in out):continue
   out.append((bb,m1,count))
 return sorted(out,key=lambda v:-v[2])[:12]
def iou(b,t):
 i=max(0,min(b[2],t[2])-max(b[0],t[0]))*max(0,min(b[3],t[3])-max(b[1],t[1]));return i/max(1,(b[2]-b[0])*(b[3]-b[1])+(t[2]-t[0])*(t[3]-t[1])-i)
