import json,urllib.request,urllib.parse,io,hashlib,pathlib,concurrent.futures,random
from PIL import Image
R=pathlib.Path(__import__('os').environ.get('FRUITSCAN_RESEARCH_DIR','/tmp/3dscan-automatic'));root=R/'fruits360';root.mkdir(exist_ok=True);sha=(R/'fruit-pin').read_text();repo='fruits-360/fruits-360-100x100'
groups={'apple':['Apple Golden 1','Apple Red 1'],'banana':['Banana 1','Banana Red 1'],'orange':['Orange 1','Orange 2','Orange 3'],'lemon':['Lemon 1','Lemon Meyer 1'],'avocado':['Avocado 1','Avocado Black 1'],'pear':['Pear 1','Pear Red 1'],'carrot':['Carrot 1'],'longpepper':['Pepper 1','Pepper 2'],'negative':['Tomato Cherry Red 1','Potato Red 1','Cucumber 1']}
def get(group):
 c,kind=group;u=f'https://api.github.com/repos/{repo}/contents/Training/'+urllib.parse.quote(kind)+'?ref='+sha;rows=[]
 try:
  d=json.load(urllib.request.urlopen(u,timeout=15)); files=[x for x in d if x['name'].lower().endswith('.jpg')];inds=[round(i*(len(files)-1)/5) for i in range(6)]
  for i in inds:
   v=files[i];url=f'https://raw.githubusercontent.com/{repo}/{sha}/'+urllib.parse.quote(v['path']);b=urllib.request.urlopen(url,timeout=15).read();im=Image.open(io.BytesIO(b));im.verify();n=c+'-'+kind.replace(' ','-')+'-'+v['name'];(root/n).write_bytes(b);rows.append({'category':c,'instance':kind,'file':n,'url':url,'sha256':hashlib.sha256(b).hexdigest(),'git_blob':v['sha']})
 except Exception as e:rows.append({'category':c,'instance':kind,'error':str(e)})
 return rows
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as t:out=[x for rows in t.map(get,[(c,k) for c,g in groups.items() for k in g]) for x in rows]
(R/'fruits-manifest.json').write_text(json.dumps(out,indent=2));print('Fruits360',len([x for x in out if 'file'in x]),'ok',[(x['instance'],x.get('error')) for x in out if 'error'in x])
