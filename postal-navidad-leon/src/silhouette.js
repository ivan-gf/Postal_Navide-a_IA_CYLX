// Dibuja la catedral de León (basada en la foto de referencia) y siluetas de pueblos
// en canvas ocultos, y los convierte en puntos para las partículas.
// Las coordenadas de dibujo son las de la foto (381x394); S/OX/OY las colocan en el lienzo 9:16.

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CW = 540, CH = 960;
const S = 1.3, OX = 22.35, OY = 316.4;
const STONE = '#646464', GLASS = '#ffffff';

function poly(g, pts) {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath(); g.fill();
}
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
function lancet(g, cx, top, w, h) { // ventana ojival
  g.beginPath(); g.moveTo(cx - w / 2, top + h); g.lineTo(cx - w / 2, top + w / 2);
  g.arc(cx, top + w / 2, w / 2, Math.PI, 0); g.lineTo(cx + w / 2, top + h);
  g.closePath(); g.fill();
}

function drawCathedral() {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(S, 0, 0, S, OX, OY);

  // PIEDRA
  g.fillStyle = STONE;
  g.fillRect(35, 85, 90, 287);                 // torre izquierda (achatada)
  g.fillRect(257, 105, 91, 267);               // torre derecha
  g.fillRect(138, 150, 112, 222);              // cuerpo central
  g.fillRect(98, 305, 194, 67);                // pórtico
  poly(g, [140, 150, 248, 150, 193, 98]);      // hastial
  poly(g, [80, 85, 100, 85, 90, 22]);          // aguja pequeña izq.
  poly(g, [37, 85, 53, 85, 45, 60]); poly(g, [108, 85, 124, 85, 116, 60]);
  poly(g, [268, 105, 330, 105, 297, 28]);      // gran aguja derecha
  poly(g, [257, 112, 272, 112, 264, 86]); poly(g, [334, 112, 348, 112, 341, 88]);
  poly(g, [143, 150, 160, 150, 151, 118]); poly(g, [228, 150, 246, 150, 237, 118]); // torrecillas
  poly(g, [125, 215, 140, 238, 140, 255, 125, 235]);  // arbotantes
  poly(g, [250, 238, 257, 215, 257, 235, 250, 255]);

  // VIDRIO (se encenderá de colores)
  g.fillStyle = GLASS;
  circle(g, 193, 243, 28);                     // rosetón...
  g.strokeStyle = STONE; g.lineWidth = 2.2;    // ...con radios y aro de piedra
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    g.beginPath(); g.moveTo(193 + Math.cos(a) * 7, 243 + Math.sin(a) * 7);
    g.lineTo(193 + Math.cos(a) * 28, 243 + Math.sin(a) * 28); g.stroke();
  }
  g.lineWidth = 1.6; g.beginPath(); g.arc(193, 243, 17, 0, Math.PI * 2); g.stroke();
  g.fillStyle = STONE; circle(g, 193, 243, 6);
  g.fillStyle = GLASS;
  for (let cx = 166; cx <= 220; cx += 9) lancet(g, cx, 281, 7, 22);   // ventanas bajo el rosetón
  circle(g, 168, 213, 5); circle(g, 218, 213, 5); circle(g, 193, 128, 6);
  for (const top of [112, 162]) for (const cx of [65, 88]) lancet(g, cx, top, 10, top === 112 ? 26 : 32);
  for (const top of [118, 165, 215]) lancet(g, 303, top, 11, 30);
  circle(g, 312, 288, 7);                      // reloj
  lancet(g, 195, 328, 28, 44); lancet(g, 132, 330, 22, 40); lancet(g, 262, 330, 22, 40); // portadas
  return g;
}

// zona de la catedral = qué pueblo aporta ese punto (coords de la foto)
function zoneOf(x, y) {
  if (x <= 138) return 0;            // torre izquierda
  if (x >= 250) return 1;            // torre derecha y aguja
  if (y <= 190) return 2;            // hastial y torrecillas
  if (y <= 300) return 3;            // rosetón
  return x < 195 ? 4 : 5;            // pórtico
}

