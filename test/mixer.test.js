import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { checkMixer } from '../server/mixer.js';

test('não tenta consultar a mesa sem endereço', async () => {
  assert.equal(await checkMixer('  '), 'not_configured');
});

test('reconhece resposta OSC /info de um servidor UDP', async (context) => {
  const server = dgram.createSocket('udp4');
  await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
  context.after(() => server.close());
  server.on('message', (message, remote) => {
    assert.deepEqual(message, Buffer.from('/info\0\0\0,\0\0\0'));
    server.send(Buffer.from('/info\0\0\0,s\0\0XR18\0\0\0\0'), remote.port, remote.address);
  });
  assert.equal(await checkMixer('127.0.0.1', { port: server.address().port }), 'online');
});

test('informa ausência de resposta quando não recebe /info', async (context) => {
  const server = dgram.createSocket('udp4');
  await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
  context.after(() => server.close());
  assert.equal(await checkMixer('127.0.0.1', { port: server.address().port, timeout: 50 }), 'unreachable');
});
