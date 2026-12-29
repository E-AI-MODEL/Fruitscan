import {test} from 'node:test';
import assert from 'node:assert/strict';
import config from '../vite.config.js';
test('immutable releases use relative asset URLs and retain prior build target',()=>{assert.equal(config.base,'./');assert.equal(config.build.target,'es2022');assert.ok(config.plugins.some(p=>p.name==='eai-exclude-private-roi'));});
