#!/usr/bin/env python3
"""score_overlays.py <qualified.json> <masks.json> <mask-dir> <split> <results.json>
Registered outline against the published instance mask, for admitted objects only.
Pairing is class-blind (box IoU >= .5, optimal one-to-one); masks never enter a fit."""
import sys,json,collections,pathlib,numpy as np
from PIL import Image,ImageDraw
from scipy.optimize import linear_sum_assignment
Q,M,D,split,res=sys.argv[1:6];Q={r['id']:r for r in json.load(open(Q)) if r['status']=='ok' and r['split']==split};M=json.load(open(M));R=json.load(open(res));c=collections.Counter();v=[]
def iou(a,b):
    n=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]));return n/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-n)
for id,ms in M.items():
    if id not in Q:continue
    r=Q[id];S=R[id]['instances'];T=[(m,r['boxes'][m['box']]) for m in ms];T=[(m,b) for m,b in T if b['box'][2]>b['box'][0] and b['box'][3]>b['box'][1]];c['masked targets']+=len(T)
    if not S or not T:continue
    A=np.array([[iou([x*(r['height'] if k%2 else r['width']) for k,x in enumerate(b['box'])],[s['bbox'][0],s['bbox'][1],s['bbox'][0]+s['bbox'][2],s['bbox'][1]+s['bbox'][3]]) for s in S] for _,b in T]);ii,jj=linear_sum_assignment(np.where(A>=.5,-A-len(T)-1.,0.))
    for i,j in zip(ii,jj):
        if A[i,j]<.5:continue
        (m,b),s=T[i],S[j];c['admitted']+=1;c['admitted '+b['form']]+=1
        if not s['overlay']:continue
        k=Image.open(pathlib.Path(D)/m['path']).convert('1');a=Image.new('1',k.size);ImageDraw.Draw(a).polygon([(x/r['width']*k.width,y/r['height']*k.height) for x,y in s['overlay']],fill=1);a,k=np.asarray(a),np.asarray(k);u=(a&k).sum()/max(1,(a|k).sum());right=s['class']==b['label'].lower()
        c['overlay']+=1;c['overlay on '+b['form']]+=1;c['overlay wrong name']+=not right;c['origin '+s['origin']]+=1;c['IoU>=.5']+=u>=.5;c['IoU>=.7']+=u>=.7;c['good: right name, whole, IoU>=.5']+=right and b['form']=='whole' and u>=.5;v.append(u)
print(res,json.dumps(dict(sorted((k,int(x)) for k,x in c.items()))),'mean IoU',round(float(np.mean(v)),3) if v else None)
