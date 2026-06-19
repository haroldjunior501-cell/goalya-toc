import type { Match, Incident } from '../types';
import { useTOCStore } from '../store/tocStore';
import { runCompetitionOps } from './competitionOps';
import { runWeatherIntel } from './weatherIntel';
import { runMedicalOps } from './medicalOps';
import { runCybersecurity } from './cybersecurity';
import { runFanEngagement } from './fanEngagement';
import { runMarketing } from './marketing';
import { runTicketing } from './ticketing';
import { runStadiumOps } from './stadiumOps';
import { runSecurity } from './security';
import { runTransport } from './transport';
import { runMediaOps } from './mediaOps';
import { runExecutiveReport } from './executiveReport';
import { runPlayerIntelligence } from './playerIntelligence';
import { runAnalyticsAgent } from './runAnalyticsAgent';
import { runAgentMatchReport } from './genericReport';

export interface AgentRunContext {
  match: Match;
  incident?: Incident;
}

type Runner = (ctx: AgentRunContext) => Promise<unknown>;

export const AGENT_RUNNERS: Partial<Record<string, Runner>> = {
  'competition-ops': ({ match }) => runCompetitionOps(match),
  'player-intelligence': ({ match }) => runPlayerIntelligence(match),
  'weather-intel': ({ match }) => runWeatherIntel(match, false),
  'medical-ops': ({ match }) => runMedicalOps(match),
  'cybersecurity': ({ match }) => runCybersecurity(match),
  'fan-engagement': ({ match }) => runFanEngagement(match),
  'marketing': ({ match }) => runMarketing(match),
  'ticketing': ({ match }) => runTicketing(match),
  'analytics': ({ match }) => runAnalyticsAgent(match),
  'stadium-ops': ({ match, incident }) =>
    incident ? runStadiumOps(incident) : runAgentMatchReport('stadium-ops', match),
  'security': ({ match, incident }) =>
    incident ? runSecurity(incident) : runAgentMatchReport('security', match),
  'transport': ({ match, incident }) =>
    incident ? runTransport(incident) : runAgentMatchReport('transport', match),
  'media-ops': ({ match, incident }) =>
    incident ? runMediaOps(incident) : runAgentMatchReport('media-ops', match),
  'executive-report': ({ incident }) => {
    if (!incident) return Promise.resolve(null);
    const msgs = useTOCStore.getState().bandMessages;
    return runExecutiveReport(incident, msgs);
  },
};

/** Agents avec module dédié (Claude + Band). */
export const MATCH_WAVE_AGENTS = [
  'competition-ops',
  'player-intelligence',
  'cybersecurity',
  'medical-ops',
  'ticketing',
  'marketing',
  'fan-engagement',
] as const;

export const TERRAIN_WAVE_AGENTS = [
  'stadium-ops',
  'security',
  'transport',
  'media-ops',
] as const;

export function needsIncident(agentId: string): boolean {
  return TERRAIN_WAVE_AGENTS.includes(agentId as typeof TERRAIN_WAVE_AGENTS[number]);
}

export async function runAgentById(
  agentId: string,
  match: Match,
  incident?: Incident
): Promise<void> {
  const runner = AGENT_RUNNERS[agentId];
  if (runner) {
    await runner({ match, incident });
    return;
  }
  await runAgentMatchReport(agentId, match);
}
