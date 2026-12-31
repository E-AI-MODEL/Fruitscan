/** Research qualification; no automatic production publication.
 * Rows are one-to-one adjudicated object opportunities, not raw proposals.
 * No inferred capture identifiers, unknowns cannot be reclassified as negatives.
 * The baseline and candidate must be scored on exactly the same observations. */
export function qualifyPolicy(rows,classes,{minWholeGroups=3,minConfusableGroups=3,minCorrectGroups=2,minCorrectTotal=8}={}){
 const limits=[minWholeGroups,minConfusableGroups,minCorrectGroups,minCorrectTotal];if(!Array.isArray(rows)||!Array.isArray(classes)||!classes.length||new Set(classes).size!==classes.length||!limits.every(v=>Number.isInteger(v)&&v>0))throw Error('invalid qualification policy');
 const ids=new Set(),problems=[],coverage=Object.fromEntries(classes.map(c=>[c,{whole:new Set(),confusable:new Set(),baseGood:new Set(),newGood:new Set(),baseCorrect:0,newCorrect:0,baselineWrong:0,candidateWrong:0}]));
 let baseCorrect=0,newCorrect=0,baseWrong=0,newWrong=0,baseUnknown=0,newUnknown=0,baseNonwhole=0,newNonwhole=0,lostBaseline=0,improved=false;
 for(const r of rows){
  if(typeof r.objectId!=='string'||!r.objectId||ids.has(r.objectId)||typeof r.captureGroup!=='string'||!r.captureGroup||r.captureGroupVerified!==true||!['whole','nonwhole','other','unknown'].includes(r.form)||!('baseline' in r)||!('candidate' in r)){problems.push('unverified or duplicate object / capture group');continue}
  ids.add(r.objectId);
  for(const k of ['baseline','candidate'])if(r[k]!==null&&!classes.includes(r[k]))throw Error('invalid admitted class');
  if(r.form==='whole'&&!classes.includes(r.truth))throw Error('unregistered whole-object truth');
  if(r.form==='whole')coverage[r.truth].whole.add(r.captureGroup);
  if(r.form!=='unknown')for(const c of r.confusableFor??[])if(classes.includes(c)&&(r.form!=='whole'||r.truth!==c))coverage[c].confusable.add(r.captureGroup);
  const assessment=k=>{const p=r[k];if(p===null)return 'none';if(r.form==='unknown')return 'unknown';if(r.form==='whole'&&p===r.truth)return 'correct';if(r.form==='nonwhole'&&p===r.truth)return 'nonwhole';return 'wrong'};
  const a=assessment('baseline'),b=assessment('candidate');
  baseCorrect+=a==='correct';newCorrect+=b==='correct';baseWrong+=a==='wrong';newWrong+=b==='wrong';baseUnknown+=a==='unknown';newUnknown+=b==='unknown';baseNonwhole+=a==='nonwhole';newNonwhole+=b==='nonwhole';
  if(a==='correct'){coverage[r.truth].baseGood.add(r.captureGroup);coverage[r.truth].baseCorrect++;if(b!=='correct')lostBaseline++}if(b==='correct'){coverage[r.truth].newGood.add(r.captureGroup);coverage[r.truth].newCorrect++}
  if(a==='wrong')coverage[r.baseline].baselineWrong++;if(b==='wrong')coverage[r.candidate].candidateWrong++;
  if(a!=='correct'&&b==='correct')improved=true;
 }
 for(const c of classes){const x=coverage[c];if(x.whole.size<minWholeGroups)problems.push(c+': insufficient whole groups');if(x.confusable.size<minConfusableGroups)problems.push(c+': insufficient confusable groups');if(x.newGood.size<minCorrectGroups)problems.push(c+': insufficient correct group coverage');if(x.candidateWrong>x.baselineWrong)problems.push(c+': more wrong names');if(x.newGood.size<x.baseGood.size||x.newCorrect<x.baseCorrect)problems.push(c+': fewer correctly admitted objects or groups')}
 if(newCorrect<minCorrectTotal||newCorrect<baseCorrect||!improved)problems.push('no minimum useful improvement');
 if(lostBaseline>0)problems.push('previous correct objects lost');if(newWrong>baseWrong)problems.push('more wrong names');if(newUnknown>baseUnknown)problems.push('more unknown admissions');if(newNonwhole>baseNonwhole)problems.push('more nonwhole admissions');
 return {qualified:problems.length===0,decision:problems.length?'no qualified policy':'qualified for further independent release review',problems,counts:{baseCorrect,newCorrect,baseWrong,newWrong,baseUnknown,newUnknown,baseNonwhole,newNonwhole,lostBaseline},coverage:Object.fromEntries(classes.map(c=>{const x=coverage[c];return[c,{wholeGroups:x.whole.size,confusableGroups:x.confusable.size,baselineCorrectGroups:x.baseGood.size,candidateCorrectGroups:x.newGood.size,baselineCorrect:x.baseCorrect,candidateCorrect:x.newCorrect,baselineWrong:x.baselineWrong,candidateWrong:x.candidateWrong}]}))};
}
