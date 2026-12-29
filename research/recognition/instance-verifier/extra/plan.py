import json,pathlib,collections,hashlib
R=pathlib.Path(__file__).parent;P=R.parent.parent
m=json.load(open(P/'metadata-subset.json'))['records'];index=json.load(open(P/'central-index.json'));used=set();authors=set()
for file in [P/'train-plan.json',P/'prospective'/'plan.json',P.parent/'instance-study'/'plan.json',R.parent/'plan.json']:
 for row in json.load(open(file)):used.add(row['id']);authors.add(row['metadata']['AuthorProfileURL'])
group=collections.defaultdict(list)
for arc in index:
 for a in arc['entries']:
  if a['id'] in m:group[a['id']].append(a)
target=['apple','banana','orange','carrot'];plan=[]
order=sorted(group,key=lambda x:hashlib.sha256(('EAI-verifier-extra-train-v1:'+x).encode()).hexdigest())
for label in ['carrot','apple','banana','orange','other']:
 for id in order:
  if id in used or m[id]['AuthorProfileURL'] in authors:continue
  rows=group[id];k={a['label'] for a in rows}
  if (label not in k if label!='other' else bool(k&set(target))) or len(rows)>12:continue
  form='multi' if len([a for a in rows if a['label'] in target])>1 else 'single'
  n=sum(x['selected_label']==label for x in plan)
  if n>=16:break
  split='validation' if n%4==0 else 'train'
  plan.append(dict(id=id,form=form,selected_label=label,metadata=m[id],masks=rows,split=split));used.add(id);authors.add(m[id]['AuthorProfileURL'])
(R/'train-plan.json').write_text(json.dumps(plan,indent=2));print(collections.Counter((r['selected_label'],r['split']) for r in plan),len(plan))
