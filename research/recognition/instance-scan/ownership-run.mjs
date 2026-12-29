import {spawn} from 'node:child_process';import fs from 'node:fs';import {chromium} from 'playwright';
const port=8918,url='http://127.0.0.1:'+port+'/',server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',process.cwd()],{stdio:'ignore'});let browser;
try{for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150));}
 browser=await chromium.launch({headless:true,executablePath:process.env.FRUITSCAN_CHROMIUM_BIN||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>console.log(m.text()));await p.goto(url+'research/recognition/instance-scan/ownership.html');await p.waitForFunction(()=>window.result,{}, {timeout:120000});const r=await p.evaluate(()=>window.result);if(!r.ok||errors.length)throw Error(JSON.stringify({r,errors}));fs.writeFileSync(process.argv[2]+'-ownership-predictions.json',JSON.stringify(r,null,2));
}finally{await browser?.close();server.kill();}
