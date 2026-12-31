// Published annotations as scoring input: boxes in source pixels, group/depiction
// regions marked, and classes that a human verified as absent from the photo.
import fs from 'node:fs';
const MID={'/m/014j1m':'apple','/m/09qck':'banana','/m/0cyhj_':'orange','/m/0fj52s':'carrot'};
export const xyxy=b=>[b[0],b[1],b[0]+b[2],b[1]+b[3]];
export function sceneRows(list,split){return JSON.parse(fs.readFileSync(list)).filter(r=>r.status==='ok'&&r.split===split);}
export function sceneTruths(r){return r.boxes.map((b,i)=>({index:i,label:b.label.toLowerCase(),box:b.box.map((v,k)=>v*(k%2?r.height:r.width)),ignore:b.group||b.depiction,form:b.form??null})).filter(t=>!['fruit','vegetable','food'].includes(t.label)&&t.box[2]>t.box[0]&&t.box[3]>t.box[1]);}
export function verifiedAbsent(csv){const o={};for(const l of fs.readFileSync(csv,'utf8').split('\n')){const p=l.trim().split(',');if(MID[p[2]]&&p[3]==='0')(o[p[0]]??=[]).push(MID[p[2]]);}return o;}
