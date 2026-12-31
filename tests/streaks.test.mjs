import test from 'node:test';import assert from 'node:assert/strict';
import {Streaks} from '../src/item-follow.mjs';
const a=[{id:1}],none=[];
test('a name given once is not held through a miss, a name given twice in a row is',()=>{const s=new Streaks();assert.equal(s.firm(1),false);s.note(a,none);assert.equal(s.firm(1),false);s.note(a,none);assert.equal(s.firm(1),true);s.note(none,a);assert.equal(s.firm(1),true,'also through a second miss; the time limit is elsewhere');});
test('after a miss the count starts again, and an item that is gone is forgotten',()=>{const s=new Streaks();s.note(a,none);s.note(none,a);s.note(a,none);assert.equal(s.firm(1),false,'now and then is not in a row');s.note(a,none);assert.equal(s.firm(1),true);s.note(none,none);s.note(a,none);assert.equal(s.firm(1),false);s.note(a,none);s.reset();assert.equal(s.firm(1),false);});