export function buildTargets(N, W, H, rand) {
  const { data } = drawCathedral().getImageData(0, 0, CW, CH);
  const body = [], glass = [];
  for (let y = 0; y < CH; y += 2)
    for (let x = 0; x < CW; x += 2) {
      const i = (y * CW + x) * 4;
      if (data[i + 3] < 128) continue;
      (data[i] > 200 ? glass : body).push(x, y);
    }
  const glassN = Math.min(glass.length / 2, Math.floor(N * 0.28));
  const items = [];
  const pick = (arr, gl) => {
    const k = Math.floor(rand() * (arr.length / 2)) * 2;
    items.push([arr[k] + (rand() - 0.5) * 2, arr[k + 1] + (rand() - 0.5) * 2, gl]);
  };
  for (let i = 0; i < glassN; i++) pick(glass, 1);
  for (let i = glassN; i < N; i++) pick(body, 0);
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }

  const pos = new Float32Array(N * 3), isGlass = new Uint8Array(N), zone = new Uint8Array(N);
  items.forEach(([px, py, gl], i) => {
    pos[i * 3] = ((px - CW / 2) / CW) * W;
    pos[i * 3 + 1] = ((CH / 2 - py) / CH) * H;
    pos[i * 3 + 2] = (rand() - 0.5) * 0.6 + (gl ? 0.2 : 0);
    isGlass[i] = gl;
    zone[i] = zoneOf((px - OX) / S, (py - OY) / S);
  });
  return { pos, glass: isGlass, zone };
}

// Silueta de un pueblo: casas con tejado y torre de iglesia (distinta en cada uno).
// Devuelve [u0,v0,u1,v1,...] con u,v en 0..1 (v=0 arriba).
export function buildVillage(rand) {
  const w = 160, h = 70;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  for (let x = 3; x < w - 20; ) {
    const hw = 14 + rand() * 14, hh = 10 + rand() * 14;
    g.fillRect(x, h - hh, hw, hh);
    poly(g, [x - 1, h - hh, x + hw + 1, h - hh, x + hw / 2, h - hh - 6 - rand() * 4]);
    x += hw + 2 + rand() * 4;
  }
  for (let k = 0; k < 2; k++) {                      // abetos
    const tx = 8 + rand() * (w - 16), by = h - 1;
    for (let l = 0; l < 3; l++) poly(g, [tx - 8 + l * 2, by - l * 8, tx + 8 - l * 2, by - l * 8, tx, by - l * 8 - 13]);
  }
  const cx = 25 + rand() * 100, th = 40 + rand() * 8;
  g.fillRect(cx, h - th, 14, th);
  poly(g, [cx - 2, h - th, cx + 16, h - th, cx + 7, h - th - 16]);
  const { data } = g.getImageData(0, 0, w, h);
  const pts = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 128) pts.push(x / w, y / h);
  return pts;
}

