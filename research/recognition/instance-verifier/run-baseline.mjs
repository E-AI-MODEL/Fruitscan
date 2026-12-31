import {spawn} from 'node:child_process';import fs from 'node:fs';import {chromium} from 'playwright';
const port=8920,url='http://127.0.0.1:'+port+'/',server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',process.cwd()],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 browser=await chromium.launch({headless:true,executablePath:'/tmp/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});let errors=[],outside=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>console.log(m.type(),m.text()));p.on('request',req=>{if(!req.url().startsWith(url)&&!req.url().startsWith('blob:'))outside.push(req.url())});
 await p.goto(url+'local-study/recognition/baseline/bench.html');await p.waitForFunction(()=>window.result,{}, {timeout:180000});
 const r=await p.evaluate(()=>window.result);if(!r.ok||errors.length||outside.length)throw Error(JSON.stringify({r,errors,outside}));fs.writeFileSync('baseline-predictions.json',JSON.stringify({...r,errors,outside},null,2));console.log('actual images',r.results.length);
}finally{await browser?.close();server.kill()}
