(() => {
  const $ = selector => document.querySelector(selector);
  const cover = $('.cover'), art = $('.art'), canvas = $('#stones');
  const ending = $('.ending'), stage = $('.stage'), square = $('.square');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => x*x*(3-2*x);
  const ctx = canvas.getContext('2d');
  const intro = $('.intro');
  let points = [], dpr, scrollFrame, artReady = false;
  let zoom = 1, height, distance, introDistance;
  const HOLD = .7;   // screens of scroll that rest on the finished cover (matches .intro's 70svh)
  const wrap = $('.unwrapping'), parcel = $('.parcel');
  const lid = $('.lid'), inscription = $('.inscription'), bottom = $('.bottom');
  const left = $('.left'), right = $('.right'), date = $('.date');
  const progress = (t,from,duration) => ease(clamp((t-from)/duration));
  const cue = { beads:3.35, writing:5, flight:7.25, end:10.8 };
  let expansion, openScale;
  let stage3D, dropFrame, elapsed=2;
  let audio;
  const gleams = { script:$('.script-gleam'), bird:$('.bird-gleam') };
  let facets = [], liveFrame = 0, lastTick = 0;

  // Scroll only sets targets. What is shown follows with a short, critically
  // damped lag, so a quick flick plays like film instead of skipping frames.
  const lag = .18;
  const follow = { intro:{value:0,velocity:0,target:0}, end:{value:0,velocity:0,target:0} };
  function damp(s, dt) {
    if(!dt) return;
    const omega=2/lag, x=omega*dt, decay=1/(1+x+.48*x*x+.235*x*x*x);
    const change=s.value-s.target, temp=(s.velocity+omega*change)*dt;
    const before=s.target-s.value;
    s.velocity=(s.velocity-omega*temp)*decay;
    s.value=s.target+(change+temp)*decay;
    // Never overshoot the target, and come to rest exactly on it.
    if(before>0===s.value>s.target || Math.abs(s.value-s.target)<2e-4 && Math.abs(s.velocity)<2e-3) {
      s.value=s.target; s.velocity=0;
    }
  }
  const resting = s => s.value===s.target && !s.velocity;
  function snap() { for(const s of Object.values(follow)) { s.value=s.target; s.velocity=0; } }

  // Everything on the cover answers to one light, so it keeps drawing while
  // the cover is on screen, and also while either playhead is catching up.
  const onScreen = el => { const r=el.getBoundingClientRect(); return r.bottom>0 && r.top<innerHeight; };
  function live(now) {
    liveFrame=0;
    if(still.matches || document.hidden) { lastTick=0; return; }
    const dt = lastTick ? Math.min(.05,(now-lastTick)/1000) : 0;
    lastTick=now;
    const coverOn=onScreen(intro), endOn=onScreen(ending);
    damp(follow.intro,dt);
    damp(follow.end,dt);
    if(coverOn) {
      Light.update(now);
      paint(follow.intro.value, now);
    }
    if(endOn || !resting(follow.end)) closing(follow.end.value);
    if(coverOn || !resting(follow.intro) || !resting(follow.end)) liveFrame=requestAnimationFrame(live);
    else lastTick=0;
  }
  function wake() {
    if(!liveFrame && !still.matches) liveFrame=requestAnimationFrame(live);
  }
  document.addEventListener('visibilitychange',wake);

  function paperTap() {
    // Never queue a delayed sound when the browser blocks autoplay.
    if(audio?.state!=='running' || document.hidden) return;
    const rate=audio.sampleRate;
    const buffer=audio.createBuffer(1,Math.ceil(rate*.33),rate);
    const samples=buffer.getChannelData(0);
    let filtered=0;
    for(let i=0;i<samples.length;i++){
      const t=i/rate, s=t-.114;
      filtered=.72*filtered+.28*(Math.random()*2-1);
      const wood=x=>Math.sin(x*1010)+.46*Math.sin(x*1590)+.18*Math.sin(x*2450);
      samples[i]=(.04*wood(t)+.22*filtered)*Math.exp(-t*63);
      if(s>0) samples[i]+=(.084*wood(s)+.31*filtered)*Math.exp(-s*33);
    }
    const tap=audio.createBufferSource();
    tap.buffer=buffer;
    tap.connect(audio.destination);
    tap.start();
  }

  // Only the first placement runs on time. Scrolling immediately takes over.
  function settle() {
    if(dropFrame) cancelAnimationFrame(dropFrame);
    dropFrame=0;
    elapsed=2;
    cover.classList.remove('waiting','arriving');
  }
  function placeParcel() {
    if(still.matches || window.scrollY>0) return settle();
    cover.classList.remove('waiting');
    cover.classList.add('arriving');
    if(stage3D) {
      if(window.AudioContext && navigator.userActivation?.hasBeenActive){
        try {
          audio ??= new AudioContext();
          if(audio.state==='suspended') audio.resume().catch(()=>{});
        } catch { /* Silent playback remains available. */ }
      }
      let start, landed=false;
      function frame(now) {
        start ??= now;
        elapsed=(now-start)/1000;
        if(!landed && elapsed>=.95) {
          landed=true;
          if(elapsed<1.06) paperTap();
        }
        if(elapsed>=1.8) settle();
        dropFrame=elapsed<1.8 ? requestAnimationFrame(frame) : 0;
      }
      dropFrame=requestAnimationFrame(frame);
    }
    wake();
  }
  parcel.addEventListener('animationend',e=>{ if(e.animationName==='set-down') settle(); });

  function openPackage(t, now) {
    cover.classList.toggle('opening',t>.9);
    cover.classList.toggle('show-cloth',t>=3);
    wrap.hidden = t>=cue.beads;
    if(wrap.hidden) return;
    wrap.style.opacity = 1-progress(t,3.04,.31);
    if(stage3D) {
      stage3D.draw(t,elapsed,{lx:Light.x,ly:Light.y,clock:now/1000});
      return;
    }
    const lift = progress(t,.9,.9);
    const spread = progress(t,1.5,.68);
    const zoomIn = progress(t,2.45,.90);
    lid.style.transform = 'rotateX('+177*lift+'deg)';
    // Inherit the loading state until the package is visible.
    inscription.style.visibility = lift>.5 ? 'hidden' : 'inherit';
    bottom.style.transform = 'rotateX('+(-176*progress(t,1.26,.79))+'deg)';
    left.style.transform = 'rotateY('+(-178*spread)+'deg)';
    right.style.transform = 'rotateY('+178*progress(t,1.57,.68)+'deg)';
    const pullBack = progress(t,.94,1.14);
    const scale = openScale**pullBack*(expansion/openScale)**zoomIn;
    parcel.style.transform = 'rotate('+(-9-22*pullBack+31*zoomIn)+'deg) scale('+scale+')';
  }

  // Continue the original embroidery at its cropped edges. Coordinates and
  // reveal steps use the same space as calli.webp and its stitch map.
  const flourishes = [
    [118,139,'M313 1226 C322 1283 409 1265 464 1226 Q359 1280 316 1226 Z'],
    [130,144,'M603 1226 Q620 1269 674 1234 Q625 1258 612 1226 Z'],
    [199,206,'M1226 1036 C1251 1018 1249 1003 1226 991 L1226 994 C1244 1004 1244 1020 1226 1041 Z'],
    [252,255,'M1226 1164 C1267 1161 1278 1190 1257 1207 C1274 1190 1261 1164 1226 1169 Z']
  ].map(([from,to,path])=>({from,to,path:new Path2D(path)}));
  // Each map value identifies when a stitch is revealed. Read only the
  // embedded maps so the artwork can also be opened directly from disk.
  async function embroidery(selector, file, map, x, y, w, h) {
    const el = $(selector);
    el.width = w; el.height = h;
    const g = el.getContext('2d');
    const [ink, timing] = await Promise.all([U.loadImage('assets/img/'+file+'.webp'), U.loadImage(map)]);
    const mask = document.createElement('canvas');
    mask.width = w; mask.height = h;
    const m = mask.getContext('2d');
    m.drawImage(timing,-x,-y);
    const pixels = m.getImageData(0,0,w,h);
    const groups = Array.from({length:255},()=>[]);
    for(let i=0;i<pixels.data.length;i+=4) {
      if(pixels.data[i+3] && pixels.data[i]<255) groups[pixels.data[i]].push(i+3);
      pixels.data[i+3]=0;
    }
    let last = -1;
    return progress => {
      const step = Math.floor(progress*255);
      if(step===last) return;
      for(let i=Math.min(last,254);i>step;i--) for(const p of groups[i]) pixels.data[p]=0;
      for(let i=last+1;i<=step && i<255;i++) for(const p of groups[i]) pixels.data[p]=255;
      last=step;
      g.clearRect(0,0,w,h);
      g.drawImage(ink,-x,-y);
      if(selector==='.bird') g.drawImage(ink,-x,-y);
      if(step<255) {
        m.putImageData(pixels,0,0);
        g.globalCompositeOperation='destination-in';
        g.drawImage(mask,0,0);
        g.globalCompositeOperation='source-over';
      }
      if(selector==='.script') {
        g.save();
        g.translate(-x,-y);
        g.fillStyle='#edeae6';
        for(const stroke of flourishes) {
          g.globalAlpha=clamp((step-stroke.from)/(stroke.to-stroke.from));
          g.fill(stroke.path);
        }
        g.restore();
      }
    };
  }
  const clip = window.DOVE_CLIPS?.fly;
  const outline = $('.bird'), names = $('h1'), next = $('.next');
  const feather = document.createElement('canvas');
  const tint = feather.getContext('2d');
  let lastFrame = -1;
  function silverFrame(frame) {
    if(lastFrame!==frame) {
      feather.width=clip.fw;
      feather.height=clip.fh;
      tint.drawImage(flight,frame%clip.cols*clip.fw,Math.floor(frame/clip.cols)*clip.fh,
        clip.fw,clip.fh,0,0,clip.fw,clip.fh);
      tint.globalCompositeOperation='source-atop';
      tint.fillStyle='rgba(180,202,255,.18)';
      tint.fillRect(0,0,clip.fw,clip.fh);
      lastFrame=frame;
    }
    return feather;
  }
  let bird, script, flight, targetX, targetY, span;

  function approach(t) {
    if(!flight || t<=.85 || t>=4.05) return;
    const u = clamp((t-.85)/2.45);
    const travel = 1-(1-u)**1.6;
    const turn = ease(clamp((u-.48)/.52));
    const dissolve = ease(clamp((t-3.02)/1.03));
    const origin = Math.min(wLimit+span*.6, targetX+artWidth*1.18);
    const x = origin+(targetX-origin)*travel;
    const y = Math.max(span*.91,targetY*(.30+.70*travel)-span*.27*Math.sin(Math.PI*travel));
    // Finish on the raised-wing frame, slowing the final upstroke.
    const elapsed = Math.min(2.1,t-.85);
    const remaining = (2.1-elapsed)+.35*(1-clamp((t-2.95)/.7))**2;
    const frame = (clip.up+clip.n*2-Math.round(remaining*clip.fps))%clip.n;
    const size = span*(.78+.17*travel+.08*Math.sin(Math.PI*travel))/clip.body;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(-.39-.42*turn);
    ctx.scale(-size,size);
    ctx.globalAlpha = ease(clamp((t-.85)/.45))*(1-dissolve);
    ctx.drawImage(silverFrame(frame),-clip.ax,-clip.ay);
    ctx.restore();
  }
  function layout() {
    const w = cover.clientWidth, h = cover.clientHeight, a = art.clientWidth;
    stage3D?.resize(w,h);
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w*dpr);
    canvas.height = Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const box = outline.getBoundingClientRect(), page = cover.getBoundingClientRect();
    span = box.width;
    targetX = box.left-page.left+span*.46;
    targetY = box.top-page.top+box.height*.73;
    const packet = Math.min(w*.73,h*.51);
    expansion = Math.max(w,h)/packet*1.12;
    openScale = Math.min(w/2.46,h/3.35)/packet;
    const scale = Math.min(a*1.05,h*.63)/HANKY.size;
    // Finish the arch above the original cut edge.
    const arch = [[871,18,5.7],[891,7,5.5],[913,0,5.2],[936,-3,5],
      [959,-2,5.1],[982,4,5.4]];
    const upper = (x,y,r)=>[(w-a)/2+a*(.035+.93*x/HANKY.size),
      h*.39+(y-654)*scale, Math.max(1.2,r*scale)];
    const lettering = $('.script').getBoundingClientRect();
    const inkScale = lettering.width/994;
    const lower = (x,y,r)=>[lettering.left-page.left+(x-290)*inkScale,
      lettering.top-page.top+(y-600)*inkScale, Math.max(1.2,r*inkScale)];
    const beads = [...HANKY.crystals,...arch,[876,766,5.4],[886,814,5.3]];
    points = beads.filter(([x,y])=>!(x>800 && y>550 && y<650))
      .map(p=>p[1]<650 ? upper(...p) : lower(...p));
    // The type and the upper motif scale independently. Continue the strand
    // between them at the same spacing, even on tall phone screens.
    const [ax,ay] = upper(855.5,509.5,5);
    const [bx,by] = lower(857.6,655.2,5);
    const count = Math.ceil(Math.hypot(bx-ax,by-ay)/(25*inkScale));
    for(let i=1;i<count;i++){
      const f=i/count;
      points.push([ax+(bx-ax)*ease(f),ay+(by-ay)*f,Math.max(1.2,5.35*inkScale)]);
    }
    points.sort(([x,y],[x2,y2])=>y-x*.52-(y2-x2*.52));
    // Each stone faces the light at its own angle: neighbours flash in turn
    // as the light travels, and the odd one twinkles by itself.
    const facet = U.rng(619);
    facets = points.map(([x,y])=>({
      x:.75*(x/w*2-1)+.55*(facet()*2-1), y:.75*(y/h*2-1)+.55*(facet()*2-1),
      speed:.22+.3*facet(), phase:facet()*6.283, turn:.25+(facet()-.5)*.6
    }));
    // Thread sheen is masked by the same artwork the canvases draw.
    const ink = lettering.width/994, wing = outline.getBoundingClientRect().width/300;
    for(const [el,size,x,y] of [[gleams.script,1232*ink,-290*ink,-600*ink],[gleams.bird,300*wing,0,0]]) {
      el.style.webkitMaskSize = el.style.maskSize = size+'px auto';
      el.style.webkitMaskPosition = el.style.maskPosition = x+'px '+y+'px';
    }
    // The story plays over the same scroll as before; the extra HOLD screens of
    // .intro (see keepsake.css) leave the finished cover in place a while longer.
    introDistance = Math.max(1,(intro.offsetHeight-h*(1+HOLD))*.92);
    height = stage.clientHeight;
    distance = Math.max(1,ending.offsetHeight-height);
    zoom = Math.min(stage.clientWidth*.94,height*.79)/square.offsetWidth;
    scroll();
    snap();
    render();
  }
  function scroll() {
    scrollFrame = 0;
    follow.end.target = still.matches ? 1 : clamp(-ending.getBoundingClientRect().top/distance);
    follow.intro.target = still.matches ? 1 : clamp(-intro.getBoundingClientRect().top/introDistance);
    if(follow.intro.target>0) settle();
    if(still.matches) {
      snap();
      render();
    } else wake();
  }
  // Draw both playheads where they stand now (used when there is no lag).
  function render() {
    paint(follow.intro.value, performance.now());
    closing(follow.end.value);
  }
  // The finished handkerchief zooms out as the last section scrolls by.
  function closing(t) {
    const k = ease(clamp(t/.86));
    const s = zoom**(1-k);
    square.style.transform = 'translateY(-50%) scale('+s+')';
    const opacity = clamp((t-.74)/.23);
    $('.sign').style.opacity = opacity;
    $('.again').style.opacity = opacity;
    $('.again').style.visibility = opacity ? 'visible' : 'hidden';
  }
  // A crystal lights up when the light reaches its facet angle.
  function sparkle(f, lx, ly, clock) {
    const dx=lx-f.x, dy=ly-f.y;
    const sweep=Math.exp(-(dx*dx+dy*dy)*22);
    const twinkle=Math.max(0,Math.sin(clock*f.speed+f.phase))**900;
    return Math.max(sweep,.8*twinkle);
  }
  function paint(position, now) {
    // One reversible playhead. No elapsed time advances while reading.
    // Whole-number scroll offsets can stop a hair short of the end.
    const t = position>.999 ? cue.end : .9+position*(cue.end-.9);
    const flyTime = t-cue.flight+.85;
    const lx = Light.x, ly = Light.y, clock = now/1000;
    cover.style.setProperty('--sx',(50+lx*30).toFixed(2)+'%');
    cover.style.setProperty('--sy',(36+ly*24).toFixed(2)+'%');
    // Keeps the sheen band on the lettering across the light's whole range.
    cover.style.setProperty('--gx',(50-lx*18-ly*5).toFixed(2)+'%');
    openPackage(t, now);
    date.style.opacity = progress(t,cue.beads+.7,.9);
    if(artReady) {
      bird(flight ? 1 : clamp((t-cue.flight)/1.45));
      const drawn = flight ? progress(flyTime,3,.9) : 1;
      outline.style.opacity = drawn;
      script(clamp((t-cue.writing)/2.18));
      // Silk catches the light only once the stitching is finished.
      const satin = still.matches ? 0 : progress(t,cue.writing+2.18,.5);
      cover.style.setProperty('--dim',(.3*satin).toFixed(3));
      gleams.script.style.opacity = .5*satin;
      gleams.bird.style.opacity = still.matches ? 0 : .55*drawn;
    }
    const title = progress(t,flight ? 9.95 : 8.65,.8);
    names.style.opacity = next.style.opacity = title;
    next.hidden = !title;
    ctx.clearRect(0,0,canvas.width/dpr,canvas.height/dpr);
    for(const [i,[x,y,r]] of points.entries()) {
      const age = t-cue.beads-i*1.38/points.length;
      if(age<=0) break;
      if(x<0 || x>wLimit) continue;
      const set = progress(age,0,.21);
      ctx.save();
      ctx.globalAlpha = set;
      ctx.translate(x,y-5*(1-set));
      const size = 1+.48*(1-set);
      ctx.scale(size,size);
      ctx.translate(-x,-y);
      Crystal.drawCrystal(ctx,x,y,r,dpr);
      const f = facets[i];
      const glow = set<1 || still.matches ? 0 : sparkle(f,lx,ly,clock);
      // The specular point slides across the dome toward the light.
      ctx.fillStyle='rgba(246,243,228,'+(.46+.5*glow)+')';
      ctx.beginPath();
      ctx.arc(x+lx*r*.2,y-r*.37+ly*r*.14,r*.34,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
      if(!still.matches) {
        const light = Math.exp(-((age-.19)**2)*165);
        if(light>.02) Crystal.drawGlint(ctx,x,y,r*8,light*.75,.25);
        if(glow>.03) Crystal.drawGlint(ctx,x,y,r*(5+9*glow),glow*.95,f.turn);
      }
    }
    approach(flyTime);
  }
  let artWidth, wLimit;
  function resize(){ artWidth=art.clientWidth; wLimit=cover.clientWidth; layout(); }
  window.addEventListener('scroll',()=>{
    if(!scrollFrame) scrollFrame=requestAnimationFrame(scroll);
  },{passive:true});
  window.addEventListener('resize',resize);
  still.addEventListener('change',resize);
  $('.again').addEventListener('click',e=>{
    e.preventDefault();
    window.scrollTo({top:0,behavior:'instant'});
    scroll();
    snap();
    placeParcel();
    if(stage3D && !still.matches) elapsed=0;
    render();
    cover.focus({preventScroll:true});
  });
  resize();
  async function initParcel() {
    if(still.matches) return;
    try {
      stage3D=await window.makeParcel(wrap);
      stage3D.resize(cover.clientWidth,cover.clientHeight);
      elapsed=cover.classList.contains('waiting')?0:2;
      cover.classList.add('spatial');
      wake();
      wrap.querySelector('canvas').addEventListener('webglcontextlost',()=>{
        settle();
        stage3D=null;
        wrap.querySelector('canvas').remove();
        cover.classList.remove('spatial');
        wake();
      });
    } catch(error) {
      console.warn('Using CSS package',error);
      stage3D=null;
      cover.classList.remove('spatial');
    }
  }
  initParcel().then(()=>{
    if(cover.classList.contains('waiting')) placeParcel();
  });
  Promise.all([
    embroidery('.bird','linedove',stitches[0],0,0,300,292),
    embroidery('.script','calli',stitches[1],290,600,994,684),
    clip && !still.matches ? U.loadImage(clip.src).catch(()=>null) : null
  ]).then(parts=>{
    [bird,script,flight]=parts;
    artReady=true;
    resize();
  });
})();
