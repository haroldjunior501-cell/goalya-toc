import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';
import { calculateRiskScore } from './analytics';

export async function runAnalyticsAgent(match: Match): Promise<BandMessage> {
  const store = useTOCStore.getState();
  const risk = calculateRiskScore(store);

  store.updateAgentStatus('analytics', 'ACTIVE', 'Calcul du risk score global…', 'Risk analysis running');

  const activeAgents = store.agents.filter(a => a.status !== 'IDLE').map(a => a.id).join(', ');

  const content = await callAgent(
    'analytics',
    `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage}, ${match.city}.
Risk score: ${risk.score}/100 (${risk.level}).
Breakdown — météo:${risk.breakdown.weather}, sécurité:${risk.breakdown.security}, transport:${risk.breakdown.transport}, cyber:${risk.breakdown.cyber}, medical:${risk.breakdown.medical}.
Incidents actifs: ${store.incidents.filter(i => i.status === 'ACTIVE').length}.
Agents mobilisés: ${activeAgents || 'none yet'}.
Provide analytics assessment and escalation probability for the Executive Director.`
  );

  const msgType = detectMessageType(content);
  store.updateAgentStatus('analytics', risk.score >= 75 ? 'ALERT' : 'ACTIVE', content, 'Risk report transmitted');

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'analytics',
    'executive-director',
    content,
    msgType
  );

  return {
    id: bandMsg.id,
    from: bandMsg.from,
    to: bandMsg.to,
    content: bandMsg.content,
    timestamp: bandMsg.timestamp,
    type: msgType,
  };
}
