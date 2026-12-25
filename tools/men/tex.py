import numpy as np, cv2, sys
TAG='_far' if 'far' in sys.argv else ''; S=1024 if TAG else 2048
def full(ix,v,ch):
    a=np.zeros((S*S,ch),np.float32); a[ix]=v.reshape(-1,ch); return a.reshape(S,S,ch)
def pad(img,mask,n=10):
    # Ränder nach außen ziehen
    from scipy.ndimage import distance_transform_edt
    d,(iy,ixx)=distance_transform_edt(~mask,return_indices=True); return img[iy,ixx]
rng=np.random.default_rng(3)
for name in('roman','german'):
    z=np.load(name+TAG+'_baked.npz'); ix,H,col=z['ix'],z['H'],z['col'].copy(); hsv=cv2.cvtColor((col[None]).clip(0,255).astype(np.uint8),cv2.COLOR_BGR2HSV)[0].astype(np.float32); h,s,v=hsv.T; Z=H[:,2]; X=np.abs(H[:,0])
    metal=np.zeros(len(ix)); brass=np.zeros(len(ix)); skin=np.zeros(len(ix)); leather=np.zeros(len(ix))
    if name=='roman':
        arm=(X>0.21)&(Z<1.26)|(Z<0.70)&(Z>0.19); face=(Z>1.50)&(Z<1.72)
        metal=((s<78)&(Z>0.88)&~((X>0.24)&(Z<1.2))).astype(float); red=((h<6)|(h>172))&(s>110)
        brass=((h>9)&(h<30)&(s>=78)&(v>88)&~arm&~(face&(H[:,1]<-0.03)&(s<130)&(h<13))).astype(float)
        skin=(arm&(s>40)&~red).astype(float); skin=np.maximum(skin,(face&(h<15)&(s>50)&(v>70)&(brass==0)&(metal==0)).astype(float)); leather=((v<=88)&(h>4)&(h<25)&(s>50)&~arm).astype(float); leather=np.maximum(leather,(Z<0.19).astype(float)*0.8)
    else:
        head=Z>1.50; hand=(X>0.20)&(Z<0.93)&(Z>0.72); skin=((hand|(head&(v>105)))).astype(float); leather=((Z<0.17)|((Z>1.0)&(Z<1.13)&(h>4)&(h<25)&(s>60))).astype(float)
    M=np.stack([metal,brass,skin,leather],1); mask=np.zeros(S*S,bool); mask[ix]=True; mask=mask.reshape(S,S)
    m=pad(full(ix,M,4),mask); m=cv2.GaussianBlur(cv2.medianBlur((m*255).astype(np.uint8),5),(0,0),1.2).astype(np.float32)/255; met,bra,ski,lea=[m[...,i] for i in range(4)]
    c=pad(full(ix,col,3),mask)
    g=cv2.cvtColor(c.clip(0,255).astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32); low=cv2.GaussianBlur(g,(0,0),40)
    # gemalte Glanzlichter auf Metall dämpfen (macht später das echte Licht), Metall heller anlegen
    k=met[...,None]; flat=c*(np.clip(0.55*g+0.45*low,1,255)/np.clip(g,8,255))[...,None]; c=c*(1-k)+np.clip(flat*1.32+6,0,235)*k; k=bra[...,None]; c=c*(1-k)+np.clip(c*1.25,0,245)*k
    ao=pad(full(ix,z['ao'],1),mask)[...,0]; ao=np.clip((ao-0.05)/0.8,0,1)**0.7
    N=pad(full(ix,z['ts'],3),mask); 
    # Feinstruktur: Gewebe, Leder, Hammerspuren, Poren
    cloth=np.clip(1-met-bra-ski-lea,0,1); n1=cv2.GaussianBlur(rng.normal(size=(S,S)).astype(np.float32),(0,0),1.1); n1/=n1.std(); n2=cv2.GaussianBlur(rng.normal(size=(S,S)).astype(np.float32),(0,0),5); n2/=n2.std(); yy,xx=np.mgrid[0:S,0:S].astype(np.float32); weave=np.sin(xx*2*np.pi/4)*np.sin(yy*2*np.pi/4)
    if name=='german': hair=((full(ix,((Z>1.50)&(v<=105)).astype(float),1))[...,0]); hair=cv2.GaussianBlur(hair,(0,0),2)
    ht=cloth*(0.35*weave+0.35*n1)+lea*0.5*n1+met*(0.75*n2+0.08*n1)+ski*0.18*n1+lea*n2*1.2
    gx=cv2.Sobel(ht,cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(ht,cv2.CV_32F,0,1,ksize=3)/8
    N[...,0]-=gx*0.55; N[...,1]+=gy*0.55; N/=np.linalg.norm(N,axis=2,keepdims=True)
    c*= (1+cloth*0.035*n1+met*0.05*n2+lea*0.05*n1)[...,None]
    c*= (0.62+0.38*ao)[...,None]
    rough=cloth*0.93+lea*0.62+ski*(0.52 if name=='roman' else 0.62)+met*(0.36+0.05*n2)+bra*0.33; tot=cloth+lea+ski+met+bra; rough=np.clip(rough/np.maximum(tot,.3)+0.10*(1-ao),0.2,1); metal=np.clip(met*0.9+bra*0.95,0,1)
    cv2.imwrite(f'{name}{TAG}_color.png',c.clip(0,255).astype(np.uint8)); cv2.imwrite(f'{name}{TAG}_normal.png',((N[...,::-1]*0.5+0.5)*255).clip(0,255).round().astype(np.uint8)); cv2.imwrite(f'{name}{TAG}_orm.png',np.dstack([metal*255,rough*255,(0.25+0.75*ao)*255]).clip(0,255).astype(np.uint8))
    print(name,'ok',[round(float(x.mean()),3) for x in(met,bra,ski,lea,cloth)])
