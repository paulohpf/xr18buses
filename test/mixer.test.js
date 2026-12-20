import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { checkMixer, readBus } from '../server/mixer.js';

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

test('consulta níveis e preserva respostas ausentes como null', async (context) => {
  const server = dgram.createSocket('udp4');
  await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
  context.after(() => server.close());
  server.on('message', (message, remote) => {
    const end = message.indexOf(0);
    const address = message.toString('utf8', 0, end);
    if (address !== '/ch/01/mix/02/level') return;
    const paddedLength = Math.ceil((Buffer.byteLength(address) + 1) / 4) * 4;
    const reply = Buffer.alloc(paddedLength + 8);
    reply.write(address);
    reply.write(',f', paddedLength);
    reply.writeFloatBE(0.5, paddedLength + 4);
    server.send(reply, remote.port, remote.address);
  });
  const result = await readBus('127.0.0.1', 2, { port: server.address().port, timeout: 150 });
  assert.equal(result.status, 'partial');
  assert.equal(result.channels.length, 18);
  assert.equal(result.channels[0].level, 0.5);
  assert.equal(result.channels[1].level, null);
});

test('rejeita bus fora dos seis buses auxiliares', async () => {
  await assert.rejects(readBus('127.0.0.1', 7), RangeError);
});
