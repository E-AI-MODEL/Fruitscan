# Separate fruit with a hand-made outline mask, with a person's hand, arm or face against it. CC BY 2.0 photos, CC BY 4.0 masks.
import csv,hashlib,json,random,collections,sys
W='/tmp/claude-0/s/040202525778/scratchpad/oi/';F={'/m/09qck':'banana','/m/014j1m':'apple','/m/0cyhj_':'orange','/m/0fj52s':'carrot'}
names={n:k for k,n in csv.reader(open(W+'class-descriptions-boxable.csv'))};BODY={names[n]:n for n in('Human hand','Human arm','Human face','Person','Man','Woman','Boy','Girl')}
rows=[]
for part in('train','validation','test'):
    for r in csv.reader(open(f'seg-{part}.csv')):rows.append((part,r[0],r[1],F[r[2]],r[3],*map(float,(r[4],r[5],r[6],r[7]))))
ids={r[2] for r in rows};print(len(rows),'masks',len(ids),'photos')
body=collections.defaultdict(list);group=collections.defaultdict(list)
import subprocess
open('ids.txt','w').write('\n'.join(ids))
for f in('train-bbox.csv','validation-annotations-bbox.csv','test-annotations-bbox.csv'):
    p=subprocess.Popen(['grep','-E','|'.join([*BODY,*F]),W+f],stdout=subprocess.PIPE,text=True,env={'LC_ALL':'C','PATH':'/usr/bin:/bin'})
    for l in p.stdout:
        v=l.split(',')
        if v[0] not in ids:continue
        b=tuple(map(float,v[4:8]))
        if v[2] in BODY:body[v[0]].append((BODY[v[2]],b))
        elif v[10]=='1' or v[11]=='1':group[v[0]].append((F[v[2]],b))
meta={}
for f in('train-images.csv','validation-images.csv','test-images.csv'):
    for r in csv.reader(open(W+f)):
        if r[0] in ids and 'licenses/by/2.0' in r[4]:meta[r[0]]=dict(license=r[4],author=r[5],name=r[6],title=r[7],landing=r[3])
def iou(a,b):
    w=min(a[1],b[1])-max(a[0],b[0]);h=min(a[3],b[3])-max(a[2],b[2])
    if w<=0 or h<=0:return 0
    return w*h/((a[1]-a[0])*(a[3]-a[2])+(b[1]-b[0])*(b[3]-b[2])-w*h)
def touch(kind,b,f):
    w=min(b[1],f[1])-max(b[0],f[0]);h=min(b[3],f[3])-max(b[2],f[2]);return w>0 and h>0 and (kind.startswith('Human') or w*h>.5*(f[1]-f[0])*(f[3]-f[2]))
out=[]
for part,mask,i,kind,box,x0,x1,y0,y1 in rows:
    b=(x0,x1,y0,y1)
    if i not in meta or (x1-x0)<.1 or (y1-y0)<.1 or any(iou(b,g)>.7 for k,g in group[i]):continue
    t=sorted({k for k,q in body[i] if touch(k,q,b)})
    if not t and (kind!='banana' and int(i[:6],16)%4):continue
    out.append(dict(part=part,mask=mask,id=i,kind=kind,box=b,near=t,**meta[i]))
print(collections.Counter(r['kind'] for r in out),len({r['id'] for r in out}))
# one author is on one side only
for r in out:r['split']='test' if int(hashlib.sha256(('contour|'+r['author']).encode()).hexdigest(),16)%2 else 'dev'
random.Random(5).shuffle(out);json.dump(out,open('cand.json','w'));print(collections.Counter((r['split'],r['kind']) for r in out))
