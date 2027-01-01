import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mirrorObservations} from '../src/mirror-observations.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../data/fruit-knowledge.json',import.meta.url)));
test('reports living detector tracks in intrinsic camera coordinates without pixels',()=>{
 const t={id:1,class:'banana',bbox:[100,100,100,200],seen:1000,condition:{state:'observed',parts:[0,1,0,0]}};
 const [result]=mirrorObservations([t],data,400,400,1200);
 assert.equal(result.name,'Banaan');assert.deepEqual(result.anchor,[.375,.5]);assert.ok(result.properties.length);assert.equal(result.condition.label,'Gele schil');
 for(const bad of [{...t,patch:true},{...t,unseen:true},{...t,identityLostAt:1000},{...t,seen:0},{...t,geometryAmbiguous:true}])assert.deepEqual(mirrorObservations([bad],data,400,400,2000),[]);
});
test('a measured label anchor needs no cutaway registration',()=>{
 const t={id:1,class:'banana',bbox:[100,100,100,200],surface:{box:[100,100,100,200],observedAnchor:[.25,.25]},seen:1000,condition:{state:'observed',parts:[0,1,0,0]}};
 const [result]=mirrorObservations([t],data,400,400,1200);assert.deepEqual(result.anchor,[.3125,.375]);assert.equal(result.condition.label,'Gele schil');
});
