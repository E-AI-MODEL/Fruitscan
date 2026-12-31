// The host owns the original camera. The scanner owns only its borrowed clone.
// No cross-origin parent or standalone query parameter can supply a camera.
export function mirrorSession(win=window){
 try{
  if(win.parent===win||new URL(win.location.href).searchParams.get('mirror')!=='1')return null;
  const parent=win.parent,loc=new URL(parent.location.href);
  if(loc.origin!==win.location.origin||loc.pathname!=='/tools/anatomie/labs/anatomiespiegel/')return null;
  const bridge=parent.eaiProductSession;
  if(bridge?.version!==1||typeof bridge.borrow!=='function'||typeof bridge.back!=='function'||typeof bridge.stop!=='function')return null;
  return {borrow:()=>bridge.borrow(win),back:()=>bridge.back(win),stop:()=>bridge.stop(win)};
 }catch{return null;}
}
