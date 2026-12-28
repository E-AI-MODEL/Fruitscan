import {identityFeatures} from './identity-linear.mjs';
const TARGET=new Set(['apple','banana','orange','pear','lemon','avocado','carrot','longpepper','pumpkin']);
const NEG=new Set(['negative:tomato','negative:cucumber','negative:zucchini','negative:background','negative:other-produce']);
export function identifyCollapsedNegatives(raw,head){
 const {classes,coef,bias,cut,margin}=head,x=identityFeatures(raw,head);if(!Array.isArray(classes)||new Set(classes).size!==classes.length||classes.length!==14||classes.some(c=>!TARGET.has(c)&&!NEG.has(c))||coef?.length!==14||bias?.length!==14||!(cut>=0&&cut<=1)||!(margin>=0&&margin<=1))throw Error('invalid negative-subtype head');
 const logits=coef.map((w,i)=>{if(w.length!==x.length||!Number.isFinite(bias[i]))throw Error('head shape');let s=bias[i];for(let j=0;j<w.length;j++){if(!Number.isFinite(w[j]))throw Error('invalid weight');s+=w[j]*x[j]}return s;});let m=Math.max(...logits),exp=logits.map(v=>Math.exp(v-m)),den=exp.reduce((a,b)=>a+b,0);let main=[...TARGET,'negative'].sort(),probs=main.map(()=>0);for(let i=0;i<classes.length;i++)probs[main.indexOf(NEG.has(classes[i])?'negative':classes[i])]+=exp[i]/den;
 let order=Array.from(main.keys()).sort((a,b)=>probs[b]-probs[a]||a-b),label=main[order[0]],score=probs[order[0]],separation=score-probs[order[1]];return {classes:main,probs,label,score,margin:separation,accepted:TARGET.has(label)&&score>=cut&&separation>=margin};
}
