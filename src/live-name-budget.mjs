// Scheduling is based on observed camera cadence, not the device name.
export const NAME_BUDGET=Object.freeze({smooth:150,congested:300,alpha:.3});
export class LiveNameBudget{
 constructor(){this.reset();}
 reset(){this.last=null;this.pace=80;}
 frame(now){if(!Number.isFinite(now))return;if(this.last!==null&&now>=this.last){const gap=Math.min(1500,now-this.last);this.pace+=(gap-this.pace)*NAME_BUDGET.alpha;}this.last=now;}
 mode(turn){if(this.pace>NAME_BUDGET.congested)return 'off';if(this.pace>NAME_BUDGET.smooth)return 'recover';return turn%3===0?'discover':'recover';}
}
