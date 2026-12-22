/**
 * Icônes du site installé, icônes et écrans de démarrage des applis Android / iOS, dessinés à partir du logo (public/favicon.svg).
 * Usage : node tools/app-icons/generate.cjs   (Playwright + Chromium nécessaires)
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const GREEN = '#4aae34';
const CREAM = '#f7f0e2';
// Dessin du logo (une tête qui sourit, et le crayon qui dessine son sourire) : le contenu de favicon.svg sans son fond
const MARK = fs.readFileSync(path.join(ROOT, 'public/favicon.svg'), 'utf8').match(/<rect[^>]*>([\s\S]*)<\/svg>/)[1];

/** Dessin du logo : fond (carré, arrondi, rond ou rien) et échelle du dessin autour du centre. */
function svg({ bg = 'square', scale = 1, page = null, size = 64 }) {
  const shape = bg === 'square' ? `<rect width="64" height="64" fill="${GREEN}"/>`
    : bg === 'rounded' ? `<rect width="64" height="64" rx="14" fill="${GREEN}"/>`
    : bg === 'circle' ? `<circle cx="32" cy="32" r="32" fill="${GREEN}"/>` : '';
  const inner = `${shape}<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${MARK}</g>`;
  if (!page) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">${inner}</svg>`;
  // Écran de démarrage : fond crème, logo arrondi au centre
  const [w, h] = page;
  const s = Math.min(w, h) * 0.22;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${CREAM}"/>` +
    `<svg x="${(w - s) / 2}" y="${(h - s) / 2}" width="${s}" height="${s}" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${GREEN}"/>${MARK}</svg></svg>`;
}

const sizeOf = (file) => {
  const b = fs.readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  async function render(markup, w, h, file, opaque = true) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, omitBackground: !opaque, clip: { x: 0, y: 0, width: w, height: h } });
  }

  // ---------- Site installé ----------
  const web = path.join(ROOT, 'public/icons');
  for (const n of [192, 512]) await render(svg({ bg: 'rounded', size: n }), n, n, `${web}/icon-${n}.png`, false);
  await render(svg({ bg: 'square', scale: 0.8, size: 512 }), 512, 512, `${web}/maskable-512.png`);
  await render(svg({ bg: 'square', scale: 0.92, size: 180 }), 180, 180, `${web}/apple-touch-icon.png`);

  // ---------- Android ----------
  const res = path.join(ROOT, 'android/app/src/main/res');
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const n = Math.round(48 * k);
    await render(svg({ bg: 'rounded', size: n }), n, n, `${res}/mipmap-${d}/ic_launcher.png`, false);
    await render(svg({ bg: 'circle', scale: 0.8, size: n }), n, n, `${res}/mipmap-${d}/ic_launcher_round.png`, false);
    // Icône adaptative : premier plan seul, dans la zone sûre (66/108 du carré)
    const f = Math.round(108 * k);
    await render(svg({ bg: 'none', scale: 0.62, size: f }), f, f, `${res}/mipmap-${d}/ic_launcher_foreground.png`, false);
  }
  for (const dir of fs.readdirSync(res).filter((d) => d.startsWith('drawable'))) {
    const file = `${res}/${dir}/splash.png`;
    if (!fs.existsSync(file)) continue;
    const [w, h] = sizeOf(file);
    await render(svg({ page: [w, h] }), w, h, file);
  }

  // ---------- iOS ----------
  const assets = path.join(ROOT, 'ios/App/App/Assets.xcassets');
  await render(svg({ bg: 'square', scale: 0.92, size: 1024 }), 1024, 1024, `${assets}/AppIcon.appiconset/AppIcon-512@2x.png`);
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    await render(svg({ page: [2732, 2732] }), 2732, 2732, `${assets}/Splash.imageset/${f}`);
  }
  await browser.close();
  // L'App Store refuse une icône avec couche alpha
  try {
    execFileSync('python3', ['-c', `from PIL import Image\np='${assets}/AppIcon.appiconset/AppIcon-512@2x.png'\nImage.open(p).convert('RGB').save(p)`]);
  } catch {
    console.warn('Python + Pillow absents : retirer la couche alpha de l’icône iOS à la main');
  }
  console.log('Icônes et écrans de démarrage générés.');
})();
