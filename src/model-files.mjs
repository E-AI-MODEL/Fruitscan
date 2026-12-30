// Locked model files: downloaded once, then kept in browser storage, as EAI Studio keeps its
// own files. The key holds the checksum, so a new release never meets an old model, and the
// bytes are checked on every start, also when they come from storage. Without storage
// (private window, full disk) the file is simply fetched.
export const STORE='eai-instance-models';
export async function sha256(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');}
export async function loadLocked(base,files,names,{get=u=>fetch(u),storage=globalThis.caches}={}){
 const store=await Promise.resolve().then(()=>storage?.open(STORE)).catch(()=>null),keys=new Map(names.map(n=>{const u=new URL(n,base);u.searchParams.set('sha256',files[n].sha256);return [n,u.href];}));
 const out=await Promise.all(names.map(async name=>{const key=keys.get(name),good=async b=>await sha256(b)===files[name].sha256;
  const kept=await store?.match(key).catch(()=>null);if(kept){const b=await kept.arrayBuffer().catch(()=>null);if(b&&await good(b))return b;await store.delete(key).catch(()=>{});}
  const r=await get(new URL(name,base));if(!r.ok)throw Error('Model unavailable: '+name);const b=await r.arrayBuffer();if(!await good(b))throw Error('Model checksum mismatch: '+name);
  await store?.put(key,new Response(b.slice(0))).catch(()=>{});return b;}));
 // Files of an earlier release only take space.
 const wanted=new Set(keys.values());for(const q of await store?.keys().catch(()=>[])??[])if(!wanted.has(q.url))await store.delete(q).catch(()=>{});
 return out;
}
