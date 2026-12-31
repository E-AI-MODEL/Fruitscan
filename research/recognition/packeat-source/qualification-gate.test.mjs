import test from 'node:test';import assert from 'node:assert/strict';import {qualifyPolicy} from './qualification-gate.mjs';
function row(id,group,form,truth,baseline,candidate,confusableFor=[]){return {objectId:id,captureGroup:group,captureGroupVerified:true,form,truth,baseline,candidate,confusableFor}}
const policy={minWholeGroups:2,minConfusableGroups:2,minCorrectGroups:2,minCorrectTotal:4},classes=['apple','banana'];
const rows=[row('a1','g1','whole','apple','apple','apple'),row('a2','g2','whole','apple',null,'apple'),row('b1','g3','whole','banana','banana','banana'),row('b2','g4','whole','banana',null,'banana'),row('x1','n1','other','other',null,null,classes),row('x2','n2','other','other',null,null,classes)];
test('qualified only with minimum independent coverage plus improvement',()=>assert.equal(qualifyPolicy(rows,classes,policy).qualified,true));
test('one correct crop cannot qualify',()=>assert.equal(qualifyPolicy([rows[1]],classes,policy).qualified,false));
test('zero admissions fail even with zero wrong names',()=>assert.equal(qualifyPolicy(rows.map(r=>({...r,candidate:null})),classes,policy).qualified,false));
test('wrong name, ambiguous or nonwhole extra admission fails',()=>{for(const r of [row('x3','n3','other','other',null,'apple',['apple']),row('u','u','unknown',null,null,'banana'),row('n','n','nonwhole','banana',null,'banana')])assert.equal(qualifyPolicy([...rows,r],classes,policy).qualified,false)});
test('duplicate crop or unverified group never qualifies',()=>{assert.equal(qualifyPolicy([...rows,rows[0]],classes,policy).qualified,false);assert.equal(qualifyPolicy(rows.map(r=>({...r,captureGroupVerified:false})),classes,policy).qualified,false)});
test('a regression in one species cannot be hidden behind total gain',()=>{const r=rows.map(o=>o.objectId==='b1'?{...o,candidate:null}:o);assert.equal(qualifyPolicy(r,classes,policy).qualified,false)});
test('a correct baseline object cannot disappear even if other objects in same group improve',()=>{const r=rows.map(o=>o.objectId==='a1'?{...o,candidate:null}:o);r.push(row('a3','g1','whole','apple',null,'apple'));assert.equal(qualifyPolicy(r,classes,policy).qualified,false)});
