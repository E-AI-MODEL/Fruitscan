// node identity-runtime.mjs <sprites-prefix> [runs per scenario=60] [worker k/n] [rule: now|before]
// Do items keep their own number? SIMULATED: real cut-outs of fruit (identity_sprites.py) move over a real
// background, 15 pictures a second, one analysis at a time that needs 400 to 900 ms. The analysis is a
// stand-in: it finds what is at least 45% visible, with 3% error in the box, and misses more in a crossing.
// The real follower, rebind() and tracker run in the order the app uses. Two items are always the same product
// and have the same colour histogram, so only their look can tell them apart.
import fs from 'node:fs';import {ItemFollower,heldItems,isCurrent,replacedItems} from '../../../src/item-follow.mjs';import {InstanceTracker} from '../../../src/instance-tracks.mjs';import {iou} from '../../../src/identity-tracking.mjs';import {rebind} from '../../../src/item-identity.mjs';
const [prefix,count='60',part='0/1',rule='now']=process.argv.slice(2),M=JSON.parse(fs.readFileSync(prefix+'.json')),B=fs.readFileSync(prefix+'.bin'),S=M.side,[W,H]=M.background,K=[3.75,3.75],[mine,parts]=part.split('/').map(Number),round=M.items.map((t,i)=>({...t,i})).filter(t=>['apple','orange'].includes(t.cls)&&t.aspect>.8&&t.aspect<1.25);
let seed=1;const rnd=()=>((seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff),between=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
// what: [{sprite,x,y,r,turn}] back to front in frame pixels; card: [x0,y0,x1,y1] in front of all.
function picture(back,what,card,light){
 const data=new Uint8ClampedArray(W*H*4),o=M.items.length*S*S*3+back*W*H*3;for(let i=0;i<W*H;i++){for(let c=0;c<3;c++)data[4*i+c]=B[o+3*i+c]*light+(rnd()-.5)*8;data[4*i+3]=255;}
 for(const d of what){const co=Math.cos(d.turn),si=Math.sin(d.turn),base=d.sprite*S*S*3;for(let y=Math.max(0,Math.floor(d.y-d.r));y<Math.min(H,d.y+d.r);y++)for(let x=Math.max(0,Math.floor(d.x-d.r));x<Math.min(W,d.x+d.r);x++){const u=(x+.5-d.x)/d.r,v=(y+.5-d.y)/d.r;if(u*u+v*v>.96)continue;const p=Math.max(0,Math.min(S-1.01,((u*co+v*si)+1)/2*S-.5)),q=Math.max(0,Math.min(S-1.01,((v*co-u*si)+1)/2*S-.5)),a=p|0,b=q|0,f=p-a,g=q-b,j=base+3*(b*S+a),i=4*(y*W+x);for(let c=0;c<3;c++)data[i+c]=((B[j+c]*(1-f)+B[j+3+c]*f)*(1-g)+(B[j+3*S+c]*(1-f)+B[j+3*S+3+c]*f)*g)*light+(rnd()-.5)*8;}}
 if(card)for(let y=Math.max(0,card[1]|0);y<Math.min(H,card[3]);y++)for(let x=Math.max(0,card[0]|0);x<Math.min(W,card[2]);x++){const i=4*(y*W+x);data[i]=200+12*Math.sin(x/9);data[i+1]=155+9*Math.sin(y/7);data[i+2]=130;}
 return {data,width:W,height:H};
}
function visible(what,k,card){const d=what[k];let n=0,all=0,b=[1e9,1e9,-1e9,-1e9];for(let v=-.95;v<1;v+=.1)for(let u=-.95;u<1;u+=.1){if(u*u+v*v>1)continue;all++;const x=d.x+u*d.r,y=d.y+v*d.r;if(x<0||y<0||x>W||y>H||card&&x>card[0]&&x<card[2]&&y>card[1]&&y<card[3]||what.slice(k+1).some(o=>Math.hypot(o.x-x,o.y-y)<o.r))continue;n++;b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)];}
 const e=d.r*.05;return {part:n/all,box:[b[0]-e,b[1]-e,b[2]-b[0]+2*e,b[3]-b[1]+2*e].map((v,i)=>v*K[i%2])};}
