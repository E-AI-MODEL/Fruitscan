import json,pathlib,numpy as np
from scipy.special import softmax
R=pathlib.Path('/tmp/eai-light-proposals');H=pathlib.Path('/tmp/eai-light-cache/single-train');D={'clip':512,'mobile':1280,'geom':39};X={k:np.fromfile(H/f'train-{k}.f32',dtype='<f4').reshape(-1,d) for k,d in D.items()};rows=[]
for role in ('strongest','clip_geometry','negative_subtypes')+(('actual_aligned',) if (H/'actual_aligned-head.npz').exists() else ()):
 z=np.load(H/f'{role}-head.npz');c=z['classes'].tolist();variant=str(z['variant']);a=np.arange(0,len(X['clip']),37)[:20];ss=[]
 if variant in ('clip','clip-geometry','fusion-geometry'):ss.append(X['clip'][a]/(np.sqrt(2) if variant.startswith('fusion') else 1))
 if variant in ('mobile-geometry','fusion-geometry'):ss.append(X['mobile'][a]/(np.sqrt(2) if variant.startswith('fusion') else 1))
 if variant.endswith('geometry'):ss.append(np.clip((X['geom'][a]-z['mean'])/z['scale'],-4,4)*(.22/np.sqrt(39)))
 p=softmax(np.concatenate(ss,axis=1)@z['coef'].T+z['intercept'],axis=1)
 if role=='negative_subtypes':
  main=sorted({'negative' if k.startswith('negative:') else k for k in c});q=np.zeros((len(a),len(main)))
  for i,k in enumerate(c):q[:,main.index('negative' if k.startswith('negative:') else k)]+=p[:,i]
  p=q
 head={'variant':variant,'classes':c,'coef':z['coef'].tolist(),'bias':z['intercept'].tolist(),'mean':z['mean'].tolist(),'scale':z['scale'].tolist(),'cut':float(z['cut']),'margin':float(z['margin'])};(H/f'{role}-head-private.json').write_text(json.dumps(head));rows.append({'role':role,'inputs':[{k:X[k][i].tolist() for k in D} for i in a],'expected':p.tolist()})
(H/'parity-private.json').write_text(json.dumps(rows))
