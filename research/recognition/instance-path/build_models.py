#!/usr/bin/env python3
"""Build detector.onnx and verifier.onnx from pinned public Apache-2.0 checkpoints.

  build_models.py <d-fine checkout> <dfine_n_coco.pth> <Ti_16 ... .npz> <out-dir> <sample.jpg>

Detector: official D-FINE-N deploy graph; the 128-value query embedding that already
feeds its class head is exposed as a third output, and gpu_graph.py rewrites two operator
forms that the WebGPU backend rejects (same output). Verifier: official AugReg ViT-Ti/16
pre-logits. Nothing is retrained. The heads are fitted separately by fit_heads.py.
"""
import sys,json,hashlib,pathlib,numpy as np
import torch,torch.nn as nn,timm,onnxruntime as ort
from PIL import Image
repo,ckpt,vit,out,sample=sys.argv[1:6];out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True);sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
lock=json.loads((pathlib.Path(__file__).resolve().parents[3]/'data/instance-model-lock.json').read_text())
assert sha(ckpt)==lock['sources']['detector']['sha256'] and sha(vit)==lock['sources']['verifier']['sha256'],'Unexpected upstream checkpoint'
sys.path.insert(0,repo);from src.core import YAMLConfig
cfg=YAMLConfig(f'{repo}/configs/dfine/dfine_hgnetv2_n_coco.yml',resume=ckpt);cfg.yaml_cfg['HGNetv2']['pretrained']=False
state=torch.load(ckpt,map_location='cpu',weights_only=True);cfg.model.load_state_dict(state['ema']['module'] if 'ema' in state else state['model'])
model=cfg.model.deploy().eval();dec=model.decoder;seen={};dec.dec_score_head[dec.eval_idx].register_forward_pre_hook(lambda m,i:seen.__setitem__('query',i[0]))
class Detector(nn.Module):
    def __init__(self):super().__init__();self.model=model
    def forward(self,x):o=self.model(x);return o['pred_logits'],o['pred_boxes'],seen['query']
d=Detector().eval();x=torch.from_numpy(np.asarray(Image.open(sample).convert('RGB').resize((640,640),Image.Resampling.BILINEAR),np.float32).transpose(2,0,1)[None]/255)
with torch.no_grad():a=[t[0].numpy() for t in d(x)]
torch.onnx.export(d,(x,),str(out/'detector.onnx'),input_names=['images'],output_names=['logits','boxes','embeddings'],opset_version=17,do_constant_folding=True,dynamo=False)
sys.path.insert(0,str(pathlib.Path(__file__).parent));from gpu_graph import portable;portable(str(out/'detector.onnx'))
b=[t[0] for t in ort.InferenceSession(str(out/'detector.onnx')).run(None,{'images':x.numpy()})];top=lambda l:l.max(1).argsort()[::-1][:20]
assert max(abs(p[top(a[0])]-q[top(b[0])]).max() for p,q in zip(a,b))<1e-2,'Detector export mismatch'
v=timm.create_model('vit_tiny_patch16_224',num_classes=0);v.load_pretrained(vit);v.eval()
for block in v.blocks:block.attn.fused_attn=False
c=torch.rand(2,3,224,224,generator=torch.Generator().manual_seed(0))*2-1
torch.onnx.export(v,(c,),str(out/'verifier.onnx'),input_names=['crops'],output_names=['features'],dynamic_axes={'crops':{0:'n'},'features':{0:'n'}},opset_version=17,do_constant_folding=True,dynamo=False)
assert abs(v(c).detach().numpy()-ort.InferenceSession(str(out/'verifier.onnx')).run(None,{'crops':c.numpy()})[0]).max()<1e-3,'Verifier export mismatch'
for n in('detector.onnx','verifier.onnx'):print(n,(out/n).stat().st_size,sha(out/n),'locked' if sha(out/n)==lock['files'][n]['sha256'] else 'DIFFERS FROM LOCK')