// Each scenario: world(t) -> {what:[{key,...}],card}, in ms; `until`; what must hold is judged on `key`.
const SCENARIOS={
 crossing(){const [a,b]=two(),r=between(20,30),dir=pick([-1,1]),dy=between(4,16),speed=between(.045,.12),drift=between(-6,6),t0=1500;return {until:9000,world:t=>{const d=Math.max(-1,Math.min(1,(t-t0-75/speed)*speed/75)),sway=drift*Math.sin(t/900);return {what:[{key:'B',sprite:b,x:128-dir*d*75+sway,y:96-dy/2,r},{key:'A',sprite:a,x:128+dir*d*75+sway,y:96+dy/2,r:r*1.04}]};}};},
 covered(){const [a,b]=two(),r=between(20,30),len=between(500,2300),drift=between(4,12);return {until:6500,world:t=>{const s=drift*Math.sin(t/800),what=[{key:'A',sprite:a,x:75+s,y:96,r},{key:'B',sprite:b,x:180+s,y:96,r}];return {what,card:t>1800&&t<1800+len?[75+s-r-6,96-r-6,75+s+r+6,96+r+6]:null};}};},
 replaced(){const [a,b,c]=three(),r=between(20,30),len=between(500,2300),drift=between(4,12);return {until:6500,world:t=>{const s=drift*Math.sin(t/800),off=t>1800+len/2;return {what:[{key:off?'C':'A',sprite:off?c:a,x:75+s,y:96,r},{key:'B',sprite:b,x:180+s,y:96,r}],card:t>1800&&t<1800+len?[75+s-r-6,96-r-6,75+s+r+6,96+r+6]:null};}};},
 exchanged(){const [a,b]=two(),r=between(20,28),len=between(700,2300),drift=between(4,12);return {until:7000,world:t=>{const s=drift*Math.sin(t/800),off=t>1800+len/2;return {what:[{key:off?'B':'A',sprite:off?b:a,x:90+s,y:96,r},{key:off?'A':'B',sprite:off?a:b,x:165+s,y:96,r}],card:t>1800&&t<1800+len?[50+s,55,205+s,137]:null};}};},
 behindReplaced(){const [a,b,c]=three(),r=between(20,28),dir=pick([-1,1]),speed=between(.045,.1),t0=1500;return {until:9000,world:t=>{const d=Math.max(-1,Math.min(1,(t-t0-75/speed)*speed/75));return {what:[{key:d<0?'B':'C',sprite:d<0?b:c,x:128-dir*d*75,y:94,r},{key:'A',sprite:a,x:128+dir*d*75,y:99,r:r*1.12}]};}};},
};
const same=c=>round.filter(t=>t.cls===c);function two(){const c=pick(['apple','orange']),a=pick(same(c));let b;do b=pick(same(c));while(b===a);return [a.i,b.i];}
function three(){const [a,b]=two(),l=same(M.items[a].cls).filter(t=>t.i!==a&&t.i!==b);return [a,b,pick(l).i];}
function run({world,until}){
 const follower=new ItemFollower(),tracker=new InstanceTracker(),back=Math.floor(rnd()*M.backgrounds),ph=rnd()*9,box=d=>[(d.x-d.r)*K[0],(d.y-d.r)*K[1],2*d.r*K[0],2*d.r*K[1]];let tracks=[],job=null,free=0;const shown=[];let ms=0,answers=0,most=0;
 for(let t=0;t<=until;t+=66){const w=world(t),light=1+.08*Math.sin(t/700+ph),what=w.what.map((d,i)=>({...d,turn:.08*Math.sin(t/1100+i*2+ph)}));follower.see(picture(back,what,w.card,light),t,K);
  const place=k=>{const n=follower.now(k.id);if(n){k.unseen=n.lost;if(!n.lost){k.bbox=n.bbox;k.followedAt=t;}}};tracks.forEach(place);
  if(job&&t>=job.ready){const {at,named}=job;job=null;const from=performance.now(),known=follower.pinnedAt===at;let links=null;
   if(known){if(rule==='now')links=rebind({known:[...tracks,...tracker.hidden],instances:named,follower,time:at});for(const k of tracks){const b=follower.pinnedBox(k.id);if(b){k.bbox=k.observedBox=b;k.velocity=[0,0];}}for(const id of replacedItems([...tracks,...tracker.hidden].filter(k=>!links||!follower.known(k.id)),follower,named))tracker.forget(id);}
   tracks=tracker.update(named,t,at,links);if(known){const held=heldItems(tracker.hidden,{pinned:id=>follower.pinnedBox(id),instances:named,withheld:[],now:t});follower.anchor(tracks,held,tracker.hidden);tracks=[...tracks,...held];tracks.forEach(place);}
   const cost=performance.now()-from;ms+=cost;answers++;most=Math.max(most,cost);free=t+66;}
  if(!job&&t>=free){follower.pin();const near=what.length>1&&Math.hypot(what[0].x-what[1].x,what[0].y-what[1].y)<what[0].r*1.9,named=[];what.forEach((d,k)=>{const v=visible(what,k,w.card);if(v.part<.45||rnd()<(near?.3:.04))return;const j=()=>(rnd()-.5)*.06,b=v.box;named.push({class:M.items[d.sprite].cls,score:.8,form:'whole',colour:[1],observedAt:t,bbox:[b[0]+j()*b[2],b[1]+j()*b[3],b[2]*(1+j()),b[3]*(1+j())]});});if(rnd()<.5)named.reverse();job={at:t,ready:t+between(400,900),named};}
  shown.push({t,what:what.map((d,k)=>({key:d.key,part:visible(what,k,w.card).part,box:box(d)})),labels:tracks.filter(k=>!k.unseen&&isCurrent(k,t,1100)).map(k=>({id:k.id,box:k.bbox}))});
 }
 return {shown,ms:ms/answers,most};
}
const total={};
for(const [name,make] of Object.entries(SCENARIOS)){const T=total[name]={runs:0,items:0,kept:0,renewed:0,missing:0,wrong:0,wrongPictures:0,pictures:0,shown:0,covered:0,shownCovered:0};
 for(let n=0;n<+count;n++){seed=1000003*(n+1)+name.length*7919;const plan=make();if(n%parts!==mine)continue;const {shown,ms,most}=run(plan);T.runs++;T.ms=(T.ms||0)+ms;T.most=Math.max(T.most||0,most);
  const own={},on=(s,o)=>s.labels.filter(l=>iou(l.box,o.box)>=.5).sort((a,b)=>iou(b.box,o.box)-iou(a.box,o.box))[0]?.id;
  // The number an item has before anything happens is its own.
  for(const s of shown)if(s.t<1500)for(const o of s.what){const id=on(s,o);if(id!==undefined)own[o.key]=id;}
  for(const s of shown)if(s.t>=1500)for(const o of s.what){if(o.part>=.6){T.pictures++;const id=on(s,o);if(id!==undefined)T.shown++;if(id!==undefined&&Object.entries(own).some(([k,v])=>k!==o.key&&v===id))T.wrongPictures++;}else if(o.part<.15){T.covered++;if(on(s,o)!==undefined&&!s.what.some(q=>q!==o&&q.part>.6&&iou(q.box,o.box)>.4))T.shownCovered++;}}
  const end=shown.at(-1);for(const o of end.what){T.items++;const id=on(end,o);if(id===undefined)T.missing++;else if(own[o.key]!==undefined&&id===own[o.key])T.kept++;else if(Object.entries(own).some(([k,v])=>k!==o.key&&v===id)){T.wrong++;if(process.env.EAI_SHOW)console.log(name,n,'wrong',o.key,id,JSON.stringify(own));}else T.renewed++;}}
 T.ms=+(T.ms/T.runs).toFixed(2);T.most=+T.most.toFixed(1);}
console.log(JSON.stringify({split:M.split,sprites:M.sha256.slice(0,12),rule,part,total}));
