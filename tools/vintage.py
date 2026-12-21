"""Heirloom look for the handkerchief cloth: a deep, inky midnight navy instead of the
flat bright ultramarine, a fine high-count linen weave with an even dye, a soft tonal
depth, the pressed cross of a fold where it was kept folded in four, and a barely
softened hem on the finished square.

A first, more worn version (faded slate indigo, heathered threads, slubs, lint) read
as denim; the user wanted it finer. The worn knobs are kept below, turned down.

Run from the project root with the scratchpad venv (numpy, pillow, scipy):
    python tools/vintage.py            # writes the assets below
    python tools/vintage.py --preview  # also writes before/after crops to --out-dir

Reads (never modified):
  assets/img/fabric.webp                the clean cloth from assets/src/extract_layers.py
  assets/img/handkerchief-expanded.png  the finished square for the ending
Writes:
  assets/img/fabric-vintage.webp
  assets/img/handkerchief-vintage.webp
  assets/data/parcel.js                 refreshes the cloth entry of the file: copies
"""
import argparse, base64, io, re
import numpy as np
from PIL import Image
from scipy import ndimage

IMG = 'assets/img/'

# ---- the look (tune here) --------------------------------------------------
CHROMA = .76      # keep this much of the ultramarine's colourfulness
LIFT = .008       # OKLab lightness added to the cloth
HUE = 5           # degrees: towards ink (a lower value turns slate, then denim)
WEAVE = .007      # lightness swing of the thread crowns
HEATHER = .005    # thread-to-thread dye variation (high reads as denim)
SLUB = .01        # thick, lighter lengths in some threads
MOTTLE = .01      # broad tonal depth
CREASE = .014     # the pressed fold
HEM = .012        # softened edge of the square
LINT = 0          # loose fibres
PITCH = 2.6       # thread spacing in image px (1232 px across the cloth)


# ---- colour ----------------------------------------------------------------
def to_oklab(rgb):
    c = rgb.astype(np.float32) / 255
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    l = np.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b)
    m = np.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b)
    s = np.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b)
    return (.2104542553 * l + .7936177850 * m - .0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + .4505937099 * s,
            .0259040371 * l + .7827717662 * m - .8086757660 * s)


def from_oklab(L, a, b):
    l = (L + .3963377774 * a + .2158037573 * b) ** 3
    m = (L - .1055613458 * a - .0638541728 * b) ** 3
    s = (L - .0894841775 * a - 1.2914855480 * b) ** 3
    rgb = np.stack([4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
                    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
                    -.0041960863 * l - .7034186147 * m + 1.7076147010 * s], -1)
    rgb = np.clip(rgb, 0, 1)
    rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - .055)
    return np.clip(rgb * 255 + .5, 0, 255).astype(np.uint8)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ---- cloth structure (all fields in OKLab lightness units) -----------------
def noise(shape, sigma, rng):
    n = ndimage.gaussian_filter(rng.standard_normal(shape).astype(np.float32), sigma, mode='wrap')
    return n / (n.std() + 1e-9)


def threads(count, length, rng, shade_amp):
    """Dye level along each thread: its own shade, drifting along it, plus slubs.
    The whole-thread shade stays weak: lined up, it reads as a plaid."""
    shade = rng.standard_normal(count)[:, None] * shade_amp
    drift = noise((count, length), (0, 16), rng) * .8
    slub = np.zeros((count, length), np.float32)
    for _ in range(int(count * .9)):                      # lighter, thicker lengths
        i, y = rng.integers(count), rng.integers(length)
        L = int(rng.uniform(12, 70))
        slub[i, y:y + L] += rng.uniform(.5, 1)
    slub = ndimage.gaussian_filter1d(slub, 4, axis=1)
    return shade * HEATHER + drift * HEATHER + slub * SLUB


def weave(H, W, rng, S=2):
    """Plain weave at S x supersampling: warp and weft alternate on top."""
    y = (np.arange(H * S) + .5) / S
    x = (np.arange(W * S) + .5) / S
    # Hand-spun linen: thread spacing wanders, so the weave never forms a screen.
    def wander(n):
        return np.cumsum(1 + .28 * noise((n,), 1.5 * PITCH * S, rng)) / S
    jx, ux = np.divmod(wander(W * S) / PITCH, 1)
    jy, uy = np.divmod(wander(H * S) / PITCH, 1)
    jx, jy = jx.astype(int), jy.astype(int)
    warp = threads(jx.max() + 1, H * S, rng, .6)          # vertical threads, along y
    weft = threads(jy.max() + 1, W * S, rng, .35)         # horizontal threads, along x
    crown_x = (1 - (2 * ux - 1) ** 2) - .66               # round thread: bright crest
    crown_y = (1 - (2 * uy - 1) ** 2) - .66
    top = ((jx[None, :] + jy[:, None]) & 1).astype(bool)
    v_warp = warp[jx][:, :].T + WEAVE * crown_x[None, :]  # (H*S, W*S)
    v_weft = weft[jy] + WEAVE * crown_y[:, None]
    out = np.where(top, v_warp, v_weft)
    return out.reshape(H, S, W, S).mean(axis=(1, 3))


