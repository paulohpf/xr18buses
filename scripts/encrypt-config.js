import 'dotenv/config';
import { readFile, writeFile } from 'node:fs/promises';
import { encryptLayout } from '../server/config.js';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath || inputPath === outputPath) {
  console.error('Uso: npm run config:encrypt -- arquivo-origem.json arquivo-destino.enc');
  process.exitCode = 1;
} else {
  try {
    const input = JSON.parse(await readFile(inputPath, 'utf8'));
    const encrypted = encryptLayout(input, process.env.XR18_CONFIG_KEY);
    await writeFile(outputPath, encrypted, { flag: 'wx', mode: 0o600 });
    console.log('Configuração criptografada criada. Reinicie o servidor para aplicá-la.');
  } catch (error) {
    console.error(`Não foi possível criar a configuração: ${error.message}`);
    process.exitCode = 1;
  }
}
