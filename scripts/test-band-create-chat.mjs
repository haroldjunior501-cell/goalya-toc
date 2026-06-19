import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const key = process.env.BAND_API_KEY;
const headers = { 'X-API-Key': key, 'Content-Type': 'application/json' };

const res = await fetch('https://app.band.ai/api/v1/agent/chats', {
  method: 'POST',
  headers,
  body: JSON.stringify({ chat: { title: 'GOALYA TOC — World Cup 2026' } }),
});
const body = await res.text();
console.log('POST /chats HTTP', res.status);
console.log(body.slice(0, 600));
