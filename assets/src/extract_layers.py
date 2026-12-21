"""Split the handkerchief artwork into animatable layers.

Outputs (in OUT):
  fabric.webp        clean linen (crystals/text/dove removed), RGBA w/ frayed edge alpha
  calli.webp         calligraphy "Love One Another" RGBA (unmixed from fabric)
  linedove.webp      line-art dove RGBA (cropped)
  date.webp          date RGBA (cropped)
  calli_t.png        reveal-time map for calligraphy (8-bit, 0 = first, 254 = last, 255 = empty)
  linedove_t.png     reveal-time map for the line dove
  full.webp          original crop (reference / fallback)
  hanky.js           window.HANKY = {...} : size, crystals, layer boxes
"""
import sys, json
import numpy as np
from PIL import Image
import cv2
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric

SRC, OUT = sys.argv[1], sys.argv[2]
img = np.array(Image.open(SRC).convert('RGB')).astype(np.float32)
H, W, _ = img.shape
R, G, B = img[..., 0], img[..., 1], img[..., 2]

# ------------------------------------------------------------ fabric rect
nonwhite = img.min(axis=2) < 235
xs = np.where(nonwhite.mean(axis=0) > 0.5)[0]
ys = np.where(nonwhite.mean(axis=1) > 0.5)[0]
x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
S = min(x1 - x0 + 1, y1 - y0 + 1)
x1, y1 = x0 + S - 1, y0 + S - 1
print('fabric', x0, y0, S)

lum = 0.299 * R + 0.587 * G + 0.114 * B
blueness = B - (R + G) / 2

# ------------------------------------------------------------ crystals
inside = np.zeros((H, W), bool)
inside[y0 + 4:y1 - 3, x0 + 4:x1 - 3] = True
darkgray = (blueness < 35) & (lum < 120) & inside
lab, n = ndi.label(darkgray)
crystals = []
for i, sl in enumerate(ndi.find_objects(lab)):
    comp = lab[sl] == (i + 1)
    a = int(comp.sum()); h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
    if a < 8:
        continue
    fill = a / (w * h); asp = max(w, h) / max(1, min(w, h))
    ok = (a >= 20 and asp < 1.8 and fill > 0.45) or (a >= 8 and asp < 1.5 and fill > 0.5 and w >= 3 and h >= 3)
    if not ok:
        continue
    cy, cx = ndi.center_of_mass(comp)
    crystals.append([float(cx + sl[1].start), float(cy + sl[0].start), float(np.sqrt(a / np.pi) + 1.2)])
print('crystals', len(crystals))

crys_mask = np.zeros((H, W), np.uint8)
for cx, cy, r in crystals:
    cv2.circle(crys_mask, (int(round(cx)), int(round(cy))), int(np.ceil(r + 4.0)), 255, -1)

