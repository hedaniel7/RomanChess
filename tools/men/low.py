# hochaufgelöst → 22k-Fassung (Kämpfer) und 7k (Heer), Gesicht bleibt feiner
import bpy, numpy as np, sys
for name in('roman','german'):
    d=np.load(name+'_vis.npz'); V,F=d['V'],d['F']
    for tag,n in(('lo',{'roman':33000,'german':26000}[name]),('far',5000)):
        bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('m'); me.from_pydata(V.tolist(),[],F.tolist()); o=bpy.data.objects.new('m',me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True)
        g=o.vertex_groups.new(name='keep'); z=V[:,2]; w=np.where((z>1.52)&(V[:,1]<0.03),0.0,np.where(z>1.52,0.5,1.0)); hand=(np.abs(V[:,0])>0.24)&(z<0.98)&(z>0.7); w[hand]=0.35
        if tag=='far': w[:]=1.0
        for val in np.unique(w): g.add(np.where(w==val)[0].tolist(),float(val),'REPLACE')
        m=o.modifiers.new('d','DECIMATE'); m.ratio=n/len(F); m.vertex_group='keep'; m.vertex_group_factor=1.0; m.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier='d'); me=o.data; me.calc_loop_triangles()
        P=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',P); T=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',T); np.savez(f'{name}_{tag}.npz',V=P.reshape(-1,3),F=T.reshape(-1,3)); print(name,tag,len(me.loop_triangles))
