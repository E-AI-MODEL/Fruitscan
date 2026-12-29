import {appearanceSignature,appearanceDistance} from './identity-tracking.mjs';
// This is a conservative loss-of-identity check, not an identifier: it may reject
// an incompatible observed crop, but it never proves the two specimens are one.
function moments(m){const {width:w,height:h}=m;let n=0,x=0,y=0;
 for(let k=0;k<m.mask.length;k++)if(m.mask[k]){n++;x+=k%w;y+=Math.floor(k/w);}
 return n?{n,cx:x/n,cy:y/n}:null;
}
export function checkSurfaceContinuity(prevPixels,prevMask,pixels,mask){
 const w=mask?.width,h=mask?.height;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<12||h<12||prevMask?.width!==w||prevMask?.height!==h||mask.mask?.length!==w*h||prevMask.mask?.length!==w*h||pixels?.length!==w*h*4||prevPixels?.length!==w*h*4)return {lost:false,reason:'not-comparable'};
 const a=moments(prevMask),b=moments(mask);if(!a||!b)return {lost:false,reason:'not-comparable'};
 const areaRatio=b.n/a.n,scale=Math.sqrt(areaRatio),shift=Math.hypot(a.cx-b.cx,a.cy-b.cy)/Math.hypot(w,h);
 const colour=appearanceDistance(appearanceSignature(prevPixels,w,h,prevMask),appearanceSignature(pixels,w,h,mask));
 let tested=0,bad=0,support=0;
 // Approximate translation and uniform scale from observed centroids and areas;
 // sample old foreground only. This is negative evidence, not the warp used to draw.
 for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
  const k=y*w+x;if(!prevMask.mask[k])continue;tested++;
  const u=Math.round(b.cx+(x-a.cx)*scale),v=Math.round(b.cy+(y-a.cy)*scale);
  if(u<0||u>=w||v<0||v>=h||!mask.mask[v*w+u]){bad++;continue;}support++;
  const i=4*k,j=4*(v*w+u),d=(Math.abs(prevPixels[i]-pixels[j])+Math.abs(prevPixels[i+1]-pixels[j+1])+Math.abs(prevPixels[i+2]-pixels[j+2]))/3;
  if(d>45)bad++;
 }
 if(tested<45)return {lost:false,reason:'not-comparable'};
 const badFraction=bad/tested,supportFraction=support/tested;
 const lost=areaRatio<.46||areaRatio>2.05||shift>.25||colour!==null&&colour>.48||badFraction>.67&&supportFraction<.70||badFraction>.74;
 return {lost,reason:lost?'incompatible-observed-surface':'not-rejected',areaRatio,shift,colour,badFraction,supportFraction};
}

// A learned silhouette on a uniform camera frame is not a visible object.
// Use robust channel quantiles, plus observed mask/background contrast, to
// reject flat/no-signal crops without demanding a particular fruit colour.
export function hasObservableContrast(pixels,mask){
 const w=mask?.width,h=mask?.height;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<12||h<12||mask.mask?.length!==w*h||pixels?.length!==w*h*4)return false;
 const bins=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)],fg=[0,0,0],bg=[0,0,0];let n=0,f=0,b=0;
 for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){const k=y*w+x,i=k*4;if(pixels[i+3]<128)continue;n++;const a=mask.mask[k]?fg:bg;if(a===fg)f++;else b++;for(let c=0;c<3;c++){const q=pixels[i+c];bins[c][q]++;a[c]+=q;}}
 if(n<50||f<20)return false;
 function quantile(hist,q){let t=0;for(let i=0;i<256;i++){t+=hist[i];if(t>=n*q)return i;}return 255;}
 const spread=Math.max(...bins.map(hist=>quantile(hist,.98)-quantile(hist,.02)));
 const separation=b>=20?Math.max(...fg.map((v,c)=>Math.abs(v/f-bg[c]/b))):0;
 return spread>=12||separation>=8;
}
