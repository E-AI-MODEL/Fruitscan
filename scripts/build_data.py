#!/usr/bin/env python3
import hashlib,json,math,pathlib,collections,zipfile
R=pathlib.Path(__file__).resolve().parents[1]; raw=R/'data/raw'
if not raw.exists():
    with zipfile.ZipFile(R/'data/raw-source-records.zip') as archive:
        for member in archive.namelist():
            path=pathlib.PurePosixPath(member)
            if not path.parts or path.parts[0]!='raw' or '..' in path.parts or path.is_absolute(): raise ValueError('invalid raw archive path')
            dest=R/'data'/path; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(archive.read(member))
load=lambda p: json.loads(p.read_bytes())
labels={'water':'Water','glucose':'Glucose','fructose':'Fructose','sucrose':'Sacharose','malic':'Appelzuur','citric':'Citroenzuur','ascorbic':'Vitamine C','oxalic':'Oxaalzuur','ethylene':'Ethyleen','limonene':'Limoneen','isoamyl-acetate':'Isoamylacetaat','ethyl-butanoate':'Ethylbutanoaat','glycerol':'Glycerol','sorbitol':'Sorbitol','lactose':'Lactose','caffeine':'Cafeïne','vanillin':'Vanilline'}
FOODS={
'apple':{'label':'Appel','scientific':'Malus domestica','nutrientRecord':'apple','layers':['Schil','Vruchtvlees','Klokhuis','Pitten'],'chemistry':['water','fructose','glucose','sucrose','malic','citric','ascorbic','ethyl-butanoate','ethylene']},
'banana':{'label':'Banaan','scientific':'Musa spp.','nutrientRecord':'banana','layers':['Schil','Vruchtvlees','Vaatbundels'],'chemistry':['water','fructose','glucose','sucrose','malic','citric','ascorbic','oxalic','isoamyl-acetate','ethylene']},
'orange':{'label':'Sinaasappel','scientific':'Citrus sinensis','nutrientRecord':'orange','layers':['Schil','Witte laag','Partjes','Sapblaasjes'],'chemistry':['water','fructose','glucose','sucrose','citric','ascorbic','limonene','ethyl-butanoate']},
'pear':{'label':'Peer','scientific':'Pyrus communis','nutrientRecord':'pear','layers':['Schil','Vruchtvlees','Klokhuis','Pitten'],'chemistry':['water','fructose','glucose','sucrose','ascorbic']},
'lemon':{'label':'Citroen','scientific':'Citrus limon','nutrientRecord':'lemon','layers':['Schil','Witte laag','Partjes','Sapblaasjes'],'chemistry':['water','fructose','glucose','sucrose','ascorbic']},
'avocado':{'label':'Avocado','scientific':'Persea americana','nutrientRecord':'avocado','layers':['Schil','Vruchtvlees','Pit'],'chemistry':['water','fructose','glucose','sucrose','ascorbic']},
'carrot':{'label':'Wortel','scientific':'Daucus carota','nutrientRecord':'carrot','layers':['Buitenkant'],'referenceKind':'exterior','chemistry':['water','fructose','glucose','sucrose','ascorbic']},
'pumpkin':{'label':'Pompoen','scientific':'Cucurbita spp.','nutrientRecord':'pumpkin','layers':['Buitenkant'],'referenceKind':'exterior','chemistry':['water','fructose','glucose','sucrose','ascorbic']},
'longpepper':{'label':'Paprika / peper','scientific':'Capsicum spp.','nutrientRecord':'longpepper','layers':['Buitenkant'],'referenceKind':'exterior','nutrientQualifier':'Zoete rode paprika, USDA-referentie; soort niet uit beeld vastgesteld.','chemistry':['water','fructose','glucose','sucrose','ascorbic']}}
NUTRIENTS={'water':'Water','glucose':'Glucose','fructose':'Fructose','sucrose':'Sucrose','ascorbic':'Vitamin C, total ascorbic acid'}
def run():
    a=load(R/'data/acquisition.json'); assert not a['errors'], a['errors']
    for r in a['records']: assert hashlib.sha256((R/r['path']).read_bytes()).hexdigest()==r['sha256']
    compounds={}
    for key,label in labels.items():
        prop=load(raw/f'pubchem/{key}-properties.json')['PropertyTable']['Properties'][0]; p=load(raw/f'pubchem/{key}-3d.json')['PC_Compounds'][0]
        assert prop['CID']==p['id']['id']['cid']; co=p['coords'][0]; c=co['conformers'][0]; ids=co['aid']; atom_nums=dict(zip(p['atoms']['aid'],p['atoms']['element'])); assert len(ids)==len(c['x'])==len(c['y'])==len(c['z']) and len(set(ids))==len(ids)
        atoms=[{'id':i,'element':atom_nums[i],'x':x,'y':y,'z':z} for i,x,y,z in zip(ids,c['x'],c['y'],c['z'])]; assert all(math.isfinite(a[k]) for a in atoms for k in ('x','y','z'))
        bonds=[{'a':i,'b':j,'order':o} for i,j,o in zip(p.get('bonds',{}).get('aid1',[]),p.get('bonds',{}).get('aid2',[]),p.get('bonds',{}).get('order',[]))]; assert all(b['a'] in ids and b['b'] in ids for b in bonds)
        compounds[key]={'label':label,'title':prop['Title'],'cid':prop['CID'],'formula':prop['MolecularFormula'],'molecularWeight':float(prop['MolecularWeight']),'inchiKey':prop['InChIKey'],'atoms':atoms,'bonds':bonds,'coordinateUnit':'angstrom','structureKind':'computed-conformer','source':'pubchem','url':f'https://pubchem.ncbi.nlm.nih.gov/compound/{prop["CID"]}'}
    records={}
    for key in ('apple','banana','banana-overripe','orange','pear','lemon','avocado','carrot','pumpkin','longpepper'):
        d=load(raw/f'usda/{key}.json'); nutrients=[]
        for n in d.get('foodNutrients',[]):
            v=n.get('nutrient',{}); amt=n.get('amount')
            if amt is not None and v.get('id') and v.get('name') and v.get('unitName'): nutrients.append({'id':v['id'],'name':v['name'],'amount':amt,'unit':v['unitName'],'dataPoints':n.get('dataPoints'),'min':n.get('min'),'max':n.get('max')})
        records[key]={'fdcId':d['fdcId'],'description':d['description'],'dataType':d['dataType'],'basis':'100 g edible portion','source':'usda-fdc','url':f'https://fdc.nal.usda.gov/food-details/{d["fdcId"]}/nutrients','nutrients':nutrients}
    for key,f in FOODS.items():
        nc={n['name']:n for n in records[f['nutrientRecord']]['nutrients']}; refs=[]
        for chem in f.pop('chemistry'):
            n=nc.get(NUTRIENTS.get(chem,''));
            if key in ('pear','lemon','avocado','carrot','pumpkin','longpepper') and not n:continue
            refs.append({'compound':chem,'presenceBasis':'nutrient-reference' if n else 'qualitative-literature','referenceAmount':{'amount':n['amount'],'unit':n['unit'],'basis':'100 g edible portion','nutrientId':n['id']} if n else None,'source':'usda-fdc' if n else 'usda-storage','note':'typical presence; not measured in scanned specimen'})
        f['compounds']=refs
    meta=[]
    for p in sorted((R/'data/datasets/fruits-360-meta/Meta').glob('*/info.txt')):
        attrs={k:v if v!='?' else None for k,v in (line.split('=',1) for line in p.read_text().splitlines() if '=' in line)}
        meta.append({'sample':p.parent.name,'attributes':attrs})
    bundle={'schemaVersion':1,'fruits':FOODS,'compounds':compounds,'nutrientRecords':records,'sampleAnnotations':{'source':'fruits360-meta','count':len(meta),'dataset':'datasets/fruits-360-meta/annotations.json'}}
    (R/'data/datasets/fruits-360-meta/annotations.json').write_text(json.dumps({'source':'fruits360-meta','license':'CC BY-SA 4.0','attribution':'Mihai Oltean, Fruits-360 dataset, 2017–','revision':'33adb90fa9c738b90c468eac03f3639ffe9bea3a','note':'Ordinal source labels; missing values remain unknown; not calibrated for camera prediction','samples':meta},ensure_ascii=False,indent=2)+'\n'); out=R/'data/fruit-knowledge.json'; out.write_text(json.dumps(bundle,ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(FOODS),'fruit kinds;',len(compounds),'molecules;',sum(len(x['atoms']) for x in compounds.values()),'atoms;',sum(len(x['bonds']) for x in compounds.values()),'bonds;',sum(len(x['nutrients']) for x in records.values()),'nutrient values;',len(meta),'annotations')
if __name__=='__main__':run()
