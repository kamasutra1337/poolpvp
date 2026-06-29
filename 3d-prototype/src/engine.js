// engine.js — Three.js scene, renderer, RTS camera rig, lighting, terrain & decoration.
// No game logic here; everything below is the stage the game plays on.
import * as THREE from 'three';
import { EffectComposer } from '../lib/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../lib/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../lib/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../lib/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../lib/jsm/postprocessing/ShaderPass.js';

export { THREE };

export const MAP = 300;

// water bodies (ponds) — canonical list so grass can avoid them, sim can splash on them, and decoration draws them
export const WATER = [ { x:85, z:-70, r:18 }, { x:-95, z:75, r:15 }, { x:20, z:30, r:10 } ];
export const onWater = (x, z) => WATER.some(w => { const dx=x-w.x, dz=z-w.z; return dx*dx+dz*dz < w.r*w.r; });

// ---- renderer / scene ----
export const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

export const scene = new THREE.Scene();
scene.background = new THREE.Color('#bcd5ee');
scene.fog = new THREE.Fog('#bcd5ee', 180, 380);

// gradient sky dome (not fogged) for atmosphere
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top:{value:new THREE.Color('#3f74c8')}, mid:{value:new THREE.Color('#9fc2ea')}, bot:{value:new THREE.Color('#dceaf6')} },
  vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot; void main(){ float h=clamp(normalize(vP).y*0.5+0.5,0.0,1.0); vec3 c = h<0.5 ? mix(bot,mid,h*2.0) : mix(mid,top,(h-0.5)*2.0); gl_FragColor=vec4(c,1.0); }',
});
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
}

export const camera = new THREE.PerspectiveCamera(48, innerWidth/innerHeight, 0.5, 1200);

