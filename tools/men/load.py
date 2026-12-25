# FBX → aufrechtes Modell in Metern, Füße bei 0, schaut nach −y; als npz
import bpy, numpy as np
for name,f,h in (('roman','roman',1.84),('german','german',1.84)):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'input/{f}.fbx')
    o=[o for o in bpy.data.objects if o.type=='MESH'][0]; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    me=o.data; me.calc_loop_triangles(); V=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',V); V=V.reshape(-1,3); F=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',F); F=F.reshape(-1,3)
    s=h/(V[:,2].max()-V[:,2].min()); V[:,2]-=V[:,2].min(); m=(V[:,2]>0.45*1.9)&(V[:,2]<0.55*1.9); V[:,0]-=(V[:,0].max()+V[:,0].min())/2; V[:,1]-=np.median(V[m,1]); V*=s
    N=np.empty(len(me.vertices)*3); me.vertices.foreach_get('normal',N); N=N.reshape(-1,3); np.savez(name+'_hi.npz',V=V,F=F,N=N); print(name,V.min(0),V.max(0),len(F))
