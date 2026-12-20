import express from 'express';
import { checkMixer } from './mixer.js';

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

  return app;
}
