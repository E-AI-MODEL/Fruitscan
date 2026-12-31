import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';
import {productModel} from '../scripts/product-model.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),content={'outline.onnx':Buffer.from('model a'),'produce.onnx':Buffer.from('model b'),'r.mjs':Buffer.from('runtime')},pick=(...n)=>Object.fromEntries(n.map(k=>[k,content[k]])),lock={files:Object.fromEntries(Object.entries(content).map(([k,b])=>[k,{sha256:sha(b),bytes:b.length}])),engines:{contour:['outline.onnx','r.mjs'],combined:['produce.onnx','outline.onnx','r.mjs']}};
const folder=(t,files)=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'model-'));t.after(()=>fs.rmSync(d,{recursive:true}));for(const [k,b] of Object.entries(files))fs.writeFileSync(path.join(d,k),b);return d;};
test('no files is the shipped engine, and never one that was asked for',t=>{const d=folder(t,{});assert.equal(productModel(d,lock).engine,'shipped');assert.equal(productModel(path.join(d,'nowhere'),lock).engine,'shipped');for(const required of ['contour','combined'])assert.throws(()=>productModel(d,lock,{required}),/holds "shipped"/);assert.throws(()=>productModel(d,lock,{required:'best'}),/Unknown/);});
test('the exact files of an engine are that engine and no other',t=>{const h0=folder(t,pick('outline.onnx','r.mjs')),h1=folder(t,content);assert.equal(productModel(h0,lock,{required:'contour'}).engine,'contour');const m=productModel(h1,lock,{required:'combined'});assert.equal(m.engine,'combined');assert.equal(m.files['produce.onnx'],sha(content['produce.onnx']));assert.throws(()=>productModel(h0,lock,{required:'combined'}),/holds "contour"/);assert.throws(()=>productModel(h1,lock,{required:'contour'}),/holds "combined"/);});
test('a missing, changed, cut off, longer or unknown file stops every build',t=>{
 for(const [name,set] of [['contour',pick('outline.onnx','r.mjs')],['combined',content]])for(const required of [null,name]){
  for(const f of Object.keys(set)){const {[f]:_,...rest}=set;if(!(f==='produce.onnx'&&!required))assert.throws(()=>productModel(folder(t,rest),lock,{required}),/missing: |asked for/,f);
   const wrong=Buffer.from(content[f]);wrong[2]^=1;assert.throws(()=>productModel(folder(t,{...set,[f]:wrong}),lock,{required}),/SHA-256/);
   assert.throws(()=>productModel(folder(t,{...set,[f]:content[f].subarray(1)}),lock,{required}),/size/);assert.throws(()=>productModel(folder(t,{...set,[f]:Buffer.concat([content[f],Buffer.from('x')])}),lock,{required}),/size/);}
  assert.throws(()=>productModel(folder(t,{...set,'c.onnx':Buffer.from('?')}),lock,{required}),/Not in the product model lock/);
 }
});
test('the build configuration itself refuses an engine whose files are not there',t=>{
 const root=path.resolve(import.meta.dirname,'..');if(fs.existsSync(path.join(root,'public/produce-model')))return t.skip('the files are here');
 for(const e of ['contour','combined']){const r=spawnSync(process.execPath,['-e',"import('./vite.config.js').then(()=>process.exit(0),e=>{console.error(e.message);process.exit(3)})"],{cwd:root,env:{...process.env,PRODUCT_ENGINE:e},encoding:'utf8'});assert.equal(r.status,3);assert.match(r.stderr,/holds "shipped"/);}
});
