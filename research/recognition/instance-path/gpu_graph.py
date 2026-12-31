"""Make the exported detector acceptable to the WebGPU backend without changing its output:
  * MaxPool ceil_mode has no effect at stride 1 and is dropped
  * MatMul(matrix, vector) followed by Reshape becomes MatMul(matrix, one-column matrix)"""
import onnx,numpy as np
from onnx import helper,numpy_helper as H
def portable(path):
    m=onnx.load(path);g=m.graph;m=onnx.shape_inference.infer_shapes(m);g=m.graph;init={i.name:i for i in g.initializer};const={n.output[0]:n for n in g.node if n.op_type=='Constant'};users={}
    for n in g.node:
        for i in n.input:users.setdefault(i,[]).append(n)
    rank={v.name:len(v.type.tensor_type.shape.dim) for v in [*g.value_info,*g.input] if v.type.tensor_type.HasField('shape')};changed=[]
    for n in list(g.node):
        if n.op_type=='MaxPool':
            a={x.name:x for x in n.attribute}
            if 'ceil_mode' in a and a['ceil_mode'].i and list(a['strides'].ints)==[1,1]:a['ceil_mode'].i=0;changed.append(n.name)
        if n.op_type=='MatMul':
            b=n.input[1];v=H.to_array(init[b]) if b in init else H.to_array(const[b].attribute[0].t) if b in const else None
            if (v.ndim if v is not None else rank.get(b))!=1:continue
            assert all(u.op_type=='Reshape' for u in users[n.output[0]]),n.name
            if v is not None:
                name=n.name+'/column';g.initializer.append(H.from_array(v[:,None],name));n.input[1]=name
            else:
                axes=n.name+'/axes';g.initializer.append(H.from_array(np.array([1],np.int64),axes));u=helper.make_node('Unsqueeze',[b,axes],[n.name+'/column'],n.name+'/unsqueeze');g.node.insert(list(g.node).index(n),u);n.input[1]=u.output[0]
            changed.append(n.name)
    del g.value_info[:];onnx.checker.check_model(m);onnx.save(m,path);return changed