// ---- post-processing (bloom for emissive glow) ----
export const composer = new EffectComposer(renderer);
composer.renderTarget1.samples = 4;   // 4× MSAA through the whole post chain → crisp geometry edges (bloom/grade otherwise alias)
composer.renderTarget2.samples = 4;
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth*0.5, innerHeight*0.5), 0.62, 0.55, 0.80);   // half-res bloom (cheaper)
composer.addPass(bloom);
composer.addPass(new OutputPass());
let cloudTex = null;   // drifting cloud-shadow texture (assigned after the terrain is built)
// cinematic grade: gentle contrast/saturation, warm tint, vignette + faint film grain (display-space, after tonemap)
const GradeShader = {
  uniforms: { tDiffuse:{value:null}, uTime:{value:0} },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = (c-0.5)*1.07 + 0.5;                                   // contrast
      float l = dot(c, vec3(0.299,0.587,0.114));
      c = mix(vec3(l), c, 1.13);                                // saturation
      c *= vec3(1.035, 1.0, 0.965);                             // warm highlights
      vec2 d = vUv-0.5; float vig = smoothstep(0.95,0.30, length(d)*1.25);
      c *= mix(0.80, 1.0, vig);                                 // vignette
      float g = hash(vUv*vec2(1280.0,720.0) + uTime)*2.0-1.0;
      c += g*0.035;                                             // film grain
      gl_FragColor = vec4(clamp(c,0.0,1.0), 1.0);
    }`,
};
const gradePass = new ShaderPass(GradeShader);
composer.addPass(gradePass);
let _envClock = (typeof performance!=='undefined'?performance.now():0);
export function renderFrame(){
  const t = ((typeof performance!=='undefined'?performance.now():0) - _envClock) / 1000;
  gradePass.uniforms.uTime.value = t;
  if (grassUniforms) grassUniforms.uTime.value = t;                             // wind sway on the grass
  if (cloudTex){ cloudTex.offset.x = t*0.0065; cloudTex.offset.y = t*0.004; }   // drifting cloud shadows
  if (waterMeshes.length) waterMat.uniforms.uTime.value = t;                     // animate ripples / glint / foam (one shared material)
  animateMotes(t);                                                              // drifting ambient atmosphere motes
  updateWeather(t);                                                             // falling rain/snow (only the active system updates)
  composer.render();
}

// ---- lighting ----
const hemi = new THREE.HemisphereLight('#cfe2ff', '#3c4a30', 0.9);
scene.add(hemi);
export const sun = new THREE.DirectionalLight('#fff1d6', 2.1);
sun.position.set(70, 100, 50);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);   // crisper contact shadows (sharper unit/building silhouettes)
sun.shadow.camera.near = 10; sun.shadow.camera.far = 360;
const SH = 120;
Object.assign(sun.shadow.camera, { left:-SH, right:SH, top:SH, bottom:-SH });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.55;
scene.add(sun, sun.target);

// ---- terrain ----
function rawNoise(a, b){
  return Math.sin(a*0.045)*1.7 + Math.cos(b*0.04)*1.35 + Math.sin((a+b)*0.022)*0.9 + Math.sin(a*0.11+b*0.08)*0.35;
}
// world height; geometry is rotated -90° about X so a vertex (x,y) maps to world (x, h, -y)
export const worldHeight = (x, z) => rawNoise(x, -z);

const terrainGeo = new THREE.PlaneGeometry(MAP, MAP, 200, 200);
{
  const pos = terrainGeo.attributes.position, colors = [];
  const cLow = new THREE.Color('#48702f'), cHi = new THREE.Color('#74a04c'), cRock = new THREE.Color('#8d9079');
  const cMoss = new THREE.Color('#37551f'), cDry = new THREE.Color('#8e9a4a'), cDirt = new THREE.Color('#705a38');
  for (let i=0;i<pos.count;i++){
    const x = pos.getX(i), y = pos.getY(i), h = rawNoise(x, y);
    pos.setZ(i, h);
    const t = THREE.MathUtils.clamp((h+3)/6, 0, 1);
    const c = cLow.clone().lerp(cHi, t);
    // patch noise → mossy shade vs dry-grass clearings (breaks up the flat green)
    const pn = Math.sin(x*0.13)*0.5 + Math.cos(y*0.115)*0.5 + Math.sin((x-y)*0.06)*0.42;
    if (pn > 0.55) c.lerp(cDry, (pn-0.55)*0.85);
    else if (pn < -0.55) c.lerp(cMoss, (-pn-0.55)*0.85);
    // slopes wear into dirt; peaks turn to rock
    const slope = Math.abs(rawNoise(x+1.6,y)-h) + Math.abs(rawNoise(x,y+1.6)-h);
    if (slope > 0.5) c.lerp(cDirt, Math.min(0.5, (slope-0.5)*0.5));
    if (h > 2.3) c.lerp(cRock, (h-2.3)*0.45);
    c.offsetHSL(0, 0, (Math.sin(x*0.7+y*0.5)*0.5+0.5)*0.04 - 0.02);   // micro lightness grain
    colors.push(c.r, c.g, c.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.rotateX(-Math.PI/2);
  terrainGeo.computeVertexNormals();
}
export const terrain = new THREE.Mesh(
  terrainGeo,
  new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.98, metalness:0 })
);
terrain.receiveShadow = true;
scene.add(terrain);

// ---- drifting cloud shadows (soft dark patches sweeping the ground) ----
{
  const cc = document.createElement('canvas'); cc.width = cc.height = 256;
  const cx = cc.getContext('2d'); cx.fillStyle = '#ffffff'; cx.fillRect(0,0,256,256);
  for (let i=0;i<16;i++){ const x=Math.random()*256, y=Math.random()*256, r=28+Math.random()*64;
    const g = cx.createRadialGradient(x,y,0, x,y,r);
    g.addColorStop(0,'rgba(70,82,96,0.6)'); g.addColorStop(1,'rgba(255,255,255,0)');
    cx.fillStyle = g; cx.beginPath(); cx.arc(x,y,r,0,6.283); cx.fill(); }
  cloudTex = new THREE.CanvasTexture(cc); cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping; cloudTex.repeat.set(3,3);
  const cloud = new THREE.Mesh(terrainGeo.clone(),
    new THREE.MeshBasicMaterial({ map:cloudTex, blending:THREE.MultiplyBlending, depthWrite:false, fog:true }));
  cloud.position.y = 0.22; cloud.renderOrder = 1; cloud.frustumCulled = false; scene.add(cloud);
}

// ---- detailed lawn texture on the terrain (real-grass look) ----
{
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#4c7a2c'; x.fillRect(0,0,1024,1024);
  for (let i=0;i<3200;i++){ const px=Math.random()*1024, py=Math.random()*1024, r=10+Math.random()*90;   // big mottled patches (light/dark grass)
    const g = x.createRadialGradient(px,py,0, px,py,r), light=Math.random()<0.5;
    g.addColorStop(0, light?'rgba(150,184,86,0.16)':'rgba(30,56,20,0.18)'); g.addColorStop(1,'rgba(0,0,0,0)');
    x.fillStyle=g; x.beginPath(); x.arc(px,py,r,0,6.283); x.fill(); }
  for (let i=0;i<46000;i++){ const px=Math.random()*1024, py=Math.random()*1024, len=5+Math.random()*16, a=-1.57+(Math.random()-0.5)*0.8;  // dense grass blades, strong contrast
    x.strokeStyle='hsl('+(80+Math.random()*40)+','+(45+Math.random()*28)+'%,'+(22+Math.random()*34)+'%)'; x.lineWidth=0.8+Math.random()*1.3;
    x.beginPath(); x.moveTo(px,py); x.lineTo(px+Math.cos(a)*len, py+Math.sin(a)*len); x.stroke(); }
  const grassTex = new THREE.CanvasTexture(c); grassTex.wrapS=grassTex.wrapT=THREE.RepeatWrapping; grassTex.repeat.set(MAP/17, MAP/17); grassTex.anisotropy = 8;
  terrain.material.map = grassTex; terrain.material.color.setRGB(1.5,1.5,1.5); terrain.material.needsUpdate = true;   // map × vertex-tint
}

// ---- animated 3D grass field (instanced blades that sway in the wind) ----
export const grassUniforms = { uTime: { value: 0 } };
{
  const w=0.09, h=0.88, blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-w,0,0, w,0,0, -w*0.22,h*0.62,0, w*0.22,h*0.62,0, 0,h,0], 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 1,0, 0,0.6, 1,0.6, 0.5,1], 2));
  blade.setIndex([0,1,2, 2,1,3, 2,3,4]);   // tapered blade tapering to a point
  blade.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color:'#5e8a36', roughness:1, metalness:0, side:THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = grassUniforms.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float ph = instanceMatrix[3].x*0.12 + instanceMatrix[3].z*0.13;
         float wind = sin(uTime*1.7 + ph) + 0.4*sin(uTime*3.1 + ph*1.7);
         float k = position.y;                 // base anchored, tip sways most
         transformed.x += wind*0.5*k;
         transformed.z += cos(uTime*1.4 + ph)*0.24*k;
       #endif`);
  };
  const COUNT = 78000, SPAN = 300, dummy = new THREE.Object3D();   // cover the WHOLE map (no bare border)
  const grass = new THREE.InstancedMesh(blade, mat, COUNT);
  grass.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(COUNT*3), 3);
  const col = new THREE.Color();
  const nearWater = (x,z) => WATER.some(w => { const dx=x-w.x, dz=z-w.z; return dx*dx+dz*dz < (w.r-0.5)*(w.r-0.5); });   // grass grows right up to the shoreline
  for (let i=0;i<COUNT;i++){
    let gx, gz, tries=0;
    do { gx=(Math.random()-0.5)*SPAN; gz=(Math.random()-0.5)*SPAN; } while (nearWater(gx,gz) && ++tries<5);   // grass never grows on/at the water
    dummy.position.set(gx, worldHeight(gx,gz)-0.05, gz);
    dummy.rotation.set((Math.random()-0.5)*0.5, Math.random()*6.283, (Math.random()-0.5)*0.5);   // random lean → blades catch the top-down view
    dummy.scale.set(0.9+Math.random()*0.7, nearWater(gx,gz)?0:(0.8+Math.random()*1.1), 1);       // still on water after retries → hide this blade
    dummy.updateMatrix(); grass.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.25+Math.random()*0.07, 0.5+Math.random()*0.22, 0.3+Math.random()*0.16); grass.setColorAt(i, col);
  }
  grass.castShadow = false; grass.receiveShadow = false; grass.frustumCulled = false; scene.add(grass);
}

