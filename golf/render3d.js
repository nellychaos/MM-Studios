// Scout Golf renderer: the A2 art direction (artmock-a2) built from hole data. Presentation only: it never touches the sim.
// window.GolfRender.create(container, { sky: { time, weather, mph, dir }, still }) -> view API (see the end of this file).
// Course (x, y) metres map to world X = x - W/2, Z = H/2 - y. Draw-call budget on phones: about 40 (render.info.calls in ?debug).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TIMES, WEATHERS } from './presets.js';

const C = c => new THREE.Color(c);
// presentation randomness only (tree sway phases, rain): seeded so screenshots repeat
function prng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function create(container, opts) {
  const sky0 = opts.sky, T = TIMES[sky0.time] || TIMES.midday, WX = WEATHERS[sky0.weather] || WEATHERS.clear, night = T.lamps > .5, rnd = prng(7);
  const vw = () => container.clientWidth || innerWidth, vh = () => container.clientHeight || innerHeight;
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!opts.still });
  R.setPixelRatio(Math.min(devicePixelRatio, opts.still ? 1 : 2)); R.setSize(vw(), vh());
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = T.exposure; R.outputColorSpace = THREE.SRGBColorSpace;
  R.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block'; container.prepend(R.domElement);
  const S = new THREE.Scene(), fogCol = C(T.fog).lerp(C('#9AA3A8'), WX.desat * .6);
  S.fog = new THREE.Fog(fogCol, T.fogNear * WX.fogMul + 20, T.fogFar * Math.max(.45, WX.fogMul) + 40);
  const cam = new THREE.PerspectiveCamera(45, vw() / vh(), .1, 700);
  const windRad = THREE.MathUtils.degToRad(sky0.dir), wind01 = Math.min(1, sky0.mph / 24);
  const U = { uTime: { value: 0 }, uWind: { value: wind01 }, uWindDir: { value: new THREE.Vector2(Math.sin(windRad), -Math.cos(windRad)) },
    uRim: { value: C(T.rim).multiplyScalar(.35 * (1 - WX.desat * .5)) }, uWet: { value: WX.wet }, uDesat: { value: WX.desat } };

  // ---- materials (A2: 3-band toon, rim, wet, desaturation, sway; inverted-hull ink) ----
  const ramp = (() => { const d = new Uint8Array([78, 78, 78, 255, 168, 168, 168, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  const SWAY = `if(uSway>0.){ vec4 wp=modelMatrix*vec4(transformed,1.);
    #ifdef USE_INSTANCING
      wp=modelMatrix*instanceMatrix*vec4(transformed,1.);
    #endif
    float h=max(transformed.y,0.)*uSway; float g=sin(uTime*(1.3+uWind*2.2)+wp.x*.35+wp.z*.27)*.5+.5; float f=sin(uTime*6.+wp.x*2.+wp.z*1.7)*.15; vec2 d=uWindDir*(0.15+uWind*0.85)*(g+f)*h; transformed.x+=d.x; transformed.z+=d.y; }`;
  function toon(color, o = {}) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, map: o.map || null, side: o.side || THREE.FrontSide, emissive: o.emissive || 0, emissiveIntensity: o.ei || 1, transparent: !!o.transparent, opacity: o.opacity ?? 1 });
    const sway = o.sway || 0, rim = o.rim ?? 1, wet = o.wet ?? 1;
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.uniforms.uSway = { value: sway }; sh.uniforms.uRimK = { value: rim }; sh.uniforms.uWetK = { value: wet };
      sh.vertexShader = 'uniform float uTime,uWind,uSway;uniform vec2 uWindDir;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY);
      sh.fragmentShader = 'uniform vec3 uRim;uniform float uWet,uDesat,uRimK,uWetK;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=1.-uWet*uWetK*.28; float lum=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lum),uDesat*.55);')
        .replace('#include <opacity_fragment>', '#include <opacity_fragment>\n { float fr=1.-abs(dot(normalize(normal),normalize(vViewPosition))); outgoingLight+=uRim*uRimK*smoothstep(.55,.95,fr); }'); };
    return m;
  }
  const INK = night ? 0x05060c : 0x14110d;
  const inkMat = (th, sway = 0) => { const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, fog: true });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { uSway: { value: sway } }); sh.vertexShader = 'uniform float uTime,uWind,uSway;uniform vec2 uWindDir;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed+=normalize(normal)*${th.toFixed(3)};\n` + SWAY); }; return m; };
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

  // ---- sky (A2) ----
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - T.sunEl), THREE.MathUtils.degToRad(T.sunAz + 180));
  const skyM = new THREE.Mesh(new THREE.SphereGeometry(500, 40, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { hor: { value: C(T.sky[0]).lerp(C('#A9B1B6'), WX.desat) }, mid: { value: C(T.sky[1]).lerp(C('#8E99A3'), WX.desat) }, top: { value: C(T.sky[2]).lerp(C('#6B7783'), WX.desat * .8) },
      sunD: { value: sunDir }, sunC: { value: C(T.sun) }, cl: { value: C(T.cloud).lerp(C('#C9CED3'), WX.desat * .7) }, cs: { value: C(T.cloudShade).lerp(C('#6F7A86'), WX.desat) },
      cover: { value: WX.cover }, stars: { value: T.stars * (1 - WX.cover * .8) }, uTime: U.uTime, sunVis: { value: WX.sunMul } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 hor,mid,top,sunC,cl,cs,sunD;uniform float cover,stars,uTime,sunVis;
    float h21(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
    float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 q){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(q);q*=2.03;a*=.5;}return s;}
    void main(){ float y=clamp(p.y,0.,1.); vec3 c=mix(hor,mid,smoothstep(0.,.22,y)); c=mix(c,top,smoothstep(.2,.85,y));
      float sd=max(dot(p,normalize(sunD)),0.); c+=sunC*(pow(sd,8.)*.35+pow(sd,300.)*1.6)*sunVis;
      vec2 sp=floor(p.xz/(p.y+.2)*180.); float st=step(.996,h21(sp))*smoothstep(.1,.5,y)*stars; c+=vec3(st)*(.6+.4*sin(uTime*3.+h21(sp+3.)*20.));
      vec2 q=p.xz/(p.y+.12);
      for(int L=0;L<2;L++){ float fl=float(L); vec2 qq=q*(1.1+fl*.8)+vec2(uTime*.01*(1.+fl),fl*7.);
        float d=fbm(qq*.9)+.25*fbm(qq*3.1); float th=1.05-cover*.75+fl*.06; float m=smoothstep(th,th+.06,d);
        float shade=smoothstep(th+.02,th+.28,d+.12*fbm(qq*2.+3.)); vec3 cc=mix(cl,cs,1.-floor(shade*3.)/3.);
        cc+=sunC*pow(sd,4.)*.25*sunVis; c=mix(c,cc,m*smoothstep(.0,.12,y)*(.92-fl*.15)); }
      c=mix(c,hor,smoothstep(.12,0.,y)*.6); gl_FragColor=vec4(c,1.);}` }));
  S.add(skyM);
  // ---- light ----
  S.add(new THREE.HemisphereLight(C(T.hemiSky), C(T.hemiGround), T.hemi));
  const sun = new THREE.DirectionalLight(C(T.sun), T.sunInt * WX.sunMul); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = WX.cover > .8 ? 8 : 3; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; S.add(sun, sun.target);
  if (night) { const moon = new THREE.Mesh(new THREE.CircleGeometry(8, 40), new THREE.MeshBasicMaterial({ color: 0xEEF0FF, fog: false })); moon.position.copy(sunDir).multiplyScalar(380); moon.lookAt(0, 0, 0); S.add(moon);
    const fl = new THREE.PointLight(0xFFF1D6, 220, 90, 1.2); fl.position.set(0, 14, 0); S.add(fl); }
  // ---- far hills: one merged mesh with vertex colours (1 draw call) ----
  { const gs = []; T.far.forEach((col, i) => { for (let k = 0; k < 7; k++) { const r = 34 + ((k * 37 + i * 11) % 25), g = new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, .3 + i * .05, 1);
      g.translate(-230 + k * 75 + i * 22, -3, -230 + i * 38); const c = C(col).lerp(fogCol, .25 - i * .08), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let j = 0; j < n; j++) a.set([c.r, c.g, c.b], j * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); gs.push(g); } });
    S.add(new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))); }
  // ---- ground beyond the hole ----
  const roughTex = canvasTex(256, 256, (g, w, h) => { for (let i = 0; i < 2; i++) { g.fillStyle = T.grass[i]; g.fillRect(0, i * h / 2, w, h / 2); } for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,220' : '0,30,10'},${.04 + rnd() * .05})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 2 + rnd() * 3); } });
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping; roughTex.repeat.set(60, 60);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), toon(0xffffff, { map: roughTex, rim: 0 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.02; ground.receiveShadow = true; S.add(ground);

  // ---- water material (A2), ripple rings spread over the hole's water box ----
  const waterMat = new THREE.ShaderMaterial({ fog: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, deep: { value: C(T.water[0]) }, skyc: { value: C(T.water[1]).lerp(C('#9AA3A8'), WX.desat * .5) }, rain: { value: WX.rain }, wind: U.uWind, sunD: { value: sunDir }, sunC: { value: C(T.sun) }, box: { value: new THREE.Vector4(0, 0, 10, 10) } },
    vertexShader: 'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 wp;uniform float uTime,rain,wind;uniform vec3 deep,skyc,sunD,sunC;uniform vec4 box;
    float h(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5);}
    void main(){ vec3 v=normalize(cameraPosition-wp); float fr=pow(1.-max(v.y,0.),2.2);
      float w=sin(wp.x*1.7+uTime*1.3)*sin(wp.z*2.1-uTime*1.1)*(.3+wind); w+=sin((wp.x+wp.z)*4.+uTime*2.)*.15;
      float ring=0.; for(int i=0;i<10;i++){ vec2 c=box.xy+vec2(h(vec2(float(i),1.)),h(vec2(float(i),2.)))*box.zw; float ph=fract(uTime*.35+h(vec2(float(i),3.))); float d=length(wp.xz-c);
        ring+=smoothstep(.07,0.,abs(d-ph*(1.2+rain)))*(1.-ph)*(i<4?1.:rain); }
      vec3 c=mix(deep,skyc,clamp(fr*.55+.12+w*.1,0.,1.)); c+=step(.55,fract((wp.z+w*.4)*.9))*.06;
      c=mix(c,vec3(1.),clamp(ring,0.,1.)*.55); vec3 r=reflect(-v,vec3(0,1,0)); c+=sunC*pow(max(dot(r,normalize(sunD)),0.),60.)*.8; gl_FragColor=vec4(c,1.);}` });

  // ---- instanced trees: trunks, crowns, crown ink (3 draw calls for every tree on the hole and round it) ----
  const leafCol = C(T.grass[0]).multiplyScalar(.72);
  const crownGeo = new THREE.IcosahedronGeometry(1, 1), trunkGeo = new THREE.CylinderGeometry(.16, .26, 1.6, 6); trunkGeo.translate(0, .8, 0);
  function trees(list) { // list: [[X, Z, s]] in world
    const g = new THREE.Group(), n = list.length * 3, crowns = new THREE.InstancedMesh(crownGeo, toon(leafCol, { sway: .04, rim: 1.2 }), n), inks = new THREE.InstancedMesh(crownGeo, inkMat(.06, .04), n), trunks = new THREE.InstancedMesh(trunkGeo, toon(0x6E4A30, { rim: .5 }), list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(); let k = 0;
    list.forEach(([x, z, s], i) => { m.compose(v.set(x, 0, z), q, sc.set(s, s, s)); trunks.setMatrixAt(i, m);
      for (const [a, b, c, r] of [[0, 2.0, 0, 1.25], [.45, 2.9, .15, .95], [-.35, 2.8, -.25, .85]]) { m.compose(v.set(x + a * s, b * s, z + c * s), q, sc.set(r * s, r * s * .92, r * s)); crowns.setMatrixAt(k, m); inks.setMatrixAt(k, m); crowns.setColorAt(k, leafCol.clone().multiplyScalar(.85 + ((i * 7 + k) % 5) * .07)); k++; } });
    crowns.castShadow = trunks.castShadow = true; crowns.receiveShadow = true; g.add(trunks, crowns, inks); return g;
  }

  // ---- the hole ----
  let HOLE = null, course = null, W = 0, Hh = 0;
  const toW = (x, y, h = 0) => new THREE.Vector3(x - W / 2, h, Hh / 2 - y);
  function shapePath(s, g, k) { // draws a hole shape onto the 2D ground canvas (k = px per metre, y flipped)
    g.beginPath();
    if (s.rect) g.rect(s.rect[0] * k, (Hh - s.rect[1] - s.rect[3]) * k, s.rect[2] * k, s.rect[3] * k);
    else if (s.circle) g.arc(s.circle[0] * k, (Hh - s.circle[1]) * k, s.circle[2] * k, 0, Math.PI * 2);
    else if (s.poly) s.poly.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, p[0] * k, (Hh - p[1]) * k));
    g.closePath();
  }
  function shapeGeo(s) { let sh; if (s.circle) { const g = new THREE.CircleGeometry(s.circle[2], 40); g.rotateX(-Math.PI / 2); g.translate(s.circle[0] - W / 2, 0, Hh / 2 - s.circle[1]); return g; }
    const pts = s.rect ? [[s.rect[0], s.rect[1]], [s.rect[0] + s.rect[2], s.rect[1]], [s.rect[0] + s.rect[2], s.rect[1] + s.rect[3]], [s.rect[0], s.rect[1] + s.rect[3]]] : s.poly;
    sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0] - W / 2, Hh / 2 - p[1]))); const g = new THREE.ShapeGeometry(sh); g.rotateX(Math.PI / 2); return g; }
  function setHole(h) {
    if (course) { S.remove(course); course.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    HOLE = h; W = h.size[0]; Hh = h.size[1]; course = new THREE.Group(); S.add(course);
    // the ground: one canvas texture with every surface (1 draw call)
    const k = Math.min(32, Math.floor(2048 / Math.max(W, Hh)));
    const tex = canvasTex(Math.ceil(W * k), Math.ceil(Hh * k), (g, w, hh) => {
      g.fillStyle = T.grass[0]; g.fillRect(0, 0, w, hh); for (let i = 0; i < hh; i += k * 3) { g.fillStyle = T.grass[1]; g.fillRect(0, i, w, k * 1.5); }
      const fill = (s, a, b, stripe, dir) => { g.save(); shapePath(s, g, k); g.clip(); g.fillStyle = a; g.fillRect(0, 0, w, hh); g.fillStyle = b;
        if (dir === 'd') { g.translate(w / 2, hh / 2); g.rotate(-.5); for (let i = -w * 2; i < w * 2; i += stripe * 2) g.fillRect(i, -hh * 2, stripe, hh * 4); } else for (let i = 0; i < hh; i += stripe * 2) g.fillRect(0, i, w, stripe);
        g.restore(); };
      const edge = (s, col, lw) => { shapePath(s, g, k); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); };
      (h.fairway || []).forEach(s => fill(s, T.fair[0], T.fair[1], k * 2.2, 'd'));
      (h.fairway || []).forEach(s => edge(s, 'rgba(10,30,10,.25)', k * .25));
      (h.water || []).forEach(s => { fill(s, '#B9A779', '#B9A779', 1e6); edge(s, '#8f7f55', k * .9); });
      (h.sand || []).forEach(s => { fill(s, '#D9C69A', '#CFBB8C', k * .35); edge(s, '#A08a5c', k * .3); });
      if (h.green) { fill(h.green, T.greenT[0], T.greenT[1], k * .9); edge(h.green, 'rgba(255,255,230,.35)', k * .35); }
      // slopes: soft chevrons that point downhill
      (h.slopes || []).forEach(s => { g.save(); shapePath(s, g, k); g.clip(); const a = Math.atan2(-s.g[1], s.g[0]), mag = Math.hypot(s.g[0], s.g[1]); g.strokeStyle = `rgba(255,255,235,${Math.min(.32, .12 + mag * .12)})`; g.lineWidth = k * .22;
        const bb = s.rect ? s.rect : [0, 0, W, Hh]; for (let y = bb[1] + 1.5; y < bb[1] + bb[3]; y += 3) for (let x = bb[0] + 1.5; x < bb[0] + bb[2]; x += 3) { g.save(); g.translate(x * k, (Hh - y) * k); g.rotate(a); g.beginPath(); g.moveTo(-.5 * k, -.6 * k); g.lineTo(.3 * k, 0); g.lineTo(-.5 * k, .6 * k); g.stroke(); g.restore(); } g.restore(); });
      // the tee box
      g.fillStyle = 'rgba(255,255,240,.18)'; g.fillRect((h.tee[0] - 1.6) * k, (Hh - h.tee[1] - 1.2) * k, 3.2 * k, 2.4 * k);
      for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,220' : '0,30,10'},${.03 + rnd() * .04})`; g.fillRect(rnd() * w, rnd() * hh, 1 + rnd() * 2, 1 + rnd() * 3); }
    });
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), toon(0xffffff, { map: tex, rim: 0 })); gm.rotation.x = -Math.PI / 2; gm.position.y = .005; gm.receiveShadow = true; course.add(gm);
    // water on top (1 merged mesh)
    if (h.water && h.water.length) { const wg = mergeGeometries(h.water.map(s => shapeGeo(s))); const wmesh = new THREE.Mesh(wg, waterMat); wmesh.position.y = .03; course.add(wmesh);
      wg.computeBoundingBox(); const b = wg.boundingBox; waterMat.uniforms.box.value.set(b.min.x, b.min.z, b.max.x - b.min.x, b.max.z - b.min.z); }
    // rails: the boundary and the hole's walls, merged (rail + ink = 2 draw calls)
    const rails = [[0, 0, W, 0], [W, 0, W, Hh], [W, Hh, 0, Hh], [0, Hh, 0, 0]].concat(h.walls || []).map(([x1, y1, x2, y2]) => { const L = Math.hypot(x2 - x1, y2 - y1), b = new THREE.BoxGeometry(L + .2, .34, .22);
      b.rotateY(Math.atan2(y2 - y1, x2 - x1)); b.translate((x1 + x2) / 2 - W / 2, .17, Hh / 2 - (y1 + y2) / 2); return b; });
    const rg = mergeGeometries(rails), rail = new THREE.Mesh(rg, toon(0xC89A62, { rim: .8 })); rail.castShadow = rail.receiveShadow = true; course.add(rail, new THREE.Mesh(rg, inkMat(.035)));
    // trees: the hole's posts, and a ring of trees round the hole
    const tl = (h.posts || []).map(([x, y, r]) => [x - W / 2, Hh / 2 - y, r * 1.0]);
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, rx = W / 2 + 4 + (i * 13 % 7), rz = Hh / 2 + 4 + (i * 17 % 6); const x = Math.cos(a) * rx, z = Math.sin(a) * rz; if (z > Hh / 2 + 2 && Math.abs(x) < W * .6) continue; tl.push([x, z, 1.1 + (i % 4) * .2]); }
    course.add(trees(tl));
    // the cup, pole and flag (flag faces downwind, waves with the wind: the wind signal)
    const cw = toW(h.cup[0], h.cup[1]);
    const cup = new THREE.Mesh(new THREE.CircleGeometry(.36, 20), new THREE.MeshBasicMaterial({ color: 0x101010 })); cup.rotation.x = -Math.PI / 2; cup.position.set(cw.x, .03, cw.z); course.add(cup);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 3.4, 8), toon(0xF2EBE8)); pole.position.set(cw.x, 1.7, cw.z); pole.castShadow = true; course.add(pole);
    const fg = new THREE.PlaneGeometry(1.7, .95, 12, 3); fg.translate(.85, 0, 0); const fm = toon(0xFF5408, { side: THREE.DoubleSide, rim: .5 }), base = fm.onBeforeCompile;
    fm.onBeforeCompile = sh => { base(sh); sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float u=position.x/1.7; float amp=.08+uWind*.32; transformed.z+=sin(position.x*(3.+uWind*4.)-uTime*(4.+uWind*12.))*amp*u; transformed.y-=(1.-uWind)*u*u*.35; transformed.x*=.75+uWind*.25;`); };
    const flag = new THREE.Mesh(fg, fm); flag.position.set(cw.x, 2.95, cw.z); flag.rotation.y = Math.atan2(-U.uWindDir.value.y, U.uWindDir.value.x); flag.castShadow = true; course.add(flag);
    // the sun's shadow box fits the hole
    const half = Math.max(W, Hh) * .75 + 6; Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 260 }); sun.shadow.camera.updateProjectionMatrix();
    sun.position.copy(sunDir).multiplyScalar(110); sun.target.position.set(0, 0, 0);
    frame();
  }
  // the camera: behind the tee, high, the whole hole in view with room for the HUD (top 90 px, bottom 130 px)
  let camGoal = null, focus = null;
  // v2: on a long hole the camera frames the ball and the next target (focus), not the whole hole
  function setFocus(a, b) { focus = a && b ? [a.slice(), b.slice()] : null; if (HOLE) frame(); }
  function frame() {
    const port = vw() < vh(); cam.aspect = vw() / vh(); cam.fov = port ? 50 : 40; cam.updateProjectionMatrix();
    const pitch = THREE.MathUtils.degToRad(port ? 62 : 52), dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const look = new THREE.Vector3(0, 0, -Hh * (port ? .02 : .06)), top = 1 - 2 * 96 / vh(), bot = -1 + 2 * 140 / vh();
    let box = [[0, 0], [W, 0], [W, Hh], [0, Hh], [HOLE.cup[0], HOLE.cup[1] + 1]];
    if (focus) { const x0 = Math.max(0, Math.min(focus[0][0], focus[1][0]) - 9), x1 = Math.min(W, Math.max(focus[0][0], focus[1][0]) + 9), y0 = Math.max(0, Math.min(focus[0][1], focus[1][1]) - 5), y1 = Math.min(Hh, Math.max(focus[0][1], focus[1][1]) + 6);
      if ((x1 - x0) * (y1 - y0) < W * Hh * 0.8) box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
    const cx = (Math.min(...box.map(b => b[0])) + Math.max(...box.map(b => b[0]))) / 2, cy = (Math.min(...box.map(b => b[1])) + Math.max(...box.map(b => b[1]))) / 2;
    const corners = box.map(([x, y]) => toW(x, y, 0)); look.copy(toW(cx, cy, 0)); look.z -= (Math.max(...box.map(b => b[1])) - Math.min(...box.map(b => b[1]))) * (port ? .02 : .06);
    let lo = 5, hi = 400; for (let it = 0; it < 40; it++) { const d = (lo + hi) / 2; cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld();
      const fits = corners.every(c => { const p = c.clone().project(cam); return Math.abs(p.x) < .96 && p.y < top && p.y > bot; }); if (fits) hi = d; else lo = d; }
    // shift the look point so the hole sits between the HUD bands
    const d = hi; cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld();
    const ys = corners.map(c => c.clone().project(cam).y), mid = (Math.max(...ys) + Math.min(...ys)) / 2, want = (top + bot) / 2;
    const shift = (want - mid) * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d * -1.2; look.z += shift; cam.position.z += shift; cam.lookAt(look);
    if (!S.fog.base) S.fog.base = [S.fog.near, S.fog.far]; S.fog.near = S.fog.base[0] + d * .8; S.fog.far = S.fog.base[1] + d * 1.1; // fog starts beyond the framed ground on any hole size
    camGoal = { pos: cam.position.clone(), look };
  }

  // ---- the ball, its shadow and the start ring ----
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.3, 20, 14), toon(0xffffff, { rim: 1.5 })); ball.castShadow = true; S.add(ball); const ballInk = new THREE.Mesh(ball.geometry, inkMat(.03)); ball.add(ballInk);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.18, 40), new THREE.MeshBasicMaterial({ color: 0xFF5408, transparent: true, opacity: .8, depthWrite: false })); ring.rotation.x = -Math.PI / 2; S.add(ring);
  let ballAt = [0, 0], ballH = 0;
  function setBall(x, y, h = 0) { ballAt = [x, y]; ballH = h; const p = toW(x, y, .24 + h); ball.position.copy(p); ring.position.set(p.x, .04, p.z); }
  // ---- drawn lines: a flat ribbon with orange dashes (by arc length) over a dark ink ribbon ----
  const ribbonMat = (col, dash, op) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col: { value: C(col) }, dash: { value: C(dash) }, op: { value: op }, spent: { value: 1e9 } },
    vertexShader: 'attribute float s;varying float vs;varying float vv;void main(){vs=s;vv=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 col,dash;uniform float op,spent;varying float vs;varying float vv; void main(){ float d=step(.5,fract(vs/1.1))*step(abs(vv-.5),.22); vec3 c=mix(col,dash,d); float a=op; if(vs>spent){c=mix(c,vec3(.55),.7);a*=.6;} gl_FragColor=vec4(c,a);}` });
  function ribbonGeo(pts, width, lift) { // pts: [[x, y, h]] course coords
    const n = pts.length, pos = new Float32Array(n * 6), s = new Float32Array(n * 2), uv = new Float32Array(n * 4), idx = []; let acc = 0;
    for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * width / 2, ny = dx / L * width / 2;
      if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); const h = (pts[i][2] || 0) + lift;
      const p1 = toW(pts[i][0] + nx, pts[i][1] + ny, h), p2 = toW(pts[i][0] - nx, pts[i][1] - ny, h); pos.set([p1.x, p1.y, p1.z, p2.x, p2.y, p2.z], i * 6); s[i * 2] = s[i * 2 + 1] = acc; uv.set([0, 0, 0, 1], i * 4);
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  function makeLine(col, dash, op, inkOp) { const grp = new THREE.Group(), a = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: inkOp, depthWrite: false })), b = new THREE.Mesh(new THREE.BufferGeometry(), ribbonMat(col, dash, op));
    a.renderOrder = 2; b.renderOrder = 3; grp.add(a, b); S.add(grp);
    return { grp, set(pts, o = {}) { if (!pts || pts.length < 2) { grp.visible = false; return; } grp.visible = true; a.geometry.dispose(); b.geometry.dispose();
      a.geometry = ribbonGeo(pts, o.w ? o.w * 1.6 : .5, .07); b.geometry = ribbonGeo(pts, o.w || .3, .09); b.material.uniforms.spent.value = o.spent ?? 1e9; } };
  }
  const drawLine = makeLine('#F2EBE8', '#FF5408', 1, .55), ghostLines = [0, 1, 2, 3, 4, 5].map(() => makeLine('#9CC8E8', '#2E6C8C', .55, .18)), traceLine = makeLine('#F2EBE8', '#F2EBE8', .35, 0);
  const mark = new THREE.Mesh(new THREE.RingGeometry(.7, .95, 32), new THREE.MeshBasicMaterial({ color: 0xF2EBE8, transparent: true, opacity: .9, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.visible = false; mark.renderOrder = 4; S.add(mark);
  const ghost = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color: 0x9CC8E8, transparent: true, opacity: .7 })); ghost.visible = false; S.add(ghost);
  // lofted part of a line: an arc, so the chip reads before it is hit
  const lofted = (pts, loftLen) => { if (!loftLen) return pts.map(p => [p[0], p[1], 0]); let acc = 0; return pts.map((p, i) => { if (i) acc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return [p[0], p[1], acc < loftLen ? Math.sin(Math.PI * acc / loftLen) * Math.min(3, loftLen * .18) : 0]; }); };

  // ---- splash and sand puff (pooled sprites, 1 draw call) ----
  const puffs = new THREE.InstancedMesh(new THREE.SphereGeometry(.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8 }), 24); puffs.count = 0; S.add(puffs); const fx = [];
  function burst(x, y, col) { for (let i = 0; i < 12; i++) fx.push({ p: toW(x, y, .2), v: new THREE.Vector3((rnd() - .5) * 3, 2 + rnd() * 3, (rnd() - .5) * 3), t: 0, col: C(col) }); while (fx.length > 24) fx.shift(); }

  // ---- ambient life (A2): birds, leaves and gusts in wind, rain, fireflies at night ----
  const life = [];
  { const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .2, -.9, 0, 0, 0, 0, -.2, 0, 0, .2, .9, 0, 0, 0, 0, -.2], 3));
    const flock = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: night ? 0x0b0e1c : 0x2a2a30, side: THREE.DoubleSide, fog: false }), 9), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(); S.add(flock);
    life.push(t => { const cx = -60 + ((t * 4) % 120), cy = 26 + Math.sin(t * .3) * 2; for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2); e.set(0, Math.PI / 2, Math.sin(t * 9 + i) * .5); q.setFromEuler(e); m.compose(v.set(cx - row * 1.4, cy + Math.sin(t + i) * .3, -90 + side * row * 1.2), q, sc.set(1, 1, 1)); flock.setMatrixAt(i, m); } flock.instanceMatrix.needsUpdate = true; }); }
  if (wind01 > .3) { const N = 90, lv = new THREE.InstancedMesh(new THREE.PlaneGeometry(.2, .13), new THREE.MeshBasicMaterial({ color: 0xC9832E, side: THREE.DoubleSide }), N), P = []; for (let i = 0; i < N; i++) P.push([rnd() * 80, rnd() * 6 + .3, (rnd() - .5) * 60, rnd() * 6]); S.add(lv);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), d = U.uWindDir.value;
    life.push(t => { P.forEach(([o, y, z, ph], i) => { const s = (o + t * (3 + wind01 * 8)) % 80 - 40; e.set(t * 3 + ph, t * 2 + ph, ph); q.setFromEuler(e); m.compose(v.set(d.x * s + Math.sin(t + ph) * .5 + z * d.y, y + Math.sin(t * 2 + ph) * .4, z * -d.x + d.y * s), q, one); lv.setMatrixAt(i, m); }); lv.instanceMatrix.needsUpdate = true; }); }
  if (WX.rain) { const N = 4000, g = new THREE.BufferGeometry(), p = new Float32Array(N * 6), d = U.uWindDir.value; for (let i = 0; i < N; i++) { const x = (rnd() - .5) * 70, y = rnd() * 18, z = (rnd() - .5) * 70; p.set([x, y, z, x + d.x * .3, y - .6, z + d.y * .3], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xDDE6EE, transparent: true, opacity: .4 })); S.add(rain); life.push(t => { rain.position.y = -((t * 22) % 18) + 9; }); }
  if (T.stars > .5) { const N = 120, g = new THREE.BufferGeometry(), p = new Float32Array(N * 3); for (let i = 0; i < N; i++) p.set([(rnd() - .5) * 50, .3 + rnd() * 3, (rnd() - .5) * 60], i * 3); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const spr = canvasTex(64, 64, (c, s) => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,170,1)'); r.addColorStop(.25, 'rgba(255,200,90,.6)'); r.addColorStop(1, 'rgba(255,180,60,0)'); c.fillStyle = r; c.fillRect(0, 0, s, s); });
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .6, map: spr, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); S.add(pts); life.push(t => { pts.material.opacity = .7 + Math.sin(t * 3) * .3; }); }

  // ---- Scout and Pip the caddie (the Scout model and rig unchanged; stand-in clips, golf/CLIPS-NEEDED.md) ----
  const cast = { scout: null, pip: null, mixers: [], acts: {}, clips: null, ready: false };
  const CLIP = { address: 'bat_stance', swing: 'straight', putt: 'fdef', holed: 'celebrate', water: 'dejected', idle: 'idle', watch: 'watch_through', walk: 'walk' };
  const loader = new GLTFLoader(), base0 = opts.assets || 'assets/scout/';
  const castReady = Promise.all([loader.loadAsync(base0 + 'scout_lod1.glb'), loader.loadAsync(base0 + 'scout_clips.glb')]).then(([m, c]) => {
    cast.clips = c.animations;
    const spawn = (clone, tint) => { const sc = clone ? SkeletonUtils.clone(m.scene) : m.scene;
      sc.traverse(x => { if (x.name.startsWith('prop_')) x.visible = false; if (x.isMesh) { x.castShadow = true; x.frustumCulled = false;
        if (tint && x.name.includes('Body')) { x.material = x.material.clone(); x.material.map = null; x.material.color = C(tint); }
        if (x.isSkinnedMesh && !tint) { const ol = new THREE.SkinnedMesh(x.geometry, inkMat(.012)); ol.bind(x.skeleton, x.bindMatrix); ol.frustumCulled = false; x.parent.add(ol); } } });
      S.add(sc); const mx = new THREE.AnimationMixer(sc); cast.mixers.push(mx); return { sc, mx, cur: null }; };
    cast.pip = spawn(true, '#C9B8A6'); cast.scout = spawn(false);
    play(cast.pip, 'watch'); play(cast.scout, 'address'); cast.ready = true; placeCast();
  }).catch(e => { document.body.dataset.castErr = String(e); });
  const clipOf = n => cast.clips && (cast.clips.find(a => a.name === CLIP[n]) || cast.clips.find(a => a.name === 'idle'));
  function play(who, name, o = {}) { if (!who || !cast.clips) return 0; const cl = clipOf(name), a = who.mx.clipAction(cl); a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!o.once; a.timeScale = o.speed || 1;
    if (who.cur && who.cur !== a) a.crossFadeFrom(who.cur, .18, false); a.play(); who.cur = a; return cl.duration / (o.speed || 1); }
  let aimAng = 0;
  function placeCast() { if (!cast.ready) return; const b = toW(ballAt[0], ballAt[1]); // Scout stands side-on to the line, 0.7 m off the ball
    const fx = Math.sin(aimAng), fz = Math.cos(aimAng); // aim in world: direction the ball goes
    cast.scout.sc.position.set(b.x - fz * .75, 0, b.z + fx * .75); cast.scout.sc.rotation.y = aimAng - Math.PI / 2;
    cast.scout.sc.scale.setScalar(1.25);
    cast.pip.sc.position.set(b.x - fz * 2.4 - fx * 1.6, 0, b.z + fx * 2.4 - fz * 1.6); cast.pip.sc.rotation.y = aimAng; cast.pip.sc.scale.setScalar(1.1); }
  // aim: from the first part of a line (course coords) to a world yaw
  function aim(dx, dy) { if (Math.hypot(dx, dy) < 1e-6) return; aimAng = Math.atan2(dx, -dy); placeCast(); }
  function swing(kind) { const d = play(cast.scout, kind === 'putt' ? 'putt' : 'swing', { once: true, speed: kind === 'putt' ? 1 : 1.15 }); return d; }

  // ---- loop ----
  const clock = new THREE.Clock(); let tSim = opts.t || 2.4, frameHooks = [];
  function step(dt) { tSim += dt; U.uTime.value = tSim; life.forEach(f => f(tSim)); cast.mixers.forEach(m => m.update(dt));
    ring.material.opacity = ring.visible ? .55 + Math.sin(tSim * 4) * .3 : 0; ring.scale.setScalar(1 + Math.sin(tSim * 4) * .06);
    const m = new THREE.Matrix4(); let n = 0; for (const f of fx) { f.t += dt; f.v.y -= 9 * dt; f.p.addScaledVector(f.v, dt); if (f.t < .8) { m.makeTranslation(f.p.x, Math.max(.05, f.p.y), f.p.z); puffs.setMatrixAt(n, m); puffs.setColorAt(n, f.col); n++; } }
    puffs.count = n; puffs.instanceMatrix.needsUpdate = true; if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
    frameHooks.forEach(f => f(dt)); }
  let frames = 0;
  R.setAnimationLoop(() => { const dt = opts.still ? 1 / 60 : Math.min(.05, clock.getDelta()); step(dt); R.render(S, cam); if (++frames === 4) document.body.dataset.render = 'ready'; });
  addEventListener('resize', () => { R.setSize(vw(), vh()); if (HOLE) frame(); });

  // ---- picking: screen to course and back ----
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function toCourse(cx, cy) { const r = R.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), cam); if (!ray.ray.intersectPlane(plane, hit)) return null; return [hit.x + W / 2, Hh / 2 - hit.z]; }
  function toScreen(x, y, h = 0) { const r = R.domElement.getBoundingClientRect(), p = toW(x, y, h).project(cam); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }

  return { THREE, renderer: R, scene: S, camera: cam, setHole, setBall, toCourse, toScreen, castReady, swing, aim, play: n => play(cast.scout, n, { once: n !== 'address' && n !== 'idle' }), pip: n => play(cast.pip, n),
    ring: on => { ring.visible = on; }, line: (pts, o) => drawLine.set(pts && lofted(pts, o && o.loftLen), o), trace: pts => traceLine.set(pts, { w: .12 }),
    ghostLines: list => ghostLines.forEach((g, i) => g.set(list && list[i] && (list[i].pts3 || lofted(list[i].pts, list[i].loftLen)), { w: .24 })),
    path: (pts3, o) => drawLine.set(pts3, o), mark: p => { mark.visible = !!p; if (p) { const w = toW(p[0], p[1], .06); mark.position.copy(w); } }, setFocus,
    ghostBall: p => { ghost.visible = !!p; if (p) ghost.position.copy(toW(p[0], p[1], .24 + (p[2] || 0))); },
    burst, lofted, onFrame: f => frameHooks.push(f), info: () => R.info.render, frame, place: placeCast };
}
window.GolfRender = { create };
window.dispatchEvent(new Event('golf-render-ready'));
