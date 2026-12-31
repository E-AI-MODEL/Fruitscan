import test from 'node:test';import assert from 'node:assert/strict';
import {ItemFollower,movedBox,isCurrent,heldItems,HELD_MS} from '../src/item-follow.mjs';import {iou} from '../src/identity-tracking.mjs';
// A drawn world on a 256 x 192 frame; source pixels are five times as many. Every disc has its own markings.
const W=256,H=192,K=[5,5];
function frame(discs,light=1){const data=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=[120+8*Math.sin(x/9),125+8*Math.sin(y/7),130];for(const d of discs){const u=(x-d.x)/d.r,v=(y-d.y)/d.r;if(u*u+v*v<1){const m=18*Math.sin(u*(5+d.s))+18*Math.cos(v*(7-d.s)+d.s);c=[d.c[0]+m,d.c[1]+m,d.c[2]+m];}}const i=4*(y*W+x);data[i]=c[0]*light;data[i+1]=c[1]*light;data[i+2]=c[2]*light;data[i+3]=255;}return {data,width:W,height:H};}
const RED=[190,50,40],GREEN=[70,150,60],box=d=>[(d.x-d.r)*5,(d.y-d.r)*5,d.r*10,d.r*10],disc=(x,y,r=22,c=RED,s=1)=>({x,y,r,c,s});
// Analysis of the frame at 0 ms, ready at `done`; the world is drawn from world(t) every 40 ms.
function run(world,done,until,step=40){const f=new ItemFollower(),log=[];f.see(frame(world(0)),0,K);f.pin();for(let t=step;t<=until;t+=step){f.see(frame(world(t),1+.12*Math.sin(t/300)),t,K);if(t===done)f.anchor(world(0).map((d,i)=>({id:i+1,bbox:box(d)})));if(t>=done)log.push(world(t).map((_,i)=>f.now(i+1)));}return {f,log};}
test('an analysis that is 600 ms old is drawn where the item is now',()=>{
 const at=t=>[disc(70+t*.09,80+20*Math.sin(t/400),22*(1+t/6000))],{f,log}=run(at,600,1200);
 for(const [n,[p]] of log.entries()){const t=600+n*40;assert.equal(p.lost,false,`at ${t}`);assert.ok(iou(p.bbox,box(at(t)[0]))>.85,`${t}: ${iou(p.bbox,box(at(t)[0])).toFixed(2)}`);}
 assert.ok(iou(box(at(600)[0]),box(at(0)[0]))<.2,'the place in the analysed frame would be wrong');assert.equal(f.items.size,1);
});
test('a covered item is not shown, and is shown again when the same item reappears',()=>{
 const at=t=>[disc(120,90),...(t>=400&&t<700?[disc(124,92,34,[205,150,125],3)]:[])],f=new ItemFollower();f.see(frame(at(0)),0,K);f.pin();f.anchor([{id:1,bbox:box(at(0)[0])}]);
 for(let t=40;t<1000;t+=40){f.see(frame(at(t)),t,K);assert.equal(f.now(1).lost,t>=400&&t<700,`at ${t}`);}
});
test('another item in the same place does not inherit the name',()=>{
 for(const other of [disc(120,90,22,GREEN,1),disc(120,90,22,RED,4)]){const at=t=>[t<400?disc(120,90):other],{f}=run(at,200,800);assert.equal(f.now(1).lost,true);}
});
test('an empty place and a flat picture show nothing',()=>{const {f}=run(t=>t<400?[disc(120,90)]:[],200,800);assert.equal(f.now(1).lost,true);const g=new ItemFollower(),flat={data:new Uint8ClampedArray(W*H*4).fill(128),width:W,height:H};g.see(flat,0,K);g.pin();g.anchor([{id:1,bbox:[300,300,200,200]}]);g.see(flat,40,K);assert.equal(g.now(1).lost,true,'no picture content is no evidence');});
test('two alike items that pass each other never end in one place',()=>{
 const at=t=>[disc(60+t*.12,90,20,RED,1),disc(200-t*.12,96,20,RED,2)],f=new ItemFollower();f.see(frame(at(0)),0,K);f.pin();f.anchor(at(0).map((d,i)=>({id:i+1,bbox:box(d)})));
 for(let t=40;t<=1100;t+=40){f.see(frame(at(t)),t,K);const [a,b]=[f.now(1),f.now(2)],truth=at(t).map(box);if(!a.lost&&!b.lost)assert.ok(iou(a.bbox,b.bbox)<.5||iou(truth[0],truth[1])>=.3,`at ${t}`);for(const [p,q] of [[a,1],[b,0]])if(!p.lost&&iou(truth[0],truth[1])<.1)assert.ok(iou(p.bbox,truth[q])<.3,`swapped at ${t}`);}
});
test('positions in the analysed frame stay available while the picture moves on',()=>{
 const at=t=>[disc(70+t*.1,90)],f=new ItemFollower();f.see(frame(at(0)),0,K);f.pin();f.anchor([{id:1,bbox:box(at(0)[0])}]);for(let t=40;t<=400;t+=40)f.see(frame(at(t)),t,K);
 assert.equal(f.pin(),400);for(let t=440;t<=800;t+=40)f.see(frame(at(t)),t,K);assert.ok(iou(f.pinnedBox(1),box(at(400)[0]))>.85);assert.equal(f.pinnedBox(9),null);
});
test('memory is bounded and a new picture size or a reset forgets everything',()=>{
 const f=new ItemFollower();for(let t=0;t<9000;t+=16)f.see(frame([]),t,K);assert.ok(f.frames.length<=24,String(f.frames.length));
 f.pin();f.anchor([{id:1,bbox:[300,300,200,200]}]);f.see({data:new Uint8ClampedArray(64*64*4),width:64,height:64},9100,K);assert.equal(f.frames.length,1);assert.equal(f.items.size,0);assert.equal(f.pinned,null);assert.equal(f.anchor([{id:1,bbox:[0,0,50,50]}]),false);
});
test('only evidence in the newest frame stretches the time on screen, and never past the memory',()=>{
 assert.equal(isCurrent({seen:0},1100,1100),true);assert.equal(isCurrent({seen:0},1101,1100),false,'without a follower the limit is unchanged');
 assert.equal(isCurrent({seen:0,followedAt:1990},2000,1100),true);assert.equal(isCurrent({seen:0,followedAt:1700},2000,1100),false,'the camera stands still');assert.equal(isCurrent({seen:0,followedAt:1990,unseen:true},2000,1100),false);assert.equal(isCurrent({seen:0,followedAt:HELD_MS+1},HELD_MS+1,1100),false);
});
test('an overlooked item stays only without a contradiction',()=>{
 const t={id:1,seen:0},b=[100,100,80,80],ask=o=>heldItems([t],{pinned:()=>b,instances:[],withheld:[],now:900,...o}).length;assert.equal(ask({}),1);assert.equal(ask({pinned:()=>null}),0,'its patch was not found in that frame');
 assert.equal(ask({instances:[{bbox:[110,100,80,80]}]}),0);assert.equal(ask({withheld:[{bbox:b,reason:'other product or background'}]}),0);assert.equal(ask({withheld:[{bbox:b,reason:'identity uncertain'}]}),1);assert.equal(ask({now:HELD_MS+1}),0);
});
test('a contour moves and grows with its item',()=>{assert.deepEqual(movedBox([90,90,120,120],[100,100,100,100],[200,50,200,200]),[180,30,240,240]);});
const bytes=f=>new Set([...f.frames.map(q=>q.frame),f.pinned?.f.frame].filter(Boolean)).values().reduce((s,q)=>s+q.data.byteLength,0);
test('an analysis that never answers does not keep pictures: bounded over 60 s',()=>{
 for(const step of [16,100,400]){const f=new ItemFollower();f.see(frame([]),0,K);f.pin();let most=0,peak=0;for(let t=step;t<=60000;t+=step){f.see({data:new Uint8ClampedArray(W*H*4),width:W,height:H},t,K);most=Math.max(most,f.frames.length);peak=Math.max(peak,bytes(f));}
  assert.ok(most<=25,`${most} frames at ${step} ms`);assert.ok(peak<=25*W*H*4,`${peak} bytes`);assert.equal(f.pinned,null,'the pin has expired');assert.equal(f.anchor([{id:1,bbox:[300,300,200,200]}]),false);assert.equal(f.items.size,0);}
});
test('the time limit is about the pinned frame: a new pin after a lost one works',()=>{
 const at=t=>[disc(70+(t%4000)*.02,90)],f=new ItemFollower();f.see(frame(at(0)),0,K);f.pin();for(let t=40;t<=3000;t+=40)f.see(frame(at(t)),t,K);assert.equal(f.pinned,null);
 assert.equal(f.pin(),3000);for(let t=3040;t<=3600;t+=40)f.see(frame(at(t)),t,K);assert.equal(f.anchor([{id:1,bbox:box(at(3000)[0])}]),true);const n=f.now(1);assert.equal(n.lost,false);assert.ok(iou(n.bbox,box(at(3600)[0]))>.85);
});
test('a slow answer inside the limit is brought up to date, one past it is refused',()=>{
 for(const [late,ok] of [[1080,true],[1480,true],[1560,false]]){const at=t=>[disc(60+t*.05,90)],f=new ItemFollower();f.see(frame(at(0)),0,K);f.pin();for(let t=40;t<=late;t+=40)f.see(frame(at(t)),t,K);assert.equal(f.anchor([{id:1,bbox:box(at(0)[0])}]),ok,`${late} ms`);if(ok)assert.ok(iou(f.now(1).bbox,box(at(late)[0]))>.8);else assert.equal(f.now(1),null);}
});
test('a late analysis keeps a name that was given in time, never renews it and never shows a new one',async()=>{
 const {InstanceTracker}=await import('../src/instance-tracks.mjs'),{lateItems}=await import('../src/item-follow.mjs');
 const see=(at,x=100)=>[{class:'apple',score:.9,bbox:[x,100,80,80],form:'whole',colour:[1],observedAt:at}],late=(k,now,o)=>lateItems(k.active,k.active.filter(t=>now-t.seen<=1100),{pinned:()=>[100,100,80,80],now,...o});
 const k=new InstanceTracker();const [a]=k.update(see(0),700,0);assert.equal(a.timely,0);
 assert.equal(k.update(see(900),2200,900).length,0,'too late to be admitted, as before');
 let [t]=late(k,2200);assert.equal(t.id,a.id);assert.equal(t.seen,0,'only as recent as the last picture judged in time');assert.equal(k.active[0].seen,900,'the memory itself is unchanged');
 assert.equal(late(k,HELD_MS+1).length,0);assert.equal(late(k,2200,{pinned:()=>null}).length,0,'its patch was not found in that picture');
 // The next one overlooks it: the late picture still may not count as evidence for the screen.
 k.update([],2400,2300);assert.equal(k.hidden[0].seen,900);const held=now=>heldItems(k.hidden,{pinned:()=>[100,100,80,80],instances:[],withheld:[],now});assert.equal(held(2400)[0].seen,0);assert.equal(held(HELD_MS+1).length,0);
 // In time again: renewed.
 const [b]=k.update(see(2500),3000,2500);assert.equal(b.id,a.id);assert.equal(b.timely,2500);
 const n=new InstanceTracker();n.update(see(0),1300,0);assert.equal(n.active[0].timely,null);assert.equal(late(n,1300).length,0,'never named in time: not shown');n.update([],1500,1400);assert.equal(heldItems(n.hidden,{pinned:()=>[100,100,80,80],instances:[],withheld:[],now:1500}).length,0);
});
test('the comparison in one go gives, to the last bit, what the plain steps give',async()=>{
 const {likeness}=await import('../src/item-follow.mjs');let seed=3;const r=()=>((seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff),W=64,H=48,data=Uint8ClampedArray.from({length:W*H*4},(_,i)=>i%4===3?255:128+60*Math.sin(i/90)+60*r()),grid=Float32Array.from({length:392},()=>r()-.5),n=grid.length/2;
 // As it was: sample all, then take the mean out of each colour, then multiply.
 const plain=(cx,cy,w,h)=>{const v=new Float32Array(3*n);for(let i=0,k=0;i<grid.length;i+=2,k+=3){let x=cx+grid[i]*w-.5,y=cy+grid[i+1]*h-.5;x=x<0?0:x>W-1.001?W-1.001:x;y=y<0?0:y>H-1.001?H-1.001:y;const x0=x|0,y0=y|0,a=x-x0,b=y-y0,p=(y0*W+x0)*4,q=p+W*4,s=(1-a)*(1-b),t=a*(1-b),u=(1-a)*b,z=a*b;for(let c=0;c<3;c++)v[k+c]=data[p+c]*s+data[p+4+c]*t+data[q+c]*u+data[q+4+c]*z;}
  const mean=[0,0,0];for(let i=0;i<v.length;i++)mean[i%3]+=v[i]/n;let e=0;for(let i=0;i<v.length;i++){v[i]-=mean[i%3];e+=v[i]*v[i];}return {v,mean,energy:Math.sqrt(e)};};
 for(let k=0;k<200;k++){const patch=plain(W*r(),H*r(),6+30*r(),6+30*r()),[x,y,w,h]=[W*r(),H*r(),4+40*r(),4+40*r()],b=plain(x,y,w,h),out=new Float32Array(3*n),mean=[0,0,0];let s=0;for(let i=0;i<3*n;i++)s+=patch.v[i]*b.v[i];
  assert.equal(likeness({data,width:W,height:H},x,y,w,h,grid,out,patch,mean),s/patch.energy/b.energy);assert.deepEqual(mean,b.mean);assert.deepEqual(out,b.v);}
 const flat={data:new Uint8ClampedArray(W*H*4).fill(90),width:W,height:H};assert.equal(likeness(flat,20,20,10,10,grid,new Float32Array(3*n),plain(30,20,20,20),[0,0,0]),0,'nothing to compare');
});
test('a contour is for an item that is whole, in view, told from others and not lost',async()=>{
 const {mayHaveContour}=await import('../src/item-follow.mjs'),t={seen:5,form:'whole',neighbours:[],geometryAmbiguous:false};assert.equal(mayHaveContour(t),true);
 for(const no of [{form:'prepared'},{form:'unknown'},{form:undefined},{geometryAmbiguous:true},{unseen:true},{identityLostAt:5}])assert.equal(mayHaveContour({...t,...no}),false,JSON.stringify(no));
 assert.equal(mayHaveContour({...t,identityLostAt:4}),true,'lost in an earlier analysis');assert.equal(mayHaveContour({seen:5}),true,'the released recogniser gives no state');assert.equal(mayHaveContour({seen:5,geometryAmbiguous:true}),false);
});
