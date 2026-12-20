import express from 'express';
import { fileURLToPath } from 'node:url';
import { checkMixer, readBus, readMixerLabels, setSendLevel } from './mixer.js';
import { defaultLayout } from './config.js';

const distPath = fileURLToPath(new URL('../dist/', import.meta.url));

export function createApp({ mixerHost, layout = defaultLayout(), writesEnabled = false, writeLevel = setSendLevel, readLabels = readMixerLabels } = {}) {
  const app = express();
  let writing = false;
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', mixer: mixerHost?.trim() ? 'configured' : 'not_configured' });
  });

  app.get('/api/mixer/status', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ status: await checkMixer(mixerHost) });
  });

  app.get('/api/layout', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    try {
      const labels = await readLabels(mixerHost);
      response.json({
        ...labels,
        buses: labels.buses.map((bus) => ({
          ...bus,
          enabled: layout.buses.some((item) => item.number === bus.number && item.enabled),
        })),
      });
    } catch {
      response.status(502).json({ error: 'Não foi possível consultar nomes e cores da mesa' });
    }
  });

  app.get('/api/control', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ writesEnabled });
  });

  app.put('/api/buses/:bus/channels/:channel/level', express.json({ limit: '1kb' }), async (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (!writesEnabled) return response.status(403).json({ error: 'Ajustes desativados no servidor' });
    if (!/^[1-6]$/.test(request.params.bus) || !/^(?:[1-9]|1[0-8])$/.test(request.params.channel)) {
      return response.status(400).json({ error: 'Bus ou canal inválido' });
    }
    const bus = Number(request.params.bus);
    const channel = Number(request.params.channel);
    if (!layout.buses.some((item) => item.number === bus && item.enabled)) {
      return response.status(404).json({ error: 'Bus não habilitado' });
    }
    const level = request.body?.level;
    if (typeof level !== 'number' || !Number.isFinite(level) || level < 0 || level > 1) {
      return response.status(400).json({ error: 'Nível inválido' });
    }
    if (writing) return response.status(409).json({ error: 'Outro ajuste está em andamento; tente novamente' });
    writing = true;
    try {
      const result = await writeLevel(mixerHost, bus, channel, level);
      return response.json(result);
    } catch {
      return response.status(502).json({ error: 'Não foi possível verificar o ajuste' });
    } finally {
      writing = false;
    }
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