// Símbolos navideños de línea (bola, copo, campana, regalo, árbol) y la caravana de los Reyes Magos.
// Devuelve { pts: [u,v,...], aspect } con u,v en 0..1 (v=0 arriba), muestreando `count` puntos.
export function buildSymbol(kind, rand, count) {
  const reyes = kind === 'reyes';
  const w = reyes ? 320 : 128, h = reyes ? 90 : 128;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 4; g.lineCap = g.lineJoin = 'round';
  const ell = (x, y, rx, ry, rot = 0, fill = false) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); fill ? g.fill() : g.stroke(); };

  if (kind === 'bola') {
    ell(64, 78, 38, 38); g.strokeRect(53, 28, 22, 12); ell(64, 20, 7, 7);
    g.beginPath(); g.ellipse(64, 78, 38, 13, 0, 0, Math.PI); g.stroke();
    g.beginPath(); g.moveTo(40, 52); g.quadraticCurveTo(64, 62, 88, 52); g.stroke();
  } else if (kind === 'copo') {
    g.translate(64, 64);
    for (let k = 0; k < 6; k++) {
      g.save(); g.rotate((k * Math.PI) / 3);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -54);
      g.moveTo(0, -22); g.lineTo(-13, -35); g.moveTo(0, -22); g.lineTo(13, -35);
      g.moveTo(0, -38); g.lineTo(-9, -47); g.moveTo(0, -38); g.lineTo(9, -47); g.stroke(); g.restore();
    }
  } else if (kind === 'campana') {
    g.beginPath(); g.moveTo(20, 94); g.quadraticCurveTo(42, 86, 42, 58);
    g.bezierCurveTo(42, 36, 52, 26, 64, 26); g.bezierCurveTo(76, 26, 86, 36, 86, 58);
    g.quadraticCurveTo(86, 86, 108, 94); g.closePath(); g.stroke();
    ell(64, 104, 8, 8); ell(64, 18, 6, 6);
  } else if (kind === 'regalo') {
    g.strokeRect(26, 56, 76, 58); g.strokeRect(20, 42, 88, 16);
    g.beginPath(); g.moveTo(64, 42); g.lineTo(64, 114); g.stroke();
    ell(50, 30, 15, 8, -0.5); ell(78, 30, 15, 8, 0.5);
  } else if (kind === 'arbol') {
    g.beginPath(); g.moveTo(64, 16); g.lineTo(38, 52); g.lineTo(49, 52); g.lineTo(28, 84); g.lineTo(41, 84);
    g.lineTo(18, 116); g.lineTo(110, 116); g.lineTo(87, 84); g.lineTo(100, 84); g.lineTo(79, 52); g.lineTo(90, 52); g.closePath(); g.stroke();
    ell(64, 10, 4, 4, 0, true); ell(55, 70, 4, 4, 0, true); ell(76, 98, 4, 4, 0, true); ell(50, 100, 4, 4, 0, true);
  } else { // reyes: tres reyes sobre camellos con corona
    g.lineWidth = 3;
    for (const ox of [0, 105, 210]) {
      g.fillStyle = g.strokeStyle = '#808080';            // camello (gris: se muestrea menos)
      ell(ox + 45, 52, 28, 14, 0, true); ell(ox + 40, 38, 8, 7, 0, true);
      g.beginPath(); g.moveTo(ox + 68, 48); g.lineTo(ox + 80, 26); g.lineTo(ox + 88, 26); g.lineTo(ox + 78, 54); g.closePath(); g.fill();
      ell(ox + 90, 24, 9, 5, -0.2, true);
      for (const lx of [24, 34, 56, 66]) g.fillRect(ox + lx, 60, 5, 26);
      g.beginPath(); g.moveTo(ox + 18, 48); g.quadraticCurveTo(ox + 12, 60, ox + 16, 70); g.stroke();
      g.fillStyle = '#fff';                                // rey (blanco: se muestrea más)
      g.beginPath(); g.moveTo(ox + 33, 40); g.lineTo(ox + 49, 40); g.lineTo(ox + 41, 16); g.closePath(); g.fill();   // capa
      ell(ox + 41, 11, 5, 5, 0, true);
      g.beginPath(); g.moveTo(ox + 35, 7); g.lineTo(ox + 35, 0); g.lineTo(ox + 38, 4); g.lineTo(ox + 41, 0);
      g.lineTo(ox + 44, 4); g.lineTo(ox + 47, 0); g.lineTo(ox + 47, 7); g.closePath(); g.fill();                        // corona
    }
  }
  const { data } = g.getImageData(0, 0, w, h);
  const all = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (data[i + 3] > 128) for (let r = reyes && data[i] > 200 ? 6 : 1; r > 0; r--) all.push(x / w, y / h);
  }
  const n = all.length / 2, pts = [];
  for (let i = 0; i < Math.min(count, n); i++) { const k = Math.floor(rand() * n) * 2; pts.push(all[k], all[k + 1]); }
  return { pts, aspect: w / h };
}