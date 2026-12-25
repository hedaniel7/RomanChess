# liest alle Clips: globale Gelenkmatrizen je Bild (30 fps) → clips.npz
import bpy, glob, os, numpy as np, math
A='motions/'
out={}; names=None
def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    return [o for o in bpy.data.objects if o.type=='ARMATURE'][0]
arm=load(A+'skeleton.glb'); names=[b.name for b in arm.data.bones]; par=[names.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
W=np.array(arm.matrix_world)
out['rest']=np.array([W@np.array(b.matrix_local) for b in arm.data.bones]); out['names']=np.array(names); out['parents']=np.array(par)
print(names); print([ (n,out['rest'][i][:3,3].round(3).tolist()) for i,n in enumerate(names) if 'leaf' not in n and not any(k in n for k in('index','middle','ring','pinky','thumb'))])
for f in sorted(glob.glob(A+'anim-*.glb')):
    k=os.path.basename(f)[5:-4]; arm=load(f); act=bpy.data.actions[0]; s,e=act.frame_range; fps=bpy.context.scene.render.fps
    n=max(2,int(round((e-s)/fps*30))+1); M=np.zeros((n,len(names),4,4),np.float32); W=np.array(arm.matrix_world)
    pb=[arm.pose.bones[x] for x in names]
    for i in range(n):
        t=s+(e-s)*i/(n-1); bpy.context.scene.frame_set(int(math.floor(t)),subframe=t-math.floor(t))
        for j,b in enumerate(pb): M[i,j]=W@np.array(b.matrix)
    out['c_'+k]=M
np.savez_compressed('clips.npz',**out); print(len(out)-3,'clips')
