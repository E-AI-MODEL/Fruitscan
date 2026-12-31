// The visible surface of one located item from a small trained outline model, as pure calculation.
// Four things stay apart: the detector says what it is, the tracker where it went, this says which pixels of the
// current picture are its surface, and only from those come the visible colours and, if the shape allows, a fit.
import {resample} from './instance-input.mjs';
export const SIDE=64,KINDS=['apple','banana','orange','carrot'],MARGIN=.13;
// sure: how decided the model is on average inside its own outline. Below it there is no surface, no colour, no
// overlay. Chosen on development photos: from here on hardly any outline was grossly wrong.
export const OUTLINE=Object.freeze({sure:.88,least:.10,most:.93});
export function outlineBox([x,y,w,h],width,height){const l=Math.max(0,x-w*MARGIN),t=Math.max(0,y-h*MARGIN),r=Math.min(width,x+w*(1+MARGIN)),b=Math.min(height,y+h*(1+MARGIN));return r-l<12||b-t<12?null:[l,t,r-l,b-t];}
// Views of any one size, as the model takes them.
export function outlineInput(views,side){
 const n=SIDE*SIDE,data=new Float32Array(views.length*3*n);
 views.forEach((p,v)=>{if(p.length!==4*side*side)throw TypeError('Invalid view');const u=side===SIDE?null:resample(p,side,side,[0,0,side,side],SIDE,SIDE);for(let i=0;i<n;i++)for(let c=0;c<3;c++)data[(v*3+c)*n+i]=(u?u[c*n+i]:p[4*i+c])/255;});
 return {data,dims:[views.length,3,SIDE,SIDE]};
}
// The answer in the size of the view.
export function outlineSpread(logits,side){
 if(side===SIDE)return logits;const out=new Float32Array(side*side),k=SIDE/side,at=i=>Math.max(0,Math.min(SIDE-1,(i+.5)*k-.5));
 for(let y=0;y<side;y++){const v=at(y),j=Math.min(SIDE-2,Math.floor(v)),f=v-j;for(let x=0;x<side;x++){const u=at(x),i=Math.min(SIDE-2,Math.floor(u)),e=u-i,q=j*SIDE+i;out[y*side+x]=(logits[q]*(1-e)+logits[q+1]*e)*(1-f)+(logits[q+SIDE]*(1-e)+logits[q+SIDE+1]*e)*f;}}
 return out;
}
// The largest connected piece, small holes (a sticker, a dark spot) closed.
export function outlineMask(logits,side=SIDE,rule=OUTLINE){
 const s=side,n=s*s;if(logits?.length!==n)return null;
 const label=new Int32Array(n),stack=new Int32Array(n);
 const flood=(i,id,want)=>{let top=0,c=0,edge=false;stack[top++]=i;label[i]=id;while(top){const k=stack[--top],x=k%s,y=(k-x)/s;c++;if(!x||!y||x===s-1||y===s-1)edge=true;for(const j of [x?k-1:-1,x<s-1?k+1:-1,y?k-s:-1,y<s-1?k+s:-1])if(j>=0&&!label[j]&&(logits[j]>0)===want){label[j]=id;stack[top++]=j;}}return [c,edge];};
 let id=0,best=0,most=0;const holes=[];for(let i=0;i<n;i++)if(!label[i]){const want=logits[i]>0,[c,edge]=flood(i,++id,want);if(want){if(c>most){most=c;best=id;}}else if(!edge&&c<=n*.012)holes.push([id,label[i-1]]);}
 if(most<n*rule.least||most>n*rule.most)return null;
 const inside=new Set(holes.filter(([,around])=>around===best).map(([hole])=>hole)),mask=new Uint8Array(n);let sum=0;for(let i=0;i<n;i++){if(label[i]===best){mask[i]=255;sum+=1/(1+Math.exp(-logits[i]));}else if(inside.has(label[i]))mask[i]=255;}
 const sure=sum/most;return sure<rule.sure?null:{mask,width:s,height:s,coverage:most/n,sure};
}
