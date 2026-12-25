# Vom feinen Rodin-Netz zur leichten Fassung: vereinfachen, neu abwickeln, Farbe, Relief und Glanz umbacken.
import ctypes, json, os, subprocess, numpy as np, cv2, trimesh, xatlas, bpy
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree
from people import vnorm
HERE = os.path.dirname(os.path.abspath(__file__)); ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p); unit = lambda a: a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-12)
if not os.path.exists('rast.so'): subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', 'rast.so', HERE + '/rast.c', '-lm'], check=True)
R = ctypes.CDLL('./rast.so')

def tangents(p, uv, n):
    """Tangenten so, wie three.js sie ohne eigene Tangenten rechnet (glTF zählt v nach unten)."""
    q0, q1 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; w = np.stack([uv[..., 0], 1 - uv[..., 1]], 2); u0, u1 = w[:, 1] - w[:, 0], w[:, 2] - w[:, 0]; fn = np.cross(q0, q1); q1p, q0p = np.cross(q1, n), np.cross(n, q0); sg = np.sign((fn * n).sum(1))[:, None]
    T = (q1p * u0[:, :1] + q0p * u1[:, :1]) * sg; B = (q1p * u0[:, 1:] + q0p * u1[:, 1:]) * sg; k = 1 / np.sqrt(np.maximum((T ** 2).sum(1), (B ** 2).sum(1)) + 1e-24)[:, None]; return T * k, B * k

