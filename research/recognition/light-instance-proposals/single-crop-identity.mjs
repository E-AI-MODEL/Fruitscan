/** Independent quantized visual signatures: never mix candidate crops inside a batch.
 * The callers must provide current-frame crop identity and the unmodified model input.
 */
export async function independentVisualSignature(session,Tensor,input,{output='image_embeds',width=224,height=224}={}){
 if(!(input instanceof Float32Array)||input.length!==3*width*height||input.some(v=>!Number.isFinite(v)))throw Error('invalid single-crop input');
 const tensor=new Tensor('float32',input,[1,3,height,width]);const z=(await session.run({pixel_values:tensor}))[output];if(!z||!z.data||!z.dims||z.dims[0]!==1||z.data.length!==z.dims.at(-1))throw Error('invalid single-crop model output');let sq=0;for(const x of z.data){if(!Number.isFinite(x))throw Error('nonfinite feature');sq+=x*x;}if(!(sq>0))throw Error('zero feature norm');const norm=Math.sqrt(sq);return Float32Array.from(z.data,v=>v/norm);
}
