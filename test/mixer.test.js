import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { checkMixer, readBus, readMixerLabels, setSendLevel } from '../server/mixer.js';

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

test('envia nível OSC e consulta o valor observado', async (context) => {
  const server = dgram.createSocket('udp4');
  await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
  context.after(() => server.close());
  const packets = [];
  server.on('message', (message, remote) => {
    packets.push(message);
    if (packets.length === 2) server.send(packets[0], remote.port, remote.address);
  });
  const result = await setSendLevel('127.0.0.1', 2, 1, 0.5, { port: server.address().port });
  assert.deepEqual(result, { status: 'observed', level: 0.5 });
  const path = '/ch/01/mix/02/level';
  const offset = Math.ceil((path.length + 1) / 4) * 4;
  assert.equal(packets[0].toString('utf8', 0, path.length), path);
  assert.equal(packets[0].toString('utf8', offset, offset + 2), ',f');
  assert.equal(packets[0].readFloatBE(offset + 4), 0.5);
  assert.equal(packets[1].toString('utf8', offset, offset + 1), ',');
});

test('trata escrita sem resposta como não confirmada e rejeita valores inválidos', async (context) => {
  const server = dgram.createSocket('udp4');
  await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
  context.after(() => server.close());
  assert.deepEqual(await setSendLevel('127.0.0.1', 1, 1, 0.5, { port: server.address().port, timeout: 50 }), { status: 'unconfirmed' });
  await assert.rejects(setSendLevel('127.0.0.1', 1, 19, 0.5), RangeError);
  await assert.rejects(setSendLevel('127.0.0.1', 1, 1, 1.1), RangeError);
});

test('consulta nomes e cores da mesa, incluindo retorno auxiliar estéreo', async (context) => {
  const server = dgram.createSocket('udp4');
  await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
  context.after(() => server.close());
  const oscString = (value) => {
    const result = Buffer.alloc(Math.ceil((Buffer.byteLength(value) + 1) / 4) * 4);
    result.write(value);
    return result;
  };
  server.on('message', (message, remote) => {
    const address = message.toString('utf8', 0, message.indexOf(0));
    const values = {
      '/ch/01/config/name': ['s', 'Voz'],
      '/ch/01/config/color': ['i', 2],
      '/bus/1/config/name': ['s', 'Palco'],
      '/bus/1/config/color': ['i', 9],
      '/rtn/aux/config/name': ['s', 'Aux'],
      '/rtn/aux/config/color': ['i', 6],
      '/ch/02/config/color': ['i', 99],
    };
    const item = values[address];
    if (!item) return;
    const value = item[0] === 's' ? oscString(item[1]) : Buffer.alloc(4);
    if (item[0] === 'i') value.writeInt32BE(item[1]);
    server.send(Buffer.concat([oscString(address), oscString(`,${item[0]}`), value]), remote.port, remote.address);
  });
  const result = await readMixerLabels('127.0.0.1', { port: server.address().port, timeout: 150 });
  assert.equal(result.status, 'partial');
  assert.deepEqual(result.channels[0], { number: 1, name: 'Voz', color: 2 });
  assert.deepEqual(result.channels[1], { number: 2, name: null, color: null });
  assert.deepEqual(result.buses[0], { number: 1, name: 'Palco', color: 9 });
  assert.deepEqual(result.channels[16], { number: 17, name: 'Aux', color: 6 });
  assert.deepEqual(result.channels[17], { number: 18, name: 'Aux', color: 6 });
});

test('nomes e cores não são inventados quando a mesa não está configurada', async () => {
  const result = await readMixerLabels('');
  assert.equal(result.status, 'not_configured');
  assert.equal(result.buses[0].name, null);
  assert.equal(result.channels[0].color, null);
});
