import type { Match, BandMessage } from '../types';
import { callAgent } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runSecurityIntel(match: Match, forceAlert = false): Promise<BandMessage | null> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('security', 'ACTIVE', 'Scan périmètre sécurité en cours…', 'Security scan initiated');

  const userMessage = `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Security perimeter status:
- North sector: 2 unauthorized access attempts in last 15 min
- Crowd density at Gate E: 89% capacity
- Protest activity: 12 persons 400m from stadium — monitored
- Threat level: ${forceAlert ? '4/5 — CRITICAL' : '2/5 — ELEVATED'}
${forceAlert ? 'CRITICAL: Perimeter breach at North-7. Immediate escalation required.' : 'Provide security status report.'}`;

  if (!forceAlert) {
    store.updateAgentStatus('security', 'ACTIVE', `${match.city}: périmètre nominal — niveau 2/5`, 'Security cleared');
    return null;
  }

  const content = await callAgent('security', userMessage);

  store.updateAgentStatus(
    'security',
    'CRITICAL',
    content,
    `Security alert — perimeter breach at ${match.stadium}`
  );

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'security',
    'crisis-management',
    content,
    'CRITICAL'
  );

  return {
    id: bandMsg.id,
    from: bandMsg.from,
    to: bandMsg.to,
    content: bandMsg.content,
    timestamp: bandMsg.timestamp,
    type: 'CRITICAL',
  };
}
