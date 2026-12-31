// node repeat-scenes.mjs <out.json> <name=dist-dir[,name=dist-dir]> [slowdowns=1,4] [repeats=5]
// Repeats the identity scenes of tests/instance-scenes-browser.mjs, builds alternating, and keeps every outcome.
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const [out,list,slow='1,4',repeats='5']=process.argv.slice(2),test=fileURLToPath(new URL('../../../tests/instance-scenes-browser.mjs',import.meta.url)),rows=fs.existsSync(out)?JSON.parse(fs.readFileSync(out)).rows:[];
for(let n=0;n<+repeats;n++)for(const s of slow.split(','))for(const [build,dist] of list.split(',').map(s=>s.split('=')))for(const scene of ['crossing','from behind','covered and','replaced by','3 -> 4']){
 const r=spawnSync(process.execPath,[test],{env:{...process.env,EAI_DIST:path.resolve(dist),EAI_SLOW:s,EAI_SCENE:scene},encoding:'utf8',timeout:60000}),line=r.stdout.split('\n').find(l=>/^(ok|FAIL)/.test(l));if(!line)throw Error((r.stderr||String(r.error)).slice(0,500));
 rows.push({build,slow:+s,scene,met:r.status===0,...(r.status===0?{}:{why:line.split(' | ')[1]?.slice(0,160)})});fs.writeFileSync(out,JSON.stringify({rows},null,1));console.log(build,s+'x',line.slice(0,150));}
