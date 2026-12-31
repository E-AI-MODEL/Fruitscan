import json,zlib,struct,urllib.request,io,concurrent.futures as cf,os
C=json.load(open('cand.json'));B='https://storage.googleapis.com/openimages/v5/'
def rng(u,a,b):
    for k in range(4):
        try:return urllib.request.urlopen(urllib.request.Request(u,headers={'Range':f'bytes={a}-{b}'}),timeout=60).read()
        except Exception as e:err=e
    raise err
def directory(u):
    n=int(urllib.request.urlopen(urllib.request.Request(u,method='HEAD'),timeout=60).headers['Content-Length']);t=rng(u,n-65600,n-1);k=t.rfind(b'PK\5\6');size,off=struct.unpack('<II',t[k+12:k+20])
    if off==0xffffffff or size==0xffffffff:
        j=t.rfind(b'PK\6\6');size,off=struct.unpack('<QQ',t[j+40:j+56])
    d=rng(u,off,off+size-1);p=0;D={}
    while d[p:p+4]==b'PK\1\2':
        cs,us,nl,el,cl=struct.unpack('<IIHHH',d[p+20:p+34]);o,=struct.unpack('<I',d[p+42:p+46]);D[d[p+46:p+46+nl].decode()]=(o,cs,struct.unpack('<H',d[p+10:p+12])[0]);p+=46+nl+el+cl
    return D
need={}
for r in C:need.setdefault((r['part'],r['id'][0]),[]).append(r)
def one(key):
    part,z=key;u=f'{B}{part}-masks/{part}-masks-{z}.zip';todo=[r for r in need[key] if not os.path.exists('mask/'+r['mask'])]
    if not todo:return 0
    D=directory(u);n=0
    for r in todo:
        if r['mask'] not in D:continue
        o,cs,m=D[r['mask']];b=rng(u,o,o+30+400+cs);nl,el=struct.unpack('<HH',b[26:30]);q=b[30+nl+el:30+nl+el+cs];open('mask/'+r['mask'],'wb').write(zlib.decompress(q,-15) if m==8 else q);n+=1
    return n
def img(r):
    f=f"img/{r['id']}.jpg"
    if os.path.exists(f):return 0
    try:open(f,'wb').write(urllib.request.urlopen(f"https://open-images-dataset.s3.amazonaws.com/{r['part']}/{r['id']}.jpg",timeout=60).read());return 1
    except Exception as e:print(r['id'],e);return 0
with cf.ThreadPoolExecutor(16) as e:print(sum(e.map(one,need)),'masks',sum(e.map(img,{r['id']:r for r in C}.values())),'photos')
