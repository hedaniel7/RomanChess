# fertige Männer als GLB mit Skelett + ausgewählte Bewegungen als kompakte Datei
import numpy as np, json, cv2, sys, os
from scipy.spatial import cKDTree
from glb import Glb, yup
ORDER=json.load(open('order.json')); OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/battle/')
def man(n,tag='',tex=2048,q=(86,82,80)):
    z=np.load(f'{n}{tag}_baked.npz'); g=Glb(); w=np.load(n+'_w.npz'); rig=json.load(open(n+'_rig.json'))['joints']
    for (t,qq) in zip(('color','normal','orm'),q):
        im=cv2.imread(f'{n}{tag}_{t}.png'); s=tex//2 if t=='orm' else tex; im=cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA) if im.shape[0]!=s else im; cv2.imwrite(f'{n}{tag}_{t}.webp',im,[cv2.IMWRITE_WEBP_QUALITY,qq])
    c,nn,o=[g.tex(f'{n}{tag}_{t}.webp') for t in('color','normal','orm')]
    g.j['materials']=[{'name':n,'pbrMetallicRoughness':{'baseColorTexture':{'index':c},'metallicRoughnessTexture':{'index':o}},'normalTexture':{'index':nn},'occlusionTexture':{'index':o}}]
    V,N=z['V'],z['N']; i=cKDTree(np.hstack([w['V'],w['N']*.015])).query(np.hstack([V,N*.015]))[1]; J=w['j'][i].astype(np.uint8); W=np.round(w['w'][i]*255).astype(int); W[:,0]+=255-W.sum(1); W=W.astype(np.uint8)
    F=z['F'].astype(np.uint16 if len(V)<65536 else np.uint32); nq=np.zeros((len(N),4),np.int8); nq[:,:3]=np.round(yup(N)*127); 
    nv=g.view(nq.tobytes(),34962); g.j['bufferViews'][nv]['byteStride']=4; g.j['accessors'].append({'bufferView':nv,'componentType':5120,'normalized':True,'count':len(N),'type':'VEC3'}); na=len(g.j['accessors'])-1
    uvq=np.round(np.clip(z['uv'],0,1)*65535).astype(np.uint16)
    g.j['meshes']=[{'primitives':[{'attributes':{'POSITION':g.acc(yup(V).astype(np.float32),'VEC3',34962),'NORMAL':na,'TEXCOORD_0':g.acc(uvq,'VEC2',34962,True),'JOINTS_0':g.acc(J,'VEC4',34962),'WEIGHTS_0':g.acc(W,'VEC4',34962,True)},'indices':g.acc(F.reshape(-1),'SCALAR',34963),'material':0}]}]
    g.j.setdefault('extensionsUsed',[]).append('KHR_mesh_quantization'); g.j.setdefault('extensionsRequired',[]).append('KHR_mesh_quantization')
    ib=np.tile(np.eye(4,dtype=np.float32),(len(ORDER),1,1)); 
    for k,b in enumerate(ORDER): ib[k,3,:3]=-np.array(rig[b])
    g.j['nodes']=[{'name':n,'mesh':0,'skin':0},{'name':'root','children':list(range(2,2+len(ORDER)))}]+[{'name':b,'translation':rig[b]} for b in ORDER]
    g.j['skins']=[{'joints':list(range(2,2+len(ORDER))),'inverseBindMatrices':g.acc(ib.reshape(-1,16),'MAT4'),'skeleton':1}]; g.j['nodes'][0]['extras']={'tips':{k:rig[k] for k in('tipL','tipR','toeL','toeR','knoL','knoR')}}
    g.j['scenes'][0]['nodes']=[0,1]; g.save(f'{OUT}{n}{tag}.glb'); import os; print(n+tag,len(F),'Dreiecke',os.path.getsize(f'{OUT}{n}{tag}.glb')//1024,'KB')
def q_of(R):
    from scipy.spatial.transform import Rotation as r; q=r.from_matrix(R.reshape(-1,3,3)).as_quat(); return q.reshape(*R.shape[:-2],4)
def minrot(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
CL={'walk':'walk','cautious':'walk-cautious','back':'walk-backwards','jog':'jog','deathA':'death-a','deathB':'death-b','deathC':'death-c','deathD':'death-d','deathSpin':'death-spin-rm','thrust':'spear-thrust','slash':'one-hand-slash-combo','swordA':'sword-attack','kick':'kick-breach','idle':'idle-a','idleSword':'idle-sword','cheer':'cheer-one-arms','hurt':'idle-hurt','tired':'tired-hunched','injured':'walk-injured','victory':'victory','knock':'hit-knockback-rm','sprint':'sprint','stagger':'hit-knockback','kneel':'kneel'}
MAP={'pelvis':'pelvis','spine1':'spine_01','spine2':'spine_02','spine3':'spine_03','neck':'neck_01','head':'head'}
for s in 'LR':
    l=s.lower(); MAP.update({'clav'+s:'clavicle_'+l,'up'+s:'upperarm_'+l,'lo'+s:'lowerarm_'+l,'hand'+s:'hand_'+l,'th'+s:'thigh_'+l,'ca'+s:'calf_'+l,'fo'+s:'foot_'+l,'ba'+s:'ball_'+l})
def clips():
    d=np.load('clips.npz'); nm=list(d['names']); R0=d['rest']; rig=json.load(open('roman_rig.json'))['joints']; T=lambda b:np.array([rig[b][0],-rig[b][2],rig[b][1]]) # zurück nach z-oben
    A={b:np.eye(3) for b in MAP}; S=lambda b:R0[nm.index(b)][:3,3]
    for s in 'LR':
        l=s.lower()
        for b,c in(('up','lo'),('lo','hand')): A[b+s]=minrot(T(c+s)-T(b+s),S(MAP[c+s])-S(MAP[b+s]))
        A['hand'+s]=minrot(T('kno'+s)-T('hand'+s),S('middle_01_'+l)-S('hand_'+l))
        for b,c in(('th','ca'),('ca','fo')): A[b+s]=minrot(T(c+s)-T(b+s),S(MAP[c+s])-S(MAP[b+s]))
    k=T('pelvis')[2]/S('pelvis')[2]; print('Maßstab',k); head={'bones':list(MAP),'clips':{}}; blob=b''
    for out,src in CL.items():
        M=d['c_'+src]; qs=[]
        for b,sn in MAP.items():
            i=nm.index(sn); Rr=R0[i][:3,:3]; Rr=Rr/np.linalg.norm(Rr,axis=0); R=M[:,i,:3,:3]; R=R/np.linalg.norm(R,axis=1,keepdims=True); D=R@Rr.T@A[b]; q=q_of(D); q=np.stack([q[:,0],q[:,2],-q[:,1],q[:,3]],1)
            for t in range(1,len(q)):
                if q[t]@q[t-1]<0: q[t]*=-1
            qs.append(q)
        q=np.round(np.stack(qs,1)*32767).astype(np.int16); p=(M[:,nm.index('pelvis'),:3,3]-S('pelvis'))*k; p=np.round(np.stack([p[:,0],p[:,2],-p[:,1]],1)*10000).clip(-32767,32767).astype(np.int16)
        head['clips'][out]={'n':len(M),'at':len(blob)}; blob+=p.tobytes()+q.tobytes()
    json.dump(head,open(OUT+'clips.json','w'),separators=(',',':')); open(OUT+'clips.bin','wb').write(blob); print('Bewegungen',len(CL),len(blob)//1024,'KB')
if __name__=='__main__':
    import os; os.makedirs(OUT,exist_ok=True); man('roman'); man('german'); man('roman','_far',1024,(82,78,76)); man('german','_far',1024,(82,78,76)); clips()
