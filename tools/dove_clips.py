"""Turn green-screen dove footage into web sprites.

  python tools/dove_clips.py            (run from the project root)

Inputs   assets/dove/raw/fly.mp4         flapping-in-place loop source (side view, facing right)
         assets/ref/dove_reference.png   perched still (side view, facing right)
Outputs  assets/dove/fly.webp            sprite atlas of one seamless loop
         assets/dove/perch.webp          keyed perched still
         assets/dove/perch_shadow.webp   soft contact shadow for the perched still
         assets/dove/clips.js            window.DOVE_CLIPS = {...} (frame size, anchors, body length)
         assets/dove/_check_*.png        composites on the page navy for eyeballing
Needs    numpy, opencv-python(-headless), scipy, pillow
"""
import json, os, sys
import numpy as np
import cv2
from scipy import ndimage as ndi
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOVE = os.path.join(ROOT, 'assets', 'dove')
NAVY = np.array([108, 21, 8], np.float32)  # BGR of the page navy, for previews


def key(frame_bgr, lo=28.0, hi=120.0):
    """Green-difference key -> (unpremultiplied BGR float, alpha 0..1)."""
    x = frame_bgr.astype(np.float32)
    B, G, R = x[..., 0], x[..., 1], x[..., 2]
    d = G - np.maximum(R, B)                      # ~0 on the white bird, ~170 on the screen
    a = 1.0 - np.clip((d - lo) / (hi - lo), 0, 1)
    # keep only the bird: biggest solid blob (kills tracking crosses and noise)
    solid = a > 0.5
    lab, n = ndi.label(cv2.dilate(solid.astype(np.uint8), np.ones((9, 9), np.uint8)))
    if n > 1:
        sizes = ndi.sum(solid, lab, range(1, n + 1))
        keep = lab == (1 + int(np.argmax(sizes)))
        a *= cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 1.0)
    # light choke so no green fringe survives
    a = np.clip((a - 0.06) / 0.94, 0, 1)
    bg = np.array([np.median(B[d > 120]) if (d > 120).any() else 20,
                   np.median(G[d > 120]) if (d > 120).any() else 190,
                   np.median(R[d > 120]) if (d > 120).any() else 20], np.float32)
    col = (x - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 0.08)
    # despill: green may never exceed the other two channels by much
    col[..., 1] = np.minimum(col[..., 1], (col[..., 0] + col[..., 2]) / 2 + 3)
    col = np.clip(col, 0, 255)
    col[a <= 0.003] = 0
    return col, a


def rgba(col, a):
    return np.dstack([col, a[..., None] * 255]).clip(0, 255).astype(np.uint8)


def preview(img_rgba):
    t = img_rgba[..., 3:4].astype(np.float32) / 255
    return (img_rgba[..., :3] * t + NAVY * (1 - t)).astype(np.uint8)


