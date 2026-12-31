// Which engine a build carries, decided on bytes. None of the locked files in public/produce-model: the shipped scanner. Exactly the files
// of one of the engines in data/produce-model-lock.json, each with its size and SHA-256: that engine. Anything in between, or one
// wrong byte, stops the build. PRODUCT_ENGINE=contour or combined (npm run build:contour, build:combined) also stops at any other engine.
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
import path from 'node:path';
export function productModel(directory,lock,{required=null}={}){
 if(required!==null&&required!=='shipped'&&!lock.engines[required])throw Error('Unknown product engine: '+required);
 const there=existsSync(directory)?readdirSync(directory).filter(f=>!f.startsWith('.')):[],other=there.filter(f=>!lock.files[f]);
 if(other.length)throw Error('Not in the product model lock: '+other.join(', '));
 const same=n=>n.length===there.length&&n.every(f=>there.includes(f)),engine=there.length?Object.keys(lock.engines).find(e=>same(lock.engines[e])):'shipped';
 if(!engine){const want=lock.engines[required]??lock.engines[there.includes('produce.onnx')?'combined':'contour'];throw Error('Incomplete product model, missing: '+want.filter(f=>!there.includes(f)).join(', '));}
 if(required!==null&&engine!==required)throw Error(`This build was asked for the engine "${required}", but ${directory} holds "${engine}"`);
 for(const f of there){const p=path.join(directory,f),want=lock.files[f];if(!statSync(p).isFile()||statSync(p).size!==want.bytes)throw Error(`Product model file has the wrong size: ${f}`);if(createHash('sha256').update(readFileSync(p)).digest('hex')!==want.sha256)throw Error(`Product model file has the wrong SHA-256: ${f}`);}
 return {engine,files:Object.fromEntries(there.sort().map(f=>[f,lock.files[f].sha256]))};
}
