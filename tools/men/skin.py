# Skelett und Gewichte für die Rodin-Leute: python3 skin.py name …   (Arbeitsordner: entpackte Urbilder, Ergebnis work/name_skin.npz)
# Rodins Gelenke stimmen gut, seine Gewichte ziehen aber die Brust am Arm mit. Deshalb: Gelenke übernehmen, Gewichte neu.
# Was zum Arm gehört, entscheidet der Weg auf der Haut: von der Hand aus kommt man erst über die Achsel zur Brust.
import json, sys, numpy as np, trimesh
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from people import people, vnorm
from figures import FIG

ORDER = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head'] + [b + s for s in 'LR' for b in ('clav', 'up', 'lo', 'tw', 'hand', 'ind1', 'ind2', 'mid1', 'mid2', 'rin1', 'rin2', 'lit1', 'lit2', 'thu', 'thu2')] + [b + s for s in 'LR' for b in ('th', 'ca', 'fo', 'ba')] + ['skFL', 'skFR', 'skBL', 'skBR']
IDX = {b: i for i, b in enumerate(ORDER)}; SIDE = {'L': ('Left', 1), 'R': ('Right', -1)}
ARM = ('up', 'lo', 'tw', 'hand', 'ind1', 'ind2', 'mid1', 'mid2', 'rin1', 'rin2', 'lit1', 'lit2', 'thu', 'thu2')
FINGER = [('ind', 'Index'), ('mid', 'Middle'), ('rin', 'Ring'), ('lit', 'Pinky')]
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
unit = lambda v: v / np.linalg.norm(v)

def joints(m):
    """Gelenke in Metern (y oben, Blick +z, links = +x)."""
    P = m['P']; k = P['Head'][1] / 1.585; J = {}
    chain = lambda y, names: (lambda q: np.array([np.interp(y, q[:, 1], q[:, 0]), y, np.interp(y, q[:, 1], q[:, 2])]))(np.array(sorted([P[n] for n in names], key=lambda p: p[1])))
    trunk = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
    for b, y in (('pelvis', .985), ('spine1', 1.07), ('spine2', 1.19), ('spine3', 1.32), ('neck', 1.50)): J[b] = chain(y * k, trunk); J[b][0] = 0
    J['head'] = P['Head'].copy(); J['head'][0] = 0
    for s, (S, sg) in SIDE.items():
        E, A, H = P[S + 'ForeArm'], P[S + 'Arm'], P[S + 'Hand']; J['lo' + s] = E; J['hand' + s] = H; J['up' + s] = E + unit(A - E) * .275 * k; J['clav' + s] = np.array([sg * .03, J['up' + s][1] + .02, J['spine3'][2]]); J['tw' + s] = (E + H) / 2
        leg = [S + 'UpLeg', S + 'Leg', S + 'Foot']; J['th' + s] = chain(.93 * k, leg) if P[S + 'UpLeg'][1] > .93 * k else np.array([P[S + 'UpLeg'][0], .93 * k, P[S + 'UpLeg'][2]]); J['ca' + s] = chain(.505 * k, leg); J['fo' + s] = P[S + 'Foot'].copy(); t = P[S + 'ToeBase']; J['ba' + s] = np.array([t[0], .028, t[2] - .01])
        for q in 'FB': J[f'sk{q}{s}'] = np.array([sg * .10, .965 * k, J['pelvis'][2] + (.05 if q == 'F' else -.05)])
    return J, k

