import {chromium} from 'playwright';import fs from 'node:fs';import path from 'node:path';import http from 'node:http';
const [dist,planFile,imageDir,resultFile,chromiumBin]=process.argv.slice(2);
const plan=JSON.parse(fs.readFileSync(planFile)),types={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.jpg':'image/jpeg','.json':'application/json','.html':'text/html'};
const asset=prefix=>fs.readdirSync(path.join(dist,'assets')).find(n=>n.startsWith(prefix)&&n.endsWith('.js'));
const workerPaths=['mirror-detector-worker-','produce-worker-'].map(asset);if(workerPaths.includes(undefined))throw Error('Missing workers');
const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;if(u==='/'){r.setHeader('content-type','text/html');return r.end('<!doctype html><body>diagnostic');}const f=u.startsWith('/images/')?path.join(imageDir,path.basename(u)):path.join(dist,u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:chromiumBin});try{const p=await browser.newPage();await p.goto(base+'/');
const res=await p.evaluate(async ({plan,workerPaths})=>{
 const classes=['apple','banana','orange','carrot'],make=(file,url)=>{const w=new Worker('/assets/'+file,{type:'module'});let i=0;return frame=>new Promise((ok,no)=>{const id=++i;const listener=({data})=>{if(data.id!==id)return;w.removeEventListener('message',listener);data.error?no(Error(data.error)):ok(data.result);};w.addEventListener('message',listener);w.postMessage({id,url,frame});});};
 const call=[make(workerPaths[0],location.origin+'/model/model.json'),make(workerPaths[1],location.origin+'/produce-model/')];await Promise.all(call.map(c=>c(undefined)));
 const results=[];
 for(const row of plan){const image=new Image();image.src='/images/'+row.id+'.jpg';await image.decode();const W=480,H=640,canvas=Object.assign(document.createElement('canvas'),{width:W,height:H}),g=canvas.getContext('2d',{alpha:false}),fit=Math.min(W/image.width,H/image.height)*.94;
  for(const time of [0,2,4,7]){g.setTransform(1,0,0,1,0,0);g.fillStyle='#777';g.fillRect(0,0,W,H);g.translate(W*(.5+(time>6?.16:.08)*Math.sin(time*2.7)),H*(.5+.08*Math.sin(time*2.1)));g.rotate(.10*Math.sin(time*1.6));g.scale(fit,fit);g.translate(-image.width/2,-image.height/2);const matrix=g.getTransform();g.drawImage(image,0,0);g.setTransform(1,0,0,1,0,0);
   const views=[[0,0,W,H],...row.hands.slice(0,2).map(b=>{let points=[[b[0],b[1]],[b[0],b[3]],[b[2],b[1]],[b[2],b[3]]].map(([x,y])=>matrix.transformPoint(new DOMPoint(x*image.width,y*image.height)));let x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y)),r=Math.max(...points.map(p=>p.x)),bot=Math.max(...points.map(p=>p.y));let pad=.4*Math.max(r-x,bot-y);x=Math.max(0,Math.floor(x-pad));y=Math.max(0,Math.floor(y-pad));r=Math.min(W,Math.ceil(r+pad));bot=Math.min(H,Math.ceil(bot+pad));return[x,y,r-x,bot-y];}).filter(b=>b[2]>8&&b[3]>8)];
   for(const [x,y,w,h] of views){let pixels=g.getImageData(x,y,w,h).data;let a=await call[0]({pixels,width:w,height:h}),b=await call[1]({pixels,width:w,height:h});let pred=r=>r.predictions.filter(o=>classes.includes(o.class)).map(o=>({...o,bbox:o.bbox.map((v,i)=>v+(i===0?x:i===1?y:0))}));results.push({id:row.id,time,view:[x,y,w,h],shipped:pred(a),other:pred(b),ms:[a.ms,b.ms]});}
  }
 }
 return results;
},{plan,workerPaths});
fs.writeFileSync(resultFile,JSON.stringify(res,null,2));console.log('diagnostic views',res.length);
}finally{await browser.close();server.close();}
