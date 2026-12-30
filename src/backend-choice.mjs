// A GPU is used only when it is proven here and now: same output as the CPU on one probe
// input, and faster. Some mobile drivers run a network without an error and return other
// numbers, so a successful start is not enough. Any failure means the CPU session.
// `unordered`: a detector may list equally weak queries in another order.
export function sameOutput(a,b,tolerance,unordered=false){const names=Object.keys(a);return names.length>0&&names.every(n=>{let x=a[n].data,y=b[n]?.data;if(!y||x.length!==y.length)return false;if(unordered){x=x.slice().sort();y=y.slice().sort();}let d=0,s=0;for(let i=0;i<x.length;i++){if(!Number.isFinite(y[i]))return false;d+=(x[i]-y[i])**2;s+=x[i]**2;}return Math.sqrt(d/Math.max(s,1e-12))<=tolerance;});}
export async function chooseSession(create,feeds,providers,{tolerance=.02,unordered=false,now=()=>performance.now()}={}){
 const cpu=await create('wasm');if(!providers.includes('webgpu'))return {session:cpu,backend:'wasm'};
 const time=async s=>{await s.run(feeds);const t=now(),out=await s.run(feeds);return [now()-t,out];};
 let gpu;try{gpu=await create('webgpu');const [slow,a]=await time(cpu),[fast,b]=await time(gpu);if(sameOutput(a,b,tolerance,unordered)&&fast<slow){await cpu.release?.();return {session:gpu,backend:'webgpu'};}}catch(e){console.warn('GPU not used:',String(e?.message||e).slice(0,160));}
 try{await gpu?.release?.();}catch{}
 return {session:cpu,backend:'wasm'};
}
