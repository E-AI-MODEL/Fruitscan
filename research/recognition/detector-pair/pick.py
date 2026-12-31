# Fruit on its own (nobody in the photo) and look-alikes. From published boxes and photographers only, before any detector ran on them.
import csv,json,hashlib,collections,subprocess,sys
W='/tmp/claude-0/s/040202525778/scratchpad/';h=lambda s:hashlib.sha256(('EAI-solo-20261231:'+s).encode()).hexdigest()
nm={n:k for k,n in csv.reader(open(W+'oi/class-descriptions-boxable.csv'))};F={nm[n]:n for n in('Apple','Banana','Orange','Carrot')}
X={nm[n]:n for n in('Lemon','Tomato','Peach','Pear','Pomegranate','Grapefruit','Mango','Pumpkin','Common fig','Bell pepper','Potato','Cantaloupe','Squash (Plant)','Zucchini','Cucumber') if n in nm};R={nm[n]:n for n in('Tennis ball','Ball','Egg (Food)','Egg','Flower','Rose','Bread','Lantern','Candle','Christmas tree','Lipstick','Mug','Bowl','Toy') if n in nm}
P={nm[n]:n for n in('Person','Man','Woman','Boy','Girl','Human face','Human hand','Human head','Human arm','Human body')};K={**F,**X,**R,**P}
oldid={r['id'] for r in json.load(open(W+'mh/set.json'))}|{r['id'] for r in json.load(open(W+'ct/train.json')) if r['split']=='fit'}|{r['id'] for r in json.load(open(W+'ct/hands.json'))}
part=sys.argv[1];box=collections.defaultdict(list);p=subprocess.Popen(['grep','-F','-f','-',W+'oi/'+{'train':'train-bbox.csv','validation':'validation-annotations-bbox.csv','test':'test-annotations-bbox.csv'}[part]],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,env={'LC_ALL':'C','PATH':'/usr/bin:/bin'})
import threading;threading.Thread(target=lambda:(p.stdin.write('\n'.join(','+k+',' for k in K)),p.stdin.close())).start()
for l in p.stdout:
    v=l.split(',');box[v[0]].append((K.get(v[2]),float(v[4]),float(v[6]),float(v[5]),float(v[7]),int(v[8]),int(v[9]),int(v[10]),int(v[11])))
solo=[];look=[];plain=[]
for i,b in box.items():
    n={x[0] for x in b}
    if i in oldid or n&set(P.values()):continue
    t=[x for x in b if x[0] in F.values() and not x[8]]
    if t:
        a=[(x[3]-x[1])*(x[4]-x[2]) for x in t if not x[7]]
        if a and max(a)>=.03 and len(t)<=8:solo.append((i,b))
    elif not n&set(F.values()):
        if n&set(X.values()):look.append((i,b))
        else:plain.append((i,b))
json.dump(dict(solo=solo,look=look,plain=sorted(plain,key=lambda r:h(r[0]))[:3000]),open(W+f'so/{part}.json','w'));print(part,len(solo),len(look),len(plain))
