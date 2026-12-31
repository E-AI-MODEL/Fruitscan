from PIL import Image
import json,pathlib,sys
variant=sys.argv[1]
raw=open('votes-crops.rgb','wb');rows=[]
for r in json.load(open(variant+'-votes-proposals.json'))['rows']:
 im=Image.open('source/'+r['id']+'/input.jpg').convert('RGB');W,H=im.size
 for p in r['proposals']:
  x0,y0,x1,y1=p['bbox'];dx=(x1-x0)*.12;dy=(y1-y0)*.12;b=(max(0,int(x0-dx)),max(0,int(y0-dy)),min(W,int(x1+dx+.5)),min(H,int(y1+dy+.5)))
  if b[2]-b[0]<12 or b[3]-b[1]<12:continue
  c=im.crop(b);raw.write(c.resize((160,160),Image.Resampling.BILINEAR).tobytes());rows.append(dict(id=r['id'],split=r['split'],crop=b,bbox=p['bbox'],proposalScore=p['score'],evidence=p.get('evidence'),aspect=c.width/c.height,width=W,height=H))
raw.close();pathlib.Path('votes-crops.json').write_text(json.dumps(rows,indent=2));print(variant,'crops',len(rows))
