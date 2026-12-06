import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { buildTargets, buildVillage, mulberry32 } from './silhouette.js';

// ====== AJUSTES (toca aquí para afinar) ======
const DURATION = 29;        // segundos de vídeo (máx. 30)
const N = 18000;            // partículas
const BODY_BRIGHT = 0.14;   // brillo de la piedra (bájalo si se ve todo blanco)
const GLASS_BRIGHT = 0.85;  // brillo de las vidrieras
const VILLAGE_BRIGHT = 0.5; // brillo de los pueblos
const BLOOM = 0.9;          // resplandor
const VW = 1.9, VH = 0.8;   // tamaño de cada pueblo
const MY = 1.4;             // separación vertical mínima entre pueblos (para que no se pisen los nombres)

// [nombre, latitud, longitud] APROXIMADAS: solo sirven para colocar cada pueblo "más o menos
// donde está" en el mapa. Corrígelas si quieres. Después se separan solas para no solaparse.
const GEO = [
  ['Peñalba de Santiago', 42.43, -6.50], ['Molinaseca', 42.53, -6.52], ['Villafranca del Bierzo', 42.61, -6.81],
  ['Balboa', 42.68, -6.92], ['Las Médulas', 42.46, -6.77], ['Cacabelos', 42.60, -6.72],
  ['Carracedelo', 42.57, -6.73], ['Corullón', 42.58, -6.79], ['Compludo', 42.47, -6.46],
  ['Campo del Agua', 42.62, -6.55], ['Riaño', 42.97, -5.02], ['Caín de Valdeón', 43.19, -4.87],
  ['Oseja de Sajambre', 43.20, -5.06], ['Posada de Valdeón', 43.15, -4.94], ['Lois', 43.00, -5.12],
  ['Sabero', 42.93, -5.37], ['Boñar', 42.87, -5.32], ['Puebla de Lillo', 43.05, -5.33],
  ['Villablino', 42.94, -6.31], ['Riolago de Babia', 43.00, -6.06], ['Torre de Babia', 42.98, -6.05],
  ['Vegacervera', 42.88, -5.53], ['Valporquero de Torío', 42.91, -5.58], ['Astorga', 42.46, -6.06],
  ['Castrillo de los Polvazares', 42.47, -6.11], ['Hospital de Órbigo', 42.46, -5.88], ['La Bañeza', 42.30, -5.90],
  ['Sahagún', 42.37, -5.03], ['Valencia de Don Juan', 42.29, -5.52], ['La Robla', 42.80, -5.62],
  ['Quintanilla de Rueda', 42.58, -5.55],
];
// =============================================

const V = GEO.length;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- Escena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM, 0.75, 0.0));

// Fondo: degradado nocturno con resplandor cálido en el horizonte
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#03060f'); gr.addColorStop(0.5, '#0a1230'); gr.addColorStop(0.82, '#1b1a3a'); gr.addColorStop(1, '#3a2418');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex; // aquí puedes poner tu fondo de IA (ver GUIA.md)
}

let baseZ = 20;
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h); composer.setSize(w, h);
  camera.aspect = a; camera.updateProjectionMatrix();
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  baseZ = Math.max(15 / 2 / t, 27 / 2 / t / a); // encuadra 15 de alto o 27 de ancho
}

