import json,pathlib
r=pathlib.Path('.');parts=sorted(r.glob('validated-part-*.json'));assert len(parts)==4
rows=[x for p in parts for x in json.load(open(p))];assert len({x['image_id'] for x in rows})==len(rows)==155
(r/'validated.json').write_text(json.dumps(rows,indent=2));print('Reassembled',len(rows),'validated image records')
