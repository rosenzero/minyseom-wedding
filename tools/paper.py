"""Letterpress paper assets for the invitation letter.

Run from the project root with the scratchpad venv (numpy, pillow, scipy):
    python tools/paper.py

Writes to assets/img/:
  cotton.webp        512x512 tileable cotton-paper grain, grey 128 = no change
                     (used with background-blend-mode: soft-light, shown at 256px)
  deckle.png         1024x36 alpha strip: torn, feathered top edge of the sheet
                     (shown at 512x18 CSS px, repeat-x)
  deckle_shadow.png  1024x44 alpha strip: soft contact shadow of that edge,
                     4 CSS px taller at the top so it reaches onto the cloth
  dove_emboss.png    the line dove thickened for a blind (ink-free) emboss
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT = 'assets/img/'
rng = np.random.default_rng(619)


def periodic_noise(shape, sigma):
    """Gaussian-filtered white noise that tiles seamlessly (filtered in frequency space)."""
    n = rng.standard_normal(shape)
    f = np.fft.fftn(n)
    k = np.meshgrid(*[np.fft.fftfreq(s) for s in shape], indexing='ij')
    g = np.exp(-sum(kk ** 2 for kk in k) * (2 * np.pi * sigma) ** 2 / 2)
    out = np.real(np.fft.ifftn(f * g))
    return out / out.std()


def cotton(N=512):
    grey = (periodic_noise((N, N), 46) * .6       # cloudy formation of the sheet (kept faint: it reads as marble)
            + periodic_noise((N, N), 9) * .9      # clumps of fibre
            + periodic_noise((N, N), 2) * 1.5     # felt
            + periodic_noise((N, N), .7) * 1.2)   # fine tooth
    # Loose fibres: short curved strands, a few darker, most lighter (linters).
    S = 4
    layer = Image.new('F', (N * S, N * S), 0)
    d = ImageDraw.Draw(layer)
    for _ in range(140):
        x, y = rng.uniform(0, N), rng.uniform(0, N)
        a = rng.uniform(0, np.pi)
        L = rng.uniform(8, 46)
        bend = rng.uniform(-.5, .5)
        tone = rng.choice([-7.0, 5.0, 4.0])
        pts = []
        for t in np.linspace(0, 1, 12):
            ang = a + bend * (t - .5)
            pts.append((x + np.cos(ang) * L * t, y + np.sin(ang) * L * t))
        for ox in (-N, 0, N):          # wrap so the tile stays seamless
            for oy in (-N, 0, N):
                d.line([((px + ox) * S, (py + oy) * S) for px, py in pts], fill=tone, width=S)
    fibres = np.asarray(layer).reshape(N, S, N, S).mean(axis=(1, 3))
    grey = grey + fibres
    img = np.clip(128 + grey, 0, 255).astype(np.uint8)
    Image.fromarray(img, 'L').convert('RGB').save(OUT + 'cotton.webp', quality=82, method=6)


def edge_profile(W):
    """Edge height (px, 2x scale) along a horizontally tileable strip."""
    return 18 + periodic_noise((W,), 7) * 3.2 + periodic_noise((W,), 1.4) * 1.1


def deckle(W=1024, H=36):
    edge = edge_profile(W)
    y = np.arange(H)[:, None]
    # Feathered: fully opaque ~2px inside the edge, thinner (more translucent) near it.
    inside = np.clip((y - edge[None, :] + 1.2) / 2.4, 0, 1)
    thin = .86 + .14 * np.clip((y - edge[None, :]) / 6, 0, 1)
    alpha = inside * thin
    # Fibres standing out of the torn edge.
    S = 4
    hair = Image.new('F', (W * S, H * S), 0)
    d = ImageDraw.Draw(hair)
    for _ in range(260):
        x = rng.uniform(0, W)
        e = edge[int(x) % W]
        ang = -np.pi / 2 + rng.uniform(-.9, .9)
        L = rng.uniform(2, 9)
        a = rng.uniform(.35, .8)
        for ox in (-W, 0, W):
            d.line([((x + ox) * S, (e + 1) * S),
                    ((x + ox + np.cos(ang) * L) * S, (e + 1 + np.sin(ang) * L) * S)], fill=a, width=S)
    hair = np.asarray(hair).reshape(H, S, W, S).mean(axis=(1, 3))
    alpha = np.maximum(alpha, hair)
    out = np.zeros((H, W, 4), np.uint8)
    out[..., :3] = 255
    out[..., 3] = np.clip(alpha * 255, 0, 255)
    Image.fromarray(out, 'RGBA').save(OUT + 'deckle.png', optimize=True)
    return alpha


def deckle_shadow(alpha, pad=8, blur=4.5, drop=1.5):
    H, W = alpha.shape
    a = np.zeros((H + pad, W))
    a[pad:] = alpha
    a = ndimage.gaussian_filter(a, blur, mode=('nearest', 'wrap'))
    a = ndimage.shift(a, (drop, 0), mode='nearest')
    out = np.zeros((H + pad, W, 4), np.uint8)
    out[..., :3] = 255
    out[..., 3] = np.clip(a * 255, 0, 255)
    Image.fromarray(out, 'RGBA').save(OUT + 'deckle_shadow.png', optimize=True)


def dove_emboss(grow=3):
    src = np.asarray(Image.open(OUT + 'linedove.webp').convert('RGBA'))[..., 3] / 255
    pad = 8
    a = np.pad(src, pad)
    a = ndimage.grey_dilation(a, footprint=np.hypot(*np.mgrid[-grow:grow + 1, -grow:grow + 1]) <= grow)
    a = ndimage.gaussian_filter(a, .8)
    out = np.zeros(a.shape + (4,), np.uint8)
    out[..., :3] = 255
    out[..., 3] = np.clip(a * 255, 0, 255)
    Image.fromarray(out, 'RGBA').save(OUT + 'dove_emboss.png', optimize=True)


if __name__ == '__main__':
    cotton()
    deckle_shadow(deckle())
    dove_emboss()
    print('ok')
