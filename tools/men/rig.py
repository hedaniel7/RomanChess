# Skelett + Gewichte. Koordinaten: Blender (z oben, schaut −y); rechts = −x.
import bpy, numpy as np, json
from scipy.spatial import cKDTree
J={ # Gelenke für die linke Seite (x>0) bzw. Mitte
 'roman':dict(pelvis=(0,.02,1.0),spine1=(0,.03,1.08),spine2=(0,.035,1.20),spine3=(0,.04,1.33),neck=(0,.04,1.53),head=(0,-.005,1.62),top=(0,0,1.80),clav=(.03,.03,1.46),up=(.185,.045,1.43),lo=(.272,.055,1.165),hand=(.318,.018,.935),fin1=(.334,.005,.848),fin2=(.326,.004,.818),tip=(.287,.0,.795),thu=(.292,-.022,.900),thut=(.29,-.044,.84),th=(.10,.02,.955),ca=(.128,.035,.52),fo=(.147,.065,.115),ba=(.160,-.06,.03),toe=(.168,-.13,.02)),
 'german':dict(pelvis=(0,.02,1.0),spine1=(0,.03,1.09),spine2=(0,.035,1.20),spine3=(0,.04,1.33),neck=(0,.04,1.53),head=(0,.0,1.62),top=(0,0,1.80),clav=(.03,.03,1.46),up=(.185,.04,1.43),lo=(.247,.045,1.17),hand=(.300,-.03,.945),fin1=(.322,-.05,.845),fin2=(.308,-.052,.812),tip=(.262,-.055,.768),thu=(.275,-.075,.90),thut=(.262,-.085,.83),th=(.10,.02,.965),ca=(.133,.02,.50),fo=(.157,.07,.115),ba=(.172,-.07,.03),toe=(.18,-.14,.02))}
