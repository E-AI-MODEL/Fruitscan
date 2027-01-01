// The host owns the original camera. The scanner owns only its borrowed clone.
// No cross-origin parent or standalone query parameter can supply a camera.
export function mirrorSession(win=window){
 try{
  if(win.parent===win||!['1','2'].includes(new URL(win.location.href).searchParams.get('mirror')))return null;
  const parent=win.parent,loc=new URL(parent.location.href);
  if(loc.origin!==win.location.origin||loc.pathname!=='/tools/anatomie/labs/anatomiespiegel/')return null;
  const bridge=parent.eaiProductSession;
  const concurrent=new URL(win.location.href).searchParams.get('mirror')==='2';
  if(concurrent){
   if(bridge?.version!==2||typeof bridge.borrow!=='function'||typeof bridge.present!=='function')return null;
   return {concurrent:true,borrow:()=>bridge.borrow(win),present:(items,state)=>bridge.present(win,items,state),regions:()=>typeof bridge.regions==='function'?bridge.regions(win):[],handFrame:()=>typeof bridge.handFrame==='function'?bridge.handFrame(win):null};
  }
  if(bridge?.version!==1||typeof bridge.borrow!=='function'||typeof bridge.back!=='function'||typeof bridge.stop!=='function')return null;
  return {borrow:()=>bridge.borrow(win),back:()=>bridge.back(win),stop:()=>bridge.stop(win)};
 }catch{return null;}
}
