import test from 'node:test';import assert from 'node:assert/strict';import {voteFamilyEvidence,admitJointCandidate} from './joint-decoder.mjs';
test('semantic evidence only aggregates pixels voting for a coherent spatial family',()=>{
 const G=64,N=G*G,z=new Float32Array(17*N).fill(-20),bbox=[10,10,30,30],anchor=[20,20];
 for(const [x,y] of [[15,17],[16,18],[17,19]]){let i=y*G+x;z[i]=5;z[N+i]=(20-(x+.5))/G;z[2*N+i]=(20-(y+.5))/G;z[3*N+i]=z[4*N+i]=Math.log(20/G);z[6*N+i]=5;z[16*N+i]=5;}
 const x=50,y=50,i=y*G+x;z[i]=5;z[N+i]=z[2*N+i]=0;z[3*N+i]=z[4*N+i]=Math.log(20/G);z[8*N+i]=12;z[15*N+i]=12;
 const a=voteFamilyEvidence(z,{bbox,anchor});assert.equal(a.kind,'apple');assert.equal(a.votingPixels,3);assert.ok(a.wholeScore>.99);
 assert.ok(admitJointCandidate({accepted:true,registered:true,class:'apple'},a));
});
test('identity mismatch, unclear semantic score and no whole evidence withhold registration',()=>{
 const p={accepted:true,registered:true,class:'apple'},e={kind:'apple',semanticScore:.95,semanticMargin:.4,wholeScore:.9};
 assert.equal(admitJointCandidate({...p,class:'orange'},e),false);assert.equal(admitJointCandidate(p,{...e,semanticScore:.5}),false);assert.equal(admitJointCandidate(p,{...e,wholeScore:.4}),false);assert.equal(admitJointCandidate({...p,registered:false},e),false);
});