# ------------------------------------------------------------ foreground (bright) mask & clean fabric
bright = ((blueness < 70) & (lum > 45)) & inside
fg_mask = (bright.astype(np.uint8) * 255)
fg_mask = cv2.dilate(fg_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
fg_mask = np.maximum(fg_mask, crys_mask)
# also everything outside the fabric rect is irrelevant
img8 = np.clip(img, 0, 255).astype(np.uint8)
low = cv2.inpaint(img8, fg_mask, 9, cv2.INPAINT_TELEA).astype(np.float32)
low = cv2.GaussianBlur(low, (0, 0), 2.2)

# high-frequency linen texture transfer from shifted, unmasked areas
hf_src = img - cv2.GaussianBlur(img, (0, 0), 2.2)
hf = np.zeros_like(img)
filled = np.zeros((H, W), bool)
m = fg_mask > 0
offsets = [(0, 37), (0, -37), (41, 0), (-41, 0), (0, 74), (0, -74), (83, 0), (-83, 0),
           (29, 29), (-29, -29), (29, -29), (-29, 29), (0, 120), (0, -120), (130, 0), (-130, 0),
           (0, 170), (0, -170), (180, 0), (-180, 0)]
for dy, dx in offsets:
    src_ok = np.roll(np.roll(~m, dy, 0), dx, 1)
    take = m & ~filled & src_ok
    shifted = np.roll(np.roll(hf_src, dy, 0), dx, 1)
    hf[take] = shifted[take]
    filled |= take
soft = cv2.GaussianBlur((m.astype(np.float32)), (0, 0), 1.2)[..., None]
clean = img * (1 - soft) + (low + hf) * soft
clean = np.clip(clean, 0, 255)

# ------------------------------------------------------------ fabric alpha (frayed edge)
alpha_f = np.zeros((H, W), np.float32)
alpha_f[y0:y1 + 1, x0:x1 + 1] = 1.0
band = np.zeros((H, W), bool)
band[y0:y1 + 1, x0:x1 + 1] = True
band[y0 + 7:y1 - 6, x0 + 7:x1 - 6] = False
edge_a = np.clip((250 - img.min(axis=2)) / 45.0, 0, 1)
alpha_f[band] = edge_a[band]
# the hem: make white stitch specks in the band read as thread instead of holes
fabric = np.dstack([clean, alpha_f * 255]).astype(np.uint8)
fabric_c = fabric[y0:y1 + 1, x0:x1 + 1]
Image.fromarray(fabric_c, 'RGBA').save(OUT + '/fabric.webp', quality=88, method=6)
Image.fromarray(img8[y0:y1 + 1, x0:x1 + 1]).save(OUT + '/full.webp', quality=90, method=6)

# ------------------------------------------------------------ unmix bright layer
bg = clean
F = np.array([238, 236, 232], np.float32)
d = F[None, None, :] - bg
num = ((img - bg) * d).sum(axis=2)
den = (d * d).sum(axis=2) + 1e-3
a = np.clip(num / den, 0, 1)
a[a < 0.07] = 0
a[~inside] = 0
# remove crystals from the bright layer, then fill the holes they leave in the strokes
cm8 = np.zeros((H, W), np.uint8)
for cx, cy, r in crystals:
    cv2.circle(cm8, (int(round(cx)), int(round(cy))), int(np.ceil(r + 2.6)), 255, -1)
cm = cm8 > 0
a[cm] = 0
fgc = np.clip(bg + (img - bg) / np.maximum(a, 1e-3)[..., None], 0, 255)
fgc[a == 0] = 0
prem = np.dstack([fgc * a[..., None], a * 255]).astype(np.float32)
# inpaint premultiplied color + alpha inside crystal discs
hole = (cm.astype(np.uint8) * 255)
prem8 = np.clip(prem, 0, 255).astype(np.uint8)
rgb_in = cv2.inpaint(np.ascontiguousarray(prem8[..., :3]), hole, 4, cv2.INPAINT_TELEA)
a_in = cv2.inpaint(np.ascontiguousarray(prem8[..., 3]), hole, 4, cv2.INPAINT_TELEA)
prem8[..., :3][cm] = rgb_in[cm]
prem8[..., 3][cm] = a_in[cm]
A = prem8[..., 3].astype(np.float32) / 255
A[A < 0.12] = 0
col = np.where(A[..., None] > 0, prem8[..., :3].astype(np.float32) / np.maximum(A, 1e-3)[..., None], 0)
col = np.clip(col, 0, 255)
layer = np.dstack([col, A * 255]).astype(np.uint8)

# ------------------------------------------------------------ split: date / line dove / calligraphy
lab2, n2 = ndi.label(A > 0.15, structure=np.ones((3, 3)))
date_box = None; dove_box = None
date_sel = np.zeros((H, W), bool); dove_sel = np.zeros((H, W), bool)
for i, sl in enumerate(ndi.find_objects(lab2)):
    cy = (sl[0].start + sl[0].stop) / 2; cx = (sl[1].start + sl[1].stop) / 2
    comp = lab2 == (i + 1)
    area = int(comp[sl].sum())
    if 118 < cy < 190 and 120 < cx < 360 and area >= 4:
        date_sel |= comp
    elif 160 < cx < 500 and 450 < cy < 780 and area >= 6:
        dove_sel |= comp
date_sel = cv2.dilate(date_sel.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
dove_sel = cv2.dilate(dove_sel.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
# calligraphy: drop hem specks / crystal-highlight leftovers
big = np.zeros((H, W), bool)
for i, sl in enumerate(ndi.find_objects(lab2)):
    comp = lab2[sl] == (i + 1)
    if comp.sum() >= 40:
        big[sl] |= comp
big = cv2.dilate(big.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
region = np.zeros((H, W), bool)
region[y0 + 560:y1 - 1, x0 + 270:x1 - 1] = True
calli_sel = (A > 0) & ~date_sel & ~dove_sel & big & region

def box(sel, pad=6):
    yy, xx = np.where(sel)
    return [int(xx.min()) - pad, int(yy.min()) - pad, int(xx.max()) + pad + 1, int(yy.max()) + pad + 1]

def save_layer(sel, name, bx=None):
    L = layer.copy(); L[~sel] = 0
    if bx is None:
        L = L[y0:y1 + 1, x0:x1 + 1]
    else:
        L = L[bx[1]:bx[3], bx[0]:bx[2]]
    Image.fromarray(L, 'RGBA').save(OUT + '/' + name + '.webp', quality=92, method=6)
    return L

date_box = box(date_sel); dove_box = box(dove_sel)
save_layer(date_sel, 'date', date_box)
Ld = save_layer(dove_sel, 'linedove', dove_box)
Lc = save_layer(calli_sel, 'calli')
print('date box', date_box, 'dove box', dove_box)

# ------------------------------------------------------------ reveal-time maps (ink flowing along strokes)
def time_map(alpha, seeds, off_cost=7.0):
    """seeds: list of (x, y, t0). returns float map, inf where alpha==0"""
    on = alpha > 0.2
    cost = np.where(on, 1.0, off_cost).astype(np.float64)
    best = np.full(alpha.shape, np.inf)
    for sx, sy, t0 in seeds:
        mcp = MCP_Geometric(cost)
        dist, _ = mcp.find_costs([(int(sy), int(sx))])
        best = np.minimum(best, dist + t0)
    best[alpha <= 0.01] = np.inf
    return best

def save_t(tm, name, alpha):
    fin = np.isfinite(tm)
    t = np.zeros(tm.shape, np.float32)
    t[fin] = tm[fin]
    mx = t[fin].max()
    out = np.full(tm.shape, 255, np.uint8)
    out[fin] = np.clip(t[fin] / mx * 254, 0, 254).astype(np.uint8)
    out = cv2.GaussianBlur(out, (3, 3), 0) if False else out
    Image.fromarray(out).save(OUT + '/' + name + '.png', optimize=True)
    return mx

# calligraphy seeds in fabric-crop coordinates, staged per word
ca = Lc[..., 3].astype(np.float32) / 255
cal_seeds = json.loads(sys.argv[3]) if len(sys.argv) > 3 else []
if cal_seeds:
    tm = time_map(ca, cal_seeds)
    print('calli tmax', save_t(tm, 'calli_t', ca))
da = Ld[..., 3].astype(np.float32) / 255
dove_seed = json.loads(sys.argv[4]) if len(sys.argv) > 4 else []
if dove_seed:
    tm = time_map(da, dove_seed, off_cost=4.0)
    print('dove tmax', save_t(tm, 'linedove_t', da))

data = dict(
    size=S,
    crystals=[[round((cx - x0), 1), round((cy - y0), 1), round(r, 2)] for cx, cy, r in crystals],
    date=[date_box[0] - x0, date_box[1] - y0, date_box[2] - date_box[0], date_box[3] - date_box[1]],
    linedove=[dove_box[0] - x0, dove_box[1] - y0, dove_box[2] - dove_box[0], dove_box[3] - dove_box[1]],
)
open(OUT + '/hanky.js', 'w').write('window.HANKY = ' + json.dumps(data, separators=(',', ':')) + ';\n')
print('done')