// ---- ambient atmosphere motes (slow-drifting warm dust → depth & mood) ----
// per-particle size/alpha/colour + distance-fade so it reads as a layered volume, not uniform snow
const MOTE_N = 480;
const _motePos = new Float32Array(MOTE_N*3), _moteBase = new Float32Array(MOTE_N*3), _moteSeed = new Float32Array(MOTE_N);
const _moteSize = new Float32Array(MOTE_N), _moteAlpha = new Float32Array(MOTE_N), _moteCol = new Float32Array(MOTE_N*3);
for (let i=0;i<MOTE_N;i++){
  // bias XZ toward the centre (sum-of-3 ≈ gaussian) so dust clusters around the action, not empty margins
  const cx=((Math.random()+Math.random()+Math.random())/3-0.5)*MAP;
  const cz=((Math.random()+Math.random()+Math.random())/3-0.5)*MAP;
  const y=1.5+Math.random()*Math.random()*12;                                  // most motes hug the ground, a few drift high
  _moteBase[i*3]=cx; _moteBase[i*3+1]=y; _moteBase[i*3+2]=cz;
  _motePos[i*3]=cx; _motePos[i*3+1]=y; _motePos[i*3+2]=cz; _moteSeed[i]=Math.random()*6.283;
  const big = Math.random()<0.12;                                              // a few soft near-camera bokeh motes
  _moteSize[i]  = big ? 2.0+Math.random()*1.2 : 0.7+Math.random()*1.1;
  _moteAlpha[i] = big ? 0.14+Math.random()*0.12 : 0.20+Math.random()*0.26;     // varied → depth, not flat speckle
  const warm = Math.random()<0.75;                                             // 75% warm amber, 25% cool pale (echoes blue roofs)
  if (warm){ _moteCol[i*3]=1.0;  _moteCol[i*3+1]=0.80; _moteCol[i*3+2]=0.52; }
  else     { _moteCol[i*3]=0.68; _moteCol[i*3+1]=0.80; _moteCol[i*3+2]=0.96; }
}
const _moteGeo = new THREE.BufferGeometry();
_moteGeo.setAttribute('position', new THREE.BufferAttribute(_motePos,3));
_moteGeo.setAttribute('aSize',  new THREE.BufferAttribute(_moteSize,1));
_moteGeo.setAttribute('aAlpha', new THREE.BufferAttribute(_moteAlpha,1));
_moteGeo.setAttribute('aColor', new THREE.BufferAttribute(_moteCol,3));
const _moteTex = (()=>{ const c = document.createElement('canvas'); c.width=c.height=32; const g=c.getContext('2d');
  const grd=g.createRadialGradient(16,16,0,16,16,16);                          // white sprite; warmth comes from per-particle aColor
  grd.addColorStop(0,'rgba(255,255,255,1)'); grd.addColorStop(0.5,'rgba(255,255,255,0.42)'); grd.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=grd; g.fillRect(0,0,32,32); return new THREE.CanvasTexture(c); })();
