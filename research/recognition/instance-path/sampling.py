"""Offline counterpart of src/instance-input.mjs. check_sampling.mjs verifies the two."""
import math,numpy as np
from PIL import Image
PAD,CONTEXT=114,1.1
def resample(im,rect,size):
    x,y,w,h=rect;l,t,r,b=[max(0,math.ceil(v)+3) for v in(-x+w/size,-y+h/size,x+w-im.width+w/size,y+h-im.height+h/size)]
    if l or t or r or b:
        c=Image.new('RGB',(im.width+l+r,im.height+t+b),(PAD,)*3);c.paste(im,(l,t));im=c;x+=l;y+=t
    return np.asarray(im.resize((size,size),Image.Resampling.BILINEAR,box=(x,y,x+w,y+h)))
def crop(im,box):
    x0,y0,x1,y1=box;s=max(x1-x0,y1-y0)*CONTEXT;return resample(im,((x0+x1-s)/2,(y0+y1-s)/2,s,s),224)
