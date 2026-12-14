# Shay's clothes for the ped, made fit to go out: every real brand's name or mark, and a real person's
# photograph on one hoodie, is painted out of the texture (the cloth filled in from round it) and Shay's own R
# put there. He asked for exactly this: "if there is any brand at all u can put this logo on it instead still
# keeping the texture". The originals on his computer are never touched.
#
#   python3 scripts/clothes-marks.py <folder of textures as exported> public/runner/clothes
#
# Boxes are in a 1024 texture: (x0, y0, x1, y1). `fill`: paint out by inpainting. `logo`: where the R goes.
import sys, os
import numpy as np
import cv2
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
LOGO = Image.open(os.path.join(os.path.dirname(__file__), '..', 'public', 'runner', 'logo-r.png')).convert('RGBA')

def paint_out(img, boxes, grow=6):
    mask = np.zeros(img.shape[:2], np.uint8)
    for x0, y0, x1, y1 in boxes: mask[max(0, y0 - grow):y1 + grow, max(0, x0 - grow):x1 + grow] = 255
    out = cv2.inpaint(img, mask, 7, cv2.INPAINT_TELEA)
    # The weave goes back on: grain as strong as the cloth has round the hole, so the patch is not a smooth blot.
    fine = img.astype(np.int16) - cv2.GaussianBlur(img, (0, 0), 2).astype(np.int16)
    ring = (cv2.dilate(mask, np.ones((41, 41), np.uint8)) > 0) & (mask == 0)
    strength = float(np.clip(fine[ring].std() if ring.any() else 0, 0, 14))
    noise = cv2.GaussianBlur(np.random.default_rng(11).normal(0, 1, img.shape[:2]).astype(np.float32), (0, 0), 0.7) * strength * 1.6
    soft = cv2.GaussianBlur(mask, (0, 0), 3).astype(np.float32)[..., None] / 255
    return np.clip(out.astype(np.float32) + noise[..., None] * soft, 0, 255).astype(np.uint8)

def put_logo(pil, box, turn=0, flip=False):
    x0, y0, x1, y1 = box
    logo = LOGO.rotate(turn, expand=True) if turn else LOGO
    if flip: logo = logo.transpose(Image.FLIP_LEFT_RIGHT)
    k = min((x1 - x0) / logo.width, (y1 - y0) / logo.height)
    logo = logo.resize((max(1, int(logo.width * k)), max(1, int(logo.height * k))), Image.LANCZOS)
    pil.paste(logo, ((x0 + x1 - logo.width) // 2, (y0 + y1 - logo.height) // 2), logo)

def do(name, fill=(), logos=(), then=None, dim=()):
    img = cv2.imread(os.path.join(SRC, name + '.jpg'))
    if img.shape[0] != 1024: img = cv2.resize(img, (1024, 1024), interpolation=cv2.INTER_AREA)
    if then: img = then(img)
    if fill: img = paint_out(img, fill)
    for x0, y0, x1, y1, k in dim: img[y0:y1, x0:x1] = (img[y0:y1, x0:x1].astype(np.float32) * k).astype(np.uint8)
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    for l in logos: put_logo(pil, *l) if isinstance(l[0], tuple) else put_logo(pil, l)
    pil.save(os.path.join(OUT, name + '.jpg'), quality=88)
    print(name)

# The first hoodie: little arched patches in four places, too like one label's own. Out; a small R on the chest.
do('top-hoodie-a', fill=[(568, 98, 622, 162), (612, 208, 668, 268), (422, 238, 478, 302), (756, 62, 894, 144)], logos=[(556, 92, 634, 168)])

# The sweats (their label and stripe were done by hand on the first day): one small mark left by the pocket.
do('legs-sweats-a', fill=[(880, 264, 906, 288)])

# The second hoodie: a slogan, a fashion house's name, and (c) a real person's photograph, all on the chest.
CHEST = (150, 335, 380, 500)
for v in 'abc':
    do('top-hoodie2-' + v, fill=[(120, 325, 410, 510), (0, 80, 50, 125), (350, 70, 410, 110)], logos=[CHEST])

# The set's trousers: a sportswear mark on the thigh, and a waistband with a name woven along it.
for v in 'abc':
    # (the band itself is near white and glared at the waist: held down to a grey)
    do('legs-set-' + v, fill=[(322, 356, 402, 406), (150, 0, 1010, 34)], logos=[(330, 352, 396, 410)], dim=[(0, 0, 1024, 118, 0.5)])

# The set's top: the same sportswear mark on the chest.
for v in 'abc':
    do('top-settop-' + v, fill=[(784, 150, 884, 200)], logos=[(790, 142, 880, 210)])

# The sweatpants with the cross patch: the patch, the label, the script on the thigh and the waistband's name
# are all one fashion house's. Out, leaving plain sweatpants in three colours; the R on the thigh.
for v in 'abc':
    do('legs-chrome-' + v, fill=[(36, 46, 164, 98), (236, 186, 294, 244), (186, 352, 396, 696), (504, 470, 624, 748), (944, 700, 1023, 956), (864, 324, 1016, 416), (690, 14, 1016, 100)], logos=[(232, 470, 352, 580)])

# The low trainers, black: every white stitched mark, tick and word goes (the laces and heel tabs stay), R on the side.
def plain_black(img):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    pale = (hsv[..., 1] < 80) & (hsv[..., 2] > 26)
    keep = np.zeros(pale.shape, bool)
    keep[205:580, 720:915] = True      # the chequered laces of the second shoe
    keep[790:1010, 575:790] = True     # and its heel tab
    out = img.copy()
    grain = (np.random.default_rng(5).random(pale.shape) * 6 + 10).astype(np.uint8)
    out[pale & ~keep] = np.stack([grain, grain, grain], -1)[pale & ~keep]
    return out
do('feet-lows-c', logos=[((84, 132, 262, 300),), ((596, 132, 774, 300), 0, True)], then=plain_black)
os.replace(os.path.join(OUT, 'feet-lows-c.jpg'), os.path.join(OUT, 'feet-lows-a.jpg'))
