import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const key = process.env.BAND_API_KEY;
const chatId = process.env.REACT_APP_BAND_CHAT_ID;
const base = 'https://app.band.ai/api/v1/agent';
const headers = { 'X-API-Key': key, 'Content-Type': 'application/json' };

console.log('Chat:', chatId);

// participants
const pRes = await fetch(`${base}/chats/${chatId}/participants`, { headers });
console.log('\nGET participants', pRes.status, (await pRes.text()).slice(0, 400));

// post event (fallback path in app)
const evRes = await fetch(`${base}/chats/${chatId}/events`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    event: {
      content: '[goalya-test → ALL] Test event depuis script diagnostic',
      message_type: 'thought',
      metadata: { from: 'executive-director', to: 'ALL', source: 'goalya-toc' },
    },
  }),
});
console.log('\nPOST event', evRes.status, (await evRes.text()).slice(0, 400));

// post message (no mentions)
const msgRes = await fetch(`${base}/chats/${chatId}/messages`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    message: { content: '[executive-director → ALL] Test message GOALYA TOC' },
  }),
});
console.log('\nPOST message', msgRes.status, (await msgRes.text()).slice(0, 400));
