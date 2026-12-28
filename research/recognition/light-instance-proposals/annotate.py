"""Sparse point annotations for distinct observed objects, before any new-frame inference."""
import json,pathlib,hashlib,collections
from PIL import Image,ImageOps
R=pathlib.Path('/tmp/eai-light-proposals')
# Coordinates are within source image (fractions). Non-exhaustive by design. Unmarked objects unknown.
marks={
'apple_162.JPG':{'apple':[(.08,.32),(.26,.39),(.45,.58),(.70,.76)]},
'banana_2.jpg':{'banana':[(.30,.66),(.43,.58),(.57,.53),(.67,.28)]},
'orange_2.jpg':{'orange':[(.28,.08),(.51,.09),(.85,.08),(.14,.20),(.35,.25),(.52,.22),(.72,.23),(.90,.23),(.18,.40),(.79,.40),(.12,.59),(.39,.62),(.59,.52),(.82,.59),(.63,.68),(.34,.79),(.52,.82),(.77,.81),(.31,.96),(.81,.95)]},
'pear_47.JPG':{'pear':[(.73,.32),(.30,.58),(.34,.83)]},
'lemon_5.jpg':{'lemon':[(.37,.11),(.25,.22),(.54,.22),(.83,.22),(.36,.31),(.68,.30),(.21,.41),(.49,.39),(.84,.43),(.20,.56),(.40,.55),(.65,.55),(.81,.62),(.33,.73),(.54,.70),(.73,.79),(.18,.82),(.51,.87),(.84,.85)]},
'carrot_13.jpg':{'carrot':[(.14,.11),(.29,.12),(.46,.13),(.67,.09),(.84,.18),(.17,.24),(.40,.22),(.53,.30),(.76,.33),(.16,.62),(.23,.75),(.34,.61),(.47,.67),(.60,.74),(.79,.68),(.68,.86),(.48,.89),(.30,.89)]},
'pepper_71.jpg':{'longpepper':[(.28,.19),(.46,.31),(.31,.44),(.59,.20),(.64,.62),(.44,.67),(.32,.85)]},
 'tomato_39.jpg':{'grape':[(.22,.47),(.39,.33),(.57,.23),(.61,.39),(.47,.53)]},
 'cucumber_3.jpg':{'cucumber':[(.49,.16),(.61,.24),(.26,.37),(.32,.65),(.53,.69),(.73,.52),(.79,.36),(.69,.85)]},
'apple_banana_lemon_1.jpg':{'banana':[(.23,.29),(.34,.30),(.45,.37),(.57,.56),(.68,.68),(.82,.67),(.91,.70)]},
'apple_orange_3.jpg':{'orange':[(.27,.14)],'apple':[(.61,.12),(.31,.42),(.63,.49),(.35,.82),(.66,.79),(.89,.82)]},
'apple_pear_pumpkin.jpg':{'pear':[(.51,.18),(.39,.34),(.18,.75),(.63,.72)],'apple':[(.21,.55),(.48,.54),(.75,.53),(.37,.69),(.72,.89)]},
'apple_pepper_grapefruit_1.jpg':{'bellpepper':[(.18,.52),(.39,.50),(.73,.54),(.53,.20)],'grapefruit':[(.38,.71)]},
'banana_orange.jpg':{'banana':[(.16,.41),(.24,.38),(.39,.39),(.51,.44),(.68,.41),(.80,.51),(.77,.72),(.68,.89)],'orange':[(.25,.78)]},
'banana_pepper_tomato_1.jpg':{'banana':[(.68,.56),(.79,.63),(.89,.60),(.95,.50)],'tomato':[(.09,.22),(.26,.21),(.13,.41),(.29,.39),(.50,.40),(.11,.70),(.33,.73),(.53,.85)]},
'cabbage_carrot_cucumber_onion_1.jpg':{'cabbage':[(.40,.17),(.61,.31),(.23,.38),(.50,.50),(.25,.57),(.38,.72),(.70,.72)]},
'cucumber_pear_tomato.jpg':{'tomato':[(.18,.40),(.37,.27),(.57,.30),(.72,.40),(.65,.50),(.42,.85),(.60,.92)]},
'garlic_lemon_nectarine_orange_tomato_1.jpg':{'lemon':[(.20,.27),(.50,.58)],'orange':[(.43,.17)],'garlic':[(.65,.21),(.73,.30)],'tomato':[(.76,.44),(.77,.63),(.25,.73),(.39,.85),(.72,.81),(.87,.75)]},
'orange_watermelon_cantaloupe_1.jpg':{'orange':[(.17,.41),(.36,.35),(.55,.38),(.77,.36),(.16,.55),(.34,.49),(.52,.57),(.69,.56),(.85,.49)],'watermelon':[(.72,.88)]},
'pear_plum_2.jpg':{'pear':[(.24,.19),(.61,.19)],'plum':[(.33,.43),(.52,.40),(.75,.42),(.37,.67),(.70,.67)]},
'pepper_zucchini.jpg':{'zucchini':[(.58,.18),(.45,.37),(.42,.49),(.65,.56),(.57,.67),(.49,.78),(.48,.90)]}
}
rr=json.load(open(R/'phone-receipt.json'))+json.load(open(R/'phone-mixed-receipt.json'));out=[]
for r in rr:
 if r['status']!='ok':continue
 p=R/'phone'/r['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==r['sha256'];im=ImageOps.exif_transpose(Image.open(p));pts=[]
 for l,cs in marks[r['file']].items():
  for i,(u,v) in enumerate(cs):pts.append({'id':f'{l}-{i}', 'label':l,'u':u,'v':v})
 out.append({'file':r['file'],'group':r['group'],'source_blob':r['blob'],'sha256':r['sha256'],'width':im.width,'height':im.height,'points':pts})
(R/'phone-annotations.json').write_text(json.dumps(out,indent=2));print('independent selected images',len(out),'points',collections.Counter(t['label'] for a in out for t in a['points']))
