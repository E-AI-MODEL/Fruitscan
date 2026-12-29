"""Visual assessment of proposal crops, before fitting or test inference.
Unknown does not mean background. Only unequivocal non-target pixels/crops are identity negatives.
Separate whole-instance fitness (single whole object vs fragments, groups, cut or background)."""
import json,pathlib,collections
R=pathlib.Path(__file__).parent
rows={r['name']:r for r in json.load(open(R/'fit-crops.json'))};idx=json.load(open(R/'fit-proposals-index.json'))
# Actual visible non-produce / unsupported object. Includes explicit leaves and household lookalikes.
background=[49,51,60,61,62,136,138,152,154,193,195,201,202,205,217,218,221,222,226,229,237,238,239,263,266,296,300,301,302,303,305,306,307,308,322,325,326,337,339,340,363,364,365,387,390,392,393,394,404]
# A single whole visible target in the crop, not a crop containing several joined produce instances.
whole=[1,16,24,25,26,32,33,34,35,40,41,56,57,59,72,73,75,76,77,81,82,91,93,151,156,188,189,190,219,220,235,236,250,341,342,343,374,375,377,379,381]
# Explicit multiple / cut / fragment / carved / view containing no single complete object.
reject=[2,3,4,5,6,7,8,10,12,13,14,18,19,20,21,22,23,27,28,29,30,31,36,37,39,42,43,44,45,46,47,83,84,85,86,87,88,89,90,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,127,128,129,130,131,132,133,135,137,139,140,141,142,143,144,145,146,147,148,149,150,153,155,157,158,159,160,161,162,163,164,165,166,168,169,170,171,172,173,174,175,176,177,178,180,181,182,183,184,185,186,191,192,194,197,198,199,200,203,204,206,207,209,210,211,212,213,214,215,216,223,224,225,230,231,232,233,234,243,244,245,246,247,248,249,251,252,253,254,255,256,257,258,259,260,261,262,264,265,267,268,272,277,278,279,280,281,282,283,284,285,286,287,288,289,290,291,292,293,294,295,297,298,299,304,309,310,311,312,313,314,315,316,317,318,319,320,321,323,324,327,328,329,330,331,332,333,334,335,336,338,344,345,346,347,348,349,350,351,352,353,354,355,356,357,358,359,360,361,362,368,369,370,371,372,373,376,378,380,382,383,384,385,386,388,389,391,395,396,397,398,399,400,401,402,403,405,406,407,408,409,410]
# Explicitly unknown identity if official label not reliably supported by appearance; not used for class fit.
ambiguous=[48,50,224,225,291,304,366,367,368,369,370,371,372,373,389]
assert not (set(whole)&set(reject)|set(background)&set(whole))
out=[]
for k,n in enumerate(idx):
 row=rows[n];identity='background' if k in background else None
 fit='whole' if k in whole else 'reject' if k in reject or k in background else 'unknown'
 out.append({'name':n,'index':k,'split':row['split'],'identityOverride':identity,'maskIdentityAmbiguous':k in ambiguous,'whole':fit})
(R/'crop-qualification.json').write_text(json.dumps({'method':'Manual crop-level visual review on train/validation only. Positive identity derives from a matching source mask, background only from explicit visual inspection. Whole/reject is candidate fitness, not fruit ripeness or safety. Unreviewed ambiguous remain unknown.','rows':out},indent=2))
print(collections.Counter((r['split'],r['whole']) for r in out))
