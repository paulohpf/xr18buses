import 'dotenv/config';
import { createApp } from './app.js';
import { loadLayout } from './config.js';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';

const layout = await loadLayout(process.env.XR18_CONFIG_FILE, process.env.XR18_CONFIG_KEY);

createApp({ mixerHost: process.env.XR18_HOST, layout, writesEnabled: process.env.XR18_WRITES_ENABLED === 'true' }).listen(port, host, () => {
  console.log(`Servidor disponível em http://${host}:${port}`);
});
