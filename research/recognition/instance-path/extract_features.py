#!/usr/bin/env python3
"""Network outputs for fitting, from the locked ONNX files (run from the data directory).

  extract_features.py detect <weights> <qualified.json> <images> <split> <raw-dir> [shard/of]
  extract_features.py crops  <weights> <table.json>     <images> <split> <prefix>  [shard/of]
  extract_features.py candidates (same arguments)

`detect` keeps queries with a supported class >= .05. `crops` embeds labelled rows of
the fit split (at most 6 non-matched rows per scene and class, chosen by hash). `candidates` embeds every
proposal the app itself would look at (score >= .3, the best 24), labelled or not."""
import sys,json,collections,hashlib,pathlib,numpy as np,onnxruntime as ort
from PIL import Image
sys.path.insert(0,str(pathlib.Path(__file__).parent));from sampling import resample,crop
step,weights,rows,images,split,out=sys.argv[1:7];k,n=map(int,(sys.argv[7] if len(sys.argv)>7 else '0/1').split('/'));o=ort.SessionOptions();o.intra_op_num_threads=1
open_=lambda i:Image.open(f'{images}/{i}.jpg').convert('RGB')
if step=='detect':
    s=ort.InferenceSession(weights+'/detector.onnx',o);side=s.get_inputs()[0].shape[2];out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True)
    for r in [r for r in json.load(open(rows)) if r['status']=='ok' and r['split']==split][k::n]:
        im=open_(r['id']);l,b,e=(a[0] for a in s.run(None,{'images':resample(im,(0,0,im.width,im.height),side).transpose(2,0,1)[None].astype(np.float32)/255}))
        q=np.nonzero(l[:,[47,46,49,51]].max(1)>=-2.9445)[0];np.concatenate([l[q],b[q],e[q]],1).astype('<f4').tofile(out/(r['id']+'.bin'))
else:
    s=ort.InferenceSession(weights+'/verifier.onnx',o);M=json.load(open(rows));used=collections.Counter();by=collections.defaultdict(list)
    for i in sorted(range(len(M)),key=lambda i:hashlib.sha256(f"{M[i]['id']}:{M[i]['i']}".encode()).hexdigest()):
        a=M[i]
        if step=='candidates':
            if max(a['p'])>=.3 and a['i']<24:by[a['id']].append(i)
            continue
        if not a['kind'] or max(a['p'])<.08 and a['kind']!='match':continue
        if a['kind']!='match':
            used[a['id'],a['label']]+=1
            if used[a['id'],a['label']]>6:continue
        by[a['id']].append(i)
    I=[];X=[]
    for id in sorted(by)[k::n]:
        im=open_(id);j=sorted(by[id]);c=np.stack([crop(im,M[i]['box']) for i in j]).transpose(0,3,1,2).astype(np.float32)/127.5-1;I+=j
        for z in range(0,len(c),8):X.append(s.run(None,{'crops':c[z:z+8]})[0])
    np.savez(f'{out}.{k}.npz',i=np.array(I),x=np.concatenate(X))
