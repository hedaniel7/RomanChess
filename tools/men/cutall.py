# Wie cutout.py, aber für Blätter mit mehreren Dingen: jedes Teil einzeln benennen.
# python3 tools/men/cutall.py blatt.jpg ausgabe-ordner name1:x0:x1:y0:y1 …   (Anteile 0..1 des Blatts)
# Ein sechster Wert legt den Maßstab fest, damit alle Ansichten eines Pferdes gleich groß sind.
import sys
import cv2
import numpy as np

src, out, *parts = sys.argv[1:]
img = cv2.imread(src); H, W = img.shape[:2]
bg = np.median(np.concatenate([img[:8].reshape(-1, 3), img[-8:].reshape(-1, 3)]).astype(np.float32), 0)
mask = cv2.morphologyEx((np.abs(img.astype(np.float32) - bg).max(2) > 16).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
n, label, stat, _ = cv2.connectedComponentsWithStats(mask)
for p in parts:
    name, a, b, c, d, *fix = p.split(':'); x0, x1, y0, y1 = float(a) * W, float(b) * W, float(c) * H, float(d) * H
    inside = [k for k in range(1, n) if x0 <= stat[k][0] + stat[k][2] / 2 <= x1 and y0 <= stat[k][1] + stat[k][3] / 2 <= y1]
    k = max(inside, key=lambda k: stat[k][4]); x, y, w, h, area = (int(v) for v in stat[k][:5])
    m = cv2.GaussianBlur(cv2.dilate((label == k).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.5)[..., None]
    cut = img * m + bg * (1 - m); q = 10; X0, Y0, X1, Y1 = max(0, x - q), max(0, y - q), min(W, x + w + q), min(H, y + h + q); cut = cut[Y0:Y1, X0:X1]
    s = float(fix[0]) if fix else 960 / max(cut.shape[:2]); cut = cv2.resize(cut, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC if s > 1 else cv2.INTER_AREA)
    page = np.full((1100, 1100, 3), bg, np.float32); t, l = (1100 - cut.shape[0]) // 2, (1100 - cut.shape[1]) // 2; page[t:t + cut.shape[0], l:l + cut.shape[1]] = cut
    cv2.imwrite(f'{out}/{name}.png', page.clip(0, 255).astype(np.uint8)); print(name, (x, y, w, h), 'Vergrößerung %.2f' % s)
