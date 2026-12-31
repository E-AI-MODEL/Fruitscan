// After a resume: is this picture really from after it? The first ones shown can be older, and nothing they show may
// count. A camera says when it took a picture (captureTime). While that clock can be believed, it alone decides, however
// long it takes: a picture taken before the resume is refused after ten milliseconds and after ten seconds.
//   no time       missing, negative, not a number, in the future, or running back: worth nothing
//   wrong clock   for a second, and ten pictures or more, everything on a running camera would be over five seconds old.
//                 That is another clock, or one that stands still. It is remembered for that source.
//   then          two pictures without a believable time, and 150 ms, are needed instead
// So a wrong clock delays the scan by about six seconds at most, once; it never opens it to a believable old picture.
export const PICTURE_RULE=Object.freeze({ahead:50,old:5000,row:10,rowMs:1000,pictures:2,settleMs:150,silentMs:1000,openMs:8000});
export class PictureClock{
 constructor(rule=PICTURE_RULE){this.rule=rule;this.source=undefined;this.start();}
 start(){this.row=0;this.since=0;this.wrong=false;}
 // from: the moment of the resume. Returns the judge for the pictures after it.
 resumed(from,source){
  if(source!==this.source){this.source=source;this.start();}
  const {rule}=this;let last=-Infinity,untimed=0;const enough=now=>untimed>=rule.pictures&&now-from>rule.settleMs;
  return {
   see:(now,taken)=>{
    if(Number.isFinite(taken)&&taken>=0&&taken<=now+rule.ahead){
     if(now-taken>rule.old){if(!this.row++)this.since=now;if(this.row>=rule.row&&now-this.since>=rule.rowMs)this.wrong=true;}else{this.row=0;this.wrong=false;}
     const back=taken<last;last=Math.max(last,taken);
     if(!this.wrong&&taken<=from)return false;
     if(!this.wrong&&!back)return true;
    }
    untimed++;return enough(now);
   },
   // The browser does not report pictures, but counts them.
   count:(now,pictures)=>{untimed=pictures;return enough(now);}
  };
 }
}
