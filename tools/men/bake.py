import numpy as np, cv2, trimesh, xatlas, ctypes, sys, os
from scipy.spatial import cKDTree
R=ctypes.CDLL('./rast.so'); FAR=len(sys.argv)>2 and sys.argv[2]=='far'; S=1024 if FAR else 2048; TAG='_far' if FAR else ''; rngp=np.random.default_rng(4)
name=sys.argv[1]; lo=np.load(name+('_far' if FAR else '_lo')+'.npz'); hi=np.load(name+'_hi.npz'); HV,HF,HN=hi['V'],hi['F'],hi['N']; hm=trimesh.Trimesh(HV,HF,process=False); hao=np.load(name+'_ao.npy')
def vnorm(V,F):
    a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; fn=np.cross(b-a,c-a); N=np.zeros_like(V)
    for k in range(3): 
        u=V[F[:,(k+1)%3]]-V[F[:,k]]; w=V[F[:,(k+2)%3]]-V[F[:,k]]; an=np.arccos(np.clip((u*w).sum(1)/(np.linalg.norm(u,axis=1)*np.linalg.norm(w,axis=1)+1e-12),-1,1)); np.add.at(N,F[:,k],fn/(np.linalg.norm(fn,axis=1,keepdims=True)+1e-12)*an[:,None])
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
V0,F0=lo['V'],lo['F']; N0=vnorm(V0,F0)
# Gesicht bekommt mehr Fläche: UV wird aus einer Kopf-vergrößerten Fassung abgewickelt
VS=V0.copy(); h=np.clip((V0[:,2]-1.50)/0.03,0,1)[:,None]; c=np.array([0,0,1.50]); VS=VS*(1-h)+(c+(VS-c)*1.45)*h
at=xatlas.Atlas(); at.add_mesh(VS.astype(np.float32),F0.astype(np.uint32),N0.astype(np.float32)); co=xatlas.ChartOptions(); co.max_iterations=2; co.normal_deviation_weight=1.2; po=xatlas.PackOptions(); po.padding=4 if FAR else 6; po.resolution=S; po.bilinear=True; at.generate(co,po); vm,F,uv=at[0]
print('Inseln',at.chart_count,'Auslastung',round(at.utilization,2),'Größe',at.width,at.height)
s=1/max(at.width,at.height)*0.999 if uv.max()>1.5 else 1.0
uv=uv*s; V=V0[vm]; N=N0[vm]; F=F.astype(np.int32)
T=np.empty(S*S,np.int32); B=np.empty(S*S*3,np.float32); px=(uv*S).astype(np.float32); R.rast(len(F),F.ctypes.data_as(ctypes.c_void_p),px.ctypes.data_as(ctypes.c_void_p),S,T.ctypes.data_as(ctypes.c_void_p),B.ctypes.data_as(ctypes.c_void_p))
ix=np.nonzero(T>=0)[0]; t=T[ix]; b=B.reshape(-1,3)[ix]; f=F[t]; P=(V[f]*b[...,None]).sum(1); Nl=(N[f]*b[...,None]).sum(1); Nl/=np.linalg.norm(Nl,axis=1,keepdims=True)
print('Texel',len(ix),round(len(ix)/S/S,2))
# Punkt auf dem feinen Modell suchen
fnh=hm.face_normals; H=P.copy(); tri=np.full(len(P),-1); bestd=np.full(len(P),9.)
for eps in(0.05 if FAR else 0.03,):
    loc,ri,ti=hm.ray.intersects_location(P+Nl*eps,-Nl,multiple_hits=True); d=np.abs((loc-P[ri]*1.0)*1.0); d=np.linalg.norm(d,axis=1)+np.where((fnh[ti]*Nl[ri]).sum(1)>0.25,0,0.05); ok=d<(0.05 if FAR else 0.03)
    loc,ri,ti,d=loc[ok],ri[ok],ti[ok],d[ok]; o=np.lexsort((d,ri)); ri=ri[o]; first=np.r_[True,ri[1:]!=ri[:-1]]; H[ri[first]]=loc[o][first]; tri[ri[first]]=ti[o][first]
