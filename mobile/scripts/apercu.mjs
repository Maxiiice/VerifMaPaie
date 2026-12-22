// Aperçu dans un cadre de téléphone : http://localhost:8090 (l'application elle-même tourne sur le port 8081).
// Lance aussi « expo start » s'il ne tourne pas déjà : le QR code pour Expo Go reste affiché dans le terminal.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect } from 'node:net';

const PORT = 8090;
const EXPO_PORT = 8081;
const page = new URL('../preview/index.html', import.meta.url);

const portBusy = (port) =>
  new Promise((resolve) => {
    const s = connect(port, '127.0.0.1');
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('error', () => resolve(false));
  });

createServer(async (req, res) => {
  if (req.url !== '/' && !req.url.startsWith('/?')) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(await readFile(page));
}).listen(PORT, () => {
  console.log(`\n  Aperçu téléphone : http://localhost:${PORT}`);
  console.log('  Dans VS Code : Ctrl+Maj+P → « Simple Browser: Show » → coller l’adresse.\n');
});

if (await portBusy(EXPO_PORT)) {
  console.log(`  Expo tourne déjà sur le port ${EXPO_PORT} : il est réutilisé. Ctrl+C pour arrêter l'aperçu.\n`);
} else {
  const expo = spawn(`npx expo start --port ${EXPO_PORT}`, { stdio: 'inherit', shell: true });
  expo.on('exit', (code) => process.exit(code ?? 0));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => expo.kill(sig));
}
