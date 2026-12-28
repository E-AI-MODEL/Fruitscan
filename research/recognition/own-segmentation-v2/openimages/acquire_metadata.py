import urllib.request,concurrent.futures as cf,pathlib,hashlib,json
R=pathlib.Path('.');base='https://storage.googleapis.com/openimages/'
urls=[('validation-images-with-rotation.csv',base+'2018_04/validation/validation-images-with-rotation.csv')]+[(f'validation-masks-{s}.zip',base+f'v5/validation-masks/validation-masks-{s}.zip') for s in '0123456789abcdef']
def fetch(t):
 name,u=t;p=R/name
 try:
  with urllib.request.urlopen(u,timeout=35) as f:b=f.read(25000001)
  assert len(b)<=25000000;p.write_bytes(b);return {'file':name,'url':u,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest(),'status':'ok'}
 except Exception as e:return {'file':name,'url':u,'status':'failed','error':str(e)}
with cf.ThreadPoolExecutor(4) as e:
 rs=[]
 for x in e.map(fetch,urls):rs.append(x);print(x['file'],x['status'],x.get('bytes'),flush=True)
(R/'archives-receipt.json').write_text(json.dumps(rs,indent=2))
