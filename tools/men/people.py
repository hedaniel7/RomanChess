# Urbild → Meter, Füße auf dem Boden, y oben, Blick +z. Gleiche Orte werden zu einem Punkt verschmolzen.
import json, sys, numpy as np
from figures import FIG
from scipy.spatial import cKDTree

def people(name, base='.'):
    c = FIG[name]; d = f"{base}/{c['src']}/"; I = json.load(open(d + 'info.json')); r = lambda k: np.fromfile(d + k + '.f32', '<f4').reshape(-1, I['attr'][k]).astype(np.float64)
    V, F = r('POSITION'), np.fromfile(d + 'index.u32', '<u4').reshape(-1, 3).astype(np.int64); nm = [j['name'] for j in I['joints']]
    keys = [k[-1] for k in I['attr'] if k.startswith('JOINTS')]; J = np.hstack([r('JOINTS_' + k) for k in keys]).round().astype(int); W = np.hstack([r('WEIGHTS_' + k) for k in keys]); W /= W.sum(1, keepdims=True)
    P = {j['name']: np.linalg.inv(np.array(j['ibm']).reshape(4, 4).T)[:3, 3] for j in I['joints']}
    if 'relabel' in c:
        old = {k: p.copy() for k, p in P.items()}; to = {}
        for true, was in c['relabel'].items():
            for q in '123':
                if was: P[true + q] = old[was + q]; to[nm.index(was + q)] = nm.index(true + q)
        J = np.vectorize(lambda i: to.get(i, i))(J)
        for b in c['mirror']: P['Left' + b] = old['Right' + b] * [-1, 1, 1]
    g = V[:, 1].min(); s = c['head'] / (P['Head'][1] - g); mid = np.array([P['Hips'][0], g, 0]); V = (V - mid) * s; P = {k: (p - mid) * s for k, p in P.items()}
    if 'pinky' in c:
        for q, dy in zip('123', (.03, 0, -.02)): P['LeftHandPinky' + q] = np.array(c['pinky']) + [0, dy, 0]
    key = np.round(V * 20000).astype(np.int64); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); f = inv[F]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    full = np.zeros((len(u), len(nm))); np.put_along_axis(full, J[first], 0, 1); 
    for k in range(J.shape[1]): np.add.at(full, (np.arange(len(u)), J[first, k]), W[first, k])
    return dict(V=V[first], F=f[ok], tri=np.nonzero(ok)[0], uv=r('TEXCOORD_0')[F[ok]], N0=r('NORMAL'), Fsrc=F[ok], P=P, W=full, names=nm, scale=s, **{k: v for k, v in c.items()})
def vnorm(V, F):
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; fn = np.cross(b - a, c - a); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], fn)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-15)
