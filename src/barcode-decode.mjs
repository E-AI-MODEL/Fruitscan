// One picture in, the text and place of a barcode out; null when there is none. Used by the page and by
// barcode-worker.js alike. `canvas` needs no more than width, height and getContext().getImageData().
import {BrowserMultiFormatReader} from '@zxing/browser';
let reader=null;
export function decodeBars(canvas){
 reader??=new BrowserMultiFormatReader();let r;try{r=reader.decodeFromCanvas(canvas);}catch{return null;}
 const points=r.getResultPoints?.()||[],xs=points.map(p=>p.getX()),ys=points.map(p=>p.getY());
 return {text:r.getText(),bbox:xs.length?{x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)}:null};
}