const _moteMat = new THREE.ShaderMaterial({
  uniforms: { map:{value:_moteTex} },
  transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
    varying float vA; varying vec3 vC;
    void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0);
      gl_PointSize = aSize * (300.0 / -mv.z);                                  // size attenuates with distance
      vA = aAlpha * clamp((220.0 - (-mv.z)) / 180.0, 0.12, 1.0);               // far motes dimmer → front-to-back layering
      vC = aColor; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC;
    void main(){ vec4 tx = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC,1.0)*tx*vA; }`,
});
const _motes = new THREE.Points(_moteGeo, _moteMat); _motes.frustumCulled=false; _motes.renderOrder=4; scene.add(_motes);
function animateMotes(t){ const p=_moteGeo.attributes.position.array;   // gentle drift on 3 phased sines
  for (let i=0;i<MOTE_N;i++){ const s=_moteSeed[i];
    p[i*3]   = _moteBase[i*3]   + Math.sin(t*0.22 + s*3.1)*2.4;
    p[i*3+1] = _moteBase[i*3+1] + Math.sin(t*0.40 + s*5.0)*1.1;
    p[i*3+2] = _moteBase[i*3+2] + Math.cos(t*0.18 + s*2.3)*2.4; }
  _moteGeo.attributes.position.needsUpdate = true;
}

// ---- fog of war ----
const FN = 110, fogCellSize = MAP/FN;
const fogExplored = new Uint8Array(FN*FN), fogVisible = new Uint8Array(FN*FN);
const fogCanvas = document.createElement('canvas'); fogCanvas.width = FN; fogCanvas.height = FN;
const fogCtx = fogCanvas.getContext('2d');
const fogImg = fogCtx.createImageData(FN, FN);
const fogTex = new THREE.CanvasTexture(fogCanvas);
fogTex.magFilter = THREE.LinearFilter; fogTex.minFilter = THREE.LinearFilter;
// fog overlay conforms to the terrain shape so it darkens the ground without clipping
const fogGeo = terrainGeo.clone();
const fogPlane = new THREE.Mesh(fogGeo, new THREE.MeshBasicMaterial({ map:fogTex, transparent:true, depthWrite:false, opacity:1 }));
fogPlane.position.y = 0.6; fogPlane.renderOrder = 3; fogPlane.frustumCulled = false; scene.add(fogPlane);
const cellIdx = (x, z) => { const cx = ((x+MAP/2)/MAP*FN)|0, cz = ((z+MAP/2)/MAP*FN)|0; if (cx<0||cz<0||cx>=FN||cz>=FN) return -1; return cz*FN+cx; };
export function fogClearVisible(){ fogVisible.fill(0); }
export function fogReveal(x, z, r){
  const cx=(x+MAP/2)/MAP*FN, cz=(z+MAP/2)/MAP*FN, cr=r/fogCellSize;
  const j0=Math.max(0,(cz-cr)|0), j1=Math.min(FN-1,Math.ceil(cz+cr)), k0=Math.max(0,(cx-cr)|0), k1=Math.min(FN-1,Math.ceil(cx+cr)), cr2=cr*cr;
  for (let j=j0;j<=j1;j++) for (let k=k0;k<=k1;k++){ const dx=k+0.5-cx, dz=j+0.5-cz; if (dx*dx+dz*dz<=cr2) fogVisible[j*FN+k]=1; }
}
export const fogIsVisible  = (x, z) => { const i=cellIdx(x,z); return i<0 || fogVisible[i]===1; };
export const fogIsExplored = (x, z) => { const i=cellIdx(x,z); return i<0 || fogExplored[i]===1; };
export function fogCommit(){
  const d = fogImg.data;
  for (let i=0;i<FN*FN;i++){ fogExplored[i] |= fogVisible[i]; const o=i*4;
    if (fogVisible[i]){ d[o]=0; d[o+1]=0; d[o+2]=0; d[o+3]=0; }
    else if (fogExplored[i]){ d[o]=6; d[o+1]=10; d[o+2]=18; d[o+3]=120; }
    else { d[o]=3; d[o+1]=5; d[o+2]=10; d[o+3]=240; }
  }
  fogCtx.putImageData(fogImg, 0, 0); fogTex.needsUpdate = true;
}
fogCommit();   // start fully fogged

// ---- natural animated water (ripple normal map → moving sun glints) ----
const waterMeshes = [];
// ONE shared procedural water material across every pond: depth-tinted body + animated ripples +
// sky-fresnel reflection + a moving sun glint + shoreline foam. uSky/uSun/uRain are driven by the
// weather system (setWaterMood) so ponds match the rain/snow/overcast mood. Per-pond world position
// is read in-shader (vWorld), so a single material serves all ponds.
const waterMat = new THREE.ShaderMaterial({
  transparent:true, depthWrite:false, side:THREE.FrontSide,
  uniforms:{
    uTime:{value:0}, uRain:{value:0}, uGlint:{value:1},
    uDeep:{value:new THREE.Color('#1f4f74')}, uShallow:{value:new THREE.Color('#3f87ab')},
    uSky:{value:new THREE.Color('#9fc2ea')}, uSun:{value:new THREE.Color('#fff1d6')},
  },
  vertexShader:`varying vec2 vUv; varying vec3 vW;
    void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:`varying vec2 vUv; varying vec3 vW;
    uniform float uTime, uRain; uniform vec3 uDeep, uShallow, uSky, uSun;
    void main(){
      float rad = clamp(length(vUv-0.5)*2.0, 0.0, 1.0);
      vec3 col = mix(uDeep, uShallow, smoothstep(0.15, 1.0, rad));                 // deep centre → shallow shore
      float w = sin(vW.x*0.5 + uTime*1.3)*cos(vW.z*0.45 - uTime*1.1) + sin((vW.x+vW.z)*0.3 + uTime*0.9)*0.6;
      col = mix(col, uSky, 0.16 + 0.13*(w*0.5+0.5));                              // sky-tint fresnel-ish, modulated by ripple
      col += uSun * min(pow(max(0.0, w), 16.0) * uGlint * 0.4, 0.55);              // sharp sun glint on ripple peaks — small/crisp, gated by sun (dull under clouds), clamped so it doesn't hard-clip the bloom
      if (uRain > 0.0){ float d = sin(vW.x*3.1 + uTime*9.0)*sin(vW.z*2.7 + uTime*8.0) + 0.7*sin((vW.x*1.9 - vW.z*2.3) + uTime*7.0);
        col += vec3(0.06) * uRain * max(0.0, d); }                               // rain dimples — a 3rd diagonal term breaks the checkerboard lattice
      float foam = smoothstep(0.82, 0.99, rad) * (0.5 + 0.5*sin(rad*42.0 - uTime*2.2));
      col = mix(col, vec3(0.86,0.95,0.96), foam*0.55);                            // animated shoreline foam
      gl_FragColor = vec4(col, mix(0.92, 0.66, rad));
    }`,
});
export function setWaterMood(sky, sun, rain, glint, deep, shallow){ const u=waterMat.uniforms; u.uSky.value.set(sky); u.uSun.value.set(sun); u.uRain.value=rain; if(glint!=null)u.uGlint.value=glint; if(deep)u.uDeep.value.set(deep); if(shallow)u.uShallow.value.set(shallow); }
export const getWaterMood = () => ({ rain: waterMat.uniforms.uRain.value, glint: waterMat.uniforms.uGlint.value, sky: '#'+waterMat.uniforms.uSky.value.getHexString() });
function pond(x, z, r){
  let maxH = worldHeight(x,z);                                                   // raise the flat sheet to the HIGHEST ground in its footprint so terrain never pokes through
  for (let a=0;a<16;a++){ const ang=a/16*6.283; for (const rr of [r*0.55, r]){ maxH = Math.max(maxH, worldHeight(x+Math.cos(ang)*rr, z+Math.sin(ang)*rr)); } }
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), waterMat);
  m.rotation.x = -Math.PI/2; m.position.set(x, maxH+0.06, z); m.renderOrder = 2;
  scene.add(m); waterMeshes.push(m);
  // a soft shoreline ring restores the masked water/grass seam the old (removed) ring used to hide
  const ring = new THREE.Mesh(new THREE.RingGeometry(r-0.7, r+0.5, 48),
    new THREE.MeshBasicMaterial({ color:'#cfe8e0', transparent:true, opacity:0.28, depthWrite:false }));
  ring.rotation.x = -Math.PI/2; ring.position.set(x, maxH+0.07, z); ring.renderOrder = 2; scene.add(ring);
}

