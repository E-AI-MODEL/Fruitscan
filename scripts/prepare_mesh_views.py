# Run with Blender: blender -b -t 4 -P scripts/prepare_mesh_views.py
# Source GLB files are unmodified; view is an orthographic render.
import bpy,pathlib
from mathutils import Vector
R=pathlib.Path(__file__).resolve().parents[1];p=R/'public/reference/mesh'
for n in ['red-apple','pear','orange','lemon']:
 bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene
 bpy.ops.import_scene.gltf(filepath=str(p/(n+'.glb')))
 for o in list(s.objects):
  if o.type!='MESH' or not o.name.endswith('_Half'):bpy.data.objects.remove(o,do_unlink=True);continue
  bpy.context.view_layer.update();vs=[o.matrix_world@v.co for v in o.data.vertices];lo=Vector([min(v[k] for v in vs) for k in range(3)]);hi=Vector([max(v[k] for v in vs) for k in range(3)]);o.scale*=1/max((hi-lo).x,(hi-lo).y);bpy.context.view_layer.update();vs=[o.matrix_world@v.co for v in o.data.vertices];o.location-=Vector([(min(v[k] for v in vs)+max(v[k] for v in vs))/2 for k in range(3)])
 bpy.ops.object.camera_add(location=(0,-1.2,5));cam=bpy.context.object;cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=1.12;s.camera=cam
 for xyz,energy in [((-3,-3,6),700),((4,2,5),400)]:
  bpy.ops.object.light_add(type='AREA',location=xyz);o=bpy.context.object;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler();o.data.energy=energy;o.data.size=5
 s.world=bpy.data.worlds.new('World');s.world.use_nodes=True;s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.3,.3,.3,1);s.world.node_tree.nodes.get('Background').inputs[1].default_value=.5
 s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=False;s.render.resolution_x=s.render.resolution_y=280;s.render.resolution_percentage=100;s.render.film_transparent=True;s.render.filepath=str(p/(n+'-half.png'));bpy.ops.render.render(write_still=True)
