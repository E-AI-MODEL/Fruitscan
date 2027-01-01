import json,pathlib,statistics,collections
r=pathlib.Path(__file__).parent
plan=json.load(open(r/'plan.json'));by={x['id']:x for x in plan}
def summarize(file):
 rows=json.load(open(r/file))
 paired={i:{x['version']:x for x in rows if x['id']==i} for i in by}
 pairs={i:x for i,x in paired.items() if set(x)=={'old','new'} and all(y.get('ready') for y in x.values())}
 def mean(xs):return statistics.mean(xs) if xs else None
 def agg(ids):
  out={}
  for v in ['old','new']:
   items=[pairs[i][v] for i in ids]
   out[v]={'n':len(items),'correct_mean':mean([x['correct'] for x in items if x.get('correct') is not None]),'wrong_mean':mean([x['wrong'] for x in items if x.get('wrong') is not None]),'wrong_images':sum(x.get('wrong',0)>0 for x in items),'unmatched_mean':mean([x['unmatched'] for x in items if x.get('unmatched') is not None]),'condition_mean':mean([x['condition'] for x in items if x.get('condition') is not None]),'hand_time_mean':mean([x['hands'] for x in items if x.get('hands') is not None]),'first_mean_ms_among_hits':mean([x['first'] for x in items if x.get('first') is not None]),'first_n':sum(x.get('first') is not None for x in items),'load_mean_ms':mean([x['load'] for x in items if x.get('load') is not None])}
  return out
 def simple(x):
  return {k:x.get(k) for k in ('ready','state','correct','wrong','unmatched','condition','hands','first','load','ids','duration','shownNames','requests','stopped','poseAllocations','error','errors') if k in x}
 ids=list(pairs)
 groups={'all':ids,'held':[i for i in ids if by[i]['held']],'target':[i for i in ids if by[i]['targets']],'negative':[i for i in ids if not by[i]['targets']]}
 out={'rows':len(rows),'expected_pairs':20 if file=='results.json' else 5,'complete_eligible_pairs':len(ids),'groups':{k:agg(v) for k,v in groups.items()},'by_label':{label:agg([i for i in ids if by[i]['label']==label]) for label in sorted({by[i]['label'] for i in ids})},'by_photographer':{a:agg([i for i in ids if by[i]['author']==a]) for a in sorted({by[i]['author'] for i in ids})},'cases':[{**{k:by[i][k] for k in ('id','title','label','author','license','scenario','held')},**{v:simple(x) for v,x in pp.items()}} for i,pp in paired.items() if pp]}
 z=out['groups']['held'];a,b=z['old'],z['new'];allg=out['groups']['all'];out['limited_gate_pass']=len(ids)==out['expected_pairs'] and b['correct_mean']>a['correct_mean'] and allg['new']['wrong_mean']<=allg['old']['wrong_mean'] and allg['new']['wrong_images']<=allg['old']['wrong_images']
 return out
x={}
for path in ('results.json','host-results.json'):
 if (r/path).exists():x[path]=summarize(path)
(r/'summary.json').write_text(json.dumps(x,indent=2)+'\n')
for k,v in x.items():
 print(k,v['rows'],v['complete_eligible_pairs'],'gate',v['limited_gate_pass'])
 print(json.dumps(v['groups'],indent=2))
