/* Dove actor: position / heading / mode, driven by main.js.
   Drawn from real footage (keyed sprites made by tools/dove_clips.py → assets/dove/clips.js):
     fly   – flapping loop (side view, facing right), mirrored when heading left
     perch – keyed still of the standing dove (until landing / idle footage exists)
   Without clips it falls back to a labelled light marker. */
(function () {
  const { lerp, clamp } = U;
  const C = window.DOVE_CLIPS || null;
  const load = src => { if (!src) return null; const i = new Image(); i.decoding = 'async'; i.src = src; return i; };
  const ready = i => !!(i && i.complete && i.naturalWidth > 0);
  const flyImg = C && load(C.fly.src);
  const perchImg = C && C.perch && load(C.perch.src);
  const shadowImg = C && C.perch && load(C.perch.shadow);

  class Dove {
    constructor() {
      this.x = -999; this.y = -999; this.vx = 0; this.vy = 0;
      this.size = 90;          // on-screen body length (beak → tail) in px
      this.dir = 1; this.dirScale = 1;
      this.alpha = 0; this.visible = false;
      this.mode = 'fly';       // fly | land | perch | takeoff | dive
      this.t = 0; this.modeT = 0;
      this.frameT = 0;
      this.perchMix = 0;
      this.pitch = 0; this.pitchTarget = 0;
      this.trail = [];
    }
    setMode(m) { if (m !== this.mode) { this.mode = m; this.modeT = 0; } }
    moveTo(x, y, dt) {
      if (dt > 0 && this.x > -900) {
        const vx = (x - this.x) / dt, vy = (y - this.y) / dt;
        this.vx = lerp(this.vx, vx, Math.min(1, dt * 10));
        this.vy = lerp(this.vy, vy, Math.min(1, dt * 10));
      }
      this.x = x; this.y = y;
    }
    update(dt) {
      this.t += dt; this.modeT += dt;
      const k = r => 1 - Math.exp(-r * dt);
      if (this.mode !== 'perch') {
        if (this.vx > 25) this.dir = 1; else if (this.vx < -25) this.dir = -1;
      }
      this.dirScale = lerp(this.dirScale, this.dir, k(9));

      // wingbeat playback: quicker when climbing / taking off, lazier when descending
      if (C) {
        const F = C.fly;
        if (this.mode === 'dive') {
          // roll forward to the wings-raised frame and hold it
          const cur = this.frameT % F.n, ahead = ((F.up - cur) % F.n + F.n) % F.n;
          if (ahead > 0.4) this.frameT += Math.min(ahead, dt * F.fps * 0.8);
        } else {
          let rate = clamp(1 - this.vy / 900, 0.72, 1.3);
          if (this.mode === 'takeoff') rate = 1.4;
          if (this.mode === 'land') rate = 1.25;
          if (this.mode === 'perch') rate = 1;
          this.frameT += dt * F.fps * rate;
        }
      }

      // blend between flying sprite and perched still
      const target = this.mode === 'perch' ? 1 : 0;
      this.perchMix = lerp(this.perchMix, target, k(target ? 10 : 16));

      // body pitch follows the flight path
      let p = 0;
      if (this.mode === 'dive') p = this.pitchTarget;
      else if (this.mode === 'land') p = 0.26;
      else if (this.mode === 'takeoff') p = 0.32;
      else if (this.mode !== 'perch' && Math.hypot(this.vx, this.vy) > 40) {
        p = clamp(Math.atan2(-this.vy, Math.abs(this.vx)) * 0.45, -0.38, 0.38);
      }
      this.pitch = lerp(this.pitch, p, k(5));

      if (!C && this.visible && this.mode !== 'perch') {
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 18) this.trail.shift();
      } else if (this.trail.length) this.trail.shift();
    }
    scale() { return C ? this.size / C.fly.body : 1; }
    /* feet relative to the drawn centre (px), so main.js can stand the bird on a node */
    feetOffset() {
      if (!C || !C.perch) return { x: 0, y: this.size * 0.26 };
      const P = C.perch, s = this.scale();
      return { x: (P.fx - P.cx) * s * this.dir, y: (P.fy - P.cy) * s };
    }
    draw(ctx, dpr) {
      if (!this.visible || this.alpha <= 0.01) return;
      if (!C || !ready(flyImg)) { drawMarker(ctx, this); return; }
      const F = C.fly, P = C.perch, s = this.scale();
      const pm = ready(perchImg) ? this.perchMix : 0;

      ctx.save();
      ctx.translate(this.x, this.y);

      // soft shadow on the cloth behind the perched bird (light comes from the upper left)
      if (pm > 0.02 && ready(shadowImg)) {
        ctx.save();
        ctx.translate(this.size * 0.06, this.size * 0.12);
        ctx.scale(this.dirScale, 1);
        ctx.globalAlpha = this.alpha * pm * 0.6;
        ctx.drawImage(shadowImg, -P.cx * s, -P.cy * s, P.w * s, P.h * s);
        ctx.restore();
      }

      ctx.scale(this.dirScale, 1);
      ctx.rotate(-this.pitch);

      if (pm < 0.99) {
        const i = Math.floor(this.frameT) % F.n, c = i % F.cols, r = (i / F.cols) | 0;
        ctx.globalAlpha = this.alpha * (1 - pm);
        ctx.drawImage(flyImg, c * F.fw, r * F.fh, F.fw, F.fh, -F.ax * s, -F.ay * s, F.fw * s, F.fh * s);
      }
      if (pm > 0.01) {
        // breathing, anchored at the feet
        const fx = (P.fx - P.cx) * s, fy = (P.fy - P.cy) * s;
        const br = 1 + Math.sin(this.t * 2.3) * 0.009;
        ctx.globalAlpha = this.alpha * pm;
        ctx.translate(fx, fy); ctx.scale(1 / Math.sqrt(br), br); ctx.translate(-fx, -fy);
        ctx.drawImage(perchImg, -P.cx * s, -P.cy * s, P.w * s, P.h * s);
      }
      ctx.restore();
    }
  }

  /* ---------------------------------------------------------------- fallback marker (no footage yet) */
  function drawMarker(ctx, d) {
    const dot = Crystal.softDot();
    const s = d.size;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < d.trail.length; i++) {
      const p = d.trail[i], k = i / d.trail.length, r = s * 0.18 * k;
      ctx.globalAlpha = 0.18 * k * d.alpha;
      ctx.drawImage(dot, p.x - r, p.y - r, r * 2, r * 2);
    }
    const R = s * 0.42 * (1 + Math.sin(d.t * 2.2) * 0.06);
    ctx.globalAlpha = 0.55 * d.alpha;
    ctx.drawImage(dot, d.x - R, d.y - R, R * 2, R * 2);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.45 * d.alpha;
    ctx.strokeStyle = 'rgba(210,220,255,0.8)';
    ctx.setLineDash([3, 4]);
    const w = s * 1.1, h = s * 0.72;
    ctx.strokeRect(d.x - w / 2, d.y - h / 2, w, h);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(220,228,255,0.9)';
    ctx.font = `italic 400 ${Math.round(clamp(s * 0.12, 10, 13))}px "Cormorant Garamond", serif`;
    ctx.textAlign = 'center';
    ctx.fillText('dove footage · ' + d.mode, d.x, d.y + h / 2 + 14);
    ctx.restore();
  }

  window.DoveKit = { Dove };
})();
