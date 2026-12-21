// The lid is printed with Cormorant Garamond. Its stylesheet loads without
// blocking the page, so wait for it (briefly) before drawing the print.
async function latinType() {
  const sheet = document.querySelector('link[href*="Cormorant"]');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  if (sheet && !sheet.sheet) await Promise.race([
    new Promise(r => { sheet.addEventListener('load', r, { once: true }); sheet.addEventListener('error', r, { once: true }); }),
    wait(1000)
  ]);
  await Promise.race([Promise.all([
    document.fonts.load('190px ParcelScript','For You Minyoung & Yeseom'),
    document.fonts.load('italic 400 50px "Cormorant Garamond"', 'from')
  ]).catch(() => {}), wait(2500)]);
}
// XY is the table plane. One world unit is the width of the package.
window.makeParcel = async function (host) {
  const T = window.THREE;
  if (!T) throw Error('Three.js unavailable');
  const local = location.protocol === 'file:';
  if (local && !window.parcelMaps) await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.onload=resolve; script.onerror=reject;
    script.src='assets/data/parcel.js'; document.head.append(script);
  });
  const urls=local ? window.parcelMaps : ['walnut.jpg','ultramarine.jpg','linedove.webp','cotton.webp'].map(f=>'assets/img/'+f);
  const [wood,linen,dove,cotton]=await Promise.all([...urls.map(U.loadImage),latinType()]);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,1,.025,35);
  const sun=new T.DirectionalLight(0xffefdc,2.04);
  sun.position.set(-2.4,3.6,6);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-1.85,right:1.85,top:1.85,bottom:-1.85,near:.2,far:14});
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias=-.00023;
  sun.shadow.normalBias=.002;
  scene.add(sun,new T.HemisphereLight(0xfffaff,0xe2bb9c,1.41));
  const texture=image=>{
    const map=new T.Texture(image);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    map.needsUpdate=true;
    return map;
  };
  function mesh(parent,geo,mat,x=0,y=0,z=0){
    const obj=new T.Mesh(geo,mat);
    obj.position.set(x,y,z);
    obj.castShadow=obj.receiveShadow=true;
    parent.add(obj);
    return obj;
  }
  const matte=(color,map=null)=>new T.MeshStandardMaterial({color,map,roughness:.89});
  const grain=texture(wood);
  grain.wrapS=grain.wrapT=T.MirroredRepeatWrapping;
  const table=mesh(scene,new T.PlaneGeometry(28,28),matte(0xfffafa,grain));
  table.castShadow=false;
  // Broad penumbra precedes the box. The directional shadow takes over at contact.
  const shade=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{alpha:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float alpha;
      void main(){
        vec2 edge=abs(v-.5);
        float d=length(max(edge-.13,0.));
        gl_FragColor=vec4(.085,.034,.012,alpha*(1.-smoothstep(.015,.34,d)));
      }`
  });
  const penumbra=mesh(scene,new T.PlaneGeometry(2.6,2.6),shade,0,0,.0005);
  penumbra.castShadow=penumbra.receiveShadow=false;
  const group=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  };
  const pack=group(scene);
  const paper=matte(0xfffefb), edge=matte(0xf5ebd9);
  const fibers=new T.Texture(cotton);
  fibers.wrapS=fibers.wrapT=T.RepeatWrapping;
  fibers.repeat.set(1.45,1.45);
  fibers.needsUpdate=true;
  paper.bumpMap=fibers;
  paper.bumpScale=.006;
  paper.roughness=.81;
  // Use the same cotton relief as the invitation. Mipmaps keep it stable in motion.
  paper.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float tooth=texture2D(bumpMap,vBumpMapUv).r-.502;
      float pulp=texture2D(bumpMap,vBumpMapUv*.45).r-.502;
      diffuseColor.rgb*=.986+tooth*1.55+pulp*.68;`);
  };
  const panel=(parent,w,h,z,material,x=0,y=0,depth=.005,r=.012)=>{
    const path=new T.Shape(), a=w/2,b=h/2;
    path.moveTo(-a+r,-b);path.lineTo(a-r,-b);path.quadraticCurveTo(a,-b,a,-b+r);
    path.lineTo(a,b-r);path.quadraticCurveTo(a,b,a-r,b);path.lineTo(-a+r,b);
    path.quadraticCurveTo(-a,b,-a,b-r);path.lineTo(-a,-b+r);path.quadraticCurveTo(-a,-b,-a+r,-b);
    const geo=new T.ExtrudeGeometry(path,{depth,bevelSize:.001,bevelThickness:.001,bevelSegments:2,curveSegments:6});
    return mesh(parent,geo,material,x,y,z);
  };
  panel(pack,1,1,0,edge,0,0,.009);
  const textile=texture(linen);
  textile.wrapS=textile.wrapT=T.RepeatWrapping;
  const fabric=group(pack);
  panel(fabric,.962,.96,.01,matte(0x061164),0,0,.045,.018);
  const weave=new T.MeshLambertMaterial({map:textile,color:0xbbe3d4});
  mesh(fabric,new T.PlaneGeometry(.947,.947),weave,0,0,.057);
  const side=(x,y,w,h,height)=>mesh(pack,new T.BoxGeometry(w,h,height),edge,x,y,height/2);
  side(0,.496,.995,.008,.08); side(0,-.496,.995,.008,.071);
  side(-.496,0,.008,.988,.064);side(.496,0,.008,.988,.064);
  const left=group(pack,-.5,0,.064),right=group(pack,.5,0,.064);
  const bottom=group(pack,0,-.5,.072),top=group(pack,0,.5,.081);
  panel(left,.28,.974,0,paper,.14,0,.004,.035);
  panel(right,.28,.974,0,paper,-.14,0,.004,.035);
  panel(bottom,.99,.54,0,paper,0,.27,.004,.035);
  panel(top,.998,.93,0,paper,0,-.465,.006,.029);
  panel(top,.32,.105,.001,edge,0,-.94,.003,.023);
  // Separate metallic print layer. Sweep the reflection across ink only.
  const ink=document.createElement('canvas');ink.width=1024;ink.height=952;
  const g=ink.getContext('2d');
  g.strokeStyle='rgba(255,255,255,.52)';g.lineWidth=1.6;g.strokeRect(51,51,922,850);
  g.strokeStyle='rgba(255,255,255,.24)';g.lineWidth=3;g.strokeRect(61,61,902,830);
  g.textAlign='center';g.fillStyle='#fff';
  for(let i=0;i<5;i++)g.drawImage(dove,457,133,110,107);
  g.font='190px ParcelScript, cursive';
  g.fillText('For You',502,478,780);
  g.font='italic 400 50px "Cormorant Garamond", Georgia, serif';
  g.letterSpacing='4px';
  g.fillText('from',514,602);
  g.letterSpacing='0px';
  g.font='82px ParcelScript, cursive';
  g.fillText('Minyoung & Yeseom',512,734,790);
  const foil=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{ink:{value:texture(ink)},shine:{value:-1},gain:{value:1}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 v;uniform sampler2D ink;uniform float shine,gain;
      void main(){
        float d=v.x+.26*v.y-shine;
        float flash=gain*exp(-d*d*66.);
        float a=texture2D(ink,v).a;
        vec3 silver=mix(vec3(.09,.11,.16),vec3(.43,.43,.44),.5+.5*sin(13.*v.y+5.*v.x));
        vec3 metal=mix(silver,vec3(.99,.985,.955),flash*.9);
        // Keep foil highlights inside the printed strokes.
        gl_FragColor=vec4(metal,a);
      }`
  });
  const label=mesh(top,new T.PlaneGeometry(.995,.927),foil,0,-.465,.0076);
  label.castShadow=label.receiveShadow=false;
  const api={resize,draw};
  let glow0=null;
  let width,height,unit,dist;
  function resize(w,h){
    if(!w||!h||width===w&&height===h)return;
    width=w;height=h;
    renderer.setPixelRatio(Math.min(3,devicePixelRatio,2400/Math.max(w,h),Math.sqrt(2300000/(w*h))));
    renderer.setSize(w,h,false);
    unit=Math.min(.72*w,.50*h);
    dist=Math.max(3.05,h/unit*1.38);
    camera.aspect=w/h;
    const tiles=28/(Math.max(w,h)/unit*1.27);
    grain.repeat.set(tiles,tiles);grain.offset.set(.5-tiles/2,.5-tiles/2);
    // Match the CSS weave pitch at the full-screen transition.
    const repeats=.947*1.22*Math.max(w,h)/420;
    textile.repeat.set(repeats,repeats);
    textile.offset.set((1-repeats)/2,(1-repeats)/2);
  }
  const rad=T.MathUtils.degToRad;
  const smooth=(t,start,duration)=>{const x=T.MathUtils.clamp((t-start)/duration,0,1);return x*x*(3-2*x)};
  const corner=new T.Vector3();
  // fx: light {lx, ly} and a clock in seconds.
  function draw(t,seconds,fx={}){
    if(!width)return;
    const lx=fx.lx||0, ly=fx.ly||0;
    const drop=T.MathUtils.clamp((seconds-.28)/.67,0,1);
    const impact=seconds-.95, dt=Math.max(0,impact);
    const rest=smooth(dt,0,.125);
    const air=1-drop*drop;
    const bounce=Math.sin(dt*31)*Math.exp(-dt*11);
    const lift=smooth(t,.9,.91),spread=smooth(t,1.5,.68),back=smooth(t,.94,1.14),zoom=smooth(t,2.45,.9);
    const tilt=rad(24*(1-back));
    const shake=dt<.35 ? .013*Math.sin(dt*86)*Math.exp(-dt*17) : 0;
    const scale=(Math.min(width/2.58,height/3.65)/unit)**back;
    const size=scale*(Math.max(width,height)*1.22/unit/scale)**zoom;
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(height/(unit*size*dist*2)));
    // Slight parallax with the light, gone by the time the cloth fills the view.
    const sway=.03*dist*(1-zoom);
    camera.position.set(shake+lx*sway,-Math.sin(tilt)*dist+ly*sway*.6,Math.cos(tilt)*dist);
    camera.lookAt(0,shake*.75,.04);
    camera.updateProjectionMatrix();
    pack.visible=seconds>=.28;
    fabric.visible=lift>0;
    const slide=1-smooth(dt,0,.26);
    pack.rotation.set(rad(-(1-rest)*(8+32*air)+bounce*2),rad((1-rest)*(-6-19*air)),
      rad(9+9*air+2.8*slide+20*back-29*zoom),'ZXY');
    // Keep the lowest of the four base corners on or above the tabletop.
    let low=0;
    for(const x of [-.5,.5])for(const y of [-.5,.5])
      low=Math.min(low,corner.set(x,y,0).applyQuaternion(pack.quaternion).z);
    const altitude=air*dist*.53;
    penumbra.position.set(.24*air,-.46*air,.0005);
    penumbra.rotation.z=pack.rotation.z;
    shade.uniforms.alpha.value=.35*smooth(seconds,0,.31)*air;
    penumbra.visible=air>0;
    pack.position.set(-.045*slide,-altitude*Math.tan(tilt)+.044*slide,altitude-low+.002);
    top.rotation.x=-rad(178*lift+Math.max(0,7*Math.sin(dt*21)*Math.exp(-dt*6)));
    bottom.rotation.x=rad(177*smooth(t,1.26,.79));
    left.rotation.y=-rad(178*spread);right.rotation.y=rad(178*smooth(t,1.57,.68));
    // The landing sweep runs once; afterwards the foil follows the light.
    if(seconds<1.75){
      glow0=null;
      foil.uniforms.shine.value=-.34+1.94*smooth(seconds,1.03,.7);
      foil.uniforms.gain.value=1;
    }else{
      glow0??=fx.clock||0;
      foil.uniforms.shine.value=.52+.62*lx-.3*ly;
      foil.uniforms.gain.value=.85*smooth((fx.clock||0)-glow0,0,1.4);
    }
    sun.position.set(-2.4-.22*(1-smooth(seconds,0,1.75))+1.3*lx,3.6-1.1*ly,6);
    renderer.render(scene,camera);
  }
  host.append(renderer.domElement);
  return api;
};

