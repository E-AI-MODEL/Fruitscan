import urllib.request,urllib.parse,json,hashlib,concurrent.futures as cf,pathlib,io,zipfile
R=pathlib.Path('.')
base='https://www.kaggle.com/api/v1/datasets/download/sergeynesteruk/packed-fruits-and-vegetables-recognition-benchmark/'
paths=['variety_classification.csv','taxonomy.csv','segmentation_test/segmentation_test/test/7478.txt','segmentation_test/segmentation_test/test/7478.jpg']
def get(p):
 u=base+urllib.parse.quote(p,safe='')+'?datasetVersionNumber=6'
 try:
  with urllib.request.urlopen(u,timeout=25) as f:b=f.read(4_000_001);status=f.status;typ=f.headers.get('Content-Type')
  if len(b)>4_000_000:raise ValueError('bounded file limit')
  dest=R/'packeat-probe';dest.mkdir(exist_ok=True);name=pathlib.Path(p).name
  if b[:2]==b'PK':
   z=zipfile.ZipFile(io.BytesIO(b));assert len(z.namelist())==1 and pathlib.Path(z.namelist()[0]).name==name;data=z.read(z.namelist()[0])
  else:data=b
  if data[:10].lower().startswith(b'<!doctype') or data[:6].lower()==b'<html>':raise ValueError('HTML response')
  (dest/name).write_bytes(data)
  return {'path':p,'url':u,'http':status,'content_type':typ,'download_bytes':len(b),'download_sha256':hashlib.sha256(b).hexdigest(),'file_bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}
 except Exception as e:return {'path':p,'url':u,'error':str(e)}
with cf.ThreadPoolExecutor(4) as pool:out=list(pool.map(get,paths))
(R/'packeat-probe-receipt.json').write_text(json.dumps(out,indent=2));print(out)
