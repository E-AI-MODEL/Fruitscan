#!/usr/bin/env python3
"""Build the files of data/produce-model-lock.json from their official sources and check every byte.

  git clone https://github.com/Peterande/D-FINE && git -C D-FINE checkout c09540b2475cc6eff45b1e1322bbb28eea19bb26
  pip install torch==2.16.0 torchvision==0.29.2 numpy==2.5.3 onnx==1.24.0 onnxruntime==1.29.0   (and D-FINE's own requirements)
  python scripts/build_produce_model.py D-FINE [output directory]

The output directory is ignored by Git and by the app's build. Nothing is trained: the detector's weights are the published COCO-only ones.
outline.onnx is this project's own training result (research/recognition/outline) and cannot be downloaded: put the delivered file in the
output directory first. It is checked like the others.
One graph takes the camera lying (384x512) or standing (512x384): the anchors and position codes of both are constants in it.
"""
import hashlib,io,json,pathlib,subprocess,sys,tarfile,urllib.request
R=pathlib.Path(__file__).resolve().parents[1];LOCK=json.loads((R/'data/produce-model-lock.json').read_text());M=LOCK['model']
code=pathlib.Path(sys.argv[1]).resolve();out=pathlib.Path(sys.argv[2] if len(sys.argv)>2 else R/'research-local-assets/produce-model');out.mkdir(parents=True,exist_ok=True)
sha=lambda b:hashlib.sha256(b).hexdigest()
def check(name,b):
    if sha(b)!=LOCK['files'][name]['sha256'] or len(b)!=LOCK['files'][name]['bytes']:raise SystemExit(f'Unexpected bytes: {name}')
def fetch(url):
    with urllib.request.urlopen(url,timeout=120) as r:return r.read()
if subprocess.check_output(['git','-C',str(code),'rev-parse','HEAD'],text=True).strip()!=M['revision'] or subprocess.check_output(['git','-C',str(code),'status','--porcelain','--untracked-files=no'],text=True).strip():raise SystemExit('D-FINE is not at the recorded revision')
o=out/'outline.onnx'
if not o.exists():raise SystemExit(f'Put the delivered outline.onnx in {out} first')
check('outline.onnx',o.read_bytes())
ck=out/'dfine_n_coco.pth'
if not ck.exists() or sha(ck.read_bytes())!=M['sha256']:
    b=fetch(M['checkpoint'])
    if sha(b)!=M['sha256']:raise SystemExit('Unexpected checkpoint')
    ck.write_bytes(b)
with tarfile.open(fileobj=io.BytesIO(fetch(LOCK['runtime']['source']))) as t:
    for name in LOCK['files']:
        if name not in('produce.onnx','outline.onnx'):b=t.extractfile('package/dist/'+name).read();check(name,b);(out/name).write_bytes(b)

import torch
from torch import nn
sys.path.insert(0,str(code));from src.core import YAMLConfig
SHORT,LONG=384,512;NAMES=[47,46,49,51] # apple, banana, orange, carrot among COCO's 80
cfg=YAMLConfig(str(code/'configs/dfine/dfine_hgnetv2_n_coco.yml'),eval_spatial_size=None);cfg.yaml_cfg['HGNetv2']['pretrained']=False
for k in('HybridEncoder','DFINETransformer'):
    if k in cfg.yaml_cfg:cfg.yaml_cfg[k]['eval_spatial_size']=None
st=torch.load(ck,map_location='cpu',weights_only=True);sd=st['ema']['module'] if 'ema' in st else st['model'];own=cfg.model.state_dict()
if set(own)-set(sd) or set(sd)-set(own)!={'decoder.anchors','decoder.valid_mask'}:raise SystemExit('Checkpoint does not fit')
cfg.model.load_state_dict({k:v for k,v in sd.items() if k in own});m=cfg.model.deploy().eval();standing=[None]
place,anchors=m.encoder.build_2d_sincos_position_embedding,type(m.decoder)._generate_anchors
both=lambda a,b:torch.where(standing[0],b,a)
def place2(w,h,*a):return both(place(LONG//32,SHORT//32,*a),place(SHORT//32,LONG//32,*a))
def anchors2(self,spatial_shapes=None,**k):
    A,B=[anchors(self,[[h//s,w//s] for s in self.feat_strides]) for h,w in((SHORT,LONG),(LONG,SHORT))]
    # An unusable anchor is infinite in the source; 1e9 is the same to the sigmoid and survives a choice between two constants.
    return both(*(torch.nan_to_num(x[0],posinf=1e9) for x in(A,B))),both(A[1].float(),B[1].float())>.5
m.encoder.build_2d_sincos_position_embedding=place2;type(m.decoder)._generate_anchors=anchors2
class Produce(nn.Module):
    def __init__(self):super().__init__();self.m=m
    def forward(self,x):s=torch._shape_as_tensor(x);standing[0]=s[2]>s[3];o=self.m(x);return o['pred_logits'][...,NAMES],o['pred_boxes']
f=out/'produce.onnx';torch.onnx.export(Produce().eval(),(torch.rand(1,3,SHORT,LONG),),str(f),input_names=['images'],output_names=['logits','boxes'],dynamic_axes={'images':{2:'h',3:'w'}},opset_version=17,do_constant_folding=True,dynamo=False)
b=f.read_bytes()
print('produce.onnx',sha(b),len(b));check('produce.onnx',b);print('Verified',len(LOCK['files']),'files in',out)
