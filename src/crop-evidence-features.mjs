// Fixed 32x32 RGB crop descriptor. It sees only measured pixels, never the
// detector's proposed class. All bins and spatial cells are deterministic.
export const SIDE=32;
export function cropEvidenceFeatures(rgb,aspect){
 if(rgb?.length!==SIDE*SIDE*3||!(aspect>0))return null;
 const hist=new Float64Array(12*3),cells=new Float64Array(4*4*5),edges=new Float64Array(8);
 const lum=new Float64Array(SIDE*SIDE);
 for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
  const i=y*SIDE+x,k=i*3,r=rgb[k]/255,g=rgb[k+1]/255,b=rgb[k+2]/255,max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,s=max?d/max:0;
  let h=d===0?0:max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;
  const j=s<.12?0:s<.4?1:2;hist[Math.min(11,Math.floor(h*2))*3+j]++;
  const c=(Math.floor(y/8)*4+Math.floor(x/8))*5,l=.2126*r+.7152*g+.0722*b;lum[i]=l;cells[c]+=r;cells[c+1]+=g;cells[c+2]+=b;cells[c+3]+=s;cells[c+4]+=l*l;
 }
 for(let y=1;y<SIDE-1;y++)for(let x=1;x<SIDE-1;x++){const i=y*SIDE+x,dx=lum[i+1]-lum[i-1],dy=lum[i+SIDE]-lum[i-SIDE],v=Math.hypot(dx,dy),a=(Math.atan2(dy,dx)+Math.PI)%(Math.PI);edges[Math.min(7,Math.floor(8*a/Math.PI))]+=v;}
 const e=edges.reduce((a,b)=>a+b,0)||1;
 return [Math.min(3,Math.max(-3,Math.log(aspect))),...Array.from(hist,v=>v/1024),...Array.from(cells,v=>v/64),...Array.from(edges,v=>v/e)];
}
