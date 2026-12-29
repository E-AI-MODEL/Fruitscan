import urllib.request,json,hashlib,concurrent.futures as cf,pathlib
R=pathlib.Path('.')
urls={'fruitdet':'https://huggingface.co/api/datasets/sirunchained/fruit-dataset-annotation','packeat-kaggle':'https://www.kaggle.com/api/v1/datasets/list?search=packed%20fruits%20and%20vegetables%20recognition%20benchmark','packeat-files':'https://www.kaggle.com/api/v1/datasets/list/sergeynesteruk/packed-fruits-and-vegetables-recognition-benchmark','packeat-zenodo':'https://zenodo.org/api/records/16901177','fruit360-multi':'https://api.github.com/repos/fruits-360/fruits-360-multi'}
def get(item):
 k,u=item
 try:
  with urllib.request.urlopen(urllib.request.Request(u,headers={'Accept':'application/json'}),timeout=20) as f:b=f.read(4_000_001);status=f.status
  if len(b)>4_000_000:raise ValueError('bounded metadata limit')
  d=json.loads(b);(R/(k+'.json')).write_bytes(b);return {'name':k,'url':u,'status':status,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()}
 except Exception as e:return {'name':k,'url':u,'error':str(e)}
with cf.ThreadPoolExecutor(5) as pool:rs=list(pool.map(get,urls.items()))
(R/'discovery-receipt.json').write_text(json.dumps(rs,indent=2));print(rs)
