import {test} from 'node:test';import assert from 'node:assert/strict';
import {MirrorWorkBudget} from '../src/mirror-work-budget.mjs';
test('budget only defers optional work when camera cadence is slow',()=>{
 const b=new MirrorWorkBudget();b.frame(0);b.frame(80);assert.equal(b.secondaryPolicy(0,1),'discover');assert.equal(b.conditionDue(160,0,false),true);
 for(let t=480;t<=4000;t+=400)b.frame(t);assert.equal(b.secondaryPolicy(0,1),'off');assert.equal(b.conditionDue(160,0,false),false);assert.equal(b.conditionDue(360,0,false),true);assert.equal(b.conditionDue(600,0,true),false);assert.equal(b.conditionDue(650,0,true),true);assert.equal(b.detectorRest(0),160);
 for(let t=4080;t<=6000;t+=80)b.frame(t);assert.equal(b.secondaryPolicy(0,1),'discover');b.reset();assert.equal(b.conditionDue(160,0,false),true);
});
