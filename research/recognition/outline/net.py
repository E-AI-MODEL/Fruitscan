import torch,torch.nn as nn,torch.nn.functional as F
def c(i,o,s=1):return nn.Sequential(nn.Conv2d(i,o,3,s,1,bias=False),nn.BatchNorm2d(o),nn.ReLU(inplace=True))
class Outline(nn.Module):
    """64x64 colour view and which of four fruits it is -> how likely each pixel is that fruit's visible surface."""
    def __init__(s,w=(12,24,40,56)):
        super().__init__();a,b,d,e=w;s.kind=nn.Embedding(4,e);s.a=nn.Sequential(c(3,a),c(a,a));s.b=nn.Sequential(c(a,b,2),c(b,b));s.d=nn.Sequential(c(b,d,2),c(d,d));s.e=nn.Sequential(c(d,e,2),c(e,e));s.f=nn.Sequential(c(e,e,2),c(e,e));s.u4=c(e+e,e);s.u3=c(e+d,d);s.u2=c(d+b,b);s.u1=c(b+a,a);s.o=nn.Conv2d(a,1,1)
    def forward(s,x,k):
        up=lambda v:F.interpolate(v,scale_factor=2.,mode='nearest');x=(x-.45)/.25;a=s.a(x);b=s.b(a);d=s.d(b);e=s.e(d);f=s.f(e)+s.kind(k)[:,:,None,None]
        y=s.u4(torch.cat([up(f),e],1));y=s.u3(torch.cat([up(y),d],1));y=s.u2(torch.cat([up(y),b],1));return s.o(s.u1(torch.cat([up(y),a],1)))[:,0]
