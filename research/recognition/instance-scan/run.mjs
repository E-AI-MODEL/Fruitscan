import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {chromium} from 'playwright';
const root=process.cwd(),port=8917,url='http://127.0.0.1:'+port+'/';
const split=process.argv[2]||'development';const rows=JSON.parse(fs.readFileSync('receipts.json')).filter(p=>p.status==='ok'&&p.split===split);
fs.writeFileSync('cases.json',JSON.stringify(rows.map(p=>({id:p.id,split:p.split,mode:p.mode,photo:'/source/'+p.id+'/input.jpg'}))));
const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',root],{stdio:'ignore'});let browser;
try{for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
 browser=await chromium.launch({headless:true,executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});let errors=[],outside=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.text().startsWith('done'))console.log(m.text())});p.on('request',req=>{if(!req.url().startsWith(url)&&!req.url().startsWith('blob:'))outside.push(req.url())});
 await p.goto(url+'research/recognition/instance-scan/bench.html');
 await p.waitForFunction(()=>window.result,{}, {timeout:420000});const r=await p.evaluate(()=>window.result);if(!r.ok||errors.length||outside.length)throw Error(JSON.stringify({r,errors,outside}));fs.writeFileSync(split+'-predictions.json',JSON.stringify({...r,errors,outside},null,2));console.log('actual images',r.results.length);
} finally {await browser?.close();server.kill();}