def crease(H, W, rng):
    """The cloth was kept folded in four: a faded ridge with a soft shadow beside it."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    out = np.zeros((H, W), np.float32)
    fade = np.zeros((H, W), np.float32)
    for d, wob, side in [(xx - W / 2, ndimage.gaussian_filter1d(rng.standard_normal(H), 30) * 40, 1),
                         (yy - H / 2, ndimage.gaussian_filter1d(rng.standard_normal(W), 30) * 40, -1)]:
        d = d - (wob[:, None] if side == 1 else wob[None, :])
        ridge = np.exp(-(d / 2.2) ** 2)
        wide = np.exp(-(d / 14) ** 2)
        shadow = np.exp(-((d - side * 7) / 6) ** 2)
        out += CREASE * (ridge + .45 * wide) - CREASE * .5 * shadow
        fade = np.maximum(fade, wide)
    return out, fade


def lint(H, W, rng, S=3):
    from PIL import ImageDraw
    im = Image.new('F', (W * S, H * S), 0)
    d = ImageDraw.Draw(im)
    for _ in range(int(H * W / 9000)):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        a, L = rng.uniform(0, np.pi), rng.uniform(3, 14)
        bend = rng.uniform(-.8, .8)
        pts = [((x + np.cos(a + bend * t) * L * t) * S, (y + np.sin(a + bend * t) * L * t) * S)
               for t in np.linspace(0, 1, 8)]
        d.line(pts, fill=float(rng.uniform(.4, 1)), width=1)
    return np.asarray(im).reshape(H, S, W, S).mean(axis=(1, 3)) * LINT


def flatten(L, w, sigma=28):
    """Even out the cloth's broad light and dark, keeping its fine texture. The clean
    cloth has angular patches where the embroidery was painted out; once the colour
    is softened they show, so the broad tone is replaced by the mottle below."""
    low = ndimage.gaussian_filter(L * w, sigma) / np.maximum(ndimage.gaussian_filter(w, sigma), 1e-3)
    return L - w * (low - (L * w).sum() / w.sum())


def age(rgb, seed, hem=False, alpha=None):
    H, W = rgb.shape[:2]
    rng = np.random.default_rng(seed)
    L, a, b = to_oklab(rgb)
    C, h = np.hypot(a, b), np.arctan2(b, a)
    # How much each pixel is cloth (blue) rather than white thread or stone highlight.
    cloth = smooth(.035, .085, C) * (1 - smooth(.5, .72, L))
    if alpha is not None:
        cloth = cloth * (alpha / 255)
    L = flatten(L, cloth)

    tex = weave(H, W, rng)
    mottle = noise((H, W), 140, rng) * .75 + noise((H, W), 45, rng) * .25
    folds, fold_fade = crease(H, W, rng)
    tex += MOTTLE * mottle + folds + (lint(H, W, rng) if LINT else 0)
    faded = .5 + .5 * np.clip(mottle, -1, 1)               # 0..1, where the sun reached
    if hem:                                                # worn edge of the square
        yy, xx = np.mgrid[0:H, 0:W]
        e = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy)) / W
        rim = 1 - smooth(.0, .05, e)
        tex += HEM * rim
        faded = np.maximum(faded, rim)

    L2 = L + cloth * (LIFT + tex)
    C2 = C * (1 - cloth * (1 - CHROMA)) * (1 - cloth * (.12 * faded + .1 * fold_fade))
    h2 = h + cloth * np.radians(HUE)
    return from_oklab(L2, C2 * np.cos(h2), C2 * np.sin(h2))


def webp(img, path, q):
    img.save(path, quality=q, method=6)
    return path


def refresh_local_copy(path):
    """assets/data/parcel.js keeps data: copies for file: URLs; the cloth is entry 2."""
    js = open('assets/data/parcel.js', encoding='utf-8').read()
    uris = re.findall(r'"(data:[^"]+)"', js)
    if len(uris) != 4:
        print('assets/data/parcel.js: unexpected layout, left as is')
        return
    uris[1] = 'data:image/webp;base64,' + base64.b64encode(open(path, 'rb').read()).decode()
    start = js.index('[')
    end = js.index(']', start)
    js = js[:start] + '[' + ','.join('"%s"' % u for u in uris) + ']' + js[end + 1:]
    open('assets/data/parcel.js', 'w', encoding='utf-8').write(js)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', action='store_true')
    ap.add_argument('--use-vintage', action='store_true', help='Also replace the local WebGL cloth with the vintage variant')
    ap.add_argument('--out-dir', default='.')
    args = ap.parse_args()

    src = Image.open(IMG + 'fabric.webp').convert('RGBA')
    arr = np.asarray(src)
    cloth = age(arr[..., :3], 619, alpha=arr[..., 3].astype(np.float32))
    out = Image.fromarray(np.dstack([cloth, arr[..., 3]]), 'RGBA')
    webp(out, IMG + 'fabric-vintage.webp', 88)
    # Keep the active ultramarine texture when regenerating vintage previews.
    if args.use_vintage:
        refresh_local_copy(IMG + 'fabric-vintage.webp')

    sq = Image.open(IMG + 'handkerchief-expanded.png').convert('RGB')
    square = Image.fromarray(age(np.asarray(sq), 620, hem=True), 'RGB')
    webp(square, IMG + 'handkerchief-vintage.webp', 90)

    if args.preview:
        for name, before, after in [('cloth', src.convert('RGB'), out.convert('RGB')), ('square', sq, square)]:
            w, h = before.size
            pair = Image.new('RGB', (w * 2 + 16, h), '#111')
            pair.paste(before, (0, 0)); pair.paste(after, (w + 16, 0))
            pair.resize(((w * 2 + 16) // 2, h // 2), Image.LANCZOS).save(f'{args.out_dir}/vintage_{name}.png')
            c = (w // 2 - 200, h // 2 - 200, w // 2 + 200, h // 2 + 200)
            detail = Image.new('RGB', (816, 400), '#111')
            detail.paste(before.crop(c), (0, 0)); detail.paste(after.crop(c), (416, 0))
            detail.save(f'{args.out_dir}/vintage_{name}_detail.png')
    print('ok')


if __name__ == '__main__':
    main()
