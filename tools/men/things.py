# Pferde, Türme und besondere Waffen leicht machen und einpacken: python3 things.py [name …]
import json, os, sys, numpy as np, cv2
from scipy.spatial.transform import Rotation
from glb import Glb
from paint import light, weights
from people import vnorm
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/battle/'); os.makedirs('out', exist_ok=True)

def raw(src):
    """Punkte verschmolzen, in Rodins Einheiten (Höhe um die Mitte)."""
    I = json.load(open(src + '/info.json')); r = lambda k: np.fromfile(f'{src}/{k}.f32', '<f4').reshape(-1, I['attr'][k]).astype(np.float64); V, F = r('POSITION'), np.fromfile(src + '/index.u32', '<u4').reshape(-1, 3).astype(np.int64)
    _, first, inv = np.unique(np.round(V * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True); f = inv.ravel()[F]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); keys = [k[-1] for k in I['attr'] if k.startswith('JOINTS')]; jw = None
    if keys: J = np.hstack([r('JOINTS_' + k)[first] for k in keys]).round().astype(int); W = np.hstack([r('WEIGHTS_' + k)[first] for k in keys]); jw = J, W / W.sum(1, keepdims=True)
    return I, V[first], f[ok], F[ok], jw
def quats(v): return np.round(np.clip(v, -1, 1) * 32767).astype(np.int16)

