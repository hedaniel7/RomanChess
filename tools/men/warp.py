# Verzieht jede Zeichnung weich so, dass ihr Umriss auf den Umriss des Modells fällt (Umriss-ICP + Thin-Plate-Spline)
import numpy as np, cv2, json, os
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
from align import render, drawing
def contour(m,step=6):
    cs,_=cv2.findContours(m,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); P=[];N=[]
    for c in cs:
        c=c[:,0].astype(float)
        if len(c)<60: continue
        k=5; t=np.roll(c,-k,0)-np.roll(c,k,0); n=np.stack([t[:,1],-t[:,0]],1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; P.append(c[::step]);N.append(n[::step])
    return np.vstack(P),np.vstack(N)
def sdf(m): return cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(255-m,cv2.DIST_L2,5)
def fit(mask,dm,marks,iters=10,skip=None):
    # Abbildung Modell-Pixel → Zeichnungs-Pixel
    A,An=contour(mask)
    if skip: x0,y0,x1,y1=skip; q=~((A[:,0]>x0)&(A[:,0]<x1)&(A[:,1]>y0)&(A[:,1]<y1)); A,An=A[q],An[q]
    B,Bn=contour(dm,2); L=np.array(marks,float).reshape(-1,4) if marks else np.zeros((0,4))
    f=lambda X:np.zeros_like(X)
    tree=cKDTree(np.hstack([B,Bn*40])); T0=None
    for i in range(iters+(8 if len(L) else 0)):
        j0=i<iters
        if i==iters: # Kopf neu: Handpunkte + Hals abwärts festhalten
            T0=A+f(A); far=A[:,1]>232; f=RBFInterpolator(np.vstack([A[far],L[:,:2]]),np.vstack([T0[far]-A[far],L[:,2:]-L[:,:2]]),kernel='thin_plate_spline',smoothing=20.0)
        k=i if j0 else i-iters+4; X=A+f(A); d,j=tree.query(np.hstack([X,An*40])); ok=d<(70-5*k if j0 else 22)
        T=B[j].copy()
        if not j0: ok|=far; T[far]=T0[far]
        S=A[ok]; T=T[ok]; sm=np.full(len(S),2000/(k+1))
        if not j0: S=np.vstack([S,L[:,:2]]); T=np.vstack([T,L[:,2:]]); sm=np.r_[sm,np.full(len(L),30.0)]
        f=RBFInterpolator(S,T-S,kernel='thin_plate_spline',smoothing=sm,neighbors=90)
    return f
def grid(f,W=700,H=1100,s=10):
    g=np.stack(np.meshgrid(np.arange(0,W+s,s),np.arange(0,H+s,s)),-1).astype(float); D=f(g.reshape(-1,2)).reshape(g.shape); D=cv2.resize(D.astype(np.float32),((W//s+1)*s,(H//s+1)*s),interpolation=cv2.INTER_LINEAR)
    # Gitterversatz der Größenänderung ausgleichen
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); G=(f(g.reshape(-1,2)).reshape(g.shape)).astype(np.float32); m1=cv2.remap(G,xx/s,yy/s,cv2.INTER_LINEAR); return xx+m1[...,0],yy+m1[...,1]
MARKS=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'marks.json'))) if True else {}
if __name__=='__main__':
    rows=[]
    for name in('roman','german'):
        d=np.load(name+'_hi.npz'); r=[]
        for k,v in enumerate(('front','side','back')):
            img,mask=render(d['V'],d['F'],d['N'],v); dr,dm=drawing(name,k); f=fit(mask,dm,MARKS.get(f'{name}-{v}'),skip=(418,100,470,128) if (name,v)==('roman','side') else None)
            mx,my=grid(f); w=cv2.remap(dr,mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); wm=cv2.remap(dm,mx,my,cv2.INTER_LINEAR)
            np.savez_compressed(f'warp-{name}-{v}.npz',img=w,mask=wm,render=img,rmask=mask); cv2.imwrite(f'r-{name}-{v}.png',img); cv2.imwrite(f'w-{name}-{v}.png',w)
            print(name,v,round((np.minimum(mask,wm)>127).sum()/(np.maximum(mask,wm)>127).sum(),3)); ov=w.copy(); e=cv2.Canny(img,60,140); ov[e>0]=(0,255,255); r.append(ov[20:1070,120:580])
        rows.append(np.hstack(r))
    cv2.imwrite('warp-roman.jpg',rows[0]); cv2.imwrite('warp-german.jpg',rows[1])
