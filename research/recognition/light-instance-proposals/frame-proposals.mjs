/** Preserve coordinate provenance across class-independent detectors and tile transforms. */
import {boxIoU,currentFrameProposal} from './vote-proposals.mjs';
const validFrame=f=>!!f&&Number.isInteger(f.generation)&&f.generation>=0&&Number.isInteger(f.sequence)&&f.sequence>=0&&Number.isFinite(f.seenAt)&&Number.isFinite(f.width)&&Number.isFinite(f.height)&&f.width>0&&f.height>0;
const validBox=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>b[0]&&b[3]>b[1];
export function bindTileProposal(box,score,tile,frame,{edgeMargin=.015}={}){
 if(!validFrame(frame)||!validBox(box)||!validBox(tile)||!Number.isFinite(score)||score<0||score>1||tile[0]<0||tile[1]<0||tile[2]>frame.width||tile[3]>frame.height||box[0]<0||box[1]<0||box[2]>1||box[3]>1||edgeMargin<0||edgeMargin>.1)return null;
 // A tile cut is not an observed object contour. Do not silently crop internal edges.
 if((tile[0]>0&&box[0]<edgeMargin)||(tile[1]>0&&box[1]<edgeMargin)||(tile[2]<frame.width&&box[2]>1-edgeMargin)||(tile[3]<frame.height&&box[3]>1-edgeMargin))return null;
 const w=tile[2]-tile[0],h=tile[3]-tile[1];return {bbox:[tile[0]+box[0]*w,tile[1]+box[1]*h,tile[0]+box[2]*w,tile[1]+box[3]*h],score,source:'dfine-tile',frame:{generation:frame.generation,sequence:frame.sequence,seenAt:frame.seenAt,width:frame.width,height:frame.height}}
}
export function mergeCurrentFrameProposals(sets,frame,{cap=40,nms=.6}={}){
 if(!validFrame(frame)||!Number.isInteger(cap)||cap<1||cap>64||nms<.3||nms>.9)throw Error('invalid frame proposal guard');const out=[];
 for(const row of sets){for(const p of [...row].sort((a,b)=>b.score-a.score)){if(!currentFrameProposal(p,frame)||!validBox(p.bbox)||!Number.isFinite(p.score)||p.bbox[0]<0||p.bbox[1]<0||p.bbox[2]>frame.width||p.bbox[3]>frame.height||out.some(q=>boxIoU(p.bbox,q.bbox)>=nms))continue;out.push({...p,bbox:[...p.bbox],frame:{...p.frame}});if(out.length>=cap)return out;}}
 return out;
}
export function cropRequest(proposal,frame,{pad=.12}={}){
 if(!validFrame(frame)||!currentFrameProposal(proposal,frame)||!validBox(proposal.bbox)||!Number.isFinite(pad)||pad<0||pad>.4)return null;
 const [x0,y0,x1,y1]=proposal.bbox,dx=(x1-x0)*pad,dy=(y1-y0)*pad;const box=[Math.max(0,Math.floor(x0-dx)),Math.max(0,Math.floor(y0-dy)),Math.min(frame.width,Math.round(x1+dx)),Math.min(frame.height,Math.round(y1+dy))];
 if(!validBox(box))return null;
 // Only constructs a crop request; identity and pixel-derived ROI/anchors must be obtained separately.
 return {box,frame:{...proposal.frame},source:proposal.source??'class-independent',needsCurrentIdentity:true,needsCurrentContour:true};
}