def hand(m, J, s, V, own):
    """Handrahmen, Fingergelenke. d = zu den Knöcheln, K = Zeigefinger → kleiner Finger, n = zur Handfläche."""
    S, sg = SIDE[s]; P = m['P']; H = J['hand' + s]; F1 = {f: np.mean([P[f'{S}Hand{r}{q}'] for q in (1, 2, 3)], 0) for f, r in FINGER}; d = unit((F1['mid'] + F1['rin']) / 2 - H)
    K = F1['lit'] - F1['ind']; K = unit(K - d * (K @ d)); n = np.cross(d, K) * 1.0; n = n if n[0] * sg < 0 else -n
    dom = m['W'].argmax(1); nm = m['names']; near = own; out = {}
    for f, r in FINGER:
        ids = [nm.index(f'{S}Hand{r}{q}') for q in (1, 2, 3)]; q = V[np.isin(dom, ids) & own]; 
        if len(q) < 30 or (f == 'lit' and m['P'][f'{S}Hand{r}2'][1] == m.get('pinky', (0, -1))[1]): c0 = (F1[f] - H) @ K; q = V[own & (np.abs((V - H) @ K - c0) < .007) & ((V - H) @ d > .10)]
        L = np.percentile((q - H) @ d, 99); c = np.percentile((q - H) @ K, 50); p = []
        for u in (.50 * L, .735 * L):
            z = V[near & (np.abs((V - H) @ d - u) < .006) & (np.abs((V - H) @ K - c) < .007)]; h = (z - H) @ n if len(z) else np.array([0.]); p.append(H + d * u + K * c + n * (h.min() + h.max()) / 2)
        out[f] = dict(L=L, c=c, j=p)
    return d, K, n, out

def caps(V, F, N, W, m, keep, cut, o4, w4, l):
    e = lambda f: np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); have = {(int(a), int(b)) for a, b in e(F[keep])}; rim = {}
    for a, b in e(F[keep]):
        a, b = int(a), int(b)
        if (b, a) not in have: rim[b] = a      # Rand läuft gegen die Fläche
    cutv = set(np.unique(F[cut]).tolist()); newV, newF, newS = [], [], []; seen = set(); src = dict(zip(F.reshape(-1).tolist(), m['Fsrc'].reshape(-1).tolist()))
    for a0 in list(rim):
        if a0 in seen or a0 not in cutv: continue
        loop = [a0]; seen.add(a0)
        while rim.get(loop[-1]) not in (None, a0) and rim[loop[-1]] not in seen and len(loop) < 4000: loop.append(rim[loop[-1]]); seen.add(loop[-1])
        if len(loop) < 3 or rim.get(loop[-1]) != a0: continue
        if np.ptp(V[loop], 0).max() > .14: continue
        ci = len(V) + len(newV); newV.append(V[loop].mean(0))
        for q in range(len(loop)): a, b = loop[q], loop[(q + 1) % len(loop)]; newF.append((a, b, ci)); newS.append((src[a], src[a], src[a])); 
        newV[-1] = (newV[-1], loop[0])
    if not newV: return V, F, N, W, m, keep, o4, w4, l
    C = np.array([p for p, _ in newV]); near = [q for _, q in newV]; print('Deckel', len(newV)); m = dict(m); m['Fsrc'] = np.vstack([m['Fsrc'], newS]); V2 = np.vstack([V, C]); F2 = np.vstack([F, newF])
    return V2, F2, np.vstack([N, N[near]]), None, m, np.r_[keep, np.ones(len(newF), bool)], np.vstack([o4, o4[near]]), np.vstack([w4, w4[near]]), np.r_[l, l[near]]

