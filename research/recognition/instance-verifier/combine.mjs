import fs from 'node:fs';import {confirmAdditional} from '../../fruitscan-contour-integration/research/recognition/instance-scan/instance-proposals.mjs';
const a=JSON.parse(fs.readFileSync('baseline-predictions.json')).results,b=JSON.parse(fs.readFileSync('test-verifier-predictions.json')).results;
const rows=a.map(r=>{const p=b.filter(x=>x.id===r.id),out={id:r.id,mode:r.mode,width:r.width,height:r.height,primary:r.primary,baseMs:r.baseMs};for(const key of ['direct','oldConsensus','v2','v3','v4'])out[key]=confirmAdditional(r.primary,p.map(x=>x[key].fit).filter(x=>x?.registered));return out});
fs.writeFileSync('combined-predictions.json',JSON.stringify({results:rows},null,2));