def fly():
    cap = cv2.VideoCapture(os.path.join(DOVE, 'raw', 'fly.mp4'))
    fps = cap.get(cv2.CAP_PROP_FPS) or 24
    frames = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        frames.append(f)
    print('fly.mp4: %d frames @ %.1f fps, %dx%d' % (len(frames), fps, frames[0].shape[1], frames[0].shape[0]))

    # cheap masks for loop search
    small = []
    for f in frames:
        x = cv2.resize(f, (320, 180), interpolation=cv2.INTER_AREA).astype(np.float32)
        d = x[..., 1] - np.maximum(x[..., 0], x[..., 2])
        small.append(1 - np.clip((d - 28) / 92, 0, 1))
    small = np.array(small)
    N = len(frames)

    def err(i, j):
        return float(np.mean(np.abs(small[i - 2:i + 3] - small[j - 2:j + 3])))

    best = None
    lo_i = int(N * 0.15)
    for P in range(18, 61):
        for i in range(lo_i, N - P - 3):
            e = err(i, i + P) * (1 + 0.004 * P)       # mild preference for shorter loops
            if best is None or e < best[0]:
                best = (e, i, P)
    e, i0, P = best
    print('loop: start %d, period %d frames (%.2fs), err %.4f' % (i0, P, P / fps, e))
    idx = list(range(i0, i0 + P))

    keyed = [key(frames[i]) for i in idx]
    A = np.array([k[1] for k in keyed])
    ys, xs = np.where(A.max(axis=0) > 0.02)
    pad = 10
    x0, x1 = max(0, xs.min() - pad), min(frames[0].shape[1], xs.max() + pad + 1)
    y0, y1 = max(0, ys.min() - pad), min(frames[0].shape[0], ys.max() + pad + 1)

    # persistent body (torso/head/tail: present in nearly every frame) -> anchor + body length
    pres = (A[:, y0:y1, x0:x1] > 0.5).mean(axis=0) > 0.92
    lab, n = ndi.label(pres)
    if n > 1:
        sizes = ndi.sum(pres, lab, range(1, n + 1))
        pres = lab == (1 + int(np.argmax(sizes)))
    by, bx = np.where(pres)
    body_src = float(bx.max() - bx.min())
    cx_src, cy_src = float(bx.mean()), float(by.mean())

    TARGET_BODY = 250.0                                 # px of body length inside a sprite frame
    s = min(1.0, TARGET_BODY / body_src)
    fw, fh = int(round((x1 - x0) * s)), int(round((y1 - y0) * s))
    cols = 6 if P > 24 else 5
    rows = int(np.ceil(P / cols))
    atlas = np.zeros((rows * fh, cols * fw, 4), np.uint8)
    tops = []
    for k, (col, a) in enumerate(keyed):
        im = rgba(col[y0:y1, x0:x1], a[y0:y1, x0:x1])
        im = cv2.resize(im, (fw, fh), interpolation=cv2.INTER_AREA)
        r, c = divmod(k, cols)
        atlas[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw] = im
        yy = np.where(im[..., 3].max(axis=1) > 60)[0]
        tops.append(int(yy.min()) if len(yy) else fh)
    up = int(np.argmin(tops))                           # wings highest
    cv2.imwrite(os.path.join(DOVE, 'fly.webp'), atlas, [cv2.IMWRITE_WEBP_QUALITY, 88])
    cv2.imwrite(os.path.join(DOVE, '_check_fly.png'),
                preview(np.hstack([atlas[(k // cols) * fh:(k // cols + 1) * fh, (k % cols) * fw:(k % cols + 1) * fw] for k in range(0, P, max(1, P // 6))])))
    meta = dict(src='assets/dove/fly.webp', fw=fw, fh=fh, cols=cols, rows=rows, n=P, fps=round(fps, 3),
                ax=round(cx_src * s, 1), ay=round(cy_src * s, 1), body=round(body_src * s, 1), up=up)
    print('fly atlas %dx%d, frame %dx%d, body %.0fpx, up-frame %d' % (atlas.shape[1], atlas.shape[0], fw, fh, meta['body'], up))
    return meta


def perch(fly_body_px):
    src = cv2.imread(os.path.join(ROOT, 'assets', 'ref', 'dove_reference.png'))
    col, a = key(src, lo=30, hi=140)
    ys, xs = np.where(a > 0.02)
    pad = 12
    x0, x1 = max(0, xs.min() - pad), min(src.shape[1], xs.max() + pad + 1)
    y0, y1 = max(0, ys.min() - pad), min(src.shape[0], ys.max() + pad + 1)
    im = rgba(col[y0:y1, x0:x1], a[y0:y1, x0:x1])
    # body length = beak-to-tail extent of the solid bird
    solid = im[..., 3] > 128
    yy, xx = np.where(solid)
    body = float(xx.max() - xx.min())
    # feet = lowest solid pixels (toes)
    foot_y = int(yy.max())
    fx = float(xx[yy >= foot_y - 6].mean())
    # the standing reference has a long tail; match its torso (not tail) to the flying bird
    s = min(1.0, (fly_body_px * 1.2) / body)
    h, w = im.shape[:2]
    W2, H2 = int(round(w * s)), int(round(h * s))
    im = cv2.resize(im, (W2, H2), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(DOVE, 'perch.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, 90])
    # soft shadow (alpha only, blurred, squashed) for the cloth behind
    sh_a = cv2.GaussianBlur(im[..., 3].astype(np.float32), (0, 0), 7 * max(1, W2 / 400))
    sh = np.zeros((H2, W2, 4), np.uint8)
    sh[..., 0:3] = (20, 6, 2)
    sh[..., 3] = np.clip(sh_a * 0.55, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(DOVE, 'perch_shadow.webp'), sh, [cv2.IMWRITE_WEBP_QUALITY, 80])
    cv2.imwrite(os.path.join(DOVE, '_check_perch.png'), preview(im))
    cy = float(yy.mean())
    meta = dict(src='assets/dove/perch.webp', shadow='assets/dove/perch_shadow.webp', w=W2, h=H2,
                fx=round(fx * s, 1), fy=round(foot_y * s, 1), cx=round(float(xx.mean()) * s, 1), cy=round(cy * s, 1),
                body=round(body * s, 1))
    print('perch %dx%d, body %.0fpx, feet (%.0f,%.0f)' % (W2, H2, meta['body'], meta['fx'], meta['fy']))
    return meta


if __name__ == '__main__':
    os.makedirs(DOVE, exist_ok=True)
    m_fly = fly()
    m_perch = perch(m_fly['body'])
    with open(os.path.join(DOVE, 'clips.js'), 'w') as f:
        f.write('window.DOVE_CLIPS = ' + json.dumps(dict(fly=m_fly, perch=m_perch), indent=1) + ';\n')
    print('wrote assets/dove/clips.js')
