/** EAI direct class-specific centre peaks. Observed frame only. Scores are not calibrated.
 * Mask assignment uses independently trained semantic pixels and offset-to-centre. */
export const GRID=48,CL=['apple','banana','orange','carrot'];const N=GRID*GRID,clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),sig=x=>1/(1+Math.exp(-clamp(x,-30,30)));
export function letterbox(width,height,size=192){if(!(width>0&&height>0))throw Error('invalid image dimensions');const scale=Math.min(size/width,size/height),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));return {width,height,size,w,h,x:Math.floor((size-w)/2),y:Math.floor((size-h)/2)}}
export function normalizedBox(b,f){return b.map((v,i)=>clamp((v*4-(i%2?f.y:f.x))/(i%2?f.h:f.w)*64,0,64))}
export function iou(a,b){const x=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0])),y=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])),u=x*y;return u/Math.max(1e-8,(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-u)}
export function decode(z,frame,{score=.35,whole=.5,cap=8,geometryCut=.10}={}){
 if(z.length!==16*N||!Number.isInteger(cap)||cap<1||cap>32)throw Error('invalid output');let peaks=[];
 for(let c=0;c<4;c++)for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){const i=y*GRID+x,v=z[c*N+i],p=sig(v);
 if(!Number.isFinite(v)||p<geometryCut||x*4+2<frame.x||x*4+2>=frame.x+frame.w||y*4+2<frame.y||y*4+2>=frame.y+frame.h)continue;
 let top=true;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){let xx=x+dx,yy=y+dy;if(xx<0||xx>=GRID||yy<0||yy>=GRID)continue;let j=yy*GRID+xx;if(z[c*N+j]>v||(z[c*N+j]===v&&j<i))top=false}if(!top)continue;
 const ox=sig(z[4*N+i]),oy=sig(z[5*N+i]),w=Math.exp(clamp(z[6*N+i],-Math.log(GRID),0))*GRID,h=Math.exp(clamp(z[7*N+i],-Math.log(GRID),0))*GRID,cx=x+ox,cy=y+oy,q=sig(z[8*N+i]);
 if(![ox,oy,w,h,q].every(Number.isFinite)||w*h<2)continue;
 const raw=[cx-w/2,cy-h/2,cx+w/2,cy+h/2],bbox=normalizedBox(raw,frame);if((bbox[2]-bbox[0])*(bbox[3]-bbox[1])<2)continue;
 peaks.push({bbox,raw,anchor:[cx,cy],kind:CL[c],index:i,k:c,score:p,whole:q,name:p>=score&&q>=whole?CL[c]:null});
 }
 peaks.sort((a,b)=>b.score-a.score||a.index-b.index||a.k-b.k);let out=[];for(const p of peaks){if(out.some(q=>iou(p.bbox,q.bbox)>=.60))continue;out.push({...p,pixels:[]});if(out.length>=cap)break;}
 // Semantic foreground and predicted displacement to the centre of its instance: no reference mask.
 for(let i=0;i<N;i++){const x=i%GRID+.5,y=Math.floor(i/GRID)+.5;if(x*4<frame.x||x*4>=frame.x+frame.w||y*4<frame.y||y*4>=frame.y+frame.h)continue;
 let k=0,v=z[9*N+i];for(let c=1;c<5;c++)if(z[(9+c)*N+i]>v){k=c;v=z[(9+c)*N+i]}if(k===0)continue;
 const vx=x+z[14*N+i]*GRID,vy=y+z[15*N+i]*GRID;if(![vx,vy].every(Number.isFinite))continue;
 let best=null,dist=Infinity;for(const p of out){if(p.k!==k-1)continue;const w=p.raw[2]-p.raw[0],h=p.raw[3]-p.raw[1];if(x<p.raw[0]-1||x>p.raw[2]+1||y<p.raw[1]-1||y>p.raw[3]+1)continue;
 const d=Math.hypot((vx-p.anchor[0])/Math.max(2,w),(vy-p.anchor[1])/Math.max(2,h));if(d<dist&&d<=.35){best=p;dist=d}}
 if(best)best.pixels.push(i);
 }
 return out;
}
