import type { Match, Incident } from '../types';
import { runWeatherIntel } from './weatherIntel';
import { runSecurityIntel } from './securityIntel';
import { runCrisisManagement } from './crisisManagement';
import { runExecutiveDirector } from './executiveDirector';
import { runExecutiveReport } from './executiveReport';
import { runAnalyticsAgent } from './runAnalyticsAgent';
import {
  MATCH_WAVE_AGENTS,
  TERRAIN_WAVE_AGENTS,
  runAgentById,
} from './agentRunners';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore, AGENT_COUNT } from '../store/tocStore';

const STEP_DELAY = Number(process.env.REACT_APP_SCENARIO_DELAY_MS ?? 2000);

function delay(ms: number = STEP_DELAY): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runExecutiveDirectorStep(incident: Incident): Promise<void> {
  const messages = useTOCStore.getState().bandMessages.filter(m =>
    incident.agentsInvolved.includes(m.from)
  );
  await runExecutiveDirector(incident, messages);
}

async function runExecutiveReportStep(incident: Incident): Promise<void> {
  const allMessages = useTOCStore.getState().bandMessages;
  await runExecutiveReport(incident, allMessages);
}

/** Phase 1 — tous les agents de surveillance match (7 en parallèle). */
async function runMatchMonitoringWave(match: Match): Promise<void> {
  await Promise.all(MATCH_WAVE_AGENTS.map(id => runAgentById(id, match)));
}

/** Phase terrain — stade, sécurité, transport, médias. */
async function runTerrainWave(match: Match, incident?: Incident): Promise<void> {
  await Promise.all(TERRAIN_WAVE_AGENTS.map(id => runAgentById(id, match, incident)));
}

async function runCrisisScenario(
  match: Match,
  scenario: 'WEATHER' | 'SECURITY',
  getAlert: (m: Match) => Promise<{ id: string } | null>,
  incidentType: 'WEATHER' | 'SECURITY'
): Promise<void> {
  const store = useTOCStore.getState();
  store.setTOCStatus('INCIDENT');
  store.setScenario(scenario);
  store.setActiveMatch(match);

  // ── 1. Executive Director — activation TOC ─────────────────────────────
  store.updateAgentStatus('executive-director', 'ACTIVE', 'TOC activated — all agents mobilizing', 'TOC operational');
  await sendMessage(BAND_ROOMS.GLOBAL, 'executive-director', 'ALL',
    `TOC OPERATIONAL. Match: ${match.homeTeam} ${match.homeFlag} vs ${match.awayFlag} ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}. Mobilizing all ${AGENT_COUNT} agents.`,
    'INFO'
  );

  await delay(1500);

  // ── 2. Surveillance match — 7 agents ─────────────────────────────────
  await runMatchMonitoringWave(match);
  await delay(1500);

  // ── 3. Analytics (1er passage) + terrain pré-incident ───────────────
  await runAnalyticsAgent(match);
  await runTerrainWave(match);
  await delay(1500);

  // ── 4. Alerte déclencheur (météo ou sécurité) ───────────────────────
  const alert = await getAlert(match);
  if (!alert) {
    store.setTOCStatus('OPERATIONAL');
    return;
  }

  await delay(1500);

  // ── 5. Crisis Management ─────────────────────────────────────────────
  const incident = await runCrisisManagement(alert as Parameters<typeof runCrisisManagement>[0], incidentType);
  if (!incident) return;

  await delay(1500);

  // ── 6. Réponse incident — 4 agents terrain ─────────────────────────
  await runTerrainWave(match, incident);
  await delay(1500);

  // ── 7. Analytics (2e passage post-incident) ──────────────────────────
  await runAnalyticsAgent(match);
  await delay(1500);

  // ── 8. Executive Director — décision ─────────────────────────────────
  const freshIncident = useTOCStore.getState().incidents.find(i => i.id === incident.id) ?? incident;
  await runExecutiveDirectorStep(freshIncident);
  await delay(1500);

  // ── 9. Executive Report ──────────────────────────────────────────────
  const finalIncident = useTOCStore.getState().incidents.find(i => i.id === incident.id) ?? incident;
  await runExecutiveReportStep(finalIncident);

  store.setTOCStatus('REPORT_READY');
}

export async function runWeatherScenario(match: Match): Promise<void> {
  await runCrisisScenario(
    match,
    'WEATHER',
    (m) => runWeatherIntel(m, true),
    'WEATHER'
  );
}

export async function runSecurityScenario(match: Match): Promise<void> {
  await runCrisisScenario(
    match,
    'SECURITY',
    (m) => runSecurityIntel(m, true),
    'SECURITY'
  );
}

/** Scénario NORMAL — les 16 agents rapportent (sans incident). */
export async function runNormalScenario(match: Match): Promise<void> {
  const store = useTOCStore.getState();
  store.setTOCStatus('OPERATIONAL');
  store.setScenario('NORMAL');
  store.setActiveMatch(match);

  store.updateAgentStatus('executive-director', 'ACTIVE', 'TOC activated', 'TOC operational');
  await sendMessage(BAND_ROOMS.GLOBAL, 'executive-director', 'ALL',
    `TOC OPERATIONAL — ${match.homeTeam} vs ${match.awayTeam}, ${match.stage}. All ${AGENT_COUNT} agents reporting.`,
    'INFO'
  );

  await delay(1500);

  await runMatchMonitoringWave(match);
  await delay(1500);

  await runAgentById('weather-intel', match);
  await Promise.all([
    runAnalyticsAgent(match),
    runTerrainWave(match),
  ]);
  await delay(1500);

  store.updateAgentStatus('crisis-management', 'ACTIVE', 'Standby — no active incident', 'Monitoring');
  const crisisStandby = await callAgent(
    'crisis-management',
    `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage}. No active incident. Confirm crisis management standby status.`
  );
  store.updateAgentStatus('crisis-management', 'ACTIVE', crisisStandby, 'Standby confirmed');
  await sendMessage(BAND_ROOMS.GLOBAL, 'crisis-management', 'executive-director', crisisStandby, 'INFO');
  await delay(1500);

  const summary = await callAgent('executive-director',
    `All ${AGENT_COUNT} department agents have reported. Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage}. Issue operational confirmation.`
  );
  store.updateAgentStatus('executive-director', 'ACTIVE', summary, 'TOC confirmed operational');
  await sendMessage(BAND_ROOMS.GLOBAL, 'executive-director', 'ALL', summary, detectMessageType(summary));

  store.updateAgentStatus('executive-report', 'ACTIVE', 'Standby — no incident report required', 'Ready');
  const reportStandby = await callAgent(
    'executive-report',
    `Normal operations — ${match.homeTeam} vs ${match.awayTeam}. No incident. Provide brief operational summary for FIFA management.`
  );
  store.updateAgentStatus('executive-report', 'DONE', reportStandby, 'Summary logged');
  await sendMessage(BAND_ROOMS.REPORTS, 'executive-report', 'ALL', reportStandby, 'INFO');
}
