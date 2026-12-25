# Schneidet Vorder-, Seiten- und Rückansicht einer Zeichnung einzeln aus, alle im selben Maßstab, für Meshy.
# python3 tools/men/cutout.py vision/sheet-05-….jpg vision/cutouts/roman-eagle-bearer
import sys
import cv2
import numpy as np

src, out = sys.argv[1:3]
img = cv2.imread(src)
bg = np.median(np.concatenate([img[:12].reshape(-1, 3), img[-12:].reshape(-1, 3)]).astype(np.float32), 0)
mask = (np.abs(img.astype(np.float32) - bg).max(2) > 16).astype(np.uint8)
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
n, label, stat, _ = cv2.connectedComponentsWithStats(mask)
H = img.shape[0]
people = sorted([k for k in range(1, n) if stat[k][3] > 0.75 * H and stat[k][4] > 40000], key=lambda k: stat[k][0])[:3]
print([tuple(int(v) for v in stat[k][:5]) for k in people])
assert len(people) == 3, 'nicht genau drei Ansichten gefunden'
S = max(1100, H + 60)
for k, name in zip(people, ['front', 'right-side', 'back']):
    m = cv2.dilate((label == k).astype(np.uint8), np.ones((7, 7), np.uint8)).astype(np.float32)
    m = cv2.GaussianBlur(m, (0, 0), 2)[..., None]
    cut = img * m + bg * (1 - m)
    x, _, w, _, _ = stat[k]
    x0, x1 = max(0, x - 12), min(img.shape[1], x + w + 12)
    page = np.full((S, S, 3), bg, np.float32)
    left = S // 2 - (x + w // 2 - x0)
    page[(S - H) // 2:(S - H) // 2 + H, left:left + x1 - x0] = cut[:, x0:x1]
    cv2.imwrite(f'{out}-{name}.png', page.clip(0, 255).astype(np.uint8))
