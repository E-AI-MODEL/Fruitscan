import test from 'node:test';import assert from 'node:assert/strict';import {loadLocked,sha256} from '../src/model-files.mjs';
const bytes=t=>new TextEncoder().encode(t).buffer,base='http://127.0.0.1/w/';
function shelf(){const m=new Map(),s={match:async k=>m.get(k)?.clone(),put:async(k,r)=>{m.set(k,r);},delete:async k=>m.delete(k.url??k),keys:async()=>[...m.keys()].map(url=>({url}))};return {m,storage:{open:async()=>s}};}
const lockOf=async o=>Object.fromEntries(await Promise.all(Object.entries(o).map(async([n,t])=>[n,{sha256:await sha256(bytes(t))}]))),server=o=>{const asked=[];return {asked,get:async u=>{const n=u.pathname.split('/').pop();asked.push(n);return o[n]===undefined?new Response('',{status:404}):new Response(o[n]);}};};
const text=b=>new TextDecoder().decode(b);
test('a model is downloaded once and then read from storage',async()=>{
 const o={a:'one',b:'two'},files=await lockOf(o),{storage,m}=shelf(),s=server(o);
 for(let n=0;n<2;n++)assert.deepEqual((await loadLocked(base,files,['a','b'],{get:s.get,storage})).map(text),['one','two']);
 assert.deepEqual(s.asked.sort(),['a','b']);assert.equal(m.size,2);
});
test('damaged storage is replaced, a wrong download is refused and never stored',async()=>{
 const o={a:'one'},files=await lockOf(o),{storage,m}=shelf(),s=server(o);await loadLocked(base,files,['a'],{get:s.get,storage});m.set([...m.keys()][0],new Response('damaged'));
 assert.equal(text((await loadLocked(base,files,['a'],{get:s.get,storage}))[0]),'one');assert.equal(s.asked.length,2);
 const other=shelf();await assert.rejects(loadLocked(base,files,['a'],{get:server({a:'evil'}).get,storage:other.storage}),/checksum/);assert.equal(other.m.size,0);
 await assert.rejects(loadLocked(base,files,['a'],{get:server({}).get,storage:other.storage}),/unavailable/);
});
test('a new release removes the files of the old one; no storage still works',async()=>{
 const {storage,m}=shelf(),old={a:'one'},next={a:'new'};await loadLocked(base,await lockOf(old),['a'],{get:server(old).get,storage});await loadLocked(base,await lockOf(next),['a'],{get:server(next).get,storage});assert.equal(m.size,1);
 for(const broken of [undefined,{open:async()=>{throw Error('denied');}}])assert.equal(text((await loadLocked(base,await lockOf(old),['a'],{get:server(old).get,storage:broken}))[0]),'one');
 const full={open:async()=>({match:async()=>undefined,put:async()=>{throw Error('quota');},delete:async()=>false,keys:async()=>[]})};assert.equal(text((await loadLocked(base,await lockOf(old),['a'],{get:server(old).get,storage:full}))[0]),'one');
});
