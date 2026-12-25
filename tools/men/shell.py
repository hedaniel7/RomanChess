# Flächen, von denen kein Strahl nach außen kommt, entfernen
import numpy as np, trimesh
rng=np.random.default_rng(2)
for name in('roman','german'):
    d=np.load(name+'_hi.npz'); V,F,N=d['V'],d['F'],d['N']; m=trimesh.Trimesh(V,F,process=False); C=V[F].mean(1); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
    esc=np.zeros(len(F),int); mind=np.full(len(F),9.)
    for k in range(120):
        r=rng.normal(size=(len(F),3)); r/=np.linalg.norm(r,axis=1,keepdims=True); D=fn+r*0.999; D/=np.linalg.norm(D,axis=1,keepdims=True); esc+=~m.ray.intersects_any(C+fn*0.0006,D)
    keep=esc>=1; print(name,len(F),'sichtbar',keep.sum(),'nur 1-2 Strahlen',((esc>0)&(esc<3)).sum())
    for i in range(3): vk=np.zeros(len(V),bool); vk[F[keep]]=True; keep=vk[F].any(1) if i<2 else keep
    # kleine Splitter weg
    k=F[keep]; g=trimesh.Trimesh(V,k,process=False); lab=trimesh.graph.connected_component_labels(g.face_adjacency,node_count=len(k)); cnt=np.bincount(lab); print('Teile',np.sort(cnt)[::-1][:8]); k=k[cnt[lab]>150]
    u,inv=np.unique(k,return_inverse=True); np.savez(name+'_vis.npz',V=V[u],F=inv.reshape(-1,3),N=N[u]); print('bleibt',len(k))
