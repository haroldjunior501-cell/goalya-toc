/**
 * Vérifie proxy + connexion Claude/Band (4 agents).
 * Usage: node scripts/check-api-keys.mjs [baseUrl]
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '..', '.env') });

const BASE = process.argv[2] ?? 'http://localhost:3000';
const SLUGS = ['external-bridge', 'weather-intel', 'crisis-management', 'executive-director'];

async function probeBandMe(base, slug) {
  const res = await fetch(`${base}/api/band/me`, {
    headers: { 'X-Band-Agent-Slug': slug },
  });
  const text = await res.text();
  let name = '';
  try {
    const body = JSON.parse(text);
    const d = body.data ?? body.agent ?? body;
    name = d.name ?? d.id ?? '';
  } catch {
    name = text.slice(0, 80);
  }
  return { slug, ok: res.ok, status: res.status, name };
}

async function main() {
  console.log('\n🔑 GOALYA TOC — Vérification clés API (4 agents Band)\n');

  try {
    const res = await fetch(`${BASE}/api/health`);
    if (!res.ok) {
      console.error(`✗ /api/health → HTTP ${res.status}`);
      console.error('  Lancez: npm start (dev) ou npm run serve (prod)\n');
      process.exit(1);
    }
    const data = await res.json();
    const band = data.bandAgents ?? {};

    console.log(`  Proxy:     ${data.proxy ?? 'unknown'}`);
    console.log(`  Claude:    ${data.claude ? '✓ clé présente' : '✗ CLAUDE_API_KEY manquante'}`);
    console.log(`  Band chat: ${data.bandChatId ? `✓ ${data.bandChatId}` : '○ REACT_APP_BAND_CHAT_ID vide'}`);
    console.log(`  Agents:    ${band.totalAgents ?? '?'}/4 (hackathon ${band.hackathonCount ?? '?'}/3, compliant: ${band.compliant ? 'oui' : 'non'})`);

    console.log('\n─── /me par agent (via proxy) ───');
    for (const slug of SLUGS) {
      try {
        const r = await probeBandMe(BASE, slug);
        const icon = r.ok ? '✓' : '✗';
        console.log(`  ${icon} ${slug.padEnd(22)} ${r.ok ? r.name : `HTTP ${r.status} — ${r.name}`}`);
      } catch (e) {
        console.log(`  ✗ ${slug.padEnd(22)} ${e.message}`);
      }
    }

    if (data.bandChatId && data.band) {
      try {
        const pr = await fetch(`${BASE}/api/band/chats/${data.bandChatId}/participants`, {
          headers: { 'X-Band-Agent-Slug': 'external-bridge' },
        });
        if (pr.ok) {
          const pj = await pr.json();
          const list = pj.data ?? pj.participants ?? [];
          console.log(`\n─── Participants chat (${list.length}) ───`);
          for (const p of list) {
            console.log(`  · ${p.name ?? p.handle} (@${p.handle ?? '?'})`);
          }
          if (list.length < 5) {
            console.log('  ⚠ Attendu: toi + 4 agents — ajoutez les 3 nouveaux agents à la salle Band');
          }
        }
      } catch {
        /* ignore */
      }
    }

    console.log('\n─── Résumé ───');
    if (!data.claude) console.log('  → Ajoutez CLAUDE_API_KEY dans .env');
    if (!band.compliant) {
      console.log('  → Ajoutez les 6 variables hackathon dans .env (3 clés + 3 IDs)');
      console.log('     BAND_API_KEY_WEATHER_INTEL, REACT_APP_BAND_AGENT_ID_WEATHER_INTEL, etc.');
    }
    if (!data.bandChatId) {
      console.log('  → Copiez l’ID de la Discussion Band dans REACT_APP_BAND_CHAT_ID');
    }
    console.log('');
  } catch (err) {
    console.error('✗ Serveur inaccessible:', err.message);
    console.error('  Lancez: npm start\n');
    process.exit(1);
  }
}

main();
