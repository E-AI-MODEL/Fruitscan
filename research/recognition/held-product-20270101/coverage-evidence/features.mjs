import fs from 'node:fs';import {cropEvidenceFeatures} from '../../../../src/crop-evidence-features.mjs';
const d=process.argv[2],rows=JSON.parse(fs.readFileSync(d+'/crops.json')),rgb=fs.readFileSync(d+'/crops.rgb');if(rgb.length!==rows.length*3072)throw Error('crop count mismatch');
const f=rows.map((r,i)=>cropEvidenceFeatures(rgb.subarray(i*3072,(i+1)*3072),r.aspect));const out=Buffer.alloc(f.length*f[0].length*4);let k=0;for(const x of f)for(const v of x){out.writeFloatLE(v,k);k+=4;}fs.writeFileSync(d+'/features.f32',out);console.log(rows.length,f[0].length);