SEG=[('pelvis','spine1'),('spine1','spine2'),('spine2','spine3'),('spine3','neck'),('neck','head'),('head','top')]
LIMB=[('clav','up'),('up','lo'),('lo','hand'),('hand','fin1'),('fin1','fin2'),('fin2','tip'),('thu','thut'),('th','ca'),('ca','fo'),('fo','ba'),('ba','toe')]
# Fingergrenzen quer zur Hand (nach vorn = Daumenseite, in −y) und Spitzenhöhe: Zeige-, Mittel-, Ring-, kleiner Finger
FING={'roman':dict(lit=(-.044,-.023,.813),rin=(-.023,-.005,.795),mid=(-.005,.0125,.790),ind=(.0125,.037,.796)),'german':dict(lit=(.002,.0265,.800),rin=(.0265,.046,.777),mid=(.046,.071,.762),ind=(.071,.102,.762))}
ORDER=['pelvis','spine1','spine2','spine3','neck','head']+[b+s for s in 'LR' for b in('clav','up','lo','tw','hand','ind1','ind2','mid1','mid2','rin1','rin2','lit1','lit2','thu','thu2')]+[b+s for s in 'LR' for b in('th','ca','fo','ba')]+['skFL','skFR','skBL','skBR','apron']+[f'lam{k}{s}' for s in 'LR' for k in(2,3,4,5)]
IDX={b:i for i,b in enumerate(ORDER)}
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
for name in('roman','german'):
    j=J[name]; d=np.load(name+'_vis.npz'); V,F=d['V'],d['F']
    P={}
    for a,b in SEG: P[a]=(j[a],j[b])
    for s,sg in(('L',1),('R',-1)):
        for a,b in LIMB: P[a+s]=((j[a][0]*sg,)+j[a][1:],(j[b][0]*sg,)+j[b][1:])
    bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('m'); me.from_pydata(V.tolist(),[],F.tolist()); o=bpy.data.objects.new('m',me); bpy.context.collection.objects.link(o)
    ad=bpy.data.armatures.new('a'); ar=bpy.data.objects.new('a',ad); bpy.context.collection.objects.link(ar); bpy.context.view_layer.objects.active=ar; bpy.ops.object.mode_set(mode='EDIT')
    for b,(h,t) in P.items():
        if b[:-1] in('fin1','fin2','thu'): continue
        e=ad.edit_bones.new(b); e.head=h; e.tail=t if b[:-1]!='hand' else P['fin2'+b[-1]][1]
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); ar.select_set(True); bpy.context.view_layer.objects.active=ar
    r=bpy.ops.object.parent_set(type='ARMATURE_AUTO'); W=np.zeros((len(V),len(ORDER))); gn={g.index:g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        for g in v.groups: W[v.index,IDX[gn[g.group]]]=g.weight
    print(name,'Gewichte',r,'ohne',(W.sum(1)<1e-4).sum())
    miss=W.sum(1)<1e-4
    if miss.any(): q=cKDTree(V[~miss]).query(V[miss])[1]; W[miss]=W[~miss][q]
    W/=W.sum(1,keepdims=True)
    x,y,z=V.T; ax=np.abs(x)
    def set_all(m,w): # m 0..1 Maske → ersetzt anteilig
        global W; W=W*(1-m)[:,None]+w*m[:,None]
    def one(b): e=np.zeros((len(V),len(ORDER))); e[:,IDX[b]]=1; return e
    # Kopf samt Helm steif
    hz=1.60 if name=='roman' else 1.585; m=ss(hz-.03,hz+.01,z+np.clip(-(y+.02),0,.1)*(.9 if name=='roman' else .5)); set_all(m,one('head'))
    # Rumpf darf nicht am Arm hängen und umgekehrt: Handbereich nur Armknochen
    t0=np.clip((z-.95)/.15,0,1); thr=(.245*(1-t0)+.21*t0) if name=='roman' else (.234*(1-t0)+.195*t0); armline=(ax>thr)&(z<1.10)&(z>.74); legset=[IDX[b+s] for b in('th','ca','fo','ba') for s in 'LR']+[IDX['pelvis'],IDX['spine1'],IDX['spine2'],IDX['spine3']]
    for s,sg in(('L',1),('R',-1)):
        a=armline&(x*sg>0)
        # Handgelenk/Unterarm geometrisch: glatt entlang der Achse
        h=np.array(P['hand'+s][0]); e=np.array(P['lo'+s][0]); f=np.array(P['fin1'+s][0]); ad_=(h-e); L=np.linalg.norm(ad_); t=((V-e)@ad_)/L; w=np.zeros((len(V),len(ORDER))); wh=ss(L-.035,L+.02,t); tw=ss(.05,L-.02,t)*(1-wh); w[:,IDX['hand'+s]]=wh; w[:,IDX['tw'+s]]=tw; w[:,IDX['lo'+s]]=1-wh-tw
        # Finger: hinter der Knöchellinie
        hd=(np.array(P['fin1'+s][0])-h); hl=np.linalg.norm(hd); hd/=hl; u=(V-h)@hd; w1=ss(hl-.012,hl+.010,u); f2=np.array(P['fin2'+s][0]); td=np.array(P['fin2'+s][1])-f2; u2=(V-f2)@(td/np.linalg.norm(td)); w2=ss(-.008,.010,u2)*w1
        k0=np.array(P['thu'+s][0]); k1=np.array(P['thu'+s][1]); kd=k1-k0; kl=np.linalg.norm(kd); ku=(V-k0)@(kd/kl); kr=np.linalg.norm(V-k0-ku[:,None]*(kd/kl),axis=1); f1=f; fr=np.abs((x-f1[0])*sg) # Abstand zur Knöchelebene
        inner=(-(x-f1[0])*sg); th=(1-ss(.013,.021,kr))*ss(-.022,.004,ku)*(z<.93)
        gap=(.304 if name=='roman' else .284-(.87-z)*.3); inn=ax<gap; bot=.832 if name=='roman' else .802; th=np.where(z<.878,(inn&(z>bot)).astype(float),th*ss(.0,.012,gap+.012-ax+ (z-.878)*.6))
        lat=-y; tot=np.zeros(len(V)); G=[]
        for k,(n0,(l0,l1,zt)) in enumerate(FING[name].items()): # weiche Grenze an der Wurzel, scharfe an der Spitze
            soft=.0012+.004*(1-w2); lo_=ss(l0-soft,l0+soft,lat) if n0!='lit' else 1.; hi_=1-ss(l1-soft,l1+soft,lat) if n0!='ind' else 1.; g=lo_*hi_; tot+=g; G.append((n0,g))
        for n0,g in G: g=g/np.maximum(tot,1e-6); w[:,IDX[n0+'1'+s]]=(w1-w2)*(1-th)*g; w[:,IDX[n0+'2'+s]]=w2*(1-th)*g
        t2=th*ss(-.004,.008,ku-kl*.52); hh=w[:,IDX['hand'+s]].copy(); w[:,IDX['hand'+s]]=np.clip(hh-w1,0,1)*(1-th); w[:,IDX['thu'+s]]=th-t2; w[:,IDX['thu2'+s]]=t2; w/=w.sum(1,keepdims=True)+1e-9
        W[a]=w[a]
        # Unterarm oberhalb: Drehung verteilen
        up=(~armline)&(x*sg>0)&(z>=1.0)&(W[:,IDX['lo'+s]]>.05); g=W[up,IDX['lo'+s]]; q=ss(.05,L-.02,t[up]); W[up,IDX['tw'+s]]+=g*q; W[up,IDX['lo'+s]]=g*(1-q)
        # Beine und Rumpf nie am Arm
        b=(~armline)&(z<1.02); 
        for bn in('up','lo','tw','hand'): W[b,IDX[bn+s]]=0
    W[armline][:,legset]=0
    # Rock: vorn/hinten eigene Knochen, folgen später nur dem Bein, das sie wirklich anstößt
    hem=.655 if name=='roman' else .675; top=.98 if name=='roman' else 1.04
    rad=np.hypot(ax,y-.02); legr=np.minimum(np.hypot(x-.125,y-.03),np.hypot(x+.125,y-.03))
    skirt=(z>hem-.012)&(z<top+.06)&~armline
    if name=='german': legin=np.zeros(len(V),bool)
    # Bein innen (unterhalb Saum) bleibt Bein; Rockfläche außen
    low=ss(0,.16,top-z); fr=ss(-.07,.07,-(y-.01)); lf=ss(-.05,.05,x); w=np.zeros((len(V),len(ORDER)))
    w[:,IDX['skFL']]=fr*lf; w[:,IDX['skFR']]=fr*(1-lf); w[:,IDX['skBL']]=(1-fr)*lf; w[:,IDX['skBR']]=(1-fr)*(1-lf); w*=low[:,None]; w[:,IDX['pelvis']]+=1-low
    m=skirt.astype(float)*ss(top+.06,top+.0,z); set_all(m,w)
    if name=='roman':
        # Bauchgurt-Schürze pendelt, Hüftplatten und Gürtel steif am Becken
        ap=(ax<.078)&(y<-.105)&(z<1.045)&(z>.76)&(y<-.118-(1.0-z)*.05); m=ap*ss(1.045,1.0,z); print('Schürze',int(ap.sum())); set_all(m,one('apron'))
        pl=(z>.945)&(z<1.10)&~ap&~armline; e=one('pelvis'); m=pl*ss(.93,.96,z)*.85; set_all(m,e)
        # Schienenpanzer: Reifen biegen kaum
        tor=(z>1.09)&(z<1.40)&(ax<.185)&~armline&((ax<.155)|(np.abs(y-.02)>.09)); c=ss(1.10,1.36,z); w=np.zeros((len(V),len(ORDER))); w[:,IDX['spine1']]=1-ss(.0,.45,c); w[:,IDX['spine3']]=ss(.45,1,c); w[:,IDX['spine2']]=1-w[:,IDX['spine1']]-w[:,IDX['spine3']]; set_all(tor*.9,w)
        # Brust- und Rückenplatten hängen nie am Arm
        cp=(z>1.05)&(z<1.45)&~armline&((ax<.158)|((ax<.185)&(z<1.27))); 
        for bn in('up','lo','tw','hand','clav'):
            for s in 'LR': W[cp,IDX[bn+s]]=0
        W/=np.maximum(W.sum(1,keepdims=True),1e-6); z0=W.sum(1)<.5; W[z0]=0; W[z0,IDX['spine3']]=1
        # Schulterplatten: jede Platte ganz an einem Knochen
        lines=[((.19,1.52),(.15,1.42)),((.23,1.483),(.145,1.40)),((.257,1.44),(.175,1.378)),((.273,1.39),(.197,1.352)),((.28,1.345),(.225,1.323))]
        def below(l): # >0 = unter der Kante (zum Arm hin)
            (x0,z0),(x1,z1)=l; nx,nz=(z0-z1),-(x0-x1); n=np.hypot(nx,nz); return ((ax-x0)*nx+(z-z0)*nz)/n
        D=[below(l) for l in lines]; reg=(z>1.31)&(ax>.10)&(D[4]<.003)
        idx=sum((d>0).astype(int) for d in D[:4]) # 0 Kragen,1..4
        for s,sg in(('L',1),('R',-1)):
            side=reg&(x*sg>0)
            for k in range(5):
                q=side&(idx==k)&((k>0)|(z>1.44)|(ax<.15)); W[q]=0; W[q,IDX['spine3'] if k==0 else IDX[f'lam{k+1}{s}']]=1
                if k==0: W[q,IDX['spine3']]=.75; W[q,IDX['clav'+s]]=.25
    else:
        st=(x>.0)&(x<.09)&(y<-.10)&(z<1.0) # Gürtelende hängt lose
        fr_=y<-(.128+(1.0-z)*.01); print('Gürtelende',int((st&fr_).sum()))
    # begrenzen auf 4 Einflüsse
    o4=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,o4,1); w4/=w4.sum(1,keepdims=True); tr=cKDTree(V)
    out={'joints':{}}
    for b in ORDER:
        if b in P: p=P[b][0]
        elif b.startswith('tw'): p=tuple((np.array(P['lo'+b[-1]][0])+np.array(P['hand'+b[-1]][0]))/2)
        elif b[:3] in('ind','mid','rin','lit'): # Drehpunkt in der Mitte des Fingers, auf Höhe der Knöchel bzw. des Mittelgelenks
            q=P['fin'+b[3]+b[-1]][0]; l0,l1,zt=FING[name][b[:3]]; z0=q[2]+(zt-FING[name]['mid'][2])*(.35 if b[3]=='1' else .6); p=(q[0],-(l0+l1)/2,z0)
        elif b.startswith('thu2'): p=tuple(np.array(P['thu'+b[-1]][0])*.48+np.array(P['thu'+b[-1]][1])*.52)
        elif b.startswith('sk'): p=((.10 if b[3]=='L' else -.10),(-.03 if b[2]=='F' else .07),1.0)
        elif b=='apron': p=(0,-.135,1.04)
        else: p=P['up'+b[-1]][0]
        out['joints'][b]=[round(float(p[0]),4),round(float(p[2]),4),round(float(-p[1]),4)]  # → y oben, schaut +z
    for s in 'LR':
        t=P['fin1'+s][0]; out['joints']['kno'+s]=[t[0],t[2],-t[1]]; t=P['fin2'+s][1]; out['joints']['tip'+s]=[t[0],t[2],-t[1]]; t=P['ba'+s][1]; out['joints']['toe'+s]=[t[0],t[2],-t[1]]
    json.dump(out,open(name+'_rig.json','w')); np.savez(name+'_w.npz',j=o4,w=w4,V=V,N=d['N'],W=W.astype(np.float32)); print(name,'ok')
json.dump(ORDER,open('order.json','w'))
