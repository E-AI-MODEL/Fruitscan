// pair.mjs <raw.json> <out.json>: the joined names of the shipped code for every view.
import fs from 'node:fs';import {pairNames} from '/home/user/Fruitscan/src/detector-pair.mjs';const [a,b]=process.argv.slice(2),R=JSON.parse(fs.readFileSync(a)),o=l=>l.map(([c,s,...bbox])=>({class:c,score:s,bbox}));
for(const r of Object.values(R))if(!r.error)for(const v of r.views)v.pair=pairNames(o(v.ssd.filter(p=>p[1]>=.5)),o(v.neu.filter(p=>p[1]>=.2)),v.view[2],v.view[3]).filter(p=>p.score>=.58).map(p=>[p.class,p.score,...p.bbox]);
fs.writeFileSync(b,JSON.stringify(R));
