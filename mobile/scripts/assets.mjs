// Icônes et écrans de lancement iOS / Android, dessinés à partir du logo du site (feuille annotée au surligneur).
// Usage : npm run assets (relancer après un changement de logo).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";

const INK = "#1b2236";
const PAPER = "#fbf8f1";
const MARKER = "#e3ec58";

/** La feuille : 96 × 122 dans un repère de 180 (comme l'icône Apple du site), centrée en (cx, cy), à l'échelle s. */
function sheet(cx, cy, s) {
  const w = 96 * s, h = 122 * s, x = cx - w / 2, y = cy - h / 2, p = 12 * s;
  const line = 7 * s, band = 22 * s, gap = 10 * s;
  const top = y + (h - (line + gap + band + gap + line)) / 2;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${14 * s}" fill="${PAPER}"/>
  <rect x="${x + p}" y="${top}" width="${(w - 2 * p) * 0.6}" height="${line}" rx="${line / 2}" fill="${INK}"/>
  <rect x="${x + p}" y="${top + line + gap}" width="${w - 2 * p}" height="${band}" rx="${5 * s}" fill="${MARKER}"/>
  <rect x="${x + p}" y="${top + line + gap + band + gap}" width="${(w - 2 * p) * 0.45}" height="${line}" rx="${line / 2}" fill="${INK}"/>`;
}

const svg = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);

async function png(path, w, h, body, opts = {}) {
  mkdirSync(dirname(path), { recursive: true });
  let img = sharp(svg(w, h, body));
  if (opts.flatten) img = img.flatten({ background: opts.flatten });
  writeFileSync(path, await img.png({ compressionLevel: 9 }).toBuffer());
}

// iOS : une icône 1024 carrée, opaque (le système arrondit les coins)
const S = 1024;
await png("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", S, S, `<rect width="${S}" height="${S}" fill="${INK}"/>${sheet(S / 2, S / 2, S / 180)}`, { flatten: INK });

// Écran de lancement iOS : feuille seule sur le papier, en clair
const L = 2732;
const splashBody = (bg) => `<rect width="${L}" height="${L}" fill="${bg}"/>${sheet(L / 2, L / 2, 2.6)}`;
for (const f of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
  await png(`ios/App/App/Assets.xcassets/Splash.imageset/${f}`, L, L, splashBody(PAPER), { flatten: PAPER });
}

// Android : icône adaptative (fond encre + premier plan transparent dans la zone sûre de 66/108)
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const res = "android/app/src/main/res";
for (const [d, k] of Object.entries(DENSITIES)) {
  const fg = Math.round(108 * k);
  await png(`${res}/mipmap-${d}/ic_launcher_foreground.png`, fg, fg, sheet(fg / 2, fg / 2, (fg * 0.5) / 180 * 1.35));
  const n = Math.round(48 * k);
  await png(`${res}/mipmap-${d}/ic_launcher.png`, n, n, `<rect width="${n}" height="${n}" rx="${n * 0.22}" fill="${INK}"/>${sheet(n / 2, n / 2, (n * 0.72) / 180)}`);
  await png(`${res}/mipmap-${d}/ic_launcher_round.png`, n, n, `<circle cx="${n / 2}" cy="${n / 2}" r="${n / 2}" fill="${INK}"/>${sheet(n / 2, n / 2, (n * 0.68) / 180)}`);
}
writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${INK.toUpperCase()}</color>\n</resources>\n`);

// Écrans de lancement Android (avant Android 12) : mêmes tailles que le modèle Capacitor
const SPLASH = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
for (const [d, [w, h]] of Object.entries(SPLASH)) {
  const body = (W, H) => `<rect width="${W}" height="${H}" fill="${PAPER}"/>${sheet(W / 2, H / 2, Math.min(W, H) / 180 * 0.42)}`;
  await png(`${res}/drawable-port-${d}/splash.png`, w, h, body(w, h), { flatten: PAPER });
  await png(`${res}/drawable-land-${d}/splash.png`, h, w, body(h, w), { flatten: PAPER });
}
await png(`${res}/drawable/splash.png`, 480, 320, `<rect width="480" height="320" fill="${PAPER}"/>${sheet(240, 160, 320 / 180 * 0.42)}`, { flatten: PAPER });

console.log("Icônes et écrans de lancement générés.");
