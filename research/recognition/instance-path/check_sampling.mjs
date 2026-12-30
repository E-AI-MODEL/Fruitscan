// node check_sampling.mjs <image.jpg> [python]   JS network input against the offline counterpart.
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {resample,cropRect} from '../../../src/instance-input.mjs';
const [image,python='python3']=process.argv.slice(2),here=fileURLToPath(new URL('.',import.meta.url)),code=`
import sys,json,numpy as np;sys.path.insert(0,sys.argv[2])
from PIL import Image;from sampling import *
im=Image.open(sys.argv[1]).convert('RGB');w,h=im.size;B=[[w*.2,h*.3,w*.5,h*.8],[-0.,-0.,w*.3,h*.2],[w*.8,h*.7,w,h],[w*.4,h*.4,w*.45,h*.44]]
sys.stdout.buffer.write((json.dumps([w,h,B])+'\\n').encode()+np.asarray(im.convert('RGBA')).tobytes()+resample(im,(0,0,w,h),640).transpose(2,0,1).tobytes()+b''.join(crop(im,b).transpose(2,0,1).tobytes() for b in B))`;
const p=spawnSync(python,['-c',code,image,here],{maxBuffer:1e9});if(p.status)throw Error(String(p.stderr));
const cut=p.stdout.indexOf(10),[w,h,B]=JSON.parse(p.stdout.subarray(0,cut)),rest=p.stdout.subarray(cut+1),px=new Uint8ClampedArray(rest.subarray(0,w*h*4));let at=w*h*4,worst=0;
for(const [rect,n] of [[[0,0,w,h],640],...B.map(b=>[cropRect([b[0],b[1],b[2]-b[0],b[3]-b[1]]),224])]){const js=resample(px,w,h,rect,n,n),py=rest.subarray(at,at+=3*n*n);let max=0,off=0;for(let i=0;i<js.length;i++){const d=Math.abs(js[i]-py[i]);max=Math.max(max,d);off+=d>0;}worst=Math.max(worst,max);console.log(n,'max difference',max,'of 255; differing samples',(100*off/js.length).toFixed(2)+'%');}
if(worst>1)process.exit(1);
