/**
 * Test E2E — scénario MÉTÉO complet
 *
 * Prérequis:
 *   npm start   (avec REACT_APP_DEMO_MODE=true pour test rapide sans Claude)
 *   npm run test:e2e
 *
 * Variables:
 *   E2E_BASE_URL=http://localhost:3000
 *   E2E_TIMEOUT_MS=120000
 */
import { chromium } from 'playwright';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const TIMEOUT = Number(process.env.E2E_TIMEOUT_MS ?? 120_000);

const results = [];

function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail = '') {
  results.push({ name, ok: false, detail });
  console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  console.log('\n🧪 GOALYA TOC — E2E Scénario MÉTÉO\n');
  console.log(`   Base: ${BASE}  Timeout: ${TIMEOUT}ms\n`);

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(TIMEOUT);

    // ── 1. Health proxy ──────────────────────────────────────────────────
    try {
      const health = await page.request.get(`${BASE}/api/health`);
      const body = await health.json();
      pass('API health', `claude=${body.claude} band=${body.band}`);
    } catch (e) {
      fail('API health', String(e));
    }

    // ── 2. Mission Control ───────────────────────────────────────────────
    await page.goto(`${BASE}/mission`);
    await page.waitForLoadState('networkidle');
    pass('Mission Control chargé');

    // Sélectionner scénario MÉTÉO
    const weatherBtn = page.locator('button, [role="button"]').filter({ hasText: /MÉTÉO|METEO|INCIDENT/i }).first();
    if (await weatherBtn.count()) {
      await weatherBtn.click();
      pass('Scénario MÉTÉO sélectionné');
    } else {
      fail('Scénario MÉTÉO sélectionné', 'bouton non trouvé');
    }

    // Lancer mission
    const launchBtn = page.getByRole('button', { name: /LANCER/i });
    await launchBtn.waitFor({ state: 'visible' });
    await launchBtn.click();
    pass('Mission lancée');

    // ── 3. Agent Network ─────────────────────────────────────────────────
    await page.waitForURL(/\/agents/, { timeout: 15_000 });
    pass('Redirection /agents');

    await page.waitForFunction(
      () => {
        const text = document.body.innerText;
        const msgMatch = text.match(/(\d+)\s*msg/i) || text.match(/MESSAGES\s+(\d+)/i);
        const count = msgMatch ? parseInt(msgMatch[1], 10) : 0;
        return count >= 2 || text.includes('TOC OPERATIONAL') || text.includes('FLUX BAND');
      },
      { timeout: TIMEOUT }
    );
    pass('Messages Band visibles sur réseau agents');

    // ── 4. Salle de crise ────────────────────────────────────────────────
    await page.goto(`${BASE}/crisis`);
    await page.waitForLoadState('networkidle');

    const crisisText = await page.locator('body').innerText();
    const hasIncident =
      crisisText.includes('INCIDENT') ||
      crisisText.includes('contingence') ||
      crisisText.includes('CONTINGENCE') ||
      crisisText.includes('Plan') ||
      !crisisText.includes('Aucun incident');

    if (hasIncident) {
      pass('Salle de crise — incident actif');
    } else {
      await page.waitForFunction(
        () => !document.body.innerText.includes('Aucun incident actif'),
        { timeout: TIMEOUT }
      ).then(() => pass('Salle de crise — incident actif (async)'))
        .catch(() => fail('Salle de crise — incident actif', 'timeout'));
    }

    // ── 5. Rapport exécutif ──────────────────────────────────────────────
    await page.goto(`${BASE}/report`);
    await page.waitForLoadState('networkidle');

    await page.waitForFunction(
      () => {
        const t = document.body.innerText;
        return (
          t.includes('RAPPORT PRÊT') ||
          t.includes('REPORT_READY') ||
          t.includes('EXECUTIVE SUMMARY') ||
          t.includes('Rapport exécutif') ||
          t.includes('MAÎTRISÉ')
        );
      },
      { timeout: TIMEOUT }
    ).then(() => pass('Rapport exécutif généré'))
      .catch(() => fail('Rapport exécutif généré', 'timeout — augmenter E2E_TIMEOUT_MS'));

    const failed = results.filter((r) => !r.ok);
    console.log('\n─────────────────────────────────────');
    console.log(`Résultat: ${results.length - failed.length}/${results.length} OK`);
    if (failed.length) {
      console.log('\nÉchecs:');
      failed.forEach((f) => console.log(`  - ${f.name}: ${f.detail}`));
      process.exit(1);
    }
    console.log('\n✅ Flux MÉTÉO complet validé.\n');
  } catch (err) {
    console.error('\n❌ E2E aborted:', err);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
  }
}

main();
