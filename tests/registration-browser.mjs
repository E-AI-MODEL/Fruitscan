import {chromium} from 'playwright';import assert from 'node:assert/strict';import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),temp=fs.mkdtempSync(path.join(os.tmpdir(),'banana-motion-')),cam=path.join(temp,'banana-motion.y4m');
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-loop','1','-i',path.join(root,'public/fixtures/banana-single.jpg'),'-vf','scale=480:640,rotate=0.28*sin(2*PI*t/4):ow=iw:oh=ih:fillcolor=0xc6c6c6,pad=544:704:32:32:color=0xc6c6c6,crop=480:640:x=32+20*sin(2*PI*t/4):y=32+20*cos(2*PI*t/4),format=yuv420p','-r','12','-t','4','-y',cam]);
const port=process.env.FRUITSCAN_MOTION_PORT||'8773',server=spawn('python',['-m','http.server',port,'--bind','127.0.0.1','--directory',path.join(root,'dist')],{cwd:root,stdio:'ignore'});let browser;try{
 const url='http://127.0.0.1:'+port+'/';for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150));}
 const opt={headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+cam,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']};if(process.env.FRUITSCAN_CHROMIUM_BIN)opt.executablePath=process.env.FRUITSCAN_CHROMIUM_BIN;
 browser=await chromium.launch(opt);const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,permissions:['camera']});
 await p.goto(url);await p.locator('#close-about').click();await p.locator('#start').click();await p.locator('.target[data-registration=registered]').waitFor({timeout:120000});
 const readings=[];for(let i=0;i<25;i++){
  const r=await p.evaluate(()=>{const t=document.querySelector('.target[data-registration=registered]'),v=document.querySelector('#feed-canvas');if(!t||!t.dataset.anchor||v.hidden)return null;
   const a=JSON.parse(t.dataset.anchor),points=JSON.parse(t.dataset.endpoints),[x,y]=a,w=v.clientWidth,h=v.clientHeight,xx=Math.round(x*v.width/w),yy=Math.round(y*v.height/h);
   if(xx<0||yy<0||xx>=v.width||yy>=v.height)return null;
   const g=v.getContext('2d',{willReadFrequently:true}),pixels=g.getImageData(Math.max(0,xx-3),Math.max(0,yy-3),Math.min(7,v.width-xx),Math.min(7,v.height-yy)).data;
   let coloured=0;for(let i=0;i<pixels.length;i+=4){const r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(Math.max(r,g,b)-Math.min(r,g,b)>17&&b<Math.max(r,g)-12)coloured++}
   const angle=Math.atan2(points[1][1]-points[0][1],points[1][0]-points[0][0]);return {a,angle,landmarks:Number(t.dataset.landmarks),onColour:coloured>pixels.length/8};
  });if(r)readings.push(r);await p.waitForTimeout(160);
 }
 const angles=readings.map(x=>Math.atan(Math.tan(x.angle))),good=readings.filter(x=>x.onColour).length;
 console.log('motion',readings.length,'registered;',good,'anchors on the current coloured pixels; orientation spread',Math.max(...angles)-Math.min(...angles));
 const xs=readings.map(x=>x.a[0]),ys=readings.map(x=>x.a[1]);console.log('anchor motion px',Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));assert(Math.max(...xs)-Math.min(...xs)>12);assert(Math.max(...ys)-Math.min(...ys)>12);assert(readings.length>=10);assert(good/readings.length>=.85);assert(Math.max(...angles)-Math.min(...angles)>.15);assert(readings.every(x=>x.landmarks>=90));
 await p.screenshot({path:process.env.FRUITSCAN_SCREENSHOTS?path.join(process.env.FRUITSCAN_SCREENSHOTS,'banana-motion.png'):path.join(temp,'motion.png')});
}finally{await browser?.close();server.kill();fs.rmSync(temp,{recursive:true,force:true});}
