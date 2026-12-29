import json,pathlib,collections
R=pathlib.Path('.')
rows={r['name']:r for r in json.load(open('extra-crops.json'))};idx=json.load(open('extra-proposals-index.json'));source={r['id']:r for r in json.load(open('extra/qualification.json'))['rows']}
# Only manually assign target identity when a single visible specimen is unequivocal.
positive={'apple':[16,17,20,24,26,28,33,48,49,50,51,55,56,59,61,62,63], 'banana':[122,123,126,127], 'orange':[]}
manual={i:k for k,ids in positive.items() for i in ids}
# Independent visible lookalikes, not inferred from missing masks.
background={8,9,10,11,12,13,15,18,21,27,30,31,34,35,37,38,39,52,53,54,57,64,65,66,74,76,78,82,83,84,87,88,89,106,109,110,111,113,116,117,119,124,125,129,130,131,132,133,134,135,136,137,142,143,147,148,149,151,179,183,184,185,186,187,188,189,190,191,192,193,195,196,197,198,199,200,214,215,216,217,218,219,220,221,223,224,225,227,228,229,236,237,246,247,248,249,250,251,252,253,264,267,268}
# Cherries and lemon reference are real visual non-targets, not apple/orange.
other=set(range(40,48))|set(range(168,174))|{182,205,222,226,262,263,266}
# Explicitly whole single produce in visible image. Other candidates may be identifiable but not overlay-fit.
whole={16,17,20,24,26,28,33,48,49,50,51,55,56,59,61,62,63,122,123,126,127,168,169,170,171,172,173}
# Most actual crops in this source are fragments/multi/cut/background; mark only visually established.
reject=set(range(0,16))|{18,19,21,22,23,25,27,29,30,31,32,34,35,36,37,38,39,40,41,43,44,45,46,47,52,53,54,57,58,60,64,65}|set(range(66,122))|{124,125,128,129}|set(range(130,168))|set(range(174,269))
assert not whole&reject
out=[]
for k,n in enumerate(idx):
 row=rows[n];identity=manual.get(k)
 if k in background:identity='background'
 if k in other:identity='other'
 out.append({'name':n,'index':k,'split':row['split'],'identityOverride':identity,'maskIdentityAmbiguous':source[row['id']]['state']=='ambiguous-identity','whole':'whole' if k in whole else 'reject' if k in reject else 'unknown'})
(R/'extra-crop-qualification.json').write_text(json.dumps({'method':'Manual extra source proposal review. Clear single items can be labelled visually as additional supervision; absent annotation is not negative evidence. Explicit background/other visually identified. Group/cut/fragment labels refer to overlay suitability.','rows':out},indent=2))
print(collections.Counter((r['split'],r['whole']) for r in out))
