// Dibuja una silueta de la catedral de León en un canvas oculto
// y la convierte en posiciones objetivo para las partículas.

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CW = 540, CH = 960; // lienzo 9:16

function poly(g, pts) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath(); g.fill();
}

// ventana ojival (lancet)
function lancet(g, cx, top, w, h) {
  g.beginPath();
  g.moveTo(cx - w / 2, top + h);
  g.lineTo(cx - w / 2, top + w / 2);
  g.arc(cx, top + w / 2, w / 2, Math.PI, 0);
  g.lineTo(cx + w / 2, top + h);
  g.closePath(); g.fill();
}

function draw() {
  const c = document.createElement('canvas');
  c.width = CW; c.height = CH;
  const g = c.getContext('2d', { willReadFrequently: true });

  // PIEDRA (gris: se muestrea como "cuerpo")
  g.fillStyle = '#646464';
  g.fillRect(40, 630, 460, 170);   // nave
  g.fillRect(90, 500, 110, 300);   // torre izquierda
  g.fillRect(340, 500, 110, 300);  // torre derecha
  g.fillRect(200, 560, 140, 240);  // cuerpo central
  poly(g, [200, 560, 340, 560, 270, 465]);                  // hastial
  poly(g, [100, 500, 190, 500, 145, 335]);                  // aguja izq.
  poly(g, [350, 500, 440, 500, 395, 350]);                  // aguja der.
  for (const x of [90, 178, 340, 428]) poly(g, [x, 520, x + 22, 520, x + 11, 470]); // pináculos

  // VIDRIO (blanco: se muestrea como "vidriera")
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(270, 640, 38, 0, Math.PI * 2); g.fill(); // rosetón
  for (const cx of [145, 395]) { lancet(g, cx, 555, 22, 90); lancet(g, cx, 690, 22, 60); }
  lancet(g, 270, 500, 14, 40);
  lancet(g, 270, 730, 40, 70); lancet(g, 226, 750, 26, 50); lancet(g, 314, 750, 26, 50);
  for (const cx of [60, 80, 460, 480]) lancet(g, cx, 670, 14, 80);
  return g;
}

export function buildTargets(N, W, H, rand) {
  const { data } = draw().getImageData(0, 0, CW, CH);
  const body = [], glass = [];
  for (let y = 0; y < CH; y += 2)
    for (let x = 0; x < CW; x += 2) {
      const i = (y * CW + x) * 4;
      if (data[i + 3] < 128) continue;
      (data[i] > 200 ? glass : body).push(x, y);
    }
  const glassN = Math.min(glass.length / 2, Math.floor(N * 0.28));
  const items = [];
  const pick = (arr, isGlass) => {
    const k = Math.floor(rand() * (arr.length / 2)) * 2;
    items.push([arr[k] + (rand() - .5) * 2, arr[k + 1] + (rand() - .5) * 2, isGlass]);
  };
  for (let i = 0; i < glassN; i++) pick(glass, 1);
  for (let i = glassN; i < N; i++) pick(body, 0);
  for (let i = N - 1; i > 0; i--) { // barajar
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  const pos = new Float32Array(N * 3), isGlass = new Uint8Array(N);
  items.forEach(([px, py, gl], i) => {
    pos[i * 3] = ((px - CW / 2) / CW) * W;
    pos[i * 3 + 1] = ((CH / 2 - py) / CH) * H;
    pos[i * 3 + 2] = (rand() - .5) * 0.6 + (gl ? 0.2 : 0);
    isGlass[i] = gl;
  });
  return { pos, glass: isGlass };
}