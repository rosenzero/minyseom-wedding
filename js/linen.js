/* Procedural, seamlessly tiling linen weave in the handkerchief's ultramarine.
   Rendered once to a canvas and used as the page background. */
(function () {
  function makeLinen(size = 512, seed = 7) {
    const r = U.rng(seed);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');

    g.fillStyle = '#08156c';
    g.fillRect(0, 0, size, size);

    // warp (vertical) threads: linen shows strong vertical streaks
    for (let x = 0; x < size; x += 1) {
      const v = r();
      const l = 6 + v * 14;
      g.fillStyle = `rgba(${40 + l},${55 + l},${170 + l * 2},${0.05 + r() * 0.07})`;
      g.fillRect(x, 0, 1, size);
      if (r() < 0.035) { // slub: a thicker, brighter thread
        g.fillStyle = `rgba(120,135,230,${0.05 + r() * 0.06})`;
        const y0 = r() * size, h = 40 + r() * 220;
        g.fillRect(x, y0, 1.2, h); g.fillRect(x, y0 - size, 1.2, h);
      }
    }
    // weft (horizontal) threads, slightly darker
    for (let y = 0; y < size; y += 2) {
      const v = r();
      g.fillStyle = `rgba(2,6,40,${0.06 + v * 0.08})`;
      g.fillRect(0, y, size, 1);
      if (r() < 0.04) {
        g.fillStyle = `rgba(110,125,220,${0.04 + r() * 0.05})`;
        const x0 = r() * size, w = 30 + r() * 160;
        g.fillRect(x0, y, w, 1); g.fillRect(x0 - size, y, w, 1);
      }
    }
    // weave nubs: tiny light/dark ticks in a checker rhythm
    const img = g.getImageData(0, 0, size, size), d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const over = ((x >> 1) + (y >> 1)) & 1;
        const n = (r() - 0.5) * 16 + (over ? 4 : -4);
        d[i] += n * 0.5; d[i + 1] += n * 0.6; d[i + 2] += n * 1.1;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function applyLinen(el) {
    const c = makeLinen();
    const set = url => {
      el.style.setProperty('--linen', `url(${url})`);
      el.classList.add('has-linen');
    };
    if (c.toBlob) c.toBlob(b => set(URL.createObjectURL(b)), 'image/png');
    else set(c.toDataURL());
  }

  window.Linen = { makeLinen, applyLinen };
})();
