# Everything with an outline mask whose author is in no evaluation set, plus hands and faces to lay over it.
import csv,json,hashlib,random,subprocess,collections
W='/tmp/claude-0/s/040202525778/scratchpad/';O=W+'oi/';F={'/m/09qck':'banana','/m/014j1m':'apple','/m/0cyhj_':'orange','/m/0fj52s':'carrot'}
C=json.load(open('cand.json'));no={r['author'] for r in C if r['split']=='test'}|{r['author'] for r in json.load(open(W+'mh/set.json'))}
rows=[(p,r[0],r[1],F[r[2]],*map(float,r[4:8])) for p in('train','validation','test') for r in csv.reader(open(f'seg-{p}.csv'))];ids={r[2] for r in rows};meta={}
names={n:k for k,n in csv.reader(open(O+'class-descriptions-boxable.csv'))};hand=collections.defaultdict(list)
p=subprocess.Popen(['grep','-E',names['Human hand']+'|'+names['Human face'],O+'validation-annotations-bbox.csv'],stdout=subprocess.PIPE,text=True)
for l in p.stdout:
    v=l.split(',');b=list(map(float,v[4:8]))
    if v[10]=='0' and v[11]=='0' and b[1]-b[0]>.12 and b[3]-b[2]>.12:hand[v[0]].append(['hand' if v[2]==names['Human hand'] else 'face',b])
random.seed(3);H=sorted(i for i in hand if any(k=='hand' for k,_ in hand[i]));random.shuffle(H);H=set(H[:900])
for f in('train-images.csv','validation-images.csv','test-images.csv'):
    for r in csv.reader(open(O+f)):
        if (r[0] in ids or r[0] in H) and 'licenses/by/2.0' in r[4]:meta[r[0]]=r[5]
def val(a):return int(hashlib.sha256(('contour-val|'+a).encode()).hexdigest(),16)%4==0
out=[dict(part=p,mask=m,id=i,kind=k,box=b,split='val' if val(meta[i]) else 'fit',author=meta[i]) for p,m,i,k,*b in rows if i in meta and meta[i] not in no and b[1]-b[0]>.05 and b[3]-b[2]>.05]
# a pile with hundreds of outlines from one photo does not outweigh the rest
n=collections.Counter();keep=[]
random.shuffle(out)
for r in out:
    n[r['id']]+=1
    if n[r['id']]<=6:keep.append(r)
print(collections.Counter((r['split'],r['kind']) for r in keep),len({r['id'] for r in keep}))
json.dump(keep,open('train.json','w'));h=[dict(id=i,boxes=hand[i]) for i in H if i in meta and meta[i] not in no and not val(meta[i])];json.dump(h,open('hands.json','w'));print('hand photos',len(h))
