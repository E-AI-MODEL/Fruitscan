import {defineConfig} from 'vite';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
// Never let an ordinary application bundle include private research weights.
// Local experimentation is prepared separately by scripts/prepare_roi_research.mjs.
export default defineConfig({plugins:[{name:'eai-exclude-private-roi',configResolved(config){if(config.publicDir&&existsSync(resolve(config.publicDir,'research-weights')))throw new Error('Private ROI assets must not be in public/. Use the separate localhost research distribution.');}}]});
