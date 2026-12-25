# Menschen leicht machen: python3 lighten.py name [far]. Kämpfer mit 2048 px und etwa 30.000 Dreiecken, Reihe mit 1024 px und 5.000.
import json, os, sys, numpy as np
from paint import light, weights
from people import vnorm
from figures import FIG
name, FAR = sys.argv[1], 'far' in sys.argv; c = FIG[name]; d = np.load(f'work/{name}_skin.npz'); J = json.load(open(f'work/{name}_rig.json'))['joints']; head = np.array(J['head']); fur = name in ('eagle', 'priest'); os.makedirs('out', exist_ok=True); out = f'out/{name}' + ('_far' if FAR else '')
def fine(P): # Gesicht und Hände bleiben feiner
    w = np.ones(len(P)); w[P[:, 1] > head[1] - .02] = .6
    if not FAR:
        w[(P[:, 1] > head[1] - .04) & (P[:, 2] > head[2] + .02) & (np.abs(P[:, 0]) < .10)] = .05
        for s in 'LR': w[np.linalg.norm(P - np.array(J['mid1' + s]), axis=1) < .115] = .22
    return w
def grow(P): h = np.clip((P[:, 1] - head[1] + .06) / .04, 0, 1)[:, None]; return P * (1 - h) + (head + (P - head) * (1.25 if fur else 1.45)) * h   # der Kopf bekommt mehr Bild
A, B, T, uv = light(out, d['V'], d['F'], d['Fsrc'], c['src'], 5200 if FAR else c['lo'], 1024 if FAR else 2048, fine, grow); j, w = weights(A, B, d['V'], vnorm(d['V'], d['F'].astype(np.int64)), d['j'], d['w']); np.savez(out + '.npz', V=A, N=B, F=T, uv=uv, j=j, w=w)
