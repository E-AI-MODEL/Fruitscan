import fs from 'node:fs';import {cropEvidenceFeatures} from '../../../../src/crop-evidence-features.mjs';import {cropEvidenceScores} from '../../../../src/crop-evidence-inference.mjs';
let d=process.argv[2],p=JSON.parse(fs.readFileSync(d+'/private-parameters.json')),rows=JSON.parse(fs.readFileSync(d+'/crops.json')),rgb=fs.readFileSync(d+'/crops.rgb'),ref=JSON.parse(fs.readFileSync(d+'/parity.json'));let max=0;
for(let [n,i] of ref.indices.entries()){let f=cropEvidenceFeatures(rgb.subarray(i*3072,(i+1)*3072),rows[i].aspect),scores=cropEvidenceScores(f,p);p.classes.forEach((c,j)=>max=Math.max(max,Math.abs(scores[c]-ref.scores[n][j])));}
if(max>1e-10)throw Error('Python/JS mismatch '+max);console.log(JSON.stringify({cases:ref.indices.length,maxAbsProbabilityDifference:max}));
