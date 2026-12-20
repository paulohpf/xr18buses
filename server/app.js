import express from 'express';

export function createApp({ mixerHost } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', mixer: mixerHost?.trim() ? 'configured' : 'not_configured' });
  });

  return app;
}
