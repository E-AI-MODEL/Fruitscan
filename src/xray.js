// Reference anatomy rendered inside the observed silhouette. The mask is a
// camera colour observation; no internal geometry or depth is inferred from it.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const peelColours=['#73d3ad','#f4d276','#ac7957','#aeb9c4'];
export function peelMeter(condition,kind){
 if(condition?.state!=='observed'||condition.parts?.length!==4||!condition.parts.every(v=>Number.isFinite(v)&&v>=0))return {label:'Onbekend',parts:null,stage:null};
 const sum=condition.parts.reduce((a,b)=>a+b,0);if(sum<=0)return {label:'Onbekend',parts:null,stage:null};
 const parts=condition.parts.map(v=>v/sum);
 if(kind!=='banana')return {label:'Onbekend',parts,stage:null};
 // Ordered visible peel colours, not a percent freshness or safety score.
 if(parts[3]>.35)return {label:'Onbekend',parts,stage:null};
 const max=parts.indexOf(Math.max(...parts));return {label:['Groene schil','Gele schil','Bruine schil','Gemengd'][max],parts,stage:max<3?max:null};
}
// Build a distance-to-edge map on the *same* connected mask. The strongest
// interior point anchors the reference section (not the detection rectangle).
export function maskGeometry(surface,aspect=1,bounds=[0,0,1,1]){
 if(!surface||!surface.mask||surface.mask.length!==surface.width*surface.height||!Number.isFinite(aspect)||aspect<=0)return null;
 const {width:w,height:h,mask}=surface,d=new Float32Array(w*h),limit=w+h;let count=0,xsum=0,ysum=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let k=y*w+x;d[k]=mask[k]&&x&&y&&x<w-1&&y<h-1?limit:0;if(mask[k]){count++;xsum+=x;ysum+=y;}}
 if(count<12)return null;
 for(let y=1;y<h;y++)for(let x=1;x<w;x++){let k=y*w+x;if(d[k])d[k]=Math.min(d[k],d[k-1]+1,d[k-w]+1,d[k-w-1]+1.414,x<w-1?d[k-w+1]+1.414:limit);}
 for(let y=h-2;y>=0;y--)for(let x=w-2;x>=0;x--){let k=y*w+x;if(d[k])d[k]=Math.min(d[k],d[k+1]+1,d[k+w]+1,d[k+w+1]+1.414,x?d[k+w-1]+1.414:limit);}
 const cx=xsum/count,cy=ysum/count;let xx=0,yy=0,xy=0,peak=0,anchor=0;const eligible=i=>(i%w+.5)/w>=bounds[0]&&(i%w+.5)/w<=bounds[2]&&(Math.floor(i/w)+.5)/h>=bounds[1]&&(Math.floor(i/w)+.5)/h<=bounds[3];
 for(let i=0;i<d.length;i++){if(!mask[i])continue;let x=(i%w-cx)*aspect,y=Math.floor(i/w)-cy;xx+=x*x;yy+=y*y;xy+=x*y;if(d[i]>peak&&eligible(i)){peak=d[i];anchor=i}}
 if(!peak)return null;
 // Prefer a sufficiently thick point near the visible part's center, so
 // a large partly cropped object does not leave its cutaway offscreen.
 const maxPeak=peak,vx=clamp(cx/w,bounds[0]+(bounds[2]-bounds[0])*.25,bounds[2]-(bounds[2]-bounds[0])*.25),vy=clamp(cy/h,bounds[1]+(bounds[3]-bounds[1])*.25,bounds[3]-(bounds[3]-bounds[1])*.25);
 let best=-Infinity;
 for(let i=0;i<d.length;i++)if(d[i]>=maxPeak*.53&&eligible(i)){const x=(i%w+.5)/w,y=(Math.floor(i/w)+.5)/h,dx=(x-vx)/Math.max(.05,bounds[2]-bounds[0]),dy=(y-vy)/Math.max(.05,bounds[3]-bounds[1]),score=d[i]/maxPeak-1.6*Math.hypot(dx,dy);if(score>best){best=score;anchor=i;peak=d[i]}}
 const angle=.5*Math.atan2(2*xy,xx-yy),ax=Math.cos(angle),ay=Math.sin(angle);const tr=xx+yy,delta=Math.hypot(xx-yy,2*xy),elongation=Math.sqrt((tr+delta)/Math.max(1,tr-delta));let lo=Infinity,hi=-Infinity;
 for(let i=0;i<mask.length;i++)if(mask[i]){let u=(i%w-cx)*aspect*ax+(Math.floor(i/w)-cy)*ay;lo=Math.min(lo,u);hi=Math.max(hi,u)}
 const bins=Array.from({length:18},()=>[0,0,0]);
 for(let i=0;i<mask.length;i++)if(mask[i]){const x=i%w,y=Math.floor(i/w),u=(x-cx)*aspect*ax+(y-cy)*ay,j=clamp(Math.floor((u-lo)/Math.max(1,hi-lo)*bins.length),0,bins.length-1);bins[j][0]+=x;bins[j][1]+=y;bins[j][2]++}
 return {distance:d,peak,center:[cx/w,cy/h],anchor:[(anchor%w+.5)/w,(Math.floor(anchor/w)+.5)/h],axis:bins.filter(b=>b[2]).map(b=>[b[0]/b[2]/w,b[1]/b[2]/h]),elongation,count};
}
function line(g,points){if(points.length<2)return;g.beginPath();g.moveTo(...points[0]);for(let i=1;i<points.length-1;i++){const a=points[i],b=points[i+1];g.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}g.lineTo(...points.at(-1));g.stroke();}
const colours={1:'#e7f2ff',6:'#77c8a9',8:'#ff8e83',7:'#73adff',15:'#ecc56f',16:'#f2df69'};
// Use stored PubChem conformer coordinates and real bonds, not random dots.
export function moleculeGlyph(g,m,cx,cy,r,time=0){
 if(!m?.atoms?.length||!r)return;const n=m.atoms.length,mean=m.atoms.reduce((p,a)=>[p[0]+a.x/n,p[1]+a.y/n,p[2]+a.z/n],[0,0,0]),range=Math.max(.6,...m.atoms.map(a=>Math.hypot(a.x-mean[0],a.y-mean[1],a.z-mean[2]))),s=r/range,theta=time*.00045,co=Math.cos(theta),si=Math.sin(theta),p=new Map();
 for(const a of m.atoms){let x=a.x-mean[0],y=a.y-mean[1],z=a.z-mean[2],u=x*co+z*si,v=-x*si+z*co;p.set(a.id,{x:cx+u*s,y:cy+(y*.94-v*.34)*s,z:y*.34+v*.94,a})}
 g.save();g.lineWidth=clamp(r/12,1,2.4);g.strokeStyle='#e2f5f0d9';g.lineCap='round';for(const b of m.bonds){const a=p.get(b.a),c=p.get(b.b);if(!a||!c)continue;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(c.x,c.y);g.stroke()}
 for(const q of [...p.values()].sort((a,b)=>a.z-b.z)){const rad=clamp(s*(q.a.element===1?.17:.29),1.6,6),color=colours[q.a.element]||'#e3d8fb';const grad=g.createRadialGradient(q.x-rad*.35,q.y-rad*.35,0,q.x,q.y,rad);grad.addColorStop(0,'#fff');grad.addColorStop(.4,color);grad.addColorStop(1,color+'99');g.fillStyle=grad;g.beginPath();g.arc(q.x,q.y,rad,0,Math.PI*2);g.fill()}
 g.restore();
}
export function renderSection(g,maskCanvas,surface,shape,kind,w,h,active=false,part=-1){
 const {width:mw,height:mh,mask}=surface;const citrus=['orange','lemon'].includes(kind);const mc=maskCanvas.getContext('2d');maskCanvas.width=mw;maskCanvas.height=mh;
 const im=mc.createImageData(mw,mh),alpha=mc.createImageData(mw,mh),peak=Math.max(1,shape.peak),rind=citrus?.18:kind==='banana'?.15:.09;
 for(let i=0;i<mask.length;i++){if(!mask[i])continue;const z=shape.distance[i]/peak,j=i*4;const outer=z<rind,edge=z<.055,grain=(Math.sin(i*12.9898)*43758.5453)%1;
  let c=outer?[108,216,224]:citrus?[21+20*z,101+50*z,124+65*z]:kind==='banana'?[20+20*z,103+62*z,136+61*z]:[24+20*z,85+53*z,121+68*z];
  if(active&&part===0&&outer)c=[156,234,158];if(active&&part===1&&!outer)c=[255,225,154];if(edge&&!(active&&part===0))c=[153,222,239];if(outer&&!edge&&citrus)c=[122,200,215];
  im.data[j]=clamp(c[0]+grain*7,0,255);im.data[j+1]=clamp(c[1]+grain*7,0,255);im.data[j+2]=clamp(c[2]+grain*7,0,255);im.data[j+3]=edge?95:outer?(active&&part===0?165:50):(active&&part===1?145:73);
  alpha.data[j]=alpha.data[j+1]=alpha.data[j+2]=255;alpha.data[j+3]=mask[i];
 }
 mc.putImageData(im,0,0);g.clearRect(0,0,w,h);g.imageSmoothingEnabled=true;g.drawImage(maskCanvas,0,0,w,h);g.save();
 const [ax,ay]=shape.anchor, cx=ax*w,cy=ay*h,rad=Math.min(w,h)*Math.min(.46,peak/Math.min(mw,mh));
 g.lineWidth=Math.max(1.2,Math.min(w,h)*.012);g.lineCap='round';g.lineJoin='round';
 if(kind==='banana'){
  // The detector may see an entire bunch. A long reference section is
  // drawn only when the connected silhouette is a slender coherent region.
  // Otherwise show a localized transverse anatomical reference window.
  const path=shape.axis.map(([x,y])=>[x*w,y*h]),thick=Math.max(2,rad*.28);
  const coherent=shape.elongation>2.65&&shape.axis.every(([x,y])=>surface.mask[clamp(Math.floor(y*mh),0,mh-1)*mw+clamp(Math.floor(x*mw),0,mw-1)])&&path.length>7;
  if(coherent){
   g.lineCap='round';g.strokeStyle='#15394baf';g.lineWidth=thick*3.1;line(g,path);g.strokeStyle='#a5d5c97d';g.lineWidth=thick*2.15;line(g,path);
   for(let i=-1;i<=1;i++){const off=i*thick*.63,pts=path.map((v,j)=>{const a=path[Math.max(0,j-1)],b=path[Math.min(path.length-1,j+1)],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1;return [v[0]-dy/n*off,v[1]+dx/n*off]});g.strokeStyle=active&&part===2?'#80dfff':i===0?'#d7fafd':'#9bc7ce';g.lineWidth=(i===0?2.1:1.1)*(active&&part===2?1.6:1);line(g,pts);}
  }
  const R=Math.max(5,rad*.9);
  // Transverse banana reference: peel, pulp, three carpellary regions
  // and scattered vascular bundles. The number/location is schematic.
  const cut=g.createRadialGradient(cx-R*.2,cy-R*.25,R*.12,cx,cy,R*1.12);cut.addColorStop(0,'#e0eac4e8');cut.addColorStop(.7,'#90bdb5de');cut.addColorStop(1,'#2d667dcd');
  g.beginPath();g.ellipse(cx,cy,R,R*.88,.06,0,Math.PI*2);g.fillStyle=cut;g.fill();g.strokeStyle='#d9f9e3ed';g.lineWidth=Math.max(1.5,R*.08);g.stroke();
  for(let i=0;i<34;i++){const a=i*2.399963,rr=R*.78*Math.sqrt((i+.5)/34);g.beginPath();g.ellipse(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*.84,Math.max(.6,R*.018),Math.max(.4,R*.012),a,0,Math.PI*2);g.fillStyle='#f0f8e547';g.fill()}
  g.lineWidth=Math.max(.9,R*.028);
  for(let i=0;i<3;i++){const a=i*2*Math.PI/3-Math.PI/2;g.save();g.translate(cx,cy);g.rotate(a);g.beginPath();g.moveTo(0,0);g.bezierCurveTo(R*.26,-R*.43,R*.73,-R*.26,R*.76,0);g.bezierCurveTo(R*.73,R*.26,R*.26,R*.43,0,0);g.fillStyle='#386a7fa6';g.fill();g.strokeStyle='#d7eee0b0';g.stroke();g.restore()}
  for(let i=0;i<14;i++){const a=i*2.399963,rr=R*(.36+.44*((i*.618)%1)),x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr*.85;g.fillStyle=active&&part===2?'#80dfff':'#f0f9cbdf';g.beginPath();g.ellipse(x,y,Math.max(1,R*.035),Math.max(.7,R*.024),a,0,Math.PI*2);g.fill()}
 }else if(citrus){
  const R=Math.max(5,rad*.92),count=10; // schematic, not a counted specimen
  g.beginPath();g.arc(cx,cy,R*1.15,0,Math.PI*2);g.fillStyle='#15364bd0';g.fill();g.strokeStyle='#d2e7d0bc';g.lineWidth=Math.max(1.5,R*.07);g.stroke();
  g.lineWidth=Math.max(.8,R*.027);
  for(let i=0;i<count;i++){const a=i*2*Math.PI/count,b=(i+1)*2*Math.PI/count;g.beginPath();g.moveTo(cx,cy);g.arc(cx,cy,R,a+.014,b-.014);g.closePath();g.fillStyle=i%2?'#63aeb6a0':'#347a96be';g.fill();g.strokeStyle=active&&part===2?'#ffd18d':'#c2f4f3cd';g.stroke();
   for(let j=1;j<=4;j++){const v=a+(b-a)*(.18+.64*((j*0.618)%1)),rho=R*(.36+j*.115),x=cx+Math.cos(v)*rho,y=cy+Math.sin(v)*rho;g.save();g.translate(x,y);g.rotate(v);g.fillStyle=active&&part===3?'#9ce5f5':'#b7f4e4ae';g.beginPath();g.ellipse(0,0,Math.max(1,R*.035),Math.max(.7,R*.017),0,0,Math.PI*2);g.fill();g.restore()}
  }g.fillStyle='#e4faf3dd';g.beginPath();g.arc(cx,cy,Math.max(2,R*.08),0,2*Math.PI);g.fill();
 }else if(kind==='avocado'){
  const R=Math.max(5,rad*.98);
  g.beginPath();g.ellipse(cx,cy,R*.82,R*1.04,0,0,Math.PI*2);g.fillStyle=active&&part===1?'#ffe19aef':'#acd7a8be';g.fill();g.lineWidth=Math.max(2,R*.09);g.strokeStyle=active&&part===0?'#9cea9e':'#467a57';g.stroke();
  g.beginPath();g.ellipse(cx,cy+R*.12,R*.48,R*.56,0,0,Math.PI*2);g.fillStyle=active&&part===2?'#f1a279':'#b67c56';g.fill();g.strokeStyle='#ffe1b780';g.stroke();
 }else{
  const R=Math.max(7,rad*.7);g.beginPath();g.ellipse(cx,cy,R*1.4,R*1.4,0,0,Math.PI*2);g.fillStyle='#163a4bb8';g.fill();g.strokeStyle='#a1e5e9d8';g.beginPath();g.ellipse(cx,cy,R*1.32,R*1.24,0,0,Math.PI*2);g.stroke();
  for(let i=0;i<5;i++){const a=i*2*Math.PI/5-Math.PI/2;g.save();g.translate(cx,cy);g.rotate(a);g.beginPath();g.moveTo(0,0);g.bezierCurveTo(R*.42,-R*.48,R*1.02,-R*.28,R*.98,0);g.bezierCurveTo(R*1.02,R*.28,R*.42,R*.48,0,0);g.fillStyle=active&&part===2?'#c6adffbb':'#103b55dd';g.fill();g.strokeStyle='#cef4ee';g.stroke();g.fillStyle=active&&part===3?'#f1a279':'#f0ce9f';g.beginPath();g.ellipse(R*.62,0,R*.19,R*.105,0,0,Math.PI*2);g.fill();g.restore()}
 }
 // Distinct interior structures are visible from the first detected frame.
 g.restore();mc.putImageData(alpha,0,0);g.globalCompositeOperation='destination-in';g.drawImage(maskCanvas,0,0,w,h);g.globalCompositeOperation='source-over';
}
