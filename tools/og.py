"""Share card and icons.

  assets/img/og.jpg      1200x600 link preview (KakaoTalk wants 2:1, 800x400 or more,
                         main content in the middle): the finished cover, rendered by
                         headless Chrome from dev/og.html at 2x and scaled down
  assets/img/icon.png    180x180 home-screen / tab icon: the line dove on the cloth

Needs the local server (python -m http.server 5173 --bind 127.0.0.1) and Chrome.
Run from the project root with the scratchpad venv (pillow, numpy):
    python tools/og.py
After changing og.jpg, bump ?v= on og:image in index.html: KakaoTalk caches previews.
"""
import os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageFilter

CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
URL = 'http://127.0.0.1:5173/dev/og.html'


def share_card():
    with tempfile.TemporaryDirectory() as tmp:
        shot = os.path.join(tmp, 'shot.png')
        subprocess.run([CHROME, '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                        '--hide-scrollbars', '--window-size=1200,600', '--force-device-scale-factor=2',
                        '--virtual-time-budget=20000', '--user-data-dir=' + os.path.join(tmp, 'profile'),
                        '--screenshot=' + shot, URL], check=True, timeout=120, capture_output=True)
        im = Image.open(shot).convert('RGB')
    im = im.resize((1200, 600), Image.LANCZOS)
    im.save('assets/img/og.jpg', quality=88, optimize=True, progressive=True)


def icon(size=180):
    cloth = Image.open('assets/img/ultramarine.jpg').convert('RGB')   # the cover's cloth
    w = cloth.width
    cloth = cloth.crop((w // 2 - 260, w // 2 - 260, w // 2 + 260, w // 2 + 260)).resize((size, size), Image.LANCZOS)
    dove = Image.open('assets/img/linedove.webp').convert('RGBA')
    d = int(size * .66)
    dove = dove.resize((d, int(d * dove.height / dove.width)), Image.LANCZOS)
    a = np.asarray(dove).astype(np.float32)
    a[..., :3] = 250                                   # white thread
    a[..., 3] = np.clip(a[..., 3] * 1.35, 0, 255)      # a touch bolder at small size
    dove = Image.fromarray(a.astype(np.uint8), 'RGBA')
    glow = dove.filter(ImageFilter.GaussianBlur(2))
    out = cloth.convert('RGBA')
    at = ((size - dove.width) // 2 + 2, (size - dove.height) // 2)
    out.alpha_composite(Image.fromarray((np.asarray(glow) * [0, 0, 0, .35]).astype(np.uint8), 'RGBA'), (at[0], at[1] + 2))
    out.alpha_composite(dove, at)
    out.convert('RGB').save('assets/img/icon.png', optimize=True)


if __name__ == '__main__':
    share_card()
    icon()
    print('ok', os.path.getsize('assets/img/og.jpg'), os.path.getsize('assets/img/icon.png'))
