#!/usr/bin/env python3
"""Offline deterministic derivation of small reference volumes from NTNU CT. Requires numpy/scipy/PIL/vtk.
Original download SHA256 and crop extents are pinned. Not a measurement of a user's specimen.
"""
import argparse, pathlib, hashlib, zipfile, tempfile, gzip, json
import numpy as np
from scipy import ndimage as ndi
from PIL import Image
R=pathlib.Path(__file__).resolve().parents[1]
URL='https://zenodo.org/records/1253035/files/B36f_100kVp-Sn140kVp___M_0.5.zip?download=1'
SHA='19376878643d99fdcb30af61debc867eac646bdb4ba7aef3205c44bfeba00c56'
D=72
CROPS={'avocado':((191,261),(96,340),(20,238),217),'orange':((203,265),(99,329),(282,475),230)}
def prepare(source,decoded=None):
 assert hashlib.sha256(source.read_bytes()).hexdigest()==SHA
 if decoded:
  a=np.load(decoded)
 else:
  import vtk
  from vtk.util.numpy_support import vtk_to_numpy
  with tempfile.TemporaryDirectory() as td:
   with zipfile.ZipFile(source) as z:
    files=[i for i in z.infolist() if i.filename.endswith('.dcm')];assert len(files)==267 and z.testzip() is None
    for i in files:(pathlib.Path(td)/pathlib.PurePosixPath(i.filename).name).write_bytes(z.read(i))
   r=vtk.vtkDICOMImageReader();r.SetDirectoryName(td);r.Update();im=r.GetOutput();assert im.GetDimensions()==(512,512,267);assert all(abs(x-y)<1e-6 for x,y in zip(im.GetSpacing(),(.466796875,.466796875,1.5)));a=vtk_to_numpy(im.GetPointData().GetScalars()).reshape(267,512,512).copy()
 assert a.shape==(267,512,512)
 out=R/'public/reference/ct';out.mkdir(parents=True,exist_ok=True);reg={}
 for name,(zz,yy,xx,mid) in CROPS.items():
  c=a[slice(*zz),slice(*yy),slice(*xx)].copy();m=np.zeros(c.shape,dtype=bool)
  for i,s in enumerate(c):
   lab,n=ndi.label(s>-450);counts=np.bincount(lab.ravel());counts[0]=0
   if len(counts)>1 and counts.max()>300:m[i]=ndi.binary_fill_holes(lab==counts.argmax())
  lab,n=ndi.label(m);counts=np.bincount(lab.ravel());counts[0]=0;m=lab==counts.argmax();assert m.sum()>100000
  # Rectangular reference selection; isolate biggest connected visible object,
  # not tissue-class labels. Smooth/resize in physical coordinate space.
  mm=np.asarray(c.shape)*[1.5,.466796875,.466796875];shape=np.maximum(3,np.round(mm/mm.max()*(D-4)).astype(int));f=shape/np.asarray(c.shape)
  val=np.clip((c.astype(np.float32)+450)/850,0,1)*m;v=ndi.zoom(val,f,order=1);alpha=ndi.zoom(m.astype(np.uint8),f,order=0)>0
  enc=np.where(alpha,1+np.round(v*254),0).astype(np.uint8);cube=np.zeros((D,D,D),np.uint8);offset=(D-np.array(enc.shape))//2;sl=tuple(slice(k,k+s) for k,s in zip(offset,enc.shape));cube[sl]=enc
  dest=out/(name+'.u8.gz');dest.write_bytes(gzip.compress(cube.tobytes(),compresslevel=9,mtime=0))
  # Fallback central physical CT section with a translucent blue-white ramp.
  i=mid-zz[0];g=np.clip((c[i].astype(float)+450)/850,0,1);valid=m[i];y,x=np.where(valid);sl=(slice(y.min(),y.max()+1),slice(x.min(),x.max()+1));g=g[sl];valid=valid[sl];rgba=np.stack((50+g*205,112+g*143,163+g*92,valid*(145+g*105)),axis=-1).astype(np.uint8);png=out/(name+'.png');Image.fromarray(rgba,'RGBA').save(png,optimize=True)
  reg[name]={'volume':f'reference/ct/{dest.name}','fallback':f'reference/ct/{png.name}','shape':[D]*3,'axisOrder':'zyx (x fastest)','sourceSpacingMm':[1.5,.466796875,.466796875],'cropZYX':[zz,yy,xx],'referenceSlice':mid,'densityWindowHU':[-450,400],'mask':'largest per slice then largest 3D component, hole filled; approximate','source':URL,'sourceSha256':SHA,'license':'CC BY 4.0','attribution':'NTNU, Dual energy CT scan of ordinary objects, Zenodo DOI 10.5281/zenodo.1253035','sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'bytes':dest.stat().st_size,'fallbackSha256':hashlib.sha256(png.read_bytes()).hexdigest(),'fallbackBytes':png.stat().st_size,'nonzeroVoxels':int(np.count_nonzero(cube))}
 (R/'data/ct-reference.json').write_text(json.dumps(reg,indent=2)+'\n')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('--decoded',type=pathlib.Path,help='verified temporary VTK array for development');args=p.parse_args();prepare(args.source,args.decoded)
