import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const key = process.env.BAND_API_KEY;
if (!key) {
  console.log('BAND_API_KEY: missing');
  process.exit(1);
}

const res = await fetch('https://app.band.ai/api/v1/agent/me', {
  headers: { 'X-API-Key': key },
});
const body = await res.text();
console.log('HTTP', res.status);
console.log(body.slice(0, 500));
