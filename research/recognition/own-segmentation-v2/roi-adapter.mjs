// A class-agnostic observed foreground adapter, for a detector-provided crop.
// This does not identify a product or infer any hidden anatomy.
export function selectRoiSurface(binary,width,height,{minCoverage=.08,maxCoverage=.95,maxSecondaryRatio=.35}={}){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<12||height<12||binary?.length!==width*height)throw new TypeError('Invalid contour raster');
 const size=binary.length,seen=new Uint8Array(size),regions=[];
 for(let k=0;k<size;k++)if(binary[k]&&!seen[k]){const stack=[k],pixels=[];seen[k]=1;let central=0;while(stack.length){let i=stack.pop(),x=i%width,y=Math.floor(i/width);pixels.push(i);if(Math.abs((x+.5)/width-.5)<.3&&Math.abs((y+.5)/height-.5)<.3)central++;for(const j of [x>0?i-1:-1,x+1<width?i+1:-1,y>0?i-width:-1,y+1<height?i+width:-1])if(j>=0&&binary[j]&&!seen[j]){seen[j]=1;stack.push(j)}}regions.push({pixels,central});}
 regions.sort((a,b)=>b.pixels.length-a.pixels.length);const a=regions[0],b=regions[1];if(!a||a.central<.10*a.pixels.length||a.pixels.length/size<minCoverage||a.pixels.length/size>maxCoverage||b&&b.pixels.length/a.pixels.length>maxSecondaryRatio)return null;
 const mask=new Uint8Array(size);for(const n of a.pixels)mask[n]=255;return {mask,width,height,coverage:a.pixels.length/size};
}
export function roiFromLogits(logits,width,height,threshold=.5){if(!Number.isFinite(threshold)||threshold<.5||threshold>1||logits?.length!==2*width*height)throw new TypeError('Invalid binary contour logits');let n=width*height,r=new Uint8Array(n);for(let i=0;i<n;i++){let d=logits[n+i]-logits[i];if(!Number.isFinite(d))return null;r[i]=1/(1+Math.exp(-d))>=threshold?1:0;}return selectRoiSurface(r,width,height);}