// ---- decoration ----
const trunkMat = new THREE.MeshStandardMaterial({ color:'#5a3f28', roughness:1 });
const leafMat  = new THREE.MeshStandardMaterial({ color:'#3f7a3e', roughness:1 });
const leafMat2 = new THREE.MeshStandardMaterial({ color:'#356b39', roughness:1 });
const rockMat  = new THREE.MeshStandardMaterial({ color:'#7e8694', roughness:1 });
const tTrunk = new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6);
const tLeaf  = new THREE.ConeGeometry(2.1, 4.2, 7);
const tLeaf2 = new THREE.ConeGeometry(1.5, 3.0, 7);
const rGeo   = new THREE.DodecahedronGeometry(1, 0);

function tree(x, z, s){
  const g = new THREE.Group();
  const t = new THREE.Mesh(tTrunk, trunkMat); t.position.y = 1.1; t.castShadow = true;
  const l = new THREE.Mesh(tLeaf, leafMat); l.position.y = 3.4; l.castShadow = true;
  const l2 = new THREE.Mesh(tLeaf2, leafMat2); l2.position.y = 5.0; l2.castShadow = true;
  g.add(t, l, l2); g.scale.setScalar(s);
  g.position.set(x, worldHeight(x,z), z); g.rotation.y = Math.sin(x*z)*3;
  scene.add(g);
}
function rock(x, z, s){
  const m = new THREE.Mesh(rGeo, rockMat);
  m.scale.set(s*(0.8+0.5*Math.abs(Math.sin(x))), s*(0.6+0.4*Math.abs(Math.cos(z))), s);
  m.position.set(x, worldHeight(x,z)+0.3*s, z);
  m.rotation.set(Math.sin(x), Math.cos(z), Math.sin(z));
  m.castShadow = m.receiveShadow = true; scene.add(m);
}

