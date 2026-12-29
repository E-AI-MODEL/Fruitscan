import urllib.request,urllib.parse,json,hashlib,collections,csv,pathlib
R=pathlib.Path('.')
base='https://www.kaggle.com/api/v1/datasets/list/sergeynesteruk/packed-fruits-and-vegetables-recognition-benchmark?pageSize=200'
d=json.load(open('packeat-list-page1.json'));allfiles={x['name']:x['totalBytes'] for x in d['datasetFiles']};receipts=[{'page':1,'sha256':hashlib.sha256((R/'packeat-list-page1.json').read_bytes()).hexdigest(),'count':len(d['datasetFiles'])}]
# At most five public metadata page requests, never bulk image files.
for i in range(2,7):
 t=d.get('nextPageToken')
 if not t:break
 u=base+'&pageToken='+urllib.parse.quote(t,safe='')
 with urllib.request.urlopen(u,timeout=20) as f:b=f.read(1_000_001)
 assert len(b)<=1_000_000;d=json.loads(b);n=len(d['datasetFiles'])
 assert n>0
 new={x['name']:x['totalBytes'] for x in d['datasetFiles']};assert not (set(new)&set(allfiles)), 'pagination repeated'
 allfiles.update(new);receipts.append({'page':i,'sha256':hashlib.sha256(b).hexdigest(),'count':n,'first':next(iter(new)),'last':next(reversed(new))});print(i,n,next(reversed(new)),flush=True)
(R/'packeat-list-files.json').write_text(json.dumps(allfiles,indent=2));(R/'packeat-list-receipt.json').write_text(json.dumps(receipts,indent=2))
