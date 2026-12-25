# Ausgewählte CC0-Bewegungen auf unser Skelett übertragen → public/battle/clips.json und clips.bin. Braucht clips.npz (motions.py) und work/legionary_rig.json (skin.py).
import json, os, numpy as np
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/battle/')
def q_of(R):
    from scipy.spatial.transform import Rotation as r; q=r.from_matrix(R.reshape(-1,3,3)).as_quat(); return q.reshape(*R.shape[:-2],4)
def minrot(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
CL={'walk':'walk','cautious':'walk-cautious','back':'walk-backwards','jog':'jog','deathA':'death-a','deathB':'death-b','deathC':'death-c','deathD':'death-d','deathSpin':'death-spin-rm','thrust':'spear-thrust','slash':'one-hand-slash-combo','swordA':'sword-attack','kick':'kick-breach','idle':'idle-a','idleSword':'idle-sword','cheer':'cheer-one-arms','hurt':'idle-hurt','tired':'tired-hunched','injured':'walk-injured','victory':'victory','knock':'hit-knockback-rm','sprint':'sprint','stagger':'hit-knockback','kneel':'kneel'}
MAP={'pelvis':'pelvis','spine1':'spine_01','spine2':'spine_02','spine3':'spine_03','neck':'neck_01','head':'head'}
for s in 'LR':
    l=s.lower(); MAP.update({'clav'+s:'clavicle_'+l,'up'+s:'upperarm_'+l,'lo'+s:'lowerarm_'+l,'hand'+s:'hand_'+l,'th'+s:'thigh_'+l,'ca'+s:'calf_'+l,'fo'+s:'foot_'+l,'ba'+s:'ball_'+l})
def clips():
    d=np.load('clips.npz'); nm=list(d['names']); R0=d['rest']; rig=json.load(open('work/legionary_rig.json')); rig={**rig['joints'],**rig['tips']}; T=lambda b:np.array([rig[b][0],-rig[b][2],rig[b][1]]) # zurück nach z-oben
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
clips()
