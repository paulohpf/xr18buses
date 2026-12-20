import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { defaultLayout, decryptLayout, encryptLayout, loadLayout, validateLayout } from '../server/config.js';

test('criptografa e recupera nomes e buses desabilitados', () => {
  const key = randomBytes(32).toString('base64');
  const input = { channels: [{ number: 1, name: 'Voz' }], buses: [{ number: 2, name: 'Palco', enabled: false }] };
  const encrypted = encryptLayout(input, key);
  assert.equal(encrypted.includes('Voz'), false);
  const layout = decryptLayout(encrypted, key);
  assert.equal(layout.channels[0].name, 'Voz');
  assert.equal(layout.channels[1].name, 'Canal 2');
  assert.deepEqual(layout.buses[1], { number: 2, name: 'Palco', enabled: false });
});

test('rejeita chave incorreta e conteúdo adulterado', () => {
  const key = randomBytes(32).toString('base64');
  const encrypted = encryptLayout({}, key);
  assert.throws(() => decryptLayout(encrypted, randomBytes(32).toString('base64')));
  const envelope = JSON.parse(encrypted);
  const data = Buffer.from(envelope.data, 'base64');
  data[0] ^= 1;
  envelope.data = data.toString('base64');
  assert.throws(() => decryptLayout(JSON.stringify(envelope), key));
});

test('valida números, duplicatas e nomes', () => {
  assert.throws(() => validateLayout({ channels: [{ number: 19, name: 'X' }] }));
  assert.throws(() => validateLayout({ buses: [{ number: 1, name: 'A' }, { number: 1, name: 'B' }] }));
  assert.throws(() => validateLayout({ channels: [{ number: 1, name: ' ' }] }));
  assert.throws(() => encryptLayout({}, 'chave inválida'));
});

test('usa configuração padrão ou rejeita configuração incompleta', async () => {
  assert.deepEqual(await loadLayout(undefined, undefined), defaultLayout());
  await assert.rejects(loadLayout('config.enc', undefined));
});