function glowTex(rgb, soft = 0.3) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(soft, `rgba(${rgb},0.55)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const sprite = glowTex('255,255,255');
const additive = { map: sprite, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

// ---------- Datos (deterministas: misma semilla = mismo vídeo) ----------
const rand = mulberry32(2026);
const { pos: target, glass } = buildTargets(N, 9, 16, rand);

// Colocación de los pueblos: posición real (mapa a escala uniforme) y, solo si dos nombres se pisan, un pequeño empujón
const wOf = (n) => Math.max(VW + 0.4, n.length * 0.12 + 0.3); // ancho aproximado del pueblo + su nombre
function layout() {
  const P = GEO.map(([, lat, lon]) => [(lon + 5.9) * 11.5, (lat - 42.75) * 15.5 - 1.4]);
  for (let it = 0; it < 600; it++) {
    for (let a = 0; a < V; a++)
      for (let b = a + 1; b < V; b++) {
        const mx = (wOf(GEO[a][0]) + wOf(GEO[b][0])) / 2;
        const dx = P[b][0] - P[a][0] || 0.01, dy = P[b][1] - P[a][1] || 0.01;
        const ox = mx - Math.abs(dx), oy = MY - Math.abs(dy);
        if (ox > 0 && oy > 0) {
          if (ox / mx < oy / MY) { const m = (ox / 2) * 0.5 * Math.sign(dx); P[a][0] -= m; P[b][0] += m; }
          else { const m = (oy / 2) * 0.5 * Math.sign(dy); P[a][1] -= m; P[b][1] += m; }
        }
      }
    for (const p of P) { p[0] = clamp(p[0], -12.6, 12.6); p[1] = clamp(p[1], -8.4, 5.6); }
  }
  return P;
}
const P = layout();
const villages = GEO.map(([name], i) => ({
  i, name, x: P[i][0], y: P[i][1], z: 0.4 - rand() * 2.5, shape: buildVillage(rand),
  tint: [1, 0.66 + rand() * 0.2, 0.3 + rand() * 0.25], on: 0, ts: 0, vis: 0, el: null,
}));
// se encienden de oeste a este; se deshacen de los más cercanos a los más lejanos de la catedral
[...villages].sort((a, b) => a.x - b.x).forEach((v, r) => (v.on = 0.4 + r * 0.2));
[...villages].sort((a, b) => Math.hypot(a.x, a.y + 1.4) - Math.hypot(b.x, b.y + 1.4)).forEach((v, r) => (v.ts = 8.5 + r * 0.22));
villages.forEach((v) => {
  v.el = document.createElement('div'); v.el.className = 'lbl'; v.el.textContent = v.name; document.body.appendChild(v.el);
});

// cada pueblo aporta una franja vertical de la catedral (los de la izquierda, la torre izquierda...)
const byX = [...villages].sort((a, b) => a.x - b.x);
const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => target[a * 3] - target[b * 3]);
const grp = new Uint8Array(N);
order.forEach((pi, r) => (grp[pi] = byX[Math.floor((r * V) / N)].i));

const start = new Float32Array(N * 3);
const t0 = new Float32Array(N), dur = new Float32Array(N), arc = new Float32Array(N);
const swirl = new Float32Array(N), ph = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const v = villages[grp[i]], k = Math.floor(rand() * (v.shape.length / 2)) * 2;
  start[i * 3] = v.x + (v.shape[k] - 0.5) * VW;
  start[i * 3 + 1] = v.y + (0.5 - v.shape[k + 1]) * VH;
  start[i * 3 + 2] = v.z + (rand() - 0.5) * 0.3;
  t0[i] = v.ts + rand() * 1.2; dur[i] = 3.4 + rand() * 1.8;
  arc[i] = 0.5 + rand() * 3; swirl[i] = (rand() - 0.5) * 3; ph[i] = rand();
}

const positions = new Float32Array(N * 3), colors = new Float32Array(N * 3);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.1, vertexColors: true, ...additive }));
points.frustumCulled = false; scene.add(points);

// Red de luces entre pueblos vecinos (constelación)
const segs = [], seen = new Set();
villages.forEach((a) => {
  villages.filter((b) => b !== a)
    .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)).slice(0, 2)
    .forEach((b) => { const key = a.i < b.i ? `${a.i}-${b.i}` : `${b.i}-${a.i}`; if (!seen.has(key)) { seen.add(key); segs.push([a, b]); } });
});
const linePos = new Float32Array(segs.length * 6), lineCol = new Float32Array(segs.length * 6);
segs.forEach(([a, b], s) => linePos.set([a.x, a.y, a.z, b.x, b.y, b.z], s * 6));
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lines.frustumCulled = false; scene.add(lines);

// Halo dorado detrás de la catedral
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('255,170,70', 0.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
halo.scale.set(24, 20, 1); halo.position.set(0, -1.4, -1.5); scene.add(halo);

// Nieve, motas de luz (bokeh) y estrellas
const SNOW = 1800;
const snow = Array.from({ length: SNOW }, () => ({ x: (rand() - 0.5) * 40, y: rand() * 20, z: (rand() - 0.5) * 14, s: 0.4 + rand() * 0.8, p: rand() * 6.28 }));
const snowPos = new Float32Array(SNOW * 3);
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.07, color: 0xcfe0ff, opacity: 0.8, ...additive }));
snowPts.frustumCulled = false; scene.add(snowPts);

const BOK = 300;
const bok = Array.from({ length: BOK }, () => ({ x: (rand() - 0.5) * 36, y: rand() * 22, z: -7 + rand() * 9, s: 0.15 + rand() * 0.3, p: rand() * 6.28 }));
const bokPos = new Float32Array(BOK * 3);
const bokGeo = new THREE.BufferGeometry(); bokGeo.setAttribute('position', new THREE.BufferAttribute(bokPos, 3));
const bokPts = new THREE.Points(bokGeo, new THREE.PointsMaterial({ size: 0.5, color: 0xffb860, opacity: 0.14, ...additive }));
bokPts.frustumCulled = false; scene.add(bokPts);

const starArr = new Float32Array(700 * 3);
for (let i = 0; i < 700; i++) { starArr[i * 3] = (rand() - 0.5) * 100; starArr[i * 3 + 1] = -4 + rand() * 34; starArr[i * 3 + 2] = -30 - rand() * 10; }
const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starArr, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.25, color: 0x9fb4ff, opacity: 0.7, ...additive })));

// ---------- Línea de tiempo: render(t) depende SOLO de t ----------
const PAL = [[1, 0.25, 0.25], [0.3, 0.55, 1], [1, 0.78, 0.2], [0.35, 1, 0.55]];
const msg = document.getElementById('msg');
const vec = new THREE.Vector3();

function render(t) {
  // cámara: se acerca poco a poco, se desplaza a un lado al final para dejar sitio al texto
  const k = ease(clamp(t / 22));
  const shift = camera.aspect > 1 ? smooth(clamp((t - 22.5) / 2.5)) * 5.4 : 0;
  camera.position.set(Math.sin(t * 0.2) * 1.2 + shift, -1.6 + k * 0.4, baseZ * lerp(1.05, 0.8, k));
  camera.lookAt(shift, -1.5, 0);
  camera.updateMatrixWorld();

  for (const v of villages) {                                   // nombres
    v.vis = smooth(clamp((t - v.on) / 0.6)) * (1 - smooth(clamp((t - v.ts) / 0.8)));
    vec.set(v.x, v.y - 0.65, v.z).project(camera);
    v.el.style.left = (vec.x * 0.5 + 0.5) * innerWidth + 'px';
    v.el.style.top = (-vec.y * 0.5 + 0.5) * innerHeight + 'px';
    v.el.style.opacity = v.vis;
  }
  segs.forEach(([a, b], s) => {                                 // red de luces
    const al = Math.min(a.vis, b.vis) * 0.35;
    for (let q = 0; q < 2; q++) { lineCol[s * 6 + q * 3] = al; lineCol[s * 6 + q * 3 + 1] = al * 0.72; lineCol[s * 6 + q * 3 + 2] = al * 0.35; }
  });
  lineGeo.attributes.color.needsUpdate = true;

  const flash = t > 21.8 ? Math.exp(-(t - 21.8) * 1.4) * 0.9 : 0; // destello al completarse
  for (let i = 0; i < N; i++) {
    const j = i * 3, v = villages[grp[i]];
    const on = smooth(clamp((t - v.on - ph[i] * 0.8) / 0.5));
    const tw = 0.7 + 0.3 * Math.sin(t * 3 + ph[i] * 6.28);
    const p = ease(clamp((t - t0[i]) / dur[i]));
    const s = Math.sin(p * Math.PI);
    positions[j] = lerp(start[j], target[j], p) + s * swirl[i];
    positions[j + 1] = lerp(start[j + 1], target[j + 1], p) + s * arc[i];
    positions[j + 2] = lerp(start[j + 2], target[j + 2], p);

    let r = v.tint[0], g = v.tint[1], b = v.tint[2], fin = BODY_BRIGHT * (1 + flash * 0.8);
    if (glass[i]) {
      const kk = smooth(clamp((t - 17) / 4)), q = PAL[i % 4];
      r = lerp(r, q[0], kk); g = lerp(g, q[1], kk); b = lerp(b, q[2], kk);
      fin = GLASS_BRIGHT * (0.85 + 0.15 * Math.sin(t * 2 + ph[i] * 6.28)) * (1 + flash);
    }
    const br = on * lerp(VILLAGE_BRIGHT * tw, fin, p) * (1 + 1.4 * s); // más brillo durante el vuelo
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
  for (let i = 0; i < BOK; i++) {
    const f = bok[i];
    bokPos[i * 3] = f.x + Math.sin(t * 0.3 + f.p) * 0.8;
    bokPos[i * 3 + 1] = ((f.y + t * f.s) % 22) - 10;
    bokPos[i * 3 + 2] = f.z;
  }
  bokGeo.attributes.position.needsUpdate = true;

  halo.material.opacity = smooth(clamp((t - 16) / 5)) * 0.3 * (0.9 + 0.1 * Math.sin(t * 1.5)) + flash * 0.25;

  const a = smooth(clamp((t - 23.3) / 1.2));                    // mensaje final
  msg.style.opacity = a;
  msg.style.transform = `translateX(${(1 - a) * 30}px)`;

  composer.render();
}

// ---------- Arranque ----------
resize();
addEventListener('resize', resize);
window.__render = render;
const startEl = document.getElementById('start');
if (new URLSearchParams(location.search).has('capture')) {
  startEl.style.display = 'none';
  render(0); window.__ready = true;            // modo grabación: manda capture.mjs
} else {
  // Vista previa: el navegador solo deja sonar el audio tras un clic, por eso hay pantalla de inicio
  const audio = new Audio('/musica.wav');
  const toast = document.getElementById('toast');
  const say = (m) => { toast.textContent = m; toast.style.opacity = 1; setTimeout(() => (toast.style.opacity = 0), 7000); };
  audio.addEventListener('error', () => say('No encuentro /musica.wav: comprueba que está en la carpeta public/ y reinicia npm run dev'));
  let started = false, t00 = 0;
  startEl.addEventListener('click', async () => {
    audio.currentTime = 0;
    try { await audio.play(); } catch (e) { say('El audio no ha podido sonar (' + (e.name || 'error') + ').'); }
    t00 = performance.now(); started = true; startEl.style.display = 'none';
  });
  renderer.setAnimationLoop(() => {
    if (!started) return render(0);
    const e = (performance.now() - t00) / 1000;
    if (e > DURATION + 3) { started = false; startEl.style.display = 'flex'; startEl.querySelector('b').textContent = '▶ Toca para repetir'; return; }
    render(Math.min(e, DURATION));
  });
}