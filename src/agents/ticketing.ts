import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runTicketing(match: Match): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('ticketing', 'ACTIVE', 'Ticketing systems live — scanning for anomalies', 'Access control monitoring active');

  const userMessage = `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Ticketing status:
- Tickets scanned: 77,842 / 80,000 capacity (97.3%)
- Duplicate scan attempts detected: 14 (flagged, all resolved)
- Unauthorized access attempts: 3 (blocked at gates A and C)
- Resale market activity: 2,100 tickets on secondary market, avg price $4,800
- Digital ticket system uptime: 99.98%
Provide ticketing operations status report. Flag any fraud concerns.`;

  const content = await callAgent('ticketing', userMessage);
  const msgType = detectMessageType(content);

  store.updateAgentStatus('ticketing', 'ACTIVE', content, 'Ticketing report transmitted');

  const bandMsg = await sendMessage(BAND_ROOMS.GLOBAL, 'ticketing', 'executive-director', content, msgType);

  return { id: bandMsg.id, from: bandMsg.from, to: bandMsg.to, content: bandMsg.content, timestamp: bandMsg.timestamp, type: msgType };
}
