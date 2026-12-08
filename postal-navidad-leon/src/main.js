import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { buildTargets, buildVillage, buildSymbol, mulberry32 } from './silhouette.js';

// ====== AJUSTES (toca aquí para afinar) ======
const DURATION = 29;        // segundos de vídeo (máx. 30)
const N = 18000;            // partículas
const BODY_BRIGHT = 0.14;   // brillo de la piedra (bájalo si se ve todo blanco)
const GLASS_BRIGHT = 0.85;  // brillo de las vidrieras
const VILLAGE_BRIGHT = 0.5; // brillo de los pueblos
const BLOOM = 0.9;          // resplandor
const SYMBOLS = true;       // símbolos navideños de fondo mientras aparecen los pueblos (false = quitarlos)
const SYMBOL_BRIGHT = 0.75; // lo discretos que son (sube/baja a gusto)
const T_DONE = 20.5;        // segundo en que se completa la catedral (destello + estrella de Belén)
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
  scene.background = tex;
}
// Fondo generado con IA (opcional): si existe public/fondo.jpg (16:9) se usa en lugar del degradado
new THREE.TextureLoader().load('/fondo.jpg', (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace; scene.background = tex; scene.backgroundIntensity = 0.6;
}, undefined, () => {});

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
[...villages].sort((a, b) => a.x - b.x).forEach((v, r) => (v.on = 0.1 + r * 0.09));
[...villages].sort((a, b) => Math.hypot(a.x, a.y + 1.4) - Math.hypot(b.x, b.y + 1.4)).forEach((v, r) => (v.ts = 7 + r * 0.22));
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
const swirl = new Float32Array(N), ph = new Float32Array(N), kind = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  const v = villages[grp[i]], k = Math.floor(rand() * (v.shape.length / 2)) * 2;
  start[i * 3] = v.x + (v.shape[k] - 0.5) * VW;
  start[i * 3 + 1] = v.y + (0.5 - v.shape[k + 1]) * VH;
  start[i * 3 + 2] = v.z + (rand() - 0.5) * 0.3;
  t0[i] = v.ts + rand() * 1.2; dur[i] = 3.4 + rand() * 1.8;
  arc[i] = 0.5 + rand() * 3; swirl[i] = (rand() - 0.5) * 3; ph[i] = rand();
  const h = (Math.imul(i, 2654435761) >>> 0) % 100; kind[i] = h < 10 ? 1 : h < 20 ? 2 : 0; // 10 % rojas, 10 % verdes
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
const K = 8; // tramos de cada guirnalda
const gp = segs.map(([a, b]) => {                     // puntos de cada guirnalda, con su caída
  const sag = 0.18 * Math.hypot(b.x - a.x, b.y - a.y);
  return Array.from({ length: K + 1 }, (_, k) => {
    const u = k / K;
    return [lerp(a.x, b.x, u), lerp(a.y, b.y, u) - sag * Math.sin(Math.PI * u), lerp(a.z, b.z, u)];
  });
});
const linePos = new Float32Array(segs.length * K * 6), lineCol = new Float32Array(segs.length * K * 6);
const bulbPos = new Float32Array(segs.length * (K - 1) * 3), bulbCol = new Float32Array(segs.length * (K - 1) * 3);
gp.forEach((pts, s) => {
  for (let k = 0; k < K; k++) linePos.set([...pts[k], ...pts[k + 1]], (s * K + k) * 6);
  for (let k = 1; k < K; k++) bulbPos.set(pts[k], (s * (K - 1) + k - 1) * 3);
});
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lines.frustumCulled = false; scene.add(lines);
const bulbGeo = new THREE.BufferGeometry();          // bombillas de colores (rojo, dorado, verde, blanco cálido)
bulbGeo.setAttribute('position', new THREE.BufferAttribute(bulbPos, 3));
bulbGeo.setAttribute('color', new THREE.BufferAttribute(bulbCol, 3));
const bulbs = new THREE.Points(bulbGeo, new THREE.PointsMaterial({ size: 0.2, vertexColors: true, ...additive }));
bulbs.frustumCulled = false; scene.add(bulbs);
const BULB = [[1, 0.2, 0.15], [1, 0.78, 0.25], [0.25, 1, 0.4], [1, 0.9, 0.7]];

