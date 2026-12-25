# Leichte Fassung + Skelett → GLB in public/battle/: python3 pack.py name [far]
import json, os, sys, numpy as np, cv2
from glb import Glb
O = json.load(open('work/order.json')); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/battle/'); name = sys.argv[1]; TAG = '_far' if 'far' in sys.argv else ''
d = np.load(f'out/{name}{TAG}.npz'); r = json.load(open(f'work/{name}_rig.json')); g = Glb(); tex = 1024 if TAG else 2048
for t, q in (('color', 84), ('normal', 82), ('orm', 78)):
    im = cv2.imread(f'out/{name}{TAG}_{t}.png'); s = tex // 2 if t == 'orm' or (TAG and t == 'normal') else tex; im = cv2.resize(im, (s, s), interpolation=cv2.INTER_AREA) if im.shape[0] != s else im; cv2.imwrite(f'out/{name}{TAG}_{t}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])
c, n, o = [g.tex(f'out/{name}{TAG}_{t}.webp') for t in ('color', 'normal', 'orm')]
g.j['materials'] = [{'name': name, 'doubleSided': bool(r['long']), 'pbrMetallicRoughness': {'baseColorTexture': {'index': c}, 'metallicRoughnessTexture': {'index': o}}, 'normalTexture': {'index': n}, 'occlusionTexture': {'index': o}}]
V, F = d['V'].astype(np.float32), d['F'].astype(np.uint16 if len(d['V']) < 65536 else np.uint32); W = np.round(d['w'] * 255).astype(int); W[:, 0] += 255 - W.sum(1); nq = np.zeros((len(V), 4), np.int8); nq[:, :3] = np.round(d['N'] * 127); nv = g.view(nq.tobytes(), 34962); g.j['bufferViews'][nv]['byteStride'] = 4; g.j['accessors'].append({'bufferView': nv, 'componentType': 5120, 'normalized': True, 'count': len(V), 'type': 'VEC3'}); na = len(g.j['accessors']) - 1
g.j['meshes'] = [{'primitives': [{'attributes': {'POSITION': g.acc(V, 'VEC3', 34962), 'NORMAL': na, 'TEXCOORD_0': g.acc(np.round(np.clip(d['uv'], 0, 1) * 65535).astype(np.uint16), 'VEC2', 34962, True), 'JOINTS_0': g.acc(d['j'].astype(np.uint8), 'VEC4', 34962), 'WEIGHTS_0': g.acc(W.astype(np.uint8), 'VEC4', 34962, True)}, 'indices': g.acc(F.reshape(-1), 'SCALAR', 34963), 'material': 0}]}]
for k in ('extensionsUsed', 'extensionsRequired'): g.j.setdefault(k, []).append('KHR_mesh_quantization')
ib = np.tile(np.eye(4, dtype=np.float32), (len(O), 1, 1))
for k, b in enumerate(O): ib[k, 3, :3] = -np.array(r['joints'][b])
g.j['nodes'] = [{'name': name, 'mesh': 0, 'skin': 0, 'extras': {'tips': r['tips'], 'scale': r['scale'], 'long': r['long']}}, {'name': 'root', 'children': list(range(2, 2 + len(O)))}] + [{'name': b, 'translation': r['joints'][b]} for b in O]
g.j['skins'] = [{'joints': list(range(2, 2 + len(O))), 'inverseBindMatrices': g.acc(ib.reshape(-1, 16), 'MAT4'), 'skeleton': 1}]; g.j['scenes'][0]['nodes'] = [0, 1]; p = f'{OUT}{name}{TAG}.glb'; g.save(p); print(name + TAG, len(F), 'Dreiecke', os.path.getsize(p) // 1024, 'KB')
