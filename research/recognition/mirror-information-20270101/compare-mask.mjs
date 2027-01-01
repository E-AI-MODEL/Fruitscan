import {chromium} from 'playwright';
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';
const [planFile,rawFile,imageDir,moduleDir,outFile,chromiumBin]=process.argv.slice(2);
const plan=JSON.parse(fs.readFileSync(planFile)),raw=JSON.parse(fs.readFileSync(rawFile)),types={'.js':'text/javascript','.mjs':'text/javascript','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;if(u==='/'){r.setHeader('content-type','text/html');return r.end('<!doctype html><body>mask research</body>');}const f=u.startsWith('/images/')?path.join(imageDir,path.basename(u)):u.startsWith('/modules/')?path.join(moduleDir,path.basename(u)):null;if(!f||!fs.existsSync(f)){r.statusCode=404;return r.end();}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:chromiumBin});try{const p=await browser.newPage();await p.goto(base+'/');
const res=await p.evaluate(async ({plan,raw})=>{
 const {mirrorSurface,mirrorLabelSurface}=await import('/modules/mirror-frame.mjs'),{surfaceMask}=await import('/modules/engine.js');
 const rows=[],W=480,H=640,c=Object.assign(document.createElement('canvas'),{width:W,height:H}),g=c.getContext('2d',{alpha:false}),crop=Object.assign(document.createElement('canvas'),{width:64,height:64}),cg=crop.getContext('2d',{alpha:false,willReadFrequently:true});
 const img=new Image();for(const row of plan){img.src='/images/'+row.id+'.jpg';await img.decode();let fit=Math.min(W/img.width,H/img.height)*.94;
  for(const time of [0,4]){g.setTransform(1,0,0,1,0,0);g.fillStyle='#777';g.fillRect(0,0,W,H);g.translate(W*(.5+.08*Math.sin(time*2.7)),H*(.5+.08*Math.sin(time*2.1)));g.rotate(.10*Math.sin(time*1.6));g.scale(fit,fit);g.translate(-img.width/2,-img.height/2);g.drawImage(img,0,0);g.setTransform(1,0,0,1,0,0);
   for(const [j,v] of raw.filter(x=>x.id===row.id&&x.time===time).entries())for(const [i,d] of v.shipped.entries()){
    if(!d.eligible)continue;const [x,y,bw,bh]=d.bbox,pad=d.class==='banana'?.13:0,l=Math.max(0,x-bw*pad),u=Math.max(0,y-bh*pad),r=Math.min(W,x+bw*(1+pad)),b=Math.min(H,y+bh*(1+pad));if(r-l<12||b-u<12)continue;const box=[l,u,r-l,b-u];cg.drawImage(c,...box,0,0,64,64);const pixels=cg.getImageData(0,0,64,64).data,t0=performance.now(),a=mirrorSurface(pixels,64,d.class,box,0),t1=performance.now(),n=mirrorLabelSurface(pixels,64,d.class,box,0),t2=performance.now(),mask=surfaceMask(pixels,64,64,d.class);
    const old=a?.condition?.state==='observed',light=n?.condition?.state==='observed';let thumbnail=null;
    if(old!==light){const v=Object.assign(document.createElement('canvas'),{width:128,height:64}),vg=v.getContext('2d');vg.drawImage(crop,0,0);vg.drawImage(crop,64,0);if(mask){let im=vg.getImageData(64,0,64,64);for(let n=0;n<mask.mask.length;n++)if(mask.mask[n]){im.data[n*4]=Math.round(im.data[n*4]*.55);im.data[n*4+1]=Math.min(255,Math.round(im.data[n*4+1]*.55+115));im.data[n*4+2]=Math.min(255,Math.round(im.data[n*4+2]*.55+80));}vg.putImageData(im,64,0);}thumbnail=v.toDataURL('image/png').split(',')[1];}
    rows.push({id:row.id,time,view:j,proposal:i,truth:d.truth,kind:d.class,score:d.score,old,light,oldCondition:a?.condition??null,newCondition:n?.condition??null,oldMs:t1-t0,newMs:t2-t1,thumbnail});
   }
  }
 }
 return rows;
},{plan,raw});
fs.writeFileSync(outFile,JSON.stringify(res,null,2));console.log('actual crops',res.length);
}finally{await browser.close();server.close();}