// Halo dorado detrás de la catedral
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('255,170,70', 0.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
halo.scale.set(13, 11, 1); halo.position.set(0, -1.4, -1.5); scene.add(halo);

// Estrella de Belén sobre la gran aguja de la catedral
function starTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(0.12, 'rgba(255,220,140,.85)');
  gr.addColorStop(0.5, 'rgba(255,170,70,.18)'); gr.addColorStop(1, 'rgba(255,150,50,0)');
  g.fillStyle = gr; g.fillRect(-128, -128, 256, 256);
  g.fillStyle = '#fff6d8'; g.shadowColor = '#ffc860'; g.shadowBlur = 14;
  const ray = (len, inner, rot) => {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4 - Math.PI / 2, r = i % 2 === 0 ? len : inner;
      g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  };
  ray(120, 9, 0); ray(64, 8, Math.PI / 4);
  return new THREE.CanvasTexture(c);
}
const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
star.position.set(2.3, 3.4, 0.5); star.visible = false; scene.add(star);

// Nieve, motas de luz (bokeh) y estrellas
const SNOW = 2600;
const snow = Array.from({ length: SNOW }, () => ({ x: (rand() - 0.5) * 40, y: rand() * 20, z: (rand() - 0.5) * 14, s: 0.4 + rand() * 0.8, p: rand() * 6.28 }));
const snowPos = new Float32Array(SNOW * 3);
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.11, color: 0xe8f0ff, opacity: 0.95, ...additive }));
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

// ---------- Símbolos navideños de fondo (discretos, entre el segundo ~1 y el ~15) ----------
// [forma, x, y, z, tamaño, color, entra(s), dura(s), deriva x, puntos]
const SYM = [
  ['bola', -11.5, 3.8, -3, 1.7, [1, 0.2, 0.2], 1.2, 6.5, 0.05, 150],
  ['campana', -8.8, 5.0, -3, 1.6, [1, 0.8, 0.3], 2.4, 6.5, 0.04, 140],
  ['copo', -6.8, 3.6, -3, 1.6, [0.75, 0.9, 1], 3.4, 6.5, 0.03, 230],
  ['regalo', -12.2, 0.6, -3, 1.7, [1, 0.25, 0.2], 4.2, 6.5, 0.04, 150],
  ['arbol', 11.4, -2.6, -3, 2.0, [0.3, 1, 0.45], 5.0, 6.5, -0.03, 160],
  ['bola', 12.2, 1.0, -3, 1.5, [0.3, 0.55, 1], 6.2, 6.5, -0.04, 150],
  ['bola', -4.5, 5.7, -3, 1.4, [1, 0.8, 0.3], 7.5, 6.5, 0.05, 150],
  ['reyes', -17, -0.6, -4, 5.4, [1, 0.8, 0.4], 2.5, 13, 2.6, 800], // caravana de los Reyes Magos cruzando
];
const symbols = SYMBOLS ? SYM.map(([kind, x, y, z, size, c, tin, life, dx, n]) => {
  const { pts, aspect } = buildSymbol(kind, rand, n);
  return { x, y, z, w: size, h: size / aspect, c, tin, life, dx, pts, n: pts.length / 2 };
}) : [];
const symTotal = symbols.reduce((a, q) => a + q.n, 0);
const symPos = new Float32Array(symTotal * 3), symCol = new Float32Array(symTotal * 3);
const symGeo = new THREE.BufferGeometry();
symGeo.setAttribute('position', new THREE.BufferAttribute(symPos, 3));
symGeo.setAttribute('color', new THREE.BufferAttribute(symCol, 3));
const symPts = new THREE.Points(symGeo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, ...additive }));
symPts.frustumCulled = false; scene.add(symPts);