def light(out, V, F, Fs, src, count, S, fine=None, grow=None):
    """V, F feines Netz, Fs dessen Ecken in Rodins Zählung. fine(P) = Gewicht je Punkt beim Vereinfachen (klein bleibt fein), grow(P) = fürs Abwickeln verzerrte Punkte.
    Schreibt out_color/normal/orm.png (R Metall, G Rauheit, B Verschattung nach cv2-Zählung) und gibt Punkte, Normalen, Dreiecke, uv zurück."""
    far = S <= 1024; UV = np.fromfile(src + '/TEXCOORD_0.f32', '<f4').reshape(-1, 2).astype(np.float64); F = F.astype(np.int64); N = vnorm(V, F); hm = trimesh.Trimesh(V, F, process=False); rng = np.random.default_rng(1); C = V[F].mean(1); fn = np.nan_to_num(np.array(hm.face_normals))
    # Nie sichtbares Inneres weg
    seen = np.zeros(len(F), bool)
    for _ in range(40): q = unit(fn + unit(rng.normal(size=(len(F), 3))) * .999); t = np.nonzero(~seen)[0]; seen[t] = ~hm.ray.intersects_any(C[t] + fn[t] * .0006, q[t])
    vis = np.zeros(len(V), bool); vis[F[seen]] = True; keep = vis[F].any(1)
    # Vereinfachen
    bpy.ops.wm.read_factory_settings(use_empty=True); u, inv = np.unique(F[keep], return_inverse=True); me = bpy.data.meshes.new('m'); me.from_pydata(V[u].tolist(), [], inv.reshape(-1, 3).tolist()); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    w = fine(V[u]) if fine else np.ones(len(u)); g = o.vertex_groups.new(name='keep')
    for v in np.unique(w): g.add(np.nonzero(w == v)[0].tolist(), float(v), 'REPLACE')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, count / keep.sum()); m.vertex_group = 'keep'; m.vertex_group_factor = 1.; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); me = o.data; me.calc_loop_triangles()
    LV = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', LV); LV = LV.reshape(-1, 3); LF = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', LF); LF = LF.reshape(-1, 3); LN = vnorm(LV, LF)
    # Abwickeln
    VS = grow(LV) if grow else LV; at = xatlas.Atlas(); at.add_mesh(VS.astype(np.float32), LF.astype(np.uint32), LN.astype(np.float32)); co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.2; po = xatlas.PackOptions(); po.padding = 4 if far else 6; po.resolution = S; po.bilinear = True; at.generate(co, po); vm, T, uv = at[0]
    uv = uv * (1 / max(at.width, at.height) * .999 if uv.max() > 1.5 else 1.); A, B, T = LV[vm], LN[vm], T.astype(np.int32); print(out, len(F), '→', len(T), 'Dreiecke,', at.chart_count, 'Inseln, Auslastung %.2f' % at.utilization)
    tid = np.empty(S * S, np.int32); bar = np.empty(S * S * 3, np.float32); px = (uv * S).astype(np.float32); R.rast(len(T), ptr(T), ptr(px), S, ptr(tid), ptr(bar)); ix = np.nonzero(tid >= 0)[0]; t = tid[ix]; b = bar.reshape(-1, 3)[ix]; f = T[t]; Q = (A[f] * b[..., None]).sum(1); Ql = (B[f] * b[..., None]).sum(1); Ql[np.linalg.norm(Ql, axis=1) < 1e-6] = [0, 1, 0]; Ql = unit(Ql)
    # Zu jedem Bildpunkt die Stelle auf dem feinen Netz
    H = Q.copy(); tri = np.full(len(Q), -1); E = .05 if far else .03; loc, ri, ti = hm.ray.intersects_location(Q + Ql * E, -Ql, multiple_hits=True); d = np.linalg.norm(loc - Q[ri], axis=1) + np.where((fn[ti] * Ql[ri]).sum(1) > .25, 0, .05); ok = d < E; loc, ri, ti, d = loc[ok], ri[ok], ti[ok], d[ok]; q = np.lexsort((d, ri)); r = ri[q]; first = np.r_[True, r[1:] != r[:-1]]; H[r[first]] = loc[q][first]; tri[r[first]] = ti[q][first]
    mi = np.nonzero(tri < 0)[0]; tri[mi] = cKDTree(np.hstack([C, fn * .02])).query(np.hstack([Q[mi], Ql[mi] * .02]))[1]; bc = trimesh.triangles.points_to_barycentric(V[F[tri]], H); bc = np.clip(np.nan_to_num(bc, nan=1 / 3), 0, 1); bc /= bc.sum(1, keepdims=True); Nh = unit((N[F[tri]] * bc[..., None]).sum(1)); su = (UV[Fs[tri]] * bc[..., None]).sum(1)
    def take(name, k): # Rodins Bild dort abtasten, vorher passend zur kleineren Größe weichzeichnen
        img = cv2.imread(f'{src}/{name}.png'); img = cv2.GaussianBlur(img, (0, 0), k) if k > .3 else img; h, w = img.shape[:2]; mx, my = (su[:, 0] * w - .5).astype(np.float32), (su[:, 1] * h - .5).astype(np.float32); return np.concatenate([cv2.remap(img, mx[None, i:i + 30000], my[None, i:i + 30000], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0] for i in range(0, len(mx), 30000)]).astype(np.float32)
    col = take('color', 1.6 if far else .7); orm = take('orm', 1.2 if far else .4); nm = take('normal', 0)[:, ::-1] / 127.5 - 1
    # Rodins Relief in Weltrichtungen, dann in den neuen Bildraum
    TT, BB = tangents(V[F[tri]], UV[Fs[tri]], Nh); Nd = unit(TT * nm[:, :1] + BB * nm[:, 1:2] + Nh * nm[:, 2:]); bad = ((Nd * Ql).sum(1) < .05) | ~np.isfinite(Nd).all(1); Nd[bad] = Nh[bad]; bad = (Nd * Ql).sum(1) < .05; Nd[bad] = Ql[bad]
    TT, BB = tangents(A[f], uv[f].astype(np.float64), Ql); M = np.stack([TT, BB, Ql], 2); G = np.einsum('nji,nj->ni', M, Nd); ts = unit(np.linalg.solve(np.einsum('nji,njk->nik', M, M) + np.eye(3) * 1e-6, G[..., None])[..., 0])
    # weiche Verschattung, an den Ecken der leichten Fassung gerechnet
    ao = np.zeros(len(A))
    for _ in range(64): ao += ~hm.ray.intersects_any(A + B * .004, unit(B + unit(rng.normal(size=(len(A), 3))) * .98))
    ao = ((ao / 64)[f] * b).sum(1)
    # Innenseiten von Rock, Kleid und Ärmel sind bei Rodin schwarz, weil er sie nie sah. Sie bekommen die Stofffarbe ihrer Außenseite, nur dunkler.
    o = np.nonzero(ao > .45)[0][::3]; d, k = cKDTree(np.hstack([Q[o], Ql[o] * .04])).query(np.hstack([Q, -Ql * .04]), distance_upper_bound=.06, workers=-1); ok = np.isfinite(d) & (ao < .45); cloth = col[o[np.where(ok, k, 0)]] * .55
    ink = ok & (col.sum(1) < cloth.sum(1)); a = np.clip((.45 - ao[ink]) / .15, 0, 1)[:, None]; col[ink] = col[ink] * (1 - a) + cloth[ink] * a; print(out, 'Innenseiten gefärbt: %.1f %%' % (100 * ink.mean()))
    mask = np.zeros(S * S, bool); mask[ix] = True; iy, ixx = distance_transform_edt(~mask.reshape(S, S), return_distances=False, return_indices=True)
    def full(v): a = np.zeros((S * S, v.shape[1]), np.float32); a[ix] = v; return a.reshape(S, S, -1)[iy, ixx].clip(0, 255).round().astype(np.uint8)
    cv2.imwrite(out + '_color.png', full(col)); cv2.imwrite(out + '_normal.png', full((ts[:, ::-1] * .5 + .5) * 255)); cv2.imwrite(out + '_orm.png', full(np.stack([orm[:, 0], orm[:, 1], (.3 + .7 * np.clip(ao / .85, 0, 1) ** .8) * 255], 1)))
    return A, B, T, uv

def weights(A, B, V, N, j, w):
    """Gewichte der leichten Fassung vom nächsten Punkt der feinen, höchstens vier je Punkt."""
    d, k = cKDTree(np.hstack([V, N * .015])).query(np.hstack([A, B * .015]), k=4); W = np.zeros((len(A), 64)); d = 1 / (d + 1e-4); d /= d.sum(1, keepdims=True)
    for a in range(4):
        for q in range(j.shape[1]): np.add.at(W, (np.arange(len(A)), j[k[:, a], q]), w[k[:, a], q] * d[:, a])
    o = np.argsort(-W, 1)[:, :4]; x = np.take_along_axis(W, o, 1); return o, x / x.sum(1, keepdims=True)
