import os
"""Sparse independent single-specimen points in the source phone photos.
Coordinates selected by visual review before running model inference."""
import json,pathlib
from PIL import Image,ImageOps
R=pathlib.Path(os.environ.get('EAI_IDENTITY_DIR','/tmp/eai-identity-vnext'));rs=json.load(open(R/'phone-receipt.json'))
# Contact-sheet pixel coordinates. We choose unmistakable visible object centres;
# one point per visible specimen, not full coverage or box accuracy.
points={
 1:[(403,48,'apple'),(440,138,'apple')],
 2:[(693,109,'banana'),(658,100,'banana'),(712,143,'banana'),(736,80,'banana')],
 3:[(941,44,'banana'),(1008,76,'banana'),(959,103,'banana'),(986,35,'banana')],
 4:[(1204,37,'orange'),(1283,25,'orange'),(1321,87,'orange'),(1256,127,'orange')],
 5:[(107,244,'orange'),(188,267,'orange'),(76,333,'orange'),(178,352,'orange')],
 6:[(381,249,'pear'),(441,258,'pear'),(419,311,'pear'),(456,354,'pear')],
 7:[(667,265,'pear'),(729,251,'pear'),(681,313,'pear'),(743,354,'pear')],
 8:[(904,274,'lemon'),(967,255,'lemon'),(1034,287,'lemon'),(992,336,'lemon')],
 9:[(1214,251,'lemon'),(1278,259,'lemon'),(1304,292,'lemon'),(1217,343,'lemon')],
 10:[(109,444,'avocado'),(174,506,'avocado'),(126,531,'avocado'),(177,570,'avocado')],
 11:[(383,509,'carrot'),(410,538,'carrot'),(443,557,'carrot')],
 12:[(657,516,'carrot'),(705,518,'carrot'),(735,523,'carrot')],
 13:[(950,474,'longpepper'),(1004,475,'longpepper'),(937,559,'longpepper'),(1009,559,'longpepper')],
 15:[(141,686,'pumpkin'),(169,736,'pumpkin'),(106,774,'pumpkin')],
 17:[(691,650,'zucchini'),(702,693,'zucchini'),(688,719,'zucchini'),(704,785,'zucchini')],
 18:[(982,653,'zucchini'),(1000,689,'zucchini'),(961,730,'zucchini'),(997,773,'zucchini')],
 19:[(1218,654,'cucumber'),(1281,685,'cucumber'),(1243,733,'cucumber'),(1299,766,'cucumber')],
 20:[(99,885,'cucumber'),(165,884,'cucumber'),(112,937,'cucumber'),(167,977,'cucumber')],
 21:[(420,869,'tomato'),(399,925,'tomato'),(444,948,'tomato'),(410,982,'tomato')],
 23:[(931,888,'potato'),(990,907,'potato'),(957,965,'potato'),(1025,982,'potato')],
 24:[(1223,886,'potato'),(1263,932,'potato'),(1289,975,'potato')],
 25:[(113,1092,'pear'),(167,1077,'pear'),(109,1186,'apple'),(161,1172,'apple'),(192,1142,'zucchini')],
 26:[(372,1080,'watermelon'),(444,1083,'lemon'),(461,1107,'lemon'),(388,1158,'apple'),(439,1167,'apple'),(413,1200,'apple')],
 27:[(668,1089,'banana'),(727,1097,'banana'),(672,1167,'pear'),(731,1191,'pear')]
}
excluded={0:'tiny fallen fruit; no robust individual point',14:'composite/collage not single scene',16:'ambiguous squash/zucchini appearance despite pumpkin filename',22:'small dried plant fruit difficult to resolve',28:'ambiguous specimens in mixed source photo'}
anno=[]
for i,x in enumerate(rs):
 im=ImageOps.exif_transpose(Image.open(R/'phone'/x['file']));W,H=im.size;im.thumbnail((270,172));x0=(i%5)*280+(280-im.width)//2;y0=(i//5)*210
 pts=[]
 for j,(xx,yy,label) in enumerate(points.get(i,[])):
  u=(xx-x0)/im.width;v=(yy-y0)/im.height;assert 0<u<1 and 0<v<1
  pts.append({'id':j,'u':round(u,5),'v':round(v,5),'label':label})
 anno.append({'file':x['file'],'group':x['group'],'source_blob':x['blob'],'sha256':x['sha256'],'width':W,'height':H,'points':pts,'excluded':excluded.get(i)})
(R/'phone-annotations.json').write_text(json.dumps(anno,indent=2));print('frozen sparse points',sum(len(a['points']) for a in anno),'included scenes',sum(bool(a['points']) for a in anno))