// ---------- Línea de tiempo: render(t) depende SOLO de t ----------
const PAL = [[1, 0.25, 0.25], [0.3, 0.55, 1], [1, 0.78, 0.2], [0.35, 1, 0.55]];
const msg = document.getElementById('msg');
const tag = document.getElementById('tag');
const PHRASES = [
  [0.3, 4.3, 'En Navidad, cada pueblo enciende su luz'],
  [4.6, 8.6, 'Porque no hay Navidad sin volver a casa'],
  [8.9, 13.0, 'Y todas esas luces caminan hacia un mismo corazón'],
];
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
  segs.forEach(([a, b], s) => {                                 // guirnaldas
    const al = Math.min(a.vis, b.vis);
    for (let k = 0; k < K; k++) for (let q = 0; q < 2; q++) {
      const o = (s * K + k) * 6 + q * 3; lineCol[o] = al * 0.3; lineCol[o + 1] = al * 0.22; lineCol[o + 2] = al * 0.1;
    }
    for (let k = 1; k < K; k++) {
      const c = BULB[(s + k) % 4], o = (s * (K - 1) + k - 1) * 3;
      const f = al * (0.65 + 0.35 * Math.sin(t * 4 + s * 1.7 + k * 2.3)) * 1.3;
      bulbCol[o] = c[0] * f; bulbCol[o + 1] = c[1] * f; bulbCol[o + 2] = c[2] * f;
    }
  });
  lineGeo.attributes.color.needsUpdate = true; bulbGeo.attributes.color.needsUpdate = true;

  const flash = t > T_DONE ? Math.exp(-(t - T_DONE) * 1.4) * 0.9 : 0; // destello al completarse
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
    if (kind[i] === 1) { r = 1; g = 0.15; b = 0.1; } else if (kind[i] === 2) { r = 0.2; g = 1; b = 0.35; }
    if (glass[i]) {
      const kk = smooth(clamp((t - 16) / 4)), q = PAL[i % 4];
      r = lerp(r, q[0], kk); g = lerp(g, q[1], kk); b = lerp(b, q[2], kk);
      fin = GLASS_BRIGHT * (0.85 + 0.15 * Math.sin(t * 2 + ph[i] * 6.28)) * (1 + flash);
    }
    const br = on * lerp(VILLAGE_BRIGHT * tw, fin, p) * (1 + 1.4 * s) * (kind[i] ? 1.8 : 1); // más brillo durante el vuelo; las rojas/verdes lucen más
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
  for (let i = 0; i < BOK; i++) {
    const f = bok[i];
    bokPos[i * 3] = f.x + Math.sin(t * 0.3 + f.p) * 0.8;
    bokPos[i * 3 + 1] = ((f.y + t * f.s) % 22) - 10;
    bokPos[i * 3 + 2] = f.z;
  }
  bokGeo.attributes.position.needsUpdate = true;

  halo.material.opacity = smooth(clamp((t - 15) / 5)) * 0.2 * (0.9 + 0.1 * Math.sin(t * 1.5)) + flash * 0.15;

  if (SYMBOLS) {                                                // símbolos navideños de fondo
    let o = 0;
    for (const sy of symbols) {
      const age = t - sy.tin;
      const al = smooth(clamp(age / 1.2)) * (1 - smooth(clamp((age - sy.life + 1.5) / 1.5))) * SYMBOL_BRIGHT;
      const bob = Math.sin(t * 0.8 + sy.tin) * 0.12, mx = sy.x + sy.dx * Math.max(age, 0);
      for (let q = 0; q < sy.n; q++, o += 3) {
        symPos[o] = mx + (sy.pts[q * 2] - 0.5) * sy.w;
        symPos[o + 1] = sy.y + bob + (0.5 - sy.pts[q * 2 + 1]) * sy.h;
        symPos[o + 2] = sy.z;
        const f = al * (0.75 + 0.25 * Math.sin(t * 5 + q));
        symCol[o] = sy.c[0] * f; symCol[o + 1] = sy.c[1] * f; symCol[o + 2] = sy.c[2] * f;
      }
    }
    symGeo.attributes.position.needsUpdate = true; symGeo.attributes.color.needsUpdate = true;
  }

  let ta = 0;
  for (const [a, b, txt] of PHRASES) {
    const al = smooth(clamp((t - a) / 0.7)) * (1 - smooth(clamp((t - (b - 0.7)) / 0.7)));
    if (al > 0) { ta = al; if (tag.textContent !== txt) tag.textContent = txt; }
  }
  tag.style.opacity = ta;

  const early = smooth(clamp((t - 0.8) / 2.5));                 // la estrella de Belén guía desde el principio
  const grow = lerp(0.9, 1.5, smooth(clamp(t / T_DONE)));       // y va creciendo hasta completarse la catedral
  const sk = clamp((t - T_DONE) / 1.4);
  const pop = 1 + 2.70158 * Math.pow(sk - 1, 3) + 1.70158 * Math.pow(sk - 1, 2);
  star.visible = t > 0.8;
  star.scale.setScalar(lerp(grow, 3.4, pop) * (1 + 0.07 * Math.sin(t * 4)));
  star.material.opacity = lerp(0.65 * early, 1, Math.min(1, sk * 2)) * (0.85 + 0.15 * Math.sin(t * 3));
  star.material.rotation = Math.sin(t * 0.6) * 0.05;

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