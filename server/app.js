import express from 'express';
import { checkMixer, readBus } from './mixer.js';

export function createApp({ mixerHost } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', mixer: mixerHost?.trim() ? 'configured' : 'not_configured' });
  });

  app.get('/api/mixer/status', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ status: await checkMixer(mixerHost) });
  });

  app.get('/api/buses/:bus', async (request, response) => {
    if (!/^[1-6]$/.test(request.params.bus)) {
      return response.status(400).json({ error: 'Bus inválido' });
    }
    response.set('Cache-Control', 'no-store');
    const bus = Number(request.params.bus);
    return response.json({ bus, ...await readBus(mixerHost, bus) });
  });

  return app;
}
