#!/usr/bin/env python3
"""Is the public timm file the same network as our checkpoint? Needs timm, torch and safetensors; downloads nothing.

  check_distributor.py <Ti_16 checkpoint>.npz

Loads the locked checkpoint with timm, writes it as safetensors in memory and compares the checksum with the one of
model.safetensors of timm/vit_tiny_patch16_224.augreg_in21k. Equal means: the same names, shapes and values."""
import sys,json,hashlib,pathlib,timm
from safetensors.torch import save
sha=lambda b:hashlib.sha256(b).hexdigest();here=pathlib.Path(__file__).resolve();want=json.loads((here.parent/'receipt-provenance.json').read_text())
assert sha(pathlib.Path(sys.argv[1]).read_bytes())==want['checkpoint']['sha256'],'Unexpected checkpoint'
m=timm.create_model('vit_tiny_patch16_224.augreg_in21k',pretrained=False);m.load_pretrained(sys.argv[1])
got=sha(save({k:v.contiguous() for k,v in m.state_dict().items()}));print(got,'same as the distributed file' if got==want['distributed']['sha256'] else 'DIFFERENT');sys.exit(got!=want['distributed']['sha256'])
