import {defineConfig} from 'vite';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
// Relative asset URLs are required for immutable release subdirectories.
// Never let an ordinary application bundle include private research weights.
// The two models of the product engine are used when all their files are there (scripts/build_produce_model.py), else
// the build is the one with the shipped detector. Their bytes are checked against the lock on every start.
const trained=Object.keys(JSON.parse(readFileSync(new URL('data/produce-model-lock.json',import.meta.url))).files).every(f=>existsSync(new URL('public/produce-model/'+f,import.meta.url)));
export default defineConfig({base:'./',define:{__PRODUCE_MODEL__:JSON.stringify(trained)},build:{target:'es2022'},plugins:[{name:'eai-exclude-private-roi',configResolved(config){if(config.publicDir&&existsSync(resolve(config.publicDir,'research-weights')))throw new Error('Private ROI assets must not be in public/. Use the separate localhost research distribution.');}}]});
