#!/usr/bin/env python3
'''Fetch selected authoritative source records; no API secrets stored.''' 
import argparse, datetime, hashlib, json, os, pathlib, time, urllib.parse, urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[1]
RAW=ROOT/'data/raw'
PUB='https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/'
USDA='https://api.nal.usda.gov/fdc/v1/'
COMPOUNDS={'water':('water','962'), 'glucose':('D-glucose','5793'), 'fructose':('D-fructose','5984'),'sucrose':('sucrose','5988'),'malic':('L-malic acid','222656'),'citric':('citric acid','311'),'ascorbic':('L-ascorbic acid','54670067'),'oxalic':('oxalic acid','971'),'ethylene':('ethylene','6325'),'limonene':('D-limonene','440917'),'isoamyl-acetate':('isoamyl acetate','31276'),'ethyl-butanoate':('ethyl butanoate','7762')}
FOODS={'apple':"Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)",'banana':'Bananas, ripe and slightly ripe, raw','banana-overripe':'Bananas, overripe, raw','orange':'Oranges, raw, all commercial varieties'}
EXACT={'apple':171688,'banana':1105314,'banana-overripe':1105073,'orange':169097}
def get(url,path,*,params=None,save=True):
    p=RAW/path; p.parent.mkdir(parents=True,exist_ok=True)
    if p.exists(): data=p.read_bytes()
    else:
        req=urllib.request.Request(url+('?' + urllib.parse.urlencode(params) if params else ''),headers={'User-Agent':'EAI-Fruitscan research/0.1 (public scientific data)'})
        with urllib.request.urlopen(req,timeout=35) as res:
            data=res.read(16_000_000)
            if res.status!=200: raise ValueError(f'HTTP {res.status}')
        if save:p.write_bytes(data)
        time.sleep(.28)
    val=json.loads(data)
    return val, {'path':str(p.relative_to(ROOT)), 'url':url, 'parameters':{k:v for k,v in (params or {}).items() if k!='api_key'},'sha256':hashlib.sha256(data).hexdigest(), 'bytes':len(data), 'acquiredAt':datetime.datetime.fromtimestamp(p.stat().st_mtime,datetime.timezone.utc).isoformat()}
def main():
    manifest=[]; errors=[]
    for key,(name,cid) in COMPOUNDS.items():
        for suffix,operation,query in [('properties','property/Title,MolecularFormula,MolecularWeight,InChIKey/JSON',None),('3d','record/JSON',{'record_type':'3d'})]:
            try:
                val,m=get(PUB+'cid/'+cid+'/'+operation,f'pubchem/{key}-{suffix}.json',params=query); manifest.append({'key':key,'type':'pubchem-'+suffix,**m}); print('PubChem',key,suffix,'OK',flush=True)
            except Exception as e: errors.append({'key':key,'type':'pubchem-'+suffix,'error':str(e)});print('PubChem',key,suffix,str(e),flush=True)
    for key,name in FOODS.items():
        try:
            cid=EXACT.get(key)
            if not cid:
                sr,m=get(USDA+'foods/search',f'usda/{key}-search.json',params={'api_key':os.environ.get('FDC_API_KEY','DEMO_KEY'),'query':name,'dataType':'SR Legacy','pageSize':'15'}); manifest.append({'key':key,'type':'usda-search',**m}); matches=[f for f in sr.get('foods',[]) if f['description'].casefold()==name.casefold()]; print(key,[(x['fdcId'],x['description']) for x in sr.get('foods',[])[:6]],flush=True)
                if len(matches)!=1: raise ValueError('exact matching food not unique')
                cid=matches[0]['fdcId']
            val,m=get(USDA+'food/'+str(cid),f'usda/{key}.json',params={'api_key':os.environ.get('FDC_API_KEY','DEMO_KEY')}); assert val['description'].casefold()==name.casefold(); manifest.append({'key':key,'type':'usda-record',**m}); print('USDA',key,cid,'OK',flush=True)
        except Exception as e: errors.append({'key':key,'type':'usda-record','error':str(e)});print('USDA',key,str(e),flush=True)
    (ROOT/'data/acquisition.json').write_text(json.dumps({'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'records':manifest,'errors':errors},indent=2)+'\n')
if __name__=='__main__':main()
