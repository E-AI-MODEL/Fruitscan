import os,json,hashlib,urllib.parse,subprocess,concurrent.futures,datetime
from pathlib import Path
from PIL import Image,ImageOps
import sys
R=Path(sys.argv[1]);(R/'raw').mkdir(parents=True,exist_ok=True);(R/'images').mkdir(parents=True,exist_ok=True)
rows=json.load(open(Path(__file__).with_name('source-plan.json')))
def get(r):
 raw=R/'raw'/(r['id']+'.jpg')
 p=subprocess.run(['curl','-fsSL','--max-time','35','--max-filesize','15000000','--user-agent','EAI research testing (public Wikimedia images)','-o',str(raw),r['image_url']],capture_output=True)
 if p and p.returncode:return {**r,'status':'unavailable','error':p.returncode}
 try:
  with Image.open(raw) as im:
   rgb=ImageOps.exif_transpose(im).convert('RGB');size=rgb.size;rgb.thumbnail((900,900),Image.Resampling.LANCZOS);out=R/'images'/(r['id']+'.jpg');rgb.save(out,quality=92,optimize=True)
  return {**r,'status':'downloaded','original_sha256':hashlib.sha256(raw.read_bytes()).hexdigest(),'original_size':raw.stat().st_size,'dimensions':size,'derived_sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'derived_dimensions':rgb.size}
 except Exception as e:return {**r,'status':'invalid','error':str(e)}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex: result=list(ex.map(get,rows))
(R/'acquisition.json').write_text(json.dumps(result,indent=2)+'\n')
print([(r['id'],r['status']) for r in result])
