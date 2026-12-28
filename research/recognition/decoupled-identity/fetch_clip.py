import json,concurrent.futures as cf,urllib.request,pathlib,hashlib
r=json.load(open('clip-meta.json'));d=pathlib.Path('.');names=['onnx/vision_model_quantized.onnx','onnx/text_model_quantized.onnx','tokenizer.json','preprocessor_config.json','tokenizer_config.json','config.json'];rows={s['rfilename']:s for s in r['siblings']};base='https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/'+r['sha']+'/'
def get(n):
 p=d/n.split('/')[-1];rec=rows[n];h=hashlib.sha256();count=0
 try:
  with urllib.request.urlopen(base+n,timeout=40) as res,open(p,'wb') as f:
   while True:
    b=res.read(1024*1024)
    if not b:break
    count+=len(b);assert count<=rec['size'];h.update(b);f.write(b)
  assert count==rec['size'];assert not rec.get('lfs') or h.hexdigest()==rec['lfs']['sha256'];return {'file':n,'sha256':h.hexdigest(),'bytes':count,'url':base+n,'status':'ok'}
 except Exception as e:return {'file':n,'status':'failed','error':str(e)}
with cf.ThreadPoolExecutor(4) as e:rs=list(e.map(get,names));print(rs,flush=True)
(d/'receipt.json').write_text(json.dumps(rs,indent=2))