mi=np.nonzero(tri<0)[0]; print('ohne Treffer',len(mi)); C=HV[HF].mean(1); tr=cKDTree(np.hstack([C,fnh*0.02])); q=tr.query(np.hstack([P[mi],Nl[mi]*0.02]))[1]; tri[mi]=q; H[mi]=P[mi]
bc=trimesh.triangles.points_to_barycentric(HV[HF[tri]],H); bc=np.clip(np.nan_to_num(bc,nan=1/3),0,1); bc/=bc.sum(1,keepdims=True); Nh=(HN[HF[tri]]*bc[...,None]).sum(1); Nh/=np.linalg.norm(Nh,axis=1,keepdims=True)+1e-9; bad=(Nh*Nl).sum(1)<0.05; Nh[bad]=Nl[bad]; ao=(hao[HF[tri]]*bc).sum(1)
# Tangentenraum genau wie three.js ihn ohne Tangenten rechnet (v nach oben: V-Achse im Bild umgedreht)
a=V[f[:,0]]; q0=V[f[:,1]]-a; q1=V[f[:,2]]-a; UV=np.stack([uv[:,0],1-uv[:,1]],1); u0=UV[f[:,1]]-UV[f[:,0]]; u1=UV[f[:,2]]-UV[f[:,0]]
# Gradient von u und v auf dem Dreieck → T,B
fn=np.cross(q0,q1); q1p=np.cross(q1,Nl); q0p=np.cross(Nl,q0); sg=np.sign((fn*Nl).sum(1))[:,None]; TT=(q1p*u0[:,:1]+q0p*u1[:,:1])*sg; BB=(q1p*u0[:,1:]+q0p*u1[:,1:])*sg
det=np.maximum((TT**2).sum(1),(BB**2).sum(1)); sc=1/np.sqrt(det+1e-20); TT*=sc[:,None]; BB*=sc[:,None]
# Löse n = x·T + y·B + z·N
M=np.stack([TT,BB,Nl],2); G=np.einsum('nji,nj->ni',M,Nh); MtM=np.einsum('nji,njk->nik',M,M)+np.eye(3)*1e-6; ts=np.linalg.solve(MtM,G[...,None])[...,0]; ts/=np.linalg.norm(ts,axis=1,keepdims=True)
print('Normalen z',ts[:,2].min(),ts[:,2].mean())
# Farbe: vier Blickrichtungen
def view(v): return {'front':((1,0),(0,1)),'side':((0,-1),(1,0)),'back':((-1,0),(0,-1)),'left':((0,-1),(-1,0))}[v]
col=np.zeros((len(P),3)); W=np.zeros(len(P)); best=np.zeros(len(P))
Pq=H+Nh*0.004
for v in('front','back','side','left'):
    z=np.load(f"warp-{name}-{'side' if v=='left' else v}.npz"); im=z['img'].astype(np.float32); m=np.minimum(z['mask'],z['rmask']); m=(m>127).astype(np.uint8)
    di=cv2.distanceTransform(m,cv2.DIST_L2,5)
    if name=='german' and v=='left': di[40:100,325:385]=0
    # Hintergrund mit Randfarbe füllen, damit am Umriss nichts Helles einblutet
    e=(di>5).astype(np.uint8); im=cv2.inpaint(im.astype(np.uint8),((1-e)*255*(cv2.dilate(m,np.ones((13,13)))>0)).astype(np.uint8),4,cv2.INPAINT_TELEA).astype(np.float32)
    ax,d=view(v); ax=np.array([*ax,0.]); d=np.array([*d,0.]); x=350+(H@ax)*1000/1.84; y=1050-H[:,2]*1000/1.84
    fac=-(Nh@d)*0.6-(Nl@d)*0.4; vis=np.ones(len(P),bool); cand=np.nonzero(fac>0.05)[0]; hitr=hm.ray.intersects_any(Pq[cand],np.tile(-d,(len(cand),1))); vis[:]=False; vis[cand[~hitr]]=True
    c=cv2.remap(im,x.astype(np.float32)[None]-0.5,y.astype(np.float32)[None]-0.5,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)[0] if len(x)<32000 else np.vstack([cv2.remap(im,x[i:i+30000].astype(np.float32)[None]-0.5,y[i:i+30000].astype(np.float32)[None]-0.5,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)[0] for i in range(0,len(x),30000)])
    dd=np.concatenate([cv2.remap(di,x[i:i+30000].astype(np.float32)[None],y[i:i+30000].astype(np.float32)[None],cv2.INTER_LINEAR)[0] for i in range(0,len(x),30000)])
    w=np.clip((fac-0.12)/0.88,0,1)**4*vis*np.clip((dd-2)/4,0,1)
    if v=='front': w=np.where((H[:,2]>1.55),np.clip((fac-0.25)/0.3,0,1)*vis*np.clip((dd-2)/4,0,1)*3+w,w)   # Gesicht: Vorderansicht gewinnt
    hc=cv2.cvtColor(c[None].clip(0,255).astype(np.uint8),cv2.COLOR_BGR2HSV)[0].astype(int); bgish=(hc[:,2]>222)&(hc[:,1]<14); w[bgish]=0
    # Haut aus der Zeichnung darf nicht auf Rumpf, Rock und Hemd landen
    sm=cv2.cvtColor(im.astype(np.uint8),cv2.COLOR_BGR2HSV); sk=((sm[...,0]>3)&(sm[...,0]<19)&(sm[...,1]>55)&(sm[...,1]<175)&(sm[...,2]>118)).astype(np.uint8); 
    if v in('side','left'): sk[:640]=np.maximum(sk[:640],0); 
    sk=cv2.dilate(cv2.morphologyEx(sk,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)),np.ones((13,13),np.uint8)); si=sk[np.clip(y.astype(int),0,1099),np.clip(x.astype(int),0,699)]>0
    zz=H[:,2]; xa=np.abs(H[:,0]); body=(zz>0.70)&(zz<1.30)&(xa<0.200+(1.30-zz)*0.17) if name=='roman' else ((zz>0.70)&(zz<1.02)&(xa<0.215+(1.05-zz)*0.13))|((zz>1.02)&(zz<1.50)&(np.hypot(H[:,0],H[:,1])>0.105))
    if v in('side','left') or name=='german': w[body&si]=0
    # am Rumpf seitlich nur Seitenansicht wenn wirklich frei
    col+=np.clip(c,0,255)*w[:,None]; W+=w