def skin(name):
    m = people(name); V, F = m['V'], m['F']; N = vnorm(V, F); J, k = joints(m); n = len(V); c = m; P = m['P']; x, y, z = V.T
    W = np.zeros((n, len(ORDER))); add = lambda b, w: W.__setitem__((slice(None), IDX[b]), W[:, IDX[b]] + w)
    # Klebestellen zwischen Ärmel und Robe auftrennen
    cutF = np.ones(len(F), bool); outer = np.zeros(n, bool)
    if 'gap' in c: g = np.array(c['gap']); outer = np.abs(x) > np.interp(y, g[:, 0], g[:, 1]) - .035 * ss(.045, .08, z) * (y < .86); low = (y < g[-1, 0]) & (y > g[0, 0]); f = outer[F]; cutF = ~((f.any(1) & ~f.all(1)) & low[F].all(1)); print('aufgetrennt', (~cutF).sum())
    E = F[cutF]; e = np.vstack([E[:, [0, 1]], E[:, [1, 2]], E[:, [2, 0]]]); G = coo_matrix((np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    # Rumpf nach Höhe; ein Brustpanzer bleibt am Stück und biegt sich nur am Gürtel
    b0 = c.get('stiff'); ys = [J[b][1] for b in ('pelvis', 'spine1', 'spine2', 'spine3')]
    if b0: a = [ss(b0 - .07, b0 - .03, y), ss(b0 - .04, b0, y), ss(b0 - .01, b0 + .06, y)]
    else: a = [ss(ys[0] + .01, ys[1] + .02, y), ss(ys[1] + .02, ys[2] + .02, y), ss(ys[2] + .02, ys[3] + .02, y)]
    T = np.stack([1 - a[0], a[0] * (1 - a[1]), a[0] * a[1] * (1 - a[2]), a[0] * a[1] * a[2]], 1); T /= T.sum(1, keepdims=True)
    hd = ss(.35, .65, m['W'][:, m['names'].index('Head')]); nk = np.clip(m['W'][:, m['names'].index('Neck')] * 1.6, 0, 1) * (1 - hd) * (y > J['neck'][1] - .03); T *= (1 - hd - nk).clip(0, 1)[:, None]
    for i, b in enumerate(('pelvis', 'spine1', 'spine2', 'spine3')): W[:, IDX[b]] = T[:, i]
    W[:, IDX['head']] = hd; W[:, IDX['neck']] = nk; rig = {}
    for s, (S, sg) in SIDE.items():
        Sh, El, Ha = J['up' + s], J['lo' + s], J['hand' + s]; ax = unit(El - Sh); fx = unit(Ha - El); st = (V - Sh) @ ax
        src = np.argsort(np.linalg.norm(V - P[S + 'HandMiddle3'], axis=1))[:6]; D = dijkstra(G, directed=False, indices=src, min_only=True); D = np.where(np.isfinite(D), D, 9)
        ring = (st > .06) & (st < .22) & (np.linalg.norm(np.cross(V - Sh, ax), axis=1) < .12) & (x * sg > Sh[0] * sg); DS = np.median((D + st)[ring])
        arm = ss(-.055, .065, st) * (1 - ss(DS + .02, DS + .10, D + st)) * ss(abs(Sh[0]) - .040, abs(Sh[0]) + .012, x * sg); arm = np.maximum(arm, 1 - ss(.34 * k, .42 * k, D))
        cl = ss(-.17, -.02, st) * (1 - arm) * ss(1.25 * k, 1.36 * k, y) * ss(.05, .13, x * sg) * .55 * (1 - hd)
        W *= (1 - arm)[:, None]; W *= (1 - cl)[:, None]; add('clav' + s, cl * (1 - arm)); 
        # entlang des Arms: Oberarm, Unterarm (Drehung verteilt), Hand
        L = np.linalg.norm(Ha - El); u = (V - El) @ fx; bis = unit(ax + fx); q = (V - El) @ bis; lo = ss(-.045, .045, q); wh = ss(L - .035, L + .02, u); tw = ss(.05, L - .02, u) * (1 - wh)
        add('up' + s, arm * (1 - lo)); fw = np.zeros((n, len(ORDER))); fw[:, IDX['hand' + s]] = wh; fw[:, IDX['tw' + s]] = tw; fw[:, IDX['lo' + s]] = 1 - wh - tw
        d, K, nn, fin = hand(m, J, s, V, D < .24 * k); h = V - Ha; uu, kk = h @ d, h @ K; big = (wh > .5) & (arm > .5); RW = m['W']; nm = m['names']
        t1, t2 = [RW[:, [nm.index(f'{S}HandThumb{q}') for q in Q]].sum(1) for Q in ((1,), (2, 3))]; th = ss(.35, .65, t1 + t2) * big; ip = ss(-.006, .008, (V - P[S + 'HandThumb2']) @ unit(P[S + 'HandThumb3'] - P[S + 'HandThumb2'])) * th
        cs = [fin[f]['c'] for f, _ in FINGER]; edge = [-1.] + [(cs[i] + cs[i + 1]) / 2 for i in range(3)] + [1.]; tot = np.zeros(n); part = []
        for i, (f, _) in enumerate(FINGER):
            j1, j2 = [(q - Ha) @ d for q in fin[f]['j']]; w1, w2 = ss(j1 - .012, j1 + .010, uu), ss(j2 - .007, j2 + .007, uu); soft = .0008 + .0035 * (1 - w2); g = ss(edge[i] - soft, edge[i] + soft, kk) * (1 - ss(edge[i + 1] - soft, edge[i + 1] + soft, kk)); part.append((f, g, w1, w2)); tot += g
        hw = fw[:, IDX['hand' + s]].copy(); rest = hw.copy()
        for f, g, w1, w2 in part: g = g / np.maximum(tot, 1e-6); w1 = np.minimum(w1, hw); w2 = np.minimum(w2, w1); fw[:, IDX[f + '1' + s]] = (w1 - w2) * g * (1 - th); fw[:, IDX[f + '2' + s]] = w2 * g * (1 - th); rest -= w1 * g
        fw[:, IDX['hand' + s]] = rest.clip(0) * (1 - th); fw[:, IDX['thu' + s]] = th - ip; fw[:, IDX['thu2' + s]] = ip; fw /= fw.sum(1, keepdims=True); W += fw * (arm * lo)[:, None]
        for f, _ in FINGER: J[f + '1' + s], J[f + '2' + s] = fin[f]['j']
        J['thu' + s], J['thu2' + s] = P[S + 'HandThumb1'], P[S + 'HandThumb2']; mc = np.mean([fin[f]['j'][0] for f in ('mid', 'rin')], 0)
        rig['grip' + s] = mc - d * .0145 + nn * .026; rig['kno' + s] = mc; rig['tip' + s] = Ha + d * fin['mid']['L'] + K * fin['mid']['c']; rig['axis' + s] = K * -1.0; rig['toe' + s] = np.array([J['ba' + s][0], .02, V[(y < .06) & (x * sg > 0)][:, 2].max() - .01])
    # Beine und Rock. Bein ist, was von außen verdeckt ist und dessen Fläche vom Beinknochen wegzeigt; unter dem Saum alles.
    hem, belt = c['hem'], c['belt']; t = trimesh.Trimesh(V, F, process=False); low = np.nonzero((y > hem - .02) & (y < belt) & (W[:, [i for i, b in enumerate(ORDER) if b[:-1] in ARM]].sum(1) < .3))[0]
    rad = V[low] * [1, 0, 1] - [0, 0, J['pelvis'][2]]; rad /= np.linalg.norm(rad, axis=1, keepdims=True); hid = t.ray.intersects_any(V[low] + N[low] * .0015 + rad * .002, rad)
    def axis(yy, s): q = np.array([J['fo' + s], J['ca' + s], J['th' + s]]); return np.stack([np.interp(yy, q[:, 1], q[:, i]) for i in (0, 2)], 1)
    leg = np.zeros(n, bool); off = np.stack([V[low][:, [0, 2]] - axis(y[low], s) for s in 'LR']); near = np.linalg.norm(off, axis=2).argmin(0); o = off[near, np.arange(len(low))]; r = np.linalg.norm(o, axis=1); face = (N[low][:, [0, 2]] * o).sum(1) / (r + 1e-9); leg[low[hid & (face > .15) & (r < (.072 if c.get('long') else .125))]] = True; leg[y < hem - .02] = True
    # Ausreißer glätten
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = ((A + A.T) > 0).astype(np.float64); Dg = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)); A = Dg @ A; l = leg.astype(float)
    for _ in range(6): l = np.where((y > hem - .02) & (y < belt), A @ l, l)
    l = ss(.35, .65, l); B = np.zeros((n, len(ORDER))); lf = ss(-.02, .02, x)
    for s, w in (('L', lf), ('R', 1 - lf)):
        th, ca, fo, ba = J['th' + s], J['ca' + s], J['fo' + s], J['ba' + s]; up_ = ss(th[1] + .06, th[1] - .05, y); kn = ss(-.06, .06, (V - ca) @ unit((ca - th) / np.linalg.norm(ca - th) + (fo - ca) / np.linalg.norm(fo - ca))); an = ss(fo[1] + .035, fo[1] - .03, y + np.clip(z - fo[2], 0, .2) * -.35); bb = ss(ba[2] - .025, ba[2] + .02, z) * an
        B[:, IDX['pelvis']] += w * (1 - up_); B[:, IDX['th' + s]] = w * up_ * (1 - kn); B[:, IDX['ca' + s]] = w * up_ * kn * (1 - an); B[:, IDX['fo' + s]] = w * up_ * kn * (an - bb); B[:, IDX['ba' + s]] = w * up_ * kn * bb
    armw = W[:, [i for i, b in enumerate(ORDER) if b[:-1] in ARM]].sum(1); body = (y < belt + .02) & (armw < .5)
    top = J['pelvis'][1] + (.02 if not c.get('stiff') else -.01); sk = ss(0, .17 if not c.get('long') else .24, top - y); fr = ss(-.075, .075, z - J['pelvis'][2]); R = np.zeros((n, len(ORDER))); lf2 = ss(-.06, .06, x)
    for b, w in (('skFL', fr * lf2), ('skFR', fr * (1 - lf2)), ('skBL', (1 - fr) * lf2), ('skBR', (1 - fr) * (1 - lf2))): R[:, IDX[b]] = w * sk
    below = R * (1 - l)[:, None] + B * l[:, None]; W[body] = W[body] * (1 - below[body].sum(1, keepdims=True)) + below[body]
    # Übergänge weich, Finger scharf
    fing = W[:, [IDX[b + s] for s in 'LR' for b in ('hand', 'ind1', 'ind2', 'mid1', 'mid2', 'rin1', 'rin2', 'lit1', 'lit2', 'thu', 'thu2')]].sum(1) > .02
    for _ in range(5): W2 = A @ W; W = np.where(fing[:, None], W, W * .4 + W2 * .6)
    W /= W.sum(1, keepdims=True); o4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o4, 1); w4 /= w4.sum(1, keepdims=True)
    # Verdecktes Bein unter langem Kleid weg: es würde beim Gehen durch den Stoff stechen
    drop = np.zeros(len(F), bool)
    if c.get('long'): dl = (l > .5) & (y > hem + .13); drop = dl[F].all(1)
    keep = cutF & ~drop
    if 'gap' in c: # lose Fetzen an der Schnittkante
        kf = np.nonzero(keep)[0]; f = F[kf]; g = np.vstack([f[:, [0, 1]], f[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(g)), (g[:, 0], g[:, 1])), (n, n)), directed=False); cnt = np.bincount(lab[f[:, 0]], minlength=lab.max() + 1); keep[kf[cnt[lab[f[:, 0]]] < 700]] = False
        aw = W[:, [i for i, b in enumerate(ORDER) if b[:-1] in ARM]].sum(1)[f]; keep[kf[(np.ptp(aw, 1) > .45) & (y[f].max(1) < 1.13)]] = False   # was Ärmel und Robe noch verbindet
    if 'gap' in c: V, F, N, W, m, keep, o4, w4, l = caps(V, F, N, W, m, keep, ~cutF, o4, w4, l)
    print(name, 'Bein', leg.sum(), 'weg', (~keep).sum())
    np.savez(f'work/{name}_skin.npz', V=V, F=F[keep], Fsrc=m['Fsrc'][keep], N=N, j=o4, w=w4, leg=l)
    json.dump({'side': c['side'], 'scale': k, 'long': bool(c.get('long')), 'joints': {b: np.round(J[b], 4).tolist() for b in ORDER}, 'tips': {a: np.round(b, 4).tolist() for a, b in rig.items()}}, open(f'work/{name}_rig.json', 'w'))
json.dump(ORDER, open('work/order.json', 'w'))
for a in sys.argv[1:] or FIG: skin(a)
