/* The finished handkerchief, rebuilt from separated layers so each part can come alive:
   - linen ground with a slow breathing light
   - calligraphy that flows in along its own strokes (reveal-time map)
   - the line-art dove drawing itself from the beak
   - the date
   Crystals are drawn on the fx canvas above (they arrive with the dove). */
(function () {
  const VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){
  vUv = vec2(aPos.x*0.5+0.5, 0.5-aPos.y*0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;
  const FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D tFab, tCal, tCalT, tDove, tDoveT, tDate;
uniform vec4 uDoveBox, uDateBox;
uniform float uCal, uDove, uDate, uTime, uSheen, uGlow;

float reveal(float t, float p, float w){ return t > 0.999 ? 0.0 : smoothstep(t, t + w, p); }
float front(float t, float p, float w){ return t > 0.999 ? 0.0 : exp(-pow((p - t) / w, 2.0)); }

void main(){
  vec4 fab = texture2D(tFab, vUv);
  vec3 col = fab.rgb;

  // breathing light on the cloth
  float n = sin(vUv.x * 3.1 + uTime * 0.35) * sin(vUv.y * 2.4 - uTime * 0.27)
          + 0.5 * sin((vUv.x + vUv.y) * 5.0 - uTime * 0.5);
  col *= 1.0 + 0.045 * n;

  // calligraphy
  vec4 c = texture2D(tCal, vUv);
  float ct = texture2D(tCalT, vUv).r;
  float ca = c.a * reveal(ct, uCal, 0.025);
  float cg = c.a * front(ct, uCal, 0.018) * step(0.001, uCal) * step(uCal, 1.04);
  col = mix(col, c.rgb, ca);
  col += cg * vec3(0.85, 0.92, 1.0) * 0.9;

  // line dove
  vec2 du = (vUv - uDoveBox.xy) / uDoveBox.zw;
  if (du.x >= 0.0 && du.y >= 0.0 && du.x <= 1.0 && du.y <= 1.0) {
    vec4 d = texture2D(tDove, du);
    float dt = texture2D(tDoveT, du).r;
    float da = d.a * reveal(dt, uDove, 0.04);
    float dg = d.a * front(dt, uDove, 0.03) * step(0.001, uDove) * step(uDove, 1.05);
    col = mix(col, d.rgb, da);
    col += dg * vec3(1.0, 0.95, 0.85) * 1.2;
  }

  // date: soft left-to-right wipe
  vec2 eu = (vUv - uDateBox.xy) / uDateBox.zw;
  if (eu.x >= 0.0 && eu.y >= 0.0 && eu.x <= 1.0 && eu.y <= 1.0) {
    vec4 e = texture2D(tDate, eu);
    float ea = e.a * smoothstep(eu.x, eu.x + 0.15, uDate * 1.15);
    col = mix(col, e.rgb, ea);
  }

  // sheen sweep across the whole cloth
  float dd = (vUv.x * 0.8 + vUv.y * 0.6);
  float band = exp(-pow((dd - uSheen) / 0.07, 2.0));
  col += band * vec3(0.55, 0.62, 0.95) * 0.16 * (0.4 + ca);

  // glow where the dove sinks in
  col += uGlow * 0.25 * vec3(0.8, 0.85, 1.0) * smoothstep(0.35, 0.0, length((vUv - (uDoveBox.xy + uDoveBox.zw * vec2(0.45, 0.55))) * vec2(1.0, 1.0)));

  gl_FragColor = vec4(col * fab.a, fab.a);
}`;

  class HankyGL {
    constructor(canvas, imgs, data) {
      this.canvas = canvas;
      this.data = data;
      this.u = { cal: 0, dove: 0, date: 0, sheen: -1, glow: 0 };
      const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
      if (!gl) throw new Error('no webgl');
      this.gl = gl;
      const sh = (type, src) => {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      this.p = p;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(p, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const tex = (img, unit, name, lum, nearest) => {
        const t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        const fmt = lum ? gl.LUMINANCE : gl.RGBA;
        gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, img); // throws on file:// (tainted)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(gl.getUniformLocation(p, name), unit);
        return t;
      };
      tex(imgs.fabric, 0, 'tFab');
      tex(imgs.calli, 1, 'tCal');
      tex(imgs.calliT, 2, 'tCalT', true, true);
      tex(imgs.dove, 3, 'tDove');
      tex(imgs.doveT, 4, 'tDoveT', true, true);
      tex(imgs.date, 5, 'tDate');
      const S = data.size;
      const box = (b) => [b[0] / S, b[1] / S, b[2] / S, b[3] / S];
      gl.uniform4fv(gl.getUniformLocation(p, 'uDoveBox'), box(data.linedove));
      gl.uniform4fv(gl.getUniformLocation(p, 'uDateBox'), box(data.date));
      this.loc = {};
      for (const n of ['uCal', 'uDove', 'uDate', 'uTime', 'uSheen', 'uGlow']) this.loc[n] = gl.getUniformLocation(p, n);
      gl.clearColor(0, 0, 0, 0);
    }
    resize(w, h, dpr) {
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    }
    render(time) {
      const gl = this.gl, L = this.loc, u = this.u;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(L.uCal, u.cal); gl.uniform1f(L.uDove, u.dove); gl.uniform1f(L.uDate, u.date);
      gl.uniform1f(L.uTime, time); gl.uniform1f(L.uSheen, u.sheen); gl.uniform1f(L.uGlow, u.glow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  /* 2D fallback (e.g. opened from file:// where WebGL refuses the images): simple fades/wipes. */
  class Hanky2D {
    constructor(canvas, imgs, data) {
      this.canvas = canvas; this.imgs = imgs; this.data = data;
      this.g = canvas.getContext('2d');
      this.u = { cal: 0, dove: 0, date: 0, sheen: -1, glow: 0 };
      this.tmp = document.createElement('canvas');
    }
    resize(w, h, dpr) {
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    }
    wipe(img, dx, dy, dw, dh, p) {
      if (p <= 0) return;
      const t = this.tmp, g = this.g;
      t.width = Math.ceil(dw); t.height = Math.ceil(dh);
      const k = t.getContext('2d');
      k.drawImage(img, 0, 0, t.width, t.height);
      k.globalCompositeOperation = 'destination-in';
      const gr = k.createLinearGradient(0, 0, t.width, 0);
      const e = p * 1.2;
      gr.addColorStop(U.clamp(e - 0.2, 0, 1), 'rgba(0,0,0,1)');
      gr.addColorStop(U.clamp(e, 0, 1), 'rgba(0,0,0,0)');
      k.fillStyle = p >= 1 ? '#000' : gr; k.fillRect(0, 0, t.width, t.height);
      g.drawImage(t, dx, dy, dw, dh);
    }
    render() {
      const g = this.g, W = this.canvas.width, H = this.canvas.height, S = this.data.size, u = this.u;
      g.clearRect(0, 0, W, H);
      g.drawImage(this.imgs.fabric, 0, 0, W, H);
      const k = W / S, d = this.data.linedove, e = this.data.date;
      this.wipe(this.imgs.dove, d[0] * k, d[1] * k, d[2] * k, d[3] * k, u.dove);
      this.wipe(this.imgs.calli, 0, 0, W, H, u.cal);
      this.wipe(this.imgs.date, e[0] * k, e[1] * k, e[2] * k, e[3] * k, u.date);
    }
  }

  function createHanky(canvas, imgs, data) {
    try { return new HankyGL(canvas, imgs, data); }
    catch (err) {
      console.warn('[hanky] WebGL unavailable, using 2D fallback:', err.message);
      const c2 = canvas.cloneNode(); // a canvas that has a webgl context can't give a 2d one
      canvas.replaceWith(c2);
      return new Hanky2D(c2, imgs, data);
    }
  }

  window.HankyKit = { createHanky };
})();
