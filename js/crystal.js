/* Crystal (rhinestone) + glint sprites, modelled on the dark, glossy stones of the handkerchief:
   a near-black dome, a sharp white specular on top and a cool silver rim light. */
(function () {
  const cache = new Map();

  function crystalSprite(rDev) {
    const key = Math.round(rDev * 4) / 4;
    if (cache.has(key)) return cache.get(key);
    const r = key, pad = Math.ceil(r * 0.9) + 2, S = Math.ceil(r * 2 + pad * 2);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const cx = S / 2, cy = S / 2;

    // contact shadow on the fabric
    let gr = g.createRadialGradient(cx + r * 0.22, cy + r * 0.42, 0, cx + r * 0.22, cy + r * 0.42, r * 1.35);
    gr.addColorStop(0, 'rgba(0,2,25,0.6)');
    gr.addColorStop(1, 'rgba(0,2,25,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);

    // body
    g.beginPath(); g.arc(cx, cy, r, 0, U.TAU);
    gr = g.createRadialGradient(cx - r * 0.25, cy - r * 0.35, r * 0.05, cx, cy, r);
    gr.addColorStop(0, '#7d8299');
    gr.addColorStop(0.3, '#33364a');
    gr.addColorStop(0.75, '#15161f');
    gr.addColorStop(1, '#0b0c14');
    g.fillStyle = gr; g.fill();

    // facet hint: a darker lower-left crescent
    g.save(); g.clip();
    g.beginPath(); g.arc(cx - r * 0.25, cy + r * 0.3, r * 0.8, 0, U.TAU);
    g.fillStyle = 'rgba(0,0,8,0.25)'; g.fill();
    g.restore();

    // rim light (strongest bottom-right, picks up the blue fabric)
    g.beginPath(); g.arc(cx, cy, r - Math.max(0.5, r * 0.06), 0, U.TAU);
    gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gr.addColorStop(0, 'rgba(200,210,255,0.08)');
    gr.addColorStop(0.55, 'rgba(172,186,228,0.25)');
    gr.addColorStop(1, 'rgba(225,232,255,0.85)');
    g.strokeStyle = gr; g.lineWidth = Math.max(0.6, r * 0.16); g.stroke();

    // environment reflection
    gr = g.createRadialGradient(cx + r * 0.3, cy + r * 0.45, 0, cx + r * 0.3, cy + r * 0.45, r * 0.45);
    gr.addColorStop(0, 'rgba(116,138,204,0.45)');
    gr.addColorStop(1, 'rgba(116,138,204,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, U.TAU); g.fill();

    // specular
    gr = g.createRadialGradient(cx + r * 0.02, cy - r * 0.45, 0, cx + r * 0.02, cy - r * 0.45, r * 0.42);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.9)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, U.TAU); g.fill();

    const out = { c, S, half: S / 2 };
    cache.set(key, out);
    return out;
  }

  let glintC = null;
  function glintSprite() {
    if (glintC) return glintC;
    const S = 128, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'), m = S / 2;
    let gr = g.createRadialGradient(m, m, 0, m, m, m * 0.35);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(225,235,255,0.6)');
    gr.addColorStop(1, 'rgba(160,180,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const ray = (ang, len, w, a) => {
      g.save(); g.translate(m, m); g.rotate(ang);
      const lg = g.createLinearGradient(-len, 0, len, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, `rgba(255,255,255,${a})`);
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(-len, 0); g.lineTo(0, -w); g.lineTo(len, 0); g.lineTo(0, w); g.closePath(); g.fill();
      g.restore();
    };
    ray(0, m, 1.6, 1); ray(Math.PI / 2, m, 1.6, 1);
    ray(Math.PI / 4, m * 0.45, 1.1, 0.55); ray(-Math.PI / 4, m * 0.45, 1.1, 0.55);
    glintC = c;
    return c;
  }

  let softC = null;
  function softDot() {
    if (softC) return softC;
    const S = 64, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'), m = S / 2;
    const gr = g.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.2, 'rgba(230,238,255,0.55)');
    gr.addColorStop(1, 'rgba(200,215,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    softC = c;
    return c;
  }

  /* Out-of-focus foreground crystal (bokeh disc). */
  let bokehC = null;
  function bokehSprite() {
    if (bokehC) return bokehC;
    const S = 160, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'), m = S / 2;
    const gr = g.createRadialGradient(m * 0.9, m * 0.85, 0, m, m, m);
    gr.addColorStop(0, 'rgba(200,212,255,0.16)');
    gr.addColorStop(0.6, 'rgba(200,212,255,0.13)');
    gr.addColorStop(0.85, 'rgba(215,226,255,0.12)');
    gr.addColorStop(1, 'rgba(215,226,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, m, 0, U.TAU); g.fill();
    bokehC = c;
    return c;
  }

  function drawCrystal(ctx, x, y, r, dpr, alpha = 1) {
    const sp = crystalSprite(r * dpr);
    const s = sp.S / dpr;
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(sp.c, x - s / 2, y - s / 2, s, s);
    if (alpha < 1) ctx.globalAlpha = 1;
  }

  function drawGlint(ctx, x, y, size, alpha, rot = 0) {
    if (alpha <= 0.01) return;
    const c = glintSprite();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(c, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  window.Crystal = { crystalSprite, glintSprite, softDot, bokehSprite, drawCrystal, drawGlint };
})();