export function buildDecoration(keepOut, spawnNature){
  pond(85, -70, 18); pond(-95, 75, 15); pond(20, 30, 10);
  let seed = 20240531;
  const rand = () => (seed = (seed*1664525 + 1013904223) % 4294967296) / 4294967296;
  for (let i=0;i<180;i++){
    const x = (rand()-0.5)*MAP*0.94, z = (rand()-0.5)*MAP*0.94;
    if (keepOut.some(k => Math.hypot(x-k.x, z-k.z) < k.r)) continue;
    const isRock = rand() >= 0.74;
    if (spawnNature) spawnNature(x, z, Math.floor(rand()*100000), isRock);   // real KayKit trees/rocks
    else if (!isRock) tree(x, z, 0.7+rand()*0.9); else rock(x, z, 0.6+rand()); // procedural fallback
  }
}

// ---- RTS camera rig ----
export const cam = {
  focus: new THREE.Vector3(0,0,0),
  dist: 56, yaw: Math.PI*0.25, pitch: 0.80, minDist: 22, maxDist: 170,
};
let _shake = 0;
export function addShake(a){ _shake = Math.min(1.5, _shake + a); }   // impulse on big hits / ultimates
export function tickCamShake(dt){ if (_shake > 0.002){ _shake *= Math.pow(0.0006, dt); updateCamera(); } else if (_shake){ _shake = 0; updateCamera(); } }
export function updateCamera(){
  const h = Math.cos(cam.pitch)*cam.dist, y = Math.sin(cam.pitch)*cam.dist;
  camera.position.set(cam.focus.x + Math.sin(cam.yaw)*h, cam.focus.y + y, cam.focus.z + Math.cos(cam.yaw)*h);
  if (_shake > 0.002){ camera.position.x += (Math.random()-0.5)*_shake*2.4; camera.position.y += (Math.random()-0.5)*_shake*1.6; camera.position.z += (Math.random()-0.5)*_shake*2.4; }
  camera.lookAt(cam.focus);
  sun.position.set(cam.focus.x+_sunOff[0], _sunOff[1], cam.focus.z+_sunOff[2]);   // sun angle follows time-of-day (low at dawn/dusk → long shadows)
  sun.target.position.copy(cam.focus);
}
export function focusOn(x, z){ cam.focus.set(x, worldHeight(x,z), z); updateCamera(); }

