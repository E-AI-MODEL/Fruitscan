import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
// The module directory must be the exact PR 22 v2 checkout, not the research branch.
const [manifest,pixels,moduleDir,output]=process.argv.slice(2);
const {mirrorSurface,mirrorLabelSurface}=await import(pathToFileURL(path.resolve(moduleDir,'mirror-frame.mjs')));
const p=JSON.parse(fs.readFileSync(manifest)),b=fs.readFileSync(pixels);
if(b.length!==p.rows.length*64*64*4)throw Error('wrong panel size');
p.rows=p.rows.map((r,i)=>{
 const [x,y,z,t]=r.box,box=[x,y,z-x,t-y],pix=new Uint8ClampedArray(b.subarray(i*64*64*4,(i+1)*64*64*4)),old=mirrorSurface(pix,64,r.kind,box,0),light=mirrorLabelSurface(pix,64,r.kind,box,0);
 return {...r,old:old?.condition??null,light:light?.condition??null,anchor:light?.surface?.observedAnchor??light?.surface?.registration?.anchors?.center??null};
});fs.writeFileSync(output,JSON.stringify(p,null,2));
