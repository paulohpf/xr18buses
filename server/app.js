import express from 'express';
import { fileURLToPath } from 'node:url';
import { checkMixer, readBus } from './mixer.js';
import { defaultLayout } from './config.js';

const distPath = fileURLToPath(new URL('../dist/', import.meta.url));

export function createApp({ mixerHost, layout = defaultLayout() } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', mixer: mixerHost?.trim() ? 'configured' : 'not_configured' });
  });

  app.get('/api/mixer/status', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ status: await checkMixer(mixerHost) });
  });

  app.get('/api/layout', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json(layout);
  });

  app.get('/api/buses/:bus', async (request, response) => {
    if (!/^[1-6]$/.test(request.params.bus)) {
      return response.status(400).json({ error: 'Bus inválido' });
    }
    response.set('Cache-Control', 'no-store');
    const bus = Number(request.params.bus);
    if (!layout.buses.some((item) => item.number === bus && item.enabled)) {
      return response.status(404).json({ error: 'Bus não habilitado' });
    }
    return response.json({ bus, ...await readBus(mixerHost, bus) });
  });

  app.use('/api', (_request, response) => response.status(404).json({ error: 'Rota não encontrada' }));
  app.use(express.static(distPath, {
    setHeaders(response, path) {
      if (path.endsWith('sw.js') || path.endsWith('index.html')) {
        response.setHeader('Cache-Control', 'no-cache');
      }
    },
  }));

  return app;
}