// ---- raycast helpers ----
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
export function groundPoint(cx, cy){
  ndc.set((cx/innerWidth)*2-1, -(cy/innerHeight)*2+1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObject(terrain, false)[0];
  return hit ? hit.point : null;
}
export function pickFrom(cx, cy, objects){
  ndc.set((cx/innerWidth)*2-1, -(cy/innerHeight)*2+1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(objects, true);
  if (!hits.length) return null;
  let o = hits[0].object; while (o && !o.userData.ent) o = o.parent;
  return o ? o.userData.ent : null;
}

addEventListener('resize', () => {
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// ---- dynamic weather (cosmetic): clear · rain · snow · overcast --------------------------
// Tints the existing sky/fog/sun/hemi/bloom for mood and drives a precip particle cloud that
// follows the camera focus. Purely visual — never touches the sim, so the headless ?test
// harness (which doesn't render) is unaffected.
const WX_PRESETS = {
  clear:    { bg:'#bcd5ee', fog:['#bcd5ee',180,380], sun:['#fff1d6',2.1],  hemi:0.9,  sky:['#3f74c8','#9fc2ea','#dceaf6'], bloom:0.62, precip:null,   water:['#1f4f74','#3f87ab',1.0]  },
  rain:     { bg:'#8a96a4', fog:['#8a96a4',120,330], sun:['#b7c0cd',1.15], hemi:0.74, sky:['#54606e','#7c8896','#a8b2be'], bloom:0.50, precip:'rain', water:['#22343f','#3a5560',0.15] },
  snow:     { bg:'#dbe6f2', fog:['#e2ecf4',150,345], sun:['#f3f7ff',1.72], hemi:1.18, sky:['#8fb0d6','#c8d8ec','#eef4fb'], bloom:0.70, precip:'snow', water:['#5d7f92','#a9c8d6',0.4] },
  overcast: { bg:'#a6b0bb', fog:['#a6b0bb',140,330], sun:['#c2cad4',1.30], hemi:0.88, sky:['#68747f','#95a0ab','#c0c8d0'], bloom:0.44, precip:null,   water:['#33424c','#566973',0.12] },
};
const WX_BOX = 230, WX_TOP = 40, WX_FLOOR = -4;   // emitter cube around the focus; particles fall TOP→FLOOR then recycle
let _wxKind = 'clear', _wxLastT = 0, _rain = null, _snow = null;

// ---- time of day: MODULATES the weather base (sun/hemi/sky/fog/bloom/water/sun-angle) ----
// day = identity; dawn/dusk warm the light + drop the sun low (long shadows); night dims + cools +
// pulls fog in + lifts bloom so emissive windows/crystals glow. Composed with weather in applyEnv().
const TOD_PRESETS = {
  day:   { sunC:null,      sunMul:1.0,  hemiMul:1.0,  sky:null,                              skyAmt:0,    fog:null,      fogAmt:0,    fogFarMul:1.0,  bloomAdd:0,    sunOff:[70,105,50],  waterMul:1.0  },
  dawn:  { sunC:'#ffcaa0', sunMul:0.92, hemiMul:0.95, sky:['#b89ad8','#ffc6a0','#ffe6c8'],   skyAmt:0.52, fog:'#f0c6a8', fogAmt:0.42, fogFarMul:0.94, bloomAdd:0.06, sunOff:[95,36,-44],  waterMul:0.92 },
  dusk:  { sunC:'#ff9a5a', sunMul:0.84, hemiMul:0.9,  sky:['#3a2c5a','#e8825a','#ffc890'],   skyAmt:0.58, fog:'#d98a64', fogAmt:0.5,  fogFarMul:0.9,  bloomAdd:0.1,  sunOff:[-95,40,44],  waterMul:0.88 },
  night: { sunC:'#9fb4d8', sunMul:0.28, hemiMul:0.52, sky:['#0c1530','#16224a','#23365e'],   skyAmt:0.82, fog:'#141d36', fogAmt:0.78, fogFarMul:0.85, bloomAdd:0.22, sunOff:[60,110,40],  waterMul:0.55 },
};
let _todPhase = 'day';
const _sunOff = [70, 105, 50];
const _tmpc = new THREE.Color();
// compose the active weather preset with the active time-of-day and write the whole environment.
function applyEnv(){
  const W = WX_PRESETS[_wxKind] || WX_PRESETS.clear;
  const D = TOD_PRESETS[_todPhase] || TOD_PRESETS.day;
  sun.color.set(W.sun[0]); if (D.sunC) sun.color.lerp(_tmpc.set(D.sunC), 0.62);
  sun.intensity = W.sun[1] * D.sunMul;
  hemi.intensity = W.hemi * D.hemiMul;
  const su = [skyMat.uniforms.top, skyMat.uniforms.mid, skyMat.uniforms.bot];
  for (let i=0;i<3;i++){ su[i].value.set(W.sky[i]); if (D.sky && D.skyAmt>0) su[i].value.lerp(_tmpc.set(D.sky[i]), D.skyAmt); }
  scene.background.set(W.bg); if (D.sky) scene.background.lerp(_tmpc.set(D.sky[1]), D.skyAmt*0.7);
  scene.fog.color.set(W.fog[0]); if (D.fog && D.fogAmt>0) scene.fog.color.lerp(_tmpc.set(D.fog), D.fogAmt);
  scene.fog.near = W.fog[1]; scene.fog.far = W.fog[2] * D.fogFarMul;
  bloom.strength = W.bloom + D.bloomAdd;
  _sunOff[0]=D.sunOff[0]; _sunOff[1]=D.sunOff[1]; _sunOff[2]=D.sunOff[2];
  // water takes the tod-tinted sky/sun, a darker body at night, and a sun-gated glint (moon shimmer)
  const wSky = new THREE.Color(W.sky[1]); if (D.sky) wSky.lerp(_tmpc.set(D.sky[1]), D.skyAmt);
  const wSun = sun.color.clone();
  const wDeep = new THREE.Color(W.water[0]).multiplyScalar(D.waterMul);
  const wShallow = new THREE.Color(W.water[1]).multiplyScalar(D.waterMul);
  setWaterMood(wSky, wSun, W.precip==='rain' ? 1 : 0, W.water[2] * (0.35 + 0.65*D.sunMul), wDeep, wShallow);
}

function _precipTex(streak){
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  if (streak){                                   // rain: a tall soft vertical streak
    const grd = g.createLinearGradient(0,0,0,32); grd.addColorStop(0,'rgba(210,225,240,0)'); grd.addColorStop(0.5,'rgba(210,225,240,0.9)'); grd.addColorStop(1,'rgba(210,225,240,0)');
    g.fillStyle = grd; g.fillRect(13,0,6,32);
  } else {                                        // snow: a soft round flake
    const grd = g.createRadialGradient(16,16,0,16,16,16); grd.addColorStop(0,'rgba(255,255,255,1)'); grd.addColorStop(0.5,'rgba(255,255,255,0.8)'); grd.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0,0,32,32);
  }
  return new THREE.CanvasTexture(c);
}
function _buildPrecip(streak, n, sizeMin, sizeMax, velMin, velMax){
  const pos = new Float32Array(n*3), size = new Float32Array(n), vel = new Float32Array(n), seed = new Float32Array(n);
  for (let i=0;i<n;i++){ pos[i*3]=(Math.random()-0.5)*WX_BOX; pos[i*3+1]=Math.random()*(WX_TOP-WX_FLOOR)+WX_FLOOR; pos[i*3+2]=(Math.random()-0.5)*WX_BOX;
    size[i]=sizeMin+Math.random()*(sizeMax-sizeMin); vel[i]=velMin+Math.random()*(velMax-velMin); seed[i]=Math.random()*6.28; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size,1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map:{value:_precipTex(streak)}, uCol:{value:new THREE.Color(streak?'#cdddf0':'#f4f9ff')} },
    transparent:true, depthWrite:false, blending: THREE.NormalBlending,
    vertexShader:`attribute float aSize; varying float vF; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0);
      gl_PointSize=min(aSize*(300.0/-mv.z), 22.0); vF=clamp((260.0-(-mv.z))/220.0,0.0,1.0); gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`uniform sampler2D map; uniform vec3 uCol; varying float vF;
      void main(){ vec4 tx=texture2D(map, gl_PointCoord); gl_FragColor=vec4(uCol,1.0)*tx*vF; }`,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled=false; points.renderOrder=5; points.visible=false; scene.add(points);
  return { points, geo, vel, seed, n, sway: streak?1.2:6.0 };
}
function _ensurePrecip(){
  if (!_rain) _rain = _buildPrecip(true, 1400, 1.2, 2.4, 70, 105);   // many fast thin streaks
  if (!_snow) _snow = _buildPrecip(false, 900, 1.6, 3.2, 8, 16);     // fewer slow drifting flakes
}
function _reseed(sys){ const cx=cam.focus.x, cz=cam.focus.z, p=sys.geo.attributes.position.array;   // scatter the cloud around the current focus when (re)enabled
  for (let i=0;i<sys.n;i++){ p[i*3]=cx+(Math.random()-0.5)*WX_BOX; p[i*3+1]=Math.random()*(WX_TOP-WX_FLOOR)+WX_FLOOR; p[i*3+2]=cz+(Math.random()-0.5)*WX_BOX; }
  sys.geo.attributes.position.needsUpdate=true;
}
export function setWeather(kind){
  _wxKind = WX_PRESETS[kind] ? kind : 'clear'; const W = WX_PRESETS[_wxKind];
  applyEnv();                                    // sky/fog/sun/hemi/bloom/bg/water = weather × time-of-day
  if (W.precip) _ensurePrecip();
  if (_rain){ _rain.points.visible = W.precip==='rain'; if (_rain.points.visible) _reseed(_rain); }
  if (_snow){ _snow.points.visible = W.precip==='snow'; if (_snow.points.visible) _reseed(_snow); }
}
export const getWeather = () => _wxKind;
export function setTimeOfDay(phase){ _todPhase = TOD_PRESETS[phase] ? phase : 'day'; applyEnv(); updateCamera(); }   // re-light + move the sun to the new angle
export const getTimeOfDay = () => _todPhase;
function updateWeather(t){
  const sys = _wxKind==='rain' ? _rain : _wxKind==='snow' ? _snow : null;
  const dt = Math.min(0.05, t - _wxLastT); _wxLastT = t;
  if (!sys || !sys.points.visible) return;
  const cx = cam.focus.x, cz = cam.focus.z, half = WX_BOX*0.5, p = sys.geo.attributes.position.array, snow = _wxKind==='snow';
  for (let i=0;i<sys.n;i++){
    p[i*3+1] -= sys.vel[i]*dt;                                                  // fall
    if (snow) p[i*3] += Math.sin(t*0.7 + sys.seed[i])*sys.sway*dt;             // snow drifts sideways
    if (p[i*3+1] < WX_FLOOR){ p[i*3+1] = WX_TOP; p[i*3] = cx+(Math.random()-0.5)*WX_BOX; p[i*3+2] = cz+(Math.random()-0.5)*WX_BOX; }   // recycle to the top around focus
    else { const dx=p[i*3]-cx; if (dx>half) p[i*3]-=WX_BOX; else if (dx<-half) p[i*3]+=WX_BOX;   // wrap to stay centred on the moving camera
           const dz=p[i*3+2]-cz; if (dz>half) p[i*3+2]-=WX_BOX; else if (dz<-half) p[i*3+2]+=WX_BOX; }
  }
  sys.geo.attributes.position.needsUpdate = true;
}
