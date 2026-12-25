# Bilder der Ausrüstung aus Daniels Blättern in eine Textur legen
import cv2, numpy as np, os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/battle/')
A=cv2.imread('input/roman-gear.png'); B=cv2.imread('input/german-gear.png'); T=np.zeros((2048,2048,3),np.uint8)
def put(im,box,at,size,bg=True):
    x0,y0,x1,y1=box; p=6; c=im[y0-p:y1+p,x0-p:x1+p].copy(); b=np.median(im[:6].reshape(-1,3),0)
    if bg:
        m=((np.abs(c.astype(int)-b).max(2)<16)|((c.min(2)>205)&(c.max(2).astype(int)-c.min(2)<14))).astype(np.uint8); n,l,s,_=cv2.connectedComponentsWithStats(m); 
        edge=set(np.r_[l[0],l[-1],l[:,0],l[:,-1]])-{0}; m=np.isin(l,[e for e in edge if m[l==e].any()]).astype(np.uint8); m=cv2.dilate(m,np.ones((5,5),np.uint8)); c=cv2.inpaint(c,m*255,5,cv2.INPAINT_TELEA)
    c=c[p:-p,p:-p]; T[at[1]:at[1]+size[1],at[0]:at[0]+size[0]]=cv2.resize(c,size,interpolation=cv2.INTER_CUBIC)
put(A,(260,216,541,813),(0,0),(512,1024)); put(A,(577,218,859,797),(512,0),(512,1024)); put(B,(1006,211,1237,725),(1024,0),(512,1024)); put(B,(1241,211,1472,725),(1536,0),(512,1024))
put(A,(60,346,80,980),(0,1024),(64,1024),False); put(B,(1506,152,1520,905),(64,1024),(64,1024),False); put(A,(1031,440,1078,804),(128,1024),(128,1024)); put(A,(1019,273,1086,438),(256,1024),(128,512)); put(A,(1144,436,1206,812),(384,1024),(128,512)); put(B,(1088,790,1358,851),(512,1024),(512,128)); put(A,(58,275,81,345),(512,1152),(64,192),False); put(A,(361,455,449,563),(576,1152),(192,192),False); put(B,(1504,111,1521,148),(768,1152),(64,96),False)
put(B,(700,200,900,420),(1024,1024),(512,512),False)
# Metall etwas heller, damit das echte Licht darauf arbeitet
for (x,y,w,h),k in(((128,1024,128,1024),1.35),((576,1152,192,192),1.5)): T[y:y+h,x:x+w]=np.clip(T[y:y+h,x:x+w]*k,0,235)
cv2.imwrite(OUT+'gear.webp',T,[cv2.IMWRITE_WEBP_QUALITY,86])
