"""Offline optical-flow comparator: current RGB frames and a predicted seed only.
GT masks are consulted solely AFTER prediction. No model or runtime dependency adopted.
See OpenCV official optical-flow method: https://docs.opencv.org/4.x/d4/dee/tutorial_optical_flow.html
"""
import argparse,base64,csv,hashlib,json,time
from pathlib import Path
import cv2,numpy as np
N=160
cv2.setNumThreads(1)
cv2.setRNGSeed(20261229)
def dec(s,shape): return np.frombuffer(base64.b64decode(s),np.uint8).reshape(shape)
def transport(a,b,mask):
    start=time.perf_counter(); stats={}
    def fail(reason):return None,reason,stats,(time.perf_counter()-start)*1000
    g0=cv2.cvtColor(a,cv2.COLOR_RGBA2GRAY);g1=cv2.cvtColor(b,cv2.COLOR_RGBA2GRAY)
    m=(mask>0).astype(np.uint8)*255
    if np.count_nonzero(m)<100:return fail('empty-seed')
    xy=cv2.goodFeaturesToTrack(g0,80,0.008,5,mask=m,blockSize=5)
    if xy is None or len(xy)<8:return fail('insufficient-points')
    kw=dict(winSize=(21,21),maxLevel=3,criteria=(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,30,.01))
    q,st,e=cv2.calcOpticalFlowPyrLK(g0,g1,xy,None,**kw)
    if q is None:return fail('no-forward-track')
    p,st2,e2=cv2.calcOpticalFlowPyrLK(g1,g0,q,None,**kw)
    if p is None:return fail('no-backward-track')
    x=xy[:,0,:];y=q[:,0,:];fb=np.linalg.norm(x-p[:,0,:],axis=1)
    good=(st.ravel()>0)&(st2.ravel()>0)&(fb<=1.5)&(e.ravel()<=25)&np.isfinite(y).all(1)
    stats.update(features=len(x),matched=int(good.sum()))
    if good.sum()<8 or good.mean()<.30:return fail('forward-backward-rejection')
    x1=x[good];y1=y[good]
    A,inliers=cv2.estimateAffinePartial2D(x1,y1,method=cv2.RANSAC,ransacReprojThreshold=3.0,maxIters=1000,confidence=.99,refineIters=10)
    if A is None:return fail('no-transform')
    inliers=inliers.ravel()>0; xx=x1[inliers];yy=y1[inliers]
    stats.update(inliers=int(inliers.sum()),median_residual=float(np.median(np.linalg.norm(xx@A[:,:2].T+A[:,2]-yy,axis=1))))
    if inliers.sum()<8 or inliers.mean()<.55 or stats['median_residual']>2:return fail('insufficient-inliers')
    bx,by,bw,bh=cv2.boundingRect(m); sx,sy=np.ptp(xx,axis=0)
    scale=float(np.sqrt(np.linalg.det(A[:,:2]))); stats['scale']=scale
    if not .85<=scale<=1.15 or A[0,0]<.8 or A[1,1]<.8:return fail('implausible-transform')
    if sx/max(1,bw)<.50 or sy/max(1,bh)<.50:return fail('localized-inliers')
    def quad(z):return (z[:,0]>bx+bw/2).astype(int)+2*(z[:,1]>by+bh/2).astype(int)
    for i in range(4):
        n=(quad(x)==i).sum();goodn=(quad(xx)==i).sum()
        if n>=4 and goodn<max(1,int(np.ceil(n*.25))):return fail('missing-local-support')
    center=np.array([bx+bw/2,by+bh/2]); dest=A[:,:2]@center+A[:,2]
    if np.linalg.norm(dest-center)>36:return fail('outside-motion-budget')
    warped=cv2.warpAffine(m,A,(N,N),flags=cv2.INTER_NEAREST)>0
    if warped.sum()<.92*(m>0).sum()*scale**2:return fail('clipped-mask')
    # Compare appearance after observed transform, not just point-fit residual.
    old=cv2.warpAffine(a[:,:,:3],A,(N,N),flags=cv2.INTER_LINEAR).astype(np.int16)
    inside=cv2.erode(warped.astype(np.uint8),np.ones((3,3),np.uint8))>0
    if not inside.any():return fail('empty-core')
    fraction=float((np.abs(old-b[:,:,:3]).mean(2)[inside]>38).mean());stats['appearance_bad_fraction']=fraction
    if fraction>.18:return fail('appearance-or-occlusion')
    return warped,'observed-flow',stats,(time.perf_counter()-start)*1000

def main():
    p=argparse.ArgumentParser();p.add_argument('fixture');p.add_argument('predictions');p.add_argument('out');z=p.parse_args()
    raw=Path(z.fixture).read_bytes();rows=json.loads(raw);pred=json.loads(Path(z.predictions).read_text()); assert hashlib.sha256(raw).hexdigest()==pred['fixture_sha256'] and len(rows)==len(pred['cases'])
    results=[]
    for i,(r,q) in enumerate(zip(rows,pred['cases'])):
        assert (r['scene'],r['class'],r['a'],r['b'])==(q['scene'],q['class'],q['a'],q['b'])
        a,b=(dec(r[x],(N,N,4)) for x in ('a_rgba','b_rgba'));seed=dec(q['prior_mask'],(N,N)); out,reason,stats,ms=transport(a,b,seed)
        truth=dec(r['current_gt'],(N,N))>0
        iou=float((out&truth).sum()/max(1,(out|truth).sum())) if out is not None else 0.
        results.append(dict(case=i,scene=r['scene'],fruit=r['class'],test_kind=r.get('test_kind','positive'),valid=out is not None,iou=iou,reason=reason,ms=ms,**stats))
    summary={};
    for kind in sorted(set(r['test_kind'] for r in results)):
        rr=[r for r in results if r['test_kind']==kind]; accepted=[r for r in rr if r['valid']];summary[kind]=dict(n=len(rr),accepted=len(accepted),iou_all=float(np.mean([r['iou'] for r in rr])),iou_accepted=float(np.mean([r['iou'] for r in accepted])) if accepted else None,median_cpu_ms=float(np.median([r['ms'] for r in rr])))
    report=dict(method='Offline OpenCV pyramidal Lucas-Kanade, forward/backward consistency, robust partial affine transform, distributed-support and appearance gates; prior predicted mask from own phase1 model. Real pair and synthetic negatives separate. Not a browser speed measurement.',cv2=cv2.__version__,fixture_sha256=pred['fixture_sha256'],weight_sha256=pred['weight_sha256'],summary=summary,cases=results)
    Path(z.out).write_text(json.dumps(report,indent=2));print(json.dumps(summary,indent=2))
if __name__=='__main__':main()
