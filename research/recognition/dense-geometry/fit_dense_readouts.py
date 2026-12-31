"""Pure dense-readout estimation; no external model, I/O, image source or weights bundled.
Feature rows are frozen backbone vectors. Geometry targets are residuals to observed-mask
center/size votes. Unknown pixels and overlapping instance labels must be removed upstream.
"""
import numpy as np
from scipy.optimize import minimize
from scipy.special import expit
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge

def fit_readouts(features,geometry_residual,geometry_weight,object_features,object_labels,object_weight,prior_logits):
    X,Y,WG=np.asarray(features),np.asarray(geometry_residual),np.asarray(geometry_weight)
    Xo,Yo,WO,oldlog=np.asarray(object_features),np.asarray(object_labels,dtype=float),np.asarray(object_weight,dtype=float).copy(),np.asarray(prior_logits)
    if X.shape[1]!=48 or Xo.shape[1]!=48 or Y.shape!=(len(X),4) or set(Yo)!={0.,1.}:raise ValueError('qualified source geometry and both explicit object classes required')
    sc=StandardScaler().fit(X,sample_weight=WG);reg=Ridge(alpha=20).fit(sc.transform(X),Y,sample_weight=WG)
    rw=(reg.coef_/sc.scale_).astype('f4');rb=(reg.intercept_-rw@sc.mean_).astype('f4')
    osc=StandardScaler().fit(Xo,sample_weight=WO);ox=np.c_[osc.transform(Xo),np.ones(len(Xo))]
    for k in (0,1):WO[Yo==k]*=WO.sum()/(2*WO[Yo==k].sum())
    def loss(beta):
        a=oldlog+ox@beta;p=expit(a);v=np.sum(WO*(np.logaddexp(0,a)-Yo*a))+5*np.dot(beta[:-1],beta[:-1]);g=ox.T@(WO*(p-Yo));g[:-1]+=10*beta[:-1];return v,g
    opt=minimize(loss,np.zeros(49),jac=True,method='L-BFGS-B',options={'maxiter':160})
    ow=(opt.x[:-1]/osc.scale_).astype('f4');ob=np.float32(opt.x[-1]-ow@osc.mean_)
    if not (np.isfinite(rw).all() and np.isfinite(ow).all()):raise ValueError('invalid fitted readout')
    return rw,rb,ow,ob,bool(opt.success)

def apply_readouts(predictions,features,reg_weights,reg_bias,obj_weights,obj_bias,objectness=False):
    z,f=np.asarray(predictions),np.asarray(features);out=z.copy()
    if z.shape!=(17,64,64) or f.shape!=(48,64,64):raise ValueError('invalid frozen frame geometry')
    delta=np.einsum('cf,fyx->cyx',reg_weights,f)+np.asarray(reg_bias)[:,None,None]
    out[1:5]+=.5*np.minimum(np.maximum(delta,np.array([-.10,-.10,-.70,-.70])[:,None,None]),np.array([.10,.10,.70,.70])[:,None,None])
    if objectness:out[0]+=.5*np.clip(np.einsum('f,fyx->yx',obj_weights,f)+obj_bias,-1,1)
    return out
