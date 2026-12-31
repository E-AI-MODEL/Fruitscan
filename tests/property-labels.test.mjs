import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {fruitLabels,partColours,placeLabel,anchorPoint} from '../src/overlay-labels.js';
import {labelledCompounds} from '../src/products.js';
const data=JSON.parse(fs.readFileSync(new URL('../data/fruit-knowledge.json',import.meta.url)));
test('structure labels derive from fruit source and distinct part colors',()=>{
 assert.deepEqual(fruitLabels(data,'banana','structure').map(x=>x.name),data.fruits.banana.layers);
 const a=fruitLabels(data,'avocado','structure');assert(a.some(x=>x.name==='Pit'&&x.colour===partColours.Pit));assert.equal(new Set(a.map(x=>x.colour)).size,a.length);
 assert.match(fruitLabels(data,'banana','nutrition').find(x=>x.name==='Water').detail,/75,3 g\/100 g · ref\./);
 assert.equal(fruitLabels(data,'banana','molecules').find(x=>x.name==='Fructose').detail,'C6H12O6');
 assert.deepEqual(fruitLabels(data,'banana','condition',{state:'unknown'}),[]);
});
test('layout keeps names within viewport without overlapping',()=>{const occupied=[];for(let i=0;i<5;i++){const p=placeLabel([195,390],390,844,occupied);assert(p);assert(p[0]>=61&&p[0]<=329);assert(p[1]>56&&p[1]<766);}for(let a=0;a<occupied.length;a++)for(let b=0;b<a;b++)assert(Math.abs(occupied[a].x-occupied[b].x)>=115||Math.abs(occupied[a].y-occupied[b].y)>=38)});
test('negative ingredient mentions do not become molecule claims',()=>{assert.deepEqual(labelledCompounds({ingredients:'lactose-free milk, contains no caffeine',ingredientIds:[]},data.compounds),[]);assert.deepEqual(labelledCompounds({ingredientIds:['en:lactose-free','en:no-caffeine']},data.compounds),[]);assert.deepEqual(labelledCompounds({ingredientIds:['en:glycerin','en:sorbitol']},data.compounds),['glycerol','sorbitol'])});

test('initial scan preserves structure labels without requiring the cross-section layer',()=>{for(const kind of Object.keys(data.fruits))assert.deepEqual(fruitLabels(data,kind,'scan'),fruitLabels(data,kind,'structure'));});
