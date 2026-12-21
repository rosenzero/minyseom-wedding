/* Small math / easing / spline helpers shared by every module. */
(function () {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const inv = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
  const smooth = (a, b, v) => { const t = inv(a, b, v); return t * t * (3 - 2 * t); };

  const ease = {
    linear: t => t,
    inQuad: t => t * t,
    outQuad: t => 1 - (1 - t) * (1 - t),
    inCubic: t => t * t * t,
    outCubic: t => 1 - Math.pow(1 - t, 3),
    outQuint: t => 1 - Math.pow(1 - t, 5),
    inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
    outBack: t => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };

  // deterministic RNG (mulberry32)
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Catmull-Rom path through points, re-parameterised by arc length.
     at(u) -> {x, y, a} where a is the tangent angle. */
  class Path {
    constructor(pts, perSeg = 40) {
      this.pts = pts;
      const P = [pts[0], ...pts, pts[pts.length - 1]];
      const s = [];
      for (let i = 1; i < P.length - 2; i++) {
        const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
        for (let k = 0; k < perSeg; k++) {
          const t = k / perSeg, t2 = t * t, t3 = t2 * t;
          s.push([
            0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
            0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
          ]);
        }
      }
      s.push(pts[pts.length - 1]);
      this.s = s;
      const L = [0];
      for (let i = 1; i < s.length; i++) L.push(L[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
      this.L = L;
      this.length = L[L.length - 1];
    }
    at(u) {
      u = clamp(u, 0, 1);
      const target = u * this.length, L = this.L;
      let lo = 0, hi = L.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] < target) lo = m; else hi = m; }
      const seg = L[hi] - L[lo] || 1, f = (target - L[lo]) / seg;
      const a = this.s[lo], b = this.s[hi];
      return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    /* arc-length fraction of the path point nearest to (x, y) */
    nearest(x, y) {
      let best = 1e18, bi = 0;
      for (let i = 0; i < this.s.length; i += 2) {
        const d = (this.s[i][0] - x) ** 2 + (this.s[i][1] - y) ** 2;
        if (d < best) { best = d; bi = i; }
      }
      return { u: this.L[bi] / this.length, d: Math.sqrt(best) };
    }
  }

  function loadImage(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('image failed: ' + src));
      im.src = src;
    });
  }

  window.U = { clamp, lerp, inv, smooth, ease, rng, Path, loadImage, TAU: Math.PI * 2 };
})();
