// node measure-mobile.mjs <out.json> <name=dist-dir[,name=dist-dir]> [slowdowns=1,4,6] [cpu-budgets=all,2,1,0.5] [repeats=3]
// Runs tests/instance-follow-browser.mjs, limits unchanged, for each build, and keeps every outcome.
// Two different ways to be slow, because one of them is not fair to workers:
//   slowdown    Chromium's own throttle. It slows ONLY the page's main thread; workers keep full speed.
//   cpu budget  a Linux cgroup quota for the whole browser and this test, workers included (in cores).
// Environment EAI_ITEMS=7 adds six items that stay in place; EAI_WARM=1 measures a second visit in the same browser. Builds alternate within a repeat, so drift of the machine hits both. Simulated camera; not a phone.
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const [out,list,slow='1,4,6',budgets='all,2,1,0.5',repeats='3']=process.argv.slice(2),builds=list.split(',').map(s=>s.split('=')),source=fileURLToPath(new URL('../../../tests/instance-follow-browser.mjs',import.meta.url)),test=source.replace(/[^/]+$/,`.measure-${process.pid}.mjs`),group='/sys/fs/cgroup/cpu/eai-measure',acct='/sys/fs/cgroup/cpuacct/eai-measure';
// The whole series runs one and the same copy of the test.
fs.copyFileSync(source,test);process.on('exit',()=>fs.rmSync(test,{force:true}));for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>process.exit(1));
const rows=fs.existsSync(out)?JSON.parse(fs.readFileSync(out)).rows:[];
const save=()=>fs.writeFileSync(out,JSON.stringify({what:'simulated camera, stand-in recogniser of 550 ms on the page thread; one desktop processor, no GPU, not a phone',processor:os.cpus()[0].model,cores:os.cpus().length,slowdown:'page thread only, workers unaffected',cpuBudget:'cgroup quota in cores for the whole browser, workers included, 10 ms period',rows},null,1));
for(let n=0;n<+repeats;n++)for(const cpu of budgets.split(','))for(const s of slow.split(','))for(const [name,dist] of builds){
 const env={...process.env,EAI_DIST:path.resolve(dist),EAI_SLOW:s};let cmd=[process.execPath,test],used=null;
 if(cpu!=='all'){for(const g of [group,acct])fs.mkdirSync(g,{recursive:true});fs.writeFileSync(group+'/cpu.cfs_period_us','10000');fs.writeFileSync(group+'/cpu.cfs_quota_us',String(Math.round(cpu*10000)));cmd=['/bin/sh','-c',`echo $$ > ${group}/cgroup.procs; exec "$0" "$1"`,...cmd];}
 const r=spawnSync(cmd[0],cmd.slice(1),{env,encoding:'utf8',timeout:90000}),line=r.stdout?.split('\n').find(l=>l.startsWith('{')),why=/NOT MET\n([^\n]*)/.exec(r.stderr||'')?.[1]??(r.status===0?null:(r.error?.message??(r.stderr||'').trim().split('\n').slice(-3)[0]));
 // No measurement at all is a fault of this script's surroundings, never an outcome.
 if(!line&&!/NOT MET[\s\S]*Timeout/.test(r.stderr||''))throw Error(`${name} did not run: ${(r.stderr||String(r.error)).slice(0,600)}`);
 rows.push({build:name,items:+(process.env.EAI_ITEMS||1),...(process.env.EAI_WARM?{warm:true}:{}),cpu,slow:+s,met:r.status===0,why:why?.replace(/^processor 1\/[\d.]+: /,'')??null,...(line?JSON.parse(line):{})});save();const q=rows.at(-1);
 console.log([name,'cpu',cpu,s+'x',q.met?'met':'NOT MET '+q.why,'| visible',q.shownTime,'age',q.p95AgeMs,'picture',q.pictureOnScreen?.p95AgeMs,'off',q.pictureOnScreen?.p95LabelOff,'fps',q.framesPerSecond,'longest',q.longestFrameMs,'page',q.pageThread?.busy].join(' '));
}
for(const g of [group])try{fs.rmdirSync(g);}catch{}
