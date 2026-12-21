"""Share card and icons.

  assets/img/og.jpg      1200x600 link preview (KakaoTalk wants 2:1, 800x400 or more,
                         main content in the middle): the closed For You parcel, rendered by
                         headless Chrome from dev/og.html at 2x and scaled down
  assets/img/kakao.jpg   900x1200 KakaoTalk share card image (js/share.js; 3:4 is the
                         tallest ratio KakaoTalk shows uncropped), from dev/kakao.html
  assets/img/icon.png    180x180 home-screen icon: the line dove on the cloth
  assets/img/favicon-16.png, favicon-32.png
                         tab icons: the same dove, its lines thickened before scaling
                         so it still reads as a dove at 16-32 px

Needs the local server (python -m http.server 5173 --bind 127.0.0.1) and Chrome.
Run from the project root with the scratchpad venv (pillow, numpy):
    python tools/og.py
After changing og.jpg or kakao.jpg, bump ?v= on og:image in index.html / imageUrl in
js/share.js: KakaoTalk caches images.
"""
import os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
URL = 'http://127.0.0.1:5173/dev/og.html'


def capture(page, width, height, out, quality):
    """Render a dev/ page in headless Chrome at 2x and save it scaled down."""
    with tempfile.TemporaryDirectory() as tmp:
        shot = os.path.join(tmp, 'shot.png')
        subprocess.run([CHROME, '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                        '--hide-scrollbars', f'--window-size={width},{height}', '--force-device-scale-factor=2',
                        '--virtual-time-budget=20000', '--user-data-dir=' + os.path.join(tmp, 'profile'),
                        '--screenshot=' + shot, URL.rsplit('/', 1)[0] + '/' + page],
                       check=True, timeout=120, capture_output=True)
        im = Image.open(shot).convert('RGB')
    im.resize((width, height), Image.LANCZOS).save(out, quality=quality, optimize=True, progressive=True)


def share_card():
    capture('og.html', 1200, 600, 'assets/img/og.jpg', 88)


def kakao_card():
    capture('kakao.html', 900, 1200, 'assets/img/kakao.jpg', 86)


CLOTH = (14, 21, 149)        # mean of the cover's ultramarine cloth
THREAD = (248, 245, 236)


def dove(size, stroke, scale):
    """The line dove fitted into scale*size px, its lines thickened to `stroke` final px.
    Thickening happens at the source resolution; scaled down first, the 2 px lines vanish."""
    src = np.asarray(Image.open('assets/img/linedove.webp').convert('RGBA'))[..., 3] / 255
    ys, xs = np.nonzero(src > .25)
    src = np.pad(src[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 12)
    H, W = src.shape
    f = scale * size / max(H - 24, W - 24)                       # final px per source px
    line = np.clip(stroke / f / 2 + .5 - ndimage.distance_transform_edt(src < .5), 0, 1)
    im = Image.fromarray((line * 255).astype(np.uint8)).resize((round(W * f), round(H * f)), Image.LANCZOS)
    out = Image.new('L', (size, size), 0)
    out.paste(im, ((size - im.width) // 2 + round(size * .02), (size - im.height) // 2))
    return np.asarray(out)[..., None] / 255


def icon(size, stroke, scale, path, radius=0):
    yy, xx = np.mgrid[0:size, 0:size] / size
    light = (.85 + .3 * np.exp(-((xx - .35) ** 2 + (yy - .3) ** 2) / .18))[..., None]
    if size >= 64:                                               # big enough to show the weave
        cloth = Image.open('assets/img/ultramarine.jpg').convert('RGB')
        w = cloth.width
        bg = np.asarray(cloth.crop((w // 2 - 300, w // 2 - 300, w // 2 + 300, w // 2 + 300))
                        .resize((size, size), Image.LANCZOS)).astype(float) * (light + .05)
    else:
        bg = np.array(CLOTH, float) * light
    d = dove(size, stroke, scale)
    rgb = bg * (1 - d) + np.array(THREAD, float) * d
    alpha = np.full((size, size), 255.0)
    if radius:                                                   # rounded tile for browser tabs
        S = 8
        m = Image.new('L', (size * S, size * S), 0)
        ImageDraw.Draw(m).rounded_rectangle([0, 0, size * S - 1, size * S - 1], radius=radius * size * S, fill=255)
        alpha = np.asarray(m.resize((size, size), Image.BOX)).astype(float)
    Image.fromarray(np.dstack([rgb, alpha]).clip(0, 255).astype(np.uint8), 'RGBA').save(path, optimize=True)


def icons():
    icon(180, 3.6, .74, 'assets/img/icon.png')                   # iOS rounds the corners itself
    icon(32, 1.7, .86, 'assets/img/favicon-32.png', radius=.22)
    icon(16, 1.15, .9, 'assets/img/favicon-16.png', radius=.22)


if __name__ == '__main__':
    share_card()
    kakao_card()
    icons()
    print('ok')
