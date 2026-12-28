import fs from 'node:fs';import assert from 'node:assert/strict';import {identify} from './identity-linear.mjs';
const R=process.env.EAI_IDENTITY_DIR||'/tmp/eai-identity-vnext',rows=JSON.parse(fs.readFileSync(R+'/parity-private.json'));let report=[];
for(const r of rows){const head=JSON.parse(fs.readFileSync(R+'/'+r.role+'-head-private.json'));let max=0;for(let i=0;i<r.inputs.length;i++){const actual=identify(r.inputs[i],head);for(let j=0;j<actual.probs.length;j++)max=Math.max(max,Math.abs(actual.probs[j]-r.expected[i][j]));}assert(max<1e-10);report.push({role:r.role,vectors:r.inputs.length,max_abs_probability_error:max,passed:true});}
fs.writeFileSync(R+'/parity-report.json',JSON.stringify(report,null,2));console.log(report);
