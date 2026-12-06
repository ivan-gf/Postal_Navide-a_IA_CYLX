// Graba la animación fotograma a fotograma (sin tirones) en ./frames
// Uso: con `npm run dev` abierto en otra terminal -> `npm run capture`
import puppeteer from 'puppeteer';
import { mkdirSync } from 'fs';

const FPS = 30, DURATION = 25, W = 1080, H = 1920;
mkdirSync('frames', { recursive: true });

const browser = await puppeteer.launch({
  headless: 'new',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
await page.goto('http://localhost:5173/?capture', { waitUntil: 'networkidle0' });
await page.waitForFunction('window.__ready === true');

const total = FPS * DURATION;
for (let f = 0; f < total; f++) {
  await page.evaluate((t) => window.__render(t), f / FPS);
  await page.screenshot({ path: `frames/f_${String(f).padStart(4, '0')}.png` });
  if (f % 30 === 0) console.log(`${f}/${total}`);
}
await browser.close();
console.log('Listo. Ahora ejecuta ffmpeg (ver GUIA.md).');