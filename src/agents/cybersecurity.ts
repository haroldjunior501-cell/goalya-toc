import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runCybersecurity(match: Match): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('cybersecurity', 'ACTIVE', 'All critical systems monitored — no active threats', 'Cyber surveillance active');

  const userMessage = `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Infrastructure security status:
- FIFA.com: uptime 99.99% | response time 42ms
- Ticketing platform (FIFA+): uptime 100% | 77,000+ concurrent sessions nominal
- Stadium Wi-Fi (80,000 devices): load 67% — no anomalies
- Broadcast infrastructure: 4K stream to 214 countries — nominal
- TOC internal network: all 16 agent endpoints healthy
- DDoS mitigation: 3 probing attempts blocked in last 2h (LOW risk, automated bots)
- Authentication systems: 0 unauthorized admin access attempts
- Threat level: LOW
Provide cybersecurity status report.`;

  const content = await callAgent('cybersecurity', userMessage);
  const msgType = detectMessageType(content);

  store.updateAgentStatus('cybersecurity', 'ACTIVE', content, 'Cyber status report transmitted');

  const bandMsg = await sendMessage(BAND_ROOMS.GLOBAL, 'cybersecurity', 'executive-director', content, msgType);

  return { id: bandMsg.id, from: bandMsg.from, to: bandMsg.to, content: bandMsg.content, timestamp: bandMsg.timestamp, type: msgType };
}
