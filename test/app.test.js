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

test('ajustes são desativados por padrão e validam bus, canal e nível', async (context) => {
  let calls = 0;
  const writeLevel = async () => { calls++; return { status: 'observed', level: 0.5 }; };
  const layout = validateLayout({ buses: [{ number: 2, name: 'Desativado', enabled: false }] });
  const disabled = createApp({ writeLevel }).listen(0, '127.0.0.1');
  const enabled = createApp({ layout, writesEnabled: true, writeLevel }).listen(0, '127.0.0.1');
  context.after(() => Promise.all([disabled, enabled].map((server) => new Promise((resolve) => server.close(resolve)))));
  await Promise.all([disabled, enabled].map((server) => new Promise((resolve) => server.once('listening', resolve))));
  const put = (server, path, level) => fetch(`http://127.0.0.1:${server.address().port}/api/buses/${path}/level`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ level }),
  });
  assert.equal((await put(disabled, '1/channels/1', 0.5)).status, 403);
  assert.equal((await put(enabled, '2/channels/1', 0.5)).status, 404);
  assert.equal((await put(enabled, '1/channels/19', 0.5)).status, 400);
  assert.equal((await put(enabled, '1/channels/1', '0.5')).status, 400);
  assert.equal((await put(enabled, '1/channels/1', 1.1)).status, 400);
  assert.equal((await put(enabled, '1/channels/1', 0.5)).status, 200);
  assert.equal(calls, 1);
});

test('layout usa nomes e cores da mesa, não os nomes do arquivo', async (context) => {
  const layout = validateLayout({ buses: [{ number: 1, name: 'Arquivo', enabled: false }], channels: [{ number: 1, name: 'Arquivo' }] });
  const readLabels = async () => ({
    status: 'partial',
    channels: [{ number: 1, name: null, color: 2 }],
    buses: [{ number: 1, name: 'Mesa', color: 1 }, { number: 2, name: null, color: null }],
  });
  const server = createApp({ layout, readLabels }).listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/layout`);
  const data = await response.json();
  assert.deepEqual(data.channels[0], { number: 1, name: null, color: 2 });
  assert.deepEqual(data.buses[0], { number: 1, name: 'Mesa', color: 1, enabled: false });
  assert.equal(data.buses[1].name, null);
  assert.equal(data.buses[1].enabled, true);
});
