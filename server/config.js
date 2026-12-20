import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const AAD = Buffer.from('xr18buses-config-v1');

export function defaultLayout() {
  return {
    channels: Array.from({ length: 18 }, (_, index) => ({ number: index + 1, name: `Canal ${index + 1}` })),
    buses: Array.from({ length: 6 }, (_, index) => ({ number: index + 1, name: `Bus ${index + 1}`, enabled: true })),
  };
}

export function validateLayout(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuração inválida');
  const layout = defaultLayout();
  for (const [key, max] of [['channels', 18], ['buses', 6]]) {
    if (input[key] === undefined) continue;
    if (!Array.isArray(input[key])) throw new Error(`${key} deve ser uma lista`);
    const used = new Set();
    for (const item of input[key]) {
      if (!item || !Number.isInteger(item.number) || item.number < 1 || item.number > max || used.has(item.number)) {
        throw new Error(`Número inválido ou duplicado em ${key}`);
      }
      if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 80) {
        throw new Error(`Nome inválido em ${key}`);
      }
      if (key === 'buses' && item.enabled !== undefined && typeof item.enabled !== 'boolean') {
        throw new Error('enabled deve ser booleano');
      }
      used.add(item.number);
      const target = layout[key][item.number - 1];
      target.name = item.name.trim();
      if (key === 'buses' && item.enabled !== undefined) target.enabled = item.enabled;
    }
  }
  return layout;
}

function keyFromEnv(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(value)) throw new Error('XR18_CONFIG_KEY deve ser uma chave de 32 bytes em base64');
  const key = Buffer.from(value, 'base64');
  if (key.length !== 32 || key.toString('base64') !== value) throw new Error('XR18_CONFIG_KEY inválida');
  return key;
}

export function encryptLayout(input, keyValue) {
  const layout = validateLayout(input);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFromEnv(keyValue), iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(layout), 'utf8'), cipher.final()]);
  return JSON.stringify({ version: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: ciphertext.toString('base64') });
}

export function decryptLayout(content, keyValue) {
  const envelope = JSON.parse(content);
  if (!envelope || envelope.version !== 1 || typeof envelope.iv !== 'string' || typeof envelope.tag !== 'string' || typeof envelope.data !== 'string') {
    throw new Error('Arquivo de configuração inválido');
  }
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('Arquivo de configuração inválido');
  const decipher = createDecipheriv('aes-256-gcm', keyFromEnv(keyValue), iv);
  decipher.setAAD(AAD);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
  return validateLayout(JSON.parse(plaintext.toString('utf8')));
}

export async function loadLayout(path, key) {
  if (!path && !key) return defaultLayout();
  if (!path || !key) throw new Error('Defina XR18_CONFIG_FILE e XR18_CONFIG_KEY juntos');
  return decryptLayout(await readFile(path, 'utf8'), key);
}
