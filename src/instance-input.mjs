// Deterministic network input. Canvas scaling differs between browsers and from the
// training code, so sampling is done here: a separable triangle filter whose support
// grows when shrinking (the antialiased bilinear filter used offline). Source pixels
// outside the frame are a constant grey, never a stretched border.
export const DETECTOR_SIDE=640,CROP_SIDE=224,PAD=114,CROP_CONTEXT=1.1;
function axis(start,length,out){
 const scale=length/out,support=Math.max(1,scale),taps=Math.ceil(support)*2+1,first=new Int32Array(out),count=new Int32Array(out),weight=new Float64Array(out*taps);
 for(let i=0;i<out;i++){const c=start+(i+.5)*scale,lo=Math.trunc(Math.floor(c-support+.5)),hi=Math.trunc(Math.floor(c+support+.5));let n=0,s=0;first[i]=lo;
  for(let p=lo;p<hi&&n<taps;p++){const w=Math.max(0,1-Math.abs((p+.5-c)/support));weight[i*taps+n++]=w;s+=w;}
  for(let k=0;k<n;k++)weight[i*taps+k]/=s;count[i]=n;}
 return {first,count,weight,taps};
}
const byte=v=>v<0?0:v>255?255:Math.floor(v+.5);
// RGBA frame -> planar RGB Uint8 of size W*H for source rectangle [x,y,w,h].
export function resample(pixels,width,height,rect,W,H){
 if(![width,height,W,H].every(n=>Number.isInteger(n)&&n>0)||pixels?.length!==width*height*4)throw TypeError('Invalid frame');
 if(!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=0||rect[3]<=0)throw TypeError('Invalid rectangle');
 const X=axis(rect[0],rect[2],W),Y=axis(rect[1],rect[3],H);let top=Infinity,bottom=-Infinity;for(let j=0;j<H;j++){top=Math.min(top,Y.first[j]);bottom=Math.max(bottom,Y.first[j]+Y.count[j]);}
 const rows=bottom-top,mid=new Uint8Array(rows*W*3).fill(PAD),out=new Uint8Array(W*H*3),plane=W*H;
 for(let r=0;r<rows;r++){const y=r+top;if(y<0||y>=height)continue;
  for(let i=0;i<W;i++){let a=0,b=0,c=0;const f=X.first[i],n=X.count[i],o=i*X.taps;
   for(let k=0;k<n;k++){const x=f+k,w=X.weight[o+k];if(x<0||x>=width){a+=w*PAD;b+=w*PAD;c+=w*PAD;}else{const s=(y*width+x)*4;a+=w*pixels[s];b+=w*pixels[s+1];c+=w*pixels[s+2];}}
   const m=(r*W+i)*3;mid[m]=byte(a);mid[m+1]=byte(b);mid[m+2]=byte(c);}}
 for(let j=0;j<H;j++){const f=Y.first[j]-top,n=Y.count[j],o=j*Y.taps;
  for(let i=0;i<W;i++){let a=0,b=0,c=0;for(let k=0;k<n;k++){const m=((f+k)*W+i)*3,w=Y.weight[o+k];a+=w*mid[m];b+=w*mid[m+1];c+=w*mid[m+2];}
   const d=j*W+i;out[d]=byte(a);out[plane+d]=byte(b);out[2*plane+d]=byte(c);}}
 return out;
}
// Square context around one instance keeps its real aspect ratio.
export function cropRect([x,y,w,h],context=CROP_CONTEXT){const s=Math.max(w,h)*context;return [x+w/2-s/2,y+h/2-s/2,s,s];}
export function detectorInput(pixels,width,height,view=[0,0,width,height]){const u=resample(pixels,width,height,view,DETECTOR_SIDE,DETECTOR_SIDE),f=new Float32Array(u.length);for(let i=0;i<u.length;i++)f[i]=u[i]/255;return f;}
export function cropInput(pixels,width,height,boxes){const n=3*CROP_SIDE*CROP_SIDE,f=new Float32Array(n*boxes.length);boxes.forEach((b,k)=>{const u=resample(pixels,width,height,cropRect(b),CROP_SIDE,CROP_SIDE);for(let i=0;i<n;i++)f[k*n+i]=u[i]/127.5-1;});return f;}
// Colour distribution of one item: chromaticity (brightness removed) inside the ellipse
// of its box, on a soft 12x12 grid so small white-balance drift moves little mass.
const COLOUR_SIDE=32,GRID=12;
export function itemColour(pixels,width,height,bbox){
 const n=COLOUR_SIDE*COLOUR_SIDE,u=resample(pixels,width,height,bbox,COLOUR_SIDE,COLOUR_SIDE),out=Array(GRID*GRID).fill(0),place=(v,lo,span)=>Math.min(1,Math.max(0,(v-lo)/span))*(GRID-1);let total=0;
 for(let i=0;i<n;i++){if(Math.hypot(i%COLOUR_SIDE-15.5,Math.floor(i/COLOUR_SIDE)-15.5)>=13)continue;const s=u[i]+u[n+i]+u[2*n+i]+30,a=place(u[i]/s,.2,.7),b=place(u[n+i]/s,0,.5),x=Math.min(GRID-2,Math.floor(a)),y=Math.min(GRID-2,Math.floor(b)),f=a-x,g=b-y;
  out[x*GRID+y]+=(1-f)*(1-g);out[(x+1)*GRID+y]+=f*(1-g);out[x*GRID+y+1]+=(1-f)*g;out[(x+1)*GRID+y+1]+=f*g;total++;}
 return out.map(v=>v/total);
}
