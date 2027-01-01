import {defineConfig} from 'vite';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {productModel} from './scripts/product-model.mjs';
import {resolve} from 'node:path';
// Relative asset URLs are required for immutable release subdirectories.
// Never let an ordinary application bundle include private research weights.
// Which engine this build carries is decided on size and SHA-256 of every file, never on a name alone.
const lock=JSON.parse(readFileSync(new URL('data/produce-model-lock.json',import.meta.url))),model=productModel(fileURLToPath(new URL('public/produce-model',import.meta.url)),lock,{required:process.env.PRODUCT_ENGINE||null});
// Written beside the page, so that a release can be asked what it is, with the licence texts its models ask for.
const stamp={name:'eai-product-engine',apply:'build',buildStart(){console.log('Product engine:',model.engine);},generateBundle(){this.emitFile({type:'asset',fileName:'product-engine.json',source:JSON.stringify(model,null,1)+'\n'});if(model.engine!=='shipped')for(const [fileName,from] of [['product-engine-licenses.txt','data/produce-model-licenses.txt'],['product-engine-attribution.csv','models/attribution-training.csv']])this.emitFile({type:'asset',fileName,source:readFileSync(new URL(from,import.meta.url))});}};
export default defineConfig({base:'./',define:{__PRODUCT_ENGINE__:JSON.stringify(model.engine)},build:{target:'es2022'},plugins:[stamp,{name:'eai-exclude-private-roi',configResolved(config){if(config.publicDir&&existsSync(resolve(config.publicDir,'research-weights')))throw new Error('Private ROI assets must not be in public/. Use the separate localhost research distribution.');}}]});
