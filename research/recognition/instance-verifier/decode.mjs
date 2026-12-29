import fs from 'node:fs';
import {decodeVotes} from '../joint-browser/vote-proposals.mjs';
import {voteFamilyEvidence} from '../joint-decoder.mjs';
const a=fs.readFileSync(process.argv[2]), z=new Float32Array(a.buffer,a.byteOffset,a.byteLength/4);
console.log(JSON.stringify(decodeVotes(z.subarray(0,5*64*64),{cut:.65,cap:8}).map(p=>({...p,evidence:voteFamilyEvidence(z,p,.65)}))));
