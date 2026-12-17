# paint a printed mark out of a cloth texture: pixels in the circle that are not the shirt's own colour are filled from around them
import sys, cv2, numpy as np
src, dst, cx, cy, r = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:6])
inner = len(sys.argv) > 6 and sys.argv[6] == 'inner'
im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
h, w = im.shape[:2]; cx, cy, r = cx * w, cy * h, r * w
yy, xx = np.mgrid[0:h, 0:w]
circ = ((xx - cx) ** 2 + (yy - cy) ** 2) < r * r
ring = (((xx - cx) ** 2 + (yy - cy) ** 2) < (r * 1.3) ** 2) & ~circ
base = np.median(im[circ if inner else ring][:, :3], axis=0)
diff = np.abs(im[:, :, :3].astype(int) - base).sum(axis=2)
mask = (circ & (diff > (40 if inner else 60))).astype(np.uint8) * 255
mask = cv2.dilate(mask, np.ones((9, 9), np.uint8))
out = cv2.inpaint(np.ascontiguousarray(im[:, :, :3]), mask, 9, cv2.INPAINT_TELEA)
if im.shape[2] == 4: out = np.dstack([out, im[:, :, 3]])
cv2.imwrite(dst, out)
