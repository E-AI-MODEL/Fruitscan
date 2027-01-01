// Use observed new-frame cadence, never hardware labels or inferred product names.
// First detector remains available even under contention: only optional work yields.
export class MirrorWorkBudget {
 constructor(){this.reset();}
 reset(){this.last=null;this.pace=80;}
 frame(now){if(!Number.isFinite(now))return;if(this.last!==null&&now>=this.last){const gap=Math.min(1500,now-this.last);this.pace+=.25*(gap-this.pace);}this.last=now;}
 detectorRest(ms){return Math.max(160,Math.min(800,(Number.isFinite(ms)?Math.max(ms,0):800)*.28));}
 conditionDue(now,last,busy){
  // Colour evidence is optional but must remain recent, even on a slow device.
  const wait=this.pace>250?360:this.pace>140?240:160;
  return now-last>=wait&&(!busy||now-last>=650);
 }
 secondaryPolicy(turn,tracks){if(this.pace>250)return 'off';if(this.pace>140)return tracks?'off':'recover';return turn%3===0?'discover':'recover';}
}
