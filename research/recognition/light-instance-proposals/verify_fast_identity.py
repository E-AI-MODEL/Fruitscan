import json,pathlib,torch,numpy as np,hashlib
from train_fast_identity import FastIdentity
R=pathlib.Path('/tmp/eai-light-proposals');torch.set_num_threads(5);model=FastIdentity();model.load_state_dict(torch.load(R/'fast-identity.pth',weights_only=True,map_location='cpu'));model.eval();rr=json.load(open(R/'fast-identity-parity-private.json'));out=[]
for r in rr:
 x=np.asarray(r['input'],np.float32).reshape(1,3,128,128);a=torch.tensor([[r['aspect']]],dtype=torch.float32)
 with torch.no_grad():z=model(torch.from_numpy(x),a).numpy().reshape(-1)
 want=np.asarray(r['logits'],np.float32);err=float(np.max(np.abs(z-want)));assert err<.002;out.append({'index':r['index'],'max_abs_logits_error':err,'input_sha256':hashlib.sha256(x.tobytes()).hexdigest(),'max_class_equal':int(z.argmax())==int(want.argmax())})
(R/'fast-identity-parity.json').write_text(json.dumps(out,indent=2));print(out)
