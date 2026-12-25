# Umgebungsverdeckung je Punkt des feinen Modells
import numpy as np, trimesh, time
rng=np.random.default_rng(1)
for name in('roman','german'):
    t=time.time(); d=np.load(name+'_hi.npz'); V,F,N=d['V'],d['F'],d['N']; m=trimesh.Trimesh(V,F,process=False); K=72; hit=np.zeros(len(V))
    for k in range(K):
        r=rng.normal(size=(len(V),3)); r/=np.linalg.norm(r,axis=1,keepdims=True); D=N+r*0.999; D/=np.linalg.norm(D,axis=1,keepdims=True)
        loc,ri,_=m.ray.intersects_location(V+N*0.0012,D,multiple_hits=False); dist=np.linalg.norm(loc-V[ri],axis=1); hit[ri]+=np.clip(1-dist/0.35,0,1)
    ao=1-hit/K; np.save(name+'_ao.npy',ao); print(name,round(time.time()-t),'s',ao.min(),ao.mean())
