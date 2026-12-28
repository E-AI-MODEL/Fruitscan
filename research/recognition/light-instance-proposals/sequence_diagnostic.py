"""Current-frame candidate on real PEAR sequences (diagnostic, not independent samples)."""
import train as b,train_votes as v,torch,numpy as np,json,pathlib,time,statistics
from PIL import Image,ImageOps
R=b.R;S=b.S;torch.set_num_threads(5);model=v.VoteNet();model.load_state_dict(torch.load(R/'votes.pth',weights_only=True,map_location='cpu'));model.eval();gate=json.load(open(R/'votes-validation-selected.json'))['selected'];rows=[];train_scenes={r['scene'] for r in json.load(open(S/'train-manifest.json')) if r['status']=='ok'}
for r in json.load(open(S/'sequence-manifest.json')):
 if r['status']!='ok':continue
 assert r['scene'] not in train_scenes
 paths=[S/'sequence'/r['scene']/q['file'] for q in r['source']];assert all(b.sha(p)==q['sha256'] for p,q in zip(paths,r['source']));im=Image.open(paths[0]).convert('RGB');W,H=im.size;m=Image.open(paths[1]).convert('L');gt=m.getbbox();assert gt
 x=torch.from_numpy(np.asarray(im.resize((256,256),Image.Resampling.BILINEAR)).copy().transpose(2,0,1)).float()[None]/255;t=time.perf_counter();
 with torch.no_grad():z=model(x).numpy()[0]
 inf=(time.perf_counter()-t)*1e3;t=time.perf_counter();p=v.proposals(z,gate['cut'],gate['cap']);post=(time.perf_counter()-t)*1e3;boxes=[dict(q,bbox=[n/b.GRID*(W if i%2==0 else H) for i,n in enumerate(q['bbox'])]) for q in p];score=max([b.iou(q['bbox'],gt) for q in boxes]+[0]);rows.append({'scene':r['scene'],'frame':r['frame_id'],'class':r['class'],'best_iou':score,'n':len(boxes),'proposals':boxes,'width':W,'height':H,'gt_bbox':list(gt),'source':r['source'],'inference_ms':inf,'postprocess_ms':post})
report={'frames':len(rows),'proposal_iou_ge_05':sum(r['best_iou']>=.5 for r in rows),'median_inference_ms':statistics.median(r['inference_ms'] for r in rows),'median_postprocess_ms':statistics.median(r['postprocess_ms'] for r in rows),'scenes':len(set(r['scene'] for r in rows))};(R/'sequence-diagnostic.json').write_text(json.dumps({'summary':report,'rows':rows},indent=2));print(report)
