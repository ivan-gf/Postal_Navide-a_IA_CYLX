import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { buildTargets, mulberry32 } from './silhouette.js';

// ====== AJUSTES ======
const DURATION = 25;      // segundos de vídeo (máx. 30)
const N = 9000;           // partículas de la catedral
const VILLAGES = 70;      // pueblos de partida
const BODY_BRIGHT = 0.4;  // brillo de la piedra
const GLASS_BRIGHT = 1.4; // brillo de las vidrieras
const BLOOM = 1.1;        // intensidad del resplandor
// =============================================

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- Escena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a); 
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM, 0.7, 0.0));

let baseZ = 20;
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h); composer.setSize(w, h);
  camera.aspect = a; camera.updateProjectionMatrix();
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  baseZ = Math.max(15 / 2 / t, 10 / 2 / t / a); // 15 de alto o 10 de ancho
}

function makeSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const sprite = makeSprite();
const additive = { map: sprite, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

// ---------- Datos (todo determinista: misma semilla = mismo vídeo) ----------
const rand = mulberry32(2026);
const { pos: target, glass } = buildTargets(N, 9, 16, rand);

const villages = Array.from({ length: VILLAGES }, () => ({
  x: (rand() - 0.5) * 26, y: -5.8 - rand() * 3.2, z: -rand() * 14,
  on: 0.3 + rand() * 4.2, r: 0.3 + rand() * 0.7,
}));
const start = new Float32Array(N * 3), vil = new Uint8Array(N);
const t0 = new Float32Array(N), dur = new Float32Array(N), arc = new Float32Array(N);
const swirl = new Float32Array(N), ph = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const vi = Math.floor(rand() * VILLAGES), v = villages[vi]; vil[i] = vi;
  start[i * 3] = v.x + (rand() - 0.5) * v.r * 2;
  start[i * 3 + 1] = v.y + (rand() - 0.5) * v.r;
  start[i * 3 + 2] = v.z + (rand() - 0.5) * v.r * 2;
  t0[i] = 5 + rand() * 3.5; dur[i] = 4.5 + rand() * 2.5;
  arc[i] = 1 + rand() * 4; swirl[i] = (rand() - 0.5) * 4; ph[i] = rand();
}

const positions = new Float32Array(N * 3), colors = new Float32Array(N * 3);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, ...additive }));
points.frustumCulled = false;
scene.add(points);

// Nieve
const SNOW = 1500;
const snow = Array.from({ length: SNOW }, () => ({ x: (rand() - 0.5) * 24, y: rand() * 20, z: (rand() - 0.5) * 14, s: 0.4 + rand() * 0.8, p: rand() * 6.28 }));
const snowPos = new Float32Array(SNOW * 3);
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.07, color: 0xcfe0ff, opacity: 0.8, ...additive }));
snowPts.frustumCulled = false;
scene.add(snowPts);

// Estrellas
const starArr = new Float32Array(600 * 3);
for (let i = 0; i < 600; i++) {
  starArr[i * 3] = (rand() - 0.5) * 80; starArr[i * 3 + 1] = -4 + rand() * 30; starArr[i * 3 + 2] = -30 - rand() * 10;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starArr, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.25, color: 0x9fb4ff, opacity: 0.7, ...additive })));

// ---------- Línea de tiempo ----------
const PAL = [[1, 0.25, 0.25], [0.3, 0.55, 1], [1, 0.78, 0.2], [0.35, 1, 0.55]];
const WARM = [1, 0.72, 0.38];
const msg = document.getElementById('msg');

function render(t) {
  for (let i = 0; i < N; i++) {
    const j = i * 3, v = villages[vil[i]];
    const on = smooth(clamp((t - v.on) / 0.8));               // el pueblo se enciende
    const tw = 0.7 + 0.3 * Math.sin(t * 3 + ph[i] * 6.28);     // parpadeo
    const p = ease(clamp((t - t0[i]) / dur[i]));               // viaje hacia la catedral
    const s = Math.sin(p * Math.PI);
    positions[j] = lerp(start[j], target[j], p) + s * swirl[i];
    positions[j + 1] = lerp(start[j + 1], target[j + 1], p) + s * arc[i];
    positions[j + 2] = lerp(start[j + 2], target[j + 2], p);

    let r = WARM[0], g = WARM[1], b = WARM[2], fin = BODY_BRIGHT;
    if (glass[i]) {                                            // vidrieras: se tiñen de color
      const k = smooth(clamp((t - 14) / 3)), q = PAL[i % 4];
      r = lerp(r, q[0], k); g = lerp(g, q[1], k); b = lerp(b, q[2], k);
      fin = GLASS_BRIGHT * (0.85 + 0.15 * Math.sin(t * 2 + ph[i] * 6.28));
    }
    const br = on * lerp(0.9 * tw, fin, p);
    colors[j] = r * br; colors[j + 1] = g * br; colors[j + 2] = b * br;
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;

  for (let i = 0; i < SNOW; i++) {
    const f = snow[i];
    snowPos[i * 3] = f.x + Math.sin(t * 0.5 + f.p) * 0.3;
    snowPos[i * 3 + 1] = ((((f.y - t * f.s) % 20) + 20) % 20) - 8;
    snowPos[i * 3 + 2] = f.z;
  }
  snowGeo.attributes.position.needsUpdate = true;
  snowPts.visible = t > 1;

  const k = ease(clamp(t / 20));                               // cámara: sube y se acerca
  camera.position.set(Math.sin(t * 0.15) * 0.8, -2 + k, baseZ * (1.3 - 0.3 * k));
  camera.lookAt(0, -1.5 + k * 0.8, 0);

  const a = smooth(clamp((t - 19.5) / 1.5));                   // mensaje final
  msg.style.opacity = a;
  msg.style.transform = `translateY(${(1 - a) * 20}px)`;

  composer.render();
}

// ---------- Arranque ----------
resize();
addEventListener('resize', resize);
window.__render = render;
if (new URLSearchParams(location.search).has('capture')) {
  render(0); window.__ready = true;            // modo grabación: manda capture.mjs
} else {
  let t00 = performance.now();                 // modo vista previa (clic = reiniciar)
  addEventListener('click', () => (t00 = performance.now()));
  renderer.setAnimationLoop(() => render(((performance.now() - t00) / 1000) % (DURATION + 2)));
}