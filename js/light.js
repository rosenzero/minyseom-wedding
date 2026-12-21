/* One light for the whole invitation. x and y run from -1 to 1.
   Tilting the phone moves it where the browser allows motion access without
   asking (Android); elsewhere, iPhone included, it drifts slowly on its own. */
(function () {
  const L = { x: 0, y: -.15, tilt: false, update };
  let base = null, gx = 0, gy = 0, seen = 0, last = 0;
  const limit = v => Math.max(-1, Math.min(1, v));

  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    gx = e.gamma; gy = e.beta;
    base ??= { g: gx, b: gy };
    seen = performance.now();
    L.tilt = true;
  }
  // Only where no permission prompt is needed: a prompt would interrupt the opening.
  if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function')
    addEventListener('deviceorientation', onTilt);

  function update(now) {
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    const s = now / 1000;
    let x = .72 * Math.sin(s * .29 + .6), y = .42 * Math.sin(s * .21 + 2.1) - .12;
    if (L.tilt && now - seen < 1500) {
      // Follow changes in how the phone is held; re-centre over several seconds.
      const k = 1 - Math.exp(-dt / 7);
      base.g += (gx - base.g) * k;
      base.b += (gy - base.b) * k;
      x = limit((gx - base.g) / 18) + .15 * x;
      y = limit((gy - base.b) / 18) + .15 * y;
    }
    const f = 1 - Math.exp(-dt * 5);
    L.x += (x - L.x) * f;
    L.y += (y - L.y) * f;
  }
  window.Light = L;
})();
