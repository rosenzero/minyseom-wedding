/* Verlet strand of crystals hung between two anchors. The dove perches on it,
   so it sags under the weight and springs back when the dove takes off. */
(function () {
  class Rope {
    constructor(ax, ay, bx, by, count, slack = 1.07) {
      this.n = count;
      this.nodes = [];
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const x = U.lerp(ax, bx, t), y = U.lerp(ay, by, t);
        this.nodes.push({ x, y, px: x, py: y, load: 0 });
      }
      this.a = { x: ax, y: ay };
      this.b = { x: bx, y: by };
      this.seg = (Math.hypot(bx - ax, by - ay) * slack) / (count - 1);
      this.gravity = 900;
      this.damping = 0.985;
      this.wind = 0;
      this.time = 0;
    }
    setAnchors(ax, ay, bx, by) { this.a.x = ax; this.a.y = ay; this.b.x = bx; this.b.y = by; }
    offset(dx, dy) { for (const p of this.nodes) { p.x += dx; p.y += dy; p.px += dx; p.py += dy; } }
    impulse(i, vx, vy, spread = 3) {
      for (let k = -spread; k <= spread; k++) {
        const p = this.nodes[i + k];
        if (!p) continue;
        const f = 1 - Math.abs(k) / (spread + 1);
        p.px -= vx * f * 0.016; p.py -= vy * f * 0.016;
      }
    }
    update(dt) {
      dt = Math.min(dt, 1 / 30);
      this.time += dt;
      const N = this.nodes, g = this.gravity;
      const breeze = Math.sin(this.time * 0.9) * 6 + Math.sin(this.time * 2.3 + 1.3) * 3 + this.wind;
      for (let i = 1; i < N.length - 1; i++) {
        const p = N[i];
        const vx = (p.x - p.px) * this.damping, vy = (p.y - p.py) * this.damping;
        p.px = p.x; p.py = p.y;
        p.x += vx + breeze * dt * dt * 6;
        p.y += vy + (g + p.load) * dt * dt;
      }
      this.wind *= 0.92;
      const first = N[0], last = N[N.length - 1];
      for (let it = 0; it < 14; it++) {
        first.x = this.a.x; first.y = this.a.y; last.x = this.b.x; last.y = this.b.y;
        for (let i = 0; i < N.length - 1; i++) {
          const p = N[i], q = N[i + 1];
          const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1e-4;
          if (d <= this.seg) continue; // strings only resist stretching
          const diff = (d - this.seg) / d;
          const wp = i === 0 ? 0 : 0.5, wq = i + 1 === N.length - 1 ? 0 : 0.5;
          const s = wp + wq || 1;
          p.x += dx * diff * (wp / s); p.y += dy * diff * (wp / s);
          q.x -= dx * diff * (wq / s); q.y -= dy * diff * (wq / s);
        }
      }
      first.px = first.x; first.py = first.y; last.px = last.x; last.py = last.y;
    }
    setLoad(i, amount, spread = 2) {
      for (const p of this.nodes) p.load = 0;
      if (i < 0) return;
      for (let k = -spread; k <= spread; k++) {
        const p = this.nodes[i + k];
        if (p) p.load = amount * (1 - Math.abs(k) / (spread + 1));
      }
    }
  }
  window.Rope = Rope;
})();
