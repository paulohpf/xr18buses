import 'dotenv/config';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';

createApp({ mixerHost: process.env.XR18_HOST }).listen(port, host, () => {
  console.log(`Servidor disponível em http://${host}:${port}`);
});
