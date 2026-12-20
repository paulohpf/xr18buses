import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { validateLayout } from '../server/config.js';

test('health informa que a mesa ainda não está configurada', async (context) => {
  const server = createApp().listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  await new Promise((resolve) => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', mixer: 'not_configured' });
});

test('health informa endereço configurado sem afirmar que a mesa está conectada', async (context) => {
  const server = createApp({ mixerHost: '192.168.10.20' }).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  await new Promise((resolve) => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  assert.deepEqual(await response.json(), { status: 'ok', mixer: 'configured' });
});

test('rejeita bus inválido antes de consultar a mesa', async (context) => {
  const server = createApp().listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise((resolve) => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/buses/7`);
  assert.equal(response.status, 400);
});

test('não permite consultar bus desabilitado', async (context) => {
  const layout = validateLayout({ buses: [{ number: 1, name: 'Indisponível', enabled: false }] });
  const server = createApp({ layout }).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise((resolve) => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/buses/1`);
  assert.equal(response.status, 404);
});
