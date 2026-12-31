import {refineObservedContour} from './adaptive-observation.mjs';
self.onmessage=e=>{
 const {id,input}=e.data;
 try{const result=refineObservedContour(input);self.postMessage({id,result},result.mask?[result.mask.mask.buffer]:[]);}
 catch(err){self.postMessage({id,error:String(err)});}
};
