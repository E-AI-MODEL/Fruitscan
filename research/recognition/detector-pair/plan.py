import csv,json,hashlib,collections
W='/tmp/claude-0/s/040202525778/scratchpad/';h=lambda s:hashlib.sha256(('EAI-solo-20261231:'+s).encode()).hexdigest();rows=[]
old={r['author'] for r in json.load(open(W+'mh/set.json'))}|{r['author'] for r in json.load(open(W+'ct/train.json')) if r['split']=='fit'};LIM=dict(solo=900,look=420,plain=260)
all_={k:[] for k in LIM}
for part in('train','validation','test'):
    d=json.load(open(W+f'so/{part}.json'));need={i:(k,b) for k in d for i,b in d[k]}
    for r in csv.reader(open(W+f'oi/{part}-images.csv')):
        if r[0] in need and r[4].startswith('https://creativecommons.org/licenses/by/2.0') and r[5] not in old and (len(r)<12 or r[11] in('','0.0')):
            k,b=need[r[0]];all_[k].append(dict(id=r[0],part=part,kind=k,author=r[5],by=r[6],title=r[7],landing=r[3],license=r[4],boxes=b))
for k,v in all_.items():rows+=sorted(v,key=lambda r:h(r['id']))[:LIM[k]]
for r in rows:r['split']='dev' if int(h(r['author'])[:8],16)%2 else 'hold'
json.dump(rows,open(W+'so/set.json','w'));print(collections.Counter((r['split'],r['kind']) for r in rows),len({r['author'] for r in rows}));print(collections.Counter((r['split'],b[0]) for r in rows if r['kind']=='solo' for b in r['boxes'] if b[0] in('Apple','Banana','Orange','Carrot') and not b[7]))
