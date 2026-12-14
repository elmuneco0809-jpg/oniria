/**
 * ONIRIA v0.5.3 — INDEPENDENCE REVOLUTION · local static server.
 *
 * This server only serves the app (Vite in development, `dist/` in production) and the
 * optional `.ferVoice` voice packages placed in `voice-packs/`.
 * It contains NO artificial-intelligence endpoints, NO API keys and makes NO outbound requests:
 * dream processing (ONIRIA Local Intelligence) and speech synthesis (FER Neural Voice Engine)
 * run inside the user's browser.
 */
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VERSION = '0.5.3';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  app.disable('x-powered-by');

  // Health endpoint: confirms that no external AI is configured or required.
  app.get('/api/health', (_req, res) => {
    res.json({
      app: 'ONIRIA',
      version: VERSION,
      externalAiServices: false,
      localIntelligence: true,
      neuralVoiceEngine: 'FER Neural Voice Engine (en el navegador)',
    });
  });

  // Same-origin voice packs (optional). Installed by FER Voice Studio into IndexedDB.
  const voicePacksDir = path.resolve(__dirname, 'voice-packs');
  app.get('/voices/index.json', (_req, res) => {
    const files = fs.existsSync(voicePacksDir)
      ? fs
          .readdirSync(voicePacksDir)
          .filter((f) => f.endsWith('.ferVoice'))
          .map((f) => ({ file: f, url: `/voices/${f}`, bytes: fs.statSync(path.join(voicePacksDir, f)).size }))
      : [];
    res.json({ packs: files });
  });
  app.use(
    '/voices',
    express.static(voicePacksDir, {
      index: false,
      dotfiles: 'deny',
      setHeaders: (res) => res.setHeader('Content-Type', 'application/octet-stream'),
    })
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ONIRIA v${VERSION} (Independence Revolution) en http://0.0.0.0:${PORT} — sin servicios de IA externos`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ONIRIA server:', err);
  process.exit(1);
});
