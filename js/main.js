/* Choreography: opening (crystal cascade + dove lands on a crystal strand),
   scroll (dove leaves, content blows in), ending (dove returns along the crystal
   trail, sinks into the handkerchief, the embroidery writes itself). */
(function () {
  'use strict';
  const { clamp, lerp, inv, smooth, ease, Path, rng } = U;
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const HK = window.HANKY, S = HK.size;
  const R = rng(20270619);

  const fx = document.getElementById('fx');
  const ctx = fx.getContext('2d');
  const heroEl = document.getElementById('hero');
  const finaleEl = document.getElementById('finale');
  const hankyEl = document.getElementById('hanky');
  const root = document.documentElement;

  let W = 0, H = 0, dpr = 1;
  let now = 0, startAt = 0;
  let scrollY = window.scrollY, prevScroll = scrollY, scrollDelta = 0;
  const pointer = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };

  Linen.applyLinen(document.body);

  /* ================================================================ HERO */
  const hero = { h: 0, top: 0, crystals: [], rope: null, ropeK: 0, ropeTarget: null, rBase: 3.6, ready: false };
  const heroSrc = HK.crystals.filter(c => c[1] < 660);

  function layoutHero() {
    hero.h = heroEl.offsetHeight; hero.top = heroEl.offsetTop;
    const boxW = Math.min(W * 1.08, hero.h * 0.95);
    const sx = boxW / S, ox = (W - boxW) / 2;
    const sy = Math.min((hero.h * 0.5) / 660, sx * 1.7), oy = hero.h * 0.045;
    hero.rBase = clamp(3.5 * boxW / 420, 3.1, 5.6);
    if (!hero.crystals.length) {
      hero.crystals = heroSrc.map(c => ({
        sx: c[0], sy: c[1], rr: c[2], hx: 0, hy: 0,
        delay: 0.25 + (c[1] / 660) * 1.15 + (1 - c[0] / S) * 0.3 + R() * 0.2,
        fall: 0.62 + R() * 0.28, y0: -30 - R() * 120, xj: (R() - 0.5) * 20,
        ox: 0, oy: 0, vx: 0, vy: 0, landed: false, tw: R() * 10,
      }));
    }
    for (const c of hero.crystals) { c.hx = ox + c.sx * sx; c.hy = oy + c.sy * sy; }

    const ax = W * 0.06, bx = W * 0.94, ay = hero.h * 0.585, by = hero.h * 0.572;
    hero.ropeTarget = { ax, ay, bx, by };
    if (!hero.rope || Math.abs(hero.ropeW - W) > 4) {
      const n = clamp(Math.round((bx - ax) / 15) + 1, 12, 48);
      hero.rope = new Rope(ax, -90, bx, -90, n, 1.075);
      hero.ropeW = W;
      hero.ropeK = Math.round((n - 1) * 0.6);
      hero.rope.ropeR = hero.rBase * 1.02;
    }
  }

  function heroCrystalPos(c, t) {
    const tau = (t - c.delay) / c.fall;
    if (tau < 0) return null;
    let x, y, v = 0;
    if (tau < 1) {
      y = lerp(c.y0, c.hy, tau * tau);
      x = c.hx + c.xj * (1 - ease.outCubic(tau));
      v = (2 * tau * (c.hy - c.y0)) / c.fall;
    } else {
      const s = t - c.delay - c.fall;
      y = c.hy - 5 * Math.exp(-7 * s) * Math.abs(Math.sin(14 * s));
      x = c.hx;
    }
    return [x + c.ox, y + c.oy, v];
  }

  function updateHero(dt, t) {
    const viewTop = hero.top - scrollY;
    const doveNear = dove.visible && dove.mode !== 'perch';
    for (const c of hero.crystals) {
      if (!c.landed && t >= c.delay + c.fall) {
        c.landed = true;
        if (R() < 0.35) addGlint('hero', c.hx, c.hy, hero.rBase * 5, 0.5);
      }
      if (!c.landed) continue;
      // pointer + wing wind push the stones, a spring brings them home
      const vx = c.hx + c.ox, vy = c.hy + c.oy + viewTop;
      const px = vx - pointer.x, py = vy - pointer.y, pd = Math.hypot(px, py);
      if (pd < 70 && now - pointer.t < 0.15) {
        const f = (1 - pd / 70) * 900 * dt;
        c.vx += (px / (pd || 1)) * f + pointer.vx * 0.02; c.vy += (py / (pd || 1)) * f + pointer.vy * 0.02;
      }
      if (doveNear) {
        const dx = vx - dove.x, dy = vy - dove.y, dd = Math.hypot(dx, dy), rr = dove.size * 0.9;
        if (dd < rr) { const f = (1 - dd / rr) * 1300 * dt; c.vx += (dx / (dd || 1)) * f; c.vy += (dy / (dd || 1)) * f; }
      }
      c.vx += (-80 * c.ox - 9 * c.vx) * dt; c.vy += (-80 * c.oy - 9 * c.vy) * dt;
      c.ox += c.vx * dt; c.oy += c.vy * dt;
    }
    // the strand free-falls from above the screen; its ends catch and it swings into a sag
    const rt = hero.ropeTarget, T0 = 0.95;
    if (t < T0 && !reduce) return;
    const ft = reduce ? 99 : t - T0, g = hero.rope.gravity, drop = 0.5 * g * ft * ft;
    const ya = Math.min(rt.ay, -70 + drop), yb = Math.min(rt.by, -70 + drop);
    if (!hero.rope.dropped) {
      hero.rope.dropped = true;
      for (const [i, n] of hero.rope.nodes.entries()) { const f = i / (hero.rope.n - 1); n.x = n.px = lerp(rt.ax, rt.bx, f); n.y = n.py = -70; }
    }
    hero.rope.setAnchors(rt.ax, ya, rt.bx, yb);
    hero.rope.damping = ya < rt.ay ? 1 : 0.985;   // no drag while falling with its ends
    // pointer flicks the strand
    if (now - pointer.t < 0.15) {
      for (const n of hero.rope.nodes) {
        const d = Math.hypot(n.x - pointer.x, n.y + viewTop - pointer.y);
        if (d < 36) { n.px -= pointer.vx * 0.004; n.py -= pointer.vy * 0.004; }
      }
    }
    hero.rope.update(dt);
  }

  function drawHero(t) {
    const viewTop = hero.top - scrollY;
    if (viewTop + hero.h < -40) return;
    const streak = streakSprite();
    for (const c of hero.crystals) {
      const p = heroCrystalPos(c, t);
      if (!p) continue;
      const x = p[0], y = p[1] + viewTop;
      if (y < -30 || y > H + 30) continue;
      const r = hero.rBase * clamp(c.rr / 5.6, 0.78, 1.15);
      if (p[2] > 150) {
        const len = Math.min(60, p[2] * 0.045);
        ctx.globalAlpha = 0.5;
        ctx.drawImage(streak, x - r * 0.55, y - len, r * 1.1, len);
        ctx.globalAlpha = 1;
      }
      Crystal.drawCrystal(ctx, x, y, r, dpr);
    }
    // strand: a silver thread with a stone on every node
    const N = hero.rope.nodes;
    if (hero.rope.dropped) {
      ctx.beginPath();
      ctx.moveTo(N[0].x, N[0].y + viewTop);
      for (let i = 1; i < N.length; i++) ctx.lineTo(N[i].x, N[i].y + viewTop);
      ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(205,215,245,0.33)'; ctx.stroke();
      for (const n of N) Crystal.drawCrystal(ctx, n.x, n.y + viewTop, hero.rope.ropeR, dpr);
    }
  }

  /* ================================================================ DOVE */
  const dove = new DoveKit.Dove();
  let doveCtl = null;
  let heroDove = 'none';    // none | arriving | perched | leaving | away | finale
  let lastLeave = -10;

  function heroArrive(fromRight) {
    const k = hero.ropeK;
    dove.size = clamp(W * 0.3, 96, 150);
    const end = () => { const n = hero.rope.nodes[k], f = dove.feetOffset(); return { x: n.x - f.x, y: n.y - f.y }; };
    const e0 = end(), h = hero.h;
    const pts = fromRight
      ? [[W * 1.3, h * 0.1], [W * 0.98, h * 0.2], [W * 0.82, h * 0.33], [e0.x + W * 0.14, e0.y - h * 0.09], [e0.x, e0.y]]
      : [[-W * 0.32, h * 0.24], [W * 0.08, h * 0.16], [W * 0.36, h * 0.3], [e0.x - W * 0.16, e0.y - h * 0.1], [e0.x, e0.y]];
    const path = new Path(pts);
    const dur = 2.7;
    let t = 0;
    dove.visible = true; dove.alpha = 1; dove.x = -999; dove.setMode('fly');
    heroDove = 'arriving';
    doveCtl = dt => {
      t += dt;
      const u = 1 - Math.pow(1 - clamp(t / dur, 0, 1), 1.7);
      const p = path.at(u), e = end(), b = smooth(0.8, 1, u);
      dove.moveTo(lerp(p.x, e.x, b), lerp(p.y, e.y, b) + hero.top - scrollY, dt);
      dove.alpha = smooth(0, 0.08, u);
      if (u > 0.72) dove.setMode('land');
      if (t >= dur) { perch(); return false; }
      return true;
    };
  }

  function perch() {
    heroDove = 'perched';
    dove.setMode('perch');
    hero.rope.setLoad(hero.ropeK, 2400);
    hero.rope.impulse(hero.ropeK, 0, 420);
    addGlint('hero', hero.rope.nodes[hero.ropeK].x, hero.rope.nodes[hero.ropeK].y, hero.rBase * 7, 0.8);
    doveCtl = dt => {
      const n = hero.rope.nodes[hero.ropeK], f = dove.feetOffset();
      dove.moveTo(n.x - f.x, n.y - f.y + hero.top - scrollY, dt);
      return true;
    };
  }

  function heroLeave() {
    if (heroDove !== 'perched' && heroDove !== 'arriving') return;
    const wasPerched = heroDove === 'perched';
    heroDove = 'leaving'; lastLeave = now;
    hero.rope.setLoad(-1);
    if (wasPerched) hero.rope.impulse(hero.ropeK, 0, -560);
    const x0 = dove.x, y0 = dove.y;
    const path = new Path([[x0, y0], [x0 + W * 0.08, y0 - H * 0.08], [W * 0.74, H * 0.1], [W * 1.35, -H * 0.24]]);
    let t = wasPerched ? -0.18 : 0;
    dove.setMode('takeoff');
    if (wasPerched) spawnFeathers(x0, y0, 2);
    doveCtl = dt => {
      t += dt;
      if (t < 0) return true;
      const tt = clamp(t / 1.9, 0, 1);
      const p = path.at(ease.inQuad(tt) * 0.8 + tt * 0.2);
      dove.moveTo(p.x, p.y, dt);
      if (t > 0.4) dove.setMode('fly');
      if (tt >= 1) { dove.visible = false; heroDove = 'away'; return false; }
      return true;
    };
  }

  /* ================================================================ FINALE */
  const FIN_PTS = [[1600, -280], [1165, 15], [1010, 95], [905, 175], [858, 330], [868, 560], [875, 760], [908, 930],
    [885, 1060], [800, 1100], [738, 1040], [770, 962], [680, 840], [520, 690], [400, 560], [330, 450], [262, 470], [205, 585]];
  const fin = { state: 'idle', t: 0, path: new Path(FIN_PTS), crystals: [], sparkles: [], gl: null, rect: null, doneAt: 0 };
  fin.dur = clamp(fin.path.length / 760, 3.6, 4.8);
  const flightEase = tt => lerp(tt, ease.inOutSine(tt), 0.35);
  const flightInv = u => { let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (flightEase(m) < u) a = m; else b = m; } return (a + b) / 2; };
  const T = {};
  T.start = 0.5; T.flyEnd = T.start + fin.dur; T.enter = 0.95;
  T.dove0 = T.flyEnd - 0.2; T.dove1 = T.flyEnd + 1.4;
  T.cal0 = T.flyEnd + 0.8; T.cal1 = T.cal0 + 3.6;
  T.date0 = T.cal1 - 0.4; T.date1 = T.date0 + 1.2;
  T.sheen0 = T.date1 - 0.2; T.sheen1 = T.sheen0 + 2.0;
  T.done = T.sheen0 + 0.6;

  fin.crystals = HK.crystals.map(([x, y, r]) => {
    const near = fin.path.nearest(x, y);
    const u = clamp(near.u + (R() - 0.5) * 0.02, 0, 1);
    const o = fin.path.at(u);
    return {
      x, y, r, ts: T.start + flightInv(u) * fin.dur + R() * 0.12,
      fx: o.x + (R() - 0.5) * 30, fy: o.y + (R() - 0.5) * 30, arc: (R() - 0.5) * 80,
      landed: false, dd: (x * 0.8 + y * 0.6) / (S * 1.4),
    };
  });

  function finaleCrystalPos(c, t) {
    if (fin.state === 'idle' || t < c.ts) return null;
    const tau = clamp((t - c.ts) / 0.55, 0, 1), e = ease.outCubic(tau);
    const x = lerp(c.fx, c.x, e), y = lerp(c.fy, c.y, e);
    const dx = c.x - c.fx, dy = c.y - c.fy, L = Math.hypot(dx, dy) || 1;
    const a = Math.sin(Math.PI * tau) * c.arc;
    return [x + (-dy / L) * a, y + (dx / L) * a, tau];
  }

  function finaleStart() {
    fin.state = 'playing'; fin.t = reduce ? T.done + 3 : 0; fin.doneAt = 0;
    for (const c of fin.crystals) c.landed = false;
    document.body.classList.add('finale-on');
    finaleEl.classList.remove('is-done');
    heroDove = 'finale';
    hero.rope.setLoad(-1);
    dove.visible = false; dove.alpha = 1; dove.x = -999; dove.dir = -1; dove.dirScale = -1; dove.setMode('fly');
    doveCtl = dt => {
      const t = fin.t, rc = fin.rect, k = rc.width / S;
      if (t < T.start) return true;
      const tt = clamp((t - T.start) / fin.dur, 0, 1), u = flightEase(tt);
      const p = fin.path.at(u);
      dove.visible = true;
      dove.size = lerp(0.34, 0.22, smooth(0, 1, u)) * rc.width;
      dove.moveTo(rc.left + p.x * k, rc.top + p.y * k, dt);
      if (u > 0.84) { dove.setMode('dive'); dove.pitchTarget = -0.34; }
      if (t > T.flyEnd) {
        const e = inv(T.flyEnd, T.flyEnd + T.enter, t);
        dove.alpha = 1 - ease.inOutSine(e);
        dove.size *= lerp(1, 0.84, e);
        if (e > 0.05 && e < 0.7 && R() < 0.9) spawnSparkle(p.x + (R() - 0.5) * 220, p.y + (R() - 0.6) * 220);
        if (e >= 1) { dove.visible = false; heroDove = 'away'; return false; }
      }
      return true;
    };
  }

  function updateFinale(dt) {
    fin.rect = hankyEl.getBoundingClientRect();
    const rc = fin.rect;
    if (fin.state === 'idle') {
      const fully = rc.top > -rc.height * 0.08 && rc.bottom < H + rc.height * 0.08;
      if (assetsReady && fully && rc.top < H * 0.5) finaleStart();
    }
    if (fin.state !== 'idle') fin.t += dt;
    const t = fin.t;
    if (fin.state === 'playing' && t >= T.done && !fin.doneAt) {
      fin.doneAt = now; fin.state = 'done';
      finaleEl.classList.add('is-done');
    }
    for (const c of fin.crystals) {
      if (!c.landed && fin.state !== 'idle' && t >= c.ts + 0.55) { c.landed = true; if (R() < 0.6) addGlint('hanky', c.x, c.y, 34, 0.7); }
    }
    // glint wave across the stones during the sheen
    if (t > T.sheen0 && t < T.sheen1 + 0.2) {
      const s = inv(T.sheen0, T.sheen1, t);
      for (const c of fin.crystals) {
        if (!c.waved && s > c.dd) { c.waved = true; addGlint('hanky', c.x, c.y, 44, 0.9); }
      }
    }
    if (fin.gl) {
      const u = fin.gl.u;
      if (fin.state === 'idle') { u.cal = 0; u.dove = 0; u.date = 0; u.sheen = -1; u.glow = 0; for (const c of fin.crystals) c.waved = false; }
      else {
        u.dove = 1.06 * ease.inOutSine(inv(T.dove0, T.dove1, t));
        u.cal = 1.05 * ease.inOutSine(inv(T.cal0, T.cal1, t));
        u.date = ease.outCubic(inv(T.date0, T.date1, t));
        u.sheen = t < T.sheen1 ? lerp(-0.3, 1.7, ease.inOutSine(inv(T.sheen0, T.sheen1, t))) : lerp(-0.3, 1.7, ((t - T.sheen1) % 9) / 3.2);
        u.glow = Math.sin(Math.PI * inv(T.flyEnd - 0.25, T.flyEnd + 1.0, t));
      }
    }
  }

  function drawFinale() {
    const rc = fin.rect;
    if (!rc || rc.bottom < -20 || rc.top > H + 20 || fin.state === 'idle') return;
    const k = rc.width / S;
    for (const c of fin.crystals) {
      const p = finaleCrystalPos(c, fin.t);
      if (!p) continue;
      const sc = lerp(2.2, 1, ease.outCubic(p[2]));
      Crystal.drawCrystal(ctx, rc.left + p[0] * k, rc.top + p[1] * k, Math.max(1.3, c.r * k * 1.08) * sc, dpr, smooth(0, 0.2, p[2]));
    }
  }

  /* ================================================================ particles */
  const glints = [];
  function addGlint(space, x, y, size, a) { glints.push({ space, x, y, size, a, t: 0, life: 0.55 + R() * 0.35, rot: R() * 0.5 }); }
  function toView(space, x, y) {
    if (space === 'hero') return [x, y + hero.top - scrollY];
    if (space === 'hanky' && fin.rect) { const k = fin.rect.width / S; return [fin.rect.left + x * k, fin.rect.top + y * k]; }
    return [x, y];
  }
  function drawGlints(dt) {
    for (let i = glints.length - 1; i >= 0; i--) {
      const g = glints[i];
      g.t += dt;
      const f = g.t / g.life;
      if (f >= 1) { glints.splice(i, 1); continue; }
      const [x, y] = toView(g.space, g.x, g.y);
      const env = Math.sin(Math.PI * f);
      Crystal.drawGlint(ctx, x, y, g.size * (0.6 + 0.4 * env), g.a * env, g.rot + f * 0.6);
    }
  }
  function idleTwinkle(dt) {
    if (heroVisible() && R() < dt * 2.2) {
      const c = hero.crystals[(R() * hero.crystals.length) | 0];
      if (c && c.landed) addGlint('hero', c.hx + c.ox, c.hy + c.oy, hero.rBase * (5 + R() * 4), 0.7);
    }
    if (heroVisible() && R() < dt * 0.6) {
      const n = hero.rope.nodes[(R() * hero.rope.nodes.length) | 0];
      addGlint('hero', n.x, n.y, hero.rBase * 6, 0.6);
    }
    if (fin.state !== 'idle' && R() < dt * 3) {
      const c = fin.crystals[(R() * fin.crystals.length) | 0];
      if (c.landed) addGlint('hanky', c.x, c.y, 26 + R() * 22, 0.75);
    }
  }
  const heroVisible = () => hero.top - scrollY + hero.h > 0;

  const sparkles = [];
  function spawnSparkle(x, y) { sparkles.push({ x, y, vx: (R() - 0.5) * 60, vy: -20 - R() * 60, t: 0, life: 0.8 + R() * 0.8, s: 3 + R() * 7 }); }
  function drawSparkles(dt) {
    if (!fin.rect) return;
    const dot = Crystal.softDot(), k = fin.rect.width / S;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const p = sparkles[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= 0.97;
      const f = p.t / p.life;
      if (f >= 1) { sparkles.splice(i, 1); continue; }
      const [x, y] = toView('hanky', p.x, p.y);
      const s = p.s * (1 - f) * Math.max(1, k * 3);
      ctx.globalAlpha = Math.sin(Math.PI * f) * 0.9;
      ctx.drawImage(dot, x - s, y - s, s * 2, s * 2);
    }
    ctx.restore();
  }

  // white feathers drifting down after take-off (foreground, parallax with scroll)
  const feathers = [];
  function spawnFeathers(x, y, n) {
    for (let i = 0; i < n; i++) feathers.push({ x: x + (R() - 0.5) * 30, y: y + R() * 20, ph: R() * 6, t: 0, life: 9, s: 12 + R() * 6, rot: R() * 6 });
  }
  function drawFeathers(dt) {
    for (let i = feathers.length - 1; i >= 0; i--) {
      const f = feathers[i];
      f.t += dt; f.ph += dt * 1.6;
      f.y += (16 + Math.sin(f.ph * 2) * 10) * dt - scrollDelta * 0.35;
      f.x += Math.cos(f.ph) * 26 * dt;
      if (f.t > f.life || f.y > H + 40 || f.y < -200) { feathers.splice(i, 1); continue; }
      const a = Math.min(1, f.t * 2) * Math.min(1, (f.life - f.t) / 2);
      ctx.save();
      ctx.translate(f.x, f.y); ctx.rotate(Math.sin(f.ph) * 0.7 + f.rot);
      ctx.globalAlpha = a * 0.92;
      ctx.beginPath();
      const s = f.s;
      ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.42, -s * 0.5, s * 0.36, s * 0.5, 0, s);
      ctx.bezierCurveTo(-s * 0.3, s * 0.4, -s * 0.34, -s * 0.5, 0, -s);
      ctx.fillStyle = 'rgba(246,248,255,0.95)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -s * 0.95); ctx.quadraticCurveTo(s * 0.05, 0, -s * 0.02, s * 1.25);
      ctx.strokeStyle = 'rgba(170,180,210,0.8)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.restore();
    }
  }

  // ambient motes (far) and out-of-focus crystals (near)
  const motes = Array.from({ length: 46 }, () => ({ x: R(), y: R(), z: 0.15 + R() * 0.45, s: 0.6 + R() * 1.6, ph: R() * 6, sp: 4 + R() * 10 }));
  const bokeh = Array.from({ length: 5 }, () => ({ x: R(), y: R(), s: 50 + R() * 70, z: 1.35 + R() * 0.5, a: 0.25 + R() * 0.35 }));
  function drawAmbient(dt, front) {
    if (!front) {
      const dot = Crystal.softDot();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const m of motes) {
        m.ph += dt;
        m.y -= (m.sp * dt + scrollDelta * m.z) / H;
        m.x += Math.sin(m.ph * 0.4) * 0.00012;
        if (m.y < -0.05) { m.y += 1.1; m.x = R(); } else if (m.y > 1.05) { m.y -= 1.1; m.x = R(); }
        const s = m.s * 2.2;
        ctx.globalAlpha = (0.25 + 0.35 * Math.sin(m.ph * 1.3) ** 2) * 0.8;
        ctx.drawImage(dot, m.x * W - s, m.y * H - s, s * 2, s * 2);
      }
      ctx.restore();
    } else {
      const b = Crystal.bokehSprite();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const o of bokeh) {
        o.y -= (scrollDelta * o.z + 3 * dt) / H;
        if (o.y < -0.2) { o.y += 1.4; o.x = R(); } else if (o.y > 1.2) { o.y -= 1.4; o.x = R(); }
        ctx.globalAlpha = o.a;
        ctx.drawImage(b, o.x * W - o.s / 2, o.y * H - o.s / 2, o.s, o.s);
      }
      ctx.restore();
    }
  }

  let streakC = null;
  function streakSprite() {
    if (streakC) return streakC;
    streakC = document.createElement('canvas'); streakC.width = 8; streakC.height = 64;
    const g = streakC.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(200,215,255,0)'); gr.addColorStop(1, 'rgba(225,235,255,0.75)');
    g.fillStyle = gr; g.fillRect(2, 0, 4, 64);
    return streakC;
  }

  /* ================================================================ page-level */
  const ghosts = [...document.querySelectorAll('[data-depth]')];
  function updatePage() {
    root.style.setProperty('--p', clamp(scrollY / (hero.h * 0.6), 0, 1).toFixed(3));
    heroEl.style.setProperty('--p', clamp(scrollY / (hero.h * 0.6), 0, 1).toFixed(3));
    const ft = finaleEl.offsetTop;
    root.style.setProperty('--dim', smooth(ft - H * 1.1, ft - H * 0.05, scrollY).toFixed(3));
    for (const el of ghosts) {
      const y = (el.parentElement.offsetTop - scrollY) * parseFloat(el.dataset.depth);
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    }
  }

  const io = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { threshold: 0.2, rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.r').forEach(el => io.observe(el));

  /* ================================================================ input */
  function onMove(x, y) {
    const t = performance.now() / 1000;
    const dt = Math.max(0.008, t - pointer.t);
    if (pointer.x > -900) { pointer.vx = (x - pointer.x) / dt; pointer.vy = (y - pointer.y) / dt; }
    pointer.x = x; pointer.y = y; pointer.t = now;
  }
  window.addEventListener('mousemove', e => onMove(e.clientX, e.clientY), { passive: true });
  window.addEventListener('touchmove', e => { const p = e.touches[0]; if (p) onMove(p.clientX, p.clientY); }, { passive: true });
  window.addEventListener('touchstart', e => { const p = e.touches[0]; if (p) { pointer.x = -999; onMove(p.clientX, p.clientY); } }, { passive: true });
  window.addEventListener('scroll', () => { scrollY = window.scrollY; }, { passive: true });
  document.getElementById('replay').addEventListener('click', () => {
    fin.state = 'idle'; fin.t = 0; finaleEl.classList.remove('is-done');
    if (heroDove === 'finale') { dove.visible = false; heroDove = 'away'; doveCtl = null; }
  });

  /* ================================================================ resize + loop */
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr);
    layoutHero();
    if (fin.gl) { const r = hankyEl.getBoundingClientRect(); fin.gl.resize(r.width, r.height, Math.min(window.devicePixelRatio || 1, 2)); }
  }
  window.addEventListener('resize', resize);

  let assetsReady = false;
  let last = performance.now();
  function frame(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    now += dt;
    scrollDelta = scrollY - prevScroll; prevScroll = scrollY;
    const t = now - startAt;

    // opening choreography
    if (!hero.ready && t > 1.5) { hero.ready = true; heroEl.classList.add('is-in'); }
    if (heroDove === 'none' && t > 2.4) { if (scrollY < 60) heroArrive(false); else heroDove = 'away'; }
    if (t > 5.2) heroEl.classList.add('cue-in');
    if ((heroDove === 'perched' && scrollY > 24) || (heroDove === 'arriving' && scrollY > 80)) heroLeave();
    if (heroDove === 'away' && scrollY < 4 && now - lastLeave > 1.2 && fin.state !== 'playing') heroArrive(true);

    updateHero(dt, t);
    updateFinale(dt);
    if (doveCtl && !doveCtl(dt)) doveCtl = null;
    dove.update(dt);
    updatePage();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawAmbient(dt, false);
    drawHero(t);
    drawFinale();
    idleTwinkle(dt);
    drawGlints(dt);
    dove.draw(ctx, dpr);
    drawSparkles(dt);
    drawFeathers(dt);
    drawAmbient(dt, true);

    if (fin.gl && fin.rect && fin.rect.bottom > 0 && fin.rect.top < H) fin.gl.render(now);
    requestAnimationFrame(frame);
  }

  /* ================================================================ boot */
  resize();
  if (reduce) {
    for (const c of hero.crystals) { c.delay = -10; }
    for (let i = 0; i < 240; i++) { hero.rope.setAnchors(hero.ropeTarget.ax, hero.ropeTarget.ay, hero.ropeTarget.bx, hero.ropeTarget.by); hero.rope.update(1 / 60); }
  }
  startAt = 0;
  requestAnimationFrame(ms => { last = ms; requestAnimationFrame(frame); });

  const A = 'assets/img/';
  Promise.all(['fabric.webp', 'calli.webp', 'calli_t.png', 'linedove.webp', 'linedove_t.png', 'date.webp'].map(n => U.loadImage(A + n)))
    .then(([fabric, calli, calliT, dv, doveT, date]) => {
      const cv = document.getElementById('hankyCanvas');
      fin.gl = HankyKit.createHanky(cv, { fabric, calli, calliT, dove: dv, doveT, date }, HK);
      const r = hankyEl.getBoundingClientRect();
      fin.gl.resize(r.width, r.height, Math.min(window.devicePixelRatio || 1, 2));
      assetsReady = true;
    })
    .catch(err => console.error('[assets]', err));

  // debug handle for tuning in the console
  window.__wed = { hero, fin, dove, T };
})();