class Pack(Glb):
    def paint(s, out, tex, small, q=(84, 80, 76)):
        ids = []
        for t, qq in zip(('color', 'normal', 'orm'), q):
            im = cv2.imread(f'{out}_{t}.png'); size = tex if t == 'color' else small; im = cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA) if im.shape[0] != size else im; cv2.imwrite(f'{out}_{t}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, qq]); ids.append(s.tex(f'{out}_{t}.webp'))
        s.j['materials'] = [{'name': os.path.basename(out), 'pbrMetallicRoughness': {'baseColorTexture': {'index': ids[0]}, 'metallicRoughnessTexture': {'index': ids[2]}}, 'normalTexture': {'index': ids[1]}, 'occlusionTexture': {'index': ids[2]}}]
        for k in ('extensionsUsed', 'extensionsRequired'): s.j.setdefault(k, []).append('KHR_mesh_quantization')
    def part(s, V, N, F, uv, jw=None):
        """Teilnetz: nur die benutzten Punkte."""
        u, inv = np.unique(F, return_inverse=True); V, N, uv, F = V[u].astype(np.float32), N[u], uv[u], inv.reshape(-1).astype(np.uint16); nq = np.zeros((len(V), 4), np.int8); nq[:, :3] = np.round(N * 127); nv = s.view(nq.tobytes(), 34962); s.j['bufferViews'][nv]['byteStride'] = 4; s.j['accessors'].append({'bufferView': nv, 'componentType': 5120, 'normalized': True, 'count': len(V), 'type': 'VEC3'}); na = len(s.j['accessors']) - 1
        a = {'POSITION': s.acc(V, 'VEC3', 34962), 'NORMAL': na, 'TEXCOORD_0': s.acc(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), 'VEC2', 34962, True)}
        if jw: j, w = jw[0][u], np.round(jw[1][u] * 255).astype(int); w[:, 0] += 255 - w.sum(1); a['JOINTS_0'] = s.acc(j.astype(np.uint8), 'VEC4', 34962); a['WEIGHTS_0'] = s.acc(w.astype(np.uint8), 'VEC4', 34962, True)
        s.j['meshes'].append({'primitives': [{'attributes': a, 'indices': s.acc(F, 'SCALAR', 34963), 'material': 0}]}); return len(s.j['meshes']) - 1
    def end(s, name): p = f'{OUT}{name}.glb'; s.save(p); print(name, os.path.getsize(p) // 1024, 'KB')

CLIPS = {'000023': 'idle', '000013': 'walk', '000010': 'trot', '000021': 'gallop', '000006': 'rear', '000001': 'strike', '000000': 'kick', '000020': 'death', '000022': 'hit', '000004': 'stop'}
def horse(name, src, k):
    """k = Maßstab. Skelett und Bewegungen von Rodin; die Größe wird in alles eingerechnet, Hufe auf dem Boden."""
    I, V, F, Fs, (J, W) = raw(src); n = .95 * k; ground = -V[:, 1].min() * n; P = V * n; head = P[:, 2].max()  # Rodin arbeitet in 1/0,95 der gepackten Einheiten
    fine = lambda p: np.where(p[:, 2] > .30 * k, .5, 1.); A, B, T, uv = light(f'out/{name}', P, F, Fs, src, 7000, 1024, fine); j, w = weights(A, B, P, vnorm(P, F), J, W); g = Pack(); g.paint(f'out/{name}', 1024, 512); g.part(A, B, T, uv, (j, w)); Q = I['joints']; first = 2
    g.j['nodes'] = [{'name': name, 'mesh': 0, 'skin': 0}, {'name': 'root', 'children': [first + i for i, q in enumerate(Q) if q['parent'] < 0]}]
    for i, q in enumerate(Q): t = np.array(q['t']) * k; d = {'name': q['name'], 'translation': (t + ([0, ground, 0] if q['parent'] < 0 else [0, 0, 0])).tolist(), 'rotation': q['r']}; ch = [first + c for c, o in enumerate(Q) if o['parent'] == i]; g.j['nodes'].append({**d, **({'children': ch} if ch else {})})
    # Bindung aus der Knotenkette, in Metern
    pos = []
    for i, q in enumerate(Q):
        t, r = np.array(q['t']) * k, Rotation.from_quat(q['r'])
        if q['parent'] >= 0: a, b = pos[q['parent']]; t, r = a + b.apply(t), b * r
        pos.append((t, r))
    m = np.zeros((len(Q), 4, 4), np.float32)
    for i, (t, r) in enumerate(pos): R = r.inv().as_matrix(); m[i, :3, :3] = R.T; m[i, 3, :3] = -R @ t; m[i, 3, 3] = 1   # spaltenweise abgelegt
    g.j['skins'] = [{'joints': list(range(first, first + len(Q))), 'inverseBindMatrices': g.acc(m.reshape(-1, 16), 'MAT4'), 'skeleton': 1}]; g.j['animations'] = []
    for c in I['clips']:
        nm = CLIPS[c['name'][-6:]]; tr = c['tracks']; t = np.array(tr['0:rotation']['t']); step = 2; pick = np.unique(np.r_[np.arange(0, len(t), step), len(t) - 1]); a = {'name': nm, 'channels': [], 'samplers': []}; time = g.acc(t[pick].astype(np.float32).reshape(-1, 1), 'SCALAR'); g.j['accessors'][time].update(min=[float(t[0])], max=[float(t[-1])])
        for key, v in tr.items():
            i, path = key.split(':'); i = int(i); val = np.array(v['v']); 
            if path == 'translation' and i: continue
            if path == 'rotation':
                val = val.reshape(-1, 4)[pick] / (32767 if np.abs(val).max() > 1.5 else 1)
                for q in range(1, len(val)): val[q] *= -1 if val[q] @ val[q - 1] < 0 else 1
                out = g.acc(quats(val), 'VEC4', None, True)
            else: out = g.acc((val.reshape(-1, 3)[pick] * k + [0, ground, 0]).astype(np.float32), 'VEC3')
            a['samplers'].append({'input': time, 'output': out, 'interpolation': 'LINEAR'}); a['channels'].append({'sampler': len(a['samplers']) - 1, 'target': {'node': first + i, 'path': path}})
        g.j['animations'].append(a)
    back = (np.abs(P[:, 0]) < .03) & (np.abs(P[:, 2] + .06 * k) < .10 * k); seat = [0, float(np.percentile(P[back][:, 1], 90) + ground), -.055 * k]; g.j['nodes'][0]['extras'] = {'seat': np.round(seat, 3).tolist(), 'half': round(float(P[(np.abs(P[:, 2]) < .1) & (P[:, 1] > .0)][:, 0].max()), 3), 'nose': round(float(head), 3)}; print(name, g.j['nodes'][0]['extras'])
    g.j['scenes'][0]['nodes'] = [0, 1]; g.end(name)

def tower(name, src, k, xin, turn=0, stakes=None):
    """Räder als eigene Knoten, damit sie rollen. xin = ab hier gehört es zum Rad. stakes = Pfahlreihe, die vorn und hinten fehlt."""
    _, V, F, Fs, _ = raw(src)
    if turn: V = V * [-1, 1, -1]
    xm = np.abs(V[:, 0]).max(); hubs = []
    for sx in (1, -1):
        for sz in (1, -1): q = V[(V[:, 0] * sx > xm - .10) & (V[:, 2] * sz > 0) & (V[:, 1] < -.35)]; lo, hi = q.min(0), q.max(0); hubs.append((sx, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, (hi[1] - lo[1]) / 2))
    if stakes: # seitliche Pfähle kopieren und um 90 Grad drehen
        C = V[F].mean(1); m = (C[:, 1] > stakes[0]) & (np.abs(C[:, 0]) > stakes[1]) & (np.abs(C[:, 2]) < stakes[2]); f = F[m]; u, inv = np.unique(f, return_inverse=True); V = np.vstack([V, V[u] @ np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]]) * [stakes[3], 1, stakes[4]]]); F = np.vstack([F, inv.reshape(-1, 3) + len(V) - len(u)]); Fs = np.vstack([Fs, Fs[m]])
    P = V * k; ground = -P[:, 1].min(); P[:, 1] += ground; A, B, T, uv = light(f'out/{name}', P, F, Fs, src, 9000, 1024); C = A[T].mean(1); g = Pack(); g.paint(f'out/{name}', 1024, 512); left = np.ones(len(T), bool); nodes = []
    for i, (sx, y, z, r) in enumerate(hubs):
        y, z, r = y * k + ground, z * k, r * k; m = (C[:, 0] * sx > xin * k) & (np.hypot(C[:, 1] - y, C[:, 2] - z) < r + .012); left &= ~m; nodes.append({'name': f'wheel{i}', 'mesh': g.part(A - [0, y, z], B, T[m], uv), 'translation': [0, y, z], 'extras': {'r': round(r, 4)}})
    g.j['nodes'] = [{'name': name, 'mesh': g.part(A, B, T[left], uv), 'children': [1, 2, 3, 4]}] + nodes; g.j['scenes'][0]['nodes'] = [0]; print(name, 'Räder', [int(r * 1000) for *_, r in hubs], 'Größe', np.ptp(P, 0).round(2)); g.end(name)

