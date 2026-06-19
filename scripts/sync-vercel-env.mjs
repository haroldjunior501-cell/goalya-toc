/**
 * Sync .env → Vercel (production). Usage: node scripts/sync-vercel-env.mjs
 */
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(__dirname, '..', '.env');

if (!existsSync(envPath)) {
  console.error('✗ .env introuvable');
  process.exit(1);
}

const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
const vars = [];

for (const line of lines) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eq = trimmed.indexOf('=');
  if (eq <= 0) continue;
  const name = trimmed.slice(0, eq).trim();
  const value = trimmed.slice(eq + 1).trim();
  if (name && value) vars.push({ name, value });
}

console.log(`\n🔐 Sync ${vars.length} variables → Vercel (production)\n`);

for (const { name, value } of vars) {
  const r = spawnSync('vercel', ['env', 'add', name, 'production', '--force'], {
    input: value,
    encoding: 'utf8',
    shell: true,
    cwd: resolve(__dirname, '..'),
  });
  const ok = r.status === 0;
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` — ${(r.stderr || r.stdout || '').trim().slice(0, 80)}`}`);
}

console.log('\nDone.\n');
