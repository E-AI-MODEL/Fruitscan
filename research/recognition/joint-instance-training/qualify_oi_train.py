"""Bounded range-only retrieval from official Open Images train archives.
No full dataset downloads. ImageID and label are encoded in official mask names.
Metadata taken from a fixed prefix of the official train image CSV; license required.
"""
import urllib.request,struct,json,pathlib,hashlib,collections,csv,io,concurrent.futures as cf,re,zlib
ROOT=pathlib.Path(__file__).parent
BASE='https://storage.googleapis.com/openimages/'
PREFIXES=('0','1','2','3')
import sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"instance-verifier"))
from official_labels import selected
L=selected(['apple','banana','orange','carrot','cucumber','lemon','pear','pumpkin'],bare=True)
def request_range(url,start,end=None,limit=60_000_000):
 if end is None:spec=f'bytes=-{start}'
 else:spec=f'bytes={start}-{end}'
 with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':spec}),timeout=60) as r:
  if r.status!=206:raise RuntimeError('range ignored: '+str(r.status))
  cr=r.headers.get('Content-Range','');m=re.fullmatch(r'bytes (\d+)-(\d+)/(\d+)',cr)
  if not m:raise RuntimeError('invalid range header '+cr)
  a,b,s=map(int,m.groups());n=b-a+1
  if n>limit or (end is not None and (a!=start or b!=end)):raise RuntimeError('range contract failure')
  data=r.read(n+1);assert len(data)==n
  return data,{'url':url,'range':cr,'bytes':n,'sha256':hashlib.sha256(data).hexdigest()}
def index(prefix):
 u=BASE+f'v5/train-masks/train-masks-{prefix}.zip'
 tail,t=request_range(u,65536);i=tail.rfind(b'PK\x05\x06')
 if i<0:raise RuntimeError('zip eocd missing')
 magic,disk,dd,n,N,size,offset,comment=struct.unpack('<4s4H2LH',tail[i:i+22])
 assert magic==b'PK\x05\x06' and disk==dd==0 and n==N and size<30_000_000
 b,receipt=request_range(u,offset,offset+size-1,30_000_000)
 pos=0;rows=[];j=0
 while pos<len(b) and b[pos:pos+4]==b'PK\x01\x02':
  j+=1
  fields=struct.unpack_from('<4s6H3L5H2L',b,pos)
  sig,vm,vn,flag,method,tm,dt,crc,comp,uncomp,nlen,xlen,clen,disk,internal,external,local=fields
  assert sig==b'PK\x01\x02'
  name=b[pos+46:pos+46+nlen].decode('utf-8');pos+=46+nlen+xlen+clen
  p=pathlib.PurePosixPath(name).name
  m=re.fullmatch(r'([0-9a-f]{16})_(m[0-9a-z_]+)_([0-9a-f]{8})\.png',p)
  if not m or m[2] not in L:continue
  rows.append(dict(name=name,id=m[1],label=L[m[2]],box_id=m[3],prefix=prefix,offset=local,compressed=comp,uncompressed=uncomp,method=method,flag=flag,crc=crc))
 print('directory entries',prefix,j,N,pos,len(b),flush=True);assert pos==len(b) and j%65536==N
 print('index',prefix,len(rows),collections.Counter(x['label'] for x in rows),flush=True)
 return {'prefix':prefix,'tail':t,'index':receipt,'entries':rows}
def main():
 with cf.ThreadPoolExecutor(4) as pool:
  result=list(pool.map(index,PREFIXES))
 (ROOT/'central-index.json').write_text(json.dumps(result,indent=2))
 ids={x['id'] for r in result for x in r['entries']};print('indexed candidate image IDs',len(ids),flush=True)
 # Bounded deterministic byte range, not a population-wide random sample.
 # One 60 MB metadata prefix; discard the partial last line.
 url=BASE+'2018_04/train/train-images-boxable-with-rotation.csv'
 b,receipt=request_range(url,0,59_999_999,60_000_000)
 lines=b[:b.rfind(b'\n')+1].decode('utf-8');meta={}
 for r in csv.DictReader(io.StringIO(lines)):
  if r['ImageID'] in ids and (r['License'] or '').startswith('https://creativecommons.org/licenses/by/2.0'):
   meta[r['ImageID']]={k:r[k] for k in ('OriginalLandingURL','License','Author','AuthorProfileURL','Rotation')}
 (ROOT/'metadata-subset.json').write_text(json.dumps({'range':receipt,'records':meta},indent=2))
 print('metadata matched',len(meta),flush=True)
 grouped=collections.defaultdict(list)
 for r in result:
  for x in r['entries']:
   if x['id'] in meta:grouped[x['id']].append(x)
 print('qualified classes',collections.Counter(x['label'] for r in grouped.values() for x in r), 'multi',sum(len(r)>1 for r in grouped.values()),flush=True)
 # Pre-select multi-instance 12 per target class, 6 singles, plus negatives; unique author.
 target=['apple','banana','orange','carrot'];used=set();authors=set();plan=[]
 ordered=sorted(grouped,key=lambda x:hashlib.sha256(('EAI-train-pixel-20261229:'+x).encode()).hexdigest())
 for label in target:
  for form,limit in [('multi',12),('single',6)]:
   k=0
   for id in ordered:
    if id in used or meta[id]['AuthorProfileURL'] in authors:continue
    a=grouped[id];targets=[r for r in a if r['label'] in target]
    if not any(r['label']==label for r in targets) or (len(targets)>1)!=(form=='multi') or len(a)>12:continue
    plan.append(dict(id=id,form=form,selected_label=label,metadata=meta[id],masks=a));used.add(id);authors.add(meta[id]['AuthorProfileURL']);k+=1
    if k==limit:break
 for id in ordered:
  if id in used or meta[id]['AuthorProfileURL'] in authors or any(r['label'] in target for r in grouped[id]):continue
  if sum(p['form']=='negative' for p in plan)>=16:break
  plan.append(dict(id=id,form='negative',selected_label='other',metadata=meta[id],masks=grouped[id]));used.add(id);authors.add(meta[id]['AuthorProfileURL'])
 (ROOT/'train-plan.json').write_text(json.dumps(plan,indent=2));print('plan',len(plan),collections.Counter((p['selected_label'],p['form']) for p in plan),flush=True)
if __name__=='__main__':main()
