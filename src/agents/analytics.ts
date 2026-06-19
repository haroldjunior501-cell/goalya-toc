import type { TOCState, AgentStatus } from '../types';

const STATUS_VALUES: Record<AgentStatus, number> = {
  CRITICAL: 100,
  ALERT: 60,
  ACTIVE: 20,
  IDLE: 0,
  DONE: 10,
};

export interface RiskBreakdown {
  weather: number;
  security: number;
  transport: number;
  cyber: number;
  medical: number;
}

export interface RiskScore {
  score: number;
  level: 'FAIBLE' | 'MOYEN' | 'ELEVE' | 'CRITIQUE';
  breakdown: RiskBreakdown;
}

function agentValue(agents: TOCState['agents'], id: string): number {
  const a = agents.find(x => x.id === id);
  return a ? (STATUS_VALUES[a.status] ?? 0) : 0;
}

export function calculateRiskScore(state: Pick<TOCState, 'agents' | 'incidents'>): RiskScore {
  const { agents, incidents } = state;

  const breakdown: RiskBreakdown = {
    weather: agentValue(agents, 'weather-intel'),
    security: agentValue(agents, 'security'),
    transport: agentValue(agents, 'transport'),
    cyber: agentValue(agents, 'cybersecurity'),
    medical: agentValue(agents, 'medical-ops'),
  };

  const weighted = Math.round(
    breakdown.weather  * 0.30 +
    breakdown.security * 0.25 +
    breakdown.transport * 0.15 +
    breakdown.cyber    * 0.15 +
    breakdown.medical  * 0.15
  );

  const activeIncidents = incidents.filter(i => i.status === 'ACTIVE').length;
  const score = Math.min(weighted + activeIncidents * 10, 100);

  let level: RiskScore['level'];
  if (score < 30) level = 'FAIBLE';
  else if (score < 50) level = 'MOYEN';
  else if (score < 75) level = 'ELEVE';
  else level = 'CRITIQUE';

  return { score, level, breakdown };
}
