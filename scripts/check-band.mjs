/** Test connexion Band via proxy local. Usage: npm start puis node scripts/check-band.mjs */
const BASE = process.argv[2] ?? 'http://localhost:3000';

async function main() {
  console.log('\n🔗 Test Band (app.band.ai)\n');

  const health = await fetch(`${BASE}/api/health`).then(r => r.json()).catch(() => null);
  if (!health) {
    console.error('✗ Serveur inaccessible — lancez npm start');
    process.exit(1);
  }

  console.log(`  BAND_API_KEY: ${health.band ? '✓ configurée' : '✗ manquante dans .env'}`);
  if (!health.band) {
    console.log('\n  → Ajoutez BAND_API_KEY=sk_live_... (clé agent app.band.ai)\n');
    process.exit(1);
  }

  const me = await fetch(`${BASE}/api/band/me`).then(r => r.json()).catch(() => null);
  if (me?.error || me?.errors) {
    console.error('✗ /me échoué:', JSON.stringify(me).slice(0, 200));
    process.exit(1);
  }

  const name = me.agent?.name ?? me.name ?? me.id ?? 'agent';
  console.log(`  Agent connecté: ${name}`);

  if (health.bandChatId) {
    console.log(`  Chat room: ${health.bandChatId}`);
  } else {
    console.log('  Chat room: (sera créée au 1er lancement mission — copiez l’ID dans REACT_APP_BAND_CHAT_ID)');
  }

  console.log('\n✅ Band OK\n');
}

main();
