import numpy as np, cv2, trimesh
U='input/'; S=1000 # px pro 1.84 m Höhe
box={'roman':(U+'roman-sheet.png',[(33,14,364,958),(458,16,176,953),(701,14,361,955)]),'german':(U+'german-sheet.png',[(27,22,326,898),(413,22,172,898),(655,21,329,900)])}
def cam(view): # Bildachse x als Raumvektor, Blickrichtung
    return {'front':((1,0,0),(0,1,0)),'side':((0,-1,0),(1,0,0)),'back':((-1,0,0),(0,-1,0))}[view] if view!='side' else ((0,-1,0),(1,0,0))
# Seitenbild: Mann schaut nach rechts, wir sehen seine rechte Seite (x<0 im Modell, da er nach −y schaut)
def render(V,F,N,view):
    ax,d=cam(view); ax=np.array(ax,float); d=np.array(d,float); m=trimesh.Trimesh(V,F,process=False)
    W=700; H=1100; u=(np.arange(W)-W/2)/S*1.84; z=(1050-np.arange(H))/S*1.84; U_,Z_=np.meshgrid(u,z); O=U_[...,None]*ax+Z_[...,None]*np.array([0,0,1])-d*2
    loc,ri,ti=m.ray.intersects_location(O.reshape(-1,3),np.tile(d,(W*H,1)),multiple_hits=False)
    img=np.zeros((H,W),np.uint8); mask=np.zeros((H,W),np.uint8); n=m.face_normals[ti]; sh=np.clip(0.35+0.65*(-(n@d))*0.6+0.4*n[:,2]*0.5,0,1); img.reshape(-1)[ri]=(sh*255).astype(np.uint8); mask.reshape(-1)[ri]=255
    return img,mask
def drawing(name,k):
    f,b=box[name]; im=cv2.imread(f); bg=np.median(np.concatenate([im[:8].reshape(-1,3),im[-8:].reshape(-1,3)]),axis=0); x,y,w,h=b[k]
    s=S/h; p=40; c=im[max(0,y-p):y+h+p,max(0,x-p):x+w+p]; M=np.array([[s,0,350-(x+w/2-max(0,x-p))*s],[0,s,1050-(y+h-max(0,y-p))*s]]); o=cv2.warpAffine(c,M,(700,1100),flags=cv2.INTER_CUBIC,borderValue=tuple(map(float,bg)))
    m=(np.abs(o.astype(int)-bg).max(axis=2)>18).astype(np.uint8)*255; m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); n,l,st,_=cv2.connectedComponentsWithStats(m); m=(l==1+st[1:,4].argmax()).astype(np.uint8)*255
    return o,m
if __name__=='__main__':
    rows=[]
    for name in('roman','german'):
        d=np.load(name+'_hi.npz'); r=[]
        for k,v in enumerate(('front','side','back')):
            img,mask=render(d['V'],d['F'],d['N'],v); dr,dm=drawing(name,k); ov=dr.copy(); cs,_=cv2.findContours(mask,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); cv2.drawContours(ov,cs,-1,(0,255,0),1)
            e=cv2.Canny(img,60,140); ov[e>0]=(0,255,255); r.append(ov); print(name,v,'IoU',round((np.minimum(mask,dm)>0).sum()/(np.maximum(mask,dm)>0).sum(),3))
        rows.append(np.hstack(r))
    cv2.imwrite('align.jpg',np.vstack(rows))
