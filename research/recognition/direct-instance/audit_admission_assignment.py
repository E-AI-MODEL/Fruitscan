"""Read-only retrospective replay of admission assignments in the owner evidence ZIP.

Does not train, select a new threshold, open photos or recompute missing truth masks.
"""
import collections
import hashlib
import json
import pathlib
import sys
import zipfile

from scoring import assignments


def audit(archive):
 out={}
 with zipfile.ZipFile(archive) as z:
  for phase in ('first','continued'):
   data=z.read(phase+'/results.json');rows=json.loads(data)
   threshold=json.loads(z.read(phase+'/threshold-lock.json'))['selected']
   counts=collections.defaultdict(collections.Counter)
   for e in rows:
    ps,gt=e['predictions'],e['truth']
    raw,admitted,accepted=assignments(ps,gt,threshold['score'],threshold['whole'])
    old={j:i for j,i in raw.items() if j in accepted};c=counts[e['partition']]
    c['scenes']+=1;c['admitted']+=len(accepted);c['pair_changed_scenes']+=int(old!=admitted)
    for name,m in [('old',old),('new',admitted)]:
     cor=sum(ps[j]['kind']==gt[i]['kind'] for j,i in m.items());wrong=len(m)-cor;unk=len(accepted)-len(m)
     c[name+'_correct']+=cor;c[name+'_wrong']+=wrong;c[name+'_unknown']+=unk
     if name=='old':
      assert (cor,wrong,unk,len(accepted))==tuple(e['scores'].get(k,0) for k in ('correct','wrong','unknown_admitted','admitted'))
    c['correct_pair_changed_scenes']+=int({j:i for j,i in old.items() if ps[j]['kind']==gt[i]['kind']}!={j:i for j,i in admitted.items() if ps[j]['kind']==gt[i]['kind']})
   out[phase]={'result_sha256':hashlib.sha256(data).hexdigest(),'threshold':{k:threshold[k] for k in ('score','whole')},'cohorts':{k:dict(v) for k,v in counts.items()}}
 return out


if __name__=='__main__':
 print(json.dumps(audit(pathlib.Path(sys.argv[1])),indent=2))
