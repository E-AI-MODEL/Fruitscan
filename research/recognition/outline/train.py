import torch,numpy as np,time,sys,math,torch.nn.functional as F
from net import Outline
torch.manual_seed(1);torch.set_num_threads(4);limit=float(sys.argv[1]);L=lambda f:[torch.from_numpy(np.load(f)[k]) for k in 'XYT'];Z=[L(f'gen-fit-{i}.npz') for i in(0,1,2)];X,Y,T=[torch.cat([z[k] for z in Z]) for k in range(3)];VX,VY,VT=L('gen-val-3.npz')
m=Outline().to(memory_format=torch.channels_last);print('parameters',sum(p.numel() for p in m.parameters()),flush=True);opt=torch.optim.AdamW(m.parameters(),3e-3,weight_decay=1e-2);ema=Outline();ema.load_state_dict(m.state_dict());t0=time.time();step=0;prep=lambda x:(x.permute(0,3,1,2).float()/255).contiguous(memory_format=torch.channels_last)
def check(q):
    q.eval();o=[]
    with torch.no_grad():
        for i in range(0,len(VX),250):o.append(q(prep(VX[i:i+250]),VT[i:i+250].long())>0)
    o=torch.cat(o);y=VY>127;u=(o&y).sum((1,2))/(o|y).sum((1,2)).clamp(min=1);return [round(u[VT==k].mean().item(),3) for k in range(4)]
last=0
while True:
    f=(time.time()-t0)/limit
    if f>=1:break
    for g in opt.param_groups:g['lr']=3e-3*min(1,step/200)*(.5+.5*math.cos(math.pi*min(1,f)))+1e-5
    i=torch.randint(len(X),(64,));x,y,k=prep(X[i]),Y[i].float()/255,T[i].long();m.train()
    if torch.rand(1)<.5:x,y=x.flip(3),y.flip(2)
    if torch.rand(1)<.5:x,y=x.flip(2),y.flip(1)
    o=m(x,k);p=o.sigmoid();l=F.binary_cross_entropy_with_logits(o,y)+1-(2*(p*y).sum((1,2))+1).div(p.sum((1,2))+y.sum((1,2))+1).mean();opt.zero_grad();l.backward();opt.step();step+=1
    with torch.no_grad():
        for a,b in zip(ema.state_dict().values(),m.state_dict().values()):a.copy_(b if not a.is_floating_point() else a+(b-a)*min(.01,1) if step>300 else b)
    if time.time()-last>90:last=time.time();print(step,round(l.item(),3),'IoU apple banana orange carrot',check(ema),round(time.time()-t0),flush=True)
print('end',step,check(ema));torch.save(ema.state_dict(),'outline.pt');ema.eval()
torch.onnx.export(ema,(torch.rand(2,3,64,64),torch.tensor([0,1])),'outline.onnx',input_names=['views','kinds'],output_names=['surface'],dynamic_axes={'views':{0:'n'},'kinds':{0:'n'},'surface':{0:'n'}},opset_version=17,dynamo=False)