def item(name, src, k, count, at, tex=512, slim=1.):
    """Einzelteil in der Hand: at = Höhe in Rodins Einheiten, die im Ursprung (Griff) liegen soll. slim = schmaler machen."""
    _, V, F, Fs, _ = raw(src); P = (V - [0, at, 0]) * k * [slim, 1, slim]; A, B, T, uv = light(f'out/{name}', P, F, Fs, src, count, 1024); g = Pack(); g.paint(f'out/{name}', tex, tex // 2); g.part(A, B, T, uv); g.j['nodes'] = [{'name': name, 'mesh': 0}]; g.j['scenes'][0]['nodes'] = [0]; print(name, 'von', P[:, 1].min().round(3), 'bis', P[:, 1].max().round(3)); g.end(name)

ALL = {
    'horse_roman': lambda n: horse(n, 'roman-horse', 1.10), 'horse_german': lambda n: horse(n, 'germanic-horse', 1.12),
    'tower_roman': lambda n: tower(n, 'roman-tower', 1.12, .545, turn=1), 'tower_german': lambda n: tower(n, 'germanic-tower', 1.08, .605, stakes=(.655, .50, .50, 1., 1.)),
    'eagle': lambda n: item(n, 'roman-eagle', .235, 3200, -.93), 'staff': lambda n: item(n, 'germanic-staff', .98, 1200, .18, slim=.62),
}
if __name__ == '__main__':
    for n in sys.argv[1:] or ALL: ALL[n](n)
