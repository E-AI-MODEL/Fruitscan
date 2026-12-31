#!/usr/bin/env python3
"""Blinded look at admissions that no annotation explains.

  review_unmatched.py sheet <report.json> <qualified.json> <images> <out-dir>   crops, shuffled, no system name
  review_unmatched.py score <out-dir> <answers.json>                            answers: {"0":"r|w|u",...}
r = the named product is really there, w = it is not, u = cannot tell."""
import sys,json,hashlib,pathlib,collections
from PIL import Image,ImageDraw
if sys.argv[1]=='sheet':
    report,rows,images,out=sys.argv[2:6];out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True);h=lambda s:hashlib.sha256(s.encode()).hexdigest();R=json.load(open(report))['systems'];pick=[]
    for name,s in sorted(R.items()):pick+=sorted([u for u in s['unmatched'] if u['why']=='unknown'],key=lambda u:h(f"{u['id']}{u['bbox']}"))[:60]
    pick.sort(key=lambda u:h(f"mix{u['id']}{u['bbox']}"));(out/'key.json').write_text(json.dumps(pick));S=190
    for page in range(0,len(pick),40):
        im=Image.new('RGB',(8*S,5*S));d=ImageDraw.Draw(im)
        for j,u in enumerate(pick[page:page+40]):
            x,y,w,g=u['bbox'];q=max(w,g)*1.7;c=Image.open(f"{images}/{u['id']}.jpg").convert('RGB').crop([round(v) for v in(x+w/2-q/2,y+g/2-q/2,x+w/2+q/2,y+g/2+q/2)]).resize((S-4,S-4));z=(S-4)/q;ImageDraw.Draw(c).rectangle([(q-w)/2*z,(q-g)/2*z,(q+w)/2*z,(q+g)/2*z],outline=(255,0,255));p=(j%8*S,j//8*S);im.paste(c,p);d.rectangle([*p,p[0]+78,p[1]+12],fill=0);d.text((p[0]+2,p[1]),f'{page+j} {u["class"]}',fill=(255,255,0))
        im.save(out/f'page{page//40}.png')
    print(len(pick),'crops')
else:
    key=json.load(open(sys.argv[2]+'/key.json'));A=json.load(open(sys.argv[3]));assert set(A)=={str(i) for i in range(len(key))} and set(A.values())<=set('rwu');n=collections.defaultdict(collections.Counter)
    for i,u in enumerate(key):n[u['system']][A[str(i)]]+=1
    print(json.dumps({k:dict(right=v['r'],wrong=v['w'],cannotTell=v['u']) for k,v in n.items()}))
