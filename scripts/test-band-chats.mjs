import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const key = process.env.BAND_API_KEY;
const headers = { 'X-API-Key': key, 'Content-Type': 'application/json' };

const chatsRes = await fetch('https://app.band.ai/api/v1/agent/chats', { headers });
const chatsText = await chatsRes.text();
console.log('GET /chats HTTP', chatsRes.status);
console.log(chatsText.slice(0, 800));
