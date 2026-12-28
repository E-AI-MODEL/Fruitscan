import json, time, hashlib, pathlib
import numpy as np, torch, onnxruntime as ort, onnx
from PIL import Image,ImageOps
from train import ROOT,S,EAIContour,image_tensor,sha
model=EAIContour(False);model.load_state_dict(torch.load(ROOT/'ownseg-v2.pth',weights_only=True,map_location='cpu'));model.eval();torch.set_num_threads(4)
im=ImageOps.exif_transpose(Image.open(ROOT/'holdout'/'lemon_orange.jpg')).convert('RGB').resize((S,S),Image.Resampling.BILINEAR);x=image_tensor(im).unsqueeze(0)
path=ROOT/'browser'/'candidate.onnx'
torch.onnx.export(model,x,path,input_names=['rgb'],output_names=['logits'],opset_version=17,dynamo=False,do_constant_folding=True)
onnx.checker.check_model(onnx.load(path));sess=ort.InferenceSession(str(path),providers=['CPUExecutionProvider']);
with torch.inference_mode():ref=model(x).numpy()
z=sess.run(None,{'rgb':x.numpy()})[0];maxerr=float(abs(z-ref).max());agreement=float((np.argmax(z,axis=1)==np.argmax(ref,axis=1)).mean());assert maxerr<1e-3 and agreement>.999
(ROOT/'browser'/'test-input.f32').write_bytes(x.numpy().astype('<f4').tobytes());(ROOT/'browser'/'expected-logits.f32').write_bytes(ref.astype('<f4').tobytes());im.save(ROOT/'browser'/'preview.jpg');result={'model_sha256':sha(path),'bytes':path.stat().st_size,'input_shape':list(x.shape),'output_shape':list(z.shape),'max_abs_pytorch_ort_error':maxerr,'argmax_agreement':agreement};(ROOT/'export-report.json').write_text(json.dumps(result,indent=2));print(result,flush=True)