ok=W>0.004; col[ok]/=W[ok][:,None]; print('ungemalt',round(1-ok.mean(),3))
# Lücken: ähnlichste bemalte Punkte (gleiche Höhe zählt mehr, gleiche Ausrichtung ein wenig)
top=(name=='german')&(H[:,2]>1.735)
hv=cv2.cvtColor(col[None].clip(0,255).astype(np.uint8),cv2.COLOR_BGR2HSV)[0]; dark=hv[:,2]<128
K=np.hstack([H*np.array([1,1,2.0]),Nh*0.10]); 
for need,src in((~ok&~top,ok&(W>0.05)),(top&(~ok|(W<0.15)),ok&(W>0.05)&dark&(H[:,2]>1.62))):
    if not need.any(): continue
    o=np.nonzero(src)[0][::2]; tr=cKDTree(K[o]); d,j=tr.query(K[need],k=5,workers=-1); w=1/(d+1e-3)**2; col[need]=(col[o][j]*w[...,None]).sum(1)/w.sum(1,keepdims=True)
# Hände: alles, was nicht nach Haut aussieht, vom nächsten Hautpunkt der Hand nehmen
zz=H[:,2]; xa=np.abs(H[:,0]); hand=(xa>(.245 if name=='roman' else .234))&(zz<(1.0 if name=='roman' else .945))&(zz>.74); hc=cv2.cvtColor(col[None].clip(0,255).astype(np.uint8),cv2.COLOR_BGR2HSV)[0].astype(int); good=(hc[:,0]>4)&(hc[:,0]<19)&(hc[:,1]>45)&(hc[:,1]<170)&(hc[:,2]>75); src=np.nonzero(hand&good&(W>.05))[0]; need=hand&(~good|(W<.02)); d,j=cKDTree(np.hstack([H[src],Nh[src]*.01])).query(np.hstack([H[need],Nh[need]*.01]),k=12); col[need]=col[src][j].mean(1); print('Hand neu',need.sum())
if name=='roman': # Rockstoff: was nicht rot ist, vom nächsten roten Punkt
    hc=cv2.cvtColor(col[None].clip(0,255).astype(np.uint8),cv2.COLOR_BGR2HSV)[0].astype(int); rock=(zz>.655)&(zz<.925)&(xa<.235)&~((xa<.085)&(H[:,1]<-.10)); red=((hc[:,0]<7)|(hc[:,0]>171))&(hc[:,1]>125)&(hc[:,2]>55); src=np.nonzero(rock&red&(W>.08))[0][::2]; need=rock&(~red|(W<.03)); KK=lambda q:np.hstack([H[q]*[1,1,.7],Nh[q]*.03]); d,j=cKDTree(KK(src)).query(KK(need),k=4); col[need]=col[src][j[np.arange(len(j)),rngp.integers(0,4,len(j))]]; print('Rock neu',need.sum())
np.savez(name+TAG+'_baked.npz',V=V,F=F,N=N,uv=uv,ix=ix,H=H.astype(np.float32),col=col.astype(np.float32),ts=ts.astype(np.float32),ao=ao.astype(np.float32),Nh=Nh.astype(np.float32),W=W.astype(np.float32),vm=vm)
