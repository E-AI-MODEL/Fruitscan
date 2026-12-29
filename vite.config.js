import {defineConfig} from 'vite';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
// Relative asset URLs are required for immutable release subdirectories.
// Never let an ordinary application bundle include private research weights.
export default defineConfig({base:'./',build:{target:'es2022'},plugins:[{name:'eai-exclude-private-roi',configResolved(config){if(config.publicDir&&existsSync(resolve(config.publicDir,'research-weights')))throw new Error('Private ROI assets must not be in public/. Use the separate localhost research distribution.');}}]});
