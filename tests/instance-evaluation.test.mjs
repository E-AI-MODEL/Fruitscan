import test from 'node:test';import assert from 'node:assert/strict';
import {matchBoxes,scoreScene,summary} from '../research/recognition/instance-path/evaluate-core.mjs';
const apple={label:'apple',box:[0,0,100,100],form:'whole'};
test('a rejected overlapping proposal cannot take the match of an admitted object',()=>{
 // The rejected box fits better; one shared assignment would pair it and call the admitted object unmatched.
 const proposals=[{box:[0,0,100,100],admitted:false,label:null},{box:[10,0,110,100],admitted:true,label:'apple',form:'whole'}];
 assert.equal(matchBoxes([apple.box],proposals.map(p=>p.box))[0].prediction,0);
 for(const order of [proposals,[...proposals].reverse()]){const {counts}=scoreScene({truths:[apple],proposals:order});
  assert.equal(counts.rawLocated,1);assert.equal(counts.acceptedLocated,1);assert.equal(counts.correct,1);assert.equal(counts.unmatched,0);}
});
test('a class name never changes which boxes are paired',()=>{
 const truths=[apple,{label:'orange',box:[60,0,160,100],form:'whole'}],boxes=[[5,0,105,100],[55,0,155,100]];
 const run=labels=>scoreScene({truths,proposals:boxes.map((box,i)=>({box,admitted:true,label:labels[i]}))});
 const right=run(['apple','orange']),swapped=run(['orange','apple']);
 assert.deepEqual(right.pairs.map(p=>[p.truth,p.prediction,p.iou]),swapped.pairs.map(p=>[p.truth,p.prediction,p.iou]));
 assert.equal(right.counts.correct,2);assert.equal(swapped.counts.correct,0);assert.equal(swapped.counts.wrongTarget,2);
 assert.equal(swapped.counts.acceptedLocated,2,'geometry stays located when the name is wrong');
});
test('pairing is one-to-one and maximises located objects before overlap',()=>{
 // Greedy best-overlap takes (0,1) and strands truth 1.
 const pairs=matchBoxes([[0,0,100,100],[30,0,130,100]],[[-30,0,70,100],[2,0,102,100]]);
 assert.deepEqual(pairs.map(p=>[p.truth,p.prediction]),[[0,0],[1,1]]);
 assert.equal(scoreScene({truths:[apple],proposals:[1,2,3].map(d=>({box:[d,0,100+d,100],admitted:true,label:'apple'}))}).counts.unmatched,2,'duplicates are not hidden');
});
test('assignment equals exhaustive search',()=>{
 let s=7;const r=()=>(s=s*16807%2147483647)/2147483647,box=()=>{const x=r()*60,y=r()*60;return [x,y,x+30+r()*30,y+30+r()*30];};
 const iou=(a,b)=>matchBoxes([a],[b],1e-9)[0]?.iou??0;
 for(let k=0;k<150;k++){const T=Array.from({length:1+Math.floor(r()*4)},box),P=Array.from({length:1+Math.floor(r()*4)},box);
  const best=(i,used)=>{if(i===T.length)return [0,0];let b=best(i+1,used);P.forEach((p,j)=>{const o=iou(T[i],p);if(used.has(j)||o<.5)return;const [n,v]=best(i+1,new Set([...used,j]));if(n+1>b[0]||n+1===b[0]&&v+o>b[1])b=[n+1,v+o];});return b;};
  const m=matchBoxes(T,P),[n,v]=best(0,new Set());assert.equal(m.length,n);assert.ok(Math.abs(m.reduce((q,x)=>q+x.iou,0)-v)<1e-9);}
});
test('other products, piles and verified absence are told apart',()=>{
 const truths=[{label:'tomato',box:[0,0,50,50]},{label:'orange',box:[100,0,300,200],ignore:true},{label:'lemon',box:[400,0,600,200],ignore:true}];
 const at=(box,label)=>({box,admitted:true,label});
 const {counts:c}=scoreScene({truths,proposals:[at([0,0,50,50],'apple'),at([120,20,160,60],'orange'),at([420,20,460,60],'orange'),at([700,0,740,40],'banana'),at([700,100,740,140],'apple')],absent:['banana']});
 assert.deepEqual([c.targets,c.others,c.wrongOther,c.unmatchedInGroup,c.unmatchedInOtherGroup,c.unmatchedVerifiedAbsent,c.unmatchedUnknown],[0,1,1,1,1,1,1]);
 assert.equal(summary(c).correctRecall,null);
});
test('unknown state stays unknown and is never counted as prepared',()=>{
 const {counts:c}=scoreScene({truths:[{...apple,form:'prepared'}],proposals:[{box:apple.box,admitted:true,label:'apple',form:'unknown'}]});
 assert.deepEqual(c.form.pairs,{'prepared>unknown':1});
 assert.equal(scoreScene({truths:[{label:'apple',box:apple.box}],proposals:[{box:apple.box,admitted:true,label:'apple'}]}).counts.form.pairs['unknown>unknown'],1);
 assert.throws(()=>scoreScene({truths:[apple],proposals:[{box:apple.box,admitted:true,label:'apple',form:'cut'}]}),/form/);
 assert.throws(()=>scoreScene({truths:[apple],proposals:[{box:apple.box,admitted:true,label:null}]}),/label/);
});
