// Open*Facts is a separate ODbL source. No persistent merged product database.
// A request only contains the barcode entered/read locally, never a camera frame.
const FIELDLIST=['code','product_type','product_name','generic_name','brands','quantity','ingredients_text','ingredients','nutriments','allergens_tags','traces_tags','additives_tags','categories_tags','labels_tags','countries_tags','origins','packaging_text','manufacturing_places','nutrition_data_per','serving_size','last_modified_t'];
export const PRODUCT_SOURCE='https://world.openfoodfacts.org';
export function validGTIN(raw){const code=String(raw??'').trim();if(!/^(\d{8}|\d{12,14})$/.test(code))return null;let s=0;for(let i=0;i<code.length-1;i++)s+=Number(code[i])*((code.length-1-i)%2?3:1);return (10-s%10)%10===Number(code.at(-1))?code:null}
const text=(v)=>typeof v==='string'?v.trim().slice(0,12000):'';
const tags=x=>Array.isArray(x)?x.filter(s=>typeof s==='string').slice(0,200).map(s=>s.slice(0,240)):[];
export function normalizeProduct(payload,code){const p=payload?.product;if(!p||String(p.code??payload.code??'').padStart(14,'0')!==code.padStart(14,'0'))return null;const type=['food','beauty','petfood','product'].includes(p.product_type)?p.product_type:'product';const domains={food:'world.openfoodfacts.org',beauty:'world.openbeautyfacts.org',petfood:'world.openpetfoodfacts.org',product:'world.openproductsfacts.org'};const n={};for(const [k,v] of Object.entries(p.nutriments||{})){if(/^[a-z0-9_-]+$/i.test(k)&&((typeof v==='number'&&Number.isFinite(v))||typeof v==='string'&&k.endsWith('_unit')))n[k]=v;}const known={code,type,name:text(p.product_name)||text(p.generic_name)||'Naam onbekend',brand:text(p.brands),quantity:text(p.quantity),ingredients:text(p.ingredients_text),ingredientNames:Array.isArray(p.ingredients)?p.ingredients.map(x=>text(x?.text)).filter(Boolean).slice(0,200):[],ingredientIds:Array.isArray(p.ingredients)?p.ingredients.flatMap(x=>[text(x?.id),text(x?.text)]).filter(Boolean).slice(0,200):[],nutrients:n,allergens:tags(p.allergens_tags),traces:tags(p.traces_tags),additives:tags(p.additives_tags),categories:tags(p.categories_tags),labels:tags(p.labels_tags),countries:tags(p.countries_tags),origins:text(p.origins),packaging:text(p.packaging_text),manufacturing:text(p.manufacturing_places),serving:text(p.serving_size),nutritionBasis:text(p.nutrition_data_per),sourceUrl:`https://${domains[type]}/product/${code}`,license:'ODbL 1.0',modified:Number.isFinite(p.last_modified_t)?p.last_modified_t:null};return known;}
export async function lookupProduct(code,fetcher=fetch){const exact=validGTIN(code);if(!exact)throw Error('Ongeldige barcode');const url=new URL(`/api/v3/product/${exact}.json`,PRODUCT_SOURCE);url.searchParams.set('product_type','all');url.searchParams.set('fields',FIELDLIST.join(','));const a=new AbortController(),timeout=setTimeout(()=>a.abort(),12000);try{const r=await fetcher(url.href,{signal:a.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});if(r.status===404)return null;if(!r.ok)throw Error('Bron tijdelijk niet beschikbaar');return normalizeProduct(await r.json(),exact);}finally{clearTimeout(timeout)}}
const aliases={water:['water','aqua','eau'],glucose:['glucose','dextrose'],fructose:['fructose'],sucrose:['sucrose','saccharose','sacharose'],citric:['citric acid','citroenzuur','acide citrique'],malic:['malic acid','appelzuur','acide malique'],ascorbic:['ascorbic acid','ascorbinezuur','acide ascorbique','vitamin c','vitamine c'],glycerol:['glycerol','glycerin','glycerine','glycérine'],sorbitol:['sorbitol'],lactose:['lactose'],caffeine:['caffeine','cafeine','caféine','cafeïne'],vanillin:['vanillin','vanilline'],limonene:['limonene','limoneen','limonène']};
export function labelledCompounds(product,compounds){
 // Only positive, exact structured ingredient terms. A free-text mention
 // (e.g. "lactose-free", "contains no caffeine") is not a composition claim.
 const fold=x=>String(x).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim().replace(/^[a-z]{2}:/,'').replace(/-/g,' ');
 const terms=new Set((product.ingredientIds||[]).map(fold));
 return Object.entries(aliases).filter(([id,names])=>compounds[id]&&names.some(name=>terms.has(fold(name)))).map(([id])=>id);
}
// Bars are searched for in a worker: one picture at a time, and at most one waiting, the newest. The same
// bytes go through the same decoder (barcode-decode.mjs), so the answer is the one the page would give.
// A worker that is missing, breaks or stays silent is given up for good and the page reads itself. Its
// first answer may take longer: on a slow connection the decoder still has to arrive.
export class BarcodeWorker{
 constructor({createWorker=()=>new Worker(new URL('./barcode-worker.js',import.meta.url),{type:'module'}),silence=8000,loading=30000}={}){Object.assign(this,{createWorker,silence,loading});this.worker=null;this.broken=false;this.sequence=0;this.out=null;this.waiting=null;}
 // {result} from the worker, null when a newer picture took its place, undefined when there is no worker.
 decode(image){
  if(this.broken)return Promise.resolve(undefined);
  return new Promise(resolve=>{this.waiting?.resolve(null);this.waiting={image,resolve};this.#next();});
 }
 #next(){
  if(this.out||!this.waiting)return;const job=this.waiting;this.waiting=null;this.out=job;job.id=++this.sequence;
  try{if(!this.worker){this.worker=this.createWorker();this.worker.addEventListener('message',e=>this.#answer(e.data));this.worker.addEventListener('error',()=>this.#fail());}
   job.timer=setTimeout(()=>this.#fail(),this.ms===undefined?this.loading:this.silence);const {data,width,height}=job.image;this.worker.postMessage({id:job.id,data:data.buffer,width,height},[data.buffer]);
  }catch{this.#fail();}
 }
 #answer(m){const job=this.out;if(!job||m.id!==job.id)return;if(m.error)return this.#fail();clearTimeout(job.timer);this.out=null;this.ms=m.ms;job.resolve({result:m.result});this.#next();}
 #fail(){if(this.broken)return;this.broken=true;this.worker?.terminate?.();this.worker=null;for(const job of [this.out,this.waiting])if(job){clearTimeout(job.timer);job.resolve(undefined);}this.out=this.waiting=null;}
}
export class LocalBarcodeReader{
 constructor({worker=typeof Worker==='function'?new BarcodeWorker():null}={}){this.decoder=null;this.native=null;this.initializing=null;this.worker=worker;}
 // What the last read cost in the worker, in ms; 0 when the page did it.
 get workMs(){return this.worker&&!this.worker.broken?this.worker.ms??0:0;}
 async read(canvas){if('BarcodeDetector' in globalThis){try{this.native??=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','itf']});const r=await this.native.detect(canvas);for(const v of r){const code=validGTIN(v.rawValue);if(code)return{code,bbox:v.boundingBox}}}catch{this.native=null}}
  // The page can only take over the picture that was asked about: once the canvas holds a newer one, it cannot.
  const asked=(this.asked??=new WeakMap()),turn=(asked.get(canvas)??0)+1;asked.set(canvas,turn);
  try{let found;
   if(this.worker&&!this.worker.broken){const answer=await this.worker.decode(canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,canvas.width,canvas.height));if(answer===null)return null;found=answer?.result;if(answer&&!found||!answer&&asked.get(canvas)!==turn)return null;}
   if(!found){if(!this.decoder){this.initializing??=import('./barcode-decode.mjs');this.decoder=await this.initializing;}found=this.decoder.decodeBars(canvas);}
   const code=validGTIN(found?.text);return code?{code,bbox:found.bbox}:null;}catch{return null;}}
}
